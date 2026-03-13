// ConstruData Engineering Engine - OSE SANEPAR

// DIE tables (external diameter in meters)
const DIE_TABLE: Record<string, Record<number, number>> = {
  PVC: { 75: 0.085, 100: 0.110, 150: 0.160, 200: 0.200, 250: 0.250, 300: 0.315, 400: 0.400, 500: 0.500, 600: 0.630 },
  PEAD: { 75: 0.090, 100: 0.110, 150: 0.160, 200: 0.225, 250: 0.280, 300: 0.335, 400: 0.450, 500: 0.560 },
  Concreto: { 200: 0.260, 250: 0.310, 300: 0.370, 400: 0.480, 500: 0.590, 600: 0.700, 800: 0.920 },
  'Cerâmica': { 100: 0.120, 150: 0.170, 200: 0.230 },
};

const MANNING: Record<string, number> = { PVC: 0.013, PEAD: 0.011, Concreto: 0.015, 'Cerâmica': 0.014 };

export function getDIE(dn: number, mat: string): number {
  const m = Object.keys(DIE_TABLE).find(k => mat.toUpperCase().includes(k.toUpperCase())) || 'PVC';
  const tb = DIE_TABLE[m] || DIE_TABLE.PVC;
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

export function getManningN(mat: string): number {
  return MANNING[mat] || 0.013;
}

export interface HydroResult {
  vel: number; yd: number; tt: number; qP: number;
}

export function hydro(DN_m: number, decl_mm: number, n: number, Q_ls: number): HydroResult {
  const I = decl_mm / 1000, Q = Q_ls / 1000, D = DN_m;
  if (I <= 0 || D <= 0) return { vel: 0, yd: 0, tt: 0, qP: 0 };
  const A = Math.PI * D * D / 4, P = Math.PI * D, Rh = A / P;
  const qP = (1 / n) * A * Math.pow(Rh, 2 / 3) * Math.pow(I, 0.5);
  if (Q <= 0) return { vel: 0, yd: 0, tt: 9810 * Rh * I, qP: qP * 1000 };
  let lo = 0.001, hi = 0.999;
  for (let it = 0; it < 80; it++) {
    const mid = (lo + hi) / 2;
    const th = 2 * Math.acos(Math.max(-1, Math.min(1, 1 - 2 * mid)));
    const a = D * D / 4 * (th - Math.sin(th)) / 2;
    const p = D * th / 2;
    if (p <= 0) { lo = mid; continue; }
    const rh = a / p;
    const qc = (1 / n) * a * Math.pow(rh, 2 / 3) * Math.pow(I, 0.5);
    if (qc < Q) lo = mid; else hi = mid;
    if (Math.abs(hi - lo) < 0.0001) break;
  }
  const yd = (lo + hi) / 2;
  const th = 2 * Math.acos(Math.max(-1, Math.min(1, 1 - 2 * yd)));
  const Ae = D * D / 4 * (th - Math.sin(th)) / 2;
  const Pe = D * th / 2;
  const rhe = Pe > 0 ? Ae / Pe : 0;
  const vel = Ae > 0 ? Q / Ae : 0;
  const tt = 9810 * rhe * I;
  return { vel, yd: yd * 100, tt, qP: qP * 1000 };
}

// Volumes SANEPAR formula
export function vols(B: number, die: number, PGI: number) {
  const L = die < 0.7 ? 0.70 : die + 0.08;
  const v0 = B * L * (PGI < 1 ? PGI : 1);
  const v1 = B * L * (PGI > 1 ? (PGI < 2 ? PGI - 1 : 1) : 0);
  const v2 = B * L * (PGI > 2 ? (PGI < 3 ? PGI - 2 : 1) : 0);
  const v3 = B * L * (PGI > 3 ? (PGI < 4 ? PGI - 3 : 1) : 0);
  const v4 = B * L * (PGI > 4 ? PGI - 4 : 0);
  return { v0, v1, v2, v3, v4, tot: v0 + v1 + v2 + v3 + v4, L };
}

export const r2 = (v: number) => Math.round(v * 100) / 100;
export const r3 = (v: number) => Math.round(v * 1000) / 1000;
export const r4 = (v: number) => Math.round(v * 10000) / 10000;
export const f2 = (v: number) => v.toFixed(2);
export const f3 = (v: number) => v.toFixed(3);

export interface Estacao {
  nome: string; isPV: boolean; dP: number; dA: number;
  CT: number; Ip: number; GI: number; GS: number; CR: number;
  G: number; die: number; dn: number; PGI: number; HR: number; AR: number; L: number;
  v0: number; v1: number; v2: number; v3: number; v4: number; vT: number;
  q: number; vel: number; yd: number; tt: number; qP: number;
  al: string[]; ok: boolean;
}

export interface OSEResult {
  numOS: string; titulo: string; rua: string;
  pvMont: string; pvJus: string; dn: number; extensao: number; mat: string;
  estacoes: Estacao[];
  rv: { v0: number; v1: number; v2: number; v3: number; v4: number; tot: number; area: number };
  hidro: {
    dM: number; pMax: number; pMed: number; hrMin: number; q: number;
    velMax: number; velMin: number; ttMin: number;
    hrOk: boolean; ttOk: boolean; vMinOk: boolean; vMaxOk: boolean; iOk: boolean;
  };
  n: number; die: number; data: string;
}

export interface MontJusConfig {
  nome: string; tipo: string; ct: number; gi: number; dn: number; mat: string; rua?: string;
}

export interface CalcConfig {
  numOS: string; extensao: number; espacamento: number; arPadrao: number;
  pop: number; taxa: number; k1: number; k2: number; coef: number;
}

export function calcOSE(mont: MontJusConfig, jus: MontJusConfig, cfg: CalcConfig): OSEResult {
  const { numOS, extensao, espacamento, arPadrao, pop, taxa, k1, k2, coef } = cfg;
  const dn = mont.dn, mat = mont.mat, die = getDIE(dn, mat), n = getManningN(mat);
  const dGI = mont.gi - jus.gi, decl_mm = extensao > 0 ? (dGI / extensao) * 1000 : 0;
  const qProj = Math.max(1.5, (pop * taxa * coef * k1 * k2) / 86400);

  const sts: { nome: string; isPV: boolean; dist: number }[] = [{ nome: mont.nome, isPV: true, dist: 0 }];
  const esp = espacamento || 20;
  if (esp > 0) {
    let d = esp;
    while (d < extensao - 1) { sts.push({ nome: 'E+' + Math.round(d), isPV: false, dist: d }); d += esp; }
  }
  sts.push({ nome: jus.nome, isPV: true, dist: extensao });

  const estacoes: Estacao[] = [];
  let prevD = 0;
  for (let si = 0; si < sts.length; si++) {
    const st = sts[si];
    const t = extensao > 0 ? st.dist / extensao : 0;
    const dP = r3(st.dist - prevD); prevD = st.dist;
    const CT = mont.ct + (jus.ct - mont.ct) * t;
    const GI = mont.gi + (jus.gi - mont.gi) * t;
    const GS = GI + die, AR = arPadrao || 0, CR = CT + AR;
    const PGI = CR - GI, HR = CT - GS, G = CR - GS;
    let Ip = decl_mm;
    if (si < sts.length - 1) {
      const nt = extensao > 0 ? sts[si + 1].dist / extensao : 0;
      const nGI = mont.gi + (jus.gi - mont.gi) * nt;
      const sd = sts[si + 1].dist - st.dist;
      Ip = sd > 0 ? ((GI - nGI) / sd) * 1000 : decl_mm;
    }
    const vl = si > 0 ? vols(dP, die, PGI) : { v0: 0, v1: 0, v2: 0, v3: 0, v4: 0, tot: 0, L: Math.max(0.7, die + 0.08) };
    const hy = hydro(dn / 1000, Ip, n, qProj);
    const al: string[] = [];
    if (HR < 0.9) al.push('HR=' + f3(HR) + 'm < 0.90m (NBR 9649)');
    if (Ip < 0.5 && Ip > 0) al.push('I=' + f2(Ip) + '‰ < 0.50‰');
    if (PGI > 6) al.push('PGI=' + f2(PGI) + 'm — escoramento especial');
    if (hy.tt > 0 && hy.tt < 1) al.push('σ=' + f2(hy.tt) + 'Pa < 1.0Pa');
    if (hy.vel > 5) al.push('V=' + f2(hy.vel) + 'm/s > 5.0m/s');
    estacoes.push({
      nome: st.nome, isPV: st.isPV, dP: r3(dP), dA: r3(st.dist),
      CT: r3(CT), Ip: r2(Ip), GI: r3(GI), GS: r3(GS), CR: r3(CR),
      G: r3(G), die: r3(die), dn, PGI: r3(PGI), HR: r3(HR), AR: r2(AR), L: r3(vl.L),
      v0: r3(vl.v0), v1: r3(vl.v1), v2: r3(vl.v2), v3: r3(vl.v3), v4: r3(vl.v4), vT: r3(vl.tot),
      q: r3(qProj), vel: r4(hy.vel), yd: r2(hy.yd), tt: r2(hy.tt), qP: r3(hy.qP),
      al, ok: !al.length,
    });
  }

  const rv = estacoes.reduce((a, e) => ({
    v0: a.v0 + e.v0, v1: a.v1 + e.v1, v2: a.v2 + e.v2, v3: a.v3 + e.v3, v4: a.v4 + e.v4,
    tot: a.tot + e.vT, area: a.area + e.dP * e.L,
  }), { v0: 0, v1: 0, v2: 0, v3: 0, v4: 0, tot: 0, area: 0 });

  const ev = estacoes.filter(e => e.Ip > 0);
  const dM = ev.length ? ev.reduce((s, e) => s + e.Ip, 0) / ev.length : 0;
  const pMax = Math.max(...estacoes.map(e => e.PGI));
  const pMed = estacoes.reduce((s, e) => s + e.PGI, 0) / estacoes.length;
  const hrMin = Math.min(...estacoes.map(e => e.HR));
  const velMax = Math.max(...estacoes.map(e => e.vel));
  const vv = estacoes.filter(e => e.vel > 0).map(e => e.vel);
  const velMin = vv.length ? Math.min(...vv) : 0;
  const tt2 = estacoes.filter(e => e.tt > 0).map(e => e.tt);
  const ttMin = tt2.length ? Math.min(...tt2) : 0;

  return {
    numOS, titulo: 'Rede Coletora · ' + (mont.rua || ''), rua: mont.rua || '',
    pvMont: mont.nome, pvJus: jus.nome, dn, extensao: r2(extensao), mat,
    estacoes,
    rv: { v0: r3(rv.v0), v1: r3(rv.v1), v2: r3(rv.v2), v3: r3(rv.v3), v4: r3(rv.v4), tot: r3(rv.tot), area: r2(rv.area) },
    hidro: {
      dM: r3(dM), pMax: r3(pMax), pMed: r3(pMed), hrMin: r3(hrMin), q: r3(qProj),
      velMax: r4(velMax), velMin: r4(velMin), ttMin: r2(ttMin),
      hrOk: hrMin >= 0.9, ttOk: ttMin >= 1 || ttMin === 0, vMinOk: velMin >= 0.6 || velMin === 0,
      vMaxOk: velMax <= 5, iOk: dM >= 0.5,
    },
    n, die: r3(die), data: new Date().toLocaleDateString('pt-BR'),
  };
}

// SVG Profile Generator
export function generateProfile(ns: OSEResult, light = false, showInter = true): string {
  const W = 1080, H = 390, mL = 72, mR = 28, mT = 46, mB = 92;
  const pW = W - mL - mR, pH = H - mT - mB;
  const bg = light ? '#fff' : '#0d1117', tc = light ? '#111' : '#e2e8f0';
  const gc = light ? '#ddd' : '#1a2030', terC = light ? '#8B7355' : '#6b7280';
  const pC = light ? '#1d4ed8' : '#3b82f6', pvC = light ? '#1e40af' : '#60a5fa';
  const crC = light ? '#93c5fd' : '#1e3a5f';
  const es = ns.estacoes;
  if (es.length < 2) return `<svg width="${W}" height="${H}"><text x="8" y="30" fill="red" font-size="10">Sem dados</text></svg>`;
  const dT = es[es.length - 1].dA;
  const eMx = Math.max(...es.map(e => e.CT)) + 1.5;
  const eMn = Math.min(...es.map(e => e.GI)) - 0.5;
  const eR = eMx - eMn;
  const xs = (d: number) => mL + (d / dT) * pW;
  const ys = (e: number) => mT + pH - ((e - eMn) / eR) * pH;
  const step = eR > 10 ? 2 : eR > 5 ? 1 : 0.5;
  const s0 = Math.ceil(eMn / step) * step;
  let gr = '';
  for (let e = s0; e <= eMx; e += step) {
    const y = ys(e);
    gr += `<line x1="${mL}" y1="${y.toFixed(1)}" x2="${W - mR}" y2="${y.toFixed(1)}" stroke="${gc}" stroke-width=".5" stroke-dasharray="3,3"/>`;
    gr += `<text x="${mL - 4}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="8" font-family="monospace" fill="${tc}" opacity=".6">${e.toFixed(1)}</text>`;
  }
  const tF = `M${xs(0).toFixed(1)},${(mT + pH).toFixed(1)} ` + es.map(e => `L${xs(e.dA).toFixed(1)},${ys(e.CT).toFixed(1)}`).join(' ') + ` L${xs(dT).toFixed(1)},${(mT + pH).toFixed(1)} Z`;
  const tP = es.map((e, i) => `${i ? 'L' : 'M'}${xs(e.dA).toFixed(1)},${ys(e.CT).toFixed(1)}`).join(' ');
  const iP = es.map((e, i) => `${i ? 'L' : 'M'}${xs(e.dA).toFixed(1)},${ys(e.GI).toFixed(1)}`).join(' ');
  const cP = es.map((e, i) => `${i ? 'L' : 'M'}${xs(e.dA).toFixed(1)},${ys(e.GS).toFixed(1)}`).join(' ');
  const pF = 'M' + es.map(e => `${xs(e.dA).toFixed(1)},${ys(e.GI).toFixed(1)}`).join(' L') + ' L' + [...es].reverse().map(e => `${xs(e.dA).toFixed(1)},${ys(e.GS).toFixed(1)}`).join(' L') + ' Z';
  let pvB = '';
  es.filter(e => e.isPV).forEach(e => {
    const x = xs(e.dA), yT = ys(e.CT), yB = ys(e.GI), pw = 7;
    pvB += `<rect x="${(x - pw / 2).toFixed(1)}" y="${yT.toFixed(1)}" width="${pw}" height="${(yB - yT).toFixed(1)}" fill="${pvC}" fill-opacity=".12" stroke="${pvC}" stroke-width="1.5"/>`;
    pvB += `<rect x="${(x - pw / 2 - 2).toFixed(1)}" y="${(yB - 3).toFixed(1)}" width="${pw + 4}" height="7" fill="${pvC}"/>`;
    pvB += `<text x="${x.toFixed(1)}" y="${(yT - 5).toFixed(1)}" text-anchor="middle" font-size="8" font-family="monospace" fill="${pvC}" font-weight="bold">${e.nome}</text>`;
    pvB += `<text x="${x.toFixed(1)}" y="${(yT - 15).toFixed(1)}" text-anchor="middle" font-size="7" font-family="monospace" fill="${tc}" opacity=".55">${e.CT.toFixed(3)}</text>`;
    pvB += `<text x="${x.toFixed(1)}" y="${(yB + 11).toFixed(1)}" text-anchor="middle" font-size="7" font-family="monospace" fill="${pvC}" opacity=".8">${e.GI.toFixed(3)}</text>`;
    pvB += `<text x="${(x + 10).toFixed(1)}" y="${((yT + yB) / 2 + 3).toFixed(1)}" font-size="7" font-family="monospace" fill="${tc}" opacity=".75">${e.PGI.toFixed(2)}m</text>`;
  });
  let sl = '';
  const pvs = es.filter(e => e.isPV);
  for (let i = 0; i < pvs.length - 1; i++) {
    const e1 = pvs[i], e2 = pvs[i + 1];
    const xm = (xs(e1.dA) + xs(e2.dA)) / 2, ym = (ys(e1.GI) + ys(e2.GI)) / 2;
    const sd = e2.dA - e1.dA, dc = sd > 0 ? ((e1.GI - e2.GI) / sd) * 1000 : 0;
    sl += `<text x="${xm.toFixed(1)}" y="${(ym + 10).toFixed(1)}" text-anchor="middle" font-size="8" font-family="monospace" fill="#f59e0b" font-weight="bold">${dc.toFixed(2)}‰</text>`;
    sl += `<text x="${xm.toFixed(1)}" y="${(ym + 22).toFixed(1)}" text-anchor="middle" font-size="7" font-family="monospace" fill="${tc}" opacity=".55">DN${e1.dn}mm ${sd.toFixed(1)}m</text>`;
  }
  let ax = '';
  es.forEach(e => {
    if (!e.isPV && !showInter) return;
    const x = xs(e.dA), yA = mT + pH;
    ax += `<line x1="${x.toFixed(1)}" y1="${yA}" x2="${x.toFixed(1)}" y2="${yA + 4}" stroke="${tc}" stroke-width="${e.isPV ? 1.5 : 0.5}" opacity=".4"/>`;
    ax += `<text x="${x.toFixed(1)}" y="${yA + 12}" text-anchor="middle" font-size="7" font-family="monospace" fill="${tc}" opacity=".65" transform="rotate(-30,${x.toFixed(1)},${yA + 12})">${e.isPV ? e.nome : e.dA.toFixed(0)}</text>`;
  });
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${W}" height="${H}" fill="${bg}"/>
  <text x="${mL}" y="14" font-size="8" font-family="monospace" fill="${tc}" font-weight="bold">PERFIL LONGITUDINAL · OS:${ns.numOS} · ${ns.pvMont}→${ns.pvJus} · DN${ns.dn}mm ${ns.mat} · ${ns.extensao}m | EV:10x | ${ns.data}</text>
  <clipPath id="cp"><rect x="${mL}" y="${mT}" width="${pW}" height="${pH}"/></clipPath>
  <g clip-path="url(#cp)">
    ${gr}
    <path d="${tF}" fill="${terC}" fill-opacity=".1"/>
    <path d="${tP}" fill="none" stroke="${terC}" stroke-width="2"/>
    <path d="${pF}" fill="${pC}" fill-opacity=".2"/>
    <path d="${cP}" fill="none" stroke="${crC}" stroke-width="1" stroke-dasharray="4,3"/>
    <path d="${iP}" fill="none" stroke="${pC}" stroke-width="2.5"/>
    ${pvB}${sl}
  </g>
  <line x1="${mL}" y1="${mT}" x2="${mL}" y2="${mT + pH}" stroke="${tc}" stroke-width=".7" opacity=".4"/>
  <line x1="${mL}" y1="${mT + pH}" x2="${W - mR}" y2="${mT + pH}" stroke="${tc}" stroke-width=".7" opacity=".4"/>
  ${ax}
  <text x="12" y="${mT + pH / 2}" font-size="9" font-family="monospace" fill="${tc}" opacity=".45" transform="rotate(-90,12,${mT + pH / 2})">Cota (m)</text>
  <text x="${mL + pW / 2}" y="${H - 5}" font-size="8" font-family="monospace" fill="${tc}" opacity=".45" text-anchor="middle">Distância (m)</text>
  <line x1="${mL}" y1="${mT - 14}" x2="${mL + 16}" y2="${mT - 14}" stroke="${terC}" stroke-width="2"/>
  <text x="${mL + 20}" y="${mT - 10}" font-size="7" font-family="monospace" fill="${tc}">Terreno (CT)</text>
  <line x1="${mL + 80}" y1="${mT - 14}" x2="${mL + 96}" y2="${mT - 14}" stroke="${pC}" stroke-width="2.5"/>
  <text x="${mL + 100}" y="${mT - 10}" font-size="7" font-family="monospace" fill="${tc}">Soleira (GI)</text>
  <line x1="${mL + 165}" y1="${mT - 14}" x2="${mL + 181}" y2="${mT - 14}" stroke="${crC}" stroke-width="1" stroke-dasharray="3,2"/>
  <text x="${mL + 185}" y="${mT - 10}" font-size="7" font-family="monospace" fill="${tc}">GS</text>
  </svg>`;
}

// localStorage helpers
const DB_PREFIX = 'cdt_';
export function dbGet<T>(key: string): T | null {
  try { const v = localStorage.getItem(DB_PREFIX + key); return v ? JSON.parse(v) : null; } catch { return null; }
}
export function dbSet(key: string, val: unknown) {
  try { localStorage.setItem(DB_PREFIX + key, JSON.stringify(val)); } catch { /* */ }
}
export function dbSize(): number {
  let total = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith(DB_PREFIX)) total += (localStorage.getItem(k) || '').length;
  }
  return Math.round(total / 1024);
}
