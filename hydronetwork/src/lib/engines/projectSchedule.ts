// ============================================================================
// projectSchedule.ts — Unified Schedule Engine (MODULE 26)
// Merges: projectSchedule (CPM/Gantt), scheduleEngine (Trecho cronograma),
//         trechoSchedule (localStorage-backed schedule)
// ============================================================================

import { Trecho, ConfigProjeto, CONFIG_PADRAO, r2 } from '../../types/core';
import {
  feriadosNacionais, buildFeriadosSet, isDiaUtil, avancarDiasUteis,
} from '../../engine/planejamento/calendar';

// ============================================================================
// SECTION 1 — Core CPM Types & Interfaces
// ============================================================================

export interface Task {
  id: string;
  wbs: string;
  name: string;
  duration: number;
  predecessors: string[];
  resourceName?: string;
  unitCost?: number;
  percentComplete?: number;
  inicio?: number;
  fim?: number;
  realStartDate?: string;   // YYYY-MM-DD (from convertToRealDates)
  realEndDate?: string;     // YYYY-MM-DD (from convertToRealDates)
  inicioMaisTarde?: number;
  fimMaisTarde?: number;
  folga?: number;
  caminoCritico?: boolean;
}

export interface ScheduleResult {
  tasks: Task[];
  duracao: number;
  caminoCritico: string[];
  custoTotal: number;
  warnings: string[];
}

export interface GanttBar {
  id: string; wbs: string; name: string;
  start: number; end: number; duration: number;
  percentComplete: number; critical: boolean; color: string;
}

export interface InteractiveGanttBar extends GanttBar {
  /** LPS status for coloring */
  lpsStatus?: 'should' | 'can' | 'will' | 'did' | 'didnt';
  /** Baseline (original schedule) */
  baselineStart?: number;
  baselineEnd?: number;
  /** Dependencies for arrow rendering */
  predecessorIds?: string[];
  /** Is milestone (duration === 0) */
  isMilestone?: boolean;
  /** Constraints/restrictions count */
  restrictionCount?: number;
}

// ============================================================================
// SECTION 2 — Trecho Cronograma Types (from scheduleEngine)
// ============================================================================

export interface SemanaGantt {
  id: string;       // "S1", "S2"...
  label: string;    // "S1\n16-21/Mar"
  inicio: Date;
  fim: Date;
}

export interface CronogramaResult {
  trechos: Trecho[];
  semanas: SemanaGantt[];
  totalDias: number;
  totalSemanas: number;
  numEquipes: number;
}

// ============================================================================
// SECTION 3 — TrechoSchedule Types (from trechoSchedule)
// ============================================================================

export interface TrechoScheduleItem {
  trechoKey: string;
  nomeTrecho: string;
  comprimento: number;
  produtividade: number;    // meters/day
  numEquipes: number;
  duracao: number;           // days (auto-calculated or manual)
  dataInicio: string;        // YYYY-MM-DD
  dataFim: string;           // YYYY-MM-DD
  custoTotal: number;
  progressoPct: number;      // from measurement
  dependencias: string[];    // trechoKeys that must finish before this starts
  manualDates: boolean;      // if user manually set dates
  cor: string;               // color for Gantt
}

export interface GanttItem {
  id: string;
  trecho: string;
  dataInicio: Date;
  dataFim: Date;
  duracao: number;
  progresso: number;
  custo: number;
  cor: string;
  // For rendering
  startDay: number;       // offset from project start
  widthDays: number;
}

export interface ScheduleConfig {
  dataInicioGlobal: string;
  produtividadeGlobal: number;
  numEquipesGlobal: number;
  diasUteisPorSemana: 5 | 6 | 7;
  feriados: string[];       // YYYY-MM-DD dates
}

export interface TrechoInput {
  trechoKey: string;
  nomeTrecho: string;
  comprimento: number;
  custoTotal: number;
  progressoPct: number;
}

export interface ScheduleSummary {
  totalTrechos: number;
  duracaoTotal: number;
  dataInicioProjeto: string;
  dataFimProjeto: string;
  custoTotal: number;
  progressoMedio: number;
}

// ============================================================================
// SECTION 4 — Date Utility Functions
// ============================================================================

/** Adiciona N dias uteis a uma data (pula sab/dom) */
export function addDiasUteis(data: Date, dias: number): Date {
  const d = new Date(data);
  let adicionados = 0;
  while (adicionados < dias) {
    d.setDate(d.getDate() + 1);
    const dow = d.getDay();
    if (dow !== 0 && dow !== 6) adicionados++;
  }
  return d;
}

/** Adiciona N dias uteis com suporte a feriados e semana de 5/6/7 dias */
export function addBusinessDays(
  startDate: string,
  days: number,
  workDaysPerWeek: 5 | 6 | 7,
  feriados: string[]
): string {
  const d = new Date(startDate + "T12:00:00");
  let remaining = days;
  while (remaining > 0) {
    d.setDate(d.getDate() + 1);
    const dow = d.getDay(); // 0=Sun, 6=Sat
    const dateStr = d.toISOString().slice(0, 10);
    const isFeriado = feriados.includes(dateStr);

    let isWorkDay = true;
    if (workDaysPerWeek === 5 && (dow === 0 || dow === 6)) isWorkDay = false;
    if (workDaysPerWeek === 6 && dow === 0) isWorkDay = false;
    if (isFeriado) isWorkDay = false;

    if (isWorkDay) remaining--;
  }
  return d.toISOString().slice(0, 10);
}

/** Formata Date para ISO string (YYYY-MM-DD) */
function isoDate(d: Date): string {
  return d.toISOString().split('T')[0];
}

/** Formata Date para brasileiro (DD/MM/YYYY) */
function brDate(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

/** Calcula inicio da semana (segunda-feira) */
function inicioSemana(d: Date): Date {
  const r = new Date(d);
  const dow = r.getDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  r.setDate(r.getDate() + diff);
  return r;
}

// ============================================================================
// SECTION 5 — CPM (Critical Path Method)
// ============================================================================

/** CPM - Critical Path Method */
export function calcularCPM(tasks: Task[]): ScheduleResult {
  const warnings: string[] = [];
  const taskMap = new Map<string, Task>();
  const work = tasks.map(t => ({ ...t }));
  work.forEach(t => taskMap.set(t.id, t));

  // Topological sort (Kahn)
  const inDeg = new Map<string, number>();
  const adj = new Map<string, string[]>();
  work.forEach(t => { inDeg.set(t.id, t.predecessors.length); adj.set(t.id, []); });
  work.forEach(t => t.predecessors.forEach(p => (adj.get(p) ?? []).push(t.id)));

  const queue: string[] = [];
  inDeg.forEach((d, id) => { if (d === 0) queue.push(id); });
  const sorted: string[] = [];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    sorted.push(curr);
    (adj.get(curr) ?? []).forEach(next => {
      const d = (inDeg.get(next) ?? 1) - 1;
      inDeg.set(next, d);
      if (d === 0) queue.push(next);
    });
  }
  if (sorted.length !== work.length) {
    warnings.push('Dependencias ciclicas detectadas');
    work.forEach(t => { if (!sorted.includes(t.id)) sorted.push(t.id); });
  }

  // Forward pass
  const sortedTasks = sorted.map(id => taskMap.get(id)!).filter(Boolean);
  sortedTasks.forEach(t => {
    t.inicio = t.predecessors.reduce((max, pid) => Math.max(max, taskMap.get(pid)?.fim ?? 0), 0);
    t.fim = t.inicio + t.duration;
  });

  const projectDur = Math.max(...work.map(t => t.fim ?? 0));

  // Backward pass
  [...sortedTasks].reverse().forEach(t => {
    const succs = work.filter(s => s.predecessors.includes(t.id));
    t.fimMaisTarde = succs.length === 0 ? projectDur : Math.min(...succs.map(s => s.inicioMaisTarde ?? projectDur));
    t.inicioMaisTarde = t.fimMaisTarde! - t.duration;
    t.folga = t.inicioMaisTarde! - t.inicio!;
    t.caminoCritico = Math.abs(t.folga) < 0.001;
  });

  return {
    tasks: work,
    duracao: projectDur,
    caminoCritico: work.filter(t => t.caminoCritico).map(t => t.id),
    custoTotal: work.reduce((s, t) => s + (t.duration * (t.unitCost ?? 0)), 0),
    warnings,
  };
}

// ============================================================================
// SECTION 5B — Real Date Conversion & Curva S
// ============================================================================

/**
 * Converts CPM relative days (0,1,2...) into real calendar dates,
 * skipping non-work days and Brazilian national holidays.
 * Reuses calendar.ts (feriadosNacionais, isDiaUtil, avancarDiasUteis).
 */
export function convertToRealDates(
  result: ScheduleResult,
  startDate: Date,
  workDays: number[] = [1, 2, 3, 4, 5], // Mon-Fri
): ScheduleResult {
  const startYear = startDate.getFullYear();
  // Build feriados for a 3-year span (covers long projects)
  const feriados = [
    ...feriadosNacionais(startYear),
    ...feriadosNacionais(startYear + 1),
    ...feriadosNacionais(startYear + 2),
  ];
  const feriadosSet = buildFeriadosSet(feriados);

  const toISO = (d: Date): string => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
  };

  // Cache: relative day -> real Date
  const dayCache = new Map<number, Date>();

  const resolveDay = (relDay: number): Date => {
    if (dayCache.has(relDay)) return dayCache.get(relDay)!;
    const real = avancarDiasUteis(startDate, relDay, workDays, feriadosSet);
    dayCache.set(relDay, real);
    return real;
  };

  const newTasks = result.tasks.map(t => ({
    ...t,
    realStartDate: toISO(resolveDay(t.inicio ?? 0)),
    realEndDate: toISO(resolveDay(t.fim ?? t.duration)),
  }));

  return { ...result, tasks: newTasks };
}

/**
 * Build Curva S (S-Curve) from CPM result.
 * Returns cumulative progress and cost for each relative day.
 */
export function buildCurvaS(
  result: ScheduleResult,
): Array<{ day: number; percent: number; cost: number }> {
  if (result.duracao <= 0 || result.tasks.length === 0) return [];

  const totalCost = result.custoTotal > 0 ? result.custoTotal : 1;
  const totalDuration = result.duracao;
  const points: Array<{ day: number; percent: number; cost: number }> = [];

  let cumCost = 0;

  for (let day = 0; day <= totalDuration; day++) {
    // Accumulate cost from tasks active on this day
    let dayCost = 0;
    for (const t of result.tasks) {
      const tStart = t.inicio ?? 0;
      const tEnd = t.fim ?? t.duration;
      if (day >= tStart && day < tEnd) {
        dayCost += (t.unitCost ?? 0);
      }
    }
    cumCost += dayCost;
    const percent = Math.min(100, (cumCost / totalCost) * 100);
    points.push({ day, percent: Math.round(percent * 100) / 100, cost: Math.round(cumCost * 100) / 100 });
  }

  return points;
}

// ============================================================================
// SECTION 6 — Gantt Data Builders
// ============================================================================

export function buildGanttData(tasks: Task[]): GanttBar[] {
  return tasks.map(t => ({
    id: t.id, wbs: t.wbs, name: t.name,
    start: t.inicio ?? 0, end: t.fim ?? t.duration, duration: t.duration,
    percentComplete: t.percentComplete ?? 0,
    critical: t.caminoCritico ?? false,
    color: t.caminoCritico ? 'hsl(var(--destructive))' : 'hsl(var(--primary))',
  }));
}

/** Build interactive Gantt bars with LPS status and baseline data */
export function buildInteractiveGanttData(
  tasks: Task[],
  lpsData?: Map<string, string>
): InteractiveGanttBar[] {
  const ganttBars = buildGanttData(tasks);

  return ganttBars.map((bar, _i) => {
    const task = tasks.find(t => t.id === bar.id);
    const lpsStatus = lpsData?.get(bar.id) as InteractiveGanttBar['lpsStatus'] | undefined;

    // Determine color based on LPS status if available
    let color = bar.color;
    if (lpsStatus) {
      switch (lpsStatus) {
        case 'should': color = 'hsl(var(--muted))'; break;
        case 'can': color = 'hsl(210, 80%, 55%)'; break;
        case 'will': color = 'hsl(45, 90%, 50%)'; break;
        case 'did': color = 'hsl(142, 70%, 45%)'; break;
        case 'didnt': color = 'hsl(0, 80%, 55%)'; break;
      }
    }

    return {
      ...bar,
      color,
      lpsStatus,
      baselineStart: bar.start,
      baselineEnd: bar.end,
      predecessorIds: task?.predecessors ?? [],
      isMilestone: bar.duration === 0,
      restrictionCount: 0,
    };
  });
}

// ============================================================================
// SECTION 7 — Standard SABESP Schedule Generator
// ============================================================================

/** Gera cronograma padrao para um trecho de esgoto */
export function gerarCronogramaPadrao(trecho: string, extensaoM: number): Task[] {
  const m = Math.round(extensaoM);
  return [
    { id: 'T0', wbs: '1', name: 'Mobilizacao', duration: 5, predecessors: [], unitCost: 2000 },
    { id: 'T1', wbs: '2', name: `Topografia — ${trecho}`, duration: 3, predecessors: ['T0'], unitCost: 1500 },
    { id: 'T2', wbs: '3', name: `Escavacao — ${m}m`, duration: Math.max(3, Math.ceil(m / 50)), predecessors: ['T1'], unitCost: 3500 },
    { id: 'T3', wbs: '3.1', name: 'Escoramento/Drenagem', duration: Math.max(1, Math.ceil(m / 60)), predecessors: ['T2'], unitCost: 2800 },
    { id: 'T4', wbs: '4', name: `Tubulacao — ${m}m`, duration: Math.max(2, Math.ceil(m / 60)), predecessors: ['T3'], unitCost: 4200 },
    { id: 'T5', wbs: '4.1', name: 'PVs e Conexoes', duration: Math.max(2, Math.ceil(m / 150)), predecessors: ['T4'], unitCost: 3800 },
    { id: 'T6', wbs: '5', name: 'Estanqueidade', duration: 2, predecessors: ['T5'], unitCost: 1200 },
    { id: 'T7', wbs: '6', name: `Reaterro — ${m}m`, duration: Math.max(1, Math.ceil(m / 80)), predecessors: ['T6'], unitCost: 2500 },
    { id: 'T8', wbs: '7', name: `Pavimentacao — ${m}m`, duration: Math.max(2, Math.ceil(m / 40)), predecessors: ['T7'], unitCost: 5500 },
    { id: 'T9', wbs: '8', name: 'Limpeza/Desmobilizacao', duration: 3, predecessors: ['T8'], unitCost: 1800 },
    { id: 'T10', wbs: '9', name: 'Vistoria', duration: 2, predecessors: ['T9'], unitCost: 800 },
  ];
}

// ============================================================================
// SECTION 8 — MS Project XML Export
// ============================================================================

/** Export MS Project XML */
export function exportarMSProjectXML(tasks: Task[], nome: string): string {
  const now = new Date().toISOString().substring(0, 19);
  const start = new Date();
  start.setDate(start.getDate() + ((1 + 7 - start.getDay()) % 7 || 7));
  const addDays = (d: number) => { const dt = new Date(start); dt.setDate(dt.getDate() + d); return dt.toISOString().substring(0, 10) + 'T08:00:00'; };

  const xml = tasks.map((t, i) => `<Task><UID>${i + 1}</UID><ID>${i + 1}</ID><Name>${t.name.replace(/&/g, '&amp;')}</Name><WBS>${t.wbs}</WBS><Duration>PT${t.duration * 8}H0M0S</Duration><Start>${addDays(t.inicio ?? 0)}</Start><Finish>${addDays(t.fim ?? t.duration)}</Finish><Critical>${t.caminoCritico ? 1 : 0}</Critical></Task>`).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<Project xmlns="http://schemas.microsoft.com/project">\n<Name>${nome}</Name>\n<CreationDate>${now}</CreationDate>\n<Tasks>\n${xml}\n</Tasks>\n</Project>`;
}

// ============================================================================
// SECTION 9 — Trecho Cronograma (from scheduleEngine)
// ============================================================================

/** Calcula cronograma para todos os trechos, agrupados por area */
export function calcCronogramaTrechos(
  trechos: Trecho[],
  cfg: ConfigProjeto = CONFIG_PADRAO,
  numEquipes?: number
): CronogramaResult {
  const prod = cfg.produtividade_m_dia;
  const dtInicio = new Date(cfg.dataInicio + 'T00:00:00');

  // -- Calcular duracao de cada trecho --
  for (const t of trechos) {
    t.duracaoDias = Math.max(1, Math.ceil(t.comprimento_m / prod));
  }

  // -- Agrupar por area --
  const porArea = new Map<string, Trecho[]>();
  for (const t of trechos) {
    const area = t.area || 'Geral';
    if (!porArea.has(area)) porArea.set(area, []);
    porArea.get(area)!.push(t);
  }

  // -- Determinar numero de equipes --
  const extTotal = trechos.reduce((s, t) => s + t.comprimento_m, 0);
  const diasTotaisSeq = Math.ceil(extTotal / prod);
  const nEquipes = numEquipes ?? Math.max(1, porArea.size); // 1 equipe por area

  // -- Sequenciar por area (cada area em paralelo com equipe diferente) --
  let eqIdx = 0;
  const areas = Array.from(porArea.entries());

  for (const [area, areaTrechos] of areas) {
    const eqNome = `EQ-${String(eqIdx + 1).padStart(2, '0')}`;
    let cursor = new Date(dtInicio);

    for (const t of areaTrechos) {
      t.equipe = eqNome;
      t.dataInicioPlan = isoDate(cursor);
      const fim = addDiasUteis(cursor, t.duracaoDias);
      t.dataFimPlan = isoDate(fim);

      // Predecessores: trecho anterior na mesma area
      const idx = areaTrechos.indexOf(t);
      if (idx > 0) {
        t.predecessores = [areaTrechos[idx - 1].id];
      } else {
        t.predecessores = [];
      }

      cursor = fim;
    }
    eqIdx = (eqIdx + 1) % nEquipes;
  }

  // -- Gerar semanas do Gantt --
  let minDate = new Date(dtInicio);
  let maxDate = new Date(dtInicio);
  for (const t of trechos) {
    const ini = new Date(t.dataInicioPlan + 'T00:00:00');
    const fim = new Date(t.dataFimPlan + 'T00:00:00');
    if (ini < minDate) minDate = ini;
    if (fim > maxDate) maxDate = fim;
  }

  const semanas: SemanaGantt[] = [];
  let semCursor = inicioSemana(minDate);
  let semIdx = 1;
  while (semCursor <= maxDate) {
    const semFim = new Date(semCursor);
    semFim.setDate(semFim.getDate() + 5); // segunda -> sabado
    const meses = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
    const label = `S${semIdx}\n${semCursor.getDate()}-${semFim.getDate()}/${meses[semCursor.getMonth()]}`;

    semanas.push({ id: `S${semIdx}`, label, inicio: new Date(semCursor), fim: semFim });
    semCursor.setDate(semCursor.getDate() + 7);
    semIdx++;
  }

  // -- Atribuir semana de execucao a cada trecho --
  for (const t of trechos) {
    const ini = new Date(t.dataInicioPlan + 'T00:00:00');
    const sem = semanas.find(s => ini >= s.inicio && ini <= s.fim);
    t.semanaExecucao = sem?.id || 'S1';
  }

  const totalDias = Math.ceil((maxDate.getTime() - minDate.getTime()) / (1000*60*60*24));

  return {
    trechos,
    semanas,
    totalDias,
    totalSemanas: semanas.length,
    numEquipes: nEquipes,
  };
}

/** Dimensionamento inverso: dado prazo em dias, quantas equipes precisa? */
export function dimensionarEquipes(
  trechos: Trecho[],
  prazoDias: number,
  prod: number = 6
): { equipes: number; extPorEquipe: number; diasPorEquipe: number } {
  const extTotal = trechos.reduce((s, t) => s + t.comprimento_m, 0);
  const diasTotais = extTotal / prod;
  const equipes = Math.ceil(diasTotais / prazoDias);
  return {
    equipes,
    extPorEquipe: r2(extTotal / equipes),
    diasPorEquipe: r2(diasTotais / equipes),
  };
}

/** Gera Gantt financeiro: distribuicao de custo por semana */
export function ganttFinanceiro(
  trechos: Trecho[],
  semanas: SemanaGantt[]
): { semana: string; rede: number; pv: number; ramal: number; pavim: number; total: number; acumulado: number }[] {
  const result: { semana: string; rede: number; pv: number; ramal: number; pavim: number; total: number; acumulado: number }[] = [];
  let acc = 0;

  for (const s of semanas) {
    const trechosSemana = trechos.filter(t => t.semanaExecucao === s.id);
    const rede = trechosSemana.reduce((sum, t) => sum + t.custoTubo + t.custoEscavacao + t.custoReaterro, 0);
    const pv = trechosSemana.reduce((sum, t) => sum + t.custoPV, 0);
    const ramal = trechosSemana.reduce((sum, t) => sum + t.custoRamalAgua + t.custoRamalEsgoto + t.custoCaixaInspecao, 0);
    const pavim = trechosSemana.reduce((sum, t) => sum + t.custoPavimentacao, 0);
    const total = rede + pv + ramal + pavim;
    acc += total;
    result.push({ semana: s.id, rede: r2(rede), pv: r2(pv), ramal: r2(ramal), pavim: r2(pavim), total: r2(total), acumulado: r2(acc) });
  }

  return result;
}

// ============================================================================
// SECTION 10 — TrechoSchedule (localStorage-backed, from trechoSchedule)
// ============================================================================

const STORAGE_KEY = "hydronetwork_trecho_schedule";
const CONFIG_KEY = "hydronetwork_schedule_config";

export function loadScheduleItems(): TrechoScheduleItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveScheduleItems(items: TrechoScheduleItem[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

export function loadScheduleConfig(): ScheduleConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* fallthrough */ }
  return {
    dataInicioGlobal: new Date().toISOString().slice(0, 10),
    produtividadeGlobal: 12,
    numEquipesGlobal: 1,
    diasUteisPorSemana: 5,
    feriados: [],
  };
}

export function saveScheduleConfig(config: ScheduleConfig): void {
  localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
}

export function calculateDuration(comprimento: number, produtividade: number, numEquipes: number): number {
  if (produtividade <= 0 || numEquipes <= 0) return 1;
  return Math.ceil(comprimento / (produtividade * numEquipes));
}

export function generateSchedule(
  trechos: TrechoInput[],
  config: ScheduleConfig
): TrechoScheduleItem[] {
  const existing = loadScheduleItems();
  const colors = ["#2563eb", "#ea580c", "#16a34a", "#7c3aed", "#dc2626", "#0891b2", "#ca8a04", "#be185d"];

  let currentDate = config.dataInicioGlobal;

  const items: TrechoScheduleItem[] = trechos.map((t, i) => {
    // Check if there's an existing item with manual dates
    const prev = existing.find(e => e.trechoKey === t.trechoKey);
    const produtividade = prev?.produtividade || config.produtividadeGlobal;
    const numEquipes = prev?.numEquipes || config.numEquipesGlobal;

    const duracao = calculateDuration(t.comprimento, produtividade, numEquipes);

    let dataInicio: string;
    let dataFim: string;
    let manualDates = false;

    if (prev?.manualDates) {
      dataInicio = prev.dataInicio;
      dataFim = prev.dataFim;
      manualDates = true;
    } else {
      dataInicio = currentDate;
      dataFim = addBusinessDays(dataInicio, duracao, config.diasUteisPorSemana, config.feriados);
      // Sequential: next trecho starts after this one
      currentDate = addBusinessDays(dataFim, 0, config.diasUteisPorSemana, config.feriados);
    }

    return {
      trechoKey: t.trechoKey,
      nomeTrecho: t.nomeTrecho,
      comprimento: t.comprimento,
      produtividade,
      numEquipes,
      duracao,
      dataInicio,
      dataFim,
      custoTotal: t.custoTotal,
      progressoPct: t.progressoPct,
      dependencias: prev?.dependencias || [],
      manualDates,
      cor: colors[i % colors.length],
    };
  });

  saveScheduleItems(items);
  return items;
}

export function updateScheduleItem(
  trechoKey: string,
  updates: Partial<TrechoScheduleItem>
): TrechoScheduleItem | null {
  const items = loadScheduleItems();
  const idx = items.findIndex(i => i.trechoKey === trechoKey);
  if (idx < 0) return null;

  items[idx] = { ...items[idx], ...updates };

  // If user set dates manually, mark it
  if (updates.dataInicio || updates.dataFim) {
    items[idx].manualDates = true;
  }

  // If productivity or teams changed, recalculate duration
  if (updates.produtividade || updates.numEquipes) {
    const item = items[idx];
    item.duracao = calculateDuration(item.comprimento, item.produtividade, item.numEquipes);
    if (!item.manualDates) {
      // Recalculate end date
      const config = loadScheduleConfig();
      item.dataFim = addBusinessDays(item.dataInicio, item.duracao, config.diasUteisPorSemana, config.feriados);
    }
  }

  saveScheduleItems(items);
  return items[idx];
}

export function generateGanttData(scheduleItems: TrechoScheduleItem[]): GanttItem[] {
  if (scheduleItems.length === 0) return [];

  const projectStart = new Date(
    scheduleItems.reduce((min, i) => i.dataInicio < min ? i.dataInicio : min, scheduleItems[0].dataInicio) + "T12:00:00"
  );

  return scheduleItems.map(item => {
    const start = new Date(item.dataInicio + "T12:00:00");
    const end = new Date(item.dataFim + "T12:00:00");
    const startDay = Math.round((start.getTime() - projectStart.getTime()) / (1000 * 60 * 60 * 24));
    const widthDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));

    return {
      id: item.trechoKey,
      trecho: item.nomeTrecho,
      dataInicio: start,
      dataFim: end,
      duracao: item.duracao,
      progresso: item.progressoPct,
      custo: item.custoTotal,
      cor: item.cor,
      startDay,
      widthDays,
    };
  });
}

export function getScheduleSummary(items: TrechoScheduleItem[]): ScheduleSummary {
  if (items.length === 0) {
    return {
      totalTrechos: 0,
      duracaoTotal: 0,
      dataInicioProjeto: "",
      dataFimProjeto: "",
      custoTotal: 0,
      progressoMedio: 0,
    };
  }

  const dataInicio = items.reduce((min, i) => i.dataInicio < min ? i.dataInicio : min, items[0]?.dataInicio ?? '');
  const dataFim = items.reduce((max, i) => i.dataFim > max ? i.dataFim : max, items[0]?.dataFim ?? '');
  const duracaoTotal = Math.round(
    (new Date(dataFim + "T12:00:00").getTime() - new Date(dataInicio + "T12:00:00").getTime()) / (1000 * 60 * 60 * 24)
  );

  return {
    totalTrechos: items.length,
    duracaoTotal,
    dataInicioProjeto: dataInicio,
    dataFimProjeto: dataFim,
    custoTotal: items.reduce((s, i) => s + i.custoTotal, 0),
    progressoMedio: items.length > 0
      ? Math.round(items.reduce((s, i) => s + i.progressoPct, 0) / items.length * 100) / 100
      : 0,
  };
}
