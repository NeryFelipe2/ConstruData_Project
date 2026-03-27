import type { NSDetail } from '../../../../store/nsStore';

export function NSBimTab({ ns }: { ns: NSDetail }) {
  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h3 className="text-lg font-semibold text-gray-900 mb-4">BIM 3D/4D/5D</h3>
      
      {/* Resumo BIM */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="bg-blue-50 rounded-lg p-4">
          <div className="text-sm text-blue-600">Trechos</div>
          <div className="text-2xl font-bold text-blue-900">{ns.bim?.trechos_count || 0}</div>
        </div>
        <div className="bg-green-50 rounded-lg p-4">
          <div className="text-sm text-green-600">Extensão Total</div>
          <div className="text-2xl font-bold text-green-900">
            {ns.bim?.extensao_total?.toFixed(2) || '0.00'}m
          </div>
        </div>
        <div className="bg-purple-50 rounded-lg p-4">
          <div className="text-sm text-purple-600">PVs/Pontos</div>
          <div className="text-2xl font-bold text-purple-900">{ns.pvs.length}</div>
        </div>
      </div>

      {/* Visualização 3D Simplificada */}
      <div className="border rounded-lg overflow-hidden mb-6">
        <div className="bg-gray-100 px-4 py-2 border-b">
          <div className="font-medium">Visualização do Trecho</div>
        </div>
        <div className="h-64 bg-gray-50 flex items-center justify-center">
          {ns.bim?.coords && ns.bim.coords.length > 0 ? (
            <div className="text-center">
              <div className="text-gray-500 mb-2">🏗️ Visualização 3D</div>
              <div className="text-sm text-gray-400">
                {ns.bim.coords.length} pontos disponíveis
              </div>
              <div className="text-xs text-gray-400 mt-2">
                (Integração com Three.js em desenvolvimento)
              </div>
            </div>
          ) : (
            <div className="text-gray-400">
              Sem coordenadas BIM disponíveis
            </div>
          )}
        </div>
      </div>

      {/* Lista de PVs com coordenadas */}
      {ns.bim?.coords && ns.bim.coords.length > 0 && (
        <div>
          <h4 className="font-medium text-gray-700 mb-3">Pontos / PVs</h4>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {ns.bim.coords.map((pv, idx) => (
              <div key={idx} className="bg-gray-50 rounded-lg p-3">
                <div className="font-medium text-sm">{pv.nome}</div>
                <div className="text-xs text-gray-500 mt-1">
                  {pv.tipo || 'PV'}
                </div>
                {pv.ct && pv.cf && (
                  <div className="text-xs text-gray-500 mt-1">
                    CT: {pv.ct.toFixed(2)} • CF: {pv.cf.toFixed(2)}
                  </div>
                )}
                {pv.prof && (
                  <div className="text-xs text-gray-500">
                    Prof: {pv.prof.toFixed(2)}m
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Informações 4D e 5D */}
      <div className="grid grid-cols-2 gap-6 mt-6">
        <div className="border rounded-lg p-4">
          <h4 className="font-medium text-gray-700 mb-2">📅 BIM 4D (Tempo)</h4>
          <div className="text-sm text-gray-600">
            {ns.data_inicio ? (
              <>
                <div>Início: {new Date(ns.data_inicio).toLocaleDateString('pt-BR')}</div>
                {ns.data_fim && (
                  <div>Fim: {new Date(ns.data_fim).toLocaleDateString('pt-BR')}</div>
                )}
              </>
            ) : (
              'Datas não definidas'
            )}
          </div>
        </div>
        
        <div className="border rounded-lg p-4">
          <h4 className="font-medium text-gray-700 mb-2">💰 BIM 5D (Custo)</h4>
          <div className="text-sm text-gray-600">
            <div>Previsto: R$ {(ns.custo_previsto || 0).toFixed(2)}</div>
            <div>Realizado: R$ {(ns.custo_realizado || 0).toFixed(2)}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
