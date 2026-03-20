// ============================================================================
// planejamentoExport.ts — Gerador de Planejamento Completo SABESP
// Gera XLSX com 7 abas igual planejamento_1000_ligacoes_sabesp.xlsx
//
// Abas: PREMISSAS_GERAIS, RESUMO_QUANTITATIVO, CRONOGRAMA_FISICO_FIN,
//       MEMORIA_DE_CALCULO, MAPA_DE_RISCOS, INDICADORES, ATRIBUTOS
// ============================================================================

import type { TrechoRede, TrechoCalculado, ResumoGeral } from './engineeringTypes';
import type { SystemConfig } from './engineeringConfig';

declare var XLSX: any;

// ── Premissas ───────────────────────────────────────────────────────────────

export interface PremissasPlanejamento {
  totalLigacoes: number;
  populacaoAtendida: number;
  demandaPerCapita: number;     // l/hab.dia
  k1: number;
  k2: number;
  perdasRede: number;           // %
  vidaUtilAnos: number;
  taxaCrescimento: number;      // %/ano
  duracaoMeses: number;         // prazo contratual
  custoIndiretoPerc: number;    // % do direto
  reservaTecnicaPerc: number;   // %
}

export const DEFAULT_PREMISSAS: PremissasPlanejamento = {
  totalLigacoes: 1000,
  populacaoAtendida: 4851,
  demandaPerCapita: 180,
  k1: 1.2,
  k2: 1.5,
  perdasRede: 10,
  vidaUtilAnos: 20,
  taxaCrescimento: 1.5,
  duracaoMeses: 24,
  custoIndiretoPerc: 12,
  reservaTecnicaPerc: 5,
};

// ── Cálculos de resumo ──────────────────────────────────────────────────────

export interface ResumoPlanejamento {
  numElevatorias: number;
  numBoosters: number;
  numPVs: number;
  numHidrometros: number;
  volEscavacao: number;
  volReaterro: number;
  areaRestauracao: number;
  redePorDN: Record<number, number>;  // DN → metros
  custoTotal: number;
  custoPorLigacao: number;
  custoPorMetro: number;
  eficienciaHidraulica: number;
  extensaoTotal: number;
}

export function calcularResumoPlanejamento(
  trechos: TrechoRede[],
  calculados: TrechoCalculado[],
  resumo: ResumoGeral,
  premissas: PremissasPlanejamento
): ResumoPlanejamento {
  // DN distribution
  const redePorDN: Record<number, number> = {};
  trechos.forEach(t => {
    const dn = Math.round((t.dn > 2 ? t.dn : t.dn * 1000));
    redePorDN[dn] = (redePorDN[dn] || 0) + t.extensao;
  });

  // PV count (unique montante/jusante names)
  const pvSet = new Set<string>();
  trechos.forEach(t => { pvSet.add(t.montante); pvSet.add(t.jusante); });

  const extensaoTotal = resumo.totalExtensao;
  const custoTotal = resumo.totalCustoBDI;

  return {
    numElevatorias: Math.ceil(trechos.filter(t => t.profundidade > 5).length / 3),
    numBoosters: Math.ceil(trechos.filter(t => t.cotaTerrenoMontante - t.cotaTerrenoJusante < -2).length / 2),
    numPVs: pvSet.size,
    numHidrometros: Math.ceil(premissas.totalLigacoes * 0.36),
    volEscavacao: resumo.totalVolumeEscavacao,
    volReaterro: resumo.totalVolumeReaterro,
    areaRestauracao: resumo.totalAreaAsfalto + resumo.totalAreaPasseio,
    redePorDN,
    custoTotal,
    custoPorLigacao: premissas.totalLigacoes > 0 ? custoTotal / premissas.totalLigacoes : 0,
    custoPorMetro: extensaoTotal > 0 ? custoTotal / extensaoTotal : 0,
    eficienciaHidraulica: trechos.filter(t => t.declividade > 0.005).length / Math.max(trechos.length, 1),
    extensaoTotal,
  };
}

// ── Cronograma físico-financeiro ────────────────────────────────────────────

export interface CronogramaMensal {
  mes: number;
  execucao: number;          // % acumulado
  custoDireto: number;
  custoIndireto: number;
  reservaTecnica: number;
  totalMes: number;
  acumulado: number;
}

export function gerarCronogramaFisicoFinanceiro(
  custoTotal: number,
  premissas: PremissasPlanejamento
): CronogramaMensal[] {
  const meses = premissas.duracaoMeses;
  const cronograma: CronogramaMensal[] = [];
  let acumulado = 0;

  for (let m = 1; m <= meses; m++) {
    // Curva S (distribuição logística)
    const x = m / meses;
    const execAcum = 1 / (1 + Math.exp(-10 * (x - 0.5)));
    const execMes = m === 1 ? execAcum : execAcum - (1 / (1 + Math.exp(-10 * ((m - 1) / meses - 0.5))));

    const custoDireto = custoTotal * execMes;
    const custoIndireto = custoDireto * premissas.custoIndiretoPerc / 100;
    const reserva = custoDireto * premissas.reservaTecnicaPerc / 100;
    const totalMes = custoDireto + custoIndireto + reserva;
    acumulado += totalMes;

    cronograma.push({
      mes: m,
      execucao: +(execAcum ?? 0).toFixed(6),
      custoDireto: +(custoDireto ?? 0).toFixed(2),
      custoIndireto: +(custoIndireto ?? 0).toFixed(2),
      reservaTecnica: +(reserva ?? 0).toFixed(2),
      totalMes: +(totalMes ?? 0).toFixed(2),
      acumulado: +(acumulado ?? 0).toFixed(2),
    });
  }

  return cronograma;
}

// ── Mapa de riscos ──────────────────────────────────────────────────────────

export interface Risco {
  categoria: string;
  risco: string;
  probabilidade: string;
  impacto: string;
  mitigacao: string;
}

export function gerarMapaRiscos(trechos: TrechoRede[]): Risco[] {
  const riscos: Risco[] = [
    { categoria: 'Técnico', risco: 'Profundidade excessiva em trechos de esgoto', probabilidade: 'Alta', impacto: 'Alto', mitigacao: 'Prever elevatória e ajustar caminhamento' },
    { categoria: 'Técnico', risco: 'Baixa pressão em cotas altas', probabilidade: 'Alta', impacto: 'Alto', mitigacao: 'Inserir booster ou reservatório setorial' },
    { categoria: 'Ambiental', risco: 'Interferência em área sensível', probabilidade: 'Média', impacto: 'Alto', mitigacao: 'Compatibilizar implantação e remanejamento' },
    { categoria: 'Social', risco: 'Conflito operacional em área ocupada', probabilidade: 'Alta', impacto: 'Médio', mitigacao: 'Planejamento por frentes e comunicação' },
    { categoria: 'Custos', risco: 'Escavação acima do previsto', probabilidade: 'Média', impacto: 'Médio', mitigacao: 'Reserva técnica e faseamento' },
  ];

  // Add dynamic risks based on data
  const profundos = trechos.filter(t => t.profundidade > 4).length;
  if (profundos > 5) {
    riscos.push({ categoria: 'Técnico', risco: `${profundos} trechos com prof. > 4m`, probabilidade: 'Alta', impacto: 'Alto', mitigacao: 'Escoramento especial e rebaixamento de lençol' });
  }

  return riscos;
}

// ── Atributos (tabela completa de ligações/trechos) ─────────────────────────

export interface AtributoLinha {
  connection_id: string;
  cluster_id: string;
  x: number; y: number; z: number;
  network_type: string;
  diameter_mm: number;
  estimated_flow_ls: number;
  entry_level_m: number;
  exit_level_m: number;
  network_depth_m: number;
  material: string;
  declivity_pct: number;
  distance_to_connection_m: number;
  bairro_setor: string;
  occupation_type: string;
  terrain_type: string;
  status: string;
}

export function gerarAtributos(trechos: TrechoRede[]): AtributoLinha[] {
  return trechos.map((t, i) => ({
    connection_id: `LIG_${String(i + 1).padStart(4, '0')}`,
    cluster_id: String(Math.floor(i / 10)),
    x: t.coordX,
    y: t.coordY,
    z: t.cotaTerrenoMontante,
    network_type: 'esgoto',
    diameter_mm: t.dn > 2 ? t.dn : t.dn * 1000,
    estimated_flow_ls: t.vazaoM3s * 1000 || 0.015,
    entry_level_m: t.cotaTerrenoMontante,
    exit_level_m: t.cotaFundoMontante,
    network_depth_m: t.profundidade,
    material: t.material || 'PVC',
    declivity_pct: +((t.declividade * 100) ?? 0).toFixed(4),
    distance_to_connection_m: t.extensao,
    bairro_setor: t.nomeRua || 'Sem setor',
    occupation_type: 'residencial',
    terrain_type: t.profundidade > 3 ? 'Montanhoso' : 'Urbano',
    status: 'projeto',
  }));
}

// ── EXPORTAR XLSX COMPLETO ──────────────────────────────────────────────────

export function exportarPlanejamentoXLSX(
  trechos: TrechoRede[],
  calculados: TrechoCalculado[],
  resumo: ResumoGeral,
  config: SystemConfig,
  premissas: PremissasPlanejamento = DEFAULT_PREMISSAS
) {
  if (typeof XLSX === 'undefined') {
    import('xlsx').then(mod => {
      doExport(mod, trechos, calculados, resumo, config, premissas);
    }).catch(() => alert('SheetJS não disponível'));
    return;
  }
  doExport(XLSX, trechos, calculados, resumo, config, premissas);
}

function doExport(
  XLSX: any,
  trechos: TrechoRede[],
  calculados: TrechoCalculado[],
  resumo: ResumoGeral,
  config: SystemConfig,
  premissas: PremissasPlanejamento
) {
  const wb = XLSX.utils.book_new();
  const resumoPlan = calcularResumoPlanejamento(trechos, calculados, resumo, premissas);

  // ── ABA 1: PREMISSAS_GERAIS ──
  const premissasData = [
    ['PREMISSAS GERAIS', ''],
    ['', ''],
    ['', ''],
    ['Total de ligações', premissas.totalLigacoes],
    ['População atendida', premissas.populacaoAtendida],
    ['Demanda per capita (l/hab.dia)', premissas.demandaPerCapita],
    ['Coeficiente K1', premissas.k1],
    ['Coeficiente K2', premissas.k2],
    ['Perdas na rede (%)', premissas.perdasRede],
    ['Vida útil do projeto (anos)', premissas.vidaUtilAnos],
    ['Taxa de crescimento populacional (%/ano)', premissas.taxaCrescimento],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(premissasData), 'PREMISSAS_GERAIS');

  // ── ABA 2: RESUMO_QUANTITATIVO ──
  const resumoData: any[][] = [
    ['RESUMO QUANTITATIVO', ''],
    ['', ''],
    ['', ''],
    ['Número de elevatórias', resumoPlan.numElevatorias],
    ['Número de boosters', resumoPlan.numBoosters],
    ['Número de poço de visita', resumoPlan.numPVs],
    ['Número de hidrômetros', resumoPlan.numHidrometros],
    ['Volume de escavação (m³)', +(resumoPlan.volEscavacao ?? 0).toFixed(3)],
    ['Volume de reaterro (m³)', +(resumoPlan.volReaterro ?? 0).toFixed(3)],
    ['Área de restauração (m²)', +(resumoPlan.areaRestauracao ?? 0).toFixed(3)],
    ['Rede por diâmetro (m)', ''],
  ];
  Object.entries(resumoPlan.redePorDN).sort(([a], [b]) => +a - +b).forEach(([dn, metros]) => {
    resumoData.push([`DN ${dn}`, +(metros ?? 0).toFixed(3)]);
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(resumoData), 'RESUMO_QUANTITATIVO');

  // ── ABA 3: CRONOGRAMA_FISICO_FIN ──
  const cronograma = gerarCronogramaFisicoFinanceiro(resumoPlan.custoTotal, premissas);
  const cronoData: any[][] = [
    ['CRONOGRAMA FÍSICO-FINANCEIRO', '', '', '', '', '', ''],
    ['', '', '', '', '', '', ''],
    ['Mês', 'Execução', 'Custo Direto', 'Custo Indireto', 'Reserva Técnica', 'Total Mês', 'Acumulado'],
  ];
  cronograma.forEach(c => {
    cronoData.push([c.mes, c.execucao, c.custoDireto, c.custoIndireto, c.reservaTecnica, c.totalMes, c.acumulado]);
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(cronoData), 'CRONOGRAMA_FISICO_FIN');

  // ── ABA 4: MEMORIA_DE_CALCULO ──
  const memoriaData = [
    ['MEMÓRIA DE CÁLCULO', ''],
    ['', ''],
    ['', ''],
    ['Vazão de projeto', 'Q = Pop * qpc * K1 * K2 / 86400'],
    ['Perda de carga água', 'Hf = 10.67 * L * Q^1.852 / (C^1.852 * D^4.871)'],
    ['Velocidade água', 'v = Q / A'],
    ['Velocidade esgoto', 'V = (1/n) * R^(2/3) * S^(1/2)'],
    ['Lâmina relativa', 'y/D = Q / Qcap'],
    ['Profundidade mínima', `${config.validacao.profMinM} m`],
    ['Profundidade máxima', `${config.validacao.profMaxM} m`],
    ['NBR de referência', 'NBR 12218, NBR 9649, NBR 10844'],
    ['Coef. Manning', config.hidraulica.coefManning],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(memoriaData), 'MEMORIA_DE_CALCULO');

  // ── ABA 5: MAPA_DE_RISCOS ──
  const riscos = gerarMapaRiscos(trechos);
  const riscosData: any[][] = [
    ['MAPA DE RISCOS', '', '', '', ''],
    ['', '', '', '', ''],
    ['Categoria', 'Risco', 'Probabilidade', 'Impacto', 'Mitigação'],
  ];
  riscos.forEach(r => riscosData.push([r.categoria, r.risco, r.probabilidade, r.impacto, r.mitigacao]));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(riscosData), 'MAPA_DE_RISCOS');

  // ── ABA 6: INDICADORES ──
  const indicData = [
    ['INDICADORES', ''],
    ['', ''],
    ['', ''],
    ['Custo por ligação (R$)', +(resumoPlan.custoPorLigacao ?? 0).toFixed(2)],
    ['Custo por metro de rede (R$/m)', +(resumoPlan.custoPorMetro ?? 0).toFixed(2)],
    ['Índice de atendimento (%)', 1],
    ['Eficiência hidráulica (%)', +((resumoPlan.eficienciaHidraulica) ?? 0).toFixed(4)],
    ['Extensão total (m)', +(resumoPlan.extensaoTotal ?? 0).toFixed(2)],
    ['Total de trechos', trechos.length],
    ['BDI (%)', config.bdi.percentual],
    ['Projeto', config.projeto.nome],
    ['Engenheiro', config.projeto.engenheiroResponsavel],
    ['Contrato', config.projeto.contrato],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(indicData), 'INDICADORES');

  // ── ABA 7: ATRIBUTOS (todas as ligações) ──
  const atributos = gerarAtributos(trechos);
  const attrHeaders = [
    'TABELA DE ATRIBUTOS', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '',
  ];
  const attrColNames = [
    'connection_id', 'cluster_id', 'dbscan_cluster', 'x', 'y', 'z',
    'network_type', 'diameter_mm', 'estimated_flow_ls', 'pressure_available_mca',
    'entry_level_m', 'exit_level_m', 'network_depth_m', 'material', 'declivity_pct',
    'distance_to_connection_m', 'bairro_setor', 'occupation_type', 'inhabitants',
    'terrain_type', 'status',
  ];
  const attrData: any[][] = [attrHeaders, Array(21).fill(''), attrColNames];
  atributos.forEach(a => {
    attrData.push([
      a.connection_id, a.cluster_id, '-1',
      a.x, a.y, a.z,
      a.network_type, a.diameter_mm, a.estimated_flow_ls, '',
      a.entry_level_m, a.exit_level_m, a.network_depth_m,
      a.material, a.declivity_pct, a.distance_to_connection_m,
      a.bairro_setor, a.occupation_type, 4,
      a.terrain_type, a.status,
    ]);
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(attrData), 'ATRIBUTOS');

  // ── Download ──
  const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `planejamento_${premissas.totalLigacoes}_ligacoes_sabesp.xlsx`;
  a.click();
}
