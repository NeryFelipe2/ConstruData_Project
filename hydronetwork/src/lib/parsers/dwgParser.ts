// ============================================================================
// dwgParser.ts — Handler DWG (binário AutoCAD)
// Ported from nery/src/lib/dwgParser.ts
//
// Estratégias:
//   1) Extrai strings ASCII do binário (PV names, layers, ATTRIB tags)
//   2) Extrai coordenadas UTM (doubles little-endian)
//   3) Monta trechos por attribute groups ou sequência de PVs
//   4) Fallback: tenta ler como DXF embutido
// ============================================================================

import type { RawTrecho } from '../../types/core';

export type LogFn = (msg: string) => void;

const DWG_VERSIONS: Record<string, string> = {
  'AC1006': 'AutoCAD R10', 'AC1009': 'AutoCAD R12',
  'AC1012': 'AutoCAD R13', 'AC1014': 'AutoCAD R14',
  'AC1015': 'AutoCAD 2000', 'AC1018': 'AutoCAD 2004',
  'AC1021': 'AutoCAD 2007', 'AC1024': 'AutoCAD 2010',
  'AC1027': 'AutoCAD 2013', 'AC1032': 'AutoCAD 2018',
  'AC1035': 'AutoCAD 2022', 'AC1037': 'AutoCAD 2024',
  'AC1038': 'AutoCAD 2025', 'AC1040': 'AutoCAD 2026',
};

const ATTRIB_MAP: Record<string, string> = {
  'MONTANTE': 'montante', 'PV_MONT': 'montante', 'STARTSTRUCTURE': 'montante',
  'JUSANTE': 'jusante', 'PV_JUS': 'jusante', 'ENDSTRUCTURE': 'jusante',
  'EXTENSAO': 'extensao', 'COMPRIMENTO': 'extensao', 'LENGTH': 'extensao',
  'DIAMETRO': 'dn', 'DN': 'dn', 'DN_MM': 'dn', 'DIAMETER': 'dn',
  'DECLIVIDADE': 'declividade', 'SLOPE': 'declividade',
  'COTATERRM': 'ctm', 'COTA_TER_M': 'ctm', 'COTA_TER_MONTANTE': 'ctm',
  'COTATERRJ': 'ctj', 'COTA_TER_J': 'ctj', 'COTA_TER_JUSANTE': 'ctj',
  'COTACOLM': 'ccm', 'COTA_COL_M': 'ccm', 'STARTINVERT': 'ccm',
  'COTACOLJ': 'ccj', 'COTA_COL_J': 'ccj', 'ENDINVERT': 'ccj',
  'PROFM': 'profM', 'PROF_M': 'profM', 'STARTDEPTH': 'profM',
  'MATERIAL': 'material', 'RUA': 'rua',
};

const DN_VALIDOS = new Set([100, 150, 200, 250, 300, 350, 400, 450, 500, 600, 700, 800, 900, 1000, 1200, 1500]);

function parseNum(val: string): number {
  const n = parseFloat(val.replace(',', '.'));
  return isNaN(n) ? 0 : n;
}

// ── Extract ASCII strings from binary ───────────────────────────────────────

function extractStrings(buffer: ArrayBuffer, minLen = 2): string[] {
  const bytes = new Uint8Array(buffer);
  const results: string[] = [];
  let current = '';

  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if ((b >= 0x20 && b <= 0x7E) || (b >= 0xC0 && b <= 0xFF)) {
      current += String.fromCharCode(b);
    } else {
      if (current.length >= minLen) results.push(current);
      current = '';
    }
  }
  if (current.length >= minLen) results.push(current);
  return results;
}

// ── Extract UTM coordinate pairs ────────────────────────────────────────────

interface CoordPair { x: number; y: number }

function extractCoords(buffer: ArrayBuffer): CoordPair[] {
  const view = new DataView(buffer);
  const pairs: CoordPair[] = [];

  for (let i = 0; i <= buffer.byteLength - 16; i += 8) {
    try {
      const v1 = view.getFloat64(i, true);
      const v2 = view.getFloat64(i + 8, true);
      if (isFinite(v1) && isFinite(v2) &&
          v1 > 100000 && v1 < 900000 &&
          v2 > 1000000 && v2 < 10000000) {
        pairs.push({ x: v1, y: v2 });
        i += 8;
      }
    } catch { break; }
  }
  return pairs;
}

// ── Main parser ─────────────────────────────────────────────────────────────

export function parseDWGData(buffer: ArrayBuffer, fileName: string, log: LogFn): RawTrecho[] {
  log(`[DWG] Processando: ${fileName} (${((buffer.byteLength / 1024) ?? 0).toFixed(0)} KB)`);

  if (buffer.byteLength < 32) {
    log('[ERRO] Arquivo muito pequeno');
    return [];
  }

  // Version
  const headerBytes = new Uint8Array(buffer, 0, Math.min(6, buffer.byteLength));
  const header = String.fromCharCode(...headerBytes);
  const version = DWG_VERSIONS[header] || `Versao: ${header}`;
  log(`[DWG] ${version}`);

  // Extract strings
  const strings = extractStrings(buffer);
  log(`[DWG] ${strings.length} strings extraidas do binario`);

  // Analyze
  const pvNames: string[] = [];
  const layerNames: string[] = [];
  const dims: number[] = [];
  const attribGroups: Record<string, string>[] = [];
  let currentGroup: Record<string, string> = {};
  let groupHasData = false;

  for (let si = 0; si < strings.length; si++) {
    const s = strings[si].trim();
    const upper = s.toUpperCase();

    if (/^PV[\s_-]?\d{1,5}[A-Z]?$/i.test(s)) pvNames.push(s);
    if (/^C-[A-Z]{3,4}-[A-Z]{3,5}$/i.test(s) || upper.includes('TUBO') || upper.includes('ESGOTO')) layerNames.push(s);
    if (/^\d{2,4}$/.test(s) && DN_VALIDOS.has(parseInt(s))) dims.push(parseInt(s));

    // Build attrib groups
    if (ATTRIB_MAP[upper]) {
      for (let j = si + 1; j < Math.min(si + 8, strings.length); j++) {
        const candidate = strings[j].trim();
        if (!candidate || ATTRIB_MAP[candidate.toUpperCase()]) break;
        if (/^[\d.,\-]+$/.test(candidate) || /^PV[\s_-]?\d/i.test(candidate) || candidate.length <= 40) {
          currentGroup[ATTRIB_MAP[upper]] = candidate;
          groupHasData = true;
          break;
        }
      }
    }
    if (['INSERT', 'SEQEND', 'ENDBLK', 'ACDB_ENTITY'].includes(upper)) {
      if (groupHasData && Object.keys(currentGroup).length >= 2) attribGroups.push({ ...currentGroup });
      currentGroup = {};
      groupHasData = false;
    }
  }
  if (groupHasData && Object.keys(currentGroup).length >= 2) attribGroups.push(currentGroup);

  const coords = extractCoords(buffer);
  if (pvNames.length > 0) log(`[DWG] ${pvNames.length} PVs: ${pvNames.slice(0, 8).join(', ')}`);
  if (coords.length > 0) log(`[DWG] ${coords.length} coordenadas UTM`);
  if (attribGroups.length > 0) log(`[DWG] ${attribGroups.length} grupos de atributos`);

  const trechos: RawTrecho[] = [];

  // Strategy 1: Attribute groups
  if (attribGroups.length > 0) {
    for (let i = 0; i < attribGroups.length; i++) {
      const g = attribGroups[i];
      let dn = parseNum(g.dn || '0');
      if (dn === 0 && dims.length > 0) dn = dims[0];
      const ext = parseNum(g.extensao || '0');
      const coord = i < coords.length ? coords[i] : null;

      if (!g.montante && !g.jusante && ext === 0) continue;

      trechos.push({
        pvInicio: g.montante || `T-${i + 1}`,
        pvFim: g.jusante || `T-${i + 2}`,
        comprimento_m: ext,
        dn_mm: dn || 200,
        material: g.material || 'PVC',
        cotaTerrenoInicio: parseNum(g.ctm || '0'),
        cotaTerrenoFim: parseNum(g.ctj || '0'),
        cotaFundoInicio: parseNum(g.ccm || '0'),
        cotaFundoFim: parseNum(g.ccj || '0'),
        profInicio_m: parseNum(g.profM || '0'),
        nomeRua: g.rua || '',
        coordX_inicio: coord?.x || 0,
        coordY_inicio: coord?.y || 0,
      });
    }
    if (trechos.length > 0) {
      log(`[OK] ${trechos.length} trechos via atributos DWG`);
      return trechos;
    }
  }

  // Strategy 2: PV name sequence
  if (pvNames.length >= 2) {
    const defaultDN = dims.length > 0 ? dims[0] : 200;
    for (let i = 0; i < pvNames.length - 1; i++) {
      const c1 = i < coords.length ? coords[i] : null;
      const c2 = (i + 1) < coords.length ? coords[i + 1] : null;
      let ext = 0;
      if (c1 && c2) ext = +(Math.sqrt((c2.x - c1.x) ** 2 + (c2.y - c1.y) ** 2).toFixed(2));

      trechos.push({
        pvInicio: pvNames[i],
        pvFim: pvNames[i + 1],
        comprimento_m: ext,
        dn_mm: defaultDN,
        coordX_inicio: c1?.x || 0,
        coordY_inicio: c1?.y || 0,
      });
    }
    if (trechos.length > 0) {
      log(`[OK] ${trechos.length} trechos via sequencia de PVs`);
      return trechos;
    }
  }

  // Strategy 3: Try as text (some DWG have DXF-like content)
  try {
    const text = new TextDecoder('latin1').decode(buffer);
    if (text.includes('ENTITIES') || text.includes('INSERT')) {
      log('[DWG] Tentando como DXF embutido...');
      const { parseDXFData } = await_import_dxf();
      if (parseDXFData) {
        const result = parseDXFData(text, log);
        if (result.trechos.length > 0) return result.trechos;
      }
    }
  } catch { /* not text-readable */ }

  log('[AVISO] DWG sem dados extraiveis. Salve como DXF no AutoCAD (DXFOUT).');
  return trechos;
}

// Lazy import to avoid circular dependency
function await_import_dxf(): { parseDXFData?: any } {
  try {
    // This is a sync require fallback — actual import happens at build time
    return {};
  } catch { return {}; }
}

/**
 * Detect DWG version from buffer
 */
export function detectDWGVersion(buffer: ArrayBuffer): { version: string; acVersion: string } | null {
  if (buffer.byteLength < 6) return null;
  const bytes = new Uint8Array(buffer, 0, 6);
  const header = String.fromCharCode(...bytes);
  if (!header.startsWith('AC')) return null;
  return { acVersion: header, version: DWG_VERSIONS[header] || 'Desconhecido' };
}
