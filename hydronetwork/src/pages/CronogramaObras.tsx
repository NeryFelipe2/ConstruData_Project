import { useState, useMemo, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import {
  Calendar, Download, Plus, Trash2, Flag, Clock, DollarSign, BarChart3,
  AlertTriangle, ClipboardList, Upload, Link2, Map as MapIcon, Edit3, GripHorizontal,
  Diamond, Minus,
} from 'lucide-react';
import {
  calcularCPM, gerarCronogramaPadrao, buildGanttData, buildInteractiveGanttData,
  exportarMSProjectXML, convertToRealDates, buildCurvaS,
  type Task, type ScheduleResult, type InteractiveGanttBar,
} from '@/lib/engines/projectSchedule';
import { toast } from 'sonner';
import { useProjectStore } from '@/store/useProjectStore';
import { eventBus, EVENTS } from '@/lib/engines/eventBus';
const CostDashboard = lazy(() => import('@/components/cronograma/CostDashboard').then(m => ({ default: m.CostDashboard })));
const MeasurementPanel = lazy(() => import('@/components/cronograma/MeasurementPanel').then(m => ({ default: m.MeasurementPanel })));
const ImportConfigPanel = lazy(() => import('@/components/cronograma/ImportConfigPanel').then(m => ({ default: m.ImportConfigPanel })));
import { useNavigate } from 'react-router-dom';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer } from 'recharts';

// Extended task type with trecho linking
interface LinkedTask extends Task {
  trechoIndices?: number[];
  frenteServico?: string;
  lote?: string;
}

// LPS status colors
const LPS_COLORS: Record<string, string> = {
  should: '#6b7280',  // gray
  can: '#3b82f6',     // blue
  will: '#eab308',    // yellow
  did: '#16a34a',     // green
  didnt: '#ef4444',   // red
};

// ── Drag state ──
interface DragState {
  taskId: string;
  type: 'move' | 'resize';
  startX: number;
  originalStart: number;
  originalDuration: number;
}

// ── Dependency drag state ──
interface DepDragState {
  fromId: string;
  mouseX: number;
  mouseY: number;
}

export default function CronogramaObras() {
  const navigate = useNavigate();
  const { trechosCalculados, dadosBrutos } = useProjectStore();
  const trechos = trechosCalculados.length > 0 ? trechosCalculados : dadosBrutos;

  const [tasks, setTasks] = useState<LinkedTask[]>(() => {
    const trecho = trechosCalculados[0];
    return gerarCronogramaPadrao(
      trecho ? `${trecho.montante}→${trecho.jusante}` : 'Trecho Principal',
      trecho ? trechosCalculados.reduce((s, t) => s + t.extensao, 0) : 500
    );
  });
  const [result, setResult] = useState<ScheduleResult | null>(null);
  const [curvaS, setCurvaS] = useState<Array<{ day: number; percent: number; cost: number }>>([]);
  const [projetoNome, setProjetoNome] = useState('Obra de Esgoto — SABESP');
  const [projectStartDate, setProjectStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [ganttZoom, setGanttZoom] = useState(12);
  const [showBaseline, setShowBaseline] = useState(true);
  const [baseline, setBaseline] = useState<Map<string, { start: number; end: number }>>(new Map());

  // Drag state
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [depDrag, setDepDrag] = useState<DepDragState | null>(null);
  const ganttContainerRef = useRef<HTMLDivElement>(null);

  // Listen for trecho events — recalculate CPM after duration changes
  useEffect(() => {
    const unsub1 = eventBus.on(EVENTS.TRECHO_UPDATED, (_idx: number, changes: any) => {
      if (changes.extensao) {
        setTasks(prev => {
          const updated = prev.map(t => {
            if (t.trechoIndices?.includes(_idx)) {
              const totalExt = t.trechoIndices.reduce((s, i) => s + (trechos[i]?.extensao ?? 0), 0);
              return { ...t, duration: Math.max(1, Math.ceil(totalExt / 50)) };
            }
            return t;
          });
          // Recalculate CPM with updated tasks
          const res = calcularCPM(updated);
          setResult(res);
          return updated;
        });
        toast.info('Duracao recalculada e CPM atualizado');
      }
    });
    const unsub2 = eventBus.on(EVENTS.TRECHOS_RECALCULATED, () => {
      // Full recalc with current tasks
      setTasks(prev => {
        const res = calcularCPM(prev);
        setResult(res);
        return prev;
      });
      toast.info('Trechos recalculados — CPM atualizado');
    });
    return () => { unsub1(); unsub2(); };
  }, [trechos]);

  const ganttData = useMemo<InteractiveGanttBar[]>(() => {
    if (!result) return [];
    return buildInteractiveGanttData(result.tasks);
  }, [result]);

  const calcular = () => {
    const cpmRes = calcularCPM(tasks);
    // Convert to real calendar dates (skipping weekends + feriados)
    const res = convertToRealDates(cpmRes, new Date(projectStartDate + 'T12:00:00'));
    setResult(res);
    // Build Curva S
    setCurvaS(buildCurvaS(res));
    // Save baseline on first calculation
    if (baseline.size === 0) {
      const bl = new Map<string, { start: number; end: number }>();
      res.tasks.forEach(t => bl.set(t.id, { start: t.inicio ?? 0, end: t.fim ?? t.duration }));
      setBaseline(bl);
    }
    if (res.warnings.length > 0) {
      toast.warning('CPM calculado com avisos', { description: res.warnings[0] });
    } else {
      const startTask = res.tasks.find(t => (t.inicio ?? 0) === 0);
      const endTask = res.tasks.reduce((max, t) => (t.fim ?? 0) > (max.fim ?? 0) ? t : max, res.tasks[0]);
      toast.success(`Cronograma calculado — ${res.duracao} dias uteis`, {
        description: `${startTask?.realStartDate ?? ''} a ${endTask?.realEndDate ?? ''} · Caminho critico: ${res.caminoCritico.length} tarefas · Custo: R$ ${(res.custoTotal ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
      });
    }
  };

  const exportarXML = () => {
    if (!result) { toast.error('Calcule o CPM antes de exportar'); return; }
    const xml = exportarMSProjectXML(result.tasks, projetoNome);
    const blob = new Blob([xml], { type: 'text/xml' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${projetoNome.replace(/\s+/g, '_')}.xml`;
    a.click();
    toast.success('Arquivo MS Project (.xml) exportado');
  };

  const addTask = () => {
    const id = `T${tasks.length + 1}`;
    setTasks(prev => [...prev, {
      id, wbs: `${tasks.length + 1}`, name: 'Nova Tarefa', duration: 5,
      predecessors: [], unitCost: 1000, percentComplete: 0,
    }]);
  };

  const addMilestone = () => {
    const id = `M${tasks.length + 1}`;
    setTasks(prev => [...prev, {
      id, wbs: `${tasks.length + 1}`, name: 'Marco', duration: 0,
      predecessors: tasks.length > 0 ? [tasks[tasks.length - 1].id] : [], unitCost: 0, percentComplete: 0,
    }]);
  };

  const removeTask = (id: string) => setTasks(prev => prev.filter(t => t.id !== id));

  const updateTask = (id: string, field: keyof LinkedTask, value: any) => {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, [field]: value } : t));
    eventBus.emit(EVENTS.GANTT_TASK_UPDATED, id, { [field]: value });
  };

  const handleUpdateTaskProgress = (taskId: string, percent: number) => {
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, percentComplete: percent } : t));
    eventBus.emit(EVENTS.GANTT_TASK_PROGRESS, taskId, percent);
  };

  const handleImportTasks = (imported: Task[]) => {
    setTasks(imported);
    setResult(null);
  };

  const loadFromProject = () => {
    if (trechosCalculados.length === 0) {
      toast.error('Nenhum dado importado', { description: 'Importe dados no modulo "Importar Dados" primeiro.' });
      return;
    }
    const newTasks: LinkedTask[] = [];
    let taskIdx = 0;

    newTasks.push({
      id: `T${taskIdx}`, wbs: '1', name: 'Mobilizacao e Canteiro', duration: 5,
      predecessors: [], resourceName: 'Adm', unitCost: 2000, percentComplete: 0,
    });
    taskIdx++;

    const byStreet: Record<string, number[]> = {};
    trechosCalculados.forEach((t, i) => {
      const key = t.nomeRua || `Rua_${i}`;
      if (!byStreet[key]) byStreet[key] = [];
      byStreet[key].push(i);
    });

    let prevId = 'T0';
    Object.entries(byStreet).forEach(([rua, indices]) => {
      const totalExt = indices.reduce((s, i) => s + trechosCalculados[i].extensao, 0);
      const totalCusto = indices.reduce((s, i) => s + (trechosCalculados[i].custoTotalBDI ?? 0), 0);
      // Use trecho productivity if available (from ConfigProjeto), fallback to defaults
      const avgProd = indices.reduce((s, i) => s + ((trechosCalculados[i] as any).produtividade ?? 0), 0) / indices.length;
      const prodExc = avgProd > 0 ? avgProd : 50;
      const prodTub = avgProd > 0 ? avgProd * 1.2 : 60;
      const prodReat = avgProd > 0 ? avgProd * 1.6 : 80;
      const diasExc = Math.max(2, Math.ceil(totalExt / prodExc));
      const diasTub = Math.max(1, Math.ceil(totalExt / prodTub));
      const diasReat = Math.max(1, Math.ceil(totalExt / prodReat));

      const excId = `T${taskIdx}`;
      newTasks.push({
        id: excId, wbs: `${taskIdx + 1}`, name: `Escavacao — ${rua} (${(totalExt ?? 0).toFixed(0)}m)`,
        duration: diasExc, predecessors: [prevId], resourceName: 'Escavacao',
        unitCost: diasExc > 0 ? Math.round(totalCusto * 0.3 / diasExc) : 0, percentComplete: 0,
        trechoIndices: indices, frenteServico: rua,
      });
      taskIdx++;

      const tubId = `T${taskIdx}`;
      newTasks.push({
        id: tubId, wbs: `${taskIdx + 1}`, name: `Assentamento — ${rua}`,
        duration: diasTub, predecessors: [excId], resourceName: 'Tubulacao',
        unitCost: diasTub > 0 ? Math.round(totalCusto * 0.4 / diasTub) : 0, percentComplete: 0,
        trechoIndices: indices, frenteServico: rua,
      });
      taskIdx++;

      const reatId = `T${taskIdx}`;
      newTasks.push({
        id: reatId, wbs: `${taskIdx + 1}`, name: `Reaterro e Pavimentacao — ${rua}`,
        duration: diasReat, predecessors: [tubId], resourceName: 'Reaterro',
        unitCost: diasReat > 0 ? Math.round(totalCusto * 0.3 / diasReat) : 0, percentComplete: 0,
        trechoIndices: indices, frenteServico: rua,
      });
      taskIdx++;
      prevId = reatId;
    });

    newTasks.push({
      id: `T${taskIdx}`, wbs: `${taskIdx + 1}`, name: 'Desmobilizacao e Entrega', duration: 3,
      predecessors: [prevId], resourceName: 'Adm', unitCost: 1800, percentComplete: 0,
    });

    setTasks(newTasks);
    setResult(null);
    setBaseline(new Map());

    const totalExt = trechosCalculados.reduce((s, t) => s + t.extensao, 0);
    toast.success(`Cronograma gerado: ${newTasks.length} tarefas vinculadas a ${trechosCalculados.length} trechos`, {
      description: `${(totalExt ?? 0).toFixed(0)} m · ${Object.keys(byStreet).length} frentes de servico`,
    });
  };

  // ══════════════════════════════════════════════════════════════════════════
  //  INTERACTIVE GANTT — Drag & Drop
  // ══════════════════════════════════════════════════════════════════════════

  const totalDays = result?.duracao ?? tasks.reduce((m, t) => Math.max(m, t.duration), 30);
  const ganttWidth = Math.max(totalDays * ganttZoom, 400);

  const handleBarMouseDown = useCallback((e: React.MouseEvent, taskId: string, type: 'move' | 'resize') => {
    e.preventDefault();
    e.stopPropagation();
    const bar = ganttData.find(b => b.id === taskId);
    if (!bar) return;
    setDragState({
      taskId,
      type,
      startX: e.clientX,
      originalStart: bar.start,
      originalDuration: bar.duration,
    });
  }, [ganttData]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!dragState || !ganttContainerRef.current) return;
    const containerRect = ganttContainerRef.current.getBoundingClientRect();
    const containerWidth = containerRect.width - 288; // subtract label width (w-72)
    const daysPx = totalDays > 0 ? containerWidth / totalDays : 1;
    const dx = e.clientX - dragState.startX;
    const daysDelta = Math.round(dx / daysPx);

    if (dragState.type === 'move') {
      const newStart = Math.max(0, dragState.originalStart + daysDelta);
      setTasks(prev => prev.map(t => {
        if (t.id !== dragState.taskId) return t;
        return { ...t, inicio: newStart, fim: newStart + t.duration };
      }));
    } else {
      const newDuration = Math.max(1, dragState.originalDuration + daysDelta);
      setTasks(prev => prev.map(t => {
        if (t.id !== dragState.taskId) return t;
        return { ...t, duration: newDuration };
      }));
    }
    // Re-run CPM to update
    if (result) {
      const res = calcularCPM(tasks);
      setResult(res);
    }
  }, [dragState, totalDays, tasks, result]);

  const handleMouseUp = useCallback(() => {
    if (dragState) {
      setDragState(null);
      // Recalculate CPM after drag
      const res = calcularCPM(tasks);
      setResult(res);
      toast.info('Cronograma atualizado');
    }
    if (depDrag) {
      setDepDrag(null);
    }
  }, [dragState, depDrag, tasks]);

  // ── Dependency arrow start ──
  const handleDepDragStart = useCallback((e: React.MouseEvent, fromId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDepDrag({ fromId, mouseX: e.clientX, mouseY: e.clientY });
  }, []);

  // ── Dependency arrow end (drop on a bar) ──
  const handleDepDrop = useCallback((toId: string) => {
    if (!depDrag || depDrag.fromId === toId) { setDepDrag(null); return; }
    setTasks(prev => prev.map(t => {
      if (t.id !== toId) return t;
      const preds = new Set(t.predecessors);
      preds.add(depDrag.fromId);
      return { ...t, predecessors: Array.from(preds) };
    }));
    setDepDrag(null);
    toast.success(`Dependencia criada: ${depDrag.fromId} → ${toId}`);
    // Recalculate
    setTimeout(() => {
      const res = calcularCPM(tasks);
      setResult(res);
    }, 50);
  }, [depDrag, tasks]);

  // ══════════════════════════════════════════════════════════════════════════
  //  RENDER: SVG dependency arrows
  // ══════════════════════════════════════════════════════════════════════════

  const renderDependencyArrows = () => {
    if (!ganttData.length) return null;
    const arrows: JSX.Element[] = [];
    const barHeight = 28; // h-7 = 1.75rem = 28px
    const gap = 2; // mb-0.5

    ganttData.forEach((bar, idx) => {
      const task = tasks.find(t => t.id === bar.id);
      if (!task?.predecessors?.length) return;

      task.predecessors.forEach(predId => {
        const predIdx = ganttData.findIndex(b => b.id === predId);
        if (predIdx < 0) return;
        const predBar = ganttData[predIdx];

        // Calculate positions
        const predEndX = ((predBar.start + predBar.duration) / totalDays) * 100;
        const barStartX = (bar.start / totalDays) * 100;
        const predY = predIdx * (barHeight + gap) + barHeight / 2;
        const barY = idx * (barHeight + gap) + barHeight / 2;

        // Simple right-angle arrow
        const midX = Math.max(predEndX, barStartX) + 0.5;
        arrows.push(
          <g key={`${predId}-${bar.id}`}>
            <path
              d={`M ${predEndX}% ${predY} L ${midX}% ${predY} L ${midX}% ${barY} L ${barStartX}% ${barY}`}
              fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="4 2"
              markerEnd="url(#arrowhead)"
            />
          </g>
        );
      });
    });

    const svgHeight = ganttData.length * (barHeight + gap);
    return (
      <svg className="absolute top-0 left-0 w-full pointer-events-none" style={{ height: svgHeight }}>
        <defs>
          <marker id="arrowhead" markerWidth="6" markerHeight="4" refX="6" refY="2" orient="auto">
            <polygon points="0 0, 6 2, 0 4" fill="#94a3b8" />
          </marker>
        </defs>
        {arrows}
      </svg>
    );
  };

  // ══════════════════════════════════════════════════════════════════════════
  //  RENDER
  // ══════════════════════════════════════════════════════════════════════════

  return (
    <SidebarLayout>
      <div className="p-6 space-y-6 max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-mono font-bold tracking-tight text-foreground flex items-center gap-2">
              <Calendar className="w-6 h-6 text-primary" />
              Cronograma de Obras
            </h1>
            <p className="text-sm text-muted-foreground mt-1 font-mono">
              CPM · Gantt Interativo · LPS · Vinculacao por Trechos · Custos · Medicoes
            </p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="outline" size="sm" className="font-mono text-xs gap-1" onClick={loadFromProject}>
                    <Link2 className="w-3 h-3" /> Gerar do Projeto
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Gera tarefas vinculadas aos trechos importados</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="outline" size="sm" className="font-mono text-xs gap-1" onClick={() => navigate('/hydronetwork/edicao-trecho')}>
                    <Edit3 className="w-3 h-3" /> Editar Trechos
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Abrir Editor de Trechos</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="outline" size="sm" className="font-mono text-xs gap-1" onClick={() => navigate('/mapa')}>
                    <MapIcon className="w-3 h-3" /> Mapa
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Ver no Mapa Interativo</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <Separator orientation="vertical" className="h-8" />
            <Button variant="outline" size="sm" className="font-mono text-xs gap-1" onClick={exportarXML} disabled={!result}>
              <Download className="w-3 h-3" /> .XML
            </Button>
            <Button size="sm" className="font-mono text-xs" onClick={calcular}>
              Calcular CPM
            </Button>
          </div>
        </div>

        {/* Project name + trecho info */}
        <div className="flex items-center gap-3 flex-wrap">
          <Label className="font-mono text-xs text-muted-foreground whitespace-nowrap">Projeto:</Label>
          <Input value={projetoNome} onChange={e => setProjetoNome(e.target.value)}
            className="font-mono text-sm h-8 max-w-sm" />
          <Label className="font-mono text-xs text-muted-foreground whitespace-nowrap">Inicio:</Label>
          <Input type="date" value={projectStartDate} onChange={e => setProjectStartDate(e.target.value)}
            className="font-mono text-sm h-8 w-40" />
          {trechos.length > 0 && (
            <Badge variant="outline" className="font-mono text-[10px]">
              {trechos.length} trechos · {(trechos.reduce((s, t) => s + t.extensao, 0) ?? 0).toFixed(0)}m
            </Badge>
          )}
          {tasks.some(t => (t as LinkedTask).trechoIndices?.length) && (
            <Badge variant="secondary" className="font-mono text-[10px] gap-1">
              <Link2 className="w-3 h-3" /> Tarefas vinculadas a trechos
            </Badge>
          )}
        </div>

        {/* CPM summary cards */}
        {result && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: 'Duracao Total', value: `${result.duracao} dias uteis`, icon: Clock },
              { label: 'Caminho Critico', value: `${result.caminoCritico.length} tarefas`, icon: Flag },
              { label: 'Custo Total', value: `R$ ${(result.custoTotal ?? 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`, icon: DollarSign },
              { label: 'Total Tarefas', value: `${result.tasks.length} tarefas`, icon: BarChart3 },
            ].map(({ label, value, icon: Icon }) => (
              <Card key={label}>
                <CardContent className="pt-3 pb-3 flex items-center gap-3">
                  <div className="w-8 h-8 rounded bg-primary/10 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-primary" />
                  </div>
                  <div>
                    <div className="font-mono text-base font-bold">{value}</div>
                    <div className="font-mono text-[10px] text-muted-foreground uppercase tracking-wider">{label}</div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Warnings */}
        {result?.warnings.map((w, i) => (
          <div key={i} className="flex items-center gap-2 text-xs font-mono text-yellow-700 bg-yellow-50 border border-yellow-200 rounded px-3 py-2">
            <AlertTriangle className="w-3 h-3 shrink-0" />{w}
          </div>
        ))}

        <Tabs defaultValue="tasks" className="space-y-4">
          <TabsList className="font-mono text-xs flex-wrap">
            <TabsTrigger value="tasks">Tarefas ({tasks.length})</TabsTrigger>
            {result && <TabsTrigger value="gantt">Gantt</TabsTrigger>}
            {result && <TabsTrigger value="cpm">CPM / Folgas</TabsTrigger>}
            <TabsTrigger value="custos">
              <DollarSign className="w-3 h-3 mr-1" /> Custos
            </TabsTrigger>
            <TabsTrigger value="medicoes">
              <ClipboardList className="w-3 h-3 mr-1" /> Medicoes
            </TabsTrigger>
            <TabsTrigger value="importar">
              <Upload className="w-3 h-3 mr-1" /> Importar
            </TabsTrigger>
          </TabsList>

          {/* ── TASKS ── */}
          <TabsContent value="tasks" className="space-y-3">
            <div className="flex justify-between items-center">
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={addTask} className="font-mono text-xs gap-1">
                  <Plus className="w-3 h-3" /> Tarefa
                </Button>
                <Button size="sm" variant="outline" onClick={addMilestone} className="font-mono text-xs gap-1">
                  <Diamond className="w-3 h-3" /> Marco
                </Button>
                <Button size="sm" variant="outline" onClick={loadFromProject} className="font-mono text-xs gap-1">
                  <Link2 className="w-3 h-3" /> Gerar do Projeto
                </Button>
              </div>
            </div>
            <div className="overflow-auto rounded border border-border">
              <table className="w-full text-xs font-mono">
                <thead className="bg-muted/50">
                  <tr>
                    {['WBS', 'ID', 'Nome da Tarefa', 'Duracao', 'Predec.', 'Recurso', 'R$/dia', '% Concl.', 'Trechos', ''].map(h => (
                      <th key={h} className="px-3 py-2 text-left font-medium text-muted-foreground uppercase tracking-wider text-[10px] whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tasks.map(task => {
                    const linked = (task as LinkedTask).trechoIndices;
                    const isMilestone = task.duration === 0;
                    return (
                      <tr key={task.id} className={`border-t border-border hover:bg-muted/30 ${linked?.length ? 'bg-primary/5' : ''} ${isMilestone ? 'bg-amber-50' : ''}`}>
                        <td className="px-3 py-1.5 text-muted-foreground">{task.wbs}</td>
                        <td className="px-3 py-1.5 font-bold text-primary">
                          {isMilestone && <Diamond className="w-3 h-3 inline mr-1 text-amber-500" />}
                          {task.id}
                        </td>
                        <td className="px-3 py-1.5">
                          <Input value={task.name} onChange={e => updateTask(task.id, 'name', e.target.value)}
                            className="h-7 text-xs font-mono min-w-[200px]" />
                        </td>
                        <td className="px-3 py-1.5">
                          <Input type="number" value={task.duration}
                            onChange={e => updateTask(task.id, 'duration', parseInt(e.target.value) || 0)}
                            className="h-7 w-16 text-xs font-mono" />
                        </td>
                        <td className="px-3 py-1.5">
                          <Input value={task.predecessors.join(',')}
                            onChange={e => updateTask(task.id, 'predecessors', e.target.value.split(',').map(s => s.trim()).filter(Boolean))}
                            placeholder="T0,T1" className="h-7 w-24 text-xs font-mono" />
                        </td>
                        <td className="px-3 py-1.5">
                          <Input value={task.resourceName ?? ''} onChange={e => updateTask(task.id, 'resourceName', e.target.value)}
                            className="h-7 w-24 text-xs font-mono" />
                        </td>
                        <td className="px-3 py-1.5">
                          <Input type="number" value={task.unitCost ?? 0}
                            onChange={e => updateTask(task.id, 'unitCost', parseFloat(e.target.value) || 0)}
                            className="h-7 w-20 text-xs font-mono" />
                        </td>
                        <td className="px-3 py-1.5">
                          <Input type="number" min={0} max={100} value={task.percentComplete ?? 0}
                            onChange={e => updateTask(task.id, 'percentComplete', parseFloat(e.target.value) || 0)}
                            className="h-7 w-14 text-xs font-mono" />
                        </td>
                        <td className="px-3 py-1.5">
                          {linked?.length ? (
                            <Badge variant="secondary" className="text-[9px] gap-0.5">
                              <Link2 className="w-2.5 h-2.5" /> {linked.length}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground text-[9px]">—</span>
                          )}
                        </td>
                        <td className="px-3 py-1.5">
                          <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => removeTask(task.id)}>
                            <Trash2 className="w-3 h-3 text-muted-foreground" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </TabsContent>

          {/* ── INTERACTIVE GANTT ── */}
          {result && (
            <TabsContent value="gantt">
              <Card>
                <CardHeader className="pb-2 flex-row items-center justify-between">
                  <CardTitle className="text-sm font-mono">Gantt Interativo</CardTitle>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground cursor-pointer">
                      <input type="checkbox" checked={showBaseline} onChange={e => setShowBaseline(e.target.checked)}
                        className="w-3 h-3" />
                      Baseline
                    </label>
                    <Label className="text-[10px] font-mono text-muted-foreground">Zoom:</Label>
                    <input type="range" min={6} max={30} value={ganttZoom} onChange={e => setGanttZoom(+e.target.value)}
                      className="w-20 h-1" />
                  </div>
                </CardHeader>
                <CardContent className="pt-2 pb-4 overflow-auto"
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleMouseUp}
                  onMouseLeave={handleMouseUp}
                >
                  <div ref={ganttContainerRef} style={{ minWidth: `${ganttWidth + 300}px` }} className="select-none">
                    {/* Day header — show real dates if available */}
                    <div className="flex mb-1">
                      <div className="w-72 shrink-0" />
                      <div className="flex-1 relative h-6">
                        {Array.from({ length: Math.ceil(totalDays / 5) + 1 }, (_, i) => i * 5).map(day => {
                          // Find a task whose inicio matches this day to get real date
                          const matchTask = result?.tasks.find(t => t.inicio === day);
                          const dateLabel = matchTask?.realStartDate
                            ? matchTask.realStartDate.slice(5) // MM-DD
                            : null;
                          return (
                            <div key={day} className="absolute top-0 font-mono text-[9px] text-muted-foreground"
                              style={{ left: `${(day / totalDays) * 100}%` }}>
                              <div>D{day}</div>
                              {dateLabel && <div className="text-[7px] text-primary/60">{dateLabel}</div>}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Bars area with dependency arrows */}
                    <div className="relative">
                      {/* SVG dependency arrows */}
                      {renderDependencyArrows()}

                      {/* Today line */}
                      {(() => {
                        const today = Math.min(totalDays, Math.max(0, Math.floor((Date.now() - Date.now()) / (1000 * 60 * 60 * 24))));
                        return today > 0 && today < totalDays ? (
                          <div className="absolute top-0 bottom-0 w-0.5 bg-red-500 z-20 pointer-events-none"
                            style={{ left: `calc(288px + ${(today / totalDays) * (100)}%)` }} />
                        ) : null;
                      })()}

                      {ganttData.map((bar, idx) => {
                        const linkedTask = tasks.find(t => t.id === bar.id) as LinkedTask | undefined;
                        const hasLink = (linkedTask?.trechoIndices?.length ?? 0) > 0;
                        const isMilestone = bar.duration === 0;
                        const bl = baseline.get(bar.id);
                        const isDragging = dragState?.taskId === bar.id;

                        return (
                          <div key={bar.id} className={`flex items-center mb-0.5 group ${isDragging ? 'opacity-70' : ''}`}>
                            {/* Label */}
                            <div className="w-72 shrink-0 flex items-center gap-1 pr-2">
                              {bar.critical && <Flag className="w-3 h-3 text-destructive shrink-0" />}
                              {isMilestone && <Diamond className="w-3 h-3 text-amber-500 shrink-0" />}
                              {hasLink && <Link2 className="w-3 h-3 text-primary/60 shrink-0" />}
                              <span className="font-mono text-[10px] text-foreground truncate">{bar.name}</span>
                              <span className="font-mono text-[8px] text-muted-foreground ml-auto shrink-0">
                                {isMilestone ? '◆' : `${bar.duration}d`}
                              </span>
                            </div>

                            {/* Bar area */}
                            <div className="flex-1 relative h-7 bg-muted/30 rounded-sm overflow-visible"
                              onMouseUp={() => depDrag && handleDepDrop(bar.id)}
                            >
                              {/* Grid lines */}
                              {Array.from({ length: Math.ceil(totalDays / 5) }, (_, i) => (i + 1) * 5).map(day => (
                                <div key={day} className="absolute top-0 bottom-0 w-px bg-border/40"
                                  style={{ left: `${(day / totalDays) * 100}%` }} />
                              ))}

                              {/* Baseline ghost bar */}
                              {showBaseline && bl && !isMilestone && (
                                <div className="absolute top-1 bottom-1 rounded-sm bg-muted-foreground/15 border border-dashed border-muted-foreground/30"
                                  style={{
                                    left: `${(bl.start / totalDays) * 100}%`,
                                    width: `${Math.max(0.3, ((bl.end - bl.start) / totalDays) * 100)}%`,
                                  }}
                                />
                              )}

                              {/* Milestone diamond */}
                              {isMilestone ? (
                                <div className="absolute top-0.5 bottom-0.5 flex items-center"
                                  style={{ left: `${(bar.start / totalDays) * 100}%` }}
                                  onMouseDown={e => handleBarMouseDown(e, bar.id, 'move')}
                                >
                                  <Diamond className="w-5 h-5 text-amber-500 fill-amber-400 cursor-move" />
                                </div>
                              ) : (
                                /* Normal bar */
                                <div
                                  className={`absolute top-0.5 bottom-0.5 rounded-sm transition-colors flex items-center group/bar ${
                                    bar.critical ? 'bg-destructive/80 hover:bg-destructive' : 'bg-primary/70 hover:bg-primary/90'
                                  }`}
                                  style={{
                                    left: `${(bar.start / totalDays) * 100}%`,
                                    width: `${Math.max(0.5, (bar.duration / totalDays) * 100)}%`,
                                    cursor: dragState ? 'grabbing' : 'grab',
                                  }}
                                  onMouseDown={e => handleBarMouseDown(e, bar.id, 'move')}
                                  title={`${bar.name}\n${bar.duration} dias · ${bar.percentComplete}% concluido${hasLink ? `\nVinculado a ${linkedTask?.trechoIndices?.length} trechos` : ''}\n\nArraste para mover | Borda direita para redimensionar`}
                                >
                                  {/* Progress overlay */}
                                  <div className="absolute top-0 left-0 bottom-0 bg-white/30 rounded-sm pointer-events-none"
                                    style={{ width: `${bar.percentComplete}%` }} />

                                  {/* Drag handle (move) */}
                                  <GripHorizontal className="w-3 h-3 text-white/50 ml-0.5 shrink-0 opacity-0 group-hover/bar:opacity-100" />

                                  {/* Label */}
                                  <span className="flex-1 font-mono text-[9px] text-white truncate px-1 pointer-events-none">
                                    {bar.name.length > 20 ? bar.name.substring(0, 18) + '…' : bar.name}
                                  </span>

                                  {/* Resize handle (right edge) */}
                                  <div className="absolute right-0 top-0 bottom-0 w-2 cursor-col-resize opacity-0 group-hover/bar:opacity-100 bg-white/20 rounded-r-sm"
                                    onMouseDown={e => handleBarMouseDown(e, bar.id, 'resize')}
                                  />

                                  {/* Dependency connector (right circle) */}
                                  <div className="absolute -right-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-primary border-2 border-white cursor-crosshair opacity-0 group-hover/bar:opacity-100 z-10"
                                    onMouseDown={e => handleDepDragStart(e, bar.id)}
                                    title="Arraste para criar dependencia"
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Legend */}
                    <div className="flex items-center gap-4 mt-3 pt-2 border-t border-border font-mono text-[10px] text-muted-foreground flex-wrap">
                      <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-sm bg-primary/70" /> Normal</div>
                      <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-sm bg-destructive/80" /> Caminho Critico</div>
                      <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-sm bg-white/30 border border-border" /> % Concluido</div>
                      <div className="flex items-center gap-1"><Diamond className="w-3 h-3 text-amber-500" /> Marco</div>
                      <div className="flex items-center gap-1"><Link2 className="w-3 h-3 text-primary/60" /> Vinculado a Trechos</div>
                      {showBaseline && <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-sm border border-dashed border-muted-foreground/40 bg-muted-foreground/10" /> Baseline</div>}
                      <div className="flex items-center gap-1"><Minus className="w-3 h-3 text-slate-400" /> Dependencia</div>
                    </div>

                    {/* Instructions */}
                    <div className="mt-2 font-mono text-[9px] text-muted-foreground/60">
                      Arraste barras para mover · Borda direita para redimensionar · Circulo direito para criar dependencia · Hover para detalhes
                    </div>
                  </div>

                  {/* Curva S (S-Curve) */}
                  {curvaS.length > 0 && (
                    <div className="mt-4 pt-4 border-t border-border">
                      <h3 className="font-mono text-xs font-semibold text-muted-foreground mb-2">Curva S — Progresso Planejado</h3>
                      <ResponsiveContainer width="100%" height={200}>
                        <AreaChart data={curvaS} margin={{ top: 5, right: 20, bottom: 5, left: 10 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                          <XAxis
                            dataKey="day"
                            tick={{ fontSize: 9, fontFamily: 'monospace' }}
                            label={{ value: 'Dia', position: 'insideBottomRight', offset: -5, fontSize: 9 }}
                          />
                          <YAxis
                            yAxisId="pct"
                            domain={[0, 100]}
                            tick={{ fontSize: 9, fontFamily: 'monospace' }}
                            label={{ value: '%', angle: -90, position: 'insideLeft', fontSize: 9 }}
                          />
                          <YAxis
                            yAxisId="cost"
                            orientation="right"
                            tick={{ fontSize: 9, fontFamily: 'monospace' }}
                            tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`}
                          />
                          <RechartsTooltip
                            contentStyle={{ fontSize: 10, fontFamily: 'monospace' }}
                            formatter={(value: number, name: string) =>
                              name === 'percent'
                                ? [`${value.toFixed(1)}%`, 'Progresso']
                                : [`R$ ${value.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`, 'Custo Acum.']
                            }
                            labelFormatter={(l: number) => `Dia ${l}`}
                          />
                          <Area
                            yAxisId="pct"
                            type="monotone"
                            dataKey="percent"
                            stroke="hsl(var(--primary))"
                            fill="hsl(var(--primary))"
                            fillOpacity={0.15}
                            strokeWidth={2}
                            name="percent"
                          />
                          <Area
                            yAxisId="cost"
                            type="monotone"
                            dataKey="cost"
                            stroke="hsl(142, 70%, 45%)"
                            fill="hsl(142, 70%, 45%)"
                            fillOpacity={0.1}
                            strokeWidth={1.5}
                            strokeDasharray="4 2"
                            name="cost"
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                      <div className="flex items-center gap-4 mt-1 font-mono text-[9px] text-muted-foreground">
                        <div className="flex items-center gap-1">
                          <div className="w-3 h-0.5 bg-primary" /> Progresso Planejado (%)
                        </div>
                        <div className="flex items-center gap-1">
                          <div className="w-3 h-0.5 bg-green-600" style={{ borderTop: '1px dashed' }} /> Custo Acumulado (R$)
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          )}

          {/* ── CPM Table ── */}
          {result && (
            <TabsContent value="cpm">
              <div className="overflow-auto rounded border border-border">
                <table className="w-full text-xs font-mono">
                  <thead className="bg-muted/50">
                    <tr>
                      {['ID', 'Tarefa', 'Dur.', 'ES', 'EF', 'Inicio Real', 'Fim Real', 'Folga', 'Critica', 'Trechos'].map(h => (
                        <th key={h} className="px-3 py-2 text-left font-medium text-muted-foreground uppercase tracking-wider text-[10px]">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.tasks.map(t => {
                      const linked = (tasks.find(tk => tk.id === t.id) as LinkedTask | undefined)?.trechoIndices;
                      return (
                        <tr key={t.id} className={`border-t border-border hover:bg-muted/30 ${t.caminoCritico ? 'bg-destructive/5' : ''}`}>
                          <td className="px-3 py-1.5 font-bold">{t.id}</td>
                          <td className="px-3 py-1.5 max-w-[200px] truncate">{t.name}</td>
                          <td className="px-3 py-1.5">{t.duration}d</td>
                          <td className="px-3 py-1.5">{t.inicio}</td>
                          <td className="px-3 py-1.5">{t.fim}</td>
                          <td className="px-3 py-1.5 text-primary">{t.realStartDate ?? '—'}</td>
                          <td className="px-3 py-1.5 text-primary">{t.realEndDate ?? '—'}</td>
                          <td className="px-3 py-1.5">
                            <span className={`font-bold ${(t.folga ?? 1) === 0 ? 'text-destructive' : 'text-green-700'}`}>
                              {t.folga}d
                            </span>
                          </td>
                          <td className="px-3 py-1.5">
                            {t.caminoCritico ? (
                              <Badge variant="destructive" className="text-[10px] px-1.5 py-0">Sim</Badge>
                            ) : (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0">Nao</Badge>
                            )}
                          </td>
                          <td className="px-3 py-1.5">
                            {linked?.length ? (
                              <Badge variant="secondary" className="text-[9px] gap-0.5">
                                <Link2 className="w-2.5 h-2.5" /> {linked.length}
                              </Badge>
                            ) : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </TabsContent>
          )}

          {/* ── CUSTOS ── */}
          <TabsContent value="custos">
            <Suspense fallback={<div className="p-6 text-center text-xs font-mono text-muted-foreground">Carregando...</div>}>
              <CostDashboard tasks={tasks} />
            </Suspense>
          </TabsContent>

          {/* ── MEDICOES ── */}
          <TabsContent value="medicoes">
            <Suspense fallback={<div className="p-6 text-center text-xs font-mono text-muted-foreground">Carregando...</div>}>
              <MeasurementPanel tasks={tasks} onUpdateTaskProgress={handleUpdateTaskProgress} />
            </Suspense>
          </TabsContent>

          {/* ── IMPORTAR ── */}
          <TabsContent value="importar">
            <Suspense fallback={<div className="p-6 text-center text-xs font-mono text-muted-foreground">Carregando...</div>}>
              <ImportConfigPanel onImport={handleImportTasks} />
            </Suspense>
          </TabsContent>
        </Tabs>
      </div>
    </SidebarLayout>
  );
}
