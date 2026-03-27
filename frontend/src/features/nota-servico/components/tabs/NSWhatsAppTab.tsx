import type { NSDetail } from '../../../../store/nsStore';

export function NSWhatsAppTab({ ns }: { ns: NSDetail }) {
  const wa = ns.whatsapp;

  if (!wa) {
    return (
      <div className="bg-white rounded-lg shadow p-6 text-center">
        <div className="text-4xl mb-4">📱</div>
        <h3 className="text-lg font-semibold text-gray-900 mb-2">
          WhatsApp não vinculado
        </h3>
        <p className="text-gray-500">
          Esta NS ainda não tem sessão do WhatsApp vinculada.
        </p>
      </div>
    );
  }

  const estadoColors = {
    IDLE: 'bg-gray-100 text-gray-800',
    WAITING_MESSAGE: 'bg-yellow-100 text-yellow-800',
    WAITING_NS: 'bg-blue-100 text-blue-800',
    IN_RDO: 'bg-green-100 text-green-800',
  };

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h3 className="text-lg font-semibold text-gray-900 mb-4">
        💬 WhatsApp Integration
      </h3>
      
      {/* Status da Sessão */}
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="border rounded-lg p-4">
          <div className="text-sm text-gray-500 mb-1">Telefone</div>
          <div className="text-lg font-semibold">{wa.telefone}</div>
        </div>
        
        <div className="border rounded-lg p-4">
          <div className="text-sm text-gray-500 mb-1">Estado</div>
          <span className={`inline-block px-3 py-1 rounded-full text-sm font-semibold ${
            estadoColors[wa.estado as keyof typeof estadoColors] || 'bg-gray-100 text-gray-800'
          }`}>
            {wa.estado}
          </span>
        </div>
      </div>

      {/* Informações da Sessão */}
      <div className="space-y-3">
        {wa.nucleo && (
          <div className="bg-gray-50 rounded-lg p-3">
            <div className="text-sm text-gray-500">Núcleo</div>
            <div className="font-medium">{wa.nucleo}</div>
          </div>
        )}
        
        {wa.ultima_mensagem && (
          <div className="bg-blue-50 rounded-lg p-3">
            <div className="text-sm text-blue-600 mb-1">Última Mensagem</div>
            <div className="text-gray-900 italic">"{wa.ultima_mensagem}"</div>
          </div>
        )}
        
        {wa.atualizado_em && (
          <div className="bg-gray-50 rounded-lg p-3">
            <div className="text-sm text-gray-500">Atualizado em</div>
            <div className="font-medium">
              {new Date(wa.atualizado_em).toLocaleString('pt-BR')}
            </div>
          </div>
        )}
      </div>

      {/* Comandos Disponíveis */}
      <div className="mt-6 border rounded-lg p-4">
        <h4 className="font-medium text-gray-700 mb-3">📱 Comandos WhatsApp Disponíveis</h4>
        <div className="space-y-2 text-sm">
          <div className="flex items-start gap-2">
            <span className="font-mono bg-gray-100 px-2 py-1 rounded">/iniciar</span>
            <span className="text-gray-600">Inicia apontamento da NS</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="font-mono bg-gray-100 px-2 py-1 rounded">/concluir</span>
            <span className="text-gray-600">Conclui a NS e fecha RDO</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="font-mono bg-gray-100 px-2 py-1 rounded">/status</span>
            <span className="text-gray-600">Mostra status atual da NS</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="font-mono bg-gray-100 px-2 py-1 rounded">[FOTO]</span>
            <span className="text-gray-600">Envia foto com hashtag (#vala, #lastro, #tubo)</span>
          </div>
        </div>
      </div>

      {/* Integração com RDO */}
      <div className="mt-6 bg-green-50 rounded-lg p-4">
        <div className="flex items-center gap-3">
          <div className="text-2xl">✅</div>
          <div>
            <div className="font-semibold text-gray-900">Integração Ativa</div>
            <div className="text-sm text-gray-600">
              {ns.rdos_count} RDO(s) vinculado(s) via WhatsApp
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
