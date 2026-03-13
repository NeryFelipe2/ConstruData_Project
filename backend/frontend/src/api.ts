// api.ts — ConstruData v15 · Camada de comunicação com o backend Flask
// Todos os endpoints do construdata_backend.py mapeados aqui

const BASE = '/api'

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ erro: res.statusText }))
    throw new Error(err.erro || res.statusText)
  }
  return res.json()
}

async function get<T>(path: string, params?: Record<string, string>): Promise<T> {
  const url = params
    ? `${BASE}${path}?${new URLSearchParams(params)}`
    : `${BASE}${path}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(res.statusText)
  return res.json()
}

// ── Tipos básicos ────────────────────────────────────────────────────────────

export interface Trecho {
  montante: string
  jusante: string
  extensao: number
  dn: number
  declividade: number
  profundidade?: number
  material?: string
  [key: string]: unknown
}

export interface HidroResult {
  ok: boolean
  qf: number; vel: number; tt: number; yd: number
  ok_vel: boolean; ok_tau: boolean
  [key: string]: unknown
}

export interface QuantResult {
  ok: boolean
  results: Array<Record<string, number>>
}

export interface BDIResult {
  ok: boolean; bdi: number; status: string; faixa_tcu: string
}

export interface LogEntry { ts: string; nivel: string; msg: string }

// ── API calls ────────────────────────────────────────────────────────────────

/** Status do backend — /api/logs sempre retorna 200 */
export const apiStatus = () => get<{ logs: unknown[] }>('/logs')

/** Upload DXF / CSV / XLSX → retorna trechos parseados */
export async function apiUpload(file: File) {
  const fd = new FormData()
  fd.append('file', file)
  const res = await fetch(`${BASE}/upload`, { method: 'POST', body: fd })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ erro: res.statusText }))
    throw new Error(err.erro || res.statusText)
  }
  return res.json() as Promise<{ ok: boolean; trechos: Trecho[]; tubos: number; fonte: string }>
}

/** Cálculo hidráulico Manning + NBR 9649 */
export const apiHidraulica = (dn: number, declividade: number, n: number, q: number) =>
  post<HidroResult>('/hidraulica', { dn, declividade, n, q })

/** Quantitativos de vala, berço, PV, reaterro */
export const apiQuantitativos = (trechos: Trecho[], cfg?: Record<string, number>) =>
  post<QuantResult>('/quantitativos', { trechos, cfg })

/** Cronograma sequencial com dias úteis */
export const apiCronograma = (trechos: Trecho[], cfg?: Record<string, unknown>) =>
  post<{ ok: boolean; dias: number; equipes: number; [k: string]: unknown }>('/cronograma', { trechos, cfg })

/** Orçamento BDI TCU Acórdão 2622/2013 */
export const apiBDI = (params: { ac?: number; sg?: number; ri?: number; df?: number; l?: number; t?: number }) =>
  post<BDIResult>('/bdi', params)

/** Validações ABNT NBR 9649 */
export const apiValidar = (trechos: Trecho[]) =>
  post<{ ok: boolean; nErros: number; nAvisos: number; resultados: unknown[] }>('/validar', { trechos })

/** Calcular OS SANEPAR completa */
export const apiCalcularOS = (data: unknown) =>
  post<{ ok: boolean; result: unknown }>('/calcular_os', data)

/** Gerar Excel 10 abas — retorna download direto */
export async function apiGerarExcel(trechos: Trecho[], cfg?: Record<string, unknown>) {
  const res = await fetch(`${BASE}/gerar_excel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trechos, cfg }),
  })
  if (!res.ok) throw new Error('Erro ao gerar Excel')
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = 'ConstruData_v15.xlsx'; a.click()
  URL.revokeObjectURL(url)
}

/** CRUD trechos (persiste no servidor) */
export const apiGetTrechos = () => get<Trecho[]>('/trechos')
export const apiSaveTrechos = (trechos: Trecho[]) => post<{ ok: boolean; n: number }>('/trechos', trechos)

/** Logs do backend */
export const apiLogs = () => get<{ logs: LogEntry[] }>('/logs')

/** Tabela SINAPI */
export const apiSinapi = (q?: string) => get<unknown[]>('/sinapi', q ? { q } : undefined)

/** Config da obra */
export const apiGetConfig = () => get<Record<string, unknown>>('/config')
export const apiSaveConfig = (cfg: Record<string, unknown>) =>
  post<{ ok: boolean }>('/config', cfg)

/** Download LISP / GMS */
export const apiExportarLisp = () => window.open(`${BASE}/exportar_lisp`, '_blank')
export const apiExportarGms  = () => window.open(`${BASE}/exportar_gms`,  '_blank')
