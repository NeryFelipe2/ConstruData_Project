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

interface NSState {
  notas: NotaServico[];
  selectedNS: NotaServico | null;
  loading: boolean;
  nucleo: string;
  statusFilter: string;
  
  // Actions
  fetchNS: (nucleo?: string, status?: string) => Promise<void>;
  selectNS: (ns: NotaServico | null) => void;
  updateStatus: (id: number, status: string, data_referencia?: string) => Promise<void>;
  setNucleo: (nucleo: string) => void;
  setStatusFilter: (status: string) => void;
}

export const useNSStore = create<NSState>((set, get) => ({
  notas: [],
  selectedNS: null,
  loading: false,
  nucleo: '',
  statusFilter: '',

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

  selectNS: (ns) => set({ selectedNS: ns }),

  updateStatus: async (id, status, data_referencia) => {
    try {
      const response = await fetch(`/api/ns/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, data_referencia }),
      });
      
      if (!response.ok) throw new Error('Erro ao atualizar status');
      
      const updated = await response.json();
      set((state) => ({
        notas: state.notas.map((ns) => ns.id === id ? updated : ns),
        selectedNS: state.selectedNS?.id === id ? updated : state.selectedNS,
      }));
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
}));
