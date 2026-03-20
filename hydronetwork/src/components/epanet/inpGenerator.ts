/**
 * EPANET .INP File Generator
 *
 * Generates a complete EPANET 2.2 format .INP file string from structured
 * network data. Includes ALL standard sections in the proper order.
 */

import type {
  Junction,
  Reservoir,
  Tank,
  Pipe,
  Pump,
  Valve,
  Coord,
  Vertex,
  InpPattern,
  InpCurve,
  SimConfig,
} from './epanetTypes';

// ════════════════════════════════════════
// Input interface
// ════════════════════════════════════════

export interface GenerateINPInput {
  junctions: Junction[];
  reservoirs: Reservoir[];
  tanks: Tank[];
  pipes: Pipe[];
  pumps: Pump[];
  valves: Valve[];
  coords: Coord[];
  vertices: Vertex[];
  patterns: InpPattern[];
  curves: InpCurve[];
  config: SimConfig;
}

// ════════════════════════════════════════
// Main generator
// ════════════════════════════════════════

export function generateINP(input: GenerateINPInput): string {
  const {
    junctions,
    reservoirs,
    tanks,
    pipes,
    pumps,
    valves,
    coords,
    vertices,
    patterns,
    curves,
    config,
  } = input;

  const lines: string[] = [];

  // ── [TITLE] ──
  lines.push('[TITLE]');
  lines.push('Rede EPANET Desktop');
  lines.push('');

  // ── [JUNCTIONS] ──
  lines.push('[JUNCTIONS]');
  lines.push(';ID              \tElev    \tDemand  \tPattern');
  for (const j of junctions) {
    const pat = j.pattern || '';
    lines.push(` ${j.id}\t${j.elevation}\t${j.demand}\t${pat}`);
  }
  lines.push('');

  // ── [RESERVOIRS] ──
  lines.push('[RESERVOIRS]');
  lines.push(';ID              \tHead    \tPattern');
  for (const r of reservoirs) {
    const pat = r.headPattern || '';
    lines.push(` ${r.id}\t${r.head}\t${pat}`);
  }
  lines.push('');

  // ── [TANKS] ──
  lines.push('[TANKS]');
  lines.push(';ID              \tElev    \tInitLvl \tMinLvl  \tMaxLvl  \tDiam    \tMinVol');
  for (const t of tanks) {
    lines.push(` ${t.id}\t${t.elevation}\t${t.initLevel}\t${t.minLevel}\t${t.maxLevel}\t${t.diameter}\t0`);
  }
  lines.push('');

  // ── [PIPES] ──
  lines.push('[PIPES]');
  lines.push(';ID              \tNode1   \tNode2   \tLength  \tDiam    \tRough   \tMinorLoss\tStatus');
  for (const p of pipes) {
    lines.push(` ${p.id}\t${p.node1}\t${p.node2}\t${p.length}\t${p.diameter}\t${p.roughness}\t${p.minorLoss || 0}\t${p.status || 'OPEN'}`);
  }
  lines.push('');

  // ── [PUMPS] ──
  lines.push('[PUMPS]');
  lines.push(';ID              \tNode1   \tNode2   \tProperties');
  for (const pu of pumps) {
    let props = '';
    if (pu.curve) {
      props = `HEAD ${pu.curve}`;
    } else if (pu.power !== undefined) {
      props = `POWER ${pu.power}`;
    }
    if (pu.speed !== undefined) props += ` SPEED ${pu.speed}`;
    if (pu.pattern) props += ` PATTERN ${pu.pattern}`;
    lines.push(` ${pu.id}\t${pu.node1}\t${pu.node2}\t${props}`);
  }
  lines.push('');

  // ── [VALVES] ──
  lines.push('[VALVES]');
  lines.push(';ID              \tNode1   \tNode2   \tDiam    \tType    \tSetting \tMinorLoss');
  for (const v of valves) {
    lines.push(` ${v.id}\t${v.node1}\t${v.node2}\t${v.diameter}\t${v.type}\t${v.setting}\t${v.minorLoss || 0}`);
  }
  lines.push('');

  // ── [EMITTERS] ──
  const emitterNodes = junctions.filter(j => j.emitter !== undefined && j.emitter > 0);
  if (emitterNodes.length > 0) {
    lines.push('[EMITTERS]');
    lines.push(';Junction        \tCoefficient');
    for (const j of emitterNodes) {
      lines.push(` ${j.id}\t${j.emitter}`);
    }
    lines.push('');
  }

  // ── [PATTERNS] ──
  if (patterns.length > 0) {
    lines.push('[PATTERNS]');
    lines.push(';ID              \tMultipliers');
    for (const pat of patterns) {
      if (pat.description) {
        lines.push(`;${pat.description}`);
      }
      // EPANET spec: 6 multipliers per line
      for (let i = 0; i < pat.multipliers.length; i += 6) {
        const chunk = pat.multipliers.slice(i, i + 6);
        lines.push(` ${pat.id}\t${chunk.join('\t')}`);
      }
    }
    lines.push('');
  }

  // ── [CURVES] ──
  if (curves.length > 0) {
    lines.push('[CURVES]');
    lines.push(';ID              \tX-Value \tY-Value');
    for (const crv of curves) {
      // Write curve type as comment (EPANET convention)
      lines.push(`;${crv.type}`);
      for (const pt of crv.points) {
        lines.push(` ${crv.id}\t${pt.x}\t${pt.y}`);
      }
    }
    lines.push('');
  }

  // ── [QUALITY] ──
  const qualityNodes = [
    ...junctions.filter(j => j.quality !== undefined),
    ...reservoirs.filter(r => r.quality !== undefined),
    ...tanks.filter(t => t.quality !== undefined),
  ];
  if (qualityNodes.length > 0) {
    lines.push('[QUALITY]');
    lines.push(';Node            \tInitQual');
    for (const n of qualityNodes) {
      lines.push(` ${n.id}\t${(n as any).quality}`);
    }
    lines.push('');
  }

  // ── [COORDINATES] ──
  lines.push('[COORDINATES]');
  lines.push(';Node            \tX-Coord \tY-Coord');
  for (const c of coords) {
    lines.push(` ${c.id}\t${c.x}\t${c.y}`);
  }
  lines.push('');

  // ── [VERTICES] ──
  if (vertices.length > 0) {
    lines.push('[VERTICES]');
    lines.push(';Link            \tX-Coord \tY-Coord');
    for (const vt of vertices) {
      lines.push(` ${vt.linkId}\t${vt.x}\t${vt.y}`);
    }
    lines.push('');
  }

  // ── [OPTIONS] ──
  lines.push('[OPTIONS]');
  lines.push(` Units\t${config.flowUnits}`);
  lines.push(` Headloss\t${config.headlossFormula}`);
  lines.push(` Specific Gravity\t1.0`);
  lines.push(` Viscosity\t1.0`);
  lines.push(` Trials\t200`);
  lines.push(` Accuracy\t${config.precision}`);
  lines.push('');

  // ── [TIMES] ──
  lines.push('[TIMES]');
  lines.push(` Duration\t${formatTime(config.duration, 'hours')}`);
  lines.push(` Hydraulic Timestep\t${formatTime(config.hydraulicTimestep, 'minutes')}`);
  lines.push(` Quality Timestep\t0:05:00`);
  lines.push(` Pattern Timestep\t${formatTime(config.hydraulicTimestep, 'minutes')}`);
  lines.push(` Report Timestep\t${formatTime(config.hydraulicTimestep, 'minutes')}`);
  lines.push(` Report Start\t0:00:00`);
  lines.push('');

  // ── [REPORT] ──
  lines.push('[REPORT]');
  lines.push(' Status\tNo');
  lines.push(' Summary\tNo');
  lines.push(' Page\t0');
  lines.push('');

  // ── [END] ──
  lines.push('[END]');

  return lines.join('\n');
}

// ════════════════════════════════════════
// Internal helpers
// ════════════════════════════════════════

/**
 * Format a duration into EPANET time format "H:MM:SS".
 * @param value - the numeric value
 * @param unit  - 'hours' means value is in hours, 'minutes' means value is in minutes
 */
function formatTime(value: number, unit: 'hours' | 'minutes'): string {
  let totalMinutes: number;
  if (unit === 'hours') {
    totalMinutes = value * 60;
  } else {
    totalMinutes = value;
  }
  const h = Math.floor(totalMinutes / 60);
  const m = Math.floor(totalMinutes % 60);
  return `${h}:${String(m).padStart(2, '0')}:00`;
}
