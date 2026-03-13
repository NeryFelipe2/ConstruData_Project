import { useState, useMemo } from 'react';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import { Calendar, Download, Plus, Trash2, ChevronRight, Flag, Clock, DollarSign, BarChart3, AlertTriangle } from 'lucide-react';
import {
  calcularCPM,
  gerarCronogramaPadrao,
  buildGanttData,
  exportarMSProjectXML,
  type Task,
  type ScheduleResult,
  type GanttBar,
} from '@/lib/projectSchedule';
import { toast } from 'sonner';
import { useProjectStore } from '@/store/useProjectStore';

export default function CronogramaObras() {
  const { trechosCalculados } = useProjectStore();
  const [tasks, setTasks] = useState<Task[]>(() => {
    const trecho = trechosCalculados[0];
    return gerarCronogramaPadrao(
      trecho ? `${trecho.montante}→${trecho.jusante}` : 'Trecho Principal',
      trecho ? trechosCalculados.reduce((s, t) => s + t.extensao, 0) : 500
    );
  });
  const [result, setResult] = useState<ScheduleResult | null>(null);
  const [projetoNome, setProjetoNome] = useState('Obra de Esgoto — SABESP');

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

  const removeTask = (id: string) => {
    setTasks(prev => prev.filter(t => t.id !== id));
  };

  const updateTask = (id: string, field: keyof Task, value: string | number | string[]) => {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, [field]: value } : t));
  };

  const loadFromProject = () => {
    if (trechosCalculados.length === 0) {
      toast.error('Nenhum dado importado', { description: 'Importe dados no módulo "Importar Dados" primeiro.' });
      return;
    }
    const totalExtensao = trechosCalculados.reduce((s, t) => s + t.extensao, 0);
    const primeiroTrecho = trechosCalculados[0];
    const ultimoTrecho = trechosCalculados[trechosCalculados.length - 1];
    const nome = `${primeiroTrecho.montante}→${ultimoTrecho.jusante}`;
    setTasks(gerarCronogramaPadrao(nome, totalExtensao));
    setResult(null);
    toast.success(`Cronograma gerado para ${totalExtensao.toFixed(0)} m de rede`, {
      description: `${trechosCalculados.length} trechos · Rua: ${primeiroTrecho.nomeRua || 'N/D'}`,
    });
  };

  // Gantt rendering helpers
  const totalDays = result?.duracao ?? tasks.reduce((m, t) => Math.max(m, t.duration), 30);
  const ganttWidth = Math.max(totalDays * 12, 400);

  return (
    <SidebarLayout>
      <div className="p-6 space-y-6 max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-mono font-bold tracking-tight text-foreground flex items-center gap-2">
              <Calendar className="w-6 h-6 text-primary" />
              ProjectLibre — Cronograma de Obras
            </h1>
            <p className="text-sm text-muted-foreground mt-1 font-mono">
              CPM (Critical Path Method) · Gantt · Export MS Project XML
            </p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" size="sm" className="font-mono text-xs" onClick={loadFromProject}>
              Carregar do Projeto
            </Button>
            <Button variant="outline" size="sm" className="font-mono text-xs gap-1" onClick={exportarXML} disabled={!result}>
              <Download className="w-3 h-3" /> .XML MS Project
            </Button>
            <Button size="sm" className="font-mono text-xs" onClick={calcular}>
              Calcular CPM
            </Button>
          </div>
        </div>

        {/* Project name */}
        <div className="flex items-center gap-3">
          <Label className="font-mono text-xs text-muted-foreground whitespace-nowrap">Nome do Projeto:</Label>
          <Input value={projetoNome} onChange={e => setProjetoNome(e.target.value)}
            className="font-mono text-sm h-8 max-w-sm" />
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
          <TabsList className="font-mono text-xs">
            <TabsTrigger value="tasks">Tarefas ({tasks.length})</TabsTrigger>
            {result && <TabsTrigger value="gantt">Gantt</TabsTrigger>}
            {result && <TabsTrigger value="cpm">CPM / Folgas</TabsTrigger>}
          </TabsList>

          {/* ── TASKS ── */}
          <TabsContent value="tasks" className="space-y-3">
            <div className="flex justify-end">
              <Button size="sm" variant="outline" onClick={addTask} className="font-mono text-xs gap-1">
                <Plus className="w-3 h-3" /> Adicionar Tarefa
              </Button>
            </div>
            <div className="overflow-auto rounded border border-border">
              <table className="w-full text-xs font-mono">
                <thead className="bg-muted/50">
                  <tr>
                    {['WBS', 'ID', 'Nome da Tarefa', 'Duração (dias)', 'Predecessoras', 'Recurso', 'Custo/dia (R$)', '% Concl.', ''].map(h => (
                      <th key={h} className="px-3 py-2 text-left font-medium text-muted-foreground uppercase tracking-wider text-[10px] whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tasks.map(task => (
                    <tr key={task.id} className="border-t border-border hover:bg-muted/30">
                      <td className="px-3 py-1.5 text-muted-foreground">{task.wbs}</td>
                      <td className="px-3 py-1.5 font-bold text-primary">{task.id}</td>
                      <td className="px-3 py-1.5">
                        <Input value={task.name} onChange={e => updateTask(task.id, 'name', e.target.value)}
                          className="h-7 text-xs font-mono min-w-[200px]" />
                      </td>
                      <td className="px-3 py-1.5">
                        <Input type="number" value={task.duration}
                          onChange={e => updateTask(task.id, 'duration', parseInt(e.target.value) || 1)}
                          className="h-7 w-20 text-xs font-mono" />
                      </td>
                      <td className="px-3 py-1.5">
                        <Input value={task.predecessors.join(',')}
                          onChange={e => updateTask(task.id, 'predecessors', e.target.value.split(',').map(s => s.trim()).filter(Boolean))}
                          placeholder="T0,T1" className="h-7 w-28 text-xs font-mono" />
                      </td>
                      <td className="px-3 py-1.5">
                        <Input value={task.resourceName ?? ''} onChange={e => updateTask(task.id, 'resourceName', e.target.value)}
                          className="h-7 w-32 text-xs font-mono" />
                      </td>
                      <td className="px-3 py-1.5">
                        <Input type="number" value={task.unitCost ?? 0}
                          onChange={e => updateTask(task.id, 'unitCost', parseFloat(e.target.value) || 0)}
                          className="h-7 w-24 text-xs font-mono" />
                      </td>
                      <td className="px-3 py-1.5">
                        <Input type="number" min={0} max={100} value={task.percentComplete ?? 0}
                          onChange={e => updateTask(task.id, 'percentComplete', parseFloat(e.target.value) || 0)}
                          className="h-7 w-16 text-xs font-mono" />
                      </td>
                      <td className="px-3 py-1.5">
                        <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => removeTask(task.id)}>
                          <Trash2 className="w-3 h-3 text-muted-foreground" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </TabsContent>

          {/* ── GANTT ── */}
          {result && (
            <TabsContent value="gantt">
              <Card>
                <CardContent className="pt-4 pb-4 overflow-auto">
                  <div style={{ minWidth: `${ganttWidth + 280}px` }}>
                    {/* Header */}
                    <div className="flex mb-1">
                      <div className="w-64 shrink-0" />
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
                    {ganttData.map(bar => (
                      <div key={bar.id} className="flex items-center mb-0.5 group">
                        <div className="w-64 shrink-0 flex items-center gap-1 pr-2">
                          {bar.critical && <Flag className="w-3 h-3 text-destructive shrink-0" />}
                          <span className="font-mono text-[10px] text-foreground truncate">{bar.name}</span>
                        </div>
                        <div className="flex-1 relative h-6 bg-muted/30 rounded-sm overflow-hidden">
                          {/* Grid lines */}
                          {Array.from({ length: Math.ceil(totalDays / 5) }, (_, i) => (i + 1) * 5).map(day => (
                            <div key={day} className="absolute top-0 bottom-0 w-px bg-border/40"
                              style={{ left: `${(day / totalDays) * 100}%` }} />
                          ))}
                          {/* Bar */}
                          <div
                            className={`absolute top-0.5 bottom-0.5 rounded-sm transition-all ${bar.critical ? 'bg-destructive/80' : 'bg-primary/70'}`}
                            style={{
                              left: `${(bar.start / totalDays) * 100}%`,
                              width: `${(bar.duration / totalDays) * 100}%`,
                            }}
                          >
                            {/* Progress */}
                            <div className="absolute top-0 left-0 bottom-0 bg-white/30 rounded-sm"
                              style={{ width: `${bar.percentComplete}%` }} />
                            <span className="absolute inset-0 flex items-center px-1.5 font-mono text-[9px] text-white truncate">
                              {bar.name.length > 20 ? bar.name.substring(0, 18) + '…' : bar.name}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                    {/* Legend */}
                    <div className="flex items-center gap-4 mt-3 pt-2 border-t border-border font-mono text-[10px] text-muted-foreground">
                      <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-sm bg-primary/70" /> Normal</div>
                      <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-sm bg-destructive/80" /> Caminho Crítico</div>
                      <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-sm bg-white/30 border border-border" /> % Concluído</div>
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
                      {['ID', 'Tarefa', 'Dur.', 'ES', 'EF', 'LS', 'LF', 'Folga', 'Crítica'].map(h => (
                        <th key={h} className="px-3 py-2 text-left font-medium text-muted-foreground uppercase tracking-wider text-[10px]">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.tasks.map(t => (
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
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] bg-destructive/15 text-destructive border-destructive/30">
                              <Flag className="w-2.5 h-2.5" /> Sim
                            </span>
                          ) : (
                            <span className="inline-flex px-2 py-0.5 rounded border text-[10px] bg-muted text-muted-foreground border-border">Não</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </TabsContent>
          )}
        </Tabs>
      </div>
    </SidebarLayout>
  );
}
