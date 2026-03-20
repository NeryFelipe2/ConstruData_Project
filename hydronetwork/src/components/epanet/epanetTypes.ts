/**
 * EPANET Desktop Module — Consolidated Type Definitions
 *
 * All types extracted from EpanetProModule.tsx and epanetRunner.ts,
 * plus shared constants (demand patterns, example network).
 */

// ════════════════════════════════════════
// Node types
// ════════════════════════════════════════

export interface Junction {
  id: string;
  elevation: number;
  demand: number;
  pattern?: string;
  emitter?: number;
  quality?: number;
}

export interface Reservoir {
  id: string;
  head: number;
  headPattern?: string;
  quality?: number;
}

export interface Tank {
  id: string;
  elevation: number;
  initLevel: number;
  minLevel: number;
  maxLevel: number;
  diameter: number;
  quality?: number;
}

// ════════════════════════════════════════
// Link types
// ════════════════════════════════════════

export interface Pipe {
  id: string;
  node1: string;
  node2: string;
  length: number;
  diameter: number;
  roughness: number;
  material?: string;
  minorLoss?: number;
  status?: 'OPEN' | 'CLOSED' | 'CV';
}

export interface Pump {
  id: string;
  node1: string;
  node2: string;
  power?: number;
  curve?: string;
  speed?: number;
  pattern?: string;
}

export interface Valve {
  id: string;
  node1: string;
  node2: string;
  diameter: number;
  type: 'PRV' | 'PSV' | 'FCV' | 'TCV' | 'GPV';
  setting: number;
  minorLoss?: number;
}

// ════════════════════════════════════════
// Geometry types
// ════════════════════════════════════════

export interface Coord {
  id: string;
  x: number;
  y: number;
}

export interface Vertex {
  linkId: string;
  x: number;
  y: number;
}

// ════════════════════════════════════════
// Pattern & Curve types
// ════════════════════════════════════════

export interface InpPattern {
  id: string;
  multipliers: number[];
  description?: string;
}

export interface InpCurve {
  id: string;
  type: 'PUMP' | 'EFFICIENCY' | 'VOLUME' | 'HEADLOSS';
  points: { x: number; y: number }[];
}

// ════════════════════════════════════════
// Simulation result types
// ════════════════════════════════════════

export interface NodeResult {
  id: string;
  type: 'junction' | 'reservoir' | 'tank';
  elevation: number;
  demand: number;
  pressure: number;
  head: number;
  status: string;
}

export interface LinkResult {
  id: string;
  type: 'pipe' | 'pump' | 'valve';
  node1: string;
  node2: string;
  length: number;
  diameter: number;
  flow: number;
  velocity: number;
  headloss: number;
  status: string;
}

// ════════════════════════════════════════
// Configuration & state types
// ════════════════════════════════════════

export interface SimConfig {
  headlossFormula: 'H-W' | 'D-W' | 'C-M';
  flowUnits: 'LPS' | 'GPM' | 'CMH';
  duration: number;           // hours
  hydraulicTimestep: number;  // minutes
  precision: number;
}

export type DrawingTool =
  | 'select'
  | 'junction'
  | 'reservoir'
  | 'tank'
  | 'pipe'
  | 'pump'
  | 'valve';

export interface SelectedElement {
  type: 'junction' | 'reservoir' | 'tank' | 'pipe' | 'pump' | 'valve';
  id: string;
}

// ════════════════════════════════════════
// Aggregate types
// ════════════════════════════════════════

export interface EpanetNetwork {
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

export interface SimResults {
  nodeResults: NodeResult[];
  linkResults: LinkResult[];
  converged: boolean;
  iterations: number;
  warnings: string[];
}

// ════════════════════════════════════════
// Default demand patterns (24h multipliers)
// ════════════════════════════════════════

export const DEMAND_PATTERNS: Record<string, number[]> = {
  Residencial: [
    0.5, 0.4, 0.3, 0.3, 0.4, 0.7,
    1.2, 1.5, 1.3, 1.0, 0.9, 0.8,
    0.9, 0.8, 0.7, 0.8, 1.0, 1.3,
    1.5, 1.4, 1.2, 1.0, 0.8, 0.6,
  ],
  Comercial: [
    0.2, 0.2, 0.2, 0.2, 0.3, 0.5,
    0.8, 1.2, 1.5, 1.5, 1.4, 1.3,
    1.0, 1.3, 1.4, 1.5, 1.3, 1.0,
    0.5, 0.3, 0.2, 0.2, 0.2, 0.2,
  ],
  Industrial: [
    0.6, 0.6, 0.6, 0.6, 0.6, 0.8,
    1.0, 1.2, 1.2, 1.2, 1.2, 1.2,
    1.0, 1.2, 1.2, 1.2, 1.2, 1.0,
    0.8, 0.6, 0.6, 0.6, 0.6, 0.6,
  ],
};

// ════════════════════════════════════════
// Example network data
// ════════════════════════════════════════

export const EXAMPLE_NETWORK: Omit<EpanetNetwork, 'config'> = {
  junctions: [
    { id: 'J1', elevation: 850, demand: 1.5, pattern: 'Residencial' },
    { id: 'J2', elevation: 845, demand: 2.0, pattern: 'Residencial' },
    { id: 'J3', elevation: 840, demand: 1.8, pattern: 'Residencial' },
    { id: 'J4', elevation: 835, demand: 2.5, pattern: 'Comercial' },
    { id: 'J5', elevation: 830, demand: 3.0, pattern: 'Comercial' },
    { id: 'J6', elevation: 825, demand: 1.2, pattern: 'Residencial' },
    { id: 'J7', elevation: 820, demand: 0.8, pattern: 'Residencial' },
    { id: 'J8', elevation: 815, demand: 1.0, pattern: 'Residencial' },
    { id: 'J9', elevation: 810, demand: 2.2, pattern: 'Industrial' },
    { id: 'J10', elevation: 805, demand: 0.5, pattern: 'Residencial' },
  ],
  reservoirs: [
    { id: 'R1', head: 900 },
  ],
  tanks: [
    { id: 'T1', elevation: 870, initLevel: 4, minLevel: 0, maxLevel: 8, diameter: 15 },
  ],
  pipes: [
    { id: 'P1',  node1: 'R1', node2: 'J1',  length: 500, diameter: 300, roughness: 130, material: 'PVC',            status: 'OPEN' },
    { id: 'P2',  node1: 'J1', node2: 'J2',  length: 300, diameter: 250, roughness: 130, material: 'PVC',            status: 'OPEN' },
    { id: 'P3',  node1: 'J2', node2: 'J3',  length: 250, diameter: 200, roughness: 130, material: 'PVC',            status: 'OPEN' },
    { id: 'P4',  node1: 'J3', node2: 'J4',  length: 400, diameter: 200, roughness: 130, material: 'PVC',            status: 'OPEN' },
    { id: 'P5',  node1: 'J4', node2: 'J5',  length: 350, diameter: 150, roughness: 130, material: 'PVC',            status: 'OPEN' },
    { id: 'P6',  node1: 'J1', node2: 'J6',  length: 200, diameter: 200, roughness: 130, material: 'PEAD',           status: 'OPEN' },
    { id: 'P7',  node1: 'J6', node2: 'J7',  length: 150, diameter: 150, roughness: 130, material: 'PVC',            status: 'OPEN' },
    { id: 'P8',  node1: 'J7', node2: 'J8',  length: 180, diameter: 150, roughness: 130, material: 'PVC',            status: 'OPEN' },
    { id: 'P9',  node1: 'J5', node2: 'J9',  length: 300, diameter: 150, roughness: 120, material: 'Ferro Fundido',  status: 'OPEN' },
    { id: 'P10', node1: 'J9', node2: 'J10', length: 200, diameter: 100, roughness: 130, material: 'PVC',            status: 'OPEN' },
    { id: 'P11', node1: 'J3', node2: 'J7',  length: 280, diameter: 150, roughness: 130, material: 'PVC',            status: 'OPEN' },
    { id: 'P12', node1: 'J1', node2: 'T1',  length: 100, diameter: 200, roughness: 130, material: 'PVC',            status: 'OPEN' },
  ],
  pumps: [
    { id: 'B1', node1: 'T1', node2: 'J6', power: 15 },
  ],
  valves: [],
  coords: [
    { id: 'R1',  x: 0,    y: 400 },
    { id: 'T1',  x: 150,  y: 500 },
    { id: 'J1',  x: 150,  y: 350 },
    { id: 'J2',  x: 350,  y: 350 },
    { id: 'J3',  x: 550,  y: 350 },
    { id: 'J4',  x: 700,  y: 450 },
    { id: 'J5',  x: 850,  y: 350 },
    { id: 'J6',  x: 150,  y: 100 },
    { id: 'J7',  x: 400,  y: 100 },
    { id: 'J8',  x: 600,  y: 50  },
    { id: 'J9',  x: 850,  y: 150 },
    { id: 'J10', x: 1000, y: 100 },
  ],
  vertices: [],
  patterns: [],
  curves: [],
};
