const BASE = "/api";

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ erro: res.statusText }));
    throw new Error(err.erro || res.statusText);
  }
  return res.json();
}

async function get<T>(
  path: string,
  params?: Record<string, string>,
): Promise<T> {
  const url = params
    ? `${BASE}${path}?${new URLSearchParams(params)}`
    : `${BASE}${path}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(res.statusText);
  return res.json();
}

export interface Trecho {
  montante: string;
  jusante: string;
  extensao: number;
  dn: number;
  declividade: number;
  profundidade?: number;
  material?: string;
  [key: string]: unknown;
}

export interface HidroResult {
  ok: boolean;
  qf: number;
  vel: number;
  tt: number;
  yd: number;
  ok_vel: boolean;
  ok_tau: boolean;
  [key: string]: unknown;
}

export interface QuantResult {
  ok: boolean;
  results: Array<Record<string, number>>;
}

export interface BDIResult {
  ok: boolean;
  bdi: number;
  status: string;
  faixa_tcu: string;
}

export interface LogEntry {
  ts: string;
  nivel: string;
  msg: string;
}

export interface CronogramaTask {
  id: string;
  name: string;
  duration: number;
  early_start: number;
  early_finish: number;
  late_start: number;
  late_finish: number;
  total_float: number;
  free_float: number;
  critical: boolean;
}

export interface CronogramaTrecho {
  montante: string;
  jusante: string;
  dataInicio: string;
  dataFim: string;
  durDias: number;
  critical: boolean;
}

export interface CronogramaResult {
  ok: boolean;
  project_duration: number;
  critical_path: string[];
  tasks: CronogramaTask[];
  trechos: CronogramaTrecho[];
}

type CronogramaApiResult = Omit<CronogramaResult, "trechos">;

const DEFAULT_OBRA_CFG = {
  prod_assentamento_md: 80,
  n_equipes_assentamento: 1,
  eficiencia_campo: 0.85,
  data_inicio_obra: "2025-03-01",
};

function toNumber(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function buildCronogramaTasks(
  trechos: Trecho[],
  cfg?: Record<string, unknown>,
): Array<{
  id: string;
  name: string;
  duration: number;
  deps: Array<{ pred: string; type: "FS"; lag: number }>;
}> {
  const produtividade =
    toNumber(
      cfg?.["prod_assentamento_md"],
      DEFAULT_OBRA_CFG.prod_assentamento_md,
    ) *
    toNumber(
      cfg?.["n_equipes_assentamento"],
      DEFAULT_OBRA_CFG.n_equipes_assentamento,
    ) *
    toNumber(cfg?.["eficiencia_campo"], DEFAULT_OBRA_CFG.eficiencia_campo);

  const baseProdutividade = produtividade > 0 ? produtividade : 1;

  return trechos.map((trecho, index) => {
    const id = String(index + 1);
    const extensao = Math.max(1, toNumber(trecho.extensao, 1));
    const duration = Math.max(1, Math.ceil(extensao / baseProdutividade));

    return {
      id,
      name: `${trecho.montante} -> ${trecho.jusante}`,
      duration,
      deps: index === 0 ? [] : [{ pred: String(index), type: "FS", lag: 0 }],
    };
  });
}

function addBusinessDays(baseDate: string, businessDays: number): string {
  const date = new Date(`${baseDate}T00:00:00`);
  let added = 0;

  while (added < businessDays) {
    date.setDate(date.getDate() + 1);
    if (date.getDay() !== 0 && date.getDay() !== 6) {
      added += 1;
    }
  }

  return date.toLocaleDateString("pt-BR");
}

function mapCronogramaResult(
  result: CronogramaApiResult,
  trechos: Trecho[],
  cfg?: Record<string, unknown>,
): CronogramaResult {
  const startDate =
    typeof cfg?.["data_inicio_obra"] === "string" && cfg["data_inicio_obra"]
      ? String(cfg["data_inicio_obra"])
      : DEFAULT_OBRA_CFG.data_inicio_obra;

  return {
    ...result,
    trechos: result.tasks.map((task, index) => {
      const trecho = trechos[index];
      return {
        montante: trecho?.montante ?? task.name,
        jusante: trecho?.jusante ?? "",
        dataInicio: addBusinessDays(startDate, Math.round(task.early_start)),
        dataFim: addBusinessDays(startDate, Math.round(task.early_finish)),
        durDias: Math.round(task.duration),
        critical: task.critical,
      };
    }),
  };
}

export const apiStatus = () => get<{ logs: unknown[] }>("/logs");

export async function apiUpload(file: File) {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(`${BASE}/upload`, { method: "POST", body: fd });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ erro: res.statusText }));
    throw new Error(err.erro || res.statusText);
  }
  return res.json() as Promise<{
    ok: boolean;
    trechos: Trecho[];
    tubos: number;
    fonte: string;
    pvs?: number;
    extensao_total?: number;
  }>;
}

export const apiHidraulica = (
  dn: number,
  declividade: number,
  n: number,
  q: number,
) => post<HidroResult>("/hidraulica", { dn, declividade, n, q });

export const apiQuantitativos = (
  trechos: Trecho[],
  cfg?: Record<string, number>,
) => post<QuantResult>("/quantitativos", { trechos, cfg });

export const apiCronograma = (
  trechos: Trecho[],
  cfg?: Record<string, unknown>,
) =>
  post<CronogramaApiResult>("/cronograma_cpm", {
    tasks: buildCronogramaTasks(trechos, cfg),
  }).then((result) => mapCronogramaResult(result, trechos, cfg));

export const apiBDI = (params: {
  ac?: number;
  sg?: number;
  ri?: number;
  df?: number;
  l?: number;
  t?: number;
}) => post<BDIResult>("/bdi", params);

export const apiValidar = (trechos: Trecho[]) =>
  post<{ ok: boolean; nErros: number; nAvisos: number; resultados: unknown[] }>(
    "/validar",
    { trechos },
  );

export const apiCalcularOS = (data: unknown) =>
  post<{ ok: boolean; result: unknown }>("/calcular_os", data);

export async function apiGerarExcel(
  trechos: Trecho[],
  cfg?: Record<string, unknown>,
) {
  const res = await fetch(`${BASE}/gerar_excel`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ trechos, cfg }),
  });
  if (!res.ok) throw new Error("Erro ao gerar Excel");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "ConstruData_v15.xlsx";
  a.click();
  URL.revokeObjectURL(url);
}

export const apiGetTrechos = () => get<Trecho[]>("/trechos");
export const apiSaveTrechos = (trechos: Trecho[]) =>
  post<{ ok: boolean; n: number }>("/trechos", trechos);

export const apiLogs = () => get<{ logs: LogEntry[] }>("/logs");

export const apiSinapi = (q?: string) =>
  get<unknown[]>("/sinapi", q ? { q } : undefined);

export const apiGetConfig = () => get<Record<string, unknown>>("/config");
export const apiSaveConfig = (cfg: Record<string, unknown>) =>
  post<{ ok: boolean }>("/config", cfg);

export const apiExportarLisp = () =>
  window.open(`${BASE}/exportar_lisp`, "_blank");
export const apiExportarGms = () =>
  window.open(`${BASE}/exportar_gms`, "_blank");

export async function apiExportarCSV(trechos: Trecho[]) {
  const res = await fetch(`${BASE}/exportar_csv`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(trechos),
  });
  if (!res.ok) throw new Error("Erro ao exportar CSV");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "trechos_ConstruData.csv";
  a.click();
  URL.revokeObjectURL(url);
}

// ══════════════════════════════════════════════════════════════════════════════
// GERAR OS — OSE-SANEPAR
// ══════════════════════════════════════════════════════════════════════════════

export interface GerarOSResult {
  success: boolean;
  total_os: number;
  extensao_total_m: number;
  volume_excavacao_m3: number;
  tubo_pvc_total_m: number;
  aneis_borracha_un: number;
  degraus_un: number;
  excel_path: string;
  excel_filename: string;
  trechos: Array<{
    os_id: string;
    montante: string;
    jusante: string;
    extensao_m: number;
    dn_mm: number;
  }>;
  error?: string;
}

export interface ObraDados {
  nome: string;
  contrato: string;
  engenheiro: string;
}

export async function apiGerarOS(
  trechos: Trecho[],
  obra: ObraDados,
  modelo: string = "OSE-SANEPAR",
): Promise<GerarOSResult> {
  const response = await fetch(`${BASE}/gerar_os`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      trechos: trechos.map((t, i) => ({
        os_id: `OS-${String(i + 1).padStart(4, "0")}`,
        montante: t.montante,
        jusante: t.jusante,
        dn_mm: t.dn ?? t.diametro ?? 200,
        extensao_m: t.extensao ?? t.ext ?? 0,
        prof_m: t.profundidade ?? t.prof ?? 1.5,
        prof_media:
          t.profundidade_media ?? t.prof_media ?? t.profundidade ?? 1.5,
        cota_ter_m: t.cota_terreno_montante ?? t.cota_ter_m ?? 0,
        cota_col_m: t.cota_coletor_montante ?? t.cota_col_m ?? 0,
        declividade: t.declividade ?? 0.005,
        status: "Planejado",
        obs: "",
      })),
      obra,
      modelo,
    }),
  });

  const result = await response.json();
  if (!response.ok || !result.success) {
    throw new Error(result.error || "Erro ao gerar OS");
  }
  return result;
}

export async function apiImportarCSVOS(file: File): Promise<{
  success: boolean;
  total: number;
  trechos: Trecho[];
  error?: string;
}> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(`${BASE}/importar_csv_os`, {
    method: "POST",
    body: formData,
  });

  const result = await response.json();
  if (!response.ok || !result.success) {
    throw new Error(result.error || "Erro ao importar CSV");
  }
  return result;
}

// ══════════════════════════════════════════════════════════════════════════════
// NOVA NS v5 — API de integração
// ══════════════════════════════════════════════════════════════════════════════

export interface V5PV {
  id: string;
  x: number | null;
  y: number | null;
  ct: number | null;
  cf: number | null;
  prof: number | null;
  tipo: string;
  sintetico: boolean;
}

export interface V5Trecho {
  id: string;
  pvInicio: string;
  pvFim: string;
  comprimento_m: number;
  dn_mm: number | null;
  material: string;
  decliv_m_m: number | null;
  decliv_pct: number | null;
  rua: string;
  ct_ini: number | null;
  ct_fim: number | null;
  cf_ini: number | null;
  cf_fim: number | null;
  prof_ini: number | null;
  prof_fim: number | null;
  vel_ms: number | null;
  vazao_ls: number | null;
  tau_pa: number | null;
  status_hid: string;
  custo_total: number | null;
  layer: string;
  is_agua: boolean;
}

export interface V5UploadResult {
  ok: boolean;
  upload_id: string;
  fonte: string;
  pvs: V5PV[];
  trechos: V5Trecho[];
  meta: {
    n_pvs: number;
    n_pvs_reais: number;
    n_trechos: number;
    tipo: string;
    layers_tubo: string[];
  };
  ruas: number;
  erro?: string;
}

export interface V5JobResult {
  ok: boolean;
  status: "queued" | "processing" | "done" | "error";
  nucleo: string;
  arquivos?: Array<{
    nome: string;
    caminho: string;
    tipo: string;
    tamanho_kb: number;
  }>;
  total_arquivos?: number;
  erro?: string;
}

export interface V5Nucleo {
  nucleo: string;
  dxf: string;
  dxf_existe: boolean;
}

/** Upload DXF com parser NOVA NS v5 (ezdxf + XDATA + snap adaptativo) */
export async function apiV5UploadDXF(file: File): Promise<V5UploadResult> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(`${BASE}/v5/upload_dxf`, { method: "POST", body: fd });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ erro: res.statusText }));
    throw new Error(err.erro || res.statusText);
  }
  return res.json();
}

/** Iniciar geração completa de NS (PDF/Excel/HTML/IFC) em background */
export async function apiV5Processar(uploadId: string, nucleo: string, maxNs?: number) {
  return post<{ ok: boolean; job_id: string; status: string }>("/v5/processar", {
    upload_id: uploadId,
    nucleo,
    max_ns: maxNs,
  });
}

/** Consultar status de um job de processamento */
export const apiV5JobStatus = (jobId: string) =>
  get<V5JobResult>(`/v5/job/${jobId}`);

/** Download de arquivo gerado */
export function apiV5Download(jobId: string, filepath: string) {
  window.open(`${BASE}/v5/download/${jobId}/${filepath}`, "_blank");
}

/** Processar todos os núcleos em batch */
export async function apiV5Batch(maxNs?: number) {
  return post<{ ok: boolean; job_id: string; status: string }>("/v5/batch", {
    max_ns: maxNs,
  });
}

/** Listar núcleos configurados */
export const apiV5Nucleos = () =>
  get<{ ok: boolean; nucleos: V5Nucleo[] }>("/v5/nucleos");
