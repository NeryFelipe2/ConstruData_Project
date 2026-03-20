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
import { Wrench, Play, AlertTriangle, Server, Download, Loader2, Network } from 'lucide-react';
import {
  dimensionarTubulacao,
  selecionarBomba,
  calcularPerdaLocalizada,
  PIPE_CATALOG,
  FITTING_K_VALUES,
  type PipeSizingResult,
  type PumpSelection,
} from '@/lib/engines/pypeflowCalcs';
import { gerarINP, simularEPANET, type EpanetResult, type LinkResult } from '@/lib/engines/epanetSimulation';
import { useProjectStore } from '@/store/useProjectStore';
import { toast } from 'sonner';

const API_URL = import.meta.env.VITE_API_URL || '';

export default function DimensionamentoTubulacao() {
  // Pipe sizing
  const [pipeInputs, setPipeInputs] = useState({
    vazao: 25, comprimento: 500, material: 'PVC', velMin: 0.6, velMax: 3.0, hfMax: 8,
  });
  const [pipeResult, setPipeResult] = useState<PipeSizingResult | null>(null);
  const [serverResult, setServerResult] = useState<any>(null);
  const [serverLoading, setServerLoading] = useState(false);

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

  // Network tab
  const { trechosCalculados } = useProjectStore();
  const [networkResults, setNetworkResults] = useState<any[]>([]);

  // EPANET tab
  const [epanetNodes, setEpanetNodes] = useState<EpanetResult[]>([]);
  const [epanetLinks, setEpanetLinks] = useState<LinkResult[]>([]);
  const [epanetLoading, setEpanetLoading] = useState(false);

  const runPipeSizing = () => {
    const res = dimensionarTubulacao(
      pipeInputs.vazao, pipeInputs.comprimento, pipeInputs.material,
      pipeInputs.velMin, pipeInputs.velMax, pipeInputs.hfMax,
    );
    setPipeResult(res);
    setServerResult(null);
    toast.success(`DN ${res.recommendedDN}mm (${res.material})`, {
      description: `V=${res.velocity} m/s · hf=${res.headLoss} m/km · Re=${res.reynoldsNumber}`,
    });
  };

  const runServerVerification = async () => {
    if (!API_URL) { toast.error('API URL nao configurada (VITE_API_URL)'); return; }
    setServerLoading(true);
    try {
      const resp = await fetch(`${API_URL}/api/qwater/dimension`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trechos: [{
            id: 'T1',
            comprimento: pipeInputs.comprimento,
            cota_montante: 100,
            cota_jusante: 98,
            vazao_lps: pipeInputs.vazao,
            material: pipeInputs.material,
          }],
          formula: 'hazen-williams',
          coeficiente_hw: 140,
          vel_min: pipeInputs.velMin,
          vel_max: pipeInputs.velMax,
          pressao_min: 10,
          pressao_max: 50,
          diametro_minimo_mm: 50,
        }),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      setServerResult(data);
      toast.success('Verificacao do servidor concluida', {
        description: `${data.resultados?.length ?? 0} segmentos processados`,
      });
    } catch (err: any) {
      toast.error('Servidor indisponivel', { description: err.message || 'Verifique se o backend esta online' });
    } finally {
      setServerLoading(false);
    }
  };

  const runPumpSelection = () => {
    const res = selecionarBomba(pumpInputs.vazao, pumpInputs.alturaManometrica, pumpInputs.elevacaoSuccao, pumpInputs.perdaSistema);
    setPumpResult(res);
    toast.success(`Bomba: ${res.model}`, {
      description: `P=${res.power} kW · n=${res.efficiency}% · NPSH: ${res.npshAvailable} m`,
    });
  };

  const localizedLoss = useMemo(() => {
    return calcularPerdaLocalizada(velocity, fittings);
  }, [velocity, fittings]);

  // ── Network dimensioning ──
  const runNetworkDimension = () => {
    if (trechosCalculados.length === 0) {
      toast.error('Importe dados primeiro');
      return;
    }
    const results = trechosCalculados.map(t => {
      const Q_m3s = (t.vazaoPlena_ls || 1) / 1000;
      const D_m = (t.dn_mm || 100) / 1000;
      const V = Q_m3s / (Math.PI * (D_m / 2) ** 2);
      const C = 140;
      const hf = 10.643 * Math.pow(Math.abs(Q_m3s) || 0.001, 1.852) / (Math.pow(C, 1.852) * Math.pow(D_m, 4.87)) * (t.extensao || 1);
      const atende = V >= 0.6 && V <= 3.0 && hf < 8;
      return {
        id: t.id || `${t.montante}-${t.jusante}`,
        dn: t.dn_mm || 100,
        velocity: +(V ?? 0).toFixed(3),
        headLoss: +(hf ?? 0).toFixed(3),
        pressure: '-',
        atende,
      };
    });
    setNetworkResults(results);
    const ok = results.filter(r => r.atende).length;
    toast.success(`Rede dimensionada: ${ok}/${results.length} atendem criterios`);
  };

  // ── EPANET simulation ──
  const runEpanetSimulation = async () => {
    if (trechosCalculados.length === 0) {
      toast.error('Importe dados primeiro');
      return;
    }
    setEpanetLoading(true);
    try {
      const trechosRede = trechosCalculados.map(t => ({
        montante: t.montante,
        jusante: t.jusante,
        extensao: t.extensao,
        dn: (t.dn_mm || 100) / 1000,
        material: 'PVC',
        cotaTerrenoMontante: t.cotaTerrenoMontante || 100,
        cotaTerrenoJusante: t.cotaTerrenoJusante || 98,
        cotaFundoMontante: t.cotaFundoMontante || 95,
        cotaFundoJusante: t.cotaFundoJusante || 93,
        profundidade: t.profMedia || 2,
        declividade: t.declividade || 0.005,
        tipoAcessorio: 'PV',
        nomeRua: t.nomeRua || '',
        coordX: t.coordX || 0,
        coordY: t.coordY || 0,
        vazaoM3s: (t.vazaoPlena_ls || 1) / 1000,
        diametroCalculado: (t.dn_mm || 100) / 1000,
      }));
      const inp = gerarINP(trechosRede, 'ConstruData Network');
      const result = await simularEPANET(inp);
      if (result) {
        setEpanetNodes(result.nodes);
        setEpanetLinks(result.links);
        toast.success(`EPANET: ${result.nodes.length} nos, ${result.links.length} links simulados`);
      } else {
        // Fallback: simplified calculation
        toast.warning('epanet-js nao disponivel, usando calculo simplificado');
        const nodes: EpanetResult[] = [];
        const seen = new Set<string>();
        trechosCalculados.forEach(t => {
          if (!seen.has(t.montante)) {
            seen.add(t.montante);
            nodes.push({ nodeId: t.montante, pressure: 20, head: (t.cotaTerrenoMontante || 100) + 20, demand: 0 });
          }
          if (!seen.has(t.jusante)) {
            seen.add(t.jusante);
            nodes.push({ nodeId: t.jusante, pressure: 18, head: (t.cotaTerrenoJusante || 98) + 18, demand: 0.01 });
          }
        });
        setEpanetNodes(nodes);
        setEpanetLinks(trechosCalculados.map(t => ({
          linkId: `${t.montante}-${t.jusante}`,
          flow: (t.vazaoPlena_ls || 1) / 1000,
          velocity: 0.8,
          headloss: 0.5,
        })));
      }
    } catch (err: any) {
      toast.error('Erro na simulacao', { description: err.message });
    } finally {
      setEpanetLoading(false);
    }
  };

  const downloadINP = () => {
    if (trechosCalculados.length === 0) { toast.error('Importe dados primeiro'); return; }
    const trechosRede = trechosCalculados.map(t => ({
      montante: t.montante, jusante: t.jusante, extensao: t.extensao,
      dn: (t.dn_mm || 100) / 1000, material: 'PVC',
      cotaTerrenoMontante: t.cotaTerrenoMontante || 100, cotaTerrenoJusante: t.cotaTerrenoJusante || 98,
      cotaFundoMontante: t.cotaFundoMontante || 95, cotaFundoJusante: t.cotaFundoJusante || 93,
      profundidade: 2, declividade: 0.005, tipoAcessorio: 'PV', nomeRua: '', coordX: 0, coordY: 0,
      vazaoM3s: 0, diametroCalculado: 0,
    }));
    const inp = gerarINP(trechosRede, 'ConstruData Network');
    const blob = new Blob([inp], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'network.inp';
    a.click();
    toast.success('Arquivo .INP exportado');
  };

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
            QWater — Dimensionamento de Tubulacoes
          </h1>
          <p className="text-sm text-muted-foreground mt-1 font-mono">
            Hazen-Williams (C=140 NBR 12218) · Perdas Localizadas · Bombas · Rede · EPANET
          </p>
        </div>

        <Tabs defaultValue="sizing" className="space-y-4">
          <TabsList className="font-mono text-xs flex-wrap">
            <TabsTrigger value="sizing">Dimensionamento</TabsTrigger>
            <TabsTrigger value="fittings">Perdas Localizadas</TabsTrigger>
            <TabsTrigger value="pump">Bomba</TabsTrigger>
            <TabsTrigger value="network">
              <Network className="w-3 h-3 mr-1" /> Rede
            </TabsTrigger>
            <TabsTrigger value="epanet">
              <Play className="w-3 h-3 mr-1" /> EPANET
            </TabsTrigger>
          </TabsList>

          {/* ── PIPE SIZING ── */}
          <TabsContent value="sizing" className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="pb-3"><CardTitle className="font-mono text-sm">Parametros</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="font-mono text-xs text-muted-foreground">Vazao (L/s)</Label>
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
                  <div className="flex gap-2">
                    <Button onClick={runPipeSizing} className="flex-1 font-mono text-xs">
                      <Play className="w-3 h-3 mr-1" /> Dimensionar
                    </Button>
                    <Button variant="outline" onClick={runServerVerification} disabled={serverLoading} className="font-mono text-xs gap-1">
                      {serverLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Server className="w-3 h-3" />}
                      Servidor
                    </Button>
                  </div>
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
                        ['Reynolds', (pipeResult.reynoldsNumber ?? 0).toLocaleString()],
                        ['Fator Atrito', (pipeResult.frictionFactor ?? 0).toFixed(4)],
                      ].map(([k, v]) => (
                        <div key={k} className="flex justify-between py-1 border-b border-border/30">
                          <span className="text-muted-foreground">{k}</span>
                          <span className="font-bold">{v}</span>
                        </div>
                      ))}
                    </div>
                    {/* Server comparison */}
                    {serverResult?.resultados?.[0] && (
                      <>
                        <Separator />
                        <div className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Verificacao Backend (C=140)</div>
                        <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                          {[
                            ['DN Backend', `${serverResult.resultados[0].diametro_mm} mm`],
                            ['V Backend', `${(serverResult.resultados[0].velocidade_ms ?? 0).toFixed(3)} m/s`],
                            ['hf Backend', `${(serverResult.resultados[0].perda_carga_m ?? 0).toFixed(3)} m`],
                            ['Atende', serverResult.resultados[0].atende_norma ? 'Sim' : 'Nao'],
                          ].map(([k, v]) => (
                            <div key={k} className="flex justify-between py-1 border-b border-border/30">
                              <span className="text-muted-foreground">{k}</span>
                              <span className="font-bold text-blue-600">{v}</span>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Alternatives table */}
            {pipeResult && (
              <Card>
                <CardHeader className="pb-3"><CardTitle className="font-mono text-sm">Diametros Alternativos</CardTitle></CardHeader>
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
                            <td className="px-3 py-1.5">R$ {(alt.cost ?? 0).toFixed(2)}</td>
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

          {/* ── LOCALIZED LOSSES ── */}
          <TabsContent value="fittings" className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="pb-3"><CardTitle className="font-mono text-sm">Pecas e Singularidades</CardTitle></CardHeader>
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
                    + Adicionar Peca
                  </Button>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3"><CardTitle className="font-mono text-sm">Resultado — Perdas Localizadas</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <div className="text-center py-3">
                    <div className="font-mono text-3xl font-bold text-primary">{(localizedLoss.headLoss ?? 0).toFixed(3)} m</div>
                    <div className="font-mono text-xs text-muted-foreground">Perda de carga localizada total</div>
                    <div className="font-mono text-sm text-foreground mt-1">Sum K = {localizedLoss.totalK}</div>
                  </div>
                  <Separator />
                  <div className="space-y-1 font-mono text-xs">
                    {localizedLoss.details.map((d, i) => (
                      <div key={i} className="flex justify-between py-1 border-b border-border/30">
                        <span className="text-muted-foreground">{d.type}</span>
                        <span>K={(d.k ?? 0).toFixed(2)} · hf={(d.loss ?? 0).toFixed(4)}m</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* ── PUMP ── */}
          <TabsContent value="pump" className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="pb-3"><CardTitle className="font-mono text-sm">Parametros da Bomba</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  {[
                    { key: 'vazao', label: 'Vazao (L/s)', val: pumpInputs.vazao },
                    { key: 'alturaManometrica', label: 'Altura Manometrica (m)', val: pumpInputs.alturaManometrica },
                    { key: 'elevacaoSuccao', label: 'Elevacao de Succao (m)', val: pumpInputs.elevacaoSuccao },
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
                  <CardHeader className="pb-3"><CardTitle className="font-mono text-sm">Resultado — Selecao</CardTitle></CardHeader>
                  <CardContent className="space-y-3">
                    <div className="text-center py-2">
                      <div className="font-mono text-lg font-bold text-primary">{pumpResult.model}</div>
                      {pumpResult.cavitationRisk && (
                        <div className="flex items-center justify-center gap-1 text-xs font-mono text-destructive mt-1">
                          <AlertTriangle className="w-3 h-3" /> Risco de cavitacao!
                        </div>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                      {[
                        ['Potencia', `${pumpResult.power} kW`],
                        ['Rendimento', `${pumpResult.efficiency}%`],
                        ['NPSH Disponivel', `${pumpResult.npshAvailable} m`],
                        ['NPSH Requerido', `${pumpResult.npshRequired} m`],
                        ['Vazao', `${pumpResult.flow} L/s`],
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

          {/* ── NETWORK ── */}
          <TabsContent value="network" className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="font-mono text-sm">Dimensionamento de Rede</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-xs font-mono text-muted-foreground">
                  Dimensiona todos os trechos importados usando Hazen-Williams (C=140 NBR 12218).
                  {trechosCalculados.length === 0 && ' Importe dados primeiro no modulo "Importar Dados".'}
                </p>
                <div className="flex gap-2">
                  <Button onClick={runNetworkDimension} disabled={trechosCalculados.length === 0} className="font-mono text-xs">
                    <Play className="w-3 h-3 mr-1" /> Dimensionar Rede ({trechosCalculados.length} trechos)
                  </Button>
                </div>
              </CardContent>
            </Card>

            {networkResults.length > 0 && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="font-mono text-sm">
                    Resultados — {networkResults.filter(r => r.atende).length}/{networkResults.length} atendem
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-auto max-h-[500px] rounded border border-border">
                    <table className="w-full text-xs font-mono">
                      <thead className="bg-muted/50 sticky top-0">
                        <tr>
                          {['Trecho', 'DN (mm)', 'V (m/s)', 'hf (m)', 'Status'].map(h => (
                            <th key={h} className="px-3 py-2 text-left text-muted-foreground uppercase tracking-wider text-[10px]">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {networkResults.map(r => (
                          <tr key={r.id} className={`border-t border-border ${r.atende ? '' : 'bg-destructive/5'}`}>
                            <td className="px-3 py-1.5 font-bold">{r.id}</td>
                            <td className="px-3 py-1.5">{r.dn}</td>
                            <td className="px-3 py-1.5">{r.velocity}</td>
                            <td className="px-3 py-1.5">{r.headLoss}</td>
                            <td className="px-3 py-1.5">
                              <Badge className={`text-[10px] ${r.atende ? 'bg-green-500/15 text-green-700' : 'bg-destructive/15 text-destructive'}`}>
                                {r.atende ? 'OK' : 'NOK'}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* ── EPANET ── */}
          <TabsContent value="epanet" className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="font-mono text-sm">Simulacao EPANET</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-xs font-mono text-muted-foreground">
                  Gera arquivo .INP e simula via epanet-js (WASM). Fallback: calculo simplificado.
                </p>
                <div className="flex gap-2">
                  <Button onClick={runEpanetSimulation} disabled={epanetLoading || trechosCalculados.length === 0} className="font-mono text-xs">
                    {epanetLoading ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <Play className="w-3 h-3 mr-1" />}
                    Simular ({trechosCalculados.length} trechos)
                  </Button>
                  <Button variant="outline" onClick={downloadINP} disabled={trechosCalculados.length === 0} className="font-mono text-xs gap-1">
                    <Download className="w-3 h-3" /> .INP
                  </Button>
                </div>
              </CardContent>
            </Card>

            {epanetNodes.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card>
                  <CardHeader className="pb-3"><CardTitle className="font-mono text-sm">Nos ({epanetNodes.length})</CardTitle></CardHeader>
                  <CardContent>
                    <div className="overflow-auto max-h-[400px] rounded border border-border">
                      <table className="w-full text-xs font-mono">
                        <thead className="bg-muted/50 sticky top-0">
                          <tr>
                            {['No', 'Pressao (mca)', 'Carga (m)', 'Demanda (L/s)'].map(h => (
                              <th key={h} className="px-2 py-1.5 text-left text-muted-foreground text-[10px]">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {epanetNodes.map(n => {
                            const pColor = n.pressure < 10 ? 'text-destructive' : n.pressure < 15 ? 'text-yellow-600' : 'text-green-600';
                            return (
                              <tr key={n.nodeId} className="border-t border-border">
                                <td className="px-2 py-1 font-bold">{n.nodeId}</td>
                                <td className={`px-2 py-1 font-bold ${pColor}`}>{(n.pressure ?? 0).toFixed(2)}</td>
                                <td className="px-2 py-1">{(n.head ?? 0).toFixed(2)}</td>
                                <td className="px-2 py-1">{((n.demand * 1000) ?? 0).toFixed(2)}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3"><CardTitle className="font-mono text-sm">Links ({epanetLinks.length})</CardTitle></CardHeader>
                  <CardContent>
                    <div className="overflow-auto max-h-[400px] rounded border border-border">
                      <table className="w-full text-xs font-mono">
                        <thead className="bg-muted/50 sticky top-0">
                          <tr>
                            {['Link', 'Vazao (L/s)', 'V (m/s)', 'hf (m)'].map(h => (
                              <th key={h} className="px-2 py-1.5 text-left text-muted-foreground text-[10px]">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {epanetLinks.map(l => (
                            <tr key={l.linkId} className="border-t border-border">
                              <td className="px-2 py-1 font-bold">{l.linkId}</td>
                              <td className="px-2 py-1">{((l.flow * 1000) ?? 0).toFixed(2)}</td>
                              <td className="px-2 py-1">{(l.velocity ?? 0).toFixed(3)}</td>
                              <td className="px-2 py-1">{(l.headloss ?? 0).toFixed(3)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Pressure map (simple circles) */}
            {epanetNodes.length > 0 && (
              <Card>
                <CardHeader className="pb-3"><CardTitle className="font-mono text-sm">Mapa de Pressoes</CardTitle></CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2">
                    {epanetNodes.map(n => {
                      const bg = n.pressure < 10 ? 'bg-red-500' : n.pressure < 15 ? 'bg-yellow-500' : n.pressure < 30 ? 'bg-green-500' : 'bg-blue-500';
                      return (
                        <div key={n.nodeId} className="flex flex-col items-center gap-0.5" title={`${n.nodeId}: ${(n.pressure ?? 0).toFixed(1)} mca`}>
                          <div className={`w-6 h-6 rounded-full ${bg} flex items-center justify-center text-[8px] font-mono text-white font-bold`}>
                            {Math.round(n.pressure)}
                          </div>
                          <span className="text-[8px] font-mono text-muted-foreground">{n.nodeId}</span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-3 mt-3 font-mono text-[10px] text-muted-foreground">
                    <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-full bg-red-500" /> &lt;10 mca</div>
                    <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-full bg-yellow-500" /> 10-15 mca</div>
                    <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-full bg-green-500" /> 15-30 mca</div>
                    <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-full bg-blue-500" /> &gt;30 mca</div>
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </SidebarLayout>
  );
}
