// ============================================================================
// DEPRECATED — Re-exports from unified projectSchedule engine
// This file is kept for backward compatibility only.
// ============================================================================

import type { Trecho } from './store';
import { DEFAULT_SINAPI } from './costEngine';

// Re-export GanttItem type (simplified version used by CronogramaPage and ProducaoPage)
export interface GanttItem {
  id: string;
  trecho: string;
  rua: string;
  extensao: number;
  duracao: number; // dias
  semanaInicio: number;
  semanaFim: number;
  equipe: string;
}

export interface LPSItem {
  semana: number;
  planejado: number; // metros
  executado: number;
  ppc: number; // %
}

export function calcCronograma(
  trechos: Trecho[],
  prodMDia: number = DEFAULT_SINAPI.prod_m_dia,
  numEquipes: number = 2
): GanttItem[] {
  const items: GanttItem[] = [];
  const equipeDias: number[] = new Array(numEquipes).fill(0);

  for (let i = 0; i < trechos.length; i++) {
    const t = trechos[i];
    const duracao = Math.ceil(t.extensao / prodMDia);

    const eqIdx = equipeDias.indexOf(Math.min(...equipeDias));
    const diaInicio = equipeDias[eqIdx];
    const diaFim = diaInicio + duracao;
    equipeDias[eqIdx] = diaFim;

    items.push({
      id: t.id || `T-${String(i + 1).padStart(3, '0')}`,
      trecho: `${t.montante} \u2192 ${t.jusante}`,
      rua: t.nomeRua,
      extensao: t.extensao,
      duracao,
      semanaInicio: Math.floor(diaInicio / 5) + 1,
      semanaFim: Math.floor(diaFim / 5) + 1,
      equipe: `Equipe ${eqIdx + 1}`,
    });
  }

  return items;
}

export function calcLPS(trechos: Trecho[], gantt: GanttItem[]): LPSItem[] {
  const maxSemana = Math.max(...gantt.map(g => g.semanaFim), 1);
  const items: LPSItem[] = [];

  for (let s = 1; s <= maxSemana; s++) {
    const planejado = gantt
      .filter(g => g.semanaInicio <= s && g.semanaFim >= s)
      .reduce((acc, g) => acc + g.extensao / g.duracao * 5, 0);

    const executado = trechos
      .filter(t => t.semana === String(s))
      .reduce((acc, t) => acc + (t.metrosExec || 0), 0);

    items.push({
      semana: s,
      planejado: +(planejado ?? 0).toFixed(1),
      executado: +(executado ?? 0).toFixed(1),
      ppc: planejado > 0 ? +(((executado / planejado) * 100) ?? 0).toFixed(1) : 0,
    });
  }

  return items;
}
