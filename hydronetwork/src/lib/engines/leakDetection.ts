// ============================================================================
// leakDetection.ts — Detecção de Vazamentos (MODULE 16)
// Vazão mínima noturna, balanço hídrico, ILI, DMC
// ============================================================================

export interface WaterBalance {
  volumeDisponibilizado_m3: number;    // entrada no sistema
  consumoAutorizado_m3: number;        // medido + estimado
  consumoNaoAutorizado_m3: number;     // fraudes + erros
  perdasReais_m3: number;              // vazamentos
  perdasAparentes_m3: number;          // submedição
  aguaNaoFaturada_m3: number;
  indicePerdasTotais: number;          // % do disponibilizado
}

export interface LeakIndicators {
  ili: number;                // Infrastructure Leakage Index (ILI = CARL/UARL)
  carl_m3dia: number;        // Current Annual Real Losses (m³/dia)
  uarl_m3dia: number;        // Unavoidable Annual Real Losses (m³/dia)
  vazaoMinNoturna_ls: number;
  fatorNoiteDia: number;     // FND (tipicamente 1.1 a 1.3)
  perdaLinear_m3kmdia: number;
  classificacao: 'A' | 'B' | 'C' | 'D';
  alertas: string[];
}

/** UARL (Lambert): UARL = (18 * Lm + 0.8 * Nc + 25 * Lp) * P / 1000 */
export function calcularUARL(
  Lm_km: number,    // extensão de rede (km)
  Nc: number,       // número de ligações
  Lp_m: number,     // comprimento médio ramal (m)
  P_mca: number     // pressão média (mca)
): number {
  return (18 * Lm_km + 0.8 * Nc + 25 * Lp_m * Nc / 1000) * P_mca / 1000;
}

/** ILI = CARL / UARL */
export function calcularILI(carl_m3dia: number, uarl_m3dia: number): number {
  return uarl_m3dia > 0 ? carl_m3dia / uarl_m3dia : 999;
}

/** Classificação ILI (World Bank) */
export function classificarILI(ili: number): 'A' | 'B' | 'C' | 'D' {
  if (ili <= 2) return 'A';      // Países desenvolvidos, bem gerenciado
  if (ili <= 4) return 'B';      // Potencial para melhoria
  if (ili <= 8) return 'C';      // Gestão deficiente
  return 'D';                     // Recursos desperdiçados
}

/** Balanço hídrico IWA */
export function calcularBalancoHidrico(
  volumeEntrada_m3: number,
  consumoMedido_m3: number,
  consumoEstimado_m3: number,
  volumeExportado_m3: number = 0
): WaterBalance {
  const consumoAutorizado = consumoMedido + consumoEstimado + volumeExportado;
  const aguaNaoFaturada = volumeEntrada_m3 - consumoAutorizado;
  const perdasAparentes = aguaNaoFaturada * 0.3; // estimativa 30% das perdas
  const perdasReais = aguaNaoFaturada * 0.7;
  const consumoNaoAutorizado = aguaNaoFaturada * 0.05;

  return {
    volumeDisponibilizado_m3: volumeEntrada_m3,
    consumoAutorizado_m3: consumoAutorizado,
    consumoNaoAutorizado_m3: consumoNaoAutorizado,
    perdasReais_m3: perdasReais,
    perdasAparentes_m3: perdasAparentes,
    aguaNaoFaturada_m3: aguaNaoFaturada,
    indicePerdasTotais: volumeEntrada_m3 > 0 ? (aguaNaoFaturada / volumeEntrada_m3) * 100 : 0,
  };
}

export const DEFAULT_LEAK_SCENARIOS = [
  { id: 'S1', nome: 'Setor Centro', extensaoRede_km: 12, numLigacoes: 850, pressaoMedia_mca: 25, vazaoMin_ls: 8.5 },
  { id: 'S2', nome: 'Setor Norte', extensaoRede_km: 8, numLigacoes: 520, pressaoMedia_mca: 20, vazaoMin_ls: 5.2 },
];
export type LeakScenario = typeof DEFAULT_LEAK_SCENARIOS[0];
export const simularVazamento = simularCenario;
export function simularCenario(s: LeakScenario) { return analisarVazaoMinNoturna(s.vazaoMin_ls, s.numLigacoes, s.extensaoRede_km, s.pressaoMedia_mca); }
export function calcularCustoPerda(carl_m3dia: number, tarifaM3: number = 5.50) { return carl_m3dia * 365 * tarifaM3; }

/** Análise de vazão mínima noturna */
export function analisarVazaoMinNoturna(
  vazaoMin_ls: number,     // vazão mínima noturna medida (L/s)
  numLigacoes: number,
  extensaoRede_km: number,
  pressaoMedia_mca: number
): LeakIndicators {
  const alertas: string[] = [];
  const fnd = 1.15; // fator noite-dia padrão
  const carl = vazaoMin_ls * 3.6 * 24 / 1000; // m³/dia
  const uarl = calcularUARL(extensaoRede_km, numLigacoes, 8, pressaoMedia_mca);
  const ili = calcularILI(carl, uarl);
  const classificacao = classificarILI(ili);
  const perdaLinear = extensaoRede_km > 0 ? carl / extensaoRede_km : 0;

  if (ili > 4) alertas.push(`ILI = ${(ili ?? 0).toFixed(1)} — classe ${classificacao} (acima do recomendado)`);
  if (perdaLinear > 10) alertas.push(`Perda linear ${(perdaLinear ?? 0).toFixed(1)} m³/km/dia — acima do aceitavel`);

  return { ili, carl_m3dia: carl, uarl_m3dia: uarl, vazaoMinNoturna_ls: vazaoMin_ls, fatorNoiteDia: fnd, perdaLinear_m3kmdia: perdaLinear, classificacao, alertas };
}
