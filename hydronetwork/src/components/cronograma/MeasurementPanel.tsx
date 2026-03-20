import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { ClipboardList, Plus, CheckCircle2, Calendar, ArrowUpRight } from 'lucide-react';
import { type Task } from '@/lib/engines/projectSchedule';
import { toast } from 'sonner';

interface Measurement {
  id: string;
  taskId: string;
  date: string;
  percentExecuted: number;
  notes: string;
  measuredBy: string;
}

interface Props {
  tasks: Task[];
  onUpdateTaskProgress: (taskId: string, percent: number) => void;
}

export function MeasurementPanel({ tasks, onUpdateTaskProgress }: Props) {
  const [measurements, setMeasurements] = useState<Measurement[]>([]);
  const [selectedTask, setSelectedTask] = useState('');
  const [newPercent, setNewPercent] = useState(0);
  const [notes, setNotes] = useState('');
  const [measuredBy, setMeasuredBy] = useState('');

  const addMeasurement = () => {
    if (!selectedTask) { toast.error('Selecione uma tarefa'); return; }
    if (newPercent < 0 || newPercent > 100) { toast.error('Porcentagem inválida (0-100)'); return; }

    const m: Measurement = {
      id: `M${Date.now()}`,
      taskId: selectedTask,
      date: new Date().toISOString().substring(0, 10),
      percentExecuted: newPercent,
      notes,
      measuredBy: measuredBy || 'Fiscal',
    };

    setMeasurements(prev => [m, ...prev]);
    onUpdateTaskProgress(selectedTask, newPercent);
    toast.success(`Medição registrada: ${selectedTask} → ${newPercent}%`);
    setSelectedTask('');
    setNewPercent(0);
    setNotes('');
  };

  const taskById = (id: string) => tasks.find(t => t.id === id);

  const totalPlanned = tasks.reduce((s, t) => s + t.duration * (t.unitCost ?? 0), 0);
  const totalExecuted = tasks.reduce((s, t) => s + t.duration * (t.unitCost ?? 0) * ((t.percentComplete ?? 0) / 100), 0);

  return (
    <div className="space-y-4">
      {/* New measurement form */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-mono flex items-center gap-2">
            <Plus className="w-4 h-4 text-primary" />
            Nova Medição
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid sm:grid-cols-5 gap-3 items-end">
            <div className="sm:col-span-2">
              <Label className="font-mono text-[10px] text-muted-foreground uppercase">Tarefa</Label>
              <Select value={selectedTask} onValueChange={setSelectedTask}>
                <SelectTrigger className="h-8 text-xs font-mono">
                  <SelectValue placeholder="Selecionar tarefa..." />
                </SelectTrigger>
                <SelectContent>
                  {tasks.map(t => (
                    <SelectItem key={t.id} value={t.id} className="text-xs font-mono">
                      {t.id} — {t.name.substring(0, 30)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="font-mono text-[10px] text-muted-foreground uppercase">% Executado</Label>
              <Input type="number" min={0} max={100} value={newPercent}
                onChange={e => setNewPercent(parseFloat(e.target.value) || 0)}
                className="h-8 text-xs font-mono" />
            </div>
            <div>
              <Label className="font-mono text-[10px] text-muted-foreground uppercase">Medido por</Label>
              <Input value={measuredBy} onChange={e => setMeasuredBy(e.target.value)}
                placeholder="Fiscal" className="h-8 text-xs font-mono" />
            </div>
            <Button size="sm" className="font-mono text-xs h-8" onClick={addMeasurement}>
              <CheckCircle2 className="w-3 h-3 mr-1" /> Registrar
            </Button>
          </div>
          <div className="mt-2">
            <Label className="font-mono text-[10px] text-muted-foreground uppercase">Observações</Label>
            <Input value={notes} onChange={e => setNotes(e.target.value)}
              placeholder="Descrição da medição..." className="h-8 text-xs font-mono" />
          </div>
        </CardContent>
      </Card>

      {/* Progress overview */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-mono flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-primary" />
            Avanço Físico-Financeiro
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-auto">
          <table className="w-full text-xs font-mono">
            <thead className="bg-muted/50">
              <tr>
                {['ID', 'Tarefa', 'Duração', 'R$/dia', 'Total', '% Exec.', 'Valor Exec.', 'Status'].map(h => (
                  <th key={h} className="px-2 py-1.5 text-left font-medium text-muted-foreground uppercase tracking-wider text-[9px] whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tasks.map(t => {
                const total = t.duration * (t.unitCost ?? 0);
                const exec = total * ((t.percentComplete ?? 0) / 100);
                const pct = t.percentComplete ?? 0;
                return (
                  <tr key={t.id} className="border-t border-border hover:bg-muted/30">
                    <td className="px-2 py-1.5 font-bold text-primary">{t.id}</td>
                    <td className="px-2 py-1.5 max-w-[160px] truncate">{t.name}</td>
                    <td className="px-2 py-1.5">{t.duration}d</td>
                    <td className="px-2 py-1.5">R$ {(t.unitCost ?? 0).toLocaleString('pt-BR')}</td>
                    <td className="px-2 py-1.5">R$ {(total ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
                    <td className="px-2 py-1.5">
                      <div className="flex items-center gap-1">
                        <div className="w-12 h-1.5 bg-muted rounded-full overflow-hidden">
                          <div className="h-full bg-primary rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="text-[10px]">{(pct ?? 0).toFixed(0)}%</span>
                      </div>
                    </td>
                    <td className="px-2 py-1.5 font-bold">R$ {(exec ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
                    <td className="px-2 py-1.5">
                      {pct >= 100 ? (
                        <Badge variant="default" className="text-[9px] px-1.5 py-0">Concluído</Badge>
                      ) : pct > 0 ? (
                        <Badge variant="secondary" className="text-[9px] px-1.5 py-0">Em andamento</Badge>
                      ) : (
                        <Badge variant="outline" className="text-[9px] px-1.5 py-0">Pendente</Badge>
                      )}
                    </td>
                  </tr>
                );
              })}
              <tr className="border-t-2 border-foreground/20 font-bold bg-muted/30">
                <td className="px-2 py-1.5" colSpan={4}>TOTAL</td>
                <td className="px-2 py-1.5">R$ {(totalPlanned ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
                <td className="px-2 py-1.5">
                  {totalPlanned > 0 ? `${(((totalExecuted / totalPlanned) * 100) ?? 0).toFixed(1)}%` : '0%'}
                </td>
                <td className="px-2 py-1.5">R$ {(totalExecuted ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
                <td />
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* History */}
      {measurements.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-mono flex items-center gap-2">
              <Calendar className="w-4 h-4 text-primary" />
              Histórico de Medições ({measurements.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 max-h-[300px] overflow-auto">
              {measurements.map(m => {
                const task = taskById(m.taskId);
                return (
                  <div key={m.id} className="flex items-center gap-3 p-2 rounded border border-border bg-muted/20 text-xs font-mono">
                    <ArrowUpRight className="w-3 h-3 text-primary shrink-0" />
                    <div className="flex-1 min-w-0">
                      <span className="font-bold text-primary">{m.taskId}</span>
                      <span className="text-muted-foreground"> — {task?.name?.substring(0, 30) ?? '?'}</span>
                      {m.notes && <span className="text-muted-foreground"> · {m.notes}</span>}
                    </div>
                    <Badge variant="secondary" className="text-[9px] shrink-0">{m.percentExecuted}%</Badge>
                    <span className="text-muted-foreground text-[10px] shrink-0">{m.date}</span>
                    <span className="text-muted-foreground text-[10px] shrink-0">{m.measuredBy}</span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
