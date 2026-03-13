// ============================================================================
// LeakDB + EPyT-Flow — Detecção e Diagnóstico de Vazamentos
// Referência: github.com/KIOS-Research/LeakDB
//             github.com/WaterFutures/EPyT-Flow
// Métodos: MNF Analysis, Pressure Correlation, Statistical Process Control
// PNSB / SNIS — Indicadores nacionais de perdas no Brasil
// ============================================================================

export type LeakDetectionMethod =
  | 'mnf_analysis'        // Minimum Night Flow
  | 'pressure_correlation'
  | 'district_metered_area'
  | 'acoustic_analysis'
  | 'mass_balance'
  | 'machine_learning';

export interface SensorReading {
  sensorId: string;
  nodeId: string;
  timestamp: number;      // unix ms
  pressure: number;       // m.c.a.
  flow?: number;          // L/s
  type: 'pressure' | 'flow';
}

export interface LeakCandidate {
  id: string;
  pipeId?: string;
  nodeId?: string;
  detectionMethod: LeakDetectionMethod;
  estimatedFlow: number;       // L/s
  confidenceScore: number;     // 0-1
  location?: { x: number; y: number };
  detectedAt: number;          // timestamp
  severity: 'minor' | 'moderate' | 'major' | 'burst';
  pressureDrop: number;        // m.c.a.
  description: string;
  recommendedAction: string;
}

export interface MNFResult {
  /** Vazão mínima noturna medida (L/s) */
  measuredMNF: number;
  /** MNF esperada (sem vazamentos) (L/s) */
  expectedMNF: number;
  /** Excesso = vazamento estimado (L/s) */
  excessFlow: number;
  /** Percentual de perda na zona */
  lossPercentage: number;
  /** Índice de Perdas Reais (ILI — Infrastructure Leakage Index) */
  infrastructureLeakageIndex: number;
  /** Avaliação de desempenho */
  performanceGrade: 'A' | 'B' | 'C' | 'D';
  /** Perdas reais em L/ramal/dia */
  realLossesPerConnection: number;
}

// ── Análise MNF (Minimum Night Flow) ────────────────────────────────────────
export function analisarMNF(
  readings: SensorReading[],
  numConnections: number,
  avgPressure: number = 30,    // m.c.a.
  pipeLength: number = 5000,   // m
): MNFResult {
  // MNF: vazão mínima entre 02h-04h da manhã
  const nightReadings = readings.filter(r => {
    const d = new Date(r.timestamp);
    return d.getHours() >= 2 && d.getHours() <= 4 && r.type === 'flow';
  });

  const measuredMNF = nightReadings.length > 0
    ? nightReadings.reduce((s, r) => s + (r.flow || 0), 0) / nightReadings.length
    : 0;

  // Consumo noturno legítimo: 1.7 L/ramal/h (AWWA)
  const legitimateNightUse = (numConnections * 1.7) / 3600; // L/s
  const excessFlow = Math.max(0, measuredMNF - legitimateNightUse);
  const dailyLoss = excessFlow * 86400; // L/dia

  // UARL: Unavoidable Annual Real Losses (L/ramal/dia)
  // UARL = (18 × Lm + 0.8 × Nc + 25 × Lp) × P / 1000
  const Lm = pipeLength / 1000; // km de rede
  const Nc = numConnections;
  const Lp = (numConnections * 0.015); // comprimento médio de ramal (m)
  const UARL = (18 * Lm + 0.8 * Nc + 25 * Lp) * avgPressure / 1000; // m³/dia

  const realLossesPerConnection = (dailyLoss / 1000) / Nc; // m³/ramal/dia
  const expectedMNF = legitimateNightUse + (UARL / 86400); // L/s

  // ILI = Current Annual Real Losses / UARL
  const currentAnnualLoss = (dailyLoss / 1000) * 365; // m³/ano
  const ili = UARL > 0 ? (currentAnnualLoss / (UARL * 365)) : 1;

  let grade: MNFResult['performanceGrade'] = 'D';
  if (ili <= 1.5) grade = 'A';
  else if (ili <= 3) grade = 'B';
  else if (ili <= 6) grade = 'C';

  const lossPercentage = measuredMNF > 0 ? (excessFlow / measuredMNF) * 100 : 0;

  return {
    measuredMNF,
    expectedMNF,
    excessFlow,
    lossPercentage,
    infrastructureLeakageIndex: ili,
    performanceGrade: grade,
    realLossesPerConnection: realLossesPerConnection * 1000, // L/ramal/dia
  };
}

// ── Correlação de Pressão (detecção por sensores) ────────────────────────────
export function detectarPorCorrelacaoPressao(
  sensorPairs: Array<{
    sensor1: SensorReading[];
    sensor2: SensorReading[];
    pipeId: string;
    pipeLength: number;
    wavespeed: number;
  }>
): LeakCandidate[] {
  const leaks: LeakCandidate[] = [];

  sensorPairs.forEach(pair => {
    const n = Math.min(pair.sensor1.length, pair.sensor2.length);
    if (n < 10) return;

    // Calcular variação de pressão em cada sensor
    const dp1 = pair.sensor1.slice(1).map((r, i) => r.pressure - pair.sensor1[i].pressure);
    const dp2 = pair.sensor2.slice(1).map((r, i) => r.pressure - pair.sensor2[i].pressure);

    // Correlação cruzada simplificada
    const mean1 = dp1.reduce((s, v) => s + v, 0) / dp1.length;
    const mean2 = dp2.reduce((s, v) => s + v, 0) / dp2.length;
    const std1 = Math.sqrt(dp1.reduce((s, v) => s + (v - mean1) ** 2, 0) / dp1.length);
    const std2 = Math.sqrt(dp2.reduce((s, v) => s + (v - mean2) ** 2, 0) / dp2.length);

    if (std1 < 0.01 || std2 < 0.01) return;

    const corr = dp1.reduce((s, v, i) => s + ((v - mean1) * (dp2[i] - mean2)), 0) / (dp1.length * std1 * std2);
    const maxDrop = Math.max(...dp1.map((v, i) => Math.abs(v - dp2[i])));

    if (maxDrop > 2.0) {
      const confidence = Math.min(0.95, 0.5 + Math.abs(corr) * 0.45);
      const estimatedFlow = maxDrop * 0.5; // L/s por m.c.a. (empirical)

      let severity: LeakCandidate['severity'] = 'minor';
      if (estimatedFlow > 5) severity = 'burst';
      else if (estimatedFlow > 2) severity = 'major';
      else if (estimatedFlow > 0.5) severity = 'moderate';

      leaks.push({
        id: `LEAK-${pair.pipeId}-${Date.now()}`,
        pipeId: pair.pipeId,
        detectionMethod: 'pressure_correlation',
        estimatedFlow,
        confidenceScore: confidence,
        detectedAt: Date.now(),
        severity,
        pressureDrop: maxDrop,
        description: `Anomalia de pressão detectada na tubulação ${pair.pipeId} (queda: ${maxDrop.toFixed(2)} m.c.a.)`,
        recommendedAction: severity === 'burst'
          ? 'URGENTE: Isolar ramal e mobilizar equipe de emergência imediatamente'
          : severity === 'major'
          ? 'Realizar inspeção acústica na tubulação nas próximas 24h'
          : 'Monitorar por 48h e agendar inspeção preventiva',
      });
    }
  });

  return leaks;
}

// ── Balanço Hídrico (IWA Water Balance) ─────────────────────────────────────
export interface IWAWaterBalance {
  systemInput: number;         // m³/ano (volume entrada no sistema)
  authorizedConsumption: number; // m³/ano
  billedAuthorized: number;    // m³/ano (receita)
  unbilledAuthorized: number;  // m³/ano (uso próprio, hidrantes)
  waterLosses: number;         // m³/ano
  apparentLosses: number;      // m³/ano (fraudes + erros de medição)
  realLosses: number;          // m³/ano (vazamentos físicos)
  nonRevenueWater: number;     // m³/ano (NRW)
  nrwPercentage: number;       // %
  nrwCategory: 'Excelente' | 'Bom' | 'Regular' | 'Ruim' | 'Crítico';
}

export function calcBalancoHidrico(params: {
  systemInput: number;
  billedAuthorized: number;
  unbilledAuthorized: number;
  apparentLosses: number;
}): IWAWaterBalance {
  const authorizedConsumption = params.billedAuthorized + params.unbilledAuthorized;
  const waterLosses = params.systemInput - authorizedConsumption;
  const realLosses = waterLosses - params.apparentLosses;
  const nonRevenueWater = params.systemInput - params.billedAuthorized;
  const nrwPct = params.systemInput > 0 ? (nonRevenueWater / params.systemInput) * 100 : 0;

  let nrwCategory: IWAWaterBalance['nrwCategory'] = 'Crítico';
  if (nrwPct <= 10) nrwCategory = 'Excelente';
  else if (nrwPct <= 20) nrwCategory = 'Bom';
  else if (nrwPct <= 30) nrwCategory = 'Regular';
  else if (nrwPct <= 40) nrwCategory = 'Ruim';

  return {
    systemInput: params.systemInput,
    authorizedConsumption,
    billedAuthorized: params.billedAuthorized,
    unbilledAuthorized: params.unbilledAuthorized,
    waterLosses: Math.max(0, waterLosses),
    apparentLosses: params.apparentLosses,
    realLosses: Math.max(0, realLosses),
    nonRevenueWater,
    nrwPercentage: nrwPct,
    nrwCategory,
  };
}

// ── Gerar dados de sensores de demonstração ──────────────────────────────────
export function gerarDadosDemo(
  numHoras: number = 48,
  withLeak: boolean = true
): SensorReading[] {
  const readings: SensorReading[] = [];
  const now = Date.now();
  const interval = 3600 * 1000; // 1h em ms

  for (let i = 0; i < numHoras; i++) {
    const t = now - (numHoras - i) * interval;
    const hour = new Date(t).getHours();
    const demandFactor = hour >= 7 && hour <= 9 ? 1.8 : hour >= 18 && hour <= 21 ? 1.6 : hour >= 2 && hour <= 4 ? 0.3 : 1.0;
    const leakDrop = withLeak && i > numHoras / 2 ? 3.5 : 0; // vazamento começa na metade

    readings.push({
      sensorId: 'S-1',
      nodeId: 'N-1',
      timestamp: t,
      pressure: 32 - demandFactor * 2 + (Math.random() - 0.5) * 0.5,
      flow: 15 * demandFactor + (Math.random() - 0.5) * 0.5 + (withLeak && i > numHoras / 2 ? 2 : 0),
      type: 'flow',
    });

    readings.push({
      sensorId: 'S-2',
      nodeId: 'N-3',
      timestamp: t,
      pressure: 28 - demandFactor * 2 - leakDrop + (Math.random() - 0.5) * 0.5,
      type: 'pressure',
    });
  }

  return readings;
}

export const SNIS_BENCHMARKS = {
  IN049_perdas_faturamento_bom: 25,  // % meta nacional
  IN049_media_brasil_2022: 38.8,     // % média SNIS 2022
  IN049_sudeste: 31.2,
  IN013_consumo_per_capita: 154,     // L/hab/dia média nacional
};
