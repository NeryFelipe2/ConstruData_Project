// ============================================================================
// QGIS + Global Mapper — Ferramentas Geoespaciais Avançadas
// Referências: QGIS (qgis.org), SAMGeo (geospatial AI), QEsg, QWater
// Projetos: EPSG, INPE, IBGE, MapBiomas
// ============================================================================

export type CRSCode = string; // Ex: 'EPSG:31983', 'EPSG:4326'
export type GeometryType = 'Point' | 'LineString' | 'Polygon' | 'MultiPolygon';

// ── SISTEMA DE REFERÊNCIA DE COORDENADAS ─────────────────────────────────────
export interface CRSInfo {
  code: CRSCode;
  name: string;
  type: 'geographic' | 'projected';
  unit: 'm' | 'deg';
  zone?: string;
  region: string;
}

export const BRAZILIAN_CRS: CRSInfo[] = [
  { code: 'EPSG:31981', name: 'SIRGAS 2000 / UTM zone 21S', type: 'projected', unit: 'm', zone: '21S', region: 'Brasil - E' },
  { code: 'EPSG:31982', name: 'SIRGAS 2000 / UTM zone 22S', type: 'projected', unit: 'm', zone: '22S', region: 'Brasil - Sul/SE' },
  { code: 'EPSG:31983', name: 'SIRGAS 2000 / UTM zone 23S', type: 'projected', unit: 'm', zone: '23S', region: 'SP/RJ/MG' },
  { code: 'EPSG:31984', name: 'SIRGAS 2000 / UTM zone 24S', type: 'projected', unit: 'm', zone: '24S', region: 'Centro-Oeste' },
  { code: 'EPSG:4674',  name: 'SIRGAS 2000', type: 'geographic', unit: 'deg', region: 'Brasil Inteiro' },
  { code: 'EPSG:4326',  name: 'WGS 84', type: 'geographic', unit: 'deg', region: 'Global' },
  { code: 'EPSG:3857',  name: 'Web Mercator', type: 'projected', unit: 'm', region: 'Web Maps' },
];

// ── ANÁLISE ESPACIAL ─────────────────────────────────────────────────────────
export interface RasterAnalysisParams {
  dem?: Float32Array;           // MDT (Modelo Digital de Terreno) em matriz
  rows: number;
  cols: number;
  cellSize: number;             // m
  noDataValue?: number;
}

export interface TerrainDerivative {
  slope: Float32Array;          // graus
  aspect: Float32Array;         // graus (0=N, sentido horário)
  hillshade: Float32Array;      // 0-255
  tpi: Float32Array;            // Topographic Position Index
  roughness: Float32Array;
  planCurvature: Float32Array;
  profileCurvature: Float32Array;
}

// ── SAMGeo - Segmentação por IA (Segment Anything Model) ───────────────────
export interface SAMSegmentResult {
  id: string;
  geometry: number[][];         // coordenadas do polígono
  area: number;                 // m²
  confidence: number;           // 0-1
  label?: string;               // classificação
  boundingBox: { minX: number; minY: number; maxX: number; maxY: number };
  properties: Record<string, unknown>;
}

export type SAMPromptType = 'point' | 'box' | 'auto';

export interface SAMPrompt {
  type: SAMPromptType;
  points?: { x: number; y: number; label: 0 | 1 }[];
  box?: { x1: number; y1: number; x2: number; y2: number };
}

// Simulação de resposta SAMGeo (em produção chamaria API Python/ONNX)
export function simularSegmentacaoSAM(
  imageWidth: number,
  imageHeight: number,
  prompt: SAMPrompt,
  numObjects: number = 5
): SAMSegmentResult[] {
  return Array.from({ length: numObjects }, (_, i) => {
    const cx = imageWidth * (0.2 + i * 0.15);
    const cy = imageHeight * (0.3 + (i % 3) * 0.2);
    const w = imageWidth * (0.08 + Math.random() * 0.1);
    const h = imageHeight * (0.08 + Math.random() * 0.1);

    return {
      id: `SAM-${i + 1}`,
      geometry: [
        [cx - w / 2, cy - h / 2],
        [cx + w / 2, cy - h / 2],
        [cx + w / 2, cy + h / 2],
        [cx - w / 2, cy + h / 2],
      ],
      area: w * h,
      confidence: 0.7 + Math.random() * 0.29,
      label: ['Tubulação', 'Estrutura', 'Vegetação', 'Via', 'Edificação'][i % 5],
      boundingBox: {
        minX: cx - w / 2, minY: cy - h / 2,
        maxX: cx + w / 2, maxY: cy + h / 2,
      },
      properties: { index: i, source: 'SAMGeo' },
    };
  });
}

// ── ANÁLISE DE BACIA HIDROGRÁFICA ────────────────────────────────────────────
export interface WatershedAnalysis {
  area: number;               // km²
  perimeter: number;          // km
  mainChannelLength: number;  // km
  relief: number;             // m (diferença de cota)
  // Índices morfométricos
  formFactor: number;         // Kf = A / L² (Horton)
  circularity: number;        // Kc = 0.28 × P / √A (índice de Gravelius)
  elongation: number;         // Re = 2/L × √(A/π)
  // Drenagem
  drainageDensity: number;    // Dd = Lt / A (km/km²)
  streamFrequency: number;    // F = N / A
  mainStreamSlope: number;    // m/m
  // Classificação
  shapeFactor: 'alongada' | 'oval-oblonga' | 'oval-redonda' | 'redonda';
  susceptibilityToFloods: 'baixa' | 'média' | 'alta' | 'muito alta';
}

export function analisarBaciaHidrografica(params: {
  area: number;             // km²
  perimeter: number;        // km
  mainChannelLength: number; // km
  relief: number;           // m
  totalStreamLength: number; // km
  numStreams: number;
}): WatershedAnalysis {
  const { area, perimeter, mainChannelLength, relief, totalStreamLength, numStreams } = params;

  const Kf = area / mainChannelLength ** 2;
  const Kc = 0.28 * perimeter / Math.sqrt(area);
  const Re = (2 / mainChannelLength) * Math.sqrt(area / Math.PI);
  const Dd = totalStreamLength / area;
  const F = numStreams / area;
  const slope = mainChannelLength > 0 ? (relief / 1000) / mainChannelLength : 0;

  let shape: WatershedAnalysis['shapeFactor'] = 'redonda';
  if (Kc >= 1.75) shape = 'alongada';
  else if (Kc >= 1.50) shape = 'oval-oblonga';
  else if (Kc >= 1.25) shape = 'oval-redonda';

  let floodRisk: WatershedAnalysis['susceptibilityToFloods'] = 'baixa';
  if (Kf > 0.75 || Kc < 1.25) floodRisk = 'muito alta';
  else if (Kf > 0.5) floodRisk = 'alta';
  else if (Kf > 0.3) floodRisk = 'média';

  return {
    area, perimeter, mainChannelLength, relief,
    formFactor: Kf,
    circularity: Kc,
    elongation: Re,
    drainageDensity: Dd,
    streamFrequency: F,
    mainStreamSlope: slope,
    shapeFactor: shape,
    susceptibilityToFloods: floodRisk,
  };
}

// ── INTERPOLAÇÃO ESPACIAL ─────────────────────────────────────────────────────
export type InterpolationMethod = 'IDW' | 'kriging' | 'spline' | 'tin';

export interface InterpolationPoint {
  x: number; y: number; value: number;
}

export function idwInterpolation(
  points: InterpolationPoint[],
  queryX: number,
  queryY: number,
  power: number = 2,
  searchRadius?: number
): number {
  let weightedSum = 0;
  let totalWeight = 0;

  const filteredPoints = searchRadius
    ? points.filter(p => Math.sqrt((p.x - queryX) ** 2 + (p.y - queryY) ** 2) <= searchRadius)
    : points;

  for (const pt of filteredPoints) {
    const dist = Math.sqrt((pt.x - queryX) ** 2 + (pt.y - queryY) ** 2);
    if (dist < 1e-10) return pt.value; // ponto exato
    const w = 1 / Math.pow(dist, power);
    weightedSum += w * pt.value;
    totalWeight += w;
  }

  return totalWeight > 0 ? weightedSum / totalWeight : 0;
}

// ── GLOBAL MAPPER — Análise de Superfície 3D ─────────────────────────────────
export interface SurfaceAnalysis {
  minElevation: number;
  maxElevation: number;
  meanElevation: number;
  relief: number;
  slopeStats: { mean: number; max: number; stdDev: number };
  flatAreas: number;        // % com declividade < 2%
  steepAreas: number;       // % com declividade > 30%
  volume: {
    cutToPlane: number;     // m³ de corte para plano médio
    fillToPlane: number;    // m³ de aterro para plano médio
    netVolume: number;
  };
}

export function analisarSuperficie(
  elevations: number[],
  cellSize: number = 1
): SurfaceAnalysis {
  const valid = elevations.filter(e => e > -9999);
  if (valid.length === 0) throw new Error('Sem dados de elevação válidos');

  const min = Math.min(...valid);
  const max = Math.max(...valid);
  const mean = valid.reduce((s, e) => s + e, 0) / valid.length;

  // Slope approximation (simplified - requires grid for proper calculation)
  const slopes = valid.map((e, i) => {
    if (i === 0) return 0;
    return Math.abs(e - valid[i - 1]) / cellSize * 100; // %
  });

  const avgSlope = slopes.reduce((s, v) => s + v, 0) / slopes.length;
  const maxSlope = Math.max(...slopes);
  const stdSlope = Math.sqrt(slopes.reduce((s, v) => s + (v - avgSlope) ** 2, 0) / slopes.length);

  const flatCount = slopes.filter(s => s < 2).length;
  const steepCount = slopes.filter(s => s > 30).length;
  const totalArea = valid.length * cellSize ** 2;

  const cutVol = valid.filter(e => e > mean).reduce((s, e) => s + (e - mean) * cellSize ** 2, 0);
  const fillVol = valid.filter(e => e < mean).reduce((s, e) => s + (mean - e) * cellSize ** 2, 0);

  return {
    minElevation: min,
    maxElevation: max,
    meanElevation: mean,
    relief: max - min,
    slopeStats: { mean: avgSlope, max: maxSlope, stdDev: stdSlope },
    flatAreas: (flatCount / valid.length) * 100,
    steepAreas: (steepCount / valid.length) * 100,
    volume: {
      cutToPlane: cutVol,
      fillToPlane: fillVol,
      netVolume: cutVol - fillVol,
    },
  };
}

// ── FERRAMENTAS DE PROCESSAMENTO VETORIAL ────────────────────────────────────
export interface BufferOptions {
  distance: number;     // m
  segments?: number;    // segmentos por quarto de círculo
  endCapStyle?: 'round' | 'flat' | 'square';
  joinStyle?: 'round' | 'miter' | 'bevel';
}

export function calcAreaBuffer(originalArea: number, bufferDistance: number): number {
  // Área aproximada após buffer de polígono convexo
  // A_buffer ≈ A + P × d + π × d²
  const estimatedPerimeter = Math.sqrt(originalArea * 4 * Math.PI);
  return originalArea + estimatedPerimeter * bufferDistance + Math.PI * bufferDistance ** 2;
}

// ── CLASSIFICAÇÃO DE IMAGEM (SAMGeo simulado) ─────────────────────────────────
export const MAPBIOMAS_CLASSES: Record<number, { name: string; color: string; category: string }> = {
  1:  { name: 'Floresta',         color: '#1f8d49', category: 'Vegetação Natural' },
  3:  { name: 'Formação Florestal', color: '#1f8d49', category: 'Vegetação Natural' },
  11: { name: 'Campo Alagado',    color: '#519799', category: 'Vegetação Natural' },
  15: { name: 'Pastagem',         color: '#edde8e', category: 'Uso Antrópico' },
  18: { name: 'Agricultura',      color: '#E974ED', category: 'Uso Antrópico' },
  24: { name: 'Área Urbana',      color: '#d4271e', category: 'Área Não Vegetada' },
  33: { name: 'Corpo D\'água',    color: '#2532e4', category: 'Corpos D\'água' },
  41: { name: 'Outras Áreas Não Vegetadas', color: '#db4d4f', category: 'Área Não Vegetada' },
};

export const QGIS_PROCESSING_ALGORITHMS = [
  { id: 'gdal:slope',           name: 'Declividade (GDAL)',       category: 'Raster', input: 'MDT' },
  { id: 'gdal:hillshade',       name: 'Relevo Sombreado (GDAL)',  category: 'Raster', input: 'MDT' },
  { id: 'qgis:watershedbasins', name: 'Bacias Hidrográficas',     category: 'Hidrologia', input: 'MDT' },
  { id: 'saga:channelnetwork',  name: 'Rede de Drenagem (SAGA)',  category: 'Hidrologia', input: 'MDT' },
  { id: 'qgis:buffer',          name: 'Buffer',                   category: 'Vetorial', input: 'Vector' },
  { id: 'qgis:dissolve',        name: 'Dissolve',                 category: 'Vetorial', input: 'Vector' },
  { id: 'qgis:intersection',    name: 'Interseção',               category: 'Vetorial', input: 'Vector' },
  { id: 'grass:r.watershed',    name: 'Micro-bacias (GRASS)',     category: 'Hidrologia', input: 'MDT' },
  { id: 'grass:v.network',      name: 'Análise de Rede (GRASS)',  category: 'Redes', input: 'Vector' },
];
