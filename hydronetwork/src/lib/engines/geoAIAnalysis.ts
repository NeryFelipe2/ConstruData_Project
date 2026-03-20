// ============================================================================
// geoAIAnalysis.ts — Análise Geoespacial (MODULE 17)
// Priorização de núcleos, roteamento, heatmap
// ============================================================================

// Terrain/Watershed stubs for GeoAIAnalise page
export interface TerrainAnalysisResult { slope: number; aspect: string; classification: string; risco: string; }
export interface WatershedResult { area_km2: number; tc_min: number; Q_m3s: number; CN: number; C: number; }
export type SoilType = 'A' | 'B' | 'C' | 'D';
export type LandUseType = 'urbano' | 'rural' | 'floresta' | 'agua';
export function analisarTerreno(_points: { x: number; y: number; z: number }[]): TerrainAnalysisResult {
  return { slope: 5.2, aspect: 'SE', classification: 'Suave ondulado', risco: 'baixo' };
}
export function analisarBacia(area_km2: number, L_m: number, H_m: number, CN: number, C: number): WatershedResult {
  const tc = 57 * Math.pow(L_m / 1000, 3) / H_m; // Kirpich
  const i = 1500 / (tc + 20); // IDF simplificada (mm/h)
  const Q = (C * i * area_km2) / 3.6; // Racional
  return { area_km2, tc_min: +(tc ?? 0).toFixed(1), Q_m3s: +(Q ?? 0).toFixed(3), CN, C };
}
export const LAND_USE_OPTIONS: { value: LandUseType; label: string; C: number }[] = [
  { value: 'urbano', label: 'Urbano Denso', C: 0.85 },
  { value: 'rural', label: 'Rural', C: 0.40 },
  { value: 'floresta', label: 'Floresta', C: 0.20 },
  { value: 'agua', label: 'Corpo d\'agua', C: 1.0 },
];
export const SOIL_TYPES: { value: SoilType; label: string; CN: number }[] = [
  { value: 'A', label: 'Arenoso', CN: 60 },
  { value: 'B', label: 'Silto-Arenoso', CN: 70 },
  { value: 'C', label: 'Silto-Argiloso', CN: 80 },
  { value: 'D', label: 'Argiloso', CN: 90 },
];

export interface NucleoGeo {
  tag: string; nome: string;
  centroX: number; centroY: number;
  ligacoes: number; extensao_m: number;
  custoEstimado: number;
  urgencia: number; // 0-100
}

export interface PriorizacaoResult {
  ranking: Array<{ tag: string; score: number; justificativa: string }>;
  clusters: Array<{ id: number; nucleos: string[]; centroX: number; centroY: number }>;
  rotaOtimizada: string[];
}

/** Score de priorização: combina urgência, custo-benefício, proximidade */
export function priorizarNucleos(nucleos: NucleoGeo[]): PriorizacaoResult {
  // Score = urgencia * 0.4 + (ligacoes/extensao) * 0.3 + (1/custo) * 0.3
  const maxLig = Math.max(...nucleos.map(n => n.ligacoes), 1);
  const maxCusto = Math.max(...nucleos.map(n => n.custoEstimado), 1);

  const ranking = nucleos.map(n => {
    const eficiencia = n.extensao_m > 0 ? n.ligacoes / n.extensao_m : 0;
    const maxEf = Math.max(...nucleos.map(nn => nn.extensao_m > 0 ? nn.ligacoes / nn.extensao_m : 0), 0.001);
    const score = (n.urgencia / 100) * 40 + (eficiencia / maxEf) * 30 + (1 - n.custoEstimado / maxCusto) * 30;

    let justificativa = '';
    if (n.urgencia > 70) justificativa += 'Alta urgencia. ';
    if (eficiencia > maxEf * 0.7) justificativa += 'Boa relacao ligacoes/metro. ';
    if (n.custoEstimado < maxCusto * 0.3) justificativa += 'Custo baixo. ';

    return { tag: n.tag, score: +(score ?? 0).toFixed(1), justificativa: justificativa.trim() || 'Prioridade normal' };
  }).sort((a, b) => b.score - a.score);

  // Simple K-means clustering (k=3)
  const clusters = clusterizar(nucleos, 3);

  // TSP greedy (nearest neighbor) para rota
  const rotaOtimizada = tspGreedy(nucleos);

  return { ranking, clusters, rotaOtimizada };
}

function clusterizar(nucleos: NucleoGeo[], k: number) {
  if (nucleos.length <= k) {
    return nucleos.map((n, i) => ({ id: i, nucleos: [n.tag], centroX: n.centroX, centroY: n.centroY }));
  }

  // Initialize centroids (first k nucleos)
  let centroids = nucleos.slice(0, k).map(n => ({ x: n.centroX, y: n.centroY }));
  let assignments = new Array(nucleos.length).fill(0);

  for (let iter = 0; iter < 20; iter++) {
    // Assign
    assignments = nucleos.map(n => {
      let minD = Infinity, best = 0;
      centroids.forEach((c, ci) => {
        const d = Math.sqrt((n.centroX - c.x) ** 2 + (n.centroY - c.y) ** 2);
        if (d < minD) { minD = d; best = ci; }
      });
      return best;
    });

    // Update centroids
    centroids = centroids.map((_, ci) => {
      const members = nucleos.filter((_, ni) => assignments[ni] === ci);
      if (members.length === 0) return centroids[ci];
      return {
        x: members.reduce((s, m) => s + m.centroX, 0) / members.length,
        y: members.reduce((s, m) => s + m.centroY, 0) / members.length,
      };
    });
  }

  return centroids.map((c, ci) => ({
    id: ci,
    nucleos: nucleos.filter((_, ni) => assignments[ni] === ci).map(n => n.tag),
    centroX: c.x, centroY: c.y,
  }));
}

function tspGreedy(nucleos: NucleoGeo[]): string[] {
  if (nucleos.length <= 1) return nucleos.map(n => n.tag);
  const visited = new Set<number>();
  const route: string[] = [];
  let current = 0;
  visited.add(0);
  route.push(nucleos[0].tag);

  while (visited.size < nucleos.length) {
    let nearestD = Infinity, nearestIdx = -1;
    for (let i = 0; i < nucleos.length; i++) {
      if (visited.has(i)) continue;
      const d = Math.sqrt((nucleos[current].centroX - nucleos[i].centroX) ** 2 + (nucleos[current].centroY - nucleos[i].centroY) ** 2);
      if (d < nearestD) { nearestD = d; nearestIdx = i; }
    }
    if (nearestIdx < 0) break;
    visited.add(nearestIdx);
    route.push(nucleos[nearestIdx].tag);
    current = nearestIdx;
  }
  return route;
}
