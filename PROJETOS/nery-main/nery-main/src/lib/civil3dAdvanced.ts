// ============================================================================
// Civil3D Advanced Tools
// LandXML surfaces, corridors, alignments, profiles, cross-sections
// References: Autocad-Civil3d-Tools, Civil3D-Design-Pro
// ============================================================================

// ── Types ────────────────────────────────────────────────────────────────────

export interface SurfacePoint {
  x: number; y: number; z: number;
  id?: string;
  description?: string;
}

export interface TINTriangle {
  p1: number; p2: number; p3: number; // indices into points array
  slope?: number;
  aspect?: number;
}

export interface Surface {
  id: string;
  name: string;
  points: SurfacePoint[];
  triangles: TINTriangle[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number; minZ: number; maxZ: number };
  stats: SurfaceStats;
}

export interface SurfaceStats {
  minElevation: number;
  maxElevation: number;
  meanElevation: number;
  area2D: number;       // m²
  area3D: number;       // m²
  volume?: number;      // m³ (cut/fill)
  avgSlope: number;     // %
  maxSlope: number;     // %
  pointCount: number;
  triangleCount: number;
}

export interface AlignmentStation {
  station: number;      // estaca (m)
  x: number;
  y: number;
  direction: number;    // azimuth degrees
  radius?: number;      // curve radius (m), undefined = tangent
}

export interface Alignment {
  id: string;
  name: string;
  stations: AlignmentStation[];
  totalLength: number;
  startStation: number;
  endStation: number;
  curves: CurveData[];
}

export interface CurveData {
  type: 'circular' | 'spiral' | 'compound';
  startStation: number;
  endStation: number;
  radius: number;
  length: number;
  direction: 'left' | 'right';
  deltaAngle: number;   // degrees
}

export interface ProfilePoint {
  station: number;
  elevation: number;
  grade?: number;       // % slope at this point
}

export interface Profile {
  id: string;
  name: string;
  alignmentId: string;
  points: ProfilePoint[];
  verticalCurves: VerticalCurve[];
  designConstraints: ProfileConstraints;
}

export interface VerticalCurve {
  station: number;      // PVI station
  elevation: number;    // PVI elevation
  length: number;       // curve length (m)
  type: 'crest' | 'sag';
  k: number;            // K value (design parameter)
  gradeIn: number;      // % grade entering
  gradeOut: number;     // % grade leaving
}

export interface ProfileConstraints {
  minGrade: number;     // % (typically 0.5% for sewer)
  maxGrade: number;     // %
  minCover: number;     // m (min depth of cover)
  maxCover: number;     // m
}

export interface CrossSection {
  station: number;
  points: { offset: number; elevation: number }[]; // offset from CL, + = right
  cutArea: number;      // m²
  fillArea: number;     // m²
  pipeDepth: number;    // m
}

export interface CorridorRegion {
  startStation: number;
  endStation: number;
  assembly: string;     // assembly name
  targetSurface?: string;
  sections: CrossSection[];
}

export interface Corridor {
  id: string;
  name: string;
  alignmentId: string;
  profileId: string;
  regions: CorridorRegion[];
  volumes: { cut: number; fill: number; net: number }; // m³
}

export interface EarthworkResult {
  station: number;
  cutArea: number;
  fillArea: number;
  cutVolume: number;    // cumulative m³
  fillVolume: number;   // cumulative m³
  netVolume: number;
  massHaulDistance: number;  // m
}

// ── TIN Surface Generation ──────────────────────────────────────────────────

export function generateTINSurface(points: SurfacePoint[], name: string = 'Superfície TIN'): Surface {
  if (points.length < 3) {
    return {
      id: `SRF_${Date.now()}`,
      name,
      points,
      triangles: [],
      bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0, minZ: 0, maxZ: 0 },
      stats: { minElevation: 0, maxElevation: 0, meanElevation: 0, area2D: 0, area3D: 0, avgSlope: 0, maxSlope: 0, pointCount: points.length, triangleCount: 0 },
    };
  }

  // Delaunay triangulation (incremental, simplified)
  const triangles = delaunayTriangulate(points);

  // Compute bounds
  const xs = points.map(p => p.x);
  const ys = points.map(p => p.y);
  const zs = points.map(p => p.z);
  const bounds = {
    minX: Math.min(...xs), minY: Math.min(...ys),
    maxX: Math.max(...xs), maxY: Math.max(...ys),
    minZ: Math.min(...zs), maxZ: Math.max(...zs),
  };

  // Compute triangle slopes
  const slopes: number[] = [];
  triangles.forEach(tri => {
    const p1 = points[tri.p1], p2 = points[tri.p2], p3 = points[tri.p3];
    const { slope, aspect } = triangleSlope(p1, p2, p3);
    tri.slope = slope;
    tri.aspect = aspect;
    slopes.push(slope);
  });

  // Stats
  const meanZ = zs.reduce((a, b) => a + b, 0) / zs.length;
  const area2D = (bounds.maxX - bounds.minX) * (bounds.maxY - bounds.minY);
  const area3D = triangles.reduce((s, tri) => s + triangleArea3D(points[tri.p1], points[tri.p2], points[tri.p3]), 0);

  return {
    id: `SRF_${Date.now()}`,
    name,
    points,
    triangles,
    bounds,
    stats: {
      minElevation: Math.min(...zs),
      maxElevation: Math.max(...zs),
      meanElevation: Math.round(meanZ * 100) / 100,
      area2D: Math.round(area2D * 100) / 100,
      area3D: Math.round(area3D * 100) / 100,
      avgSlope: slopes.length > 0 ? Math.round(slopes.reduce((a, b) => a + b, 0) / slopes.length * 100) / 100 : 0,
      maxSlope: slopes.length > 0 ? Math.round(Math.max(...slopes) * 100) / 100 : 0,
      pointCount: points.length,
      triangleCount: triangles.length,
    },
  };
}

function triangleSlope(p1: SurfacePoint, p2: SurfacePoint, p3: SurfacePoint): { slope: number; aspect: number } {
  const v1 = { x: p2.x - p1.x, y: p2.y - p1.y, z: p2.z - p1.z };
  const v2 = { x: p3.x - p1.x, y: p3.y - p1.y, z: p3.z - p1.z };
  const nx = v1.y * v2.z - v1.z * v2.y;
  const ny = v1.z * v2.x - v1.x * v2.z;
  const nz = v1.x * v2.y - v1.y * v2.x;
  const nLen = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
  const slopeRad = Math.acos(Math.abs(nz) / nLen);
  const slope = Math.tan(slopeRad) * 100;
  const aspect = (Math.atan2(-nx, ny) * 180 / Math.PI + 360) % 360;
  return { slope: Math.round(slope * 100) / 100, aspect: Math.round(aspect) };
}

function triangleArea3D(p1: SurfacePoint, p2: SurfacePoint, p3: SurfacePoint): number {
  const v1 = { x: p2.x - p1.x, y: p2.y - p1.y, z: p2.z - p1.z };
  const v2 = { x: p3.x - p1.x, y: p3.y - p1.y, z: p3.z - p1.z };
  const cx = v1.y * v2.z - v1.z * v2.y;
  const cy = v1.z * v2.x - v1.x * v2.z;
  const cz = v1.x * v2.y - v1.y * v2.x;
  return 0.5 * Math.sqrt(cx * cx + cy * cy + cz * cz);
}

// Simplified Delaunay (ear-clipping approach for small sets)
function delaunayTriangulate(points: SurfacePoint[]): TINTriangle[] {
  const n = points.length;
  if (n < 3) return [];
  const triangles: TINTriangle[] = [];

  // Simple fan triangulation from centroid (works for convex-ish point clouds)
  // Sort points by angle from centroid
  const cx = points.reduce((s, p) => s + p.x, 0) / n;
  const cy = points.reduce((s, p) => s + p.y, 0) / n;
  const sorted = points.map((p, i) => ({ i, angle: Math.atan2(p.y - cy, p.x - cx) }))
    .sort((a, b) => a.angle - b.angle);

  for (let i = 0; i < sorted.length - 1; i++) {
    triangles.push({ p1: sorted[i].i, p2: sorted[i + 1].i, p3: sorted[(i + 2) % sorted.length].i });
  }

  return triangles;
}

// ── Alignment Generation ────────────────────────────────────────────────────

export function createAlignment(
  name: string,
  points: { x: number; y: number }[],
  designSpeed: number = 60 // km/h
): Alignment {
  if (points.length < 2) {
    return { id: `ALG_${Date.now()}`, name, stations: [], totalLength: 0, startStation: 0, endStation: 0, curves: [] };
  }

  const stations: AlignmentStation[] = [];
  let cumulativeStation = 0;

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (i > 0) {
      const prev = points[i - 1];
      cumulativeStation += Math.sqrt((p.x - prev.x) ** 2 + (p.y - prev.y) ** 2);
    }
    const direction = i < points.length - 1
      ? (Math.atan2(points[i + 1].y - p.y, points[i + 1].x - p.x) * 180 / Math.PI + 360) % 360
      : stations[i - 1]?.direction ?? 0;

    stations.push({ station: Math.round(cumulativeStation * 100) / 100, x: p.x, y: p.y, direction: Math.round(direction * 10) / 10 });
  }

  // Detect curves (deflection angle > 5°)
  const curves: CurveData[] = [];
  for (let i = 1; i < stations.length - 1; i++) {
    const dAngle = Math.abs(stations[i + 1].direction - stations[i].direction);
    if (dAngle > 5 && dAngle < 355) {
      const delta = Math.min(dAngle, 360 - dAngle);
      const minRadius = designSpeed * designSpeed / (127 * 0.15); // R = V²/(127*e)
      const radius = Math.max(minRadius, 50);
      const arcLength = (delta * Math.PI / 180) * radius;
      curves.push({
        type: 'circular',
        startStation: stations[i].station - arcLength / 2,
        endStation: stations[i].station + arcLength / 2,
        radius,
        length: Math.round(arcLength * 100) / 100,
        direction: delta > 0 ? 'right' : 'left',
        deltaAngle: Math.round(delta * 10) / 10,
      });
    }
  }

  return {
    id: `ALG_${Date.now()}`,
    name,
    stations,
    totalLength: cumulativeStation,
    startStation: 0,
    endStation: Math.round(cumulativeStation * 100) / 100,
    curves,
  };
}

// ── Profile Design ──────────────────────────────────────────────────────────

export function createProfile(
  alignment: Alignment,
  surfaceElevations: { station: number; elevation: number }[],
  constraints: ProfileConstraints = { minGrade: 0.5, maxGrade: 15, minCover: 0.9, maxCover: 6 }
): Profile {
  const points: ProfilePoint[] = surfaceElevations.map((p, i) => {
    const grade = i > 0
      ? ((p.elevation - surfaceElevations[i - 1].elevation) / (p.station - surfaceElevations[i - 1].station)) * 100
      : 0;
    return { station: p.station, elevation: p.elevation, grade: Math.round(grade * 100) / 100 };
  });

  // Detect vertical curves (grade changes > 2%)
  const verticalCurves: VerticalCurve[] = [];
  for (let i = 1; i < points.length - 1; i++) {
    const gradeIn = points[i].grade ?? 0;
    const gradeOut = points[i + 1]?.grade ?? 0;
    const dGrade = Math.abs(gradeOut - gradeIn);
    if (dGrade > 2) {
      const type = gradeOut > gradeIn ? 'sag' : 'crest';
      const k = 30; // design K value
      const length = k * dGrade;
      verticalCurves.push({
        station: points[i].station,
        elevation: points[i].elevation,
        length: Math.round(length * 10) / 10,
        type,
        k,
        gradeIn: Math.round(gradeIn * 100) / 100,
        gradeOut: Math.round(gradeOut * 100) / 100,
      });
    }
  }

  return {
    id: `PRF_${Date.now()}`,
    name: `Perfil - ${alignment.name}`,
    alignmentId: alignment.id,
    points,
    verticalCurves,
    designConstraints: constraints,
  };
}

// ── Earthwork Volumes (Average End Area) ────────────────────────────────────

export function calcularVolumesMovimentoTerra(
  sections: CrossSection[]
): EarthworkResult[] {
  const results: EarthworkResult[] = [];
  let cumCut = 0, cumFill = 0;

  for (let i = 0; i < sections.length; i++) {
    const s = sections[i];
    let cutVol = 0, fillVol = 0;

    if (i > 0) {
      const prev = sections[i - 1];
      const dist = s.station - prev.station;
      cutVol = ((prev.cutArea + s.cutArea) / 2) * dist;
      fillVol = ((prev.fillArea + s.fillArea) / 2) * dist;
    }

    cumCut += cutVol;
    cumFill += fillVol;

    results.push({
      station: s.station,
      cutArea: Math.round(s.cutArea * 100) / 100,
      fillArea: Math.round(s.fillArea * 100) / 100,
      cutVolume: Math.round(cumCut * 10) / 10,
      fillVolume: Math.round(cumFill * 10) / 10,
      netVolume: Math.round((cumCut - cumFill) * 10) / 10,
      massHaulDistance: 0,
    });
  }

  return results;
}

// ── LandXML Parser (simplified) ─────────────────────────────────────────────

export function parseLandXML(xmlString: string): {
  surfaces: Surface[];
  alignments: Alignment[];
  profiles: Profile[];
} {
  const surfaces: Surface[] = [];
  const alignments: Alignment[] = [];
  const profiles: Profile[] = [];

  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlString, 'text/xml');

  // Parse surfaces
  const surfaceElements = doc.querySelectorAll('Surface');
  surfaceElements.forEach(surfEl => {
    const name = surfEl.getAttribute('name') ?? 'Unnamed';
    const points: SurfacePoint[] = [];

    const pntList = surfEl.querySelectorAll('P');
    pntList.forEach(pnt => {
      const id = pnt.getAttribute('id') ?? '';
      const coords = (pnt.textContent ?? '').trim().split(/\s+/);
      if (coords.length >= 3) {
        points.push({
          y: parseFloat(coords[0]),
          x: parseFloat(coords[1]),
          z: parseFloat(coords[2]),
          id,
        });
      }
    });

    if (points.length >= 3) {
      surfaces.push(generateTINSurface(points, name));
    }
  });

  // Parse alignments
  const alignElements = doc.querySelectorAll('Alignment');
  alignElements.forEach(algEl => {
    const name = algEl.getAttribute('name') ?? 'Unnamed';
    const staStart = parseFloat(algEl.getAttribute('staStart') ?? '0');
    const length = parseFloat(algEl.getAttribute('length') ?? '0');

    const coordGeom = algEl.querySelector('CoordGeom');
    const pts: { x: number; y: number }[] = [];

    if (coordGeom) {
      const lines = coordGeom.querySelectorAll('Line');
      lines.forEach(line => {
        const start = line.querySelector('Start');
        const end = line.querySelector('End');
        if (start) {
          const coords = (start.textContent ?? '').trim().split(/\s+/);
          if (coords.length >= 2) pts.push({ y: parseFloat(coords[0]), x: parseFloat(coords[1]) });
        }
        if (end) {
          const coords = (end.textContent ?? '').trim().split(/\s+/);
          if (coords.length >= 2) pts.push({ y: parseFloat(coords[0]), x: parseFloat(coords[1]) });
        }
      });
    }

    if (pts.length >= 2) {
      alignments.push(createAlignment(name, pts));
    }
  });

  return { surfaces, alignments, profiles };
}

// ── Export LandXML ──────────────────────────────────────────────────────────

export function exportLandXML(surfaces: Surface[], alignments: Alignment[]): string {
  let xml = `<?xml version="1.0" encoding="UTF-8"?>
<LandXML xmlns="http://www.landxml.org/schema/LandXML-1.2" version="1.2"
  date="${new Date().toISOString().substring(0, 10)}"
  time="${new Date().toLocaleTimeString('pt-BR')}">
  <Project name="ConstruData Export" />
  <Application name="ConstruData" manufacturer="SABESP" version="1.0" />
`;

  // Surfaces
  if (surfaces.length > 0) {
    xml += `  <Surfaces>\n`;
    surfaces.forEach(s => {
      xml += `    <Surface name="${s.name}">\n`;
      xml += `      <Definition surfType="TIN">\n`;
      xml += `        <Pnts>\n`;
      s.points.forEach((p, i) => {
        xml += `          <P id="${i + 1}">${p.y} ${p.x} ${p.z}</P>\n`;
      });
      xml += `        </Pnts>\n`;
      xml += `        <Faces>\n`;
      s.triangles.forEach(t => {
        xml += `          <F>${t.p1 + 1} ${t.p2 + 1} ${t.p3 + 1}</F>\n`;
      });
      xml += `        </Faces>\n`;
      xml += `      </Definition>\n`;
      xml += `    </Surface>\n`;
    });
    xml += `  </Surfaces>\n`;
  }

  // Alignments
  if (alignments.length > 0) {
    xml += `  <Alignments>\n`;
    alignments.forEach(a => {
      xml += `    <Alignment name="${a.name}" length="${a.totalLength.toFixed(3)}" staStart="${a.startStation}">\n`;
      xml += `      <CoordGeom>\n`;
      for (let i = 0; i < a.stations.length - 1; i++) {
        const s1 = a.stations[i], s2 = a.stations[i + 1];
        xml += `        <Line dir="${s1.direction}" length="${(s2.station - s1.station).toFixed(3)}">\n`;
        xml += `          <Start>${s1.y ?? 0} ${s1.x}</Start>\n`;
        xml += `          <End>${s2.y ?? 0} ${s2.x}</End>\n`;
        xml += `        </Line>\n`;
      }
      xml += `      </CoordGeom>\n`;
      xml += `    </Alignment>\n`;
    });
    xml += `  </Alignments>\n`;
  }

  xml += `</LandXML>`;
  return xml;
}
