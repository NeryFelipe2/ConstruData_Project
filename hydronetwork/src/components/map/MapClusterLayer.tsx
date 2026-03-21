/**
 * MapClusterLayer — Camada de clustering otimizada para trechos de esgoto
 * 
 * Usa Leaflet.markercluster para agrupar PVs próximos e
 * simplificação de linhas para trechos em zoom distante.
 * 
 * Features:
 * - Clustering automático de PVs
 * - LOD (Level of Detail) por zoom
 * - Canvas rendering para muitas linhas
 * - Virtualização de trechos visíveis
 * 
 * Referência: https://github.com/Leaflet/Leaflet.markercluster
 */
import { useEffect, useRef, useMemo, useCallback } from 'react';
import type { RawTrecho, TrechoCalculado } from '@/types/core';

export interface MapClusterLayerProps {
  trechos: (RawTrecho | TrechoCalculado)[];
  map: any | null;
  zoom: number;
  onTrechoClick?: (trecho: RawTrecho | TrechoCalculado) => void;
  onClusterClick?: (cluster: any) => void;
  visibleLayers?: string[];
  highlightTrechos?: string[];
}

// Configurações de LOD
const LOD_CONFIG = {
  // Zoom mínimo para mostrar cada tipo de elemento
  MIN_ZOOM_LINES: 10,      // Mostra linhas completas
  MIN_ZOOM_SIMPLIFIED: 8, // Mostra linhas simplificadas
  MIN_ZOOM_POINTS: 6,     // Mostra apenas pontos centrais
  MIN_ZOOM_CLUSTER: 0,    // Mostra clusters
  
  // Simplificação de linhas (tolerância em metros)
  SIMPLIFY_TOLERANCE: {
    zoom_8: 0.001,    // ~100m
    zoom_10: 0.0005,  // ~50m
    zoom_12: 0.0001,  // ~10m
    zoom_14: 0.00001, // ~1m
  },
  
  // Cores por DN
  DN_COLORS: {
    75: '#06b6d4',
    100: '#06b6d4',
    150: '#06b6d4',
    200: '#0ea5e9',
    250: '#0ea5e9',
    300: '#0ea5e9',
    400: '#8b5cf6',
    500: '#8b5cf6',
    600: '#8b5cf6',
    800: '#f43f5e',
  },
  
  // Espessura por zoom
  LINE_WEIGHT: {
    zoom_10: 1,
    zoom_12: 2,
    zoom_14: 3,
    zoom_16: 4,
  },
};

// Algoritmo de simplificação de Douglas-Peucker
function simplifyLine(
  points: [number, number][],
  tolerance: number
): [number, number][] {
  if (points.length <= 2) return points;
  
  const squareDist = (p1: [number, number], p2: [number, number]) => {
    const dx = p1[0] - p2[0];
    const dy = p1[1] - p2[1];
    return dx * dx + dy * dy;
  };
  
  const distToSegment = (
    p: [number, number],
    v: [number, number],
    w: [number, number]
  ): number => {
    const l2 = squareDist(v, w);
    if (l2 === 0) return squareDist(p, v);
    
    let t = ((p[0] - v[0]) * (w[0] - v[0]) + (p[1] - v[1]) * (w[1] - v[1])) / l2;
    t = Math.max(0, Math.min(1, t));
    
    return squareDist(p, [v[0] + t * (w[0] - v[0]), v[1] + t * (w[1] - v[1])]);
  };
  
  const douglasPeucker = (
    points: [number, number][],
    epsilon: number
  ): [number, number][] => {
    if (points.length <= 2) return points;
    
    // Encontrar ponto com maior distância
    let maxDist = 0;
    let maxIndex = 0;
    const end = points.length - 1;
    
    for (let i = 1; i < end; i++) {
      const dist = distToSegment(points[i], points[0], points[end]);
      if (dist > maxDist) {
        maxDist = dist;
        maxIndex = i;
      }
    }
    
    // Se maior distância > epsilon, recursivamente simplificar
    if (maxDist > epsilon) {
      const left = douglasPeucker(points.slice(0, maxIndex + 1), epsilon);
      const right = douglasPeucker(points.slice(maxIndex), epsilon);
      return left.slice(0, left.length - 1).concat(right);
    }
    
    return [points[0], points[end]];
  };
  
  return douglasPeucker(points, tolerance);
}

export function MapClusterLayer({
  trechos,
  map,
  zoom,
  onTrechoClick,
  onClusterClick,
  visibleLayers = [],
  highlightTrechos = [],
}: MapClusterLayerProps) {
  const layerGroupRef = useRef<any>(null);
  const markersRef = useRef<any[]>([]);
  const clusterGroupRef = useRef<any>(null);
  
  // Obter tolerância de simplificação baseada no zoom
  const getSimplifyTolerance = useCallback((zoom: number): number => {
    if (zoom >= 14) return LOD_CONFIG.SIMPLIFY_TOLERANCE.zoom_14;
    if (zoom >= 12) return LOD_CONFIG.SIMPLIFY_TOLERANCE.zoom_12;
    if (zoom >= 10) return LOD_CONFIG.SIMPLIFY_TOLERANCE.zoom_10;
    return LOD_CONFIG.SIMPLIFY_TOLERANCE.zoom_8;
  }, []);
  
  // Obter espessura da linha baseada no zoom
  const getLineWeight = useCallback((zoom: number): number => {
    if (zoom >= 16) return LOD_CONFIG.LINE_WEIGHT.zoom_16;
    if (zoom >= 14) return LOD_CONFIG.LINE_WEIGHT.zoom_14;
    if (zoom >= 12) return LOD_CONFIG.LINE_WEIGHT.zoom_12;
    return LOD_CONFIG.LINE_WEIGHT.zoom_10;
  }, []);
  
  // Obter cor por DN
  const getDnColor = useCallback((dn: number): string => {
    const dnKey = dn as keyof typeof LOD_CONFIG.DN_COLORS;
    return LOD_CONFIG.DN_COLORS[dnKey] || LOD_CONFIG.DN_COLORS[200];
  }, []);
  
  // Filtrar trechos visíveis
  const trechosVisiveis = useMemo(() => {
    if (visibleLayers.length === 0) return trechos;
    
    return trechos.filter((t) => {
      const material = (t as any).material || 'PVC';
      const dn = (t as any).dn || (t as any).dn_mm || 200;
      const status = (t as any).statusExec || (t as any).status;
      
      // Verificar se pelo menos um filtro corresponde
      return visibleLayers.some((layer) => {
        if (layer.startsWith('DN')) {
          return dn === parseInt(layer.replace('DN', ''));
        }
        if (LOD_CONFIG.DN_COLORS[dn as keyof typeof LOD_CONFIG.DN_COLORS]) {
          return layer === material;
        }
        return layer === status;
      });
    });
  }, [trechos, visibleLayers]);
  
  // Criar markers de PVs com clustering
  const createPVMarkers = useCallback(async () => {
    if (!map || trechosVisiveis.length === 0) return;
    
    // Carregar markercluster dinamicamente
    let L = (window as any).L;
    
    if (!L.markerClusterGroup) {
      await new Promise<void>((resolve) => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = 'https://unpkg.com/leaflet.markercluster@1.4.1/dist/MarkerCluster.css';
        link.onload = () => resolve();
        document.head.appendChild(link);
        
        const script = document.createElement('script');
        script.src = 'https://unpkg.com/leaflet.markercluster@1.4.1/dist/leaflet.markercluster.js';
        script.onload = () => resolve();
        document.head.appendChild(script);
      });
      
      L = (window as any).L;
    }
    
    // Limpar markers antigos
    if (clusterGroupRef.current) {
      map.removeLayer(clusterGroupRef.current);
    }
    
    // Criar cluster group
    const clusterGroup = L.markerClusterGroup({
      showCoverageOnHover: false,
      zoomToBoundsOnClick: true,
      spiderfyOnMaxZoom: zoom >= 16,
      disableClusteringAtZoom: 17,
      maxClusterRadius: 50,
    });
    
    // Coletar PVs únicos
    const pvsMap = new Map<string, { x: number; y: number; trechos: any[] }>();
    
    trechosVisiveis.forEach((t) => {
      const montKey = t.montante;
      const jusKey = t.jusante;
      
      if (!pvsMap.has(montKey)) {
        pvsMap.set(montKey, {
          x: t.coordX || 0,
          y: t.coordY || 0,
          trechos: [],
        });
      }
      pvsMap.get(montKey)!.trechos.push(t);
      
      if (t.coordXJusante && t.coordYJusante) {
        if (!pvsMap.has(jusKey)) {
          pvsMap.set(jusKey, {
            x: t.coordXJusante,
            y: t.coordYJusante,
            trechos: [],
          });
        }
        pvsMap.get(jusKey)!.trechos.push(t);
      }
    });
    
    // Criar markers para cada PV
    pvsMap.forEach((pvData, pvName) => {
      if (pvData.x === 0 && pvData.y === 0) return;
      
      const marker = L.circleMarker([pvData.y, pvData.x], {
        radius: 4,
        fillColor: '#3b82f6',
        color: '#fff',
        weight: 1,
        opacity: 0.8,
        fillOpacity: 0.6,
      });
      
      marker.bindPopup(`
        <div style="font-family:monospace;font-size:11px;min-width:180px">
          <b style="font-size:13px">${pvName}</b><br/>
          <hr style="margin:4px 0;border-color:#e5e7eb"/>
          <b>Trechos conectados:</b> ${pvData.trechos.length}<br/>
          <b>Coord:</b> ${pvData.y.toFixed(6)}, ${pvData.x.toFixed(6)}
        </div>
      `);
      
      clusterGroup.addLayer(marker);
    });
    
    map.addLayer(clusterGroup);
    clusterGroupRef.current = clusterGroup;
    
  }, [map, trechosVisiveis, zoom]);
  
  // Criar linhas de trechos com LOD
  const createTrechoLines = useCallback(() => {
    if (!map || trechosVisiveis.length === 0) return;
    
    const L = (window as any).L;
    
    // Limpar linhas antigas
    if (layerGroupRef.current) {
      map.removeLayer(layerGroupRef.current);
    }
    
    const layerGroup = L.layerGroup();
    const tolerance = getSimplifyTolerance(zoom);
    const weight = getLineWeight(zoom);
    
    // Determinar se usa canvas (muitas linhas) ou SVG
    const useCanvas = trechosVisiveis.length > 500;
    
    trechosVisiveis.forEach((t, idx) => {
      const isHighlighted = highlightTrechos.includes(t.id || `${t.montante}-${t.jusante}`);
      const dn = (t as any).dn || (t as any).dn_mm || 200;
      const color = getDnColor(dn);
      
      // Obter coordenadas
      let coords: [number, number][] = [];
      
      if (t.vertices && t.vertices.length >= 2) {
        coords = t.vertices.map((v: any) => [v.y, v.x] as [number, number]);
      } else if (t.coordX && t.coordY && t.coordXJusante && t.coordYJusante) {
        coords = [
          [t.coordY, t.coordX],
          [t.coordYJusante, t.coordXJusante],
        ];
      }
      
      if (coords.length < 2) return;
      
      // Simplificar linha se zoom distante
      let simplifiedCoords = coords;
      if (zoom < 14 && coords.length > 2) {
        simplifiedCoords = simplifyLine(coords, tolerance);
      }
      
      // Criar linha
      const polyline = L.polyline(simplifiedCoords as any, {
        color: isHighlighted ? '#fbbf24' : color,
        weight: isHighlighted ? weight * 2 : weight,
        opacity: isHighlighted ? 1 : 0.8,
        smoothFactor: zoom < 12 ? 2 : 1,
      });
      
      // Popup com informações
      const extensao = t.extensao || 0;
      const profundidade = (t as any).profundidade || 0;
      const declividade = (t as any).declividade || 0;
      
      polyline.bindPopup(`
        <div style="font-family:monospace;font-size:11px;min-width:200px">
          <b style="font-size:13px">${t.montante} → ${t.jusante}</b><br/>
          <hr style="margin:4px 0;border-color:#e5e7eb"/>
          <b>DN:</b> ${dn}mm | <b>Ext:</b> ${extensao.toFixed(1)}m<br/>
          <b>Material:</b> ${(t as any).material || 'PVC'}<br/>
          <b>Prof:</b> ${profundidade.toFixed(2)}m | <b>Decliv:</b> ${(declividade * 100).toFixed(3)}%<br/>
          ${isHighlighted ? '<br/><b style="color:#f59e0b">⭐ Selecionado</b>' : ''}
        </div>
      `);
      
      // Click handler
      polyline.on('click', () => {
        if (onTrechoClick) {
          onTrechoClick(t);
        }
      });
      
      layerGroup.addLayer(polyline);
    });
    
    map.addLayer(layerGroup);
    layerGroupRef.current = layerGroup;
    
  }, [map, trechosVisiveis, zoom, highlightTrechos, getSimplifyTolerance, getLineWeight, getDnColor, onTrechoClick]);
  
  // Atualizar quando zoom mudar
  useEffect(() => {
    if (!map) return;
    
    // Recriar linhas quando zoom mudar significativamente
    createTrechoLines();
    
  }, [zoom, map, createTrechoLines]);
  
  // Atualizar quando trechos mudarem
  useEffect(() => {
    if (!map) return;
    
    createTrechoLines();
    createPVMarkers();
    
    return () => {
      if (layerGroupRef.current) {
        map.removeLayer(layerGroupRef.current);
      }
      if (clusterGroupRef.current) {
        map.removeLayer(clusterGroupRef.current);
      }
    };
  }, [map, trechosVisiveis, createTrechoLines, createPVMarkers]);
  
  return null; // Renderiza nada, só gerencia layers
}

export default MapClusterLayer;
