import { useState, useMemo } from 'react';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Shield, Activity, AlertTriangle, ChevronRight, Play, Droplets, BarChart3 } from 'lucide-react';
import {
  analisarResiliencia,
  analisarFalha,
  calcularDemandaDependentePressao,
  type ResilienceMetrics,
  type FailureScenario,
  type PressureDependentDemand,
} from '@/lib/engines/wntrResilience';
import {
  simularRede,
  DEFAULT_NETWORK,
  type EPANETNetwork,
  type SimulationResult,
} from '@/lib/engines/epanetSimulation';
import { toast } from 'sonner';

export default function ResilienciaRede() {
  const [network] = useState<EPANETNetwork>({ ...DEFAULT_NETWORK });
  const [simResult, setSimResult] = useState<SimulationResult | null>(null);
  const [resilience, setResilience] = useState<ResilienceMetrics | null>(null);
  const [failures, setFailures] = useState<FailureScenario[]>([]);
  const [pdd, setPdd] = useState<PressureDependentDemand[]>([]);

  const runAnalysis = () => {
    const net = { ...network, pipes: network.pipes.map(p => ({ ...p })) };
    const res = simularRede(net);
    setSimResult(res);

    const metrics = analisarResiliencia(network, res);
    setResilience(metrics);

    const demands = calcularDemandaDependentePressao(res.nodes);
    setPdd(demands);

    // Run failure scenarios for each pipe
    const failureResults = network.pipes.map(p => analisarFalha(network, res, p.id, 'pipe_break'));
    setFailures(failureResults);

    toast.success(`Análise completa — Índice Todini: ${metrics.todiniIndex}`, {
      description: `Confiabilidade: ${((metrics.systemReliability * 100) ?? 0).toFixed(0)}% · ${metrics.nodesBelowMinPressure} nós abaixo da pressão mínima`,
    });
  };

  const severityColors: Record<string, string> = {
    'critica': 'bg-destructive/15 text-destructive border-destructive/30',
    'alta': 'bg-orange-500/15 text-orange-700 border-orange-500/30',
    'media': 'bg-yellow-500/15 text-yellow-700 border-yellow-500/30',
    'baixa': 'bg-green-500/15 text-green-700 border-green-500/30',
  };

  const statusColors: Record<string, string> = {
    'normal': 'bg-green-500/15 text-green-700',
    'parcial': 'bg-yellow-500/15 text-yellow-700',
    'deficiente': 'bg-orange-500/15 text-orange-700',
    'sem_servico': 'bg-destructive/15 text-destructive',
  };

  return (
    <SidebarLayout>
      <div className="p-6 space-y-6 max-w-7xl mx-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-mono font-bold tracking-tight text-foreground flex items-center gap-2">
              <Shield className="w-6 h-6 text-primary" />
              WNTR — Resiliência da Rede
            </h1>
            <p className="text-sm text-muted-foreground mt-1 font-mono">
              Índice de Todini · Análise de Falhas · Demanda Dependente de Pressão
            </p>
          </div>
          <Button size="sm" onClick={runAnalysis} className="font-mono text-xs gap-1">
            <Play className="w-3 h-3" /> Analisar
          </Button>
        </div>

        {/* Resilience summary */}
        {resilience && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {[
              { label: 'Índice Todini', value: (resilience.todiniIndex ?? 0).toFixed(3), warn: resilience.todiniIndex < 0.3 },
              { label: 'Confiabilidade', value: `${((resilience.systemReliability * 100) ?? 0).toFixed(0)}%`, warn: resilience.systemReliability < 0.8 },
              { label: 'Satisfação Demanda', value: `${((resilience.demandSatisfactionRatio * 100) ?? 0).toFixed(0)}%` },
              { label: 'Pressão Média', value: `${resilience.averageNodePressure} m` },
              { label: 'Redundância', value: `${resilience.redundancyIndex}` },
            ].map(item => (
              <Card key={item.label} className={item.warn ? 'border-destructive/50' : ''}>
                <CardContent className="pt-3 pb-3 text-center">
                  <div className={`font-mono text-lg font-bold ${item.warn ? 'text-destructive' : ''}`}>{item.value}</div>
                  <div className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">{item.label}</div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <Tabs defaultValue="failures" className="space-y-4">
          <TabsList className="font-mono text-xs">
            <TabsTrigger value="failures">Cenários de Falha ({failures.length})</TabsTrigger>
            <TabsTrigger value="pdd">Demanda vs Pressão ({pdd.length})</TabsTrigger>
            {resilience && <TabsTrigger value="metrics">Métricas</TabsTrigger>}
          </TabsList>

          <TabsContent value="failures" className="space-y-3">
            {failures.length === 0 ? (
              <Card className="p-8 text-center border-dashed">
                <Shield className="w-8 h-8 mx-auto mb-2 text-muted-foreground opacity-30" />
                <p className="font-mono text-xs text-muted-foreground">Clique em "Analisar" para simular cenários de falha</p>
              </Card>
            ) : (
              failures.map(f => (
                <Card key={f.id}>
                  <CardContent className="pt-4 pb-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-2 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold">{f.description}</span>
                          <Badge className={`text-[10px] ${severityColors[f.severity]}`}>{f.severity.toUpperCase()}</Badge>
                        </div>
                        <div className="grid grid-cols-3 gap-3 font-mono text-xs">
                          <div><span className="text-muted-foreground">Nós afetados:</span> <strong>{f.impactedNodes.length}</strong></div>
                          <div><span className="text-muted-foreground">Déficit:</span> <strong>{f.demandDeficit} L/s</strong></div>
                          <div><span className="text-muted-foreground">Resiliência pós-falha:</span> <strong>{((f.resilienceAfter * 100) ?? 0).toFixed(0)}%</strong></div>
                        </div>
                        <div className="space-y-1">
                          {f.recommendations.map((r, i) => (
                            <div key={i} className="flex items-start gap-1 text-xs font-mono text-muted-foreground">
                              <ChevronRight className="w-3 h-3 shrink-0 mt-0.5 text-primary" />{r}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          <TabsContent value="pdd">
            {pdd.length === 0 ? (
              <Card className="p-8 text-center border-dashed">
                <Droplets className="w-8 h-8 mx-auto mb-2 text-muted-foreground opacity-30" />
                <p className="font-mono text-xs text-muted-foreground">Execute a análise primeiro</p>
              </Card>
            ) : (
              <div className="overflow-auto rounded border border-border">
                <table className="w-full text-xs font-mono">
                  <thead className="bg-muted/50">
                    <tr>
                      {['Nó', 'Pressão Req (m)', 'Pressão Disp (m)', 'Demanda Req (L/s)', 'Demanda Atend (L/s)', 'Satisfação', 'Status'].map(h => (
                        <th key={h} className="px-3 py-2 text-left font-medium text-muted-foreground uppercase tracking-wider text-[10px]">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {pdd.map(d => (
                      <tr key={d.nodeId} className="border-t border-border hover:bg-muted/30">
                        <td className="px-3 py-1.5 font-bold">{d.nodeId}</td>
                        <td className="px-3 py-1.5">{d.requiredPressure}</td>
                        <td className="px-3 py-1.5">{d.availablePressure}</td>
                        <td className="px-3 py-1.5">{d.requestedDemand}</td>
                        <td className="px-3 py-1.5">{d.actualDemand}</td>
                        <td className="px-3 py-1.5 font-bold">{((d.satisfactionRatio * 100) ?? 0).toFixed(0)}%</td>
                        <td className="px-3 py-1.5">
                          <Badge className={`text-[10px] ${statusColors[d.status]}`}>{d.status}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </TabsContent>

          {resilience && (
            <TabsContent value="metrics">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card>
                  <CardHeader className="pb-3"><CardTitle className="font-mono text-sm">Indicadores de Rede</CardTitle></CardHeader>
                  <CardContent className="space-y-2 font-mono text-xs">
                    {[
                      ['Índice Todini (Ir)', (resilience.todiniIndex ?? 0).toFixed(4)],
                      ['Resiliência Modificada', (resilience.networkResilience ?? 0).toFixed(4)],
                      ['Confiabilidade Hidráulica', `${((resilience.systemReliability * 100) ?? 0).toFixed(1)}%`],
                      ['Razão Satisfação Demanda', `${((resilience.demandSatisfactionRatio * 100) ?? 0).toFixed(1)}%`],
                      ['Índice de Redundância', (resilience.redundancyIndex ?? 0).toFixed(2)],
                      ['Densidade da Rede', `${resilience.networkDensity} tubos/nó`],
                    ].map(([k, v]) => (
                      <div key={k} className="flex justify-between py-1 border-b border-border/30">
                        <span className="text-muted-foreground">{k}</span>
                        <span className="font-bold">{v}</span>
                      </div>
                    ))}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-3"><CardTitle className="font-mono text-sm">Dados da Rede</CardTitle></CardHeader>
                  <CardContent className="space-y-2 font-mono text-xs">
                    {[
                      ['Nós ≥ Pmin (10 m.c.a.)', `${resilience.nodesAboveMinPressure}`],
                      ['Nós < Pmin', `${resilience.nodesBelowMinPressure}`],
                      ['Demanda Atendida', `${resilience.totalDemandServed} L/s`],
                      ['Demanda Requerida', `${resilience.totalDemandRequired} L/s`],
                      ['Pressão Média', `${resilience.averageNodePressure} m.c.a.`],
                      ['DN Médio', `${resilience.averagePipeDiameter} mm`],
                      ['Extensão Total', `${resilience.totalPipeLength} m`],
                    ].map(([k, v]) => (
                      <div key={k} className="flex justify-between py-1 border-b border-border/30">
                        <span className="text-muted-foreground">{k}</span>
                        <span className="font-bold">{v}</span>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </div>
            </TabsContent>
          )}
        </Tabs>
      </div>
    </SidebarLayout>
  );
}
