// ============================================================================
// DeckGLOverlay — WebGL map overlay using deck.gl for high-performance rendering
// Renders 100k+ pipes (PathLayer) and nodes (ScatterplotLayer) on Leaflet maps
// ============================================================================

import { useEffect, useRef, useMemo, useState, useCallback } from 'react';
import { Deck } from '@deck.gl/core';
import { PathLayer, ScatterplotLayer } from '@deck.gl/layers';
import type { TrechoRede } from '@/lib/engines/engineeringTypes';

// ── UTM → WGS84 conversion (south hemisphere) ──
function utmToLatLon(easting: number, northing: number, zone: number = 23): [number, number] {
  const k0 = 0.9996;
  const a = 6378137.0;
  const eccSquared = 0.00669438;
  const eccPrimeSquared = eccSquared / (1.0 - eccSquared);
  const x = easting - 500000.0;
  const y = northing - 10000000.0;
  const M = y / k0;
  const mu = M / (a * (1 - eccSquared / 4 - 3 * eccSquared ** 2 / 64 - 5 * eccSquared ** 3 / 256));
  const e1 = (1 - Math.sqrt(1 - eccSquared)) / (1 + Math.sqrt(1 - eccSquared));
  const phi1 = mu
    + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu)
    + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu)
    + (151 * e1 ** 3 / 96) * Math.sin(6 * mu);
  const N1 = a / Math.sqrt(1 - eccSquared * Math.sin(phi1) ** 2);
  const T1 = Math.tan(phi1) ** 2;
  const C1 = eccPrimeSquared * Math.cos(phi1) ** 2;
  const R1 = a * (1 - eccSquared) / (1 - eccSquared * Math.sin(phi1) ** 2) ** 1.5;
  const D = x / (N1 * k0);
  const latRad = phi1 - (N1 * Math.tan(phi1) / R1) * (
    D ** 2 / 2
    - (5 + 3 * T1 + 10 * C1 - 4 * C1 ** 2 - 9 * eccPrimeSquared) * D ** 4 / 24
    + (61 + 90 * T1 + 298 * C1 + 45 * T1 ** 2 - 252 * eccPrimeSquared - 3 * C1 ** 2) * D ** 6 / 720
  );
  const lon0Rad = ((zone - 1) * 6 - 180 + 3) * Math.PI / 180;
  const lonRad = lon0Rad + (
    D
    - (1 + 2 * T1 + C1) * D ** 3 / 6
    + (5 - 2 * C1 + 28 * T1 - 3 * C1 ** 2 + 8 * eccPrimeSquared + 24 * T1 ** 2) * D ** 5 / 120
  ) / Math.cos(phi1);
  return [latRad * 180 / Math.PI, lonRad * 180 / Math.PI];
}

// ── Status colors ──
const EXEC_COLORS: Record<string, [number, number, number, number]> = {
  planejado:    [148, 163, 184, 200],
  levantado:    [245, 158,  11, 220],
  em_andamento: [ 59, 130, 246, 220],
  concluido:    [ 22, 163, 106, 220],
  paralisado:   [239,  68,  68, 220],
};

const DN_COLORS: Record<string, [number, number, number, number]> = {
  dn200: [ 6, 182, 212, 200],
  dn400: [14, 165, 233, 200],
  dn600: [139, 92, 246, 200],
  dnBig: [244, 63,  94, 200],
};

function getColorForTrecho(t: TrechoRede, colorBy: 'statusExec' | 'dn'): [number, number, number, number] {
  if (colorBy === 'statusExec' && t.statusExec) {
    return EXEC_COLORS[t.statusExec] || EXEC_COLORS.planejado;
  }
  const dn = t.dn > 2 ? t.dn : t.dn * 1000;
  if (dn <= 200) return DN_COLORS.dn200;
  if (dn <= 400) return DN_COLORS.dn400;
  if (dn <= 600) return DN_COLORS.dn600;
  return DN_COLORS.dnBig;
}

export interface DeckGLOverlayProps {
  trechos: TrechoRede[];
  utmZone: number;
  colorBy?: 'statusExec' | 'dn';
  mapInstance: any; // Leaflet map instance (L.Map)
}

interface PipeData {
  id: string;
  path: [number, number][];
  color: [number, number, number, number];
  width: number;
  trecho: TrechoRede;
}

interface NodeData {
  id: string;
  position: [number, number];
  radius: number;
  color: [number, number, number, number];
  name: string;
}

export function DeckGLOverlay({ trechos, utmZone, colorBy = 'statusExec', mapInstance }: DeckGLOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const deckRef = useRef<Deck | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{
    x: number; y: number; trecho?: TrechoRede; nodeName?: string;
  } | null>(null);

  // Convert coordinates and build pipe/node data
  const { pipes, nodes } = useMemo(() => {
    const pipeList: PipeData[] = [];
    const nodeMap = new Map<string, NodeData>();

    const isUTM = trechos.length > 0 && (trechos[0].coordX > 100000 || trechos[0].coordY > 100000);

    const convert = (x: number, y: number): [number, number] | null => {
      if (x === 0 && y === 0) return null;
      if (isUTM) {
        const [lat, lng] = utmToLatLon(x, y, utmZone);
        return [lng, lat]; // deck.gl uses [lng, lat]
      }
      return [x, y]; // assume already lng, lat
    };

    for (const t of trechos) {
      const color = getColorForTrecho(t, colorBy);
      const dn = t.dn > 2 ? t.dn : t.dn * 1000;
      const width = Math.max(2, Math.min(8, dn / 80));

      // Build path from vertices or endpoints
      const pathCoords: [number, number][] = [];

      if (t.vertices && t.vertices.length >= 2) {
        for (const v of t.vertices) {
          const c = convert(v.x, v.y);
          if (c) pathCoords.push(c);
        }
      } else {
        const start = convert(t.coordX, t.coordY);
        const end = t.coordXJusante && t.coordYJusante
          ? convert(t.coordXJusante, t.coordYJusante)
          : null;
        if (start) pathCoords.push(start);
        if (end) pathCoords.push(end);
      }

      if (pathCoords.length >= 2) {
        pipeList.push({
          id: `${t.montante}-${t.jusante}`,
          path: pathCoords,
          color,
          width,
          trecho: t,
        });
      }

      // Collect PV nodes
      if (!nodeMap.has(t.montante)) {
        const pos = convert(t.coordX, t.coordY);
        if (pos) {
          nodeMap.set(t.montante, {
            id: t.montante,
            position: pos,
            radius: 6,
            color: [0, 102, 204, 230],
            name: t.montante,
          });
        }
      }
      if (!nodeMap.has(t.jusante) && t.coordXJusante && t.coordYJusante) {
        const pos = convert(t.coordXJusante, t.coordYJusante);
        if (pos) {
          nodeMap.set(t.jusante, {
            id: t.jusante,
            position: pos,
            radius: 6,
            color: [0, 102, 204, 230],
            name: t.jusante,
          });
        }
      }
    }

    return { pipes: pipeList, nodes: Array.from(nodeMap.values()) };
  }, [trechos, utmZone, colorBy]);

  // Sync deck.gl with Leaflet viewport
  const syncViewport = useCallback(() => {
    if (!deckRef.current || !mapInstance) return;
    const center = mapInstance.getCenter();
    const zoom = mapInstance.getZoom();
    const size = mapInstance.getSize();

    deckRef.current.setProps({
      viewState: {
        longitude: center.lng,
        latitude: center.lat,
        zoom: zoom - 1, // Leaflet zoom is 1 more than deck.gl
        pitch: 0,
        bearing: 0,
      },
      width: size.x,
      height: size.y,
    });
  }, [mapInstance]);

  // Initialize deck.gl
  useEffect(() => {
    if (!canvasRef.current || !mapInstance) return;

    const canvas = canvasRef.current;
    const container = mapInstance.getContainer();
    const pane = container.querySelector('.leaflet-overlay-pane');
    if (pane && !pane.contains(canvas)) {
      pane.appendChild(canvas);
    }

    const deck = new Deck({
      canvas,
      width: '100%',
      height: '100%',
      controller: false, // Leaflet controls interaction
      style: { position: 'absolute', top: '0', left: '0', pointerEvents: 'none', zIndex: '450' },
      viewState: {
        longitude: mapInstance.getCenter().lng,
        latitude: mapInstance.getCenter().lat,
        zoom: mapInstance.getZoom() - 1,
        pitch: 0,
        bearing: 0,
      },
      layers: [],
      getTooltip: undefined,
    });

    deckRef.current = deck;

    // Sync on Leaflet events
    mapInstance.on('move', syncViewport);
    mapInstance.on('zoom', syncViewport);
    mapInstance.on('resize', syncViewport);

    return () => {
      mapInstance.off('move', syncViewport);
      mapInstance.off('zoom', syncViewport);
      mapInstance.off('resize', syncViewport);
      deck.finalize();
      deckRef.current = null;
    };
  }, [mapInstance, syncViewport]);

  // Update layers when data changes
  useEffect(() => {
    if (!deckRef.current) return;

    const layers = [
      new PathLayer<PipeData>({
        id: 'pipes-layer',
        data: pipes,
        getPath: (d: PipeData) => d.path,
        getColor: (d: PipeData) => d.color,
        getWidth: (d: PipeData) => d.width,
        widthUnits: 'pixels' as const,
        widthMinPixels: 1,
        widthMaxPixels: 12,
        pickable: true,
        autoHighlight: true,
        highlightColor: [251, 191, 36, 255],
        onHover: (info: any) => {
          if (info.object) {
            setHoverInfo({
              x: info.x,
              y: info.y,
              trecho: info.object.trecho,
            });
          } else {
            setHoverInfo(null);
          }
        },
      }),
      new ScatterplotLayer<NodeData>({
        id: 'nodes-layer',
        data: nodes,
        getPosition: (d: NodeData) => d.position,
        getRadius: (d: NodeData) => d.radius,
        getFillColor: (d: NodeData) => d.color,
        radiusUnits: 'pixels' as const,
        radiusMinPixels: 3,
        radiusMaxPixels: 10,
        pickable: true,
        autoHighlight: true,
        highlightColor: [251, 191, 36, 255],
        stroked: true,
        getLineColor: [255, 255, 255, 255],
        getLineWidth: 2,
        lineWidthUnits: 'pixels' as const,
        onHover: (info: any) => {
          if (info.object) {
            setHoverInfo({ x: info.x, y: info.y, nodeName: info.object.name });
          } else {
            setHoverInfo(null);
          }
        },
      }),
    ];

    deckRef.current.setProps({ layers });
    syncViewport();
  }, [pipes, nodes, syncViewport]);

  return (
    <>
      <canvas
        ref={canvasRef}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          zIndex: 450,
        }}
      />
      {hoverInfo && (
        <div
          className="absolute z-[1000] bg-white/95 backdrop-blur-sm rounded-lg shadow-lg border border-border px-3 py-2 pointer-events-none"
          style={{
            left: hoverInfo.x + 12,
            top: hoverInfo.y + 12,
            maxWidth: 280,
          }}
        >
          {hoverInfo.trecho ? (
            <div className="font-mono text-xs space-y-1">
              <div className="font-bold text-sm">
                {hoverInfo.trecho.montante} → {hoverInfo.trecho.jusante}
              </div>
              <div className="text-muted-foreground">
                DN {(hoverInfo.trecho.dn > 2 ? hoverInfo.trecho.dn : hoverInfo.trecho.dn * 1000).toFixed(0)}mm
                {' | '}Ext: {(hoverInfo.trecho.extensao ?? 0).toFixed(1)}m
              </div>
              {hoverInfo.trecho.nomeRua && (
                <div className="text-muted-foreground">Rua: {hoverInfo.trecho.nomeRua}</div>
              )}
              {hoverInfo.trecho.statusExec && (
                <div className="text-muted-foreground">Status: {hoverInfo.trecho.statusExec.replace('_', ' ')}</div>
              )}
              {hoverInfo.trecho.material && (
                <div className="text-muted-foreground">Material: {hoverInfo.trecho.material}</div>
              )}
            </div>
          ) : hoverInfo.nodeName ? (
            <div className="font-mono text-xs font-bold">{hoverInfo.nodeName}</div>
          ) : null}
        </div>
      )}
    </>
  );
}

export default DeckGLOverlay;
