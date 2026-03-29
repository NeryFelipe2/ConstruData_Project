import { Pencil, DollarSign, TrendingUp, BarChart2, CalendarClock } from 'lucide-react'
import { differenceInCalendarDays, parseISO } from 'date-fns'
import { cn, formatCurrency } from '@/lib/utils'
import { StatCard } from '@/components/shared/StatCard'
import { useProjetosStore } from '@/store/projetosStore'
import type { Project, ProjectPhase, ProjectPhaseStatus, ProjectStatus } from '@/types'
import { PalantirAssistantPanel } from '../PalantirAssistantPanel'

const STATUS_LABEL: Record<ProjectStatus, string> = {
  active: 'Ativo',
  planning: 'Planejamento',
  completed: 'Concluido',
  on_hold: 'Em Espera',
}

const STATUS_COLOR: Record<ProjectStatus, string> = {
  active: 'text-[#22c55e] bg-[#22c55e]/10 border-[#22c55e]/20',
  planning: 'text-[#2abfdc] bg-[#2abfdc]/10 border-[#2abfdc]/20',
  completed: 'text-[#a3a3a3] bg-[#a3a3a3]/10 border-[#a3a3a3]/20',
  on_hold: 'text-[#ef4444] bg-[#ef4444]/10 border-[#ef4444]/20',
}

const PHASE_STATUS_COLOR: Record<ProjectPhaseStatus, string> = {
  not_started: '#6b6b6b',
  in_progress: '#2abfdc',
  completed: '#22c55e',
  delayed: '#ef4444',
}

function PhaseBar({ phase }: { phase: ProjectPhase }) {
  const color = PHASE_STATUS_COLOR[phase.status]
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between">
        <span className="max-w-[140px] truncate text-[10px] text-[#a3a3a3]">{phase.name}</span>
        <span className="text-[10px] font-mono" style={{ color }}>{phase.progress}%</span>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-[#1a3662]">
        <div className="h-full rounded-full transition-all" style={{ width: `${phase.progress}%`, background: color }} />
      </div>
    </div>
  )
}

export function TabVisaoGeral({ project }: { project: Project }) {
  const setEditingProject = useProjetosStore((s) => s.setEditingProject)

  const totalBudgeted = project.budgetLines.reduce((sum, line) => sum + line.budgeted, 0)
  const totalProjected = project.budgetLines.reduce((sum, line) => sum + line.projected, 0)
  const totalSpent = project.budgetLines.reduce((sum, line) => sum + line.spent, 0)
  const utilPct = totalBudgeted > 0 ? Math.round((totalSpent / totalBudgeted) * 100) : 0

  let daysLeft = 0
  try {
    daysLeft = differenceInCalendarDays(parseISO(project.endDate), new Date())
  } catch {
    // ignore invalid dates
  }

  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto p-5">
      <div className="grid grid-cols-4 gap-3">
        <StatCard label="Total Orcado" value={formatCurrency(totalBudgeted)} icon={DollarSign} accent />
        <StatCard label="Gasto Projetado" value={formatCurrency(totalProjected)} icon={TrendingUp} />
        <StatCard label="Utilizacao" value={`${utilPct}%`} icon={BarChart2} accent={utilPct > 75} />
        <StatCard
          label="Dias Restantes"
          value={daysLeft > 0 ? String(daysLeft) : '-'}
          sub={daysLeft > 0 ? 'dias' : 'encerrado'}
          icon={CalendarClock}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(340px,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-4 rounded-xl border border-[#20406a] bg-[#14294e] p-5">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-[#1a3662] px-2 py-0.5 font-mono text-xs text-[#6b6b6b]">
                    {project.code}
                  </span>
                  <span
                    className={cn(
                      'rounded border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                      STATUS_COLOR[project.status],
                    )}
                  >
                    {STATUS_LABEL[project.status]}
                  </span>
                </div>
                <h2 className="mt-1 text-xl font-bold leading-snug text-[#f5f5f5]">{project.name}</h2>
              </div>
              <button
                onClick={() => setEditingProject(project.id)}
                className="shrink-0 rounded-lg border border-[#20406a] px-3 py-2 text-xs text-[#6b6b6b] transition-colors hover:border-[#2abfdc]/30 hover:text-[#2abfdc]"
              >
                <span className="flex items-center gap-1.5">
                  <Pencil size={12} />
                  Editar Projeto
                </span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
              <InfoRow label="Dono" value={project.owner} />
              <InfoRow label="Gerente" value={project.manager} />
              <InfoRow label="Inicio" value={project.startDate} />
              <InfoRow label="Termino" value={project.endDate} />
            </div>

            {project.description && (
              <div className="flex flex-col gap-1">
                <span className="text-[10px] font-semibold uppercase tracking-widest text-[#6b6b6b]">Descricao</span>
                <p className="text-sm leading-relaxed text-[#a3a3a3]">{project.description}</p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <PhaseGroup title="Planejamento" phases={project.planningPhases} />
            <PhaseGroup title="Execucao" phases={project.executionPhases} />
          </div>
        </div>

        <div className="min-w-0">
          <PalantirAssistantPanel project={project} />
        </div>
      </div>
    </div>
  )
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[10px] font-semibold uppercase tracking-widest text-[#6b6b6b]">{label}</span>
      <span className="text-sm text-[#f5f5f5]">{value}</span>
    </div>
  )
}

function PhaseGroup({ title, phases }: { title: string; phases: ProjectPhase[] }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-[#20406a] bg-[#14294e] p-4">
      <span className="border-b border-[#20406a] pb-2 text-[10px] font-semibold uppercase tracking-widest text-[#6b6b6b]">
        {title}
      </span>
      {phases.map((phase) => <PhaseBar key={phase.id} phase={phase} />)}
    </div>
  )
}
