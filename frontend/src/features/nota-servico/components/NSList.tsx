import { useNSStore } from '../../../store/nsStore';

export function NSList() {
  const { notas, selectNS, loading } = useNSStore();

  const statusColors = {
    PLANEJADA: 'bg-blue-100 text-blue-800',
    EM_EXECUCAO: 'bg-yellow-100 text-yellow-800',
    CONCLUIDA: 'bg-green-100 text-green-800',
    MEDIDA: 'bg-purple-100 text-purple-800',
    BLOQUEADA: 'bg-red-100 text-red-800',
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Carregando...</div>
      </div>
    );
  }

  if (notas.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Nenhuma nota de serviço encontrada</div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow overflow-hidden">
      <table className="min-w-full divide-y divide-gray-200">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Código
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Núcleo
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              PV Início
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              PV Fim
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Extensão (m)
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              DN (mm)
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Material
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Status
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Ações
            </th>
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-gray-200">
          {notas.map((ns) => (
            <tr key={ns.id} className="hover:bg-gray-50">
              <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                {ns.codigo || `NS_${String(ns.seq).padStart(3, '0')}`}
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                {ns.nucleo}
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                {ns.pv_ini}
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                {ns.pv_fim}
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                {ns.ext_m?.toFixed(2) || '-'}
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                {ns.dn_mm || '-'}
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                {ns.material || '-'}
              </td>
              <td className="px-6 py-4 whitespace-nowrap">
                <span
                  className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${
                    statusColors[ns.status as keyof typeof statusColors]
                  }`}
                >
                  {ns.status.replace('_', ' ')}
                </span>
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                <button
                  onClick={() => selectNS(ns)}
                  className="text-blue-600 hover:text-blue-900 mr-3"
                >
                  Ver
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
