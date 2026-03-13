import { useState } from 'react';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Shield, AlertTriangle, Activity, BarChart2, Waves } from 'lucide-react';
import {
  calcResiliencia, analisarFalhaTubulacao, calcSeismicVulnerability,
  DEMO_WNTR_NETWORK, DEMO_PRESSURE_RESULTS,
  type ResilienceMetrics, type FailureImpact,
} from '@/lib/wntrResilience';
import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell,
} from 'recharts';
import { toast } from 'sonner';

const GRADE_COLORS: Record<string, string> = {
  'frágil': 'bg-red-100 text-red-700 border-red-300',
  'moderada': 'bg-yellow-100 text-yellow-700 border-yellow-300',
  'resiliente': 'bg-blue-100 text-blue-700 border-blue-300',
  'altamente resiliente': 'bg-green-100 text-green-700 border-green-300',
};

export default function ResilienciaPage() {
  const [metrics, setMetrics] = useState<ResilienceMetrics | null>(null);
  const [failures, setFailures] = useState<FailureImpact[]>([]);
  const [running, setRunning] = useState(false);

  const analyze = () => {
    setRunning(true);
    setTimeout(() => {
      const m = calcResiliencia(DEMO_WNTR_NETWORK, DEMO_PRESSURE_RESULTS);
      setMetrics(m);

      const impacts = DEMO_WNTR_NETWORK.pipes.map(p =>
        analisarFalhaTubulacao(DEMO_WNTR_NETWORK, p.id, DEMO_PRESSURE_RESULTS)
      );
      setFailures(impacts);

      toast.success('Análise de resiliência concluída', {
        description: `Índice de Todini: ${(m.todiniIndex * 100).toFixed(1)}% — ${m.classification}`,
      });
      setRunning(false);
    }, 500);
  };

  const radarData = metrics ? [
    { metric: 'Todini', value: metrics.todiniIndex * 100 },
    { metric: 'Redundância', value: Math.min(100, metrics.redundancy * 25) },
    { metric: 'Conectividade', value: metrics.connectivity * 100 },
    { metric: 'Dem. Atendida', value: metrics.demandSatisfactionRatio * 100 },
    { metric: 'Autonomia', value: Math.min(100, metrics.storageAutonomy / 48 * 100) },
  ] : [];

  const severityColors: Record<string, string> = {
    low: '#22c55e', medium: '#f59e0b', high: '#f97316', critical: '#ef4444',
  };

  return (
    <SidebarLayout>
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold font-mono flex items-center gap-2">
              <Shield className="w-6 h-6 text-green-500" />
              WNTR — Resiliência de Redes de Água
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Índice de Todini · Análise de Falhas · Vulnerabilidade Sísmica · EPA WNTR
            </p>
          </div>
          <Button onClick={analyze} disabled={running} className="gap-2">
            <Activity className="w-4 h-4" />
            {running ? 'Analisando...' : 'Analisar Resiliência'}
          </Button>
        </div>

        <Tabs defaultValue="overview">
          <TabsList>
            <TabsTrigger value="overview">Visão Geral</TabsTrigger>
            <TabsTrigger value="failures" disabled={!metrics}>Cenários de Falha</TabsTrigger>
            <TabsTrigger value="seismic" disabled={!metrics}>Vulnerabilidade Sísmica</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-4">
            {!metrics && (
              <Card className="border-dashed">
                <CardContent className="flex flex-col items-center justify-center py-12 gap-3">
                  <Shield className="w-12 h-12 text-muted-foreground/30" />
                  <p className="text-muted-foreground text-sm">Clique em "Analisar Resiliência" para executar a análise completa da rede</p>
                </CardContent>
              </Card>
            )}
            {metrics && (
              <>
                {/* KPI cards */}
                <div className="grid grid-cols-5 gap-4">
                  <Card>
                    <CardContent className="pt-4">
                      <div className="font-mono text-2xl font-bold text-blue-500">{(metrics.todiniIndex * 100).toFixed(1)}%</div>
                      <div className="text-xs text-muted-foreground">Índice de Todini</div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-4">
                      <div className="font-mono text-2xl font-bold">{metrics.redundancy.toFixed(2)}</div>
                      <div className="text-xs text-muted-foreground">Redundância Média</div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-4">
                      <div className="font-mono text-2xl font-bold">{(metrics.demandSatisfactionRatio * 100).toFixed(1)}%</div>
                      <div className="text-xs text-muted-foreground">Demanda Atendida</div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-4">
                      <div className="font-mono text-2xl font-bold">{metrics.storageAutonomy.toFixed(1)}h</div>
                      <div className="text-xs text-muted-foreground">Autonomia Reservatório</div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-4">
                      <Badge className={GRADE_COLORS[metrics.classification]}>{metrics.classification}</Badge>
                      <div className="text-xs text-muted-foreground mt-2">Classificação</div>
                    </CardContent>
                  </Card>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {/* Radar */}
                  <Card>
                    <CardHeader><CardTitle className="text-sm font-mono">Perfil de Resiliência</CardTitle></CardHeader>
                    <CardContent>
                      <ResponsiveContainer width="100%" height={220}>
                        <RadarChart data={radarData}>
                          <PolarGrid />
                          <PolarAngleAxis dataKey="metric" tick={{ fontSize: 10 }} />
                          <Radar name="Resiliência" dataKey="value" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.2} />
                        </RadarChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>

                  {/* Critical elements */}
                  <Card>
                    <CardHeader><CardTitle className="text-sm font-mono">Elementos Críticos</CardTitle></CardHeader>
                    <CardContent className="space-y-3">
                      <div>
                        <div className="text-xs font-mono text-muted-foreground mb-1">NÓS SEM REDUNDÂNCIA</div>
                        <div className="flex flex-wrap gap-1">
                          {metrics.criticalNodes.length > 0
                            ? metrics.criticalNodes.map(n => <Badge key={n} variant="destructive" className="text-xs">{n}</Badge>)
                            : <span className="text-xs text-green-600">✓ Todos os nós têm redundância</span>}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs font-mono text-muted-foreground mb-1">TUBULAÇÕES CRÍTICAS</div>
                        <div className="flex flex-wrap gap-1">
                          {metrics.criticalPipes.map(p => <Badge key={p} className="text-xs bg-orange-100 text-orange-700">{p}</Badge>)}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs font-mono text-muted-foreground mb-1">TEMPO MÉDIO DE REPARO</div>
                        <div className="font-mono text-lg font-bold">{metrics.avgRepairTime.toFixed(1)}h</div>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </>
            )}
          </TabsContent>

          <TabsContent value="failures" className="space-y-4">
            <div className="grid grid-cols-1 gap-3">
              {failures.map(f => (
                <Card key={f.affectedElementId} className="border-l-4" style={{ borderLeftColor: severityColors[f.severity] }}>
                  <CardContent className="pt-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="font-mono font-bold text-sm">{f.affectedElementId}</div>
                        <div className="text-xs text-muted-foreground mt-0.5">{f.description}</div>
                      </div>
                      <Badge style={{ background: severityColors[f.severity] + '20', color: severityColors[f.severity], borderColor: severityColors[f.severity] }}>
                        {f.severity}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-4 gap-4 mt-3">
                      <div><div className="text-xs text-muted-foreground">Déficit Demanda</div><div className="font-mono font-bold">{f.demandShortfall.toFixed(1)}%</div></div>
                      <div><div className="text-xs text-muted-foreground">Pop. Afetada</div><div className="font-mono font-bold">{f.populationAffected.toLocaleString()}</div></div>
                      <div><div className="text-xs text-muted-foreground">Duração Est.</div><div className="font-mono font-bold">{f.estimatedDuration.toFixed(0)}h</div></div>
                      <div><div className="text-xs text-muted-foreground">P mín. (m.c.a.)</div><div className="font-mono font-bold">{f.minPressure.toFixed(1)}</div></div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="seismic" className="space-y-4">
            <Card>
              <CardHeader><CardTitle className="text-sm font-mono">Vulnerabilidade Sísmica — PGA = 0.1g</CardTitle></CardHeader>
              <CardContent>
                <table className="w-full text-xs font-mono">
                  <thead>
                    <tr className="border-b text-muted-foreground">
                      <th className="text-left py-2 px-2">Tubulação</th>
                      <th className="text-left py-2 px-2">Material</th>
                      <th className="text-right py-2 px-2">DN (mm)</th>
                      <th className="text-right py-2 px-2">PGA Limite</th>
                      <th className="text-right py-2 px-2">Reparos/km</th>
                      <th className="text-right py-2 px-2">P(Falha)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {DEMO_WNTR_NETWORK.pipes.map(pipe => {
                      const sv = calcSeismicVulnerability(pipe, 0.1);
                      return (
                        <tr key={pipe.id} className="border-b hover:bg-muted/30">
                          <td className="py-2 px-2 font-bold">{pipe.id}</td>
                          <td className="py-2 px-2">{sv.material}</td>
                          <td className="text-right py-2 px-2">{sv.diameter}</td>
                          <td className="text-right py-2 px-2">{sv.pgaThreshold}g</td>
                          <td className="text-right py-2 px-2">{sv.repairRatePerKm.toFixed(4)}</td>
                          <td className="text-right py-2 px-2">
                            <span className={sv.failureProbability > 0.3 ? 'text-red-500' : sv.failureProbability > 0.1 ? 'text-yellow-500' : 'text-green-600'}>
                              {(sv.failureProbability * 100).toFixed(2)}%
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </SidebarLayout>
  );
}
