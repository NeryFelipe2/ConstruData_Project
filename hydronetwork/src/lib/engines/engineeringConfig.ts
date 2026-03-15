// ============================================================================
// engineeringConfig.ts — Constantes SABESP/ABNT (MODULE 09)
// Ported from nery/src/lib/engineeringConfig.ts
// Todos os parâmetros de projeto em um só lugar
// ============================================================================

export interface ProjetoConfig {
  nome: string; contrato: string; cidade: string; estado: string;
  dataInicio: string; dataFimContratual: string;
  engenheiroResponsavel: string; construtora: string;
}

export interface ParametrosVala {
  larguraMinima: number; folgaLateral: number; taludeHV: number;
  lastroAreia: number; envoltorioAreia: number;
  drenoAtivo: boolean; drenoBrita: number;
  reaterroCamadas: number; fatorEmpolamento: number;
}

export interface ParametrosPavimentacao {
  percAsfalto: number; percPasseio: number; percTerra: number;
  bgsEspessura: number; cbuqEspessura: number;
}

export interface ParametrosPV {
  diamInterno: number; espessuraParede: number;
  lajeEspessura: number; folgaExcavacao: number;
}

export interface Produtividades {
  nEquipesEscavacao: number; prodEscavacaoM3d: number;
  nEquipesAssentamento: number; prodAssentamentoMd: number;
  nEquipesReaterro: number; prodReaterroM3d: number;
  nEquipesRevestimento: number; prodRevestimentoM2d: number;
  nEquipesPV: number; prodPVUnDia: number;
  horasDia: number; diasUteisSemana: number; eficienciaCampo: number;
}

export interface CustosUnitarios {
  mobilizacaoPerc: number;
  escavacaoM3: number; reaterroM3: number;
  asfaltoM2: number; passeioM2: number;
  bgsM3: number; cbuqM3: number;
  pvUn: number;
  tubo150M: number; tubo200M: number; tubo250M: number; tubo300M: number;
  ramalM: number;
}

export interface BDIConfig {
  percentual: number;
  administracao: number; risco: number; lucro: number;
  financeiro: number; tributos: number;
}

export interface HidraulicaConfig {
  coefManning: number;
  vMinMs: number; tauMinPa: number; declMin: number;
  liqMaxFrac: number;
  contribPerCapLsKm: number; k1Hora: number; k2Minuto: number;
}

export interface ValidacaoParams {
  profMinM: number; profMaxM: number;
  extMinM: number; extMaxM: number;
  declMax: number;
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
}

/** Convert SystemConfig to legacy flat params for engineeringCalcs */
export function toLegacyParams(cfg: SystemConfig) {
  return {
    larguraVala: cfg.vala.larguraMinima + 2 * cfg.vala.folgaLateral,
    talude: cfg.vala.taludeHV,
    espessuraLastro: cfg.vala.lastroAreia,
    espessuraEnvoltorio: cfg.vala.envoltorioAreia,
    fatorEmpolamento: cfg.vala.fatorEmpolamento,
    prodEscavM3d: cfg.produtividades.prodEscavacaoM3d,
    prodAssentMd: cfg.produtividades.prodAssentamentoMd,
    prodPavimM2d: cfg.produtividades.prodRevestimentoM2d,
    bdi: 1 + cfg.bdi.percentual / 100,
    percAsfalto: cfg.pavimentacao.percAsfalto,
    percPasseio: cfg.pavimentacao.percPasseio,
    custos: {
      escavacaoM3: cfg.custos.escavacaoM3,
      lastroM3: cfg.custos.bgsM3,
      envoltorioM3: cfg.custos.bgsM3,
      reaterroM3: cfg.custos.reaterroM3,
      assentamentoM: cfg.custos.tubo200M / 8,
      pavAsfaltoM2: cfg.custos.asfaltoM2,
      pavPasseioM2: cfg.custos.passeioM2,
    },
    valid: {
      profMin: cfg.validacao.profMinM,
      profMax: cfg.validacao.profMaxM,
      declMin: cfg.hidraulica.declMin,
      declMax: cfg.validacao.declMax,
      dnMin: 0.10,
      dnMax: 2.0,
    },
  };
}

// ══════════════════════════════════════════════════════════════════════════════
// CONFIG PADRÃO — SABESP Santos/SP
// ══════════════════════════════════════════════════════════════════════════════

export const DEFAULT_CONFIG: SystemConfig = {
  projeto: {
    nome: 'SABESP — Rede de Esgoto Sanitário — Santos/SP',
    contrato: 'CT-11481051',
    cidade: 'Santos', estado: 'SP',
    dataInicio: '2026-03-16',
    dataFimContratual: '2028-01-15',
    engenheiroResponsavel: 'Felipe Nery',
    construtora: 'DGS Engenharia & Arquitetura Ltda',
  },
  vala: {
    larguraMinima: 0.80, folgaLateral: 0.15, taludeHV: 0.0,
    lastroAreia: 0.10, envoltorioAreia: 0.30,
    drenoAtivo: true, drenoBrita: 0.20,
    reaterroCamadas: 0.20, fatorEmpolamento: 1.30,
  },
  pavimentacao: {
    percAsfalto: 0.55, percPasseio: 0.30, percTerra: 0.15,
    bgsEspessura: 0.15, cbuqEspessura: 0.05,
  },
  pv: {
    diamInterno: 1.20, espessuraParede: 0.12,
    lajeEspessura: 0.12, folgaExcavacao: 0.30,
  },
  produtividades: {
    nEquipesEscavacao: 1, prodEscavacaoM3d: 80,
    nEquipesAssentamento: 1, prodAssentamentoMd: 80,
    nEquipesReaterro: 1, prodReaterroM3d: 100,
    nEquipesRevestimento: 1, prodRevestimentoM2d: 150,
    nEquipesPV: 1, prodPVUnDia: 3,
    horasDia: 8, diasUteisSemana: 5, eficienciaCampo: 0.85,
  },
  custos: {
    mobilizacaoPerc: 0.02,
    escavacaoM3: 50, reaterroM3: 35,
    asfaltoM2: 85, passeioM2: 45,
    bgsM3: 95, cbuqM3: 380,
    pvUn: 3000,
    tubo150M: 1648.38, tubo200M: 1888.49, tubo250M: 2100, tubo300M: 2350,
    ramalM: 302.64,
  },
  bdi: {
    percentual: 25,
    administracao: 8, risco: 2, lucro: 10,
    financeiro: 1.5, tributos: 3.5,
  },
  hidraulica: {
    coefManning: 0.013,
    vMinMs: 0.60, tauMinPa: 1.0, declMin: 0.005,
    liqMaxFrac: 0.80,
    contribPerCapLsKm: 0.20, k1Hora: 1.20, k2Minuto: 1.50,
  },
  validacao: {
    profMinM: 0.60, profMaxM: 6.0,
    extMinM: 5.0, extMaxM: 200.0,
    declMax: 0.10,
  },
};

/** Manning coefficients by material */
export const MANNING_TABLE: Record<string, number> = {
  'PVC': 0.013, 'PEAD': 0.012, 'Concreto': 0.015,
  'Ferro Fundido': 0.014, 'FoFo': 0.014, 'Cerâmica': 0.014, 'Aço': 0.012,
};

/** Commercial DN values (mm) */
export const DN_COMERCIAIS = [100, 150, 200, 250, 300, 350, 400, 450, 500, 600, 700, 800, 900, 1000, 1200, 1500, 2000];
