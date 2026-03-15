// ============================================================================
// rdoIntegration.ts — RDO → Medição → Curva S (MODULE 24)
// ============================================================================

import { getRDOs, type RDOEntry } from './rdoEngine';

export interface MedicaoMensal {
  mesRef: string;           // YYYY-MM
  numMedicao: number;
  metrosExecutados: number;
  metrosAcumulados: number;
  percentExec: number;
  valorMedido: number;
  valorAcumulado: number;
  percentFinanceiro: number;
}

export interface CurvaSPonto {
  mesRef: string;
  planejado: number;   // % acumulado
  executado: number;    // % acumulado
  desvio: number;       // executado - planejado
}

/** Gera boletim de medição a partir dos RDOs */
export function gerarMedicoesMensais(
  extensaoTotal: number,
  custoTotal: number,
  meses: string[]  // ['2026-03', '2026-04', ...]
): MedicaoMensal[] {
  const rdos = getRDOs();
  let acumMetros = 0;
  let acumValor = 0;

  return meses.map((mes, i) => {
    const rdosMes = rdos.filter(r => r.data.startsWith(mes));
    const metrosMes = rdosMes.reduce((s, r) => s + r.metrosAvancados, 0);
    acumMetros += metrosMes;
    const pctExec = extensaoTotal > 0 ? (acumMetros / extensaoTotal) * 100 : 0;
    const valorMes = custoTotal > 0 ? (metrosMes / extensaoTotal) * custoTotal : 0;
    acumValor += valorMes;

    return {
      mesRef: mes,
      numMedicao: i + 1,
      metrosExecutados: metrosMes,
      metrosAcumulados: acumMetros,
      percentExec: +pctExec.toFixed(2),
      valorMedido: +valorMes.toFixed(2),
      valorAcumulado: +acumValor.toFixed(2),
      percentFinanceiro: custoTotal > 0 ? +((acumValor / custoTotal) * 100).toFixed(2) : 0,
    };
  });
}

/** Gera Curva S (planejado vs executado) */
export function gerarCurvaS(
  medicoes: MedicaoMensal[],
  totalMeses: number,
  distribuicao: 'linear' | 'scurve' = 'scurve'
): CurvaSPonto[] {
  return medicoes.map((m, i) => {
    let planejado: number;
    if (distribuicao === 'linear') {
      planejado = ((i + 1) / totalMeses) * 100;
    } else {
      // S-curve (logistic)
      const x = (i + 1) / totalMeses;
      planejado = 100 / (1 + Math.exp(-10 * (x - 0.5)));
    }

    return {
      mesRef: m.mesRef,
      planejado: +planejado.toFixed(2),
      executado: m.percentExec,
      desvio: +(m.percentExec - planejado).toFixed(2),
    };
  });
}
