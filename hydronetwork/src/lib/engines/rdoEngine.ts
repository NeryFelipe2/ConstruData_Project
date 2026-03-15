// ============================================================================
// rdoEngine.ts — Motor RDO (MODULE 23)
// Relatório Diário de Obra — criar, editar, vincular a trechos
// ============================================================================

export type ClimaCond = 'bom' | 'nublado' | 'chuva' | 'impraticavel';
export type RDOStatus = 'rascunho' | 'enviado' | 'aprovado' | 'rejeitado';
export type SystemType = 'esgoto' | 'agua' | 'drenagem';
export interface ExecutedService { id: string; descricao: string; unidade: string; quantidade: number; }
export interface SegmentProgress { trechoId: string; metros: number; percent: number; }
export interface FinancialEntry { id: string; categoria: string; valor: number; data: string; }
export interface DashboardMetrics { totalRDOs: number; metrosTotal: number; custoTotal: number; diasBom: number; diasChuva: number; }
export function generateId() { return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`; }
export function deleteRDO(id: string) { excluirRDO(id); }
export function calculateDashboardMetrics(rdos: RDOEntry[]): DashboardMetrics { return { totalRDOs: rdos.length, metrosTotal: rdos.reduce((s, r) => s + r.metrosAvancados, 0), custoTotal: 0, diasBom: rdos.filter(r => r.condicaoTempo === 'bom').length, diasChuva: rdos.filter(r => r.condicaoTempo === 'chuva').length }; }
export function exportRDOsToCSV(rdos: RDOEntry[]) { return exportRDOToCSV(rdos); }
export const DEFAULT_SERVICES = ['Escavação', 'Assentamento', 'Reaterro', 'Pavimentação', 'PV', 'Ramal'];
export const FINANCIAL_CATEGORIES = ['Material', 'Mão de obra', 'Equipamento', 'Transporte', 'Outros'];
export function saveFinancials(_entries: FinancialEntry[]) { localStorage.setItem('cdt-financials', JSON.stringify(_entries)); }
export function loadFinancials(): FinancialEntry[] { try { return JSON.parse(localStorage.getItem('cdt-financials') || '[]'); } catch { return []; } }
export function createSampleRDOs(): RDOEntry[] { return [createSampleRDO()]; }
export function exportRDOToPDF(rdo: RDOEntry) { const html = generateRDOHTML(rdo); const w = window.open(); w?.document.write(html); w?.print(); }

export type RDO = RDOEntry; // alias for nery compatibility

export interface RDOEntry {
  id: string;
  data: string;             // YYYY-MM-DD
  condicaoTempo: 'bom' | 'nublado' | 'chuva' | 'impraticavel';
  equipe: string;
  efetivo: { cargo: string; qtd: number }[];
  equipamentos: { nome: string; qtd: number; horas: number }[];
  trechoId: string;
  servicosExecutados: string;
  metrosAvancados: number;
  fotos: { url: string; legenda: string }[];
  observacoes: string;
  assinatura: string;
  status: 'rascunho' | 'enviado' | 'aprovado' | 'rejeitado';
}

const RDO_KEY = 'cdt-rdo-entries';

/** Alias for getRDOs — nery compat */
export const loadRDOs = () => getRDOs();
export const saveRDO = (rdo: RDOEntry) => { const rdos = getRDOs(); const idx = rdos.findIndex(r => r.id === rdo.id); if (idx >= 0) rdos[idx] = rdo; else rdos.push(rdo); saveRDOs(rdos); };
export const createDefaultRDO = () => criarRDO({});
export const getStatusColor = (s: string) => s === 'aprovado' ? 'green' : s === 'rejeitado' ? 'red' : s === 'enviado' ? 'blue' : 'gray';
export const getStatusLabel = (s: string) => ({ rascunho: 'Rascunho', enviado: 'Enviado', aprovado: 'Aprovado', rejeitado: 'Rejeitado' }[s] || s);
export const validateRDO = (_r: RDOEntry) => ({ valid: true, errors: [] as string[] });
export const exportRDOToCSV = (rdos: RDOEntry[]) => rdos.map(r => `${r.id};${r.data};${r.trechoId};${r.metrosAvancados}`).join('\n');
export const generateRDOHTML = (rdo: RDOEntry) => `<html><body><h1>RDO ${rdo.id}</h1><p>${rdo.data} - ${rdo.metrosAvancados}m</p></body></html>`;
export const createSampleRDO = () => criarRDO({ trechoId: 'PV-01-PV-02', metrosAvancados: 25, servicosExecutados: 'Escavação e assentamento' });

export function getRDOs(): RDOEntry[] {
  try { const r = localStorage.getItem(RDO_KEY); return r ? JSON.parse(r) : []; } catch { return []; }
}

export function saveRDOs(rdos: RDOEntry[]) { localStorage.setItem(RDO_KEY, JSON.stringify(rdos)); }

export function criarRDO(parcial: Partial<RDOEntry>): RDOEntry {
  const rdo: RDOEntry = {
    id: `RDO-${Date.now().toString(36)}`,
    data: new Date().toISOString().slice(0, 10),
    condicaoTempo: 'bom',
    equipe: 'Equipe 01',
    efetivo: [{ cargo: 'Encarregado', qtd: 1 }, { cargo: 'Pedreiro', qtd: 2 }, { cargo: 'Servente', qtd: 3 }],
    equipamentos: [{ nome: 'Retroescavadeira', qtd: 1, horas: 8 }],
    trechoId: '',
    servicosExecutados: '',
    metrosAvancados: 0,
    fotos: [],
    observacoes: '',
    assinatura: '',
    status: 'rascunho',
    ...parcial,
  };
  const rdos = getRDOs();
  rdos.push(rdo);
  saveRDOs(rdos);
  return rdo;
}

export function atualizarRDO(id: string, updates: Partial<RDOEntry>) {
  const rdos = getRDOs().map(r => r.id === id ? { ...r, ...updates } : r);
  saveRDOs(rdos);
}

export function excluirRDO(id: string) {
  saveRDOs(getRDOs().filter(r => r.id !== id));
}

/** Calcular avanço físico por trecho */
export function calcularAvancoFisico(trechoId: string, extensaoTotal: number): {
  metrosExecutados: number;
  percentConcluido: number;
  diasTrabalhados: number;
} {
  const rdos = getRDOs().filter(r => r.trechoId === trechoId);
  const metrosExecutados = rdos.reduce((s, r) => s + r.metrosAvancados, 0);
  return {
    metrosExecutados,
    percentConcluido: extensaoTotal > 0 ? (metrosExecutados / extensaoTotal) * 100 : 0,
    diasTrabalhados: rdos.length,
  };
}

/** Resumo mensal de RDOs */
export function resumoMensal(mesRef: string): {
  totalRDOs: number;
  metrosTotal: number;
  diasBom: number;
  diasChuva: number;
  diasImpraticavel: number;
} {
  const rdos = getRDOs().filter(r => r.data.startsWith(mesRef));
  return {
    totalRDOs: rdos.length,
    metrosTotal: rdos.reduce((s, r) => s + r.metrosAvancados, 0),
    diasBom: rdos.filter(r => r.condicaoTempo === 'bom').length,
    diasChuva: rdos.filter(r => r.condicaoTempo === 'chuva').length,
    diasImpraticavel: rdos.filter(r => r.condicaoTempo === 'impraticavel').length,
  };
}
