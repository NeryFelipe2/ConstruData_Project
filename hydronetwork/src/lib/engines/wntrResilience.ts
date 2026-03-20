// ============================================================================
// wntrResilience.ts — Resiliência da Rede (MODULE 15)
// Todini Index, criticidade, redundância
// ============================================================================

export interface NodeData { id: string; demand: number; head: number; minHead: number; }
export interface LinkData { id: string; flow: number; from: string; to: string; length: number; diameter: number; }
export interface ResilienceResult {
  todiniIndex: number;
  networkRedundancy: number;
  criticalNodes: string[];
  criticalLinks: string[];
  alertas: string[];
}

/** Todini Resilience Index: Ir = Σ(qi * (hi - hi_min)) / (Σ(Qi * Hi) - Σ(qi * hi_min)) */
export function calcularTodini(nodes: NodeData[], totalPumpEnergy: number): number {
  const numerator = nodes.reduce((s, n) => s + n.demand * Math.max(0, n.head - n.minHead), 0);
  const denominator = totalPumpEnergy - nodes.reduce((s, n) => s + n.demand * n.minHead, 0);
  if (denominator <= 0) return 0;
  return numerator / denominator;
}

/** Redundância: razão entre caminhos alternativos e nós */
export function calcularRedundancia(nodes: NodeData[], links: LinkData[]): number {
  if (nodes.length <= 1) return 0;
  const adj = new Map<string, string[]>();
  nodes.forEach(n => adj.set(n.id, []));
  links.forEach(l => {
    adj.get(l.from)?.push(l.to);
    adj.get(l.to)?.push(l.from);
  });
  const totalConexoes = links.length;
  const minConexoes = nodes.length - 1; // árvore mínima
  return minConexoes > 0 ? (totalConexoes - minConexoes) / minConexoes : 0;
}

/** Identificar nós críticos (remoção causa desconexão) */
export function identificarNosCriticos(nodes: NodeData[], links: LinkData[]): string[] {
  const critical: string[] = [];
  const nodeIds = nodes.map(n => n.id);

  for (const removeId of nodeIds) {
    const remaining = nodeIds.filter(id => id !== removeId);
    if (remaining.length === 0) continue;

    const adj = new Map<string, string[]>();
    remaining.forEach(id => adj.set(id, []));
    links.forEach(l => {
      if (l.from === removeId || l.to === removeId) return;
      adj.get(l.from)?.push(l.to);
      adj.get(l.to)?.push(l.from);
    });

    // BFS from first remaining node
    const visited = new Set<string>();
    const queue = [remaining[0]];
    visited.add(remaining[0]);
    while (queue.length > 0) {
      const curr = queue.shift()!;
      (adj.get(curr) ?? []).forEach(next => {
        if (!visited.has(next)) { visited.add(next); queue.push(next); }
      });
    }

    if (visited.size < remaining.length) critical.push(removeId);
  }
  return critical;
}

/** PDD — Pressure Dependent Demand (Wagner) */
export function calcularDemandaDependentePressao(pMin: number, pReq: number, pAtual: number, dBase: number): number {
  if (pAtual <= pMin) return 0;
  if (pAtual >= pReq) return dBase;
  return dBase * Math.pow((pAtual - pMin) / (pReq - pMin), 0.5);
}

export type FailureScenario = { type: 'pipe_break' | 'pump_failure'; elementId: string; };
export function simularFalha(nodes: NodeData[], links: LinkData[], scenario: FailureScenario) {
  const filtered = scenario.type === 'pipe_break' ? links.filter(l => l.id !== scenario.elementId) : links;
  return analisarResiliencia(nodes, filtered);
}

export const analisarFalha = simularFalha;
export const DEFAULT_NODES: NodeData[] = [{ id: 'N1', demand: 0.01, head: 120, minHead: 100 }, { id: 'N2', demand: 0.02, head: 115, minHead: 100 }];
export const DEFAULT_LINKS: LinkData[] = [{ id: 'L1', flow: 0.03, from: 'N1', to: 'N2', length: 200, diameter: 0.2 }];

/** Análise completa de resiliência */
export function analisarResiliencia(nodes: NodeData[], links: LinkData[], pumpEnergy: number = 0): ResilienceResult {
  const alertas: string[] = [];
  const todini = calcularTodini(nodes, pumpEnergy);
  const redundancy = calcularRedundancia(nodes, links);
  const criticalNodes = identificarNosCriticos(nodes, links);

  if (todini < 0.3) alertas.push(`Todini Index baixo: ${(todini ?? 0).toFixed(3)} (min recomendado: 0.3)`);
  if (redundancy < 0.1) alertas.push('Rede com baixa redundancia — risco de desabastecimento em falha');
  if (criticalNodes.length > 0) alertas.push(`${criticalNodes.length} nos criticos identificados`);

  return { todiniIndex: todini, networkRedundancy: redundancy, criticalNodes, criticalLinks: [], alertas };
}
