/**
 * EpanetStatusBar — Bottom status bar mimicking EPANET 2.3 Desktop
 */
import React from 'react';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Loader2, CheckCircle2, XCircle, MinusCircle } from 'lucide-react';
import type { SimConfig } from './epanetTypes';

// ── Props ────────────────────────────────────────────────────
export type SimStatus = 'idle' | 'running' | 'converged' | 'error';

export interface EpanetStatusBarProps {
  simStatus: SimStatus;
  simMessage: string;
  junctionCount: number;
  pipeCount: number;
  totalLength: number;
  config: SimConfig;
  progress: number;
}

// ── Status config ────────────────────────────────────────────
const STATUS_CFG: Record<
  SimStatus,
  { color: string; bg: string; icon: React.ReactNode; label: string }
> = {
  idle: {
    color: 'text-muted-foreground',
    bg: 'bg-muted',
    icon: <MinusCircle className="h-3 w-3" />,
    label: 'Idle',
  },
  running: {
    color: 'text-blue-600',
    bg: 'bg-blue-500/10',
    icon: <Loader2 className="h-3 w-3 animate-spin" />,
    label: 'Simulando',
  },
  converged: {
    color: 'text-green-600',
    bg: 'bg-green-500/10',
    icon: <CheckCircle2 className="h-3 w-3" />,
    label: 'Convergido',
  },
  error: {
    color: 'text-red-600',
    bg: 'bg-red-500/10',
    icon: <XCircle className="h-3 w-3" />,
    label: 'Erro',
  },
};

const FORMULA_LABELS: Record<SimConfig['headlossFormula'], string> = {
  'H-W': 'Hazen-Williams',
  'D-W': 'Darcy-Weisbach',
  'C-M': 'Manning',
};

// ── Component ────────────────────────────────────────────────
const EpanetStatusBar: React.FC<EpanetStatusBarProps> = ({
  simStatus,
  simMessage,
  junctionCount,
  pipeCount,
  totalLength,
  config,
  progress,
}) => {
  const sc = STATUS_CFG[simStatus];

  return (
    <div className="flex h-7 items-center gap-2 border-t bg-muted/30 px-3 font-mono text-[10px]">
      {/* ── Left: Status ────────────────── */}
      <div className="flex items-center gap-1.5 shrink-0">
        <Badge
          variant="outline"
          className={`h-5 gap-1 px-1.5 font-mono text-[10px] ${sc.color} ${sc.bg}`}
        >
          {sc.icon}
          {sc.label}
        </Badge>
        {simMessage && (
          <span className="max-w-[200px] truncate text-muted-foreground">
            {simMessage}
          </span>
        )}
      </div>

      {/* ── Progress bar (only when running) */}
      {simStatus === 'running' && progress > 0 && (
        <Progress value={progress} className="h-1.5 w-20 shrink-0" />
      )}

      {/* ── Spacer ──────────────────────── */}
      <div className="flex-1" />

      {/* ── Center: Counts ──────────────── */}
      <div className="flex items-center gap-2 text-muted-foreground">
        <span>
          Nos: <strong className="text-foreground">{junctionCount}</strong>
        </span>
        <span className="text-muted-foreground/40">|</span>
        <span>
          Trechos: <strong className="text-foreground">{pipeCount}</strong>
        </span>
        <span className="text-muted-foreground/40">|</span>
        <span>
          Extensao:{' '}
          <strong className="text-foreground">
            {(totalLength ?? 0).toLocaleString('pt-BR', {
              maximumFractionDigits: 0,
            })}
            m
          </strong>
        </span>
      </div>

      {/* ── Spacer ──────────────────────── */}
      <div className="flex-1" />

      {/* ── Right: Formula & Units ──────── */}
      <div className="flex items-center gap-1.5 shrink-0">
        <Badge variant="outline" className="h-5 px-1.5 font-mono text-[10px]">
          {config.headlossFormula}
        </Badge>
        <span className="text-[9px] text-muted-foreground">
          {FORMULA_LABELS[config.headlossFormula]}
        </span>
        <Badge variant="secondary" className="h-5 px-1.5 font-mono text-[10px]">
          {config.flowUnits}
        </Badge>
      </div>
    </div>
  );
};

export default EpanetStatusBar;
