/**
 * Perfil Longitudinal Interativo — Rede de Esgoto
 * Shows terrain and pipe invert elevations with exaggerated vertical scale.
 * SVG-based for full interactivity (hover, zoom, pan).
 */
import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import {
  ZoomIn, ZoomOut, RotateCcw, Maximize2, Layers, Ruler,
  ArrowDownToLine, TrendingDown, Droplets, Download
} from 'lucide-react';
import type { TrechoRede, TrechoCalculado } from '@/lib/engines/engineeringTypes';

interface ProfileNode {
  id: string;
  distAcum: number;         // cumulative horizontal distance (m)
  cotaTerreno: number;       // terrain elevation
  cotaFundo: number;         // pipe invert elevation
  profundidade: number;      // depth = cotaTerreno - cotaFundo
  dn: number;                // pipe diameter (m)
  extensaoTrecho: number;    // length of segment arriving at this node
  material: string;
  nomeRua: string;
  declividade: number;
}

function buildProfileNodes(trechos: TrechoRede[]): ProfileNode[] {
  if (trechos.length === 0) return [];

  const nodes: ProfileNode[] = [];
  let distAcum = 0;

  // First node = upstream of first segment
  const first = trechos[0];
  nodes.push({
    id: first.montante,
    distAcum: 0,
    cotaTerreno: first.cotaTerrenoMontante,
    cotaFundo: first.cotaFundoMontante,
    profundidade: first.cotaTerrenoMontante - first.cotaFundoMontante,
    dn: first.dn,
    extensaoTrecho: 0,
    material: first.material,
    nomeRua: first.nomeRua,
    declividade: first.declividade,
  });

  for (const t of trechos) {
    distAcum += t.extensao;
    nodes.push({
      id: t.jusante,
      distAcum,
      cotaTerreno: t.cotaTerrenoJusante,
      cotaFundo: t.cotaFundoJusante,
      profundidade: t.cotaTerrenoJusante - t.cotaFundoJusante,
      dn: t.dn,
      extensaoTrecho: t.extensao,
      material: t.material,
      nomeRua: t.nomeRua,
      declividade: t.declividade,
    });
  }

  return nodes;
}

interface Props {
  trechos: (TrechoRede | TrechoCalculado)[];
}

export function LongitudinalProfile({ trechos }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [verticalExaggeration, setVerticalExaggeration] = useState(10);
  const [hoveredNode, setHoveredNode] = useState<number | null>(null);
  const [showPipe, setShowPipe] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [panOffset, setPanOffset] = useState(0);
  const [zoom, setZoom] = useState(1);

  const nodes = useMemo(() => buildProfileNodes(trechos), [trechos]);

  if (nodes.length < 2) {
    return (
      <Card className="p-8 text-center text-muted-foreground">
        <Layers className="w-10 h-10 mx-auto mb-2 opacity-30" />
        <p className="text-sm">Carregue pelo menos 2 trechos para visualizar o perfil longitudinal.</p>
      </Card>
    );
  }

  // Dimensions
  const MARGIN = { top: 60, right: 40, bottom: 120, left: 80 };
  const WIDTH = 900;
  const HEIGHT = 500;
  const plotW = WIDTH - MARGIN.left - MARGIN.right;
  const plotH = HEIGHT - MARGIN.top - MARGIN.bottom;

  // Scales
  const maxDist = nodes[nodes.length - 1].distAcum;
  const allElevations = nodes.flatMap(n => [n.cotaTerreno, n.cotaFundo]);
  const minElev = Math.min(...allElevations);
  const maxElev = Math.max(...allElevations);
  const elevRange = maxElev - minElev || 1;
  const elevPadding = elevRange * 0.15;

  const xScale = (d: number) => MARGIN.left + ((d - panOffset) / maxDist) * plotW * zoom;
  const yScale = (elev: number) => MARGIN.top + plotH - ((elev - (minElev - elevPadding)) / (elevRange + 2 * elevPadding)) * plotH;

  // Terrain path
  const terrainPath = nodes.map((n, i) => `${i === 0 ? 'M' : 'L'}${(xScale(n.distAcum) ?? 0).toFixed(1)},${(yScale(n.cotaTerreno) ?? 0).toFixed(1)}`).join(' ');
  const terrainFill = terrainPath + ` L${(xScale(nodes[nodes.length - 1].distAcum) ?? 0).toFixed(1)},${(yScale(minElev - elevPadding) ?? 0).toFixed(1)} L${(xScale(0) ?? 0).toFixed(1)},${(yScale(minElev - elevPadding) ?? 0).toFixed(1)} Z`;

  // Pipe invert path
  const pipePath = nodes.map((n, i) => `${i === 0 ? 'M' : 'L'}${(xScale(n.distAcum) ?? 0).toFixed(1)},${(yScale(n.cotaFundo) ?? 0).toFixed(1)}`).join(' ');

  // Grid lines
  const gridElevStep = elevRange > 20 ? 5 : elevRange > 5 ? 1 : 0.5;
  const gridElevs: number[] = [];
  for (let e = Math.floor((minElev - elevPadding) / gridElevStep) * gridElevStep; e <= maxElev + elevPadding; e += gridElevStep) {
    gridElevs.push(e);
  }

  const gridDistStep = maxDist > 1000 ? 200 : maxDist > 500 ? 100 : maxDist > 100 ? 50 : 10;
  const gridDists: number[] = [];
  for (let d = 0; d <= maxDist; d += gridDistStep) {
    gridDists.push(d);
  }

  const handleExportSVG = () => {
    const svgEl = containerRef.current?.querySelector('svg');
    if (!svgEl) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgEl);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `perfil_longitudinal_${new Date().toISOString().split('T')[0]}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Controls */}
      <Card className="p-3">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <Label className="text-xs whitespace-nowrap">Exagero Vertical:</Label>
            <Slider
              value={[verticalExaggeration]}
              onValueChange={([v]) => setVerticalExaggeration(v)}
              min={1} max={50} step={1}
              className="w-32"
            />
            <Badge variant="outline" className="text-xs tabular-nums">{verticalExaggeration}x</Badge>
          </div>

          <Separator orientation="vertical" className="h-6" />

          <div className="flex items-center gap-1">
            <Button variant={showPipe ? "default" : "outline"} size="sm" className="h-7 text-xs gap-1" onClick={() => setShowPipe(!showPipe)}>
              <ArrowDownToLine className="w-3 h-3" /> Coletor
            </Button>
            <Button variant={showLabels ? "default" : "outline"} size="sm" className="h-7 text-xs gap-1" onClick={() => setShowLabels(!showLabels)}>
              <Ruler className="w-3 h-3" /> Cotas
            </Button>
            <Button variant={showGrid ? "default" : "outline"} size="sm" className="h-7 text-xs gap-1" onClick={() => setShowGrid(!showGrid)}>
              <Layers className="w-3 h-3" /> Grade
            </Button>
          </div>

          <Separator orientation="vertical" className="h-6" />

          <div className="flex items-center gap-1">
            <Button variant="outline" size="sm" className="h-7 w-7 p-0" onClick={() => setZoom(z => Math.min(z * 1.3, 5))}>
              <ZoomIn className="w-3.5 h-3.5" />
            </Button>
            <Button variant="outline" size="sm" className="h-7 w-7 p-0" onClick={() => setZoom(z => Math.max(z / 1.3, 0.5))}>
              <ZoomOut className="w-3.5 h-3.5" />
            </Button>
            <Button variant="outline" size="sm" className="h-7 w-7 p-0" onClick={() => { setZoom(1); setPanOffset(0); }}>
              <RotateCcw className="w-3.5 h-3.5" />
            </Button>
          </div>

          <Button variant="outline" size="sm" className="h-7 text-xs gap-1 ml-auto" onClick={handleExportSVG}>
            <Download className="w-3 h-3" /> SVG
          </Button>
        </div>
      </Card>

      {/* Profile SVG */}
      <Card className="overflow-hidden" ref={containerRef}>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <TrendingDown className="w-4 h-4" /> Perfil Longitudinal — {nodes.length - 1} trechos · {(maxDist ?? 0).toFixed(0)} m
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <svg
            width={Math.max(WIDTH, plotW * zoom + MARGIN.left + MARGIN.right)}
            height={HEIGHT}
            className="bg-card"
          >
            {/* Grid */}
            {showGrid && (
              <g opacity={0.15}>
                {gridElevs.map(e => (
                  <line key={`ge-${e}`} x1={MARGIN.left} x2={WIDTH - MARGIN.right} y1={yScale(e)} y2={yScale(e)} stroke="currentColor" strokeDasharray="4 4" />
                ))}
                {gridDists.map(d => (
                  <line key={`gd-${d}`} x1={xScale(d)} x2={xScale(d)} y1={MARGIN.top} y2={HEIGHT - MARGIN.bottom} stroke="currentColor" strokeDasharray="4 4" />
                ))}
              </g>
            )}

            {/* Terrain fill */}
            <path d={terrainFill} fill="hsl(var(--muted))" opacity={0.4} />

            {/* Terrain line */}
            <path d={terrainPath} fill="none" stroke="hsl(35, 80%, 50%)" strokeWidth={2.5} strokeLinejoin="round" />

            {/* Pipe invert line */}
            {showPipe && (
              <path d={pipePath} fill="none" stroke="hsl(var(--primary))" strokeWidth={2} strokeLinejoin="round" />
            )}

            {/* Pipe diameter visualization */}
            {showPipe && nodes.map((n, i) => {
              if (i === 0) return null;
              const prev = nodes[i - 1];
              const x1 = xScale(prev.distAcum);
              const x2 = xScale(n.distAcum);
              const y1Top = yScale(prev.cotaFundo + prev.dn);
              const y2Top = yScale(n.cotaFundo + n.dn);
              return (
                <path
                  key={`pipe-${i}`}
                  d={`M${(x1 ?? 0).toFixed(1)},${(y1Top ?? 0).toFixed(1)} L${(x2 ?? 0).toFixed(1)},${(y2Top ?? 0).toFixed(1)}`}
                  fill="none"
                  stroke="hsl(var(--primary))"
                  strokeWidth={1}
                  strokeDasharray="6 3"
                  opacity={0.5}
                />
              );
            })}

            {/* Depth hatching lines (vertical from terrain to pipe) */}
            {nodes.map((n, i) => (
              <line
                key={`depth-${i}`}
                x1={xScale(n.distAcum)} x2={xScale(n.distAcum)}
                y1={yScale(n.cotaTerreno)} y2={yScale(n.cotaFundo)}
                stroke="hsl(var(--muted-foreground))"
                strokeWidth={1}
                strokeDasharray="3 3"
                opacity={0.3}
              />
            ))}

            {/* Node points — terrain */}
            {nodes.map((n, i) => (
              <g key={`nt-${i}`}>
                <circle
                  cx={xScale(n.distAcum)} cy={yScale(n.cotaTerreno)} r={hoveredNode === i ? 6 : 4}
                  fill="hsl(35, 80%, 50%)" stroke="hsl(var(--card))" strokeWidth={2}
                  className="cursor-pointer transition-all"
                  onMouseEnter={() => setHoveredNode(i)}
                  onMouseLeave={() => setHoveredNode(null)}
                />
              </g>
            ))}

            {/* Node points — pipe invert */}
            {showPipe && nodes.map((n, i) => (
              <circle
                key={`np-${i}`}
                cx={xScale(n.distAcum)} cy={yScale(n.cotaFundo)} r={hoveredNode === i ? 5 : 3}
                fill="hsl(var(--primary))" stroke="hsl(var(--card))" strokeWidth={2}
                className="cursor-pointer transition-all"
                onMouseEnter={() => setHoveredNode(i)}
                onMouseLeave={() => setHoveredNode(null)}
              />
            ))}

            {/* Labels */}
            {showLabels && nodes.map((n, i) => (
              <g key={`label-${i}`}>
                {/* Node ID */}
                <text x={xScale(n.distAcum)} y={HEIGHT - MARGIN.bottom + 14} textAnchor="middle" fontSize={9} fontWeight="bold" fill="currentColor">
                  {n.id}
                </text>
                {/* Terrain elevation */}
                <text x={xScale(n.distAcum)} y={HEIGHT - MARGIN.bottom + 26} textAnchor="middle" fontSize={8} fill="hsl(35, 80%, 50%)">
                  CT {(n.cotaTerreno ?? 0).toFixed(2)}
                </text>
                {/* Invert elevation */}
                <text x={xScale(n.distAcum)} y={HEIGHT - MARGIN.bottom + 37} textAnchor="middle" fontSize={8} fill="hsl(var(--primary))">
                  CF {(n.cotaFundo ?? 0).toFixed(2)}
                </text>
                {/* Depth */}
                <text x={xScale(n.distAcum)} y={HEIGHT - MARGIN.bottom + 48} textAnchor="middle" fontSize={7} fill="hsl(var(--muted-foreground))">
                  h={(n.profundidade ?? 0).toFixed(2)}m
                </text>
                {/* Distance */}
                {i > 0 && (
                  <text
                    x={(xScale(nodes[i - 1].distAcum) + xScale(n.distAcum)) / 2}
                    y={HEIGHT - MARGIN.bottom + 62}
                    textAnchor="middle" fontSize={7} fill="hsl(var(--muted-foreground))"
                  >
                    L={(n.extensaoTrecho ?? 0).toFixed(1)}m
                  </text>
                )}
                {/* DN label between nodes */}
                {i > 0 && (
                  <text
                    x={(xScale(nodes[i - 1].distAcum) + xScale(n.distAcum)) / 2}
                    y={(yScale(nodes[i - 1].cotaFundo) + yScale(n.cotaFundo)) / 2 - 8}
                    textAnchor="middle" fontSize={8} fontWeight="bold" fill="hsl(var(--primary))"
                  >
                    DN{Math.round(n.dn * 1000)}
                  </text>
                )}
                {/* Slope label */}
                {i > 0 && (
                  <text
                    x={(xScale(nodes[i - 1].distAcum) + xScale(n.distAcum)) / 2}
                    y={(yScale(nodes[i - 1].cotaFundo) + yScale(n.cotaFundo)) / 2 + 4}
                    textAnchor="middle" fontSize={7} fill="hsl(var(--muted-foreground))"
                  >
                    i={((n.declividade * 100) ?? 0).toFixed(2)}%
                  </text>
                )}
              </g>
            ))}

            {/* Y axis labels */}
            {gridElevs.filter((_, i) => i % 2 === 0).map(e => (
              <text key={`ya-${e}`} x={MARGIN.left - 6} y={yScale(e) + 3} textAnchor="end" fontSize={8} fill="hsl(var(--muted-foreground))">
                {(e ?? 0).toFixed(1)}
              </text>
            ))}

            {/* X axis labels */}
            {gridDists.map(d => (
              <text key={`xa-${d}`} x={xScale(d)} y={HEIGHT - MARGIN.bottom + 74} textAnchor="middle" fontSize={7} fill="hsl(var(--muted-foreground))">
                {d}m
              </text>
            ))}

            {/* Axis titles */}
            <text x={MARGIN.left - 50} y={HEIGHT / 2} textAnchor="middle" fontSize={9} fill="hsl(var(--muted-foreground))" transform={`rotate(-90, ${MARGIN.left - 50}, ${HEIGHT / 2})`}>
              Cota (m)
            </text>
            <text x={MARGIN.left + plotW / 2} y={HEIGHT - 5} textAnchor="middle" fontSize={9} fill="hsl(var(--muted-foreground))">
              Distância Acumulada (m)
            </text>

            {/* Legend */}
            <g transform={`translate(${MARGIN.left + 10}, ${MARGIN.top + 10})`}>
              <rect x={-5} y={-12} width={180} height={50} rx={4} fill="hsl(var(--card))" stroke="hsl(var(--border))" opacity={0.9} />
              <line x1={0} x2={20} y1={0} y2={0} stroke="hsl(35, 80%, 50%)" strokeWidth={2.5} />
              <text x={25} y={3} fontSize={9} fill="currentColor">Terreno Natural</text>
              <line x1={0} x2={20} y1={16} y2={16} stroke="hsl(var(--primary))" strokeWidth={2} />
              <text x={25} y={19} fontSize={9} fill="currentColor">Greide do Coletor</text>
              <line x1={0} x2={20} y1={32} y2={32} stroke="hsl(var(--primary))" strokeWidth={1} strokeDasharray="6 3" />
              <text x={25} y={35} fontSize={9} fill="currentColor">Geratriz Superior</text>
            </g>

            {/* Hover tooltip */}
            {hoveredNode !== null && (
              <g>
                <rect
                  x={xScale(nodes[hoveredNode].distAcum) + 10}
                  y={yScale(nodes[hoveredNode].cotaTerreno) - 80}
                  width={170} height={72} rx={6}
                  fill="hsl(var(--popover))" stroke="hsl(var(--border))" strokeWidth={1}
                  filter="drop-shadow(0 2px 4px rgba(0,0,0,0.15))"
                />
                {[
                  `PV: ${nodes[hoveredNode].id}`,
                  `CT: ${(nodes[hoveredNode].cotaTerreno ?? 0).toFixed(2)} m`,
                  `CF: ${(nodes[hoveredNode].cotaFundo ?? 0).toFixed(2)} m`,
                  `Prof: ${(nodes[hoveredNode].profundidade ?? 0).toFixed(2)} m`,
                  `Dist: ${(nodes[hoveredNode].distAcum ?? 0).toFixed(1)} m`,
                ].map((text, j) => (
                  <text
                    key={j}
                    x={xScale(nodes[hoveredNode!].distAcum) + 18}
                    y={yScale(nodes[hoveredNode!].cotaTerreno) - 80 + 15 + j * 12}
                    fontSize={9}
                    fontWeight={j === 0 ? 'bold' : 'normal'}
                    fill="hsl(var(--popover-foreground))"
                  >
                    {text}
                  </text>
                ))}
              </g>
            )}
          </svg>
        </CardContent>
      </Card>

      {/* Summary table below */}
      <Card className="p-3">
        <h4 className="text-xs font-semibold mb-2 flex items-center gap-1.5">
          <Ruler className="w-3.5 h-3.5" /> Resumo do Perfil
        </h4>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
          <div className="p-2 bg-muted/20 rounded">
            <span className="text-muted-foreground">Extensão Total</span>
            <div className="font-bold">{(maxDist ?? 0).toFixed(1)} m</div>
          </div>
          <div className="p-2 bg-muted/20 rounded">
            <span className="text-muted-foreground">Cota Máx. Terreno</span>
            <div className="font-bold">{(maxElev ?? 0).toFixed(2)} m</div>
          </div>
          <div className="p-2 bg-muted/20 rounded">
            <span className="text-muted-foreground">Cota Mín. Fundo</span>
            <div className="font-bold">{(minElev ?? 0).toFixed(2)} m</div>
          </div>
          <div className="p-2 bg-muted/20 rounded">
            <span className="text-muted-foreground">Desnível</span>
            <div className="font-bold">{((nodes[0].cotaTerreno - nodes[nodes.length - 1].cotaTerreno) ?? 0).toFixed(2)} m</div>
          </div>
          <div className="p-2 bg-muted/20 rounded">
            <span className="text-muted-foreground">Prof. Máxima</span>
            <div className="font-bold">{Math.max(...nodes.map(n => n.profundidade)).toFixed(2)} m</div>
          </div>
        </div>
      </Card>
    </div>
  );
}
