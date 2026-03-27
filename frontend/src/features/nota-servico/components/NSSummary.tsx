import { useNSStore } from '../../../store/nsStore';

export function NSSummary() {
  const { notas } = useNSStore();

  const summary = {
    total: notas.length,
    planejada: notas.filter((ns) => ns.status === 'PLANEJADA').length,
    emExecucao: notas.filter((ns) => ns.status === 'EM_EXECUCAO').length,
    concluida: notas.filter((ns) => ns.status === 'CONCLUIDA').length,
    medida: notas.filter((ns) => ns.status === 'MEDIDA').length,
  };

  const cards = [
    { label: 'Total', value: summary.total, color: 'bg-gray-500' },
    { label: 'Planejada', value: summary.planejada, color: 'bg-blue-500' },
    { label: 'Em Execução', value: summary.emExecucao, color: 'bg-yellow-500' },
    { label: 'Concluída', value: summary.concluida, color: 'bg-green-500' },
    { label: 'Medida', value: summary.medida, color: 'bg-purple-500' },
  ];

  return (
    <div className="grid grid-cols-5 gap-4 px-6 py-4">
      {cards.map((card) => (
        <div
          key={card.label}
          className={`${card.color} rounded-lg p-4 text-white`}
        >
          <div className="text-2xl font-bold">{card.value}</div>
          <div className="text-sm opacity-90">{card.label}</div>
        </div>
      ))}
    </div>
  );
}
