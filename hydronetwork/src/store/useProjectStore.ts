import { useState, useEffect, useCallback } from 'react';
import type { TrechoRede, TrechoCalculado, ResumoGeral, LogEntry } from '@/lib/engines/engineeringTypes';
import type { SystemConfig } from '@/lib/engines/engineeringConfig';
import { DEFAULT_CONFIG } from '@/lib/engines/engineeringConfig';
import { calcularTrecho, calcularResumo } from '@/lib/engines/engineeringCalcs';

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

function loadState(): ProjectState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...parsed,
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

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
  window.dispatchEvent(new CustomEvent('project-state-changed'));
}

export function getProjectState(): ProjectState {
  return state;
}

export function setDadosBrutos(dados: TrechoRede[]) {
  state = { ...state, dadosBrutos: dados, trechosCalculados: [], resumo: null };
  saveState();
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
  addLogFn('SUCCESS', 'Sistema', `✅ ${resumo.totalTrechos} trechos processados | R$ ${resumo.totalCustoBDI.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`);
  return { calculados, resumo };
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
