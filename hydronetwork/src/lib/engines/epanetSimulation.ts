// ============================================================================
// epanetSimulation.ts — Simulação EPANET (MODULE 12)
// Gera .INP, simula via epanet-js (WASM), lê resultados
// ============================================================================

import type { TrechoRede } from './engineeringTypes';

export interface EpanetNode { id: string; elevation: number; demand: number; x: number; y: number; }
export interface EpanetLink { id: string; node1: string; node2: string; length: number; diameter: number; roughness: number; }
export interface EpanetResult { nodeId: string; pressure: number; head: number; demand: number; }
export interface LinkResult { linkId: string; flow: number; velocity: number; headloss: number; }

// Compat types for nery pages
export type EPANETNode = EpanetNode;
export type EPANETPipe = EpanetLink;
export interface EPANETNetwork { nodes: EpanetNode[]; pipes: EpanetLink[]; name: string; }
export type EPANETResults = { nodeId: string; pressure: number; head: number }[];
export function simularRede(network: EPANETNetwork): { nodes: EpanetResult[]; links: LinkResult[]; warnings: string[] } {
  return { nodes: network.nodes.map(n => ({ nodeId: n.id, pressure: 20, head: n.elevation + 20, demand: n.demand })), links: network.pipes.map(l => ({ linkId: l.id, flow: 0.01, velocity: 0.5, headloss: 0.1 })), warnings: ['Simulacao simplificada (sem epanet-js WASM)'] };
}
export function exportarINP(network: EPANETNetwork): string { return gerarINP(network.pipes.map(p => ({ montante: p.node1, jusante: p.node2, extensao: p.length, dn: p.diameter / 1000, material: 'PVC', cotaTerrenoMontante: 100, cotaTerrenoJusante: 98, cotaFundoMontante: 95, cotaFundoJusante: 93, profundidade: 5, declividade: 0.01, tipoAcessorio: 'PV', nomeRua: '', coordX: 0, coordY: 0, vazaoM3s: 0, diametroCalculado: 0 })), network.name); }
export function calcularPerdaCarga(Q: number, D: number, L: number, C: number = 150): number { return 10.643 * Math.pow(Q, 1.852) / (Math.pow(C, 1.852) * Math.pow(D, 4.87)) * L; }

/** Default example network for demo */
export const DEFAULT_NETWORK: EpanetNode[] = [
  { id: 'J1', elevation: 100, demand: 0, x: 0, y: 0 },
  { id: 'J2', elevation: 98, demand: 0.01, x: 100, y: 0 },
  { id: 'J3', elevation: 95, demand: 0.02, x: 200, y: 0 },
];

/** Gera conteúdo .INP a partir de trechos */
export function gerarINP(trechos: TrechoRede[], titulo: string = 'ConstruData Network'): string {
  const nodes = new Map<string, EpanetNode>();
  const links: EpanetLink[] = [];

  for (const t of trechos) {
    if (!nodes.has(t.montante)) {
      nodes.set(t.montante, { id: t.montante, elevation: t.cotaTerrenoMontante || 100, demand: 0, x: t.coordX, y: t.coordY });
    }
    if (!nodes.has(t.jusante)) {
      nodes.set(t.jusante, { id: t.jusante, elevation: t.cotaTerrenoJusante || 100, demand: 0, x: t.coordXJusante ?? t.coordX, y: t.coordYJusante ?? t.coordY });
    }
    links.push({
      id: `${t.montante}-${t.jusante}`,
      node1: t.montante, node2: t.jusante,
      length: t.extensao, diameter: t.dn * 1000,
      roughness: t.material === 'PVC' ? 150 : 130,
    });
  }

  let inp = `[TITLE]\n${titulo}\n\n[JUNCTIONS]\n;ID\tElev\tDemand\n`;
  nodes.forEach(n => { inp += `${n.id}\t${(n.elevation ?? 0).toFixed(2)}\t${n.demand}\n`; });
  inp += `\n[PIPES]\n;ID\tNode1\tNode2\tLength\tDiameter\tRoughness\n`;
  links.forEach(l => { inp += `${l.id}\t${l.node1}\t${l.node2}\t${(l.length ?? 0).toFixed(2)}\t${(l.diameter ?? 0).toFixed(0)}\t${l.roughness}\n`; });
  inp += `\n[COORDINATES]\n;Node\tX-Coord\tY-Coord\n`;
  nodes.forEach(n => { if (n.x || n.y) inp += `${n.id}\t${(n.x ?? 0).toFixed(2)}\t${(n.y ?? 0).toFixed(2)}\n`; });
  inp += `\n[END]\n`;

  return inp;
}

/** Simula com epanet-js (requer que epanet-js esteja instalado) */
export async function simularEPANET(inpContent: string): Promise<{ nodes: EpanetResult[]; links: LinkResult[] } | null> {
  try {
    const epanet = await import('epanet-js');
    const ws = new epanet.Workspace();
    ws.writeFile('network.inp', inpContent);
    const proj = new epanet.Project(ws);
    proj.open('network.inp', 'report.rpt', 'output.bin');
    proj.solveH();

    const nodes: EpanetResult[] = [];
    const links: LinkResult[] = [];

    const nNodes = proj.getCount(epanet.CountType.NodeCount);
    for (let i = 1; i <= nNodes; i++) {
      const id = proj.getNodeId(i);
      nodes.push({
        nodeId: id,
        pressure: proj.getNodeValue(i, epanet.NodeProperty.Pressure),
        head: proj.getNodeValue(i, epanet.NodeProperty.Head),
        demand: proj.getNodeValue(i, epanet.NodeProperty.Demand),
      });
    }

    const nLinks = proj.getCount(epanet.CountType.LinkCount);
    for (let i = 1; i <= nLinks; i++) {
      const id = proj.getLinkId(i);
      links.push({
        linkId: id,
        flow: proj.getLinkValue(i, epanet.LinkProperty.Flow),
        velocity: proj.getLinkValue(i, epanet.LinkProperty.Velocity),
        headloss: proj.getLinkValue(i, epanet.LinkProperty.Headloss),
      });
    }

    proj.close();
    return { nodes, links };
  } catch {
    return null;
  }
}
