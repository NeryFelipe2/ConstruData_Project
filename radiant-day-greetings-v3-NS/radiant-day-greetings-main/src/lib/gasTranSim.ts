// ============================================================================
// GasTranSim — Simulação de Redes de Gás Natural / GLP
// Referência: github.com/kaarthiksundar/GasTranSim.jl
// Normas: ABNT NBR 15526, NBR 13932, ANATEL/ANP regulações
// Equação de Weymouth para gás compressível em tubulações
// ============================================================================

export type GasType = 'natural_gas' | 'LPG' | 'biogas' | 'hydrogen';
export type PressureLevel = 'alta' | 'media' | 'baixa' | 'residencial';

export interface GasNode {
  id: string;
  type: 'source' | 'junction' | 'demand' | 'compressor_station';
  pressure: number;        // kPa (condição inicial / contorno)
  elevation: number;       // m
  demand?: number;         // m³/h (PCS = poder calorífico superior)
  x?: number;
  y?: number;
  zone?: string;
}

export interface GasPipe {
  id: string;
  nodeFrom: string;
  nodeTo: string;
  length: number;          // m
  diameter: number;        // mm (diâmetro interno)
  roughness: number;       // mm (rugosidade absoluta)
  pressureLevel: PressureLevel;
  material?: string;
  efficiency?: number;     // 0-1 (coef. de eficiência = 1 para novas tubulações)
}

export interface GasNetwork {
  type: GasType;
  nodes: GasNode[];
  pipes: GasPipe[];
  compressors?: {
    id: string;
    nodeFrom: string;
    nodeTo: string;
    compressionRatio: number;
    power: number;         // kW
  }[];
}

export interface GasFlowResult {
  pipeId: string;
  flow: number;            // m³/h (a 20°C, 101.325 kPa)
  velocity: number;        // m/s
  pressureDrop: number;    // kPa
  reynoldsNumber: number;
  machNumber: number;
  status: 'OK' | 'HIGH_VELOCITY' | 'HIGH_PRESSURE_DROP' | 'REVERSED';
}

export interface GasSimulationResult {
  nodes: { nodeId: string; pressure: number; pressureDrop: number }[];
  pipes: GasFlowResult[];
  converged: boolean;
  iterations: number;
  summary: {
    totalFlow: number;           // m³/h
    minPressure: number;         // kPa
    maxPressure: number;         // kPa
    minPressureNode: string;
    maxPressureDrop: number;     // kPa
    criticalPipe: string;
    systemEfficiency: number;    // 0-1
  };
  warnings: string[];
}

// ── Propriedades do gás ──────────────────────────────────────────────────────
export const GAS_PROPERTIES: Record<GasType, {
  density: number;        // kg/m³ (PCS, 20°C)
  dynamicViscosity: number; // Pa·s
  specificGravity: number;  // relativo ao ar
  pcsMJm3: number;        // poder calorífico superior MJ/m³
  maxVelocityMs: number;  // m/s (limite normativo)
}> = {
  natural_gas: { density: 0.72, dynamicViscosity: 1.08e-5, specificGravity: 0.6, pcsMJm3: 37.3, maxVelocityMs: 20 },
  LPG:         { density: 2.01, dynamicViscosity: 8.2e-6,  specificGravity: 1.55, pcsMJm3: 93.2, maxVelocityMs: 10 },
  biogas:      { density: 1.18, dynamicViscosity: 1.1e-5,  specificGravity: 0.85, pcsMJm3: 22.0, maxVelocityMs: 15 },
  hydrogen:    { density: 0.082, dynamicViscosity: 9.0e-6, specificGravity: 0.07, pcsMJm3: 10.8, maxVelocityMs: 25 },
};

// ── Limites de pressão por nível ─────────────────────────────────────────────
export const PRESSURE_LIMITS: Record<PressureLevel, { min: number; max: number; unit: string }> = {
  alta:       { min: 400,  max: 10000, unit: 'kPa' },  // > 4 bar
  media:      { min: 100,  max: 400,   unit: 'kPa' },  // 1-4 bar
  baixa:      { min: 10,   max: 100,   unit: 'kPa' },  // 0.1-1 bar (100-1000 mbar)
  residencial:{ min: 0.75, max: 2.5,   unit: 'kPa' },  // 7.5-25 mbar (NBR 15526)
};

// ── Equação de Weymouth ──────────────────────────────────────────────────────
// Usada para gás de baixa/média pressão em tubulações longas
// Q = C × D^(8/3) × √(ΔP² / (G × T × L × Z))
export function weymouthFlow(params: {
  p1: number;         // kPa (pressão entrada)
  p2: number;         // kPa (pressão saída)
  diameter: number;   // mm
  length: number;     // m
  specificGravity: number;
  temperature: number; // K (293.15 = 20°C)
  compressibility?: number; // Z-factor (≈ 1 para pressões baixas)
}): number {
  const { p1, p2, diameter, length, specificGravity, temperature, compressibility = 1.0 } = params;
  const D = diameter / 1000; // m
  const L = length / 1000;   // km

  if (p1 <= p2) return 0;

  // Weymouth: Q (m³/h) = 0.003458 × D^(8/3) × √((P1²-P2²) / (G×T×Z×L))
  const Q = 0.003458 * Math.pow(D * 1000, 8 / 3) *
    Math.sqrt((p1 ** 2 - p2 ** 2) / (specificGravity * temperature * compressibility * L));

  return Math.max(0, Q); // m³/h
}

// ── Equação de Panhandle B (alta pressão) ───────────────────────────────────
export function panhandleBFlow(params: {
  p1: number;         // kPa
  p2: number;         // kPa
  diameter: number;   // mm
  length: number;     // m
  specificGravity: number;
  efficiency?: number;
}): number {
  const { p1, p2, diameter, length, specificGravity, efficiency = 1.0 } = params;
  const D_in = diameter / 25.4; // polegadas
  const L_mi = length / 1609.34; // milhas

  if (p1 <= p2 || L_mi <= 0) return 0;

  // Panhandle B: Q (MMSCFD) = 737 × E × (T_b/P_b)^1.02 × (P1^2 - P2^2)^0.51 / (G^0.49 × T × Z × L)^0.51 × D^2.53
  // Simplificado para m³/h:
  const Q_mmscfd = 737 * efficiency *
    Math.pow((p1 ** 2 - p2 ** 2), 0.51) /
    (Math.pow(specificGravity, 0.49) * Math.pow(L_mi, 0.51)) *
    Math.pow(D_in, 2.53) * 1e-6;

  return Math.max(0, Q_mmscfd * 1.178e6 / 24); // m³/h
}

// ── Velocidade do gás na tubulação ───────────────────────────────────────────
export function calcGasVelocity(
  flowM3h: number,
  diameter: number, // mm
  pressure: number, // kPa
  temperature: number = 293.15 // K
): number {
  const area = Math.PI * (diameter / 2000) ** 2; // m²
  const P_atm = 101.325; // kPa
  // Correção de volume pela pressão (ideal gas)
  const flowActual = (flowM3h / 3600) * (P_atm / pressure); // m³/s na pressão de operação
  return area > 0 ? flowActual / area : 0;
}

// ── Número de Reynolds para gás ──────────────────────────────────────────────
export function calcReynoldsGas(
  flowM3h: number,
  diameter: number, // mm
  gasType: GasType
): number {
  const props = GAS_PROPERTIES[gasType];
  const area = Math.PI * (diameter / 2000) ** 2;
  const velocity = (flowM3h / 3600) / area;
  return (props.density * velocity * diameter / 1000) / props.dynamicViscosity;
}

// ── Simulação de rede de gás (Gradient Method simplificado) ─────────────────
export function simularRedeGas(network: GasNetwork): GasSimulationResult {
  const props = GAS_PROPERTIES[network.type];
  const warnings: string[] = [];
  let converged = true;
  const iterations = 1; // simplified single-pass

  // Calcular pressão nodal e fluxo por tubulação
  const nodeResults = network.nodes.map(node => ({
    nodeId: node.id,
    pressure: node.pressure,
    pressureDrop: 0,
  }));

  const pipeResults: GasFlowResult[] = network.pipes.map(pipe => {
    const fromNode = nodeResults.find(n => n.nodeId === pipe.nodeFrom);
    const toNode = nodeResults.find(n => n.nodeId === pipe.nodeTo);

    if (!fromNode || !toNode) {
      return {
        pipeId: pipe.id,
        flow: 0, velocity: 0, pressureDrop: 0,
        reynoldsNumber: 0, machNumber: 0, status: 'OK' as const,
      };
    }

    const p1 = Math.max(fromNode.pressure, toNode.pressure);
    const p2 = Math.min(fromNode.pressure, toNode.pressure);

    const flow = weymouthFlow({
      p1, p2,
      diameter: pipe.diameter,
      length: pipe.length,
      specificGravity: props.specificGravity,
      temperature: 293.15,
    });

    const velocity = calcGasVelocity(flow, pipe.diameter, (p1 + p2) / 2);
    const Re = calcReynoldsGas(flow, pipe.diameter, network.type);
    const dp = p1 - p2;

    // Speed of sound in gas (simplified)
    const speedOfSound = Math.sqrt(1.3 * (p1 + p2) / 2 * 1000 / props.density);
    const mach = velocity / speedOfSound;

    let status: GasFlowResult['status'] = 'OK';
    if (velocity > props.maxVelocityMs) {
      status = 'HIGH_VELOCITY';
      warnings.push(`${pipe.id}: velocidade ${velocity.toFixed(1)} m/s > limite ${props.maxVelocityMs} m/s`);
    }
    const pLimits = PRESSURE_LIMITS[pipe.pressureLevel];
    if (dp > pLimits.max * 0.1) {
      status = 'HIGH_PRESSURE_DROP';
      warnings.push(`${pipe.id}: queda de pressão elevada (${dp.toFixed(1)} kPa)`);
    }
    if (fromNode.pressure < toNode.pressure) status = 'REVERSED';

    toNode.pressureDrop = dp;

    return {
      pipeId: pipe.id,
      flow,
      velocity,
      pressureDrop: dp,
      reynoldsNumber: Re,
      machNumber: mach,
      status,
    };
  });

  const pressures = nodeResults.map(n => n.pressure);
  const maxDp = Math.max(...pipeResults.map(p => p.pressureDrop));
  const criticalPipeResult = pipeResults.find(p => p.pressureDrop === maxDp);
  const totalFlow = network.nodes.filter(n => n.type === 'demand').reduce((s, n) => s + (n.demand || 0), 0);

  return {
    nodes: nodeResults,
    pipes: pipeResults,
    converged,
    iterations,
    summary: {
      totalFlow,
      minPressure: Math.min(...pressures),
      maxPressure: Math.max(...pressures),
      minPressureNode: nodeResults.find(n => n.pressure === Math.min(...pressures))?.nodeId || '',
      maxPressureDrop: maxDp,
      criticalPipe: criticalPipeResult?.pipeId || '',
      systemEfficiency: 1 - maxDp / Math.max(...pressures),
    },
    warnings,
  };
}

// ── Rede de demonstração ─────────────────────────────────────────────────────
export const DEMO_GAS_NETWORK: GasNetwork = {
  type: 'natural_gas',
  nodes: [
    { id: 'ERM-1',   type: 'source',   pressure: 350, elevation: 5,  demand: 0 },
    { id: 'J-1',     type: 'junction', pressure: 300, elevation: 6 },
    { id: 'J-2',     type: 'junction', pressure: 280, elevation: 7 },
    { id: 'COND-A',  type: 'demand',   pressure: 250, elevation: 8,  demand: 120 },
    { id: 'COND-B',  type: 'demand',   pressure: 260, elevation: 6,  demand: 85  },
    { id: 'IND-1',   type: 'demand',   pressure: 270, elevation: 5,  demand: 350 },
  ],
  pipes: [
    { id: 'GT-1', nodeFrom: 'ERM-1', nodeTo: 'J-1',    length: 1200, diameter: 200, roughness: 0.046, pressureLevel: 'media',  material: 'Aço' },
    { id: 'GT-2', nodeFrom: 'J-1',   nodeTo: 'J-2',    length: 800,  diameter: 150, roughness: 0.046, pressureLevel: 'media',  material: 'Aço' },
    { id: 'GT-3', nodeFrom: 'J-2',   nodeTo: 'COND-A', length: 500,  diameter: 63,  roughness: 0.007, pressureLevel: 'baixa',  material: 'PEAD' },
    { id: 'GT-4', nodeFrom: 'J-1',   nodeTo: 'COND-B', length: 400,  diameter: 63,  roughness: 0.007, pressureLevel: 'baixa',  material: 'PEAD' },
    { id: 'GT-5', nodeFrom: 'J-2',   nodeTo: 'IND-1',  length: 300,  diameter: 100, roughness: 0.046, pressureLevel: 'media',  material: 'Aço' },
  ],
};
