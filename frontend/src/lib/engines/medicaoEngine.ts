// ============================================================================
// medicaoEngine.ts — Motor de Medição
// Porta: Planejamento_1000Lig abas MEDICAO_MENSAL + MEDICAO_FICTICIA
// ============================================================================

import type { Trecho, MedicaoTrecho, MedicaoContratual } from '@/types/core';
import { r2 } from '@/types/core';

/** Gera medições mensais para todos os trechos baseado no cronograma */
export function calcMedicaoMensal(trechos: Trecho[], numMeses: number = 9): Trecho[] {
  // Agrupar trechos por mês de execução
  const meses: string[] = [];
  const baseDate = trechos.length > 0 ? new Date(trechos[0].dataInicioPlan + 'T00:00:00') : new Date();

  for (let i = 0; i < numMeses; i++) {
    const d = new Date(baseDate);
    d.setMonth(d.getMonth() + i);
    const nomesMes = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
    meses.push(`${nomesMes[d.getMonth()]}/${d.getFullYear()}`);
  }

  for (const t of trechos) {
    const dtIni = new Date(t.dataInicioPlan + 'T00:00:00');
    const dtFim = new Date(t.dataFimPlan + 'T00:00:00');
    const duracao = Math.max(1, (dtFim.getTime() - dtIni.getTime()) / (1000 * 60 * 60 * 24));

    t.medicoes = [];
    let acumulado = 0;

    for (let m = 0; m < meses.length; m++) {
      const mesDate = new Date(baseDate);
      mesDate.setMonth(mesDate.getMonth() + m);
      const mesIni = new Date(mesDate.getFullYear(), mesDate.getMonth(), 1);
      const mesFim = new Date(mesDate.getFullYear(), mesDate.getMonth() + 1, 0);

      // Calcular sobreposição entre período do trecho e o mês
      const overIni = Math.max(dtIni.getTime(), mesIni.getTime());
      const overFim = Math.min(dtFim.getTime(), mesFim.getTime());
      const overDias = Math.max(0, (overFim - overIni) / (1000 * 60 * 60 * 24));

      if (overDias > 0) {
        const frac = overDias / duracao;
        const valor = r2(t.totalComBDI * frac);
        acumulado += valor;

        const med: MedicaoTrecho = {
          id: `MED-${t.id}-${m + 1}`,
          trechoId: t.id,
          mesRef: meses[m],
          numMedicao: m + 1,
          quantidadeMedida: r2(t.comprimento_m * frac),
          valorMedido: valor,
          acumulado: r2(acumulado),
          percentExec: r2(acumulado / t.totalComBDI * 100),
          saldo: r2(t.totalComBDI - acumulado),
          aprovado: false,
          dataAprovacao: null,
        };
        t.medicoes.push(med);
      }
    }

    t.acumuladoMedido = r2(acumulado);
    t.saldoAMedir = r2(Math.max(0, t.totalComBDI - acumulado));
    t.percentMedido = t.totalComBDI > 0 ? r2(acumulado / t.totalComBDI * 100) : 0;
  }

  return trechos;
}

/** Gera medição contratual no formato SABESP (planilha de itens) */
export function gerarMedicaoContratual(trechos: Trecho[], meses: string[]): MedicaoContratual[] {
  const itens: MedicaoContratual[] = [];

  // Item: Rede de esgoto (tubo + escavação + reaterro)
  const totalRede = trechos.reduce((s, t) => s + t.custoTubo + t.custoEscavacao + t.custoReaterro, 0);
  const extTotal = trechos.reduce((s, t) => s + t.comprimento_m, 0);

  itens.push(criarItemContratual(
    '2010104', 'ASSENT MAN REDE ESG PVC DN200 ATE 2 SF', 'M',
    extTotal, totalRede / (extTotal || 1), trechos, meses, 'comprimento_m'
  ));

  // Item: PVs
  const totalPVs = trechos.reduce((s, t) => s + t.numPVs, 0);
  const custoPVTotal = trechos.reduce((s, t) => s + t.custoPV, 0);

  itens.push(criarItemContratual(
    '2020101', 'PV CONCRETO DN 1200mm', 'UN',
    totalPVs, custoPVTotal / (totalPVs || 1), trechos, meses, 'numPVs'
  ));

  // Item: Pavimentação
  const totalPav = trechos.reduce((s, t) => s + t.asfalto_m2 + t.passeio_m2, 0);
  const custoPavTotal = trechos.reduce((s, t) => s + t.custoPavimentacao, 0);

  itens.push(criarItemContratual(
    '3010101', 'RECOMPOSIÇÃO PAVIMENTO', 'M2',
    totalPav, custoPavTotal / (totalPav || 1), trechos, meses, 'asfalto_m2'
  ));

  // Item: Ramais esgoto
  const totalRamais = trechos.reduce((s, t) => s + t.numRamais, 0);
  const custoRamaisTotal = trechos.reduce((s, t) => s + t.custoRamalEsgoto, 0);

  itens.push(criarItemContratual(
    '2030101', 'RAMAL PREDIAL ESGOTO DN 100mm', 'UN',
    totalRamais, custoRamaisTotal / (totalRamais || 1), trechos, meses, 'numRamais'
  ));

  return itens;
}

function criarItemContratual(
  item: string, descricao: string, unidade: string,
  qtdTotal: number, precoUnit: number,
  trechos: Trecho[], meses: string[],
  campoQtd: keyof Trecho
): MedicaoContratual {
  const totalItem = r2(qtdTotal * precoUnit);
  let qtdAcc = 0;

  const medicoesMensais = meses.map(mes => {
    const trechosMes = trechos.filter(t => t.medicoes.some(m => m.mesRef === mes));
    const qtdMes = trechosMes.reduce((s, t) => {
      const frac = t.medicoes.find(m => m.mesRef === mes);
      if (!frac) return s;
      const val = Number(t[campoQtd]) || 0;
      return s + val * (frac.quantidadeMedida / t.comprimento_m);
    }, 0);
    qtdAcc += qtdMes;
    return { mes, qtd: r2(qtdMes), valor: r2(qtdMes * precoUnit), saldo: r2(qtdTotal - qtdAcc) };
  });

  return { item, descricao, nPreco: item, unidade, qtdTotal: r2(qtdTotal), precoUnit: r2(precoUnit), totalItem, medicoesMensais, qtdAcumulada: r2(qtdAcc) };
}
