import { useState } from 'react';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Mountain, GitBranch, Layers, BarChart2 } from 'lucide-react';
import {
  calcHorizontalCurve, calcVerticalCurve, calcVolumes, dimensionarDrenagem,
  CIVIL3D_MATERIAL_TABLE,
  type CrossSection,
} from '@/lib/civil3dAdvanced';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { toast } from 'sonner';

export default function Civil3DAvancadoPage() {
  // Horizontal curve state
  const [hRadius, setHRadius] = useState(320);
  const [hDelta, setHDelta] = useState(45);
  const [hSpeed, setHSpeed] = useState(80);
  const [hResult, setHResult] = useState<ReturnType<typeof calcHorizontalCurve> | null>(null);

  // Vertical curve state
  const [vG1, setVG1] = useState(-2.5);
  const [vG2, setVG2] = useState(1.8);
  const [vLength, setVLength] = useState(200);
  const [vPiStation, setVPiStation] = useState(1500);
  const [vPiElev, setVPiElev] = useState(125.5);
  const [vSpeed, setVSpeed] = useState(80);
  const [vResult, setVResult] = useState<ReturnType<typeof calcVerticalCurve> | null>(null);

  // Volume state
  const [materialType, setMaterialType] = useState('Solo Comum');

  const sampleSections: CrossSection[] = [
    { station: 0, terrainElevation: 100, subgradeElevation: 99, cutArea: 0, fillArea: 2.5, sideSlope: { cut: 1, fill: 1.5 }, roadwayWidth: 7 },
    { station: 20, terrainElevation: 98, subgradeElevation: 99, cutArea: 1.2, fillArea: 0, sideSlope: { cut: 1, fill: 1.5 }, roadwayWidth: 7 },
    { station: 40, terrainElevation: 96, subgradeElevation: 99, cutArea: 4.8, fillArea: 0, sideSlope: { cut: 1, fill: 1.5 }, roadwayWidth: 7 },
    { station: 60, terrainElevation: 99.5, subgradeElevation: 99, cutArea: 0.5, fillArea: 0.8, sideSlope: { cut: 1, fill: 1.5 }, roadwayWidth: 7 },
    { station: 80, terrainElevation: 101, subgradeElevation: 99, cutArea: 0, fillArea: 5.2, sideSlope: { cut: 1, fill: 1.5 }, roadwayWidth: 7 },
    { station: 100, terrainElevation: 103, subgradeElevation: 99, cutArea: 0, fillArea: 8.6, sideSlope: { cut: 1, fill: 1.5 }, roadwayWidth: 7 },
  ];
  const matInfo = CIVIL3D_MATERIAL_TABLE.find(m => m.material === materialType) || CIVIL3D_MATERIAL_TABLE[1];
  const volumeResult = calcVolumes(sampleSections, matInfo.fatorEmpolamento);

  // Drainage state
  const [drainDiam, setDrainDiam] = useState(400);
  const [drainSlope, setDrainSlope] = useState(0.005);
  const [drainFlow, setDrainFlow] = useState(0.12);
  const [drainMat, setDrainMat] = useState<'PVC' | 'Concreto' | 'PEAD' | 'Cerâmico'>('PVC');
  const [drainResult, setDrainResult] = useState<ReturnType<typeof dimensionarDrenagem> | null>(null);

  const MANNING: Record<string, number> = { PVC: 0.011, Concreto: 0.013, PEAD: 0.010, Cerâmico: 0.013 };

  const runDrainage = () => {
    const pipe = { id: 'D-1', upstreamNode: 'U', downstreamNode: 'D', diameter: drainDiam, slope: drainSlope, roughness: MANNING[drainMat], length: 100, material: drainMat };
    const res = dimensionarDrenagem(pipe, drainFlow);
    setDrainResult(res);
    toast.success(`Capacidade plena: ${(res.fullFlowCapacity * 1000).toFixed(2)} L/s`);
  };

  const STATUS_COLORS: Record<string, string> = {
    OK: 'bg-green-100 text-green-700', SUBDIMENSIONADO: 'bg-red-100 text-red-700',
    VELOCIDADE_BAIXA: 'bg-yellow-100 text-yellow-700', SUPERCRÍTICO: 'bg-orange-100 text-orange-700',
  };

  const volChartData = volumeResult.sections.map(s => ({
    estacao: `E+${s.station}`,
    corte: s.cutArea.toFixed(1),
    aterro: s.fillArea.toFixed(1),
  }));

  return (
    <SidebarLayout>
      <div className="p-6 space-y-6">
        <div>
          <h1 className="text-2xl font-bold font-mono flex items-center gap-2">
            <Mountain className="w-6 h-6 text-amber-500" />
            Civil 3D Avançado — Infraestrutura e Projeto Viário
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Curvas Horizontais · Curvas Verticais · Volumes · Drenagem · DNIT / ABNT NBR 6118
          </p>
        </div>

        <Tabs defaultValue="horizontal">
          <TabsList>
            <TabsTrigger value="horizontal">Curvas Horizontais</TabsTrigger>
            <TabsTrigger value="vertical">Curvas Verticais</TabsTrigger>
            <TabsTrigger value="volumes">Volumes de Terra</TabsTrigger>
            <TabsTrigger value="drenagem">Drenagem</TabsTrigger>
          </TabsList>

          {/* HORIZONTAL */}
          <TabsContent value="horizontal" className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Card>
                <CardHeader><CardTitle className="text-sm font-mono">Parâmetros</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <div><Label className="text-xs">Raio (m)</Label><Input type="number" value={hRadius} onChange={e => setHRadius(+e.target.value)} className="font-mono text-xs" /></div>
                  <div><Label className="text-xs">Ângulo de Deflexão Δ (°)</Label><Input type="number" value={hDelta} onChange={e => setHDelta(+e.target.value)} className="font-mono text-xs" /></div>
                  <div><Label className="text-xs">Velocidade de Projeto (km/h)</Label>
                    <Select value={String(hSpeed)} onValueChange={v => setHSpeed(+v)}>
                      <SelectTrigger className="text-xs font-mono"><SelectValue /></SelectTrigger>
                      <SelectContent>{[40,50,60,70,80,90,100,110,120].map(s => <SelectItem key={s} value={String(s)}>{s} km/h</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <Button onClick={() => setHResult(calcHorizontalCurve(hRadius, hDelta, hSpeed))} className="w-full">Calcular Curva</Button>
                </CardContent>
              </Card>
              {hResult && (
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm font-mono">Elementos da Curva</CardTitle>
                      <Badge className={hResult.deflectionCheck === 'OK' ? 'bg-green-100 text-green-700' : hResult.deflectionCheck === 'WARN' ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-700'}>
                        {hResult.deflectionCheck} — Rmin={hResult.minRadius}m
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <table className="w-full text-xs font-mono">
                      <tbody>
                        {[
                          ['Tangente (T)', hResult.tangentLength.toFixed(3), 'm'],
                          ['Desenvolvimento (C)', hResult.arcLength.toFixed(3), 'm'],
                          ['Corda (Cr)', hResult.chordLength.toFixed(3), 'm'],
                          ['Flecha (M)', hResult.midOrdinate.toFixed(3), 'm'],
                          ['Distância Externa (E)', hResult.externalDistance.toFixed(3), 'm'],
                        ].map(([label, val, unit]) => (
                          <tr key={label} className="border-b">
                            <td className="py-2 text-muted-foreground">{label}</td>
                            <td className="py-2 text-right font-bold">{val}</td>
                            <td className="py-2 pl-2 text-muted-foreground">{unit}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>

          {/* VERTICAL */}
          <TabsContent value="vertical" className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Card>
                <CardHeader><CardTitle className="text-sm font-mono">Parâmetros</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div><Label className="text-xs">Greide 1 (%)</Label><Input type="number" step="0.1" value={vG1} onChange={e => setVG1(+e.target.value)} className="font-mono text-xs" /></div>
                    <div><Label className="text-xs">Greide 2 (%)</Label><Input type="number" step="0.1" value={vG2} onChange={e => setVG2(+e.target.value)} className="font-mono text-xs" /></div>
                  </div>
                  <div><Label className="text-xs">Comprimento da Curva (m)</Label><Input type="number" value={vLength} onChange={e => setVLength(+e.target.value)} className="font-mono text-xs" /></div>
                  <div className="grid grid-cols-2 gap-2">
                    <div><Label className="text-xs">Estação PI (m)</Label><Input type="number" value={vPiStation} onChange={e => setVPiStation(+e.target.value)} className="font-mono text-xs" /></div>
                    <div><Label className="text-xs">Cota PI (m)</Label><Input type="number" step="0.01" value={vPiElev} onChange={e => setVPiElev(+e.target.value)} className="font-mono text-xs" /></div>
                  </div>
                  <div><Label className="text-xs">Velocidade de Projeto (km/h)</Label>
                    <Select value={String(vSpeed)} onValueChange={v => setVSpeed(+v)}>
                      <SelectTrigger className="text-xs font-mono"><SelectValue /></SelectTrigger>
                      <SelectContent>{[40,50,60,70,80,90,100].map(s => <SelectItem key={s} value={String(s)}>{s} km/h</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <Button onClick={() => setVResult(calcVerticalCurve(vG1, vG2, vPiStation, vPiElev, vLength, vSpeed))} className="w-full">Calcular Curva Vertical</Button>
                </CardContent>
              </Card>
              {vResult && (
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm font-mono">Curva {vResult.type === 'crest' ? 'de Crista ▲' : 'de Emboço ▼'}</CardTitle>
                      <Badge className={vResult.minLength === 'OK' ? 'bg-green-100 text-green-700' : vResult.minLength === 'WARN' ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-700'}>
                        Visib. {vResult.minLength}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <table className="w-full text-xs font-mono">
                      <tbody>
                        {[
                          ['Variação Algébrica (A)', `${vResult.A.toFixed(2)}%`],
                          ['Taxa K', `${vResult.k.toFixed(1)} m/%`],
                          ['Pt Alto/Baixo (Estação)', `${vResult.highLowStation.toFixed(1)} m`],
                          ['Cota Alto/Baixo', `${vResult.highLowElevation.toFixed(3)} m`],
                          ['Dist. de Visibilidade', `${vResult.visibility.toFixed(0)} m`],
                        ].map(([label, val]) => (
                          <tr key={label} className="border-b">
                            <td className="py-2 text-muted-foreground">{label}</td>
                            <td className="py-2 text-right font-bold">{val}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>

          {/* VOLUMES */}
          <TabsContent value="volumes" className="space-y-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-mono">Material do Solo</CardTitle>
                  <Select value={materialType} onValueChange={setMaterialType}>
                    <SelectTrigger className="w-60 text-xs font-mono"><SelectValue /></SelectTrigger>
                    <SelectContent>{CIVIL3D_MATERIAL_TABLE.map(m => <SelectItem key={m.material} value={m.material}>{m.material}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-4 gap-4 mb-4">
                  <div><div className="text-xs text-muted-foreground">Volume de Corte</div><div className="font-mono text-xl font-bold text-blue-500">{volumeResult.totalCutVolume.toFixed(1)} m³</div></div>
                  <div><div className="text-xs text-muted-foreground">Volume de Aterro</div><div className="font-mono text-xl font-bold text-orange-500">{volumeResult.totalFillVolume.toFixed(1)} m³</div></div>
                  <div><div className="text-xs text-muted-foreground">Empréstimo</div><div className="font-mono text-xl font-bold text-red-500">{volumeResult.importVolume.toFixed(1)} m³</div></div>
                  <div><div className="text-xs text-muted-foreground">Bota-fora</div><div className="font-mono text-xl font-bold text-green-500">{volumeResult.exportVolume.toFixed(1)} m³</div></div>
                </div>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={volChartData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis dataKey="estacao" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Bar dataKey="corte" name="Área Corte (m²)" fill="#3b82f6" radius={[2,2,0,0]} />
                    <Bar dataKey="aterro" name="Área Aterro (m²)" fill="#f97316" radius={[2,2,0,0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </TabsContent>

          {/* DRAINAGE */}
          <TabsContent value="drenagem" className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Card>
                <CardHeader><CardTitle className="text-sm font-mono">Dimensionamento (Manning)</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div><Label className="text-xs">DN (mm)</Label><Input type="number" step="25" value={drainDiam} onChange={e => setDrainDiam(+e.target.value)} className="font-mono text-xs" /></div>
                    <div><Label className="text-xs">Declividade (m/m)</Label><Input type="number" step="0.001" value={drainSlope} onChange={e => setDrainSlope(+e.target.value)} className="font-mono text-xs" /></div>
                  </div>
                  <div><Label className="text-xs">Vazão de Projeto (m³/s)</Label><Input type="number" step="0.005" value={drainFlow} onChange={e => setDrainFlow(+e.target.value)} className="font-mono text-xs" /></div>
                  <div><Label className="text-xs">Material</Label>
                    <Select value={drainMat} onValueChange={v => setDrainMat(v as typeof drainMat)}>
                      <SelectTrigger className="text-xs font-mono"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="PVC">PVC (n=0.011)</SelectItem>
                        <SelectItem value="Concreto">Concreto (n=0.013)</SelectItem>
                        <SelectItem value="PEAD">PEAD (n=0.010)</SelectItem>
                        <SelectItem value="Cerâmico">Cerâmico (n=0.013)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button onClick={runDrainage} className="w-full">Dimensionar</Button>
                </CardContent>
              </Card>
              {drainResult && (
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm font-mono">Resultado</CardTitle>
                      <Badge className={STATUS_COLORS[drainResult.status]}>{drainResult.status.replace(/_/g, ' ')}</Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <table className="w-full text-xs font-mono">
                      <tbody>
                        {[
                          ['Capacidade Plena', `${(drainResult.fullFlowCapacity * 1000).toFixed(2)} L/s`],
                          ['Velocidade', `${drainResult.velocity.toFixed(3)} m/s`],
                          ['Lâmina Y/D', `${(drainResult.yD * 100).toFixed(1)}%`],
                          ['Raio Hidráulico', `${drainResult.hydraulicRadius.toFixed(4)} m`],
                          ['Froude', `${drainResult.froude.toFixed(3)}`],
                        ].map(([l, v]) => (
                          <tr key={l} className="border-b"><td className="py-1.5 text-muted-foreground">{l}</td><td className="py-1.5 text-right font-bold">{v}</td></tr>
                        ))}
                      </tbody>
                    </table>
                    {drainResult.recommendations.length > 0 && (
                      <ul className="mt-3 space-y-1">{drainResult.recommendations.map((r, i) => <li key={i} className="text-xs text-yellow-600 flex gap-1">→ {r}</li>)}</ul>
                    )}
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
