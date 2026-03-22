/**
 * PropertyEditor — Right panel property form for EPANET elements
 */
import React, { useCallback, useMemo } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Circle,
  Mountain,
  Square,
  Minus,
  Zap,
  Wrench,
  Trash2,
  Droplets,
  Gauge,
  ArrowRightLeft,
} from 'lucide-react';
import type {
  Junction,
  Reservoir,
  Tank,
  Pipe,
  Pump,
  Valve,
  InpPattern,
  InpCurve,
  NodeResult,
  LinkResult,
  SelectedElement,
} from './epanetTypes';

// ── Props ────────────────────────────────────────────────────
export interface PropertyEditorProps {
  selectedElement: SelectedElement | null;
  junctions: Junction[];
  reservoirs: Reservoir[];
  tanks: Tank[];
  pipes: Pipe[];
  pumps: Pump[];
  valves: Valve[];
  nodeResults: NodeResult[];
  linkResults: LinkResult[];
  patterns: InpPattern[];
  curves: InpCurve[];
  onUpdate: (type: SelectedElement['type'], id: string, field: string, value: unknown) => void;
  onDelete: (type: SelectedElement['type'], id: string) => void;
}

// ── Helpers ──────────────────────────────────────────────────
const TYPE_ICONS: Record<SelectedElement['type'], React.ReactNode> = {
  junction:  <Circle className="h-4 w-4 text-blue-500" />,
  reservoir: <Mountain className="h-4 w-4 text-green-500" />,
  tank:      <Square className="h-4 w-4 text-cyan-500" />,
  pipe:      <Minus className="h-4 w-4 text-blue-400" />,
  pump:      <Zap className="h-4 w-4 text-yellow-500" />,
  valve:     <Wrench className="h-4 w-4 text-purple-500" />,
};

const TYPE_LABELS: Record<SelectedElement['type'], string> = {
  junction:  'Junção',
  reservoir: 'Reservatório',
  tank:      'Tanque',
  pipe:      'Tubo',
  pump:      'Bomba',
  valve:     'Válvula',
};

const MATERIALS = ['PVC', 'PEAD', 'Ferro Fundido', 'Aço', 'Cimento'];
const VALVE_TYPES = ['PRV', 'PSV', 'FCV', 'TCV', 'GPV'] as const;

// ── Field row ────────────────────────────────────────────────
const Field: React.FC<{
  label: string;
  value: string | number;
  readOnly?: boolean;
  unit?: string;
  onChange?: (v: string) => void;
}> = ({ label, value, readOnly, unit, onChange }) => (
  <div className="grid grid-cols-[1fr_auto] items-center gap-1">
    <Label className="font-mono text-[10px] text-muted-foreground">
      {label}
    </Label>
    <div className="flex items-center gap-1">
      <Input
        className="h-6 w-24 font-mono text-xs"
        value={value}
        readOnly={readOnly}
        onChange={(e) => onChange?.(e.target.value)}
      />
      {unit && (
        <span className="font-mono text-[9px] text-muted-foreground">
          {unit}
        </span>
      )}
    </div>
  </div>
);

// ── Select field ─────────────────────────────────────────────
const SelectField: React.FC<{
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}> = ({ label, value, options, onChange }) => (
  <div className="grid grid-cols-[1fr_auto] items-center gap-1">
    <Label className="font-mono text-[10px] text-muted-foreground">
      {label}
    </Label>
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-6 w-24 font-mono text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} className="font-mono text-xs">
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  </div>
);

// ── Result badge ─────────────────────────────────────────────
const ResultBadge: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: string;
  color: string;
}> = ({ icon, label, value, color }) => (
  <div className="flex items-center gap-1.5">
    {icon}
    <span className="font-mono text-[10px] text-muted-foreground">{label}</span>
    <Badge variant="outline" className={`ml-auto font-mono text-[10px] ${color}`}>
      {value}
    </Badge>
  </div>
);

// ── Component ────────────────────────────────────────────────
const PropertyEditor: React.FC<PropertyEditorProps> = ({
  selectedElement,
  junctions,
  reservoirs,
  tanks,
  pipes,
  pumps,
  valves,
  nodeResults,
  linkResults,
  patterns,
  curves,
  onUpdate,
  onDelete,
}) => {
  const upd = useCallback(
    (field: string, raw: string) => {
      if (!selectedElement) return;
      const num = Number(raw);
      onUpdate(
        selectedElement.type,
        selectedElement.id,
        field,
        isNaN(num) ? raw : num,
      );
    },
    [selectedElement, onUpdate],
  );

  const updStr = useCallback(
    (field: string, val: string) => {
      if (!selectedElement) return;
      onUpdate(selectedElement.type, selectedElement.id, field, val);
    },
    [selectedElement, onUpdate],
  );

  // Find the actual element
  const element = useMemo(() => {
    if (!selectedElement) return null;
    const { type, id } = selectedElement;
    switch (type) {
      case 'junction':  return junctions.find((j) => j.id === id) ?? null;
      case 'reservoir': return reservoirs.find((r) => r.id === id) ?? null;
      case 'tank':      return tanks.find((t) => t.id === id) ?? null;
      case 'pipe':      return pipes.find((p) => p.id === id) ?? null;
      case 'pump':      return pumps.find((b) => b.id === id) ?? null;
      case 'valve':     return valves.find((v) => v.id === id) ?? null;
      default: return null;
    }
  }, [selectedElement, junctions, reservoirs, tanks, pipes, pumps, valves]);

  // Find results
  const nodeRes = useMemo(() => {
    if (!selectedElement) return null;
    return nodeResults.find((nr) => nr.id === selectedElement.id) ?? null;
  }, [selectedElement, nodeResults]);

  const linkRes = useMemo(() => {
    if (!selectedElement) return null;
    return linkResults.find((lr) => lr.id === selectedElement.id) ?? null;
  }, [selectedElement, linkResults]);

  // Pattern options
  const patternOpts = useMemo(
    () => [
      { value: '', label: '(nenhum)' },
      ...(patterns ?? []).map((p) => ({ value: p.id, label: p.id })),
      // Always include built-in patterns
      ...['Residencial', 'Comercial', 'Industrial']
        .filter((n) => !(patterns ?? []).some((p) => p.id === n))
        .map((n) => ({ value: n, label: n })),
    ],
    [patterns],
  );

  const curveOpts = useMemo(
    () => [
      { value: '', label: '(nenhuma)' },
      ...(curves ?? []).map((c) => ({ value: c.id, label: `${c.id} (${c.type})` })),
    ],
    [curves],
  );

  // ── No selection ───────────────────────────────────────────
  if (!selectedElement || !element) {
    return (
      <div className="flex h-full flex-col border-l bg-background">
        <div className="border-b px-2 py-1.5 font-mono text-xs font-bold tracking-wide text-muted-foreground">
          PROPRIEDADES
        </div>
        <div className="flex flex-1 items-center justify-center px-4">
          <p className="text-center font-mono text-xs text-muted-foreground">
            Selecione um elemento na rede ou no navegador
          </p>
        </div>
      </div>
    );
  }

  const { type, id } = selectedElement;

  // ── Render ─────────────────────────────────────────────────
  return (
    <div className="flex h-full flex-col border-l bg-background">
      {/* Header */}
      <div className="flex items-center gap-2 border-b px-2 py-1.5">
        {TYPE_ICONS[type]}
        <span className="font-mono text-xs font-bold">{TYPE_LABELS[type]}</span>
        <Badge variant="secondary" className="ml-auto font-mono text-[10px]">
          {id}
        </Badge>
      </div>

      {/* Form */}
      <div className="flex-1 space-y-1.5 overflow-y-auto px-2 py-2">
        {/* ── Junction ────────────── */}
        {type === 'junction' && (() => {
          const j = element as Junction;
          return (
            <>
              <Field label="Elevação" value={j.elevation} unit="m" onChange={(v) => upd('elevation', v)} />
              <Field label="Demanda" value={j.demand} unit="L/s" onChange={(v) => upd('demand', v)} />
              <SelectField
                label="Padrão"
                value={j.pattern ?? ''}
                options={patternOpts}
                onChange={(v) => updStr('pattern', v)}
              />
              {j.emitter !== undefined && (
                <Field label="Emissor" value={j.emitter} unit="—" onChange={(v) => upd('emitter', v)} />
              )}
            </>
          );
        })()}

        {/* ── Reservoir ───────────── */}
        {type === 'reservoir' && (() => {
          const r = element as Reservoir;
          return (
            <Field label="Carga Total" value={r.head} unit="m" onChange={(v) => upd('head', v)} />
          );
        })()}

        {/* ── Tank ────────────────── */}
        {type === 'tank' && (() => {
          const t = element as Tank;
          return (
            <>
              <Field label="Elevação" value={t.elevation} unit="m" onChange={(v) => upd('elevation', v)} />
              <Field label="Nível Inicial" value={t.initLevel} unit="m" onChange={(v) => upd('initLevel', v)} />
              <Field label="Nível Mín." value={t.minLevel} unit="m" onChange={(v) => upd('minLevel', v)} />
              <Field label="Nível Máx." value={t.maxLevel} unit="m" onChange={(v) => upd('maxLevel', v)} />
              <Field label="Diâmetro" value={t.diameter} unit="m" onChange={(v) => upd('diameter', v)} />
            </>
          );
        })()}

        {/* ── Pipe ────────────────── */}
        {type === 'pipe' && (() => {
          const p = element as Pipe;
          return (
            <>
              <Field label="Nó 1" value={p.node1} readOnly />
              <Field label="Nó 2" value={p.node2} readOnly />
              <Separator className="my-1" />
              <Field label="Comprimento" value={p.length} unit="m" onChange={(v) => upd('length', v)} />
              <Field label="Diâmetro" value={p.diameter} unit="mm" onChange={(v) => upd('diameter', v)} />
              <Field label="Rugosidade" value={p.roughness} unit="—" onChange={(v) => upd('roughness', v)} />
              <SelectField
                label="Material"
                value={p.material ?? 'PVC'}
                options={MATERIALS.map((m) => ({ value: m, label: m }))}
                onChange={(v) => updStr('material', v)}
              />
              <Field
                label="Perda Localiz."
                value={p.minorLoss ?? 0}
                unit="—"
                onChange={(v) => upd('minorLoss', v)}
              />
            </>
          );
        })()}

        {/* ── Pump ────────────────── */}
        {type === 'pump' && (() => {
          const b = element as Pump;
          return (
            <>
              <Field label="Nó 1" value={b.node1} readOnly />
              <Field label="Nó 2" value={b.node2} readOnly />
              <Separator className="my-1" />
              <Field label="Potência" value={b.power ?? ''} unit="kW" onChange={(v) => upd('power', v)} />
              <SelectField
                label="Curva"
                value={b.curve ?? ''}
                options={curveOpts}
                onChange={(v) => updStr('curve', v)}
              />
            </>
          );
        })()}

        {/* ── Valve ───────────────── */}
        {type === 'valve' && (() => {
          const v = element as Valve;
          return (
            <>
              <Field label="Nó 1" value={v.node1} readOnly />
              <Field label="Nó 2" value={v.node2} readOnly />
              <Separator className="my-1" />
              <Field label="Diâmetro" value={v.diameter} unit="mm" onChange={(v2) => upd('diameter', v2)} />
              <SelectField
                label="Tipo"
                value={v.type}
                options={VALVE_TYPES.map((vt) => ({ value: vt, label: vt }))}
                onChange={(v2) => updStr('type', v2)}
              />
              <Field label="Ajuste" value={v.setting} unit="—" onChange={(v2) => upd('setting', v2)} />
              <Field
                label="Perda Localiz."
                value={v.minorLoss ?? 0}
                unit="—"
                onChange={(v2) => upd('minorLoss', v2)}
              />
            </>
          );
        })()}

        {/* ── Results section ─────── */}
        {(nodeRes || linkRes) && (
          <>
            <Separator className="my-2" />
            <div className="font-mono text-[10px] font-bold text-muted-foreground">
              RESULTADOS
            </div>

            {nodeRes && (
              <div className="space-y-1">
                <ResultBadge
                  icon={<Gauge className="h-3 w-3 text-blue-500" />}
                  label="Pressão"
                  value={`${nodeRes.pressure?.toFixed(2) ?? '—'} mca`}
                  color="text-blue-600"
                />
                <ResultBadge
                  icon={<Droplets className="h-3 w-3 text-cyan-500" />}
                  label="Demanda"
                  value={`${nodeRes.demand?.toFixed(3) ?? '—'} L/s`}
                  color="text-cyan-600"
                />
                <ResultBadge
                  icon={<ArrowRightLeft className="h-3 w-3 text-indigo-500" />}
                  label="Carga"
                  value={`${nodeRes.head?.toFixed(2) ?? '—'} m`}
                  color="text-indigo-600"
                />
              </div>
            )}

            {linkRes && (
              <div className="space-y-1">
                <ResultBadge
                  icon={<Droplets className="h-3 w-3 text-green-500" />}
                  label="Vazão"
                  value={`${linkRes.flow?.toFixed(3) ?? '—'} L/s`}
                  color="text-green-600"
                />
                <ResultBadge
                  icon={<ArrowRightLeft className="h-3 w-3 text-orange-500" />}
                  label="Velocidade"
                  value={`${linkRes.velocity?.toFixed(3) ?? '—'} m/s`}
                  color="text-orange-600"
                />
                <ResultBadge
                  icon={<Gauge className="h-3 w-3 text-red-500" />}
                  label="Perda de Carga"
                  value={`${linkRes.headloss?.toFixed(4) ?? '—'} m/m`}
                  color="text-red-600"
                />
              </div>
            )}
          </>
        )}
      </div>

      {/* Delete button */}
      <div className="border-t p-2">
        <Button
          variant="destructive"
          size="sm"
          className="w-full gap-1 font-mono text-xs"
          onClick={() => onDelete(type, id)}
        >
          <Trash2 className="h-3 w-3" />
          Excluir {TYPE_LABELS[type]}
        </Button>
      </div>
    </div>
  );
};

export default PropertyEditor;
