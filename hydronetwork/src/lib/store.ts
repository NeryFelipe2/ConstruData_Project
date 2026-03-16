import { dbGet, dbSet, type OSEResult } from './engine';

export interface Trecho {
  montante: string; jusante: string; extensao: number; dn: number; material: string;
  cotaTerrenoMontante: number; cotaTerrenoJusante: number;
  cotaFundoMontante: number; cotaFundoJusante: number;
  profundidade: number; declividade: number; nomeRua: string;
  // Campos opcionais expandidos
  id?: string;
  pctConcluido?: number; metrosExec?: number; custoAcum?: number;
  prodPlan?: number; prodReal?: number; custoUnit?: number; bdi?: number;
  statusExec?: string;
  // Quantitativos calculados
  escavacao?: number; lastro?: number; envoltorio?: number; brita?: number;
  reaterro?: number; pavimentacao?: number; escoramento?: number;
  // Custos calculados
  custoTubo?: number; custoEscav?: number; custoReat?: number;
  custoPV?: number; custoPavim?: number; custoTotal?: number;
  // Cronograma
  equipe?: string; dataInicio?: string; dataFim?: string; duracao?: number;
  semana?: string;
  // Execução
  status?: 'planejado' | 'em_andamento' | 'concluido';
  // Materiais
  tuboBarras?: number;
  // Coordenadas (do parser DXF)
  coordX?: number; coordY?: number;
  coordXJusante?: number; coordYJusante?: number;
}

export interface AppConfig {
  n: number; k1: number; k2: number; c: number; pc: number; bdi: number; cunit?: number;
}

const DEFAULT_CFG: AppConfig = { n: 0.013, k1: 1.2, k2: 1.5, c: 0.8, pc: 200, bdi: 25, cunit: 450 };

let OS: OSEResult[] = dbGet<OSEResult[]>('os4') || [];
let TRECHOS: Trecho[] = dbGet<Trecho[]>('trechos4') || [];
let CFG: AppConfig = dbGet<AppConfig>('cfg4') || DEFAULT_CFG;

export function getOS() { return OS; }
export function getTrechos() { return TRECHOS; }
export function getCFG() { return CFG; }

export function saveAll() {
  dbSet('os4', OS);
  dbSet('trechos4', TRECHOS);
  dbSet('cfg4', CFG);
  window.dispatchEvent(new CustomEvent('project-state-changed'));
}

export function addOS(os: OSEResult) {
  const idx = OS.findIndex(o => o.numOS === os.numOS);
  if (idx >= 0) OS[idx] = os; else OS.push(os);
  saveAll();
}

export function deleteOS(numOS: string) {
  OS = OS.filter(o => o.numOS !== numOS);
  saveAll();
}

export function setTrechos(t: Trecho[]) { TRECHOS = t; saveAll(); }
export function addTrecho(t: Trecho) { TRECHOS.push(t); saveAll(); }
export function updateTrecho(index: number, updates: Partial<Trecho>) {
  if (index >= 0 && index < TRECHOS.length) {
    TRECHOS[index] = { ...TRECHOS[index], ...updates };
    saveAll();
  }
}
export function updateCFG(c: Partial<AppConfig>) { CFG = { ...CFG, ...c }; saveAll(); }

export function loadDemoData() {
  TRECHOS = [
    { montante: 'PV-01', jusante: 'PV-02', extensao: 52.3, dn: 200, material: 'PVC', cotaTerrenoMontante: 756.840, cotaTerrenoJusante: 755.920, cotaFundoMontante: 754.890, cotaFundoJusante: 753.560, profundidade: 1.95, declividade: 0.0254, nomeRua: 'Rua das Ac\u00E1cias' },
    { montante: 'PV-02', jusante: 'PV-03', extensao: 68.1, dn: 200, material: 'PVC', cotaTerrenoMontante: 755.920, cotaTerrenoJusante: 754.200, cotaFundoMontante: 753.560, cotaFundoJusante: 751.980, profundidade: 2.36, declividade: 0.0232, nomeRua: 'Rua das Ac\u00E1cias' },
    { montante: 'PV-03', jusante: 'PV-04', extensao: 45.0, dn: 200, material: 'PVC', cotaTerrenoMontante: 754.200, cotaTerrenoJusante: 753.100, cotaFundoMontante: 751.980, cotaFundoJusante: 750.890, profundidade: 2.22, declividade: 0.0242, nomeRua: 'Av. Brasil' },
    { montante: 'PV-04', jusante: 'PV-05', extensao: 81.7, dn: 250, material: 'PVC', cotaTerrenoMontante: 753.100, cotaTerrenoJusante: 751.500, cotaFundoMontante: 750.890, cotaFundoJusante: 749.100, profundidade: 2.21, declividade: 0.0219, nomeRua: 'Av. Brasil' },
    { montante: 'PV-05', jusante: 'PV-06', extensao: 39.5, dn: 250, material: 'PVC', cotaTerrenoMontante: 751.500, cotaTerrenoJusante: 750.800, cotaFundoMontante: 749.100, cotaFundoJusante: 748.200, profundidade: 2.40, declividade: 0.0228, nomeRua: 'Rua Paran\u00E1' },
  ];
  saveAll();
}

export function clearAll() {
  OS = []; TRECHOS = []; CFG = DEFAULT_CFG;
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith('cdt_')) keys.push(k);
  }
  keys.forEach(k => localStorage.removeItem(k));
}

export function exportBackup() {
  const d = { os: OS, trechos: TRECHOS, cfg: CFG, exported: new Date().toISOString() };
  const b = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b);
  a.download = 'ConstruData_backup_' + Date.now() + '.json';
  a.click();
  URL.revokeObjectURL(a.href);
}

export function importBackup(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = (ev) => {
      try {
        const d = JSON.parse(ev.target?.result as string);
        if (d.os) OS = d.os;
        if (d.trechos) TRECHOS = d.trechos;
        if (d.cfg) CFG = d.cfg;
        saveAll();
        resolve(OS.length);
      } catch { reject(new Error('Arquivo inv\u00E1lido')); }
    };
    r.readAsText(file);
  });
}
