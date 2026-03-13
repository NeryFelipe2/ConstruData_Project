// ============================================================================
// EPANET Hydraulic Simulation Engine
// Hazen-Williams + Darcy-Weisbach + Manning
// Gradient Method (Newton-Raphson) para distribuição de pressão e vazão
// ============================================================================

export type HydraulicFormula = 'hazen-williams' | 'darcy-weisbach' | 'manning';

export interface EPANETNode {
  id: string;
  type: 'junction' | 'reservoir' | 'tank';
  elevation: number;       // cota (m)
  demand?: number;         // demanda (L/s) — junctions only
  head?: number;           // carga hidráulica total (m) — reservoirs
  pressure?: number;       // pressão calculada (m.c.a.)
  headCalc?: number;       // carga hidráulica calculada
  x?: number;
  y?: number;
}

export interface EPANETPipe {
  id: string;
  nodeFrom: string;
  nodeTo: string;
  length: number;          // comprimento (m)
  diameter: number;        // diâmetro (mm)
  roughness: number;       // rugosidade / coef. HW (C)
  formula: HydraulicFormula;
  // Calculados
  flow?: number;           // vazão (L/s) — positivo = from→to
  headLoss?: number;       // perda de carga (m)
  velocity?: number;       // velocidade (m/s)
  status?: 'OK' | 'CRITICAL' | 'DRY' | 'REVERSED';
}

export interface EPANETNetwork {
  nodes: EPANETNode[];
  pipes: EPANETPipe[];
  formula: HydraulicFormula;
  timeStep?: number;       // passo de tempo (h)
}

export interface SimulationResult {
  nodes: EPANETNode[];
  pipes: EPANETPipe[];
  converged: boolean;
  iterations: number;
  maxResidual: number;
  warnings: string[];
  summary: {
    totalDemand: number;
    minPressure: number;
    maxPressure: number;
    minVelocity: number;
    maxVelocity: number;
    criticalNode: string;
  };
}

// ── Head Loss Equations ──────────────────────────────────────────────────────

/**
 * Hazen-Williams: hf = (10.67 * L * Q^1.852) / (C^1.852 * D^4.87)
 * Q em m³/s, D em m, retorna hf em m
 */
function headLossHW(Q_Ls: number, D_mm: number, L: number, C: number): number {
  const Q = Math.abs(Q_Ls) / 1000; // L/s → m³/s
  const D = D_mm / 1000;           // mm → m
  if (Q < 1e-10 || D <= 0 || L <= 0 || C <= 0) return 0;
  const hf = (10.67 * L * Math.pow(Q, 1.852)) / (Math.pow(C, 1.852) * Math.pow(D, 4.87));
  return Math.sign(Q_Ls) * hf;
}

/**
 * Darcy-Weisbach: hf = f * (L/D) * v²/(2g)
 * Colebrook-White para f
 */
function headLossDW(Q_Ls: number, D_mm: number, L: number, roughness_mm: number): number {
  const Q = Math.abs(Q_Ls) / 1000;
  const D = D_mm / 1000;
  if (Q < 1e-10 || D <= 0 || L <= 0) return 0;
  const A = Math.PI * D * D / 4;
  const v = Q / A;
  const Re = v * D / 1e-6; // viscosidade cinemática água 20°C ≈ 1e-6 m²/s
  const eps = roughness_mm / 1000 / D;
  // Colebrook-White iterativo
  let f = 0.02;
  for (let i = 0; i < 20; i++) {
    const f_new = 1 / Math.pow(-2 * Math.log10(eps / 3.7 + 2.51 / (Re * Math.sqrt(f))), 2);
    if (Math.abs(f_new - f) < 1e-8) break;
    f = f_new;
  }
  if (Re < 2300) f = 64 / Re; // laminar
  const hf = f * (L / D) * v * v / (2 * 9.81);
  return Math.sign(Q_Ls) * hf;
}

/**
 * Manning: v = (1/n) * R^(2/3) * S^(1/2) → S = (v*n / R^(2/3))² → hf = S*L
 * Seção circular plena
 */
function headLossManning(Q_Ls: number, D_mm: number, L: number, n: number): number {
  const Q = Math.abs(Q_Ls) / 1000;
  const D = D_mm / 1000;
  if (Q < 1e-10 || D <= 0 || L <= 0 || n <= 0) return 0;
  const A = Math.PI * D * D / 4;
  const R = D / 4; // raio hidráulico seção circular plena
  const v = Q / A;
  const S = Math.pow(v * n / Math.pow(R, 2 / 3), 2);
  return Math.sign(Q_Ls) * S * L;
}

export function calcularPerdaCarga(
  pipe: EPANETPipe,
  Q_Ls: number
): number {
  switch (pipe.formula) {
    case 'hazen-williams':
      return headLossHW(Q_Ls, pipe.diameter, pipe.length, pipe.roughness);
    case 'darcy-weisbach':
      return headLossDW(Q_Ls, pipe.diameter, pipe.length, pipe.roughness);
    case 'manning':
      return headLossManning(Q_Ls, pipe.diameter, pipe.length, pipe.roughness);
    default:
      return headLossHW(Q_Ls, pipe.diameter, pipe.length, pipe.roughness);
  }
}

// ── Gradient Method Solver ───────────────────────────────────────────────────

const MAX_ITER = 200;
const CONVERGENCE_THRESHOLD = 1e-4;

export function simularRede(network: EPANETNetwork): SimulationResult {
  const warnings: string[] = [];
  const nodes = network.nodes.map(n => ({ ...n }));
  const pipes = network.pipes.map(p => ({ ...p, flow: p.flow ?? 1.0 }));

  // Build index maps
  const nodeIdx = new Map<string, number>();
  nodes.forEach((n, i) => nodeIdx.set(n.id, i));

  const reservoirs = nodes.filter(n => n.type === 'reservoir' || n.type === 'tank');
  if (reservoirs.length === 0) {
    warnings.push('Nenhum reservatório definido — adicione pelo menos um nó de reservatório.');
    return buildResult(nodes, pipes, false, 0, 999, warnings);
  }

  // Initialize flows with small values
  pipes.forEach(p => { if (!p.flow || p.flow === 0) p.flow = 0.1; });

  // Initialize head for fixed-head nodes
  nodes.forEach(n => {
    if (n.type === 'reservoir' || n.type === 'tank') {
      n.headCalc = n.head ?? n.elevation;
    } else {
      n.headCalc = n.elevation + 20; // initial guess: 20m pressure
    }
  });

  let converged = false;
  let iteration = 0;
  let maxResidual = 999;

  // Gradient Method (simplified global gradient)
  for (iteration = 0; iteration < MAX_ITER; iteration++) {
    // Step 1: Compute head losses and derivatives for each pipe
    const hf: number[] = pipes.map(p => calcularPerdaCarga(p, p.flow!));
    const dhf: number[] = pipes.map((p, i) => {
      const Q = p.flow!;
      const dQ = Q === 0 ? 0.001 : Q * 0.001;
      return Math.abs((calcularPerdaCarga(p, Q + dQ) - hf[i]) / dQ);
    });

    // Step 2: Update flows using head differences (simplified gradient step)
    let residual = 0;
    for (let k = 0; k < pipes.length; k++) {
      const p = pipes[k];
      const fromNode = nodes[nodeIdx.get(p.nodeFrom)!];
      const toNode = nodes[nodeIdx.get(p.nodeTo)!];
      if (!fromNode || !toNode) continue;

      const hFrom = fromNode.headCalc ?? 0;
      const hTo = toNode.headCalc ?? 0;
      const dh = hFrom - hTo;

      const r = dhf[k] || 0.001;
      const dQ = (dh - hf[k]) * 0.5 / r;
      const newFlow = p.flow! + dQ;
      residual = Math.max(residual, Math.abs(dQ));
      p.flow = newFlow;
    }

    // Step 3: Update junction heads using nodal balance
    nodes.forEach(n => {
      if (n.type === 'reservoir' || n.type === 'tank') return;
      const connectedPipes = pipes.filter(p => p.nodeFrom === n.id || p.nodeTo === n.id);
      if (connectedPipes.length === 0) return;

      let sumFlowIn = 0;
      let sumCoeff = 0;
      connectedPipes.forEach(p => {
        const isFrom = p.nodeFrom === n.id;
        const otherNodeId = isFrom ? p.nodeTo : p.nodeFrom;
        const otherNode = nodes[nodeIdx.get(otherNodeId)!];
        if (!otherNode) return;
        const r = Math.max(Math.abs(calcularPerdaCarga(p, 0.001) / 0.001), 0.001);
        sumCoeff += 1 / r;
        sumFlowIn += (otherNode.headCalc ?? 0) / r + (isFrom ? -(p.flow ?? 0) : (p.flow ?? 0));
      });
      const demand = n.demand ?? 0;
      if (sumCoeff > 0) {
        n.headCalc = (sumFlowIn - demand) / sumCoeff;
      }
    });

    maxResidual = residual;
    if (residual < CONVERGENCE_THRESHOLD) {
      converged = true;
      break;
    }
  }

  // Post-process: calculate velocity and status
  pipes.forEach(p => {
    const D = p.diameter / 1000;
    const A = Math.PI * D * D / 4;
    const Q = (p.flow ?? 0) / 1000; // L/s → m³/s
    p.velocity = A > 0 ? Math.abs(Q) / A : 0;
    p.headLoss = calcularPerdaCarga(p, p.flow ?? 0);

    if (Math.abs(p.flow ?? 0) < 0.001) p.status = 'DRY';
    else if ((p.flow ?? 0) < 0) p.status = 'REVERSED';
    else if (p.velocity > 3.0) p.status = 'CRITICAL';
    else p.status = 'OK';
  });

  // Post-process: pressures
  nodes.forEach(n => {
    n.pressure = (n.headCalc ?? n.elevation) - n.elevation;
    if (n.pressure < 0) {
      warnings.push(`Pressão negativa no nó ${n.id}: ${n.pressure.toFixed(1)} m.c.a.`);
    }
  });

  return buildResult(nodes, pipes, converged, iteration, maxResidual, warnings);
}

function buildResult(
  nodes: EPANETNode[],
  pipes: EPANETPipe[],
  converged: boolean,
  iterations: number,
  maxResidual: number,
  warnings: string[]
): SimulationResult {
  const junctions = nodes.filter(n => n.type === 'junction');
  const totalDemand = junctions.reduce((s, n) => s + (n.demand ?? 0), 0);
  const pressures = junctions.map(n => n.pressure ?? 0);
  const velocities = pipes.map(p => p.velocity ?? 0);
  const minPressureNode = junctions.reduce(
    (min, n) => ((n.pressure ?? 0) < (min.pressure ?? 0) ? n : min),
    junctions[0] ?? { id: 'N/A', pressure: 0 }
  );

  return {
    nodes,
    pipes,
    converged,
    iterations,
    maxResidual,
    warnings,
    summary: {
      totalDemand,
      minPressure: pressures.length ? Math.min(...pressures) : 0,
      maxPressure: pressures.length ? Math.max(...pressures) : 0,
      minVelocity: velocities.length ? Math.min(...velocities) : 0,
      maxVelocity: velocities.length ? Math.max(...velocities) : 0,
      criticalNode: minPressureNode?.id ?? 'N/A',
    },
  };
}

// ── EPANET .INP File Export ──────────────────────────────────────────────────

export function exportarINP(network: EPANETNetwork, result?: SimulationResult): string {
  const nodes = result?.nodes ?? network.nodes;
  const pipes = result?.pipes ?? network.pipes;
  const now = new Date().toLocaleString('pt-BR');

  const junctions = nodes.filter(n => n.type === 'junction');
  const reservoirs = nodes.filter(n => n.type === 'reservoir');
  const tanks = nodes.filter(n => n.type === 'tank');

  let inp = `[TITLE]
ConstruData — Sistema Engenharia SABESP
Gerado em: ${now}

[JUNCTIONS]
;ID              Elev        Demand      Pattern
`;
  junctions.forEach(n => {
    inp += `;${n.id.padEnd(16)} ${n.elevation.toFixed(2).padStart(10)} ${(n.demand ?? 0).toFixed(4).padStart(12)}\n`;
  });

  inp += `\n[RESERVOIRS]
;ID              Head        Pattern
`;
  reservoirs.forEach(n => {
    inp += `${n.id.padEnd(16)} ${(n.head ?? n.elevation).toFixed(2).padStart(10)}\n`;
  });

  inp += `\n[TANKS]
;ID              Elevation   InitLevel   MinLevel    MaxLevel    Diameter    MinVol      VolCurve
`;
  tanks.forEach(n => {
    inp += `${n.id.padEnd(16)} ${n.elevation.toFixed(2).padStart(10)} ${'3.00'.padStart(12)} ${'0.00'.padStart(12)} ${'6.00'.padStart(12)} ${'5.00'.padStart(12)} ${'0.00'.padStart(12)}\n`;
  });

  inp += `\n[PIPES]
;ID              Node1           Node2           Length      Diameter    Roughness   MinorLoss   Status
`;
  pipes.forEach(p => {
    inp += `${p.id.padEnd(16)} ${p.nodeFrom.padEnd(16)} ${p.nodeTo.padEnd(16)} ${p.length.toFixed(1).padStart(12)} ${p.diameter.toFixed(1).padStart(12)} ${p.roughness.toFixed(1).padStart(12)} ${'0'.padStart(12)}  Open\n`;
  });

  inp += `\n[DEMANDS]
;Junction        Demand      Pattern         Category

[STATUS]
;ID              Status/Setting

[PATTERNS]
;ID              Multipliers

[CURVES]
;ID              X-Value     Y-Value

[CONTROLS]

[RULES]

[ENERGY]
 Global Efficiency  75
 Global Price       0
 Demand Charge      0

[EMITTERS]
;Junction        Coefficient

[QUALITY]
;Node            InitQual

[SOURCES]
;Node            Type        Quality     Pattern

[REACTIONS]
;Type     Pipe/Tank               Coefficient
 Order Bulk            1
 Order Tank            1
 Order Wall            1
 Global Bulk           0
 Global Wall           0
 Limiting Potential    0
 Roughness Correlation 0

[MIXING]
;Tank             Model

[TIMES]
 Duration           0
 Hydraulic Timestep 1:00
 Quality Timestep   0:05
 Pattern Timestep   1:00
 Pattern Start      0:00
 Report Timestep    1:00
 Report Start       0:00
 Start ClockTime    12 am
 Statistic          None

[REPORT]
 Status             Full
 Summary            Yes
 Page               0

[OPTIONS]
 Units              LPS
 Headloss           H-W
 Specific Gravity   1
 Viscosity          1
 Trials             200
 Accuracy           0.001
 CHECKFREQ          2
 MAXCHECK           10
 DAMPLIMIT          0
 Unbalanced         Continue 10
 Pattern            1
 Demand Multiplier  1.0
 Emitter Exponent   0.5
 Quality            None mg/L
 Diffusivity        1
 Tolerance          0.01

[COORDINATES]
;Node             X-Coord         Y-Coord
`;
  nodes.forEach(n => {
    if (n.x !== undefined && n.y !== undefined) {
      inp += `${n.id.padEnd(16)} ${n.x.toFixed(2).padStart(16)} ${n.y.toFixed(2).padStart(16)}\n`;
    }
  });

  inp += `\n[VERTICES]
;Link             X-Coord         Y-Coord

[LABELS]
;X-Coord           Y-Coord          Label & Anchor Node

[BACKDROP]
 DIMENSIONS        0.000           0.000           10000.000       10000.000
 UNITS             None
 FILE              
 OFFSET            0.000           0.000

[END]
`;
  return inp;
}

// ── Default example network ──────────────────────────────────────────────────

export const DEFAULT_NETWORK: EPANETNetwork = {
  formula: 'hazen-williams',
  nodes: [
    { id: 'R1', type: 'reservoir', elevation: 50, head: 80, x: 0, y: 500 },
    { id: 'J1', type: 'junction', elevation: 20, demand: 5, x: 200, y: 500 },
    { id: 'J2', type: 'junction', elevation: 18, demand: 8, x: 400, y: 700 },
    { id: 'J3', type: 'junction', elevation: 15, demand: 6, x: 400, y: 300 },
    { id: 'J4', type: 'junction', elevation: 12, demand: 4, x: 600, y: 500 },
  ],
  pipes: [
    { id: 'P1', nodeFrom: 'R1', nodeTo: 'J1', length: 200, diameter: 200, roughness: 130, formula: 'hazen-williams' },
    { id: 'P2', nodeFrom: 'J1', nodeTo: 'J2', length: 300, diameter: 150, roughness: 130, formula: 'hazen-williams' },
    { id: 'P3', nodeFrom: 'J1', nodeTo: 'J3', length: 250, diameter: 150, roughness: 130, formula: 'hazen-williams' },
    { id: 'P4', nodeFrom: 'J2', nodeTo: 'J4', length: 280, diameter: 100, roughness: 130, formula: 'hazen-williams' },
    { id: 'P5', nodeFrom: 'J3', nodeTo: 'J4', length: 260, diameter: 100, roughness: 130, formula: 'hazen-williams' },
  ],
};
