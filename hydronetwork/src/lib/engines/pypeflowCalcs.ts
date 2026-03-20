// ============================================================================
// pypeflowCalcs.ts — Perda de carga (MODULE 13)
// Hazen-Williams, Darcy-Weisbach, singularidades, NPSH
// ============================================================================

const G = 9.81;
const NU = 1.004e-6; // viscosidade cinematica agua 20 C

/** Hazen-Williams: hf = 10.643 * Q^1.852 / (C^1.852 * D^4.87) * L */
export function hazenWilliams(Q_m3s: number, D_m: number, C: number, L_m: number): number {
  if (D_m <= 0 || Q_m3s <= 0) return 0;
  return 10.643 * Math.pow(Q_m3s, 1.852) / (Math.pow(C, 1.852) * Math.pow(D_m, 4.87)) * L_m;
}

/** Darcy-Weisbach: hf = f * (L/D) * (V²/2g) */
export function darcyWeisbach(V_ms: number, D_m: number, f: number, L_m: number): number {
  if (D_m <= 0) return 0;
  return f * (L_m / D_m) * (V_ms ** 2) / (2 * G);
}

/** Fator de atrito (Colebrook-White implicito via Swamee-Jain) */
export function fatorAtrito(Re: number, epsilon_m: number, D_m: number): number {
  if (Re < 2300) return 64 / Re; // laminar
  const ratio = epsilon_m / (3.7 * D_m);
  const term = 5.74 / Math.pow(Re, 0.9);
  const f = 0.25 / Math.pow(Math.log10(ratio + term), 2);
  return f;
}

/** Reynolds: Re = V * D / v */
export function reynolds(V_ms: number, D_m: number): number {
  return V_ms * D_m / NU;
}

/** Velocidade: V = Q / A = Q / (pi * D²/4) */
export function velocidade(Q_m3s: number, D_m: number): number {
  const A = Math.PI * (D_m / 2) ** 2;
  return A > 0 ? Q_m3s / A : 0;
}

/** Perda localizada: hl = K * V² / (2g) */
export function perdaLocalizada(K: number, V_ms: number): number {
  return K * (V_ms ** 2) / (2 * G);
}

/** Coeficientes K para singularidades comuns */
export const K_SINGULARIDADES: Record<string, number> = {
  'Cotovelo 90°': 1.5, 'Cotovelo 45°': 0.4,
  'Tê passagem direta': 0.6, 'Tê saída lateral': 1.3,
  'Válvula gaveta aberta': 0.2, 'Válvula borboleta aberta': 0.3,
  'Entrada normal': 0.5, 'Entrada borda': 1.0,
  'Saída livre': 1.0, 'Redução gradual': 0.1,
  'Ampliação gradual': 0.3, 'Curva 90° raio longo': 0.4,
};

/** NPSH disponivel */
export function npshDisponivel(
  altitudeM: number, hGeoM: number, hfM: number, tempC: number = 20
): number {
  const Patm = 101325 * Math.pow(1 - 2.25577e-5 * altitudeM, 5.25588);
  const Pvap = 611.2 * Math.exp(17.67 * tempC / (tempC + 243.5));
  const rhoG = 9810;
  return (Patm - Pvap) / rhoG + hGeoM - hfM;
}

// ── Hazen-Williams C values by material (NBR 12218: PVC = 140) ──
export const HW_COEFICIENTES: Record<string, number> = {
  'PVC': 140, 'PEAD': 140, 'Aço novo': 130, 'Aço velho': 90,
  'Ferro Fundido novo': 130, 'Ferro Fundido velho': 80,
  'Concreto': 120, 'Fibrocimento': 140,
};

// ── Pipe catalog ──
export type PipeCatalogEntry = { dn_mm: number; material: string; pressao: string; preco_m: number; di_mm?: number };
export const PIPE_CATALOG: PipeCatalogEntry[] = [
  { dn_mm: 50, material: 'PVC', pressao: 'PN10', preco_m: 12.5, di_mm: 44 },
  { dn_mm: 75, material: 'PVC', pressao: 'PN10', preco_m: 18.3, di_mm: 66 },
  { dn_mm: 100, material: 'PVC', pressao: 'PN10', preco_m: 24.8, di_mm: 88 },
  { dn_mm: 150, material: 'PVC', pressao: 'PN10', preco_m: 42.2, di_mm: 133 },
  { dn_mm: 200, material: 'PVC', pressao: 'PN10', preco_m: 58.9, di_mm: 177 },
  { dn_mm: 250, material: 'PVC', pressao: 'PN10', preco_m: 78.5, di_mm: 221 },
  { dn_mm: 300, material: 'PVC', pressao: 'PN10', preco_m: 102.3, di_mm: 266 },
  { dn_mm: 400, material: 'PEAD', pressao: 'PN16', preco_m: 185.0, di_mm: 355 },
  { dn_mm: 500, material: 'PEAD', pressao: 'PN16', preco_m: 285.0, di_mm: 443 },
];

// ── Result types for DimensionamentoTubulacao page ──

export interface PipeSizingAlternative {
  dn: number;
  velocity: number;
  headLoss: number;
  cost: number;
  status: string;
}

export interface PipeSizingResult {
  recommendedDN: number;
  internalDiameter: number;
  material: string;
  velocity: number;
  headLoss: number;
  totalHeadLoss: number;
  reynoldsNumber: number;
  frictionFactor: number;
  status: string;
  alternatives: PipeSizingAlternative[];
}

export interface PumpSelection {
  model: string;
  power: number;
  efficiency: number;
  npshAvailable: number;
  npshRequired: number;
  cavitationRisk: boolean;
  flow: number;
  head: number;
}

/** Dimensionar tubulacao — seleciona DN comercial com alternativas */
export function dimensionarTubulacao(
  Q_lps: number, comprimento: number, material: string = 'PVC',
  velMin: number = 0.6, velMax: number = 3.0, hfMax: number = 8,
): PipeSizingResult {
  const Q_m3s = Q_lps / 1000;
  const C = HW_COEFICIENTES[material] ?? 140;
  const pipes = PIPE_CATALOG.filter(p => p.material === material || !PIPE_CATALOG.some(pp => pp.material === material));

  const alternatives: PipeSizingAlternative[] = [];
  let bestDN = pipes[pipes.length - 1];

  for (const pipe of pipes) {
    const D_m = (pipe.di_mm ?? pipe.dn_mm * 0.88) / 1000;
    const V = velocidade(Q_m3s, D_m);
    const hf_km = hazenWilliams(Q_m3s, D_m, C, 1000);
    const hf_total = hazenWilliams(Q_m3s, D_m, C, comprimento);

    let status = 'adequado';
    if (V < velMin) status = 'vel_baixa';
    else if (V > velMax) status = 'vel_alta';
    else if (hf_km > hfMax) status = 'hf_alta';

    alternatives.push({
      dn: pipe.dn_mm,
      velocity: +(V ?? 0).toFixed(3),
      headLoss: +(hf_km ?? 0).toFixed(3),
      cost: pipe.preco_m,
      status,
    });

    if (status === 'adequado' && pipe.dn_mm < (bestDN?.dn_mm ?? Infinity)) {
      bestDN = pipe;
    }
  }

  // If no adequate, pick smallest with vel <= velMax
  if (!alternatives.some(a => a.status === 'adequado')) {
    const acceptable = alternatives.filter(a => a.velocity <= velMax);
    if (acceptable.length > 0) bestDN = pipes.find(p => p.dn_mm === acceptable[0].dn) ?? bestDN;
  }

  const D_m = (bestDN.di_mm ?? bestDN.dn_mm * 0.88) / 1000;
  const V = velocidade(Q_m3s, D_m);
  const hf_km = hazenWilliams(Q_m3s, D_m, C, 1000);
  const hf_total = hazenWilliams(Q_m3s, D_m, C, comprimento);
  const Re = reynolds(V, D_m);
  const f = fatorAtrito(Re, 0.0015e-3, D_m); // PVC rugosidade ~0.0015mm

  let status = 'adequado';
  if (V < velMin) status = 'vel_baixa';
  else if (V > velMax) status = 'vel_alta';
  else if (hf_km > hfMax) status = 'hf_alta';

  return {
    recommendedDN: bestDN.dn_mm,
    internalDiameter: bestDN.di_mm ?? Math.round(bestDN.dn_mm * 0.88),
    material: bestDN.material,
    velocity: +(V ?? 0).toFixed(3),
    headLoss: +(hf_km ?? 0).toFixed(3),
    totalHeadLoss: +(hf_total ?? 0).toFixed(3),
    reynoldsNumber: Math.round(Re),
    frictionFactor: +(f ?? 0).toFixed(6),
    status,
    alternatives,
  };
}

/** Selecionar bomba */
export function selecionarBomba(
  Q_lps: number, Hman: number, elevSuccao: number = 3, perdaSistema: number = 5,
): PumpSelection {
  const Q_m3s = Q_lps / 1000;
  const rendimento = 0.65;
  const P_W = (9810 * Q_m3s * Hman) / rendimento;
  const P_kW = P_W / 1000;
  const npshAvail = npshDisponivel(10, elevSuccao, perdaSistema);
  const npshReq = 2 + Q_lps * 0.05;

  // Model selection based on power range
  let model = 'Bomba Centrifuga Padrao';
  if (P_kW < 1) model = 'BC-0.5 (1/2 CV)';
  else if (P_kW < 3) model = 'BC-2 (2 CV)';
  else if (P_kW < 7.5) model = 'BC-5 (5 CV)';
  else if (P_kW < 15) model = 'BC-10 (10 CV)';
  else if (P_kW < 40) model = 'BC-25 (25 CV)';
  else model = `BC-${Math.ceil(P_kW / 0.7355)} (${Math.ceil(P_kW / 0.7355)} CV)`;

  return {
    model,
    power: +(P_kW ?? 0).toFixed(2),
    efficiency: Math.round(rendimento * 100),
    npshAvailable: +(npshAvail ?? 0).toFixed(2),
    npshRequired: +(npshReq ?? 0).toFixed(2),
    cavitationRisk: npshAvail < npshReq,
    flow: Q_lps,
    head: Hman,
  };
}

/** Perda localizada com detalhamento */
export function calcularPerdaLocalizada(
  V: number,
  fittings: { type: string; quantity: number }[],
): { headLoss: number; totalK: number; details: { type: string; k: number; loss: number }[] } {
  let totalK = 0;
  const details = fittings.map(f => {
    const k = (K_SINGULARIDADES[f.type] ?? 0) * f.quantity;
    const loss = perdaLocalizada(k, V);
    totalK += k;
    return { type: `${f.type} (x${f.quantity})`, k, loss };
  });
  return { headLoss: +(perdaLocalizada(totalK, V) ?? 0).toFixed(4), totalK: +(totalK ?? 0).toFixed(2), details };
}

// ── Compat aliases ──
export function calcularPerdaDistribuida(Q: number, D: number, C: number, L: number) { return hazenWilliams(Q, D, C, L); }
export function calcularVelocidade(Q: number, D: number) { return velocidade(Q, D); }
export function calcularReynolds(V: number, D: number) { return reynolds(V, D); }
export const FITTING_K_VALUES = K_SINGULARIDADES;
