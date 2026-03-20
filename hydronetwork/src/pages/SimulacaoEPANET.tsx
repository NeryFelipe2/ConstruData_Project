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
import { AlertTriangle, Play, Download, Plus, Trash2, Waves, GitBranch, CheckCircle2, XCircle } from 'lucide-react';
import {
  simularRede,
  exportarINP,
  DEFAULT_NETWORK,
  calcularPerdaCarga,
  type EPANETNode,
  type EPANETPipe,
  type EPANETNetwork,
  type SimulationResult,
  type HydraulicFormula,
} from '@/lib/engines/epanetSimulation';
import { toast } from 'sonner';

const FORMULA_LABELS: Record<HydraulicFormula, string> = {
  'hazen-williams': 'Hazen-Williams (C)',
  'darcy-weisbach': 'Darcy-Weisbach (ε mm)',
  'manning': 'Manning (n)',
};

const DEFAULT_ROUGHNESS: Record<HydraulicFormula, number> = {
  'hazen-williams': 130,
  'darcy-weisbach': 0.01,
  'manning': 0.013,
};

export default function SimulacaoEPANET() {
  const [network, setNetwork] = useState<EPANETNetwork>({ ...DEFAULT_NETWORK });
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [formula, setFormula] = useState<HydraulicFormula>('hazen-williams');
  const [running, setRunning] = useState(false);

  const simulate = useCallback(() => {
    setRunning(true);
    setTimeout(() => {
      try {
        const net: EPANETNetwork = {
          ...network,
          formula,
          pipes: network.pipes.map(p => ({ ...p, formula })),
        };
        const res = simularRede(net);
        setResult(res);
        if (res.converged) {
          toast.success(`Simulação convergida em ${res.iterations} iterações`, {
            description: `Pressão mínima: ${(res.summary.minPressure ?? 0).toFixed(1)} m.c.a. | Demanda total: ${(res.summary.totalDemand ?? 0).toFixed(2)} L/s`,
          });
        } else {
          toast.warning('Simulação não convergiu', { description: 'Verifique a topologia da rede e as condições de contorno.' });
        }
      } catch (err) {
        toast.error('Erro na simulação', { description: String(err) });
      }
      setRunning(false);
    }, 50);
  }, [network, formula]);

  const downloadINP = () => {
    const inp = exportarINP(network, result ?? undefined);
    const blob = new Blob([inp], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'rede_epanet.inp';
    a.click();
    toast.success('Arquivo .INP exportado com sucesso');
  };

  const addNode = () => {
    const id = `J${network.nodes.length + 1}`;
    setNetwork(n => ({
      ...n,
      nodes: [...n.nodes, { id, type: 'junction', elevation: 10, demand: 2, x: Math.random() * 500, y: Math.random() * 500 }],
    }));
  };

  const removeNode = (id: string) => {
    setNetwork(n => ({
      ...n,
      nodes: n.nodes.filter(nd => nd.id !== id),
      pipes: n.pipes.filter(p => p.nodeFrom !== id && p.nodeTo !== id),
    }));
  };

  const updateNode = (id: string, field: keyof EPANETNode, value: string | number) => {
    setNetwork(n => ({
      ...n,
      nodes: n.nodes.map(nd => nd.id === id ? { ...nd, [field]: value } : nd),
    }));
  };

  const addPipe = () => {
    const id = `P${network.pipes.length + 1}`;
    const nodes = network.nodes;
    setNetwork(n => ({
      ...n,
      pipes: [...n.pipes, {
        id, nodeFrom: nodes[0]?.id ?? 'J1', nodeTo: nodes[1]?.id ?? 'J2',
        length: 100, diameter: 150, roughness: DEFAULT_ROUGHNESS[formula], formula,
      }],
    }));
  };

  const removePipe = (id: string) => {
    setNetwork(n => ({ ...n, pipes: n.pipes.filter(p => p.id !== id) }));
  };

  const updatePipe = (id: string, field: keyof EPANETPipe, value: string | number) => {
    setNetwork(n => ({
      ...n,
      pipes: n.pipes.map(p => p.id === id ? { ...p, [field]: value } : p),
    }));
  };

  const resetNetwork = () => {
    setNetwork({ ...DEFAULT_NETWORK });
    setResult(null);
  };

  const getResultNode = (id: string) => result?.nodes.find(n => n.id === id);
  const getResultPipe = (id: string) => result?.pipes.find(p => p.id === id);

  const statusColor: Record<string, string> = {
    OK: 'bg-green-500/15 text-green-700 border-green-500/30',
    CRITICAL: 'bg-destructive/15 text-destructive border-destructive/30',
    DRY: 'bg-muted text-muted-foreground border-border',
    REVERSED: 'bg-yellow-500/15 text-yellow-700 border-yellow-500/30',
  };

  return (
    <SidebarLayout>
      <div className="p-6 space-y-6 max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-mono font-bold tracking-tight text-foreground flex items-center gap-2">
              <Waves className="w-6 h-6 text-primary" />
              QWater / QEsg — Simulação EPANET
            </h1>
            <p className="text-sm text-muted-foreground mt-1 font-mono">
              Método do Gradiente · Hazen-Williams · Darcy-Weisbach · Manning
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={resetNetwork} className="font-mono text-xs">
              Resetar
            </Button>
            <Button variant="outline" size="sm" onClick={downloadINP} className="font-mono text-xs gap-1" disabled={!result}>
              <Download className="w-3 h-3" /> .INP
            </Button>
            <Button size="sm" onClick={simulate} disabled={running} className="font-mono text-xs gap-1">
              <Play className="w-3 h-3" />
              {running ? 'Simulando...' : 'Simular'}
            </Button>
          </div>
        </div>

        {/* Formula selector */}
        <Card>
          <CardContent className="pt-4 pb-3">
            <div className="flex items-center gap-6 flex-wrap">
              <div className="flex items-center gap-3">
                <Label className="font-mono text-xs text-muted-foreground whitespace-nowrap">Fórmula Hidráulica:</Label>
                <Select value={formula} onValueChange={(v) => setFormula(v as HydraulicFormula)}>
                  <SelectTrigger className="w-56 font-mono text-xs h-8">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(FORMULA_LABELS).map(([k, v]) => (
                      <SelectItem key={k} value={k} className="font-mono text-xs">{v}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {result && (
                <div className="flex items-center gap-2 ml-auto">
                  {result.converged ? (
                    <div className="flex items-center gap-1 text-green-600 text-xs font-mono">
                      <CheckCircle2 className="w-4 h-4" />
                      Convergiu em {result.iterations} iter · Resíduo: {result.maxResidual.toExponential(2)}
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 text-destructive text-xs font-mono">
                      <XCircle className="w-4 h-4" /> Não convergiu
                    </div>
                  )}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Result summary */}
        {result && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {[
              { label: 'Demanda Total', value: `${(result.summary.totalDemand ?? 0).toFixed(2)} L/s` },
              { label: 'Pressão Mín.', value: `${(result.summary.minPressure ?? 0).toFixed(1)} m.c.a.`, warn: result.summary.minPressure < 10 },
              { label: 'Pressão Máx.', value: `${(result.summary.maxPressure ?? 0).toFixed(1)} m.c.a.` },
              { label: 'Vel. Máxima', value: `${(result.summary.maxVelocity ?? 0).toFixed(2)} m/s`, warn: result.summary.maxVelocity > 3 },
              { label: 'Nó Crítico', value: result.summary.criticalNode },
            ].map(item => (
              <Card key={item.label} className={item.warn ? 'border-destructive/50' : ''}>
                <CardContent className="pt-3 pb-3 text-center">
                  <div className={`text-lg font-mono font-bold ${item.warn ? 'text-destructive' : 'text-foreground'}`}>{item.value}</div>
                  <div className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">{item.label}</div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Warnings */}
        {result?.warnings.length ? (
          <div className="space-y-1">
            {result.warnings.map((w, i) => (
              <div key={i} className="flex items-center gap-2 text-xs font-mono text-yellow-700 bg-yellow-50 border border-yellow-200 rounded px-3 py-1.5">
                <AlertTriangle className="w-3 h-3 shrink-0" />{w}
              </div>
            ))}
          </div>
        ) : null}

        <Tabs defaultValue="nodes" className="space-y-4">
          <TabsList className="font-mono text-xs">
            <TabsTrigger value="nodes">Nós ({network.nodes.length})</TabsTrigger>
            <TabsTrigger value="pipes">Tubulações ({network.pipes.length})</TabsTrigger>
            {result && <TabsTrigger value="results">Resultados</TabsTrigger>}
          </TabsList>

          {/* NODES tab */}
          <TabsContent value="nodes" className="space-y-3">
            <div className="flex justify-end">
              <Button size="sm" variant="outline" onClick={addNode} className="font-mono text-xs gap-1">
                <Plus className="w-3 h-3" /> Adicionar Nó
              </Button>
            </div>
            <div className="overflow-auto rounded border border-border">
              <table className="w-full text-xs font-mono">
                <thead className="bg-muted/50">
                  <tr>
                    {['ID', 'Tipo', 'Cota (m)', 'Demanda (L/s)', 'Carga (m)', 'Pressão (m.c.a.)', ''].map(h => (
                      <th key={h} className="px-3 py-2 text-left font-medium text-muted-foreground uppercase tracking-wider text-[10px]">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {network.nodes.map(nd => {
                    const res = getResultNode(nd.id);
                    return (
                      <tr key={nd.id} className="border-t border-border hover:bg-muted/30 transition-colors">
                        <td className="px-3 py-1.5 font-bold">{nd.id}</td>
                        <td className="px-3 py-1.5">
                          <Select value={nd.type} onValueChange={v => updateNode(nd.id, 'type', v as any)}>
                            <SelectTrigger className="h-7 w-32 text-xs"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="junction" className="text-xs">Junction</SelectItem>
                              <SelectItem value="reservoir" className="text-xs">Reservatório</SelectItem>
                              <SelectItem value="tank" className="text-xs">Tanque</SelectItem>
                            </SelectContent>
                          </Select>
                        </td>
                        <td className="px-3 py-1.5">
                          <Input type="number" className="h-7 w-24 text-xs" value={nd.elevation}
                            onChange={e => updateNode(nd.id, 'elevation', parseFloat(e.target.value) || 0)} />
                        </td>
                        <td className="px-3 py-1.5">
                          {nd.type === 'junction' ? (
                            <Input type="number" className="h-7 w-24 text-xs" value={nd.demand ?? 0}
                              onChange={e => updateNode(nd.id, 'demand', parseFloat(e.target.value) || 0)} />
                          ) : nd.type === 'reservoir' ? (
                            <Input type="number" className="h-7 w-24 text-xs" placeholder="Carga" value={nd.head ?? nd.elevation}
                              onChange={e => updateNode(nd.id, 'head', parseFloat(e.target.value) || 0)} />
                          ) : '—'}
                        </td>
                        <td className="px-3 py-1.5 text-muted-foreground">
                          {res ? (res.headCalc ?? 0).toFixed(2) ?? '—' : '—'}
                        </td>
                        <td className="px-3 py-1.5">
                          {res ? (
                            <span className={`font-bold ${(res.pressure ?? 0) < 10 ? 'text-destructive' : 'text-green-700'}`}>
                              {(res.pressure ?? 0).toFixed(1)} m
                            </span>
                          ) : '—'}
                        </td>
                        <td className="px-3 py-1.5">
                          <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => removeNode(nd.id)}>
                            <Trash2 className="w-3 h-3 text-muted-foreground" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </TabsContent>

          {/* PIPES tab */}
          <TabsContent value="pipes" className="space-y-3">
            <div className="flex justify-end">
              <Button size="sm" variant="outline" onClick={addPipe} className="font-mono text-xs gap-1">
                <Plus className="w-3 h-3" /> Adicionar Trecho
              </Button>
            </div>
            <div className="overflow-auto rounded border border-border">
              <table className="w-full text-xs font-mono">
                <thead className="bg-muted/50">
                  <tr>
                    {['ID', 'De', 'Para', 'L (m)', 'DN (mm)', FORMULA_LABELS[formula].split(' ')[0], 'Q (L/s)', 'V (m/s)', 'hf (m)', 'Status', ''].map(h => (
                      <th key={h} className="px-3 py-2 text-left font-medium text-muted-foreground uppercase tracking-wider text-[10px]">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {network.pipes.map(pipe => {
                    const res = getResultPipe(pipe.id);
                    const nodeIds = network.nodes.map(n => n.id);
                    return (
                      <tr key={pipe.id} className="border-t border-border hover:bg-muted/30 transition-colors">
                        <td className="px-3 py-1.5 font-bold">{pipe.id}</td>
                        <td className="px-3 py-1.5">
                          <Select value={pipe.nodeFrom} onValueChange={v => updatePipe(pipe.id, 'nodeFrom', v)}>
                            <SelectTrigger className="h-7 w-20 text-xs"><SelectValue /></SelectTrigger>
                            <SelectContent>{nodeIds.map(id => <SelectItem key={id} value={id} className="text-xs">{id}</SelectItem>)}</SelectContent>
                          </Select>
                        </td>
                        <td className="px-3 py-1.5">
                          <Select value={pipe.nodeTo} onValueChange={v => updatePipe(pipe.id, 'nodeTo', v)}>
                            <SelectTrigger className="h-7 w-20 text-xs"><SelectValue /></SelectTrigger>
                            <SelectContent>{nodeIds.map(id => <SelectItem key={id} value={id} className="text-xs">{id}</SelectItem>)}</SelectContent>
                          </Select>
                        </td>
                        <td className="px-3 py-1.5">
                          <Input type="number" className="h-7 w-20 text-xs" value={pipe.length}
                            onChange={e => updatePipe(pipe.id, 'length', parseFloat(e.target.value) || 0)} />
                        </td>
                        <td className="px-3 py-1.5">
                          <Input type="number" className="h-7 w-20 text-xs" value={pipe.diameter}
                            onChange={e => updatePipe(pipe.id, 'diameter', parseFloat(e.target.value) || 0)} />
                        </td>
                        <td className="px-3 py-1.5">
                          <Input type="number" className="h-7 w-20 text-xs" value={pipe.roughness}
                            onChange={e => updatePipe(pipe.id, 'roughness', parseFloat(e.target.value) || 0)} />
                        </td>
                        <td className="px-3 py-1.5 text-muted-foreground">{res ? (res.flow ?? 0).toFixed(3) ?? '—' : '—'}</td>
                        <td className="px-3 py-1.5 text-muted-foreground">{res ? (res.velocity ?? 0).toFixed(3) ?? '—' : '—'}</td>
                        <td className="px-3 py-1.5 text-muted-foreground">{res ? (res.headLoss ?? 0).toFixed(3) ?? '—' : '—'}</td>
                        <td className="px-3 py-1.5">
                          {res?.status && (
                            <span className={`inline-flex px-2 py-0.5 rounded-sm border text-[10px] font-mono ${statusColor[res.status] ?? ''}`}>
                              {res.status}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-1.5">
                          <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => removePipe(pipe.id)}>
                            <Trash2 className="w-3 h-3 text-muted-foreground" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </TabsContent>

          {/* RESULTS tab */}
          {result && (
            <TabsContent value="results" className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="font-mono text-sm">Pressões nos Nós</CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <div className="space-y-1">
                      {result.nodes.filter(n => n.type === 'junction').map(n => (
                        <div key={n.id} className="flex items-center justify-between py-1 border-b border-border/50 last:border-0">
                          <span className="font-mono text-xs font-bold">{n.id}</span>
                          <div className="flex items-center gap-3 font-mono text-xs">
                            <span className="text-muted-foreground">Carga: {(n.headCalc ?? 0).toFixed(2)} m</span>
                            <span className={`font-bold ${(n.pressure ?? 0) < 10 ? 'text-destructive' : 'text-green-700'}`}>
                              {(n.pressure ?? 0).toFixed(2)} m.c.a.
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="font-mono text-sm">Fluxo nas Tubulações</CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <div className="space-y-1">
                      {result.pipes.map(p => (
                        <div key={p.id} className="flex items-center justify-between py-1 border-b border-border/50 last:border-0">
                          <span className="font-mono text-xs font-bold">{p.id}</span>
                          <div className="flex items-center gap-3 font-mono text-xs">
                            <span className="text-muted-foreground">{(p.flow ?? 0).toFixed(3)} L/s</span>
                            <span className="text-muted-foreground">{(p.velocity ?? 0).toFixed(3)} m/s</span>
                            <span className={`inline-flex px-1.5 py-0.5 rounded-sm border text-[10px] ${statusColor[p.status ?? 'OK'] ?? ''}`}>
                              {p.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>
          )}
        </Tabs>

        {/* Formula reference */}
        <Card className="bg-muted/30">
          <CardContent className="pt-4 pb-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono text-xs">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Hazen-Williams</div>
                <div className="text-foreground/80">hf = 10.67 × L × Q¹·⁸⁵² / (C¹·⁸⁵² × D⁴·⁸⁷)</div>
                <div className="text-muted-foreground mt-1">C = 130 (PVC novo), 110 (CA), 100 (FC)</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Darcy-Weisbach</div>
                <div className="text-foreground/80">hf = f × (L/D) × v²/(2g)</div>
                <div className="text-muted-foreground mt-1">Colebrook-White para f · ε = 0.01mm (PVC)</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Manning</div>
                <div className="text-foreground/80">hf = [v × n / R^(2/3)]² × L</div>
                <div className="text-muted-foreground mt-1">n = 0.013 (PVC) | 0.015 (CAU) | 0.010 (PEAD)</div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </SidebarLayout>
  );
}
