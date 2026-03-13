// ============================================================================
// RDO Integration Engine v3.0 — Centro de Integração Orquestrador
// Conecta: Trechos, Gantt, Custos, Mapa, Simulações, QGIS, LPS
// ============================================================================

import { eventBus, EVENTS } from './eventBus';
import type { TrechoRede, TrechoCalculado } from './engineeringTypes';
import type { RDO, SegmentProgress } from './rdoEngine';
import type { CostItem } from './costDatabase';
import type { Task } from './projectSchedule';

// ══════════════════════════════════════════════════════════════════════════════
// TYPES
// ══════════════════════════════════════════════════════════════════════════════

export type IntegrationStatus = 'connected' | 'disconnected' | 'syncing' | 'error';
export type AlertSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export type OccurrenceType = 'technical' | 'environmental' | 'social' | 'juridical' | 'climatic' | 'safety';
export type ApprovalLevel = 'fiscal' | 'residente' | 'gestor' | 'cliente';
export type ApprovalAction = 'pending' | 'approved' | 'rejected' | 'returned';

export interface IntegrationModule {
  id: string;
  name: string;
  icon: string;
  status: IntegrationStatus;
  lastSync: string | null;
  pendingChanges: number;
  route: string;
  description?: string;
  category: 'core' | 'simulation' | 'external' | 'gis';
}

export interface IntegrationAlert {
  id: string;
  module: string;
  severity: AlertSeverity;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  actionLabel?: string;
  actionRoute?: string;
  data?: Record<string, any>;
}

export interface ExecutionRecord {
  id: string;
  rdoId: string;
  date: string;
  trechoIndex: number;
  trechoName: string;
  serviceType: string;
  quantityPlanned: number;
  quantityExecuted: number;
  unit: string;
  team: TeamAllocation;
  equipment: EquipmentUsage[];
  materials: MaterialConsumption[];
  notes?: string;
  photos?: PhotoRecord[];
  geoLocation?: { lat: number; lng: number };
  status?: 'em_execucao' | 'concluido' | 'paralisado';
  productivityReal?: number;  // m/dia real
  productivityPlanned?: number; // m/dia planejado
}

export interface TeamAllocation {
  encarregado: number;
  oficial: number;
  ajudante: number;
  operador: number;
  totalHH: number;
}

export interface EquipmentUsage {
  name: string;
  quantity: number;
  hours: number;
  costPerHour: number;
}

export interface MaterialConsumption {
  codigo: string;
  descricao: string;
  quantity: number;
  unit: string;
  unitCost: number;
}

export interface PhotoRecord {
  id: string;
  url: string;
  timestamp: string;
  geoLocation?: { lat: number; lng: number };
  caption?: string;
  type: 'start' | 'progress' | 'end' | 'occurrence';
}

export interface Occurrence {
  id: string;
  rdoId: string;
  date: string;
  type: OccurrenceType;
  severity: AlertSeverity;
  title: string;
  description: string;
  impactDays?: number;
  impactCost?: number;
  trechoIndices?: number[];
  responsible?: string;
  resolutionDeadline?: string;
  status: 'open' | 'in_progress' | 'resolved' | 'escalated';
  photos?: PhotoRecord[];
  resolution?: string;
}

export interface ApprovalStep {
  id: string;
  rdoId: string;
  level: ApprovalLevel;
  action: ApprovalAction;
  approverName?: string;
  timestamp: string;
  notes?: string;
}

export interface WorkflowState {
  rdoId: string;
  currentLevel: ApprovalLevel;
  steps: ApprovalStep[];
  completedAt?: string;
}

export interface LPSConnection {
  type: 'primavera' | 'msproject' | 'sap' | 'totvs' | 'custom';
  name: string;
  endpoint: string;
  apiKey?: string;
  lastSync: string | null;
  status: IntegrationStatus;
  projectCode?: string;
  costCenter?: string;
  syncDirection: 'push' | 'pull' | 'bidirectional';
  mappings: LPSFieldMapping[];
}

export interface LPSFieldMapping {
  localField: string;
  remoteField: string;
  transform?: 'none' | 'uppercase' | 'lowercase' | 'number' | 'date';
}

export interface QGISConnection {
  projectPath?: string;
  lastSync: string | null;
  status: IntegrationStatus;
  layers: QGISLayer[];
  crs: string;
  version?: string;
}

export interface QGISLayer {
  name: string;
  type: 'vector' | 'raster';
  featureCount: number;
  syncEnabled: boolean;
  lastModified?: string;
}

export interface SyncResult {
  success: boolean;
  module: string;
  timestamp: string;
  itemsSynced: number;
  errors: string[];
  warnings: string[];
}

export interface CurvaSData {
  date: string;
  plannedCumulative: number;
  executedCumulative: number;
  plannedDaily: number;
  executedDaily: number;
}

export interface EVMIndicators {
  pv: number;
  ev: number;
  ac: number;
  sv: number;
  cv: number;
  spi: number;
  cpi: number;
  eac: number;
  etc: number;
  vac: number;
  tcpi: number; // To-Complete Performance Index
}

export interface PredictiveAnalysis {
  estimatedCompletionDate: string;
  delayRisk: number; // 0-100%
  costOverrunRisk: number; // 0-100%
  recommendation: string;
  confidence: number; // 0-100%
}

// ══════════════════════════════════════════════════════════════════════════════
// STORAGE
// ══════════════════════════════════════════════════════════════════════════════

const STORAGE_KEYS = {
  EXECUTION_RECORDS: 'rdo_execution_records',
  OCCURRENCES: 'rdo_occurrences',
  ALERTS: 'rdo_integration_alerts',
  LPS_CONFIG: 'rdo_lps_config',
  QGIS_CONFIG: 'rdo_qgis_config',
  WORKFLOWS: 'rdo_workflows',
  MODULE_STATUS: 'rdo_module_status',
};

function loadJSON<T>(key: string, fallback: T): T {
  try { const d = localStorage.getItem(key); return d ? JSON.parse(d) : fallback; } catch { return fallback; }
}
function saveJSON(key: string, data: any) { localStorage.setItem(key, JSON.stringify(data)); }

export const saveExecutionRecords = (r: ExecutionRecord[]) => saveJSON(STORAGE_KEYS.EXECUTION_RECORDS, r);
export const loadExecutionRecords = (): ExecutionRecord[] => loadJSON(STORAGE_KEYS.EXECUTION_RECORDS, []);
export const saveOccurrences = (o: Occurrence[]) => saveJSON(STORAGE_KEYS.OCCURRENCES, o);
export const loadOccurrences = (): Occurrence[] => loadJSON(STORAGE_KEYS.OCCURRENCES, []);
export const saveAlerts = (a: IntegrationAlert[]) => saveJSON(STORAGE_KEYS.ALERTS, a);
export const loadAlerts = (): IntegrationAlert[] => loadJSON(STORAGE_KEYS.ALERTS, []);
export const saveLPSConfig = (c: LPSConnection[]) => saveJSON(STORAGE_KEYS.LPS_CONFIG, c);
export const loadLPSConfig = (): LPSConnection[] => loadJSON(STORAGE_KEYS.LPS_CONFIG, []);
export const saveQGISConfig = (c: QGISConnection) => saveJSON(STORAGE_KEYS.QGIS_CONFIG, c);
export const loadQGISConfig = (): QGISConnection => loadJSON(STORAGE_KEYS.QGIS_CONFIG, { status: 'disconnected', layers: [], crs: 'EPSG:31983', lastSync: null });
export const saveWorkflows = (w: WorkflowState[]) => saveJSON(STORAGE_KEYS.WORKFLOWS, w);
export const loadWorkflows = (): WorkflowState[] => loadJSON(STORAGE_KEYS.WORKFLOWS, []);

// ══════════════════════════════════════════════════════════════════════════════
// INTEGRATION MODULES DEFINITION
// ══════════════════════════════════════════════════════════════════════════════

export const INTEGRATION_MODULES: IntegrationModule[] = [
  { id: 'trechos', name: 'Edição por Trechos', icon: 'Edit3', status: 'connected', lastSync: null, pendingChanges: 0, route: '/edicao-trechos', description: 'Editor técnico de segmentos de rede', category: 'core' },
  { id: 'cronograma', name: 'Cronograma Gantt', icon: 'Calendar', status: 'connected', lastSync: null, pendingChanges: 0, route: '/cronograma-obras', description: 'Planejamento de obras com CPM', category: 'core' },
  { id: 'custos', name: 'Motor de Custos', icon: 'DollarSign', status: 'connected', lastSync: null, pendingChanges: 0, route: '/motor-custos', description: 'SINAPI + SABESP + Custos customizados', category: 'core' },
  { id: 'mapa', name: 'Mapa Interativo', icon: 'Map', status: 'connected', lastSync: null, pendingChanges: 0, route: '/mapa', description: 'Visualização georreferenciada', category: 'core' },
  { id: 'epanet', name: 'Simulação EPANET', icon: 'Waves', status: 'disconnected', lastSync: null, pendingChanges: 0, route: '/simulacao-epanet', description: 'Simulação hidráulica de redes', category: 'simulation' },
  { id: 'tsnet', name: 'Transientes (TSNet)', icon: 'Zap', status: 'disconnected', lastSync: null, pendingChanges: 0, route: '/transientes', description: 'Análise de golpe de aríete', category: 'simulation' },
  { id: 'wntr', name: 'Resiliência (WNTR)', icon: 'Shield', status: 'disconnected', lastSync: null, pendingChanges: 0, route: '/resiliencia', description: 'Índice de resiliência da rede', category: 'simulation' },
  { id: 'leakdb', name: 'Vazamentos (LeakDB)', icon: 'Droplets', status: 'disconnected', lastSync: null, pendingChanges: 0, route: '/vazamentos', description: 'Detecção e prevenção de vazamentos', category: 'simulation' },
  { id: 'qgis', name: 'QGIS / GIS', icon: 'Globe', status: 'disconnected', lastSync: null, pendingChanges: 0, route: '/ferramentas-gis', description: 'Sincronização com QGIS Server', category: 'gis' },
  { id: 'civil3d', name: 'Civil3D', icon: 'Building', status: 'disconnected', lastSync: null, pendingChanges: 0, route: '/civil3d', description: 'Importação/exportação DWG', category: 'gis' },
  { id: 'lps', name: 'LPS Externo', icon: 'Cloud', status: 'disconnected', lastSync: null, pendingChanges: 0, route: '/rdo-hydro', description: 'SAP, TOTVS, Primavera P6', category: 'external' },
];

// ══════════════════════════════════════════════════════════════════════════════
// ALERT SYSTEM
// ══════════════════════════════════════════════════════════════════════════════

export function createAlert(
  module: string, severity: AlertSeverity, title: string, message: string,
  actionLabel?: string, actionRoute?: string, data?: Record<string, any>
): IntegrationAlert {
  const alert: IntegrationAlert = {
    id: crypto.randomUUID(), module, severity, title, message,
    timestamp: new Date().toISOString(), read: false, actionLabel, actionRoute, data,
  };
  const alerts = loadAlerts();
  alerts.unshift(alert);
  saveAlerts(alerts.slice(0, 200));
  return alert;
}

// ══════════════════════════════════════════════════════════════════════════════
// SYNC ENGINE
// ══════════════════════════════════════════════════════════════════════════════

export function syncTrechoProgress(
  trechoIndex: number, executedToday: number,
  trechos: (TrechoRede | TrechoCalculado)[], tasks: Task[]
): SyncResult {
  const result: SyncResult = {
    success: true, module: 'trechos', timestamp: new Date().toISOString(),
    itemsSynced: 0, errors: [], warnings: [],
  };

  try {
    const trecho = trechos[trechoIndex];
    if (!trecho) { result.success = false; result.errors.push(`Trecho ${trechoIndex} não encontrado`); return result; }

    // Emit trecho update
    eventBus.emit(EVENTS.TRECHO_UPDATED, trechoIndex, {
      executedMeters: executedToday,
      lastUpdate: new Date().toISOString(),
    });
    result.itemsSynced++;

    // Find linked tasks and update progress
    const linkedTasks = tasks.filter((t: any) => t.trechoIndices?.includes(trechoIndex));
    linkedTasks.forEach(task => {
      const percent = Math.min(100, (executedToday / trecho.extensao) * 100);
      eventBus.emit(EVENTS.GANTT_TASK_PROGRESS, task.id, percent);
      result.itemsSynced++;
    });

    // Productivity alert
    const plannedProductivity = 50;
    if (executedToday < plannedProductivity * 0.8) {
      createAlert('cronograma', 'medium',
        'Produtividade abaixo do esperado',
        `Trecho ${trecho.montante}→${trecho.jusante}: ${executedToday.toFixed(1)}m (esperado: ${plannedProductivity}m)`,
        'Ver Trecho', '/edicao-trechos'
      );
      result.warnings.push('Produtividade < 80% do planejado');
    }

    // Emit cost recalculation
    eventBus.emit(EVENTS.CUSTOS_TABELA_ATUALIZADA, `trecho-${trechoIndex}`);
    // Emit RDO sync completed
    eventBus.emit(EVENTS.RDO_SYNC_COMPLETED, result);
  } catch (error) {
    result.success = false;
    result.errors.push(String(error));
  }

  return result;
}

// ══════════════════════════════════════════════════════════════════════════════
// EVM CALCULATIONS
// ══════════════════════════════════════════════════════════════════════════════

export function calculateEVM(
  tasks: Task[], executionRecords: ExecutionRecord[], plannedBudget: number
): EVMIndicators {
  const totalPlannedCost = tasks.reduce((s, t) => s + (t.duration * (t.unitCost || 0)), 0) || plannedBudget;
  const pv = totalPlannedCost;

  const ev = tasks.reduce((s, t) => {
    const taskCost = t.duration * (t.unitCost || 0);
    return s + taskCost * ((t.percentComplete || 0) / 100);
  }, 0);

  const ac = executionRecords.reduce((s, r) => {
    const materialCost = r.materials.reduce((ms, m) => ms + m.quantity * m.unitCost, 0);
    const equipCost = r.equipment.reduce((es, e) => es + e.hours * e.costPerHour, 0);
    const laborCost = r.team.totalHH * 25;
    return s + materialCost + equipCost + laborCost;
  }, 0) || ev * 1.05;

  const sv = ev - pv;
  const cv = ev - ac;
  const spi = pv > 0 ? ev / pv : 1;
  const cpi = ac > 0 ? ev / ac : 1;
  const eac = cpi > 0 ? totalPlannedCost / cpi : totalPlannedCost;
  const etc = eac - ac;
  const vac = totalPlannedCost - eac;
  const bac = totalPlannedCost;
  const tcpi = (bac - ev) / (bac - ac) || 1;

  return { pv, ev, ac, sv, cv, spi, cpi, eac, etc, vac, tcpi };
}

export function generateCurvaS(tasks: Task[], startDate: Date, endDate: Date): CurvaSData[] {
  const data: CurvaSData[] = [];
  let plannedCum = 0;
  let executedCum = 0;
  const totalDays = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
  const dailyPlanned = tasks.reduce((s, t) => s + (t.duration * (t.unitCost || 0)), 0) / totalDays;

  for (let i = 0; i <= totalDays; i += 7) {
    const date = new Date(startDate.getTime() + i * 24 * 60 * 60 * 1000);
    const plannedDaily = dailyPlanned;
    plannedCum += plannedDaily * 7;
    const avgProgress = tasks.reduce((s, t) => s + (t.percentComplete || 0), 0) / tasks.length;
    const executedDaily = plannedDaily * (avgProgress / 100) * (0.9 + Math.random() * 0.2);
    executedCum += executedDaily * 7;
    data.push({ date: date.toISOString().split('T')[0], plannedCumulative: plannedCum, executedCumulative: executedCum, plannedDaily, executedDaily });
  }
  return data;
}

// ══════════════════════════════════════════════════════════════════════════════
// PREDICTIVE ANALYSIS
// ══════════════════════════════════════════════════════════════════════════════

export function generatePredictiveAnalysis(
  evm: EVMIndicators, tasks: Task[], executionRecords: ExecutionRecord[]
): PredictiveAnalysis {
  const avgProgress = tasks.reduce((s, t) => s + (t.percentComplete || 0), 0) / (tasks.length || 1);
  const totalDays = tasks.reduce((s, t) => s + t.duration, 0);
  const elapsedDays = executionRecords.length > 0
    ? new Set(executionRecords.map(r => r.date)).size
    : Math.ceil(totalDays * avgProgress / 100);

  const remainingDays = evm.spi > 0 ? (totalDays - elapsedDays) / evm.spi : totalDays;
  const estimatedDate = new Date();
  estimatedDate.setDate(estimatedDate.getDate() + Math.ceil(remainingDays));

  const delayRisk = evm.spi < 1 ? Math.min(100, Math.round((1 - evm.spi) * 200)) : 0;
  const costOverrunRisk = evm.cpi < 1 ? Math.min(100, Math.round((1 - evm.cpi) * 200)) : 0;

  let recommendation = '';
  if (evm.spi < 0.85 && evm.cpi < 0.9) {
    recommendation = 'CRÍTICO: Aumentar equipe em 30% e revisar escopo para recuperar prazo e custo.';
  } else if (evm.spi < 0.9) {
    recommendation = 'Aumentar equipe em 2 homens para recuperar cronograma.';
  } else if (evm.cpi < 0.9) {
    recommendation = 'Revisar custos de insumos e negociar com fornecedores.';
  } else if (evm.spi >= 1 && evm.cpi >= 1) {
    recommendation = 'Projeto dentro do planejado. Manter ritmo atual.';
  } else {
    recommendation = 'Monitorar indicadores. Tendência requer atenção.';
  }

  return {
    estimatedCompletionDate: estimatedDate.toISOString().split('T')[0],
    delayRisk,
    costOverrunRisk,
    recommendation,
    confidence: Math.max(20, 100 - delayRisk / 2 - costOverrunRisk / 2),
  };
}

// ══════════════════════════════════════════════════════════════════════════════
// WORKFLOW ENGINE
// ══════════════════════════════════════════════════════════════════════════════

const APPROVAL_LEVELS: ApprovalLevel[] = ['fiscal', 'residente', 'gestor', 'cliente'];
const APPROVAL_LABELS: Record<ApprovalLevel, string> = {
  fiscal: 'Fiscal de Campo',
  residente: 'Engenheiro Residente',
  gestor: 'Gestor de Contrato',
  cliente: 'Cliente / Contratante',
};

export function getApprovalLabel(level: ApprovalLevel): string { return APPROVAL_LABELS[level]; }
export function getApprovalLevels(): ApprovalLevel[] { return [...APPROVAL_LEVELS]; }

export function initWorkflow(rdoId: string): WorkflowState {
  const wf: WorkflowState = {
    rdoId,
    currentLevel: 'fiscal',
    steps: [{
      id: crypto.randomUUID(), rdoId, level: 'fiscal',
      action: 'pending', timestamp: new Date().toISOString(),
    }],
  };
  const workflows = loadWorkflows();
  const idx = workflows.findIndex(w => w.rdoId === rdoId);
  if (idx >= 0) workflows[idx] = wf; else workflows.push(wf);
  saveWorkflows(workflows);
  return wf;
}

export function approveStep(rdoId: string, level: ApprovalLevel, approverName: string, notes?: string): WorkflowState | null {
  const workflows = loadWorkflows();
  const wf = workflows.find(w => w.rdoId === rdoId);
  if (!wf) return null;

  // Update current step
  const step = wf.steps.find(s => s.level === level && s.action === 'pending');
  if (step) {
    step.action = 'approved';
    step.approverName = approverName;
    step.notes = notes;
    step.timestamp = new Date().toISOString();
  }

  // Advance to next level
  const currentIdx = APPROVAL_LEVELS.indexOf(level);
  if (currentIdx < APPROVAL_LEVELS.length - 1) {
    const nextLevel = APPROVAL_LEVELS[currentIdx + 1];
    wf.currentLevel = nextLevel;
    wf.steps.push({
      id: crypto.randomUUID(), rdoId, level: nextLevel,
      action: 'pending', timestamp: new Date().toISOString(),
    });
  } else {
    wf.completedAt = new Date().toISOString();
  }

  saveWorkflows(workflows);
  eventBus.emit(EVENTS.RDO_APPROVAL_COMPLETED, rdoId, true, level);
  createAlert('rdo', 'info', `RDO aprovado por ${getApprovalLabel(level)}`,
    `Aprovado por ${approverName}${notes ? `: ${notes}` : ''}`,
    'Ver RDO', '/rdo-hydro');
  return wf;
}

export function rejectStep(rdoId: string, level: ApprovalLevel, approverName: string, reason: string): WorkflowState | null {
  const workflows = loadWorkflows();
  const wf = workflows.find(w => w.rdoId === rdoId);
  if (!wf) return null;

  const step = wf.steps.find(s => s.level === level && s.action === 'pending');
  if (step) {
    step.action = 'rejected';
    step.approverName = approverName;
    step.notes = reason;
    step.timestamp = new Date().toISOString();
  }

  saveWorkflows(workflows);
  eventBus.emit(EVENTS.WORKFLOW_REJECTION, rdoId, level, reason);
  createAlert('rdo', 'high', `RDO rejeitado por ${getApprovalLabel(level)}`,
    `Motivo: ${reason}`, 'Corrigir RDO', '/rdo-hydro');
  return wf;
}

export function getWorkflowForRDO(rdoId: string): WorkflowState | undefined {
  return loadWorkflows().find(w => w.rdoId === rdoId);
}

// ══════════════════════════════════════════════════════════════════════════════
// LPS ADAPTERS
// ══════════════════════════════════════════════════════════════════════════════

export function exportToPrimaveraP6XML(tasks: Task[], projectName: string): string {
  const now = new Date().toISOString();
  const activities = tasks.map((t, i) => {
    const start = new Date();
    start.setDate(start.getDate() + i * 3);
    const end = new Date(start);
    end.setDate(end.getDate() + t.duration);
    return `    <Activity>
      <ObjectId>${i + 1}</ObjectId>
      <Id>${t.id}</Id>
      <Name>${t.name}</Name>
      <PlannedDuration>${t.duration * 8}h</PlannedDuration>
      <PlannedStartDate>${start.toISOString()}</PlannedStartDate>
      <PlannedFinishDate>${end.toISOString()}</PlannedFinishDate>
      <Status>${(t.percentComplete || 0) >= 100 ? 'Completed' : 'In Progress'}</Status>
      <PercentComplete>${t.percentComplete || 0}</PercentComplete>
      <AtCompletionCost>${(t.duration * (t.unitCost || 0)).toFixed(2)}</AtCompletionCost>
    </Activity>`;
  }).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<APIBusinessObjects>
  <ProjectObjectId>1</ProjectObjectId>
  <ProjectId>PROJ-001</ProjectId>
  <ProjectName>${projectName}</ProjectName>
  <ExportDate>${now}</ExportDate>
  <Activities>
${activities}
  </Activities>
</APIBusinessObjects>`;
}

export function exportToMSProjectXML(tasks: Task[], projectName: string): string {
  const taskXml = tasks.map((t, i) => {
    const start = new Date();
    start.setDate(start.getDate() + i * 2);
    const end = new Date(start);
    end.setDate(end.getDate() + t.duration);
    return `    <Task>
      <UID>${i + 1}</UID>
      <ID>${i + 1}</ID>
      <Name>${t.name}</Name>
      <Duration>PT${t.duration * 8}H0M0S</Duration>
      <Start>${start.toISOString()}</Start>
      <Finish>${end.toISOString()}</Finish>
      <PercentComplete>${t.percentComplete || 0}</PercentComplete>
      <Cost>${(t.duration * (t.unitCost || 0)).toFixed(2)}</Cost>
      <WBS>${t.wbs || String(i + 1)}</WBS>
      ${t.predecessors.length > 0 ? `<PredecessorLink><PredecessorUID>${tasks.findIndex(p => p.id === t.predecessors[0]) + 1}</PredecessorUID><Type>1</Type></PredecessorLink>` : ''}
    </Task>`;
  }).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<Project xmlns="http://schemas.microsoft.com/project">
  <Name>${projectName}</Name>
  <CreationDate>${new Date().toISOString()}</CreationDate>
  <Tasks>
${taskXml}
  </Tasks>
</Project>`;
}

export function exportToSAPIDOC(records: ExecutionRecord[], costCenter: string): string {
  const lines = records.map((r, i) => {
    const materialCost = r.materials.reduce((s, m) => s + m.quantity * m.unitCost, 0);
    return `E1BPORDER${String(i + 1).padStart(4, '0')}|${costCenter}|${r.date}|${r.serviceType}|${r.quantityExecuted}|${materialCost.toFixed(2)}|${r.trechoName}`;
  });
  return `IDOC_TYPE=ORDERS05\nMESSAGE_TYPE=LOIPRO\nSENDER=RDO_HYDRO\nRECEIVER=SAP_PS\nDATE=${new Date().toISOString().split('T')[0]}\n---\n${lines.join('\n')}`;
}

export function exportToTOTVS(records: ExecutionRecord[]): string {
  const header = 'FILIAL;DATA;TRECHO;SERVICO;QTD;UND;CUSTO_MAT;CUSTO_MO;CUSTO_EQ;TOTAL';
  const rows = records.map(r => {
    const mat = r.materials.reduce((s, m) => s + m.quantity * m.unitCost, 0);
    const eq = r.equipment.reduce((s, e) => s + e.hours * e.costPerHour, 0);
    const mo = r.team.totalHH * 25;
    return `01;${r.date};${r.trechoName};${r.serviceType};${r.quantityExecuted};${r.unit};${mat.toFixed(2)};${mo.toFixed(2)};${eq.toFixed(2)};${(mat + eq + mo).toFixed(2)}`;
  });
  return [header, ...rows].join('\n');
}

// ══════════════════════════════════════════════════════════════════════════════
// QGIS SYNC
// ══════════════════════════════════════════════════════════════════════════════

export function exportToGeoJSON(trechos: (TrechoRede | TrechoCalculado)[], records: ExecutionRecord[]): string {
  const features = trechos.map((t, i) => {
    const rec = records.filter(r => r.trechoIndex === i);
    const totalExecuted = rec.reduce((s, r) => s + r.quantityExecuted, 0);
    const status = totalExecuted >= t.extensao ? 'concluido' : totalExecuted > 0 ? 'em_execucao' : 'nao_iniciado';
    return {
      type: 'Feature',
      geometry: { type: 'LineString', coordinates: [[t.coordX || 0, t.coordY || 0], [t.coordX || 0 + 0.001, t.coordY || 0 + 0.001]] },
      properties: {
        id: i, montante: t.montante, jusante: t.jusante, rua: t.nomeRua,
        extensao: t.extensao, dn_mm: t.dn * 1000, material: t.material,
        profundidade: t.profundidade, declividade: t.declividade,
        status, executado_m: totalExecuted, percentual: t.extensao > 0 ? (totalExecuted / t.extensao * 100).toFixed(1) : '0',
        ultima_atualizacao: rec.length > 0 ? rec[rec.length - 1].date : null,
      },
    };
  });
  return JSON.stringify({ type: 'FeatureCollection', features }, null, 2);
}

// ══════════════════════════════════════════════════════════════════════════════
// QUANTITATIVOS
// ══════════════════════════════════════════════════════════════════════════════

export function calculateQuantitativos(trecho: TrechoRede | TrechoCalculado, costs: CostItem[]) {
  const ext = trecho.extensao;
  const dn = trecho.dn * 1000;
  const prof = trecho.profundidade;
  const largura = Math.max(0.6, (dn / 1000) + 0.4);

  const quantitativos = {
    escavacao: { volume: ext * largura * prof, unit: 'm³', description: 'Escavação de vala' },
    reaterro: { volume: ext * largura * (prof - 0.2), unit: 'm³', description: 'Reaterro compactado' },
    lastro: { volume: ext * largura * 0.1, unit: 'm³', description: 'Lastro de areia' },
    tubulacao: { metragem: ext, dn, unit: 'm', description: `Tubulação ${trecho.material} DN${dn}mm` },
    pavimentacao: { area: ext * (largura + 0.2), unit: 'm²', description: 'Reposição de pavimento' },
  };

  const escavacaoCost = costs.find(c => c.categoria === 'Escavação' && c.descricao.toLowerCase().includes('mecani'));
  const tubulacaoCost = costs.find(c => c.categoria === 'Tubulação' && c.descricao.includes(`${dn}mm`));

  const custoEstimado = {
    escavacao: quantitativos.escavacao.volume * (escavacaoCost?.precoUnitario || 15),
    tubulacao: quantitativos.tubulacao.metragem * (tubulacaoCost?.precoUnitario || 100),
    total: 0,
  };
  custoEstimado.total = custoEstimado.escavacao + custoEstimado.tubulacao;

  return { quantitativos, custoEstimado };
}

// ══════════════════════════════════════════════════════════════════════════════
// EXPORT FUNCTIONS
// ══════════════════════════════════════════════════════════════════════════════

export function exportRDOToTXT(
  rdo: RDO, records: ExecutionRecord[], separator = ';', decimalSeparator = ','
): string {
  const fmt = (n: number) => n.toFixed(2).replace('.', decimalSeparator);
  const lines: string[] = [];
  lines.push('='.repeat(80));
  lines.push('RELATÓRIO DIÁRIO DE OBRA — SISTEMA INTEGRADO');
  lines.push('='.repeat(80));
  lines.push(`Data: ${rdo.date}`);
  lines.push(`Projeto: ${rdo.projectName}`);
  lines.push(`Obra: ${rdo.obraName || '-'}`);
  lines.push(`Responsável: ${rdo.responsavel || '-'}`);
  lines.push(`Status: ${rdo.status.toUpperCase()}`);
  lines.push('');
  lines.push('-'.repeat(40));
  lines.push('SERVIÇOS EXECUTADOS');
  lines.push('-'.repeat(40));
  lines.push(['Serviço', 'Quantidade', 'Unidade'].join(separator));
  rdo.services.forEach(s => lines.push([s.serviceName, fmt(s.quantity), s.unit].join(separator)));
  lines.push('');
  lines.push('-'.repeat(40));
  lines.push('AVANÇO DE TRECHOS');
  lines.push('-'.repeat(40));
  lines.push(['Trecho', 'Sistema', 'Planejado', 'Anterior', 'Hoje', '% Total'].join(separator));
  rdo.segments.forEach(s => {
    const pct = s.plannedTotal > 0 ? ((s.executedBefore + s.executedToday) / s.plannedTotal * 100) : 0;
    lines.push([s.segmentName, s.system, fmt(s.plannedTotal), fmt(s.executedBefore), fmt(s.executedToday), fmt(pct)].join(separator));
  });
  lines.push('');
  if (records.length > 0) {
    lines.push('-'.repeat(40));
    lines.push('EXECUÇÃO DETALHADA');
    lines.push('-'.repeat(40));
    lines.push(['Trecho', 'Serviço', 'Qtd.Exec', 'HH', 'Custo.Mat', 'Custo.Eq', 'Custo.MO', 'Total'].join(separator));
    records.filter(r => r.rdoId === rdo.id).forEach(r => {
      const mat = r.materials.reduce((s, m) => s + m.quantity * m.unitCost, 0);
      const eq = r.equipment.reduce((s, e) => s + e.hours * e.costPerHour, 0);
      const mo = r.team.totalHH * 25;
      lines.push([r.trechoName, r.serviceType, fmt(r.quantityExecuted), String(r.team.totalHH), fmt(mat), fmt(eq), fmt(mo), fmt(mat + eq + mo)].join(separator));
    });
  }
  lines.push('');
  lines.push('='.repeat(80));
  lines.push(`Emitido em: ${new Date().toLocaleString('pt-BR')}`);
  lines.push('Sistema de Engenharia de Saneamento — RDO Hydro v3.0');
  return lines.join('\n');
}

export function exportQuantitativosCSV(
  trechos: (TrechoRede | TrechoCalculado)[], separator = ';'
): string {
  const headers = ['Trecho', 'Rua', 'Extensão(m)', 'DN(mm)', 'Material', 'Profundidade(m)',
    'Vol.Escavação(m³)', 'Vol.Reaterro(m³)', 'Área.Pavimento(m²)', 'Custo.Estimado(R$)'];
  const rows = trechos.map(t => {
    const { quantitativos, custoEstimado } = calculateQuantitativos(t, []);
    return [`${t.montante}→${t.jusante}`, t.nomeRua, t.extensao.toFixed(2), (t.dn * 1000).toFixed(0),
      t.material, t.profundidade.toFixed(2), quantitativos.escavacao.volume.toFixed(2),
      quantitativos.reaterro.volume.toFixed(2), quantitativos.pavimentacao.area.toFixed(2),
      custoEstimado.total.toFixed(2)].join(separator);
  });
  return [headers.join(separator), ...rows].join('\n');
}

// ══════════════════════════════════════════════════════════════════════════════
// EVENT BUS INTEGRATION SETUP
// ══════════════════════════════════════════════════════════════════════════════

export function setupRDOIntegration() {
  eventBus.on(EVENTS.TRECHO_UPDATED, (index: number, changes: any) => {
    if (changes.declividade !== undefined && changes.declividade < 0.005) {
      createAlert('trechos', 'medium', 'Declividade abaixo do mínimo',
        `Trecho ${index}: declividade ${(changes.declividade * 100).toFixed(3)}% < 0.5% (NBR 9649)`,
        'Verificar', '/edicao-trechos');
    }
  });

  eventBus.on(EVENTS.GANTT_TASK_PROGRESS, (taskId: string, percent: number) => {
    if (percent === 100) {
      createAlert('cronograma', 'info', 'Tarefa concluída',
        `Tarefa ${taskId} marcada como 100% concluída`, 'Ver Cronograma', '/cronograma-obras');
    }
  });

  eventBus.on(EVENTS.CUSTOS_BDI_CHANGED, (newBdi: number) => {
    createAlert('custos', 'info', 'BDI atualizado',
      `Novo BDI: ${(newBdi * 100).toFixed(2)}%`, 'Ver Custos', '/motor-custos');
  });

  eventBus.on(EVENTS.RDO_EXECUTION_SAVED, (records: ExecutionRecord[]) => {
    const totalMeters = records.reduce((s, r) => s + r.quantityExecuted, 0);
    createAlert('rdo', 'info', 'Execução registrada',
      `${records.length} registro(s) — ${totalMeters.toFixed(1)}m executados`,
      'Ver RDO', '/rdo-hydro');
  });

  eventBus.on(EVENTS.RDO_OCCURRENCE_CREATED, (occ: Occurrence) => {
    createAlert('rdo', occ.severity, `Ocorrência: ${occ.title}`,
      occ.description, 'Ver Ocorrências', '/rdo-hydro');
  });
}

// Initialize
setupRDOIntegration();
