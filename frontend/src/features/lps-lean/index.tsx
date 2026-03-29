import { useEffect } from 'react'
import { LpsHeader } from './components/LpsHeader'
import { SemaforoPanel } from './components/SemaforoPanel'
import { LookAheadPanel } from './components/LookAheadPanel'
import { PpcDashboard } from './components/PpcDashboard'
import { TaktTimePanel } from './components/TaktTimePanel'
import { RestricoesPanel } from './components/RestricoesPanel'
import { LpsAnalyticsPanel } from './components/LpsAnalyticsPanel'
import { useLpsStore } from '@/store/lpsStore'

export function LpsPage() {
  const activeTab = useLpsStore((s) => s.activeTab)
  const fetchLps = useLpsStore((s) => s.fetchFromApi)

  useEffect(() => {
    fetchLps()
  }, [fetchLps])

  return (
    <div className="flex flex-col h-full bg-gray-950 overflow-hidden">
      <LpsHeader />
      <div className="flex-1 overflow-y-auto">
        {activeTab === 'semaforo'   && <SemaforoPanel />}
        {activeTab === 'lookahead'  && <LookAheadPanel />}
        {activeTab === 'ppc'        && <PpcDashboard />}
        {activeTab === 'takt'       && <TaktTimePanel />}
        {activeTab === 'restricoes' && <RestricoesPanel />}
        {activeTab === 'analytics'  && <LpsAnalyticsPanel />}
      </div>
    </div>
  )
}
