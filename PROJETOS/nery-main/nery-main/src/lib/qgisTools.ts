// ============================================================================
// QGIS / Global Mapper — Spatial Analysis Tools
// Buffer, Intersect, Clip, Dissolve, Proximity, Contour, Slope Map
// ============================================================================

export interface GeoFeature {
  id: string;
  type: 'point' | 'line' | 'polygon';
  coordinates: number[][]; // [x, y] or [x, y, z]
  properties: Record<string, string | number | boolean>;
}

export interface GeoLayer {
  id: string;
  name: string;
  features: GeoFeature[];
  crs: string; // e.g., 'EPSG:4326', 'EPSG:31983'
  geometryType: 'point' | 'line' | 'polygon';
}

// ── Buffer ──────────────────────────────────────────────────────────────────

export function bufferFeature(feature: GeoFeature, distance: number, segments: number = 16): GeoFeature {
  if (feature.type === 'point' && feature.coordinates.length === 1) {
    const [cx, cy] = feature.coordinates[0];
    const ring: number[][] = [];
    for (let i = 0; i <= segments; i++) {
      const angle = (2 * Math.PI * i) / segments;
      ring.push([cx + distance * Math.cos(angle), cy + distance * Math.sin(angle)]);
    }
    return { ...feature, id: `${feature.id}_buffer`, type: 'polygon', coordinates: ring };
  }

  if (feature.type === 'line') {
    // Simplified: offset both sides
    const leftSide: number[][] = [];
    const rightSide: number[][] = [];
    const coords = feature.coordinates;

    for (let i = 0; i < coords.length; i++) {
      let dx = 0, dy = 0;
      if (i < coords.length - 1) {
        dx = coords[i + 1][0] - coords[i][0];
        dy = coords[i + 1][1] - coords[i][1];
      } else {
        dx = coords[i][0] - coords[i - 1][0];
        dy = coords[i][1] - coords[i - 1][1];
      }
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      const nx = -dy / len * distance;
      const ny = dx / len * distance;
      leftSide.push([coords[i][0] + nx, coords[i][1] + ny]);
      rightSide.unshift([coords[i][0] - nx, coords[i][1] - ny]);
    }

    return {
      ...feature,
      id: `${feature.id}_buffer`,
      type: 'polygon',
      coordinates: [...leftSide, ...rightSide, leftSide[0]],
    };
  }

  // Polygon: simplified outward offset
  if (feature.type === 'polygon') {
    const coords = feature.coordinates;
    const centroidX = coords.reduce((s, c) => s + c[0], 0) / coords.length;
    const centroidY = coords.reduce((s, c) => s + c[1], 0) / coords.length;

    const buffered = coords.map(c => {
      const dx = c[0] - centroidX;
      const dy = c[1] - centroidY;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      return [c[0] + (dx / len) * distance, c[1] + (dy / len) * distance];
    });

    return { ...feature, id: `${feature.id}_buffer`, coordinates: buffered };
  }

  return feature;
}

export function bufferLayer(layer: GeoLayer, distance: number): GeoLayer {
  return {
    ...layer,
    id: `${layer.id}_buffer`,
    name: `${layer.name} — Buffer ${distance}m`,
    features: layer.features.map(f => bufferFeature(f, distance)),
    geometryType: 'polygon',
  };
}

// ── Distance / Proximity ────────────────────────────────────────────────────

function pointDistance(p1: number[], p2: number[]): number {
  return Math.sqrt((p1[0] - p2[0]) ** 2 + (p1[1] - p2[1]) ** 2);
}

function featureCentroid(f: GeoFeature): number[] {
  const cx = f.coordinates.reduce((s, c) => s + c[0], 0) / f.coordinates.length;
  const cy = f.coordinates.reduce((s, c) => s + c[1], 0) / f.coordinates.length;
  return [cx, cy];
}

export interface ProximityResult {
  featureId: string;
  nearestFeatureId: string;
  distance: number;        // m or degrees depending on CRS
  bearing: number;         // degrees
}

export function proximityAnalysis(sourceLayer: GeoLayer, targetLayer: GeoLayer): ProximityResult[] {
  return sourceLayer.features.map(sf => {
    const sc = featureCentroid(sf);
    let minDist = Infinity;
    let nearestId = '';
    let bearing = 0;

    targetLayer.features.forEach(tf => {
      const tc = featureCentroid(tf);
      const dist = pointDistance(sc, tc);
      if (dist < minDist) {
        minDist = dist;
        nearestId = tf.id;
        bearing = (Math.atan2(tc[1] - sc[1], tc[0] - sc[0]) * 180 / Math.PI + 360) % 360;
      }
    });

    return {
      featureId: sf.id,
      nearestFeatureId: nearestId,
      distance: Math.round(minDist * 100) / 100,
      bearing: Math.round(bearing * 10) / 10,
    };
  });
}

// ── Intersect (point-in-polygon) ────────────────────────────────────────────

function pointInPolygon(px: number, py: number, polygon: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i][0], yi = polygon[i][1];
    const xj = polygon[j][0], yj = polygon[j][1];
    const intersect = (yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function intersectLayers(layer1: GeoLayer, layer2: GeoLayer): GeoFeature[] {
  const result: GeoFeature[] = [];

  layer1.features.forEach(f1 => {
    layer2.features.forEach(f2 => {
      if (f2.type === 'polygon' && f1.type === 'point') {
        const pt = f1.coordinates[0];
        if (pointInPolygon(pt[0], pt[1], f2.coordinates)) {
          result.push({
            ...f1,
            id: `${f1.id}_x_${f2.id}`,
            properties: { ...f1.properties, ...f2.properties },
          });
        }
      } else {
        // Simplified: check centroid containment
        const c1 = featureCentroid(f1);
        if (f2.type === 'polygon' && pointInPolygon(c1[0], c1[1], f2.coordinates)) {
          result.push({
            ...f1,
            id: `${f1.id}_x_${f2.id}`,
            properties: { ...f1.properties, ...f2.properties },
          });
        }
      }
    });
  });

  return result;
}

// ── Clip ────────────────────────────────────────────────────────────────────

export function clipLayer(inputLayer: GeoLayer, clipPolygon: GeoFeature): GeoLayer {
  const clipped = inputLayer.features.filter(f => {
    const c = featureCentroid(f);
    return pointInPolygon(c[0], c[1], clipPolygon.coordinates);
  });

  return {
    ...inputLayer,
    id: `${inputLayer.id}_clip`,
    name: `${inputLayer.name} — Clipped`,
    features: clipped,
  };
}

// ── Dissolve ────────────────────────────────────────────────────────────────

export function dissolveLayer(layer: GeoLayer, dissolveField: string): GeoLayer {
  const groups = new Map<string, GeoFeature[]>();

  layer.features.forEach(f => {
    const key = String(f.properties[dissolveField] ?? 'undefined');
    const arr = groups.get(key) ?? [];
    arr.push(f);
    groups.set(key, arr);
  });

  const dissolved: GeoFeature[] = [];
  groups.forEach((features, key) => {
    // Merge all coordinates
    const allCoords = features.flatMap(f => f.coordinates);
    dissolved.push({
      id: `dissolved_${key}`,
      type: 'polygon',
      coordinates: allCoords,
      properties: { [dissolveField]: key, featureCount: features.length },
    });
  });

  return {
    ...layer,
    id: `${layer.id}_dissolved`,
    name: `${layer.name} — Dissolved by ${dissolveField}`,
    features: dissolved,
    geometryType: 'polygon',
  };
}

// ── Contour Generation ──────────────────────────────────────────────────────

export interface ContourLine {
  elevation: number;
  coordinates: number[][];
  type: 'normal' | 'master'; // master = every 5th contour
}

export function generateContours(
  points: { x: number; y: number; z: number }[],
  interval: number = 1,
  masterInterval: number = 5
): ContourLine[] {
  if (points.length < 3) return [];

  const minZ = Math.min(...points.map(p => p.z));
  const maxZ = Math.max(...points.map(p => p.z));
  const contours: ContourLine[] = [];

  const startElev = Math.ceil(minZ / interval) * interval;
  for (let elev = startElev; elev <= maxZ; elev += interval) {
    const coords: number[][] = [];
    // Simplified: march through points finding where elevation crosses
    const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
    for (let i = 0; i < sorted.length - 1; i++) {
      const p1 = sorted[i], p2 = sorted[i + 1];
      if ((p1.z <= elev && p2.z >= elev) || (p1.z >= elev && p2.z <= elev)) {
        const t = (elev - p1.z) / (p2.z - p1.z || 1);
        coords.push([
          p1.x + t * (p2.x - p1.x),
          p1.y + t * (p2.y - p1.y),
        ]);
      }
    }

    if (coords.length >= 2) {
      contours.push({
        elevation: elev,
        coordinates: coords,
        type: elev % masterInterval === 0 ? 'master' : 'normal',
      });
    }
  }

  return contours;
}

// ── Slope Map (Raster-like from points) ─────────────────────────────────────

export interface SlopeCell {
  x: number; y: number;
  slope: number;       // %
  aspect: number;      // degrees
  classification: string;
}

export function generateSlopeMap(
  points: { x: number; y: number; z: number }[],
  cellSize: number = 10
): SlopeCell[] {
  if (points.length < 3) return [];

  const minX = Math.min(...points.map(p => p.x));
  const minY = Math.min(...points.map(p => p.y));
  const maxX = Math.max(...points.map(p => p.x));
  const maxY = Math.max(...points.map(p => p.y));

  const cells: SlopeCell[] = [];

  for (let x = minX; x < maxX; x += cellSize) {
    for (let y = minY; y < maxY; y += cellSize) {
      // Find nearest 3 points for plane fit
      const sorted = points
        .map(p => ({ ...p, dist: Math.sqrt((p.x - x) ** 2 + (p.y - y) ** 2) }))
        .sort((a, b) => a.dist - b.dist)
        .slice(0, 3);

      if (sorted.length < 3 || sorted[0].dist > cellSize * 3) continue;

      // Fit plane
      const p1 = sorted[0], p2 = sorted[1], p3 = sorted[2];
      const v1x = p2.x - p1.x, v1y = p2.y - p1.y, v1z = p2.z - p1.z;
      const v2x = p3.x - p1.x, v2y = p3.y - p1.y, v2z = p3.z - p1.z;
      const nx = v1y * v2z - v1z * v2y;
      const ny = v1z * v2x - v1x * v2z;
      const nz = v1x * v2y - v1y * v2x;
      const nLen = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;

      const slopeRad = Math.acos(Math.abs(nz) / nLen);
      const slope = Math.tan(slopeRad) * 100;
      const aspect = (Math.atan2(-nx, ny) * 180 / Math.PI + 360) % 360;

      let classification: string;
      if (slope < 3) classification = 'Plano';
      else if (slope < 8) classification = 'Suavemente Ondulado';
      else if (slope < 20) classification = 'Ondulado';
      else if (slope < 45) classification = 'Montanhoso';
      else classification = 'Escarpado';

      cells.push({
        x, y,
        slope: Math.round(slope * 100) / 100,
        aspect: Math.round(aspect),
        classification,
      });
    }
  }

  return cells;
}

// ── Layer Statistics ────────────────────────────────────────────────────────

export interface LayerStats {
  featureCount: number;
  geometryType: string;
  totalArea: number;       // m² (polygons)
  totalLength: number;     // m (lines)
  boundingBox: { minX: number; minY: number; maxX: number; maxY: number };
  fieldStats: Record<string, { min: number; max: number; mean: number; sum: number }>;
}

export function computeLayerStats(layer: GeoLayer): LayerStats {
  const coords = layer.features.flatMap(f => f.coordinates);
  const xs = coords.map(c => c[0]);
  const ys = coords.map(c => c[1]);

  let totalArea = 0;
  let totalLength = 0;

  layer.features.forEach(f => {
    if (f.type === 'polygon') {
      totalArea += Math.abs(shoelaceArea(f.coordinates));
    } else if (f.type === 'line') {
      for (let i = 1; i < f.coordinates.length; i++) {
        totalLength += pointDistance(f.coordinates[i - 1], f.coordinates[i]);
      }
    }
  });

  // Field statistics
  const fieldStats: Record<string, { min: number; max: number; mean: number; sum: number }> = {};
  const numericFields = new Set<string>();
  layer.features.forEach(f => {
    Object.entries(f.properties).forEach(([k, v]) => {
      if (typeof v === 'number') numericFields.add(k);
    });
  });

  numericFields.forEach(field => {
    const values = layer.features
      .map(f => f.properties[field])
      .filter((v): v is number => typeof v === 'number');
    if (values.length > 0) {
      fieldStats[field] = {
        min: Math.min(...values),
        max: Math.max(...values),
        mean: values.reduce((a, b) => a + b, 0) / values.length,
        sum: values.reduce((a, b) => a + b, 0),
      };
    }
  });

  return {
    featureCount: layer.features.length,
    geometryType: layer.geometryType,
    totalArea: Math.round(totalArea * 100) / 100,
    totalLength: Math.round(totalLength * 100) / 100,
    boundingBox: {
      minX: xs.length > 0 ? Math.min(...xs) : 0,
      minY: ys.length > 0 ? Math.min(...ys) : 0,
      maxX: xs.length > 0 ? Math.max(...xs) : 0,
      maxY: ys.length > 0 ? Math.max(...ys) : 0,
    },
    fieldStats,
  };
}

function shoelaceArea(coords: number[][]): number {
  let area = 0;
  const n = coords.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    area += coords[i][0] * coords[j][1];
    area -= coords[j][0] * coords[i][1];
  }
  return area / 2;
}

// ── Coordinate Transform (simplified UTM ↔ Geographic) ──────────────────────

export function utmToLatLng(
  easting: number, northing: number, zone: number = 23, south: boolean = true
): { lat: number; lng: number } {
  // Simplified approximation
  const k0 = 0.9996;
  const a = 6378137; // WGS84
  const e2 = 0.00669438;
  const cm = ((zone - 1) * 6 - 180 + 3) * Math.PI / 180;

  const M = south ? northing / k0 - 10000000 / k0 : northing / k0;
  const mu = M / (a * (1 - e2 / 4 - 3 * e2 * e2 / 64));
  const phi = mu + (3 * e2 / 8) * Math.sin(2 * mu);

  const lng = (cm + (easting - 500000) / (a * k0 * Math.cos(phi))) * 180 / Math.PI;
  const lat = phi * 180 / Math.PI;

  return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
}
