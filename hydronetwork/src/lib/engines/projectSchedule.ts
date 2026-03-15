// ============================================================================
// projectSchedule.ts — Cronograma CPM + Gantt (MODULE 26)
// Ported from nery/src/lib/projectSchedule.ts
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

/** CPM — Critical Path Method */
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

export function buildGanttData(tasks: Task[]): GanttBar[] {
  return tasks.map(t => ({
    id: t.id, wbs: t.wbs, name: t.name,
    start: t.inicio ?? 0, end: t.fim ?? t.duration, duration: t.duration,
    percentComplete: t.percentComplete ?? 0,
    critical: t.caminoCritico ?? false,
    color: t.caminoCritico ? 'hsl(var(--destructive))' : 'hsl(var(--primary))',
  }));
}

/** Gera cronograma padrão para um trecho de esgoto */
export function gerarCronogramaPadrao(trecho: string, extensaoM: number): Task[] {
  const m = Math.round(extensaoM);
  return [
    { id: 'T0', wbs: '1', name: 'Mobilização', duration: 5, predecessors: [], unitCost: 2000 },
    { id: 'T1', wbs: '2', name: `Topografia — ${trecho}`, duration: 3, predecessors: ['T0'], unitCost: 1500 },
    { id: 'T2', wbs: '3', name: `Escavação — ${m}m`, duration: Math.max(3, Math.ceil(m / 50)), predecessors: ['T1'], unitCost: 3500 },
    { id: 'T3', wbs: '3.1', name: 'Escoramento/Drenagem', duration: Math.max(1, Math.ceil(m / 60)), predecessors: ['T2'], unitCost: 2800 },
    { id: 'T4', wbs: '4', name: `Tubulação — ${m}m`, duration: Math.max(2, Math.ceil(m / 60)), predecessors: ['T3'], unitCost: 4200 },
    { id: 'T5', wbs: '4.1', name: 'PVs e Conexões', duration: Math.max(2, Math.ceil(m / 150)), predecessors: ['T4'], unitCost: 3800 },
    { id: 'T6', wbs: '5', name: 'Estanqueidade', duration: 2, predecessors: ['T5'], unitCost: 1200 },
    { id: 'T7', wbs: '6', name: `Reaterro — ${m}m`, duration: Math.max(1, Math.ceil(m / 80)), predecessors: ['T6'], unitCost: 2500 },
    { id: 'T8', wbs: '7', name: `Pavimentação — ${m}m`, duration: Math.max(2, Math.ceil(m / 40)), predecessors: ['T7'], unitCost: 5500 },
    { id: 'T9', wbs: '8', name: 'Limpeza/Desmobilização', duration: 3, predecessors: ['T8'], unitCost: 1800 },
    { id: 'T10', wbs: '9', name: 'Vistoria', duration: 2, predecessors: ['T9'], unitCost: 800 },
  ];
}

/** Export MS Project XML */
export function exportarMSProjectXML(tasks: Task[], nome: string): string {
  const now = new Date().toISOString().substring(0, 19);
  const start = new Date();
  start.setDate(start.getDate() + ((1 + 7 - start.getDay()) % 7 || 7));
  const addDays = (d: number) => { const dt = new Date(start); dt.setDate(dt.getDate() + d); return dt.toISOString().substring(0, 10) + 'T08:00:00'; };

  const xml = tasks.map((t, i) => `<Task><UID>${i + 1}</UID><ID>${i + 1}</ID><Name>${t.name.replace(/&/g, '&amp;')}</Name><WBS>${t.wbs}</WBS><Duration>PT${t.duration * 8}H0M0S</Duration><Start>${addDays(t.inicio ?? 0)}</Start><Finish>${addDays(t.fim ?? t.duration)}</Finish><Critical>${t.caminoCritico ? 1 : 0}</Critical></Task>`).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<Project xmlns="http://schemas.microsoft.com/project">\n<Name>${nome}</Name>\n<CreationDate>${now}</CreationDate>\n<Tasks>\n${xml}\n</Tasks>\n</Project>`;
}
