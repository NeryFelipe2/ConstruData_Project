import { useState } from 'react';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Flame, Play, AlertTriangle, CheckCircle2 } from 'lucide-react';
import {
  simularRedeGas, DEMO_GAS_NETWORK, GAS_PROPERTIES, PRESSURE_LIMITS,
  type GasType, type GasSimulationResult,
} from '@/lib/gasTranSim';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { toast } from 'sonner';

const STATUS_COLORS: Record<string, string> = {
  OK: '#22c55e', HIGH_VELOCITY: '#f59e0b', HIGH_PRESSURE_DROP: '#f97316', REVERSED: '#ef4444',
};

export default function GasTranSimPage() {
  const [gasType, setGasType] = useState<GasType>('natural_gas');
  const [result, setResult] = useState<GasSimulationResult | null>(null);
  const [running, setRunning] = useState(false);

  const simulate = () => {
    setRunning(true);
    setTimeout(() => {
      const net = { ...DEMO_GAS_NETWORK, type: gasType };
      const res = simularRedeGas(net);
      setResult(res);
      if (res.warnings.length > 0) {
        toast.warning(`${res.warnings.length} alertas detectados`, { description: res.warnings[0] });
      } else {
        toast.success('Simulação de rede de gás concluída', {
          description: `Fluxo total: ${res.summary.totalFlow.toFixed(1)} m³/h`,
        });
      }
      setRunning(false);
    }, 400);
  };

  const props = GAS_PROPERTIES[gasType];
  const flowData = result?.pipes.map(p => ({ id: p.pipeId, flow: p.flow.toFixed(1), dp: p.pressureDrop.toFixed(2), vel: p.velocity.toFixed(2), status: p.status })) || [];

  return (
    <SidebarLayout>
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold font-mono flex items-center gap-2">
              <Flame className="w-6 h-6 text-orange-500" />
              GasTranSim — Simulação de Redes de Gás
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Equação de Weymouth · Panhandle B · ABNT NBR 15526 / NBR 13932 · ANP
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Select value={gasType} onValueChange={v => setGasType(v as GasType)}>
              <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="natural_gas">Gás Natural</SelectItem>
                <SelectItem value="LPG">GLP</SelectItem>
                <SelectItem value="biogas">Biogás</SelectItem>
                <SelectItem value="hydrogen">Hidrogênio</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={simulate} disabled={running} className="gap-2">
              <Play className="w-4 h-4" />{running ? 'Simulando...' : 'Simular'}
            </Button>
          </div>
        </div>

        {/* Gas properties banner */}
        <Card className="bg-orange-500/5 border-orange-500/30">
          <CardContent className="pt-3 pb-3">
            <div className="grid grid-cols-5 gap-4 text-sm font-mono">
              <div><span className="text-muted-foreground text-xs">Densidade:</span><div className="font-bold">{props.density} kg/m³</div></div>
              <div><span className="text-muted-foreground text-xs">Densidade Relativa:</span><div className="font-bold">{props.specificGravity}</div></div>
              <div><span className="text-muted-foreground text-xs">PCS:</span><div className="font-bold">{props.pcsMJm3} MJ/m³</div></div>
              <div><span className="text-muted-foreground text-xs">Vel. Máx. (norma):</span><div className="font-bold">{props.maxVelocityMs} m/s</div></div>
              <div><span className="text-muted-foreground text-xs">Viscosidade:</span><div className="font-bold">{props.dynamicViscosity.toExponential(2)} Pa·s</div></div>
            </div>
          </CardContent>
        </Card>

        <Tabs defaultValue="resultados">
          <TabsList>
            <TabsTrigger value="resultados">Resultados</TabsTrigger>
            <TabsTrigger value="rede">Topologia da Rede</TabsTrigger>
          </TabsList>

          <TabsContent value="resultados" className="space-y-4">
            {!result && (
              <Card className="border-dashed">
                <CardContent className="flex flex-col items-center justify-center py-12 gap-3">
                  <Flame className="w-12 h-12 text-muted-foreground/30" />
                  <p className="text-muted-foreground text-sm">Clique em "Simular" para executar o modelo hidráulico de gás</p>
                </CardContent>
              </Card>
            )}
            {result && (
              <>
                <div className="grid grid-cols-4 gap-4">
                  <Card><CardContent className="pt-4"><div className="font-mono text-2xl font-bold text-orange-500">{result.summary.totalFlow.toFixed(1)} m³/h</div><div className="text-xs text-muted-foreground">Fluxo Total (demanda)</div></CardContent></Card>
                  <Card><CardContent className="pt-4"><div className="font-mono text-2xl font-bold">{result.summary.minPressure.toFixed(0)} kPa</div><div className="text-xs text-muted-foreground">Pressão Mínima</div></CardContent></Card>
                  <Card><CardContent className="pt-4"><div className="font-mono text-2xl font-bold text-red-500">{result.summary.maxPressureDrop.toFixed(1)} kPa</div><div className="text-xs text-muted-foreground">Maior ΔP</div></CardContent></Card>
                  <Card><CardContent className="pt-4"><div className="font-mono text-2xl font-bold">{(result.summary.systemEfficiency * 100).toFixed(1)}%</div><div className="text-xs text-muted-foreground">Eficiência do Sistema</div></CardContent></Card>
                </div>

                {result.warnings.length > 0 && (
                  <Card className="border-yellow-500/30 bg-yellow-500/5">
                    <CardContent className="pt-3">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-yellow-500 mt-0.5 flex-shrink-0" />
                        <ul className="space-y-1">{result.warnings.map((w, i) => <li key={i} className="text-xs font-mono">{w}</li>)}</ul>
                      </div>
                    </CardContent>
                  </Card>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <Card>
                    <CardHeader><CardTitle className="text-sm font-mono">Fluxo por Tubulação (m³/h)</CardTitle></CardHeader>
                    <CardContent>
                      <ResponsiveContainer width="100%" height={200}>
                        <BarChart data={flowData}>
                          <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                          <XAxis dataKey="id" tick={{ fontSize: 10 }} />
                          <YAxis tick={{ fontSize: 10 }} />
                          <Tooltip />
                          <Bar dataKey="flow" name="Fluxo (m³/h)" radius={[4, 4, 0, 0]}>
                            {flowData.map((entry, idx) => <Cell key={idx} fill={STATUS_COLORS[entry.status] || '#3b82f6'} />)}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader><CardTitle className="text-sm font-mono">Queda de Pressão por Tubulação (kPa)</CardTitle></CardHeader>
                    <CardContent>
                      <ResponsiveContainer width="100%" height={200}>
                        <BarChart data={flowData}>
                          <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                          <XAxis dataKey="id" tick={{ fontSize: 10 }} />
                          <YAxis tick={{ fontSize: 10 }} />
                          <Tooltip />
                          <Bar dataKey="dp" name="ΔP (kPa)" radius={[4, 4, 0, 0]} fill="#f97316" />
                        </BarChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>
                </div>

                {/* Table */}
                <Card>
                  <CardHeader><CardTitle className="text-sm font-mono">Tabela de Resultados</CardTitle></CardHeader>
                  <CardContent>
                    <table className="w-full text-xs font-mono">
                      <thead>
                        <tr className="border-b text-muted-foreground">
                          <th className="text-left py-2 px-2">ID</th>
                          <th className="text-right py-2 px-2">Fluxo (m³/h)</th>
                          <th className="text-right py-2 px-2">Velocidade (m/s)</th>
                          <th className="text-right py-2 px-2">ΔP (kPa)</th>
                          <th className="text-right py-2 px-2">Re</th>
                          <th className="text-right py-2 px-2">Ma</th>
                          <th className="text-right py-2 px-2">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.pipes.map(p => (
                          <tr key={p.pipeId} className="border-b hover:bg-muted/30">
                            <td className="py-2 px-2 font-bold">{p.pipeId}</td>
                            <td className="text-right py-2 px-2">{p.flow.toFixed(2)}</td>
                            <td className="text-right py-2 px-2">{p.velocity.toFixed(3)}</td>
                            <td className="text-right py-2 px-2">{p.pressureDrop.toFixed(2)}</td>
                            <td className="text-right py-2 px-2">{p.reynoldsNumber.toFixed(0)}</td>
                            <td className="text-right py-2 px-2">{p.machNumber.toExponential(2)}</td>
                            <td className="text-right py-2 px-2">
                              <Badge className="text-xs" style={{ background: STATUS_COLORS[p.status] + '20', color: STATUS_COLORS[p.status], borderColor: STATUS_COLORS[p.status] }}>
                                {p.status}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </CardContent>
                </Card>
              </>
            )}
          </TabsContent>

          <TabsContent value="rede" className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Card>
                <CardHeader><CardTitle className="text-sm font-mono">Nós da Rede</CardTitle></CardHeader>
                <CardContent>
                  <table className="w-full text-xs font-mono">
                    <thead><tr className="border-b text-muted-foreground"><th className="text-left py-1 px-2">ID</th><th className="text-left py-1 px-2">Tipo</th><th className="text-right py-1 px-2">Pressão (kPa)</th><th className="text-right py-1 px-2">Demanda (m³/h)</th></tr></thead>
                    <tbody>
                      {DEMO_GAS_NETWORK.nodes.map(n => (
                        <tr key={n.id} className="border-b hover:bg-muted/30">
                          <td className="py-2 px-2 font-bold">{n.id}</td>
                          <td className="py-2 px-2"><Badge variant="outline" className="text-xs">{n.type}</Badge></td>
                          <td className="text-right py-2 px-2">{n.pressure}</td>
                          <td className="text-right py-2 px-2">{n.demand || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle className="text-sm font-mono">Tubulações</CardTitle></CardHeader>
                <CardContent>
                  <table className="w-full text-xs font-mono">
                    <thead><tr className="border-b text-muted-foreground"><th className="text-left py-1 px-2">ID</th><th className="text-right py-1 px-2">L (m)</th><th className="text-right py-1 px-2">DN (mm)</th><th className="text-left py-1 px-2">Nível</th></tr></thead>
                    <tbody>
                      {DEMO_GAS_NETWORK.pipes.map(p => (
                        <tr key={p.id} className="border-b hover:bg-muted/30">
                          <td className="py-2 px-2 font-bold">{p.id}</td>
                          <td className="text-right py-2 px-2">{p.length}</td>
                          <td className="text-right py-2 px-2">{p.diameter}</td>
                          <td className="py-2 px-2"><Badge variant="outline" className="text-xs">{p.pressureLevel}</Badge></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </SidebarLayout>
  );
}
