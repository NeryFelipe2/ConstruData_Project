import { useState } from 'react';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Layers, Mountain, Route, FileUp, Download, Plus, Trash2 } from 'lucide-react';
import {
  generateTINSurface,
  createAlignment,
  createProfile,
  calcularVolumesMovimentoTerra,
  exportLandXML,
  parseLandXML,
  type Surface,
  type Alignment,
  type Profile,
  type SurfacePoint,
  type CrossSection,
  type EarthworkResult,
} from '@/lib/engines/civil3dAdvanced';
import { toast } from 'sonner';

export default function Civil3DAvancado() {
  const [points, setPoints] = useState<SurfacePoint[]>([
    { x: 0, y: 0, z: 100 }, { x: 50, y: 0, z: 102 }, { x: 100, y: 0, z: 98 },
    { x: 0, y: 50, z: 101 }, { x: 50, y: 50, z: 105 }, { x: 100, y: 50, z: 99 },
    { x: 0, y: 100, z: 103 }, { x: 50, y: 100, z: 107 }, { x: 100, y: 100, z: 101 },
  ]);
  const [surface, setSurface] = useState<Surface | null>(null);
  const [alignment, setAlignment] = useState<Alignment | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [earthwork, setEarthwork] = useState<EarthworkResult[]>([]);

  const generateSurface = () => {
    if (points.length < 3) { toast.error('Mínimo 3 pontos'); return; }
    const srf = generateTINSurface(points, 'Terreno Natural');
    setSurface(srf);
    toast.success(`TIN gerada: ${srf.stats.triangleCount} triângulos`, {
      description: `Elev: ${srf.stats.minElevation}-${srf.stats.maxElevation}m · Declividade média: ${srf.stats.avgSlope}%`,
    });
  };

  const generateAlignment = () => {
    const pts = [{ x: 0, y: 50 }, { x: 30, y: 55 }, { x: 60, y: 48 }, { x: 100, y: 52 }];
    const alg = createAlignment('Eixo Coletor', pts);
    setAlignment(alg);

    if (surface) {
      const elevations = alg.stations.map(s => ({
        station: s.station,
        elevation: surface.stats.meanElevation - 1.5 + Math.random() * 2,
      }));
      const prf = createProfile(alg, elevations);
      setProfile(prf);
    }

    toast.success(`Alignment criado: ${(alg.totalLength ?? 0).toFixed(1)}m · ${alg.curves.length} curvas`);
  };

  const calcEarthwork = () => {
    const sections: CrossSection[] = [];
    for (let sta = 0; sta <= 100; sta += 20) {
      sections.push({
        station: sta,
        points: [{ offset: -3, elevation: 0 }, { offset: -1, elevation: -1.5 }, { offset: 1, elevation: -1.5 }, { offset: 3, elevation: 0 }],
        cutArea: 2 + Math.random() * 3,
        fillArea: 0.5 + Math.random(),
        pipeDepth: 1.5,
      });
    }
    const res = calcularVolumesMovimentoTerra(sections);
    setEarthwork(res);
    if (res.length === 0) { toast.success('Nenhuma seção para calcular'); return; }
    const last = res[res.length - 1];
    toast.success(`Volumes: Corte ${(last.cutVolume ?? 0).toFixed(0)} m³ · Aterro ${(last.fillVolume ?? 0).toFixed(0)} m³`);
  };

  const exportXML = () => {
    const xml = exportLandXML(surface ? [surface] : [], alignment ? [alignment] : []);
    const blob = new Blob([xml], { type: 'text/xml' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'projeto_civil3d.xml';
    a.click();
    toast.success('LandXML exportado');
  };

  const importLandXML = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const result = parseLandXML(ev.target?.result as string);
        if (result.surfaces.length > 0) setSurface(result.surfaces[0]);
        if (result.alignments.length > 0) setAlignment(result.alignments[0]);
        toast.success(`Importado: ${result.surfaces.length} superfícies, ${result.alignments.length} alinhamentos`);
      } catch {
        toast.error('Erro ao parsear LandXML');
      }
    };
    reader.readAsText(file);
  };

  const addPoint = () => setPoints(p => [...p, { x: Math.random() * 100, y: Math.random() * 100, z: 95 + Math.random() * 15 }]);
  const removePoint = (idx: number) => setPoints(p => p.filter((_, i) => i !== idx));
  const updatePoint = (idx: number, field: keyof SurfacePoint, val: number) =>
    setPoints(p => p.map((pt, i) => i === idx ? { ...pt, [field]: val } : pt));

  return (
    <SidebarLayout>
      <div className="p-6 space-y-6 max-w-7xl mx-auto">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-mono font-bold tracking-tight text-foreground flex items-center gap-2">
              <Layers className="w-6 h-6 text-primary" />
              Civil3D — Ferramentas Avançadas
            </h1>
            <p className="text-sm text-muted-foreground mt-1 font-mono">
              TIN · Alinhamentos · Perfil Longitudinal · Movimento de Terra · LandXML
            </p>
          </div>
          <div className="flex gap-2">
            <label className="cursor-pointer">
              <input type="file" accept=".xml" onChange={importLandXML} className="hidden" />
              <Button variant="outline" size="sm" className="font-mono text-xs gap-1" asChild>
                <span><FileUp className="w-3 h-3" /> Importar LandXML</span>
              </Button>
            </label>
            <Button variant="outline" size="sm" onClick={exportXML} className="font-mono text-xs gap-1" disabled={!surface && !alignment}>
              <Download className="w-3 h-3" /> Exportar LandXML
            </Button>
          </div>
        </div>

        {/* Surface stats */}
        {surface && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {[
              { label: 'Pontos', value: surface.stats.pointCount },
              { label: 'Triângulos', value: surface.stats.triangleCount },
              { label: 'Elevação', value: `${surface.stats.minElevation} - ${surface.stats.maxElevation} m` },
              { label: 'Declividade Média', value: `${surface.stats.avgSlope}%` },
              { label: 'Área 3D', value: `${(surface.stats.area3D ?? 0).toFixed(0)} m²` },
            ].map(item => (
              <Card key={item.label}>
                <CardContent className="pt-3 pb-3 text-center">
                  <div className="font-mono text-base font-bold text-foreground">{item.value}</div>
                  <div className="text-[10px] font-mono text-muted-foreground uppercase">{item.label}</div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <Tabs defaultValue="surface" className="space-y-4">
          <TabsList className="font-mono text-xs">
            <TabsTrigger value="surface" className="gap-1"><Mountain className="w-3 h-3" />Superfície TIN</TabsTrigger>
            <TabsTrigger value="alignment" className="gap-1"><Route className="w-3 h-3" />Alinhamento</TabsTrigger>
            <TabsTrigger value="earthwork" className="gap-1"><Layers className="w-3 h-3" />Movimento de Terra</TabsTrigger>
          </TabsList>

          <TabsContent value="surface" className="space-y-3">
            <div className="flex justify-between">
              <Button size="sm" variant="outline" onClick={addPoint} className="font-mono text-xs gap-1">
                <Plus className="w-3 h-3" /> Ponto
              </Button>
              <Button size="sm" onClick={generateSurface} className="font-mono text-xs gap-1">
                Gerar TIN ({points.length} pts)
              </Button>
            </div>
            <div className="overflow-auto rounded border border-border">
              <table className="w-full text-xs font-mono">
                <thead className="bg-muted/50">
                  <tr>
                    {['#', 'X (E)', 'Y (N)', 'Z (Elev)', ''].map(h => (
                      <th key={h} className="px-3 py-2 text-left font-medium text-muted-foreground uppercase tracking-wider text-[10px]">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {points.map((pt, i) => (
                    <tr key={i} className="border-t border-border hover:bg-muted/30">
                      <td className="px-3 py-1.5 text-muted-foreground">{i + 1}</td>
                      {(['x', 'y', 'z'] as const).map(f => (
                        <td key={f} className="px-3 py-1.5">
                          <Input type="number" className="h-7 w-24 text-xs font-mono" value={pt[f]}
                            onChange={e => updatePoint(i, f, parseFloat(e.target.value) || 0)} />
                        </td>
                      ))}
                      <td className="px-3 py-1.5">
                        <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => removePoint(i)}>
                          <Trash2 className="w-3 h-3 text-muted-foreground" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </TabsContent>

          <TabsContent value="alignment" className="space-y-3">
            <Button size="sm" onClick={generateAlignment} className="font-mono text-xs gap-1">
              Gerar Alinhamento Exemplo
            </Button>
            {alignment && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-3">
                  <Card><CardContent className="pt-3 pb-3 text-center">
                    <div className="font-mono text-base font-bold">{(alignment.totalLength ?? 0).toFixed(1)} m</div>
                    <div className="text-[10px] font-mono text-muted-foreground uppercase">Comprimento</div>
                  </CardContent></Card>
                  <Card><CardContent className="pt-3 pb-3 text-center">
                    <div className="font-mono text-base font-bold">{alignment.stations.length}</div>
                    <div className="text-[10px] font-mono text-muted-foreground uppercase">Estações</div>
                  </CardContent></Card>
                  <Card><CardContent className="pt-3 pb-3 text-center">
                    <div className="font-mono text-base font-bold">{alignment.curves.length}</div>
                    <div className="text-[10px] font-mono text-muted-foreground uppercase">Curvas</div>
                  </CardContent></Card>
                </div>
                <div className="overflow-auto rounded border border-border">
                  <table className="w-full text-xs font-mono">
                    <thead className="bg-muted/50">
                      <tr>
                        {['Estaca', 'X', 'Y', 'Azimute', 'Raio'].map(h => (
                          <th key={h} className="px-3 py-2 text-left font-medium text-muted-foreground uppercase tracking-wider text-[10px]">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {alignment.stations.map((s, i) => (
                        <tr key={i} className="border-t border-border hover:bg-muted/30">
                          <td className="px-3 py-1.5 font-bold">{(s.station ?? 0).toFixed(2)}</td>
                          <td className="px-3 py-1.5">{(s.x ?? 0).toFixed(2)}</td>
                          <td className="px-3 py-1.5">{(s.y ?? 0).toFixed(2)}</td>
                          <td className="px-3 py-1.5">{(s.direction ?? 0).toFixed(1)}°</td>
                          <td className="px-3 py-1.5">{s.radius ? `${(s.radius ?? 0).toFixed(0)}m` : '∞'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="earthwork" className="space-y-3">
            <Button size="sm" onClick={calcEarthwork} className="font-mono text-xs gap-1">
              Calcular Volumes (Método das Áreas Médias)
            </Button>
            {earthwork.length > 0 && (
              <div className="overflow-auto rounded border border-border">
                <table className="w-full text-xs font-mono">
                  <thead className="bg-muted/50">
                    <tr>
                      {['Estaca', 'Área Corte (m²)', 'Área Aterro (m²)', 'Vol. Corte (m³)', 'Vol. Aterro (m³)', 'Saldo (m³)'].map(h => (
                        <th key={h} className="px-3 py-2 text-left font-medium text-muted-foreground uppercase tracking-wider text-[10px]">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {earthwork.map((e, i) => (
                      <tr key={i} className="border-t border-border hover:bg-muted/30">
                        <td className="px-3 py-1.5 font-bold">{e.station}</td>
                        <td className="px-3 py-1.5">{e.cutArea}</td>
                        <td className="px-3 py-1.5">{e.fillArea}</td>
                        <td className="px-3 py-1.5">{e.cutVolume}</td>
                        <td className="px-3 py-1.5">{e.fillVolume}</td>
                        <td className="px-3 py-1.5">
                          <span className={e.netVolume > 0 ? 'text-green-700' : 'text-destructive'}>{e.netVolume}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </SidebarLayout>
  );
}
