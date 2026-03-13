import type { Trecho as HydroTrecho } from "@/engine/domain";
import type { PontoTopografico } from "@/engine/reader";
import type { RDO } from "@/engine/rdo";
import type { HydroProjectSave } from "@/engine/sharedPlanningStore";
import {
  createLPSData,
  createLookaheadTask,
  saveLPSData,
  type LPSData,
} from "@/engine/lps";
import { saveHydroProject } from "@/engine/sharedPlanningStore";

type BackendTrecho = {
  montante?: string;
  jusante?: string;
  extensao?: number;
  dn?: number;
  material?: string;
  declividade?: number;
  nomeRua?: string;
  cotaTerrenoMontante?: number;
  cotaTerrenoJusante?: number;
  cotaFundoMontante?: number;
  cotaFundoJusante?: number;
  coordX?: number;
  coordY?: number;
  coordXMontante?: number;
  coordYMontante?: number;
  coordXJusante?: number;
  coordYJusante?: number;
};

type BackendConfig = {
  data_inicio_obra?: string;
  nome_obra?: string;
  prod_assentamento_md?: number;
};

function toNumber(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function ensureText(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function fallbackPoint(index: number, baseX = 0, baseY = 0): [number, number] {
  return [baseX + index * 10, baseY + (index % 3) * 2];
}

export function getConstruDataBackendBaseUrl(raw?: string | null): string {
  if (raw && raw.trim()) {
    return raw.replace(/\/+$/, "");
  }
  return "http://127.0.0.1:5001";
}

function buildHydroState(
  trechosOriginais: BackendTrecho[],
  cfg: BackendConfig,
): { pontos: PontoTopografico[]; trechos: HydroTrecho[]; lpsData: LPSData } {
  const pointMap = new Map<string, PontoTopografico>();
  const hydroTrechos: HydroTrecho[] = [];

  trechosOriginais.forEach((trecho, index) => {
    const montante = ensureText(trecho.montante, `PV-${index + 1}M`);
    const jusante = ensureText(trecho.jusante, `PV-${index + 1}J`);
    const [fallbackStartX, fallbackStartY] = fallbackPoint(index);
    const startX = toNumber(
      trecho.coordXMontante ?? trecho.coordX,
      fallbackStartX,
    );
    const startY = toNumber(
      trecho.coordYMontante ?? trecho.coordY,
      fallbackStartY,
    );
    const comprimento = Math.max(1, toNumber(trecho.extensao, 1));
    const [fallbackEndX, fallbackEndY] = fallbackPoint(
      index + 1,
      startX + comprimento,
      startY,
    );
    const endX = toNumber(trecho.coordXJusante, fallbackEndX);
    const endY = toNumber(trecho.coordYJusante, fallbackEndY);
    const startCota = toNumber(
      trecho.cotaTerrenoMontante ?? trecho.cotaFundoMontante,
      100,
    );
    const endCota = toNumber(
      trecho.cotaTerrenoJusante ?? trecho.cotaFundoJusante,
      startCota - 0.5,
    );

    if (!pointMap.has(montante)) {
      pointMap.set(montante, {
        id: montante,
        x: startX,
        y: startY,
        cota: startCota,
      });
    }
    if (!pointMap.has(jusante)) {
      pointMap.set(jusante, {
        id: jusante,
        x: endX,
        y: endY,
        cota: endCota,
      });
    }

    hydroTrechos.push({
      idInicio: montante,
      idFim: jusante,
      nome: ensureText(trecho.nomeRua, `${montante} -> ${jusante}`),
      comprimento,
      declividade: Math.abs(toNumber(trecho.declividade, 0.005)),
      tipoRede: "Esgoto por Gravidade",
      diametroMm: Math.max(50, toNumber(trecho.dn, 200)),
      material: ensureText(trecho.material, "PVC"),
      xInicio: startX,
      yInicio: startY,
      cotaInicio: startCota,
      xFim: endX,
      yFim: endY,
      cotaFim: endCota,
      nomeTrecho: `${montante} -> ${jusante}`,
      codigoTrecho: `CD-${String(index + 1).padStart(4, "0")}`,
      tipoRedeManual: "esgoto",
      frenteServico: `Frente ${(index % 3) + 1}`,
      lote: "",
      grupo: ensureText(trecho.nomeRua, "Rede Principal"),
    });
  });

  const pontos = Array.from(pointMap.values());
  const lpsData = createLPSData(
    ensureText(cfg.nome_obra, "ConstruData Integrado"),
  );
  const produtividade = Math.max(1, toNumber(cfg.prod_assentamento_md, 80));
  let acumulado = 0;
  lpsData.lookaheadTasks = hydroTrechos.map((trecho, index) => {
    acumulado += trecho.comprimento;
    const semana = Math.min(
      6,
      Math.max(1, Math.ceil(acumulado / produtividade)),
    );
    return createLookaheadTask({
      trechoKey: `${trecho.idInicio}-${trecho.idFim}`,
      descricao: `Executar trecho ${trecho.idInicio} -> ${trecho.idFim}`,
      frenteServico: trecho.frenteServico || "Frente 1",
      equipe: `Equipe ${(index % 2) + 1}`,
      semana,
      metrosPlanejados: trecho.comprimento,
      prioridade: index < 5 ? "alta" : "media",
    });
  });

  return { pontos, trechos: hydroTrechos, lpsData };
}

export async function syncConstruDataToHydro(
  backendBaseUrl?: string | null,
): Promise<{
  hydroProject: HydroProjectSave;
  lpsData: LPSData;
  totalTrechos: number;
  totalPontos: number;
}> {
  const baseUrl = getConstruDataBackendBaseUrl(backendBaseUrl);
  const [trechosResponse, configResponse, rdosResponse] = await Promise.all([
    fetch(`${baseUrl}/api/trechos`),
    fetch(`${baseUrl}/api/config`),
    fetch(`${baseUrl}/api/rdos`),
  ]);

  if (!trechosResponse.ok) {
    throw new Error("Nao foi possivel carregar os trechos do ConstruData.");
  }

  const trechosOriginais = (await trechosResponse.json()) as BackendTrecho[];
  const cfg = configResponse.ok
    ? ((await configResponse.json()) as BackendConfig)
    : {};
  const rdos = rdosResponse.ok ? ((await rdosResponse.json()) as RDO[]) : [];

  const { pontos, trechos, lpsData } = buildHydroState(trechosOriginais, cfg);
  const hydroProject: HydroProjectSave = {
    pontos,
    trechos,
    rdos,
    planning: null,
    scheduleResult: null,
    savedAt: new Date().toISOString(),
    projectName: ensureText(cfg.nome_obra, "ConstruData Integrado"),
  };

  saveHydroProject(hydroProject);
  saveLPSData(lpsData);

  return {
    hydroProject,
    lpsData,
    totalTrechos: trechos.length,
    totalPontos: pontos.length,
  };
}
