/**
 * QEsg - Cálculos Hidráulicos de Esgoto Sanitário
 * Baseado em: ABNT NBR 9649, ABNT NBR 12207, SABESP NTS
 * Referência: github.com/jorgealmerio/QEsg
 * 
 * Fórmulas:
 *   - Manning: Q = (1/n) * A * Rh^(2/3) * I^(1/2)
 *   - Tensão Trativa: σ = γ * Rh * I
 *   - Velocidade Crítica: Vc = 6 * √(g * Rh)
 *   - Lâmina d'água: Y/D (relação de enchimento)
 */

export interface HydraulicParams {
  /** Diâmetro interno em metros */
  diametro: number;
  /** Declividade (m/m) */
  declividade: number;
  /** Coeficiente de Manning (ex: 0.013 para PVC, 0.015 para concreto) */
  manning: number;
  /** Vazão de projeto em m³/s */
  vazao: number;
}

export interface HydraulicResult {
  // Seção plena
  areaPlena: number;          // m²
  perimetroPleno: number;     // m
  raioHidPleno: number;       // m
  vazaoPlena: number;         // m³/s
  velocidadePlena: number;    // m/s

  // Seção em regime (Y/D)
  relacaoYD: number;          // adimensional (0 a 1)
  laminaAgua: number;         // m
  areaEfetiva: number;        // m²
  perimetroEfetivo: number;   // m
  raioHidEfetivo: number;     // m
  velocidadeEfetiva: number;  // m/s

  // Verificações ABNT
  tensaoTrativa: number;      // Pa
  velocidadeCritica: number;  // m/s
  velocidadeFinal: number;    // m/s (máxima: 5 m/s)

  // Status
  atendeTensaoMin: boolean;   // σ ≥ 1.0 Pa
  atendeVelocMax: boolean;    // V ≤ Vcrítica ou V ≤ 5 m/s
  atendeYDMax: boolean;       // Y/D ≤ 0.75
  alertas: string[];
}

const GRAVITY = 9.81;
const GAMMA_AGUA = 9810; // N/m³
const TENSAO_TRATIVA_MIN = 1.0; // Pa (ABNT NBR 9649)
const VELOCIDADE_MAX = 5.0; // m/s
const YD_MAX = 0.75; // 75% enchimento

/**
 * Coeficiente de Manning por material
 */
export const MANNING_TABLE: Record<string, number> = {
  'PVC': 0.013,
  'Concreto': 0.015,
  'PEAD': 0.012,
  'Ferro Fundido': 0.014,
  'FoFo': 0.014,
  'Manilha Cerâmica': 0.014,
  'Aço': 0.012,
};

/**
 * Calcula área da seção circular parcialmente preenchida
 * A = (D²/4) * (θ - sen(θ)) / 2
 * onde θ = 2 * arccos(1 - 2*Y/D)
 */
function areaCircularParcial(D: number, YD: number): number {
  if (YD <= 0) return 0;
  if (YD >= 1) return Math.PI * (D / 2) ** 2;
  const theta = 2 * Math.acos(1 - 2 * YD);
  return (D * D / 4) * (theta - Math.sin(theta)) / 2;
}

/**
 * Calcula perímetro molhado da seção circular parcial
 * P = D * θ / 2
 */
function perimetroCircularParcial(D: number, YD: number): number {
  if (YD <= 0) return 0;
  if (YD >= 1) return Math.PI * D;
  const theta = 2 * Math.acos(1 - 2 * YD);
  return D * theta / 2;
}

/**
 * Encontra Y/D para uma dada vazão usando bisseção
 */
function encontrarYD(D: number, n: number, I: number, Q: number): number {
  if (Q <= 0 || I <= 0 || D <= 0) return 0;

  let lo = 0.001;
  let hi = 0.999;

  for (let iter = 0; iter < 100; iter++) {
    const mid = (lo + hi) / 2;
    const A = areaCircularParcial(D, mid);
    const P = perimetroCircularParcial(D, mid);
    if (P === 0) { lo = mid; continue; }
    const Rh = A / P;
    const Qcalc = (1 / n) * A * Math.pow(Rh, 2 / 3) * Math.pow(I, 0.5);

    if (Qcalc < Q) {
      lo = mid;
    } else {
      hi = mid;
    }

    if (Math.abs(hi - lo) < 0.0001) break;
  }

  return (lo + hi) / 2;
}

/**
 * Cálculo hidráulico completo conforme ABNT NBR 9649
 */
export function calcularHidraulica(params: HydraulicParams): HydraulicResult {
  const { diametro: D, declividade: I, manning: n, vazao: Q } = params;
  const alertas: string[] = [];

  // Seção plena
  const areaPlena = Math.PI * (D / 2) ** 2;
  const perimetroPleno = Math.PI * D;
  const raioHidPleno = D / 4;
  const vazaoPlena = (1 / n) * areaPlena * Math.pow(raioHidPleno, 2 / 3) * Math.pow(Math.abs(I), 0.5);
  const velocidadePlena = areaPlena > 0 ? vazaoPlena / areaPlena : 0;

  // Y/D por bisseção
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

  // Velocidade final: min(V, 5 m/s)
  const velocidadeFinal = Math.min(velocidadeEfetiva, VELOCIDADE_MAX);

  // Verificações
  const atendeTensaoMin = tensaoTrativa >= TENSAO_TRATIVA_MIN;
  const atendeVelocMax = velocidadeEfetiva <= Math.min(velocidadeCritica, VELOCIDADE_MAX);
  const atendeYDMax = relacaoYD <= YD_MAX;

  if (!atendeTensaoMin) {
    alertas.push(`Tensão trativa ${tensaoTrativa.toFixed(2)} Pa < mín ${TENSAO_TRATIVA_MIN} Pa (NBR 9649)`);
  }
  if (!atendeVelocMax) {
    alertas.push(`Velocidade ${velocidadeEfetiva.toFixed(2)} m/s > máx ${VELOCIDADE_MAX} m/s`);
  }
  if (!atendeYDMax) {
    alertas.push(`Y/D = ${(relacaoYD * 100).toFixed(1)}% > máx ${YD_MAX * 100}%`);
  }
  if (I <= 0) {
    alertas.push('Declividade nula ou negativa');
  }

  return {
    areaPlena, perimetroPleno, raioHidPleno, vazaoPlena, velocidadePlena,
    relacaoYD, laminaAgua, areaEfetiva, perimetroEfetivo, raioHidEfetivo, velocidadeEfetiva,
    tensaoTrativa, velocidadeCritica, velocidadeFinal,
    atendeTensaoMin, atendeVelocMax, atendeYDMax, alertas,
  };
}

/**
 * Calcula o diâmetro mínimo necessário para uma dada vazão
 */
export function calcularDiametroMinimo(Q: number, I: number, n: number, YDmax: number = 0.75): number {
  if (Q <= 0 || I <= 0) return 0.15; // DN 150 mínimo

  // Diâmetros comerciais em metros
  const dns = [0.100, 0.150, 0.200, 0.250, 0.300, 0.350, 0.400, 0.450, 0.500,
    0.600, 0.700, 0.800, 0.900, 1.000, 1.200, 1.500, 2.000];

  for (const D of dns) {
    const YD = encontrarYD(D, n, I, Q);
    if (YD <= YDmax) return D;
  }

  return dns[dns.length - 1];
}
