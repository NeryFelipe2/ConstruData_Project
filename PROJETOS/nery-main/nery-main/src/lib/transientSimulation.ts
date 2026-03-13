// ============================================================================
// TSNet — Transient Simulation (Water Hammer / MOC)
// Method of Characteristics for pressure transients in pipe networks
// References: Wylie & Streeter, Chaudhry, TSNet (github.com/glorialulu/TSNet)
// ============================================================================

export interface TransientPipe {
  id: string;
  length: number;        // m
  diameter: number;      // mm
  waveSpeed: number;     // m/s (celeridade da onda, ~1000-1200 para água em aço/ferro)
  roughness: number;     // Darcy-Weisbach friction factor or HW C
  nodeFrom: string;
  nodeTo: string;
  initialFlow: number;   // L/s
  wallThickness?: number; // mm
  youngsModulus?: number; // GPa (material do tubo)
}

export interface TransientNode {
  id: string;
  type: 'junction' | 'reservoir' | 'valve' | 'pump';
  elevation: number;     // m
  initialHead: number;   // m
  // Valve parameters
  valveClosureTime?: number;  // s
  valveClosureCurve?: 'linear' | 'rapid' | 'slow'; // perfil de fechamento
  // Pump parameters
  pumpShutdownTime?: number;  // s
  pumpInertia?: number;       // kg·m² (momento de inércia)
}

export interface TransientResult {
  timeSteps: number[];           // s
  nodeHeads: Record<string, number[]>;   // head[node][time]
  pipeFlows: Record<string, number[]>;   // flow[pipe][time]
  maxPressures: Record<string, number>;  // max head per node
  minPressures: Record<string, number>;  // min head per node
  maxSurge: number;          // m (sobrepressão máxima)
  minSurge: number;          // m (subpressão máxima)
  criticalNode: string;
  criticalTime: number;      // s
  warnings: string[];
  converged: boolean;
}

export interface TransientConfig {
  totalTime: number;     // s (duração total da simulação)
  timeStep: number;      // s (passo de tempo — dt = dx/a para Courant)
  frictionModel: 'steady' | 'unsteady'; // modelo de atrito
}

// ── Wave Speed Calculation ──────────────────────────────────────────────────

const BULK_MODULUS_WATER = 2.2e9; // Pa
const DENSITY_WATER = 998; // kg/m³

export function calcularCeleridade(
  diameter_mm: number,
  wallThickness_mm: number,
  youngsModulus_GPa: number,
  restraint: 'anchored' | 'free' = 'anchored'
): number {
  const D = diameter_mm / 1000;
  const e = wallThickness_mm / 1000;
  const E = youngsModulus_GPa * 1e9;
  const K = BULK_MODULUS_WATER;
  const rho = DENSITY_WATER;
  // c1 factor: anchored=1-μ², free=1+μ; simplified to ~1.0 for steel
  const c1 = restraint === 'anchored' ? 0.91 : 1.0;
  const a = Math.sqrt(K / rho / (1 + (K * D * c1) / (E * e)));
  return Math.round(a * 10) / 10;
}

// ── Joukowsky Equation ──────────────────────────────────────────────────────

export function joukowsky(
  waveSpeed: number, // m/s
  velocityChange: number, // m/s (ΔV)
  gravity: number = 9.81
): number {
  // ΔH = a * ΔV / g
  return waveSpeed * Math.abs(velocityChange) / gravity;
}

// ── Valve Closure Profiles ──────────────────────────────────────────────────

function valveClosure(t: number, closureTime: number, profile: 'linear' | 'rapid' | 'slow'): number {
  const tau = Math.min(t / closureTime, 1.0);
  switch (profile) {
    case 'linear': return 1 - tau;
    case 'rapid': return Math.pow(1 - tau, 0.5); // rapid initial closure
    case 'slow': return Math.pow(1 - tau, 2);    // slow initial, fast end
    default: return 1 - tau;
  }
}

// ── MOC Solver (Single Pipe) ────────────────────────────────────────────────

export function simularTransiente(
  pipes: TransientPipe[],
  nodes: TransientNode[],
  config: TransientConfig
): TransientResult {
  const warnings: string[] = [];
  const { totalTime, timeStep: dt } = config;
  const nSteps = Math.ceil(totalTime / dt) + 1;
  const timeSteps = Array.from({ length: nSteps }, (_, i) => i * dt);

  const nodeMap = new Map(nodes.map(n => [n.id, n]));
  const nodeHeads: Record<string, number[]> = {};
  const pipeFlows: Record<string, number[]> = {};

  // Initialize
  nodes.forEach(n => {
    nodeHeads[n.id] = new Array(nSteps).fill(n.initialHead);
  });
  pipes.forEach(p => {
    pipeFlows[p.id] = new Array(nSteps).fill(p.initialFlow);
  });

  // For each pipe, apply MOC
  for (const pipe of pipes) {
    const a = pipe.waveSpeed;
    const D = pipe.diameter / 1000;
    const A = Math.PI * D * D / 4;
    const L = pipe.length;
    const Q0 = pipe.initialFlow / 1000; // L/s → m³/s
    const V0 = A > 0 ? Q0 / A : 0;
    const g = 9.81;

    // Number of reaches (Courant condition: dx = a * dt)
    const N = Math.max(Math.ceil(L / (a * dt)), 2);
    const dx = L / N;
    const dtActual = dx / a; // adjusted dt for Courant

    // Friction factor (simplified Darcy-Weisbach)
    const f = 0.02; // simplified
    const R = f / (2 * D * A * A * g); // resistance coefficient

    // Head and velocity arrays along pipe
    let H = new Array(N + 1).fill(0);
    let V = new Array(N + 1).fill(V0);

    // Initialize head distribution (linear interpolation)
    const fromNode = nodeMap.get(pipe.nodeFrom);
    const toNode = nodeMap.get(pipe.nodeTo);
    if (!fromNode || !toNode) continue;

    const H0 = fromNode.initialHead;
    const HN = toNode.initialHead;
    for (let i = 0; i <= N; i++) {
      H[i] = H0 + (HN - H0) * (i / N);
    }

    // Time-step loop
    for (let step = 1; step < nSteps; step++) {
      const t = step * dt;
      const Hnew = [...H];
      const Vnew = [...V];

      // Interior points — MOC
      for (let i = 1; i < N; i++) {
        // C+ characteristic (from i-1)
        const Cp = H[i - 1] + (a / g) * V[i - 1] - R * dx * V[i - 1] * Math.abs(V[i - 1]);
        const Bp = a / (g * A);
        // C- characteristic (from i+1)
        const Cm = H[i + 1] - (a / g) * V[i + 1] - R * dx * V[i + 1] * Math.abs(V[i + 1]);
        const Bm = a / (g * A);

        Hnew[i] = (Cp + Cm) / 2;
        Vnew[i] = (Cp - Cm) / (2 * a / g);
      }

      // Boundary: upstream node (i=0)
      if (fromNode.type === 'reservoir') {
        Hnew[0] = fromNode.initialHead; // constant head
        // C- from i=1
        const Cm = H[1] - (a / g) * V[1] - R * dx * V[1] * Math.abs(V[1]);
        Vnew[0] = (Hnew[0] - Cm) / (a / g);
      } else if (fromNode.type === 'pump' && fromNode.pumpShutdownTime) {
        const pumpFactor = Math.max(0, 1 - t / fromNode.pumpShutdownTime);
        Vnew[0] = V0 * pumpFactor;
        const Cm = H[1] - (a / g) * V[1];
        Hnew[0] = Cm + (a / g) * Vnew[0];
      }

      // Boundary: downstream node (i=N)
      if (toNode.type === 'valve' && toNode.valveClosureTime) {
        const tau = valveClosure(t, toNode.valveClosureTime, toNode.valveClosureCurve ?? 'linear');
        Vnew[N] = V0 * tau;
        const Cp = H[N - 1] + (a / g) * V[N - 1] - R * dx * V[N - 1] * Math.abs(V[N - 1]);
        Hnew[N] = Cp - (a / g) * Vnew[N];
      } else if (toNode.type === 'reservoir') {
        Hnew[N] = toNode.initialHead;
        const Cp = H[N - 1] + (a / g) * V[N - 1];
        Vnew[N] = (Cp - Hnew[N]) / (a / g);
      } else if (toNode.type === 'junction') {
        // Dead end
        Vnew[N] = 0;
        const Cp = H[N - 1] + (a / g) * V[N - 1];
        Hnew[N] = Cp;
      }

      H = Hnew;
      V = Vnew;

      // Store results at key nodes
      nodeHeads[pipe.nodeFrom][step] = H[0];
      nodeHeads[pipe.nodeTo][step] = H[N];
      pipeFlows[pipe.id][step] = V[Math.floor(N / 2)] * A * 1000; // m³/s → L/s
    }
  }

  // Post-process
  const maxPressures: Record<string, number> = {};
  const minPressures: Record<string, number> = {};
  let maxSurge = 0, minSurge = 0;
  let criticalNode = '', criticalTime = 0;

  nodes.forEach(n => {
    const heads = nodeHeads[n.id];
    const maxH = Math.max(...heads);
    const minH = Math.min(...heads);
    maxPressures[n.id] = maxH - n.elevation;
    minPressures[n.id] = minH - n.elevation;

    const surge = maxH - n.initialHead;
    if (surge > maxSurge) {
      maxSurge = surge;
      criticalNode = n.id;
      criticalTime = timeSteps[heads.indexOf(maxH)];
    }
    const negSurge = minH - n.initialHead;
    if (negSurge < minSurge) minSurge = negSurge;
  });

  if (minSurge < -10) {
    warnings.push(`⚠️ Subpressão de ${minSurge.toFixed(1)} m detectada — risco de cavitação e separação da coluna d'água.`);
  }
  if (maxSurge > 50) {
    warnings.push(`🚨 Sobrepressão de ${maxSurge.toFixed(1)} m — verificar classe de pressão da tubulação e instalar dispositivos de proteção.`);
  }

  // Check for negative pressures (vacuum)
  nodes.forEach(n => {
    if (minPressures[n.id] < 0) {
      warnings.push(`Pressão negativa no nó ${n.id}: ${minPressures[n.id].toFixed(1)} m.c.a. — risco de cavitação.`);
    }
  });

  return {
    timeSteps,
    nodeHeads,
    pipeFlows,
    maxPressures,
    minPressures,
    maxSurge: Math.round(maxSurge * 10) / 10,
    minSurge: Math.round(minSurge * 10) / 10,
    criticalNode,
    criticalTime: Math.round(criticalTime * 100) / 100,
    warnings,
    converged: true,
  };
}

// ── Protection Device Sizing ────────────────────────────────────────────────

export interface ProtectionRecommendation {
  device: string;
  description: string;
  sizing: string;
  priority: 'alta' | 'media' | 'baixa';
}

export function recomendarProtecao(
  maxSurge: number,
  minSurge: number,
  maxFlow_Ls: number,
  pipeLength: number
): ProtectionRecommendation[] {
  const recs: ProtectionRecommendation[] = [];
  const Q = maxFlow_Ls / 1000; // m³/s

  if (maxSurge > 30) {
    recs.push({
      device: 'Válvula de Alívio',
      description: 'Protege contra sobrepressões acima do limite da tubulação.',
      sizing: `Pressão de abertura: ${(maxSurge * 0.8).toFixed(0)} m.c.a. · Vazão: ${(Q * 0.3 * 1000).toFixed(1)} L/s`,
      priority: 'alta',
    });
  }

  if (minSurge < -5) {
    const vol = Q * 2; // 2 seconds of flow
    recs.push({
      device: 'Reservatório Hidropneumático (TAU)',
      description: 'Absorve variações de pressão e previne subpressão/cavitação.',
      sizing: `Volume: ${(vol * 1000).toFixed(0)} L · Pré-carga: ${Math.abs(minSurge * 0.6).toFixed(0)} m.c.a.`,
      priority: 'alta',
    });
  }

  if (minSurge < -2) {
    recs.push({
      device: 'Ventosa Tríplice Função',
      description: 'Admite ar em subpressão e expulsa ar acumulado.',
      sizing: `DN 50-100mm nos pontos altos do traçado`,
      priority: 'media',
    });
  }

  if (pipeLength > 500 && maxSurge > 15) {
    recs.push({
      device: 'Válvula de Retenção com Fechamento Lento',
      description: 'Previne inversão de fluxo após parada de bomba.',
      sizing: `DN compatível com a tubulação principal · Tempo de fechamento: ${Math.max(3, pipeLength / 300).toFixed(0)}s`,
      priority: 'media',
    });
  }

  if (maxSurge > 50) {
    recs.push({
      device: 'Chaminé de Equilíbrio',
      description: 'Para tubulações longas com grandes variações de pressão.',
      sizing: `Diâmetro: ${(Math.sqrt(Q * 4 / Math.PI) * 3 * 1000).toFixed(0)} mm · Altura: ${(maxSurge * 1.2).toFixed(0)} m`,
      priority: 'alta',
    });
  }

  if (recs.length === 0) {
    recs.push({
      device: 'Nenhuma proteção adicional necessária',
      description: 'Transientes dentro dos limites aceitáveis da tubulação.',
      sizing: 'Verificar periodicamente válvulas e ventosas existentes.',
      priority: 'baixa',
    });
  }

  return recs;
}

// ── Default Example ─────────────────────────────────────────────────────────

export const DEFAULT_TRANSIENT_PIPES: TransientPipe[] = [
  { id: 'TP1', length: 500, diameter: 300, waveSpeed: 1000, roughness: 0.02, nodeFrom: 'TR1', nodeTo: 'TV1', initialFlow: 50 },
];

export const DEFAULT_TRANSIENT_NODES: TransientNode[] = [
  { id: 'TR1', type: 'reservoir', elevation: 50, initialHead: 80 },
  { id: 'TV1', type: 'valve', elevation: 20, initialHead: 45, valveClosureTime: 2, valveClosureCurve: 'linear' },
];

export const DEFAULT_TRANSIENT_CONFIG: TransientConfig = {
  totalTime: 10,
  timeStep: 0.01,
  frictionModel: 'steady',
};
