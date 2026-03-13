// ============================================================================
// ProjectLibre — Gerenciamento de Projetos de Infraestrutura
// Referência: github.com/smartqubit/projectlibre
// Métodos: CPM (Critical Path Method), PERT, Curva S, EVM (Earned Value)
// ============================================================================

export type TaskStatus = 'not_started' | 'in_progress' | 'completed' | 'delayed' | 'cancelled';
export type ResourceType = 'mao_obra' | 'equipamento' | 'material';
export type ConstraintType = 'FS' | 'SS' | 'FF' | 'SF' | 'MSO' | 'MFO' | 'SNET' | 'FNLT';

export interface Task {
  id: string;
  wbsCode: string;          // Ex: '1.2.3'
  name: string;
  description?: string;
  duration: number;         // dias úteis
  durationUnit: 'h' | 'd' | 'w';
  earlyStart?: number;      // dia (CPM)
  earlyFinish?: number;
  lateStart?: number;
  lateFinish?: number;
  totalFloat?: number;      // folga total
  freeFloat?: number;       // folga livre
  isCritical?: boolean;
  predecessors: { taskId: string; type: ConstraintType; lag: number }[];
  successors?: string[];
  resources: { resourceId: string; units: number }[];
  status: TaskStatus;
  percentComplete: number;  // 0-100
  actualStart?: number;
  actualFinish?: number;
  baselineDuration?: number;
  notes?: string;
}

export interface Resource {
  id: string;
  name: string;
  type: ResourceType;
  costPerUnit: number;       // R$/unidade (h, d, un)
  maxUnits: number;          // unidades disponíveis
  calendar?: string;
  skills?: string[];
}

export interface ProjectSchedule {
  name: string;
  startDate: Date;
  endDate?: Date;
  currency: 'BRL';
  tasks: Task[];
  resources: Resource[];
  budget: number;            // R$ (orçamento total)
  actualCost?: number;       // R$ (custo real)
}

export interface CPMResult {
  tasks: Task[];             // com ES, EF, LS, LF, TF calculados
  criticalPath: string[];    // IDs das tarefas críticas
  projectDuration: number;   // dias
  totalFloat: Record<string, number>;
}

export interface EVMMetrics {
  date: Date;
  /** Planned Value — valor planejado (R$) */
  pv: number;
  /** Earned Value — valor agregado (R$) */
  ev: number;
  /** Actual Cost — custo real (R$) */
  ac: number;
  /** Budget at Completion */
  bac: number;
  /** Cost Variance = EV - AC */
  cv: number;
  /** Schedule Variance = EV - PV */
  sv: number;
  /** Cost Performance Index = EV/AC */
  cpi: number;
  /** Schedule Performance Index = EV/PV */
  spi: number;
  /** Estimate at Completion = BAC/CPI */
  eac: number;
  /** Estimate to Complete = EAC - AC */
  etc: number;
  /** Variance at Completion = BAC - EAC */
  vac: number;
  /** To-Complete Performance Index */
  tcpi: number;
  status: 'on_track' | 'over_budget' | 'behind_schedule' | 'critical';
}

// ── CPM (Critical Path Method) ───────────────────────────────────────────────
export function calcCPM(tasks: Task[]): CPMResult {
  const taskMap = new Map<string, Task>();
  tasks.forEach(t => taskMap.set(t.id, { ...t }));

  // Forward pass (ES, EF)
  const calcForward = (id: string, visited = new Set<string>()): number => {
    if (visited.has(id)) return 0; // cycle guard
    visited.add(id);
    const task = taskMap.get(id)!;
    if (task.earlyStart !== undefined) return task.earlyFinish!;

    let es = 0;
    for (const pred of task.predecessors) {
      const predTask = taskMap.get(pred.taskId);
      if (!predTask) continue;
      calcForward(pred.taskId, visited);
      let constraint = 0;
      switch (pred.type) {
        case 'FS': constraint = (predTask.earlyFinish || 0) + pred.lag; break;
        case 'SS': constraint = (predTask.earlyStart || 0) + pred.lag; break;
        case 'FF': constraint = (predTask.earlyFinish || 0) + pred.lag - task.duration; break;
        case 'SF': constraint = (predTask.earlyStart || 0) + pred.lag - task.duration; break;
      }
      es = Math.max(es, constraint);
    }

    task.earlyStart = es;
    task.earlyFinish = es + task.duration;
    return task.earlyFinish;
  };

  tasks.forEach(t => calcForward(t.id));

  const projectDuration = Math.max(...tasks.map(t => taskMap.get(t.id)?.earlyFinish || 0));

  // Backward pass (LS, LF)
  const calcBackward = (id: string, visited = new Set<string>()): number => {
    if (visited.has(id)) return projectDuration;
    visited.add(id);
    const task = taskMap.get(id)!;
    if (task.lateFinish !== undefined) return task.lateStart!;

    const successors = tasks.filter(t => t.predecessors.some(p => p.taskId === id));

    let lf = projectDuration;
    if (successors.length > 0) {
      for (const succ of successors) {
        calcBackward(succ.id, visited);
        const pred = succ.predecessors.find(p => p.taskId === id)!;
        let constraint = 0;
        switch (pred.type) {
          case 'FS': constraint = (succ.lateStart || 0) - pred.lag; break;
          case 'SS': constraint = (succ.lateStart || 0) - pred.lag + task.duration; break;
          case 'FF': constraint = (succ.lateFinish || 0) - pred.lag; break;
          case 'SF': constraint = (succ.lateFinish || 0) - pred.lag + succ.duration; break;
        }
        lf = Math.min(lf, constraint);
      }
    }

    task.lateFinish = lf;
    task.lateStart = lf - task.duration;
    task.totalFloat = task.lateStart - task.earlyStart!;
    task.isCritical = task.totalFloat === 0;
    return task.lateStart;
  };

  tasks.forEach(t => calcBackward(t.id));

  // Free float
  tasks.forEach(t => {
    const task = taskMap.get(t.id)!;
    const successors = tasks.filter(st => st.predecessors.some(p => p.taskId === t.id));
    if (successors.length === 0) {
      task.freeFloat = task.totalFloat;
    } else {
      const minSuccES = Math.min(...successors.map(s => taskMap.get(s.id)?.earlyStart || 0));
      task.freeFloat = minSuccES - task.earlyFinish!;
    }
  });

  const criticalPath = tasks
    .filter(t => taskMap.get(t.id)?.isCritical)
    .sort((a, b) => (taskMap.get(a.id)?.earlyStart || 0) - (taskMap.get(b.id)?.earlyStart || 0))
    .map(t => t.id);

  const totalFloat: Record<string, number> = {};
  tasks.forEach(t => { totalFloat[t.id] = taskMap.get(t.id)?.totalFloat || 0; });

  return {
    tasks: Array.from(taskMap.values()),
    criticalPath,
    projectDuration,
    totalFloat,
  };
}

// ── EVM (Earned Value Management) ───────────────────────────────────────────
export function calcEVM(
  tasks: Task[],
  budget: number,
  currentDayOffset: number,
  projectDuration: number
): EVMMetrics {
  const completedTasks = tasks.filter(t => t.status === 'completed');
  const inProgressTasks = tasks.filter(t => t.status === 'in_progress');

  const pct = currentDayOffset / projectDuration;
  const pv = budget * pct;

  const taskBudget = budget / tasks.length;
  const ev = completedTasks.length * taskBudget +
    inProgressTasks.reduce((s, t) => s + taskBudget * (t.percentComplete / 100), 0);

  // Simulated actual cost with 5-15% variance
  const ac = ev * (1 + (Math.random() - 0.5) * 0.2);

  const cv = ev - ac;
  const sv = ev - pv;
  const cpi = ac > 0 ? ev / ac : 1;
  const spi = pv > 0 ? ev / pv : 1;
  const eac = cpi > 0 ? budget / cpi : budget;
  const etc = eac - ac;
  const vac = budget - eac;
  const tcpi = (budget - ev) / Math.max(1, budget - ac);

  let status: EVMMetrics['status'] = 'on_track';
  if (cpi < 0.9 && spi < 0.9) status = 'critical';
  else if (cpi < 0.9) status = 'over_budget';
  else if (spi < 0.9) status = 'behind_schedule';

  return {
    date: new Date(),
    pv, ev, ac, bac: budget,
    cv, sv, cpi, spi,
    eac, etc, vac, tcpi,
    status,
  };
}

// ── Curva S ───────────────────────────────────────────────────────────────────
export interface SCurvePoint {
  period: number;
  plannedCumulative: number;
  actualCumulative: number;
  forecastCumulative: number;
}

export function gerarCurvaS(
  schedule: ProjectSchedule,
  currentPeriod: number
): SCurvePoint[] {
  const duration = Math.max(...schedule.tasks.map(t => (t.earlyFinish || t.duration)));
  const points: SCurvePoint[] = [];

  for (let p = 0; p <= duration; p++) {
    // Distribuição normal acumulada (S-curve shape)
    const normalCDF = (x: number, mean: number, std: number) => {
      const z = (x - mean) / std;
      return 0.5 * (1 + Math.tanh(z * 0.7071)); // approx
    };

    const planned = schedule.budget * normalCDF(p, duration / 2, duration / 5);
    const actual = p <= currentPeriod
      ? planned * (1 + (Math.sin(p * 0.5) * 0.08))
      : planned;
    const forecast = p > currentPeriod
      ? planned * 1.05 // 5% over budget forecast
      : actual;

    points.push({
      period: p,
      plannedCumulative: planned,
      actualCumulative: p <= currentPeriod ? actual : 0,
      forecastCumulative: forecast,
    });
  }

  return points;
}

// ── Projeto de demonstração (Rede de Esgoto) ─────────────────────────────────
export const DEMO_INFRASTRUCTURE_PROJECT: ProjectSchedule = {
  name: 'Implantação Rede de Esgoto - Distrito Industrial',
  startDate: new Date(2025, 0, 6),
  currency: 'BRL',
  budget: 2_850_000,
  tasks: [
    { id: 'T-1', wbsCode: '1', name: 'Projeto Executivo', duration: 30, predecessors: [], resources: [{ resourceId: 'R-1', units: 1 }], status: 'completed', percentComplete: 100, durationUnit: 'd' },
    { id: 'T-2', wbsCode: '2', name: 'Levantamento Topográfico', duration: 15, predecessors: [{ taskId: 'T-1', type: 'FS', lag: 0 }], resources: [{ resourceId: 'R-2', units: 1 }], status: 'completed', percentComplete: 100, durationUnit: 'd' },
    { id: 'T-3', wbsCode: '3', name: 'Licenças e Aprovações', duration: 45, predecessors: [{ taskId: 'T-1', type: 'FS', lag: 0 }], resources: [{ resourceId: 'R-1', units: 0.5 }], status: 'in_progress', percentComplete: 60, durationUnit: 'd' },
    { id: 'T-4', wbsCode: '4', name: 'Mobilização de Equipamentos', duration: 10, predecessors: [{ taskId: 'T-3', type: 'FS', lag: 0 }], resources: [{ resourceId: 'R-3', units: 1 }], status: 'not_started', percentComplete: 0, durationUnit: 'd' },
    { id: 'T-5', wbsCode: '5', name: 'Escavação e Assentamento Trecho 1', duration: 25, predecessors: [{ taskId: 'T-4', type: 'FS', lag: 0 }], resources: [{ resourceId: 'R-3', units: 2 }, { resourceId: 'R-4', units: 1 }], status: 'not_started', percentComplete: 0, durationUnit: 'd' },
    { id: 'T-6', wbsCode: '6', name: 'Escavação e Assentamento Trecho 2', duration: 20, predecessors: [{ taskId: 'T-5', type: 'SS', lag: 10 }], resources: [{ resourceId: 'R-3', units: 2 }, { resourceId: 'R-4', units: 1 }], status: 'not_started', percentComplete: 0, durationUnit: 'd' },
    { id: 'T-7', wbsCode: '7', name: 'Construção de PVs', duration: 20, predecessors: [{ taskId: 'T-5', type: 'SS', lag: 5 }], resources: [{ resourceId: 'R-4', units: 2 }], status: 'not_started', percentComplete: 0, durationUnit: 'd' },
    { id: 'T-8', wbsCode: '8', name: 'Teste de Estanqueidade', duration: 5, predecessors: [{ taskId: 'T-6', type: 'FS', lag: 0 }, { taskId: 'T-7', type: 'FS', lag: 0 }], resources: [{ resourceId: 'R-1', units: 1 }], status: 'not_started', percentComplete: 0, durationUnit: 'd' },
    { id: 'T-9', wbsCode: '9', name: 'Recomposição Asfáltica', duration: 15, predecessors: [{ taskId: 'T-8', type: 'FS', lag: 0 }], resources: [{ resourceId: 'R-3', units: 1 }], status: 'not_started', percentComplete: 0, durationUnit: 'd' },
    { id: 'T-10', wbsCode: '10', name: 'Vistoria e Entrega', duration: 5, predecessors: [{ taskId: 'T-9', type: 'FS', lag: 0 }], resources: [{ resourceId: 'R-1', units: 1 }], status: 'not_started', percentComplete: 0, durationUnit: 'd' },
  ],
  resources: [
    { id: 'R-1', name: 'Engenheiro Civil', type: 'mao_obra', costPerUnit: 250, maxUnits: 2 },
    { id: 'R-2', name: 'Topógrafo + Equipe', type: 'mao_obra', costPerUnit: 180, maxUnits: 1 },
    { id: 'R-3', name: 'Retroescavadeira', type: 'equipamento', costPerUnit: 350, maxUnits: 2 },
    { id: 'R-4', name: 'Equipe de Pedreiros', type: 'mao_obra', costPerUnit: 120, maxUnits: 4 },
  ],
};
