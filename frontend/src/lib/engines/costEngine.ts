// ============================================================================
// costEngine.ts — Motor de Custos (SINAPI/SABESP + BDI TCU)
// Porta: costDatabase.ts (nery-main) + ConstruData_v15 aba ORCAMENTO/SINAPI
// Referência: Acórdão TCU 2622/2013
// ============================================================================

import type { Trecho, ConfigProjeto } from '@/types/core';
import { CONFIG_PADRAO, r2 } from '@/types/core';

/** Composição BDI padrão TCU (Acórdão 2622/2013) */
export const BDI_COMPOSICAO = {
  AC: { nome: 'Administração Central', pct: 8.0 },
  SG: { nome: 'Seguro e Garantias', pct: 0.7 },
  RI: { nome: 'Risco e Imprevistos', pct: 2.0 },
  DF: { nome: 'Despesas Financeiras', pct: 5.5 },
  L:  { nome: 'Lucro', pct: 8.5 },
};

/** Tabela SINAPI SP Jan/2025 — preços de referência */
export const SINAPI_SP_2025 = [
  { codigo: '74125/003', descricao: 'Tubo PVC rígido esgoto DN 200mm', un: 'm', preco: 200.12, faixa: '0-1m' },
  { codigo: '74100/001', descricao: 'Escavação vala prof 0-1,5m mec', un: 'm³', preco: 30.78, faixa: '0-1.5m' },
  { codigo: '74100/002', descricao: 'Escavação vala prof 1,5-3m mec', un: 'm³', preco: 38.45, faixa: '1.5-3m' },
  { codigo: '74100/003', descricao: 'Escavação vala prof 3-4,5m mec', un: 'm³', preco: 45.20, faixa: '3-4.5m' },
  { codigo: '74090/002', descricao: 'Reaterro compactado manual', un: 'm³', preco: 19.98, faixa: '—' },
  { codigo: '74145/001', descricao: 'Poço de visita concreto DN 1200', un: 'un', preco: 3078.00, faixa: '—' },
  { codigo: '73887/003', descricao: 'Ramal predial água DN 20mm', un: 'un', preco: 650.00, faixa: '—' },
  { codigo: '73887/004', descricao: 'Ramal predial esgoto DN 100mm', un: 'un', preco: 850.00, faixa: '—' },
  { codigo: '73955/001', descricao: 'Caixa de inspeção (ligação)', un: 'un', preco: 1854.00, faixa: '—' },
  { codigo: '72945/001', descricao: 'Pavimentação cimento m²', un: 'm²', preco: 89.00, faixa: '—' },
  { codigo: '72946/001', descricao: 'Pavimentação CBUQ m²', un: 'm²', preco: 156.00, faixa: '—' },
  { codigo: '73948/001', descricao: 'BGS base estabilizada', un: 'm³', preco: 85.00, faixa: '—' },
  { codigo: '73949/001', descricao: 'CBUQ camada rolamento', un: 'm³', preco: 320.00, faixa: '—' },
  { codigo: '74050/001', descricao: 'Escoramento metálico', un: 'm²', preco: 18.50, faixa: '—' },
  { codigo: '74060/001', descricao: 'Lastro areia', un: 'm³', preco: 85.00, faixa: '—' },
  { codigo: '74061/001', descricao: 'Brita para dreno', un: 'm³', preco: 95.00, faixa: '—' },
];

/** Retorna preço de escavação baseado na faixa de profundidade */
function precoEscavacao(profMedia: number, precoBase: number): number {
  if (profMedia <= 1.5) return precoBase;
  if (profMedia <= 3.0) return precoBase * 1.25; // faixa 2
  if (profMedia <= 4.5) return precoBase * 1.47; // faixa 3
  return precoBase * 1.70; // profundidade > 4.5m
}

/** Calcula custos para todos os trechos */
export function calcCustosTrechos(trechos: Trecho[], cfg: ConfigProjeto = CONFIG_PADRAO): Trecho[] {
  const pr = cfg.precos;
  const bdiPct = cfg.bdiPercent;

  // Calcular custo total do projeto para percentuais
  let custoTotalProjeto = 0;

  for (const t of trechos) {
    const L = t.comprimento_m;
    const profMed = t.profMedia_m || 1.75;

    // ── Tubo ──
    t.custoTubo = r2(L * pr.tubo_dn200_m);

    // ── Escavação (preço varia com profundidade) ──
    const precoEsc = precoEscavacao(profMed, pr.escav_m3);
    t.custoEscavacao = r2(t.escavacao_m3 * precoEsc);

    // ── Reaterro ──
    t.custoReaterro = r2(t.reaterro_m3 * pr.reat_m3);

    // ── PV ──
    t.custoPV = r2(t.numPVs * pr.pv_un);

    // ── Pavimentação ──
    t.custoPavimentacao = r2(
      t.asfalto_m2 * pr.pavim_cbuq_m2 +
      t.passeio_m2 * pr.pavim_cimento_m2 +
      t.bgs_m3 * 85 +
      t.cbuq_m3 * 320
    );

    // ── Ramais ──
    t.custoRamalAgua = r2(t.valaCompartilhada ? pr.ramal_agua_un : 0);
    t.custoRamalEsgoto = r2(pr.ramal_esgoto_un);

    // ── Caixa de inspeção ──
    t.custoCaixaInspecao = r2(pr.caixa_insp_un);

    // ── Mobilização (rateio) ──
    t.custoMobilizacao = 0; // será rateado depois

    // ── Subtotal ──
    t.subtotalSemBDI = r2(
      t.custoTubo + t.custoEscavacao + t.custoReaterro +
      t.custoPV + t.custoPavimentacao +
      t.custoRamalAgua + t.custoRamalEsgoto + t.custoCaixaInspecao
    );

    // ── BDI ──
    t.bdiPercent = bdiPct;
    t.valorBDI = r2(t.subtotalSemBDI * bdiPct / 100);
    t.totalComBDI = r2(t.subtotalSemBDI + t.valorBDI);

    custoTotalProjeto += t.totalComBDI;
  }

  // Rateia mobilização e calcula percentuais
  const mobPorTrecho = trechos.length > 0 ? pr.mobilizacao / trechos.length : 0;
  for (const t of trechos) {
    t.custoMobilizacao = r2(mobPorTrecho);
    t.subtotalSemBDI = r2(t.subtotalSemBDI + mobPorTrecho);
    t.valorBDI = r2(t.subtotalSemBDI * bdiPct / 100);
    t.totalComBDI = r2(t.subtotalSemBDI + t.valorBDI);
    t.percentDoTotal = custoTotalProjeto > 0 ? r2(t.totalComBDI / custoTotalProjeto * 100) : 0;
  }

  return trechos;
}

/** Gera curva ABC (materiais/serviços que representam 80% do custo) */
export function curvaABC(trechos: Trecho[]): { servico: string; total: number; pct: number; acc: number; classe: string }[] {
  const totais: Record<string, number> = {
    'Tubo': 0, 'Escavação': 0, 'Reaterro': 0, 'PV': 0,
    'Pavimentação': 0, 'Ramal Água': 0, 'Ramal Esgoto': 0,
    'Caixa Inspeção': 0, 'Mobilização': 0,
  };
  for (const t of trechos) {
    totais['Tubo'] += t.custoTubo;
    totais['Escavação'] += t.custoEscavacao;
    totais['Reaterro'] += t.custoReaterro;
    totais['PV'] += t.custoPV;
    totais['Pavimentação'] += t.custoPavimentacao;
    totais['Ramal Água'] += t.custoRamalAgua;
    totais['Ramal Esgoto'] += t.custoRamalEsgoto;
    totais['Caixa Inspeção'] += t.custoCaixaInspecao;
    totais['Mobilização'] += t.custoMobilizacao;
  }

  const total = Object.values(totais).reduce((a, b) => a + b, 0);
  const sorted = Object.entries(totais).sort((a, b) => b[1] - a[1]);

  let acc = 0;
  return sorted.map(([servico, val]) => {
    const pct = total > 0 ? val / total * 100 : 0;
    acc += pct;
    return { servico, total: r2(val), pct: r2(pct), acc: r2(acc), classe: acc <= 80 ? 'A' : acc <= 95 ? 'B' : 'C' };
  });
}
