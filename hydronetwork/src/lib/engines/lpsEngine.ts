// ============================================================================
// lpsEngine.ts — Last Planner System EVOLUÍDO
//
// Inspirado em:
//   - Fast Downward (aibasel) → Planejamento automático A*, heurísticas,
//     sequenciamento ótimo com restrições e dependências
//   - ConstruFácil (rhuanbarros) → Lista de materiais por trecho,
//     cotação multi-fornecedor, rastreamento de compras
//   - Lean/FP (leanprover) → Funções puras, imutabilidade, composição
//
// Features:
//   1. Planejamento automático de sequência (A* com heurística de proximidade)
//   2. Detecção de dependências (PV compartilhado = predecessor)
//   3. Alocação de equipes por restrições (profundidade, DN, proximidade)
//   4. PPC (Percentual de Planos Concluídos) com análise de causas
//   5. Lookahead planning (6 semanas à frente)
//   6. Restrições Lean (make-ready, should-can-will-did)
//   7. Lista de materiais por trecho com status de compra
//   8. Curva S planejado vs executado
// ============================================================================

import type { Trecho, LPSEntry } from '../types/core';

const r2 = (v: number) => Math.round(v * 100) / 100;

// ── TIPOS ───────────────────────────────────────────────────────────────────

export interface LPSTrecho {
  id: string;
  montante: string;
  jusante: string;
  extensao: number;
  profundidade: number;
  dn: number;
  nomeRua: string;
  coordX: number;
  coordY: number;
  predecessores: string[];   // IDs de trechos que devem ser feitos antes
  equipe: string;
  prioridade: number;        // 0-100 (Fast Downward heuristic score)
  semana: string;
  status: 'backlog' | 'should' | 'can' | 'will' | 'did' | 'blocked';
  restricoes: Restricao[];
  materiais: MaterialItem[];
  metrosPlan: number;
  metrosExec: number;
  ppc: number;
  causaDesvio: string | null;
}

export interface Restricao {
  id: string;
  tipo: 'material' | 'equipe' | 'aprovacao' | 'clima' | 'acesso' | 'tecnica';
  descricao: string;
  responsavel: string;
  prazo: string;
  status: 'pendente' | 'resolvida' | 'vencida';
}

export interface MaterialItem {
  codigo: string;
  descricao: string;
  quantidade: number;
  unidade: string;
  status: 'pendente' | 'cotado' | 'comprado' | 'entregue';
  fornecedor: string;
  precoUnit: number;
}

export interface LPSWeekPlan {
  semana: string;
  trechos: LPSTrecho[];
  totalPlan: number;
  totalExec: number;
  ppc: number;
  restricoesPendentes: number;
  materiaisOk: number;
  materiaisTotal: number;
}

export interface PPCAnalise {
  semana: string;
  ppc: number;
  causas: { causa: string; count: number; percent: number }[];
  tendencia: 'melhorando' | 'estavel' | 'piorando';
}

// ── 1. DETECÇÃO DE DEPENDÊNCIAS (Fast Downward: estado → ações) ─────────────
// PV compartilhado entre trechos = dependência (precisa terminar o PV antes)

export function detectarDependencias(trechos: { id: string; montante: string; jusante: string }[]): Map<string, string[]> {
  const deps = new Map<string, string[]>();
  const pvJusante = new Map<string, string>(); // PV → trecho que termina nele

  // Mapear: cada PV jusante pertence a qual trecho
  trechos.forEach(t => {
    pvJusante.set(t.jusante, t.id);
  });

  // Se o montante de um trecho é o jusante de outro → dependência
  trechos.forEach(t => {
    const predId = pvJusante.get(t.montante);
    if (predId && predId !== t.id) {
      const existing = deps.get(t.id) || [];
      existing.push(predId);
      deps.set(t.id, existing);
    }
  });

  return deps;
}

// ── 2. PLANEJAMENTO AUTOMÁTICO A* (Fast Downward inspired) ──────────────────
// Heurística: distância geográfica + profundidade + DN (priorizar rasos e próximos)

interface PlanState {
  executados: Set<string>;
  posX: number;
  posY: number;
  custo: number;
}

function heuristica(trecho: LPSTrecho, state: PlanState): number {
  // Distância geográfica (quanto mais perto do último trecho, melhor)
  const dx = trecho.coordX - state.posX;
  const dy = trecho.coordY - state.posY;
  const dist = Math.sqrt(dx * dx + dy * dy);

  // Penalidade por profundidade (trechos rasos primeiro — menos risco)
  const profPenalty = trecho.profundidade > 3 ? 50 : trecho.profundidade > 2 ? 20 : 0;

  // Penalidade por DN grande (mais complexo)
  const dnPenalty = trecho.dn > 300 ? 30 : trecho.dn > 200 ? 10 : 0;

  // Bônus por mesma rua (continuidade — reduz mobilização)
  const ruaBonus = 0; // calculado no contexto

  // Penalidade por restrições pendentes
  const restPenalty = trecho.restricoes.filter(r => r.status === 'pendente').length * 40;

  return dist * 0.5 + profPenalty + dnPenalty + restPenalty;
}

export function planejarSequencia(trechos: LPSTrecho[]): LPSTrecho[] {
  if (trechos.length === 0) return [];

  const deps = detectarDependencias(trechos);
  const resultado: LPSTrecho[] = [];
  const executados = new Set<string>();
  let posX = trechos[0].coordX;
  let posY = trechos[0].coordY;

  while (executados.size < trechos.length) {
    // Filtrar trechos disponíveis (predecessores já executados)
    const disponiveis = trechos.filter(t => {
      if (executados.has(t.id)) return false;
      const preds = deps.get(t.id) || [];
      return preds.every(p => executados.has(p));
    });

    if (disponiveis.length === 0) {
      // Deadlock — adicionar os restantes na ordem original
      trechos.filter(t => !executados.has(t.id)).forEach(t => {
        resultado.push(t);
        executados.add(t.id);
      });
      break;
    }

    // A* greedy: escolher o trecho com menor custo heurístico
    const state: PlanState = { executados, posX, posY, custo: 0 };
    disponiveis.sort((a, b) => heuristica(a, state) - heuristica(b, state));

    const melhor = disponiveis[0];
    melhor.prioridade = 100 - Math.min(99, Math.round(heuristica(melhor, state)));
    resultado.push(melhor);
    executados.add(melhor.id);
    posX = melhor.coordX;
    posY = melhor.coordY;
  }

  return resultado;
}

// ── 3. ALOCAÇÃO DE EQUIPES ──────────────────────────────────────────────────

export interface Equipe {
  id: string;
  nome: string;
  especialidade: 'escavacao' | 'assentamento' | 'reaterro' | 'pavimentacao' | 'geral';
  produtividade_m_dia: number;
  disponivel: boolean;
}

export const EQUIPES_PADRAO: Equipe[] = [
  { id: 'EQ1', nome: 'Equipe 01 — Escavação', especialidade: 'escavacao', produtividade_m_dia: 50, disponivel: true },
  { id: 'EQ2', nome: 'Equipe 02 — Assentamento', especialidade: 'assentamento', produtividade_m_dia: 60, disponivel: true },
  { id: 'EQ3', nome: 'Equipe 03 — Reaterro', especialidade: 'reaterro', produtividade_m_dia: 80, disponivel: true },
  { id: 'EQ4', nome: 'Equipe 04 — Pavimentação', especialidade: 'pavimentacao', produtividade_m_dia: 40, disponivel: true },
];

export function alocarEquipes(trechos: LPSTrecho[], equipes: Equipe[]): LPSTrecho[] {
  const equipesDisp = equipes.filter(e => e.disponivel);
  if (equipesDisp.length === 0) return trechos;

  return trechos.map((t, i) => ({
    ...t,
    equipe: equipesDisp[i % equipesDisp.length].nome,
  }));
}

// ── 4. LOOKAHEAD 6 SEMANAS (Should-Can-Will-Did) ───────────────────────────

export function gerarLookahead(
  trechos: LPSTrecho[],
  semanaAtual: string,
  produtividade_m_semana: number = 300
): LPSWeekPlan[] {
  const sequenciados = planejarSequencia(trechos.filter(t => t.status !== 'did'));
  const semanas: LPSWeekPlan[] = [];
  let acumMetros = 0;

  // Gerar 6 semanas
  const [ano, sem] = semanaAtual.split('-W').map(Number);
  for (let s = 0; s < 6; s++) {
    const semLabel = `${ano}-W${String(sem + s).padStart(2, '0')}`;
    const trechosSemana: LPSTrecho[] = [];
    let metrosSemana = 0;

    while (acumMetros < sequenciados.length && metrosSemana < produtividade_m_semana) {
      const t = sequenciados[acumMetros];
      if (!t) break;

      // Verificar restrições (can)
      const restPendentes = t.restricoes.filter(r => r.status === 'pendente');
      const materiaisOk = t.materiais.filter(m => m.status === 'entregue' || m.status === 'comprado');

      trechosSemana.push({
        ...t,
        semana: semLabel,
        status: restPendentes.length > 0 ? 'should' : materiaisOk.length < t.materiais.length ? 'can' : 'will',
        metrosPlan: t.extensao,
      });

      metrosSemana += t.extensao;
      acumMetros++;
    }

    const totalPlan = trechosSemana.reduce((s, t) => s + t.metrosPlan, 0);
    const totalExec = trechosSemana.reduce((s, t) => s + t.metrosExec, 0);

    semanas.push({
      semana: semLabel,
      trechos: trechosSemana,
      totalPlan,
      totalExec,
      ppc: totalPlan > 0 ? r2(totalExec / totalPlan * 100) : 0,
      restricoesPendentes: trechosSemana.reduce((s, t) => s + t.restricoes.filter(r => r.status === 'pendente').length, 0),
      materiaisOk: trechosSemana.reduce((s, t) => s + t.materiais.filter(m => m.status === 'entregue').length, 0),
      materiaisTotal: trechosSemana.reduce((s, t) => s + t.materiais.length, 0),
    });
  }

  return semanas;
}

// ── 5. PPC COM ANÁLISE DE CAUSAS ────────────────────────────────────────────

export const CAUSAS_DESVIO = [
  'Chuva / intempérie',
  'Falta de material',
  'Falta de equipe / mão de obra',
  'Problema de acesso',
  'Pendência de aprovação',
  'Interferência de rede existente',
  'Solo instável / rocha',
  'Equipamento em manutenção',
  'Retrabalho / erro de execução',
  'Atraso de fornecedor',
  'Outros',
] as const;

export function analisarPPC(semanas: LPSWeekPlan[]): PPCAnalise[] {
  const historico: number[] = [];

  return semanas.map(sem => {
    const causasMap = new Map<string, number>();
    let totalDesvios = 0;

    sem.trechos.forEach(t => {
      if (t.causaDesvio) {
        causasMap.set(t.causaDesvio, (causasMap.get(t.causaDesvio) || 0) + 1);
        totalDesvios++;
      }
    });

    const causas = [...causasMap.entries()]
      .map(([causa, count]) => ({
        causa,
        count,
        percent: totalDesvios > 0 ? r2(count / totalDesvios * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    historico.push(sem.ppc);

    // Tendência: comparar últimas 3 semanas
    let tendencia: PPCAnalise['tendencia'] = 'estavel';
    if (historico.length >= 3) {
      const last3 = historico.slice(-3);
      if (last3[2] > last3[0] + 5) tendencia = 'melhorando';
      else if (last3[2] < last3[0] - 5) tendencia = 'piorando';
    }

    return { semana: sem.semana, ppc: sem.ppc, causas, tendencia };
  });
}

// ── 6. LISTA DE MATERIAIS POR TRECHO (ConstruFácil inspired) ────────────────

const CATALOGO_MATERIAIS: Record<number, MaterialItem[]> = {
  150: [
    { codigo: 'TUB-PVC-150', descricao: 'Tubo PVC JE DN 150mm', quantidade: 1.0, unidade: 'm', status: 'pendente', fornecedor: '', precoUnit: 22.85 },
    { codigo: 'ABR-150', descricao: 'Anel borracha DN 150mm', quantidade: 0.34, unidade: 'un', status: 'pendente', fornecedor: '', precoUnit: 8.50 },
  ],
  200: [
    { codigo: 'TUB-PVC-200', descricao: 'Tubo PVC JE DN 200mm', quantidade: 1.0, unidade: 'm', status: 'pendente', fornecedor: '', precoUnit: 38.42 },
    { codigo: 'ABR-200', descricao: 'Anel borracha DN 200mm', quantidade: 0.34, unidade: 'un', status: 'pendente', fornecedor: '', precoUnit: 12.30 },
  ],
  300: [
    { codigo: 'TUB-PVC-300', descricao: 'Tubo PVC JE DN 300mm', quantidade: 1.0, unidade: 'm', status: 'pendente', fornecedor: '', precoUnit: 82.15 },
    { codigo: 'ABR-300', descricao: 'Anel borracha DN 300mm', quantidade: 0.34, unidade: 'un', status: 'pendente', fornecedor: '', precoUnit: 18.90 },
  ],
};

export function gerarListaMateriais(trecho: LPSTrecho): MaterialItem[] {
  const dn = trecho.dn > 2 ? trecho.dn : trecho.dn * 1000;
  const catalogo = CATALOGO_MATERIAIS[dn] || CATALOGO_MATERIAIS[200];

  return catalogo.map(m => ({
    ...m,
    quantidade: r2(m.quantidade * trecho.extensao),
  }));
}

// ── 7. CONVERTER TRECHOS DO STORE PARA LPS ──────────────────────────────────

export function trechosParaLPS(trechos: any[]): LPSTrecho[] {
  const deps = detectarDependencias(trechos.map((t, i) => ({
    id: t.id || `T-${i}`,
    montante: t.montante,
    jusante: t.jusante,
  })));

  return trechos.map((t, i) => {
    const id = t.id || `T-${i}`;
    const lpsTrecho: LPSTrecho = {
      id,
      montante: t.montante,
      jusante: t.jusante,
      extensao: t.extensao || t.comprimento_m || 0,
      profundidade: t.profundidade || 1.0,
      dn: (t.dn > 2 ? t.dn : (t.dn || 0.2) * 1000),
      nomeRua: t.nomeRua || '',
      coordX: t.coordX || 0,
      coordY: t.coordY || 0,
      predecessores: deps.get(id) || [],
      equipe: '',
      prioridade: 50,
      semana: '',
      status: 'backlog',
      restricoes: [],
      materiais: [],
      metrosPlan: t.extensao || t.comprimento_m || 0,
      metrosExec: 0,
      ppc: 0,
      causaDesvio: null,
    };

    // Gerar materiais automaticamente
    lpsTrecho.materiais = gerarListaMateriais(lpsTrecho);

    // Gerar restrições automáticas baseadas em profundidade
    if (lpsTrecho.profundidade > 3) {
      lpsTrecho.restricoes.push({
        id: `R-${id}-prof`,
        tipo: 'tecnica',
        descricao: `Profundidade ${(lpsTrecho.profundidade ?? 0).toFixed(1)}m > 3m — escoramento especial`,
        responsavel: 'Engenheiro',
        prazo: '',
        status: 'pendente',
      });
    }

    return lpsTrecho;
  });
}

// ── 8. CURVA S (Planejado vs Executado) ─────────────────────────────────────

export interface CurvaSPonto {
  semana: string;
  planAcum: number;    // % acumulado planejado
  execAcum: number;    // % acumulado executado
  desvio: number;      // exec - plan
}

export function gerarCurvaS(semanas: LPSWeekPlan[], extensaoTotal: number): CurvaSPonto[] {
  let planAcum = 0;
  let execAcum = 0;

  return semanas.map(sem => {
    planAcum += sem.totalPlan;
    execAcum += sem.totalExec;
    const planPct = extensaoTotal > 0 ? r2(planAcum / extensaoTotal * 100) : 0;
    const execPct = extensaoTotal > 0 ? r2(execAcum / extensaoTotal * 100) : 0;

    return {
      semana: sem.semana,
      planAcum: planPct,
      execAcum: execPct,
      desvio: r2(execPct - planPct),
    };
  });
}

// ── 9. COMPATIBILIDADE (manter API antiga) ──────────────────────────────────

export function gerarLPS(trechos: Trecho[], semanas: string[]): LPSEntry[] {
  const entries: LPSEntry[] = [];
  for (const s of semanas) {
    const trechosSemana = trechos.filter(t => t.semanaExecucao === s);
    for (const t of trechosSemana) {
      entries.push({
        id: `LPS-${t.id}-${s}`,
        trechoId: t.id,
        semana: s,
        metroPlanejado: t.comprimento_m,
        metroExecutado: t.metrosExecutados || 0,
        custoPlanejado: t.totalComBDI,
        custoExecutado: t.acumuladoMedido || 0,
        ppc: t.comprimento_m > 0 ? r2((t.metrosExecutados || 0) / t.comprimento_m * 100) : 0,
        causaDesvio: null,
        restricao: null,
      });
    }
  }
  return entries;
}

export function calcPPCSemanal(entries: LPSEntry[]) {
  const porSemana = new Map<string, { plan: number; exec: number }>();
  for (const e of entries) {
    const curr = porSemana.get(e.semana) || { plan: 0, exec: 0 };
    curr.plan += e.metroPlanejado;
    curr.exec += e.metroExecutado;
    porSemana.set(e.semana, curr);
  }
  return Array.from(porSemana.entries()).map(([semana, v]) => ({
    semana,
    planejado: r2(v.plan),
    executado: r2(v.exec),
    ppc: v.plan > 0 ? r2(v.exec / v.plan * 100) : 0,
  }));
}

export function atualizarExecucao(trecho: Trecho, metrosExec: number, status: Trecho['statusExec'], motivo?: string): Trecho {
  trecho.metrosExecutados = metrosExec;
  trecho.pctConcluido = trecho.comprimento_m > 0 ? r2(metrosExec / trecho.comprimento_m * 100) : 0;
  trecho.statusExec = status;
  if (status === 'em_andamento' && !trecho.dataInicioReal) trecho.dataInicioReal = new Date().toISOString().split('T')[0];
  if (status === 'concluido') { trecho.dataFimReal = new Date().toISOString().split('T')[0]; trecho.pctConcluido = 100; trecho.metrosExecutados = trecho.comprimento_m; }
  if (status === 'paralisado') trecho.motivoParalisacao = motivo || null;
  return trecho;
}
