// ============================================================================
// WNTR - Water Network Tool for Resilience
// Análise de resiliência e impacto de falhas em redes de distribuição
// Referência: EPA WNTR (github.com/USEPA/WNTR)
// Métricas: ABNT NBR 12218, OMS/WHO Guidelines for Drinking-water Quality
// ============================================================================

export type FailureScenario =
  | 'pipe_break'
  | 'pump_outage'
  | 'contamination'
  | 'earthquake'
  | 'extended_drought';

export interface WNTRNode {
  id: string;
  type: 'junction' | 'tank' | 'reservoir';
  elevation: number;       // m
  baseDemand: number;      // L/s
  x?: number;
  y?: number;
  zone?: string;
  population?: number;     // pessoas atendidas
  priority?: 'critical' | 'residential' | 'commercial' | 'industrial';
}

export interface WNTRPipe {
  id: string;
  nodeFrom: string;
  nodeTo: string;
  length: number;          // m
  diameter: number;        // mm
  roughness: number;
  age?: number;            // anos (para probabilidade de falha)
  material?: string;
  breakProbability?: number; // 0-1 por ano
}

export interface WNTRNetwork {
  nodes: WNTRNode[];
  pipes: WNTRPipe[];
  tanks: { id: string; volume: number; minLevel: number; maxLevel: number }[];
  pumps: { id: string; nodeFrom: string; nodeTo: string; maxFlow: number; maxHead: number }[];
}

export interface FailureImpact {
  scenario: FailureScenario;
  affectedElementId: string;
  description: string;
  /** Percentual de demanda não atendida */
  demandShortfall: number;
  /** Número de pessoas afetadas */
  populationAffected: number;
  /** Duração estimada da falha (h) */
  estimatedDuration: number;
  /** Pressão mínima na zona afetada (m.c.a.) */
  minPressure: number;
  /** Nós sem serviço */
  unservedNodes: string[];
  severity: 'low' | 'medium' | 'high' | 'critical';
}

export interface ResilienceMetrics {
  /** Índice de resiliência global (0-1) — Todini 2000 */
  todiniIndex: number;
  /** Redundância (número de caminhos alternativos por nó) */
  redundancy: number;
  /** Conectividade da rede (algebraic connectivity) */
  connectivity: number;
  /** Fração de demanda atendida em cenários de falha */
  demandSatisfactionRatio: number;
  /** Tempo médio de reparo estimado (h) */
  avgRepairTime: number;
  /** Capacidade total dos reservatórios (m³) */
  totalStorageCapacity: number;
  /** Autonomia de abastecimento sem fonte primária (h) */
  storageAutonomy: number;
  /** Nós críticos (sem redundância) */
  criticalNodes: string[];
  /** Tubulações críticas */
  criticalPipes: string[];
  classification: 'frágil' | 'moderada' | 'resiliente' | 'altamente resiliente';
}

// ── Cálculo do Índice de Todini ──────────────────────────────────────────────
export function calcTodiniIndex(
  network: WNTRNetwork,
  pressureResults: { nodeId: string; pressure: number; demand: number }[]
): number {
  const Pmin = 15; // m.c.a. pressão mínima normativa
  let numerator = 0;
  let denominator = 0;

  pressureResults.forEach(node => {
    const wntrNode = network.nodes.find(n => n.id === node.nodeId);
    if (!wntrNode || wntrNode.type !== 'junction') return;

    const excess = (node.pressure - Pmin) * node.demand * 1e-3; // kW approx
    if (excess > 0) numerator += excess;
    denominator += node.demand * 1e-3;
  });

  // Add pump power contribution
  network.pumps.forEach(pump => {
    denominator += pump.maxFlow * pump.maxHead * 9810 * 1e-6; // kW
  });

  if (denominator <= 0) return 0;
  return Math.min(1, Math.max(0, numerator / denominator));
}

// ── Análise de impacto de falha de tubulação ─────────────────────────────────
export function analisarFalhaTubulacao(
  network: WNTRNetwork,
  pipeId: string,
  pressureResults: { nodeId: string; pressure: number; demand: number }[]
): FailureImpact {
  const pipe = network.pipes.find(p => p.id === pipeId);
  if (!pipe) throw new Error(`Tubulação ${pipeId} não encontrada`);

  // Simular perda de pressão na zona afetada (simplificado)
  const affectedNodes = pressureResults.filter(n => {
    const node = network.nodes.find(nd => nd.id === n.nodeId);
    return node && n.pressure < 5; // abaixo de 5 m.c.a.
  });

  const totalDemand = pressureResults.reduce((s, n) => s + n.demand, 0);
  const lostDemand = affectedNodes.reduce((s, n) => s + n.demand, 0);
  const totalPop = network.nodes.reduce((s, n) => s + (n.population || 50), 0);

  const ageFactor = (pipe.age || 20) / 50; // tubulações mais velhas demoram mais para reparar
  const estimatedDuration = 4 + ageFactor * 8; // 4-12h

  let severity: FailureImpact['severity'] = 'low';
  const shortfall = totalDemand > 0 ? lostDemand / totalDemand : 0;
  if (shortfall > 0.5) severity = 'critical';
  else if (shortfall > 0.3) severity = 'high';
  else if (shortfall > 0.1) severity = 'medium';

  return {
    scenario: 'pipe_break',
    affectedElementId: pipeId,
    description: `Ruptura na tubulação ${pipeId} (DN${pipe.diameter}, ${pipe.length}m)`,
    demandShortfall: shortfall * 100,
    populationAffected: Math.round(totalPop * shortfall),
    estimatedDuration,
    minPressure: Math.min(...affectedNodes.map(n => n.pressure), 0),
    unservedNodes: affectedNodes.map(n => n.nodeId),
    severity,
  };
}

// ── Análise de resiliência completa ─────────────────────────────────────────
export function calcResiliencia(
  network: WNTRNetwork,
  pressureResults: { nodeId: string; pressure: number; demand: number }[]
): ResilienceMetrics {
  const todini = calcTodiniIndex(network, pressureResults);

  // Redundância: média de caminhos alternativos por nó
  const nodeConnections: Record<string, number> = {};
  network.pipes.forEach(p => {
    nodeConnections[p.nodeFrom] = (nodeConnections[p.nodeFrom] || 0) + 1;
    nodeConnections[p.nodeTo] = (nodeConnections[p.nodeTo] || 0) + 1;
  });
  const avgConnections = Object.values(nodeConnections).reduce((s, c) => s + c, 0) /
    Math.max(Object.keys(nodeConnections).length, 1);
  const redundancy = Math.max(0, avgConnections - 1); // conexões além da mínima

  // Conectividade algébrica simplificada
  const connectivity = Math.min(1, redundancy / 3);

  // Demanda atendida
  const totalDemand = pressureResults.reduce((s, n) => s + n.demand, 0);
  const servedDemand = pressureResults
    .filter(n => n.pressure >= 10)
    .reduce((s, n) => s + n.demand, 0);
  const demandSatisfaction = totalDemand > 0 ? servedDemand / totalDemand : 0;

  // Capacidade de armazenamento
  const totalStorage = network.tanks.reduce((s, t) => s + t.volume, 0);
  const totalDemandM3h = totalDemand * 3.6; // L/s → m³/h
  const storageAutonomy = totalDemandM3h > 0 ? totalStorage / totalDemandM3h : 0;

  // Nós críticos (conexão única)
  const criticalNodes = Object.entries(nodeConnections)
    .filter(([, c]) => c <= 1)
    .map(([id]) => id);

  // Tubulações críticas (pontes no grafo)
  const criticalPipes = network.pipes
    .filter(p => (nodeConnections[p.nodeFrom] || 0) <= 1 || (nodeConnections[p.nodeTo] || 0) <= 1)
    .map(p => p.id);

  // Tempo médio de reparo
  const avgAge = network.pipes.reduce((s, p) => s + (p.age || 20), 0) / Math.max(network.pipes.length, 1);
  const avgRepairTime = 4 + (avgAge / 50) * 8;

  // Classificação
  let classification: ResilienceMetrics['classification'] = 'frágil';
  const score = (todini + demandSatisfaction + connectivity + Math.min(storageAutonomy / 24, 1)) / 4;
  if (score > 0.75) classification = 'altamente resiliente';
  else if (score > 0.55) classification = 'resiliente';
  else if (score > 0.35) classification = 'moderada';

  return {
    todiniIndex: todini,
    redundancy,
    connectivity,
    demandSatisfactionRatio: demandSatisfaction,
    avgRepairTime,
    totalStorageCapacity: totalStorage,
    storageAutonomy,
    criticalNodes,
    criticalPipes,
    classification,
  };
}

// ── Análise de vulnerabilidade sísmica ───────────────────────────────────────
export interface SeismicVulnerability {
  pipeId: string;
  material: string;
  diameter: number;
  pgaThreshold: number;  // g — aceleração de pico do solo limite
  repairRatePerKm: number; // reparos/km esperados
  failureProbability: number; // 0-1
}

export function calcSeismicVulnerability(
  pipe: WNTRPipe,
  pga: number = 0.1  // aceleração do solo em g
): SeismicVulnerability {
  const material = pipe.material || 'PVC';

  // Coeficientes de taxa de reparo por material (HAZUS simplificado)
  const repairCoeffs: Record<string, { c1: number; c2: number }> = {
    'Ferro Fundido': { c1: 0.00187, c2: 1.0 },
    'PVC':           { c1: 0.00006, c2: 1.0 },
    'PEAD':          { c1: 0.00006, c2: 0.5 },
    'Aço':           { c1: 0.00020, c2: 0.3 },
    'Concreto':      { c1: 0.00030, c2: 0.8 },
    'Fibrocimento':  { c1: 0.00187, c2: 1.2 },
  };

  const coeff = repairCoeffs[material] || repairCoeffs['PVC'];
  const repairRate = coeff.c1 * Math.pow(pga * 100, coeff.c2); // reparos/km

  const pgaThreshold = material === 'PEAD' ? 0.5 : material === 'PVC' ? 0.4 : 0.2;
  const failureProb = Math.min(1, repairRate * (pipe.length / 1000));

  return {
    pipeId: pipe.id,
    material,
    diameter: pipe.diameter,
    pgaThreshold,
    repairRatePerKm: repairRate,
    failureProbability: failureProb,
  };
}

// ── Rede de demonstração ─────────────────────────────────────────────────────
export const DEMO_WNTR_NETWORK: WNTRNetwork = {
  nodes: [
    { id: 'N-1', type: 'reservoir', elevation: 100, baseDemand: 0, population: 0 },
    { id: 'N-2', type: 'junction', elevation: 60, baseDemand: 5.2, population: 1500, priority: 'residential' },
    { id: 'N-3', type: 'junction', elevation: 55, baseDemand: 8.1, population: 2200, priority: 'residential' },
    { id: 'N-4', type: 'junction', elevation: 50, baseDemand: 3.5, population: 800, priority: 'commercial' },
    { id: 'N-5', type: 'junction', elevation: 45, baseDemand: 12.0, population: 3000, priority: 'critical' },
    { id: 'N-6', type: 'tank', elevation: 70, baseDemand: 0, population: 0 },
  ],
  pipes: [
    { id: 'P-1', nodeFrom: 'N-1', nodeTo: 'N-2', length: 800, diameter: 300, roughness: 130, age: 25, material: 'Ferro Fundido' },
    { id: 'P-2', nodeFrom: 'N-2', nodeTo: 'N-3', length: 500, diameter: 200, roughness: 130, age: 18, material: 'PVC' },
    { id: 'P-3', nodeFrom: 'N-3', nodeTo: 'N-4', length: 400, diameter: 150, roughness: 130, age: 12, material: 'PVC' },
    { id: 'P-4', nodeFrom: 'N-4', nodeTo: 'N-5', length: 600, diameter: 250, roughness: 130, age: 30, material: 'Ferro Fundido' },
    { id: 'P-5', nodeFrom: 'N-2', nodeTo: 'N-5', length: 700, diameter: 200, roughness: 130, age: 8,  material: 'PEAD' },
    { id: 'P-6', nodeFrom: 'N-1', nodeTo: 'N-6', length: 200, diameter: 100, roughness: 130, age: 5,  material: 'PVC' },
  ],
  tanks: [
    { id: 'N-6', volume: 500, minLevel: 2, maxLevel: 8 },
  ],
  pumps: [
    { id: 'BBA-1', nodeFrom: 'N-1', nodeTo: 'N-2', maxFlow: 30, maxHead: 50 },
  ],
};

export const DEMO_PRESSURE_RESULTS = DEMO_WNTR_NETWORK.nodes
  .filter(n => n.type === 'junction')
  .map(n => ({
    nodeId: n.id,
    pressure: 25 + Math.random() * 20,
    demand: n.baseDemand,
  }));
