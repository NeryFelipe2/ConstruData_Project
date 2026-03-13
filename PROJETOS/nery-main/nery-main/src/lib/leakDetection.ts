// ============================================================================
// LeakDB — Leak Detection & Pressure-Dependent Leak Modeling
// References: LeakDB benchmark, WNTR leak emitter model
// ============================================================================

export interface LeakScenario {
  id: string;
  nodeId: string;
  type: 'orifice' | 'longitudinal' | 'circumferential';
  area_mm2: number;       // area do orifício (mm²)
  coefficient: number;    // coeficiente de descarga (Cd ≈ 0.6-0.75)
  startTime?: number;     // s
  detected: boolean;
  detectionMethod?: string;
}

export interface LeakResult {
  scenarioId: string;
  nodeId: string;
  leakFlow: number;         // L/s
  leakPressure: number;     // m.c.a.
  energyLoss: number;       // kW
  annualVolume: number;     // m³/ano
  annualCost: number;       // R$/ano (custo da água perdida)
  severity: 'insignificante' | 'baixa' | 'media' | 'alta' | 'critica';
}

export interface SensorData {
  nodeId: string;
  timestamp: number;
  pressure: number;        // m.c.a.
  flow?: number;           // L/s
}

export interface AnomalyResult {
  nodeId: string;
  anomalyScore: number;    // 0-1
  pressureDrop: number;    // m.c.a.
  flowIncrease: number;    // L/s
  isAnomaly: boolean;
  possibleCause: string;
  confidence: number;      // 0-1
}

export interface WaterBalanceResult {
  volumeEntrada: number;       // m³/mês
  volumeMedido: number;        // m³/mês
  volumeNaoFaturado: number;   // m³/mês
  perdaReal: number;           // m³/mês
  perdaAparente: number;       // m³/mês
  indicePerdas: number;        // % (IWA standard)
  ili: number;                 // Infrastructure Leakage Index
  pressaoMedia: number;        // m.c.a.
  comprimentoRede: number;     // km
  ligacoes: number;
  recommendations: string[];
}

// ── Pressure-Dependent Leak Model ───────────────────────────────────────────

const GRAVITY = 9.81;
const WATER_COST_PER_M3 = 12.50; // R$/m³ (tarifa média SABESP)
const HOURS_PER_YEAR = 8760;

export function calcularVazamentoOrificio(
  pressure_mca: number,
  area_mm2: number,
  cd: number = 0.65,
  exponent: number = 0.5 // N1 exponent (0.5 for orifice, ~1.18 for background)
): number {
  if (pressure_mca <= 0) return 0;
  // Q = Cd * A * sqrt(2 * g * H)  or  Q = Cd * A * (2gH)^N1
  const A = area_mm2 / 1e6; // m²
  const Q = cd * A * Math.pow(2 * GRAVITY * pressure_mca, exponent); // m³/s
  return Q * 1000; // L/s
}

export function simularVazamento(
  scenario: LeakScenario,
  nodePressure: number
): LeakResult {
  const leakFlow = calcularVazamentoOrificio(
    nodePressure,
    scenario.area_mm2,
    scenario.coefficient
  );

  const energyLoss = (9.81 * leakFlow / 1000 * nodePressure) / 1000; // kW
  const annualVolume = leakFlow / 1000 * 3600 * HOURS_PER_YEAR; // m³/ano
  const annualCost = annualVolume * WATER_COST_PER_M3;

  let severity: LeakResult['severity'];
  if (leakFlow < 0.01) severity = 'insignificante';
  else if (leakFlow < 0.1) severity = 'baixa';
  else if (leakFlow < 1.0) severity = 'media';
  else if (leakFlow < 5.0) severity = 'alta';
  else severity = 'critica';

  return {
    scenarioId: scenario.id,
    nodeId: scenario.nodeId,
    leakFlow: Math.round(leakFlow * 1000) / 1000,
    leakPressure: nodePressure,
    energyLoss: Math.round(energyLoss * 1000) / 1000,
    annualVolume: Math.round(annualVolume),
    annualCost: Math.round(annualCost * 100) / 100,
    severity,
  };
}

// ── Anomaly Detection (Z-score based) ───────────────────────────────────────

export function detectarAnomalias(
  baseline: SensorData[],
  current: SensorData[],
  threshold: number = 2.0 // Z-score threshold
): AnomalyResult[] {
  // Group by node
  const baselineByNode = new Map<string, SensorData[]>();
  baseline.forEach(d => {
    const arr = baselineByNode.get(d.nodeId) ?? [];
    arr.push(d);
    baselineByNode.set(d.nodeId, arr);
  });

  const currentByNode = new Map<string, SensorData[]>();
  current.forEach(d => {
    const arr = currentByNode.get(d.nodeId) ?? [];
    arr.push(d);
    currentByNode.set(d.nodeId, arr);
  });

  const results: AnomalyResult[] = [];

  currentByNode.forEach((readings, nodeId) => {
    const baseReadings = baselineByNode.get(nodeId);
    if (!baseReadings || baseReadings.length === 0) return;

    // Baseline statistics
    const basePressures = baseReadings.map(r => r.pressure);
    const meanP = basePressures.reduce((a, b) => a + b, 0) / basePressures.length;
    const stdP = Math.sqrt(basePressures.reduce((s, p) => s + (p - meanP) ** 2, 0) / basePressures.length) || 1;

    const baseFlows = baseReadings.filter(r => r.flow != null).map(r => r.flow!);
    const meanF = baseFlows.length > 0 ? baseFlows.reduce((a, b) => a + b, 0) / baseFlows.length : 0;

    // Current readings
    const currPressures = readings.map(r => r.pressure);
    const avgCurrP = currPressures.reduce((a, b) => a + b, 0) / currPressures.length;
    const currFlows = readings.filter(r => r.flow != null).map(r => r.flow!);
    const avgCurrF = currFlows.length > 0 ? currFlows.reduce((a, b) => a + b, 0) / currFlows.length : 0;

    const zScore = Math.abs(avgCurrP - meanP) / stdP;
    const pressureDrop = meanP - avgCurrP;
    const flowIncrease = avgCurrF - meanF;

    const isAnomaly = zScore > threshold;
    let possibleCause = 'Operação normal';
    let confidence = 0;

    if (isAnomaly) {
      if (pressureDrop > 3 && flowIncrease > 0.5) {
        possibleCause = 'Provável vazamento — queda de pressão com aumento de vazão';
        confidence = Math.min(0.95, 0.5 + zScore * 0.1);
      } else if (pressureDrop > 5) {
        possibleCause = 'Queda significativa de pressão — possível ruptura ou demanda anormal';
        confidence = Math.min(0.9, 0.4 + zScore * 0.1);
      } else if (flowIncrease > 1) {
        possibleCause = 'Aumento anormal de vazão — possível vazamento a jusante';
        confidence = Math.min(0.85, 0.3 + zScore * 0.1);
      } else {
        possibleCause = 'Anomalia detectada — causa indeterminada';
        confidence = Math.min(0.7, 0.2 + zScore * 0.05);
      }
    }

    results.push({
      nodeId,
      anomalyScore: Math.round(Math.min(1, zScore / (threshold * 2)) * 1000) / 1000,
      pressureDrop: Math.round(pressureDrop * 10) / 10,
      flowIncrease: Math.round(flowIncrease * 100) / 100,
      isAnomaly,
      possibleCause,
      confidence: Math.round(confidence * 100) / 100,
    });
  });

  return results;
}

// ── Water Balance (IWA Standard) ────────────────────────────────────────────

export function calcularBalancoHidrico(
  volumeEntrada: number,    // m³/mês
  volumeMedido: number,     // m³/mês
  comprimentoRede: number,  // km
  ligacoes: number,
  pressaoMedia: number,     // m.c.a.
  horasFornecimento: number = 720 // h/mês
): WaterBalanceResult {
  const volumeNaoFaturado = volumeEntrada - volumeMedido;
  const perdaAparente = volumeNaoFaturado * 0.15; // ~15% typical apparent losses
  const perdaReal = volumeNaoFaturado - perdaAparente;

  const indicePerdas = volumeEntrada > 0
    ? (volumeNaoFaturado / volumeEntrada) * 100
    : 0;

  // ILI = Current Annual Real Losses / Unavoidable Annual Real Losses
  // UARL (L/day) = (18 × Lm + 0.8 × Nc + 25 × Lp) × P
  // Lm = km de rede, Nc = ligações, Lp = km de ramais (≈ Nc * 0.01)
  const Lp = ligacoes * 0.01;
  const UARL = (18 * comprimentoRede + 0.8 * ligacoes + 25 * Lp) * pressaoMedia; // L/day
  const CARL = (perdaReal / 30) * 1000 / 24; // L/day (real losses per day in liters)
  const ili = UARL > 0 ? CARL / UARL : 0;

  const recommendations: string[] = [];
  if (indicePerdas > 40) {
    recommendations.push('🚨 Índice de perdas > 40% — ação emergencial de controle de perdas.');
  } else if (indicePerdas > 25) {
    recommendations.push('⚠️ Índice de perdas > 25% — intensificar pesquisa de vazamentos.');
  }
  if (ili > 8) {
    recommendations.push('ILI > 8 — infraestrutura em estado crítico. Priorizar substituição de redes.');
  } else if (ili > 4) {
    recommendations.push('ILI 4-8 — gestão ativa de perdas necessária.');
  } else if (ili > 2) {
    recommendations.push('ILI 2-4 — nível aceitável, manter programa de controle.');
  }
  if (pressaoMedia > 30) {
    recommendations.push('Pressão média elevada — considerar gerenciamento de pressão com VRPs.');
  }
  recommendations.push(`Volume não faturado: ${volumeNaoFaturado.toFixed(0)} m³/mês · Custo: R$ ${(volumeNaoFaturado * WATER_COST_PER_M3).toFixed(2)}/mês`);

  return {
    volumeEntrada,
    volumeMedido,
    volumeNaoFaturado: Math.round(volumeNaoFaturado),
    perdaReal: Math.round(perdaReal),
    perdaAparente: Math.round(perdaAparente),
    indicePerdas: Math.round(indicePerdas * 10) / 10,
    ili: Math.round(ili * 100) / 100,
    pressaoMedia,
    comprimentoRede,
    ligacoes,
    recommendations,
  };
}

// ── Default Scenarios ───────────────────────────────────────────────────────

export const DEFAULT_LEAK_SCENARIOS: LeakScenario[] = [
  { id: 'L1', nodeId: 'J2', type: 'orifice', area_mm2: 50, coefficient: 0.65, detected: false },
  { id: 'L2', nodeId: 'J3', type: 'longitudinal', area_mm2: 20, coefficient: 0.60, detected: false },
  { id: 'L3', nodeId: 'J4', type: 'circumferential', area_mm2: 100, coefficient: 0.70, detected: false },
];
