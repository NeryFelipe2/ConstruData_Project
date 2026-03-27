import { useState } from 'react';
import { useNSStore } from '../../../store/nsStore';
import { NSTabs } from './NSTabs';
import { NSGeralTab } from './tabs/NSGeralTab';
import { NSRdosTab } from './tabs/NSRdosTab';
import { NSBimTab } from './tabs/NSBimTab';
import { NSCronogramaTab } from './tabs/NSCronogramaTab';
import { NSCustosTab } from './tabs/NSCustosTab';
import { NSChecklistTab } from './tabs/NSChecklistTab';
import { NSWhatsAppTab } from './tabs/NSWhatsAppTab';

export function NSDetail() {
  const { selectedNS, selectNS, activeTab, setActiveTab, loading } = useNSStore();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Carregando dados da NS...</div>
      </div>
    );
  }

  if (!selectedNS) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">
          Selecione uma nota de serviço na lista para ver os detalhes completos
        </div>
      </div>
    );
  }

  const statusColors = {
    PLANEJADA: 'bg-blue-100 text-blue-800 border-blue-300',
    EM_EXECUCAO: 'bg-yellow-100 text-yellow-800 border-yellow-300',
    CONCLUIDA: 'bg-green-100 text-green-800 border-green-300',
    MEDIDA: 'bg-purple-100 text-purple-800 border-purple-300',
    BLOQUEADA: 'bg-red-100 text-red-800 border-red-300',
  };

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <div className="flex items-start justify-between mb-4">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <h2 className="text-2xl font-bold text-gray-900">
                {selectedNS.codigo || `NS_${String(selectedNS.seq).padStart(3, '0')}`}
              </h2>
              <span
                className={`px-3 py-1 rounded-full text-sm font-semibold border-2 ${
                  statusColors[selectedNS.status as keyof typeof statusColors]
                }`}
              >
                {selectedNS.status.replace('_', ' ')}
              </span>
            </div>
            <p className="text-gray-500">{selectedNS.nucleo} • {selectedNS.pv_ini} → {selectedNS.pv_fim}</p>
            {selectedNS.rua && <p className="text-gray-500">{selectedNS.rua}</p>}
          </div>
          <button
            onClick={() => selectNS(null)}
            className="text-gray-400 hover:text-gray-600"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* KPIs Rápidos */}
        <div className="grid grid-cols-4 gap-4 mt-4 pt-4 border-t border-gray-200">
          <div>
            <div className="text-sm text-gray-500">Progresso Físico</div>
            <div className="text-xl font-bold text-gray-900">{selectedNS.kpi?.progresso_fisico || 0}%</div>
          </div>
          <div>
            <div className="text-sm text-gray-500">RDOs</div>
            <div className="text-xl font-bold text-gray-900">{selectedNS.rdos_count}</div>
          </div>
          <div>
            <div className="text-sm text-gray-500">Fotos</div>
            <div className="text-xl font-bold text-gray-900">{selectedNS.kpi?.fotos_count || 0}</div>
          </div>
          <div>
            <div className="text-sm text-gray-500">Economia</div>
            <div className={`text-xl font-bold ${
              (selectedNS.kpi?.economia || 0) >= 0 ? 'text-green-600' : 'text-red-600'
            }`}>
              {(selectedNS.kpi?.economia || 0) >= 0 ? '+' : ''}{selectedNS.kpi?.economia_pct || 0}%
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <NSTabs activeTab={activeTab} setActiveTab={setActiveTab} />

      {/* Tab Content */}
      <div className="mt-6">
        {activeTab === 'geral' && <NSGeralTab ns={selectedNS} />}
        {activeTab === 'rdos' && <NSRdosTab ns={selectedNS} />}
        {activeTab === 'bim' && <NSBimTab ns={selectedNS} />}
        {activeTab === 'cronograma' && <NSCronogramaTab ns={selectedNS} />}
        {activeTab === 'custos' && <NSCustosTab ns={selectedNS} />}
        {activeTab === 'checklist' && <NSChecklistTab ns={selectedNS} />}
        {activeTab === 'whatsapp' && <NSWhatsAppTab ns={selectedNS} />}
      </div>
    </div>
  );
}
