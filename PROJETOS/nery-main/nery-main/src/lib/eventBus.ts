// ============================================================================
// Event Bus — Comunicação entre módulos (Trechos ↔ Gantt ↔ Custos ↔ Mapa ↔ RDO)
// ============================================================================

type EventCallback = (...args: any[]) => void;

class ModuleEventBus {
  private listeners = new Map<string, Set<EventCallback>>();

  on(event: string, callback: EventCallback): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback);
    return () => this.off(event, callback);
  }

  off(event: string, callback: EventCallback) {
    this.listeners.get(event)?.delete(callback);
  }

  emit(event: string, ...args: any[]) {
    this.listeners.get(event)?.forEach(cb => {
      try { cb(...args); } catch (e) { console.error(`[EventBus] Error in ${event}:`, e); }
    });
  }

  clear(event?: string) {
    if (event) {
      this.listeners.delete(event);
    } else {
      this.listeners.clear();
    }
  }

  /** Get count of listeners for debugging */
  listenerCount(event?: string): number {
    if (event) return this.listeners.get(event)?.size ?? 0;
    let total = 0;
    this.listeners.forEach(s => total += s.size);
    return total;
  }
}

// Singleton
export const eventBus = new ModuleEventBus();

// ── Event Types ──────────────────────────────────────────────────────────────

export const EVENTS = {
  // Trechos module
  TRECHO_UPDATED: 'trecho:updated',
  TRECHO_BATCH_UPDATED: 'trecho:batch:updated',
  TRECHO_SELECTED: 'trecho:selected',
  TRECHO_ADDED: 'trecho:added',
  TRECHO_DELETED: 'trecho:deleted',
  TRECHOS_RECALCULATED: 'trechos:recalculated',

  // Gantt / Cronograma
  GANTT_TASK_MOVED: 'gantt:task:moved',
  GANTT_TASK_UPDATED: 'gantt:task:updated',
  GANTT_TASK_PROGRESS: 'gantt:task:progress',

  // Custos
  CUSTOS_TABELA_ATUALIZADA: 'custos:tabela:atualizada',
  CUSTOS_BDI_CHANGED: 'custos:bdi:changed',
  CUSTOS_CUSTOM_IMPORTED: 'custos:custom:imported',

  // Mapa
  MAPA_TRECHO_CLICKED: 'mapa:trecho:clicked',
  MAPA_PV_MOVED: 'mapa:pv:moved',
  MAPA_SELECTION_CHANGED: 'mapa:selection:changed',

  // ── RDO Orchestration Events ──
  RDO_EXECUTION_SAVED: 'rdo:execution:saved',       // (records: ExecutionRecord[])
  RDO_OCCURRENCE_CREATED: 'rdo:occurrence:created',  // (occurrence: Occurrence)
  RDO_STATUS_CHANGED: 'rdo:status:changed',          // (rdoId, newStatus)
  RDO_SYNC_COMPLETED: 'rdo:sync:completed',          // (result: SyncResult)
  RDO_APPROVAL_REQUESTED: 'rdo:approval:requested',  // (rdoId, level)
  RDO_APPROVAL_COMPLETED: 'rdo:approval:completed',  // (rdoId, approved, level)

  // ── LPS Integration Events ──
  LPS_SYNC_REQUESTED: 'lps:sync:requested',
  LPS_SYNC_COMPLETED: 'lps:sync:completed',
  LPS_BUDGET_UPDATED: 'lps:budget:updated',
  LPS_WBS_IMPORTED: 'lps:wbs:imported',

  // ── QGIS Integration Events ──
  QGIS_SYNC_REQUESTED: 'qgis:sync:requested',
  QGIS_SYNC_COMPLETED: 'qgis:sync:completed',
  QGIS_LAYERS_UPDATED: 'qgis:layers:updated',
  QGIS_PROJECT_SNAPSHOT: 'qgis:project:snapshot',

  // ── Simulation Feedback Events ──
  EPANET_VALIDATION_RESULT: 'epanet:validation:result',
  WNTR_RESILIENCE_UPDATE: 'wntr:resilience:update',
  TSNET_TRANSIENT_ALERT: 'tsnet:transient:alert',

  // ── Workflow Events ──
  WORKFLOW_STEP_COMPLETED: 'workflow:step:completed',
  WORKFLOW_REJECTION: 'workflow:rejection',
} as const;
