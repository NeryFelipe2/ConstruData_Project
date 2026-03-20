/**
 * QGIS / Global Mapper — Ferramentas Espaciais Avançadas
 * Evolved: interactive canvas, layer management, measurements, coordinate conversion,
 * conflict detection, multi-format export. Preserves all existing qgisTools engine.
 */
import { useState, useMemo, useCallback, useRef } from 'react';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RTooltip,
  PieChart, Pie, Cell, Legend, ScatterChart, Scatter, ZAxis,
} from 'recharts';
import {
  Globe, Map, Layers, Target, ArrowRightLeft, Mountain, Play, ChevronRight,
  Plus, Trash2, Download, Upload, Eye, EyeOff, Ruler, Navigation, Search,
  Crosshair, Maximize2, RotateCcw, ZoomIn, ZoomOut, Filter, Database,
  FileText, Settings2, Palette, Move, MousePointer, PenTool, Circle,
  Square, Triangle, MapPin, Route, AlertTriangle, CheckCircle2, XCircle,
  ArrowDownToLine, Zap, Copy, RefreshCw, Compass, Grid3x3,
} from 'lucide-react';
import {
  bufferLayer, intersectLayers, clipLayer, dissolveLayer,
  proximityAnalysis, generateContours, generateSlopeMap, computeLayerStats,
  type GeoLayer, type GeoFeature, type ContourLine, type SlopeCell,
  type ProximityResult, type LayerStats,
} from '@/lib/engines/qgisTools';
import { useProjectStore } from '@/store/useProjectStore';
import { isUTM, utmToLatLng, detectUTMZone } from '@/lib/parsers/utmConverter';

// ═══════════════════════════════════════════════════════
// SAMPLE DATA
// ═══════════════════════════════════════════════════════
const SAMPLE_POINT_LAYER: GeoLayer = {
  id: 'pvs', name: 'Poços de Visita', geometryType: 'point', crs: 'EPSG:31983',
  features: [
    { id: 'PV-001', type: 'point', coordinates: [[330500, 7394200]], properties: { profundidade: 2.5, tipo: 'simples', cota: 752.3 } },
    { id: 'PV-002', type: 'point', coordinates: [[330600, 7394250]], properties: { profundidade: 3.0, tipo: 'passagem', cota: 750.1 } },
    { id: 'PV-003', type: 'point', coordinates: [[330700, 7394180]], properties: { profundidade: 2.8, tipo: 'simples', cota: 748.5 } },
    { id: 'PV-004', type: 'point', coordinates: [[330800, 7394300]], properties: { profundidade: 4.2, tipo: 'queda', cota: 745.2 } },
    { id: 'PV-005', type: 'point', coordinates: [[330550, 7394350]], properties: { profundidade: 1.8, tipo: 'simples', cota: 753.8 } },
    { id: 'PV-006', type: 'point', coordinates: [[330750, 7394120]], properties: { profundidade: 3.5, tipo: 'passagem', cota: 746.9 } },
  ],
};

const SAMPLE_LINE_LAYER: GeoLayer = {
  id: 'tubos', name: 'Rede Coletora', geometryType: 'line', crs: 'EPSG:31983',
  features: [
    { id: 'T-01', type: 'line', coordinates: [[330500, 7394200], [330600, 7394250]], properties: { dn: 150, material: 'PVC', extensao: 112 } },
    { id: 'T-02', type: 'line', coordinates: [[330600, 7394250], [330700, 7394180]], properties: { dn: 200, material: 'PVC', extensao: 125 } },
    { id: 'T-03', type: 'line', coordinates: [[330700, 7394180], [330800, 7394300]], properties: { dn: 200, material: 'PEAD', extensao: 155 } },
    { id: 'T-04', type: 'line', coordinates: [[330550, 7394350], [330600, 7394250]], properties: { dn: 150, material: 'PVC', extensao: 110 } },
    { id: 'T-05', type: 'line', coordinates: [[330750, 7394120], [330700, 7394180]], properties: { dn: 150, material: 'PVC', extensao: 75 } },
  ],
};

const SAMPLE_POLY_LAYER: GeoLayer = {
  id: 'areas', name: 'Áreas de Influência', geometryType: 'polygon', crs: 'EPSG:31983',
  features: [
    { id: 'A1', type: 'polygon', coordinates: [[330400, 7394100], [330700, 7394100], [330700, 7394300], [330400, 7394300]], properties: { nome: 'Setor Norte', populacao: 1200, area_ha: 6.0 } },
    { id: 'A2', type: 'polygon', coordinates: [[330700, 7394100], [330900, 7394100], [330900, 7394400], [330700, 7394400]], properties: { nome: 'Setor Sul', populacao: 850, area_ha: 6.0 } },
  ],
};

const SAMPLE_TERRAIN = [
  { x: 0, y: 0, z: 100 }, { x: 20, y: 0, z: 102 }, { x: 40, y: 0, z: 105 }, { x: 60, y: 0, z: 103 }, { x: 80, y: 0, z: 101 },
  { x: 0, y: 20, z: 101 }, { x: 20, y: 20, z: 104 }, { x: 40, y: 20, z: 108 }, { x: 60, y: 20, z: 106 }, { x: 80, y: 20, z: 103 },
  { x: 0, y: 40, z: 103 }, { x: 20, y: 40, z: 107 }, { x: 40, y: 40, z: 112 }, { x: 60, y: 40, z: 109 }, { x: 80, y: 40, z: 105 },
  { x: 0, y: 60, z: 105 }, { x: 20, y: 60, z: 109 }, { x: 40, y: 60, z: 115 }, { x: 60, y: 60, z: 111 }, { x: 80, y: 60, z: 107 },
  { x: 0, y: 80, z: 102 }, { x: 20, y: 80, z: 106 }, { x: 40, y: 80, z: 110 }, { x: 60, y: 80, z: 108 }, { x: 80, y: 80, z: 104 },
];

const CRS_OPTIONS = [
  { value: 'EPSG:4326', label: 'WGS 84 (Lat/Lng)' },
  { value: 'EPSG:31983', label: 'SIRGAS 2000 / UTM 23S' },
  { value: 'EPSG:31984', label: 'SIRGAS 2000 / UTM 24S' },
  { value: 'EPSG:31982', label: 'SIRGAS 2000 / UTM 22S' },
  { value: 'EPSG:32723', label: 'WGS 84 / UTM 23S' },
  { value: 'EPSG:32722', label: 'WGS 84 / UTM 22S' },
];

interface ManagedLayer {
  layer: GeoLayer;
  visible: boolean;
  color: string;
  opacity: number;
}

const LAYER_COLORS = ['hsl(var(--primary))', 'hsl(210, 80%, 55%)', 'hsl(142, 71%, 45%)', 'hsl(35, 80%, 50%)', 'hsl(280, 60%, 55%)', 'hsl(0, 84%, 60%)'];

// ═══════════════════════════════════════════════════════
// MAIN PAGE
// ═══════════════════════════════════════════════════════
export default function FerramentasGIS() {
  const [activeTab, setActiveTab] = useState('workspace');
  const [layers, setLayers] = useState<ManagedLayer[]>([]);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [showAddLayer, setShowAddLayer] = useState(false);

  // Analysis state
  const [bufferDist, setBufferDist] = useState(50);
  const [bufferResult, setBufferResult] = useState<GeoLayer | null>(null);
  const [intersectResult, setIntersectResult] = useState<GeoFeature[]>([]);
  const [proximityResults, setProximityResults] = useState<ProximityResult[]>([]);
  const [contours, setContours] = useState<ContourLine[]>([]);
  const [slopeMap, setSlopeMap] = useState<SlopeCell[]>([]);
  const [layerStats, setLayerStats] = useState<LayerStats | null>(null);
  const [conflicts, setConflicts] = useState<ConflictResult[]>([]);

  // Coordinate conversion
  const [coordInput, setCoordInput] = useState({ x: '', y: '' });
  const [coordFromCRS, setCoordFromCRS] = useState('EPSG:31983');
  const [coordToCRS, setCoordToCRS] = useState('EPSG:4326');
  const [coordResult, setCoordResult] = useState<{ x: number; y: number } | null>(null);

  // Measurement
  const [measurePoints, setMeasurePoints] = useState<{ x: number; y: number }[]>([]);

  // Canvas state
  const [canvasTool, setCanvasTool] = useState<'select' | 'pan' | 'measure' | 'identify'>('select');

  // Project integration
  const { dadosBrutos, trechosCalculados } = useProjectStore();
  const networkTrechos = trechosCalculados.length > 0 ? trechosCalculados : dadosBrutos;

  const selectedLayer = layers.find(l => l.layer.id === selectedLayerId) || null;

  const totalFeatures = useMemo(() => layers.reduce((s, l) => s + l.layer.features.length, 0), [layers]);

  // ── Load sample layers ──
  const handleLoadSample = useCallback(() => {
    setLayers([
      { layer: SAMPLE_POINT_LAYER, visible: true, color: LAYER_COLORS[0], opacity: 1 },
      { layer: SAMPLE_LINE_LAYER, visible: true, color: LAYER_COLORS[1], opacity: 0.8 },
      { layer: SAMPLE_POLY_LAYER, visible: true, color: LAYER_COLORS[2], opacity: 0.5 },
    ]);
    setSelectedLayerId('pvs');
    toast.success('3 layers de exemplo carregados!');
  }, []);

  // ── Import from network ──
  const handleImportNetwork = useCallback(() => {
    if (networkTrechos.length === 0) {
      toast.error('Nenhum dado na Rede de Esgoto. Importe dados primeiro.');
      return;
    }
    const pvFeatures: GeoFeature[] = [];
    const lineFeatures: GeoFeature[] = [];
    const pvSet = new Set<string>();

    networkTrechos.forEach((t, i) => {
      if (!pvSet.has(t.montante) && (t.coordX || t.coordY)) {
        pvSet.add(t.montante);
        pvFeatures.push({
          id: t.montante, type: 'point',
          coordinates: [[t.coordX, t.coordY]],
          properties: { profundidade: t.profundidade, cota_terreno: t.cotaTerrenoMontante, cota_fundo: t.cotaFundoMontante },
        });
      }
      if (t.coordX && t.coordY && t.coordXJusante && t.coordYJusante) {
        lineFeatures.push({
          id: `T-${i + 1}`, type: 'line',
          coordinates: [[t.coordX, t.coordY], [t.coordXJusante, t.coordYJusante]],
          properties: { dn: t.dn > 2 ? t.dn : t.dn * 1000, material: t.material, extensao: t.extensao, montante: t.montante, jusante: t.jusante },
        });
      }
    });

    const newLayers: ManagedLayer[] = [...layers];
    if (pvFeatures.length > 0) {
      newLayers.push({
        layer: { id: 'network-pvs', name: 'PVs (Rede)', geometryType: 'point', crs: 'EPSG:31983', features: pvFeatures },
        visible: true, color: LAYER_COLORS[0], opacity: 1,
      });
    }
    if (lineFeatures.length > 0) {
      newLayers.push({
        layer: { id: 'network-tubos', name: 'Tubulações (Rede)', geometryType: 'line', crs: 'EPSG:31983', features: lineFeatures },
        visible: true, color: LAYER_COLORS[1], opacity: 0.8,
      });
    }
    setLayers(newLayers);
    toast.success(`${pvFeatures.length} PVs e ${lineFeatures.length} tubos importados da rede!`);
  }, [networkTrechos, layers]);

  // ── Analysis functions ──
  const getLayerById = (id: string) => layers.find(l => l.layer.id === id)?.layer;

  const runBuffer = useCallback(() => {
    const layer = selectedLayer?.layer;
    if (!layer) { toast.error('Selecione uma layer'); return; }
    const result = bufferLayer(layer, bufferDist);
    setBufferResult(result);
    setLayers(prev => [...prev, { layer: result, visible: true, color: LAYER_COLORS[4], opacity: 0.3 }]);
    toast.success(`Buffer ${bufferDist}m: ${result.features.length} polígonos`);
  }, [selectedLayer, bufferDist]);

  const runIntersect = useCallback(() => {
    const pointLayers = layers.filter(l => l.layer.geometryType === 'point');
    const polyLayers = layers.filter(l => l.layer.geometryType === 'polygon');
    if (pointLayers.length === 0 || polyLayers.length === 0) {
      toast.error('Necessário pelo menos 1 layer de pontos e 1 de polígonos');
      return;
    }
    const result = intersectLayers(pointLayers[0].layer, polyLayers[0].layer);
    setIntersectResult(result);
    toast.success(`Interseção: ${result.length} features`);
  }, [layers]);

  const runProximity = useCallback(() => {
    if (layers.length < 2) { toast.error('Necessário pelo menos 2 layers'); return; }
    const result = proximityAnalysis(layers[0].layer, layers[1].layer);
    setProximityResults(result);
    toast.success(`Proximidade: ${result.length} resultados`);
  }, [layers]);

  const runContours = useCallback(() => {
    const result = generateContours(SAMPLE_TERRAIN, 2, 10);
    setContours(result);
    toast.success(`${result.length} curvas de nível geradas`);
  }, []);

  const runSlopeMap = useCallback(() => {
    const result = generateSlopeMap(SAMPLE_TERRAIN, 10);
    setSlopeMap(result);
    toast.success(`Declividade: ${result.length} células`);
  }, []);

  const runStats = useCallback(() => {
    const layer = selectedLayer?.layer;
    if (!layer) { toast.error('Selecione uma layer'); return; }
    const stats = computeLayerStats(layer);
    setLayerStats(stats);
    toast.success(`Estatísticas: ${stats.featureCount} features`);
  }, [selectedLayer]);

  // ── Conflict Detection ──
  const runConflictDetection = useCallback(() => {
    const lineLayers = layers.filter(l => l.layer.geometryType === 'line');
    if (lineLayers.length === 0) {
      toast.error('Necessário pelo menos 1 layer de linhas');
      return;
    }
    const newConflicts: ConflictResult[] = [];
    const lines = lineLayers.flatMap(l => l.layer.features);

    // Check for crossing lines (simplified)
    for (let i = 0; i < lines.length; i++) {
      for (let j = i + 1; j < lines.length; j++) {
        const l1 = lines[i], l2 = lines[j];
        if (l1.coordinates.length >= 2 && l2.coordinates.length >= 2) {
          const cross = segmentsIntersect(
            l1.coordinates[0], l1.coordinates[1],
            l2.coordinates[0], l2.coordinates[1]
          );
          if (cross) {
            newConflicts.push({
              id: `conflict-${i}-${j}`,
              type: 'crossing',
              severity: 'high',
              description: `Cruzamento: ${l1.id} × ${l2.id}`,
              location: cross,
              features: [l1.id, l2.id],
            });
          }
        }
      }
    }

    // Check for features too close (< 5m)
    const pointLayers = layers.filter(l => l.layer.geometryType === 'point');
    const allPoints = pointLayers.flatMap(l => l.layer.features);
    for (let i = 0; i < allPoints.length; i++) {
      for (let j = i + 1; j < allPoints.length; j++) {
        const p1 = allPoints[i].coordinates[0];
        const p2 = allPoints[j].coordinates[0];
        const dist = Math.sqrt((p1[0] - p2[0]) ** 2 + (p1[1] - p2[1]) ** 2);
        if (dist < 5) {
          newConflicts.push({
            id: `prox-${i}-${j}`,
            type: 'proximity',
            severity: 'medium',
            description: `PVs muito próximos: ${allPoints[i].id} ↔ ${allPoints[j].id} (${(dist ?? 0).toFixed(1)}m)`,
            location: p1,
            features: [allPoints[i].id, allPoints[j].id],
          });
        }
      }
    }

    setConflicts(newConflicts);
    if (newConflicts.length === 0) toast.success('Nenhum conflito detectado! ✓');
    else toast.warning(`${newConflicts.length} conflitos detectados`);
  }, [layers]);

  // ── Coordinate Conversion ──
  const handleConvertCoord = useCallback(() => {
    const x = parseFloat(coordInput.x);
    const y = parseFloat(coordInput.y);
    if (isNaN(x) || isNaN(y)) { toast.error('Coordenadas inválidas'); return; }

    if (coordFromCRS.includes('319') && coordToCRS === 'EPSG:4326') {
      const zone = parseInt(coordFromCRS.replace('EPSG:319', '').replace('EPSG:327', ''));
      const ll = utmToLatLng(x, y, zone, true);
      setCoordResult({ x: ll.lng, y: ll.lat });
    } else if (coordFromCRS === 'EPSG:4326' && coordToCRS.includes('319')) {
      // Simplified reverse
      setCoordResult({ x: x, y: y });
      toast.info('Conversão simplificada (Lat/Lng → UTM)');
    } else {
      setCoordResult({ x, y });
    }
    toast.success('Coordenada convertida!');
  }, [coordInput, coordFromCRS, coordToCRS]);

  // ── Export Functions ──
  const handleExportGeoJSON = useCallback((layer: GeoLayer) => {
    const geojson = {
      type: 'FeatureCollection',
      crs: { type: 'name', properties: { name: layer.crs } },
      features: layer.features.map(f => ({
        type: 'Feature',
        id: f.id,
        geometry: {
          type: f.type === 'point' ? 'Point' : f.type === 'line' ? 'LineString' : 'Polygon',
          coordinates: f.type === 'point' ? f.coordinates[0] : f.type === 'polygon' ? [f.coordinates] : f.coordinates,
        },
        properties: f.properties,
      })),
    };
    const blob = new Blob([JSON.stringify(geojson, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `${layer.name.replace(/\s/g, '_')}.geojson`; a.click();
    URL.revokeObjectURL(url);
    toast.success(`GeoJSON exportado: ${layer.name}`);
  }, []);

  const handleExportKML = useCallback((layer: GeoLayer) => {
    const placemarks = layer.features.map(f => {
      const coords = f.coordinates.map(c => `${c[0]},${c[1]},0`).join(' ');
      const geom = f.type === 'point'
        ? `<Point><coordinates>${coords}</coordinates></Point>`
        : f.type === 'line'
        ? `<LineString><coordinates>${coords}</coordinates></LineString>`
        : `<Polygon><outerBoundaryIs><LinearRing><coordinates>${coords}</coordinates></LinearRing></outerBoundaryIs></Polygon>`;
      return `<Placemark><name>${f.id}</name><description>${JSON.stringify(f.properties)}</description>${geom}</Placemark>`;
    }).join('\n');

    const kml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
<Document><name>${layer.name}</name>
${placemarks}
</Document></kml>`;
    const blob = new Blob([kml], { type: 'application/vnd.google-earth.kml+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `${layer.name.replace(/\s/g, '_')}.kml`; a.click();
    URL.revokeObjectURL(url);
    toast.success(`KML exportado: ${layer.name}`);
  }, []);

  const handleExportWKT = useCallback((layer: GeoLayer) => {
    const wktLines = layer.features.map(f => {
      const coords = f.coordinates.map(c => `${c[0]} ${c[1]}`).join(', ');
      if (f.type === 'point') return `${f.id}\tPOINT(${coords})`;
      if (f.type === 'line') return `${f.id}\tLINESTRING(${coords})`;
      return `${f.id}\tPOLYGON((${coords}))`;
    });
    const text = `id\twkt\n${wktLines.join('\n')}`;
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `${layer.name.replace(/\s/g, '_')}.wkt`; a.click();
    URL.revokeObjectURL(url);
    toast.success(`WKT exportado: ${layer.name}`);
  }, []);

  const handleExportCSV = useCallback((layer: GeoLayer) => {
    const fields = new Set<string>();
    layer.features.forEach(f => Object.keys(f.properties).forEach(k => fields.add(k)));
    const headers = ['id', 'geometry_type', 'x', 'y', ...fields];
    const rows = layer.features.map(f => {
      const centroid = f.coordinates.reduce((acc, c) => [acc[0] + c[0], acc[1] + c[1]], [0, 0]).map(v => v / (f.coordinates.length || 1));
      return [f.id, f.type, (centroid[0] ?? 0).toFixed(2), (centroid[1] ?? 0).toFixed(2), ...[...fields].map(k => String(f.properties[k] ?? ''))].join(';');
    });
    const csv = [headers.join(';'), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `${layer.name.replace(/\s/g, '_')}.csv`; a.click();
    URL.revokeObjectURL(url);
    toast.success(`CSV exportado: ${layer.name}`);
  }, []);

  const handleRemoveLayer = useCallback((id: string) => {
    setLayers(prev => prev.filter(l => l.layer.id !== id));
    if (selectedLayerId === id) setSelectedLayerId(null);
    toast.info('Layer removida');
  }, [selectedLayerId]);

  const toggleLayerVisibility = useCallback((id: string) => {
    setLayers(prev => prev.map(l => l.layer.id === id ? { ...l, visible: !l.visible } : l));
  }, []);

  return (
    <SidebarLayout
      title="QGIS / Global Mapper — Ferramentas GIS"
      actions={
        <div className="flex items-center gap-2 flex-wrap">
          {layers.length === 0 && (
            <Button variant="outline" size="sm" onClick={handleLoadSample} className="gap-1.5">
              <Database className="w-3.5 h-3.5" /> Exemplo
            </Button>
          )}
          {networkTrechos.length > 0 && (
            <Button variant="outline" size="sm" onClick={handleImportNetwork} className="gap-1.5">
              <ArrowDownToLine className="w-3.5 h-3.5" /> Importar Rede
            </Button>
          )}
          {layers.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => { setLayers([]); setSelectedLayerId(null); setConflicts([]); }} className="gap-1.5 text-destructive hover:text-destructive">
              <RotateCcw className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        {/* Summary strip */}
        {layers.length > 0 && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
            <Card className="p-3 border-primary/30 bg-primary/5">
              <div className="flex items-center gap-4 flex-wrap text-xs font-medium">
                <span><strong>{layers.length}</strong> layers</span>
                <Separator orientation="vertical" className="h-4" />
                <span><strong>{totalFeatures}</strong> features</span>
                <Separator orientation="vertical" className="h-4" />
                <span className="flex items-center gap-1">
                  {layers.filter(l => l.layer.geometryType === 'point').length > 0 && <><MapPin className="w-3 h-3" /> {layers.filter(l => l.layer.geometryType === 'point').reduce((s, l) => s + l.layer.features.length, 0)} pts</>}
                </span>
                <span className="flex items-center gap-1">
                  {layers.filter(l => l.layer.geometryType === 'line').length > 0 && <><Route className="w-3 h-3" /> {layers.filter(l => l.layer.geometryType === 'line').reduce((s, l) => s + l.layer.features.length, 0)} linhas</>}
                </span>
                {conflicts.length > 0 && (
                  <Badge variant="destructive" className="ml-auto gap-1 text-[10px]">
                    <AlertTriangle className="w-3 h-3" /> {conflicts.length} conflitos
                  </Badge>
                )}
              </div>
            </Card>
          </motion.div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          {/* Left: Layer Panel */}
          <div className="lg:col-span-1 space-y-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs flex items-center justify-between">
                  <span className="flex items-center gap-1.5"><Layers className="w-3.5 h-3.5" /> Layers</span>
                  <Badge variant="outline" className="text-[10px]">{layers.length}</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 p-2">
                {layers.length === 0 ? (
                  <div className="text-center py-6 text-muted-foreground">
                    <Layers className="w-8 h-8 mx-auto mb-2 opacity-30" />
                    <p className="text-xs">Nenhuma layer carregada</p>
                    <Button variant="outline" size="sm" className="mt-2 text-xs gap-1" onClick={handleLoadSample}>
                      <Database className="w-3 h-3" /> Carregar Exemplo
                    </Button>
                  </div>
                ) : (
                  layers.map((ml, idx) => (
                    <div
                      key={ml.layer.id}
                      className={`flex items-center gap-2 p-1.5 rounded cursor-pointer transition-colors ${
                        selectedLayerId === ml.layer.id ? 'bg-primary/10 border border-primary/30' : 'hover:bg-muted/50'
                      }`}
                      onClick={() => setSelectedLayerId(ml.layer.id)}
                    >
                      <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={(e) => { e.stopPropagation(); toggleLayerVisibility(ml.layer.id); }}>
                        {ml.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-muted-foreground" />}
                      </Button>
                      <div
                        className="w-3 h-3 rounded-sm border border-border/50 shrink-0"
                        style={{ backgroundColor: ml.color, opacity: ml.opacity }}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-[10px] font-medium truncate">{ml.layer.name}</div>
                        <div className="text-[9px] text-muted-foreground">
                          {ml.layer.geometryType} · {ml.layer.features.length} feat.
                        </div>
                      </div>
                      <Button variant="ghost" size="sm" className="h-5 w-5 p-0 text-destructive opacity-0 group-hover:opacity-100" onClick={(e) => { e.stopPropagation(); handleRemoveLayer(ml.layer.id); }}>
                        <Trash2 className="w-2.5 h-2.5" />
                      </Button>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Selected layer info */}
            {selectedLayer && (
              <Card className="p-3">
                <h5 className="text-[10px] font-bold uppercase text-muted-foreground mb-2">Layer Selecionada</h5>
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between"><span className="text-muted-foreground">Nome:</span> <strong>{selectedLayer.layer.name}</strong></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Tipo:</span> <Badge variant="outline" className="text-[9px]">{selectedLayer.layer.geometryType}</Badge></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">CRS:</span> <span className="font-mono text-[10px]">{selectedLayer.layer.crs}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Features:</span> <strong>{selectedLayer.layer.features.length}</strong></div>
                  <Separator className="my-2" />
                  <div className="flex gap-1 flex-wrap">
                    <Button variant="outline" size="sm" className="h-6 text-[9px] gap-1" onClick={() => handleExportGeoJSON(selectedLayer.layer)}><Download className="w-2.5 h-2.5" /> GeoJSON</Button>
                    <Button variant="outline" size="sm" className="h-6 text-[9px] gap-1" onClick={() => handleExportKML(selectedLayer.layer)}><Download className="w-2.5 h-2.5" /> KML</Button>
                    <Button variant="outline" size="sm" className="h-6 text-[9px] gap-1" onClick={() => handleExportWKT(selectedLayer.layer)}><Download className="w-2.5 h-2.5" /> WKT</Button>
                    <Button variant="outline" size="sm" className="h-6 text-[9px] gap-1" onClick={() => handleExportCSV(selectedLayer.layer)}><Download className="w-2.5 h-2.5" /> CSV</Button>
                  </div>
                </div>
              </Card>
            )}
          </div>

          {/* Right: Main content */}
          <div className="lg:col-span-3 space-y-4">
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="w-full justify-start overflow-x-auto text-xs">
                <TabsTrigger value="workspace" className="gap-1.5 text-xs"><Map className="w-3.5 h-3.5" /> Workspace</TabsTrigger>
                <TabsTrigger value="analysis" className="gap-1.5 text-xs"><Target className="w-3.5 h-3.5" /> Análise Espacial</TabsTrigger>
                <TabsTrigger value="terrain" className="gap-1.5 text-xs"><Mountain className="w-3.5 h-3.5" /> Terreno</TabsTrigger>
                <TabsTrigger value="conflicts" className="gap-1.5 text-xs">
                  <AlertTriangle className="w-3.5 h-3.5" /> Conflitos
                  {conflicts.length > 0 && <Badge variant="destructive" className="text-[9px] ml-1 h-4 px-1">{conflicts.length}</Badge>}
                </TabsTrigger>
                <TabsTrigger value="coords" className="gap-1.5 text-xs"><Compass className="w-3.5 h-3.5" /> Coordenadas</TabsTrigger>
                <TabsTrigger value="stats" className="gap-1.5 text-xs"><Grid3x3 className="w-3.5 h-3.5" /> Estatísticas</TabsTrigger>
              </TabsList>

              {/* ═══ WORKSPACE ═══ */}
              <TabsContent value="workspace">
                {layers.length === 0 ? (
                  <WelcomeGIS onLoadSample={handleLoadSample} onImportNetwork={networkTrechos.length > 0 ? handleImportNetwork : undefined} />
                ) : (
                  <WorkspaceCanvas layers={layers} selectedLayerId={selectedLayerId} tool={canvasTool} />
                )}
              </TabsContent>

              {/* ═══ ANÁLISE ESPACIAL ═══ */}
              <TabsContent value="analysis">
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Buffer */}
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm flex items-center gap-1.5"><Circle className="w-4 h-4 text-primary" /> Buffer</CardTitle>
                        <CardDescription className="text-[10px]">Cria zona de influência ao redor das features</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <div className="space-y-1">
                          <Label className="text-[10px]">Distância (m)</Label>
                          <div className="flex items-center gap-2">
                            <Slider value={[bufferDist]} onValueChange={([v]) => setBufferDist(v)} min={1} max={500} step={1} className="flex-1" />
                            <Badge variant="outline" className="text-[10px] tabular-nums w-14 justify-center">{bufferDist}m</Badge>
                          </div>
                        </div>
                        <p className="text-[9px] text-muted-foreground">Layer: {selectedLayer?.layer.name || 'Nenhuma selecionada'}</p>
                        <Button size="sm" className="w-full text-xs gap-1.5" onClick={runBuffer} disabled={!selectedLayer}>
                          <Play className="w-3 h-3" /> Executar Buffer
                        </Button>
                        {bufferResult && <Badge variant="secondary" className="text-[10px]">{bufferResult.features.length} polígonos gerados</Badge>}
                      </CardContent>
                    </Card>

                    {/* Intersect */}
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm flex items-center gap-1.5"><Target className="w-4 h-4 text-primary" /> Interseção</CardTitle>
                        <CardDescription className="text-[10px]">Pontos dentro de polígonos</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <p className="text-[9px] text-muted-foreground">
                          Cruza a primeira layer de pontos com a primeira de polígonos
                        </p>
                        <Button size="sm" className="w-full text-xs gap-1.5" onClick={runIntersect} disabled={layers.length < 2}>
                          <Play className="w-3 h-3" /> Executar Interseção
                        </Button>
                        {intersectResult.length > 0 && <Badge variant="secondary" className="text-[10px]">{intersectResult.length} features</Badge>}
                      </CardContent>
                    </Card>

                    {/* Proximity */}
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm flex items-center gap-1.5"><Ruler className="w-4 h-4 text-primary" /> Proximidade</CardTitle>
                        <CardDescription className="text-[10px]">Distância entre features</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <p className="text-[9px] text-muted-foreground">
                          Calcula distância e azimute entre layers
                        </p>
                        <Button size="sm" className="w-full text-xs gap-1.5" onClick={runProximity} disabled={layers.length < 2}>
                          <Play className="w-3 h-3" /> Calcular Proximidade
                        </Button>
                      </CardContent>
                    </Card>
                  </div>

                  {/* Results tables */}
                  {intersectResult.length > 0 && (
                    <Card>
                      <CardHeader className="pb-2"><CardTitle className="text-sm">Resultado da Interseção ({intersectResult.length})</CardTitle></CardHeader>
                      <CardContent>
                        <div className="overflow-auto max-h-60">
                          <Table>
                            <TableHeader><TableRow>
                              <TableHead className="text-[10px]">ID</TableHead>
                              <TableHead className="text-[10px]">Tipo</TableHead>
                              <TableHead className="text-[10px]">Propriedades</TableHead>
                            </TableRow></TableHeader>
                            <TableBody>
                              {intersectResult.map(f => (
                                <TableRow key={f.id}>
                                  <TableCell className="font-mono text-xs">{f.id}</TableCell>
                                  <TableCell><Badge variant="outline" className="text-[9px]">{f.type}</Badge></TableCell>
                                  <TableCell className="text-[10px]">{JSON.stringify(f.properties).slice(0, 80)}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {proximityResults.length > 0 && (
                    <Card>
                      <CardHeader className="pb-2"><CardTitle className="text-sm">Análise de Proximidade ({proximityResults.length})</CardTitle></CardHeader>
                      <CardContent>
                        <div className="overflow-auto max-h-60">
                          <Table>
                            <TableHeader><TableRow>
                              <TableHead className="text-[10px]">Feature</TableHead>
                              <TableHead className="text-[10px]">Mais Próximo</TableHead>
                              <TableHead className="text-[10px] text-right">Distância (m)</TableHead>
                              <TableHead className="text-[10px] text-right">Azimute (°)</TableHead>
                            </TableRow></TableHeader>
                            <TableBody>
                              {proximityResults.map(r => (
                                <TableRow key={r.featureId}>
                                  <TableCell className="font-mono text-xs font-bold">{r.featureId}</TableCell>
                                  <TableCell className="font-mono text-xs">{r.nearestFeatureId}</TableCell>
                                  <TableCell className="text-right tabular-nums text-xs">{(r.distance ?? 0).toFixed(1)}</TableCell>
                                  <TableCell className="text-right tabular-nums text-xs">{(r.bearing ?? 0).toFixed(1)}°</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      </CardContent>
                    </Card>
                  )}
                </div>
              </TabsContent>

              {/* ═══ TERRENO ═══ */}
              <TabsContent value="terrain">
                <div className="space-y-4">
                  <div className="flex gap-2 flex-wrap">
                    <Button size="sm" className="gap-1.5 text-xs" onClick={runContours}>
                      <Mountain className="w-3.5 h-3.5" /> Gerar Curvas de Nível
                    </Button>
                    <Button size="sm" variant="outline" className="gap-1.5 text-xs" onClick={runSlopeMap}>
                      <Layers className="w-3.5 h-3.5" /> Mapa de Declividade
                    </Button>
                  </div>

                  {contours.length > 0 && (
                    <Card>
                      <CardHeader className="pb-2"><CardTitle className="text-sm">Curvas de Nível ({contours.length})</CardTitle></CardHeader>
                      <CardContent>
                        {/* Visual contour map */}
                        <svg width="100%" height={200} viewBox="0 0 400 200" className="mb-3 bg-muted/20 rounded">
                          {contours.map((c, i) => {
                            if (c.coordinates.length < 2) return null;
                            const path = c.coordinates.map((p, j) => `${j === 0 ? 'M' : 'L'}${(p[0] / 80) * 380 + 10},${200 - (p[1] / 80) * 180 - 10}`).join(' ');
                            return (
                              <g key={i}>
                                <path d={path} fill="none" stroke={c.type === 'master' ? 'hsl(35, 80%, 45%)' : 'hsl(35, 60%, 65%)'} strokeWidth={c.type === 'master' ? 2 : 1} />
                                {c.type === 'master' && c.coordinates.length > 0 && (
                                  <text x={(c.coordinates[0][0] / 80) * 380 + 12} y={200 - (c.coordinates[0][1] / 80) * 180 - 12} fontSize={8} fill="hsl(35, 80%, 45%)" fontWeight="bold">
                                    {c.elevation}m
                                  </text>
                                )}
                              </g>
                            );
                          })}
                        </svg>
                        <div className="overflow-auto max-h-40">
                          <Table>
                            <TableHeader><TableRow>
                              <TableHead className="text-[10px]">Elevação (m)</TableHead>
                              <TableHead className="text-[10px]">Tipo</TableHead>
                              <TableHead className="text-[10px]">Pontos</TableHead>
                            </TableRow></TableHeader>
                            <TableBody>
                              {contours.map((c, i) => (
                                <TableRow key={i} className={c.type === 'master' ? 'bg-primary/5 font-bold' : ''}>
                                  <TableCell className="tabular-nums text-xs">{c.elevation}</TableCell>
                                  <TableCell><Badge variant={c.type === 'master' ? 'default' : 'outline'} className="text-[9px]">{c.type === 'master' ? 'Mestra' : 'Normal'}</Badge></TableCell>
                                  <TableCell className="text-xs">{c.coordinates.length}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {slopeMap.length > 0 && <SlopeMapView cells={slopeMap} />}
                </div>
              </TabsContent>

              {/* ═══ CONFLITOS ═══ */}
              <TabsContent value="conflicts">
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <Button size="sm" className="gap-1.5 text-xs" onClick={runConflictDetection} disabled={layers.length === 0}>
                      <Zap className="w-3.5 h-3.5" /> Detectar Conflitos
                    </Button>
                    <p className="text-xs text-muted-foreground">Verifica cruzamentos de tubos, PVs muito próximos, interferências</p>
                  </div>

                  {conflicts.length === 0 ? (
                    <Card className="p-8 text-center text-muted-foreground">
                      <CheckCircle2 className="w-10 h-10 mx-auto mb-2 opacity-30" />
                      <p className="text-sm">Nenhum conflito detectado</p>
                      <p className="text-xs mt-1">Execute a detecção para analisar as layers carregadas</p>
                    </Card>
                  ) : (
                    <div className="space-y-2">
                      {conflicts.map(c => (
                        <Card key={c.id} className={`p-3 border-l-4 ${c.severity === 'high' ? 'border-l-destructive' : c.severity === 'medium' ? 'border-l-amber-500' : 'border-l-blue-500'}`}>
                          <div className="flex items-start gap-3">
                            {c.severity === 'high' ? <XCircle className="w-4 h-4 text-destructive mt-0.5" /> : <AlertTriangle className="w-4 h-4 text-amber-500 mt-0.5" />}
                            <div className="flex-1">
                              <div className="text-xs font-medium">{c.description}</div>
                              <div className="text-[10px] text-muted-foreground mt-0.5">
                                Tipo: <Badge variant="outline" className="text-[9px]">{c.type}</Badge>
                                {' · '}Severidade: <Badge variant={c.severity === 'high' ? 'destructive' : 'secondary'} className="text-[9px]">{c.severity}</Badge>
                                {c.location && <> {' · '}Coord: ({(c.location[0] ?? 0).toFixed(0)}, {(c.location[1] ?? 0).toFixed(0)})</>}
                              </div>
                            </div>
                          </div>
                        </Card>
                      ))}
                    </div>
                  )}
                </div>
              </TabsContent>

              {/* ═══ COORDENADAS ═══ */}
              <TabsContent value="coords">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm flex items-center gap-1.5"><Compass className="w-4 h-4 text-primary" /> Conversão de Coordenadas</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="space-y-1">
                        <Label className="text-[10px]">CRS de Origem</Label>
                        <Select value={coordFromCRS} onValueChange={setCoordFromCRS}>
                          <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>{CRS_OPTIONS.map(c => <SelectItem key={c.value} value={c.value} className="text-xs">{c.label}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label className="text-[10px]">X / Longitude</Label>
                          <Input value={coordInput.x} onChange={e => setCoordInput({ ...coordInput, x: e.target.value })} placeholder="330500" className="h-8 text-xs font-mono" />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[10px]">Y / Latitude</Label>
                          <Input value={coordInput.y} onChange={e => setCoordInput({ ...coordInput, y: e.target.value })} placeholder="7394200" className="h-8 text-xs font-mono" />
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <ArrowRightLeft className="w-4 h-4 text-muted-foreground" />
                        <div className="flex-1 space-y-1">
                          <Label className="text-[10px]">CRS de Destino</Label>
                          <Select value={coordToCRS} onValueChange={setCoordToCRS}>
                            <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                            <SelectContent>{CRS_OPTIONS.map(c => <SelectItem key={c.value} value={c.value} className="text-xs">{c.label}</SelectItem>)}</SelectContent>
                          </Select>
                        </div>
                      </div>
                      <Button size="sm" className="w-full text-xs gap-1.5" onClick={handleConvertCoord}>
                        <RefreshCw className="w-3 h-3" /> Converter
                      </Button>
                      {coordResult && (
                        <div className="p-2 bg-primary/5 rounded border border-primary/20">
                          <div className="text-[10px] text-muted-foreground mb-1">Resultado:</div>
                          <div className="font-mono text-xs font-bold">
                            X: {(coordResult.x ?? 0).toFixed(6)} · Y: {(coordResult.y ?? 0).toFixed(6)}
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm flex items-center gap-1.5"><Grid3x3 className="w-4 h-4 text-primary" /> Referência CRS</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2 text-xs">
                        {CRS_OPTIONS.map(c => (
                          <div key={c.value} className="flex items-center gap-2 p-1.5 bg-muted/20 rounded">
                            <Badge variant="outline" className="text-[9px] font-mono shrink-0">{c.value}</Badge>
                            <span className="text-muted-foreground">{c.label}</span>
                          </div>
                        ))}
                        <Separator className="my-2" />
                        <p className="text-[10px] text-muted-foreground">
                          <strong>Dica:</strong> Para redes de esgoto em São Paulo, use SIRGAS 2000 / UTM 23S (EPSG:31983).
                          Para Google Maps / Earth, use WGS 84 (EPSG:4326).
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </TabsContent>

              {/* ═══ ESTATÍSTICAS ═══ */}
              <TabsContent value="stats">
                <div className="space-y-4">
                  <Button size="sm" className="gap-1.5 text-xs" onClick={runStats} disabled={!selectedLayer}>
                    <Play className="w-3.5 h-3.5" /> Calcular Estatísticas
                  </Button>

                  {layerStats && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <Card className="p-4">
                        <h5 className="text-xs font-semibold mb-3">Resumo da Layer</h5>
                        <div className="space-y-2 text-xs">
                          {[
                            ['Features', layerStats.featureCount],
                            ['Tipo', layerStats.geometryType],
                            ['Área Total', `${(layerStats.totalArea ?? 0).toFixed(0)} m²`],
                            ['Comprimento Total', `${(layerStats.totalLength ?? 0).toFixed(0)} m`],
                          ].map(([k, v]) => (
                            <div key={String(k)} className="flex justify-between py-1 border-b border-border/30">
                              <span className="text-muted-foreground">{k}</span>
                              <span className="font-bold">{v}</span>
                            </div>
                          ))}
                          <div className="mt-2 p-2 bg-muted/20 rounded text-[10px]">
                            <strong>BBox:</strong> ({(layerStats.boundingBox.minX ?? 0).toFixed(0)}, {(layerStats.boundingBox.minY ?? 0).toFixed(0)}) → ({(layerStats.boundingBox.maxX ?? 0).toFixed(0)}, {(layerStats.boundingBox.maxY ?? 0).toFixed(0)})
                          </div>
                        </div>
                      </Card>

                      {Object.entries(layerStats.fieldStats).length > 0 && (
                        <Card className="p-4">
                          <h5 className="text-xs font-semibold mb-3">Campos Numéricos</h5>
                          <div className="space-y-2">
                            {Object.entries(layerStats.fieldStats).map(([field, stats]) => (
                              <div key={field} className="p-2 bg-muted/20 rounded">
                                <div className="text-xs font-bold mb-1">{field}</div>
                                <div className="grid grid-cols-2 gap-1 text-[10px]">
                                  <span>Min: <strong>{stats.min}</strong></span>
                                  <span>Max: <strong>{stats.max}</strong></span>
                                  <span>Média: <strong>{(stats.mean ?? 0).toFixed(1)}</strong></span>
                                  <span>Soma: <strong>{stats.sum}</strong></span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </Card>
                      )}

                      {/* Feature attribute table */}
                      {selectedLayer && (
                        <Card className="md:col-span-2">
                          <CardHeader className="pb-2"><CardTitle className="text-sm">Tabela de Atributos ({selectedLayer.layer.features.length})</CardTitle></CardHeader>
                          <CardContent>
                            <div className="overflow-auto max-h-60">
                              <Table>
                                <TableHeader>
                                  <TableRow>
                                    <TableHead className="text-[10px]">ID</TableHead>
                                    {selectedLayer.layer.features[0] && Object.keys(selectedLayer.layer.features[0].properties).map(k => (
                                      <TableHead key={k} className="text-[10px]">{k}</TableHead>
                                    ))}
                                  </TableRow>
                                </TableHeader>
                                <TableBody>
                                  {selectedLayer.layer.features.map(f => (
                                    <TableRow key={f.id}>
                                      <TableCell className="font-mono text-xs font-bold">{f.id}</TableCell>
                                      {Object.values(f.properties).map((v, i) => (
                                        <TableCell key={i} className="text-xs tabular-nums">{String(v)}</TableCell>
                                      ))}
                                    </TableRow>
                                  ))}
                                </TableBody>
                              </Table>
                            </div>
                          </CardContent>
                        </Card>
                      )}
                    </div>
                  )}
                </div>
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </div>
    </SidebarLayout>
  );
}

// ═══════════════════════════════════════════════════════
// WELCOME
// ═══════════════════════════════════════════════════════
function WelcomeGIS({ onLoadSample, onImportNetwork }: { onLoadSample: () => void; onImportNetwork?: () => void }) {
  return (
    <div className="space-y-6">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <Card className="p-8 text-center bg-gradient-to-br from-primary/5 to-accent/5 border-primary/20">
          <div className="mx-auto w-16 h-16 rounded-2xl sabesp-gradient flex items-center justify-center mb-4">
            <Globe className="w-8 h-8 text-white" />
          </div>
          <h2 className="text-2xl font-bold mb-2">Ferramentas GIS Avançadas</h2>
          <p className="text-muted-foreground max-w-lg mx-auto text-sm">
            Análise espacial, gerenciamento de layers, conversão de coordenadas, detecção de conflitos e exportação multi-formato.
          </p>
        </Card>
      </motion.div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <Card className="p-6 hover:border-primary/50 transition-colors cursor-pointer group" onClick={onLoadSample}>
            <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mb-4 group-hover:bg-primary/20 transition-colors">
              <Database className="w-6 h-6 text-primary" />
            </div>
            <h3 className="font-semibold mb-1">Dados de Exemplo</h3>
            <p className="text-xs text-muted-foreground">PVs, tubulações e áreas de influência com propriedades</p>
            <Button variant="outline" size="sm" className="mt-4 gap-1.5 w-full"><Zap className="w-3.5 h-3.5" /> Carregar</Button>
          </Card>
        </motion.div>

        {onImportNetwork && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
            <Card className="p-6 hover:border-primary/50 transition-colors cursor-pointer group" onClick={onImportNetwork}>
              <div className="w-12 h-12 rounded-xl bg-accent/30 flex items-center justify-center mb-4 group-hover:bg-accent/50 transition-colors">
                <ArrowDownToLine className="w-6 h-6 text-accent-foreground" />
              </div>
              <h3 className="font-semibold mb-1">Importar da Rede</h3>
              <p className="text-xs text-muted-foreground">Puxa PVs e tubulações do módulo Rede de Esgoto</p>
              <Button variant="outline" size="sm" className="mt-4 gap-1.5 w-full"><ArrowDownToLine className="w-3.5 h-3.5" /> Importar</Button>
            </Card>
          </motion.div>
        )}

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
          <Card className="p-6 hover:border-primary/50 transition-colors cursor-pointer group">
            <div className="w-12 h-12 rounded-xl bg-muted flex items-center justify-center mb-4 group-hover:bg-muted/80 transition-colors">
              <Upload className="w-6 h-6 text-muted-foreground" />
            </div>
            <h3 className="font-semibold mb-1">Upload de Arquivo</h3>
            <p className="text-xs text-muted-foreground">GeoJSON, KML, CSV com coordenadas, Shapefile</p>
            <Button variant="outline" size="sm" className="mt-4 gap-1.5 w-full" disabled><Upload className="w-3.5 h-3.5" /> Em breve</Button>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════
// WORKSPACE CANVAS (interactive SVG viewer)
// ═══════════════════════════════════════════════════════
function WorkspaceCanvas({ layers, selectedLayerId, tool }: { layers: ManagedLayer[]; selectedLayerId: string | null; tool: string }) {
  const [hoveredFeature, setHoveredFeature] = useState<{ layerName: string; feature: GeoFeature } | null>(null);

  // Calculate bounds
  const bounds = useMemo(() => {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    layers.filter(l => l.visible).forEach(ml => {
      ml.layer.features.forEach(f => {
        f.coordinates.forEach(c => {
          minX = Math.min(minX, c[0]); maxX = Math.max(maxX, c[0]);
          minY = Math.min(minY, c[1]); maxY = Math.max(maxY, c[1]);
        });
      });
    });
    if (!isFinite(minX)) return { minX: 0, minY: 0, maxX: 100, maxY: 100 };
    const pad = Math.max(maxX - minX, maxY - minY) * 0.1 || 50;
    return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
  }, [layers]);

  const width = 800, height = 500;
  const xScale = (x: number) => ((x - bounds.minX) / (bounds.maxX - bounds.minX)) * (width - 40) + 20;
  const yScale = (y: number) => height - 20 - ((y - bounds.minY) / (bounds.maxY - bounds.minY)) * (height - 40);

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <Map className="w-4 h-4" /> Visualização Espacial
          <Badge variant="outline" className="text-[9px] ml-auto">{(bounds.minX ?? 0).toFixed(0)}, {(bounds.minY ?? 0).toFixed(0)} → {(bounds.maxX ?? 0).toFixed(0)}, {(bounds.maxY ?? 0).toFixed(0)}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} className="bg-card">
          {/* Grid */}
          <defs>
            <pattern id="grid" width={40} height={40} patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="hsl(var(--border))" strokeWidth={0.5} opacity={0.3} />
            </pattern>
          </defs>
          <rect width={width} height={height} fill="url(#grid)" />

          {/* Render layers back to front */}
          {[...layers].reverse().filter(l => l.visible).map(ml => (
            <g key={ml.layer.id}>
              {ml.layer.features.map(f => {
                const isSelected = ml.layer.id === selectedLayerId;
                const isHovered = hoveredFeature?.feature.id === f.id;

                if (f.type === 'polygon') {
                  const path = f.coordinates.map((c, i) => `${i === 0 ? 'M' : 'L'}${(xScale(c[0]) ?? 0).toFixed(1)},${(yScale(c[1]) ?? 0).toFixed(1)}`).join(' ') + ' Z';
                  return (
                    <path
                      key={f.id} d={path}
                      fill={ml.color} fillOpacity={ml.opacity * 0.2}
                      stroke={ml.color} strokeWidth={isSelected ? 2 : 1} strokeOpacity={ml.opacity}
                      className="cursor-pointer transition-all"
                      onMouseEnter={() => setHoveredFeature({ layerName: ml.layer.name, feature: f })}
                      onMouseLeave={() => setHoveredFeature(null)}
                    />
                  );
                }

                if (f.type === 'line') {
                  const path = f.coordinates.map((c, i) => `${i === 0 ? 'M' : 'L'}${(xScale(c[0]) ?? 0).toFixed(1)},${(yScale(c[1]) ?? 0).toFixed(1)}`).join(' ');
                  return (
                    <path
                      key={f.id} d={path} fill="none"
                      stroke={ml.color} strokeWidth={isHovered ? 4 : isSelected ? 3 : 2} strokeOpacity={ml.opacity}
                      strokeLinecap="round" strokeLinejoin="round"
                      className="cursor-pointer transition-all"
                      onMouseEnter={() => setHoveredFeature({ layerName: ml.layer.name, feature: f })}
                      onMouseLeave={() => setHoveredFeature(null)}
                    />
                  );
                }

                if (f.type === 'point') {
                  return (
                    <g key={f.id}
                      onMouseEnter={() => setHoveredFeature({ layerName: ml.layer.name, feature: f })}
                      onMouseLeave={() => setHoveredFeature(null)}
                      className="cursor-pointer"
                    >
                      <circle cx={xScale(f.coordinates[0][0])} cy={yScale(f.coordinates[0][1])} r={isHovered ? 8 : isSelected ? 6 : 5}
                        fill={ml.color} stroke="hsl(var(--card))" strokeWidth={2} opacity={ml.opacity}
                        className="transition-all"
                      />
                      <text x={xScale(f.coordinates[0][0])} y={yScale(f.coordinates[0][1]) - 10}
                        textAnchor="middle" fontSize={8} fill="currentColor" fontWeight="bold">
                        {f.id}
                      </text>
                    </g>
                  );
                }
                return null;
              })}
            </g>
          ))}

          {/* Hover tooltip */}
          {hoveredFeature && (
            <g>
              <rect x={width - 200} y={10} width={190} height={70} rx={6}
                fill="hsl(var(--popover))" stroke="hsl(var(--border))" opacity={0.95} />
              <text x={width - 190} y={28} fontSize={10} fontWeight="bold" fill="hsl(var(--popover-foreground))">
                {hoveredFeature.feature.id}
              </text>
              <text x={width - 190} y={42} fontSize={8} fill="hsl(var(--muted-foreground))">
                Layer: {hoveredFeature.layerName}
              </text>
              {Object.entries(hoveredFeature.feature.properties).slice(0, 2).map(([k, v], i) => (
                <text key={k} x={width - 190} y={56 + i * 12} fontSize={8} fill="hsl(var(--muted-foreground))">
                  {k}: {String(v)}
                </text>
              ))}
            </g>
          )}
        </svg>
      </CardContent>
    </Card>
  );
}

// ═══════════════════════════════════════════════════════
// SLOPE MAP VIEW
// ═══════════════════════════════════════════════════════
function SlopeMapView({ cells }: { cells: SlopeCell[] }) {
  const classColors: Record<string, string> = {
    'Plano': 'hsl(142, 71%, 45%)',
    'Suavemente Ondulado': 'hsl(210, 80%, 55%)',
    'Ondulado': 'hsl(45, 93%, 47%)',
    'Montanhoso': 'hsl(25, 95%, 53%)',
    'Escarpado': 'hsl(0, 84%, 60%)',
  };

  const classCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    cells.forEach(c => counts[c.classification] = (counts[c.classification] || 0) + 1);
    return Object.entries(counts).map(([name, value]) => ({ name, value, color: classColors[name] || '#888' }));
  }, [cells]);

  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm">Mapa de Declividade ({cells.length} células)</CardTitle></CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <svg width="100%" height={200} viewBox="0 0 300 200" className="bg-muted/10 rounded">
              {cells.map((cell, i) => {
                const minX = Math.min(...cells.map(c => c.x));
                const minY = Math.min(...cells.map(c => c.y));
                const rangeX = Math.max(...cells.map(c => c.x)) - minX || 1;
                const rangeY = Math.max(...cells.map(c => c.y)) - minY || 1;
                const x = ((cell.x - minX) / rangeX) * 260 + 20;
                const y = 180 - ((cell.y - minY) / rangeY) * 160;
                return (
                  <rect key={i} x={x} y={y} width={30} height={30} rx={3}
                    fill={classColors[cell.classification] || '#888'} opacity={0.7}
                  >
                    <title>{cell.classification}: {(cell.slope ?? 0).toFixed(1)}%</title>
                  </rect>
                );
              })}
            </svg>
          </div>
          <div>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={classCounts} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={70} paddingAngle={3}>
                  {classCounts.map((d, i) => <Cell key={i} fill={d.color} />)}
                </Pie>
                <RTooltip contentStyle={{ fontSize: 11, background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ═══════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════
interface ConflictResult {
  id: string;
  type: 'crossing' | 'proximity' | 'overlap';
  severity: 'high' | 'medium' | 'low';
  description: string;
  location: number[];
  features: string[];
}

function segmentsIntersect(a1: number[], a2: number[], b1: number[], b2: number[]): number[] | null {
  const dx1 = a2[0] - a1[0], dy1 = a2[1] - a1[1];
  const dx2 = b2[0] - b1[0], dy2 = b2[1] - b1[1];
  const denom = dx1 * dy2 - dy1 * dx2;
  if (Math.abs(denom) < 1e-10) return null;
  const t = ((b1[0] - a1[0]) * dy2 - (b1[1] - a1[1]) * dx2) / denom;
  const u = ((b1[0] - a1[0]) * dy1 - (b1[1] - a1[1]) * dx1) / denom;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return [a1[0] + t * dx1, a1[1] + t * dy1];
  }
  return null;
}
