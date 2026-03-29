/**
 * rdoStore.ts — Zustand store for the RDO (Relatório Diário de Obras) module.
 *
 * Security:
 *  - All IDs via crypto.randomUUID()
 *  - Photos stored as base64 in memory only — no external upload
 *  - No dangerouslySetInnerHTML, no eval
 *  - Cross-store reads are lazy and read-only
 */
import { create } from 'zustand'
import type {
  RDO, RdoTab, RdoFinancialEntry, RdoTrechoEntry,
} from '@/types'
import {
  MOCK_RDOS,
  MOCK_RDO_FINANCIAL_ENTRIES,
  MOCK_RDO_BUDGET_BRL,
} from '@/data/mockRdo'
import { rdoApi } from '@/lib/api'

// ─── State ────────────────────────────────────────────────────────────────────

interface RdoState {
  activeTab:        RdoTab
  rdos:             RDO[]
  financialEntries: RdoFinancialEntry[]
  budgetBRL:        number
  loading:          boolean
  error:            string | null

  // ── Navigation ──────────────────────────────────────────────────────────────
  setActiveTab: (tab: RdoTab) => void

  // ── RDO CRUD ────────────────────────────────────────────────────────────────
  addRdo:    (rdo: Omit<RDO, 'id' | 'number' | 'createdAt' | 'updatedAt'>) => void
  updateRdo: (id: string, updates: Partial<RDO>) => void
  removeRdo: (id: string) => void

  // ── Backend API ─────────────────────────────────────────────────────────────
  fetchRdosFromApi: (nucleo?: string) => Promise<void>
  createRdoViaApi:  (payload: Record<string, unknown>) => Promise<void>
  closeRdoViaApi:   (id: number) => Promise<void>

  // ── Financial ────────────────────────────────────────────────────────────────
  addFinancialEntry:    (e: Omit<RdoFinancialEntry, 'id'>) => void
  updateFinancialEntry: (id: string, updates: Partial<Omit<RdoFinancialEntry, 'id'>>) => void
  removeFinancialEntry: (id: string) => void
  setBudget:            (brl: number) => void

  // ── Platform import ──────────────────────────────────────────────────────────
  loadTrechosFromPlanejamento: () => Promise<RdoTrechoEntry[]>

  // ── Demo / Clear ─────────────────────────────────────────────────────────────
  loadDemoData: () => void
  clearData:    () => void
  fetchFromApi: (nucleo?: string) => Promise<void>
}

// ─── Store ────────────────────────────────────────────────────────────────────

export const useRdoStore = create<RdoState>((set) => ({
  activeTab:        'dashboard',
  rdos:             MOCK_RDOS,
  financialEntries: MOCK_RDO_FINANCIAL_ENTRIES,
  budgetBRL:        MOCK_RDO_BUDGET_BRL,
  loading:          false,
  error:            null,

  // ── Navigation ────────────────────────────────────────────────────────────────

  setActiveTab: (tab) => set({ activeTab: tab }),

  // ── RDO CRUD ──────────────────────────────────────────────────────────────────

  addRdo: (rdo) =>
    set((s) => {
      const now = new Date().toISOString()
      const nextNumber = s.rdos.length + 1
      return {
        rdos: [
          ...s.rdos,
          { ...rdo, id: crypto.randomUUID(), number: nextNumber, createdAt: now, updatedAt: now },
        ],
      }
    }),

  updateRdo: (id, updates) =>
    set((s) => ({
      rdos: s.rdos.map((r) =>
        r.id === id
          ? { ...r, ...updates, updatedAt: new Date().toISOString() }
          : r,
      ),
    })),

  removeRdo: (id) =>
    set((s) => ({ rdos: s.rdos.filter((r) => r.id !== id) })),

  // ── Backend API (used when NOT in demo mode) ────────────────────────────────

  fetchRdosFromApi: async (nucleo = '') => {
    set({ loading: true, error: null })
    try {
      const data = await rdoApi.list(nucleo) as { items: RDO[] }
      set({ rdos: data.items ?? [], loading: false })
    } catch (e: unknown) {
      set({ error: (e as Error).message, loading: false })
    }
  },

  createRdoViaApi: async (payload) => {
    set({ loading: true, error: null })
    try {
      await rdoApi.create(payload)
      // Refresh list after creation
      const data = await rdoApi.list() as { items: RDO[] }
      set({ rdos: data.items ?? [], loading: false })
    } catch (e: unknown) {
      set({ error: (e as Error).message, loading: false })
    }
  },

  closeRdoViaApi: async (id) => {
    set({ loading: true, error: null })
    try {
      await rdoApi.close(id)
      const data = await rdoApi.list() as { items: RDO[] }
      set({ rdos: data.items ?? [], loading: false })
    } catch (e: unknown) {
      set({ error: (e as Error).message, loading: false })
    }
  },

  // ── Financial ──────────────────────────────────────────────────────────────────

  addFinancialEntry: (e) =>
    set((s) => ({
      financialEntries: [
        ...s.financialEntries,
        { ...e, id: crypto.randomUUID() },
      ],
    })),

  updateFinancialEntry: (id, updates) =>
    set((s) => ({
      financialEntries: s.financialEntries.map((fe) =>
        fe.id === id ? { ...fe, ...updates } : fe,
      ),
    })),

  removeFinancialEntry: (id) =>
    set((s) => ({
      financialEntries: s.financialEntries.filter((fe) => fe.id !== id),
    })),

  setBudget: (brl) => set({ budgetBRL: Math.max(0, brl) }),

  // ── Platform import ────────────────────────────────────────────────────────────

  loadTrechosFromPlanejamento: () =>
    import('./planejamentoStore')
      .then(({ usePlanejamentoStore }) => {
        type PlanTrecho = { id: string; code: string; description: string; lengthM: number }
        const state = usePlanejamentoStore.getState() as { trechos: PlanTrecho[] }
        const trechos: PlanTrecho[] = state.trechos ?? []
        return trechos.map((t): RdoTrechoEntry => ({
          id:                crypto.randomUUID(),
          trechoCode:        t.code,
          trechoDescription: t.description,
          plannedMeters:     t.lengthM,
          executedMeters:    0,
          status:            'not_started',
          source:            'rdo',
        }))
      })
      .catch(() => [] as RdoTrechoEntry[]),

  // ── Demo / Clear ────────────────────────────────────────────────────────────────

  loadDemoData: () =>
    set({
      rdos:             MOCK_RDOS,
      financialEntries: MOCK_RDO_FINANCIAL_ENTRIES,
      budgetBRL:        MOCK_RDO_BUDGET_BRL,
    }),

  clearData: () =>
    set({
      rdos:             [],
      financialEntries: [],
      budgetBRL:        0,
    }),

  fetchFromApi: async (nucleo = '') => {
    // Reutiliza fetchRdosFromApi que ja existe
    const store = useRdoStore.getState()
    await store.fetchRdosFromApi(nucleo)
  },
}))

// ─── EVM helpers (pure, exported for components) ──────────────────────────────

export interface EvmMetrics {
  bac:  number
  ev:   number
  ac:   number
  pv:   number
  cpi:  number
  spi:  number
  cv:   number
  sv:   number
  eac:  number
  etc:  number
  vac:  number
  tcpi: number
}

export function computeEvm(
  bac: number,
  totalPlannedM: number,
  totalExecutedM: number,
  workDaysElapsed: number,
  totalWorkDays: number,
  financialEntries: RdoFinancialEntry[],
): EvmMetrics {
  const ev = totalPlannedM > 0 ? bac * (totalExecutedM / totalPlannedM) : 0
  const pv = totalWorkDays > 0 ? bac * (workDaysElapsed / totalWorkDays) : 0
  const ac = financialEntries
    .filter((e) => e.type === 'expense')
    .reduce((sum, e) => sum + e.valueBRL, 0)

  const cpi  = ac  > 0 ? ev / ac  : 0
  const spi  = pv  > 0 ? ev / pv  : 0
  const cv   = ev - ac
  const sv   = ev - pv
  const eac  = cpi > 0 ? bac / cpi : bac
  const etc  = eac - ac
  const vac  = bac - eac
  const denom = bac - ac
  const tcpi = denom !== 0 ? (bac - ev) / denom : 0

  return {
    bac, ev, ac, pv,
    cpi:  Math.round(cpi  * 1000) / 1000,
    spi:  Math.round(spi  * 1000) / 1000,
    cv:   Math.round(cv   * 100)  / 100,
    sv:   Math.round(sv   * 100)  / 100,
    eac:  Math.round(eac  * 100)  / 100,
    etc:  Math.round(etc  * 100)  / 100,
    vac:  Math.round(vac  * 100)  / 100,
    tcpi: Math.round(tcpi * 1000) / 1000,
  }
}
