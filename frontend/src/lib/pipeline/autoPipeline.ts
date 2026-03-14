// ============================================================================
// autoPipeline.ts — Orquestrador: importação → 7 engines → store populada
// Esta é a cola que faz tudo conversar
// ============================================================================

import {
  Trecho, Nucleo, RawImport, RawTrecho, ConfigProjeto, CONFIG_PADRAO,
  MaterialItem, LPSEntry, OrdemServico, MedicaoContratual, r2,
} from '@/types/core';
import { calcHidraulicaTrechos } from '@/lib/engines/hydroEngine';
import { calcQuantitativosTrechos } from '@/lib/engines/quantEngine';
import { calcCustosTrechos } from '@/lib/engines/costEngine';
import { calcCronogramaTrechos, ganttFinanceiro, SemanaGantt } from '@/lib/engines/scheduleEngine';
import { consolidarMateriais, distribuirMaterialSemanal } from '@/lib/engines/materialEngine';
import { calcMedicaoMensal, gerarMedicaoContratual } from '@/lib/engines/medicaoEngine';
import { processarNucleos, gerarHeatmapData } from '@/lib/engines/nucleoEngine';
import { gerarLPS } from '@/lib/engines/lpsEngine';
import { gerarOSPorTrecho, gerarOSPorNucleo } from '@/lib/engines/osEngine';

export interface PipelineResult {
  trechos: Trecho[];
  nucleos: Nucleo[];
  materiais: MaterialItem[];
  lps: LPSEntry[];
  ordensServico: OrdemServico[];
  medicaoContratual: MedicaoContratual[];
  semanas: SemanaGantt[];
  ganttFin: ReturnType<typeof ganttFinanceiro>;
  heatmap: ReturnType<typeof gerarHeatmapData>;
  resumo: {
    totalTrechos: number;
    totalNucleos: number;
    extensaoTotal_m: number;
    custoTotal: number;
    ligacoesTotal: number;
    numEquipes: number;
    totalSemanas: number;
  };
}

/**
 * Pipeline principal: recebe dados crus do parser e roda TODOS os engines.
 * Chamado após qualquer importação ou alteração de dados.
 */
export function executarPipeline(
  raw: RawImport,
  cfg: ConfigProjeto = CONFIG_PADRAO,
  numEquipes?: number
): PipelineResult {
  // ── ETAPA 0: Normalizar dados crus → Trecho[] ──
  let trechos = normalizarTrechos(raw.trechos);

  // ── ETAPA 1: Hidráulica (Manning/HW) ──
  trechos = calcHidraulicaTrechos(trechos);

  // ── ETAPA 2: Quantitativos (volumes, áreas) ──
  trechos = calcQuantitativosTrechos(trechos, cfg);

  // ── ETAPA 3: Custos (SINAPI + BDI) ──
  trechos = calcCustosTrechos(trechos, cfg);

  // ── ETAPA 4: Cronograma (Gantt + equipes) ──
  const cronoResult = calcCronogramaTrechos(trechos, cfg, numEquipes);
  trechos = cronoResult.trechos;
  const semanas = cronoResult.semanas;

  // ── ETAPA 5: Materiais ──
  let materiais = consolidarMateriais(trechos, cfg);
  materiais = distribuirMaterialSemanal(materiais, trechos, semanas.map(s => s.id));

  // ── ETAPA 6: Medição ──
  trechos = calcMedicaoMensal(trechos);
  const mesesRef = [...new Set(trechos.flatMap(t => t.medicoes.map(m => m.mesRef)))];
  const medicaoContratual = gerarMedicaoContratual(trechos, mesesRef);

  // ── ETAPA 7: Núcleos (lógica sabesp_santos.py) ──
  const nucleos = raw.nucleos.length > 0
    ? processarNucleos(raw.nucleos, cfg)
    : [];

  // ── Derivados ──
  const lps = gerarLPS(trechos, semanas.map(s => s.id));
  const ordensServico = nucleos.length > 0
    ? gerarOSPorNucleo(nucleos)
    : gerarOSPorTrecho(trechos);
  const ganttFin = ganttFinanceiro(trechos, semanas);
  const heatmap = gerarHeatmapData(nucleos);

  // ── Resumo ──
  const resumo = {
    totalTrechos: trechos.length,
    totalNucleos: nucleos.filter(n => n.ligTotal > 0).length,
    extensaoTotal_m: r2(trechos.reduce((s, t) => s + t.comprimento_m, 0)),
    custoTotal: r2(trechos.reduce((s, t) => s + t.totalComBDI, 0)),
    ligacoesTotal: nucleos.reduce((s, n) => s + n.ligTotal, 0),
    numEquipes: cronoResult.numEquipes,
    totalSemanas: cronoResult.totalSemanas,
  };

  return {
    trechos, nucleos, materiais, lps, ordensServico,
    medicaoContratual, semanas, ganttFin, heatmap, resumo,
  };
}

/**
 * Recalcula pipeline parcial quando um trecho é editado.
 * Mais eficiente que rodar tudo de novo — só recalcula o trecho afetado + derivados.
 */
export function recalcularTrecho(
  trecho: Trecho,
  todosOsTrechos: Trecho[],
  cfg: ConfigProjeto = CONFIG_PADRAO
): Trecho {
  // 1. Recalcular profundidade média
  trecho.profMedia_m = (trecho.profInicio_m + trecho.profFim_m) / 2;

  // 2. Recalcular declividade
  if (trecho.comprimento_m > 0) {
    trecho.declividade = Math.abs(trecho.cotaFundoInicio - trecho.cotaFundoFim) / trecho.comprimento_m;
  }

  // 3. Hidráulica
  calcHidraulicaTrechos([trecho]);

  // 4. Quantitativos
  calcQuantitativosTrechos([trecho], cfg);

  // 5. Custos
  calcCustosTrechos([trecho], cfg);

  // Recalcular percentuais do total
  const custoTotal = todosOsTrechos.reduce((s, t) => s + t.totalComBDI, 0);
  for (const t of todosOsTrechos) {
    t.percentDoTotal = custoTotal > 0 ? r2(t.totalComBDI / custoTotal * 100) : 0;
  }

  return trecho;
}

// ── Normalização de dados crus ───────────────────────────────────────────

function normalizarTrechos(raws: RawTrecho[]): Trecho[] {
  return raws.map((raw, i) => {
    const profIni = raw.profInicio_m ?? 1.75;
    const profFim = raw.profFim_m ?? 1.75;
    const profMed = (profIni + profFim) / 2;

    const ctIni = raw.cotaTerrenoInicio ?? 0;
    const ctFim = raw.cotaTerrenoFim ?? 0;
    const gIni = raw.cotaFundoInicio ?? (ctIni - profIni);
    const gFim = raw.cotaFundoFim ?? (ctFim - profFim);

    const comp = raw.comprimento_m || 1;
    const decl = comp > 0 ? Math.abs(gIni - gFim) / comp : 0;

    return {
      id: `T-${String(i + 1).padStart(3, '0')}`,
      nucleoTag: raw.nucleoTag || '',
      area: raw.area || 'Geral',
      pvInicio: raw.pvInicio,
      pvFim: raw.pvFim,
      trechoLabel: `${raw.pvInicio}→${raw.pvFim}`,
      nomeRua: raw.nomeRua || '',

      comprimento_m: comp,
      dn_mm: raw.dn_mm || 200,
      material: (raw.material as any) || 'PVC',
      profInicio_m: profIni,
      profFim_m: profFim,
      profMedia_m: profMed,
      cotaTerrenoInicio: ctIni,
      cotaTerrenoFim: ctFim,
      cotaFundoInicio: gIni,
      cotaFundoFim: gFim,
      declividade: decl,
      tipoPavimento: (raw.tipoPavimento as any) || 'CIMENTADO',
      coordX_inicio: raw.coordX_inicio ?? 0,
      coordY_inicio: raw.coordY_inicio ?? 0,
      coordX_fim: raw.coordX_fim ?? 0,
      coordY_fim: raw.coordY_fim ?? 0,

      // Hidráulica (zerados, calculados pelo engine)
      velocidadeManning: 0, tensaoTrativaPA: 0, lamina_yd: 0, vazaoPlena_ls: 0,
      okVelocidade: false, okTensao: false, okGeral: false, alertasHidraulicos: [],

      // Quantitativos (zerados)
      larguraVala_m: 0, escavacao_m3: 0, lastro_m3: 0, envoltorio_m3: 0,
      brita_m3: 0, reaterro_m3: 0, botaFora_m3: 0, escoramento_m2: 0,
      asfalto_m2: 0, passeio_m2: 0, bgs_m3: 0, cbuq_m3: 0,
      escavacaoPV_m3: 0, concretoPV_m3: 0, numRamais: 1, numPVs: 1,
      valaCompartilhada: false,

      // Custos (zerados)
      custoTubo: 0, custoEscavacao: 0, custoReaterro: 0, custoPV: 0,
      custoPavimentacao: 0, custoRamalAgua: 0, custoRamalEsgoto: 0,
      custoCaixaInspecao: 0, custoMobilizacao: 0,
      subtotalSemBDI: 0, bdiPercent: 25, valorBDI: 0, totalComBDI: 0, percentDoTotal: 0,

      // Cronograma (zerados)
      equipe: '', dataInicioPlan: '', dataFimPlan: '',
      duracaoDias: 0, semanaExecucao: '', predecessores: [],

      // Execução
      statusExec: 'planejado' as const,
      pctConcluido: 0, metrosExecutados: 0,
      dataInicioReal: null, dataFimReal: null, motivoParalisacao: null,

      // Medição
      medicoes: [], acumuladoMedido: 0, saldoAMedir: 0, percentMedido: 0,

      // RDO
      rdoIds: [],
    } as Trecho;
  });
}
