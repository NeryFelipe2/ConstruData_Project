import type { NSDetail } from '../../../../store/nsStore';

export function NSCronogramaTab({ ns }: { ns: NSDetail }) {
  const progresso = ns.kpi?.progresso_fisico || 0;

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h3 className="text-lg font-semibold text-gray-900 mb-4">📅 Cronograma Físico-Financeiro</h3>
      
      {/* Status do Cronograma */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="border rounded-lg p-4">
          <div className="text-sm text-gray-500">Data Início</div>
          <div className="text-lg font-semibold">
            {ns.data_inicio ? new Date(ns.data_inicio).toLocaleDateString('pt-BR') : '-'}
          </div>
        </div>
        <div className="border rounded-lg p-4">
          <div className="text-sm text-gray-500">Data Fim</div>
          <div className="text-lg font-semibold">
            {ns.data_fim ? new Date(ns.data_fim).toLocaleDateString('pt-BR') : '-'}
          </div>
        </div>
        <div className="border rounded-lg p-4">
          <div className="text-sm text-gray-500">Duração</div>
          <div className="text-lg font-semibold">
            {ns.cronograma.duracao_dias || '-'} dias
          </div>
        </div>
      </div>

      {/* Progresso Físico */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-gray-700">Progresso Físico</span>
          <span className="text-sm font-bold text-gray-900">{progresso}%</span>
        </div>
        <div className="w-full bg-gray-200 rounded-full h-4">
          <div
            className={`h-4 rounded-full transition-all ${
              progresso >= 100 ? 'bg-green-500' :
              progresso >= 50 ? 'bg-blue-500' :
              'bg-yellow-500'
            }`}
            style={{ width: `${progresso}%` }}
          />
        </div>
      </div>

      {/* Checklist Progress */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-gray-700">Checklist</span>
          <span className="text-sm font-bold text-gray-900">
            {ns.checklist?.filter(c => c.concluido).length || 0}/{ns.checklist?.length || 0}
          </span>
        </div>
        <div className="w-full bg-gray-200 rounded-full h-3">
          <div
            className="bg-green-500 h-3 rounded-full transition-all"
            style={{ 
              width: `${((ns.checklist?.filter(c => c.concluido).length || 0) / (ns.checklist?.length || 1)) * 100}%` 
            }}
          />
        </div>
      </div>

      {/* Curva S Simplificada */}
      <div className="border rounded-lg p-4 mb-6">
        <h4 className="font-medium text-gray-700 mb-3">Curva S (Físico vs Financeiro)</h4>
        <div className="h-48 bg-gray-50 flex items-center justify-center">
          <div className="text-center text-gray-500">
            <div className="text-lg mb-2">📊</div>
            <div className="text-sm">
              Previsto: R$ {(ns.custo_previsto || 0).toFixed(2)}<br/>
              Realizado: R$ {(ns.custo_realizado || 0).toFixed(2)}
            </div>
          </div>
        </div>
      </div>

      {/* Status */}
      <div className="bg-blue-50 rounded-lg p-4">
        <div className="flex items-center gap-3">
          <div className="text-2xl">
            {ns.status === 'CONCLUIDA' ? '✅' :
             ns.status === 'EM_EXECUCAO' ? '🟡' :
             ns.status === 'MEDIDA' ? '💰' :
             ns.status === 'BLOQUEADA' ? '🔴' : '🔵'}
          </div>
          <div>
            <div className="font-semibold text-gray-900">Status: {ns.status.replace('_', ' ')}</div>
            <div className="text-sm text-gray-600">
              {ns.status === 'CONCLUIDA' && 'Obra concluída, aguardando medição'}
              {ns.status === 'EM_EXECUCAO' && 'Obra em andamento'}
              {ns.status === 'MEDIDA' && 'Obra medida e paga'}
              {ns.status === 'PLANEJADA' && 'Obra planejada, não iniciada'}
              {ns.status === 'BLOQUEADA' && 'Obra bloqueada'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
