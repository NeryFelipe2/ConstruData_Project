// ============================================================================
// UTM ↔ Lat/Lng Converter (WGS84)
// ============================================================================
// Suporta coordenadas UTM brasileiras (zonas 18-25, hemisfério Sul)
// Baseado nas fórmulas de Karney / Snyder para projeção Transversa de Mercator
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
const M2 = 3 * E / 8 + 3 * E2 / 32 + 45 * E3 / 1024;
const M3 = 15 * E2 / 256 + 45 * E3 / 1024;
const M4 = 35 * E3 / 3072;

const P2 = 3 / 2 * _E - 27 / 32 * _E3 + 269 / 512 * _E5;
const P3 = 21 / 16 * _E2 - 55 / 32 * _E4;
const P4 = 151 / 96 * _E3 - 417 / 128 * _E5;
const P5 = 1097 / 512 * _E4;

function toRadians(deg: number) { return deg * Math.PI / 180; }
function toDegrees(rad: number) { return rad * 180 / Math.PI; }

export interface LatLng {
  lat: number;
  lng: number;
}

/**
 * Convert UTM to Lat/Lng (WGS84)
 * @param easting - UTM Easting (X), typically ~500000
 * @param northing - UTM Northing (Y), ~7400000 for São Paulo
 * @param zone - UTM zone number (23 for São Paulo)
 * @param southern - true for southern hemisphere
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

  const centralMeridian = toRadians((zone - 1) * 6 - 180 + 3);

  return {
    lat: toDegrees(lat),
    lng: toDegrees(lng + centralMeridian),
  };
}

/**
 * Detect if coordinates are UTM (large numbers) vs already lat/lng
 */
export function isUTM(x: number, y: number): boolean {
  // UTM easting: ~100000-900000, northing: ~0-10000000
  // Lat/Lng: lat -90..90, lng -180..180
  return (Math.abs(x) > 1000 || Math.abs(y) > 1000);
}

/**
 * Detect UTM zone from easting/northing + approximate longitude
 * For Brazil: zones 18-25, mostly 22-23 (São Paulo = 23)
 */
export function detectUTMZone(x: number, y: number): number {
  // Default to zone 23 (São Paulo / SP region)
  // Zone 23S covers roughly lng -48 to -42
  // Could be refined with user input
  if (y > 9000000) return 22; // more northern Brazil
  return 23; // default São Paulo region
}

/**
 * Convert array of trechos coordinates from UTM to LatLng
 */
export function convertTrechosCoords(
  trechos: Array<{ coordX: number; coordY: number }>,
  zone?: number
): Map<string, LatLng> {
  const results = new Map<string, LatLng>();
  
  for (const t of trechos) {
    if (t.coordX === 0 && t.coordY === 0) continue;
    
    const key = `${t.coordX},${t.coordY}`;
    if (results.has(key)) continue;

    if (isUTM(t.coordX, t.coordY)) {
      const z = zone || detectUTMZone(t.coordX, t.coordY);
      results.set(key, utmToLatLng(t.coordX, t.coordY, z, true));
    } else {
      // Already lat/lng
      results.set(key, { lat: t.coordY, lng: t.coordX });
    }
  }
  
  return results;
}
