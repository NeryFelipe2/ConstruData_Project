// ============================================================================
// rdoApi.ts — Frontend integration with backend RDO API
// Exports PDF, Excel, CSV reports and syncs medicoes to the server
// ============================================================================

import type { MedicaoTrecho } from '@/store/useProjectStore';

const API = import.meta.env.VITE_API_URL || 'https://construdata-api.onrender.com';

export interface RDOReportConfig {
  titulo?: string;
  obra?: string;
  contrato?: string;
  empresa?: string;
  responsavel?: string;
  dataInicio?: string;
  dataFim?: string;
  incluirFotos?: boolean;
  incluirGrafico?: boolean;
}

// ── Helper: download blob as file ──
function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ── Export RDO as PDF ──
export async function exportRDOPdf(
  medicoes: MedicaoTrecho[],
  config: RDOReportConfig = {},
): Promise<Blob> {
  const res = await fetch(`${API}/api/rdo/relatorio/pdf`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ medicoes, ...config }),
  });

  if (!res.ok) {
    throw new Error(`Erro ao gerar PDF: ${res.status} ${res.statusText}`);
  }

  return res.blob();
}

// ── Export RDO as Excel (XLSX) ──
export async function exportRDOXlsx(
  medicoes: MedicaoTrecho[],
  config: RDOReportConfig = {},
): Promise<Blob> {
  const res = await fetch(`${API}/api/rdo/relatorio/xlsx`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ medicoes, ...config }),
  });

  if (!res.ok) {
    throw new Error(`Erro ao gerar Excel: ${res.status} ${res.statusText}`);
  }

  return res.blob();
}

// ── Export RDO as CSV ──
export async function exportRDOCsv(
  medicoes: MedicaoTrecho[],
  config: RDOReportConfig = {},
): Promise<Blob> {
  const res = await fetch(`${API}/api/rdo/relatorio/csv`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ medicoes, ...config }),
  });

  if (!res.ok) {
    throw new Error(`Erro ao gerar CSV: ${res.status} ${res.statusText}`);
  }

  return res.blob();
}

// ── Sync medicoes to backend (with offline queue support) ──
export async function syncMedicoes(medicoes: MedicaoTrecho[]): Promise<{ synced: number; errors: number }> {
  try {
    const res = await fetch(`${API}/api/rdo/medicoes/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ medicoes }),
    });

    if (!res.ok) {
      throw new Error(`Erro ao sincronizar: ${res.status}`);
    }

    const data = await res.json();
    // Clear pending sync queue on success
    localStorage.removeItem('construdata-pending-sync');
    return { synced: data.synced || medicoes.length, errors: 0 };
  } catch (err) {
    // Queue for offline sync
    queueForSync(medicoes);
    throw err;
  }
}

// ── Queue medicoes for background sync (offline support) ──
function queueForSync(medicoes: MedicaoTrecho[]) {
  try {
    const existing = localStorage.getItem('construdata-pending-sync');
    const queue: MedicaoTrecho[] = existing ? JSON.parse(existing) : [];
    // Merge, avoiding duplicates by id
    const existingIds = new Set(queue.map(m => m.id));
    for (const m of medicoes) {
      if (!existingIds.has(m.id)) {
        queue.push(m);
      }
    }
    localStorage.setItem('construdata-pending-sync', JSON.stringify(queue));

    // Request background sync if available
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready.then(reg => {
        if ('sync' in reg) {
          (reg as any).sync.register('sync-medicoes').catch(() => {});
        }
      });
    }
  } catch {
    // Storage full or unavailable
  }
}

// ── Convenience: export + auto-download ──
export async function downloadRDOPdf(medicoes: MedicaoTrecho[], config: RDOReportConfig = {}): Promise<void> {
  const blob = await exportRDOPdf(medicoes, config);
  const date = new Date().toISOString().slice(0, 10);
  downloadBlob(blob, `RDO_${config.obra || 'relatorio'}_${date}.pdf`);
}

export async function downloadRDOXlsx(medicoes: MedicaoTrecho[], config: RDOReportConfig = {}): Promise<void> {
  const blob = await exportRDOXlsx(medicoes, config);
  const date = new Date().toISOString().slice(0, 10);
  downloadBlob(blob, `RDO_${config.obra || 'relatorio'}_${date}.xlsx`);
}

export async function downloadRDOCsv(medicoes: MedicaoTrecho[], config: RDOReportConfig = {}): Promise<void> {
  const blob = await exportRDOCsv(medicoes, config);
  const date = new Date().toISOString().slice(0, 10);
  downloadBlob(blob, `RDO_${config.obra || 'relatorio'}_${date}.csv`);
}
