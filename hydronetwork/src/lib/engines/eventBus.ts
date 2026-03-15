// ============================================================================
// eventBus.ts — Pub/Sub entre módulos (MODULE 27)
// Ported from nery/src/lib/eventBus.ts
// ============================================================================

type EventCallback = (...args: any[]) => void;

class ModuleEventBus {
  private listeners = new Map<string, Set<EventCallback>>();

  on(event: string, callback: EventCallback): () => void {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(callback);
    return () => this.off(event, callback);
  }

  off(event: string, callback: EventCallback) { this.listeners.get(event)?.delete(callback); }

  emit(event: string, ...args: any[]) {
    this.listeners.get(event)?.forEach(cb => {
      try { cb(...args); } catch (e) { console.error(`[EventBus] ${event}:`, e); }
    });
  }

  clear(event?: string) {
    if (event) this.listeners.delete(event);
    else this.listeners.clear();
  }
}

export const eventBus = new ModuleEventBus();

export const EVENTS = {
  TRECHO_UPDATED: 'trecho:updated',
  TRECHO_BATCH_UPDATED: 'trecho:batch:updated',
  TRECHO_SELECTED: 'trecho:selected',
  TRECHOS_RECALCULATED: 'trechos:recalculated',
  GANTT_TASK_MOVED: 'gantt:task:moved',
  GANTT_TASK_PROGRESS: 'gantt:task:progress',
  CUSTOS_TABELA_ATUALIZADA: 'custos:tabela:atualizada',
  CUSTOS_BDI_CHANGED: 'custos:bdi:changed',
  MAPA_TRECHO_CLICKED: 'mapa:trecho:clicked',
  MAPA_SELECTION_CHANGED: 'mapa:selection:changed',
  RDO_EXECUTION_SAVED: 'rdo:execution:saved',
  RDO_STATUS_CHANGED: 'rdo:status:changed',
  EPANET_VALIDATION_RESULT: 'epanet:validation:result',
  WORKFLOW_STEP_COMPLETED: 'workflow:step:completed',
} as const;
