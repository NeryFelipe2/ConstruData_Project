// ============================================================================
// utmConverter.ts — UTM ↔ Lat/Lng (WGS84)
// Ported from nery/src/lib/utmConverter.ts
//
// Zonas UTM brasileiras: 18-25, hemisfério Sul
// Santos/SP: Zona 23S (EPSG:31983 — SIRGAS 2000 UTM 23S)
// ============================================================================

const K0 = 0.9996;
const E = 0.00669438;
const E2 = E * E;
const E3 = E2 * E;
const E_P2 = E / (1 - E);
const R = 6378137; // WGS84 semi-major axis

const SQRT_E = Math.sqrt(1 - E);
const _E = (1 - SQRT_E) / (1 + SQRT_E);
const _E2 = _E * _E;
const _E3 = _E2 * _E;
const _E4 = _E3 * _E;
const _E5 = _E4 * _E;

const M1 = 1 - E / 4 - 3 * E2 / 64 - 5 * E3 / 256;
const P2 = 3 / 2 * _E - 27 / 32 * _E3 + 269 / 512 * _E5;
const P3 = 21 / 16 * _E2 - 55 / 32 * _E4;
const P4 = 151 / 96 * _E3 - 417 / 128 * _E5;
const P5 = 1097 / 512 * _E4;

function toRad(deg: number) { return deg * Math.PI / 180; }
function toDeg(rad: number) { return rad * 180 / Math.PI; }

export interface LatLng { lat: number; lng: number; }

/**
 * UTM zones for Brazil:
 * Zone 18: -78 to -72 (Acre far west)
 * Zone 19: -72 to -66 (Acre/Amazonas)
 * Zone 20: -66 to -60 (Manaus region)
 * Zone 21: -60 to -54 (Mato Grosso)
 * Zone 22: -54 to -48 (São Paulo west, Paraná)
 * Zone 23: -48 to -42 (Santos, São Paulo, Rio de Janeiro)
 * Zone 24: -42 to -36 (Bahia, Minas Gerais)
 * Zone 25: -36 to -30 (Northeast coast)
 */
export const UTM_ZONES_BRAZIL = [
  { zone: 18, epsg: 31978, label: 'Zona 18S — Acre (extremo oeste)', range: '-78° a -72°' },
  { zone: 19, epsg: 31979, label: 'Zona 19S — Acre/Amazonas', range: '-72° a -66°' },
  { zone: 20, epsg: 31980, label: 'Zona 20S — Manaus', range: '-66° a -60°' },
  { zone: 21, epsg: 31981, label: 'Zona 21S — Mato Grosso', range: '-60° a -54°' },
  { zone: 22, epsg: 31982, label: 'Zona 22S — SP oeste, Paraná', range: '-54° a -48°' },
  { zone: 23, epsg: 31983, label: 'Zona 23S — Santos, SP, RJ', range: '-48° a -42°' },
  { zone: 24, epsg: 31984, label: 'Zona 24S — Bahia, MG', range: '-42° a -36°' },
  { zone: 25, epsg: 31985, label: 'Zona 25S — Nordeste', range: '-36° a -30°' },
];

/**
 * Convert UTM to Lat/Lng (WGS84)
 */
export function utmToLatLng(
  easting: number,
  northing: number,
  zone: number = 23,
  southern: boolean = true
): LatLng {
  const x = easting - 500000;
  let y = northing;
  if (southern) y -= 10000000;

  const m = y / K0;
  const mu = m / (R * M1);

  const pRad = mu +
    P2 * Math.sin(2 * mu) +
    P3 * Math.sin(4 * mu) +
    P4 * Math.sin(6 * mu) +
    P5 * Math.sin(8 * mu);

  const pSin = Math.sin(pRad);
  const pSin2 = pSin * pSin;
  const pCos = Math.cos(pRad);
  const pTan = Math.tan(pRad);
  const pTan2 = pTan * pTan;
  const pTan4 = pTan2 * pTan2;

  const epSin = 1 - E * pSin2;
  const epSinSqrt = Math.sqrt(epSin);

  const n = R / epSinSqrt;
  const r = (1 - E) / epSin;
  const c = E_P2 * pCos * pCos;
  const c2 = c * c;

  const d = x / (n * K0);
  const d2 = d * d;
  const d3 = d2 * d;
  const d4 = d3 * d;
  const d5 = d4 * d;
  const d6 = d5 * d;

  const lat = pRad - (pTan / r) * (
    d2 / 2 -
    d4 / 24 * (5 + 3 * pTan2 + 10 * c - 4 * c2 - 9 * E_P2) +
    d6 / 720 * (61 + 90 * pTan2 + 298 * c + 45 * pTan4 - 252 * E_P2 - 3 * c2)
  );

  const lng = (
    d -
    d3 / 6 * (1 + 2 * pTan2 + c) +
    d5 / 120 * (5 - 2 * c + 28 * pTan2 - 3 * c2 + 8 * E_P2 + 24 * pTan4)
  ) / pCos;

  const centralMeridian = toRad((zone - 1) * 6 - 180 + 3);

  return { lat: toDeg(lat), lng: toDeg(lng + centralMeridian) };
}

/** Detect if coordinates are UTM (large numbers) vs lat/lng */
export function isUTM(x: number, y: number): boolean {
  return Math.abs(x) > 1000 || Math.abs(y) > 1000;
}

/** Auto-detect UTM zone from northing */
export function detectUTMZone(x: number, y: number): number {
  if (y > 9000000) return 22; // more northern Brazil
  return 23; // default Santos/SP
}

/** Convert array of UTM coords to LatLng */
export function convertCoordsToLatLng(
  coords: { x: number; y: number }[],
  zone?: number
): Map<string, LatLng> {
  const results = new Map<string, LatLng>();
  for (const c of coords) {
    if (c.x === 0 && c.y === 0) continue;
    const key = `${c.x},${c.y}`;
    if (results.has(key)) continue;
    if (isUTM(c.x, c.y)) {
      const z = zone || detectUTMZone(c.x, c.y);
      results.set(key, utmToLatLng(c.x, c.y, z, true));
    } else {
      results.set(key, { lat: c.y, lng: c.x });
    }
  }
  return results;
}
