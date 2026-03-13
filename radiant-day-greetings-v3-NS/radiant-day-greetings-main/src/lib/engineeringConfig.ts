// Configuração do Sistema de Engenharia SABESP v5
// Baseado em configuracao_v5.json — controle total sobre cada parâmetro

export interface ProjetoConfig {
  nome: string;
  contrato: string;
  cidade: string;
  estado: string;
  dataInicio: string;
  dataFimContratual: string;
  engenheiroResponsavel: string;
  construtora: string;
  versaoSistema: string;
}

export interface ParametrosVala {
  larguraMinima: number;      // m — NBR 9649 Tab.1
  folgaLateral: number;       // m — NBR 9649 §5.3.4
  taludeHV: number;           // 0 = vertical
  lastroAreia: number;        // m — NBR 9649 §5.4.1
  envoltorioAreia: number;    // m — NBR 9649 §5.4.2
  drenoAtivo: boolean;
  drenoBrita: number;         // m
  reaterroCamadas: number;    // m — NBR 9814
  fatorEmpolamento: number;   // DNIT
  aterroCompactFator: number;
}

export interface ParametrosPavimentacao {
  percAsfalto: number;
  percPasseio: number;
  percTerra: number;
  bgsEspessura: number;       // m — DNIT 006/2003
  cbuqEspessura: number;      // m — DNIT 031/2004
  bgsFckMpa: number;
  cbuqCargaEixoKn: number;
}

export interface ParametrosPV {
  diamInterno: number;        // m
  espessuraParede: number;    // m
  lajeEspessura: number;      // m
  folgaExcavacao: number;     // m
  baseConcreto: number;       // m
}

export interface Produtividades {
  nEquipesEscavacao: number;
  prodEscavacaoM3d: number;
  nEquipesAssentamento: number;
  prodAssentamentoMd: number;
  nEquipesReaterro: number;
  prodReaterroM3d: number;
  nEquipesRevestimento: number;
  prodRevestimentoM2d: number;
  nEquipesPV: number;
  prodPVUnDia: number;
  horasDia: number;
  diasUteisSemana: number;
  eficienciaCampo: number;
}

export interface CustosUnitarios {
  mobilizacaoPerc: number;
  escavacaoM3: number;
  reaterroM3: number;
  asfaltoM2: number;
  passeioM2: number;
  bgsM3: number;
  cbuqM3: number;
  pvUn: number;
  tubo150M: number;
  tubo200M: number;
  tubo250M: number;
  tubo300M: number;
  ramalM: number;
  sinalizM: number;
  desvioM: number;
  bombeamentoM3: number;
}

export interface BDIConfig {
  percentual: number;
  administracao: number;
  risco: number;
  lucro: number;
  financeiro: number;
  tributos: number;
  encargosTrabalhistas: number;
}

export interface HidraulicaConfig {
  coefManning: number;        // PVC corrugado
  vMinMs: number;             // m/s
  tauMinPa: number;           // Pa
  declMin: number;            // m/m
  liqMaxFrac: number;         // fração do DN
  contribPerCapLsKm: number;  // L/s/km
  k1Hora: number;
  k2Minuto: number;
}

export interface ValidacaoParams {
  profMinM: number;
  profMaxM: number;
  extMinM: number;
  extMaxM: number;
  declMax: number;
  validarConectividade: boolean;
  toleranciaMedicaoPerc: number;
}

export interface SaidasConfig {
  gerarShp: boolean;
  gerarGms: boolean;
  gerarLisp: boolean;
  gerarDashboardHtml: boolean;
  corTemaHex: string;
  corAlertaHex: string;
  corOkHex: string;
  coresGantt: string[];
}

export interface SystemConfig {
  projeto: ProjetoConfig;
  vala: ParametrosVala;
  pavimentacao: ParametrosPavimentacao;
  pv: ParametrosPV;
  produtividades: Produtividades;
  custos: CustosUnitarios;
  bdi: BDIConfig;
  hidraulica: HidraulicaConfig;
  validacao: ValidacaoParams;
  saidas: SaidasConfig;
}

// ── Compat layer: antigo ParametrosEngenharia para não quebrar engineeringCalcs ──
export interface ParametrosEngenharia {
  larguraVala: number;
  talude: number;
  espessuraLastro: number;
  espessuraEnvoltorio: number;
  fatorEmpolamento: number;
  produtividadeEscavacaoM3Dia: number;
  produtividadeAssentamentoMDia: number;
  produtividadePavimentacaoM2Dia: number;
  bdi: number;
  percPavimentacaoAsfalto: number;
  percPavimentacaoPasseio: number;
  custosUnitarios: {
    escavacaoM3: number;
    lastroM3: number;
    envoltorioM3: number;
    reaterroM3: number;
    assentamentoM: number;
    pavimentacaoAsfaltoM2: number;
    pavimentacaoPasseioM2: number;
  };
  validacao: {
    profundidadeMinima: number;
    profundidadeMaxima: number;
    declivdadeMinima: number;
    declivdadeMaxima: number;
    dnMinimo: number;
    dnMaximo: number;
  };
}

export interface PlanejamentoConfig {
  dataInicioObra: string;
  numEquipesPadrao: number;
  turnosPorDia: number;
  diasUteisPorSemana: number;
  distanciaDepositoExcedente: number;
  custoTransporteM3: number;
}

/** Converte SystemConfig v5 para o formato legado usado em engineeringCalcs */
export function toLegacyConfig(cfg: SystemConfig): { projeto: ProjetoConfig; parametros: ParametrosEngenharia; planejamento: PlanejamentoConfig } {
  return {
    projeto: cfg.projeto,
    parametros: {
      larguraVala: cfg.vala.larguraMinima + 2 * cfg.vala.folgaLateral,
      talude: cfg.vala.taludeHV,
      espessuraLastro: cfg.vala.lastroAreia,
      espessuraEnvoltorio: cfg.vala.envoltorioAreia,
      fatorEmpolamento: cfg.vala.fatorEmpolamento,
      produtividadeEscavacaoM3Dia: cfg.produtividades.prodEscavacaoM3d,
      produtividadeAssentamentoMDia: cfg.produtividades.prodAssentamentoMd,
      produtividadePavimentacaoM2Dia: cfg.produtividades.prodRevestimentoM2d,
      bdi: 1 + cfg.bdi.percentual / 100,
      percPavimentacaoAsfalto: cfg.pavimentacao.percAsfalto,
      percPavimentacaoPasseio: cfg.pavimentacao.percPasseio,
      custosUnitarios: {
        escavacaoM3: cfg.custos.escavacaoM3,
        lastroM3: cfg.custos.bgsM3,
        envoltorioM3: cfg.custos.bgsM3,
        reaterroM3: cfg.custos.reaterroM3,
        assentamentoM: cfg.custos.tubo150M / 8,
        pavimentacaoAsfaltoM2: cfg.custos.asfaltoM2,
        pavimentacaoPasseioM2: cfg.custos.passeioM2,
      },
      validacao: {
        profundidadeMinima: cfg.validacao.profMinM,
        profundidadeMaxima: cfg.validacao.profMaxM,
        declivdadeMinima: cfg.hidraulica.declMin,
        declivdadeMaxima: cfg.validacao.declMax,
        dnMinimo: 0.10,
        dnMaximo: 2.0,
      },
    },
    planejamento: {
      dataInicioObra: cfg.projeto.dataInicio,
      numEquipesPadrao: cfg.produtividades.nEquipesEscavacao,
      turnosPorDia: 1,
      diasUteisPorSemana: cfg.produtividades.diasUteisSemana,
      distanciaDepositoExcedente: 50,
      custoTransporteM3: 15.00,
    },
  };
}

// ══════════════════════════════════════════════════════════════════════════════
// CONFIG PADRÃO v5 — baseada em configuracao_v5.json
// ══════════════════════════════════════════════════════════════════════════════
export const DEFAULT_CONFIG: SystemConfig = {
  projeto: {
    nome: "SABESP — Rede de Esgoto Sanitário — Santos/SP",
    contrato: "CT-XXXX/2025",
    cidade: "Santos",
    estado: "SP",
    dataInicio: "2025-03-01",
    dataFimContratual: "2026-06-30",
    engenheiroResponsavel: "Felipe Nery",
    construtora: "SABESP",
    versaoSistema: "5.0",
  },
  vala: {
    larguraMinima: 0.80,
    folgaLateral: 0.15,
    taludeHV: 0.0,
    lastroAreia: 0.10,
    envoltorioAreia: 0.30,
    drenoAtivo: true,
    drenoBrita: 0.20,
    reaterroCamadas: 0.20,
    fatorEmpolamento: 1.30,
    aterroCompactFator: 0.95,
  },
  pavimentacao: {
    percAsfalto: 0.55,
    percPasseio: 0.30,
    percTerra: 0.15,
    bgsEspessura: 0.15,
    cbuqEspessura: 0.05,
    bgsFckMpa: 10.0,
    cbuqCargaEixoKn: 80.0,
  },
  pv: {
    diamInterno: 1.20,
    espessuraParede: 0.12,
    lajeEspessura: 0.12,
    folgaExcavacao: 0.30,
    baseConcreto: 0.15,
  },
  produtividades: {
    nEquipesEscavacao: 1,
    prodEscavacaoM3d: 80.0,
    nEquipesAssentamento: 1,
    prodAssentamentoMd: 80.0,
    nEquipesReaterro: 1,
    prodReaterroM3d: 100.0,
    nEquipesRevestimento: 1,
    prodRevestimentoM2d: 150.0,
    nEquipesPV: 1,
    prodPVUnDia: 3.0,
    horasDia: 8.0,
    diasUteisSemana: 5,
    eficienciaCampo: 0.85,
  },
  custos: {
    mobilizacaoPerc: 0.02,
    escavacaoM3: 50.0,
    reaterroM3: 35.0,
    asfaltoM2: 85.0,
    passeioM2: 45.0,
    bgsM3: 95.0,
    cbuqM3: 380.0,
    pvUn: 3000.0,
    tubo150M: 1648.38,
    tubo200M: 1888.49,
    tubo250M: 2100.0,
    tubo300M: 2350.0,
    ramalM: 302.64,
    sinalizM: 8.0,
    desvioM: 12.0,
    bombeamentoM3: 3.5,
  },
  bdi: {
    percentual: 25.0,
    administracao: 8.0,
    risco: 2.0,
    lucro: 10.0,
    financeiro: 1.5,
    tributos: 3.5,
    encargosTrabalhistas: 68.0,
  },
  hidraulica: {
    coefManning: 0.013,
    vMinMs: 0.60,
    tauMinPa: 1.0,
    declMin: 0.005,
    liqMaxFrac: 0.80,
    contribPerCapLsKm: 0.20,
    k1Hora: 1.20,
    k2Minuto: 1.50,
  },
  validacao: {
    profMinM: 0.60,
    profMaxM: 6.0,
    extMinM: 5.0,
    extMaxM: 200.0,
    declMax: 0.10,
    validarConectividade: true,
    toleranciaMedicaoPerc: 5.0,
  },
  saidas: {
    gerarShp: true,
    gerarGms: true,
    gerarLisp: true,
    gerarDashboardHtml: true,
    corTemaHex: "1B3A6B",
    corAlertaHex: "D94F00",
    corOkHex: "00695C",
    coresGantt: ["4472C4", "ED7D31", "A9D18E", "FF0000"],
  },
};
