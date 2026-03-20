import { useState, useMemo } from 'react';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { AlertTriangle, Play, Download, Shield, Zap, Activity, ChevronRight } from 'lucide-react';
import {
  simularTransiente,
  recomendarProtecao,
  calcularCeleridade,
  joukowsky,
  DEFAULT_TRANSIENT_PIPES,
  DEFAULT_TRANSIENT_NODES,
  DEFAULT_TRANSIENT_CONFIG,
  type TransientPipe,
  type TransientNode,
  type TransientConfig,
  type TransientResult,
} from '@/lib/engines/transientSimulation';
import { toast } from 'sonner';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';

export default function TransientesHidraulicos() {
  const [pipes, setPipes] = useState<TransientPipe[]>([...DEFAULT_TRANSIENT_PIPES]);
  const [nodes, setNodes] = useState<TransientNode[]>([...DEFAULT_TRANSIENT_NODES]);
  const [config, setConfig] = useState<TransientConfig>({ ...DEFAULT_TRANSIENT_CONFIG });
  const [result, setResult] = useState<TransientResult | null>(null);
  const [running, setRunning] = useState(false);

  const simulate = () => {
    setRunning(true);
    setTimeout(() => {
      try {
        const res = simularTransiente(pipes, nodes, config);
        setResult(res);
        toast.success(`Transiente simulado — Sobrepressão máx: ${res.maxSurge} m`, {
          description: `Nó crítico: ${res.criticalNode} em t=${res.criticalTime}s`,
        });
      } catch (e) {
        toast.error('Erro na simulação', { description: String(e) });
      }
      setRunning(false);
    }, 100);
  };

  const protectionRecs = useMemo(() => {
    if (!result) return [];
    const maxFlow = Math.max(...pipes.map(p => p.initialFlow));
    const maxLen = Math.max(...pipes.map(p => p.length));
    return recomendarProtecao(result.maxSurge, result.minSurge, maxFlow, maxLen);
  }, [result, pipes]);

  // Chart data
  const chartData = useMemo(() => {
    if (!result) return [];
    const nodeIds = Object.keys(result.nodeHeads);
    return result.timeSteps.map((t, i) => {
      const point: Record<string, number> = { time: Math.round(t * 100) / 100 };
      nodeIds.forEach(nId => {
        point[nId] = Math.round((result.nodeHeads[nId]?.[i] ?? 0) * 10) / 10;
      });
      return point;
    }).filter((_, i) => i % Math.max(1, Math.floor(result.timeSteps.length / 200)) === 0);
  }, [result]);

  // Quick Joukowsky calc
  const quickJoukowsky = useMemo(() => {
    if (pipes.length === 0) return 0;
    const p = pipes[0];
    const D = p.diameter / 1000;
    const A = Math.PI * D * D / 4;
    const V = A > 0 ? (p.initialFlow / 1000) / A : 0;
    return joukowsky(p.waveSpeed, V);
  }, [pipes]);

  const nodeColors = ['hsl(var(--primary))', 'hsl(var(--destructive))', '#10b981', '#f59e0b'];

  return (
    <SidebarLayout>
      <div className="p-6 space-y-6 max-w-7xl mx-auto">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-mono font-bold tracking-tight text-foreground flex items-center gap-2">
              <Zap className="w-6 h-6 text-primary" />
              TSNet — Transientes Hidráulicos
            </h1>
            <p className="text-sm text-muted-foreground mt-1 font-mono">
              Método das Características (MOC) · Golpe de Aríete · Proteção
            </p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={simulate} disabled={running} className="font-mono text-xs gap-1">
              <Play className="w-3 h-3" /> {running ? 'Simulando...' : 'Simular'}
            </Button>
          </div>
        </div>

        {/* Quick metrics */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Card>
            <CardContent className="pt-3 pb-3 text-center">
              <div className="font-mono text-lg font-bold text-foreground">{(quickJoukowsky ?? 0).toFixed(1)} m</div>
              <div className="text-[10px] font-mono text-muted-foreground uppercase">Joukowsky (ΔH)</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-3 pb-3 text-center">
              <div className="font-mono text-lg font-bold text-foreground">{pipes[0]?.waveSpeed ?? 0} m/s</div>
              <div className="text-[10px] font-mono text-muted-foreground uppercase">Celeridade (a)</div>
            </CardContent>
          </Card>
          {result && (
            <>
              <Card className={result.maxSurge > 30 ? 'border-destructive/50' : ''}>
                <CardContent className="pt-3 pb-3 text-center">
                  <div className={`font-mono text-lg font-bold ${result.maxSurge > 30 ? 'text-destructive' : 'text-foreground'}`}>
                    +{result.maxSurge} m
                  </div>
                  <div className="text-[10px] font-mono text-muted-foreground uppercase">Sobrepressão Máx</div>
                </CardContent>
              </Card>
              <Card className={result.minSurge < -5 ? 'border-destructive/50' : ''}>
                <CardContent className="pt-3 pb-3 text-center">
                  <div className={`font-mono text-lg font-bold ${result.minSurge < -5 ? 'text-destructive' : 'text-foreground'}`}>
                    {result.minSurge} m
                  </div>
                  <div className="text-[10px] font-mono text-muted-foreground uppercase">Subpressão Máx</div>
                </CardContent>
              </Card>
            </>
          )}
        </div>

        {/* Warnings */}
        {result?.warnings.map((w, i) => (
          <div key={i} className="flex items-center gap-2 text-xs font-mono text-yellow-700 bg-yellow-50 border border-yellow-200 rounded px-3 py-2">
            <AlertTriangle className="w-3 h-3 shrink-0" />{w}
          </div>
        ))}

        <Tabs defaultValue="config" className="space-y-4">
          <TabsList className="font-mono text-xs">
            <TabsTrigger value="config">Configuração</TabsTrigger>
            {result && <TabsTrigger value="graph">Envoltória de Pressão</TabsTrigger>}
            {result && <TabsTrigger value="protection">Proteção</TabsTrigger>}
          </TabsList>

          <TabsContent value="config" className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Pipe config */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="font-mono text-sm">Tubulação</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {pipes.map((p, idx) => (
                    <div key={p.id} className="space-y-2 border-b border-border pb-3 last:border-0">
                      <div className="font-mono text-xs font-bold text-primary">{p.id}</div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label className="font-mono text-[10px] text-muted-foreground">Comprimento (m)</Label>
                          <Input type="number" className="h-7 text-xs font-mono" value={p.length}
                            onChange={e => setPipes(prev => prev.map((pp, i) => i === idx ? { ...pp, length: parseFloat(e.target.value) || 0 } : pp))} />
                        </div>
                        <div className="space-y-1">
                          <Label className="font-mono text-[10px] text-muted-foreground">Diâmetro (mm)</Label>
                          <Input type="number" className="h-7 text-xs font-mono" value={p.diameter}
                            onChange={e => setPipes(prev => prev.map((pp, i) => i === idx ? { ...pp, diameter: parseFloat(e.target.value) || 0 } : pp))} />
                        </div>
                        <div className="space-y-1">
                          <Label className="font-mono text-[10px] text-muted-foreground">Celeridade (m/s)</Label>
                          <Input type="number" className="h-7 text-xs font-mono" value={p.waveSpeed}
                            onChange={e => setPipes(prev => prev.map((pp, i) => i === idx ? { ...pp, waveSpeed: parseFloat(e.target.value) || 0 } : pp))} />
                        </div>
                        <div className="space-y-1">
                          <Label className="font-mono text-[10px] text-muted-foreground">Vazão Inicial (L/s)</Label>
                          <Input type="number" className="h-7 text-xs font-mono" value={p.initialFlow}
                            onChange={e => setPipes(prev => prev.map((pp, i) => i === idx ? { ...pp, initialFlow: parseFloat(e.target.value) || 0 } : pp))} />
                        </div>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>

              {/* Node config */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="font-mono text-sm">Nós de Contorno</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {nodes.map((n, idx) => (
                    <div key={n.id} className="space-y-2 border-b border-border pb-3 last:border-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-primary">{n.id}</span>
                        <Badge variant="outline" className="text-[10px]">{n.type}</Badge>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label className="font-mono text-[10px] text-muted-foreground">Carga Inicial (m)</Label>
                          <Input type="number" className="h-7 text-xs font-mono" value={n.initialHead}
                            onChange={e => setNodes(prev => prev.map((nn, i) => i === idx ? { ...nn, initialHead: parseFloat(e.target.value) || 0 } : nn))} />
                        </div>
                        {n.type === 'valve' && (
                          <div className="space-y-1">
                            <Label className="font-mono text-[10px] text-muted-foreground">Tempo Fechamento (s)</Label>
                            <Input type="number" className="h-7 text-xs font-mono" value={n.valveClosureTime ?? 2}
                              onChange={e => setNodes(prev => prev.map((nn, i) => i === idx ? { ...nn, valveClosureTime: parseFloat(e.target.value) || 0 } : nn))} />
                          </div>
                        )}
                      </div>
                      {n.type === 'valve' && (
                        <div className="space-y-1">
                          <Label className="font-mono text-[10px] text-muted-foreground">Perfil de Fechamento</Label>
                          <Select value={n.valveClosureCurve ?? 'linear'}
                            onValueChange={v => setNodes(prev => prev.map((nn, i) => i === idx ? { ...nn, valveClosureCurve: v as any } : nn))}>
                            <SelectTrigger className="h-7 text-xs font-mono"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="linear" className="text-xs">Linear</SelectItem>
                              <SelectItem value="rapid" className="text-xs">Rápido</SelectItem>
                              <SelectItem value="slow" className="text-xs">Lento</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      )}
                    </div>
                  ))}
                  <Separator />
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="font-mono text-[10px] text-muted-foreground">Tempo Total (s)</Label>
                      <Input type="number" className="h-7 text-xs font-mono" value={config.totalTime}
                        onChange={e => setConfig(c => ({ ...c, totalTime: parseFloat(e.target.value) || 10 }))} />
                    </div>
                    <div className="space-y-1">
                      <Label className="font-mono text-[10px] text-muted-foreground">Δt (s)</Label>
                      <Input type="number" step="0.001" className="h-7 text-xs font-mono" value={config.timeStep}
                        onChange={e => setConfig(c => ({ ...c, timeStep: parseFloat(e.target.value) || 0.01 }))} />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Pressure envelope chart */}
          {result && (
            <TabsContent value="graph">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="font-mono text-sm">Envoltória de Pressão (Head vs Tempo)</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={400}>
                    <LineChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                      <XAxis dataKey="time" label={{ value: 'Tempo (s)', position: 'bottom', style: { fontFamily: 'monospace', fontSize: 10 } }}
                        tick={{ fontFamily: 'monospace', fontSize: 10 }} />
                      <YAxis label={{ value: 'Carga (m)', angle: -90, position: 'insideLeft', style: { fontFamily: 'monospace', fontSize: 10 } }}
                        tick={{ fontFamily: 'monospace', fontSize: 10 }} />
                      <Tooltip contentStyle={{ fontFamily: 'monospace', fontSize: 11 }} />
                      <Legend wrapperStyle={{ fontFamily: 'monospace', fontSize: 10 }} />
                      {Object.keys(result.nodeHeads).map((nodeId, i) => (
                        <Line key={nodeId} type="monotone" dataKey={nodeId} stroke={nodeColors[i % nodeColors.length]}
                          dot={false} strokeWidth={1.5} />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </TabsContent>
          )}

          {/* Protection recommendations */}
          {result && (
            <TabsContent value="protection" className="space-y-3">
              {protectionRecs.map((rec, i) => (
                <Card key={i} className={rec.priority === 'alta' ? 'border-destructive/40' : rec.priority === 'media' ? 'border-yellow-400/40' : ''}>
                  <CardContent className="pt-4 pb-4">
                    <div className="flex items-start gap-3">
                      <Shield className={`w-5 h-5 shrink-0 mt-0.5 ${rec.priority === 'alta' ? 'text-destructive' : rec.priority === 'media' ? 'text-yellow-600' : 'text-muted-foreground'}`} />
                      <div className="space-y-1">
                        <div className="font-mono text-sm font-bold text-foreground flex items-center gap-2">
                          {rec.device}
                          <Badge variant={rec.priority === 'alta' ? 'destructive' : 'outline'} className="text-[10px]">{rec.priority}</Badge>
                        </div>
                        <p className="font-mono text-xs text-muted-foreground">{rec.description}</p>
                        <p className="font-mono text-xs text-foreground">{rec.sizing}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </TabsContent>
          )}
        </Tabs>
      </div>
    </SidebarLayout>
  );
}
