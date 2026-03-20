// ============================================================================
// engineeringCalcs.ts — Quantitativos + Custos + Prazos (MODULE 08)
// Ported from nery/src/lib/engineeringCalcs.ts
//
// NBR 9649 (vala), NBR 9814 (reaterro), DNIT (pavimentação)
// ============================================================================

import type { TrechoRede, TrechoCalculado, ResumoGeral } from './engineeringTypes';
import type { SystemConfig } from './engineeringConfig';
import { toLegacyParams } from './engineeringConfig';

export type LogFn = (msg: string) => void;

// ── Volumes ─────────────────────────────────────────────────────────────────

function volEscavacao(ext: number, prof: number, largVala: number, talude: number): number {
  const largMedia = largVala + 2 * talude * prof;
  return largMedia * prof * ext;
}

function volLastro(ext: number, largVala: number, esp: number): number {
  return largVala * esp * ext;
}

function volEnvoltorio(ext: number, dn: number, esp: number): number {
  const area = Math.PI * ((dn / 2 + esp) ** 2 - (dn / 2) ** 2);
  return area * ext;
}

// ── Validação ───────────────────────────────────────────────────────────────

export function validarTrecho(t: TrechoRede, cfg: SystemConfig, log?: LogFn): string[] {
  const p = toLegacyParams(cfg);
  const alertas: string[] = [];
  const id = `${t.montante}-${t.jusante}`;

  if (t.profundidade < p.valid.profMin) alertas.push(`${id}: Prof ${t.profundidade}m < min ${p.valid.profMin}m`);
  if (t.profundidade > p.valid.profMax) alertas.push(`${id}: Prof ${t.profundidade}m > max ${p.valid.profMax}m`);
  if (t.declividade > 0 && t.declividade < p.valid.declMin) alertas.push(`${id}: Decliv ${((t.declividade * 100) ?? 0).toFixed(2)}% < min`);
  if (t.declividade > p.valid.declMax) alertas.push(`${id}: Decliv ${((t.declividade * 100) ?? 0).toFixed(2)}% > max`);
  if (t.dn < p.valid.dnMin) alertas.push(`${id}: DN ${t.dn * 1000}mm < min ${p.valid.dnMin * 1000}mm`);
  if (t.extensao <= 0) alertas.push(`${id}: Extensao invalida`);

  if (log) {
    alertas.forEach(a => log(`[AVISO] ${a}`));
    if (alertas.length === 0) log(`[OK] ${id} validado`);
  }
  return alertas;
}

// ── Cálculo por trecho ──────────────────────────────────────────────────────

export function calcularTrecho(t: TrechoRede, cfg: SystemConfig, log?: LogFn): TrechoCalculado {
  const p = toLegacyParams(cfg);
  const id = `${t.montante}-${t.jusante}`;
  if (log) log(`[Calc] ${id}: ${t.extensao}m DN${t.dn * 1000}mm`);

  const alertas = validarTrecho(t, cfg, log);

  const volumeEscavacao = volEscavacao(t.extensao, t.profundidade, p.larguraVala, p.talude);
  const volumeLastro = volLastro(t.extensao, p.larguraVala, p.espessuraLastro);
  const volumeEnvoltorio = volEnvoltorio(t.extensao, t.dn, p.espessuraEnvoltorio);
  const volumeReaterro = Math.max(0, volumeEscavacao - volumeLastro - volumeEnvoltorio);
  const volumeExcedente = Math.max(0, (volumeEscavacao * p.fatorEmpolamento) - volumeReaterro);

  const areaTotal = t.extensao * p.larguraVala;
  const areaPavimentacaoAsfalto = areaTotal * p.percAsfalto;
  const areaPavimentacaoPasseio = areaTotal * p.percPasseio;
  const areaPavimentacaoTerra = areaTotal * (1 - p.percAsfalto - p.percPasseio);

  const c = p.custos;
  const custoEscavacao = volumeEscavacao * c.escavacaoM3;
  const custoLastro = volumeLastro * c.lastroM3;
  const custoEnvoltorio = volumeEnvoltorio * c.envoltorioM3;
  const custoReaterro = volumeReaterro * c.reaterroM3;
  const custoAssentamento = t.extensao * c.assentamentoM;
  const custoPavimentacaoAsfalto = areaPavimentacaoAsfalto * c.pavAsfaltoM2;
  const custoPavimentacaoPasseio = areaPavimentacaoPasseio * c.pavPasseioM2;
  const custoTotal = custoEscavacao + custoLastro + custoEnvoltorio + custoReaterro +
    custoAssentamento + custoPavimentacaoAsfalto + custoPavimentacaoPasseio;
  const custoTotalBDI = custoTotal * p.bdi;

  const diasEscavacao = volumeEscavacao / p.prodEscavM3d;
  const diasAssentamento = t.extensao / p.prodAssentMd;
  const diasPavimentacao = areaTotal / p.prodPavimM2d;
  const diasTotalTrecho = diasEscavacao + diasAssentamento + diasPavimentacao;

  if (log) log(`[Calc] ${id}: R$${(custoTotalBDI ?? 0).toFixed(0)} | ${(diasTotalTrecho ?? 0).toFixed(1)}d`);

  const status = alertas.some(a => a.toLowerCase().includes('erro')) ? 'erro' :
    alertas.length > 0 ? 'alerta' : 'ok';

  return {
    ...t,
    volumeEscavacao, volumeLastro, volumeEnvoltorio, volumeReaterro, volumeExcedente,
    areaPavimentacaoAsfalto, areaPavimentacaoPasseio, areaPavimentacaoTerra,
    custoEscavacao, custoLastro, custoEnvoltorio, custoReaterro, custoAssentamento,
    custoPavimentacaoAsfalto, custoPavimentacaoPasseio, custoTotal, custoTotalBDI,
    diasEscavacao, diasAssentamento, diasPavimentacao, diasTotalTrecho,
    alertas, status,
  };
}

// ── Resumo geral ────────────────────────────────────────────────────────────

export function calcularResumo(trechos: TrechoCalculado[]): ResumoGeral {
  const sum = (fn: (t: TrechoCalculado) => number) =>
    trechos.reduce((s, t) => { const v = fn(t); return s + (Number.isFinite(v) ? v : 0); }, 0);
  return {
    totalExtensao: sum(t => t.extensao),
    totalVolumeEscavacao: sum(t => t.volumeEscavacao),
    totalVolumeLastro: sum(t => t.volumeLastro),
    totalVolumeEnvoltorio: sum(t => t.volumeEnvoltorio),
    totalVolumeReaterro: sum(t => t.volumeReaterro),
    totalVolumeExcedente: sum(t => t.volumeExcedente),
    totalAreaAsfalto: sum(t => t.areaPavimentacaoAsfalto),
    totalAreaPasseio: sum(t => t.areaPavimentacaoPasseio),
    totalCusto: sum(t => t.custoTotal),
    totalCustoBDI: sum(t => t.custoTotalBDI),
    totalDias: sum(t => t.diasTotalTrecho),
    totalTrechos: trechos.length,
    trechosComAlerta: trechos.filter(t => t.status === 'alerta').length,
    trechosComErro: trechos.filter(t => t.status === 'erro').length,
  };
}

/** Calcula todos os trechos de uma vez */
export function calcularTodos(trechos: TrechoRede[], cfg: SystemConfig, log?: LogFn): {
  calculados: TrechoCalculado[];
  resumo: ResumoGeral;
} {
  const calculados = trechos.map(t => calcularTrecho(t, cfg, log));
  const resumo = calcularResumo(calculados);
  if (log) {
    log(`[OK] ${resumo.totalTrechos} trechos | ${(resumo.totalExtensao ?? 0).toFixed(0)}m | R$${(resumo.totalCustoBDI ?? 0).toFixed(0)} (BDI) | ${(resumo.totalDias ?? 0).toFixed(0)} dias`);
  }
  return { calculados, resumo };
}
