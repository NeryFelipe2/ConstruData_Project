// Tipos de dados para rede de esgoto

export interface TrechoRede {
  montante: string;
  jusante: string;
  extensao: number;
  dn: number;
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
  // Endpoint coordinates (jusante end of the pipe)
  coordXJusante?: number;
  coordYJusante?: number;
  // Full polyline vertices from DXF (UTM)
  vertices?: Array<{ x: number; y: number }>;
  vazaoM3s: number;
  diametroCalculado: number;
  // Source quality flag
  vinculado?: boolean; // true = tube linked to real PVs via handles
}

export interface TrechoCalculado extends TrechoRede {
  // Volumes
  volumeEscavacao: number;
  volumeLastro: number;
  volumeEnvoltorio: number;
  volumeReaterro: number;
  volumeExcedente: number;
  
  // Áreas pavimentação
  areaPavimentacaoAsfalto: number;
  areaPavimentacaoPasseio: number;
  areaPavimentacaoTerra: number;
  
  // Custos
  custoEscavacao: number;
  custoLastro: number;
  custoEnvoltorio: number;
  custoReaterro: number;
  custoAssentamento: number;
  custoPavimentacaoAsfalto: number;
  custoPavimentacaoPasseio: number;
  custoTotal: number;
  custoTotalBDI: number;
  
  // Prazos
  diasEscavacao: number;
  diasAssentamento: number;
  diasPavimentacao: number;
  diasTotalTrecho: number;
  
  // Validação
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

export interface LogEntry {
  timestamp: string;
  level: 'INFO' | 'WARNING' | 'ERROR' | 'SUCCESS' | 'DEBUG';
  module: string;
  message: string;
}
