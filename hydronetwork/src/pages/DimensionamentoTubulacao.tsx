import { useState, useMemo } from 'react';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Wrench, Play, ChevronRight, AlertTriangle } from 'lucide-react';
import {
  dimensionarTubulacao,
  selecionarBomba,
  calcularPerdaLocalizada,
  PIPE_CATALOG,
  FITTING_K_VALUES,
  type PipeSizingResult,
  type PumpSelection,
} from '@/lib/engines/pypeflowCalcs';
import { toast } from 'sonner';

export default function DimensionamentoTubulacao() {
  // Pipe sizing
  const [pipeInputs, setPipeInputs] = useState({
    vazao: 25, comprimento: 500, material: 'PVC', velMin: 0.6, velMax: 3.0, hfMax: 8,
  });
  const [pipeResult, setPipeResult] = useState<PipeSizingResult | null>(null);

  // Pump selection
  const [pumpInputs, setPumpInputs] = useState({
    vazao: 30, alturaManometrica: 25, elevacaoSuccao: 3, perdaSistema: 5,
  });
  const [pumpResult, setPumpResult] = useState<PumpSelection | null>(null);

  // Localized losses
  const [fittings, setFittings] = useState([
    { type: 'Cotovelo 90°', quantity: 4 },
    { type: 'Tê passagem direta', quantity: 2 },
    { type: 'Válvula gaveta aberta', quantity: 2 },
    { type: 'Entrada normal', quantity: 1 },
    { type: 'Saída de tubulação', quantity: 1 },
  ]);
  const [velocity, setVelocity] = useState(1.5);

  const runPipeSizing = () => {
    const res = dimensionarTubulacao(
      pipeInputs.vazao, pipeInputs.comprimento, pipeInputs.material,
      pipeInputs.velMin, pipeInputs.velMax, pipeInputs.hfMax,
    );
    setPipeResult(res);
    toast.success(`DN ${res.recommendedDN}mm (${res.material})`, {
      description: `V=${res.velocity} m/s · hf=${res.headLoss} m/km · Re=${res.reynoldsNumber}`,
    });
  };

  const runPumpSelection = () => {
    const res = selecionarBomba(pumpInputs.vazao, pumpInputs.alturaManometrica, pumpInputs.elevacaoSuccao, pumpInputs.perdaSistema);
    setPumpResult(res);
    toast.success(`Bomba: ${res.model}`, {
      description: `P=${res.power} kW · η=${res.efficiency}% · NPSH: ${res.npshAvailable} m`,
    });
  };

  const localizedLoss = useMemo(() => {
    return calcularPerdaLocalizada(velocity, fittings);
  }, [velocity, fittings]);

  const materials = [...new Set(PIPE_CATALOG.map(p => p.material))];

  const statusColors: Record<string, string> = {
    adequado: 'bg-green-500/15 text-green-700',
    vel_baixa: 'bg-yellow-500/15 text-yellow-700',
    vel_alta: 'bg-destructive/15 text-destructive',
    hf_alta: 'bg-orange-500/15 text-orange-700',
  };

  return (
    <SidebarLayout>
      <div className="p-6 space-y-6 max-w-7xl mx-auto">
        <div>
          <h1 className="text-2xl font-mono font-bold tracking-tight text-foreground flex items-center gap-2">
            <Wrench className="w-6 h-6 text-primary" />
            pypeflow — Dimensionamento de Tubulações
          </h1>
          <p className="text-sm text-muted-foreground mt-1 font-mono">
            Sizing · Perdas Localizadas · Seleção de Bombas · Catálogo de Materiais
          </p>
        </div>

        <Tabs defaultValue="sizing" className="space-y-4">
          <TabsList className="font-mono text-xs">
            <TabsTrigger value="sizing">Dimensionamento</TabsTrigger>
            <TabsTrigger value="fittings">Perdas Localizadas</TabsTrigger>
            <TabsTrigger value="pump">Seleção de Bomba</TabsTrigger>
          </TabsList>

          {/* PIPE SIZING */}
          <TabsContent value="sizing" className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="pb-3"><CardTitle className="font-mono text-sm">Parâmetros</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="font-mono text-xs text-muted-foreground">Vazão (L/s)</Label>
                      <Input type="number" className="h-8 text-xs font-mono" value={pipeInputs.vazao}
                        onChange={e => setPipeInputs(p => ({ ...p, vazao: parseFloat(e.target.value) || 0 }))} />
                    </div>
                    <div className="space-y-1">
                      <Label className="font-mono text-xs text-muted-foreground">Comprimento (m)</Label>
                      <Input type="number" className="h-8 text-xs font-mono" value={pipeInputs.comprimento}
                        onChange={e => setPipeInputs(p => ({ ...p, comprimento: parseFloat(e.target.value) || 0 }))} />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="font-mono text-xs text-muted-foreground">Material</Label>
                    <Select value={pipeInputs.material} onValueChange={v => setPipeInputs(p => ({ ...p, material: v }))}>
                      <SelectTrigger className="h-8 text-xs font-mono"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {materials.map(m => <SelectItem key={m} value={m} className="text-xs font-mono">{m}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button onClick={runPipeSizing} className="w-full font-mono text-xs">Dimensionar</Button>
                </CardContent>
              </Card>

              {pipeResult && (
                <Card>
                  <CardHeader className="pb-3"><CardTitle className="font-mono text-sm">Resultado</CardTitle></CardHeader>
                  <CardContent className="space-y-3">
                    <div className="text-center py-2">
                      <div className="font-mono text-3xl font-bold text-primary">DN {pipeResult.recommendedDN}</div>
                      <div className="font-mono text-xs text-muted-foreground">{pipeResult.material} · DI {pipeResult.internalDiameter} mm</div>
                      <Badge className={`mt-1 text-[10px] ${statusColors[pipeResult.status]}`}>{pipeResult.status}</Badge>
                    </div>
                    <Separator />
                    <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                      {[
                        ['Velocidade', `${pipeResult.velocity} m/s`],
                        ['Perda/km', `${pipeResult.headLoss} m/km`],
                        ['Perda Total', `${pipeResult.totalHeadLoss} m`],
                        ['Reynolds', pipeResult.reynoldsNumber.toLocaleString()],
                        ['Fator Atrito', pipeResult.frictionFactor.toFixed(4)],
                      ].map(([k, v]) => (
                        <div key={k} className="flex justify-between py-1 border-b border-border/30">
                          <span className="text-muted-foreground">{k}</span>
                          <span className="font-bold">{v}</span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Alternatives table */}
            {pipeResult && (
              <Card>
                <CardHeader className="pb-3"><CardTitle className="font-mono text-sm">Diâmetros Alternativos</CardTitle></CardHeader>
                <CardContent>
                  <div className="overflow-auto rounded border border-border">
                    <table className="w-full text-xs font-mono">
                      <thead className="bg-muted/50">
                        <tr>
                          {['DN (mm)', 'Velocidade (m/s)', 'Perda (m/km)', 'Custo (R$/m)', 'Status'].map(h => (
                            <th key={h} className="px-3 py-2 text-left text-muted-foreground uppercase tracking-wider text-[10px]">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {pipeResult.alternatives.map(alt => (
                          <tr key={alt.dn} className={`border-t border-border hover:bg-muted/30 ${alt.dn === pipeResult.recommendedDN ? 'bg-primary/5' : ''}`}>
                            <td className="px-3 py-1.5 font-bold">{alt.dn}{alt.dn === pipeResult.recommendedDN ? ' ✓' : ''}</td>
                            <td className="px-3 py-1.5">{alt.velocity}</td>
                            <td className="px-3 py-1.5">{alt.headLoss}</td>
                            <td className="px-3 py-1.5">R$ {alt.cost.toFixed(2)}</td>
                            <td className="px-3 py-1.5"><Badge className={`text-[10px] ${statusColors[alt.status] ?? ''}`}>{alt.status}</Badge></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* LOCALIZED LOSSES */}
          <TabsContent value="fittings" className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="pb-3"><CardTitle className="font-mono text-sm">Peças e Singularidades</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <div className="space-y-1">
                    <Label className="font-mono text-xs text-muted-foreground">Velocidade do Escoamento (m/s)</Label>
                    <Input type="number" step="0.1" className="h-8 text-xs font-mono" value={velocity}
                      onChange={e => setVelocity(parseFloat(e.target.value) || 0)} />
                  </div>
                  <Separator />
                  {fittings.map((f, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <Select value={f.type} onValueChange={v => setFittings(prev => prev.map((ff, idx) => idx === i ? { ...ff, type: v } : ff))}>
                        <SelectTrigger className="h-7 text-xs font-mono flex-1"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {Object.keys(FITTING_K_VALUES).map(k => (
                            <SelectItem key={k} value={k} className="text-xs font-mono">{k} (K={FITTING_K_VALUES[k]})</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Input type="number" min={1} className="h-7 w-16 text-xs font-mono" value={f.quantity}
                        onChange={e => setFittings(prev => prev.map((ff, idx) => idx === i ? { ...ff, quantity: parseInt(e.target.value) || 1 } : ff))} />
                    </div>
                  ))}
                  <Button variant="outline" size="sm" className="font-mono text-xs"
                    onClick={() => setFittings(p => [...p, { type: 'Cotovelo 90°', quantity: 1 }])}>
                    + Adicionar Peça
                  </Button>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3"><CardTitle className="font-mono text-sm">Resultado — Perdas Localizadas</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <div className="text-center py-3">
                    <div className="font-mono text-3xl font-bold text-primary">{localizedLoss.headLoss.toFixed(3)} m</div>
                    <div className="font-mono text-xs text-muted-foreground">Perda de carga localizada total</div>
                    <div className="font-mono text-sm text-foreground mt-1">ΣK = {localizedLoss.totalK}</div>
                  </div>
                  <Separator />
                  <div className="space-y-1 font-mono text-xs">
                    {localizedLoss.details.map((d, i) => (
                      <div key={i} className="flex justify-between py-1 border-b border-border/30">
                        <span className="text-muted-foreground">{d.type}</span>
                        <span>K={d.k.toFixed(2)} · hf={d.loss.toFixed(4)}m</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* PUMP SELECTION */}
          <TabsContent value="pump" className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="pb-3"><CardTitle className="font-mono text-sm">Parâmetros da Bomba</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  {[
                    { key: 'vazao', label: 'Vazão (L/s)', val: pumpInputs.vazao },
                    { key: 'alturaManometrica', label: 'Altura Manométrica (m)', val: pumpInputs.alturaManometrica },
                    { key: 'elevacaoSuccao', label: 'Elevação de Sucção (m)', val: pumpInputs.elevacaoSuccao },
                    { key: 'perdaSistema', label: 'Perda do Sistema (m)', val: pumpInputs.perdaSistema },
                  ].map(item => (
                    <div key={item.key} className="space-y-1">
                      <Label className="font-mono text-xs text-muted-foreground">{item.label}</Label>
                      <Input type="number" className="h-8 text-xs font-mono" value={item.val}
                        onChange={e => setPumpInputs(p => ({ ...p, [item.key]: parseFloat(e.target.value) || 0 }))} />
                    </div>
                  ))}
                  <Button onClick={runPumpSelection} className="w-full font-mono text-xs">Selecionar Bomba</Button>
                </CardContent>
              </Card>

              {pumpResult && (
                <Card>
                  <CardHeader className="pb-3"><CardTitle className="font-mono text-sm">Resultado — Seleção</CardTitle></CardHeader>
                  <CardContent className="space-y-3">
                    <div className="text-center py-2">
                      <div className="font-mono text-lg font-bold text-primary">{pumpResult.model}</div>
                      {pumpResult.cavitationRisk && (
                        <div className="flex items-center justify-center gap-1 text-xs font-mono text-destructive mt-1">
                          <AlertTriangle className="w-3 h-3" /> Risco de cavitação!
                        </div>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                      {[
                        ['Potência', `${pumpResult.power} kW`],
                        ['Rendimento', `${pumpResult.efficiency}%`],
                        ['NPSH Disponível', `${pumpResult.npshAvailable} m`],
                        ['NPSH Requerido', `${pumpResult.npshRequired} m`],
                        ['Vazão', `${pumpResult.flow} L/s`],
                        ['AMT', `${pumpResult.head} m`],
                      ].map(([k, v]) => (
                        <div key={k} className="flex justify-between py-1 border-b border-border/30">
                          <span className="text-muted-foreground">{k}</span>
                          <span className="font-bold">{v}</span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </SidebarLayout>
  );
}
