import { useState, useCallback } from 'react';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import { AlertTriangle, Play, Zap, Activity, ShieldAlert, Info } from 'lucide-react';
import {
  simularTransiente, calcJoukowski, calcCriticalClosureTime,
  WAVESPEED_BY_MATERIAL, DEMO_TRANSIENT_NETWORK, DEMO_EVENTS,
  type PipeSegment, type TransientEventConfig, type TransientResult,
} from '@/lib/tsnetSimulation';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine,
} from 'recharts';
import { toast } from 'sonner';

const SEVERITY_COLORS: Record<string, string> = {
  minor: 'bg-blue-100 text-blue-700',
  moderate: 'bg-yellow-100 text-yellow-700',
  major: 'bg-orange-100 text-orange-700',
  burst: 'bg-red-100 text-red-700',
};

export default function TransientesPage() {
  const [segments, setSegments] = useState<PipeSegment[]>(DEMO_TRANSIENT_NETWORK);
  const [events, setEvents] = useState<TransientEventConfig[]>(DEMO_EVENTS);
  const [result, setResult] = useState<TransientResult | null>(null);
  const [running, setRunning] = useState(false);
  const [totalTime, setTotalTime] = useState(30);

  // Quick Joukowski calc state
  const [jwMaterial, setJwMaterial] = useState('PVC');
  const [jwDiameter, setJwDiameter] = useState(0.3);
  const [jwFlow, setJwFlow] = useState(0.08);
  const [jwResult, setJwResult] = useState<number | null>(null);

  const simulate = useCallback(() => {
    setRunning(true);
    setTimeout(() => {
      try {
        const res = simularTransiente(segments, events, totalTime);
        setResult(res);
        if (res.summary.waterhammer) {
          toast.warning('Golpe de aríete detectado!', {
            description: `Pico de pressão: +${res.summary.maxHeadRise.toFixed(1)} m`,
          });
        } else {
          toast.success('Simulação concluída', {
            description: `Variação máxima: +${res.summary.maxHeadRise.toFixed(1)} m`,
          });
        }
      } catch (err) {
        toast.error('Erro na simulação: ' + String(err));
      } finally {
        setRunning(false);
      }
    }, 600);
  }, [segments, events, totalTime]);

  const calcJW = () => {
    const area = Math.PI * (jwDiameter / 2) ** 2;
    const velocity = jwFlow / area;
    const wavespeed = WAVESPEED_BY_MATERIAL[jwMaterial] || 360;
    const dH = calcJoukowski(wavespeed, velocity);
    setJwResult(dH);
  };

  // Prepare chart data
  const chartData = result && result.nodes.length > 0
    ? result.timeSteps.map((t, i) => ({
        t: t.toFixed(2),
        head: result.nodes[0].headHistory[i]?.toFixed(2),
        head_ref: segments[0]?.head0From,
      }))
    : [];

  const updateSegment = (idx: number, field: keyof PipeSegment, value: string | number) => {
    setSegments(prev => prev.map((s, i) => i === idx ? { ...s, [field]: value } : s));
  };

  const updateEvent = (idx: number, field: keyof TransientEventConfig, value: string | number) => {
    setEvents(prev => prev.map((e, i) => i === idx ? { ...e, [field]: value } : e));
  };

  return (
    <SidebarLayout>
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold font-mono flex items-center gap-2">
              <Activity className="w-6 h-6 text-blue-500" />
              TSNet — Simulação de Transientes Hidráulicos
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Método das Características (MOC) · Golpe de Aríete · ABNT NBR 5626 / NBR 12218
            </p>
          </div>
          <Button onClick={simulate} disabled={running} className="gap-2">
            <Play className="w-4 h-4" />
            {running ? 'Simulando...' : 'Executar MOC'}
          </Button>
        </div>

        <Tabs defaultValue="configuracao">
          <TabsList>
            <TabsTrigger value="configuracao">Configuração</TabsTrigger>
            <TabsTrigger value="resultados" disabled={!result}>Resultados</TabsTrigger>
            <TabsTrigger value="joukowski">Cálculo Rápido</TabsTrigger>
          </TabsList>

          {/* CONFIG TAB */}
          <TabsContent value="configuracao" className="space-y-4">
            <Card>
              <CardHeader><CardTitle className="text-sm font-mono">Tubulações</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                {segments.map((seg, idx) => (
                  <div key={seg.id} className="grid grid-cols-6 gap-3 p-3 border rounded-lg">
                    <div>
                      <Label className="text-xs">ID</Label>
                      <Input value={seg.id} readOnly className="font-mono text-xs" />
                    </div>
                    <div>
                      <Label className="text-xs">Comprimento (m)</Label>
                      <Input type="number" value={seg.length} onChange={e => updateSegment(idx, 'length', +e.target.value)} className="font-mono text-xs" />
                    </div>
                    <div>
                      <Label className="text-xs">Diâmetro (m)</Label>
                      <Input type="number" step="0.01" value={seg.diameter} onChange={e => updateSegment(idx, 'diameter', +e.target.value)} className="font-mono text-xs" />
                    </div>
                    <div>
                      <Label className="text-xs">Material / Celeridade</Label>
                      <Select value={String(seg.wavespeed)} onValueChange={v => updateSegment(idx, 'wavespeed', +v)}>
                        <SelectTrigger className="text-xs font-mono"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {Object.entries(WAVESPEED_BY_MATERIAL).map(([mat, a]) => (
                            <SelectItem key={mat} value={String(a)}>{mat} ({a} m/s)</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="text-xs">Vazão inicial (m³/s)</Label>
                      <Input type="number" step="0.001" value={seg.flow0} onChange={e => updateSegment(idx, 'flow0', +e.target.value)} className="font-mono text-xs" />
                    </div>
                    <div>
                      <Label className="text-xs">Carga inicial (m)</Label>
                      <Input type="number" value={seg.head0From} onChange={e => updateSegment(idx, 'head0From', +e.target.value)} className="font-mono text-xs" />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-sm font-mono">Eventos Transientes</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {events.map((ev, idx) => (
                  <div key={idx} className="grid grid-cols-5 gap-3 p-3 border rounded-lg">
                    <div>
                      <Label className="text-xs">Tipo</Label>
                      <Select value={ev.type} onValueChange={v => updateEvent(idx, 'type', v as TransientEventConfig['type'])}>
                        <SelectTrigger className="text-xs font-mono"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="valve_closure">Fechamento de Válvula</SelectItem>
                          <SelectItem value="pump_failure">Falha de Bomba</SelectItem>
                          <SelectItem value="demand_surge">Pico de Demanda</SelectItem>
                          <SelectItem value="pipe_burst">Ruptura</SelectItem>
                          <SelectItem value="pump_startup">Partida de Bomba</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="text-xs">Tubulação</Label>
                      <Select value={ev.pipeId} onValueChange={v => updateEvent(idx, 'pipeId', v)}>
                        <SelectTrigger className="text-xs font-mono"><SelectValue /></SelectTrigger>
                        <SelectContent>{segments.map(s => <SelectItem key={s.id} value={s.id}>{s.id}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="text-xs">Início (s)</Label>
                      <Input type="number" step="0.5" value={ev.startTime} onChange={e => updateEvent(idx, 'startTime', +e.target.value)} className="font-mono text-xs" />
                    </div>
                    <div>
                      <Label className="text-xs">Duração (s)</Label>
                      <Input type="number" step="0.5" value={ev.duration || 2} onChange={e => updateEvent(idx, 'duration', +e.target.value)} className="font-mono text-xs" />
                    </div>
                    <div>
                      <Label className="text-xs">Tempo Total (s)</Label>
                      <Input type="number" value={totalTime} onChange={e => setTotalTime(+e.target.value)} className="font-mono text-xs" />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>

          {/* RESULTS TAB */}
          <TabsContent value="resultados" className="space-y-4">
            {result && (
              <>
                {/* Summary */}
                <div className="grid grid-cols-4 gap-4">
                  <Card className={result.summary.waterhammer ? 'border-red-500/50' : 'border-green-500/50'}>
                    <CardContent className="pt-4">
                      <div className="font-mono text-2xl font-bold text-red-500">+{result.summary.maxHeadRise.toFixed(1)} m</div>
                      <div className="text-xs text-muted-foreground mt-1">Sobrepressão Máxima</div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-4">
                      <div className="font-mono text-2xl font-bold">{result.summary.joukowskiPressure.toFixed(1)} m</div>
                      <div className="text-xs text-muted-foreground mt-1">Pressão de Joukowski</div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-4">
                      <div className="font-mono text-2xl font-bold">{result.timeSteps.length}</div>
                      <div className="text-xs text-muted-foreground mt-1">Passos de Tempo</div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-4">
                      <Badge className={result.summary.waterhammer ? 'bg-red-500 text-white' : 'bg-green-500 text-white'}>
                        {result.summary.waterhammer ? '⚠ Golpe de Aríete' : '✓ Operação Normal'}
                      </Badge>
                      <div className="text-xs text-muted-foreground mt-2">Status Hidráulico</div>
                    </CardContent>
                  </Card>
                </div>

                {/* Chart */}
                <Card>
                  <CardHeader><CardTitle className="text-sm font-mono">Histórico de Carga Hidráulica — Nó de Entrada</CardTitle></CardHeader>
                  <CardContent>
                    <ResponsiveContainer width="100%" height={250}>
                      <LineChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                        <XAxis dataKey="t" label={{ value: 'Tempo (s)', position: 'insideBottom', offset: -4 }} tick={{ fontSize: 10 }} />
                        <YAxis label={{ value: 'Carga (m)', angle: -90, position: 'insideLeft' }} tick={{ fontSize: 10 }} />
                        <Tooltip formatter={(v: number) => [`${v} m`, 'Carga']} />
                        <Legend />
                        <ReferenceLine y={segments[0]?.head0From} stroke="#888" strokeDasharray="4 2" label={{ value: 'H₀', fill: '#888', fontSize: 10 }} />
                        <Line type="monotone" dataKey="head" name="Carga MOC" stroke="#3b82f6" dot={false} strokeWidth={2} />
                      </LineChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>

                {/* Pipe results */}
                <Card>
                  <CardHeader><CardTitle className="text-sm font-mono">Resultados por Tubulação</CardTitle></CardHeader>
                  <CardContent>
                    <table className="w-full text-xs font-mono">
                      <thead>
                        <tr className="border-b text-muted-foreground">
                          <th className="text-left py-1 px-2">ID</th>
                          <th className="text-right py-1 px-2">Sobrepressão (m)</th>
                          <th className="text-right py-1 px-2">Vmax (m/s)</th>
                          <th className="text-right py-1 px-2">t crítico (s)</th>
                          <th className="text-left py-1 px-2">Alertas</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.pipes.map(p => (
                          <tr key={p.id} className="border-b hover:bg-muted/30">
                            <td className="py-2 px-2 font-bold">{p.id}</td>
                            <td className="text-right py-2 px-2 text-red-500">+{p.maxPressureRise.toFixed(2)}</td>
                            <td className="text-right py-2 px-2">{p.maxVelocity.toFixed(2)}</td>
                            <td className="text-right py-2 px-2">{p.criticalTimeStep.toFixed(2)}</td>
                            <td className="py-2 px-2">{p.warnings.join('; ') || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </CardContent>
                </Card>

                {/* Recommendations */}
                <Card className="border-blue-500/30">
                  <CardHeader><CardTitle className="text-sm font-mono flex items-center gap-2"><Info className="w-4 h-4 text-blue-500" />Recomendações</CardTitle></CardHeader>
                  <CardContent>
                    <ul className="space-y-1">
                      {result.summary.recommendations.map((rec, i) => (
                        <li key={i} className="text-sm flex items-start gap-2">
                          <span className="text-blue-500 mt-0.5">→</span>
                          {rec}
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              </>
            )}
          </TabsContent>

          {/* JOUKOWSKI TAB */}
          <TabsContent value="joukowski" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-mono flex items-center gap-2">
                  <Zap className="w-4 h-4 text-yellow-500" />
                  Cálculo Rápido de Joukowski (ΔH = a·ΔV / g)
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <Label>Material da Tubulação</Label>
                    <Select value={jwMaterial} onValueChange={setJwMaterial}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Object.keys(WAVESPEED_BY_MATERIAL).map(m => (
                          <SelectItem key={m} value={m}>{m} (a = {WAVESPEED_BY_MATERIAL[m]} m/s)</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Diâmetro (m)</Label>
                    <Input type="number" step="0.05" value={jwDiameter} onChange={e => setJwDiameter(+e.target.value)} className="font-mono" />
                  </div>
                  <div>
                    <Label>Vazão inicial (m³/s)</Label>
                    <Input type="number" step="0.005" value={jwFlow} onChange={e => setJwFlow(+e.target.value)} className="font-mono" />
                  </div>
                </div>
                <Button onClick={calcJW} className="gap-2">
                  <Zap className="w-4 h-4" /> Calcular
                </Button>
                {jwResult !== null && (
                  <div className="p-4 rounded-lg border border-yellow-500/30 bg-yellow-500/5">
                    <div className="font-mono text-3xl font-bold text-yellow-600">ΔH = {jwResult.toFixed(2)} m</div>
                    <div className="text-sm text-muted-foreground mt-1">
                      Sobrepressão máxima pelo Teorema de Joukowski (fechamento instantâneo)
                    </div>
                    <Separator className="my-2" />
                    <div className="text-xs font-mono space-y-1">
                      <div>Celeridade (a): {WAVESPEED_BY_MATERIAL[jwMaterial]} m/s</div>
                      <div>Velocidade inicial: {(jwFlow / (Math.PI * (jwDiameter / 2) ** 2)).toFixed(3)} m/s</div>
                      <div>Tc crítico: {calcCriticalClosureTime(500, WAVESPEED_BY_MATERIAL[jwMaterial]).toFixed(2)} s (L=500m)</div>
                    </div>
                    {jwResult > 60 && (
                      <div className="mt-2 flex items-center gap-2 text-red-500 text-sm">
                        <AlertTriangle className="w-4 h-4" />
                        Sobrepressão crítica — instalar dispositivos de proteção!
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </SidebarLayout>
  );
}
