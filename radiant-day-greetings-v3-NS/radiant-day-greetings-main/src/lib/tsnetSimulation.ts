// ============================================================================
// TSNet - Transient Simulation of pipe Networks
// Method of Characteristics (MOC) para golpe de aríete e transientes
// Referência: github.com/OpenWaterAnalytics/tsnet
// ABNT NBR 5626 / ABNT NBR 12218
// ============================================================================

export type TransientEvent =
  | 'valve_closure'
  | 'pump_failure'
  | 'demand_surge'
  | 'pipe_burst'
  | 'pump_startup';

export interface PipeSegment {
  id: string;
  length: number;       // m
  diameter: number;     // m
  wavespeed: number;    // m/s (celeridade - tipicamente 900-1200 m/s para PVC, 1000-1300 para ferro)
  roughness: number;    // m (Darcy-Weisbach) ou coef. C (HW)
  flow0: number;        // m³/s (condição inicial)
  head0From: number;    // m (carga inicial no nó de saída)
  head0To: number;      // m (carga inicial no nó de chegada)
}

export interface TransientEventConfig {
  type: TransientEvent;
  pipeId: string;
  startTime: number;    // s
  duration?: number;    // s (para fechamento gradual de válvula)
  /** 0 = fechamento/falha completa, 1 = sem alteração */
  severity: number;
}

export interface MOCNode {
  id: string;
  headHistory: number[];  // m (ao longo do tempo)
  flowHistory: number[];  // m³/s
  pressure: number;       // m.c.a. atual
  maxHead: number;
  minHead: number;
}

export interface TransientResult {
  timeSteps: number[];          // s
  nodes: MOCNode[];
  pipes: {
    id: string;
    maxPressureRise: number;    // m (sobre operação normal)
    maxVelocity: number;        // m/s
    criticalTimeStep: number;   // s (quando ocorreu o pico)
    warnings: string[];
  }[];
  summary: {
    maxHeadRise: number;        // m
    criticalNode: string;
    waterhammer: boolean;
    joukowskiPressure: number;  // m (estimativa Joukowski)
    recommendations: string[];
  };
  converged: boolean;
}

// ── Celeridade de onda (wavespeed) ──────────────────────────────────────────
export const WAVESPEED_BY_MATERIAL: Record<string, number> = {
  'PVC': 360,
  'PEAD': 330,
  'Ferro Fundido': 1250,
  'Aço': 1200,
  'Concreto Armado': 1000,
  'Fibrocimento': 900,
  'Ferro Galvanizado': 1100,
};

// ── Joukowski (golpe de aríete instantâneo) ──────────────────────────────────
export function calcJoukowski(
  wavespeed: number,
  velocity0: number,
  deltaV: number = velocity0
): number {
  const g = 9.81;
  return (wavespeed * Math.abs(deltaV)) / g;
}

// ── Número de Courant (estabilidade MOC) ─────────────────────────────────────
export function calcCourant(wavespeed: number, dx: number, dt: number): number {
  return (wavespeed * dt) / dx;
}

// ── Cálculo do passo de tempo ideal para MOC ─────────────────────────────────
export function calcOptimalDt(segments: PipeSegment[]): number {
  const dts = segments.map(seg => {
    const dx = seg.length / 10; // 10 divisões por trecho
    return dx / seg.wavespeed;
  });
  return Math.min(...dts);
}

// ── Fator de atrito (Darcy-Weisbach) ────────────────────────────────────────
function frictionFactor(diameter: number, roughness: number, flow: number): number {
  const area = Math.PI * (diameter / 2) ** 2;
  const velocity = Math.abs(flow) / area;
  if (velocity < 1e-10) return 0;
  const Re = (velocity * diameter) / 1e-6; // nu ≈ 1e-6 m²/s
  if (Re < 2300) return 64 / Re;
  // Colebrook-White simplificado (Swamee-Jain)
  const rr = roughness / diameter;
  const f = 0.25 / Math.pow(Math.log10(rr / 3.7 + 5.74 / Math.pow(Re, 0.9)), 2);
  return f;
}

// ── Coeficiente de resistência de tubulação ──────────────────────────────────
function calcR(seg: PipeSegment, dx: number): number {
  const area = Math.PI * (seg.diameter / 2) ** 2;
  const f = frictionFactor(seg.diameter, seg.roughness, seg.flow0);
  return (f * dx) / (2 * 9.81 * seg.diameter * area * area);
}

// ── Simulação MOC simplificada (Method of Characteristics) ──────────────────
export function simularTransiente(
  segments: PipeSegment[],
  events: TransientEventConfig[],
  totalTime: number = 30,       // s
  numSections: number = 10
): TransientResult {
  const g = 9.81;
  const dt = calcOptimalDt(segments);
  const timeSteps: number[] = [];

  // Inicializar estados
  interface PipeState {
    seg: PipeSegment;
    dx: number;
    a: number;  // wavespeed
    R: number;
    heads: number[][];   // [section][time]
    flows: number[][];
  }

  const pipeStates: PipeState[] = segments.map(seg => {
    const dx = seg.length / numSections;
    const area = Math.PI * (seg.diameter / 2) ** 2;
    const heads: number[][] = Array.from({ length: numSections + 1 }, () => []);
    const flows: number[][] = Array.from({ length: numSections + 1 }, () => []);

    // Estado inicial uniforme
    for (let i = 0; i <= numSections; i++) {
      const frac = i / numSections;
      heads[i].push(seg.head0From + (seg.head0To - seg.head0From) * frac);
      flows[i].push(seg.flow0);
    }

    return {
      seg, dx,
      a: seg.wavespeed,
      R: calcR(seg, dx),
      heads,
      flows,
    };
  });

  const nSteps = Math.ceil(totalTime / dt);
  let t = 0;

  for (let step = 0; step < nSteps; step++) {
    t += dt;
    timeSteps.push(t);

    pipeStates.forEach(ps => {
      const n = numSections;
      const { a, R, dx } = ps;
      const newH: number[] = new Array(n + 1);
      const newQ: number[] = new Array(n + 1);

      // Interior nodes (MOC)
      for (let i = 1; i < n; i++) {
        const lastStep = ps.heads[i].length - 1;
        // Positive characteristic: from i-1
        const Cp = ps.heads[i-1][lastStep] + (a/g) * ps.flows[i-1][lastStep];
        const Bp = (a/g) + R * Math.abs(ps.flows[i-1][lastStep]);
        // Negative characteristic: from i+1
        const Cm = ps.heads[i+1][lastStep] - (a/g) * ps.flows[i+1][lastStep];
        const Bm = (a/g) + R * Math.abs(ps.flows[i+1][lastStep]);

        newQ[i] = (Cp - Cm) / (Bp + Bm);
        newH[i] = Cp - Bp * newQ[i];
      }

      // Boundary conditions
      // Upstream (i=0): reservoir or upstream head
      const lastStep = ps.heads[0].length - 1;
      const Cm0 = ps.heads[1][lastStep] - (a/g) * ps.flows[1][lastStep];
      const Bm0 = (a/g) + R * Math.abs(ps.flows[1][lastStep]);
      newH[0] = ps.heads[0][0]; // fixed head reservoir

      // Check for events affecting this boundary
      const activeEvents = events.filter(e => e.pipeId === ps.seg.id && t >= e.startTime);
      let closureFactor = 1.0;
      activeEvents.forEach(ev => {
        if (ev.type === 'valve_closure' || ev.type === 'pump_failure') {
          const elapsed = t - ev.startTime;
          const duration = ev.duration || 2.0;
          const progress = Math.min(elapsed / duration, 1.0);
          closureFactor = Math.max(0, 1 - progress * (1 - ev.severity));
        }
      });
      newQ[0] = (newH[0] - Cm0) / Bm0;
      newQ[0] *= closureFactor;

      // Downstream (i=n): valve or free end
      const lastStepN = ps.heads[n].length - 1;
      const Cpn = ps.heads[n-1][lastStepN] + (a/g) * ps.flows[n-1][lastStepN];
      const Bpn = (a/g) + R * Math.abs(ps.flows[n-1][lastStepN]);
      newQ[n] = newQ[n-1] * closureFactor; // downstream valve follows event
      newH[n] = Cpn - Bpn * newQ[n];

      // Store new time step
      for (let i = 0; i <= n; i++) {
        if (!isNaN(newH[i])) ps.heads[i].push(newH[i]);
        else ps.heads[i].push(ps.heads[i][lastStep]);
        if (!isNaN(newQ[i])) ps.flows[i].push(newQ[i]);
        else ps.flows[i].push(ps.flows[i][lastStep]);
      }
    });
  }

  // Compile results
  const nodeResults: MOCNode[] = [];
  const pipeResults: TransientResult['pipes'] = [];

  pipeStates.forEach(ps => {
    const seg = ps.seg;
    const headTimeSeries = ps.heads[0];
    const maxH = Math.max(...headTimeSeries);
    const minH = Math.min(...headTimeSeries);
    const h0 = seg.head0From;
    const maxRise = maxH - h0;

    const warnings: string[] = [];
    if (maxRise > 50) warnings.push(`Golpe de aríete severo: +${maxRise.toFixed(1)} m`);
    if (minH < 0) warnings.push(`Coluna de vapor (cavitação) detectada: ${minH.toFixed(1)} m`);

    const area = Math.PI * (seg.diameter / 2) ** 2;
    const maxVel = Math.max(...ps.flows[0].map(q => Math.abs(q) / area));
    const critStep = headTimeSeries.indexOf(maxH);

    pipeResults.push({
      id: seg.id,
      maxPressureRise: maxRise,
      maxVelocity: maxVel,
      criticalTimeStep: timeSteps[critStep] || 0,
      warnings,
    });

    nodeResults.push({
      id: `${seg.id}-from`,
      headHistory: ps.heads[0],
      flowHistory: ps.flows[0],
      pressure: ps.heads[0][ps.heads[0].length - 1] - seg.head0From,
      maxHead: maxH,
      minHead: minH,
    });
  });

  // Summary
  const maxRises = pipeResults.map(p => p.maxPressureRise);
  const globalMaxRise = Math.max(...maxRises);
  const criticalPipe = pipeResults[maxRises.indexOf(globalMaxRise)];

  // Joukowski estimate for first event
  const joukowskiPressure = segments.length > 0
    ? calcJoukowski(
        segments[0].wavespeed,
        segments[0].flow0 / (Math.PI * (segments[0].diameter / 2) ** 2)
      )
    : 0;

  const recommendations: string[] = [];
  if (globalMaxRise > 30) recommendations.push('Instalar válvulas de alívio de pressão (VAP)');
  if (globalMaxRise > 60) recommendations.push('Instalar câmaras de ar comprimido ou surge tanks');
  if (joukowskiPressure > 50) recommendations.push('Aumentar tempo de fechamento de válvulas (> 10s)');
  recommendations.push('Verificar ancoragem da tubulação nos pontos de mudança de direção');

  return {
    timeSteps,
    nodes: nodeResults,
    pipes: pipeResults,
    summary: {
      maxHeadRise: globalMaxRise,
      criticalNode: criticalPipe?.id || '',
      waterhammer: globalMaxRise > 20,
      joukowskiPressure,
      recommendations,
    },
    converged: true,
  };
}

// ── Análise de período crítico de fechamento de válvula ──────────────────────
export function calcCriticalClosureTime(
  pipeLength: number,
  wavespeed: number
): number {
  // Tc = 2L/a — período de fase (tempo de reflexão da onda)
  return (2 * pipeLength) / wavespeed;
}

// ── Exemplo de rede para demo ────────────────────────────────────────────────
export const DEMO_TRANSIENT_NETWORK: PipeSegment[] = [
  {
    id: 'T-1',
    length: 500,
    diameter: 0.3,
    wavespeed: WAVESPEED_BY_MATERIAL['PVC'],
    roughness: 0.0015e-3,
    flow0: 0.08,
    head0From: 80,
    head0To: 72,
  },
  {
    id: 'T-2',
    length: 300,
    diameter: 0.2,
    wavespeed: WAVESPEED_BY_MATERIAL['Ferro Fundido'],
    roughness: 0.26e-3,
    flow0: 0.05,
    head0From: 72,
    head0To: 65,
  },
];

export const DEMO_EVENTS: TransientEventConfig[] = [
  {
    type: 'valve_closure',
    pipeId: 'T-1',
    startTime: 2,
    duration: 1.5,
    severity: 0,
  },
];
