/**
 * EpanetToolbar — Horizontal toolbar mimicking EPANET 2.3 Desktop
 */
import React from 'react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Toggle } from '@/components/ui/toggle';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  FilePlus,
  FolderOpen,
  Save,
  FileDown,
  MousePointer,
  Circle,
  Mountain,
  Square,
  Minus,
  Zap,
  Wrench,
  Tag,
  BarChart3,
  Maximize,
  Play,
  Loader2,
} from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import type { DrawingTool } from './epanetTypes';

// ── Props ────────────────────────────────────────────────────
export interface EpanetToolbarProps {
  activeTool: DrawingTool;
  setActiveTool: (t: DrawingTool) => void;
  onRun: () => void;
  onOpen: () => void;
  onSave: () => void;
  onNew: () => void;
  onLoadExample: () => void;
  isRunning: boolean;
  progress: number;
  showLabels?: boolean;
  showResults?: boolean;
  onToggleLabels?: () => void;
  onToggleResults?: () => void;
  onFitExtent?: () => void;
}

// ── Helpers ──────────────────────────────────────────────────
interface ToolDef {
  tool: DrawingTool;
  icon: React.ReactNode;
  label: string;
}

const DRAW_TOOLS: ToolDef[] = [
  { tool: 'select',    icon: <MousePointer className="h-4 w-4" />, label: 'Selecionar (V)' },
  { tool: 'junction',  icon: <Circle className="h-4 w-4" />,       label: 'Junção' },
  { tool: 'reservoir', icon: <Mountain className="h-4 w-4" />,     label: 'Reservatório' },
  { tool: 'tank',      icon: <Square className="h-4 w-4" />,       label: 'Tanque' },
  { tool: 'pipe',      icon: <Minus className="h-4 w-4" />,        label: 'Tubo' },
  { tool: 'pump',      icon: <Zap className="h-4 w-4" />,          label: 'Bomba' },
  { tool: 'valve',     icon: <Wrench className="h-4 w-4" />,       label: 'Válvula' },
];

// ── Component ────────────────────────────────────────────────
const EpanetToolbar: React.FC<EpanetToolbarProps> = ({
  activeTool,
  setActiveTool,
  onRun,
  onOpen,
  onSave,
  onNew,
  onLoadExample,
  isRunning,
  progress,
  showLabels = true,
  showResults = false,
  onToggleLabels,
  onToggleResults,
  onFitExtent,
}) => {
  const Tip: React.FC<{ label: string; children: React.ReactNode }> = ({
    label,
    children,
  }) => (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="bottom" className="font-mono text-xs">
        {label}
      </TooltipContent>
    </Tooltip>
  );

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex items-center gap-0.5 border-b bg-muted/30 px-2 py-1 font-mono">
        {/* ── Group 1: File ──────────────────────── */}
        <Tip label="Novo projeto">
          <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={onNew}>
            <FilePlus className="h-4 w-4" />
          </Button>
        </Tip>

        <Tip label="Abrir .INP">
          <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={onOpen}>
            <FolderOpen className="h-4 w-4" />
          </Button>
        </Tip>

        <Tip label="Salvar .INP">
          <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={onSave}>
            <Save className="h-4 w-4" />
          </Button>
        </Tip>

        <Tip label="Carregar exemplo">
          <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={onLoadExample}>
            <FileDown className="h-4 w-4" />
          </Button>
        </Tip>

        <Separator orientation="vertical" className="mx-1 h-5" />

        {/* ── Group 2: Drawing tools ─────────────── */}
        {DRAW_TOOLS.map((td) => (
          <Tip key={td.tool} label={td.label}>
            <Button
              variant="ghost"
              size="sm"
              className={`h-7 w-7 p-0 ${
                activeTool === td.tool
                  ? 'bg-primary/10 ring-1 ring-primary/40'
                  : ''
              }`}
              onClick={() => setActiveTool(td.tool)}
            >
              {td.icon}
            </Button>
          </Tip>
        ))}

        <Separator orientation="vertical" className="mx-1 h-5" />

        {/* ── Group 3: View ──────────────────────── */}
        <Tip label="Rótulos on/off">
          <div>
            <Toggle
              size="sm"
              className="h-7 w-7 p-0 data-[state=on]:bg-primary/10 data-[state=on]:ring-1 data-[state=on]:ring-primary/40"
              pressed={showLabels}
              onPressedChange={() => onToggleLabels?.()}
            >
              <Tag className="h-4 w-4" />
            </Toggle>
          </div>
        </Tip>

        <Tip label="Resultados on/off">
          <div>
            <Toggle
              size="sm"
              className="h-7 w-7 p-0 data-[state=on]:bg-primary/10 data-[state=on]:ring-1 data-[state=on]:ring-primary/40"
              pressed={showResults}
              onPressedChange={() => onToggleResults?.()}
            >
              <BarChart3 className="h-4 w-4" />
            </Toggle>
          </div>
        </Tip>

        <Tip label="Extensão total">
          <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={onFitExtent}>
            <Maximize className="h-4 w-4" />
          </Button>
        </Tip>

        <Separator orientation="vertical" className="mx-1 h-5" />

        {/* ── Group 4: Run ───────────────────────── */}
        <Tip label={isRunning ? 'Simulando...' : 'Executar simulação'}>
          <Button
            variant="ghost"
            size="sm"
            className={`h-7 gap-1 px-2 font-mono text-xs ${
              isRunning
                ? 'text-blue-500'
                : 'text-green-600 hover:text-green-700'
            }`}
            onClick={onRun}
            disabled={isRunning}
          >
            {isRunning ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            {isRunning ? 'Simulando' : 'Run'}
          </Button>
        </Tip>

        {isRunning && progress > 0 && (
          <Progress value={progress} className="ml-2 h-2 w-24" />
        )}
      </div>
    </TooltipProvider>
  );
};

export default EpanetToolbar;
