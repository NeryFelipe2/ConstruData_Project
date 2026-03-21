/**
 * PerfilLongitudinalPanel — Painel de perfil longitudinal integrado ao mapa
 * Permite selecionar trechos no mapa e visualizar o perfil em tempo real
 * Com exportação PNG/PDF e comparação de cenários
 */
import { useMemo, useState, useRef, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import {
  ComposedChart,
  Line,
  Area,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine,
  ReferenceArea,
  Label,
} from 'recharts';
import {
  Activity,
  Download,
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
  Maximize2,
  Minimize2,
  Eye,
  EyeOff,
  Layers,
  Settings,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { toast } from 'sonner';
import { useProjectStore } from '@/store/useProjectStore';
import type { RawTrecho, TrechoCalculado } from '@/types/core';

// ════════════════════════════════════════════════════════════════════════════
// Types
// ════════════════════════════════════════════════════════════════════════════

export interface ProfilePoint {
  distancia: number;
  cotaTerreno: number;
  cotaColetor: number;
  cotaCoroa: number;
  laminaDagua?: number;
  nodeId: string;
  diametro: number;
  declividade: number;
  profundidade: number;
  trecho?: RawTrecho | TrechoCalculado;
  isPV: boolean;
}

export interface PerfilLongitudinalPanelProps {
  trechosSelecionados: (RawTrecho | TrechoCalculado)[];
  onClose: () => void;
  className?: string;
}

// ════════════════════════════════════════════════════════════════════════════
// Helpers
// ════════════════════════════════════════════════════════════════════════════

function buildProfileData(trechos: (RawTrecho | TrechoCalculado)[]): ProfilePoint[] {
  if (trechos.length === 0) return [];

  const points: ProfilePoint[] = [];
  let distanciaAcumulada = 0;

  // Ordenar trechos por sequência hidráulica (jusante de um = montante do próximo)
  const ordered = [...trechos];
  for (let i = 1; i < ordered.length; i++) {
    for (let j = i; j > 0; j--) {
      const prev = ordered[j - 1];
      const curr = ordered[j];
      if (prev.jusante === curr.montante) {
        [ordered[j - 1], ordered[j]] = [ordered[j], ordered[j - 1]];
      }
    }
  }

  ordered.forEach((trecho, idx) => {
    const isLast = idx === ordered.length - 1;
    const extensao = trecho.extensao || 0;
    const dn = trecho.dn || 200;
    const declividade = trecho.declividade || 0;
    
    // PV Montante
    if (idx === 0) {
      const cotaTerrenoMont = trecho.cotaTerrenoMontante || 0;
      const cotaFundoMont = trecho.cotaFundoMontante || 0;
      const profundidade = cotaTerrenoMont - cotaFundoMont;
      
      points.push({
        distancia: distanciaAcumulada,
        cotaTerreno: cotaTerrenoMont,
        cotaColetor: cotaFundoMont,
        cotaCoroa: cotaFundoMont + (dn / 1000),
        laminaDagua: cotaFundoMont + (dn / 1000) * 0.5,
        nodeId: trecho.montante,
        diametro: dn,
        declividade,
        profundidade,
        trecho,
        isPV: true,
      });
    }

    // PV Jusante
    const cotaTerrenoJus = trecho.cotaTerrenoJusante || 0;
    const cotaFundoJus = trecho.cotaFundoJusante || 0;
    const profundidadeJus = cotaTerrenoJus - cotaFundoJus;
    
    distanciaAcumulada += extensao;
    
    points.push({
      distancia: distanciaAcumulada,
      cotaTerreno: cotaTerrenoJus,
      cotaColetor: cotaFundoJus,
      cotaCoroa: cotaFundoJus + (dn / 1000),
      laminaDagua: cotaFundoJus + (dn / 1000) * 0.5,
      nodeId: trecho.jusante,
      diametro: dn,
      declividade,
      profundidade: profundidadeJus,
      trecho,
      isPV: true,
    });
  });

  return points;
}

function formatDistance(m: number): string {
  if (m >= 1000) return `${(m / 1000).toFixed(2)} km`;
  return `${m.toFixed(1)} m`;
}

function formatCota(m: number): string {
  return m.toFixed(3);
}

// ════════════════════════════════════════════════════════════════════════════
// Component
// ════════════════════════════════════════════════════════════════════════════

export function PerfilLongitudinalPanel({
  trechosSelecionados,
  onClose,
  className,
}: PerfilLongitudinalPanelProps) {
  const { trechosCalculados, dadosBrutos } = useProjectStore();
  const [expanded, setExpanded] = useState(true);
  const [showTerrain, setShowTerrain] = useState(true);
  const [showPipe, setShowPipe] = useState(true);
  const [showCrown, setShowCrown] = useState(true);
  const [showWater, setShowWater] = useState(true);
  const [zoomY, setZoomY] = useState({ min: 'auto', max: 'auto' });
  const chartRef = useRef<HTMLDivElement>(null);

  const profileData = useMemo(() => {
    return buildProfileData(trechosSelecionados);
  }, [trechosSelecionados]);

  const stats = useMemo(() => {
    if (profileData.length === 0) return null;
    
    const distancias = profileData.map(p => p.distancia);
    const cotasTerreno = profileData.map(p => p.cotaTerreno);
    const cotasColetor = profileData.map(p => p.cotaColetor);
    
    const extensaoTotal = Math.max(...distancias) - Math.min(distancias);
    const cotaMaxTerreno = Math.max(...cotasTerreno);
    const cotaMinTerreno = Math.min(...cotasTerreno);
    const cotaMaxColetor = Math.max(...cotasColetor);
    const cotaMinColetor = Math.min(...cotasColetor);
    
    const declividadeMedia = profileData.reduce((acc, p) => acc + p.declividade, 0) / profileData.length;
    const profundidadeMedia = profileData.reduce((acc, p) => acc + p.profundidade, 0) / profileData.length;
    
    const dnUnicos = new Set(profileData.map(p => p.diametro));
    
    return {
      extensaoTotal,
      cotaMaxTerreno,
      cotaMinTerreno,
      desnivelTerreno: cotaMaxTerreno - cotaMinTerreno,
      cotaMaxColetor,
      cotaMinColetor,
      desnivelColetor: cotaMaxColetor - cotaMinColetor,
      declividadeMedia,
      profundidadeMedia,
      dnUnicos: Array.from(dnUnicos),
      pvCount: profileData.filter(p => p.isPV).length,
    };
  }, [profileData]);

  const handleExportPNG = useCallback(async () => {
    if (!chartRef.current) return;
    
    toast.info('Gerando PNG do perfil...');
    
    try {
      // Em produção, usaria html2canvas ou similar
      const svg = chartRef.current.querySelector('svg');
      if (!svg) {
        toast.error('SVG não encontrado');
        return;
      }
      
      const svgData = new XMLSerializer().serializeToString(svg);
      const blob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      
      const link = document.createElement('a');
      link.href = url;
      link.download = `perfil_longitudinal_${new Date().toISOString().slice(0, 10)}.svg`;
      link.click();
      
      URL.revokeObjectURL(url);
      toast.success('Perfil exportado como SVG');
    } catch (err) {
      console.error(err);
      toast.error('Erro ao exportar perfil');
    }
  }, []);

  const handleExportPDF = useCallback(async () => {
    toast.info('Gerando PDF do perfil...');
    
    try {
      const printWindow = window.open('', '_blank');
      if (!printWindow) {
        toast.error('Bloqueio de popup detectado');
        return;
      }
      
      const svg = chartRef.current?.querySelector('svg');
      const svgData = svg ? new XMLSerializer().serializeToString(svg) : '';
      
      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Perfil Longitudinal</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 20px; }
            h1 { font-size: 18px; margin-bottom: 10px; }
            .stats { font-size: 12px; margin-bottom: 20px; }
            svg { max-width: 100%; height: auto; }
          </style>
        </head>
        <body>
          <h1>Perfil Longitudinal</h1>
          <div class="stats">
            ${stats ? `
              <p><strong>Extensão:</strong> ${formatDistance(stats.extensaoTotal)}</p>
              <p><strong>PVs:</strong> ${stats.pvCount}</p>
              <p><strong>DN(s):</strong> ${stats.dnUnicos.join(', ')} mm</p>
              <p><strong>Declividade média:</strong> ${(stats.declividadeMedia * 100).toFixed(3)}%</p>
            ` : ''}
          </div>
          ${svgData}
        </body>
        </html>
      `);
      
      printWindow.document.close();
      printWindow.print();
      
      toast.success('PDF gerado');
    } catch (err) {
      console.error(err);
      toast.error('Erro ao exportar PDF');
    }
  }, [stats]);

  if (trechosSelecionados.length === 0) {
    return (
      <Card className={`border-l-4 border-l-blue-500 ${className}`}>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Activity className="h-4 w-4" />
            Perfil Longitudinal
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-xs">
            Selecione trechos no mapa para visualizar o perfil longitudinal
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={`border-l-4 border-l-blue-500 ${className}`}>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Activity className="h-4 w-4" />
            Perfil Longitudinal
            <Badge variant="outline" className="text-[10px]">
              {trechosSelecionados.length} trecho(s)
            </Badge>
          </CardTitle>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={onClose}
            >
              <EyeOff className="h-3 w-3" />
            </Button>
          </div>
        </div>
      </CardHeader>
      
      {expanded && (
        <CardContent className="space-y-3">
          {/* Stats */}
          {stats && (
            <div className="grid grid-cols-4 gap-2 text-[10px]">
              <div className="bg-muted/30 rounded p-2">
                <div className="text-muted-foreground">Extensão</div>
                <div className="font-mono font-semibold">{formatDistance(stats.extensaoTotal)}</div>
              </div>
              <div className="bg-muted/30 rounded p-2">
                <div className="text-muted-foreground">PVs</div>
                <div className="font-mono font-semibold">{stats.pvCount}</div>
              </div>
              <div className="bg-muted/30 rounded p-2">
                <div className="text-muted-foreground">DN(s)</div>
                <div className="font-mono font-semibold">{stats.dnUnicos.join(', ')} mm</div>
              </div>
              <div className="bg-muted/30 rounded p-2">
                <div className="text-muted-foreground">Decliv. média</div>
                <div className="font-mono font-semibold">{(stats.declividadeMedia * 100).toFixed(3)}%</div>
              </div>
            </div>
          )}

          {/* Chart */}
          <div ref={chartRef} className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={profileData} margin={{ top: 10, right: 30, left: 0, bottom: 40 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#374151" opacity={0.5} />
                <XAxis
                  dataKey="distancia"
                  type="number"
                  domain={['auto', 'auto']}
                  tickFormatter={formatDistance}
                  label={{ value: 'Distância', position: 'insideBottom', offset: -10 }}
                  tick={{ fontSize: 10 }}
                />
                <YAxis
                  yAxisId="left"
                  domain={[stats ? Math.floor(stats.cotaMinColetor - 1) : 'auto', stats ? Math.ceil(stats.cotaMaxTerreno + 1) : 'auto']}
                  label={{ value: 'Cota (m)', angle: -90, position: 'insideLeft' }}
                  tick={{ fontSize: 10 }}
                  tickFormatter={formatCota}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[0, 'auto']}
                  label={{ value: 'Prof. (m)', angle: 90, position: 'insideRight' }}
                  tick={{ fontSize: 10 }}
                  hide
                />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const data = payload[0].payload as ProfilePoint;
                    return (
                      <div className="bg-background border rounded-md p-2 text-[10px] shadow-lg">
                        <div className="font-semibold mb-1">{data.nodeId}</div>
                        <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
                          <span className="text-muted-foreground">Distância:</span>
                          <span className="font-mono text-right">{formatDistance(data.distancia)}</span>
                          <span className="text-muted-foreground">CT:</span>
                          <span className="font-mono text-right">{formatCota(data.cotaTerreno)} m</span>
                          <span className="text-muted-foreground">CF:</span>
                          <span className="font-mono text-right">{formatCota(data.cotaColetor)} m</span>
                          <span className="text-muted-foreground">DN:</span>
                          <span className="font-mono text-right">{data.diametro} mm</span>
                          <span className="text-muted-foreground">Prof.:</span>
                          <span className="font-mono text-right">{data.profundidade.toFixed(2)} m</span>
                          <span className="text-muted-foreground">Decliv.:</span>
                          <span className="font-mono text-right">{(data.declividade * 100).toFixed(3)}%</span>
                        </div>
                      </div>
                    );
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '10px' }} />
                
                {showTerrain && (
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="cotaTerreno"
                    name="Terreno"
                    stroke="#16a34a"
                    fill="#16a34a"
                    fillOpacity={0.1}
                    strokeWidth={2}
                    dot={false}
                  />
                )}
                
                {showPipe && (
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="cotaColetor"
                    name="Inverso"
                    stroke="#0ea5e9"
                    fill="#0ea5e9"
                    fillOpacity={0.2}
                    strokeWidth={2}
                    dot={false}
                  />
                )}
                
                {showCrown && (
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="cotaCoroa"
                    name="Coroa"
                    stroke="#8b5cf6"
                    strokeWidth={1.5}
                    strokeDasharray="4 2"
                    dot={false}
                  />
                )}
                
                {showWater && (
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="laminaDagua"
                    name="Lâmina d'água"
                    stroke="#3b82f6"
                    strokeWidth={1}
                    dot={false}
                  />
                )}

                {/* PV markers */}
                <ReferenceLine
                  yAxisId="left"
                  segment={[
                    { x: profileData[0]?.distancia, y: stats?.cotaMinColetor },
                    { x: profileData[0]?.distancia, y: stats?.cotaMaxTerreno },
                  ]}
                  stroke="#6b7280"
                  strokeWidth={1}
                  strokeDasharray="2 2"
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {/* Controls */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Button
                variant={showTerrain ? 'default' : 'outline'}
                size="sm"
                className="h-7 text-[10px]"
                onClick={() => setShowTerrain(!showTerrain)}
              >
                <Layers className="h-3 w-3 mr-1" />
                Terreno
              </Button>
              <Button
                variant={showPipe ? 'default' : 'outline'}
                size="sm"
                className="h-7 text-[10px]"
                onClick={() => setShowPipe(!showPipe)}
              >
                <TrendingUp className="h-3 w-3 mr-1" />
                Tubo
              </Button>
              <Button
                variant={showCrown ? 'default' : 'outline'}
                size="sm"
                className="h-7 text-[10px]"
                onClick={() => setShowCrown(!showCrown)}
              >
                Coroa
              </Button>
              <Button
                variant={showWater ? 'default' : 'outline'}
                size="sm"
                className="h-7 text-[10px]"
                onClick={() => setShowWater(!showWater)}
              >
                Água
              </Button>
            </div>

            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-[10px]"
                onClick={() => setZoomY({ min: stats ? Math.floor(stats.cotaMinColetor - 1) : 'auto', max: stats ? Math.ceil(stats.cotaMaxTerreno + 1) : 'auto' })}
              >
                <ZoomIn className="h-3 w-3 mr-1" />
                Zoom Y
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-[10px]"
                onClick={handleExportPNG}
              >
                <Download className="h-3 w-3 mr-1" />
                PNG
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-[10px]"
                onClick={handleExportPDF}
              >
                PDF
              </Button>
            </div>
          </div>

          {/* Trechos list */}
          <ScrollArea className="h-[120px] w-full rounded-md border">
            <div className="p-2 space-y-1">
              {trechosSelecionados.map((trecho, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between text-[10px] p-1.5 rounded hover:bg-muted/50"
                >
                  <div className="font-mono">
                    {trecho.montante} → {trecho.jusante}
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <span>{trecho.extensao?.toFixed(2) || '0.00'} m</span>
                    <span className="w-px h-3 bg-border" />
                    <span>DN {trecho.dn || 200}</span>
                    <span className="w-px h-3 bg-border" />
                    <span>{((trecho.declividade || 0) * 100).toFixed(3)}%</span>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        </CardContent>
      )}
    </Card>
  );
}

export default PerfilLongitudinalPanel;
