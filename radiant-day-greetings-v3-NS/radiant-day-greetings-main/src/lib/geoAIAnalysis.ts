// ============================================================================
// GeoAI — Análise Espacial com IA
// Terrain Analysis, Route Optimization (A*), Hydrology
// ============================================================================

// ── Types ────────────────────────────────────────────────────────────────────

export interface TerrainPoint {
  x: number;
  y: number;
  z: number; // elevation (m)
}

export interface TerrainAnalysisResult {
  slopePercent: number;    // declividade %
  slopeAngleDeg: number;
  aspect: number;          // orientação 0-360°
  curvature: number;       // curvatura (concavidade/convexidade)
  terrainClass: string;    // Plano / Ondulado / Montanhoso / Escarpado
  erosionRisk: string;     // Baixo / Médio / Alto / Muito Alto
  recommendedDiameter: number;  // DN recomendado (mm) baseado em declividade
  observations: string[];
}

export interface RoutePoint {
  x: number;
  y: number;
  z: number;
  cost: number;            // custo acumulado
}

export interface RouteOptResult {
  path: RoutePoint[];
  totalLength: number;
  totalCost: number;       // R$
  avgSlope: number;        // declividade média %
  maxSlope: number;
  excavationVolume: number; // m³
  observations: string[];
}

export interface WatershedResult {
  area: number;            // área da bacia (km²)
  tc_kirpich: number;      // tempo de concentração Kirpich (min)
  tc_scs: number;          // tempo de concentração SCS (min)
  q10: number;             // vazão TR=10 anos (m³/s)
  q25: number;             // vazão TR=25 anos (m³/s)
  q100: number;            // vazão TR=100 anos (m³/s)
  cn: number;              // Curve Number SCS
  landUse: string;
  soilType: string;
  recommendations: string[];
}

export interface LandUseClassification {
  class: string;
  color: string;
  area: number;
  percentCover: number;
  runoffCoef: number;
}

// ── Terrain Analysis ─────────────────────────────────────────────────────────

export function analisarTerreno(
  points: TerrainPoint[],
  slopePercent?: number
): TerrainAnalysisResult {
  const obs: string[] = [];

  // Calculate slope from points or use provided
  let slope = slopePercent ?? 0;
  let aspect = 0;
  let curvature = 0;

  if (points.length >= 3 && slopePercent === undefined) {
    // Fit a plane using least squares
    const n = points.length;
    let sumX = 0, sumY = 0, sumZ = 0;
    let sumXX = 0, sumYY = 0, sumXY = 0, sumXZ = 0, sumYZ = 0;
    points.forEach(p => {
      sumX += p.x; sumY += p.y; sumZ += p.z;
      sumXX += p.x * p.x; sumYY += p.y * p.y; sumXY += p.x * p.y;
      sumXZ += p.x * p.z; sumYZ += p.y * p.z;
    });
    // Normal vector approximation
    const dzdx = (n * sumXZ - sumX * sumZ) / (n * sumXX - sumX * sumX + 1e-10);
    const dzdy = (n * sumYZ - sumY * sumZ) / (n * sumYY - sumY * sumY + 1e-10);
    slope = Math.sqrt(dzdx * dzdx + dzdy * dzdy) * 100;
    aspect = (Math.atan2(-dzdx, dzdy) * 180 / Math.PI + 360) % 360;

    // Curvature approximation from elevation variance
    const avgZ = sumZ / n;
    const varZ = points.reduce((s, p) => s + (p.z - avgZ) ** 2, 0) / n;
    curvature = varZ > 0 ? (Math.max(...points.map(p => p.z)) - Math.min(...points.map(p => p.z))) / (sumXX / n) : 0;
  } else if (points.length === 2) {
    const dx = points[1].x - points[0].x;
    const dy = points[1].y - points[0].y;
    const dz = points[1].z - points[0].z;
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    slope = Math.abs(dz / dist) * 100;
    aspect = (Math.atan2(-dx, dy) * 180 / Math.PI + 360) % 360;
  }

  const slopeAngleDeg = Math.atan(slope / 100) * 180 / Math.PI;

  // Terrain classification
  let terrainClass: string;
  let erosionRisk: string;
  let recommendedDN: number;

  if (slope < 3) {
    terrainClass = 'Plano';
    erosionRisk = 'Baixo';
    recommendedDN = 100;
    obs.push('Terreno plano — verificar profundidade mínima de assentamento (≥0.90m).');
    obs.push('Declividade mínima recomendada de 0.5‰ para escoamento gravitacional.');
  } else if (slope < 8) {
    terrainClass = 'Suavemente Ondulado';
    erosionRisk = 'Baixo a Médio';
    recommendedDN = 150;
    obs.push('Declividade favorável para escoamento gravitacional sem necessidade de recalque.');
  } else if (slope < 20) {
    terrainClass = 'Ondulado';
    erosionRisk = 'Médio';
    recommendedDN = 150;
    obs.push('Declividade elevada — verificar velocidade máxima (≤5 m/s) para evitar erosão.');
    obs.push('Considerar câmaras de queda nos pontos de mudança de declividade.');
  } else if (slope < 45) {
    terrainClass = 'Montanhoso';
    erosionRisk = 'Alto';
    recommendedDN = 200;
    obs.push('⚠️ Terreno montanhoso — alto risco de erosão e instabilidade de taludes.');
    obs.push('Recomendado estudo geotécnico detalhado antes da execução.');
    obs.push('Prever ancoragem de tubulações e proteção contra solapamento.');
  } else {
    terrainClass = 'Escarpado';
    erosionRisk = 'Muito Alto';
    recommendedDN = 200;
    obs.push('🚨 Terreno escarpado — inviabilidade técnica provável para implantação convencional.');
    obs.push('Avaliar métodos alternativos: trincheira revestida, tunnel boring, ou traçado alternativo.');
    obs.push('Laudo geotécnico obrigatório (ABNT NBR 6118).');
  }

  return {
    slopePercent: Math.round(slope * 100) / 100,
    slopeAngleDeg: Math.round(slopeAngleDeg * 10) / 10,
    aspect: Math.round(aspect),
    curvature: Math.round(curvature * 1000) / 1000,
    terrainClass,
    erosionRisk,
    recommendedDiameter: recommendedDN,
    observations: obs,
  };
}

// ── A* Route Optimization ────────────────────────────────────────────────────

export interface GridCell {
  x: number;
  y: number;
  z: number;
  obstacle: boolean;
  costMultiplier: number; // e.g., pavement=3, rocky=2, normal=1
}

interface AStarNode {
  x: number; y: number;
  g: number; h: number;
  f: number;
  parent: AStarNode | null;
}

function heuristic(ax: number, ay: number, bx: number, by: number): number {
  return Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2);
}

export function otimizarRota(
  grid: GridCell[][],
  startX: number, startY: number,
  endX: number, endY: number,
  cellSizeM: number = 10
): RouteOptResult {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  if (rows === 0 || cols === 0) {
    return { path: [], totalLength: 0, totalCost: 0, avgSlope: 0, maxSlope: 0, excavationVolume: 0, observations: ['Grade inválida'] };
  }

  const open: AStarNode[] = [];
  const closed = new Set<string>();
  const key = (x: number, y: number) => `${x},${y}`;

  const start: AStarNode = { x: startX, y: startY, g: 0, h: heuristic(startX, startY, endX, endY), f: 0, parent: null };
  start.f = start.g + start.h;
  open.push(start);

  const dirs = [
    [0,1],[1,0],[0,-1],[-1,0],
    [1,1],[-1,1],[1,-1],[-1,-1]
  ];

  let found: AStarNode | null = null;

  while (open.length > 0) {
    // Pop minimum f
    let minIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[minIdx].f) minIdx = i;
    }
    const current = open.splice(minIdx, 1)[0];
    if (current.x === endX && current.y === endY) { found = current; break; }
    closed.add(key(current.x, current.y));

    for (const [dx, dy] of dirs) {
      const nx = current.x + dx;
      const ny = current.y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (closed.has(key(nx, ny))) continue;
      const cell = grid[ny][nx];
      if (cell.obstacle) continue;

      const moveDist = Math.sqrt(dx * dx + dy * dy) * cellSizeM;
      const dz = cell.z - grid[current.y][current.x].z;
      const slope = Math.abs(dz / moveDist) * 100;
      const slopePenalty = 1 + slope / 10; // penalize steep terrain
      const g = current.g + moveDist * cell.costMultiplier * slopePenalty;
      const h = heuristic(nx, ny, endX, endY) * cellSizeM;

      const existing = open.find(n => n.x === nx && n.y === ny);
      if (existing) {
        if (g < existing.g) { existing.g = g; existing.f = g + existing.h; existing.parent = current; }
      } else {
        open.push({ x: nx, y: ny, g, h, f: g + h, parent: current });
      }
    }
  }

  // Reconstruct path
  const path: RoutePoint[] = [];
  if (found) {
    let node: AStarNode | null = found;
    while (node) {
      const cell = grid[node.y]?.[node.x];
      path.unshift({ x: node.x * cellSizeM, y: node.y * cellSizeM, z: cell?.z ?? 0, cost: node.g });
      node = node.parent;
    }
  }

  const totalLength = path.length > 1
    ? path.reduce((s, p, i) => {
        if (i === 0) return 0;
        const prev = path[i - 1];
        return s + Math.sqrt((p.x - prev.x) ** 2 + (p.y - prev.y) ** 2);
      }, 0)
    : 0;

  // Average depth for excavation: 1.5m assumed
  const avgDepth = 1.5;
  const trenchWidth = 0.6;
  const excavationVolume = totalLength * avgDepth * trenchWidth;

  const slopes: number[] = [];
  for (let i = 1; i < path.length; i++) {
    const dx = path[i].x - path[i-1].x;
    const dy = path[i].y - path[i-1].y;
    const dz = path[i].z - path[i-1].z;
    const d = Math.sqrt(dx*dx + dy*dy) || 1;
    slopes.push(Math.abs(dz/d)*100);
  }
  const avgSlope = slopes.length ? slopes.reduce((a,b) => a+b, 0) / slopes.length : 0;
  const maxSlope = slopes.length ? Math.max(...slopes) : 0;

  // Cost: escavação R$85/m³ + tubulação R$120/m (DN150)
  const totalCost = excavationVolume * 85 + totalLength * 120;

  const observations: string[] = [];
  if (path.length === 0) observations.push('⚠️ Rota não encontrada — verifique obstáculos e pontos de origem/destino.');
  else {
    observations.push(`Rota otimizada: ${totalLength.toFixed(0)} m | Custo estimado: R$ ${totalCost.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`);
    if (maxSlope > 20) observations.push(`⚠️ Declividade máxima ${maxSlope.toFixed(1)}% — verificar estabilidade do traçado.`);
    observations.push(`Volume de escavação: ${excavationVolume.toFixed(0)} m³`);
  }

  return { path, totalLength, totalCost, avgSlope, maxSlope, excavationVolume, observations };
}

// ── Watershed / Hydrology ────────────────────────────────────────────────────

export type SoilType = 'A' | 'B' | 'C' | 'D';
export type LandUseType =
  | 'residencial_baixa'
  | 'residencial_alta'
  | 'comercial'
  | 'industrial'
  | 'floresta'
  | 'pastagem'
  | 'agricultura'
  | 'agua';

const CN_TABLE: Record<LandUseType, Record<SoilType, number>> = {
  residencial_baixa: { A: 57, B: 72, C: 81, D: 86 },
  residencial_alta:  { A: 77, B: 85, C: 90, D: 92 },
  comercial:         { A: 89, B: 92, C: 94, D: 95 },
  industrial:        { A: 81, B: 88, C: 91, D: 93 },
  floresta:          { A: 30, B: 55, C: 70, D: 77 },
  pastagem:          { A: 39, B: 61, C: 74, D: 80 },
  agricultura:       { A: 67, B: 78, C: 85, D: 89 },
  agua:              { A: 98, B: 98, C: 98, D: 98 },
};

const LAND_USE_LABELS: Record<LandUseType, string> = {
  residencial_baixa: 'Residencial Baixa Densidade',
  residencial_alta:  'Residencial Alta Densidade',
  comercial:         'Comercial/Institucional',
  industrial:        'Industrial',
  floresta:          'Floresta/Mata',
  pastagem:          'Pastagem/Gramado',
  agricultura:       'Área Agrícola',
  agua:              'Corpo D\'água',
};

const RUNOFF_COEF: Record<LandUseType, number> = {
  residencial_baixa: 0.35,
  residencial_alta:  0.70,
  comercial:         0.85,
  industrial:        0.65,
  floresta:          0.15,
  pastagem:          0.25,
  agricultura:       0.30,
  agua:              0.98,
};

// Intensidade pluviométrica IDF simplificada — parâmetros típicos interior SP
// i = K * Tr^a / (t + b)^c  (mm/h), t em minutos
const IDF = { K: 1500, a: 0.18, b: 10, c: 0.85 };

function intensidade(Tr: number, tc_min: number): number {
  return IDF.K * Math.pow(Tr, IDF.a) / Math.pow(tc_min + IDF.b, IDF.c);
}

export function analisarBacia(
  areaKm2: number,
  comprimentoRioKm: number,
  desnivel: number,
  landUse: LandUseType,
  soilType: SoilType
): WatershedResult {
  const A_ha = areaKm2 * 100;
  const L = comprimentoRioKm * 1000; // m
  const H = desnivel;                // m

  // Kirpich (1940): Tc = 0.0195 * L^0.77 * S^(-0.385)  (min)
  const S = H / L;
  const tc_kirpich = 0.0195 * Math.pow(L, 0.77) * Math.pow(S, -0.385);

  // SCS Lag Method: Tc = L^0.8 * (S_scs + 1)^0.7 / (1900 * Y^0.5)  (h)
  // S_scs = (1000/CN) - 10 (inches → convert)
  const CN = CN_TABLE[landUse][soilType];
  const S_scs = (1000 / CN - 10) * 25.4; // convert to mm
  const tc_scs = (Math.pow(L / 1000 * 3.281 * 1000, 0.8) * Math.pow(S_scs / 25.4 + 1, 0.7)) / (1900 * Math.pow(S * 100, 0.5)) * 60;

  const tc = Math.max(tc_kirpich, 10); // minimum 10 min

  // Rational Method: Q = C * i * A / 360  (m³/s), A em ha, i em mm/h
  const C = RUNOFF_COEF[landUse];
  const q10 = C * intensidade(10, tc) * A_ha / 360;
  const q25 = C * intensidade(25, tc) * A_ha / 360;
  const q100 = C * intensidade(100, tc) * A_ha / 360;

  const recs: string[] = [];
  if (CN > 85) recs.push('CN elevado — área impermeável alta. Recomendar sistema de retenção/detenção.');
  if (tc < 15) recs.push('Tempo de concentração curto (<15min) — pico de cheias rápido. Dimensionar para Q25 mínimo.');
  if (areaKm2 > 25) recs.push('Bacia grande (>25 km²) — usar método hidrograma unitário para maior precisão.');
  recs.push(`Intensidade de projeto (Tr=25 anos, tc=${tc.toFixed(0)} min): ${intensidade(25, tc).toFixed(1)} mm/h`);

  return {
    area: areaKm2,
    tc_kirpich: Math.round(tc_kirpich * 10) / 10,
    tc_scs: Math.round(tc_scs * 10) / 10,
    q10: Math.round(q10 * 1000) / 1000,
    q25: Math.round(q25 * 1000) / 1000,
    q100: Math.round(q100 * 1000) / 1000,
    cn: CN,
    landUse: LAND_USE_LABELS[landUse],
    soilType: `Tipo ${soilType}`,
    recommendations: recs,
  };
}

export { LAND_USE_LABELS };
export type { LandUseType as LandUseTypeValue };
export const LAND_USE_OPTIONS = Object.entries(LAND_USE_LABELS).map(([k, v]) => ({ value: k as LandUseType, label: v }));
export const SOIL_TYPES: SoilType[] = ['A', 'B', 'C', 'D'];
