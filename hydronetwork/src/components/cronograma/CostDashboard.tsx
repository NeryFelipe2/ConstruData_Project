import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { DollarSign, TrendingUp, TrendingDown, BarChart3, PieChart } from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, PieChart as RechartsPie, Pie, Cell, Legend,
} from 'recharts';
import { type Task } from '@/lib/engines/projectSchedule';

interface Props {
  tasks: Task[];
}

const COLORS = [
  'hsl(var(--primary))',
  'hsl(var(--destructive))',
  'hsl(210, 70%, 55%)',
  'hsl(150, 60%, 45%)',
  'hsl(45, 80%, 55%)',
  'hsl(280, 60%, 55%)',
  'hsl(0, 60%, 55%)',
  'hsl(180, 50%, 45%)',
];

export function CostDashboard({ tasks }: Props) {
  const summary = useMemo(() => {
    const totalPlanned = tasks.reduce((s, t) => s + (t.duration * (t.unitCost ?? 0)), 0);
    const totalExecuted = tasks.reduce((s, t) => s + (t.duration * (t.unitCost ?? 0) * ((t.percentComplete ?? 0) / 100)), 0);
    const variance = totalExecuted - totalPlanned;
    const variancePercent = totalPlanned > 0 ? (variance / totalPlanned) * 100 : 0;
    const avgProgress = tasks.length > 0 ? tasks.reduce((s, t) => s + (t.percentComplete ?? 0), 0) / tasks.length : 0;
    return { totalPlanned, totalExecuted, variance, variancePercent, avgProgress };
  }, [tasks]);

  // S-Curve data (cumulative planned vs executed by task order)
  const sCurveData = useMemo(() => {
    let cumulativePlanned = 0;
    let cumulativeExecuted = 0;
    return tasks.map(t => {
      const planned = t.duration * (t.unitCost ?? 0);
      const executed = planned * ((t.percentComplete ?? 0) / 100);
      cumulativePlanned += planned;
      cumulativeExecuted += executed;
      return {
        name: t.id,
        planejado: Math.round(cumulativePlanned),
        realizado: Math.round(cumulativeExecuted),
      };
    });
  }, [tasks]);

  // Cost per task bar chart
  const barData = useMemo(() =>
    tasks.map(t => ({
      name: t.name.length > 18 ? t.name.substring(0, 16) + '…' : t.name,
      custo: t.duration * (t.unitCost ?? 0),
      executado: t.duration * (t.unitCost ?? 0) * ((t.percentComplete ?? 0) / 100),
    })), [tasks]);

  // Pie by resource
  const pieData = useMemo(() => {
    const byResource = new Map<string, number>();
    tasks.forEach(t => {
      const resource = t.resourceName || 'Sem recurso';
      byResource.set(resource, (byResource.get(resource) ?? 0) + t.duration * (t.unitCost ?? 0));
    });
    return Array.from(byResource.entries()).map(([name, value]) => ({ name, value }));
  }, [tasks]);

  const fmt = (v: number) => `R$ ${(v ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <div className="space-y-4">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: 'Orçamento Planejado', value: fmt(summary.totalPlanned), icon: DollarSign, color: 'text-primary' },
          { label: 'Valor Executado', value: fmt(summary.totalExecuted), icon: TrendingUp, color: 'text-green-600' },
          { label: 'Variância', value: fmt(summary.variance), icon: summary.variance >= 0 ? TrendingUp : TrendingDown, color: summary.variance >= 0 ? 'text-green-600' : 'text-destructive' },
          { label: 'Variância %', value: `${(summary.variancePercent ?? 0).toFixed(1)}%`, icon: BarChart3, color: summary.variancePercent >= 0 ? 'text-green-600' : 'text-destructive' },
          { label: 'Avanço Médio', value: `${(summary.avgProgress ?? 0).toFixed(1)}%`, icon: PieChart, color: 'text-primary' },
        ].map(({ label, value, icon: Icon, color }) => (
          <Card key={label}>
            <CardContent className="pt-3 pb-3 flex items-center gap-3">
              <div className="w-8 h-8 rounded bg-muted flex items-center justify-center shrink-0">
                <Icon className={`w-4 h-4 ${color}`} />
              </div>
              <div>
                <div className="font-mono text-sm font-bold">{value}</div>
                <div className="font-mono text-[9px] text-muted-foreground uppercase tracking-wider">{label}</div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {/* S-Curve */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-mono flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-primary" />
              Curva S — Planejado × Realizado
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={sCurveData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="name" className="text-[10px] font-mono" tick={{ fill: 'hsl(var(--muted-foreground))' }} />
                <YAxis className="text-[10px] font-mono" tick={{ fill: 'hsl(var(--muted-foreground))' }}
                  tickFormatter={v => `${((v / 1000) ?? 0).toFixed(0)}k`} />
                <Tooltip formatter={(v: number) => fmt(v)} labelClassName="font-mono text-xs"
                  contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 11, fontFamily: 'monospace' }} />
                <Area type="monotone" dataKey="planejado" stroke="hsl(var(--primary))" fill="hsl(var(--primary))" fillOpacity={0.15} strokeWidth={2} name="Planejado" />
                <Area type="monotone" dataKey="realizado" stroke="hsl(var(--destructive))" fill="hsl(var(--destructive))" fillOpacity={0.1} strokeWidth={2} strokeDasharray="5 5" name="Realizado" />
                <Legend wrapperStyle={{ fontSize: 10, fontFamily: 'monospace' }} />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Cost per task */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-mono flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-primary" />
              Custo por Tarefa
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={barData} margin={{ top: 5, right: 10, left: 0, bottom: 40 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="name" className="text-[9px] font-mono" angle={-35} textAnchor="end"
                  tick={{ fill: 'hsl(var(--muted-foreground))' }} interval={0} height={60} />
                <YAxis className="text-[10px] font-mono" tick={{ fill: 'hsl(var(--muted-foreground))' }}
                  tickFormatter={v => `${((v / 1000) ?? 0).toFixed(0)}k`} />
                <Tooltip formatter={(v: number) => fmt(v)}
                  contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 11, fontFamily: 'monospace' }} />
                <Bar dataKey="custo" fill="hsl(var(--primary))" fillOpacity={0.7} radius={[4, 4, 0, 0]} name="Planejado" />
                <Bar dataKey="executado" fill="hsl(var(--destructive))" fillOpacity={0.6} radius={[4, 4, 0, 0]} name="Executado" />
                <Legend wrapperStyle={{ fontSize: 10, fontFamily: 'monospace' }} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Pie by resource */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-mono flex items-center gap-2">
              <PieChart className="w-4 h-4 text-primary" />
              Distribuição por Recurso
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <RechartsPie>
                <Pie data={pieData} cx="50%" cy="50%" innerRadius={50} outerRadius={100}
                  dataKey="value" nameKey="name" label={({ name, percent }) => `${name} ${((percent * 100) ?? 0).toFixed(0)}%`}
                  labelLine={false} style={{ fontSize: 9, fontFamily: 'monospace' }}>
                  {pieData.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v: number) => fmt(v)}
                  contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 11, fontFamily: 'monospace' }} />
              </RechartsPie>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Cost table */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-mono flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-primary" />
              Resumo Financeiro por Tarefa
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-auto max-h-[300px]">
            <table className="w-full text-xs font-mono">
              <thead className="bg-muted/50 sticky top-0">
                <tr>
                  {['ID', 'Tarefa', 'Dias', 'R$/dia', 'Total Plan.', 'Executado', 'Saldo'].map(h => (
                    <th key={h} className="px-2 py-1.5 text-left font-medium text-muted-foreground uppercase tracking-wider text-[9px] whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tasks.map(t => {
                  const planned = t.duration * (t.unitCost ?? 0);
                  const executed = planned * ((t.percentComplete ?? 0) / 100);
                  const saldo = executed - planned;
                  return (
                    <tr key={t.id} className="border-t border-border hover:bg-muted/30">
                      <td className="px-2 py-1 font-bold text-primary">{t.id}</td>
                      <td className="px-2 py-1 max-w-[140px] truncate">{t.name}</td>
                      <td className="px-2 py-1">{t.duration}</td>
                      <td className="px-2 py-1">{fmt(t.unitCost ?? 0)}</td>
                      <td className="px-2 py-1">{fmt(planned)}</td>
                      <td className="px-2 py-1">{fmt(executed)}</td>
                      <td className={`px-2 py-1 font-bold ${saldo >= 0 ? 'text-green-600' : 'text-destructive'}`}>{fmt(saldo)}</td>
                    </tr>
                  );
                })}
                <tr className="border-t-2 border-foreground/20 font-bold bg-muted/30">
                  <td className="px-2 py-1.5" colSpan={4}>TOTAL</td>
                  <td className="px-2 py-1.5">{fmt(summary.totalPlanned)}</td>
                  <td className="px-2 py-1.5">{fmt(summary.totalExecuted)}</td>
                  <td className={`px-2 py-1.5 ${summary.variance >= 0 ? 'text-green-600' : 'text-destructive'}`}>{fmt(summary.variance)}</td>
                </tr>
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
