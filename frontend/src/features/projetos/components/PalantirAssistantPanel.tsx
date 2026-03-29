import { useEffect, useState, type ReactNode } from 'react'
import {
  BrainCircuit,
  FileDown,
  Files,
  Loader2,
  MessageSquareText,
  RefreshCcw,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import { aiApi } from '@/lib/api'
import { cn, formatCurrency } from '@/lib/utils'
import { useBimStore } from '@/store/bimStore'
import { useNSStore } from '@/store/nsStore'
import { usePlanejamentoStore } from '@/store/planejamentoStore'
import { useProjetosStore } from '@/store/projetosStore'
import type { Project, ProjectDocument } from '@/types'

function MetricChip({
  icon,
  label,
  value,
  tone = 'text-[#2abfdc] bg-[#2abfdc]/10 border-[#2abfdc]/20',
}: {
  icon: ReactNode
  label: string
  value: string
  tone?: string
}) {
  return (
    <div className={cn('rounded-xl border px-3 py-2', tone)}>
      <div className="mb-1 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em]">
        {icon}
        <span>{label}</span>
      </div>
      <div className="text-sm font-semibold">{value}</div>
    </div>
  )
}

function encodeTextBase64(text: string) {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return window.btoa(binary)
}

export function PalantirAssistantPanel({ project }: { project: Project }) {
  const notas = useNSStore((s) => s.notas)
  const nsNucleo = useNSStore((s) => s.nucleo)
  const bimProject = useBimStore((s) => s.project)
  const trechos = usePlanejamentoStore((s) => s.trechos)
  const updateProject = useProjetosStore((s) => s.updateProject)
  const addDocument = useProjetosStore((s) => s.addDocument)

  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [source, setSource] = useState<'summary' | 'assistant' | null>(null)
  const [engineInfo, setEngineInfo] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState('')

  const nsCount = notas.length
  const concluidaCount = notas.filter((n) => n.status === 'CONCLUIDA').length
  const bloqueadaCount = notas.filter((n) => n.status === 'BLOQUEADA').length
  const medicaoCount = notas.filter((n) => n.status === 'MEDIDA').length
  const bimSegments = bimProject?.segments.length ?? 0
  const planejamentoCount = trechos.length
  const totalBudgeted = project.budgetLines.reduce((acc, line) => acc + line.budgeted, 0)
  const activeNucleo = nsNucleo || notas[0]?.nucleo || project.code || ''

  const context = [
    `Projeto selecionado: ${project.name} (${project.code})`,
    `Status do projeto: ${project.status}`,
    `Severidade V5: ${project.severityV5 ?? 'nao informada'}`,
    `Orcamento total: ${formatCurrency(totalBudgeted)}`,
    `Nucleo ativo para consulta: ${activeNucleo || 'TODOS'}`,
    `NS carregadas no frontend: ${nsCount}`,
    `NS concluidas: ${concluidaCount}`,
    `NS medidas: ${medicaoCount}`,
    `NS bloqueadas: ${bloqueadaCount}`,
    `Trechos no planejamento: ${planejamentoCount}`,
    `Segmentos BIM carregados: ${bimSegments}`,
    project.description ? `Descricao atual do projeto: ${project.description}` : 'Descricao atual do projeto: vazia',
  ].join('\n')

  async function syncBrainContext() {
    setSyncing(true)
    setError('')
    try {
      await Promise.allSettled([
        useProjetosStore.getState().fetchFromApi(),
        useNSStore.getState().fetchNS(),
        useBimStore.getState().fetchFromApi(),
        usePlanejamentoStore.getState().fetchFromApi(),
      ])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao sincronizar com o cerebro V5.')
    } finally {
      setSyncing(false)
    }
  }

  async function loadExecutiveSummary() {
    setIsBusy(true)
    setError('')
    try {
      const result = await aiApi.summary(activeNucleo) as {
        resumo_texto?: string
        motor_disponivel?: boolean
      }
      setAnswer(result.resumo_texto || 'Sem resumo disponivel.')
      setSource('summary')
      setEngineInfo(result.motor_disponivel ? 'Resumo gerado pelo motor de IA do backend.' : 'Resumo gerado via fallback tecnico do backend.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao gerar resumo executivo.')
    } finally {
      setIsBusy(false)
    }
  }

  async function askAssistant(prompt: string) {
    setQuestion(prompt)
    setIsBusy(true)
    setError('')
    try {
      const result = await aiApi.assistant(prompt, context) as {
        resposta?: string
        fonte?: string
        motor_disponivel?: boolean
      }
      setAnswer(result.resposta || 'Sem resposta disponivel.')
      setSource('assistant')
      setEngineInfo(result.motor_disponivel ? `Assistente ativo (${result.fonte || 'LLM'})` : `Assistente em fallback (${result.fonte || 'FAQ'})`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao consultar o assistente.')
    } finally {
      setIsBusy(false)
    }
  }

  function importIntoDescription() {
    if (!answer.trim()) return
    updateProject(project.id, { description: answer.trim() })
  }

  function saveAsDocument() {
    if (!answer.trim()) return
    const now = new Date()
    const fileName = `briefing-palantir-${project.code}-${now.toISOString().slice(0, 10)}.txt`
    const doc: ProjectDocument = {
      id: crypto.randomUUID(),
      name: fileName,
      mimeType: 'text/plain',
      sizeBytes: new TextEncoder().encode(answer).length,
      base64: encodeTextBase64(answer),
      uploadedAt: now.toISOString(),
      uploadedBy: 'Palantir Assistant',
      category: 'report',
    }
    addDocument(project.id, doc)
  }

  useEffect(() => {
    setQuestion('')
    setAnswer('')
    setSource(null)
    setEngineInfo('')
    setError('')
    void loadExecutiveSummary()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id])

  return (
    <div className="rounded-2xl border border-[#20406a] bg-[linear-gradient(180deg,#14294e,#0d2040)] p-4 shadow-[0_20px_60px_rgba(2,6,23,0.18)]">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <div className="mb-1 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#2abfdc]">
            <BrainCircuit size={13} />
            <span>Palantir Assistant</span>
          </div>
          <h3 className="text-base font-semibold text-[#f5f5f5]">Assistente ligado ao cérebro NS V5</h3>
          <p className="mt-1 text-xs leading-relaxed text-[#94a3b8]">
            Consulta o estado vivo de NS, BIM e Planejamento e devolve briefing pronto para virar descrição ou documento.
          </p>
        </div>
        <button
          onClick={() => void syncBrainContext()}
          disabled={syncing}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-[#2abfdc]/30 px-3 py-2 text-[11px] font-semibold text-[#2abfdc] transition-colors hover:bg-[#2abfdc]/10 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {syncing ? <Loader2 size={13} className="animate-spin" /> : <RefreshCcw size={13} />}
          Sincronizar V5
        </button>
      </div>

      <div className="mb-4 grid gap-2 sm:grid-cols-2">
        <MetricChip icon={<Sparkles size={12} />} label="Núcleo" value={activeNucleo || 'Base consolidada'} />
        <MetricChip icon={<Files size={12} />} label="NS" value={`${nsCount} carregadas`} tone="text-[#4ade80] bg-[#4ade80]/10 border-[#4ade80]/20" />
        <MetricChip icon={<TrendingUp size={12} />} label="Planejamento" value={`${planejamentoCount} trechos`} tone="text-[#f59e0b] bg-[#f59e0b]/10 border-[#f59e0b]/20" />
        <MetricChip icon={<ShieldAlert size={12} />} label="BIM / Risco" value={`${bimSegments} segmentos · ${project.severityV5 ?? 'sem flag'}`} tone="text-[#a78bfa] bg-[#a78bfa]/10 border-[#a78bfa]/20" />
      </div>

      <div className="mb-3 flex flex-wrap gap-2">
        <button
          onClick={() => void loadExecutiveSummary()}
          disabled={isBusy}
          className="rounded-lg bg-[#2abfdc]/15 px-3 py-2 text-[11px] font-semibold text-[#2abfdc] transition-colors hover:bg-[#2abfdc]/25 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Resumo executivo
        </button>
        <button
          onClick={() => void askAssistant('Liste riscos, gargalos e bloqueios prioritarios deste projeto e recomende a primeira acao pratica.')}
          disabled={isBusy}
          className="rounded-lg bg-[#f59e0b]/12 px-3 py-2 text-[11px] font-semibold text-[#fbbf24] transition-colors hover:bg-[#f59e0b]/22 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Riscos e bloqueios
        </button>
        <button
          onClick={() => void askAssistant('Analise custo, prazo e sincronismo entre NS, BIM e planejamento e diga o que precisa ser importado ou corrigido primeiro.')}
          disabled={isBusy}
          className="rounded-lg bg-[#22c55e]/12 px-3 py-2 text-[11px] font-semibold text-[#4ade80] transition-colors hover:bg-[#22c55e]/22 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Custo e prazo
        </button>
      </div>

      <div className="mb-3 rounded-xl border border-[#20406a] bg-[#0f213f] p-3">
        <label className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.18em] text-[#6b6b6b]">
          Pergunta livre para o assistente
        </label>
        <div className="flex gap-2">
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            rows={3}
            placeholder="Ex.: Quais NS eu deveria medir primeiro e que impacto isso tem no BIM 4D?"
            className="min-h-[88px] flex-1 resize-none rounded-xl border border-[#20406a] bg-[#14294e] px-3 py-2 text-sm text-[#f5f5f5] outline-none transition-colors placeholder:text-[#6b6b6b] focus:border-[#2abfdc]/50"
          />
          <button
            onClick={() => void askAssistant(question)}
            disabled={isBusy || !question.trim()}
            className="inline-flex w-28 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#2abfdc] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#20acc8] disabled:cursor-not-allowed disabled:bg-[#20406a] disabled:text-[#6b6b6b]"
          >
            {isBusy ? <Loader2 size={14} className="animate-spin" /> : <MessageSquareText size={14} />}
            Consultar
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-[#20406a] bg-[#0b1c35] p-4">
        <div className="mb-2 flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#6b6b6b]">
              Resposta operacional
            </p>
            {engineInfo && <p className="mt-1 text-[11px] text-[#94a3b8]">{engineInfo}</p>}
          </div>
          {source && (
            <span className="rounded-full border border-[#2abfdc]/20 bg-[#2abfdc]/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#2abfdc]">
              {source === 'summary' ? 'Resumo' : 'Assistente'}
            </span>
          )}
        </div>

        {error ? (
          <div className="rounded-lg border border-[#ef4444]/25 bg-[#ef4444]/10 px-3 py-2 text-xs text-[#fca5a5]">
            {error}
          </div>
        ) : (
          <pre className="max-h-[320px] overflow-y-auto whitespace-pre-wrap font-sans text-sm leading-relaxed text-[#dbe4f0]">
            {answer || 'Aguardando consulta ao cérebro V5.'}
          </pre>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            onClick={importIntoDescription}
            disabled={!answer.trim()}
            className="rounded-lg border border-[#2abfdc]/25 px-3 py-2 text-[11px] font-semibold text-[#2abfdc] transition-colors hover:bg-[#2abfdc]/10 disabled:cursor-not-allowed disabled:border-[#20406a] disabled:text-[#6b6b6b]"
          >
            Importar para descrição
          </button>
          <button
            onClick={saveAsDocument}
            disabled={!answer.trim()}
            className="inline-flex items-center gap-2 rounded-lg border border-[#4ade80]/25 px-3 py-2 text-[11px] font-semibold text-[#4ade80] transition-colors hover:bg-[#4ade80]/10 disabled:cursor-not-allowed disabled:border-[#20406a] disabled:text-[#6b6b6b]"
          >
            <FileDown size={12} />
            Salvar em documentos
          </button>
        </div>
      </div>
    </div>
  )
}
