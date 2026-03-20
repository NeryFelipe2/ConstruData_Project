// ============================================================================
// projectStore.ts — Store Global (Zustand)
// Fonte única de verdade para toda a plataforma
// ============================================================================

// NOTA: Este store usa a API do Zustand. Para funcionar, instalar:
// npm install zustand

import {
  Trecho, Nucleo, MaterialItem, LPSEntry, OrdemServico,
  MedicaoContratual, ConfigProjeto, CONFIG_PADRAO, RawImport, Premissa,
} from '../types/core';
import { executarPipeline, recalcularTrecho, PipelineResult } from '../pipeline/autoPipeline';
import { SemanaGantt } from '../engines/scheduleEngine';
import { parseUniversal } from '../parsers/universalParser';

export interface ProjectState {
  // ── Dados ──
  projeto: ConfigProjeto;
  trechos: Trecho[];
  nucleos: Nucleo[];
  materiais: MaterialItem[];
  lps: LPSEntry[];
  ordensServico: OrdemServico[];
  medicaoContratual: MedicaoContratual[];
  semanas: SemanaGantt[];
  premissas: Premissa[];

  // ── Status ──
  carregando: boolean;
  etapaPipeline: string;
  erros: string[];

  // ── Resumo ──
  resumo: PipelineResult['resumo'] | null;
  ganttFinanceiro: PipelineResult['ganttFin'];
  heatmap: PipelineResult['heatmap'];

  // ── Actions ──
  importarArquivo: (conteudo: string | ArrayBuffer, nomeArquivo: string) => Promise<void>;
  importarRaw: (raw: RawImport) => void;
  recalcularTudo: () => void;
  editarTrecho: (id: string, campos: Partial<Trecho>) => void;
  editarConfig: (cfg: Partial<ConfigProjeto>) => void;
  editarPreco: (campo: keyof ConfigProjeto['precos'], valor: number) => void;
  atualizarExecucao: (trechoId: string, metros: number, status: Trecho['statusExec']) => void;
  adicionarRDO: (trechoId: string, rdoId: string) => void;
  aprovarMedicao: (medicaoId: string) => void;
  limparProjeto: () => void;
}

// Estado inicial
const ESTADO_INICIAL = {
  projeto: CONFIG_PADRAO,
  trechos: [],
  nucleos: [],
  materiais: [],
  lps: [],
  ordensServico: [],
  medicaoContratual: [],
  semanas: [],
  premissas: gerarPremissasPadrao(),
  carregando: false,
  etapaPipeline: '',
  erros: [],
  resumo: null,
  ganttFinanceiro: [],
  heatmap: [],
};

/**
 * Cria o store Zustand.
 *
 * Uso:
 *   import create from 'zustand';
 *   const useProjectStore = create<ProjectState>(createProjectStore);
 *
 * Ou sem Zustand (standalone):
 *   const store = createProjectStore(setState, getState, api);
 */
export function createProjectStore(
  set: (partial: Partial<ProjectState>) => void,
  get: () => ProjectState,
  _api: any
): ProjectState {
  return {
    ...ESTADO_INICIAL,

    async importarArquivo(conteudo, nomeArquivo) {
      set({ carregando: true, etapaPipeline: 'Parsing...', erros: [] });
      try {
        const raw = await parseUniversal(conteudo, nomeArquivo);
        get().importarRaw(raw);
      } catch (e: any) {
        set({ carregando: false, erros: [e.message] });
      }
    },

    importarRaw(raw: RawImport) {
      set({ carregando: true, etapaPipeline: 'Executando pipeline...', erros: [] });
      try {
        const result = executarPipeline(raw, get().projeto);
        set({
          trechos: result.trechos,
          nucleos: result.nucleos,
          materiais: result.materiais,
          lps: result.lps,
          ordensServico: result.ordensServico,
          medicaoContratual: result.medicaoContratual,
          semanas: result.semanas,
          ganttFinanceiro: result.ganttFin,
          heatmap: result.heatmap,
          resumo: result.resumo,
          carregando: false,
          etapaPipeline: 'Concluído',
        });
      } catch (e: any) {
        set({ carregando: false, erros: [e.message] });
      }
    },

    recalcularTudo() {
      const state = get();
      if (state.trechos.length === 0) return;

      const raw: RawImport = {
        trechos: state.trechos.map(t => ({
          pvInicio: t.pvInicio, pvFim: t.pvFim, nomeRua: t.nomeRua,
          comprimento_m: t.comprimento_m, dn_mm: t.dn_mm, material: t.material,
          profInicio_m: t.profInicio_m, profFim_m: t.profFim_m,
          cotaTerrenoInicio: t.cotaTerrenoInicio, cotaTerrenoFim: t.cotaTerrenoFim,
          cotaFundoInicio: t.cotaFundoInicio, cotaFundoFim: t.cotaFundoFim,
          tipoPavimento: t.tipoPavimento, area: t.area, nucleoTag: t.nucleoTag,
          coordX_inicio: t.coordX_inicio, coordY_inicio: t.coordY_inicio,
          coordX_fim: t.coordX_fim, coordY_fim: t.coordY_fim,
        })),
        nucleos: state.nucleos.map(n => ({
          tag: n.tag, nome: n.nome, setor: n.setor, municipio: n.municipio,
          ligAgua: n.ligAgua, ligEsgoto: n.ligEsgoto, domicilios: n.domicilios,
        })),
        formato: 'recalculo',
        arquivo: 'recalculo',
      };

      state.importarRaw(raw);
    },

    editarTrecho(id, campos) {
      const state = get();
      const idx = state.trechos.findIndex(t => t.id === id);
      if (idx < 0) return;

      const trecho = { ...state.trechos[idx], ...campos };
      const atualizado = recalcularTrecho(trecho, state.trechos, state.projeto);

      const novosTrechos = [...state.trechos];
      novosTrechos[idx] = atualizado;
      set({ trechos: novosTrechos });
    },

    editarConfig(cfg) {
      const novoConfig = { ...get().projeto, ...cfg };
      set({ projeto: novoConfig });
      get().recalcularTudo();
    },

    editarPreco(campo, valor) {
      const novosPrecos = { ...get().projeto.precos, [campo]: valor };
      get().editarConfig({ precos: novosPrecos });
    },

    atualizarExecucao(trechoId, metros, status) {
      const state = get();
      const idx = state.trechos.findIndex(t => t.id === trechoId);
      if (idx < 0) return;

      const trecho = { ...state.trechos[idx] };
      trecho.metrosExecutados = metros;
      trecho.statusExec = status;
      trecho.pctConcluido = trecho.comprimento_m > 0 ? Math.round(metros / trecho.comprimento_m * 100) : 0;

      if (status === 'em_andamento' && !trecho.dataInicioReal) {
        trecho.dataInicioReal = new Date().toISOString().split('T')[0];
      }
      if (status === 'concluido') {
        trecho.dataFimReal = new Date().toISOString().split('T')[0];
        trecho.pctConcluido = 100;
      }

      const novosTrechos = [...state.trechos];
      novosTrechos[idx] = trecho;
      set({ trechos: novosTrechos });
    },

    adicionarRDO(trechoId, rdoId) {
      const state = get();
      const idx = state.trechos.findIndex(t => t.id === trechoId);
      if (idx < 0) return;
      const trecho = { ...state.trechos[idx] };
      trecho.rdoIds = [...trecho.rdoIds, rdoId];
      const novosTrechos = [...state.trechos];
      novosTrechos[idx] = trecho;
      set({ trechos: novosTrechos });
    },

    aprovarMedicao(medicaoId) {
      const state = get();
      const novosTrechos = state.trechos.map(t => ({
        ...t,
        medicoes: t.medicoes.map(m =>
          m.id === medicaoId ? { ...m, aprovado: true, dataAprovacao: new Date().toISOString().split('T')[0] } : m
        ),
      }));
      set({ trechos: novosTrechos });
    },

    limparProjeto() {
      set(ESTADO_INICIAL);
    },
  };
}

// ── Premissas padrão ─────────────────────────────────────────────────────

function gerarPremissasPadrao(): Premissa[] {
  return [
    { parametro: 'Metros de rede por ligação', valor: 6, unidade: 'm/lig', norma: 'SABESP', editavel: true },
    { parametro: 'Produtividade equipe/dia', valor: 6, unidade: 'm/eq/dia', norma: 'SABESP', editavel: true },
    { parametro: 'Dias úteis por mês', valor: 22, unidade: 'dias', norma: 'SABESP', editavel: true },
    { parametro: 'BDI', valor: 25, unidade: '%', norma: 'TCU 2622/2013', editavel: true },
    { parametro: 'Largura mínima vala', valor: 0.80, unidade: 'm', norma: 'NBR 9649', editavel: true },
    { parametro: 'Profundidade mínima', valor: 0.60, unidade: 'm', norma: 'NBR 9649', editavel: false },
    { parametro: 'Lastro areia', valor: 0.10, unidade: 'm', norma: 'NBR 9649', editavel: true },
    { parametro: 'Envoltório areia', valor: 0.30, unidade: 'm', norma: 'NBR 9649', editavel: true },
    { parametro: 'Dreno brita', valor: 0.20, unidade: 'm', norma: 'SABESP', editavel: true },
    { parametro: 'Fator empolamento', valor: 1.30, unidade: '×', norma: 'DNIT', editavel: true },
    { parametro: 'Espessura BGS', valor: 0.15, unidade: 'm', norma: 'DNIT 006/2003', editavel: true },
    { parametro: 'Espessura CBUQ', valor: 0.05, unidade: 'm', norma: 'DNIT 031/2004', editavel: true },
    { parametro: 'PV diâmetro', valor: 1.20, unidade: 'm', norma: 'SABESP', editavel: false },
    { parametro: 'Velocidade mínima', valor: 0.60, unidade: 'm/s', norma: 'NBR 9649', editavel: false },
    { parametro: 'Tensão trativa mínima', valor: 1.0, unidade: 'Pa', norma: 'NBR 9649', editavel: false },
    { parametro: 'Lâmina máxima y/D', valor: 75, unidade: '%', norma: 'NBR 9649', editavel: false },
  ];
}
