import { useState } from 'react';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Droplets, Radar, BarChart2, AlertCircle, CheckCircle2 } from 'lucide-react';
import {
  analisarMNF, calcBalancoHidrico, gerarDadosDemo, SNIS_BENCHMARKS,
  type MNFResult, type IWAWaterBalance,
} from '@/lib/leakDetection';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, Cell, ReferenceLine, Legend,
} from 'recharts';
import { toast } from 'sonner';

const GRADE_BADGE: Record<string, string> = {
  A: 'bg-green-100 text-green-700', B: 'bg-blue-100 text-blue-700',
  C: 'bg-yellow-100 text-yellow-700', D: 'bg-red-100 text-red-700',
};

export default function VazamentosPage() {
  const [mnfResult, setMnfResult] = useState<MNFResult | null>(null);
  const [balance, setBalance] = useState<IWAWaterBalance | null>(null);
  const [sensorData, setSensorData] = useState(gerarDadosDemo(48, true));

  const [connections, setConnections] = useState(1200);
  const [avgPressure, setAvgPressure] = useState(32);
  const [pipeLength, setPipeLength] = useState(8500);

  // IWA balance params
  const [systemInput, setSystemInput] = useState(450000);
  const [billed, setBilled] = useState(320000);
  const [unbilled, setUnbilled] = useState(12000);
  const [apparent, setApparent] = useState(18000);

  const runMNF = () => {
    const result = analisarMNF(sensorData, connections, avgPressure, pipeLength);
    setMnfResult(result);
    toast.success(`MNF: ${result.measuredMNF.toFixed(2)} L/s | ILI: ${result.infrastructureLeakageIndex.toFixed(2)}`);
  };

  const runBalance = () => {
    const result = calcBalancoHidrico({ systemInput, billedAuthorized: billed, unbilledAuthorized: unbilled, apparentLosses: apparent });
    setBalance(result);
    toast.success(`NRW: ${result.nrwPercentage.toFixed(1)}% — ${result.nrwCategory}`);
  };

  // Flow chart data from sensors
  const flowData = sensorData
    .filter(r => r.type === 'flow')
    .map((r, i) => ({
      h: i,
      flow: r.flow?.toFixed(2) || 0,
      pressure: sensorData.find(s => s.type === 'pressure' && Math.abs(s.timestamp - r.timestamp) < 60000)?.pressure?.toFixed(1) || 0,
    }));

  // IWA waterfall data
  const balanceData = balance ? [
    { name: 'Entrada', value: balance.systemInput / 1000, fill: '#3b82f6' },
    { name: 'Faturado', value: balance.billedAuthorized / 1000, fill: '#22c55e' },
    { name: 'Não Faturado Aut.', value: balance.unbilledAuthorized / 1000, fill: '#a3e635' },
    { name: 'Perdas Aparentes', value: balance.apparentLosses / 1000, fill: '#f59e0b' },
    { name: 'Perdas Reais', value: balance.realLosses / 1000, fill: '#ef4444' },
  ] : [];

  return (
    <SidebarLayout>
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold font-mono flex items-center gap-2">
              <Droplets className="w-6 h-6 text-cyan-500" />
              LeakDB + EPyT-Flow — Detecção de Vazamentos
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              MNF · Correlação de Pressão · Balanço Hídrico IWA · SNIS / PNSB
            </p>
          </div>
        </div>

        <Tabs defaultValue="mnf">
          <TabsList>
            <TabsTrigger value="mnf">Análise MNF</TabsTrigger>
            <TabsTrigger value="sensores">Dados de Sensores</TabsTrigger>
            <TabsTrigger value="balanco">Balanço Hídrico IWA</TabsTrigger>
          </TabsList>

          {/* MNF */}
          <TabsContent value="mnf" className="space-y-4">
            <div className="grid grid-cols-4 gap-4">
              <Card>
                <CardHeader><CardTitle className="text-xs font-mono">Parâmetros MNF</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <div><Label className="text-xs">Nº de Ramais</Label><Input type="number" value={connections} onChange={e => setConnections(+e.target.value)} className="font-mono text-xs" /></div>
                  <div><Label className="text-xs">Pressão Média (m.c.a.)</Label><Input type="number" value={avgPressure} onChange={e => setAvgPressure(+e.target.value)} className="font-mono text-xs" /></div>
                  <div><Label className="text-xs">Extensão da Rede (m)</Label><Input type="number" value={pipeLength} onChange={e => setPipeLength(+e.target.value)} className="font-mono text-xs" /></div>
                  <Button onClick={runMNF} className="w-full gap-2 mt-2"><Radar className="w-3 h-3" />Analisar MNF</Button>
                </CardContent>
              </Card>

              {mnfResult && (
                <>
                  <Card>
                    <CardContent className="pt-4 space-y-3">
                      <div><div className="font-mono text-2xl font-bold text-cyan-500">{mnfResult.measuredMNF.toFixed(2)} L/s</div><div className="text-xs text-muted-foreground">Vazão Mínima Noturna</div></div>
                      <div><div className="font-mono text-xl font-bold text-red-500">+{mnfResult.excessFlow.toFixed(2)} L/s</div><div className="text-xs text-muted-foreground">Excesso (Vazamento Est.)</div></div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-4 space-y-3">
                      <div><div className="font-mono text-2xl font-bold">{mnfResult.infrastructureLeakageIndex.toFixed(2)}</div><div className="text-xs text-muted-foreground">ILI (Infrastructure Leakage Index)</div></div>
                      <div><div className="font-mono text-xl font-bold">{mnfResult.lossPercentage.toFixed(1)}%</div><div className="text-xs text-muted-foreground">Perdas na Zona</div></div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-4 space-y-3">
                      <div className="text-center">
                        <Badge className={`text-2xl px-4 py-2 ${GRADE_BADGE[mnfResult.performanceGrade]}`}>
                          Grau {mnfResult.performanceGrade}
                        </Badge>
                        <div className="text-xs text-muted-foreground mt-2">Desempenho IWA</div>
                      </div>
                      <div><div className="font-mono font-bold">{mnfResult.realLossesPerConnection.toFixed(1)} L/ramal/dia</div><div className="text-xs text-muted-foreground">Perdas Reais por Ramal</div></div>
                    </CardContent>
                  </Card>
                </>
              )}
            </div>

            {/* SNIS Benchmarks */}
            <Card>
              <CardHeader><CardTitle className="text-sm font-mono">Benchmarks SNIS 2022</CardTitle></CardHeader>
              <CardContent>
                <div className="grid grid-cols-4 gap-4 text-center">
                  {Object.entries(SNIS_BENCHMARKS).map(([k, v]) => (
                    <div key={k} className="p-3 border rounded-lg">
                      <div className="font-mono font-bold text-lg">{typeof v === 'number' ? v : v}</div>
                      <div className="text-xs text-muted-foreground mt-1">{k.replace(/_/g, ' ')}</div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* SENSORS */}
          <TabsContent value="sensores" className="space-y-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-mono">Série Temporal — Sensores de Pressão e Vazão (48h)</CardTitle>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setSensorData(gerarDadosDemo(48, false))}>Sem Vazamento</Button>
                    <Button size="sm" onClick={() => setSensorData(gerarDadosDemo(48, true))}>Com Vazamento</Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={250}>
                  <AreaChart data={flowData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis dataKey="h" label={{ value: 'Hora', position: 'insideBottom', offset: -4 }} tick={{ fontSize: 10 }} />
                    <YAxis yAxisId="left" tick={{ fontSize: 10 }} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Legend />
                    <ReferenceLine yAxisId="left" x={24} stroke="#ef4444" strokeDasharray="4 2" label={{ value: 'Vazamento', fill: '#ef4444', fontSize: 10 }} />
                    <Area yAxisId="left" type="monotone" dataKey="flow" name="Vazão (L/s)" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.15} />
                    <Area yAxisId="right" type="monotone" dataKey="pressure" name="Pressão (m.c.a.)" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.1} />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </TabsContent>

          {/* BALANCE */}
          <TabsContent value="balanco" className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Card>
                <CardHeader><CardTitle className="text-sm font-mono">Parâmetros IWA (m³/ano)</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <div><Label className="text-xs">Volume entrada no sistema</Label><Input type="number" value={systemInput} onChange={e => setSystemInput(+e.target.value)} className="font-mono text-xs" /></div>
                  <div><Label className="text-xs">Consumo autorizado faturado</Label><Input type="number" value={billed} onChange={e => setBilled(+e.target.value)} className="font-mono text-xs" /></div>
                  <div><Label className="text-xs">Consumo autorizado não faturado</Label><Input type="number" value={unbilled} onChange={e => setUnbilled(+e.target.value)} className="font-mono text-xs" /></div>
                  <div><Label className="text-xs">Perdas aparentes</Label><Input type="number" value={apparent} onChange={e => setApparent(+e.target.value)} className="font-mono text-xs" /></div>
                  <Button onClick={runBalance} className="w-full gap-2"><BarChart2 className="w-3 h-3" />Calcular Balanço</Button>
                </CardContent>
              </Card>

              {balance && (
                <Card>
                  <CardContent className="pt-4 space-y-3">
                    <div className="text-center">
                      <div className={`inline-block px-4 py-2 rounded-lg text-lg font-bold ${
                        balance.nrwCategory === 'Excelente' ? 'bg-green-100 text-green-700' :
                        balance.nrwCategory === 'Bom' ? 'bg-blue-100 text-blue-700' :
                        balance.nrwCategory === 'Regular' ? 'bg-yellow-100 text-yellow-700' :
                        'bg-red-100 text-red-700'
                      }`}>
                        {balance.nrwCategory} — NRW: {balance.nrwPercentage.toFixed(1)}%
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div><div className="text-muted-foreground text-xs">Perdas Reais</div><div className="font-mono font-bold text-red-500">{(balance.realLosses / 1000).toFixed(0)} mil m³/ano</div></div>
                      <div><div className="text-muted-foreground text-xs">Perdas Aparentes</div><div className="font-mono font-bold text-yellow-500">{(balance.apparentLosses / 1000).toFixed(0)} mil m³/ano</div></div>
                      <div><div className="text-muted-foreground text-xs">NRW Total</div><div className="font-mono font-bold">{(balance.nonRevenueWater / 1000).toFixed(0)} mil m³/ano</div></div>
                      <div><div className="text-muted-foreground text-xs">Eficiência Hidráulica</div><div className="font-mono font-bold">{(100 - balance.nrwPercentage).toFixed(1)}%</div></div>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>

            {balance && balanceData.length > 0 && (
              <Card>
                <CardHeader><CardTitle className="text-sm font-mono">Balanço Hídrico IWA (mil m³/ano)</CardTitle></CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={balanceData}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip formatter={(v: number) => [`${v.toFixed(0)} mil m³`, '']} />
                      <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                        {balanceData.map((entry, idx) => <Cell key={idx} fill={entry.fill} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </SidebarLayout>
  );
}
