/**
 * CONSTRUDATAMAX — Unified API Client
 *
 * Connects the React frontend (PALANTIR) to the FastAPI backend (V5 engine).
 * Uses VITE_API_URL env var in production (Render), proxied in dev via vite.config.ts.
 */

const FALLBACK_PROD_API_URL = 'https://construdata-project.onrender.com';
const BASE =
  import.meta.env.VITE_API_URL || (import.meta.env.PROD ? FALLBACK_PROD_API_URL : '');

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options?.headers },
    ...options,
  });
  if (!res.ok) {
    const err = await res.text().catch(() => res.statusText);
    throw new Error(`API ${res.status}: ${err}`);
  }
  return res.json();
}

function get<T>(path: string) {
  return request<T>(path);
}

function post<T>(path: string, body: unknown) {
  return request<T>(path, { method: 'POST', body: JSON.stringify(body) });
}

function patch<T>(path: string, body?: unknown) {
  return request<T>(path, { method: 'PATCH', body: body ? JSON.stringify(body) : undefined });
}

// ==================== NS ====================
export const nsApi = {
  list: (nucleo = '', status = '') =>
    get<{ items: unknown[] }>(`/api/ns?nucleo=${nucleo}&status=${status}`),
  get: (id: number) => get<unknown>(`/api/ns/${id}`),
  updateStatus: (id: number, status: string, data_referencia?: string) =>
    patch<unknown>(`/api/ns/${id}/status`, { status, data_referencia }),
};

// ==================== RDO ====================
export const rdoApi = {
  list: (nucleo = '') => get<{ items: unknown[] }>(`/api/rdo?nucleo=${nucleo}`),
  create: (payload: Record<string, unknown>) => post<unknown>('/api/rdo', payload),
  close: (id: number) => patch<unknown>(`/api/rdo/${id}/fechar`),
  whatsappConfig: (payload: Record<string, unknown>) =>
    post<unknown>('/api/rdo/whatsapp-config', payload),
  pdf: (id: number) => `${BASE}/api/rdo/${id}/pdf`,
};

// ==================== Campo / Dashboard ====================
export const campoApi = {
  dashboard: (nucleo = '') => get<unknown>(`/api/dashboard?nucleo=${nucleo}`),
  fotos: (nsId: number) => get<{ items: unknown[] }>(`/api/fotos/${nsId}`),
  curvaS: (nucleo = '') => get<unknown>(`/api/curva-s?nucleo=${nucleo}`),
  cronograma: (nucleo = '') => get<unknown>(`/api/cronograma?nucleo=${nucleo}`),
};

// ==================== Import ====================
export const importApi = {
  upload: async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`${BASE}/api/import/upload`, { method: 'POST', body: formData });
    if (!res.ok) throw new Error(`Upload failed: ${res.status}`);
    return res.json();
  },
  importNsV5: async (file: File, options?: { nucleo?: string; dataInicio?: string }) => {
    const formData = new FormData();
    formData.append('file', file);
    if (options?.nucleo) formData.append('nucleo', options.nucleo);
    if (options?.dataInicio) formData.append('data_inicio', options.dataInicio);
    const res = await fetch(`${BASE}/api/ns/importar`, { method: 'POST', body: formData });
    if (!res.ok) throw new Error(`Import failed: ${res.status}`);
    return res.json();
  },
  pipeline: (payload: Record<string, unknown>) =>
    post<unknown>('/api/import/pipeline', payload),
};

// ==================== Planning ====================
export const planningApi = {
  lps: (nucleo = '') => get<unknown>(`/api/planning/lps?nucleo=${nucleo}`),
  microplan: (nucleo: string) => get<unknown>(`/api/planning/microplan/${nucleo}`),
  scenarios: () => get<unknown>('/api/planning/scenarios'),
  os: (payload: Record<string, unknown>) => post<unknown>('/api/planning/os', payload),
  statusSummary: () => get<unknown>('/api/planning/status-summary'),
  analytics: (payload: Record<string, unknown> = {}) => post<unknown>('/api/ai/analytics', payload),
};

// ==================== Cost ====================
export const costApi = {
  quantitativos: (payload: Record<string, unknown>) =>
    post<unknown>('/api/cost/quantitativos', payload),
  bdi: (payload: Record<string, unknown>) => post<unknown>('/api/cost/bdi', payload),
  sinapi: () => get<unknown>('/api/cost/sinapi'),
  medicao: (payload: Record<string, unknown>) => post<unknown>('/api/cost/medicao', payload),
  gerarMedicao: (payload: Record<string, unknown>) => post<unknown>('/api/cronograma/medicao', payload),
};

// ==================== Contracts ====================
export const contractsApi = {
  list: () => get<{ items: unknown[]; motor_disponivel: boolean }>('/api/contracts'),
  create: (payload: Record<string, unknown>) => post<unknown>('/api/contracts', payload),
  activate: (id: number) => patch<unknown>(`/api/contracts/${id}/activate`),
  nucleos: (id: number) => get<{ contrato_id: number; nucleos: unknown[]; motor_disponivel: boolean }>(`/api/contracts/${id}/nucleos`),
};

// ==================== Export ====================
export const exportApi = {
  pdf: (type: string, payload: Record<string, unknown> = {}) =>
    post<unknown>(`/api/export/pdf/${type}`, payload),
  excel: (payload: Record<string, unknown> = {}) =>
    post<unknown>('/api/export/excel', payload),
  ifc: (payload: Record<string, unknown> = {}) =>
    post<unknown>('/api/export/ifc', payload),
  // Ponto 3: segmentos BIM como JSON (alimenta o viewer sem parsear IFC no browser)
  bimSegments: (nucleo = '') =>
    get<{ segments: unknown[]; count: number; motor_disponivel: boolean }>(
      `/api/export/bim-segments?nucleo=${nucleo}`,
    ),
  landxml: (payload: Record<string, unknown> = {}) =>
    post<unknown>('/api/export/landxml', payload),
  msproject: (payload: Record<string, unknown> = {}) =>
    post<unknown>('/api/export/msproject', payload),
  nts292: (payload: Record<string, unknown> = {}) =>
    post<unknown>('/api/export/nts292', payload),
};

// ==================== AI ====================
export const aiApi = {
  analyzePhoto: async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`${BASE}/api/ai/analyze-photo`, { method: 'POST', body: formData });
    if (!res.ok) throw new Error(`Photo analysis failed: ${res.status}`);
    return res.json();
  },
  assistant: (pergunta: string, contexto = '') => post<unknown>('/api/ai/assistant', { pergunta, contexto }),
  summary: (nucleo = '') => post<unknown>('/api/ai/summary', { nucleo }),
};

// ==================== Verificacao ====================
export const verificacaoApi = {
  rede: () => post<unknown>('/api/verificar/rede', {}),
  tubos: () => post<unknown>('/api/verificar/tubos', {}),
  dwg: () => post<unknown>('/api/verificar/dwg', {}),
  tipoRede: () => post<unknown>('/api/verificar/tipo-rede', {}),
  completo: () => post<unknown>('/api/verificar/completo', {}),
};

// ==================== Parametrico ====================
export const parametricoApi = {
  resumo: () => get<unknown>('/api/parametrico/resumo'),
  alertas: () => get<unknown>('/api/parametrico/alertas'),
  moverPV: (nome: string, novo_x: number, novo_y: number) =>
    post<unknown>('/api/parametrico/mover-pv', { nome, novo_x, novo_y }),
  alterarCota: (nome: string, ct?: number, cf?: number) =>
    post<unknown>('/api/parametrico/alterar-cota', { nome, ct, cf }),
  alterarDN: (trecho_idx: number, novo_dn: number) =>
    post<unknown>('/api/parametrico/alterar-dn', { trecho_idx, novo_dn }),
  alterarMaterial: (trecho_idx: number, novo_material: string) =>
    post<unknown>('/api/parametrico/alterar-material', { trecho_idx, novo_material }),
  exportar: () => get<unknown>('/api/parametrico/exportar'),
  vizinhos: (pvNome: string) => get<unknown>(`/api/parametrico/vizinhos/${pvNome}`),
};

// ==================== Perdas ====================
export const perdasApi = {
  balancoHidrico: (payload: Record<string, unknown>) =>
    post<unknown>('/api/perdas/balanco-hidrico', payload),
  uarl: (payload: Record<string, unknown>) =>
    post<unknown>('/api/perdas/uarl', payload),
  ili: (perdas_reais_m3_ano: number, uarl_m3_ano: number) =>
    post<unknown>('/api/perdas/ili', { perdas_reais_m3_ano, uarl_m3_ano }),
  mapaRisco: (nucleo = '', pressao = 25) =>
    get<unknown>(`/api/perdas/mapa-risco?nucleo=${nucleo}&pressao=${pressao}`),
  analiseTroca: (payload: Record<string, unknown>) =>
    post<unknown>('/api/perdas/analise-troca', payload),
  dmas: (n_setores = 4) => get<unknown>(`/api/perdas/dmas?n_setores=${n_setores}`),
  relatorio: (nucleo = '', pressao = 25) =>
    get<unknown>(`/api/perdas/relatorio?nucleo=${nucleo}&pressao=${pressao}`),
  relatorioPdfUrl: (nucleo = '', pressao = 25) =>
    `${BASE}/api/perdas/relatorio/pdf?nucleo=${nucleo}&pressao=${pressao}`,
};

// ==================== Cronograma Macro ====================
export const cronogramaApi = {
  macro: (nucleos: Record<string, unknown>[], data_inicio = '2026-04-01') =>
    post<unknown>('/api/cronograma/macro', { nucleos, data_inicio }),
  porNS: (payload: Record<string, unknown>) =>
    post<unknown>('/api/cronograma/por-ns', payload),
  exportXml: (nucleos: Record<string, unknown>[], data_inicio = '2026-04-01') =>
    post<unknown>('/api/cronograma/macro/export/xml', { nucleos, data_inicio }),
  exportXer: (nucleos: Record<string, unknown>[], data_inicio = '2026-04-01') =>
    post<unknown>('/api/cronograma/macro/export/xer', { nucleos, data_inicio }),
  exportCsv: (nucleos: Record<string, unknown>[], data_inicio = '2026-04-01') =>
    post<unknown>('/api/cronograma/macro/export/csv', { nucleos, data_inicio }),
};

// ==================== OSE / Compras ====================
export const oseApi = {
  gerar: (ns_id: number, nucleo: string, cfg?: Record<string, unknown>) =>
    post<unknown>('/api/export/ose', { ns_id, nucleo, cfg }),
};

export const comprasApi = {
  gerar: (nucleo = '', formato: 'json' | 'xlsx' | 'html' = 'json') =>
    post<unknown>('/api/export/compras', { nucleo, formato }),
};

// ==================== ML Classificador ====================
export const mlApi = {
  classificar: (nucleo = '') =>
    post<unknown>('/api/ml/classificar-trechos', { nucleo }),
  treinar: () =>
    post<unknown>('/api/ml/treinar-modelo', {}),
  salvarDecisoes: (nucleo: string, checkstates: boolean[]) =>
    post<unknown>('/api/ml/salvar-decisoes', { nucleo, checkstates }),
};

// ==================== GIS (Ponto 1) ====================
export const gisApi = {
  center: () =>
    get<{ lat: number; lng: number; pv_count: number; source: string }>('/api/gis/center'),
}

// ==================== WhatsApp Closed-Loop (Ponto 4) ====================
export const whatsappApi = {
  simular: (from: string, text: string) =>
    post<{ status: string; ns_id?: string; msg: string }>('/api/whatsapp/simular', { from, text }),
}

// ==================== Health ====================
export const healthApi = {
  check: () => get<{ ok: boolean }>('/health'),
};
