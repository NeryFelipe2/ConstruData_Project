// ============================================================================
// lpsEngine.ts — Last Planner System (Planejado × Executado)
// ============================================================================

import type { Trecho, LPSEntry } from '@/types/core';
import { r2 } from '@/types/core';

/** Gera entradas LPS para cada trecho × semana */
export function gerarLPS(trechos: Trecho[], semanas: string[]): LPSEntry[] {
  const entries: LPSEntry[] = [];

  for (const s of semanas) {
    const trechosSemana = trechos.filter(t => t.semanaExecucao === s);
    for (const t of trechosSemana) {
      entries.push({
        id: `LPS-${t.id}-${s}`,
        trechoId: t.id,
        semana: s,
        metroPlanejado: t.comprimento_m,
        metroExecutado: t.metrosExecutados || 0,
        custoPlanejado: t.totalComBDI,
        custoExecutado: t.acumuladoMedido || 0,
        ppc: t.comprimento_m > 0 ? r2((t.metrosExecutados || 0) / t.comprimento_m * 100) : 0,
        causaDesvio: null,
        restricao: null,
      });
    }
  }
  return entries;
}

/** Calcula PPC semanal agregado */
export function calcPPCSemanal(entries: LPSEntry[]): { semana: string; planejado: number; executado: number; ppc: number }[] {
  const porSemana = new Map<string, { plan: number; exec: number }>();
  for (const e of entries) {
    const curr = porSemana.get(e.semana) || { plan: 0, exec: 0 };
    curr.plan += e.metroPlanejado;
    curr.exec += e.metroExecutado;
    porSemana.set(e.semana, curr);
  }
  return Array.from(porSemana.entries()).map(([semana, v]) => ({
    semana,
    planejado: r2(v.plan),
    executado: r2(v.exec),
    ppc: v.plan > 0 ? r2(v.exec / v.plan * 100) : 0,
  }));
}

/** Atualiza execução real de um trecho */
export function atualizarExecucao(
  trecho: Trecho,
  metrosExec: number,
  status: Trecho['statusExec'],
  motivo?: string
): Trecho {
  trecho.metrosExecutados = metrosExec;
  trecho.pctConcluido = trecho.comprimento_m > 0 ? r2(metrosExec / trecho.comprimento_m * 100) : 0;
  trecho.statusExec = status;
  if (status === 'em_andamento' && !trecho.dataInicioReal) {
    trecho.dataInicioReal = new Date().toISOString().split('T')[0];
  }
  if (status === 'concluido') {
    trecho.dataFimReal = new Date().toISOString().split('T')[0];
    trecho.pctConcluido = 100;
    trecho.metrosExecutados = trecho.comprimento_m;
  }
  if (status === 'paralisado') {
    trecho.motivoParalisacao = motivo || null;
  }
  return trecho;
}

/** Categorias de desvio para análise Lean */
export const CAUSAS_DESVIO = [
  'Chuva / intempérie',
  'Falta de material',
  'Falta de equipe / mão de obra',
  'Problema de acesso',
  'Pendência de aprovação',
  'Interferência de rede existente',
  'Solo instável / rocha',
  'Equipamento em manutenção',
  'Outros',
];
