import { useState } from 'react'
import { ChevronDown, ChevronUp, Plus, Trash2, Check, X, Download, Files, Network, ReceiptText, PackageCheck } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useShallow } from 'zustand/react/shallow'
import { usePreConstrucaoStore } from '@/store/preConstrucaoStore'
import type { ClauseSeverity } from '@/types'

const FALLBACK_PROD_API_URL = 'https://construdata-project.onrender.com'
const API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) ||
  (typeof import.meta !== 'undefined' && import.meta.env?.PROD ? FALLBACK_PROD_API_URL : '')

// Inline editable cell (shared with ComposicaoPanel pattern)
function EditCell({ value, onSave, type = 'text' }: {
  value: string | number
  onSave: (v: string | number) => void
  type?: 'text' | 'number'
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft]     = useState(String(value))

  function commit() {
    const v = type === 'number' ? parseFloat(draft) || 0 : draft
    onSave(v)
    setEditing(false)
  }

  if (!editing) {
    return (
      <span
        onClick={() => { setDraft(String(value)); setEditing(true) }}
        className="cursor-pointer hover:text-orange-400 transition-colors"
        title="Clique para editar"
      >
        {value}
      </span>
    )
  }
  return (
    <div className="flex items-center gap-1">
      <input
        autoFocus
        type={type}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(false) }}
        className="w-full bg-[#20406a] border border-[#2abfdc]/50 rounded px-1.5 py-0.5 text-xs text-[#f5f5f5] focus:outline-none"
      />
      <button onClick={commit} className="text-[#4ade80] hover:text-emerald-300 p-0.5"><Check size={11} /></button>
      <button onClick={() => setEditing(false)} className="text-[#6b6b6b] hover:text-[#a3a3a3] p-0.5"><X size={11} /></button>
    </div>
  )
}

function ConfidenceBadge({ value }: { value: number }) {
  const color =
    value >= 80 ? 'bg-[#16a34a]/20 text-[#4ade80]' :
    value >= 60 ? 'bg-[#ca8a04]/20 text-[#fbbf24]' :
                  'bg-[#dc2626]/20 text-[#f87171]'
  return (
    <span className={cn('px-2 py-0.5 rounded text-xs font-semibold', color)}>
      {value}%
    </span>
  )
}

function SeverityBadge({ severity }: { severity: ClauseSeverity }) {
  if (severity === 'critical') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-[#dc2626]/20 text-[#f87171]">
        <span className="w-1.5 h-1.5 rounded-full bg-[#ef4444] inline-block" />
        Crítico
      </span>
    )
  }
  if (severity === 'warning') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-[#ca8a04]/20 text-[#fbbf24]">
        <span className="w-1.5 h-1.5 rounded-full bg-[#f59e0b] inline-block" />
        Atenção
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-[#2563eb]/20 text-[#93c5fd]">
      <span className="w-1.5 h-1.5 rounded-full bg-[#3b82f6] inline-block" />
      Info
    </span>
  )
}

function SummaryCard({
  icon,
  label,
  value,
  accent = 'text-[#2abfdc]',
}: {
  icon: React.ReactNode
  label: string
  value: string
  accent?: string
}) {
  return (
    <div className="rounded-xl border border-[#20406a] bg-[#112645] px-4 py-3">
      <div className={cn('mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide', accent)}>
        {icon}
        <span>{label}</span>
      </div>
      <div className="text-base font-semibold text-[#f5f5f5]">{value}</div>
    </div>
  )
}

function artifactMeta(kind: string, label: string, filename: string) {
  const normalized = `${kind} ${label} ${filename}`.toLowerCase()

  if (normalized.includes('landxml')) {
    return {
      badge: 'Geometria',
      tone: 'text-[#2abfdc] border-[#2abfdc]/30 bg-[#2abfdc]/10',
      note: 'Rede exportada para interoperabilidade com Civil 3D e fluxo topografico.',
    }
  }
  if (normalized.includes('nts292') || filename.toLowerCase().endsWith('.dxf')) {
    return {
      badge: 'Cadastro',
      tone: 'text-[#f59e0b] border-[#f59e0b]/30 bg-[#f59e0b]/10',
      note: 'Entrega tecnica de cadastro e desenho as-built para padrao SABESP.',
    }
  }
  if (normalized.includes('cronograma') || filename.toLowerCase().endsWith('.xml')) {
    return {
      badge: 'Planejamento',
      tone: 'text-[#4ade80] border-[#4ade80]/30 bg-[#4ade80]/10',
      note: 'Arquivo de planejamento e cronograma gerado a partir do nucleo importado.',
    }
  }
  if (normalized.includes('bim') || filename.toLowerCase().endsWith('.csv') || filename.toLowerCase().endsWith('.json')) {
    return {
      badge: 'BIM',
      tone: 'text-[#a78bfa] border-[#a78bfa]/30 bg-[#a78bfa]/10',
      note: filename.toLowerCase().endsWith('.ifc')
        ? 'Modelo IFC geometrico pronto para downstream BIM.'
        : 'Pacote BIM operacional em CSV/JSON para viewer, custos e mapa.',
    }
  }

  return {
    badge: 'Saida',
    tone: 'text-[#93c5fd] border-[#93c5fd]/30 bg-[#93c5fd]/10',
    note: 'Artefato gerado pelo motor V5 desta importacao.',
  }
}

export function ExtractionView() {
  const [clausesOpen, setClausesOpen] = useState(true)

  const { takeoffItems, clauses, artifacts, lastImportSummary, setStep, addTakeoffItem, updateTakeoffItem, removeTakeoffItem } =
    usePreConstrucaoStore(useShallow((s) => ({
      takeoffItems:      s.takeoffItems,
      clauses:           s.clauses,
      artifacts:         s.artifacts,
      lastImportSummary: s.lastImportSummary,
      setStep:           s.setStep,
      addTakeoffItem:    s.addTakeoffItem,
      updateTakeoffItem: s.updateTakeoffItem,
      removeTakeoffItem: s.removeTakeoffItem,
    })))

  return (
    <div className="flex h-full flex-col gap-4">
      {(lastImportSummary || artifacts.length > 0) && (
        <div className="rounded-2xl border border-[#2abfdc]/25 bg-[linear-gradient(135deg,rgba(42,191,220,0.16),rgba(17,38,69,0.92))] p-4">
          <div className="mb-4 flex flex-col gap-1 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#2abfdc]">
                Importacao V5 consolidada
              </p>
              <h2 className="text-lg font-semibold text-[#f5f5f5]">
                {lastImportSummary?.nucleo || 'Nucleo importado com artefatos prontos'}
              </h2>
            </div>
            {lastImportSummary && (
              <p className="text-xs text-[#cbd5e1]">
                Arquivos fonte: {lastImportSummary.sourceFiles.join(', ')}
              </p>
            )}
          </div>

          <div className="grid gap-3 md:grid-cols-4">
            <SummaryCard
              icon={<Network size={14} />}
              label="Nucleo"
              value={lastImportSummary?.nucleo || 'V5 ativo'}
            />
            <SummaryCard
              icon={<PackageCheck size={14} />}
              label="Itens extraidos"
              value={String(lastImportSummary?.takeoffCount ?? takeoffItems.length)}
              accent="text-[#4ade80]"
            />
            <SummaryCard
              icon={<ReceiptText size={14} />}
              label="Custos encontrados"
              value={String(lastImportSummary?.costMatchCount ?? 0)}
              accent="text-[#f59e0b]"
            />
            <SummaryCard
              icon={<Files size={14} />}
              label="Artefatos V5"
              value={String(lastImportSummary?.artifactCount ?? artifacts.length)}
              accent="text-[#a78bfa]"
            />
          </div>
        </div>
      )}

      <div className="flex gap-4 h-full">
      {/* LEFT — Takeoff items table */}
        <div className="flex flex-col flex-1 min-w-0 bg-[#0d2040] border border-[#20406a] rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#20406a]">
          <h2 className="text-[#f5f5f5] font-semibold text-sm">Itens Extraídos</h2>
          <div className="flex items-center gap-2">
            {takeoffItems.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#2abfdc]/20 text-[#2abfdc] text-xs font-semibold">
                {takeoffItems.length} itens
              </span>
            )}
            <button
              onClick={addTakeoffItem}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#2abfdc]/20 hover:bg-[#2abfdc]/30 text-[#2abfdc] text-xs transition-colors"
            >
              <Plus size={11} /> Adicionar
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto">
          {takeoffItems.length === 0 ? (
            <div className="flex items-center justify-center h-32 text-[#6b6b6b] text-sm">
              Nenhum item extraído ainda
            </div>
          ) : (
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-[#1a3662]">
                  <th className="text-left text-[#6b6b6b] text-xs font-medium px-3 py-2 w-10">#</th>
                  <th className="text-left text-[#6b6b6b] text-xs font-medium px-3 py-2">Descrição</th>
                  <th className="text-right text-[#6b6b6b] text-xs font-medium px-3 py-2">Quantidade</th>
                  <th className="text-left  text-[#6b6b6b] text-xs font-medium px-3 py-2">Unidade</th>
                  <th className="text-center text-[#6b6b6b] text-xs font-medium px-3 py-2">Confiança</th>
                  <th className="text-left  text-[#6b6b6b] text-xs font-medium px-3 py-2">Arquivo</th>
                  <th className="px-3 py-2 w-8" />
                </tr>
              </thead>
              <tbody>
                {takeoffItems.map((item, idx) => (
                  <tr
                    key={item.id}
                    className="border-t border-[#20406a] hover:bg-[#1a3662] transition-colors group"
                  >
                    <td className="px-3 py-2 text-[#6b6b6b] text-xs">{idx + 1}</td>
                    <td className="px-3 py-2 text-[#f5f5f5]">
                      <EditCell value={item.description} onSave={(v) => updateTakeoffItem(item.id, { description: String(v) })} />
                    </td>
                    <td className="px-3 py-2 text-[#f5f5f5] text-right tabular-nums">
                      <EditCell value={item.quantity} onSave={(v) => updateTakeoffItem(item.id, { quantity: Number(v) })} type="number" />
                    </td>
                    <td className="px-3 py-2 text-[#a3a3a3]">
                      <EditCell value={item.unit} onSave={(v) => updateTakeoffItem(item.id, { unit: String(v) })} />
                    </td>
                    <td className="px-3 py-2 text-center">
                      <ConfidenceBadge value={item.confidence} />
                    </td>
                    <td className="px-3 py-2 text-[#6b6b6b] text-xs truncate max-w-[120px]">
                      {item.source}
                    </td>
                    <td className="px-3 py-2">
                      <button
                        onClick={() => removeTakeoffItem(item.id)}
                        className="p-1 text-[#1f3c5e] hover:text-[#f87171] transition-colors opacity-0 group-hover:opacity-100"
                      >
                        <Trash2 size={11} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="px-4 py-3 border-t border-[#20406a] flex gap-2">
          <button
            onClick={() => setStep('upload')}
            className="px-3 py-2 rounded-lg text-sm font-medium border border-[#1f3c5e] text-[#a3a3a3] hover:text-[#f5f5f5] hover:border-[#555] transition-colors shrink-0"
          >
            ← Voltar
          </button>
          <button
            onClick={() => setStep('normalization')}
            disabled={takeoffItems.length === 0}
            className={cn(
              'flex-1 py-2 rounded-lg text-sm font-semibold transition-colors',
              takeoffItems.length > 0
                ? 'bg-[#2abfdc] hover:bg-[#ea6c0a] text-white'
                : 'bg-[#20406a] text-[#6b6b6b] cursor-not-allowed',
            )}
          >
            Avançar → Normalização
          </button>
        </div>
      </div>

      {/* CENTER-RIGHT — V5 Artifacts */}
      {artifacts.length > 0 && (
        <div className="w-80 shrink-0 flex flex-col bg-[#0d2040] border border-[#20406a] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#20406a]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-[#f5f5f5] font-semibold text-sm">Artefatos V5</h2>
                <p className="mt-1 text-[11px] leading-relaxed text-[#94a3b8]">
                  Downloads diretos da importacao publicados para uso em BIM, cadastro e planejamento.
                </p>
              </div>
              <span className="rounded-full bg-[#a78bfa]/15 px-2.5 py-1 text-[11px] font-semibold text-[#c4b5fd]">
                {artifacts.length}
              </span>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">
            {artifacts.map((art, i) => {
              const meta = artifactMeta(art.kind, art.label, art.filename)
              return (
                <a
                  key={`${art.kind}-${i}`}
                  href={`${API_BASE}${art.download_url}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group rounded-xl border border-[#20406a] bg-[linear-gradient(180deg,#1a3662,#14294e)] p-3 text-xs text-[#f5f5f5] transition-colors hover:border-[#2abfdc]"
                >
                  <div className="mb-2 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className={cn('inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide', meta.tone)}>
                        {meta.badge}
                      </span>
                      <p className="mt-2 truncate text-sm font-semibold">{art.label}</p>
                    </div>
                    <Download size={14} className="mt-0.5 shrink-0 text-[#2abfdc] transition-transform group-hover:translate-y-[-1px]" />
                  </div>
                  <p className="mb-3 line-clamp-2 text-[11px] leading-relaxed text-[#94a3b8]">
                    {meta.note}
                  </p>
                  <div className="rounded-lg bg-[#0f213f]/80 px-2.5 py-2">
                    <p className="truncate font-mono text-[11px] text-[#cbd5e1]">{art.filename}</p>
                    <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-[#2abfdc]">
                      Abrir download
                    </p>
                  </div>
                </a>
              )
            })}
          </div>
        </div>
      )}

      {/* RIGHT — Contract clauses */}
      <div className="w-80 shrink-0 flex flex-col bg-[#0d2040] border border-[#20406a] rounded-xl overflow-hidden">
        <button
          onClick={() => setClausesOpen((v) => !v)}
          className="flex items-center justify-between px-4 py-3 border-b border-[#20406a] hover:bg-[#1a3662] transition-colors"
        >
          <div className="flex items-center gap-2">
            <h2 className="text-[#f5f5f5] font-semibold text-sm">Cláusulas de Risco</h2>
            {clauses.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#dc2626]/20 text-[#f87171] text-xs font-semibold">
                {clauses.length}
              </span>
            )}
          </div>
          {clausesOpen ? (
            <ChevronUp size={14} className="text-[#6b6b6b]" />
          ) : (
            <ChevronDown size={14} className="text-[#6b6b6b]" />
          )}
        </button>

        {clausesOpen && (
          <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">
            {clauses.length === 0 ? (
              <p className="text-[#6b6b6b] text-sm text-center py-6">
                Nenhuma cláusula de risco identificada
              </p>
            ) : (
              clauses.map((clause) => (
                <div
                  key={clause.id}
                  className="bg-[#1a3662] border border-[#20406a] rounded-lg p-3 flex flex-col gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <SeverityBadge severity={clause.severity} />
                  </div>
                  <p className="text-[#f5f5f5] text-xs font-bold">{clause.type}</p>
                  {clause.excerpt && (
                    <p className="text-[#a3a3a3] text-[10px] font-mono bg-[#112645] rounded px-2 py-1 break-words">
                      "{clause.excerpt}"
                    </p>
                  )}
                  <p className="text-[#a3a3a3] text-xs leading-relaxed">{clause.explanation}</p>
                  <p className="text-[#2abfdc] text-xs italic leading-relaxed">
                    {clause.recommendation}
                  </p>
                </div>
              ))
            )}
          </div>
        )}
      </div>
      </div>
    </div>
  )
}
