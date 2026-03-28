/**
 * CONSTRUDATAMAX — Unified API Client
 *
 * Connects the React frontend (PALANTIR) to the FastAPI backend (V5 engine).
 * Uses VITE_API_URL env var in production (Render), proxied in dev via vite.config.ts.
 */

const BASE = import.meta.env.VITE_API_URL || '';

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
};

// ==================== Cost ====================
export const costApi = {
  quantitativos: (payload: Record<string, unknown>) =>
    post<unknown>('/api/cost/quantitativos', payload),
  bdi: (payload: Record<string, unknown>) => post<unknown>('/api/cost/bdi', payload),
  sinapi: () => get<unknown>('/api/cost/sinapi'),
  medicao: (payload: Record<string, unknown>) => post<unknown>('/api/cost/medicao', payload),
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
  landxml: (payload: Record<string, unknown> = {}) =>
    post<unknown>('/api/export/landxml', payload),
  msproject: (payload: Record<string, unknown> = {}) =>
    post<unknown>('/api/export/msproject', payload),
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

// ==================== Health ====================
export const healthApi = {
  check: () => get<{ ok: boolean }>('/health'),
};
