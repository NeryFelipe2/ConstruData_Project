// ============================================================================
// Civil 3D Avançado — Ferramentas de Infraestrutura
// Referências: Autodesk Civil 3D, DNIT/ABNT NBR 6118, NBR 15486
// Inclui: Alinhamentos, Perfis, Seções Transversais, Esgotamento, Volumes
// ============================================================================

// ── ALINHAMENTOS ─────────────────────────────────────────────────────────────
export interface HorizontalElement {
  type: 'tangent' | 'circular' | 'spiral';
  startStation: number;   // m
  endStation: number;     // m
  length: number;         // m
  // Para curvas circulares
  radius?: number;        // m
  delta?: number;         // graus (ângulo central)
  direction?: 'right' | 'left';
  // Para espirais de transição
  spiralParameter?: number; // A = √(R×Ls)
}

export interface VerticalElement {
  type: 'grade' | 'crest_curve' | 'sag_curve';
  startStation: number;
  endStation: number;
  startElevation: number;
  endElevation: number;
  grade?: number;         // % (para tangentes)
  // Para curvas verticais
  kValue?: number;        // m/% (taxa de variação de greide)
  length?: number;        // m (comprimento da curva)
  highLowPoint?: number;  // estação do ponto alto/baixo
}

export interface AlignmentGeometry {
  name: string;
  totalLength: number;
  elements: HorizontalElement[];
  profile: VerticalElement[];
  stations: number[];
  coordinates?: { x: number; y: number; z?: number; station: number }[];
}

// ── SEÇÕES TRANSVERSAIS ───────────────────────────────────────────────────────
export interface CrossSection {
  station: number;
  terrainElevation: number;
  subgradeElevation: number;
  cutArea: number;        // m²
  fillArea: number;       // m²
  cutVolume?: number;     // m³ (acumulado)
  fillVolume?: number;    // m³ (acumulado)
  sideSlope: { cut: number; fill: number }; // 1:V (H:V)
  roadwayWidth: number;   // m
}

// ── CÁLCULO DE VOLUMES (Método das Médias das Áreas) ────────────────────────
export interface VolumeResult {
  sections: {
    station: number;
    cutArea: number;
    fillArea: number;
    cutVolume: number;
    fillVolume: number;
  }[];
  totalCutVolume: number;   // m³ (corte)
  totalFillVolume: number;  // m³ (aterro)
  balancedVolume: number;   // m³ (aproveitamento)
  importVolume: number;     // m³ (empréstimo)
  exportVolume: number;     // m³ (bota-fora)
  shrinkageFactor: number;  // coef. empolamento
  massHaul: number;         // m³·m (transporte médio)
}

export function calcVolumes(
  sections: CrossSection[],
  shrinkageFactor: number = 1.25  // fator de empolamento (solo comum)
): VolumeResult {
  const results: VolumeResult['sections'] = [];
  let totalCut = 0;
  let totalFill = 0;
  let massHaul = 0;

  for (let i = 1; i < sections.length; i++) {
    const prev = sections[i - 1];
    const curr = sections[i];
    const dl = curr.station - prev.station;

    // Método das Áreas Médias (Prismóide simplificado)
    const cutVol = (prev.cutArea + curr.cutArea) / 2 * dl;
    const fillVol = (prev.fillArea + curr.fillArea) / 2 * dl * shrinkageFactor;

    totalCut += cutVol;
    totalFill += fillVol;
    massHaul += cutVol * (prev.station + dl / 2);

    results.push({
      station: curr.station,
      cutArea: curr.cutArea,
      fillArea: curr.fillArea,
      cutVolume: cutVol,
      fillVolume: fillVol,
    });
  }

  const balanced = Math.min(totalCut, totalFill);
  const importVol = Math.max(0, totalFill - totalCut);
  const exportVol = Math.max(0, totalCut - totalFill);

  return {
    sections: results,
    totalCutVolume: totalCut,
    totalFillVolume: totalFill,
    balancedVolume: balanced,
    importVolume: importVol,
    exportVolume: exportVol,
    shrinkageFactor,
    massHaul: totalCut > 0 ? massHaul / totalCut : 0,
  };
}

// ── CURVAS HORIZONTAIS ───────────────────────────────────────────────────────
export interface HorizontalCurveResult {
  radius: number;           // m
  delta: number;            // graus (ângulo de deflexão)
  tangentLength: number;    // m (T)
  arcLength: number;        // m (C)
  chordLength: number;      // m (Cr)
  midOrdinate: number;      // m (M - flecha)
  externalDistance: number; // m (E)
  pi?: { x: number; y: number }; // ponto de interseção
  pc?: { x: number; y: number }; // ponto de curvatura
  pt?: { x: number; y: number }; // ponto de tangência
  deflectionCheck: 'OK' | 'WARN' | 'FAIL';
  designSpeed: number;      // km/h
  minRadius: number;        // m (DNIT/NBR 10898)
}

export function calcHorizontalCurve(
  radius: number,
  deltaGraus: number,
  designSpeedKmh: number = 80
): HorizontalCurveResult {
  const deltaRad = (deltaGraus * Math.PI) / 180;

  const T = radius * Math.tan(deltaRad / 2);
  const C = radius * deltaRad;
  const Cr = 2 * radius * Math.sin(deltaRad / 2);
  const M = radius * (1 - Math.cos(deltaRad / 2));
  const E = radius / Math.cos(deltaRad / 2) - radius;

  // Raio mínimo DNIT (norma simplificada) por velocidade
  const minRadiusBySpeed: Record<number, number> = {
    40: 60, 50: 100, 60: 150, 70: 230, 80: 320, 90: 430, 100: 590, 110: 760, 120: 970,
  };
  const speeds = Object.keys(minRadiusBySpeed).map(Number).sort((a, b) => a - b);
  const nearestSpeed = speeds.reduce((prev, curr) =>
    Math.abs(curr - designSpeedKmh) < Math.abs(prev - designSpeedKmh) ? curr : prev
  );
  const minRadius = minRadiusBySpeed[nearestSpeed] || 320;

  let deflectionCheck: HorizontalCurveResult['deflectionCheck'] = 'OK';
  if (radius < minRadius) deflectionCheck = 'FAIL';
  else if (radius < minRadius * 1.2) deflectionCheck = 'WARN';

  return {
    radius, delta: deltaGraus,
    tangentLength: T,
    arcLength: C,
    chordLength: Cr,
    midOrdinate: M,
    externalDistance: E,
    deflectionCheck,
    designSpeed: designSpeedKmh,
    minRadius,
  };
}

// ── CURVAS VERTICAIS ─────────────────────────────────────────────────────────
export interface VerticalCurveResult {
  type: 'crest' | 'sag';
  g1: number;             // % greide entrada
  g2: number;             // % greide saída
  A: number;              // % variação algébrica
  k: number;              // m/% (taxa de variação)
  length: number;         // m
  piElevation: number;    // m (cota do PI)
  piStation: number;      // m (estação do PI)
  highLowStation: number; // m (estação do ponto alto/baixo)
  highLowElevation: number; // m
  minLength: 'OK' | 'WARN' | 'FAIL'; // verificação de visibilidade
  visibility: number;     // m (distância de visibilidade)
}

export function calcVerticalCurve(
  g1Pct: number,
  g2Pct: number,
  piStation: number,
  piElevation: number,
  length: number,
  designSpeedKmh: number = 80
): VerticalCurveResult {
  const A = g2Pct - g1Pct;
  const k = length / Math.abs(A || 1);
  const curveType = A < 0 ? 'crest' : 'sag';

  // Ponto alto/baixo
  const highLowStation = piStation - length / 2 + (g1Pct / A) * length;
  const stationOffset = highLowStation - (piStation - length / 2);
  const highLowElev = piElevation - (g1Pct / 100) * (length / 2) + (g1Pct / 100) * stationOffset - (A / 100) * stationOffset ** 2 / (2 * length);

  // Comprimento mínimo (visibilidade de parada DNIT)
  const minKBySpeed: Record<number, number> = {
    40: 5, 50: 9, 60: 14, 70: 19, 80: 27, 90: 37, 100: 49, 110: 62, 120: 78,
  };
  const speeds = Object.keys(minKBySpeed).map(Number).sort((a, b) => a - b);
  const nearestSpeed = speeds.reduce((prev, curr) =>
    Math.abs(curr - designSpeedKmh) < Math.abs(prev - designSpeedKmh) ? curr : prev
  );
  const minK = minKBySpeed[nearestSpeed] || 27;
  const minLength = Math.abs(A) * minK;

  let minLengthCheck: VerticalCurveResult['minLength'] = 'OK';
  if (length < minLength * 0.85) minLengthCheck = 'FAIL';
  else if (length < minLength) minLengthCheck = 'WARN';

  // Visibilidade (distância de parada)
  const dp = 0.278 * designSpeedKmh * 2.5 + designSpeedKmh ** 2 / (254 * 0.35); // DNIT
  const visibility = curveType === 'crest' ? Math.min(length, dp) : dp * 1.5;

  return {
    type: curveType,
    g1: g1Pct, g2: g2Pct, A, k, length,
    piElevation, piStation,
    highLowStation, highLowElevation: highLowElev,
    minLength: minLengthCheck,
    visibility,
  };
}

// ── DRENAGEM URBANA (Civil 3D Pipes) ─────────────────────────────────────────
export interface DrainagePipe {
  id: string;
  upstreamNode: string;
  downstreamNode: string;
  diameter: number;       // mm
  slope: number;          // m/m
  roughness: number;      // Manning n
  length: number;         // m
  material: 'PVC' | 'Concreto' | 'PEAD' | 'Cerâmico';
}

export interface DrainageDesign {
  pipe: DrainagePipe;
  designFlow: number;       // m³/s
  fullFlowCapacity: number; // m³/s
  velocity: number;         // m/s
  hydraulicRadius: number;  // m
  yD: number;               // relação lâmina/diâmetro
  froude: number;           // número de Froude
  status: 'OK' | 'SUBDIMENSIONADO' | 'VELOCIDADE_BAIXA' | 'SUPERCRÍTICO';
  recommendations: string[];
}

export function dimensionarDrenagem(pipe: DrainagePipe, designFlow: number): DrainageDesign {
  const D = pipe.diameter / 1000; // m
  const A = Math.PI * D ** 2 / 4;
  const P = Math.PI * D;
  const Rh = A / P;
  const n = pipe.roughness;

  // Manning plena
  const Vfull = (1 / n) * Math.pow(Rh, 2 / 3) * Math.pow(pipe.slope, 0.5);
  const Qfull = Vfull * A;

  // Relação Q/Qfull → Y/D (iterativo simplificado)
  let yD = 0.5;
  for (let i = 0; i < 50; i++) {
    const theta = 2 * Math.acos(1 - 2 * yD);
    const Ai = (theta - Math.sin(theta)) * D ** 2 / 8;
    const Pi = theta * D / 2;
    const Rhi = Ai / Pi;
    const Qi = (1 / n) * Math.pow(Rhi, 2 / 3) * Math.pow(pipe.slope, 0.5) * Ai;
    if (Math.abs(Qi - designFlow) < 1e-6) break;
    yD = Math.min(0.95, Math.max(0.01, yD + (designFlow - Qi) / Qfull * 0.1));
  }

  const theta = 2 * Math.acos(1 - 2 * yD);
  const Aeff = (theta - Math.sin(theta)) * D ** 2 / 8;
  const Peff = theta * D / 2;
  const Rheff = Aeff / (Peff || 1);
  const Veff = Aeff > 0 ? designFlow / Aeff : 0;
  const Fr = Veff / Math.sqrt(9.81 * Aeff / (D * Math.sin(theta / 2) * 2 || 1));

  const recommendations: string[] = [];
  let status: DrainageDesign['status'] = 'OK';

  if (designFlow > Qfull) { status = 'SUBDIMENSIONADO'; recommendations.push(`Aumentar DN para ${Math.ceil(pipe.diameter * 1.25 / 50) * 50} mm`); }
  if (Veff < 0.6) { status = 'VELOCIDADE_BAIXA'; recommendations.push('Aumentar declividade (mínimo 0.003 m/m) ou reduzir diâmetro'); }
  if (Fr > 1.5) { status = 'SUPERCRÍTICO'; recommendations.push('Verificar energia cinética — instalar dissipador de energia'); }
  if (Veff > 5.0) recommendations.push('Velocidade elevada — verificar revestimento interno da tubulação');

  return {
    pipe, designFlow,
    fullFlowCapacity: Qfull,
    velocity: Veff,
    hydraulicRadius: Rheff,
    yD, froude: Fr,
    status, recommendations,
  };
}

// ── LandXML helpers ───────────────────────────────────────────────────────────
export function parseLandXMLAlignment(xmlString: string): Partial<AlignmentGeometry> {
  // Extrai elementos básicos de um LandXML de alinhamento
  const nameMatch = xmlString.match(/<Alignment[^>]+name="([^"]+)"/);
  const lengthMatch = xmlString.match(/length="([0-9.]+)"/);
  return {
    name: nameMatch?.[1] || 'Alinhamento',
    totalLength: parseFloat(lengthMatch?.[1] || '0'),
    elements: [],
    profile: [],
    stations: [],
  };
}

export const CIVIL3D_MATERIAL_TABLE = [
  { material: 'Solo Mole (Turfoso)', fatorEmpolamento: 1.40, fatorCompactacao: 0.85, custoEscavacao: 18 },
  { material: 'Solo Comum', fatorEmpolamento: 1.25, fatorCompactacao: 0.90, custoEscavacao: 12 },
  { material: 'Solo Duro (Saprólito)', fatorEmpolamento: 1.30, fatorCompactacao: 0.92, custoEscavacao: 25 },
  { material: 'Rocha Branda', fatorEmpolamento: 1.35, fatorCompactacao: 0.95, custoEscavacao: 80 },
  { material: 'Rocha Dura', fatorEmpolamento: 1.45, fatorCompactacao: 0.98, custoEscavacao: 200 },
];
