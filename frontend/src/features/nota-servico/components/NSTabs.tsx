import { useNSStore } from '../../../store/nsStore';

const tabs = [
  { id: 'geral', label: '📊 Geral', icon: '📊' },
  { id: 'rdos', label: '📝 RDOs', icon: '📝' },
  { id: 'bim', label: '🏗️ BIM 3D', icon: '🏗️' },
  { id: 'cronograma', label: '📅 Cronograma', icon: '📅' },
  { id: 'custos', label: '💰 Custos', icon: '💰' },
  { id: 'checklist', label: '✅ Checklist', icon: '✅' },
  { id: 'whatsapp', label: '💬 WhatsApp', icon: '💬' },
];

export function NSTabs({ activeTab, setActiveTab }: { activeTab: string; setActiveTab: (tab: string) => void }) {
  return (
    <div className="bg-white rounded-lg shadow">
      <div className="border-b border-gray-200">
        <nav className="flex gap-4 px-6" aria-label="Tabs">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`
                py-4 px-1 border-b-2 font-medium text-sm transition-colors
                ${
                  activeTab === tab.id
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }
              `}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
