// ============================================================================
// types.ts — Modelo de dados do Módulo de Planejamento
// Baseado no PRD ConstruData Planejamento v1
// ============================================================================

export interface TrechoPlano {
  id: string;
  nome?: string;
  codigo?: string;
  rede?: 'Esgoto' | 'Água' | 'Drenagem';
  frente?: string;
  lote?: string;
  rua?: string;
  comp_m: number;
  dn_mm?: number;    // default 200
  prof_m?: number;   // default 1.0
  pv_ini?: string;
  pv_fim?: string;
  ct_ini?: number;
  ct_fim?: number;
}

export interface ConfigEquipe {
  n_equipes: number;
  encarregado?: number;       // default 1
  oficiais?: number;          // default 2
  ajudantes?: number;         // default 4
  operador?: number;          // default 1
  prof_max_manual?: number;   // default 1.25m
  equipamentos?: string[];    // ['retroescavadeira', 'compactador', ...]
}

export interface ConfigCalendario {
  data_inicio: string;        // "YYYY-MM-DD"
  horas_dia?: number;         // default 8
  dias_semana?: number[];     // [1,2,3,4,5] = seg a sex (0=dom, 6=sab)
  feriados?: Array<{ data: string; nome: string }>;
}

export interface ServicoProdutividade {
  servico: string;
  unidade: string;
  prod_dia: number;
  fonte: 'SINAPI' | 'SEINFRA' | 'TCPO' | 'Manual';
}

export interface AlertaItem {
  tipo: string;
  msg: string;
  trecho?: string;
}

export interface GanttTask {
  id: string;
  name: string;
  start: string;              // "YYYY-MM-DD"
  end: string;                // "YYYY-MM-DD"
  progress: number;           // 0-100
  dependencies: string[];
  custom_class?: string;
  // Metadados para tooltip / exportação
  _equipe?: number;
  _comp_m?: number;
  _duracao?: number;
  _prod_ajustada?: number;
  _alertas?: AlertaItem[];
}

export interface ScheduleResumo {
  total_trechos: number;
  total_metros: number;
  total_dias_uteis: number;
  data_inicio: string;
  data_termino_prevista: string | null;
  n_equipes: number;
  prod_media_dia: number;
}

export interface CurvaSPoint {
  data: string;               // "YYYY-MM-DD"
  planejado: number;          // metros acumulados planejados
  executado: number;          // metros acumulados executados (0 por padrão)
}

export interface InverseResult {
  dias_disponiveis: number;
  total_metros: number;
  viavel: boolean;
  // quando fixar === 'equipes':
  n_equipes?: number;
  metros_dia_necessarios?: number;
  // quando fixar === 'metros':
  metros_dia?: number;
  equipes_necessarias?: number;
}

export const DEFAULT_PRODUTIVIDADES: ServicoProdutividade[] = [
  { servico: 'Assentamento',         unidade: 'm',  prod_dia: 35, fonte: 'SEINFRA' },
  { servico: 'Reaterro compactado',  unidade: 'm³', prod_dia: 25, fonte: 'SINAPI'  },
  { servico: 'Escoramento',          unidade: 'm²', prod_dia: 15, fonte: 'TCPO'    },
  { servico: 'Lastro de brita',      unidade: 'm³', prod_dia: 20, fonte: 'SINAPI'  },
  { servico: 'Escavação',            unidade: 'm³', prod_dia: 30, fonte: 'SINAPI'  },
  { servico: 'Pavimentação',         unidade: 'm²', prod_dia: 40, fonte: 'SINAPI'  },
];

export const DEFAULT_EQUIPE: ConfigEquipe = {
  n_equipes: 2,
  encarregado: 1,
  oficiais: 2,
  ajudantes: 4,
  operador: 1,
  prof_max_manual: 1.25,
  equipamentos: ['retroescavadeira', 'compactador'],
};
