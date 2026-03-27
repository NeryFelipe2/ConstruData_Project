import { useEffect, useState } from 'react';
import { useNSStore } from '../../store/nsStore';
import { NSList } from './components/NSList';
import { NSDetail } from './components/NSDetail';
import { NSFilters } from './components/NSFilters';
import { NSSummary } from './components/NSSummary';

export function NotaServicoPage() {
  const { fetchNS, nucleo, statusFilter } = useNSStore();
  const [viewMode, setViewMode] = useState<'list' | 'detail'>('list');

  useEffect(() => {
    fetchNS(nucleo, statusFilter);
  }, []);

  return (
    <div className="flex flex-col h-full bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Nota de Serviço</h1>
            <p className="text-sm text-gray-500 mt-1">
              Gerencie as notas de serviço de obra
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setViewMode('list')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                viewMode === 'list'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              Lista
            </button>
            <button
              onClick={() => setViewMode('detail')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                viewMode === 'detail'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              Detalhe
            </button>
          </div>
        </div>
      </header>

      {/* Filters */}
      <NSFilters />

      {/* Summary */}
      <NSSummary />

      {/* Content */}
      <main className="flex-1 overflow-auto p-6">
        {viewMode === 'list' ? <NSList /> : <NSDetail />}
      </main>
    </div>
  );
}
