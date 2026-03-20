/**
 * EPANET .INP File Parser
 *
 * Parses an EPANET 2.x .INP text file into structured TypeScript objects.
 * Handles all major sections: TITLE, JUNCTIONS, RESERVOIRS, TANKS, PIPES,
 * PUMPS, VALVES, EMITTERS, COORDINATES, VERTICES, PATTERNS, CURVES,
 * QUALITY, STATUS, OPTIONS, TIMES.
 *
 * Robust: skips empty lines, handles comments (;), tabs/multiple-spaces
 * as delimiters, case-insensitive section headers.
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
// Result interface
// ════════════════════════════════════════

export interface ParsedINP {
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
  options: Partial<SimConfig>;
}

// ════════════════════════════════════════
// Helper: split a data line into tokens
// ════════════════════════════════════════

function tokenize(line: string): string[] {
  // Strip inline comments (everything after ;)
  const dataOnly = line.split(';')[0].trim();
  if (!dataOnly) return [];
  return dataOnly.split(/[\s\t]+/).filter(Boolean);
}

// ════════════════════════════════════════
// Main parser
// ════════════════════════════════════════

export function parseINP(content: string): ParsedINP {
  const lines = content.split(/\r?\n/);

  const junctions: Junction[] = [];
  const reservoirs: Reservoir[] = [];
  const tanks: Tank[] = [];
  const pipes: Pipe[] = [];
  const pumps: Pump[] = [];
  const valves: Valve[] = [];
  const coords: Coord[] = [];
  const vertices: Vertex[] = [];

  // Accumulation maps for multi-line sections
  const emitterMap = new Map<string, number>();
  const statusMap = new Map<string, string>();
  const qualityMap = new Map<string, number>();
  const patternAccum = new Map<string, number[]>();
  const curveAccum = new Map<string, { x: number; y: number }[]>();
  const curveTypeMap = new Map<string, string>();

  // Options accumulation
  const rawOptions: Record<string, string> = {};

  let section = '';

  for (let li = 0; li < lines.length; li++) {
    const rawLine = lines[li];
    const line = rawLine.trim();

    // Detect section headers like [JUNCTIONS]
    if (line.startsWith('[')) {
      section = line.toUpperCase().replace(/\s/g, '');
      continue;
    }

    // Skip empty lines
    if (!line) continue;

    // Detect curve type from comment line (EPANET convention:
    // a comment line like ";PUMP:" right before curve data points)
    if (line.startsWith(';') && section === '[CURVES]') {
      const comment = line.substring(1).trim().toUpperCase();
      // Peek at the next non-empty, non-comment line to get the curve ID
      const nextLine = li + 1 < lines.length ? lines[li + 1].trim().split(';')[0].trim() : '';
      if (nextLine) {
        const nextTokens = nextLine.split(/[\s\t]+/).filter(Boolean);
        if (nextTokens.length >= 3) {
          if (comment.includes('PUMP')) curveTypeMap.set(nextTokens[0], 'PUMP');
          else if (comment.includes('EFFICIENCY')) curveTypeMap.set(nextTokens[0], 'EFFICIENCY');
          else if (comment.includes('VOLUME')) curveTypeMap.set(nextTokens[0], 'VOLUME');
          else if (comment.includes('HEADLOSS')) curveTypeMap.set(nextTokens[0], 'HEADLOSS');
        }
      }
      continue;
    }

    // Skip all other comment lines
    if (line.startsWith(';')) continue;

    const p = tokenize(line);
    if (p.length === 0) continue;

    switch (section) {
      // ── Nodes ──────────────────────────
      case '[JUNCTIONS]':
        if (p.length >= 2) {
          junctions.push({
            id: p[0],
            elevation: +p[1],
            demand: p.length >= 3 ? +p[2] : 0,
            pattern: p[3] || undefined,
          });
        }
        break;

      case '[RESERVOIRS]':
        if (p.length >= 2) {
          reservoirs.push({
            id: p[0],
            head: +p[1],
            headPattern: p[2] || undefined,
          });
        }
        break;

      case '[TANKS]':
        if (p.length >= 6) {
          tanks.push({
            id: p[0],
            elevation: +p[1],
            initLevel: +p[2],
            minLevel: +p[3],
            maxLevel: +p[4],
            diameter: +p[5],
          });
        }
        break;

      // ── Links ──────────────────────────
      case '[PIPES]':
        if (p.length >= 6) {
          pipes.push({
            id: p[0],
            node1: p[1],
            node2: p[2],
            length: +p[3],
            diameter: +p[4],
            roughness: +p[5],
            minorLoss: p[6] ? +p[6] : undefined,
            status: parseStatus(p[7]),
          });
        }
        break;

      case '[PUMPS]':
        if (p.length >= 3) {
          const powerIdx = findKeyword(p, 'POWER');
          const headIdx = findKeyword(p, 'HEAD');
          const speedIdx = findKeyword(p, 'SPEED');
          const patIdx = findKeyword(p, 'PATTERN');
          pumps.push({
            id: p[0],
            node1: p[1],
            node2: p[2],
            power: powerIdx >= 0 && p[powerIdx + 1] ? +p[powerIdx + 1] : undefined,
            curve: headIdx >= 0 && p[headIdx + 1] ? p[headIdx + 1] : undefined,
            speed: speedIdx >= 0 && p[speedIdx + 1] ? +p[speedIdx + 1] : undefined,
            pattern: patIdx >= 0 && p[patIdx + 1] ? p[patIdx + 1] : undefined,
          });
        }
        break;

      case '[VALVES]':
        if (p.length >= 6) {
          valves.push({
            id: p[0],
            node1: p[1],
            node2: p[2],
            diameter: +p[3],
            type: p[4] as Valve['type'],
            setting: +p[5],
            minorLoss: p[6] ? +p[6] : undefined,
          });
        }
        break;

      // ── Geometry ───────────────────────
      case '[COORDINATES]':
        if (p.length >= 3) {
          coords.push({ id: p[0], x: +p[1], y: +p[2] });
        }
        break;

      case '[VERTICES]':
        if (p.length >= 3) {
          vertices.push({ linkId: p[0], x: +p[1], y: +p[2] });
        }
        break;

      // ── Supplementary node data ────────
      case '[EMITTERS]':
        if (p.length >= 2) emitterMap.set(p[0], +p[1]);
        break;

      case '[STATUS]':
        if (p.length >= 2) statusMap.set(p[0], p[1].toUpperCase());
        break;

      case '[QUALITY]':
        if (p.length >= 2) qualityMap.set(p[0], +p[1]);
        break;

      // ── Patterns (multi-line) ──────────
      case '[PATTERNS]':
        if (p.length >= 2) {
          if (!patternAccum.has(p[0])) patternAccum.set(p[0], []);
          patternAccum.get(p[0])!.push(...p.slice(1).map(v => +v));
        }
        break;

      // ── Curves (multi-line) ────────────
      case '[CURVES]':
        if (p.length >= 3) {
          if (!curveAccum.has(p[0])) curveAccum.set(p[0], []);
          curveAccum.get(p[0])!.push({ x: +p[1], y: +p[2] });
        }
        break;

      // ── Options ────────────────────────
      case '[OPTIONS]':
        if (p.length >= 2) {
          // Options can be "Key Value" or "Key  Value" with variable spacing
          rawOptions[p[0].toUpperCase()] = p.slice(1).join(' ');
        }
        break;

      // ── Times ──────────────────────────
      case '[TIMES]':
        if (p.length >= 2) {
          // Combine multi-word keys: "Hydraulic Timestep  1:00"
          const key = p.slice(0, -1).join(' ').toUpperCase();
          const val = p[p.length - 1];
          rawOptions['TIME_' + key] = val;
        }
        break;

      // ── Title (ignored, but parsed for completeness) ──
      case '[TITLE]':
      case '[END]':
      case '[REPORT]':
      case '[RULES]':
      case '[CONTROLS]':
      case '[ENERGY]':
      case '[MIXING]':
      case '[REACTIONS]':
      case '[SOURCES]':
      case '[DEMANDS]':
      case '[LABELS]':
      case '[BACKDROP]':
      case '[TAGS]':
        // These sections are read but not used by the desktop module yet
        break;
    }
  }

  // ── Post-processing: apply emitters, quality, status ──

  for (const j of junctions) {
    if (emitterMap.has(j.id)) j.emitter = emitterMap.get(j.id);
    if (qualityMap.has(j.id)) j.quality = qualityMap.get(j.id);
  }
  for (const r of reservoirs) {
    if (qualityMap.has(r.id)) r.quality = qualityMap.get(r.id);
  }
  for (const t of tanks) {
    if (qualityMap.has(t.id)) t.quality = qualityMap.get(t.id);
  }
  for (const pipe of pipes) {
    if (statusMap.has(pipe.id)) {
      pipe.status = statusMap.get(pipe.id) === 'CLOSED' ? 'CLOSED' : 'OPEN';
    }
  }

  // ── Build patterns ──
  const patterns: InpPattern[] = [];
  for (const [id, multipliers] of patternAccum) {
    patterns.push({ id, multipliers });
  }

  // ── Build curves ──
  const curves: InpCurve[] = [];
  for (const [id, points] of curveAccum) {
    curves.push({
      id,
      type: (curveTypeMap.get(id) || 'PUMP') as InpCurve['type'],
      points,
    });
  }

  // ── Build options ──
  const options: Partial<SimConfig> = {};

  if (rawOptions['HEADLOSS']) {
    const hl = rawOptions['HEADLOSS'].toUpperCase().replace(/\s/g, '');
    if (hl === 'H-W' || hl === 'HW' || hl === 'HAZEN-WILLIAMS') options.headlossFormula = 'H-W';
    else if (hl === 'D-W' || hl === 'DW' || hl === 'DARCY-WEISBACH') options.headlossFormula = 'D-W';
    else if (hl === 'C-M' || hl === 'CM' || hl === 'CHEZY-MANNING') options.headlossFormula = 'C-M';
  }

  if (rawOptions['UNITS']) {
    const u = rawOptions['UNITS'].toUpperCase();
    if (u === 'LPS' || u === 'GPM' || u === 'CMH') options.flowUnits = u;
  }

  // Parse duration from TIMES section: "TIME_DURATION" => "24:00" or "24:00:00"
  const durationStr = rawOptions['TIME_DURATION'];
  if (durationStr) {
    options.duration = parseTimeToHours(durationStr);
  }

  const hydraulicTimestepStr = rawOptions['TIME_HYDRAULIC TIMESTEP'];
  if (hydraulicTimestepStr) {
    options.hydraulicTimestep = parseTimeToMinutes(hydraulicTimestepStr);
  }

  if (rawOptions['ACCURACY']) {
    options.precision = +rawOptions['ACCURACY'];
  }

  return {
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
    options,
  };
}

// ════════════════════════════════════════
// Internal helpers
// ════════════════════════════════════════

function findKeyword(tokens: string[], keyword: string): number {
  return tokens.findIndex(v => v.toUpperCase() === keyword);
}

function parseStatus(raw?: string): Pipe['status'] | undefined {
  if (!raw) return undefined;
  const upper = raw.toUpperCase();
  if (upper === 'CLOSED') return 'CLOSED';
  if (upper === 'CV') return 'CV';
  if (upper === 'OPEN') return 'OPEN';
  return undefined;
}

/**
 * Parse an EPANET time string like "24:00", "24:00:00", or "24" into hours.
 */
function parseTimeToHours(timeStr: string): number {
  const parts = timeStr.split(':').map(Number);
  if (parts.length === 1) return parts[0];           // just hours
  if (parts.length === 2) return parts[0] + parts[1] / 60;
  // H:MM:SS
  return parts[0] + parts[1] / 60 + parts[2] / 3600;
}

/**
 * Parse an EPANET time string into minutes.
 */
function parseTimeToMinutes(timeStr: string): number {
  const parts = timeStr.split(':').map(Number);
  if (parts.length === 1) return parts[0] * 60;      // just hours => minutes
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  // H:MM:SS
  return parts[0] * 60 + parts[1] + parts[2] / 60;
}
