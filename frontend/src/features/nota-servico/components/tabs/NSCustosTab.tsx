import type { NSDetail } from '../../../../store/nsStore';

export function NSCustosTab({ ns }: { ns: NSDetail }) {
  const economia = ns.kpi?.economia || 0;
  const economiaPct = ns.kpi?.economia_pct || 0;
  const previsto = ns.kpi?.custo_previsto || 0;
  const realizado = ns.kpi?.custo_realizado || 0;

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h3 className="text-lg font-semibold text-gray-900 mb-4">💰 Custos e Medição</h3>
      
      {/* Cards de Custos */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="border rounded-lg p-4">
          <div className="text-sm text-gray-500 mb-1">Custo Previsto</div>
          <div className="text-2xl font-bold text-gray-900">
            R$ {previsto.toFixed(2)}
          </div>
        </div>
        
        <div className="border rounded-lg p-4">
          <div className="text-sm text-gray-500 mb-1">Custo Realizado</div>
          <div className="text-2xl font-bold text-gray-900">
            R$ {realizado.toFixed(2)}
          </div>
        </div>
        
        <div className={`rounded-lg p-4 ${
          economia >= 0 ? 'bg-green-50' : 'bg-red-50'
        }`}>
          <div className="text-sm text-gray-500 mb-1">Economia/Prejuízo</div>
          <div className={`text-2xl font-bold ${
            economia >= 0 ? 'text-green-600' : 'text-red-600'
          }`}>
            {economia >= 0 ? '+' : ''}{economiaPct.toFixed(1)}%
          </div>
          <div className={`text-sm ${
            economia >= 0 ? 'text-green-600' : 'text-red-600'
          }`}>
            R$ {Math.abs(economia).toFixed(2)}
          </div>
        </div>
      </div>

      {/* Medição */}
      <div className="border rounded-lg p-4 mb-6">
        <h4 className="font-medium text-gray-700 mb-3">📋 Medição (BM)</h4>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <div className="text-sm text-gray-500">BM Número</div>
            <div className="text-lg font-semibold">
              {ns.bm_numero || 'Não medido'}
            </div>
          </div>
          <div>
            <div className="text-sm text-gray-500">BM Valor</div>
            <div className="text-lg font-semibold">
              {ns.bm_valor ? `R$ ${ns.bm_valor.toFixed(2)}` : 'Não lançado'}
            </div>
          </div>
        </div>
      </div>

      {/* Gráfico de Custos */}
      <div className="border rounded-lg p-4 mb-6">
        <h4 className="font-medium text-gray-700 mb-3">Comparativo Previsto vs Realizado</h4>
        <div className="space-y-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-sm text-gray-600">Previsto</span>
              <span className="text-sm font-medium">R$ {previsto.toFixed(2)}</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-3">
              <div className="bg-blue-500 h-3 rounded-full" style={{ width: '100%' }} />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-sm text-gray-600">Realizado</span>
              <span className="text-sm font-medium">R$ {realizado.toFixed(2)}</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-3">
              <div 
                className={`h-3 rounded-full ${
                  realizado <= previsto ? 'bg-green-500' : 'bg-red-500'
                }`}
                style={{ 
                  width: `${previsto > 0 ? (realizado / previsto) * 100 : 0}%` 
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Informações Adicionais */}
      <div className="bg-gray-50 rounded-lg p-4">
        <h4 className="font-medium text-gray-700 mb-2">📊 Indicadores</h4>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-gray-500">Extensão:</span>{' '}
            <span className="font-medium">{ns.ext_m?.toFixed(2) || '-'}m</span>
          </div>
          <div>
            <span className="text-gray-500">Custo/m Previsto:</span>{' '}
            <span className="font-medium">
              {ns.ext_m && ns.custo_previsto ? `R$ ${(ns.custo_previsto / ns.ext_m).toFixed(2)}` : '-'}
            </span>
          </div>
          <div>
            <span className="text-gray-500">Custo/m Realizado:</span>{' '}
            <span className="font-medium">
              {ns.ext_m && ns.custo_realizado ? `R$ ${(ns.custo_realizado / ns.ext_m).toFixed(2)}` : '-'}
            </span>
          </div>
          <div>
            <span className="text-gray-500">DN:</span>{' '}
            <span className="font-medium">{ns.dn_mm || '-'}mm</span>
          </div>
        </div>
      </div>
    </div>
  );
}
