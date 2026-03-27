import { useState } from 'react';
import { useNSStore, NotaServico } from '../../../store/nsStore';

export function NSDetail() {
  const { selectedNS, updateStatus, selectNS } = useNSStore();
  const [editingStatus, setEditingStatus] = useState(false);
  const [newStatus, setNewStatus] = useState('');
  const [dataReferencia, setDataReferencia] = useState('');

  if (!selectedNS) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">
          Selecione uma nota de serviço na lista para ver os detalhes
        </div>
      </div>
    );
  }

  const handleUpdateStatus = async () => {
    if (!newStatus) return;
    
    try {
      await updateStatus(selectedNS.id, newStatus, dataReferencia || undefined);
      setEditingStatus(false);
      setNewStatus('');
      setDataReferencia('');
    } catch (error) {
      alert('Erro ao atualizar status');
    }
  };

  const statusColors = {
    PLANEJADA: 'bg-blue-100 text-blue-800',
    EM_EXECUCAO: 'bg-yellow-100 text-yellow-800',
    CONCLUIDA: 'bg-green-100 text-green-800',
    MEDIDA: 'bg-purple-100 text-purple-800',
    BLOQUEADA: 'bg-red-100 text-red-800',
  };

  return (
    <div className="max-w-6xl mx-auto">
      {/* Header */}
      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">
              {selectedNS.codigo || `NS_${String(selectedNS.seq).padStart(3, '0')}`}
            </h2>
            <p className="text-gray-500">{selectedNS.nucleo}</p>
          </div>
          <span
            className={`px-4 py-2 rounded-full text-sm font-semibold ${
              statusColors[selectedNS.status as keyof typeof statusColors]
            }`}
          >
            {selectedNS.status.replace('_', ' ')}
          </span>
        </div>

        {/* Status Update */}
        {editingStatus ? (
          <div className="bg-gray-50 p-4 rounded-lg mt-4">
            <h3 className="text-sm font-medium text-gray-700 mb-3">
              Atualizar Status
            </h3>
            <div className="grid grid-cols-3 gap-4">
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg"
              >
                <option value="">Selecione...</option>
                <option value="PLANEJADA">Planejada</option>
                <option value="EM_EXECUCAO">Em Execução</option>
                <option value="CONCLUIDA">Concluída</option>
                <option value="MEDIDA">Medida</option>
                <option value="BLOQUEADA">Bloqueada</option>
              </select>
              <input
                type="date"
                value={dataReferencia}
                onChange={(e) => setDataReferencia(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg"
                placeholder="Data de referência"
              />
              <div className="flex gap-2">
                <button
                  onClick={handleUpdateStatus}
                  className="flex-1 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700"
                >
                  Salvar
                </button>
                <button
                  onClick={() => setEditingStatus(false)}
                  className="flex-1 bg-gray-200 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-300"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        ) : (
          <button
            onClick={() => {
              setEditingStatus(true);
              setNewStatus(selectedNS.status);
            }}
            className="mt-4 text-blue-600 hover:text-blue-800 text-sm font-medium"
          >
            Atualizar Status
          </button>
        )}
      </div>

      {/* Informações Principais */}
      <div className="grid grid-cols-2 gap-6 mb-6">
        {/* Trecho */}
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Trecho</h3>
          <dl className="space-y-3">
            <div>
              <dt className="text-sm text-gray-500">PV Início</dt>
              <dd className="text-base font-medium text-gray-900">{selectedNS.pv_ini}</dd>
            </div>
            <div>
              <dt className="text-sm text-gray-500">PV Fim</dt>
              <dd className="text-base font-medium text-gray-900">{selectedNS.pv_fim}</dd>
            </div>
            <div>
              <dt className="text-sm text-gray-500">Extensão (m)</dt>
              <dd className="text-base font-medium text-gray-900">
                {selectedNS.ext_m?.toFixed(2) || '-'}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-gray-500">DN (mm)</dt>
              <dd className="text-base font-medium text-gray-900">
                {selectedNS.dn_mm || '-'}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-gray-500">Material</dt>
              <dd className="text-base font-medium text-gray-900">
                {selectedNS.material || '-'}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-gray-500">Rua</dt>
              <dd className="text-base font-medium text-gray-900">
                {selectedNS.rua || '-'}
              </dd>
            </div>
          </dl>
        </div>

        {/* Custos */}
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Custos</h3>
          <dl className="space-y-3">
            <div>
              <dt className="text-sm text-gray-500">Custo Previsto</dt>
              <dd className="text-base font-medium text-gray-900">
                {selectedNS.custo_previsto
                  ? `R$ ${selectedNS.custo_previsto.toFixed(2)}`
                  : '-'}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-gray-500">Custo Realizado</dt>
              <dd className="text-base font-medium text-gray-900">
                {selectedNS.custo_realizado
                  ? `R$ ${selectedNS.custo_realizado.toFixed(2)}`
                  : '-'}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-gray-500">BM Número</dt>
              <dd className="text-base font-medium text-gray-900">
                {selectedNS.bm_numero || '-'}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-gray-500">BM Valor</dt>
              <dd className="text-base font-medium text-gray-900">
                {selectedNS.bm_valor
                  ? `R$ ${selectedNS.bm_valor.toFixed(2)}`
                  : '-'}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Datas */}
      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Datas</h3>
        <div className="grid grid-cols-2 gap-6">
          <div>
            <dt className="text-sm text-gray-500">Data de Início</dt>
            <dd className="text-base font-medium text-gray-900">
              {selectedNS.data_inicio || '-'}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">Data de Fim</dt>
            <dd className="text-base font-medium text-gray-900">
              {selectedNS.data_fim || '-'}
            </dd>
          </div>
        </div>
      </div>

      {/* Cadastro */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Cadastro</h3>
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-500">Cadastro OK:</span>
            {selectedNS.cadastro_ok ? (
              <span className="px-2 py-1 bg-green-100 text-green-800 rounded text-xs font-medium">
                Sim
              </span>
            ) : (
              <span className="px-2 py-1 bg-red-100 text-red-800 rounded text-xs font-medium">
                Não
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Voltar */}
      <div className="mt-6">
        <button
          onClick={() => selectNS(null)}
          className="bg-gray-200 text-gray-700 px-6 py-2 rounded-lg hover:bg-gray-300"
        >
          ← Voltar para lista
        </button>
      </div>
    </div>
  );
}
