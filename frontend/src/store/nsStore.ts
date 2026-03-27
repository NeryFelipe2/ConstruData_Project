import { create } from 'zustand';

export interface NotaServico {
  id: number;
  seq: number;
  nucleo: string;
  pv_ini: string;
  pv_fim: string;
  ext_m: number | null;
  dn_mm: number | null;
  material: string | null;
  rua: string | null;
  status: 'PLANEJADA' | 'EM_EXECUCAO' | 'CONCLUIDA' | 'MEDIDA' | 'BLOQUEADA';
  data_inicio: string | null;
  data_fim: string | null;
  custo_previsto: number | null;
  custo_realizado: number | null;
  cadastro_ok: boolean;
  bm_numero: number | null;
  bm_valor: number | null;
  codigo?: string;
}

export interface RDO {
  id: number;
  data: string;
  numero: number | null;
  nucleo: string;
  responsavel: string | null;
  clima_manha: string | null;
  clima_tarde: string | null;
  observacoes: string | null;
  status: 'ABERTO' | 'FECHADO' | 'ASSINADO';
  total_custo: number;
  apontamentos_ns?: any[];
}

export interface WhatsAppSession {
  id: number;
  telefone: string;
  estado: string;
  nucleo: string | null;
  ns_id: number | null;
  ultima_mensagem: string | null;
  atualizado_em: string | null;
}

export interface NSDetail extends NotaServico {
  pvs: any[];
  trechos: any[];
  checklist: any[];
  fotos: any[];
  apontamentos: any[];
  rdos: RDO[];
  rdos_count: number;
  whatsapp: WhatsAppSession | null;
  kpi: {
    progresso_fisico: number;
    checklist_pct: number;
    rdos_vinculados: number;
    fotos_count: number;
    custo_previsto: number;
    custo_realizado: number;
    economia: number;
    economia_pct: number;
  };
  bim: {
    coords: any[];
    trechos_count: number;
    extensao_total: number;
  };
  cronograma: {
    data_inicio: string | null;
    data_fim: string | null;
    duracao_dias: number | null;
    status: string;
  };
}

interface NSState {
  notas: NotaServico[];
  selectedNS: NSDetail | null;
  loading: boolean;
  nucleo: string;
  statusFilter: string;
  activeTab: string;
  
  // Actions
  fetchNS: (nucleo?: string, status?: string) => Promise<void>;
  fetchNSDetail: (id: number) => Promise<void>;
  selectNS: (ns: NotaServico | null) => void;
  updateStatus: (id: number, status: string, data_referencia?: string) => Promise<void>;
  setNucleo: (nucleo: string) => void;
  setStatusFilter: (status: string) => void;
  setActiveTab: (tab: string) => void;
}

export const useNSStore = create<NSState>((set, get) => ({
  notas: [],
  selectedNS: null,
  loading: false,
  nucleo: '',
  statusFilter: '',
  activeTab: 'geral',

  fetchNS: async (nucleo = '', status = '') => {
    set({ loading: true });
    try {
      const params = new URLSearchParams();
      if (nucleo) params.set('nucleo', nucleo);
      if (status) params.set('status', status);
      
      const response = await fetch(`/api/ns?${params.toString()}`);
      const data = await response.json();
      set({ notas: data.items || [], loading: false });
    } catch (error) {
      console.error('Erro ao buscar NS:', error);
      set({ loading: false });
    }
  },

  fetchNSDetail: async (id: number) => {
    set({ loading: true });
    try {
      const response = await fetch(`/api/ns/${id}?completo=true`);
      const data = await response.json();
      set({ selectedNS: data, loading: false });
    } catch (error) {
      console.error('Erro ao buscar detalhe da NS:', error);
      set({ loading: false });
    }
  },

  selectNS: async (ns) => {
    set({ selectedNS: ns as NSDetail | null });
    if (ns && typeof ns === 'object' && 'id' in ns) {
      await get().fetchNSDetail(ns.id);
    }
  },

  updateStatus: async (id, status, data_referencia) => {
    try {
      const response = await fetch(`/api/ns/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, data_referencia }),
      });
      
      if (!response.ok) throw new Error('Erro ao atualizar status');
      
      const updated = await response.json();
      
      // Atualiza na lista e no detalhe
      set((state) => ({
        notas: state.notas.map((n) => n.id === id ? { ...n, ...updated } : n),
        selectedNS: state.selectedNS?.id === id ? { ...state.selectedNS, ...updated } : state.selectedNS,
      }));
      
      // Recarrega detalhe completo
      if (get().selectedNS?.id === id) {
        await get().fetchNSDetail(id);
      }
    } catch (error) {
      console.error('Erro ao atualizar status:', error);
      throw error;
    }
  },

  setNucleo: (nucleo) => {
    set({ nucleo });
    get().fetchNS(nucleo, get().statusFilter);
  },

  setStatusFilter: (status) => {
    set({ statusFilter: status });
    get().fetchNS(get().nucleo, status);
  },

  setActiveTab: (tab) => set({ activeTab: tab }),
}));
