// ============================================================================
// sabespOS.ts — Ordens de Serviço SABESP (MODULE 25)
// Ported from nota-de-servi-o3 / service-note-creator
// ============================================================================

import type { TrechoRede } from './engineeringTypes';

export interface OrdemServico {
  numero: string;
  contrato: string;
  nucleoTag: string;
  setor: string;
  logradouro: string;
  bairro: string;
  pvMontante: string;
  pvJusante: string;
  extensao: number;
  dn: number;
  material: string;
  profMedia: number;
  numLigacoes: number;
  custoEstimado: number;
  status: 'aberta' | 'em_execucao' | 'concluida' | 'cancelada';
  dataEmissao: string;
  dataInicio: string | null;
  dataConclusao: string | null;
  observacoes: string;
  trechoIds: string[];
}

const OS_KEY = 'cdt-ordens-servico';
let sequencial = 0;

export function getOrdens(): OrdemServico[] {
  try { const r = localStorage.getItem(OS_KEY); return r ? JSON.parse(r) : []; } catch { return []; }
}

export function saveOrdens(os: OrdemServico[]) { localStorage.setItem(OS_KEY, JSON.stringify(os)); }

/** Gera número sequencial: OSE-CONTRATO-NNNN */
export function gerarNumeroOS(contrato: string): string {
  const existentes = getOrdens();
  sequencial = Math.max(sequencial, existentes.length);
  sequencial++;
  return `OSE-${contrato}-${String(sequencial).padStart(4, '0')}`;
}

/** Gera OS a partir de um trecho */
export function gerarOS(trecho: TrechoRede, contrato: string, metrosPorLigacao: number = 6): OrdemServico {
  const numLig = Math.ceil(trecho.extensao / metrosPorLigacao);
  const os: OrdemServico = {
    numero: gerarNumeroOS(contrato),
    contrato,
    nucleoTag: '',
    setor: '',
    logradouro: trecho.nomeRua,
    bairro: '',
    pvMontante: trecho.montante,
    pvJusante: trecho.jusante,
    extensao: trecho.extensao,
    dn: trecho.dn * 1000,
    material: trecho.material,
    profMedia: trecho.profundidade,
    numLigacoes: numLig,
    custoEstimado: 0,
    status: 'aberta',
    dataEmissao: new Date().toISOString().slice(0, 10),
    dataInicio: null,
    dataConclusao: null,
    observacoes: '',
    trechoIds: [`${trecho.montante}-${trecho.jusante}`],
  };

  const existentes = getOrdens();
  existentes.push(os);
  saveOrdens(existentes);
  return os;
}

/** Gera OS para múltiplos trechos (agrupados por rua) */
export function gerarOSPorRua(trechos: TrechoRede[], contrato: string): OrdemServico[] {
  const porRua = new Map<string, TrechoRede[]>();
  trechos.forEach(t => {
    const rua = t.nomeRua || 'Sem rua';
    (porRua.get(rua) ?? (porRua.set(rua, []), porRua.get(rua)!)).push(t);
  });

  const ordens: OrdemServico[] = [];
  porRua.forEach((grupo, rua) => {
    const extTotal = grupo.reduce((s, t) => s + t.extensao, 0);
    const os: OrdemServico = {
      numero: gerarNumeroOS(contrato),
      contrato,
      nucleoTag: '',
      setor: '',
      logradouro: rua,
      bairro: '',
      pvMontante: grupo[0].montante,
      pvJusante: grupo[grupo.length - 1].jusante,
      extensao: +(extTotal ?? 0).toFixed(2),
      dn: grupo[0].dn * 1000,
      material: grupo[0].material,
      profMedia: grupo.reduce((s, t) => s + t.profundidade, 0) / grupo.length,
      numLigacoes: Math.ceil(extTotal / 6),
      custoEstimado: 0,
      status: 'aberta',
      dataEmissao: new Date().toISOString().slice(0, 10),
      dataInicio: null,
      dataConclusao: null,
      observacoes: `${grupo.length} trechos`,
      trechoIds: grupo.map(t => `${t.montante}-${t.jusante}`),
    };
    ordens.push(os);
  });

  const existentes = getOrdens();
  existentes.push(...ordens);
  saveOrdens(existentes);
  return ordens;
}

export function atualizarOS(numero: string, updates: Partial<OrdemServico>) {
  const os = getOrdens().map(o => o.numero === numero ? { ...o, ...updates } : o);
  saveOrdens(os);
}
