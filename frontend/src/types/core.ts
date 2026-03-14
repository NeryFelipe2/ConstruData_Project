// ============================================================================
// ConstruData + HydroNetwork — Modelo de Dados Unificado
// SABESP — Rede de Esgoto Sanitário — Santos/SP
// ============================================================================

// === TRECHO (PV a PV) — entidade central de toda a plataforma ===
export interface Trecho {
  id: string;
  nucleoTag: string;
  area: string;
  pvInicio: string;
  pvFim: string;
  trechoLabel: string;
  nomeRua: string;

  // Geometria
  comprimento_m: number;
  dn_mm: number;
  material: Material;
  profInicio_m: number;
  profFim_m: number;
  profMedia_m: number;
  cotaTerrenoInicio: number;
  cotaTerrenoFim: number;
  cotaFundoInicio: number;
  cotaFundoFim: number;
  declividade: number;
  tipoPavimento: TipoPavimento;
  coordX_inicio: number;
  coordY_inicio: number;
  coordX_fim: number;
  coordY_fim: number;

  // Hidráulica
  velocidadeManning: number;
  tensaoTrativaPA: number;
  lamina_yd: number;
  vazaoPlena_ls: number;
  okVelocidade: boolean;
  okTensao: boolean;
  okGeral: boolean;
  alertasHidraulicos: string[];

  // Quantitativos
  larguraVala_m: number;
  escavacao_m3: number;
  lastro_m3: number;
  envoltorio_m3: number;
  brita_m3: number;
  reaterro_m3: number;
  botaFora_m3: number;
  escoramento_m2: number;
  asfalto_m2: number;
  passeio_m2: number;
  bgs_m3: number;
  cbuq_m3: number;
  escavacaoPV_m3: number;
  concretoPV_m3: number;
  numRamais: number;
  numPVs: number;
  valaCompartilhada: boolean;

  // Custos
  custoTubo: number;
  custoEscavacao: number;
  custoReaterro: number;
  custoPV: number;
  custoPavimentacao: number;
  custoRamalAgua: number;
  custoRamalEsgoto: number;
  custoCaixaInspecao: number;
  custoMobilizacao: number;
  subtotalSemBDI: number;
  bdiPercent: number;
  valorBDI: number;
  totalComBDI: number;
  percentDoTotal: number;

  // Cronograma
  equipe: string;
  dataInicioPlan: string;
  dataFimPlan: string;
  duracaoDias: number;
  semanaExecucao: string;
  predecessores: string[];

  // Execução / LPS
  statusExec: StatusExecucao;
  pctConcluido: number;
  metrosExecutados: number;
  dataInicioReal: string | null;
  dataFimReal: string | null;
  motivoParalisacao: string | null;

  // Medição
  medicoes: MedicaoTrecho[];
  acumuladoMedido: number;
  saldoAMedir: number;
  percentMedido: number;

  // RDO
  rdoIds: string[];
}

// === NÚCLEO (agrupamento de trechos — lógica sabesp_santos.py) ===
export interface Nucleo {
  tag: string;
  nome: string;
  setor: string;
  municipio: string;
  tipoTerreno: TipoTerreno;
  dificuldade: number;
  coeficiente: number;
  ligAgua: number;
  ligEsgoto: number;
  ligTotal: number;
  domicilios: number;
  extAgua_m: number;
  extEsgoto_m: number;
  extTotal_m: number;
  metragemReal_m: number;
  volEscavacao_m3: number;
  volReaterro_m3: number;
  numPVs: number;
  areaPavim_m2: number;

  custoRedeAgua: number;
  custoRedeEsgoto: number;
  custoEscavacao: number;
  custoReaterro: number;
  custoPVs: number;
  custoRamaisAgua: number;
  custoRamaisEsgoto: number;
  custoCaixas: number;
  custoPavimento: number;
  custoFixo: number;
  custoSubtotal: number;
  custoBDI: number;
  custoTotal: number;
  custoPorMetro: number;
  custoPorLigacao: number;
  eficiencia: number;

  diasNecessarios: number;
  semanas: number;
  meses: number;
  equipes30d: number;
  dataInicio: string;
  dataFim: string;

  urgencia: NivelUrgencia;
  corHeatmap: string;
  prioridade: NivelPrioridade;
  rankCusto: number;
  rankLigacoes: number;
  rankTempo: number;
  pctDoTotal: number;
}

// === MEDIÇÃO ===
export interface MedicaoTrecho {
  id: string;
  trechoId: string;
  mesRef: string;
  numMedicao: number;
  quantidadeMedida: number;
  valorMedido: number;
  acumulado: number;
  percentExec: number;
  saldo: number;
  aprovado: boolean;
  dataAprovacao: string | null;
}

export interface MedicaoContratual {
  item: string;
  descricao: string;
  nPreco: string;
  unidade: string;
  qtdTotal: number;
  precoUnit: number;
  totalItem: number;
  medicoesMensais: { mes: string; qtd: number; valor: number; saldo: number }[];
  qtdAcumulada: number;
}

// === RDO ===
export interface RDOEntry {
  id: string;
  trechoId: string;
  data: string;
  condicaoTempo: CondicaoTempo;
  equipe: string;
  efetivo: { cargo: string; qtd: number }[];
  equipamentos: { nome: string; qtd: number; horasUso: number }[];
  servicosExecutados: string;
  metrosAvancados: number;
  fotos: { url: string; legenda: string; timestamp: string }[];
  observacoes: string;
  assinatura: string;
  medicaoVinculada: string | null;
}

// === ORDEM DE SERVIÇO ===
export interface OrdemServico {
  numero: string;
  trechoId: string;
  nucleoTag: string;
  pvMontante: string;
  pvJusante: string;
  nomeRua: string;
  setor: string;
  urgencia: NivelUrgencia;
  dn: number;
  extensao: number;
  profMedia: number;
  custoTotal: number;
  status: StatusOS;
  pctConcluido: number;
  material: string;
  ligacoes: number;
  coordX: number;
  coordY: number;
}

// === MATERIAIS ===
export interface MaterialItem {
  codigo: string;
  descricao: string;
  unidade: string;
  qtdTotal: number;
  custoUnit: number;
  totalSemBDI: number;
  totalComBDI: number;
  faixa: string;
  semanas: { semana: string; qtd: number }[];
}

// === LPS ===
export interface LPSEntry {
  id: string;
  trechoId: string;
  semana: string;
  metroPlanejado: number;
  metroExecutado: number;
  custoPlanejado: number;
  custoExecutado: number;
  ppc: number;
  causaDesvio: string | null;
  restricao: string | null;
}

// === CONFIGURAÇÃO DO PROJETO ===
export interface ConfigProjeto {
  nome: string;
  contrato: string;
  engenheiro: string;
  empresa: string;
  consorcio: string;
  bdiPercent: number;
  produtividade_m_dia: number;
  metrosPorLigacao: number;
  dataInicio: string;
  duMes: number;
  precos: PrecosSINAPI;
  vala: ParametrosVala;
  pavimentacao: ParametrosPavimentacao;
}

export interface PrecosSINAPI {
  tubo_dn200_m: number;
  escav_m3: number;
  reat_m3: number;
  pv_un: number;
  ramal_agua_un: number;
  ramal_esgoto_un: number;
  caixa_insp_un: number;
  pavim_cimento_m2: number;
  pavim_cbuq_m2: number;
  mobilizacao: number;
}

export interface ParametrosVala {
  larguraMinima_m: number;
  folgaLateral_m: number;
  talude: number;
  lastroAreia_m: number;
  envolAreia_m: number;
  dreno_m: number;
  reaterroCamadas_m: number;
  fatorEmpolamento: number;
}

export interface ParametrosPavimentacao {
  pctAsfalto: number;
  pctPasseio: number;
  pctTerra: number;
  pctCimento: number;
  pctCBUQ: number;
  espBGS_m: number;
  espCBUQ_m: number;
}

export interface Premissa {
  parametro: string;
  valor: number;
  unidade: string;
  norma: string;
  editavel: boolean;
}

// === ENUMS / TIPOS ===
export type Material = 'PVC' | 'PEAD' | 'Concreto' | 'Cerâmica' | 'FF';
export type TipoPavimento = 'ASFALTO' | 'CIMENTADO' | 'TERRA' | 'PASSEIO';
export type TipoTerreno = 'Montanhoso' | 'Alagado/Dique' | 'Urbano Denso' | 'Urbano Misto' | 'Urbano';
export type NivelUrgencia = 'Critico' | 'Alto' | 'Medio' | 'Baixo' | 'Sem dados';
export type NivelPrioridade = 'Alta' | 'Media' | 'Baixa' | 'Sem dados';
export type StatusExecucao = 'planejado' | 'em_andamento' | 'concluido' | 'paralisado';
export type StatusOS = 'planejamento' | 'emitida' | 'em_execucao' | 'concluida';
export type CondicaoTempo = 'bom' | 'nublado' | 'chuva' | 'impraticavel';

// === RAW IMPORT (saída do parser, antes dos engines) ===
export interface RawTrecho {
  pvInicio: string;
  pvFim: string;
  nomeRua?: string;
  comprimento_m: number;
  dn_mm: number;
  material?: string;
  profInicio_m?: number;
  profFim_m?: number;
  cotaTerrenoInicio?: number;
  cotaTerrenoFim?: number;
  cotaFundoInicio?: number;
  cotaFundoFim?: number;
  tipoPavimento?: string;
  coordX_inicio?: number;
  coordY_inicio?: number;
  coordX_fim?: number;
  coordY_fim?: number;
  area?: string;
  nucleoTag?: string;
}

export interface RawNucleo {
  tag: string;
  nome: string;
  setor?: string;
  municipio?: string;
  ligAgua: number;
  ligEsgoto: number;
  domicilios?: number;
  coordX?: number;
  coordY?: number;
}

export interface RawImport {
  trechos: RawTrecho[];
  nucleos: RawNucleo[];
  formato: string;
  arquivo: string;
}

// === CONFIGURAÇÃO PADRÃO ===
export const CONFIG_PADRAO: ConfigProjeto = {
  nome: 'SABESP — Rede de Esgoto Sanitário — Santos/SP',
  contrato: 'CT-11481051',
  engenheiro: 'Felipe Nery',
  empresa: 'DGS Engenharia & Arquitetura Ltda',
  consorcio: 'Consórcio SLNR Santos',
  bdiPercent: 25,
  produtividade_m_dia: 6,
  metrosPorLigacao: 6,
  dataInicio: '2026-03-16',
  duMes: 22,
  precos: {
    tubo_dn200_m: 200.12,
    escav_m3: 30.78,
    reat_m3: 19.98,
    pv_un: 3078,
    ramal_agua_un: 650,
    ramal_esgoto_un: 850,
    caixa_insp_un: 927, // 1854 × 0.5
    pavim_cimento_m2: 89,
    pavim_cbuq_m2: 156,
    mobilizacao: 5000,
  },
  vala: {
    larguraMinima_m: 0.80,
    folgaLateral_m: 0.15,
    talude: 0,
    lastroAreia_m: 0.10,
    envolAreia_m: 0.30,
    dreno_m: 0.20,
    reaterroCamadas_m: 0.20,
    fatorEmpolamento: 1.30,
  },
  pavimentacao: {
    pctAsfalto: 0.55,
    pctPasseio: 0.30,
    pctTerra: 0.15,
    pctCimento: 0.87,
    pctCBUQ: 0.13,
    espBGS_m: 0.15,
    espCBUQ_m: 0.05,
  },
};

// === HELPERS ===
export const r2 = (v: number) => Math.round(v * 100) / 100;
export const r3 = (v: number) => Math.round(v * 1000) / 1000;
export const r4 = (v: number) => Math.round(v * 10000) / 10000;
