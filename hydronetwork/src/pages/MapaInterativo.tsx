import { useEffect, useRef, useMemo, useState, useCallback } from 'react';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useProjectStore, loadDemoProject } from '@/store/useProjectStore';
import { exportShapefile, exportGeoJSON, exportCSVGIS } from '@/lib/engines/shapefileExport';
import { isUTM, utmToLatLng, detectUTMZone } from '@/lib/parsers/utmConverter';
import {
  Download, Map, FileSpreadsheet, Layers, Globe, AlertTriangle, Navigation,
  Activity, MousePointer2, CheckCircle2, X, Filter, Ruler, ClipboardList,
} from 'lucide-react';
import { toast } from 'sonner';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PerfilLongitudinalPanel } from '@/components/map/PerfilLongitudinalPanel';
import { QGISToolbar, type GISTool } from '@/components/map/QGISToolbar';
import { GISFiltersPanel, type GISFilters } from '@/components/map/GISFiltersPanel';
import { MapClusterLayer } from '@/components/map/MapClusterLayer';
import { RDOMeasurementPanel, type RDOMeasurement } from '@/components/map/RDOMeasurementPanel';
import type { RawTrecho, TrechoCalculado } from '@/types/core';

// ── Douglas-Peucker simplification for LOD ──
function perpendicularDistance(point: [number, number], lineStart: [number, number], lineEnd: [number, number]): number {
  const dx = lineEnd[0] - lineStart[0];
  const dy = lineEnd[1] - lineStart[1];
  const mag = Math.sqrt(dx * dx + dy * dy);
  if (mag === 0) return Math.sqrt((point[0] - lineStart[0]) ** 2 + (point[1] - lineStart[1]) ** 2);
  const u = ((point[0] - lineStart[0]) * dx + (point[1] - lineStart[1]) * dy) / (mag * mag);
  const ix = lineStart[0] + u * dx;
  const iy = lineStart[1] + u * dy;
  return Math.sqrt((point[0] - ix) ** 2 + (point[1] - iy) ** 2);
}

function douglasPeucker(coords: [number, number][], tolerance: number): [number, number][] {
  if (coords.length <= 2) return coords;
  let maxDist = 0, maxIndex = 0;
  for (let i = 1; i < coords.length - 1; i++) {
    const d = perpendicularDistance(coords[i], coords[0], coords[coords.length - 1]);
    if (d > maxDist) { maxDist = d; maxIndex = i; }
  }
  if (maxDist > tolerance) {
    const left = douglasPeucker(coords.slice(0, maxIndex + 1), tolerance);
    const right = douglasPeucker(coords.slice(maxIndex), tolerance);
    return [...left.slice(0, -1), ...right];
  }
  return [coords[0], coords[coords.length - 1]];
}

function simplifyForZoom(coords: [number, number][], zoom: number): [number, number][] {
  if (zoom > 15 || coords.length <= 2) return coords;
  const tolerance = zoom < 10 ? 0.001 : zoom < 13 ? 0.0003 : 0.0001;
  return douglasPeucker(coords, tolerance);
}

const MapaInterativo = () => {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const { dadosBrutos, trechosCalculados } = useProjectStore();
  const trechos = trechosCalculados.length > 0 ? trechosCalculados : dadosBrutos;
  const [exporting, setExporting] = useState(false);
  const [utmZone, setUtmZone] = useState<number>(23);
  const [dataVersion, setDataVersion] = useState(0);
  const [visibleCount, setVisibleCount] = useState(0);

  // Seleção de trechos para perfil longitudinal
  const [trechosSelecionados, setTrechosSelecionados] = useState<(RawTrecho | TrechoCalculado)[]>([]);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedLayerIds, setSelectedLayerIds] = useState<Set<string>>(new Set());

  // Ferramentas GIS
  const [activeGISTool, setActiveGISTool] = useState<GISTool | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [gisFilters, setGisFilters] = useState<GISFilters>({
    dns: [],
    materiais: [],
    statusExec: [],
  });
  const [visibleLayers, setVisibleLayers] = useState<string[]>([]);
  const [measurementResult, setMeasurementResult] = useState<{ type: string; value: string } | null>(null);

  // RDO Measurement
  const [showRDOPanel, setShowRDOPanel] = useState(false);
  const [rdMeasurements, setRdMeasurements] = useState<RDOMeasurement[]>([]);
  const [mapZoom, setMapZoom] = useState(13);

  // Extrair camadas únicas dos trechos
  const availableLayers = useMemo(() => {
    const layers = new Set<string>();
    trechos.forEach((t) => {
      const material = (t as any).material || 'PVC';
      const dn = (t as any).dn || (t as any).dn_mm || 200;
      const status = (t as any).statusExec || (t as any).status || 'todos';
      layers.add(`DN${dn}`);
      layers.add(material);
      if (status !== 'todos') layers.add(status);
    });
    return Array.from(layers).sort();
  }, [trechos]);

  // Detect if coords are UTM
  const coordInfo = useMemo(() => {
    const withCoords = trechos.filter(t => t.coordX !== 0 || t.coordY !== 0);
    if (withCoords.length === 0) return { hasCoords: false, isUtm: false, count: 0 };
    const first = withCoords[0];
    const utm = isUTM(first.coordX, first.coordY);
    if (utm) {
      const detectedZone = detectUTMZone(first.coordX, first.coordY);
      if (detectedZone !== utmZone) setUtmZone(detectedZone);
    }
    return { hasCoords: true, isUtm: utm, count: withCoords.length };
  }, [trechos]);

  // Convert coordinates: UTM → LatLng, build per-PV map + per-trecho line coords
  const { pvCoords, trechoLines } = useMemo(() => {
    const pvs: Record<string, [number, number]> = {};
    const lines: Array<{ trecho: typeof trechos[0]; coords: [number, number][] }> = [];

    const convert = (x: number, y: number): [number, number] | null => {
      if (x === 0 && y === 0) return null;
      if (coordInfo.isUtm) {
        const ll = utmToLatLng(x, y, utmZone, true);
        return [ll.lat, ll.lng];
      }
      return [y, x]; // lat, lng
    };

    for (const t of trechos) {
      // PV montante position
      if (!pvs[t.montante] && (t.coordX !== 0 || t.coordY !== 0)) {
        const c = convert(t.coordX, t.coordY);
        if (c) pvs[t.montante] = c;
      }
      // PV jusante position
      if (!pvs[t.jusante] && (t.coordXJusante || t.coordYJusante)) {
        const c = convert(t.coordXJusante!, t.coordYJusante!);
        if (c) pvs[t.jusante] = c;
      }

      // Build line from real vertices if available
      if (t.vertices && t.vertices.length >= 2) {
        const lineCoords: [number, number][] = [];
        for (const v of t.vertices) {
          const c = convert(v.x, v.y);
          if (c) lineCoords.push(c);
        }
        if (lineCoords.length >= 2) {
          lines.push({ trecho: t, coords: lineCoords });
        }
      } else {
        // Fallback: straight line ONLY if trecho is vinculado (real PV link)
        if (t.vinculado) {
          const start = convert(t.coordX, t.coordY);
          const end = t.coordXJusante && t.coordYJusante
            ? convert(t.coordXJusante, t.coordYJusante)
            : pvs[t.jusante] || null;
          if (start && end) {
            lines.push({ trecho: t, coords: [start, end] });
          }
        }
      }
    }

    return { pvCoords: pvs, trechoLines: lines };
  }, [trechos, coordInfo.isUtm, utmZone]);

  // Force re-render map when data changes
  useEffect(() => {
    setDataVersion(v => v + 1);
  }, [trechos]);

  // Toggle trecho selection
  const toggleTrechoSelection = useCallback((trecho: RawTrecho | TrechoCalculado, layerId: string) => {
    if (!selectionMode) return;
    
    setTrechosSelecionados(prev => {
      const exists = prev.some(t => 
        t.montante === trecho.montante && t.jusante === trecho.jusante
      );
      
      setSelectedLayerIds(ids => {
        const newIds = new Set(ids);
        if (exists) {
          newIds.delete(layerId);
          return newIds;
        }
        newIds.add(layerId);
        return newIds;
      });
      
      if (exists) {
        return prev.filter(t => 
          !(t.montante === trecho.montante && t.jusante === trecho.jusante)
        );
      }
      return [...prev, trecho];
    });
  }, [selectionMode]);

  const clearSelection = useCallback(() => {
    setTrechosSelecionados([]);
    setSelectedLayerIds(new Set());
  }, []);

  // Destroy and rebuild map when data changes
  useEffect(() => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    if (!mapRef.current) return;

    const loadLeaflet = async () => {
      const L = await import('leaflet');

      if (!document.getElementById('leaflet-css')) {
        const link = document.createElement('link');
        link.id = 'leaflet-css';
        link.rel = 'stylesheet';
        link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        document.head.appendChild(link);
      }

      delete (L.Icon.Default.prototype as any)._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
        iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      });

      if (!mapRef.current) return;
      const map = L.map(mapRef.current, { zoomControl: true, preferCanvas: true }).setView([-23.55, -46.63], 13);

      const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap',
      });
      const satellite = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        attribution: '© Esri',
      });
      const topo = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenTopoMap',
      });

      osm.addTo(map);

      const overlays: Record<string, any> = {};

      if (trechos.length > 0 && coordInfo.hasCoords) {
        const bounds: [number, number][] = [];
        const pvLayer = L.layerGroup().addTo(map);
        const tuboLayer = L.layerGroup().addTo(map);
        overlays['PVs'] = pvLayer;
        overlays['Tubulações'] = tuboLayer;

        const execColors: Record<string, string> = {
          planejado: '#94a3b8',
          levantado: '#f59e0b',
          em_andamento: '#3b82f6',
          concluido: '#16a34a',
          paralisado: '#ef4444',
        };
        const hasExecStatus = trechos.some((t: any) => t.statusExec);

        const getColor = (t: any) => {
          // Priority: execution status (field) > hydraulic status > diameter
          if (t.statusExec) return execColors[t.statusExec] || '#3b82f6';
          if ('status' in t) {
            if (t.status === 'erro') return '#ef4444';
            if (t.status === 'alerta') return '#f59e0b';
            return '#0ea5e9';
          }
          const dn = t.dn > 2 ? t.dn : t.dn * 1000;
          if (dn <= 200) return '#06b6d4';
          if (dn <= 400) return '#0ea5e9';
          if (dn <= 600) return '#8b5cf6';
          return '#f43f5e';
        };

        // Viewport-based rendering: only render visible trechos + LOD simplification
        let renderedCount = 0;
        const renderTrechos = () => {
          const mapBounds = map.getBounds();
          const currentZoom = map.getZoom();
          tuboLayer.clearLayers();
          let count = 0;
          for (const { trecho: t, coords } of trechoLines) {
            // Check if any point of the trecho is within the viewport (with padding)
            const inView = coords.some(c => mapBounds.contains(c as any));
            if (!inView) continue;
            count++;
            const simplifiedCoords = simplifyForZoom(coords, currentZoom);
            const color = getColor(t);
            const dnMm = t.dn > 2 ? t.dn : t.dn * 1000;
            const weight = Math.max(2, Math.min(6, dnMm / 100));
            const layerId = `${t.montante}-${t.jusante}`;
            const isSelected = selectedLayerIds.has(layerId);

            L.polyline(simplifiedCoords, {
              color: isSelected ? '#fbbf24' : color,
              weight: isSelected ? 8 : weight,
              opacity: isSelected ? 1 : 0.8,
            })
              .addTo(tuboLayer)
              .bindPopup(`
                <div style="font-family:monospace;font-size:11px;min-width:200px">
                  <b style="font-size:13px">${t.montante} → ${t.jusante}</b><br/>
                  <hr style="margin:4px 0;border-color:#e5e7eb"/>
                  <b>DN:</b> ${dnMm}mm | <b>Ext:</b> ${t.extensao}m<br/>
                  <b>Material:</b> ${t.material}<br/>
                  <b>CT Mont:</b> ${t.cotaTerrenoMontante || '—'}m | <b>CT Jus:</b> ${t.cotaTerrenoJusante || '—'}m<br/>
                  <b>CF Mont:</b> ${t.cotaFundoMontante || '—'}m | <b>CF Jus:</b> ${t.cotaFundoJusante || '—'}m<br/>
                  <b>Decliv:</b> ${((t.declividade * 100) ?? 0).toFixed(3)}%<br/>
                  <b>Prof:</b> ${(t.profundidade ?? 0).toFixed(2) || '—'}m<br/>
                  ${t.nomeRua ? `<b>Rua:</b> ${t.nomeRua}<br/>` : ''}
                  ${t.vinculado ? '✅ Vinculado via XDATA' : '⚠️ Sem vínculo PV'}
                  ${'custoTotalBDI' in t ? `<br/><b>Custo BDI:</b> R$ ${((t as any).custoTotalBDI ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : ''}
                  ${t.statusExec ? `<br/><hr style="margin:4px 0;border-color:#e5e7eb"/><b>Execução:</b> <span style="color:${execColors[t.statusExec]}">${t.statusExec.replace('_', ' ')}</span>${t.responsavel ? ` — ${t.responsavel}` : ''}` : ''}
                  ${selectionMode ? `<br/><hr style="margin:4px 0;border-color:#e5e7eb"/><button onclick="window.toggleTrecho('${layerId}')" style="margin-top:6px;width:100%;padding:4px;background:${isSelected ? '#ef4444' : '#22c55e'};color:white;border:none;border-radius:3px;cursor:pointer">${isSelected ? 'Remover seleção' : 'Selecionar para perfil'}</button>` : ''}
                </div>
              `);
          }
          renderedCount = count;
          setVisibleCount(count);
        };

        // Initial render
        renderTrechos();

        // Re-render on moveend/zoomend for viewport culling + LOD
        map.on('moveend', renderTrechos);
        map.on('zoomend', () => {
          renderTrechos();
          setMapZoom(map.getZoom());
        });

        // LEGACY: Draw pipe lines using real geometry (replaced by viewport renderer above)
        const _skipLegacyLoop = true;
        for (const { trecho: t, coords } of (_skipLegacyLoop ? [] : trechoLines)) {
          const color = getColor(t);
          const dnMm = t.dn > 2 ? t.dn : t.dn * 1000;
          const weight = Math.max(2, Math.min(6, dnMm / 100));
          const layerId = `${t.montante}-${t.jusante}`;
          const isSelected = selectedLayerIds.has(layerId);

          const polyline = L.polyline(coords, { 
            color: isSelected ? '#fbbf24' : color, 
            weight: isSelected ? 8 : weight, 
            opacity: isSelected ? 1 : 0.8,
          })
            .addTo(tuboLayer)
            .bindPopup(`
              <div style="font-family:monospace;font-size:11px;min-width:200px">
                <b style="font-size:13px">${t.montante} → ${t.jusante}</b><br/>
                <hr style="margin:4px 0;border-color:#e5e7eb"/>
                <b>DN:</b> ${dnMm}mm | <b>Ext:</b> ${t.extensao}m<br/>
                <b>Material:</b> ${t.material}<br/>
                <b>CT Mont:</b> ${t.cotaTerrenoMontante || '—'}m | <b>CT Jus:</b> ${t.cotaTerrenoJusante || '—'}m<br/>
                <b>CF Mont:</b> ${t.cotaFundoMontante || '—'}m | <b>CF Jus:</b> ${t.cotaFundoJusante || '—'}m<br/>
                <b>Decliv:</b> ${((t.declividade * 100) ?? 0).toFixed(3)}%<br/>
                <b>Prof:</b> ${(t.profundidade ?? 0).toFixed(2) || '—'}m<br/>
                ${t.nomeRua ? `<b>Rua:</b> ${t.nomeRua}<br/>` : ''}
                ${t.vinculado ? '✅ Vinculado via XDATA' : '⚠️ Sem vínculo PV'}
                ${'custoTotalBDI' in t ? `<br/><b>Custo BDI:</b> R$ ${((t as any).custoTotalBDI ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : ''}
                ${t.statusExec ? `<br/><hr style="margin:4px 0;border-color:#e5e7eb"/><b>Execução:</b> <span style="color:${execColors[t.statusExec]}">${t.statusExec.replace('_', ' ')}</span>${t.responsavel ? ` — ${t.responsavel}` : ''}` : ''}
                ${selectionMode ? `<br/><hr style="margin:4px 0;border-color:#e5e7eb"/><button onclick="window.toggleTrecho('${layerId}')" style="margin-top:6px;width:100%;padding:4px;background:${isSelected ? '#ef4444' : '#22c55e'};color:white;border:none;border-radius:3px;cursor:pointer">${isSelected ? 'Remover seleção' : 'Selecionar para perfil'}</button>` : ''}
              </div>
            `);
          
          // Store reference for selection
          (polyline as any).trechoId = layerId;
        }

        // Draw PV markers
        const pvDrawn = new Set<string>();
        for (const pvName of Object.keys(pvCoords)) {
          if (pvDrawn.has(pvName)) continue;
          const pos = pvCoords[pvName];
          pvDrawn.add(pvName);
          bounds.push(pos);

          // Find trecho data for this PV
          const tData = trechos.find(t => t.montante === pvName);

          const pvIcon = L.divIcon({
            className: 'custom-pv-icon',
            html: `<div style="width:14px;height:14px;border-radius:50%;background:hsl(210,100%,40%);border:2px solid white;box-shadow:0 2px 6px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center">
              <div style="width:4px;height:4px;border-radius:50%;background:white"></div>
            </div>`,
            iconSize: [14, 14],
            iconAnchor: [7, 7],
          });

          L.marker(pos, { icon: pvIcon })
            .addTo(pvLayer)
            .bindPopup(`
              <div style="font-family:monospace;font-size:11px;min-width:180px">
                <b style="font-size:13px">${pvName}</b><br/>
                <hr style="margin:4px 0;border-color:#e5e7eb"/>
                ${tData ? `
                  <b>CT:</b> ${tData.cotaTerrenoMontante || '—'}m<br/>
                  <b>CF:</b> ${tData.cotaFundoMontante || '—'}m<br/>
                  <b>Prof:</b> ${(tData.profundidade ?? 0).toFixed(2) || '—'}m<br/>
                  <b>Tipo:</b> ${tData.tipoAcessorio}<br/>
                  ${tData.nomeRua ? `<b>Rua:</b> ${tData.nomeRua}<br/>` : ''}
                ` : ''}
                <b>Coord:</b> ${(pos[0] ?? 0).toFixed(6)}, ${(pos[1] ?? 0).toFixed(6)}
              </div>
            `);
        }

        if (bounds.length > 0) {
          map.fitBounds(bounds as any, { padding: [50, 50] });
        }

        // Legend
        const legend = (L.control as any)({ position: 'bottomright' });
        legend.onAdd = () => {
          const div = L.DomUtil.create('div', 'leaflet-control');
          div.style.cssText = 'background:white;padding:8px 12px;border-radius:6px;box-shadow:0 2px 8px rgba(0,0,0,.2);font-size:11px;font-family:monospace';
          const s = (c: string) => `<span style="display:inline-block;width:14px;height:3px;background:${c};margin-right:4px;vertical-align:middle"></span>`;
          div.innerHTML = hasExecStatus ? `
            <b>Status Execução</b><br/>
            ${s('#94a3b8')} Planejado<br/>
            ${s('#f59e0b')} Levantado<br/>
            ${s('#3b82f6')} Em andamento<br/>
            ${s('#16a34a')} Concluído<br/>
            ${s('#ef4444')} Paralisado<br/>
            ${s('#fbbf24')} Selecionado (perfil)<br/>
            <div style="width:10px;height:10px;border-radius:50%;background:#0066cc;border:2px solid white;display:inline-block;margin-right:4px;vertical-align:middle"></div> PV
            ${coordInfo.isUtm ? `<br/><span style="color:#888">UTM Zona ${utmZone}S → WGS84</span>` : ''}
          ` : `
            <b>Legenda</b><br/>
            ${s('#06b6d4')} DN ≤ 200mm<br/>
            ${s('#0ea5e9')} DN ≤ 400mm<br/>
            ${s('#8b5cf6')} DN ≤ 600mm<br/>
            ${s('#f43f5e')} DN > 600mm<br/>
            ${s('#fbbf24')} Selecionado (perfil)<br/>
            <div style="width:10px;height:10px;border-radius:50%;background:#0066cc;border:2px solid white;display:inline-block;margin-right:4px;vertical-align:middle"></div> PV
            ${coordInfo.isUtm ? `<br/><span style="color:#888">UTM Zona ${utmZone}S → WGS84</span>` : ''}
          `;
          return div;
        };
        legend.addTo(map);
      }

      L.control.layers({
        'Ruas': osm,
        'Satélite': satellite,
        'Topográfico': topo,
      }, overlays, { position: 'topright' }).addTo(map);

      mapInstanceRef.current = map;
    };

    loadLeaflet();

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [dataVersion, pvCoords, trechoLines, coordInfo, utmZone, selectedLayerIds, selectionMode]);

  const handleExportSHP = async () => {
    setExporting(true);
    try {
      await exportShapefile(trechos);
      toast.success('Shapefile (ZIP) exportado! Abra no QGIS.');
    } catch {
      toast.error('Erro SHP. Exportando GeoJSON...');
      exportGeoJSON(trechos);
    }
    setExporting(false);
  };

  const handleExportGeoJSON = () => {
    exportGeoJSON(trechos);
    toast.success('GeoJSON exportado!');
  };

  const handleExportCSV = () => {
    exportCSVGIS(trechos);
    toast.success('CSV GIS exportado!');
  };

  return (
    <SidebarLayout
      title="Mapa Interativo"
      actions={
        <div className="flex items-center gap-2">
          <Button
            variant={showRDOPanel ? 'default' : 'outline'}
            size="sm"
            className="font-mono text-xs gap-1.5"
            onClick={() => setShowRDOPanel(!showRDOPanel)}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            RDO
          </Button>

          <Button
            variant={showFilters ? 'default' : 'outline'}
            size="sm"
            className="font-mono text-xs gap-1.5"
            onClick={() => setShowFilters(!showFilters)}
          >
            <Filter className="w-3.5 h-3.5" />
            Filtros
          </Button>

          <Button
            variant={selectionMode ? 'default' : 'outline'}
            size="sm"
            className="font-mono text-xs gap-1.5"
            onClick={() => setSelectionMode(!selectionMode)}
          >
            <MousePointer2 className="w-3.5 h-3.5" />
            {selectionMode ? 'Selecionando...' : 'Selecionar Trechos'}
          </Button>
          
          {trechosSelecionados.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="font-mono text-xs gap-1.5"
              onClick={clearSelection}
            >
              <X className="w-3.5 h-3.5" />
              Limpar ({trechosSelecionados.length})
            </Button>
          )}
          
          {coordInfo.isUtm && (
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[10px] text-muted-foreground">UTM Zona:</span>
              <Select value={String(utmZone)} onValueChange={(v) => setUtmZone(Number(v))}>
                <SelectTrigger className="h-7 w-16 text-xs font-mono">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[18, 19, 20, 21, 22, 23, 24, 25].map(z => (
                    <SelectItem key={z} value={String(z)} className="font-mono text-xs">{z}S</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <Button variant="outline" size="sm" onClick={handleExportSHP} disabled={exporting || trechos.length === 0} className="font-mono text-xs gap-1.5">
            <Layers className="w-3.5 h-3.5" /> SHP
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportGeoJSON} disabled={trechos.length === 0} className="font-mono text-xs gap-1.5">
            <Globe className="w-3.5 h-3.5" /> GeoJSON
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportCSV} disabled={trechos.length === 0} className="font-mono text-xs gap-1.5">
            <FileSpreadsheet className="w-3.5 h-3.5" /> CSV
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {!coordInfo.hasCoords && trechos.length > 0 && (
          <Card className="p-4 border-amber-500/30 bg-amber-500/5">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              <p className="font-mono text-xs text-amber-700">
                Dados sem coordenadas geográficas. Upload um arquivo Coordenadas.csv (X;Y;NOME_PV) na aba "Importar Dados",
                ou use DXF com layers organizados. O mapa mostrará a localização padrão (São Paulo).
              </p>
            </div>
          </Card>
        )}

        {coordInfo.isUtm && coordInfo.hasCoords && (
          <Card className="p-3 border-sky-500/30 bg-sky-500/5">
            <div className="flex items-center gap-3">
              <Navigation className="w-4 h-4 text-sky-500 shrink-0" />
              <p className="font-mono text-xs text-sky-700">
                Coordenadas UTM detectadas → convertidas para WGS84 (Zona {utmZone}S).
                Se a localização estiver errada, ajuste a zona UTM no seletor acima.
              </p>
            </div>
          </Card>
        )}

        {trechos.length === 0 && (
          <Card className="p-12 text-center space-y-4">
            <Map className="w-12 h-12 mx-auto text-muted-foreground" />
            <h3 className="font-mono font-bold text-lg">Nenhum dado carregado</h3>
            <p className="text-sm text-muted-foreground font-mono">
              Importe dados na aba "Importar Dados" para visualizar no mapa.
            </p>
            <Button variant="outline" onClick={() => { loadDemoProject(); toast.success('Dados demo carregados (5 trechos SABESP Santos)'); }} className="font-mono text-xs">
              Carregar Demo SABESP
            </Button>
          </Card>
        )}

        {/* Perfil Longitudinal Panel */}
        {trechosSelecionados.length > 0 && (
          <PerfilLongitudinalPanel
            trechosSelecionados={trechosSelecionados}
            onClose={clearSelection}
            className="mx-4"
          />
        )}

        {/* Toolbar GIS + Filtros */}
        <div className="relative">
          <div
            ref={mapRef}
            className="w-full border border-border rounded-lg"
            style={{ height: trechosSelecionados.length > 0 || showRDOPanel ? 'calc(100vh - 520px)' : 'calc(100vh - 220px)', minHeight: '500px' }}
          />

          {/* Map Cluster Layer (otimização) */}
          {mapInstanceRef.current && trechos.length > 0 && (
            <MapClusterLayer
              trechos={trechos}
              map={mapInstanceRef.current}
              zoom={mapZoom}
              visibleLayers={visibleLayers}
              highlightTrechos={Array.from(selectedLayerIds)}
              onTrechoClick={(t) => {
                toast.info(`Trecho: ${t.montante} → ${t.jusante}`);
              }}
            />
          )}

          {/* QGIS Toolbar */}
          {activeGISTool && (
            <QGISToolbar
              activeTool={activeGISTool}
              onToolChange={setActiveGISTool}
              onMeasureComplete={(m) => {
                const value = m.value >= 1000 && m.unit === 'm' ? (m.value / 1000).toFixed(2) : m.value.toFixed(1);
                const unit = m.value >= 1000 && m.unit === 'm' ? 'km' : m.unit;
                setMeasurementResult({ type: m.type, value: `${value} ${unit}` });
                toast.success(`Medição: ${value} ${unit}`);
              }}
              onSelectionComplete={(coords) => {
                toast.info(`Seleção por polígono: ${coords.length} vértices`);
                // TODO: Implementar seleção de trechos dentro do polígono
              }}
              visibleLayers={visibleLayers}
              onLayerToggle={(layer) => {
                setVisibleLayers(prev =>
                  prev.includes(layer) ? prev.filter(l => l !== layer) : [...prev, layer]
                );
              }}
              layers={availableLayers}
            />
          )}

          {/* GIS Filters Panel */}
          {showFilters && (
            <div className="absolute top-4 right-4 z-[1000]">
              <GISFiltersPanel
                trechos={trechos}
                filters={gisFilters}
                onFiltersChange={setGisFilters}
                onClose={() => setShowFilters(false)}
              />
            </div>
          )}

          {/* RDO Measurement Panel */}
          {showRDOPanel && (
            <div className="absolute top-4 right-4 z-[1000]">
              <RDOMeasurementPanel
                trechosSelecionados={trechosSelecionados}
                measurements={rdMeasurements}
                onAddMeasurement={(m) => setRdMeasurements(prev => [...prev, m])}
                onUpdateMeasurement={(m) => setRdMeasurements(prev => prev.map(x => x.trechoId === m.trechoId ? m : x))}
                onRemoveMeasurement={(id) => setRdMeasurements(prev => prev.filter(x => x.trechoId !== id))}
                onClose={() => setShowRDOPanel(false)}
              />
            </div>
          )}

          {/* Measurement Result Toast */}
          {measurementResult && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-[1000]">
              <Card className="px-4 py-2 shadow-lg">
                <div className="flex items-center gap-2">
                  <Ruler className="h-4 w-4 text-blue-500" />
                  <span className="font-mono text-sm font-bold">
                    {measurementResult.type === 'distance' ? 'Distância: ' : 'Área: '}
                    {measurementResult.value}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-5 w-5 p-0"
                    onClick={() => setMeasurementResult(null)}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              </Card>
            </div>
          )}
        </div>

        {trechos.length > 0 && (
          <Card className="p-4">
            <div className="font-mono text-xs text-muted-foreground space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <strong>{trechos.length}</strong> trechos |
                <strong> {coordInfo.count}</strong> com coordenadas |
                <strong> {new Set(trechos.map(t => t.material)).size}</strong> materiais
                {coordInfo.isUtm && <> | <strong>UTM {utmZone}S</strong> → WGS84</>}
                {visibleCount > 0 && (
                  <Badge variant="outline" className="ml-1 text-[10px]">
                    renderizando {visibleCount} visíveis
                  </Badge>
                )}
                {trechos.length > 1000 && (
                  <Badge variant="destructive" className="ml-1 text-[10px] gap-1">
                    <AlertTriangle className="w-3 h-3" /> Rede grande — Canvas ativo
                  </Badge>
                )}
                {trechosSelecionados.length > 0 && (
                  <Badge variant="default" className="ml-2">{trechosSelecionados.length} selecionados</Badge>
                )}
              </div>
              <div>
                <strong>Exportação:</strong> SHP → QGIS/ArcGIS | GeoJSON → qualquer GIS | CSV → planilhas
              </div>
              {selectionMode && (
                <div className="text-amber-600">
                  <MousePointer2 className="w-3 h-3 inline mr-1" />
                  Modo de seleção ativo: clique nos trechos para adicionar ao perfil longitudinal
                </div>
              )}
            </div>
          </Card>
        )}
      </div>
    </SidebarLayout>
  );
};

export default MapaInterativo;
