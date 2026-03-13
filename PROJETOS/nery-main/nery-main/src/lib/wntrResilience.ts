// ============================================================================
// WNTR — Water Network Tool for Resilience
// Network resilience metrics, failure analysis, pressure-dependent demand
// References: EPA WNTR, Todini resilience index, hydraulic reliability
// ============================================================================

import type { EPANETNetwork, EPANETNode, EPANETPipe, SimulationResult } from './epanetSimulation';

// ── Types ────────────────────────────────────────────────────────────────────

export interface ResilienceMetrics {
  todiniIndex: number;           // Todini Resilience Index (0-1)
  networkResilience: number;     // Modified resilience index
  systemReliability: number;     // Hydraulic reliability (0-1)
  averageNodePressure: number;   // m.c.a.
  minServicePressure: number;    // m.c.a.
  nodesAboveMinPressure: number; // count
  nodesBelowMinPressure: number; // count
  totalDemandServed: number;     // L/s
  totalDemandRequired: number;   // L/s
  demandSatisfactionRatio: number; // (0-1)
  redundancyIndex: number;       // network connectivity
  averagePipeDiameter: number;   // mm
  totalPipeLength: number;       // m
  networkDensity: number;        // pipes/node
}

export interface FailureScenario {
  id: string;
  type: 'pipe_break' | 'pump_failure' | 'contamination' | 'demand_surge';
  affectedElement: string;       // pipe or node ID
  description: string;
  severity: 'baixa' | 'media' | 'alta' | 'critica';
  impactedNodes: string[];
  pressureDrop: number;          // m.c.a.
  demandDeficit: number;         // L/s
  resilienceAfter: number;       // Todini index after failure
  recommendations: string[];
}

export interface PressureDependentDemand {
  nodeId: string;
  requiredPressure: number;      // m.c.a. (pressão mínima de serviço)
  availablePressure: number;     // m.c.a. 
  actualDemand: number;          // L/s
  requestedDemand: number;       // L/s
  satisfactionRatio: number;     // 0-1
  status: 'normal' | 'parcial' | 'deficiente' | 'sem_servico';
}

// ── Todini Resilience Index ─────────────────────────────────────────────────

const MIN_SERVICE_PRESSURE = 10; // m.c.a. (ABNT NBR 12218)

export function calcularIndiceTodini(
  nodes: EPANETNode[],
  pipes: EPANETPipe[],
  minPressure: number = MIN_SERVICE_PRESSURE
): number {
  const junctions = nodes.filter(n => n.type === 'junction');
  const reservoirs = nodes.filter(n => n.type === 'reservoir' || n.type === 'tank');

  if (junctions.length === 0 || reservoirs.length === 0) return 0;

  // Power available from sources
  const gamma = 9810; // N/m³
  const powerIn = reservoirs.reduce((sum, r) => {
    // Find pipes connected to reservoir
    const connPipes = pipes.filter(p => p.nodeFrom === r.id || p.nodeTo === r.id);
    const totalFlow = connPipes.reduce((s, p) => s + Math.abs(p.flow ?? 0) / 1000, 0); // m³/s
    return sum + gamma * totalFlow * (r.headCalc ?? r.head ?? r.elevation);
  }, 0);

  // Power required at demand nodes (minimum pressure)
  const powerRequired = junctions.reduce((sum, n) => {
    const q = (n.demand ?? 0) / 1000; // m³/s
    return sum + gamma * q * (n.elevation + minPressure);
  }, 0);

  // Power dissipated in friction
  const powerDissipated = pipes.reduce((sum, p) => {
    const q = Math.abs(p.flow ?? 0) / 1000; // m³/s
    return sum + gamma * q * Math.abs(p.headLoss ?? 0);
  }, 0);

  // Todini: Ir = 1 - (Pdissipated / (Pin - Prequired))
  const denominator = powerIn - powerRequired;
  if (denominator <= 0) return 0;

  const Ir = 1 - powerDissipated / denominator;
  return Math.max(0, Math.min(1, Ir));
}

// ── Pressure-Dependent Demand (PDD) ─────────────────────────────────────────

export function calcularDemandaDependentePressao(
  nodes: EPANETNode[],
  minPressure: number = MIN_SERVICE_PRESSURE,
  fullPressure: number = 20 // m.c.a. for full demand
): PressureDependentDemand[] {
  const junctions = nodes.filter(n => n.type === 'junction');

  return junctions.map(n => {
    const pAvail = n.pressure ?? 0;
    const qReq = n.demand ?? 0;

    let ratio: number;
    let status: PressureDependentDemand['status'];

    if (pAvail >= fullPressure) {
      ratio = 1.0;
      status = 'normal';
    } else if (pAvail >= minPressure) {
      // Wagner equation: Q/Qfull = ((P - Pmin) / (Pfull - Pmin))^0.5
      ratio = Math.sqrt((pAvail - minPressure) / (fullPressure - minPressure));
      status = 'parcial';
    } else if (pAvail > 0) {
      ratio = 0.1 * (pAvail / minPressure);
      status = 'deficiente';
    } else {
      ratio = 0;
      status = 'sem_servico';
    }

    return {
      nodeId: n.id,
      requiredPressure: minPressure,
      availablePressure: Math.round(pAvail * 10) / 10,
      actualDemand: Math.round(qReq * ratio * 1000) / 1000,
      requestedDemand: qReq,
      satisfactionRatio: Math.round(ratio * 1000) / 1000,
      status,
    };
  });
}

// ── Failure Scenario Analysis ───────────────────────────────────────────────

export function analisarFalha(
  network: EPANETNetwork,
  result: SimulationResult,
  failedElementId: string,
  failureType: 'pipe_break' | 'pump_failure'
): FailureScenario {
  const isPipe = network.pipes.find(p => p.id === failedElementId);
  const impactedNodes: string[] = [];
  let pressureDrop = 0;
  let demandDeficit = 0;

  if (isPipe && failureType === 'pipe_break') {
    // Remove pipe and estimate impact
    const connectedNodes = [isPipe.nodeFrom, isPipe.nodeTo];
    const allNodes = result.nodes.filter(n => n.type === 'junction');

    // Find nodes connected to the broken pipe
    connectedNodes.forEach(nodeId => {
      const node = result.nodes.find(n => n.id === nodeId);
      if (node && node.type === 'junction') {
        impactedNodes.push(nodeId);
        pressureDrop = Math.max(pressureDrop, node.pressure ?? 0);
        demandDeficit += node.demand ?? 0;
      }
    });

    // Check for isolated nodes (simplified)
    const remainingPipes = network.pipes.filter(p => p.id !== failedElementId);
    allNodes.forEach(n => {
      const hasConnection = remainingPipes.some(p => p.nodeFrom === n.id || p.nodeTo === n.id);
      if (!hasConnection && !impactedNodes.includes(n.id)) {
        impactedNodes.push(n.id);
        demandDeficit += n.demand ?? 0;
      }
    });
  }

  const severity = demandDeficit > result.summary.totalDemand * 0.5
    ? 'critica'
    : demandDeficit > result.summary.totalDemand * 0.2
      ? 'alta'
      : demandDeficit > result.summary.totalDemand * 0.05
        ? 'media'
        : 'baixa';

  const recommendations: string[] = [];
  if (severity === 'critica' || severity === 'alta') {
    recommendations.push('Instalar interligação redundante para garantir abastecimento alternativo.');
    recommendations.push('Manter estoque de tubulações e conexões para reparo emergencial.');
  }
  if (isPipe && (isPipe.diameter ?? 0) > 300) {
    recommendations.push('Adutora principal — incluir no plano de manutenção preventiva.');
  }
  recommendations.push(`Prioridade de reparo: ${severity.toUpperCase()} — ${impactedNodes.length} nós afetados.`);

  // Estimate resilience after failure
  const resilienceAfter = Math.max(0,
    (result.summary.totalDemand - demandDeficit) / result.summary.totalDemand
  );

  return {
    id: `F_${failedElementId}`,
    type: failureType,
    affectedElement: failedElementId,
    description: `Ruptura de ${isPipe ? `tubulação ${isPipe.id} (DN${isPipe.diameter}mm, ${isPipe.length}m)` : failedElementId}`,
    severity,
    impactedNodes,
    pressureDrop: Math.round(pressureDrop * 10) / 10,
    demandDeficit: Math.round(demandDeficit * 100) / 100,
    resilienceAfter: Math.round(resilienceAfter * 1000) / 1000,
    recommendations,
  };
}

// ── Full Resilience Analysis ────────────────────────────────────────────────

export function analisarResiliencia(
  network: EPANETNetwork,
  result: SimulationResult
): ResilienceMetrics {
  const junctions = result.nodes.filter(n => n.type === 'junction');
  const pressures = junctions.map(n => n.pressure ?? 0);

  const todiniIndex = calcularIndiceTodini(result.nodes, result.pipes);

  const nodesAbove = junctions.filter(n => (n.pressure ?? 0) >= MIN_SERVICE_PRESSURE).length;
  const nodesBelow = junctions.length - nodesAbove;

  const totalDemandRequired = junctions.reduce((s, n) => s + (n.demand ?? 0), 0);
  const pdd = calcularDemandaDependentePressao(result.nodes);
  const totalDemandServed = pdd.reduce((s, d) => s + d.actualDemand, 0);

  const avgPressure = pressures.length > 0
    ? pressures.reduce((a, b) => a + b, 0) / pressures.length
    : 0;

  // Redundancy: average number of pipes per node
  const pipeConnections = new Map<string, number>();
  network.pipes.forEach(p => {
    pipeConnections.set(p.nodeFrom, (pipeConnections.get(p.nodeFrom) ?? 0) + 1);
    pipeConnections.set(p.nodeTo, (pipeConnections.get(p.nodeTo) ?? 0) + 1);
  });
  const connectivities = Array.from(pipeConnections.values());
  const redundancyIndex = connectivities.length > 0
    ? connectivities.reduce((a, b) => a + b, 0) / connectivities.length
    : 0;

  const avgDiameter = network.pipes.length > 0
    ? network.pipes.reduce((s, p) => s + p.diameter, 0) / network.pipes.length
    : 0;

  const totalLength = network.pipes.reduce((s, p) => s + p.length, 0);

  return {
    todiniIndex: Math.round(todiniIndex * 1000) / 1000,
    networkResilience: Math.round(todiniIndex * nodesAbove / Math.max(1, junctions.length) * 1000) / 1000,
    systemReliability: Math.round(nodesAbove / Math.max(1, junctions.length) * 1000) / 1000,
    averageNodePressure: Math.round(avgPressure * 10) / 10,
    minServicePressure: MIN_SERVICE_PRESSURE,
    nodesAboveMinPressure: nodesAbove,
    nodesBelowMinPressure: nodesBelow,
    totalDemandServed: Math.round(totalDemandServed * 100) / 100,
    totalDemandRequired: Math.round(totalDemandRequired * 100) / 100,
    demandSatisfactionRatio: totalDemandRequired > 0
      ? Math.round(totalDemandServed / totalDemandRequired * 1000) / 1000
      : 0,
    redundancyIndex: Math.round(redundancyIndex * 100) / 100,
    averagePipeDiameter: Math.round(avgDiameter),
    totalPipeLength: Math.round(totalLength),
    networkDensity: network.nodes.length > 0
      ? Math.round(network.pipes.length / network.nodes.length * 100) / 100
      : 0,
  };
}
