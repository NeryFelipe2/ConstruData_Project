// ============================================================================
// pypeflowCalcs.ts — Perda de carga (MODULE 13)
// Hazen-Williams, Darcy-Weisbach, singularidades, NPSH
// ============================================================================

const G = 9.81;
const NU = 1.004e-6; // viscosidade cinemática água 20°C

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

/** Fator de atrito (Colebrook-White implícito via Swamee-Jain) */
export function fatorAtrito(Re: number, epsilon_m: number, D_m: number): number {
  if (Re < 2300) return 64 / Re; // laminar
  const ratio = epsilon_m / (3.7 * D_m);
  const term = 5.74 / Math.pow(Re, 0.9);
  const f = 0.25 / Math.pow(Math.log10(ratio + term), 2);
  return f;
}

/** Reynolds: Re = V * D / ν */
export function reynolds(V_ms: number, D_m: number): number {
  return V_ms * D_m / NU;
}

/** Velocidade: V = Q / A = Q / (π * D²/4) */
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

/** NPSH disponível: NPSHd = Patm/(ρg) + Hgeo - hf - Pvap/(ρg) */
export function npshDisponivel(
  altitudeM: number, // altitude do local
  hGeoM: number,     // altura geométrica de sucção (positiva = acima)
  hfM: number,       // perda de carga total na sucção
  tempC: number = 20 // temperatura da água
): number {
  // Pressão atmosférica por altitude (simplificada)
  const Patm = 101325 * Math.pow(1 - 2.25577e-5 * altitudeM, 5.25588);
  // Pressão de vapor da água (Antoine simplificado)
  const Pvap = 611.2 * Math.exp(17.67 * tempC / (tempC + 243.5));
  const rhoG = 9810;
  return (Patm - Pvap) / rhoG + hGeoM - hfM;
}

/** Hazen-Williams C values by material */
export const HW_COEFICIENTES: Record<string, number> = {
  'PVC': 150, 'PEAD': 150, 'Aço novo': 130, 'Aço velho': 90,
  'Ferro Fundido novo': 130, 'Ferro Fundido velho': 80,
  'Concreto': 120, 'Fibrocimento': 140,
};
