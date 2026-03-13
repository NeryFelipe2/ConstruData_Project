/**
 * api.ts — ConstruData v15
 * Todos os endpoints do backend Flask, tipados em TypeScript.
 * O Vite proxy redireciona /api/* → porta 5001 automaticamente.
 *
 * Uso nos componentes:
 *   import { apiUpload, apiQuantitativos, apiGerarExcel } from '@/lib/api'
 */

const BASE = "/api";

// ─── helpers ────────────────────────────────────────────────────────────────

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as any).erro || res.statusText);
  }
  return res.json();
}

async function get<T>(path: string, params?: Record<string, string>): Promise<T> {
  const url = params
    ? `${BASE}${path}?${new URLSearchParams(params)}`
    : `${BASE}${path}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(res.statusText);
  return res.json();
}

// ─── tipos ──────────────────────────────────────────────────────────────────

export interface TrechoAPI {
  montante: string;
  jusante: string;
  extensao: number;
  dn: number;
  material?: string;
  declividade?: number;
  profundidade?: number;
  cotaTerrenoMontante?: number;
  cotaTerrenoJusante?: number;
  cotaFundoMontante?: number;
  cotaFundoJusante?: number;
  nomeRua?: string;
  bacia?: string;
  [key: string]: unknown;
}

export interface QuantResult {
  profMont: number; profJus: number; profMed: number;
  largVala: number; die: number;
  escavacao: number; lastro: number; envoltorio: number;
  brita: number; reaterro: number;
  asfalto: number; passeio: number; bgs: number; cbuq: number;
  escPV: number; concPV: number;
  custoSub: number; custoBDI: number;
  velManning: number; tauPa: number;
  okHidro: boolean; alertas: string[];
  declividade: number;
}

export interface HidroResult {
  ok: boolean;
  vel: number; yd: number; tt: number; qf: number;
  ok_vel: boolean; ok_tau: boolean;
}

export interface BDIResult {
  ok: boolean; bdi: number; status: string;
  faixa_tcu: string; formula: string;
}

export interface LogEntry {
  ts: string; nivel: string; msg: string;
}

export interface UploadResult {
  ok: boolean; fonte: string;
  trechos: TrechoAPI[]; tubos: number;
}

// ─── endpoints ──────────────────────────────────────────────────────────────

/** Testa conexão com o backend */
export const apiStatus = (): Promise<boolean> =>
  fetch(`${BASE}/sinapi`, { signal: AbortSignal.timeout(2000) })
    .then((r) => r.ok)
    .catch(() => false);

/** Upload DXF / CSV / XLSX → trechos normalizados */
export async function apiUpload(file: File): Promise<UploadResult> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(`${BASE}/upload`, { method: "POST", body: fd });
  if (!res.ok) throw new Error("Upload falhou: HTTP " + res.status);
  return res.json();
}

/** Hidráulica Manning + tensão trativa NBR 9649 */
export const apiHidraulica = (
  dn: number, declividade: number, n: number, q: number
) => post<HidroResult>("/hidraulica", { dn, declividade, n, q });

/** Quantitativos de vala, berço, reaterro, pavimentação, PV e custo */
export const apiQuantitativos = (
  trechos: TrechoAPI[], cfg?: Record<string, unknown>
) => post<{ ok: boolean; results: QuantResult[] }>("/quantitativos", { trechos, cfg });

/** Cronograma sequencial com dias úteis e equipes */
export const apiCronograma = (
  trechos: TrechoAPI[], cfg?: Record<string, unknown>
) => post<{ ok: boolean; dias: number; equipes: number; items: unknown[] }>(
  "/cronograma", { trechos, cfg }
);

/** BDI — fórmula TCU Acórdão 2622/2013 */
export const apiBDI = (params: {
  ac?: number; sg?: number; ri?: number; df?: number; l?: number; t?: number;
}) => post<BDIResult>("/bdi", params);

/** Validação ABNT NBR 9649 trecho a trecho */
export const apiValidar = (trechos: TrechoAPI[]) =>
  post<{ ok: boolean; nErros: number; nAvisos: number; resultados: unknown[] }>(
    "/validar", { trechos }
  );

/** OS SANEPAR completa (port do engine.ts calcOSE) */
export const apiCalcularOS = (data: unknown) =>
  post<{ ok: boolean; result: unknown }>("/calcular_os", data);

/** Gera Excel 10 abas e dispara download automático */
export async function apiGerarExcel(
  trechos: TrechoAPI[], cfg?: Record<string, unknown>
): Promise<void> {
  const res = await fetch(`${BASE}/gerar_excel`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ trechos, cfg }),
  });
  if (!res.ok) throw new Error("Erro ao gerar Excel: HTTP " + res.status);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "ConstruData_v15.xlsx";
  a.click();
  URL.revokeObjectURL(url);
}

/** CRUD trechos — persistência no servidor */
export const apiGetTrechos  = () => get<TrechoAPI[]>("/trechos");
export const apiSaveTrechos = (trechos: TrechoAPI[]) =>
  post<{ ok: boolean; n: number }>("/trechos", trechos);

/** Logs do backend (últimas 100 entradas) */
export const apiLogs = () => get<{ logs: LogEntry[] }>("/logs");

/** Tabela SINAPI SP 2025 */
export const apiSinapi = (q?: string) =>
  get<unknown[]>("/sinapi", q ? { q } : undefined);

/** Config global da obra */
export const apiGetConfig  = () => get<Record<string, unknown>>("/config");
export const apiSaveConfig = (cfg: Record<string, unknown>) =>
  post<{ ok: boolean }>("/config", cfg);

/** Downloads de scripts AutoLISP e Global Mapper */
export const apiExportarLisp = () => window.open(`${BASE}/exportar_lisp`, "_blank");
export const apiExportarGms  = () => window.open(`${BASE}/exportar_gms`,  "_blank");
export const apiExportarCSV  = (trechos: TrechoAPI[]) =>
  post<unknown>("/exportar_csv", trechos);
