import { useState } from 'react';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Brain, Mountain, Route, Droplets, AlertTriangle, ChevronRight, Info } from 'lucide-react';
import {
  analisarTerreno,
  analisarBacia,
  LAND_USE_OPTIONS,
  SOIL_TYPES,
  type TerrainAnalysisResult,
  type WatershedResult,
  type SoilType,
  type LandUseType,
} from '@/lib/engines/geoAIAnalysis';
import { toast } from 'sonner';

const RISK_COLORS: Record<string, string> = {
  'Baixo': 'bg-green-500/15 text-green-700 border-green-500/30',
  'Baixo a Médio': 'bg-blue-500/15 text-blue-700 border-blue-500/30',
  'Médio': 'bg-yellow-500/15 text-yellow-700 border-yellow-500/30',
  'Alto': 'bg-orange-500/15 text-orange-700 border-orange-500/30',
  'Muito Alto': 'bg-red-500/15 text-red-700 border-red-500/30',
};

export default function GeoAIAnalise() {
  // Terrain state
  const [terrainInputs, setTerrainInputs] = useState({
    z1: 25.0, z2: 18.0, distance: 120.0,
    p1x: 0, p1y: 0, p2x: 120, p2y: 0,
  });
  const [terrainResult, setTerrainResult] = useState<TerrainAnalysisResult | null>(null);

  // Watershed state
  const [basinInputs, setBasinInputs] = useState({
    areaKm2: 5.2,
    comprimentoKm: 3.8,
    desnivel: 45.0,
    landUse: 'residencial_baixa' as LandUseType,
    soilType: 'B' as SoilType,
  });
  const [basinResult, setBasinResult] = useState<WatershedResult | null>(null);

  const runTerrainAnalysis = () => {
    const { z1, z2, distance } = terrainInputs;
    if (distance <= 0) { toast.error('Distância deve ser maior que zero'); return; }
    const slope = Math.abs(z2 - z1) / distance * 100;
    const res = analisarTerreno(
      [{ x: 0, y: 0, z: z1 }, { x: distance, y: 0, z: z2 }],
      slope
    );
    setTerrainResult(res);
    toast.success(`Terreno classificado como ${res.terrainClass}`, { description: `Declividade: ${res.slopePercent}% · DN recomendado: ${res.recommendedDiameter}mm` });
  };

  const runBasinAnalysis = () => {
    if (basinInputs.areaKm2 <= 0 || basinInputs.comprimentoKm <= 0 || basinInputs.desnivel <= 0) {
      toast.error('Preencha todos os parâmetros com valores positivos');
      return;
    }
    const res = analisarBacia(basinInputs.areaKm2, basinInputs.comprimentoKm, basinInputs.desnivel, basinInputs.landUse, basinInputs.soilType);
    setBasinResult(res);
    toast.success('Análise hidrológica concluída', { description: `Q25 = ${(res.q25 ?? 0).toFixed(3)} m³/s · Tc = ${(res.tc_kirpich ?? 0).toFixed(1)} min` });
  };

  const updateTerrain = (k: keyof typeof terrainInputs, v: string) => {
    setTerrainInputs(prev => ({ ...prev, [k]: parseFloat(v) || 0 }));
  };

  const updateBasin = (k: keyof typeof basinInputs, v: string) => {
    setBasinInputs(prev => ({ ...prev, [k]: v }));
  };

  return (
    <SidebarLayout>
      <div className="p-6 space-y-6 max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex items-start gap-4">
          <div>
            <h1 className="text-2xl font-mono font-bold tracking-tight text-foreground flex items-center gap-2">
              <Brain className="w-6 h-6 text-primary" />
              GeoAI — Análise Espacial
            </h1>
            <p className="text-sm text-muted-foreground mt-1 font-mono">
              Análise de terreno · Otimização de rota A* · Hidrologia (Kirpich/Racional)
            </p>
          </div>
        </div>

        <Tabs defaultValue="terrain" className="space-y-4">
          <TabsList className="font-mono text-xs">
            <TabsTrigger value="terrain" className="gap-1"><Mountain className="w-3 h-3" />Terreno</TabsTrigger>
            <TabsTrigger value="hydro" className="gap-1"><Droplets className="w-3 h-3" />Hidrologia</TabsTrigger>
            <TabsTrigger value="route" className="gap-1"><Route className="w-3 h-3" />Roteamento</TabsTrigger>
          </TabsList>

          {/* ── TERRAIN ANALYSIS ── */}
          <TabsContent value="terrain" className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="font-mono text-sm flex items-center gap-2">
                    <Mountain className="w-4 h-4 text-primary" />
                    Parâmetros do Terreno
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="font-mono text-xs text-muted-foreground">Cota Ponto A (m)</Label>
                      <Input type="number" className="font-mono text-sm h-9" value={terrainInputs.z1}
                        onChange={e => updateTerrain('z1', e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="font-mono text-xs text-muted-foreground">Cota Ponto B (m)</Label>
                      <Input type="number" className="font-mono text-sm h-9" value={terrainInputs.z2}
                        onChange={e => updateTerrain('z2', e.target.value)} />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="font-mono text-xs text-muted-foreground">Distância Horizontal (m)</Label>
                    <Input type="number" className="font-mono text-sm h-9" value={terrainInputs.distance}
                      onChange={e => updateTerrain('distance', e.target.value)} />
                  </div>
                  <Button onClick={runTerrainAnalysis} className="w-full font-mono text-xs">
                    Analisar Terreno
                  </Button>
                </CardContent>
              </Card>

              {terrainResult ? (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="font-mono text-sm">Resultado da Análise</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      {[
                        { label: 'Declividade', value: `${terrainResult.slopePercent}%` },
                        { label: 'Ângulo', value: `${terrainResult.slopeAngleDeg}°` },
                        { label: 'Orientação (Aspect)', value: `${terrainResult.aspect}°` },
                        { label: 'DN Recomendado', value: `${terrainResult.recommendedDiameter} mm` },
                      ].map(item => (
                        <div key={item.label} className="bg-muted/40 rounded p-2.5">
                          <div className="font-mono text-xs text-muted-foreground">{item.label}</div>
                          <div className="font-mono text-base font-bold text-foreground">{item.value}</div>
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-2 flex-wrap">
                      <span className="inline-flex px-2 py-1 rounded border font-mono text-xs bg-primary/10 text-primary border-primary/20">
                        {terrainResult.terrainClass}
                      </span>
                      <span className={`inline-flex px-2 py-1 rounded border font-mono text-xs ${RISK_COLORS[terrainResult.erosionRisk] ?? ''}`}>
                        Erosão: {terrainResult.erosionRisk}
                      </span>
                    </div>
                    <Separator />
                    <div className="space-y-1">
                      {terrainResult.observations.map((obs, i) => (
                        <div key={i} className="flex items-start gap-2 text-xs font-mono text-muted-foreground">
                          <ChevronRight className="w-3 h-3 shrink-0 mt-0.5 text-primary" />
                          <span>{obs}</span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <Card className="border-dashed">
                  <CardContent className="flex flex-col items-center justify-center h-full min-h-[220px] text-center text-muted-foreground">
                    <Mountain className="w-8 h-8 mb-2 opacity-30" />
                    <p className="font-mono text-xs">Preencha os parâmetros e clique em<br />Analisar Terreno</p>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Reference table */}
            <Card className="bg-muted/30">
              <CardHeader className="pb-2">
                <CardTitle className="font-mono text-xs flex items-center gap-1">
                  <Info className="w-3 h-3" /> Classificação de Terreno (NBR 6118 / ABGE)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-auto">
                  <table className="w-full text-xs font-mono">
                    <thead>
                      <tr className="border-b border-border">
                        {['Classe', 'Declividade', 'Risco Erosão', 'Obs. Norma'].map(h => (
                          <th key={h} className="text-left py-1 px-2 text-muted-foreground text-[10px] uppercase">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        ['Plano', '0–3%', 'Baixo', 'Prof. mín. 0.90m; decl. mín. 0.5‰'],
                        ['Suavemente Ondulado', '3–8%', 'Baixo a Médio', 'Escoamento gravitacional favorável'],
                        ['Ondulado', '8–20%', 'Médio', 'Verificar vel. máx ≤5 m/s'],
                        ['Montanhoso', '20–45%', 'Alto', 'Laudo geotécnico recomendado'],
                        ['Escarpado', '>45%', 'Muito Alto', 'Laudo geotécnico obrigatório'],
                      ].map(([cls, decl, risk, obs]) => (
                        <tr key={cls} className="border-b border-border/40 hover:bg-muted/40">
                          <td className="py-1 px-2 font-bold">{cls}</td>
                          <td className="py-1 px-2">{decl}</td>
                          <td className="py-1 px-2">
                            <span className={`inline-flex px-1.5 py-0.5 rounded border text-[10px] ${RISK_COLORS[risk as string] ?? ''}`}>{risk}</span>
                          </td>
                          <td className="py-1 px-2 text-muted-foreground">{obs}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ── HYDROLOGY ── */}
          <TabsContent value="hydro" className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="font-mono text-sm flex items-center gap-2">
                    <Droplets className="w-4 h-4 text-primary" />
                    Parâmetros da Bacia
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="font-mono text-xs text-muted-foreground">Área da Bacia (km²)</Label>
                      <Input type="number" className="font-mono text-sm h-9" value={basinInputs.areaKm2}
                        onChange={e => updateBasin('areaKm2', e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="font-mono text-xs text-muted-foreground">Comprimento Rio (km)</Label>
                      <Input type="number" className="font-mono text-sm h-9" value={basinInputs.comprimentoKm}
                        onChange={e => updateBasin('comprimentoKm', e.target.value)} />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="font-mono text-xs text-muted-foreground">Desnível (m)</Label>
                    <Input type="number" className="font-mono text-sm h-9" value={basinInputs.desnivel}
                      onChange={e => updateBasin('desnivel', e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label className="font-mono text-xs text-muted-foreground">Uso do Solo</Label>
                    <Select value={basinInputs.landUse} onValueChange={v => updateBasin('landUse', v)}>
                      <SelectTrigger className="font-mono text-xs h-9"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {LAND_USE_OPTIONS.map(o => (
                          <SelectItem key={o.value} value={o.value} className="font-mono text-xs">{o.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="font-mono text-xs text-muted-foreground">Tipo de Solo (SCS)</Label>
                    <Select value={basinInputs.soilType} onValueChange={v => updateBasin('soilType', v)}>
                      <SelectTrigger className="font-mono text-xs h-9"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {SOIL_TYPES.map(s => (
                          <SelectItem key={s} value={s} className="font-mono text-xs">
                            Tipo {s} — {s === 'A' ? 'Alta infiltração (areia)' : s === 'B' ? 'Boa infiltração (franco-arenoso)' : s === 'C' ? 'Baixa infiltração (argilo-arenoso)' : 'Muito baixa (argila)'}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button onClick={runBasinAnalysis} className="w-full font-mono text-xs">
                    Calcular Hidrologia
                  </Button>
                </CardContent>
              </Card>

              {basinResult ? (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="font-mono text-sm">Resultado Hidrológico</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { label: 'Q₁₀ (m³/s)', value: (basinResult.q10 ?? 0).toFixed(3) },
                        { label: 'Q₂₅ (m³/s)', value: (basinResult.q25 ?? 0).toFixed(3), highlight: true },
                        { label: 'Q₁₀₀ (m³/s)', value: (basinResult.q100 ?? 0).toFixed(3), warn: true },
                      ].map(item => (
                        <div key={item.label} className={`rounded p-2.5 text-center ${item.highlight ? 'bg-primary/10 border border-primary/20' : item.warn ? 'bg-destructive/10 border border-destructive/20' : 'bg-muted/40'}`}>
                          <div className={`font-mono text-lg font-bold ${item.highlight ? 'text-primary' : item.warn ? 'text-destructive' : ''}`}>{item.value}</div>
                          <div className="font-mono text-[10px] text-muted-foreground uppercase">{item.label}</div>
                        </div>
                      ))}
                    </div>
                    <Separator />
                    <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                      <div><span className="text-muted-foreground">Tc Kirpich:</span> <strong>{basinResult.tc_kirpich} min</strong></div>
                      <div><span className="text-muted-foreground">Tc SCS:</span> <strong>{basinResult.tc_scs} min</strong></div>
                      <div><span className="text-muted-foreground">CN:</span> <strong>{basinResult.cn}</strong></div>
                      <div><span className="text-muted-foreground">Solo:</span> <strong>{basinResult.soilType}</strong></div>
                      <div className="col-span-2"><span className="text-muted-foreground">Uso:</span> <strong>{basinResult.landUse}</strong></div>
                    </div>
                    <Separator />
                    <div className="space-y-1">
                      {basinResult.recommendations.map((r, i) => (
                        <div key={i} className="flex items-start gap-2 text-xs font-mono">
                          <ChevronRight className="w-3 h-3 shrink-0 mt-0.5 text-primary" />
                          <span className="text-muted-foreground">{r}</span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <Card className="border-dashed">
                  <CardContent className="flex flex-col items-center justify-center h-full min-h-[320px] text-center text-muted-foreground">
                    <Droplets className="w-8 h-8 mb-2 opacity-30" />
                    <p className="font-mono text-xs">Preencha os parâmetros da bacia<br />e clique em Calcular Hidrologia</p>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Method reference */}
            <Card className="bg-muted/30">
              <CardContent className="pt-4 pb-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono text-xs">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Kirpich (1940)</div>
                    <div className="text-foreground/80">Tc = 0.0195 × L^0.77 × S^(-0.385)</div>
                    <div className="text-muted-foreground mt-1">L em m · S = H/L · Tc em minutos</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Método Racional</div>
                    <div className="text-foreground/80">Q = C × i × A / 360</div>
                    <div className="text-muted-foreground mt-1">C = coef. escoamento · i (mm/h) · A (ha)</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">IDF — Interior SP</div>
                    <div className="text-foreground/80">i = 1500 × Tr^0.18 / (t + 10)^0.85</div>
                    <div className="text-muted-foreground mt-1">t em min · Tr em anos · i em mm/h</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ── ROUTING ── */}
          <TabsContent value="route" className="space-y-4">
            <Card>
              <CardContent className="pt-6 text-center space-y-3">
                <Route className="w-10 h-10 mx-auto text-primary/40" />
                <div className="font-mono text-sm font-bold">Otimização de Rota A*</div>
                <p className="font-mono text-xs text-muted-foreground max-w-md mx-auto">
                  A otimização de rota A* requer dados de terreno georreferenciados (grade de elevação DEM/MDT).
                  Importe um arquivo DXF/SHP com curvas de nível ou pontos cotados para ativar este módulo.
                </p>
                <div className="flex flex-col gap-2 items-center mt-2">
                  {[
                    '✓ Custo de terreno: pavimento ×3 · rochoso ×2 · normal ×1',
                    '✓ Penalização por declividade: +10% por % de inclinação',
                    '✓ Profundidade de escavação: 1.5m padrão',
                    '✓ Estimativa de custo: R$85/m³ escavação + R$120/m tubulação DN150',
                  ].map((txt, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs font-mono text-muted-foreground">
                      <ChevronRight className="w-3 h-3 text-primary shrink-0" />
                      {txt}
                    </div>
                  ))}
                </div>
                <Button variant="outline" className="font-mono text-xs mt-2" onClick={() => window.location.href = '/importar'}>
                  Ir para Importar Dados
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </SidebarLayout>
  );
}
