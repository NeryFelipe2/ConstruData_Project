// ============================================================================
// geoWorker.ts — Web Worker for geo simplification, viewport filtering,
// and clustering. Offloads heavy GIS computation from main thread.
// ============================================================================

// ── Douglas-Peucker simplification ──
function perpendicularDistance(
  point: [number, number],
  lineStart: [number, number],
  lineEnd: [number, number],
): number {
  const dx = lineEnd[0] - lineStart[0];
  const dy = lineEnd[1] - lineStart[1];
  const mag = Math.sqrt(dx * dx + dy * dy);
  if (mag === 0) return Math.sqrt((point[0] - lineStart[0]) ** 2 + (point[1] - lineStart[1]) ** 2);
  const u = ((point[0] - lineStart[0]) * dx + (point[1] - lineStart[1]) * dy) / (mag * mag);
  const ix = lineStart[0] + u * dx;
  const iy = lineStart[1] + u * dy;
  return Math.sqrt((point[0] - ix) ** 2 + (point[1] - iy) ** 2);
}

function douglasPeucker(coords: [number, number][], tolerance: number): [number, number][] {
  if (coords.length <= 2) return coords;
  let maxDist = 0;
  let maxIndex = 0;
  for (let i = 1; i < coords.length - 1; i++) {
    const d = perpendicularDistance(coords[i], coords[0], coords[coords.length - 1]);
    if (d > maxDist) {
      maxDist = d;
      maxIndex = i;
    }
  }
  if (maxDist > tolerance) {
    const left = douglasPeucker(coords.slice(0, maxIndex + 1), tolerance);
    const right = douglasPeucker(coords.slice(maxIndex), tolerance);
    return [...left.slice(0, -1), ...right];
  }
  return [coords[0], coords[coords.length - 1]];
}

// ── Tolerance based on zoom level ──
function toleranceForZoom(zoom: number): number {
  if (zoom >= 18) return 0;        // No simplification at max zoom
  if (zoom >= 16) return 0.000005;
  if (zoom >= 14) return 0.00005;
  if (zoom >= 12) return 0.0002;
  if (zoom >= 10) return 0.001;
  return 0.005;                     // Very zoomed out
}

// ── Viewport filtering ──
interface BBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

function isInViewport(coords: [number, number][], bbox: BBox, padding: number = 0.01): boolean {
  const padded = {
    minLat: bbox.minLat - padding,
    maxLat: bbox.maxLat + padding,
    minLng: bbox.minLng - padding,
    maxLng: bbox.maxLng + padding,
  };
  return coords.some(
    ([lng, lat]) =>
      lat >= padded.minLat &&
      lat <= padded.maxLat &&
      lng >= padded.minLng &&
      lng <= padded.maxLng,
  );
}

// ── Grid-based clustering for nodes ──
interface ClusterInput {
  id: string;
  lng: number;
  lat: number;
}

interface ClusterOutput {
  lng: number;
  lat: number;
  count: number;
  ids: string[];
}

function clusterNodes(nodes: ClusterInput[], zoom: number): ClusterOutput[] {
  if (zoom >= 15) {
    // No clustering at high zoom; return each node as its own cluster
    return nodes.map(n => ({ lng: n.lng, lat: n.lat, count: 1, ids: [n.id] }));
  }

  const cellSize = zoom < 10 ? 0.05 : zoom < 13 ? 0.01 : 0.003;
  const grid = new Map<string, ClusterOutput>();

  for (const node of nodes) {
    const gx = Math.floor(node.lng / cellSize);
    const gy = Math.floor(node.lat / cellSize);
    const key = `${gx}:${gy}`;

    if (grid.has(key)) {
      const c = grid.get(key)!;
      c.lng = (c.lng * c.count + node.lng) / (c.count + 1);
      c.lat = (c.lat * c.count + node.lat) / (c.count + 1);
      c.count++;
      c.ids.push(node.id);
    } else {
      grid.set(key, { lng: node.lng, lat: node.lat, count: 1, ids: [node.id] });
    }
  }

  return Array.from(grid.values());
}

// ── GeoJSON feature building ──
interface TrechoInput {
  id: string;
  coords: [number, number][];
  properties: Record<string, unknown>;
}

interface GeoJSONFeature {
  type: 'Feature';
  geometry: {
    type: 'LineString' | 'Point';
    coordinates: [number, number][] | [number, number];
  };
  properties: Record<string, unknown>;
}

interface GeoJSONCollection {
  type: 'FeatureCollection';
  features: GeoJSONFeature[];
}

// ── Worker message types ──
interface WorkerRequest {
  type: 'simplify';
  trechos: TrechoInput[];
  nodes: ClusterInput[];
  zoom: number;
  viewport: BBox;
  requestId: string;
}

interface WorkerResponse {
  type: 'result';
  geojson: GeoJSONCollection;
  clusters: ClusterOutput[];
  stats: {
    totalTrechos: number;
    visibleTrechos: number;
    totalNodes: number;
    clusteredNodes: number;
    simplificationRatio: number;
  };
  requestId: string;
}

// ── Main worker handler ──
self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const { type, trechos, nodes, zoom, viewport, requestId } = event.data;

  if (type !== 'simplify') return;

  const tolerance = toleranceForZoom(zoom);
  let totalOriginalPoints = 0;
  let totalSimplifiedPoints = 0;

  // Filter to viewport + simplify
  const features: GeoJSONFeature[] = [];

  for (const trecho of trechos) {
    if (!isInViewport(trecho.coords, viewport)) continue;

    totalOriginalPoints += trecho.coords.length;

    const simplified = tolerance > 0
      ? douglasPeucker(trecho.coords, tolerance)
      : trecho.coords;

    totalSimplifiedPoints += simplified.length;

    features.push({
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: simplified,
      },
      properties: { ...trecho.properties, _id: trecho.id },
    });
  }

  // Cluster nodes
  const viewportNodes = nodes.filter(
    n => n.lat >= viewport.minLat && n.lat <= viewport.maxLat &&
         n.lng >= viewport.minLng && n.lng <= viewport.maxLng,
  );
  const clusters = clusterNodes(viewportNodes, zoom);

  const geojson: GeoJSONCollection = {
    type: 'FeatureCollection',
    features,
  };

  const simplificationRatio = totalOriginalPoints > 0
    ? totalSimplifiedPoints / totalOriginalPoints
    : 1;

  const response: WorkerResponse = {
    type: 'result',
    geojson,
    clusters,
    stats: {
      totalTrechos: trechos.length,
      visibleTrechos: features.length,
      totalNodes: nodes.length,
      clusteredNodes: clusters.length,
      simplificationRatio,
    },
    requestId,
  };

  self.postMessage(response);
};

export type { WorkerRequest, WorkerResponse, TrechoInput, ClusterInput, ClusterOutput, BBox };
