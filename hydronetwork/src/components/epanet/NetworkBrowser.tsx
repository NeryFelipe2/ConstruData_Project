/**
 * NetworkBrowser — Left panel tree view for EPANET network elements
 */
import React, { useState } from 'react';
import {
  ChevronRight,
  ChevronDown,
  Circle,
  Mountain,
  Square,
  Minus,
  Zap,
  Wrench,
  Activity,
  TrendingUp,
  Database,
  BarChart3,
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
export interface NetworkBrowserProps {
  junctions: Junction[];
  reservoirs: Reservoir[];
  tanks: Tank[];
  pipes: Pipe[];
  pumps: Pump[];
  valves: Valve[];
  patterns: InpPattern[];
  curves: InpCurve[];
  nodeResults: NodeResult[];
  linkResults: LinkResult[];
  selectedElement: SelectedElement | null;
  onSelect: (el: SelectedElement) => void;
}

// ── Tree section (reusable) ──────────────────────────────────
interface TreeSectionProps {
  label: string;
  count: number;
  icon: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

const TreeSection: React.FC<TreeSectionProps> = ({
  label,
  count,
  icon,
  defaultOpen = false,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div>
      <button
        className="flex w-full items-center gap-1 px-1 py-0.5 text-left font-mono text-xs hover:bg-muted/50"
        onClick={() => setOpen(!open)}
      >
        {open ? (
          <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground" />
        )}
        <span className="shrink-0">{icon}</span>
        <span className="truncate">
          {label}{' '}
          <span className="text-muted-foreground">({count})</span>
        </span>
      </button>
      {open && <div className="ml-4">{children}</div>}
    </div>
  );
};

// ── Tree leaf ────────────────────────────────────────────────
interface TreeLeafProps {
  id: string;
  type: SelectedElement['type'];
  selected: boolean;
  onSelect: (el: SelectedElement) => void;
  subtitle?: string;
}

const TreeLeaf: React.FC<TreeLeafProps> = ({
  id,
  type,
  selected,
  onSelect,
  subtitle,
}) => (
  <button
    className={`flex w-full items-center gap-1 rounded-sm px-2 py-0.5 text-left font-mono text-[11px] transition-colors ${
      selected
        ? 'bg-primary/10 text-primary'
        : 'text-foreground/80 hover:bg-muted/50'
    }`}
    onClick={() => onSelect({ type, id })}
  >
    <span className="truncate font-semibold">{id}</span>
    {subtitle && (
      <span className="ml-auto shrink-0 text-[10px] text-muted-foreground">
        {subtitle}
      </span>
    )}
  </button>
);

// ── Root group (Data / Results) ──────────────────────────────
const RootGroup: React.FC<{
  label: string;
  icon: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}> = ({ label, icon, defaultOpen = true, children }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div>
      <button
        className="flex w-full items-center gap-1 px-1 py-1 text-left font-mono text-xs font-bold hover:bg-muted/50"
        onClick={() => setOpen(!open)}
      >
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        )}
        <span className="shrink-0">{icon}</span>
        {label}
      </button>
      {open && <div className="ml-2">{children}</div>}
    </div>
  );
};

// ── Component ────────────────────────────────────────────────
const NetworkBrowser: React.FC<NetworkBrowserProps> = ({
  junctions,
  reservoirs,
  tanks,
  pipes,
  pumps,
  valves,
  patterns,
  curves,
  nodeResults,
  linkResults,
  selectedElement,
  onSelect,
}) => {
  const isSel = (type: SelectedElement['type'], id: string) =>
    selectedElement?.type === type && selectedElement?.id === id;

  const hasResults = nodeResults.length > 0 || linkResults.length > 0;

  return (
    <div className="flex h-full flex-col overflow-hidden border-r bg-background">
      <div className="border-b px-2 py-1.5 font-mono text-xs font-bold tracking-wide text-muted-foreground">
        NAVEGADOR
      </div>

      <div className="flex-1 overflow-y-auto px-1 py-1">
        {/* ── Data ─────────────────────────── */}
        <RootGroup label="Dados" icon={<Database className="h-3.5 w-3.5" />}>
          {/* Junctions */}
          <TreeSection
            label="Junções"
            count={junctions.length}
            icon={<Circle className="h-3 w-3 text-blue-500" />}
            defaultOpen
          >
            {junctions.map((j) => (
              <TreeLeaf
                key={j.id}
                id={j.id}
                type="junction"
                selected={isSel('junction', j.id)}
                onSelect={onSelect}
                subtitle={`${j.elevation}m`}
              />
            ))}
          </TreeSection>

          {/* Reservoirs */}
          <TreeSection
            label="Reservatórios"
            count={reservoirs.length}
            icon={<Mountain className="h-3 w-3 text-green-500" />}
          >
            {reservoirs.map((r) => (
              <TreeLeaf
                key={r.id}
                id={r.id}
                type="reservoir"
                selected={isSel('reservoir', r.id)}
                onSelect={onSelect}
                subtitle={`H=${r.head}m`}
              />
            ))}
          </TreeSection>

          {/* Tanks */}
          <TreeSection
            label="Tanques"
            count={tanks.length}
            icon={<Square className="h-3 w-3 text-cyan-500" />}
          >
            {tanks.map((t) => (
              <TreeLeaf
                key={t.id}
                id={t.id}
                type="tank"
                selected={isSel('tank', t.id)}
                onSelect={onSelect}
                subtitle={`D=${t.diameter}m`}
              />
            ))}
          </TreeSection>

          {/* Pipes */}
          <TreeSection
            label="Tubos"
            count={pipes.length}
            icon={<Minus className="h-3 w-3 text-blue-400" />}
            defaultOpen
          >
            {pipes.map((p) => (
              <TreeLeaf
                key={p.id}
                id={p.id}
                type="pipe"
                selected={isSel('pipe', p.id)}
                onSelect={onSelect}
                subtitle={`${p.length}m`}
              />
            ))}
          </TreeSection>

          {/* Pumps */}
          <TreeSection
            label="Bombas"
            count={pumps.length}
            icon={<Zap className="h-3 w-3 text-yellow-500" />}
          >
            {pumps.map((b) => (
              <TreeLeaf
                key={b.id}
                id={b.id}
                type="pump"
                selected={isSel('pump', b.id)}
                onSelect={onSelect}
                subtitle={b.power ? `${b.power}kW` : undefined}
              />
            ))}
          </TreeSection>

          {/* Valves */}
          <TreeSection
            label="Válvulas"
            count={valves.length}
            icon={<Wrench className="h-3 w-3 text-purple-500" />}
          >
            {valves.map((v) => (
              <TreeLeaf
                key={v.id}
                id={v.id}
                type="valve"
                selected={isSel('valve', v.id)}
                onSelect={onSelect}
                subtitle={v.type}
              />
            ))}
          </TreeSection>

          {/* Patterns */}
          <TreeSection
            label="Padrões"
            count={patterns.length}
            icon={<Activity className="h-3 w-3 text-orange-400" />}
          >
            {patterns.map((p) => (
              <div
                key={p.id}
                className="px-2 py-0.5 font-mono text-[11px] text-foreground/80"
              >
                {p.id}
              </div>
            ))}
          </TreeSection>

          {/* Curves */}
          <TreeSection
            label="Curvas"
            count={curves.length}
            icon={<TrendingUp className="h-3 w-3 text-pink-400" />}
          >
            {curves.map((c) => (
              <div
                key={c.id}
                className="px-2 py-0.5 font-mono text-[11px] text-foreground/80"
              >
                {c.id} ({c.type})
              </div>
            ))}
          </TreeSection>
        </RootGroup>

        {/* ── Results ──────────────────────── */}
        {hasResults && (
          <RootGroup
            label="Resultados"
            icon={<BarChart3 className="h-3.5 w-3.5 text-green-500" />}
            defaultOpen
          >
            {/* Node pressures */}
            <TreeSection
              label="Pressões Nodais"
              count={nodeResults.length}
              icon={<Circle className="h-3 w-3 text-blue-400" />}
              defaultOpen
            >
              {nodeResults.map((nr) => (
                <TreeLeaf
                  key={nr.id}
                  id={nr.id}
                  type={nr.type}
                  selected={isSel(nr.type, nr.id)}
                  onSelect={onSelect}
                  subtitle={`${nr.pressure?.toFixed(1) ?? '—'} mca`}
                />
              ))}
            </TreeSection>

            {/* Link flows */}
            <TreeSection
              label="Vazões nos Trechos"
              count={linkResults.length}
              icon={<Minus className="h-3 w-3 text-green-400" />}
              defaultOpen
            >
              {linkResults.map((lr) => (
                <TreeLeaf
                  key={lr.id}
                  id={lr.id}
                  type={lr.type}
                  selected={isSel(lr.type, lr.id)}
                  onSelect={onSelect}
                  subtitle={`${lr.flow?.toFixed(2) ?? '—'} L/s`}
                />
              ))}
            </TreeSection>
          </RootGroup>
        )}
      </div>
    </div>
  );
};

export default NetworkBrowser;
