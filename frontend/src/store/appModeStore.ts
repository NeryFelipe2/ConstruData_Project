/**
 * Global application mode store.
 * Controls whether the app shows rich mock/demo data or an empty "live" state.
 *
 * Security note: persists only a boolean flag (no sensitive data) to localStorage.
 */
import { create } from 'zustand'

interface AppModeState {
  isDemoMode: boolean
  toggleDemoMode: () => void
}

const STORAGE_KEY = 'cdata-demo'

// Default to live mode so the platform connects to V5 motors on first load.
// Demo mode can be toggled ON manually via the UI toggle.
const savedRaw = localStorage.getItem(STORAGE_KEY)
const initialDemo: boolean = savedRaw === null ? false : savedRaw === 'true'

export const useAppModeStore = create<AppModeState>((set) => ({
  isDemoMode: initialDemo,

  toggleDemoMode: () =>
    set((s) => {
      const next = !s.isDemoMode
      localStorage.setItem(STORAGE_KEY, String(next))

      // Cascade to all feature stores — import lazily to avoid circular deps
      if (next) {
        // Load demo data in each store
        import('./projetosStore').then(({ useProjetosStore }) => useProjetosStore.getState().loadDemoData())
        import('./agendaStore').then(({ useAgendaStore }) => useAgendaStore.getState().loadDemoData())
        import('./relatorio360Store').then(({ useRelatorio360Store }) => useRelatorio360Store.getState().loadDemoData())
        import('./equipamentosStore').then(({ useEquipamentosStore }) => useEquipamentosStore.getState().loadDemoData())
        import('./gestaoEquipamentosStore').then(({ useGestaoEquipamentosStore }) => useGestaoEquipamentosStore.getState().loadDemoData())
        import('./torreDeControleStore').then(({ useTorreStore }) => useTorreStore.getState().loadDemoData())
        import('./suprimentosStore').then(({ useSuprimentosStore }) => useSuprimentosStore.getState().loadDemoData())
        import('./preConstrucaoStore').then(({ usePreConstrucaoStore }) => usePreConstrucaoStore.getState().loadDemoData())
        import('./maoDeObraStore').then(({ useMaoDeObraStore }) => useMaoDeObraStore.getState().loadDemoData())
        import('./otimizacaoFrotaStore').then(({ useOtimizacaoFrotaStore }) => useOtimizacaoFrotaStore.getState().loadDemoData())
        import('./gestao360Store').then(({ useGestao360Store }) => useGestao360Store.getState().loadDemoData())
        import('./planejamentoStore').then(({ usePlanejamentoStore }) => usePlanejamentoStore.getState().loadDemoData())
        import('./rdoStore').then(({ useRdoStore }) => useRdoStore.getState().loadDemoData())
        import('./quantitativosStore').then(({ useQuantitativosStore }) => useQuantitativosStore.getState().loadDemoData())
        import('./bimStore').then(({ useBimStore }) => useBimStore.getState().loadDemoData())
        import('./lpsStore').then(({ useLpsStore }) => useLpsStore.getState().loadDemoData())
        import('./mapaInterativoStore').then(({ useMapaInterativoStore }) => useMapaInterativoStore.getState().loadDemoData())
      } else {
        // Production mode: clear mock data, then fetch from real API
        import('./projetosStore').then(({ useProjetosStore }) => { useProjetosStore.getState().clearData(); useProjetosStore.getState().fetchFromApi() })
        import('./agendaStore').then(({ useAgendaStore }) => { useAgendaStore.getState().clearData(); useAgendaStore.getState().fetchFromApi() })
        import('./relatorio360Store').then(({ useRelatorio360Store }) => { useRelatorio360Store.getState().clearData(); useRelatorio360Store.getState().fetchFromApi() })
        import('./equipamentosStore').then(({ useEquipamentosStore }) => { useEquipamentosStore.getState().clearData(); useEquipamentosStore.getState().fetchFromApi() })
        import('./gestaoEquipamentosStore').then(({ useGestaoEquipamentosStore }) => { useGestaoEquipamentosStore.getState().clearData(); useGestaoEquipamentosStore.getState().fetchFromApi() })
        import('./torreDeControleStore').then(({ useTorreStore }) => { useTorreStore.getState().clearData(); useTorreStore.getState().fetchFromApi() })
        import('./suprimentosStore').then(({ useSuprimentosStore }) => { useSuprimentosStore.getState().clearData(); useSuprimentosStore.getState().fetchFromApi() })
        import('./preConstrucaoStore').then(({ usePreConstrucaoStore }) => usePreConstrucaoStore.getState().clearData())
        import('./maoDeObraStore').then(({ useMaoDeObraStore }) => { useMaoDeObraStore.getState().clearData(); useMaoDeObraStore.getState().fetchFromApi() })
        import('./otimizacaoFrotaStore').then(({ useOtimizacaoFrotaStore }) => { useOtimizacaoFrotaStore.getState().clearData(); useOtimizacaoFrotaStore.getState().fetchFromApi() })
        import('./gestao360Store').then(({ useGestao360Store }) => { useGestao360Store.getState().clearData(); useGestao360Store.getState().fetchFromApi() })
        import('./planejamentoStore').then(({ usePlanejamentoStore }) => { usePlanejamentoStore.getState().clearData(); usePlanejamentoStore.getState().fetchFromApi() })
        import('./rdoStore').then(({ useRdoStore }) => { useRdoStore.getState().clearData(); useRdoStore.getState().fetchFromApi() })
        import('./quantitativosStore').then(({ useQuantitativosStore }) => { useQuantitativosStore.getState().clearData(); useQuantitativosStore.getState().fetchFromApi() })
        import('./bimStore').then(({ useBimStore }) => { useBimStore.getState().clearData(); useBimStore.getState().fetchFromApi() })
        import('./lpsStore').then(({ useLpsStore }) => { useLpsStore.getState().clearData(); useLpsStore.getState().fetchFromApi() })
        import('./mapaInterativoStore').then(({ useMapaInterativoStore }) => { useMapaInterativoStore.getState().clearData(); useMapaInterativoStore.getState().fetchFromApi() })
        import('./rede360Store').then(({ useRede360Store }) => { useRede360Store.getState().clearData(); useRede360Store.getState().fetchFromApi() })
        import('./frotaVeicularStore').then(({ useFrotaVeicularStore }) => { useFrotaVeicularStore.getState().clearData(); useFrotaVeicularStore.getState().fetchFromApi() })
      }

      return { isDemoMode: next }
    }),
}))
