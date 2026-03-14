// ============================================================================
// hydroEngine.ts — Motor Hidráulico Integrado
// Porta: engine.ts (service-note-creator) + qesg_engine.py (hydronetwork)
//        + hydraulicCalcs.ts (nery-main)
// Normas: NBR 9649 (esgoto) + NBR 12218 (água)
// ============================================================================

import { Trecho, Material, r2, r3, r4 } from '../types/core';

// ── Tabela DIE (diâmetro externo em metros, por material) ────────────────
const DIE_TABLE: Record<string, Record<number, number>> = {
  PVC:      { 75:0.085, 100:0.110, 150:0.160, 200:0.200, 250:0.250, 300:0.315, 400:0.400, 500:0.500, 600:0.630 },
  PEAD:     { 75:0.090, 100:0.110, 150:0.160, 200:0.225, 250:0.280, 300:0.335, 400:0.450, 500:0.560 },
  Concreto: { 200:0.260, 250:0.310, 300:0.370, 400:0.480, 500:0.590, 600:0.700, 800:0.920, 1000:1.120, 1200:1.340, 1500:1.660, 2000:2.200 },
  'Cerâmica': { 100:0.120, 150:0.170, 200:0.230 },
};

// ── Coeficiente de Manning por material ──────────────────────────────────
const MANNING_N: Record<string, number> = {
  PVC: 0.013, PEAD: 0.011, Concreto: 0.015, 'Cerâmica': 0.014, FF: 0.013,
};

// ── Diâmetros comerciais esgoto PVC (mm) ─────────────────────────────────
const DN_COMERCIAIS_ESG = [100, 150, 200, 250, 300, 350, 400, 450, 500, 600, 700, 800, 900, 1000, 1200, 1500];

// ── Hazen-Williams C por material (água) ─────────────────────────────────
const HW_C: Record<string, number> = {
  PVC: 140, PEAD: 140, 'Ferro Fundido Novo': 130, 'Ferro Fundido': 100, FF: 100,
  'Aço': 120, Concreto: 110, Fibrocimento: 125,
};

// ── Funções auxiliares ───────────────────────────────────────────────────

/** Retorna diâmetro externo (m) para dado DN (mm) e material */
export function getDIE(dn: number, mat: string): number {
  const key = Object.keys(DIE_TABLE).find(k => mat.toUpperCase().includes(k.toUpperCase())) || 'PVC';
  const tb = DIE_TABLE[key] || DIE_TABLE.PVC;
  if (tb[dn]) return tb[dn];
  const dns = Object.keys(tb).map(Number).sort((a, b) => a - b);
  if (dn <= dns[0]) return tb[dns[0]];
  if (dn >= dns[dns.length - 1]) return tb[dns[dns.length - 1]];
  for (let i = 0; i < dns.length - 1; i++) {
    if (dn >= dns[i] && dn <= dns[i + 1]) {
      const t = (dn - dns[i]) / (dns[i + 1] - dns[i]);
      return tb[dns[i]] + t * (tb[dns[i + 1]] - tb[dns[i]]);
    }
  }
  return dn / 1000 + 0.04;
}

/** Retorna coeficiente de Manning para o material */
export function getManningN(mat: string): number {
  return MANNING_N[mat] || 0.013;
}

// ── Resultado do cálculo hidráulico ──────────────────────────────────────
export interface HydroResult {
  vel: number;       // velocidade (m/s)
  yd: number;        // lâmina y/D (%)
  tt: number;        // tensão trativa (Pa)
  qP: number;        // vazão a seção plena (L/s)
  theta: number;     // ângulo central (rad)
  area: number;      // área molhada (m²)
  rh: number;        // raio hidráulico (m)
}

// ── Cálculo hidráulico Manning (esgoto) — porta fiel do engine.ts ────────

/**
 * Calcula hidráulica de esgoto por Manning.
 * @param DN_m   Diâmetro interno (metros)
 * @param decl_mm Declividade (m/m)
 * @param n      Coeficiente de Manning
 * @param Q_ls   Vazão de projeto (L/s). Se 0, retorna seção plena.
 */
export function hydro(DN_m: number, decl_mm: number, n: number, Q_ls: number): HydroResult {
  const I = decl_mm; // já em m/m
  const Q = Q_ls / 1000; // converte para m³/s
  const D = DN_m;

  if (I <= 0 || D <= 0) return { vel: 0, yd: 0, tt: 0, qP: 0, theta: 0, area: 0, rh: 0 };

  // Seção plena
  const A_full = Math.PI * D * D / 4;
  const P_full = Math.PI * D;
  const Rh_full = A_full / P_full;
  const qP = (1 / n) * A_full * Math.pow(Rh_full, 2 / 3) * Math.pow(I, 0.5);

  if (Q <= 0) {
    const vel_full = qP / A_full;
    return {
      vel: r3(vel_full), yd: 100,
      tt: r2(9810 * Rh_full * I), qP: r3(qP * 1000),
      theta: 2 * Math.PI, area: A_full, rh: Rh_full,
    };
  }

  // Bisseção para encontrar y/D dado Q
  let lo = 0.001, hi = 0.999;
  for (let it = 0; it < 80; it++) {
    const mid = (lo + hi) / 2;
    const th = 2 * Math.acos(Math.max(-1, Math.min(1, 1 - 2 * mid)));
    const a = (D * D / 4) * (th - Math.sin(th)) / 2;
    const p = D * th / 2;
    if (p <= 0) { lo = mid; continue; }
    const rh = a / p;
    const qc = (1 / n) * a * Math.pow(rh, 2 / 3) * Math.pow(I, 0.5);
    if (qc < Q) lo = mid; else hi = mid;
    if (Math.abs(hi - lo) < 0.0001) break;
  }

  const yd = (lo + hi) / 2;
  const th = 2 * Math.acos(Math.max(-1, Math.min(1, 1 - 2 * yd)));
  const Ae = (D * D / 4) * (th - Math.sin(th)) / 2;
  const Pe = D * th / 2;
  const rhe = Pe > 0 ? Ae / Pe : 0;
  const vel = Ae > 0 ? Q / Ae : 0;
  const tt = 9810 * rhe * I;

  return {
    vel: r3(vel), yd: r2(yd * 100), tt: r2(tt), qP: r3(qP * 1000),
    theta: th, area: Ae, rh: rhe,
  };
}

// ── Cálculo de declividade mínima (QEsg) ─────────────────────────────────
/** I_min = 0.0055 × Q^(-0.47)  [m/m] */
export function declividadeMinima(Q_ls: number): number {
  if (Q_ls <= 0) return 0.005;
  return 0.0055 * Math.pow(Q_ls, -0.47);
}

// ── Cálculo de diâmetro mínimo (QEsg) ────────────────────────────────────
/** D = [n·Q / (√I · (A/D²) · (Rh/D)^(2/3))]^(3/8) × 1000 */
export function calcDiametroMinimo(Q_ls: number, I: number, n: number = 0.013): number {
  if (Q_ls <= 0 || I <= 0) return 200;
  const Q = Q_ls / 1000;
  // Para y/D = 75% (máximo): θ ≈ 4.189, A/D² ≈ 0.6318, Rh/D ≈ 0.3017
  const AD2 = 0.6318;
  const RhD = 0.3017;
  const D = Math.pow((n * Q) / (Math.sqrt(I) * AD2 * Math.pow(RhD, 2/3)), 3/8);
  const D_mm = D * 1000;
  // Arredonda para o DN comercial acima
  for (const dn of DN_COMERCIAIS_ESG) {
    if (dn >= D_mm) return dn;
  }
  return DN_COMERCIAIS_ESG[DN_COMERCIAIS_ESG.length - 1];
}

// ── Velocidade crítica ───────────────────────────────────────────────────
/** v_c = 6 × √(g × Rh) */
export function velocidadeCritica(Rh: number): number {
  return 6 * Math.sqrt(9.81 * Rh);
}

// ── Hazen-Williams (água) ────────────────────────────────────────────────
/** hf = 10.643 × Q^1.85 / (C^1.85 × D^4.87) × L */
export function hazenWilliams(Q_ls: number, D_m: number, C: number, L_m: number): number {
  if (D_m <= 0 || C <= 0 || L_m <= 0) return 0;
  const Q = Q_ls / 1000;
  return 10.643 * Math.pow(Q, 1.85) / (Math.pow(C, 1.85) * Math.pow(D_m, 4.87)) * L_m;
}

// ── Processar array de trechos (engine principal) ────────────────────────

export interface HydroConfig {
  manningN?: number;
  vazaoProjeto_ls?: number; // se não fornecido, calcula a seção plena
  velMin?: number;          // 0.6 m/s (NBR 9649)
  ttMin?: number;           // 1.0 Pa  (NBR 9649)
  ydMax?: number;           // 75%     (NBR 9649)
}

/** Calcula hidráulica para todos os trechos. Mutates in place + retorna. */
export function calcHidraulicaTrechos(trechos: Trecho[], cfg?: HydroConfig): Trecho[] {
  const velMin = cfg?.velMin ?? 0.6;
  const ttMin = cfg?.ttMin ?? 1.0;
  const ydMax = cfg?.ydMax ?? 75;
  const Q_default = cfg?.vazaoProjeto_ls ?? 0;

  for (const t of trechos) {
    const D_m = t.dn_mm / 1000;
    const n = cfg?.manningN ?? getManningN(t.material);
    const I = t.declividade;

    if (I <= 0 || D_m <= 0) {
      t.velocidadeManning = 0;
      t.tensaoTrativaPA = 0;
      t.lamina_yd = 0;
      t.vazaoPlena_ls = 0;
      t.okVelocidade = false;
      t.okTensao = false;
      t.okGeral = false;
      t.alertasHidraulicos = ['Declividade ≤ 0 ou DN ≤ 0'];
      continue;
    }

    const res = hydro(D_m, I, n, Q_default);
    t.velocidadeManning = res.vel;
    t.tensaoTrativaPA = res.tt;
    t.lamina_yd = res.yd;
    t.vazaoPlena_ls = res.qP;

    // Validações ABNT NBR 9649
    const alertas: string[] = [];
    t.okVelocidade = res.vel >= velMin || Q_default === 0;
    t.okTensao = res.tt >= ttMin;
    const okYD = res.yd <= ydMax || Q_default === 0;

    if (!t.okVelocidade) alertas.push(`Vel ${res.vel} m/s < ${velMin} m/s`);
    if (!t.okTensao) alertas.push(`τ ${res.tt} Pa < ${ttMin} Pa`);
    if (!okYD) alertas.push(`y/D ${res.yd}% > ${ydMax}%`);

    if (t.profMedia_m < 0.60) alertas.push(`Prof. ${r2(t.profMedia_m)}m < 0.6m`);
    if (t.profMedia_m > 6.0) alertas.push(`Prof. ${r2(t.profMedia_m)}m > 6.0m (atenção)`);

    t.okGeral = t.okVelocidade && t.okTensao && okYD && t.profMedia_m >= 0.60;
    t.alertasHidraulicos = alertas;
  }

  return trechos;
}
