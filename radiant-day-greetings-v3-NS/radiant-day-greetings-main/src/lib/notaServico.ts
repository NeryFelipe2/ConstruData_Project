// ============================================================================
// NOTA DE SERVIÇO DE ESGOTO — OSE SANEPAR / SABESP
// ============================================================================
// Implementa exatamente o formato OSE conforme DEF files SANEPAR:
//   OSE-SANEPAR_xlsx.DEF, OSE-SANEPAR_2_xlsx.DEF
//
// Colunas:
//   A: Nome do Poço        B: Distância Parcial    C: CT - Cota Terreno
//   D: I - Declividade ‰   E: GI - Geratriz Inf.   F: G - Gabarito/Cruzeta
//   G: DIE - Diâm.Ext.     H: GS - Geratriz Sup.   I: CR - Cota Régua
//   J: PGI - Prof.GI       K: HR - Recobrimento    L: AR - Altura Régua
//   M-Q: Volumes 0-1 / 1-2 / 2-3 / 3-4 / >4m
//
// Fórmulas volumes (Excel SANEPAR):
//   M = B*SE(G<0.7;0.7;G+0.08)*SE(J<1;J;1)
//   N = B*SE(G<0.7;0.7;G+0.08)*SE(J>1;SE(J<2;J-1;1);0)
//   O = B*SE(G<0.7;0.7;G+0.08)*SE(J>2;SE(J<3;J-2;1);0)
//   P = B*SE(G<0.7;0.7;G+0.08)*SE(J>3;SE(J<4;J-3;1);0)
//   Q = B*SE(G<0.7;0.7;G+0.08)*SE(J>4;J-4;0)
// ============================================================================

import type { TrechoRede, TrechoCalculado } from './engineeringTypes';

// ── Types ────────────────────────────────────────────────────────────────────

export interface PVDado {
  /** Identificador do PV/PI/PE */
  nome: string;
  /** Cota do terreno (m) */
  cotaTerreno: number;
  /** Cota da geratriz inferior interna do tubo = cota de fundo (m) */
  cotaFundo: number;
  /** Diâmetro nominal de saída (mm) — tubo que sai deste PV */
  dn: number;
  /** Material do tubo de saída */
  material: string;
  /** Tipo: 'PV' | 'PI' | 'PE' | 'TL' | 'CX' */
  tipo: string;
  /** Nome da rua */
  nomeRua?: string;
  /** Observação */
  obs?: string;
}

export interface EstacaoOSE {
  // === IDENTIFICAÇÃO ===
  /** Nome do ponto (PV-01, E+10, E+20...) */
  nome: string;
  /** É um PV real ou estaca intermediária */
  isPV: boolean;
  /** Distância parcial ao ponto anterior (m) */
  distParcial: number;
  /** Distância acumulada desde o PV montante (m) */
  distAcumulada: number;

  // === COTAS ===
  /** CT – Cota do Terreno (m) */
  CT: number;
  /** I – Declividade do trecho para esta estaca (‰) */
  I_permil: number;
  /** GI – Cota da Geratriz Inferior Interna do tubo (m) */
  GI: number;
  /** GS – Cota da Geratriz Superior Externa do tubo (m) */
  GS: number;
  /** CR – Cota da Régua (m); CR = CT + AR */
  CR: number;

  // === DIMENSÕES ===
  /** G – Altura do Gabarito (m); G = CR – GS */
  G: number;
  /** DIE – Diâmetro Interno + Espessura = Diâmetro Externo (m) */
  DIE: number;
  /** DN nominal (mm) */
  DN: number;
  /** PGI – Profundidade da Geratriz Inferior do Tubo (m); PGI = CR – GI */
  PGI: number;
  /** HR – Altura do Recobrimento (m); HR = CT – GS */
  HR: number;
  /** AR – Altura entre piquete e a Régua (m) */
  AR: number;
  /** Largura da vala (m) = max(0.70, DIE + 0.08) */
  larguraVala: number;

  // === VOLUMES POR FAIXA (m³) ===
  /** Volume 0–1m de profundidade */
  vol0_1: number;
  /** Volume 1–2m de profundidade */
  vol1_2: number;
  /** Volume 2–3m de profundidade */
  vol2_3: number;
  /** Volume 3–4m de profundidade */
  vol3_4: number;
  /** Volume >4m de profundidade */
  vol4plus: number;
  /** Volume total (m³) */
  volTotal: number;

  // === HIDRÁULICA ===
  /** Vazão de projeto (L/s) */
  vazao: number;
  /** Velocidade de escoamento (m/s) */
  velocidade: number;
  /** Lâmina d'água Y/D (%) */
  laminaYD: number;
  /** Tensão trativa (Pa) */
  tensaoTrativa: number;
  /** Capacidade plena (L/s) */
  vazaoPlena: number;

  // === STATUS ===
  alertas: string[];
  status: 'ok' | 'alerta' | 'erro';
  obs?: string;
}

export interface NotaServico {
  /** Identificador da OS */
  numOS: string;
  /** Título / obra */
  titulo: string;
  /** Rua / logradouro */
  rua: string;
  /** PV montante */
  pvMontante: string;
  /** PV jusante */
  pvJusante: string;
  /** DN principal (mm) */
  dn: number;
  /** Extensão total (m) */
  extensao: number;
  /** Material */
  material: string;
  /** Estações calculadas */
  estacoes: EstacaoOSE[];
  /** Resumo de volumes */
  resumoVolumes: {
    vol0_1: number;
    vol1_2: number;
    vol2_3: number;
    vol3_4: number;
    vol4plus: number;
    total: number;
    area_vala: number;
  };
  /** Resumo hidráulico */
  resumoHidraulico: {
    declivMediaPP: number;
    profMaxima: number;
    profMedia: number;
    hrMinimo: number;
    vazaoMax: number;
    velMax: number;
    velMin: number;
    tensaoTrativaMin: number;
    atendeTensao: boolean;
    atendeVelMin: boolean;
    atendeHR: boolean;
  };
  /** Data de geração */
  dataGeracao: string;
  /** Contratante */
  contratante?: string;
  /** Contrato */
  contrato?: string;
}

// ── Tables ───────────────────────────────────────────────────────────────────

/** Diâmetro Externo (DIE / DE) por DN e material (m) */
export const DIE_TABLE: Record<string, Record<number, number>> = {
  PVC: {
    75: 0.085, 100: 0.110, 150: 0.160, 200: 0.200,
    250: 0.250, 300: 0.315, 400: 0.400, 500: 0.500, 600: 0.630,
  },
  PEAD: {
    75: 0.090, 100: 0.110, 150: 0.160, 200: 0.225,
    250: 0.280, 300: 0.335, 400: 0.450, 500: 0.560, 600: 0.670,
  },
  'Concreto': {
    200: 0.260, 250: 0.310, 300: 0.370, 400: 0.480,
    500: 0.590, 600: 0.700, 800: 0.920, 1000: 1.140,
  },
  'Cerâmica': {
    100: 0.120, 150: 0.170, 200: 0.230,
  },
};

/** Manning por material */
const MANNING_TABLE: Record<string, number> = {
  PVC: 0.013, PEAD: 0.011, 'Concreto': 0.015,
  'Cerâmica': 0.014, 'Ferro Fundido': 0.014, FoFo: 0.014,
};

export function getDIE(dn: number, material: string): number {
  const mat = Object.keys(DIE_TABLE).find(k => material.toUpperCase().includes(k.toUpperCase())) || 'PVC';
  const tbl = DIE_TABLE[mat] || DIE_TABLE.PVC;
  // Exact match first
  if (tbl[dn]) return tbl[dn];
  // Interpolate
  const dns = Object.keys(tbl).map(Number).sort((a, b) => a - b);
  if (dn <= dns[0]) return tbl[dns[0]];
  if (dn >= dns[dns.length - 1]) return tbl[dns[dns.length - 1]];
  for (let i = 0; i < dns.length - 1; i++) {
    if (dn >= dns[i] && dn <= dns[i + 1]) {
      const t = (dn - dns[i]) / (dns[i + 1] - dns[i]);
      return tbl[dns[i]] + t * (tbl[dns[i + 1]] - tbl[dns[i]]);
    }
  }
  return dn / 1000 + 0.04; // fallback: DN + 40mm
}

// ── Hydraulic helpers ─────────────────────────────────────────────────────────

function calcHydraulic(DN_m: number, decl_mm: number, n: number, Q_ls: number) {
  const I = decl_mm / 1000;
  const Q = Q_ls / 1000;
  const D = DN_m;
  if (I <= 0 || D <= 0) return { vel: 0, yd: 0, tt: 0, qPlena: 0 };
  const A = Math.PI * D * D / 4;
  const P = Math.PI * D;
  const Rh = A / P;
  const qPlena = (1 / n) * A * Math.pow(Rh, 2 / 3) * Math.pow(I, 0.5);
  if (Q <= 0) return { vel: 0, yd: 0, tt: 9810 * Rh * I, qPlena: qPlena * 1000 };
  // Find YD by bisection
  let lo = 0.001, hi = 0.999;
  for (let it = 0; it < 80; it++) {
    const mid = (lo + hi) / 2;
    const theta = 2 * Math.acos(1 - 2 * mid);
    const a = D * D / 4 * (theta - Math.sin(theta)) / 2;
    const p = D * theta / 2;
    if (p <= 0) { lo = mid; continue; }
    const rh = a / p;
    const qc = (1 / n) * a * Math.pow(rh, 2 / 3) * Math.pow(I, 0.5);
    if (qc < Q) lo = mid; else hi = mid;
    if (Math.abs(hi - lo) < 0.0001) break;
  }
  const yd = (lo + hi) / 2;
  const theta = 2 * Math.acos(1 - 2 * yd);
  const Aef = D * D / 4 * (theta - Math.sin(theta)) / 2;
  const Pef = D * theta / 2;
  const rhEf = Pef > 0 ? Aef / Pef : 0;
  const vel = Aef > 0 ? Q / Aef : 0;
  const tt = 9810 * rhEf * I;
  return { vel, yd: yd * 100, tt, qPlena: qPlena * 1000 };
}

// ── Volume calculation (SANEPAR formula from DEF files) ─────────────────────

function calcVolumes(distParcial: number, DIE: number, PGI: number) {
  const L = DIE < 0.7 ? 0.70 : DIE + 0.08; // largura da vala
  const B = distParcial;
  const J = PGI;
  // SE formulas from OSE-SANEPAR_xlsx.DEF
  const M = B * L * (J < 1 ? J : 1);
  const N = B * L * (J > 1 ? (J < 2 ? J - 1 : 1) : 0);
  const O = B * L * (J > 2 ? (J < 3 ? J - 2 : 1) : 0);
  const Pv = B * L * (J > 3 ? (J < 4 ? J - 3 : 1) : 0);
  const Q = B * L * (J > 4 ? J - 4 : 0);
  return { vol0_1: M, vol1_2: N, vol2_3: O, vol3_4: Pv, vol4plus: Q, total: M + N + O + Pv + Q, largura: L };
}

// ── Interpolação linear ───────────────────────────────────────────────────────

function lerp(a: number, b: number, t: number) { return a + (b - a) * t; }

// ── Main calculation engine ───────────────────────────────────────────────────

export interface OSEConfig {
  /** Espaçamento entre estacas intermediárias (m); 0 = só PVs */
  espacamento: number;
  /** Altura do piquete acima do terreno (AR padrão, m) */
  arPadrao: number;
  /** Popução contribuinte por trecho */
  popContribuinte?: number;
  /** Coef. retorno */
  coefRetorno?: number;
  /** Taxa per capita (L/hab.dia) */
  taxaPerCapita?: number;
  /** K1 diário */
  k1?: number;
  /** K2 horário */
  k2?: number;
  /** Número de canos por emendas (m) */
  comprimentoTubo?: number;
}

const DEFAULT_CONFIG: OSEConfig = {
  espacamento: 20,
  arPadrao: 0,
  popContribuinte: 100,
  coefRetorno: 0.8,
  taxaPerCapita: 200,
  k1: 1.2,
  k2: 1.5,
  comprimentoTubo: 6,
};

export function calcularOSE(
  pvMontante: PVDado,
  pvJusante: PVDado,
  numOS: string,
  config: Partial<OSEConfig> = {}
): NotaServico {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  const estacoes: EstacaoOSE[] = [];

  const distTotal = 0; // Will be computed from PV coords or set
  const extensaoTotal = pvMontante.coordX !== undefined && pvJusante.coordX !== undefined
    ? Math.sqrt((pvJusante.coordX! - pvMontante.coordX!) ** 2 + (pvJusante.coordY! - pvMontante.coordY!) ** 2)
    : 50; // fallback

  // Use explicit extensao if available (from trecho)
  const extTrecho = (pvMontante as PVDadoComExt).extensao || extensaoTotal;

  const dn = pvMontante.dn || 150;
  const material = pvMontante.material || 'PVC';
  const die = getDIE(dn, material);
  const n = MANNING_TABLE[material] || 0.013;

  // Declividade real
  const dGI = pvMontante.cotaFundo - pvJusante.cotaFundo;
  const decl_mm = extTrecho > 0 ? (dGI / extTrecho) * 1000 : 0;

  // Vazão de projeto (NBR 9649 / SABESP NTS)
  const C = cfg.coefRetorno!;
  const taxaLHD = cfg.taxaPerCapita!;
  const k1 = cfg.k1!, k2 = cfg.k2!;
  const pop = cfg.popContribuinte!;
  const qMin = 1.5; // L/s mínimo ABNT
  const qCalc = (pop * taxaLHD * C * k1 * k2) / 86400;
  const vazao = Math.max(qMin, qCalc);

  // Build station points
  const nIntermediate = cfg.espacamento > 0 ? Math.floor(extTrecho / cfg.espacamento) : 0;
  const stations: Array<{ nome: string; isPV: boolean; dist: number }> = [];

  stations.push({ nome: pvMontante.nome, isPV: true, dist: 0 });
  for (let i = 1; i <= nIntermediate; i++) {
    const d = i * cfg.espacamento;
    if (d >= extTrecho - 2) break;
    const int_part = Math.floor(d / cfg.espacamento);
    const frac = Math.round(d % cfg.espacamento);
    const label = frac === 0
      ? `E+${d.toFixed(0)}`
      : `E+${int_part * cfg.espacamento}+${frac}`;
    stations.push({ nome: label, isPV: false, dist: d });
  }
  stations.push({ nome: pvJusante.nome, isPV: true, dist: extTrecho });

  let prevDist = 0;
  for (let si = 0; si < stations.length; si++) {
    const st = stations[si];
    const t = extTrecho > 0 ? st.dist / extTrecho : 0;
    const distParcial = st.dist - prevDist;
    prevDist = st.dist;

    const CT = lerp(pvMontante.cotaTerreno, pvJusante.cotaTerreno, t);
    const GI = lerp(pvMontante.cotaFundo, pvJusante.cotaFundo, t);
    const GS = GI + die;
    const AR = cfg.arPadrao;
    const CR = CT + AR;
    const PGI = CR - GI;
    const HR = CT - GS;
    const G = CR - GS;

    // Slope at this segment (to next station)
    let I_permil = decl_mm;
    if (si < stations.length - 1) {
      const nextT = extTrecho > 0 ? stations[si + 1].dist / extTrecho : 0;
      const nextGI = lerp(pvMontante.cotaFundo, pvJusante.cotaFundo, nextT);
      const segDist = stations[si + 1].dist - st.dist;
      I_permil = segDist > 0 ? ((GI - nextGI) / segDist) * 1000 : decl_mm;
    }

    // Volumes (only for segments, not first PV)
    const vols = si > 0 ? calcVolumes(distParcial, die, PGI) : { vol0_1: 0, vol1_2: 0, vol2_3: 0, vol3_4: 0, vol4plus: 0, total: 0, largura: Math.max(0.7, die + 0.08) };

    // Hydraulics
    const hydraulics = calcHydraulic(dn / 1000, I_permil, n, vazao);

    // Alertas
    const alertas: string[] = [];
    if (HR < 0.9) alertas.push(`HR=${HR.toFixed(2)}m < 0.90m mínimo (NBR 9649)`);
    if (I_permil < 0.5) alertas.push(`Declividade ${I_permil.toFixed(2)}‰ < 0.50‰ mínimo`);
    if (PGI > 6) alertas.push(`Profundidade PGI=${PGI.toFixed(2)}m — verificar escoramento especial`);
    if (hydraulics.tt < 1.0 && hydraulics.tt > 0) alertas.push(`Tensão trativa ${hydraulics.tt.toFixed(2)}Pa < 1.0Pa (NBR 9649)`);
    if (hydraulics.vel > 5) alertas.push(`Velocidade ${hydraulics.vel.toFixed(2)}m/s > 5.0m/s`);

    estacoes.push({
      nome: st.nome,
      isPV: st.isPV,
      distParcial: Math.round(distParcial * 100) / 100,
      distAcumulada: Math.round(st.dist * 100) / 100,
      CT: Math.round(CT * 1000) / 1000,
      I_permil: Math.round(I_permil * 100) / 100,
      GI: Math.round(GI * 1000) / 1000,
      GS: Math.round(GS * 1000) / 1000,
      CR: Math.round(CR * 1000) / 1000,
      G: Math.round(G * 1000) / 1000,
      DIE: die,
      DN: dn,
      PGI: Math.round(PGI * 1000) / 1000,
      HR: Math.round(HR * 1000) / 1000,
      AR,
      larguraVala: vols.largura,
      vol0_1: Math.round(vols.vol0_1 * 1000) / 1000,
      vol1_2: Math.round(vols.vol1_2 * 1000) / 1000,
      vol2_3: Math.round(vols.vol2_3 * 1000) / 1000,
      vol3_4: Math.round(vols.vol3_4 * 1000) / 1000,
      vol4plus: Math.round(vols.vol4plus * 1000) / 1000,
      volTotal: Math.round(vols.total * 1000) / 1000,
      vazao: Math.round(vazao * 100) / 100,
      velocidade: Math.round(hydraulics.vel * 1000) / 1000,
      laminaYD: Math.round(hydraulics.yd * 10) / 10,
      tensaoTrativa: Math.round(hydraulics.tt * 100) / 100,
      vazaoPlena: Math.round(hydraulics.qPlena * 100) / 100,
      alertas,
      status: alertas.some(a => a.includes('mínimo')) ? 'alerta' : alertas.length > 0 ? 'alerta' : 'ok',
      obs: pvMontante.obs,
    });
  }

  // Resumo volumes
  const rv = estacoes.reduce(
    (acc, e) => ({
      vol0_1: acc.vol0_1 + e.vol0_1,
      vol1_2: acc.vol1_2 + e.vol1_2,
      vol2_3: acc.vol2_3 + e.vol2_3,
      vol3_4: acc.vol3_4 + e.vol3_4,
      vol4plus: acc.vol4plus + e.vol4plus,
      total: acc.total + e.volTotal,
      area_vala: acc.area_vala + e.distParcial * e.larguraVala,
    }),
    { vol0_1: 0, vol1_2: 0, vol2_3: 0, vol3_4: 0, vol4plus: 0, total: 0, area_vala: 0 }
  );

  // Resumo hidráulico
  const vals = estacoes.filter(e => e.I_permil > 0);
  const declivMedia = vals.length > 0 ? vals.reduce((s, e) => s + e.I_permil, 0) / vals.length : 0;
  const profMax = Math.max(...estacoes.map(e => e.PGI));
  const profMedia = estacoes.reduce((s, e) => s + e.PGI, 0) / estacoes.length;
  const hrMin = Math.min(...estacoes.map(e => e.HR));
  const velMax = Math.max(...estacoes.map(e => e.velocidade));
  const velMin = Math.min(...estacoes.filter(e => e.velocidade > 0).map(e => e.velocidade), 99);
  const ttMin = Math.min(...estacoes.filter(e => e.tensaoTrativa > 0).map(e => e.tensaoTrativa), 99);

  const rua = pvMontante.nomeRua || pvJusante.nomeRua || 'Não informado';

  return {
    numOS,
    titulo: `Rede Coletora de Esgoto Sanitário — ${rua}`,
    rua,
    pvMontante: pvMontante.nome,
    pvJusante: pvJusante.nome,
    dn,
    extensao: Math.round(extTrecho * 100) / 100,
    material,
    estacoes,
    resumoVolumes: {
      vol0_1: Math.round(rv.vol0_1 * 1000) / 1000,
      vol1_2: Math.round(rv.vol1_2 * 1000) / 1000,
      vol2_3: Math.round(rv.vol2_3 * 1000) / 1000,
      vol3_4: Math.round(rv.vol3_4 * 1000) / 1000,
      vol4plus: Math.round(rv.vol4plus * 1000) / 1000,
      total: Math.round(rv.total * 1000) / 1000,
      area_vala: Math.round(rv.area_vala * 100) / 100,
    },
    resumoHidraulico: {
      declivMediaPP: Math.round(declivMedia * 100) / 100,
      profMaxima: Math.round(profMax * 1000) / 1000,
      profMedia: Math.round(profMedia * 1000) / 1000,
      hrMinimo: Math.round(hrMin * 1000) / 1000,
      vazaoMax: Math.round(vazao * 100) / 100,
      velMax: Math.round(velMax * 1000) / 1000,
      velMin: velMin >= 99 ? 0 : Math.round(velMin * 1000) / 1000,
      tensaoTrativaMin: ttMin >= 99 ? 0 : Math.round(ttMin * 100) / 100,
      atendeTensao: ttMin >= 1.0,
      atendeVelMin: velMin >= 0.6 || velMin >= 99,
      atendeHR: hrMin >= 0.9,
    },
    dataGeracao: new Date().toLocaleDateString('pt-BR'),
  };
}

// ── Convert TrechoCalculado to PVDado pair ───────────────────────────────────

interface PVDadoComExt extends PVDado {
  coordX?: number;
  coordY?: number;
  extensao?: number;
}

export function trechoToPVs(trecho: TrechoRede): { mont: PVDadoComExt; jus: PVDadoComExt } {
  const dnMm = trecho.dn > 2 ? trecho.dn : trecho.dn * 1000;
  return {
    mont: {
      nome: trecho.montante,
      cotaTerreno: trecho.cotaTerrenoMontante,
      cotaFundo: trecho.cotaFundoMontante,
      dn: dnMm,
      material: trecho.material || 'PVC',
      tipo: trecho.tipoAcessorio || 'PV',
      nomeRua: trecho.nomeRua,
      coordX: trecho.coordX,
      coordY: trecho.coordY,
      extensao: trecho.extensao,
    },
    jus: {
      nome: trecho.jusante,
      cotaTerreno: trecho.cotaTerrenoJusante,
      cotaFundo: trecho.cotaFundoJusante,
      dn: dnMm,
      material: trecho.material || 'PVC',
      tipo: 'PV',
      nomeRua: trecho.nomeRua,
      coordX: trecho.coordXJusante,
      coordY: trecho.coordYJusante,
      extensao: trecho.extensao,
    },
  };
}

// ── Generate demo data (for UI testing) ──────────────────────────────────────

export function gerarDemoOS(): { pvMont: PVDadoComExt; pvJus: PVDadoComExt } {
  return {
    pvMont: {
      nome: 'PV-01',
      cotaTerreno: 756.840,
      cotaFundo: 754.890,
      dn: 200,
      material: 'PVC',
      tipo: 'PV',
      nomeRua: 'Rua das Acácias',
      extensao: 52.3,
    },
    pvJus: {
      nome: 'PV-02',
      cotaTerreno: 755.920,
      cotaFundo: 753.560,
      dn: 200,
      material: 'PVC',
      tipo: 'PV',
      nomeRua: 'Rua das Acácias',
    },
  };
}

// ── Gera perfil SVG profissional ─────────────────────────────────────────────

export interface PerfilConfig {
  width: number;
  height: number;
  marginLeft: number;
  marginRight: number;
  marginTop: number;
  marginBottom: number;
  /** Exagero vertical */
  exaggeration: number;
  /** Mostrar estacas intermediárias */
  showIntermediate: boolean;
  /** Fundo branco */
  lightMode: boolean;
}

const DEFAULT_PERFIL: PerfilConfig = {
  width: 1200,
  height: 420,
  marginLeft: 80,
  marginRight: 30,
  marginTop: 50,
  marginBottom: 100,
  exaggeration: 10,
  showIntermediate: true,
  lightMode: false,
};

export function gerarPerfilSVG(ns: NotaServico, opts: Partial<PerfilConfig> = {}): string {
  const cfg: PerfilConfig = { ...DEFAULT_PERFIL, ...opts };
  const { width, height, marginLeft, marginRight, marginTop, marginBottom, exaggeration } = cfg;
  const bg = cfg.lightMode ? '#ffffff' : '#0d1117';
  const textColor = cfg.lightMode ? '#111' : '#e2e8f0';
  const gridColor = cfg.lightMode ? '#ddd' : '#1e2a3a';
  const terrainColor = cfg.lightMode ? '#8B7355' : '#6b7280';
  const pipeColor = cfg.lightMode ? '#2563eb' : '#3b82f6';
  const pvColor = cfg.lightMode ? '#1e40af' : '#60a5fa';
  const crownColor = cfg.lightMode ? '#93c5fd' : '#1e3a5f';

  const plotW = width - marginLeft - marginRight;
  const plotH = height - marginTop - marginBottom;

  const estacoes = ns.estacoes;
  if (estacoes.length < 2) return `<svg width="${width}" height="${height}"><text x="50" y="50" fill="red">Sem dados</text></svg>`;

  const distTotal = estacoes[estacoes.length - 1].distAcumulada;

  // Elevation range
  const allCT = estacoes.map(e => e.CT);
  const allGI = estacoes.map(e => e.GI);
  const elevMax = Math.max(...allCT) + 1.5;
  const elevMin = Math.min(...allGI) - 0.5;
  const elevRange = elevMax - elevMin;

  function xScale(dist: number) {
    return marginLeft + (dist / distTotal) * plotW;
  }
  function yScale(elev: number) {
    return marginTop + plotH - ((elev - elevMin) / elevRange) * plotH;
  }

  // Grid lines (elevation)
  const elevStep = elevRange > 10 ? 2 : elevRange > 5 ? 1 : 0.5;
  const startElev = Math.ceil(elevMin / elevStep) * elevStep;
  const gridLines: string[] = [];
  for (let e = startElev; e <= elevMax; e += elevStep) {
    const y = yScale(e);
    gridLines.push(`<line x1="${marginLeft}" y1="${y.toFixed(1)}" x2="${width - marginRight}" y2="${y.toFixed(1)}" stroke="${gridColor}" stroke-width="0.5" stroke-dasharray="4,4"/>`);
    gridLines.push(`<text x="${marginLeft - 5}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="9" font-family="monospace" fill="${textColor}" opacity="0.7">${e.toFixed(1)}</text>`);
  }

  // Terrain line
  const terrainPath = estacoes.map((e, i) =>
    `${i === 0 ? 'M' : 'L'}${xScale(e.distAcumulada).toFixed(1)},${yScale(e.CT).toFixed(1)}`
  ).join(' ');

  // Terrain fill
  const terrainFill = `M${xScale(0).toFixed(1)},${(marginTop + plotH).toFixed(1)} ` +
    estacoes.map(e => `L${xScale(e.distAcumulada).toFixed(1)},${yScale(e.CT).toFixed(1)}`).join(' ') +
    ` L${xScale(distTotal).toFixed(1)},${(marginTop + plotH).toFixed(1)} Z`;

  // Pipe invert line (GI)
  const invPath = estacoes.map((e, i) =>
    `${i === 0 ? 'M' : 'L'}${xScale(e.distAcumulada).toFixed(1)},${yScale(e.GI).toFixed(1)}`
  ).join(' ');

  // Pipe crown line (GS)
  const crownPath = estacoes.map((e, i) =>
    `${i === 0 ? 'M' : 'L'}${xScale(e.distAcumulada).toFixed(1)},${yScale(e.GS).toFixed(1)}`
  ).join(' ');

  // Pipe fill
  const pipeFill = 'M' + estacoes.map(e =>
    `${xScale(e.distAcumulada).toFixed(1)},${yScale(e.GI).toFixed(1)}`
  ).join(' L') +
    ' L' + [...estacoes].reverse().map(e =>
      `${xScale(e.distAcumulada).toFixed(1)},${yScale(e.GS).toFixed(1)}`
    ).join(' L') + ' Z';

  // PV boxes
  const pvBoxes: string[] = [];
  estacoes.filter(e => e.isPV).forEach(e => {
    const x = xScale(e.distAcumulada);
    const yTop = yScale(e.CT);
    const yBot = yScale(e.GI);
    const pvW = 8;
    pvBoxes.push(`
      <rect x="${(x - pvW / 2).toFixed(1)}" y="${yTop.toFixed(1)}" 
            width="${pvW}" height="${(yBot - yTop).toFixed(1)}" 
            fill="${pvColor}" fill-opacity="0.15" stroke="${pvColor}" stroke-width="1.5"/>
      <rect x="${(x - pvW / 2 - 2).toFixed(1)}" y="${(yBot - 4).toFixed(1)}" 
            width="${pvW + 4}" height="8" 
            fill="${pvColor}" stroke="${pvColor}" stroke-width="1"/>
      <text x="${x.toFixed(1)}" y="${(yTop - 6).toFixed(1)}" 
            text-anchor="middle" font-size="9" font-family="monospace" 
            fill="${pvColor}" font-weight="bold">${e.nome}</text>
      <text x="${x.toFixed(1)}" y="${(yTop - 18).toFixed(1)}" 
            text-anchor="middle" font-size="8" font-family="monospace" 
            fill="${textColor}" opacity="0.7">${e.CT.toFixed(3)}</text>
      <line x1="${x.toFixed(1)}" y1="${(yTop).toFixed(1)}" 
            x2="${x.toFixed(1)}" y2="${(marginTop + plotH + 10).toFixed(1)}" 
            stroke="${pvColor}" stroke-width="0.5" stroke-dasharray="3,3" opacity="0.4"/>
    `);
  });

  // Depth labels for PVs
  const depthLabels: string[] = [];
  estacoes.filter(e => e.isPV).forEach(e => {
    const x = xScale(e.distAcumulada);
    const yMid = (yScale(e.CT) + yScale(e.GI)) / 2;
    depthLabels.push(`
      <text x="${x.toFixed(1)}" y="${yMid.toFixed(1)}" 
            text-anchor="middle" font-size="8" font-family="monospace" 
            fill="${textColor}" opacity="0.9">
        <tspan x="${(x + 10).toFixed(1)}" dy="0">${e.PGI.toFixed(2)}m</tspan>
      </text>
    `);
  });

  // Slope labels between PVs
  const slopeLabels: string[] = [];
  for (let i = 0; i < estacoes.length - 1; i++) {
    if (!estacoes[i].isPV || !estacoes[i + 1].isPV) continue;
    const e1 = estacoes[i], e2 = estacoes[i + 1];
    const xMid = (xScale(e1.distAcumulada) + xScale(e2.distAcumulada)) / 2;
    const yMid = (yScale(e1.GI) + yScale(e2.GI)) / 2;
    const segDist = e2.distAcumulada - e1.distAcumulada;
    const decl = segDist > 0 ? ((e1.GI - e2.GI) / segDist) * 1000 : 0;
    slopeLabels.push(`
      <text x="${xMid.toFixed(1)}" y="${(yMid + 12).toFixed(1)}" 
            text-anchor="middle" font-size="9" font-family="monospace" 
            fill="#f59e0b" font-weight="bold">${decl.toFixed(2)}‰</text>
      <text x="${xMid.toFixed(1)}" y="${(yMid + 24).toFixed(1)}" 
            text-anchor="middle" font-size="8" font-family="monospace" 
            fill="${textColor}" opacity="0.7">DN ${e1.DN}mm</text>
      <text x="${xMid.toFixed(1)}" y="${(yMid + 36).toFixed(1)}" 
            text-anchor="middle" font-size="8" font-family="monospace" 
            fill="${textColor}" opacity="0.5">${segDist.toFixed(1)}m</text>
    `);
  }

  // Bottom axis - stations
  const axisLabels: string[] = [];
  estacoes.forEach(e => {
    if (!e.isPV && !cfg.showIntermediate) return;
    const x = xScale(e.distAcumulada);
    const yAx = marginTop + plotH;
    axisLabels.push(`
      <line x1="${x.toFixed(1)}" y1="${yAx.toFixed(1)}" 
            x2="${x.toFixed(1)}" y2="${(yAx + 4).toFixed(1)}" 
            stroke="${textColor}" stroke-width="${e.isPV ? 1.5 : 0.5}" opacity="0.5"/>
      <text x="${x.toFixed(1)}" y="${(yAx + 12).toFixed(1)}" 
            text-anchor="middle" font-size="8" font-family="monospace" 
            fill="${textColor}" opacity="0.8" transform="rotate(-30,${x.toFixed(1)},${(yAx + 12).toFixed(1)})"
            >${e.isPV ? e.nome : e.distAcumulada.toFixed(0)}</text>
    `);
  });

  // Legend
  const legend = `
    <rect x="${marginLeft}" y="${marginTop - 38}" width="200" height="30" fill="${bg}" stroke="${gridColor}" stroke-width="0.5"/>
    <line x1="${marginLeft + 8}" y1="${marginTop - 23}" x2="${marginLeft + 28}" y2="${marginTop - 23}" stroke="${terrainColor}" stroke-width="2"/>
    <text x="${marginLeft + 32}" y="${marginTop - 19}" font-size="9" font-family="monospace" fill="${textColor}">Terreno (CT)</text>
    <line x1="${marginLeft + 90}" y1="${marginTop - 23}" x2="${marginLeft + 110}" y2="${marginTop - 23}" stroke="${pipeColor}" stroke-width="2"/>
    <text x="${marginLeft + 114}" y="${marginTop - 19}" font-size="9" font-family="monospace" fill="${textColor}">Soleira (GI)</text>
    <line x1="${marginLeft + 160}" y1="${marginTop - 23}" x2="${marginLeft + 180}" y2="${marginTop - 23}" stroke="${crownColor}" stroke-width="2"/>
    <text x="${marginLeft + 184}" y="${marginTop - 19}" font-size="9" font-family="monospace" fill="${textColor}">GS</text>
  `;

  // Title
  const title = `
    <text x="${marginLeft}" y="${marginTop - 46}" font-size="11" font-family="monospace" 
          fill="${textColor}" font-weight="bold">
      PERFIL LONGITUDINAL — OS: ${ns.numOS} — ${ns.pvMontante} → ${ns.pvJusante} — DN ${ns.dn}mm ${ns.material} — ${ns.extensao}m
    </text>
    <text x="${width - marginRight}" y="${marginTop - 46}" font-size="9" font-family="monospace" 
          fill="${textColor}" opacity="0.6" text-anchor="end">
      EV: ${exaggeration}x  |  ${ns.dataGeracao}
    </text>
  `;

  return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" 
    xmlns="http://www.w3.org/2000/svg" style="font-family:monospace">
    <rect width="${width}" height="${height}" fill="${bg}"/>
    ${title}
    <clipPath id="plotClip"><rect x="${marginLeft}" y="${marginTop}" width="${plotW}" height="${plotH}"/></clipPath>
    <g clip-path="url(#plotClip)">
      ${gridLines.join('\n')}
      <!-- Terrain fill -->
      <path d="${terrainFill}" fill="${terrainColor}" fill-opacity="0.12"/>
      <!-- Terrain line -->
      <path d="${terrainPath}" fill="none" stroke="${terrainColor}" stroke-width="2"/>
      <!-- Pipe fill -->
      <path d="${pipeFill}" fill="${pipeColor}" fill-opacity="0.25"/>
      <!-- Pipe crown -->
      <path d="${crownPath}" fill="none" stroke="${crownColor}" stroke-width="1" stroke-dasharray="4,3"/>
      <!-- Pipe invert -->
      <path d="${invPath}" fill="none" stroke="${pipeColor}" stroke-width="2.5"/>
      <!-- PV boxes -->
      ${pvBoxes.join('\n')}
      <!-- Depth labels -->
      ${depthLabels.join('\n')}
      <!-- Slope labels -->
      ${slopeLabels.join('\n')}
    </g>
    <!-- Axes -->
    <line x1="${marginLeft}" y1="${marginTop}" x2="${marginLeft}" y2="${marginTop + plotH}" stroke="${textColor}" stroke-width="1" opacity="0.5"/>
    <line x1="${marginLeft}" y1="${marginTop + plotH}" x2="${width - marginRight}" y2="${marginTop + plotH}" stroke="${textColor}" stroke-width="1" opacity="0.5"/>
    ${axisLabels.join('\n')}
    ${legend}
    <!-- Y axis label -->
    <text x="12" y="${marginTop + plotH / 2}" font-size="10" font-family="monospace" fill="${textColor}" opacity="0.7" 
          transform="rotate(-90,12,${marginTop + plotH / 2})">Cota (m)</text>
    <!-- X axis label -->
    <text x="${marginLeft + plotW / 2}" y="${height - 5}" font-size="9" font-family="monospace" fill="${textColor}" opacity="0.7" text-anchor="middle">
      Distância (m) — Total: ${ns.extensao}m
    </text>
  </svg>`;
}

// ── Export helpers ────────────────────────────────────────────────────────────

/** Returns rows for Excel export (SANEPAR format) */
export function oseToExcelRows(ns: NotaServico): Array<Record<string, string | number>> {
  const header = {
    A: 'Nome do Poço', B: 'Dist.Parcial', C: 'CT', D: 'I(‰)',
    E: 'GI', F: 'G(Gabarito)', G: 'DIE', H: 'GS', I: 'CR',
    J: 'PGI', K: 'HR', L: 'AR', M: 'Vol.0-1m', N: 'Vol.1-2m',
    O: 'Vol.2-3m', P: 'Vol.3-4m', Q: 'Vol.>4m', R: 'Total m³',
    S: 'Larg.Vala', T: 'Q(L/s)', U: 'V(m/s)', V: 'Y/D(%)', W: 'σ(Pa)',
  };
  const rows: Array<Record<string, string | number>> = [header as unknown as Record<string, string | number>];
  for (const e of ns.estacoes) {
    rows.push({
      A: e.nome, B: e.distParcial, C: e.CT, D: e.I_permil,
      E: e.GI, F: e.G, G: e.DIE, H: e.GS, I: e.CR,
      J: e.PGI, K: e.HR, L: e.AR,
      M: e.vol0_1, N: e.vol1_2, O: e.vol2_3, P: e.vol3_4, Q: e.vol4plus, R: e.volTotal,
      S: e.larguraVala, T: e.vazao, U: e.velocidade, V: e.laminaYD, W: e.tensaoTrativa,
    });
  }
  return rows;
}
