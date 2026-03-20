// ============================================================================
// transientSimulation.ts — Transientes Hidráulicos (MODULE 14)
// Golpe de aríete, Joukowski, envoltória de pressões
// ============================================================================

const G = 9.81;
const RHO = 998; // kg/m³

export interface TransientParams {
  L_m: number;        // comprimento do trecho
  D_m: number;        // diâmetro interno
  e_m: number;        // espessura da parede do tubo
  E_tubo_Pa: number;  // módulo de elasticidade do tubo (PVC ~3e9, Aço ~200e9)
  V0_ms: number;      // velocidade inicial do escoamento
  tipo: 'fechamento_instantaneo' | 'fechamento_lento' | 'partida_bomba' | 'parada_bomba';
  tempoFechamento_s?: number;  // para fechamento lento
}

export interface TransientResult {
  celeridade_ms: number;        // velocidade da onda
  sobrepressao_mca: number;     // Joukowski
  subpressao_mca: number;
  pressaoMax_mca: number;
  pressaoMin_mca: number;
  tempoReflexao_s: number;      // 2L/a
  classeResistencia: string;
  alertas: string[];
}

/** Celeridade da onda (Allievi): a = √(Ev/ρ) / √(1 + (Ev*D)/(E*e)) */
export function calcularCeleridade(D_m: number, e_m: number, E_tubo_Pa: number): number {
  const Ev = 2.19e9; // módulo volumétrico da água (Pa)
  const K = Ev / RHO;
  const C1 = (Ev * D_m) / (E_tubo_Pa * e_m);
  return Math.sqrt(K / (1 + C1));
}

/** Joukowski: ΔH = a * ΔV / g */
export function joukowski(a_ms: number, deltaV_ms: number): number {
  return (a_ms * Math.abs(deltaV_ms)) / G;
}

/** Cálculo completo de transiente */
export function calcularTransiente(params: TransientParams, pressaoEstatica_mca: number): TransientResult {
  const { L_m, D_m, e_m, E_tubo_Pa, V0_ms, tipo, tempoFechamento_s } = params;
  const alertas: string[] = [];

  const a = calcularCeleridade(D_m, e_m, E_tubo_Pa);
  const Tc = 2 * L_m / a; // tempo de reflexão

  let deltaH: number;
  if (tipo === 'fechamento_instantaneo' || (tempoFechamento_s !== undefined && tempoFechamento_s <= Tc)) {
    deltaH = joukowski(a, V0_ms);
    if (tempoFechamento_s !== undefined && tempoFechamento_s <= Tc) {
      alertas.push(`Fechamento rapido (Tf=${(tempoFechamento_s ?? 0).toFixed(2)}s <= Tc=${(Tc ?? 0).toFixed(2)}s) — golpe total`);
    }
  } else if (tempoFechamento_s !== undefined && tempoFechamento_s > Tc) {
    // Michaud: ΔH = 2LV/(gTf)
    deltaH = (2 * L_m * V0_ms) / (G * tempoFechamento_s);
    alertas.push(`Fechamento lento (Tf=${(tempoFechamento_s ?? 0).toFixed(2)}s > Tc=${(Tc ?? 0).toFixed(2)}s) — golpe atenuado`);
  } else {
    deltaH = joukowski(a, V0_ms);
  }

  const sobrepressao = deltaH;
  const subpressao = -deltaH;
  const pressaoMax = pressaoEstatica_mca + sobrepressao;
  const pressaoMin = pressaoEstatica_mca + subpressao;

  if (pressaoMin < 0) alertas.push(`Subpressao negativa: ${(pressaoMin ?? 0).toFixed(1)} mca — risco de cavitacao/colapso`);
  if (pressaoMax > pressaoEstatica_mca * 2) alertas.push(`Sobrepressao > 2x estatica: ${(pressaoMax ?? 0).toFixed(1)} mca`);

  // Classe de resistência do tubo
  let classe = 'PN 6';
  if (pressaoMax > 60) classe = 'PN 10';
  if (pressaoMax > 100) classe = 'PN 16';
  if (pressaoMax > 160) classe = 'PN 25';

  return { celeridade_ms: a, sobrepressao_mca: sobrepressao, subpressao_mca: subpressao, pressaoMax_mca: pressaoMax, pressaoMin_mca: pressaoMin, tempoReflexao_s: Tc, classeResistencia: classe, alertas };
}

/** Default pipes for demo */
export const DEFAULT_TRANSIENT_PIPES = [
  { id: 'P1', L_m: 500, D_m: 0.3, e_m: 0.01, E_tubo_Pa: 3e9, V0_ms: 2.0 },
  { id: 'P2', L_m: 800, D_m: 0.4, e_m: 0.012, E_tubo_Pa: 3e9, V0_ms: 1.5 },
];

export type TransientPipe = { id: string; L_m: number; D_m: number; e_m: number; E_tubo_Pa: number; V0_ms: number };
export type TransientNode = { id: string; elevation: number; pressure: number };
export type TransientConfig = { tipo: TransientParams['tipo']; tempoFechamento_s?: number };
export const DEFAULT_TRANSIENT_NODES = [{ id: 'N1', elevation: 100, pressure: 50 }, { id: 'N2', elevation: 95, pressure: 45 }];
export const DEFAULT_TRANSIENT_CONFIG: TransientConfig = { tipo: 'fechamento_instantaneo' };
export function recomendarProtecao(result: TransientResult): string[] { const recs: string[] = []; if (result.pressaoMin_mca < 0) recs.push('Ventosa de duplo efeito'); if (result.sobrepressao_mca > 50) recs.push('Valvula de alivio'); if (result.sobrepressao_mca > 100) recs.push('Torre de equilibrio'); return recs.length > 0 ? recs : ['Nenhuma protecao adicional necessaria']; }
export function joukowsky(a: number, dv: number) { return joukowski(a, dv); }

export function simularTransiente(pipe: TransientPipe, pressaoEst: number = 50, tipo: TransientParams['tipo'] = 'fechamento_instantaneo') {
  return calcularTransiente({ ...pipe, tipo }, pressaoEst);
}

/** Módulos de elasticidade por material (Pa) */
export const E_MATERIAIS: Record<string, number> = {
  'PVC': 3.0e9, 'PEAD': 0.8e9, 'Aço': 200e9,
  'Ferro Fundido': 100e9, 'Concreto': 25e9, 'Fibrocimento': 24e9,
};
