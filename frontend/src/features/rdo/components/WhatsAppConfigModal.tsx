import { useState } from 'react'
import { X, MessageCircle, Save } from 'lucide-react'
import { rdoApi } from '@/lib/api'

interface WhatsAppConfigModalProps {
  onClose: () => void
}

export function WhatsAppConfigModal({ onClose }: WhatsAppConfigModalProps) {
  const [nucleo, setNucleo] = useState('')
  const [telefone, setTelefone] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSave() {
    if (!nucleo || !telefone) return
    setSaving(true)
    try {
      await rdoApi.whatsappConfig({ nucleo, telefone })
      onClose()
    } catch (error) {
      console.error(error)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 print:hidden">
      <div className="flex w-full max-w-md flex-col overflow-hidden rounded-xl border border-gray-700 bg-gray-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-gray-800 bg-gray-800/50 p-4">
          <div className="flex items-center gap-2 font-semibold text-white">
            <MessageCircle size={18} className="text-green-500" />
            Configurar Encarregado (WhatsApp)
          </div>
          <button onClick={onClose} className="text-gray-400 transition-colors hover:text-white">
            <X size={20} />
          </button>
        </div>

        <div className="flex flex-col gap-4 p-6 text-sm text-gray-300">
          <p>
            Associe o numero de WhatsApp do encarregado ao projeto ou nucleo para integracao
            automatica de NS e RDO.
          </p>

          <div className="flex flex-col gap-1.5">
            <label className="text-gray-400">Projeto / Nucleo</label>
            <input
              className="rounded-lg border border-gray-700 bg-gray-800 p-2.5 text-white focus:border-sky-500 focus:outline-none"
              placeholder="Ex: Torre Residencial Premium"
              value={nucleo}
              onChange={(event) => setNucleo(event.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-gray-400">Telefone (DDD + numero)</label>
            <input
              className="rounded-lg border border-gray-700 bg-gray-800 p-2.5 text-white focus:border-sky-500 focus:outline-none"
              placeholder="Ex: 11999999999"
              value={telefone}
              onChange={(event) => setTelefone(event.target.value)}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-gray-800 bg-gray-800/30 p-4">
          <button onClick={onClose} className="px-4 py-2 text-gray-400 transition-colors hover:text-white">
            Cancelar
          </button>
          <button
            onClick={handleSave}
            disabled={saving || !nucleo || !telefone}
            className="flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 font-medium text-white transition-colors hover:bg-green-500 disabled:opacity-50"
          >
            <Save size={16} />
            {saving ? 'Salvando...' : 'Salvar configuracao'}
          </button>
        </div>
      </div>
    </div>
  )
}
