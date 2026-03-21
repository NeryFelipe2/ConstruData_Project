import { useState, useEffect, useCallback } from 'react';
import type { TrechoRede, TrechoCalculado, ResumoGeral, LogEntry } from '@/lib/engines/engineeringTypes';
import type { SystemConfig } from '@/lib/engines/engineeringConfig';
import { DEFAULT_CONFIG } from '@/lib/engines/engineeringConfig';
import { calcularTrecho, calcularResumo } from '@/lib/engines/engineeringCalcs';
import { setTrechos as setLegacyTrechos } from '@/lib/store';

// Simple global store using localStorage + events
const STORAGE_KEY = 'sabesp-project-data';

interface ProjectState {
  dadosBrutos: TrechoRede[];
  trechosCalculados: TrechoCalculado[];
  resumo: ResumoGeral | null;
  config: SystemConfig;
  logs: LogEntry[];
}

function deepMerge<T extends Record<string, any>>(defaults: T, overrides: Partial<T> | undefined): T {
  if (!overrides) return { ...defaults };
  const result = { ...defaults } as any;
  for (const key of Object.keys(defaults)) {
    if (overrides[key] !== undefined && overrides[key] !== null) {
      if (typeof defaults[key] === 'object' && !Array.isArray(defaults[key]) && defaults[key] !== null) {
        result[key] = deepMerge(defaults[key], overrides[key] as any);
      } else {
        result[key] = overrides[key];
      }
    }
  }
  return result;
}

/** Ensure all numeric fields in resumo are actual numbers (JSON.stringify turns NaN→null) */
function sanitizeResumo(r: any): ResumoGeral | null {
  if (!r) return null;
  const n = (v: any) => (typeof v === 'number' && !Number.isNaN(v)) ? v : 0;
  return {
    totalExtensao: n(r.totalExtensao),
    totalVolumeEscavacao: n(r.totalVolumeEscavacao),
    totalVolumeLastro: n(r.totalVolumeLastro),
    totalVolumeEnvoltorio: n(r.totalVolumeEnvoltorio),
    totalVolumeReaterro: n(r.totalVolumeReaterro),
    totalVolumeExcedente: n(r.totalVolumeExcedente),
    totalAreaAsfalto: n(r.totalAreaAsfalto),
    totalAreaPasseio: n(r.totalAreaPasseio),
    totalCusto: n(r.totalCusto),
    totalCustoBDI: n(r.totalCustoBDI),
    totalDias: n(r.totalDias),
    totalTrechos: n(r.totalTrechos),
    trechosComAlerta: n(r.trechosComAlerta),
    trechosComErro: n(r.trechosComErro),
  };
}

function loadState(): ProjectState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...parsed,
        resumo: sanitizeResumo(parsed.resumo),
        config: deepMerge(DEFAULT_CONFIG, parsed.config),
      };
    }
  } catch {}
  return {
    dadosBrutos: [],
    trechosCalculados: [],
    resumo: null,
    config: DEFAULT_CONFIG,
    logs: [],
  };
}

let state = loadState();

/** Debounced save — avoid blocking the main thread with JSON.stringify on every update */
let _saveTimer: ReturnType<typeof setTimeout> | null = null;

function saveState() {
  // Dispatch event immediately so UI updates
  window.dispatchEvent(new CustomEvent('project-state-changed'));

  // Debounce the expensive localStorage write
  if (_saveTimer !== null) {
    clearTimeout(_saveTimer);
  }
  const doSave = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {}
  };
  // Use requestIdleCallback if available, otherwise setTimeout(0)
  if (typeof requestIdleCallback === 'function') {
    _saveTimer = setTimeout(() => {
      requestIdleCallback(doSave);
      _saveTimer = null;
    }, 0);
  } else {
    _saveTimer = setTimeout(() => {
      doSave();
      _saveTimer = null;
    }, 0);
  }
}

export function getProjectState(): ProjectState {
  return state;
}

/** Sync trechos from new store to legacy store (dn meters→mm) */
function syncToLegacyStore(trechos: TrechoRede[]) {
  try {
    const legacy = trechos.map(t => ({
      montante: t.montante,
      jusante: t.jusante,
      extensao: t.extensao,
      dn: Math.round(t.dn * 1000), // meters → mm
      material: t.material,
      cotaTerrenoMontante: t.cotaTerrenoMontante,
      cotaTerrenoJusante: t.cotaTerrenoJusante,
      cotaFundoMontante: t.cotaFundoMontante,
      cotaFundoJusante: t.cotaFundoJusante,
      profundidade: t.profundidade,
      declividade: t.declividade,
      nomeRua: t.nomeRua,
      coordX: t.coordX,
      coordY: t.coordY,
      coordXJusante: t.coordXJusante,
      coordYJusante: t.coordYJusante,
    }));
    setLegacyTrechos(legacy as any);
  } catch {}
}

export function setDadosBrutos(dados: TrechoRede[]) {
  state = { ...state, dadosBrutos: dados, trechosCalculados: [], resumo: null };
  saveState();
  syncToLegacyStore(dados);
}

export function setConfig(config: SystemConfig) {
  state = { ...state, config };
  saveState();
}

export function addLog(entry: LogEntry) {
  state = { ...state, logs: [...state.logs, entry] };
  saveState();
}

export function clearLogs() {
  state = { ...state, logs: [] };
  saveState();
}

export function processarCalculos(addLogFn: (level: LogEntry['level'], module: string, message: string) => void) {
  const { dadosBrutos, config } = state;
  addLogFn('INFO', 'Sistema', '🔧 Iniciando processamento...');
  const calculados = dadosBrutos.map(t => calcularTrecho(t, config, addLogFn));
  const resumo = calcularResumo(calculados);
  state = { ...state, trechosCalculados: calculados, resumo };
  saveState();
  addLogFn('SUCCESS', 'Sistema', `✅ ${resumo.totalTrechos} trechos processados | R$ ${(resumo.totalCustoBDI ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`);
  return { calculados, resumo };
}

/** Update a single trecho's execution status without reprocessing all data */
export function updateTrechoStatus(
  index: number,
  statusExec: TrechoRede['statusExec'],
  responsavel?: string,
  obs?: string
) {
  const trechos = [...state.dadosBrutos];
  if (index < 0 || index >= trechos.length) return;
  const now = new Date().toISOString().split('T')[0];
  const entry = { data: now, status: statusExec!, responsavel: responsavel || '', obs: obs || '' };
  trechos[index] = {
    ...trechos[index],
    statusExec,
    responsavel: responsavel !== undefined ? responsavel : trechos[index].responsavel,
    dataStatusExec: now,
    historico: [...(trechos[index].historico || []), entry],
  };
  state = { ...state, dadosBrutos: trechos };
  saveState();
  syncToLegacyStore(trechos);
}

export function resetProject() {
  state = {
    dadosBrutos: [],
    trechosCalculados: [],
    resumo: null,
    config: DEFAULT_CONFIG,
    logs: [],
  };
  saveState();
}

/** Load demo project data (5 trechos SABESP Santos) so all pages work without import */
export function loadDemoProject() {
  const demo: TrechoRede[] = [
    { montante: 'PV-01', jusante: 'PV-02', extensao: 52.3, dn: 0.200, material: 'PVC', cotaTerrenoMontante: 756.840, cotaTerrenoJusante: 755.920, cotaFundoMontante: 754.890, cotaFundoJusante: 753.560, profundidade: 1.95, declividade: 0.0254, tipoAcessorio: 'PV', nomeRua: 'Rua das Acacias', coordX: 366200, coordY: 7355400, coordXJusante: 366250, coordYJusante: 7355410, vazaoM3s: 0.005, diametroCalculado: 0.15 },
    { montante: 'PV-02', jusante: 'PV-03', extensao: 68.1, dn: 0.200, material: 'PVC', cotaTerrenoMontante: 755.920, cotaTerrenoJusante: 754.200, cotaFundoMontante: 753.560, cotaFundoJusante: 751.980, profundidade: 2.36, declividade: 0.0232, tipoAcessorio: 'PV', nomeRua: 'Rua das Acacias', coordX: 366250, coordY: 7355410, coordXJusante: 366310, coordYJusante: 7355430, vazaoM3s: 0.008, diametroCalculado: 0.15 },
    { montante: 'PV-03', jusante: 'PV-04', extensao: 45.0, dn: 0.200, material: 'PVC', cotaTerrenoMontante: 754.200, cotaTerrenoJusante: 753.100, cotaFundoMontante: 751.980, cotaFundoJusante: 750.890, profundidade: 2.22, declividade: 0.0242, tipoAcessorio: 'PV', nomeRua: 'Av. Brasil', coordX: 366310, coordY: 7355430, coordXJusante: 366350, coordYJusante: 7355460, vazaoM3s: 0.012, diametroCalculado: 0.15 },
    { montante: 'PV-04', jusante: 'PV-05', extensao: 81.7, dn: 0.250, material: 'PVC', cotaTerrenoMontante: 753.100, cotaTerrenoJusante: 751.500, cotaFundoMontante: 750.890, cotaFundoJusante: 749.100, profundidade: 2.21, declividade: 0.0219, tipoAcessorio: 'PV', nomeRua: 'Av. Brasil', coordX: 366350, coordY: 7355460, coordXJusante: 366420, coordYJusante: 7355490, vazaoM3s: 0.018, diametroCalculado: 0.20 },
    { montante: 'PV-05', jusante: 'PV-06', extensao: 39.5, dn: 0.250, material: 'PVC', cotaTerrenoMontante: 751.500, cotaTerrenoJusante: 750.800, cotaFundoMontante: 749.100, cotaFundoJusante: 748.200, profundidade: 2.40, declividade: 0.0228, tipoAcessorio: 'PV', nomeRua: 'Rua Parana', coordX: 366420, coordY: 7355490, coordXJusante: 366455, coordYJusante: 7355510, vazaoM3s: 0.022, diametroCalculado: 0.20 },
  ];
  setDadosBrutos(demo); // This also syncs to legacy store via syncToLegacyStore
  // Auto-calculate
  const addLog = () => {};
  processarCalculos(addLog as any);
}

export function useProjectStore(): ProjectState & { refresh: () => void } {
  const [, setTick] = useState(0);
  const refresh = useCallback(() => setTick(t => t + 1), []);

  useEffect(() => {
    const handler = () => refresh();
    window.addEventListener('project-state-changed', handler);
    return () => window.removeEventListener('project-state-changed', handler);
  }, [refresh]);

  return { ...getProjectState(), refresh };
}
