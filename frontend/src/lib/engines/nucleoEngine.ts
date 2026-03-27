// ============================================================================
// nucleoEngine.ts — Motor de Núcleos (porta fiel do sabesp_santos.py v6.0)
// Lógica: terreno, urgência, rankings, heatmap, prioridades
// ============================================================================

import type { Nucleo, RawNucleo, NivelUrgencia, ConfigProjeto } from '@/types/core';
import { CONFIG_PADRAO, r2 } from '@/types/core';

// ── Tabela TERRENO (idêntica ao sabesp_santos.py) ────────────────────────
const TERRENO: Record<string, { tipo: string; dif: number; coef: number }> = {
  MORRO:     { tipo: 'Montanhoso',    dif: 5, coef: 1.40 },
  MONTE:     { tipo: 'Montanhoso',    dif: 5, coef: 1.40 },
  PENHA:     { tipo: 'Montanhoso',    dif: 4, coef: 1.35 },
  CRUZEIRO:  { tipo: 'Montanhoso',    dif: 4, coef: 1.30 },
  MARAPE:    { tipo: 'Montanhoso',    dif: 4, coef: 1.30 },
  DIQUE:     { tipo: 'Alagado/Dique', dif: 4, coef: 1.30 },
  PALAFITA:  { tipo: 'Alagado/Dique', dif: 4, coef: 1.30 },
  PANTANAL:  { tipo: 'Alagado/Dique', dif: 3, coef: 1.25 },
  NOROESTE:  { tipo: 'Urbano Denso',  dif: 3, coef: 1.15 },
  ALEMOA:    { tipo: 'Urbano Denso',  dif: 3, coef: 1.15 },
  LESTE:     { tipo: 'Urbano Misto',  dif: 2, coef: 1.10 },
  'SAO BENTO':  { tipo: 'Urbano Misto',  dif: 2, coef: 1.05 },
  PROGRESSO: { tipo: 'Urbano Misto',  dif: 2, coef: 1.05 },
  CANELEIRA: { tipo: 'Urbano',        dif: 2, coef: 1.08 },
};

// ── Cores do heatmap ─────────────────────────────────────────────────────
const CORES_URGENCIA: Record<NivelUrgencia, string> = {
  'Sem dados': '#AAAAAA',
  'Baixo':     '#00C853',
  'Medio':     '#FFD600',
  'Alto':      '#FF6D00',
  'Critico':   '#D50000',
};

// ── Limites de urgência (dias) ───────────────────────────────────────────
const URG_BAIXO = 30;
const URG_MEDIO = 90;
const URG_ALTO = 180;

/** Detecta tipo de terreno pelo nome/setor do núcleo */
function detectarTerreno(nome: string, setor: string): { tipo: string; dif: number; coef: number } {
  const txt = `${setor} ${nome}`.toUpperCase();
  for (const [key, val] of Object.entries(TERRENO)) {
    if (txt.includes(key)) return val;
  }
  return { tipo: 'Urbano', dif: 2, coef: 1.10 };
}

/** Calcula todos os atributos de um núcleo (porta do sabesp_santos.py calcular()) */
export function calcularNucleo(raw: Partial<Nucleo>, cfg: ConfigProjeto = CONFIG_PADRAO): Nucleo {
  const la = raw.ligAgua || 0;
  const le = raw.ligEsgoto || 0;
  const lt = la + le;

  const terreno = detectarTerreno(raw.nome || '', raw.setor || '');

  const ea = la * cfg.metrosPorLigacao;
  const ee = le * cfg.metrosPorLigacao;
  const et = ea + ee;
  const mr = et * terreno.coef;

  // Volumes
  const ve = mr * 0.75 * 1.75; // larg_vala × prof_vala
  const vr = ve * 0.72;
  const npv = et > 0 ? Math.max(1, Math.round(et / 16)) : 0;
  const ap = mr * 1.20;

  // Custos (idêntico ao sabesp_santos.py)
  const P = cfg.precos;
  const ca   = ea * P.tubo_dn200_m;
  const ces  = ee * P.tubo_dn200_m;
  const cev  = ve * P.escav_m3;
  const cre  = vr * P.reat_m3;
  const cpv  = npv * P.pv_un;
  const cra  = la * P.ramal_agua_un;
  const cres = le * P.ramal_esgoto_un;
  const cki  = lt * P.caixa_insp_un * 0.5;
  const pCim = cfg.pavimentacao?.pctCimento ?? 0.87;
  const pCBUQ = cfg.pavimentacao?.pctCBUQ ?? 0.13;
  const cpav = ap * pCim * P.pavim_cimento_m2 + ap * pCBUQ * P.pavim_cbuq_m2;
  const cfix = P.mobilizacao;

  const sub = ca + ces + cev + cre + cpv + cra + cres + cki + cpav + cfix;
  const bdi = sub * cfg.bdiPercent / 100;
  const tot = sub + bdi;

  const dias = mr > 0 ? mr / cfg.produtividade_m_dia : 0;
  const eq30 = dias > 0 ? Math.ceil(dias / 30) : 0;

  // Urgência
  let urgencia: NivelUrgencia;
  if (lt === 0 || dias === 0) urgencia = 'Sem dados';
  else if (dias <= URG_BAIXO) urgencia = 'Baixo';
  else if (dias <= URG_MEDIO) urgencia = 'Medio';
  else if (dias <= URG_ALTO) urgencia = 'Alto';
  else urgencia = 'Critico';

  return {
    tag: raw.tag || '',
    nome: raw.nome || '',
    setor: raw.setor || '',
    municipio: raw.municipio || 'SANTOS',
    tipoTerreno: terreno.tipo as any,
    dificuldade: terreno.dif,
    coeficiente: terreno.coef,
    ligAgua: la,
    ligEsgoto: le,
    ligTotal: lt,
    domicilios: raw.domicilios || le,
    extAgua_m: r2(ea),
    extEsgoto_m: r2(ee),
    extTotal_m: r2(et),
    metragemReal_m: r2(mr),
    volEscavacao_m3: r2(ve),
    volReaterro_m3: r2(vr),
    numPVs: npv,
    areaPavim_m2: r2(ap),
    custoRedeAgua: r2(ca),
    custoRedeEsgoto: r2(ces),
    custoEscavacao: r2(cev),
    custoReaterro: r2(cre),
    custoPVs: r2(cpv),
    custoRamaisAgua: r2(cra),
    custoRamaisEsgoto: r2(cres),
    custoCaixas: r2(cki),
    custoPavimento: r2(cpav),
    custoFixo: r2(cfix),
    custoSubtotal: r2(sub),
    custoBDI: r2(bdi),
    custoTotal: r2(tot),
    custoPorMetro: mr > 0 ? r2(tot / mr) : 0,
    custoPorLigacao: lt > 0 ? r2(tot / lt) : 0,
    eficiencia: tot > 0 ? r2(lt / tot * 1000) : 0,
    diasNecessarios: r2(dias),
    semanas: r2(dias / 5),
    meses: r2(dias / cfg.duMes),
    equipes30d: eq30,
    dataInicio: '',
    dataFim: '',
    urgencia,
    corHeatmap: CORES_URGENCIA[urgencia],
    prioridade: 'Sem dados',
    rankCusto: 0,
    rankLigacoes: 0,
    rankTempo: 0,
    pctDoTotal: 0,
  };
}

/** Calcula rankings e prioridades para array de núcleos (porta do sabesp_santos.py rankings()) */
export function calcRankingsNucleos(nucleos: Nucleo[], cfg: ConfigProjeto = CONFIG_PADRAO): Nucleo[] {
  const ativos = nucleos.filter(n => n.ligTotal > 0);
  const tc = ativos.reduce((s, n) => s + n.custoTotal, 0);
  const al = ativos.length > 0 ? ativos.reduce((s, n) => s + n.ligTotal, 0) / ativos.length : 0;
  const ae = ativos.length > 0 ? ativos.reduce((s, n) => s + n.eficiencia, 0) / ativos.length : 0;

  // Rankings
  const byCusto = [...ativos].sort((a, b) => b.custoTotal - a.custoTotal);
  const byLig = [...ativos].sort((a, b) => b.ligTotal - a.ligTotal);
  const byTempo = [...ativos].sort((a, b) => b.diasNecessarios - a.diasNecessarios);

  const rkC = new Map(byCusto.map((n, i) => [n.tag, i + 1]));
  const rkL = new Map(byLig.map((n, i) => [n.tag, i + 1]));
  const rkT = new Map(byTempo.map((n, i) => [n.tag, i + 1]));

  // Cronograma sequencial (maior primeiro)
  let cursor = new Date(cfg.dataInicio + 'T00:00:00');
  for (const n of byLig) {
    n.dataInicio = `${String(cursor.getDate()).padStart(2, '0')}/${String(cursor.getMonth() + 1).padStart(2, '0')}/${cursor.getFullYear()}`;
    cursor.setDate(cursor.getDate() + Math.max(1, Math.round(n.diasNecessarios)));
    n.dataFim = `${String(cursor.getDate()).padStart(2, '0')}/${String(cursor.getMonth() + 1).padStart(2, '0')}/${cursor.getFullYear()}`;
  }

  // Atribuir a todos
  for (const n of nucleos) {
    n.rankCusto = rkC.get(n.tag) || 0;
    n.rankLigacoes = rkL.get(n.tag) || 0;
    n.rankTempo = rkT.get(n.tag) || 0;
    n.pctDoTotal = tc > 0 ? r2(n.custoTotal / tc * 100) : 0;

    if (n.eficiencia > ae && n.ligTotal > al) n.prioridade = 'Alta';
    else if (n.eficiencia > ae / 2 || n.ligTotal > al / 2) n.prioridade = 'Media';
    else if (n.ligTotal > 0) n.prioridade = 'Baixa';
    else n.prioridade = 'Sem dados';
  }

  return nucleos;
}

/** Processa array completo de RawNucleo → Nucleo[] calculados com rankings */
export function processarNucleos(raws: RawNucleo[], cfg: ConfigProjeto = CONFIG_PADRAO): Nucleo[] {
  const nucleos = raws.map(raw => calcularNucleo({
    tag: raw.tag, nome: raw.nome, setor: raw.setor,
    municipio: raw.municipio || 'SANTOS',
    ligAgua: raw.ligAgua, ligEsgoto: raw.ligEsgoto,
    domicilios: raw.domicilios,
  }, cfg));

  return calcRankingsNucleos(nucleos, cfg);
}

/** Gera dados do mapa de calor (urgência × custo × equipes) */
export function gerarHeatmapData(nucleos: Nucleo[]): { nivel: NivelUrgencia; nucleos: number; ligacoes: number; custo: number; equipes: number }[] {
  const niveis: NivelUrgencia[] = ['Critico', 'Alto', 'Medio', 'Baixo', 'Sem dados'];
  return niveis.map(nivel => {
    const grupo = nucleos.filter(n => n.urgencia === nivel);
    return {
      nivel,
      nucleos: grupo.length,
      ligacoes: grupo.reduce((s, n) => s + n.ligTotal, 0),
      custo: r2(grupo.reduce((s, n) => s + n.custoTotal, 0)),
      equipes: grupo.reduce((s, n) => s + n.equipes30d, 0),
    };
  });
}
