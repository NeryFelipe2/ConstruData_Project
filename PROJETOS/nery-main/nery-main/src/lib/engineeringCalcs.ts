// Módulo de Cálculos de Engenharia - Normas ABNT/SABESP
import type { TrechoRede, TrechoCalculado, ResumoGeral, LogEntry } from './engineeringTypes';
import type { SystemConfig } from './engineeringConfig';
import { toLegacyConfig } from './engineeringConfig';

type LogFn = (level: LogEntry['level'], module: string, message: string) => void;

function calcularVolumeEscavacao(
  extensao: number, profundidade: number, larguraVala: number, talude: number
): number {
  const larguraMedia = larguraVala + 2 * talude * profundidade;
  return larguraMedia * profundidade * extensao;
}

function calcularVolumeLastro(extensao: number, larguraVala: number, espessura: number): number {
  return larguraVala * espessura * extensao;
}

function calcularVolumeEnvoltorio(extensao: number, dn: number, espessura: number): number {
  const areaEnvoltorio = Math.PI * ((dn / 2 + espessura) ** 2 - (dn / 2) ** 2);
  return areaEnvoltorio * extensao;
}

export function validarTrecho(trecho: TrechoRede, config: SystemConfig, log: LogFn): string[] {
  const alertas: string[] = [];
  const legacy = toLegacyConfig(config);
  const { validacao } = legacy.parametros;
  const id = `${trecho.montante}-${trecho.jusante}`;

  if (trecho.profundidade < validacao.profundidadeMinima) {
    const msg = `${id}: Profundidade ${trecho.profundidade}m < mínimo ${validacao.profundidadeMinima}m`;
    alertas.push(msg); log('WARNING', 'Validação', msg);
  }
  if (trecho.profundidade > validacao.profundidadeMaxima) {
    const msg = `${id}: Profundidade ${trecho.profundidade}m > máximo ${validacao.profundidadeMaxima}m`;
    alertas.push(msg); log('ERROR', 'Validação', msg);
  }
  if (trecho.declividade < validacao.declivdadeMinima) {
    const msg = `${id}: Declividade ${(trecho.declividade * 100).toFixed(2)}% < mínimo ${(validacao.declivdadeMinima * 100).toFixed(2)}% (ABNT 9649)`;
    alertas.push(msg); log('WARNING', 'Validação', msg);
  }
  if (trecho.declividade > validacao.declivdadeMaxima) {
    const msg = `${id}: Declividade ${(trecho.declividade * 100).toFixed(2)}% > máximo ${(validacao.declivdadeMaxima * 100).toFixed(2)}%`;
    alertas.push(msg); log('WARNING', 'Validação', msg);
  }
  if (trecho.dn < validacao.dnMinimo) {
    const msg = `${id}: DN ${trecho.dn * 1000}mm < mínimo ${validacao.dnMinimo * 1000}mm`;
    alertas.push(msg); log('ERROR', 'Validação', msg);
  }
  if (trecho.extensao <= 0) {
    const msg = `${id}: Extensão inválida: ${trecho.extensao}m`;
    alertas.push(msg); log('ERROR', 'Validação', msg);
  }

  if (alertas.length === 0) log('SUCCESS', 'Validação', `${id}: Trecho validado ✓`);
  return alertas;
}

export function calcularTrecho(trecho: TrechoRede, config: SystemConfig, log: LogFn): TrechoCalculado {
  const legacy = toLegacyConfig(config);
  const p = legacy.parametros;
  const id = `${trecho.montante}-${trecho.jusante}`;

  log('INFO', 'Cálculo', `Processando ${id} - ${trecho.extensao}m DN${trecho.dn * 1000}mm`);

  const alertas = validarTrecho(trecho, config, log);

  const volumeEscavacao = calcularVolumeEscavacao(trecho.extensao, trecho.profundidade, p.larguraVala, p.talude);
  const volumeLastro = calcularVolumeLastro(trecho.extensao, p.larguraVala, p.espessuraLastro);
  const volumeEnvoltorio = calcularVolumeEnvoltorio(trecho.extensao, trecho.dn, p.espessuraEnvoltorio);
  const volumeReaterro = volumeEscavacao - volumeLastro - volumeEnvoltorio;
  const volumeExcedente = (volumeEscavacao * p.fatorEmpolamento) - volumeReaterro;

  const areaTotal = trecho.extensao * p.larguraVala;
  const areaPavimentacaoAsfalto = areaTotal * p.percPavimentacaoAsfalto;
  const areaPavimentacaoPasseio = areaTotal * p.percPavimentacaoPasseio;
  const areaPavimentacaoTerra = areaTotal * (1 - p.percPavimentacaoAsfalto - p.percPavimentacaoPasseio);

  const c = p.custosUnitarios;
  const custoEscavacao = volumeEscavacao * c.escavacaoM3;
  const custoLastro = volumeLastro * c.lastroM3;
  const custoEnvoltorio = volumeEnvoltorio * c.envoltorioM3;
  const custoReaterro = volumeReaterro * c.reaterroM3;
  const custoAssentamento = trecho.extensao * c.assentamentoM;
  const custoPavimentacaoAsfalto = areaPavimentacaoAsfalto * c.pavimentacaoAsfaltoM2;
  const custoPavimentacaoPasseio = areaPavimentacaoPasseio * c.pavimentacaoPasseioM2;
  const custoTotal = custoEscavacao + custoLastro + custoEnvoltorio + custoReaterro +
    custoAssentamento + custoPavimentacaoAsfalto + custoPavimentacaoPasseio;
  const custoTotalBDI = custoTotal * p.bdi;

  const diasEscavacao = volumeEscavacao / p.produtividadeEscavacaoM3Dia;
  const diasAssentamento = trecho.extensao / p.produtividadeAssentamentoMDia;
  const diasPavimentacao = areaTotal / p.produtividadePavimentacaoM2Dia;
  const diasTotalTrecho = diasEscavacao + diasAssentamento + diasPavimentacao;

  log('SUCCESS', 'Cálculo', `${id}: R$${custoTotalBDI.toFixed(2)} | ${diasTotalTrecho.toFixed(1)} dias`);

  const status = alertas.some(a => a.includes('ERROR')) ? 'erro' :
    alertas.length > 0 ? 'alerta' : 'ok';

  return {
    ...trecho,
    volumeEscavacao, volumeLastro, volumeEnvoltorio, volumeReaterro, volumeExcedente,
    areaPavimentacaoAsfalto, areaPavimentacaoPasseio, areaPavimentacaoTerra,
    custoEscavacao, custoLastro, custoEnvoltorio, custoReaterro, custoAssentamento,
    custoPavimentacaoAsfalto, custoPavimentacaoPasseio, custoTotal, custoTotalBDI,
    diasEscavacao, diasAssentamento, diasPavimentacao, diasTotalTrecho,
    alertas, status,
  };
}

export function calcularResumo(trechos: TrechoCalculado[]): ResumoGeral {
  return {
    totalExtensao: trechos.reduce((s, t) => s + t.extensao, 0),
    totalVolumeEscavacao: trechos.reduce((s, t) => s + t.volumeEscavacao, 0),
    totalVolumeLastro: trechos.reduce((s, t) => s + t.volumeLastro, 0),
    totalVolumeEnvoltorio: trechos.reduce((s, t) => s + t.volumeEnvoltorio, 0),
    totalVolumeReaterro: trechos.reduce((s, t) => s + t.volumeReaterro, 0),
    totalVolumeExcedente: trechos.reduce((s, t) => s + t.volumeExcedente, 0),
    totalAreaAsfalto: trechos.reduce((s, t) => s + t.areaPavimentacaoAsfalto, 0),
    totalAreaPasseio: trechos.reduce((s, t) => s + t.areaPavimentacaoPasseio, 0),
    totalCusto: trechos.reduce((s, t) => s + t.custoTotal, 0),
    totalCustoBDI: trechos.reduce((s, t) => s + t.custoTotalBDI, 0),
    totalDias: trechos.reduce((s, t) => s + t.diasTotalTrecho, 0),
    totalTrechos: trechos.length,
    trechosComAlerta: trechos.filter(t => t.status === 'alerta').length,
    trechosComErro: trechos.filter(t => t.status === 'erro').length,
  };
}
