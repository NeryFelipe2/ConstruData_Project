import { useState, useMemo, useEffect } from 'react';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import {
  Calendar, Download, Plus, Trash2, Flag, Clock, DollarSign, BarChart3,
  AlertTriangle, ClipboardList, Upload, Link2, Map, Edit3, Eye, Layers
} from 'lucide-react';
import {
  calcularCPM, gerarCronogramaPadrao, buildGanttData, exportarMSProjectXML,
  type Task, type ScheduleResult, type GanttBar,
} from '@/lib/engines/projectSchedule';
import { toast } from 'sonner';
import { useProjectStore } from '@/store/useProjectStore';
import { eventBus, EVENTS } from '@/lib/engines/eventBus';
import { CostDashboard } from '@/components/cronograma/CostDashboard';
import { MeasurementPanel } from '@/components/cronograma/MeasurementPanel';
import { ImportConfigPanel } from '@/components/cronograma/ImportConfigPanel';
import { useNavigate } from 'react-router-dom';

// Extended task type with trecho linking
interface LinkedTask extends Task {
  trechoIndices?: number[]; // links to project trechos
  frenteServico?: string;
  lote?: string;
}

export default function CronogramaObras() {
  const navigate = useNavigate();
  const { trechosCalculados, dadosBrutos, resumo, config } = useProjectStore();
  const trechos = trechosCalculados.length > 0 ? trechosCalculados : dadosBrutos;

  const [tasks, setTasks] = useState<LinkedTask[]>(() => {
    const trecho = trechosCalculados[0];
    return gerarCronogramaPadrao(
      trecho ? `${trecho.montante}→${trecho.jusante}` : 'Trecho Principal',
      trecho ? trechosCalculados.reduce((s, t) => s + t.extensao, 0) : 500
    );
  });
  const [result, setResult] = useState<ScheduleResult | null>(null);
  const [projetoNome, setProjetoNome] = useState('Obra de Esgoto — SABESP');
  const [ganttZoom, setGanttZoom] = useState(12); // px per day
  const [linkMode, setLinkMode] = useState(false);

  // Listen for trecho events
  useEffect(() => {
    const unsub1 = eventBus.on(EVENTS.TRECHO_UPDATED, (_idx: number, changes: any) => {
      // If produtividade changed, recalculate linked task durations
      if (changes.extensao) {
        setTasks(prev => prev.map(t => {
          if (t.trechoIndices?.includes(_idx)) {
            const totalExt = t.trechoIndices.reduce((s, i) => s + (trechos[i]?.extensao ?? 0), 0);
            return { ...t, duration: Math.max(1, Math.ceil(totalExt / 50)) };
          }
          return t;
        }));
        toast.info('Duração recalculada a partir da extensão do trecho');
      }
    });
    const unsub2 = eventBus.on(EVENTS.TRECHOS_RECALCULATED, () => {
      toast.info('Trechos recalculados — verifique durações');
    });
    return () => { unsub1(); unsub2(); };
  }, [trechos]);

  const ganttData = useMemo<GanttBar[]>(() => {
    if (!result) return [];
    return buildGanttData(result.tasks);
  }, [result]);

  const calcular = () => {
    const res = calcularCPM(tasks);
    setResult(res);
    if (res.warnings.length > 0) {
      toast.warning('CPM calculado com avisos', { description: res.warnings[0] });
    } else {
      toast.success(`Cronograma calculado — ${res.duracao} dias úteis`, {
        description: `Caminho crítico: ${res.caminoCritico.length} tarefas · Custo: R$ ${res.custoTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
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
      toast.error('Nenhum dado importado', { description: 'Importe dados no módulo "Importar Dados" primeiro.' });
      return;
    }
    // Generate per-trecho tasks
    const newTasks: LinkedTask[] = [];
    let taskIdx = 0;

    // Mobilização
    newTasks.push({
      id: `T${taskIdx}`, wbs: '1', name: 'Mobilização e Canteiro', duration: 5,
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
      const totalCusto = indices.reduce((s, i) => s + trechosCalculados[i].custoTotalBDI, 0);
      const diasExc = Math.max(2, Math.ceil(totalExt / 50));
      const diasTub = Math.max(1, Math.ceil(totalExt / 60));
      const diasReat = Math.max(1, Math.ceil(totalExt / 80));

      // Escavação
      const excId = `T${taskIdx}`;
      newTasks.push({
        id: excId, wbs: `${taskIdx + 1}`, name: `Escavação — ${rua} (${totalExt.toFixed(0)}m)`,
        duration: diasExc, predecessors: [prevId], resourceName: 'Escavação',
        unitCost: Math.round(totalCusto * 0.3 / diasExc), percentComplete: 0,
        trechoIndices: indices, frenteServico: rua,
      });
      taskIdx++;

      // Assentamento
      const tubId = `T${taskIdx}`;
      newTasks.push({
        id: tubId, wbs: `${taskIdx + 1}`, name: `Assentamento — ${rua}`,
        duration: diasTub, predecessors: [excId], resourceName: 'Tubulação',
        unitCost: Math.round(totalCusto * 0.4 / diasTub), percentComplete: 0,
        trechoIndices: indices, frenteServico: rua,
      });
      taskIdx++;

      // Reaterro + Pavimentação
      const reatId = `T${taskIdx}`;
      newTasks.push({
        id: reatId, wbs: `${taskIdx + 1}`, name: `Reaterro e Pavimentação — ${rua}`,
        duration: diasReat, predecessors: [tubId], resourceName: 'Reaterro',
        unitCost: Math.round(totalCusto * 0.3 / diasReat), percentComplete: 0,
        trechoIndices: indices, frenteServico: rua,
      });
      taskIdx++;
      prevId = reatId;
    });

    // Desmobilização
    newTasks.push({
      id: `T${taskIdx}`, wbs: `${taskIdx + 1}`, name: 'Desmobilização e Entrega', duration: 3,
      predecessors: [prevId], resourceName: 'Adm', unitCost: 1800, percentComplete: 0,
    });

    setTasks(newTasks);
    setResult(null);

    const totalExt = trechosCalculados.reduce((s, t) => s + t.extensao, 0);
    toast.success(`Cronograma gerado: ${newTasks.length} tarefas vinculadas a ${trechosCalculados.length} trechos`, {
      description: `${totalExt.toFixed(0)} m · ${Object.keys(byStreet).length} frentes de serviço`,
    });
  };

  const linkTaskToTrechos = (taskId: string, indices: number[]) => {
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, trechoIndices: indices } : t));
    toast.success(`Tarefa ${taskId} vinculada a ${indices.length} trechos`);
  };

  // Gantt rendering
  const totalDays = result?.duracao ?? tasks.reduce((m, t) => Math.max(m, t.duration), 30);
  const ganttWidth = Math.max(totalDays * ganttZoom, 400);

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
              CPM · Gantt · Vinculação por Trechos · Custos · Medições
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
                  <Button variant="outline" size="sm" className="font-mono text-xs gap-1" onClick={() => navigate('/edicao-trechos')}>
                    <Edit3 className="w-3 h-3" /> Editar Trechos
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Abrir Editor de Trechos</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="outline" size="sm" className="font-mono text-xs gap-1" onClick={() => navigate('/mapa')}>
                    <Map className="w-3 h-3" /> Mapa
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
          {trechos.length > 0 && (
            <Badge variant="outline" className="font-mono text-[10px]">
              {trechos.length} trechos · {trechos.reduce((s, t) => s + t.extensao, 0).toFixed(0)}m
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
              { label: 'Duração Total', value: `${result.duracao} dias`, icon: Clock },
              { label: 'Caminho Crítico', value: `${result.caminoCritico.length} tarefas`, icon: Flag },
              { label: 'Custo Total', value: `R$ ${result.custoTotal.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`, icon: DollarSign },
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
              <ClipboardList className="w-3 h-3 mr-1" /> Medições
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
                <Button size="sm" variant="outline" onClick={loadFromProject} className="font-mono text-xs gap-1">
                  <Link2 className="w-3 h-3" /> Gerar do Projeto
                </Button>
              </div>
            </div>
            <div className="overflow-auto rounded border border-border">
              <table className="w-full text-xs font-mono">
                <thead className="bg-muted/50">
                  <tr>
                    {['WBS', 'ID', 'Nome da Tarefa', 'Duração', 'Predec.', 'Recurso', 'R$/dia', '% Concl.', 'Trechos', ''].map(h => (
                      <th key={h} className="px-3 py-2 text-left font-medium text-muted-foreground uppercase tracking-wider text-[10px] whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tasks.map(task => {
                    const linked = (task as LinkedTask).trechoIndices;
                    return (
                      <tr key={task.id} className={`border-t border-border hover:bg-muted/30 ${linked?.length ? 'bg-primary/3' : ''}`}>
                        <td className="px-3 py-1.5 text-muted-foreground">{task.wbs}</td>
                        <td className="px-3 py-1.5 font-bold text-primary">{task.id}</td>
                        <td className="px-3 py-1.5">
                          <Input value={task.name} onChange={e => updateTask(task.id, 'name', e.target.value)}
                            className="h-7 text-xs font-mono min-w-[200px]" />
                        </td>
                        <td className="px-3 py-1.5">
                          <Input type="number" value={task.duration}
                            onChange={e => updateTask(task.id, 'duration', parseInt(e.target.value) || 1)}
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

          {/* ── GANTT ── */}
          {result && (
            <TabsContent value="gantt">
              <Card>
                <CardHeader className="pb-2 flex-row items-center justify-between">
                  <CardTitle className="text-sm font-mono">Gráfico de Gantt</CardTitle>
                  <div className="flex items-center gap-2">
                    <Label className="text-[10px] font-mono text-muted-foreground">Zoom:</Label>
                    <input type="range" min={6} max={24} value={ganttZoom} onChange={e => setGanttZoom(+e.target.value)}
                      className="w-20 h-1" />
                  </div>
                </CardHeader>
                <CardContent className="pt-2 pb-4 overflow-auto">
                  <div style={{ minWidth: `${ganttWidth + 300}px` }}>
                    {/* Day header */}
                    <div className="flex mb-1">
                      <div className="w-72 shrink-0" />
                      <div className="flex-1 relative h-6">
                        {Array.from({ length: Math.ceil(totalDays / 5) + 1 }, (_, i) => i * 5).map(day => (
                          <div key={day} className="absolute top-0 font-mono text-[9px] text-muted-foreground"
                            style={{ left: `${(day / totalDays) * 100}%` }}>
                            D{day}
                          </div>
                        ))}
                      </div>
                    </div>
                    {/* Bars */}
                    {ganttData.map(bar => {
                      const linkedTask = tasks.find(t => t.id === bar.id) as LinkedTask | undefined;
                      const hasLink = (linkedTask?.trechoIndices?.length ?? 0) > 0;
                      return (
                        <div key={bar.id} className="flex items-center mb-0.5 group">
                          <div className="w-72 shrink-0 flex items-center gap-1 pr-2">
                            {bar.critical && <Flag className="w-3 h-3 text-destructive shrink-0" />}
                            {hasLink && <Link2 className="w-3 h-3 text-primary/60 shrink-0" />}
                            <span className="font-mono text-[10px] text-foreground truncate">{bar.name}</span>
                            <span className="font-mono text-[8px] text-muted-foreground ml-auto shrink-0">{bar.duration}d</span>
                          </div>
                          <div className="flex-1 relative h-7 bg-muted/30 rounded-sm overflow-hidden">
                            {/* Grid */}
                            {Array.from({ length: Math.ceil(totalDays / 5) }, (_, i) => (i + 1) * 5).map(day => (
                              <div key={day} className="absolute top-0 bottom-0 w-px bg-border/40"
                                style={{ left: `${(day / totalDays) * 100}%` }} />
                            ))}
                            {/* Bar */}
                            <div
                              className={`absolute top-0.5 bottom-0.5 rounded-sm transition-all cursor-pointer ${
                                bar.critical ? 'bg-destructive/80 hover:bg-destructive' : 'bg-primary/70 hover:bg-primary/90'
                              }`}
                              style={{
                                left: `${(bar.start / totalDays) * 100}%`,
                                width: `${Math.max(0.5, (bar.duration / totalDays) * 100)}%`,
                              }}
                              title={`${bar.name}\n${bar.duration} dias · ${bar.percentComplete}% concluído${hasLink ? `\nVinculado a ${linkedTask?.trechoIndices?.length} trechos` : ''}`}
                            >
                              {/* Progress */}
                              <div className="absolute top-0 left-0 bottom-0 bg-white/30 rounded-sm"
                                style={{ width: `${bar.percentComplete}%` }} />
                              <span className="absolute inset-0 flex items-center px-1.5 font-mono text-[9px] text-white truncate">
                                {bar.name.length > 25 ? bar.name.substring(0, 23) + '…' : bar.name}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {/* Legend */}
                    <div className="flex items-center gap-4 mt-3 pt-2 border-t border-border font-mono text-[10px] text-muted-foreground">
                      <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-sm bg-primary/70" /> Normal</div>
                      <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-sm bg-destructive/80" /> Caminho Crítico</div>
                      <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-sm bg-white/30 border border-border" /> % Concluído</div>
                      <div className="flex items-center gap-1"><Link2 className="w-3 h-3 text-primary/60" /> Vinculado a Trechos</div>
                    </div>
                  </div>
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
                      {['ID', 'Tarefa', 'Dur.', 'ES', 'EF', 'LS', 'LF', 'Folga', 'Crítica', 'Trechos'].map(h => (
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
                          <td className="px-3 py-1.5">{t.inicioMaisTarde}</td>
                          <td className="px-3 py-1.5">{t.fimMaisTarde}</td>
                          <td className="px-3 py-1.5">
                            <span className={`font-bold ${(t.folga ?? 1) === 0 ? 'text-destructive' : 'text-green-700'}`}>
                              {t.folga}d
                            </span>
                          </td>
                          <td className="px-3 py-1.5">
                            {t.caminoCritico ? (
                              <Badge variant="destructive" className="text-[10px] px-1.5 py-0">Sim</Badge>
                            ) : (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0">Não</Badge>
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
            <CostDashboard tasks={tasks} />
          </TabsContent>

          {/* ── MEDIÇÕES ── */}
          <TabsContent value="medicoes">
            <MeasurementPanel tasks={tasks} onUpdateTaskProgress={handleUpdateTaskProgress} />
          </TabsContent>

          {/* ── IMPORTAR ── */}
          <TabsContent value="importar">
            <ImportConfigPanel onImport={handleImportTasks} />
          </TabsContent>
        </Tabs>
      </div>
    </SidebarLayout>
  );
}
