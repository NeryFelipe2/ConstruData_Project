import { Card } from '@/components/ui/card';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend, LineChart, Line } from 'recharts';
import type { TrechoCalculado, ResumoGeral } from '@/lib/engines/engineeringTypes';

interface Props {
  trechos: TrechoCalculado[];
  resumo: ResumoGeral;
}

const COLORS = ['#0ea5e9', '#06b6d4', '#f59e0b', '#10b981', '#8b5cf6', '#f43f5e', '#64748b'];

const fmtR$ = (v: number) => `R$ ${(v ?? 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`;

export function ChartsView({ trechos, resumo }: Props) {
  const volumeData = trechos.map(t => ({
    name: `${t.montante}→${t.jusante}`,
    'Escavação': +(t.volumeEscavacao ?? 0).toFixed(1),
    'Lastro': +(t.volumeLastro ?? 0).toFixed(1),
    'Envoltório': +(t.volumeEnvoltorio ?? 0).toFixed(1),
    'Reaterro': +(t.volumeReaterro ?? 0).toFixed(1),
  }));

  const custoData = trechos.map(t => ({
    name: `${t.montante}→${t.jusante}`,
    'Custo BDI': +(t.custoTotalBDI ?? 0).toFixed(0),
  }));

  const pieData = [
    { name: 'Escavação', value: +(resumo.totalVolumeEscavacao ?? 0).toFixed(0) },
    { name: 'Lastro', value: +(resumo.totalVolumeLastro ?? 0).toFixed(0) },
    { name: 'Envoltório', value: +(resumo.totalVolumeEnvoltorio ?? 0).toFixed(0) },
    { name: 'Reaterro', value: +(resumo.totalVolumeReaterro ?? 0).toFixed(0) },
    { name: 'Excedente', value: +(resumo.totalVolumeExcedente ?? 0).toFixed(0) },
  ];

  const prazoData = trechos.map(t => ({
    name: `${t.montante}→${t.jusante}`,
    'Escavação': +(t.diasEscavacao ?? 0).toFixed(1),
    'Assentamento': +(t.diasAssentamento ?? 0).toFixed(1),
    'Pavimentação': +(t.diasPavimentacao ?? 0).toFixed(1),
  }));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Card className="p-4">
        <h3 className="text-sm font-semibold mb-3 text-muted-foreground">📊 Volumes por Trecho (m³)</h3>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={volumeData}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 15% 88%)" />
            <XAxis dataKey="name" tick={{ fontSize: 10 }} />
            <YAxis tick={{ fontSize: 10 }} />
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Bar dataKey="Escavação" fill="#0ea5e9" radius={[2, 2, 0, 0]} />
            <Bar dataKey="Lastro" fill="#f59e0b" radius={[2, 2, 0, 0]} />
            <Bar dataKey="Envoltório" fill="#06b6d4" radius={[2, 2, 0, 0]} />
            <Bar dataKey="Reaterro" fill="#10b981" radius={[2, 2, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>

      <Card className="p-4">
        <h3 className="text-sm font-semibold mb-3 text-muted-foreground">💰 Custo por Trecho (R$)</h3>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={custoData}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 15% 88%)" />
            <XAxis dataKey="name" tick={{ fontSize: 10 }} />
            <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => `${((v/1000) ?? 0).toFixed(0)}k`} />
            <Tooltip formatter={(v: number) => fmtR$(v)} />
            <Bar dataKey="Custo BDI" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>

      <Card className="p-4">
        <h3 className="text-sm font-semibold mb-3 text-muted-foreground">🥧 Distribuição de Volumes</h3>
        <ResponsiveContainer width="100%" height={300}>
          <PieChart>
            <Pie data={pieData} cx="50%" cy="50%" outerRadius={100} dataKey="value" label={({ name, percent }) => `${name} ${((percent * 100) ?? 0).toFixed(0)}%`}>
              {pieData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
            </Pie>
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
      </Card>

      <Card className="p-4">
        <h3 className="text-sm font-semibold mb-3 text-muted-foreground">📅 Prazos por Trecho (dias)</h3>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={prazoData} layout="vertical">
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 15% 88%)" />
            <XAxis type="number" tick={{ fontSize: 10 }} />
            <YAxis type="category" dataKey="name" tick={{ fontSize: 10 }} width={80} />
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Bar dataKey="Escavação" fill="#0ea5e9" stackId="a" />
            <Bar dataKey="Assentamento" fill="#f59e0b" stackId="a" />
            <Bar dataKey="Pavimentação" fill="#10b981" stackId="a" />
          </BarChart>
        </ResponsiveContainer>
      </Card>
    </div>
  );
}
