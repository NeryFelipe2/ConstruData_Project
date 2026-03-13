import { useState } from 'react';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Map, Globe, Layers, Brain, BarChart2 } from 'lucide-react';
import {
  analisarBaciaHidrografica, simularSegmentacaoSAM,
  QGIS_PROCESSING_ALGORITHMS, MAPBIOMAS_CLASSES, BRAZILIAN_CRS,
  idwInterpolation,
  type WatershedAnalysis,
} from '@/lib/qgisTools';
import { toast } from 'sonner';

const RISK_COLORS: Record<string, string> = {
  baixa: 'bg-green-100 text-green-700',
  média: 'bg-yellow-100 text-yellow-700',
  alta: 'bg-orange-100 text-orange-700',
  'muito alta': 'bg-red-100 text-red-700',
};

export default function QGISToolsPage() {
  const [basinResult, setBasinResult] = useState<WatershedAnalysis | null>(null);
  const [samResults, setSamResults] = useState<ReturnType<typeof simularSegmentacaoSAM>>([]);

  const [basinParams, setBasinParams] = useState({
    area: 12.5, perimeter: 18.2, mainChannelLength: 7.8,
    relief: 85, totalStreamLength: 45.6, numStreams: 32,
  });

  const [interpPoints] = useState([
    { x: 0, y: 0, value: 850 }, { x: 100, y: 0, value: 920 },
    { x: 50, y: 100, value: 1200 }, { x: 0, y: 100, value: 950 },
    { x: 100, y: 100, value: 880 },
  ]);
  const [interpX, setInterpX] = useState(50);
  const [interpY, setInterpY] = useState(50);
  const [interpResult, setInterpResult] = useState<number | null>(null);

  const runBasin = () => {
    const result = analisarBaciaHidrografica(basinParams);
    setBasinResult(result);
    toast.success(`Bacia analisada — ${result.shapeFactor} | Risco de cheias: ${result.susceptibilityToFloods}`);
  };

  const runSAM = () => {
    const results = simularSegmentacaoSAM(800, 600, { type: 'auto' }, 8);
    setSamResults(results);
    toast.success(`${results.length} segmentos detectados via SAMGeo`);
  };

  const runIDW = () => {
    const v = idwInterpolation(interpPoints, interpX, interpY, 2);
    setInterpResult(v);
  };

  return (
    <SidebarLayout>
      <div className="p-6 space-y-6">
        <div>
          <h1 className="text-2xl font-bold font-mono flex items-center gap-2">
            <Map className="w-6 h-6 text-green-500" />
            QGIS + Global Mapper — Ferramentas Geoespaciais
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Análise de Bacias · SAMGeo · Interpolação IDW · Algoritmos QGIS · SIRGAS 2000
          </p>
        </div>

        <Tabs defaultValue="bacia">
          <TabsList>
            <TabsTrigger value="bacia">Bacias Hidrográficas</TabsTrigger>
            <TabsTrigger value="sam">SAMGeo (IA)</TabsTrigger>
            <TabsTrigger value="algoritmos">Algoritmos QGIS</TabsTrigger>
            <TabsTrigger value="crs">Sistemas de Referência</TabsTrigger>
          </TabsList>

          {/* BASIN */}
          <TabsContent value="bacia" className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Card>
                <CardHeader><CardTitle className="text-sm font-mono">Parâmetros da Bacia</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div><Label className="text-xs">Área (km²)</Label><Input type="number" step="0.1" value={basinParams.area} onChange={e => setBasinParams(p => ({...p, area: +e.target.value}))} className="font-mono text-xs" /></div>
                    <div><Label className="text-xs">Perímetro (km)</Label><Input type="number" step="0.1" value={basinParams.perimeter} onChange={e => setBasinParams(p => ({...p, perimeter: +e.target.value}))} className="font-mono text-xs" /></div>
                    <div><Label className="text-xs">Canal Principal (km)</Label><Input type="number" step="0.1" value={basinParams.mainChannelLength} onChange={e => setBasinParams(p => ({...p, mainChannelLength: +e.target.value}))} className="font-mono text-xs" /></div>
                    <div><Label className="text-xs">Desnível (m)</Label><Input type="number" value={basinParams.relief} onChange={e => setBasinParams(p => ({...p, relief: +e.target.value}))} className="font-mono text-xs" /></div>
                    <div><Label className="text-xs">Comprimento Total Drenagem (km)</Label><Input type="number" step="0.1" value={basinParams.totalStreamLength} onChange={e => setBasinParams(p => ({...p, totalStreamLength: +e.target.value}))} className="font-mono text-xs" /></div>
                    <div><Label className="text-xs">Nº de Cursos d'Água</Label><Input type="number" value={basinParams.numStreams} onChange={e => setBasinParams(p => ({...p, numStreams: +e.target.value}))} className="font-mono text-xs" /></div>
                  </div>
                  <Button onClick={runBasin} className="w-full">Analisar Bacia</Button>
                </CardContent>
              </Card>
              {basinResult && (
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm font-mono">Índices Morfométricos</CardTitle>
                      <Badge className={RISK_COLORS[basinResult.susceptibilityToFloods]}>
                        Risco: {basinResult.susceptibilityToFloods}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <table className="w-full text-xs font-mono">
                      <tbody>
                        {[
                          ['Forma', basinResult.shapeFactor],
                          ['Fator de Forma (Kf)', basinResult.formFactor.toFixed(4)],
                          ['Índice de Gravelius (Kc)', basinResult.circularity.toFixed(3)],
                          ['Índice de Alongamento (Re)', basinResult.elongation.toFixed(4)],
                          ['Densidade de Drenagem (Dd)', `${basinResult.drainageDensity.toFixed(3)} km/km²`],
                          ['Frequência de Rios (F)', `${basinResult.streamFrequency.toFixed(3)} /km²`],
                          ['Declividade Canal (I)', `${(basinResult.mainStreamSlope * 1000).toFixed(2)} m/km`],
                        ].map(([l, v]) => (
                          <tr key={l} className="border-b"><td className="py-1.5 text-muted-foreground">{l}</td><td className="py-1.5 text-right font-bold">{v}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* IDW Interpolation */}
            <Card>
              <CardHeader><CardTitle className="text-sm font-mono">Interpolação IDW — Dados de Precipitação</CardTitle></CardHeader>
              <CardContent>
                <div className="flex items-end gap-4">
                  <div><Label className="text-xs">Coordenada X</Label><Input type="number" value={interpX} onChange={e => setInterpX(+e.target.value)} className="font-mono text-xs w-24" /></div>
                  <div><Label className="text-xs">Coordenada Y</Label><Input type="number" value={interpY} onChange={e => setInterpY(+e.target.value)} className="font-mono text-xs w-24" /></div>
                  <Button onClick={runIDW} size="sm">Interpolar IDW</Button>
                  {interpResult !== null && (
                    <div className="font-mono text-lg font-bold">= <span className="text-blue-500">{interpResult.toFixed(1)} mm</span></div>
                  )}
                </div>
                <div className="mt-3 grid grid-cols-5 gap-2">
                  {interpPoints.map((p, i) => (
                    <div key={i} className="p-2 border rounded text-xs font-mono text-center">
                      <div className="text-muted-foreground">({p.x},{p.y})</div>
                      <div className="font-bold text-blue-500">{p.value} mm</div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* SAMGeo */}
          <TabsContent value="sam" className="space-y-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-mono flex items-center gap-2"><Brain className="w-4 h-4 text-purple-500" />SAMGeo — Segment Anything Model</CardTitle>
                  <Button onClick={runSAM} size="sm" className="gap-2"><Brain className="w-3 h-3" />Segmentar Imagem</Button>
                </div>
              </CardHeader>
              <CardContent>
                {samResults.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 gap-2 text-muted-foreground">
                    <Brain className="w-10 h-10 opacity-30" />
                    <p className="text-sm">Clique em "Segmentar Imagem" para executar o SAMGeo</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="text-xs font-mono text-muted-foreground mb-3">{samResults.length} objetos detectados automaticamente</div>
                    <table className="w-full text-xs font-mono">
                      <thead><tr className="border-b text-muted-foreground"><th className="text-left py-1 px-2">ID</th><th className="text-left py-1 px-2">Classe</th><th className="text-right py-1 px-2">Área (px²)</th><th className="text-right py-1 px-2">Confiança</th></tr></thead>
                      <tbody>
                        {samResults.map(seg => (
                          <tr key={seg.id} className="border-b hover:bg-muted/30">
                            <td className="py-2 px-2 font-bold">{seg.id}</td>
                            <td className="py-2 px-2"><Badge variant="outline" className="text-xs">{seg.label}</Badge></td>
                            <td className="text-right py-2 px-2">{seg.area.toFixed(0)}</td>
                            <td className="text-right py-2 px-2">
                              <span className={seg.confidence > 0.85 ? 'text-green-600' : seg.confidence > 0.7 ? 'text-yellow-600' : 'text-red-500'}>
                                {(seg.confidence * 100).toFixed(1)}%
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* MapBiomas Classes */}
            <Card>
              <CardHeader><CardTitle className="text-sm font-mono">Classes MapBiomas — Uso e Cobertura do Solo</CardTitle></CardHeader>
              <CardContent>
                <div className="grid grid-cols-4 gap-2">
                  {Object.entries(MAPBIOMAS_CLASSES).map(([code, cls]) => (
                    <div key={code} className="flex items-center gap-2 p-2 border rounded-lg text-xs">
                      <div className="w-4 h-4 rounded flex-shrink-0" style={{ background: cls.color }} />
                      <div><div className="font-bold">{cls.name}</div><div className="text-muted-foreground">{cls.category}</div></div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ALGORITHMS */}
          <TabsContent value="algoritmos" className="space-y-4">
            <Card>
              <CardHeader><CardTitle className="text-sm font-mono">Algoritmos de Processamento QGIS</CardTitle></CardHeader>
              <CardContent>
                <table className="w-full text-xs font-mono">
                  <thead><tr className="border-b text-muted-foreground"><th className="text-left py-2 px-2">Algoritmo</th><th className="text-left py-2 px-2">Categoria</th><th className="text-left py-2 px-2">Input</th><th className="text-left py-2 px-2">ID</th></tr></thead>
                  <tbody>
                    {QGIS_PROCESSING_ALGORITHMS.map(alg => (
                      <tr key={alg.id} className="border-b hover:bg-muted/30">
                        <td className="py-2 px-2 font-bold">{alg.name}</td>
                        <td className="py-2 px-2"><Badge variant="outline" className="text-xs">{alg.category}</Badge></td>
                        <td className="py-2 px-2">{alg.input}</td>
                        <td className="py-2 px-2 text-muted-foreground">{alg.id}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* CRS */}
          <TabsContent value="crs" className="space-y-4">
            <Card>
              <CardHeader><CardTitle className="text-sm font-mono">Sistemas de Referência de Coordenadas — Brasil</CardTitle></CardHeader>
              <CardContent>
                <table className="w-full text-xs font-mono">
                  <thead><tr className="border-b text-muted-foreground"><th className="text-left py-2 px-2">EPSG</th><th className="text-left py-2 px-2">Nome</th><th className="text-left py-2 px-2">Tipo</th><th className="text-left py-2 px-2">Região</th></tr></thead>
                  <tbody>
                    {BRAZILIAN_CRS.map(crs => (
                      <tr key={crs.code} className="border-b hover:bg-muted/30">
                        <td className="py-2 px-2 font-bold text-blue-600">{crs.code}</td>
                        <td className="py-2 px-2">{crs.name}</td>
                        <td className="py-2 px-2"><Badge variant="outline" className="text-xs">{crs.type}</Badge></td>
                        <td className="py-2 px-2">{crs.region}</td>
                      </tr>
                    ))}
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
