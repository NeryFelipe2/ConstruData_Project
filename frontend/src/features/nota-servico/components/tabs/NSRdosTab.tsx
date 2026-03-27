import type { NSDetail } from '../../../../store/nsStore';

export function NSRdosTab({ ns }: { ns: NSDetail }) {
  if (!ns.rdos || ns.rdos.length === 0) {
    return (
      <div className="bg-white rounded-lg shadow p-6 text-center text-gray-500">
        Nenhum RDO vinculado a esta NS ainda.
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h3 className="text-lg font-semibold text-gray-900 mb-4">
        RDOs Vinculados ({ns.rdos_count})
      </h3>
      
      <div className="space-y-4">
        {ns.rdos.map((rdo) => (
          <div key={rdo.id} className="border rounded-lg p-4 hover:bg-gray-50">
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="font-semibold text-gray-900">
                  RDO #{rdo.numero || rdo.id} - {new Date(rdo.data).toLocaleDateString('pt-BR')}
                </div>
                <div className="text-sm text-gray-500">
                  {rdo.responsavel || 'Sem responsável'} • {rdo.nucleo}
                </div>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                rdo.status === 'FECHADO' ? 'bg-green-100 text-green-800' :
                rdo.status === 'ASSINADO' ? 'bg-blue-100 text-blue-800' :
                'bg-yellow-100 text-yellow-800'
              }`}>
                {rdo.status}
              </span>
            </div>
            
            {/* Clima */}
            {(rdo.clima_manha || rdo.clima_tarde) && (
              <div className="text-sm text-gray-600 mb-2">
                <span className="font-medium">Clima:</span>{' '}
                Manhã: {rdo.clima_manha || '-'} | Tarde: {rdo.clima_tarde || '-'}
              </div>
            )}
            
            {/* Apontamentos desta NS */}
            {rdo.apontamentos_ns && rdo.apontamentos_ns.length > 0 && (
              <div className="mt-3 bg-gray-50 rounded-lg p-3">
                <div className="text-sm font-medium text-gray-700 mb-2">Apontamentos nesta NS:</div>
                <div className="space-y-2">
                  {rdo.apontamentos_ns.map((ap, idx) => (
                    <div key={idx} className="flex items-center justify-between text-sm">
                      <div>
                        <span className="font-medium">{ap.servico}</span>
                        {ap.quantidade && (
                          <span className="text-gray-600 ml-2">
                            {ap.quantidade} {ap.unidade}
                          </span>
                        )}
                      </div>
                      {ap.custo_total && (
                        <div className="text-gray-900 font-medium">
                          R$ {ap.custo_total.toFixed(2)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
            
            {/* Observações */}
            {rdo.observacoes && (
              <div className="mt-3 text-sm text-gray-600 italic">
                Obs: {rdo.observacoes}
              </div>
            )}
            
            {/* Total */}
            <div className="mt-3 pt-3 border-t flex items-center justify-between">
              <div className="text-sm text-gray-500">
                Total RDO: <span className="font-medium">R$ {rdo.total_custo.toFixed(2)}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
