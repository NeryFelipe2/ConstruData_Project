// ============================================================================
// rdoEngine.ts — Motor RDO (MODULE 23)
// Relatório Diário de Obra — criar, editar, vincular a trechos
// ============================================================================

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
