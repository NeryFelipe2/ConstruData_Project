// ============================================================================
// scheduler.ts — Motor principal de planejamento
// Round-robin por equipe, datas reais com calendário BR, curva S
// ============================================================================

import type {
  TrechoPlano,
  ConfigEquipe,
  ConfigCalendario,
  ServicoProdutividade,
  GanttTask,
  ScheduleResumo,
  AlertaItem,
  CurvaSPoint,
  InverseResult,
} from './types';
import type { TrechoRede } from '@/lib/engines/engineeringTypes';
import {
  isDiaUtil,
  avancarDiasUteis,
  contarDiasUteis,
  proximoDiaUtil,
  buildFeriadosSet,
  feriadosIntervalo,
} from './calendar';
import { calcularDuracao } from './productivity';
import { PRODUTIVIDADE_BASE } from './productivity';

export interface PlanejamentoResult {
  tasks: GanttTask[];
  resumo: ScheduleResumo;
  alertas: AlertaItem[];
  curvaS: CurvaSPoint[];
}

/**
 * Gera o planejamento completo a partir de trechos + configurações.
 *
 * Algoritmo:
 * 1. Ordenar por frente → lote → rua (localeCompare)
 * 2. Calcular duração ajustada por trecho (produtividade × fatores)
 * 3. Distribuir round-robin entre equipes
 * 4. Calcular datas reais (pula fds + feriados)
 * 5. Gerar Curva S (metros acumulados planejados por data)
 */
export function gerarPlanejamento(
  trechos: TrechoPlano[],
  equipe: ConfigEquipe,
  calendario: ConfigCalendario,
  produtividade?: ServicoProdutividade[]
): PlanejamentoResult {
  const diasSemana = calendario.dias_semana ?? [1, 2, 3, 4, 5];
  const dataInicio = parseDate(calendario.data_inicio);

  // Montar set de feriados (auto-carrega anos cobertos se não informado)
  let feriadosArr = calendario.feriados ?? [];
  if (feriadosArr.length === 0) {
    const anoInicio = dataInicio.getFullYear();
    feriadosArr = feriadosIntervalo(anoInicio, anoInicio + 2);
  }
  const feriadosSet = buildFeriadosSet(feriadosArr);

  // Produtividade base de assentamento (m/dia/equipe)
  const prodBase = produtividade
    ? (produtividade.find(p => p.servico.toLowerCase().includes('assentamento'))?.prod_dia ?? 35)
    : PRODUTIVIDADE_BASE.assentamento.prod;

  // 1. Ordenar trechos
  const ordenados = [...trechos].sort((a, b) => {
    const f = (a.frente ?? '').localeCompare(b.frente ?? '');
    if (f !== 0) return f;
    const l = (a.lote ?? '').localeCompare(b.lote ?? '');
    if (l !== 0) return l;
    return (a.rua ?? '').localeCompare(b.rua ?? '');
  });

  // 2. Calcular duração de cada trecho
  const comDuracao = ordenados.map(t => ({
    ...t,
    ...calcularDuracao(t, prodBase, equipe),
  }));

  // 3. Round-robin entre equipes
  const nEquipes = Math.max(1, equipe.n_equipes);
  const filas: typeof comDuracao[] = Array.from({ length: nEquipes }, () => []);
  comDuracao.forEach((t, i) => {
    filas[i % nEquipes].push(t);
  });

  // 4. Calcular datas (ponteiro de disponibilidade por equipe)
  const tasks: GanttTask[] = [];
  const equipePonteiro: Date[] = Array.from({ length: nEquipes }, () => new Date(dataInicio.getTime()));

  for (let eq = 0; eq < nEquipes; eq++) {
    for (const trecho of filas[eq]) {
      // Avança até próximo dia útil se ponteiro cair em fds/feriado
      const inicio = proximoDiaUtil(equipePonteiro[eq], diasSemana, feriadosSet);
      const fim = avancarDiasUteis(inicio, trecho.duracao, diasSemana, feriadosSet);

      const hasAlerta = trecho.alertas.length > 0;
      tasks.push({
        id: trecho.id,
        name: trecho.nome ?? `${trecho.id} (${trecho.comp_m}m)`,
        start: toISO(inicio),
        end: toISO(fim),
        progress: 0,
        dependencies: [],
        custom_class: hasAlerta ? 'bar-warning' : `bar-equipe-${eq + 1}`,
        _equipe: eq + 1,
        _comp_m: trecho.comp_m,
        _duracao: trecho.duracao,
        _prod_ajustada: trecho.prodAjustada,
        _alertas: trecho.alertas,
      });

      // Ponteiro avança para o dia seguinte ao fim
      const proximo = new Date(fim.getTime());
      proximo.setDate(proximo.getDate() + 1);
      equipePonteiro[eq] = proximo;
    }
  }

  // 5. Resumo
  const totalMetros = trechos.reduce((s, t) => s + (t.comp_m ?? 0), 0);
  const ultimaData = tasks.length > 0
    ? tasks.reduce((max, t) => (t.end > max ? t.end : max), tasks[0].end)
    : null;
  const totalDiasUteis = ultimaData
    ? contarDiasUteis(dataInicio, parseDate(ultimaData), diasSemana, feriadosSet)
    : 0;
  const diasCalendario = ultimaData
    ? Math.ceil((parseDate(ultimaData).getTime() - dataInicio.getTime()) / 86400000) + 1
    : 0;

  const resumo: ScheduleResumo = {
    total_trechos: trechos.length,
    total_metros: round2(totalMetros),
    total_dias_uteis: totalDiasUteis,
    data_inicio: calendario.data_inicio,
    data_termino_prevista: ultimaData,
    n_equipes: nEquipes,
    prod_media_dia: diasCalendario > 0 ? round2(totalMetros / diasCalendario * nEquipes) : 0,
  };

  // 6. Alertas consolidados
  const alertas: AlertaItem[] = tasks.flatMap(t => t._alertas ?? []);

  // 7. Curva S
  const curvaS = gerarCurvaS(tasks, dataInicio, ultimaData);

  return { tasks, resumo, alertas, curvaS };
}

function gerarCurvaS(
  tasks: GanttTask[],
  inicio: Date,
  ultimaData: string | null
): CurvaSPoint[] {
  if (!ultimaData) return [];
  const fim = parseDate(ultimaData);
  const curva: CurvaSPoint[] = [];
  let data = new Date(inicio.getTime());

  while (data <= fim) {
    const iso = toISO(data);
    const planejado = tasks
      .filter(t => t.end <= iso)
      .reduce((s, t) => s + (t._comp_m ?? 0), 0);
    curva.push({ data: iso, planejado: round2(planejado), executado: 0 });
    data.setDate(data.getDate() + 1);
  }
  return curva;
}

/**
 * Calculadora inversa: dado prazo desejado, calcula equipes necessárias
 * ou metros/dia necessários para cumprir o prazo.
 */
export function calculadoraInversa(
  trechos: TrechoPlano[],
  calendario: ConfigCalendario,
  dataTerminoDesejada: string,
  fixar: 'equipes' | 'metros',
  valorFixo: number
): InverseResult {
  const diasSemana = calendario.dias_semana ?? [1, 2, 3, 4, 5];
  const inicio = parseDate(calendario.data_inicio);
  const fim = parseDate(dataTerminoDesejada);

  let feriadosArr = calendario.feriados ?? [];
  if (feriadosArr.length === 0) {
    feriadosArr = feriadosIntervalo(inicio.getFullYear(), fim.getFullYear());
  }
  const feriadosSet = buildFeriadosSet(feriadosArr);

  const diasDisponiveis = contarDiasUteis(inicio, fim, diasSemana, feriadosSet);
  const totalMetros = trechos.reduce((s, t) => s + (t.comp_m ?? 0), 0);

  if (fixar === 'equipes') {
    const nEquipes = Math.max(1, valorFixo);
    const metrosDia = totalMetros / (diasDisponiveis * nEquipes);
    return {
      dias_disponiveis: diasDisponiveis,
      total_metros: round2(totalMetros),
      viavel: metrosDia <= 25,
      n_equipes: nEquipes,
      metros_dia_necessarios: Math.ceil(metrosDia * 10) / 10,
    };
  } else {
    const metrosDia = Math.max(1, valorFixo);
    const nEquipes = Math.ceil(totalMetros / (diasDisponiveis * metrosDia));
    return {
      dias_disponiveis: diasDisponiveis,
      total_metros: round2(totalMetros),
      viavel: nEquipes <= 10,
      metros_dia: metrosDia,
      equipes_necessarias: nEquipes,
    };
  }
}

/**
 * Adapter: converte TrechoRede (useProjectStore) → TrechoPlano
 */
export function trechosStoreParaPlano(dadosBrutos: TrechoRede[]): TrechoPlano[] {
  return dadosBrutos.map(t => ({
    id: `${t.montante}-${t.jusante}`,
    nome: t.nomeRua ? `${t.montante}→${t.jusante} (${t.nomeRua})` : `${t.montante}→${t.jusante}`,
    rua: t.nomeRua,
    comp_m: t.extensao,
    dn_mm: t.dn > 2 ? Math.round(t.dn) : Math.round(t.dn * 1000), // handles m or mm
    prof_m: t.profundidade ?? 1.0,
    pv_ini: t.montante,
    pv_fim: t.jusante,
  }));
}

// Utilitários internos
function parseDate(iso: string): Date {
  return new Date(iso + 'T00:00:00');
}

function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
