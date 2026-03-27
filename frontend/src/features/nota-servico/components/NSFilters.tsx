import { useNSStore } from '../../../store/nsStore';

export function NSFilters() {
  const { nucleo, statusFilter, setNucleo, setStatusFilter } = useNSStore();

  const nucleos = ['REDE', 'LITORAL', 'SERRA', 'METROPOLITANO'];

  const statuses = [
    { value: '', label: 'Todos' },
    { value: 'PLANEJADA', label: 'Planejada' },
    { value: 'EM_EXECUCAO', label: 'Em Execução' },
    { value: 'CONCLUIDA', label: 'Concluída' },
    { value: 'MEDIDA', label: 'Medida' },
    { value: 'BLOQUEADA', label: 'Bloqueada' },
  ];

  return (
    <div className="bg-white border-b border-gray-200 px-6 py-4">
      <div className="flex gap-4">
        <div className="flex-1">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Núcleo
          </label>
          <select
            value={nucleo}
            onChange={(e) => setNucleo(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="">Todos</option>
            {nucleos.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </div>

        <div className="flex-1">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Status
          </label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            {statuses.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
