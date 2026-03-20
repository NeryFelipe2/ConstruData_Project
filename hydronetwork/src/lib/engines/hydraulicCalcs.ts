// ============================================================================
// hydraulicCalcs.ts — Motor Hidráulico Manning (MODULE 07)
// Ported from nery/src/lib/hydraulicCalcs.ts
//
// ABNT NBR 9649, NBR 12207, SABESP NTS
// Manning: Q = (1/n) * A * Rh^(2/3) * I^(1/2)
// Tensão Trativa: σ = γ * Rh * I
// ============================================================================

import type { HydraulicResult } from './engineeringTypes';
import { MANNING_TABLE } from './engineeringConfig';

export interface HydraulicParams {
  diametro: number;       // metros
  declividade: number;    // m/m
  manning: number;        // coeficiente
  vazao: number;          // m³/s
}

const GRAVITY = 9.81;
const GAMMA_AGUA = 9810;           // N/m³
const TENSAO_TRATIVA_MIN = 1.0;    // Pa (NBR 9649)
const VELOCIDADE_MAX = 5.0;        // m/s
const YD_MAX = 0.75;               // 75% enchimento

// ── Geometria seção circular parcial ────────────────────────────────────────

function areaCircularParcial(D: number, YD: number): number {
  if (YD <= 0) return 0;
  if (YD >= 1) return Math.PI * (D / 2) ** 2;
  const theta = 2 * Math.acos(1 - 2 * YD);
  return (D * D / 4) * (theta - Math.sin(theta)) / 2;
}

function perimetroCircularParcial(D: number, YD: number): number {
  if (YD <= 0) return 0;
  if (YD >= 1) return Math.PI * D;
  const theta = 2 * Math.acos(1 - 2 * YD);
  return D * theta / 2;
}

/** Encontra Y/D para uma dada vazão usando bisseção */
function encontrarYD(D: number, n: number, I: number, Q: number): number {
  if (Q <= 0 || I <= 0 || D <= 0) return 0;
  let lo = 0.001, hi = 0.999;

  for (let iter = 0; iter < 100; iter++) {
    const mid = (lo + hi) / 2;
    const A = areaCircularParcial(D, mid);
    const P = perimetroCircularParcial(D, mid);
    if (P === 0) { lo = mid; continue; }
    const Rh = A / P;
    const Qcalc = (1 / n) * A * Math.pow(Rh, 2 / 3) * Math.pow(I, 0.5);
    if (Qcalc < Q) lo = mid; else hi = mid;
    if (Math.abs(hi - lo) < 0.0001) break;
  }
  return (lo + hi) / 2;
}

// ── Cálculo hidráulico principal ────────────────────────────────────────────

export function calcularHidraulica(params: HydraulicParams): HydraulicResult {
  const { diametro: D, declividade: I, manning: n, vazao: Q } = params;
  const alertas: string[] = [];

  // Seção plena
  const areaPlena = Math.PI * (D / 2) ** 2;
  const perimetroPleno = Math.PI * D;
  const raioHidPleno = D / 4;
  const vazaoPlena = (1 / n) * areaPlena * Math.pow(raioHidPleno, 2 / 3) * Math.pow(Math.abs(I), 0.5);
  const velocidadePlena = areaPlena > 0 ? vazaoPlena / areaPlena : 0;

  // Y/D
  const relacaoYD = encontrarYD(D, n, Math.abs(I), Q);
  const laminaAgua = relacaoYD * D;
  const areaEfetiva = areaCircularParcial(D, relacaoYD);
  const perimetroEfetivo = perimetroCircularParcial(D, relacaoYD);
  const raioHidEfetivo = perimetroEfetivo > 0 ? areaEfetiva / perimetroEfetivo : 0;
  const velocidadeEfetiva = areaEfetiva > 0 ? Q / areaEfetiva : 0;

  // Tensão trativa: σ = γ * Rh * I
  const tensaoTrativa = GAMMA_AGUA * raioHidEfetivo * Math.abs(I);

  // Velocidade crítica: Vc = 6 * √(g * Rh)
  const velocidadeCritica = 6 * Math.sqrt(GRAVITY * raioHidEfetivo);
  const velocidadeFinal = Math.min(velocidadeEfetiva, VELOCIDADE_MAX);

  // Verificações NBR 9649
  const atendeTensaoMin = tensaoTrativa >= TENSAO_TRATIVA_MIN;
  const atendeVelocMax = velocidadeEfetiva <= Math.min(velocidadeCritica, VELOCIDADE_MAX);
  const atendeYDMax = relacaoYD <= YD_MAX;

  if (!atendeTensaoMin) alertas.push(`Tensao trativa ${(tensaoTrativa ?? 0).toFixed(2)} Pa < min ${TENSAO_TRATIVA_MIN} Pa`);
  if (!atendeVelocMax) alertas.push(`Velocidade ${(velocidadeEfetiva ?? 0).toFixed(2)} m/s > max ${VELOCIDADE_MAX} m/s`);
  if (!atendeYDMax) alertas.push(`Y/D = ${((relacaoYD * 100) ?? 0).toFixed(1)}% > max ${YD_MAX * 100}%`);
  if (I <= 0) alertas.push('Declividade nula ou negativa');

  return {
    areaPlena, perimetroPleno, raioHidPleno, vazaoPlena, velocidadePlena,
    relacaoYD, laminaAgua, areaEfetiva, perimetroEfetivo, raioHidEfetivo, velocidadeEfetiva,
    tensaoTrativa, velocidadeCritica, velocidadeFinal,
    atendeTensaoMin, atendeVelocMax, atendeYDMax, alertas,
  };
}

/** Calcula DN mínimo para uma dada vazão */
export function calcularDiametroMinimo(Q: number, I: number, n: number, YDmax: number = 0.75): number {
  if (Q <= 0 || I <= 0) return 0.15;
  const dns = [0.100, 0.150, 0.200, 0.250, 0.300, 0.350, 0.400, 0.450, 0.500,
    0.600, 0.700, 0.800, 0.900, 1.000, 1.200, 1.500, 2.000];
  for (const D of dns) {
    const YD = encontrarYD(D, n, I, Q);
    if (YD <= YDmax) return D;
  }
  return dns[dns.length - 1];
}

/** Declividade mínima (NBR 9649): I_min = 0.0055 * Q^(-0.47) */
export function declidadeMinima(Q: number): number {
  if (Q <= 0) return 0.005;
  return 0.0055 * Math.pow(Q, -0.47);
}

/** Get Manning coefficient for a material */
export function getManningN(material: string): number {
  const key = Object.keys(MANNING_TABLE).find(k =>
    material.toUpperCase().includes(k.toUpperCase())
  );
  return key ? MANNING_TABLE[key] : 0.013;
}

// Re-export for convenience
export { MANNING_TABLE };
