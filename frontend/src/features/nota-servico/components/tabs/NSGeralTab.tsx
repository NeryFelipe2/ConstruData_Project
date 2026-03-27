import { NotaServico, NSDetail } from '../../../store/nsStore';

export function NSGeralTab({ ns }: { ns: NSDetail }) {
  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h3 className="text-lg font-semibold text-gray-900 mb-4">Dados Gerais da NS</h3>
      
      <div className="grid grid-cols-2 gap-6">
        {/* Trecho */}
        <div className="space-y-3">
          <h4 className="font-medium text-gray-700 border-b pb-2">Trecho</h4>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-sm text-gray-500">PV Início</div>
              <div className="font-medium">{ns.pv_ini}</div>
            </div>
            <div>
              <div className="text-sm text-gray-500">PV Fim</div>
              <div className="font-medium">{ns.pv_fim}</div>
            </div>
            <div>
              <div className="text-sm text-gray-500">Extensão (m)</div>
              <div className="font-medium">{ns.ext_m?.toFixed(2) || '-'}</div>
            </div>
            <div>
              <div className="text-sm text-gray-500">DN (mm)</div>
              <div className="font-medium">{ns.dn_mm || '-'}</div>
            </div>
            <div>
              <div className="text-sm text-gray-500">Material</div>
              <div className="font-medium">{ns.material || '-'}</div>
            </div>
            <div>
              <div className="text-sm text-gray-500">Rua</div>
              <div className="font-medium">{ns.rua || '-'}</div>
            </div>
          </div>
        </div>

        {/* Datas */}
        <div className="space-y-3">
          <h4 className="font-medium text-gray-700 border-b pb-2">Datas</h4>
          <div>
            <div className="text-sm text-gray-500">Data de Início</div>
            <div className="font-medium">{ns.data_inicio || 'Não definida'}</div>
          </div>
          <div>
            <div className="text-sm text-gray-500">Data de Fim</div>
            <div className="font-medium">{ns.data_fim || 'Não definida'}</div>
          </div>
          {ns.cronograma.duracao_dias && (
            <div>
              <div className="text-sm text-gray-500">Duração (dias)</div>
              <div className="font-medium">{ns.cronograma.duracao_dias} dias</div>
            </div>
          )}
        </div>

        {/* Custos */}
        <div className="space-y-3">
          <h4 className="font-medium text-gray-700 border-b pb-2">Custos</h4>
          <div>
            <div className="text-sm text-gray-500">Custo Previsto</div>
            <div className="font-medium">
              {ns.custo_previsto ? `R$ ${ns.custo_previsto.toFixed(2)}` : '-'}
            </div>
          </div>
          <div>
            <div className="text-sm text-gray-500">Custo Realizado</div>
            <div className="font-medium">
              {ns.custo_realizado ? `R$ ${ns.custo_realizado.toFixed(2)}` : '-'}
            </div>
          </div>
          <div>
            <div className="text-sm text-gray-500">BM Número</div>
            <div className="font-medium">{ns.bm_numero || '-'}</div>
          </div>
          <div>
            <div className="text-sm text-gray-500">BM Valor</div>
            <div className="font-medium">
              {ns.bm_valor ? `R$ ${ns.bm_valor.toFixed(2)}` : '-'}
            </div>
          </div>
        </div>

        {/* Cadastro */}
        <div className="space-y-3">
          <h4 className="font-medium text-gray-700 border-b pb-2">Cadastro</h4>
          <div>
            <div className="text-sm text-gray-500">Cadastro OK</div>
            <div className="font-medium">
              {ns.cadastro_ok ? (
                <span className="text-green-600">✓ Sim</span>
              ) : (
                <span className="text-red-600">✕ Não</span>
              )}
            </div>
          </div>
          <div>
            <div className="text-sm text-gray-500">Núcleo</div>
            <div className="font-medium">{ns.nucleo}</div>
          </div>
          <div>
            <div className="text-sm text-gray-500">Código</div>
            <div className="font-medium">{ns.codigo || `NS_${String(ns.seq).padStart(3, '0')}`}</div>
          </div>
        </div>
      </div>

      {/* PVs */}
      {ns.pvs.length > 0 && (
        <div className="mt-6">
          <h4 className="font-medium text-gray-700 border-b pb-2 mb-3">Poços de Visita / Pontos</h4>
          <div className="grid grid-cols-2 gap-3">
            {ns.pvs.map((pv) => (
              <div key={pv.id} className="bg-gray-50 rounded-lg p-3">
                <div className="font-medium">{pv.nome}</div>
                <div className="text-sm text-gray-500">
                  {pv.tipo || 'PV'} • Prof: {pv.prof?.toFixed(2) || '-'}m
                </div>
                {pv.ct && pv.cf && (
                  <div className="text-sm text-gray-500">
                    CT: {pv.ct.toFixed(2)} • CF: {pv.cf.toFixed(2)}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
