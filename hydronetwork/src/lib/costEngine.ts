// Custos SINAPI Santos/SP + BDI (Acórdão TCU 2622/2013)
import type { Trecho } from './store';
import { calcQuantitativos } from './quantEngine';

export interface SINAPIPrecos {
  tubo_dn200_m: number;
  escav_m3: number;
  reat_m3: number;
  pv_un: number;
  ramal_un: number;
  caixa_un: number;
  pavim_cim_m2: number;
  pavim_cbuq_m2: number;
  bdi_pct: number;
  prod_m_dia: number;
}

export const DEFAULT_SINAPI: SINAPIPrecos = {
  tubo_dn200_m: 200.12,
  escav_m3: 30.78,
  reat_m3: 19.98,
  pv_un: 3078.00,
  ramal_un: 850.00,
  caixa_un: 927.00,
  pavim_cim_m2: 89.00,
  pavim_cbuq_m2: 156.00,
  bdi_pct: 25,
  prod_m_dia: 6,
};

export interface CustoTrecho {
  custoTubo: number;
  custoEscav: number;
  custoReat: number;
  custoPV: number;
  custoPavim: number;
  custoTotal: number;
  custoComBDI: number;
}

export function calcCustoTrecho(t: Trecho, precos: SINAPIPrecos = DEFAULT_SINAPI): CustoTrecho {
  const q = calcQuantitativos(t);
  const bdiMult = 1 + precos.bdi_pct / 100;

  const custoTubo = t.extensao * precos.tubo_dn200_m;
  const custoEscav = q.escavacao * precos.escav_m3;
  const custoReat = q.reaterro * precos.reat_m3;
  const custoPV = precos.pv_un; // 1 PV por trecho (montante)
  const custoPavim = q.pavimentacao * precos.pavim_cim_m2;

  const custoTotal = custoTubo + custoEscav + custoReat + custoPV + custoPavim;
  const custoComBDI = custoTotal * bdiMult;

  return {
    custoTubo: +(custoTubo ?? 0).toFixed(2),
    custoEscav: +(custoEscav ?? 0).toFixed(2),
    custoReat: +(custoReat ?? 0).toFixed(2),
    custoPV: +(custoPV ?? 0).toFixed(2),
    custoPavim: +(custoPavim ?? 0).toFixed(2),
    custoTotal: +(custoTotal ?? 0).toFixed(2),
    custoComBDI: +(custoComBDI ?? 0).toFixed(2),
  };
}

export interface CurvaABCItem {
  descricao: string;
  custoTotal: number;
  pctAcum: number;
  classe: 'A' | 'B' | 'C';
}

export function calcCurvaABC(trechos: Trecho[], precos: SINAPIPrecos = DEFAULT_SINAPI): CurvaABCItem[] {
  const items = trechos.map(t => ({
    descricao: `${t.montante} \u2192 ${t.jusante} (${t.nomeRua})`,
    custoTotal: calcCustoTrecho(t, precos).custoComBDI,
    pctAcum: 0,
    classe: 'C' as const,
  }));

  items.sort((a, b) => b.custoTotal - a.custoTotal);
  const total = items.reduce((s, i) => s + i.custoTotal, 0);
  let acum = 0;
  for (const item of items) {
    acum += item.custoTotal;
    item.pctAcum = total > 0 ? +((acum / total * 100) ?? 0).toFixed(1) : 0;
    item.classe = item.pctAcum <= 80 ? 'A' : item.pctAcum <= 95 ? 'B' : 'C';
  }
  return items;
}
