// ============================================================================
// engineeringTypes.ts — Interfaces centrais (MODULE 10)
// Ported from nery/src/lib/engineeringTypes.ts
// Contrato de tipos para TODOS os engines de cálculo
// ============================================================================

export interface TrechoRede {
  montante: string;
  jusante: string;
  extensao: number;
  dn: number;                     // metros
  material: string;
  cotaTerrenoMontante: number;
  cotaTerrenoJusante: number;
  cotaFundoMontante: number;
  cotaFundoJusante: number;
  profundidade: number;
  declividade: number;
  tipoAcessorio: string;
  nomeRua: string;
  coordX: number;
  coordY: number;
  coordXJusante?: number;
  coordYJusante?: number;
  vertices?: Array<{ x: number; y: number }>;
  vazaoM3s: number;
  diametroCalculado: number;
  vinculado?: boolean;
  // ── Controle de campo (execução) ──
  statusExec?: 'planejado' | 'levantado' | 'em_andamento' | 'concluido' | 'paralisado';
  responsavel?: string;
  dataStatusExec?: string; // ISO date da última atualização
  historico?: Array<{ data: string; status: string; responsavel: string; obs: string }>;
}

export interface TrechoCalculado extends TrechoRede {
  volumeEscavacao: number;
  volumeLastro: number;
  volumeEnvoltorio: number;
  volumeReaterro: number;
  volumeExcedente: number;

  areaPavimentacaoAsfalto: number;
  areaPavimentacaoPasseio: number;
  areaPavimentacaoTerra: number;

  custoEscavacao: number;
  custoLastro: number;
  custoEnvoltorio: number;
  custoReaterro: number;
  custoAssentamento: number;
  custoPavimentacaoAsfalto: number;
  custoPavimentacaoPasseio: number;
  custoTotal: number;
  custoTotalBDI: number;

  diasEscavacao: number;
  diasAssentamento: number;
  diasPavimentacao: number;
  diasTotalTrecho: number;

  alertas: string[];
  status: 'ok' | 'alerta' | 'erro';
}

export interface ResumoGeral {
  totalExtensao: number;
  totalVolumeEscavacao: number;
  totalVolumeLastro: number;
  totalVolumeEnvoltorio: number;
  totalVolumeReaterro: number;
  totalVolumeExcedente: number;
  totalAreaAsfalto: number;
  totalAreaPasseio: number;
  totalCusto: number;
  totalCustoBDI: number;
  totalDias: number;
  totalTrechos: number;
  trechosComAlerta: number;
  trechosComErro: number;
}

export interface HydraulicResult {
  areaPlena: number;
  perimetroPleno: number;
  raioHidPleno: number;
  vazaoPlena: number;
  velocidadePlena: number;
  relacaoYD: number;
  laminaAgua: number;
  areaEfetiva: number;
  perimetroEfetivo: number;
  raioHidEfetivo: number;
  velocidadeEfetiva: number;
  tensaoTrativa: number;
  velocidadeCritica: number;
  velocidadeFinal: number;
  atendeTensaoMin: boolean;
  atendeVelocMax: boolean;
  atendeYDMax: boolean;
  alertas: string[];
}

export interface LogEntry {
  timestamp: string;
  level: 'INFO' | 'WARNING' | 'ERROR' | 'SUCCESS' | 'DEBUG';
  module: string;
  message: string;
}

export type MaterialTubo = 'PVC' | 'PEAD' | 'Concreto' | 'Ferro Fundido' | 'Cerâmica' | 'Aço';
export type TipoCaixa = 'PV' | 'PI' | 'PE' | 'TL' | 'CP';
export type StatusTrecho = 'planejado' | 'em_andamento' | 'concluido' | 'paralisado';
