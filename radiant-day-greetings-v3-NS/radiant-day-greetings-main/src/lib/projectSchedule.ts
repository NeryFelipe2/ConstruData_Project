// ============================================================================
// ProjectLibre — Cronograma de Obras CPM
// Critical Path Method (CPM), Gantt, MS-Project XML Export
// ============================================================================

export interface Task {
  id: string;
  wbs: string;           // ex: "1.2.3"
  name: string;
  duration: number;      // dias úteis
  predecessors: string[]; // IDs
  resourceName?: string;
  unitCost?: number;     // R$/dia
  percentComplete?: number;
  // CPM calculated
  inicio?: number;       // ES — Early Start
  fim?: number;          // EF — Early Finish
  inicioMaisTarde?: number; // LS — Late Start
  fimMaisTarde?: number;    // LF — Late Finish
  folga?: number;           // Float
  caminoCritico?: boolean;
}

export interface ScheduleResult {
  tasks: Task[];
  duracao: number;    // total project duration (dias)
  caminoCritico: string[];  // task IDs
  custoTotal: number;
  warnings: string[];
}

// ── CPM Engine ───────────────────────────────────────────────────────────────

export function calcularCPM(tasks: Task[]): ScheduleResult {
  const warnings: string[] = [];
  const taskMap = new Map<string, Task>();
  const work = tasks.map(t => ({ ...t }));
  work.forEach(t => taskMap.set(t.id, t));

  // Topological sort (Kahn's algorithm)
  const inDeg = new Map<string, number>();
  const adj = new Map<string, string[]>();
  work.forEach(t => {
    inDeg.set(t.id, t.predecessors.length);
    adj.set(t.id, []);
  });
  work.forEach(t => {
    t.predecessors.forEach(pred => {
      const list = adj.get(pred) ?? [];
      list.push(t.id);
      adj.set(pred, list);
    });
  });

  const queue: string[] = [];
  inDeg.forEach((deg, id) => { if (deg === 0) queue.push(id); });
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
    warnings.push('⚠️ Dependências cíclicas detectadas — CPM calculado parcialmente.');
    // Add remaining tasks
    work.forEach(t => { if (!sorted.includes(t.id)) sorted.push(t.id); });
  }

  // Forward pass (ES/EF)
  const sortedTasks = sorted.map(id => taskMap.get(id)!).filter(Boolean);
  sortedTasks.forEach(t => {
    const maxPredFim = t.predecessors.reduce((max, predId) => {
      const pred = taskMap.get(predId);
      return pred ? Math.max(max, pred.fim ?? 0) : max;
    }, 0);
    t.inicio = maxPredFim;
    t.fim = t.inicio + t.duration;
  });

  const projectDuration = Math.max(...work.map(t => t.fim ?? 0));

  // Backward pass (LS/LF)
  [...sortedTasks].reverse().forEach(t => {
    const successors = work.filter(s => s.predecessors.includes(t.id));
    if (successors.length === 0) {
      t.fimMaisTarde = projectDuration;
    } else {
      t.fimMaisTarde = Math.min(...successors.map(s => s.inicioMaisTarde ?? projectDuration));
    }
    t.inicioMaisTarde = t.fimMaisTarde! - t.duration;
    t.folga = t.inicioMaisTarde! - t.inicio!;
    t.caminoCritico = Math.abs(t.folga) < 0.001;
  });

  const caminoCritico = work.filter(t => t.caminoCritico).map(t => t.id);
  const custoTotal = work.reduce((s, t) => s + (t.duration * (t.unitCost ?? 0)), 0);

  return { tasks: work, duracao: projectDuration, caminoCritico, custoTotal, warnings };
}

// ── Gantt Data ───────────────────────────────────────────────────────────────

export interface GanttBar {
  id: string;
  wbs: string;
  name: string;
  start: number;
  end: number;
  duration: number;
  percentComplete: number;
  critical: boolean;
  color: string;
  resourceName: string;
}

export function buildGanttData(tasks: Task[]): GanttBar[] {
  return tasks.map(t => ({
    id: t.id,
    wbs: t.wbs,
    name: t.name,
    start: t.inicio ?? 0,
    end: t.fim ?? t.duration,
    duration: t.duration,
    percentComplete: t.percentComplete ?? 0,
    critical: t.caminoCritico ?? false,
    color: t.caminoCritico ? 'hsl(var(--destructive))' : 'hsl(var(--primary))',
    resourceName: t.resourceName ?? 'Não alocado',
  }));
}

// ── Default Schedule (typical sewer main contract) ───────────────────────────

export function gerarCronogramaPadrao(trecho: string, extensaoM: number): Task[] {
  const metros = Math.round(extensaoM);
  const diasEscavacao = Math.max(3, Math.ceil(metros / 50));      // 50m/dia
  const diasTubulacao = Math.max(2, Math.ceil(metros / 60));      // 60m/dia
  const diasReaterro = Math.max(1, Math.ceil(metros / 80));       // 80m/dia
  const diasPavimento = Math.max(2, Math.ceil(metros / 40));      // 40m/dia

  return [
    { id: 'T0', wbs: '1', name: 'Mobilização e Canteiro', duration: 5, predecessors: [], resourceName: 'Adm', unitCost: 2000, percentComplete: 0 },
    { id: 'T1', wbs: '2', name: `Locação e Serviços Topográficos — ${trecho}`, duration: 3, predecessors: ['T0'], resourceName: 'Topografia', unitCost: 1500, percentComplete: 0 },
    { id: 'T2', wbs: '3', name: `Escavação de Valas — ${metros} m`, duration: diasEscavacao, predecessors: ['T1'], resourceName: 'Escavação', unitCost: 3500, percentComplete: 0 },
    { id: 'T3', wbs: '3.1', name: 'Escoramento e Drenagem de Vala', duration: Math.max(1, diasEscavacao - 1), predecessors: ['T2'], resourceName: 'Estruturas', unitCost: 2800, percentComplete: 0 },
    { id: 'T4', wbs: '4', name: `Assentamento de Tubulação — ${metros} m`, duration: diasTubulacao, predecessors: ['T3'], resourceName: 'Tubulação', unitCost: 4200, percentComplete: 0 },
    { id: 'T5', wbs: '4.1', name: 'Instalação de PVs e Conexões', duration: Math.max(2, Math.ceil(metros / 150)), predecessors: ['T4'], resourceName: 'Tubulação', unitCost: 3800, percentComplete: 0 },
    { id: 'T6', wbs: '5', name: 'Ensaio de Estanqueidade', duration: 2, predecessors: ['T5'], resourceName: 'Controle Qualidade', unitCost: 1200, percentComplete: 0 },
    { id: 'T7', wbs: '6', name: `Reaterro e Compactação — ${metros} m`, duration: diasReaterro, predecessors: ['T6'], resourceName: 'Reaterro', unitCost: 2500, percentComplete: 0 },
    { id: 'T8', wbs: '7', name: `Reposição de Pavimento — ${metros} m`, duration: diasPavimento, predecessors: ['T7'], resourceName: 'Pavimentação', unitCost: 5500, percentComplete: 0 },
    { id: 'T9', wbs: '8', name: 'Limpeza Final e Desmobilização', duration: 3, predecessors: ['T8'], resourceName: 'Adm', unitCost: 1800, percentComplete: 0 },
    { id: 'T10', wbs: '9', name: 'Vistoria e Entrega', duration: 2, predecessors: ['T9'], resourceName: 'Fiscalização', unitCost: 800, percentComplete: 0 },
  ];
}

// ── MS Project XML Export ─────────────────────────────────────────────────────

export function exportarMSProjectXML(tasks: Task[], projetoNome: string): string {
  const now = new Date().toISOString().substring(0, 19);
  // Business start date: next Monday
  const startDate = new Date();
  startDate.setDate(startDate.getDate() + ((1 + 7 - startDate.getDay()) % 7 || 7));
  const startISO = startDate.toISOString().substring(0, 10) + 'T08:00:00';

  const addDays = (base: Date, days: number): string => {
    const d = new Date(base);
    d.setDate(d.getDate() + days);
    return d.toISOString().substring(0, 10) + 'T08:00:00';
  };

  const tasksXML = tasks.map((t, idx) => `    <Task>
      <UID>${idx + 1}</UID>
      <ID>${idx + 1}</ID>
      <Name>${t.name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</Name>
      <WBS>${t.wbs}</WBS>
      <OutlineNumber>${t.wbs}</OutlineNumber>
      <Duration>PT${t.duration * 8}H0M0S</Duration>
      <Work>PT${t.duration * 8}H0M0S</Work>
      <Start>${addDays(startDate, t.inicio ?? 0)}</Start>
      <Finish>${addDays(startDate, t.fim ?? t.duration)}</Finish>
      <TotalSlack>${(t.folga ?? 0) * 480}</TotalSlack>
      <Critical>${t.caminoCritico ? 1 : 0}</Critical>
      <PercentComplete>${t.percentComplete ?? 0}</PercentComplete>
      ${t.predecessors.map(pred => {
        const predIdx = tasks.findIndex(t2 => t2.id === pred);
        return predIdx >= 0 ? `<PredecessorLink><PredecessorUID>${predIdx + 1}</PredecessorUID><Type>1</Type></PredecessorLink>` : '';
      }).join('\n      ')}
    </Task>`).join('\n');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Project xmlns="http://schemas.microsoft.com/project">
  <Name>${projetoNome.replace(/&/g, '&amp;')}</Name>
  <Title>${projetoNome.replace(/&/g, '&amp;')}</Title>
  <CreationDate>${now}</CreationDate>
  <LastSaved>${now}</LastSaved>
  <StartDate>${startISO}</StartDate>
  <FinishDate>${addDays(startDate, tasks.reduce((m, t) => Math.max(m, t.fim ?? 0), 0))}</FinishDate>
  <FYStartDate>1</FYStartDate>
  <CurrencyCode>BRL</CurrencyCode>
  <Tasks>
    <Task>
      <UID>0</UID><ID>0</ID>
      <Name>${projetoNome.replace(/&/g, '&amp;')}</Name>
      <Start>${startISO}</Start>
      <Finish>${addDays(startDate, tasks.reduce((m, t) => Math.max(m, t.fim ?? 0), 0))}</Finish>
    </Task>
${tasksXML}
  </Tasks>
  <Resources/>
  <Assignments/>
</Project>`;
}
