// ============================================================================
// rdoIntegration.ts — RDO → Medição → Curva S (MODULE 24)
// ============================================================================

import { getRDOs, type RDOEntry } from './rdoEngine';

// ── Types for IntegrationDashboard compatibility ──
export interface IntegrationModule { id: string; name: string; icon: string; active: boolean; }
export interface IntegrationAlert { id: string; severity: string; message: string; module: string; timestamp: string; }
export interface EVMIndicators { spi: number; cpi: number; eac: number; tcpi: number; sv: number; cv: number; }
export interface CurvaSData { mesRef: string; planejado: number; executado: number; }
export interface PredictiveAnalysis { tendencia: string; previsao: string; confianca: number; }
export interface WorkflowState { id: string; status: string; level: string; approvals: any[]; }
export interface LPSConnection { connected: boolean; lastSync: string; }
export interface QGISConnection { connected: boolean; layers: string[]; }

// ── Stub functions for IntegrationDashboard ──
export function loadAlerts(): IntegrationAlert[] { return []; }
export function saveAlerts(_a: IntegrationAlert[]) {}
export function calculateEVM(_m: any[]): EVMIndicators { return { spi: 1, cpi: 1, eac: 0, tcpi: 1, sv: 0, cv: 0 }; }
export function generateCurvaS(_m: any[]): CurvaSData[] { return []; }
export function loadExecutionRecords(): any[] { return []; }
export function loadOccurrences(): any[] { return []; }
export function generatePredictiveAnalysis(_m: any[]): PredictiveAnalysis { return { tendencia: 'estavel', previsao: '', confianca: 0.8 }; }
export function loadLPSConfig(): LPSConnection { return { connected: false, lastSync: '' }; }
export function saveLPSConfig(_c: LPSConnection) {}
export function loadQGISConfig(): QGISConnection { return { connected: false, layers: [] }; }
export function exportToPrimaveraP6XML(_t: any[]) { return '<xml/>'; }
export function exportToMSProjectXML(_t: any[]) { return '<xml/>'; }
export function exportToSAPIDOC(_t: any[]) { return ''; }
export function exportToTOTVS(_t: any[]) { return ''; }
export function exportToGeoJSON(_t: any[]) { return '{}'; }
export function loadWorkflows(): WorkflowState[] { return []; }
export function getApprovalLabel(level: string) { return level; }
export function getApprovalLevels() { return ['fiscal', 'residente', 'gestor', 'cliente']; }

// ── Additional stubs for RDOExecutionForm ──
export interface ExecutionRecord { id: string; trechoId: string; data: string; metros: number; tipo: string; }
export interface Occurrence { id: string; tipo: string; descricao: string; data: string; severity: string; }
export type OccurrenceType = 'clima' | 'acidente' | 'material' | 'equipamento' | 'outro';
export type AlertSeverity = 'info' | 'warning' | 'error' | 'critical';
export function syncTrechoProgress(_trechoId: string, _metros: number) {}
export function saveExecutionRecords(_records: ExecutionRecord[]) { localStorage.setItem('cdt-exec-records', JSON.stringify(_records)); }
export function saveOccurrences(_occs: Occurrence[]) { localStorage.setItem('cdt-occurrences', JSON.stringify(_occs)); }
export function createAlert(_msg: string, _severity: AlertSeverity = 'info'): IntegrationAlert { return { id: Date.now().toString(), severity: _severity, message: _msg, module: 'RDO', timestamp: new Date().toISOString() }; }
export function calculateQuantitativos(_trechoId: string) { return { escavacao: 0, reaterro: 0, tubo: 0, pv: 0 }; }
export function initWorkflow(_rdoId: string): WorkflowState { return { id: _rdoId, status: 'pending', level: 'fiscal', approvals: [] }; }

// ── Additional types for RDO ──
export type ClimaCond = 'bom' | 'nublado' | 'chuva' | 'impraticavel';
export function exportRDOToTXT(_rdos: any[]) { return _rdos.map((r: any) => `${r.id} | ${r.data} | ${r.metrosAvancados}m`).join('\n'); }
export function exportRDOToExcel(_rdos: any[]) { /* stub */ }
export function exportIntegrationReport(_data: any) { return ''; }
export function runSync(_modules: string[]) { return { success: true, synced: _modules }; }
export function exportQuantitativosCSV(_t: any[]) { return 'trecho;escavacao;reaterro\n'; }

/** Integration modules config */
export const INTEGRATION_MODULES = [
  { id: 'trechos', name: 'Trechos', icon: 'Waves', active: true },
  { id: 'gantt', name: 'Cronograma', icon: 'Calendar', active: true },
  { id: 'custos', name: 'Custos', icon: 'DollarSign', active: true },
  { id: 'mapa', name: 'Mapa', icon: 'Map', active: true },
  { id: 'epanet', name: 'EPANET', icon: 'Beaker', active: false },
  { id: 'qgis', name: 'QGIS', icon: 'Layers', active: false },
  { id: 'lps', name: 'LPS/ERP', icon: 'ClipboardList', active: false },
] as const;

export interface MedicaoMensal {
  mesRef: string;           // YYYY-MM
  numMedicao: number;
  metrosExecutados: number;
  metrosAcumulados: number;
  percentExec: number;
  valorMedido: number;
  valorAcumulado: number;
  percentFinanceiro: number;
}

export interface CurvaSPonto {
  mesRef: string;
  planejado: number;   // % acumulado
  executado: number;    // % acumulado
  desvio: number;       // executado - planejado
}

/** Gera boletim de medição a partir dos RDOs */
export function gerarMedicoesMensais(
  extensaoTotal: number,
  custoTotal: number,
  meses: string[]  // ['2026-03', '2026-04', ...]
): MedicaoMensal[] {
  const rdos = getRDOs();
  let acumMetros = 0;
  let acumValor = 0;

  return meses.map((mes, i) => {
    const rdosMes = rdos.filter(r => r.data.startsWith(mes));
    const metrosMes = rdosMes.reduce((s, r) => s + r.metrosAvancados, 0);
    acumMetros += metrosMes;
    const pctExec = extensaoTotal > 0 ? (acumMetros / extensaoTotal) * 100 : 0;
    const valorMes = custoTotal > 0 ? (metrosMes / extensaoTotal) * custoTotal : 0;
    acumValor += valorMes;

    return {
      mesRef: mes,
      numMedicao: i + 1,
      metrosExecutados: metrosMes,
      metrosAcumulados: acumMetros,
      percentExec: +(pctExec ?? 0).toFixed(2),
      valorMedido: +(valorMes ?? 0).toFixed(2),
      valorAcumulado: +(acumValor ?? 0).toFixed(2),
      percentFinanceiro: custoTotal > 0 ? +(((acumValor / custoTotal) * 100) ?? 0).toFixed(2) : 0,
    };
  });
}

/** Gera Curva S (planejado vs executado) */
export function gerarCurvaS(
  medicoes: MedicaoMensal[],
  totalMeses: number,
  distribuicao: 'linear' | 'scurve' = 'scurve'
): CurvaSPonto[] {
  return medicoes.map((m, i) => {
    let planejado: number;
    if (distribuicao === 'linear') {
      planejado = ((i + 1) / totalMeses) * 100;
    } else {
      // S-curve (logistic)
      const x = (i + 1) / totalMeses;
      planejado = 100 / (1 + Math.exp(-10 * (x - 0.5)));
    }

    return {
      mesRef: m.mesRef,
      planejado: +(planejado ?? 0).toFixed(2),
      executado: m.percentExec,
      desvio: +((m.percentExec - planejado) ?? 0).toFixed(2),
    };
  });
}
