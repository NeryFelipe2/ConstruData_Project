/**
 * EPANET Desktop Module — Central State Management Hook
 *
 * Manages all network elements, simulation state, UI state, and provides
 * actions for CRUD operations, INP import/export, and hydraulic simulation
 * (with epanet-js WASM primary and Hazen-Williams fallback).
 */

import { useState, useCallback } from 'react';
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
  NodeResult,
  LinkResult,
  SimConfig,
  DrawingTool,
  SelectedElement,
} from './epanetTypes';
import { EXAMPLE_NETWORK } from './epanetTypes';
import { parseINP } from './inpParser';
import { generateINP } from './inpGenerator';

export function useEpanetState() {
  // ════════════════════════════════════════
  // Network elements state
  // ════════════════════════════════════════

  const [junctions, setJunctions] = useState<Junction[]>([]);
  const [reservoirs, setReservoirs] = useState<Reservoir[]>([]);
  const [tanks, setTanks] = useState<Tank[]>([]);
  const [pipes, setPipes] = useState<Pipe[]>([]);
  const [pumps, setPumps] = useState<Pump[]>([]);
  const [valves, setValves] = useState<Valve[]>([]);
  const [coords, setCoords] = useState<Coord[]>([]);
  const [vertices, setVertices] = useState<Vertex[]>([]);
  const [patterns, setPatterns] = useState<InpPattern[]>([]);
  const [curves, setCurves] = useState<InpCurve[]>([]);

  // ════════════════════════════════════════
  // Simulation state
  // ════════════════════════════════════════

  const [config, setConfig] = useState<SimConfig>({
    headlossFormula: 'H-W',
    flowUnits: 'LPS',
    duration: 0,
    hydraulicTimestep: 60,
    precision: 0.001,
  });
  const [nodeResults, setNodeResults] = useState<NodeResult[]>([]);
  const [linkResults, setLinkResults] = useState<LinkResult[]>([]);
  const [simStatus, setSimStatus] = useState<'idle' | 'running' | 'converged' | 'error'>('idle');
  const [simMessage, setSimMessage] = useState('');
  const [progress, setProgress] = useState(0);

  // ════════════════════════════════════════
  // UI state
  // ════════════════════════════════════════

  const [activeTool, setActiveTool] = useState<DrawingTool>('select');
  const [selectedElement, setSelectedElement] = useState<SelectedElement | null>(null);
  const [showLabels, setShowLabels] = useState(true);
  const [showResults, setShowResults] = useState(false);

  // For pipe/pump/valve drawing (two-click: node1 then node2)
  const [pipeStartNode, setPipeStartNode] = useState<string | null>(null);

  // ════════════════════════════════════════
  // Actions — Load / Import / Export
  // ════════════════════════════════════════

  const loadExample = useCallback(() => {
    const ex = EXAMPLE_NETWORK;
    setJunctions(ex.junctions);
    setReservoirs(ex.reservoirs);
    setTanks(ex.tanks);
    setPipes(ex.pipes);
    setPumps(ex.pumps);
    setValves(ex.valves);
    setCoords(ex.coords);
    setVertices(ex.vertices);
    setPatterns(ex.patterns ?? []);
    setCurves(ex.curves ?? []);
    // Clear previous results
    setNodeResults([]);
    setLinkResults([]);
    setSimStatus('idle');
    setSimMessage('');
    setProgress(0);
    setSelectedElement(null);
  }, []);

  const importINP = useCallback((content: string) => {
    const parsed = parseINP(content);
    setJunctions(parsed.junctions);
    setReservoirs(parsed.reservoirs);
    setTanks(parsed.tanks);
    setPipes(parsed.pipes);
    setPumps(parsed.pumps);
    setValves(parsed.valves);
    setCoords(parsed.coords);
    setVertices(parsed.vertices);
    setPatterns(parsed.patterns ?? []);
    setCurves(parsed.curves ?? []);
    // Merge parsed options into config
    setConfig(prev => ({
      ...prev,
      ...(parsed.options.headlossFormula && { headlossFormula: parsed.options.headlossFormula }),
      ...(parsed.options.flowUnits && { flowUnits: parsed.options.flowUnits }),
      ...(parsed.options.duration !== undefined && { duration: parsed.options.duration }),
      ...(parsed.options.hydraulicTimestep !== undefined && { hydraulicTimestep: parsed.options.hydraulicTimestep }),
      ...(parsed.options.precision !== undefined && { precision: parsed.options.precision }),
    }));
    // Clear previous results
    setNodeResults([]);
    setLinkResults([]);
    setSimStatus('idle');
    setSimMessage('');
    setProgress(0);
    setSelectedElement(null);
  }, []);

  const exportINP = useCallback((): string => {
    return generateINP({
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
    });
  }, [junctions, reservoirs, tanks, pipes, pumps, valves, coords, vertices, patterns, curves, config]);

  // ════════════════════════════════════════
  // Actions — Simulation
  // ════════════════════════════════════════

  /**
   * Simplified Hazen-Williams fallback when epanet-js WASM is not available.
   * Calculates pressures from the first reservoir/tank head minus cumulative
   * head loss along the pipe path.
   */
  const runHWFallback = useCallback(() => {
    const refHead =
      reservoirs.length > 0
        ? reservoirs[0].head
        : tanks.length > 0
          ? tanks[0].elevation + tanks[0].initLevel
          : 100;

    const nr: NodeResult[] = [];
    let cumulativeHf = 0;

    // Junctions
    for (const j of junctions) {
      const pressure = refHead - cumulativeHf - j.elevation;
      nr.push({
        id: j.id,
        type: 'junction',
        elevation: j.elevation,
        demand: j.demand,
        pressure: +pressure.toFixed(2),
        head: +(refHead - cumulativeHf).toFixed(2),
        status: pressure < 10 ? 'WARN' : 'OK',
      });
    }

    // Reservoirs
    for (const r of reservoirs) {
      nr.push({
        id: r.id,
        type: 'reservoir',
        elevation: r.head,
        demand: 0,
        pressure: 0,
        head: r.head,
        status: 'OK',
      });
    }

    // Tanks
    for (const t of tanks) {
      const head = t.elevation + t.initLevel;
      nr.push({
        id: t.id,
        type: 'tank',
        elevation: t.elevation,
        demand: 0,
        pressure: t.initLevel,
        head,
        status: 'OK',
      });
    }

    // Pipes — Hazen-Williams: hf = 10.643 * Q^1.852 * L / (C^1.852 * D^4.87)
    const lr: LinkResult[] = [];
    for (const p of pipes) {
      const fromJ = junctions.find(j => j.id === p.node1);
      const q = Math.max((fromJ?.demand ?? 1) || 1, 0.001) / 1000; // m3/s
      const D = p.diameter / 1000; // m
      const A = Math.PI * D * D / 4;
      const v = A > 0 ? Math.abs(q / A) : 0;
      const C = p.roughness || 130;
      const hf =
        (10.643 * Math.pow(Math.abs(q), 1.852) * p.length) /
        (Math.pow(C, 1.852) * Math.pow(D || 0.1, 4.87));
      cumulativeHf += hf;

      lr.push({
        id: p.id,
        type: 'pipe',
        node1: p.node1,
        node2: p.node2,
        length: p.length,
        diameter: p.diameter,
        flow: +(q * 1000).toFixed(3),
        velocity: +v.toFixed(3),
        headloss: +hf.toFixed(4),
        status: v > 3.5 ? 'ERROR' : v < 0.5 ? 'WARN' : 'OK',
      });
    }

    // Pumps — simplified (no detailed curve calculation)
    for (const pu of pumps) {
      lr.push({
        id: pu.id,
        type: 'pump',
        node1: pu.node1,
        node2: pu.node2,
        length: 0,
        diameter: 0,
        flow: 0,
        velocity: 0,
        headloss: -(pu.power ?? 10),
        status: 'OK',
      });
    }

    // Valves — simplified
    for (const v of valves) {
      lr.push({
        id: v.id,
        type: 'valve',
        node1: v.node1,
        node2: v.node2,
        length: 0,
        diameter: v.diameter,
        flow: 0,
        velocity: 0,
        headloss: 0,
        status: 'OK',
      });
    }

    setNodeResults(nr);
    setLinkResults(lr);
    setSimStatus('converged');
    setSimMessage('Hazen-Williams simplificado (sem WASM)');
  }, [junctions, reservoirs, tanks, pipes, pumps, valves]);

  const runSimulation = useCallback(async () => {
    setSimStatus('running');
    setProgress(0);
    setSimMessage('');

    try {
      const inp = exportINP();
      setProgress(20);

      try {
        // Try real epanet-js WASM engine
        const epanet = await import('epanet-js');
        const ws = new epanet.Workspace();
        ws.writeFile('net.inp', inp);
        const proj = new epanet.Project(ws);
        proj.open('net.inp', 'rep.rpt', 'out.bin');
        setProgress(40);

        proj.solveH();
        setProgress(70);

        // Read node results
        const nCount = proj.getCount(epanet.CountType.NodeCount);
        const lCount = proj.getCount(epanet.CountType.LinkCount);

        const nr: NodeResult[] = [];
        for (let i = 1; i <= nCount; i++) {
          const id = proj.getNodeId(i);
          const nodeType = proj.getNodeType(i);
          nr.push({
            id,
            type: nodeType === 0 ? 'junction' : nodeType === 1 ? 'reservoir' : 'tank',
            elevation: proj.getNodeValue(i, epanet.NodeProperty.Elevation),
            demand: proj.getNodeValue(i, epanet.NodeProperty.Demand),
            pressure: proj.getNodeValue(i, epanet.NodeProperty.Pressure),
            head: proj.getNodeValue(i, epanet.NodeProperty.Head),
            status: 'OK',
          });
        }

        // Read link results
        const lr: LinkResult[] = [];
        for (let i = 1; i <= lCount; i++) {
          const id = proj.getLinkId(i);
          const nodes = proj.getLinkNodes(i);
          const node1Id = proj.getNodeId(nodes.node1 ?? (nodes as any)[0] ?? 1);
          const node2Id = proj.getNodeId(nodes.node2 ?? (nodes as any)[1] ?? 2);
          lr.push({
            id,
            type: 'pipe', // simplified — WASM doesn't easily distinguish link sub-types here
            node1: node1Id,
            node2: node2Id,
            length: proj.getLinkValue(i, epanet.LinkProperty.Length),
            diameter: proj.getLinkValue(i, epanet.LinkProperty.Diameter),
            flow: proj.getLinkValue(i, epanet.LinkProperty.Flow),
            velocity: proj.getLinkValue(i, epanet.LinkProperty.Velocity),
            headloss: proj.getLinkValue(i, epanet.LinkProperty.Headloss),
            status: 'OK',
          });
        }

        proj.close();
        setProgress(90);

        setNodeResults(nr);
        setLinkResults(lr);
        setSimStatus('converged');
        setSimMessage(`EPANET WASM: convergiu (${nCount} nos, ${lCount} links)`);
      } catch {
        // WASM not available or failed — use simplified fallback
        runHWFallback();
      }
    } catch (err: any) {
      setSimStatus('error');
      setSimMessage(err?.message ?? 'Erro desconhecido na simulacao');
    }

    setProgress(100);
  }, [exportINP, runHWFallback]);

  // ════════════════════════════════════════
  // Actions — Clear
  // ════════════════════════════════════════

  const clearAll = useCallback(() => {
    setJunctions([]);
    setReservoirs([]);
    setTanks([]);
    setPipes([]);
    setPumps([]);
    setValves([]);
    setCoords([]);
    setVertices([]);
    setPatterns([]);
    setCurves([]);
    setNodeResults([]);
    setLinkResults([]);
    setSimStatus('idle');
    setSimMessage('');
    setProgress(0);
    setSelectedElement(null);
    setPipeStartNode(null);
  }, []);

  // ════════════════════════════════════════
  // Actions — Element CRUD
  // ════════════════════════════════════════

  const addJunction = useCallback((x: number, y: number) => {
    const id = `J${junctions.length + 1}`;
    setJunctions(prev => [...prev, { id, elevation: 100, demand: 0.01 }]);
    setCoords(prev => [...prev, { id, x, y }]);
    return id;
  }, [junctions.length]);

  const addReservoir = useCallback((x: number, y: number) => {
    const id = `R${reservoirs.length + 1}`;
    setReservoirs(prev => [...prev, { id, head: 120 }]);
    setCoords(prev => [...prev, { id, x, y }]);
    return id;
  }, [reservoirs.length]);

  const addTank = useCallback((x: number, y: number) => {
    const id = `T${tanks.length + 1}`;
    setTanks(prev => [
      ...prev,
      { id, elevation: 100, initLevel: 3, minLevel: 0, maxLevel: 6, diameter: 10 },
    ]);
    setCoords(prev => [...prev, { id, x, y }]);
    return id;
  }, [tanks.length]);

  const addPipe = useCallback(
    (node1: string, node2: string) => {
      const c1 = coords.find(c => c.id === node1);
      const c2 = coords.find(c => c.id === node2);
      const length =
        c1 && c2
          ? Math.sqrt((c2.x - c1.x) ** 2 + (c2.y - c1.y) ** 2)
          : 100;
      const id = `P${pipes.length + 1}`;
      setPipes(prev => [
        ...prev,
        {
          id,
          node1,
          node2,
          length: Math.round(length),
          diameter: 200,
          roughness: 130,
        },
      ]);
      return id;
    },
    [pipes.length, coords],
  );

  const addPump = useCallback(
    (node1: string, node2: string) => {
      const id = `PU${pumps.length + 1}`;
      setPumps(prev => [...prev, { id, node1, node2, power: 10 }]);
      return id;
    },
    [pumps.length],
  );

  const addValve = useCallback(
    (node1: string, node2: string) => {
      const id = `V${valves.length + 1}`;
      setValves(prev => [
        ...prev,
        { id, node1, node2, diameter: 200, type: 'PRV' as const, setting: 50 },
      ]);
      return id;
    },
    [valves.length],
  );

  const updateElement = useCallback(
    (type: string, id: string, field: string, value: any) => {
      const updater = (prev: any[]) =>
        prev.map(el => (el.id === id ? { ...el, [field]: value } : el));
      switch (type) {
        case 'junction':
          setJunctions(updater);
          break;
        case 'reservoir':
          setReservoirs(updater);
          break;
        case 'tank':
          setTanks(updater);
          break;
        case 'pipe':
          setPipes(updater);
          break;
        case 'pump':
          setPumps(updater);
          break;
        case 'valve':
          setValves(updater);
          break;
      }
    },
    [],
  );

  const deleteElement = useCallback(
    (type: string, id: string) => {
      const remover = (prev: any[]) => prev.filter(el => el.id !== id);
      switch (type) {
        case 'junction':
          setJunctions(remover);
          // Also remove any pipes/pumps/valves connected to this node
          setPipes(prev => prev.filter(p => p.node1 !== id && p.node2 !== id));
          setPumps(prev => prev.filter(p => p.node1 !== id && p.node2 !== id));
          setValves(prev => prev.filter(v => v.node1 !== id && v.node2 !== id));
          break;
        case 'reservoir':
          setReservoirs(remover);
          setPipes(prev => prev.filter(p => p.node1 !== id && p.node2 !== id));
          setPumps(prev => prev.filter(p => p.node1 !== id && p.node2 !== id));
          setValves(prev => prev.filter(v => v.node1 !== id && v.node2 !== id));
          break;
        case 'tank':
          setTanks(remover);
          setPipes(prev => prev.filter(p => p.node1 !== id && p.node2 !== id));
          setPumps(prev => prev.filter(p => p.node1 !== id && p.node2 !== id));
          setValves(prev => prev.filter(v => v.node1 !== id && v.node2 !== id));
          break;
        case 'pipe':
          setPipes(remover);
          break;
        case 'pump':
          setPumps(remover);
          break;
        case 'valve':
          setValves(remover);
          break;
      }
      // Remove coordinate entry for nodes
      setCoords(prev => prev.filter(c => c.id !== id));
      // Remove vertices for links
      setVertices(prev => prev.filter(v => v.linkId !== id));
      // Deselect if the deleted element was selected
      setSelectedElement(prev => (prev?.id === id ? null : prev));
    },
    [],
  );

  const moveNode = useCallback((id: string, x: number, y: number) => {
    setCoords(prev => prev.map(c => (c.id === id ? { ...c, x, y } : c)));
  }, []);

  // ════════════════════════════════════════
  // Computed values
  // ════════════════════════════════════════

  const allNodeIds = [
    ...junctions.map(j => j.id),
    ...reservoirs.map(r => r.id),
    ...tanks.map(t => t.id),
  ];

  const totalLength = pipes.reduce((sum, p) => sum + (p.length ?? 0), 0);

  const hasResults = nodeResults.length > 0;

  // ════════════════════════════════════════
  // Return
  // ════════════════════════════════════════

  return {
    // State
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
    setConfig,
    nodeResults,
    linkResults,
    simStatus,
    simMessage,
    progress,
    activeTool,
    setActiveTool,
    selectedElement,
    setSelectedElement,
    showLabels,
    setShowLabels,
    showResults,
    setShowResults,
    pipeStartNode,
    setPipeStartNode,

    // Actions
    loadExample,
    importINP,
    exportINP,
    runSimulation,
    clearAll,
    addJunction,
    addReservoir,
    addTank,
    addPipe,
    addPump,
    addValve,
    updateElement,
    deleteElement,
    moveNode,

    // Computed
    allNodeIds,
    totalLength,
    hasResults,
  };
}
