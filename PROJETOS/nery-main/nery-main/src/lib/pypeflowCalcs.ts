// ============================================================================
// pypeflow — Pipe Flow Analysis & Network Design
// Extended QEsg/QWater calculations
// References: pypeflow, QWater, QEsg plugins
// ============================================================================

import type { HydraulicParams, HydraulicResult } from './hydraulicCalcs';
export type { HydraulicParams, HydraulicResult };

// ── Types ────────────────────────────────────────────────────────────────────

export interface PipeSpec {
  material: string;
  dn: number;          // mm (nominal diameter)
  di: number;          // mm (internal diameter)
  de: number;          // mm (external diameter)
  pn: number;          // bar (pressure class)
  manning: number;
  hwCoeff: number;     // Hazen-Williams C
  roughness: number;   // mm (Darcy-Weisbach)
  pricePerMeter: number; // R$/m
  weight: number;      // kg/m
}

export interface PipeSizingResult {
  recommendedDN: number;
  internalDiameter: number;
  velocity: number;        // m/s
  headLoss: number;        // m/km
  totalHeadLoss: number;   // m
  reynoldsNumber: number;
  frictionFactor: number;
  material: string;
  status: 'adequado' | 'vel_baixa' | 'vel_alta' | 'hf_alta';
  alternatives: PipeSizingAlternative[];
}

export interface PipeSizingAlternative {
  dn: number;
  velocity: number;
  headLoss: number;
  cost: number;         // R$/m
  status: string;
}

export interface NetworkBalance {
  nodeId: string;
  inflow: number;      // L/s
  outflow: number;     // L/s
  demand: number;      // L/s
  balance: number;     // L/s (should be ~0)
  status: 'ok' | 'desbalanceado';
}

export interface PumpCurvePoint {
  flow: number;        // L/s
  head: number;        // m
  efficiency: number;  // %
  power: number;       // kW
}

export interface PumpSelection {
  model: string;
  flow: number;
  head: number;
  efficiency: number;
  power: number;         // kW
  npshRequired: number;  // m
  npshAvailable: number; // m
  cavitationRisk: boolean;
  operatingPoint: PumpCurvePoint;
  systemCurve: PumpCurvePoint[];
}

// ── Pipe Catalog ────────────────────────────────────────────────────────────

export const PIPE_CATALOG: PipeSpec[] = [
  // PVC
  { material: 'PVC', dn: 75, di: 71.6, de: 75, pn: 10, manning: 0.010, hwCoeff: 140, roughness: 0.0015, pricePerMeter: 18.50, weight: 0.62 },
  { material: 'PVC', dn: 100, di: 97.8, de: 100, pn: 10, manning: 0.010, hwCoeff: 140, roughness: 0.0015, pricePerMeter: 28.00, weight: 1.10 },
  { material: 'PVC', dn: 150, di: 144.0, de: 150, pn: 10, manning: 0.010, hwCoeff: 140, roughness: 0.0015, pricePerMeter: 45.00, weight: 2.30 },
  { material: 'PVC', dn: 200, di: 190.2, de: 200, pn: 10, manning: 0.010, hwCoeff: 140, roughness: 0.0015, pricePerMeter: 72.00, weight: 4.10 },
  { material: 'PVC', dn: 250, di: 237.6, de: 250, pn: 10, manning: 0.010, hwCoeff: 140, roughness: 0.0015, pricePerMeter: 105.00, weight: 6.30 },
  { material: 'PVC', dn: 300, di: 284.0, de: 300, pn: 10, manning: 0.010, hwCoeff: 140, roughness: 0.0015, pricePerMeter: 148.00, weight: 9.20 },
  { material: 'PVC', dn: 400, di: 378.4, de: 400, pn: 10, manning: 0.010, hwCoeff: 140, roughness: 0.0015, pricePerMeter: 245.00, weight: 16.0 },
  // PEAD
  { material: 'PEAD', dn: 110, di: 90.0, de: 110, pn: 10, manning: 0.009, hwCoeff: 150, roughness: 0.001, pricePerMeter: 35.00, weight: 2.50 },
  { material: 'PEAD', dn: 160, di: 131.0, de: 160, pn: 10, manning: 0.009, hwCoeff: 150, roughness: 0.001, pricePerMeter: 58.00, weight: 5.30 },
  { material: 'PEAD', dn: 200, di: 163.6, de: 200, pn: 10, manning: 0.009, hwCoeff: 150, roughness: 0.001, pricePerMeter: 88.00, weight: 8.30 },
  { material: 'PEAD', dn: 315, di: 258.0, de: 315, pn: 10, manning: 0.009, hwCoeff: 150, roughness: 0.001, pricePerMeter: 195.00, weight: 20.5 },
  // Ferro Fundido
  { material: 'FoFo', dn: 100, di: 100, de: 118, pn: 25, manning: 0.012, hwCoeff: 130, roughness: 0.25, pricePerMeter: 120.00, weight: 11.0 },
  { material: 'FoFo', dn: 150, di: 150, de: 170, pn: 25, manning: 0.012, hwCoeff: 130, roughness: 0.25, pricePerMeter: 185.00, weight: 17.5 },
  { material: 'FoFo', dn: 200, di: 200, de: 222, pn: 25, manning: 0.012, hwCoeff: 130, roughness: 0.25, pricePerMeter: 265.00, weight: 25.0 },
  { material: 'FoFo', dn: 300, di: 300, de: 326, pn: 25, manning: 0.012, hwCoeff: 130, roughness: 0.25, pricePerMeter: 420.00, weight: 42.0 },
  { material: 'FoFo', dn: 400, di: 400, de: 429, pn: 25, manning: 0.012, hwCoeff: 130, roughness: 0.25, pricePerMeter: 620.00, weight: 65.0 },
  { material: 'FoFo', dn: 500, di: 500, de: 532, pn: 25, manning: 0.012, hwCoeff: 130, roughness: 0.25, pricePerMeter: 850.00, weight: 92.0 },
  // Concreto
  { material: 'Concreto', dn: 300, di: 300, de: 380, pn: 6, manning: 0.013, hwCoeff: 120, roughness: 0.5, pricePerMeter: 95.00, weight: 85.0 },
  { material: 'Concreto', dn: 400, di: 400, de: 490, pn: 6, manning: 0.013, hwCoeff: 120, roughness: 0.5, pricePerMeter: 135.00, weight: 140.0 },
  { material: 'Concreto', dn: 500, di: 500, de: 600, pn: 6, manning: 0.013, hwCoeff: 120, roughness: 0.5, pricePerMeter: 185.00, weight: 210.0 },
  { material: 'Concreto', dn: 600, di: 600, de: 710, pn: 6, manning: 0.013, hwCoeff: 120, roughness: 0.5, pricePerMeter: 250.00, weight: 290.0 },
  { material: 'Concreto', dn: 800, di: 800, de: 930, pn: 6, manning: 0.013, hwCoeff: 120, roughness: 0.5, pricePerMeter: 380.00, weight: 490.0 },
  { material: 'Concreto', dn: 1000, di: 1000, de: 1150, pn: 6, manning: 0.013, hwCoeff: 120, roughness: 0.5, pricePerMeter: 550.00, weight: 750.0 },
];

// ── Pipe Sizing ─────────────────────────────────────────────────────────────

const VISCOSITY = 1.01e-6; // m²/s (water 20°C)

export function dimensionarTubulacao(
  vazao_Ls: number,
  comprimento: number,
  material: string = 'PVC',
  velMin: number = 0.6,
  velMax: number = 3.0,
  hfMaxPorKm: number = 8 // m/km
): PipeSizingResult {
  const Q = vazao_Ls / 1000; // m³/s
  const candidates = PIPE_CATALOG.filter(p => p.material === material);

  const alternatives: PipeSizingAlternative[] = [];
  let best: PipeSpec | null = null;
  let bestVel = 0, bestHf = 0, bestRe = 0, bestF = 0;

  for (const pipe of candidates) {
    const D = pipe.di / 1000; // m
    const A = Math.PI * D * D / 4;
    const v = A > 0 ? Q / A : 0;
    const Re = v * D / VISCOSITY;

    // Colebrook-White
    let f = 0.02;
    const eps = pipe.roughness / 1000;
    for (let i = 0; i < 20; i++) {
      const fnew = 1 / Math.pow(-2 * Math.log10(eps / D / 3.7 + 2.51 / (Re * Math.sqrt(f))), 2);
      if (Math.abs(fnew - f) < 1e-8) break;
      f = fnew;
    }
    if (Re < 2300) f = 64 / Math.max(Re, 1);

    const hf = f * (comprimento / D) * v * v / (2 * 9.81); // m
    const hfPerKm = (hf / comprimento) * 1000;

    let status = 'adequado';
    if (v < velMin) status = 'vel_baixa';
    else if (v > velMax) status = 'vel_alta';
    if (hfPerKm > hfMaxPorKm) status = 'hf_alta';

    alternatives.push({
      dn: pipe.dn,
      velocity: Math.round(v * 1000) / 1000,
      headLoss: Math.round(hfPerKm * 100) / 100,
      cost: pipe.pricePerMeter,
      status,
    });

    if (v >= velMin && v <= velMax && hfPerKm <= hfMaxPorKm) {
      if (!best || pipe.pricePerMeter < best.pricePerMeter) {
        best = pipe;
        bestVel = v;
        bestHf = hf;
        bestRe = Re;
        bestF = f;
      }
    }
  }

  // If no ideal match, pick smallest that handles velocity
  if (!best && candidates.length > 0) {
    const sorted = candidates.sort((a, b) => a.dn - b.dn);
    for (const pipe of sorted) {
      const D = pipe.di / 1000;
      const A = Math.PI * D * D / 4;
      const v = A > 0 ? Q / A : 0;
      if (v <= velMax) {
        best = pipe;
        bestVel = v;
        const Re = v * D / VISCOSITY;
        bestRe = Re;
        let f = 0.02;
        for (let i = 0; i < 20; i++) {
          f = 1 / Math.pow(-2 * Math.log10(pipe.roughness / 1000 / D / 3.7 + 2.51 / (Re * Math.sqrt(f))), 2);
        }
        bestF = f;
        bestHf = f * (comprimento / D) * v * v / (2 * 9.81);
        break;
      }
    }
  }

  const pipe = best ?? candidates[0];
  const hfPerKm = (bestHf / comprimento) * 1000;

  let status: PipeSizingResult['status'] = 'adequado';
  if (bestVel < velMin) status = 'vel_baixa';
  else if (bestVel > velMax) status = 'vel_alta';
  if (hfPerKm > hfMaxPorKm) status = 'hf_alta';

  return {
    recommendedDN: pipe?.dn ?? 100,
    internalDiameter: pipe?.di ?? 100,
    velocity: Math.round(bestVel * 1000) / 1000,
    headLoss: Math.round(hfPerKm * 100) / 100,
    totalHeadLoss: Math.round(bestHf * 100) / 100,
    reynoldsNumber: Math.round(bestRe),
    frictionFactor: Math.round(bestF * 10000) / 10000,
    material: pipe?.material ?? material,
    status,
    alternatives: alternatives.sort((a, b) => a.dn - b.dn),
  };
}

// ── Pump Selection ──────────────────────────────────────────────────────────

export function selecionarBomba(
  vazao_Ls: number,
  alturaManometrica: number,   // m
  elevacaoSuccao: number,      // m (elevation difference)
  perdaSistema: number = 0     // m (system head losses at design flow)
): PumpSelection {
  const Q = vazao_Ls;
  const Hm = alturaManometrica + perdaSistema;

  // Typical pump curve (quadratic: H = H0 - k*Q²)
  const H0 = Hm * 1.3; // shutoff head
  const k = (H0 - Hm) / (Q * Q);

  // Generate pump curve
  const pumpCurve: PumpCurvePoint[] = [];
  for (let q = 0; q <= Q * 1.5; q += Q * 0.1) {
    const h = H0 - k * q * q;
    const eff = Math.max(10, 85 - Math.pow((q - Q) / Q * 100, 2) * 0.01); // bell curve
    const power = (9.81 * q / 1000 * h) / (eff / 100) || 0;
    pumpCurve.push({
      flow: Math.round(q * 100) / 100,
      head: Math.round(Math.max(0, h) * 100) / 100,
      efficiency: Math.round(eff * 10) / 10,
      power: Math.round(power * 100) / 100,
    });
  }

  // System curve: Hs = Hstatic + k_sys * Q²
  const k_sys = perdaSistema / (Q * Q || 1);
  const systemCurve: PumpCurvePoint[] = [];
  for (let q = 0; q <= Q * 1.5; q += Q * 0.1) {
    const h = alturaManometrica + k_sys * q * q;
    systemCurve.push({ flow: Math.round(q * 100) / 100, head: Math.round(h * 100) / 100, efficiency: 0, power: 0 });
  }

  // Operating point (intersection)
  const operatingEff = 75; // % typical BEP
  const operatingPower = (9.81 * Q / 1000 * Hm) / (operatingEff / 100);

  // NPSH calculation
  const patm = 10.33; // m.c.a. (atmospheric pressure at sea level)
  const pvapor = 0.24; // m.c.a. at 20°C
  const npshAvailable = patm - elevacaoSuccao - pvapor - perdaSistema * 0.1;
  const npshRequired = 3 + Q * 0.02; // simplified

  return {
    model: `KSB Meganorm ${Math.ceil(Q / 10) * 10}-${Math.ceil(Hm / 5) * 5}`,
    flow: Q,
    head: Hm,
    efficiency: operatingEff,
    power: Math.round(operatingPower * 100) / 100,
    npshRequired: Math.round(npshRequired * 10) / 10,
    npshAvailable: Math.round(npshAvailable * 10) / 10,
    cavitationRisk: npshAvailable < npshRequired,
    operatingPoint: {
      flow: Q,
      head: Hm,
      efficiency: operatingEff,
      power: Math.round(operatingPower * 100) / 100,
    },
    systemCurve,
  };
}

// ── Network Balance Check ───────────────────────────────────────────────────

export function verificarBalancoRede(
  nodes: { id: string; demand: number }[],
  pipes: { nodeFrom: string; nodeTo: string; flow: number }[]
): NetworkBalance[] {
  return nodes.map(node => {
    const inflow = pipes
      .filter(p => p.nodeTo === node.id)
      .reduce((s, p) => s + Math.abs(p.flow), 0);
    const outflow = pipes
      .filter(p => p.nodeFrom === node.id)
      .reduce((s, p) => s + Math.abs(p.flow), 0);

    const balance = inflow - outflow - node.demand;

    return {
      nodeId: node.id,
      inflow: Math.round(inflow * 100) / 100,
      outflow: Math.round(outflow * 100) / 100,
      demand: node.demand,
      balance: Math.round(balance * 100) / 100,
      status: Math.abs(balance) < 0.01 ? 'ok' as const : 'desbalanceado' as const,
    };
  });
}

// ── Loss Coefficient (K) for Fittings ───────────────────────────────────────

export const FITTING_K_VALUES: Record<string, number> = {
  'Cotovelo 90°': 0.9,
  'Cotovelo 45°': 0.4,
  'Curva 90° raio longo': 0.6,
  'Curva 45°': 0.2,
  'Tê passagem direta': 0.5,
  'Tê derivação': 1.3,
  'Tê bilateral': 1.8,
  'Válvula gaveta aberta': 0.2,
  'Válvula gaveta 50%': 5.6,
  'Válvula borboleta aberta': 0.3,
  'Válvula retenção': 2.5,
  'Válvula globo aberta': 10.0,
  'Entrada normal': 0.5,
  'Entrada de borda': 1.0,
  'Saída de tubulação': 1.0,
  'Redução gradual': 0.15,
  'Ampliação gradual': 0.30,
  'Medidor Woltmann': 1.0,
  'Crivo': 0.75,
};

export function calcularPerdaLocalizada(
  velocity: number,       // m/s
  fittings: { type: string; quantity: number }[]
): { totalK: number; headLoss: number; details: { type: string; k: number; loss: number }[] } {
  const details = fittings.map(f => {
    const k = (FITTING_K_VALUES[f.type] ?? 0.5) * f.quantity;
    return { type: f.type, k, loss: k * velocity * velocity / (2 * 9.81) };
  });

  const totalK = details.reduce((s, d) => s + d.k, 0);
  const headLoss = totalK * velocity * velocity / (2 * 9.81);

  return {
    totalK: Math.round(totalK * 100) / 100,
    headLoss: Math.round(headLoss * 1000) / 1000,
    details,
  };
}
