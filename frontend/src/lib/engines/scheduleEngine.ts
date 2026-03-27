// ============================================================================
// scheduleEngine.ts — Motor de Cronograma e Equipes
// Porta: projectSchedule.ts (nery-main) + Planejamento_1000Lig GANTT_EXECUCAO
// ============================================================================

import type { Trecho, ConfigProjeto } from '@/types/core';
import { CONFIG_PADRAO, r2 } from '@/types/core';

/** Adiciona N dias úteis a uma data (pula sáb/dom) */
function addDiasUteis(data: Date, dias: number): Date {
  const d = new Date(data);
  let adicionados = 0;
  while (adicionados < dias) {
    d.setDate(d.getDate() + 1);
    const dow = d.getDay();
    if (dow !== 0 && dow !== 6) adicionados++;
  }
  return d;
}

/** Formata Date para ISO string (YYYY-MM-DD) */
function isoDate(d: Date): string {
  return d.toISOString().split('T')[0];
}

/** Formata Date para brasileiro (DD/MM/YYYY) */
export function brDate(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

/** Calcula início da semana (segunda-feira) */
function inicioSemana(d: Date): Date {
  const r = new Date(d);
  const dow = r.getDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  r.setDate(r.getDate() + diff);
  return r;
}

export interface SemanaGantt {
  id: string;       // "S1", "S2"...
  label: string;    // "S1\n16-21/Mar"
  inicio: Date;
  fim: Date;
}

export interface CronogramaResult {
  trechos: Trecho[];
  semanas: SemanaGantt[];
  totalDias: number;
  totalSemanas: number;
  numEquipes: number;
}

/** Calcula cronograma para todos os trechos, agrupados por área */
export function calcCronogramaTrechos(
  trechos: Trecho[],
  cfg: ConfigProjeto = CONFIG_PADRAO,
  numEquipes?: number
): CronogramaResult {
  const prod = cfg.produtividade_m_dia;
  const dtInicio = new Date(cfg.dataInicio + 'T00:00:00');

  // ── Calcular duração de cada trecho ──
  for (const t of trechos) {
    t.duracaoDias = Math.max(1, Math.ceil(t.comprimento_m / prod));
  }

  // ── Agrupar por área ──
  const porArea = new Map<string, Trecho[]>();
  for (const t of trechos) {
    const area = t.area || 'Geral';
    if (!porArea.has(area)) porArea.set(area, []);
    porArea.get(area)!.push(t);
  }

  // ── Determinar número de equipes ──
  const extTotal = trechos.reduce((s, t) => s + t.comprimento_m, 0);
  const diasTotaisSeq = Math.ceil(extTotal / prod); void diasTotaisSeq;
  const nEquipes = numEquipes ?? Math.max(1, porArea.size); // 1 equipe por área

  // ── Sequenciar por área (cada área em paralelo com equipe diferente) ──
  let eqIdx = 0;
  const areas = Array.from(porArea.entries());

  for (const [_area, areaTrechos] of areas) {
    const eqNome = `EQ-${String(eqIdx + 1).padStart(2, '0')}`;
    let cursor = new Date(dtInicio);

    for (const t of areaTrechos) {
      t.equipe = eqNome;
      t.dataInicioPlan = isoDate(cursor);
      const fim = addDiasUteis(cursor, t.duracaoDias);
      t.dataFimPlan = isoDate(fim);

      // Predecessores: trecho anterior na mesma área
      const idx = areaTrechos.indexOf(t);
      if (idx > 0) {
        t.predecessores = [areaTrechos[idx - 1].id];
      } else {
        t.predecessores = [];
      }

      cursor = fim;
    }
    eqIdx = (eqIdx + 1) % nEquipes;
  }

  // ── Gerar semanas do Gantt ──
  let minDate = new Date(dtInicio);
  let maxDate = new Date(dtInicio);
  for (const t of trechos) {
    const ini = new Date(t.dataInicioPlan + 'T00:00:00');
    const fim = new Date(t.dataFimPlan + 'T00:00:00');
    if (ini < minDate) minDate = ini;
    if (fim > maxDate) maxDate = fim;
  }

  const semanas: SemanaGantt[] = [];
  let semCursor = inicioSemana(minDate);
  let semIdx = 1;
  while (semCursor <= maxDate) {
    const semFim = new Date(semCursor);
    semFim.setDate(semFim.getDate() + 5); // segunda → sábado
    const meses = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
    const label = `S${semIdx}\n${semCursor.getDate()}-${semFim.getDate()}/${meses[semCursor.getMonth()]}`;

    semanas.push({ id: `S${semIdx}`, label, inicio: new Date(semCursor), fim: semFim });
    semCursor.setDate(semCursor.getDate() + 7);
    semIdx++;
  }

  // ── Atribuir semana de execução a cada trecho ──
  for (const t of trechos) {
    const ini = new Date(t.dataInicioPlan + 'T00:00:00');
    const sem = semanas.find(s => ini >= s.inicio && ini <= s.fim);
    t.semanaExecucao = sem?.id || 'S1';
  }

  const totalDias = Math.ceil((maxDate.getTime() - minDate.getTime()) / (1000*60*60*24));

  return {
    trechos,
    semanas,
    totalDias,
    totalSemanas: semanas.length,
    numEquipes: nEquipes,
  };
}

/** Dimensionamento inverso: dado prazo em dias, quantas equipes precisa? */
export function dimensionarEquipes(
  trechos: Trecho[],
  prazoDias: number,
  prod: number = 6
): { equipes: number; extPorEquipe: number; diasPorEquipe: number } {
  const extTotal = trechos.reduce((s, t) => s + t.comprimento_m, 0);
  const diasTotais = extTotal / prod;
  const equipes = Math.ceil(diasTotais / prazoDias);
  return {
    equipes,
    extPorEquipe: r2(extTotal / equipes),
    diasPorEquipe: r2(diasTotais / equipes),
  };
}

/** Gera Gantt financeiro: distribuição de custo por semana */
export function ganttFinanceiro(
  trechos: Trecho[],
  semanas: SemanaGantt[]
): { semana: string; rede: number; pv: number; ramal: number; pavim: number; total: number; acumulado: number }[] {
  const result: { semana: string; rede: number; pv: number; ramal: number; pavim: number; total: number; acumulado: number }[] = [];
  let acc = 0;

  for (const s of semanas) {
    const trechosSemana = trechos.filter(t => t.semanaExecucao === s.id);
    const rede = trechosSemana.reduce((sum, t) => sum + t.custoTubo + t.custoEscavacao + t.custoReaterro, 0);
    const pv = trechosSemana.reduce((sum, t) => sum + t.custoPV, 0);
    const ramal = trechosSemana.reduce((sum, t) => sum + t.custoRamalAgua + t.custoRamalEsgoto + t.custoCaixaInspecao, 0);
    const pavim = trechosSemana.reduce((sum, t) => sum + t.custoPavimentacao, 0);
    const total = rede + pv + ramal + pavim;
    acc += total;
    result.push({ semana: s.id, rede: r2(rede), pv: r2(pv), ramal: r2(ramal), pavim: r2(pavim), total: r2(total), acumulado: r2(acc) });
  }

  return result;
}
