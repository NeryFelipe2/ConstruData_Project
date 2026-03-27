import type { NSDetail } from '../../../../store/nsStore';

export function NSChecklistTab({ ns }: { ns: NSDetail }) {
  const concluidos = ns.checklist?.filter(c => c.concluido).length || 0;
  const total = ns.checklist?.length || 0;
  const pct = total > 0 ? (concluidos / total) * 100 : 0;

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h3 className="text-lg font-semibold text-gray-900 mb-4">
        ✅ Checklist de Execução
      </h3>
      
      {/* Progresso */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-gray-700">
            {concluidos}/{total} itens concluídos
          </span>
          <span className="text-sm font-bold text-gray-900">{pct.toFixed(0)}%</span>
        </div>
        <div className="w-full bg-gray-200 rounded-full h-4">
          <div
            className="bg-green-500 h-4 rounded-full transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Itens do Checklist */}
      <div className="space-y-2">
        {ns.checklist?.map((item, idx) => (
          <div
            key={item.id}
            className={`flex items-center gap-3 p-3 rounded-lg border ${
              item.concluido ? 'bg-green-50 border-green-200' : 'bg-gray-50 border-gray-200'
            }`}
          >
            <div className={`w-6 h-6 rounded-full flex items-center justify-center ${
              item.concluido ? 'bg-green-500' : 'bg-gray-300'
            }`}>
              {item.concluido && (
                <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                </svg>
              )}
            </div>
            <div className="flex-1">
              <div className={`font-medium ${
                item.concluido ? 'text-green-900' : 'text-gray-900'
              }`}>
                {item.item}
              </div>
              {item.data && (
                <div className="text-xs text-gray-500">
                  Concluído em: {new Date(item.data).toLocaleDateString('pt-BR')}
                </div>
              )}
              {item.responsavel && (
                <div className="text-xs text-gray-500">
                  Resp: {item.responsavel}
                </div>
              )}
            </div>
            {item.foto_id && (
              <div className="text-green-600 text-sm">
                📷 Foto
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Fotos do Checklist */}
      {ns.fotos && ns.fotos.length > 0 && (
        <div className="mt-6">
          <h4 className="font-medium text-gray-700 mb-3">📸 Fotos do Checklist</h4>
          <div className="grid grid-cols-3 gap-3">
            {ns.fotos.slice(0, 6).map((foto, idx) => (
              <div key={idx} className="aspect-square bg-gray-100 rounded-lg overflow-hidden">
                <div className="w-full h-full flex items-center justify-center text-gray-400">
                  📷
                </div>
                {foto.legenda && (
                  <div className="text-xs text-gray-600 p-2 truncate">
                    {foto.legenda}
                  </div>
                )}
              </div>
            ))}
          </div>
          {ns.fotos.length > 6 && (
            <div className="text-sm text-gray-500 mt-2">
              +{ns.fotos.length - 6} fotos
            </div>
          )}
        </div>
      )}
    </div>
  );
}
