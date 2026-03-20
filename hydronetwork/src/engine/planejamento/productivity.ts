// ============================================================================
// productivity.ts — Cálculo de duração e fatores de produtividade
// Baseado em SINAPI, SEINFRA, TCPO e normas técnicas SABESP/CAESB
// ============================================================================

import type { TrechoPlano, ConfigEquipe, AlertaItem } from './types';

export const PRODUTIVIDADE_BASE = {
  assentamento: { un: 'm',  prod: 35, fonte: 'SEINFRA' },
  reaterro:     { un: 'm³', prod: 25, fonte: 'SINAPI'  },
  escoramento:  { un: 'm²', prod: 15, fonte: 'TCPO'    },
  lastro_brita: { un: 'm³', prod: 20, fonte: 'SINAPI'  },
  escavacao:    { un: 'm³', prod: 30, fonte: 'SINAPI'  },
  pavimentacao: { un: 'm²', prod: 40, fonte: 'SINAPI'  },
} as const;

export interface FatoresResult {
  fator: number;
  alertas: AlertaItem[];
}

/**
 * Calcula o fator de ajuste de produtividade para um trecho.
 *
 * Fatores de redução:
 * - Profundidade > 2.50m → ×0.50 (escoramento pesado)
 * - Profundidade > prof_max_manual (padrão 1.25m) → ×0.70 (escavação mecânica)
 * - DN > 600mm → ×0.60
 * - DN > 300mm → ×0.80
 */
export function calcularFatores(
  trecho: TrechoPlano,
  config: ConfigEquipe
): FatoresResult {
  let fator = 1.0;
  const alertas: AlertaItem[] = [];

  const prof = trecho.prof_m ?? 1.0;
  const profMaxManual = config.prof_max_manual ?? 1.25;
  const dn = trecho.dn_mm ?? 200;

  // Profundidade
  if (prof > 2.50) {
    fator *= 0.50;
    alertas.push({
      tipo: 'ESCORAMENTO_PESADO',
      msg: `Prof ${(prof ?? 0).toFixed(2)}m > 2.50m — escoramento pesado obrigatório`,
      trecho: trecho.id,
    });
  } else if (prof > profMaxManual) {
    fator *= 0.70;
    alertas.push({
      tipo: 'ESCAVACAO_MECANICA',
      msg: `Prof ${(prof ?? 0).toFixed(2)}m > ${profMaxManual}m — retroescavadeira necessária`,
      trecho: trecho.id,
    });
  }

  // Diâmetro
  if (dn > 600) {
    fator *= 0.60;
    alertas.push({
      tipo: 'DN_GRANDE',
      msg: `DN${dn}mm > 600mm — vala larga, produtividade reduzida`,
      trecho: trecho.id,
    });
  } else if (dn > 300) {
    fator *= 0.80;
    alertas.push({
      tipo: 'DN_MEDIO',
      msg: `DN${dn}mm > 300mm — vala mais larga`,
      trecho: trecho.id,
    });
  }

  return { fator, alertas };
}

export interface DuracaoResult {
  duracao: number;        // dias úteis (mínimo 1)
  prodAjustada: number;   // m/dia após ajustes
  fator: number;          // multiplicador aplicado
  alertas: AlertaItem[];
}

/**
 * Calcula a duração em dias úteis para executar um trecho.
 *
 * @param trecho - Dados do trecho
 * @param prodBase_m_dia - Produtividade base de assentamento (m/dia/equipe)
 * @param config - Config da equipe (para prof_max_manual)
 */
export function calcularDuracao(
  trecho: TrechoPlano,
  prodBase_m_dia: number,
  config: ConfigEquipe
): DuracaoResult {
  const { fator, alertas } = calcularFatores(trecho, config);
  const prodAjustada = Math.max(1, prodBase_m_dia * fator);
  const comp = trecho.comp_m ?? 0;

  let duracao = Math.ceil(comp / prodAjustada);
  if (duracao < 1) duracao = 1;

  return { duracao, prodAjustada, fator, alertas };
}
