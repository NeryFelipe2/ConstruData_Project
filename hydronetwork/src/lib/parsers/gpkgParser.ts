// ============================================================================
// gpkgParser.ts — Parser GeoPackage (.gpkg) via sql.js (SQLite WASM)
//
// GeoPackage is an OGC standard built on SQLite with spatial extensions.
// This parser reads feature tables, decodes GPKG geometry binary (header + WKB),
// and maps columns to RawTrecho[] using the same alias system as shpParser.
// ============================================================================

import type { RawTrecho } from '../../types/core';

export type LogFn = (msg: string) => void;

// ── Column aliases (same as shpParser) ──────────────────────────────────────

function normalize(s: any): string {
  if (s == null) return '';
  return String(s).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '_');
}

function parseNum(val: any): number {
  if (val == null) return 0;
  const n = parseFloat(String(val).replace(',', '.'));
  return isNaN(n) ? 0 : n;
}

const MAPA_COLUNAS: [string, string[]][] = [
  ['Montante',    ['montante', 'pv_montante', 'pv_mont', 'mont', 'from_node', 'start', 'name', 'nome', 'id']],
  ['Jusante',     ['jusante', 'pv_jusante', 'pv_jus', 'jus', 'to_node', 'end']],
  ['Extensao',    ['extensao', 'comprimento', 'ext', 'length', 'shape_len', 'comp']],
  ['Diametro',    ['diametro', 'dn', 'diam', 'diameter']],
  ['Material',    ['material', 'mat', 'tipo_tubo']],
  ['Declividade', ['declividade', 'decliv', 'slope']],
  ['Cota_Ter_M',  ['ct_mont', 'cota_ter_m', 'cota_terreno_montante']],
  ['Cota_Ter_J',  ['ct_jus', 'cota_ter_j', 'cota_terreno_jusante']],
  ['Cota_Col_M',  ['cf_mont', 'cota_col_m', 'cota_fundo_montante']],
  ['Cota_Col_J',  ['cf_jus', 'cota_col_j', 'cota_fundo_jusante']],
  ['Prof_Col_M',  ['prof', 'profundidade', 'prof_m', 'depth']],
  ['Nome_Rua',    ['nome_rua', 'rua', 'logradouro', 'street']],
  ['Vazao',       ['vazao', 'q', 'flow']],
];

function mapProperties(props: Record<string, any>): Record<string, any> {
  const keys = Object.keys(props);
  const normKeys = keys.map(k => normalize(k));
  const mapped: Record<string, any> = {};

  for (const [canonico, variantes] of MAPA_COLUNAS) {
    for (const v of variantes) {
      const vn = normalize(v);
      for (let i = 0; i < normKeys.length; i++) {
        if (normKeys[i] === vn || normKeys[i].includes(vn) || vn.includes(normKeys[i])) {
          if (!(canonico in mapped)) mapped[canonico] = props[keys[i]];
        }
      }
    }
  }
  return mapped;
}

// ── WKB / GPKG Geometry parsing ─────────────────────────────────────────────

interface ParsedGeometry {
  type: 'Point' | 'LineString' | 'MultiLineString' | 'Unknown';
  coordinates: number[][] | number[][][] | number[];
}

/**
 * Parse GPKG Binary Header and extract the WKB payload.
 *
 * GPKG Binary Header layout:
 *   bytes 0-1:  magic "GP" (0x47, 0x50)
 *   byte  2:    version
 *   byte  3:    flags
 *     bits 1-3 of flags: envelope indicator
 *       0 = no envelope (0 extra bytes)
 *       1 = xy          (32 bytes: minx, maxx, miny, maxy)
 *       2 = xyz         (48 bytes: minx, maxx, miny, maxy, minz, maxz)
 *       3 = xym         (48 bytes: minx, maxx, miny, maxy, minm, maxm)
 *       4 = xyzm        (64 bytes: minx, maxx, miny, maxy, minz, maxz, minm, maxm)
 *     bit 0: byte order for header (0=big, 1=little)
 *   bytes 4-7:  srs_id (4 bytes, uses header byte order)
 *   bytes 8+:   envelope (variable), then WKB
 */
function parseGpkgGeometry(data: Uint8Array): ParsedGeometry | null {
  if (!data || data.length < 8) return null;

  // Check magic bytes "GP"
  if (data[0] !== 0x47 || data[1] !== 0x50) {
    // Not a GPKG geometry header — try parsing as raw WKB
    return parseWKB(data, 0);
  }

  const flags = data[3];
  const envelopeIndicator = (flags >> 1) & 0x07;

  // Envelope sizes in bytes
  const envelopeSizes: Record<number, number> = {
    0: 0,
    1: 32,  // 4 doubles: minx, maxx, miny, maxy
    2: 48,  // 6 doubles: + minz, maxz
    3: 48,  // 6 doubles: + minm, maxm
    4: 64,  // 8 doubles: + minz, maxz, minm, maxm
  };

  const envelopeSize = envelopeSizes[envelopeIndicator] ?? 0;
  const wkbOffset = 8 + envelopeSize;

  if (wkbOffset >= data.length) return null;

  return parseWKB(data, wkbOffset);
}

/**
 * Parse standard WKB (Well-Known Binary) geometry starting at offset.
 * Handles both big-endian (0) and little-endian (1) byte orders.
 */
function parseWKB(data: Uint8Array, offset: number): ParsedGeometry | null {
  if (offset + 5 > data.length) return null;

  const byteOrder = data[offset]; // 0 = big-endian, 1 = little-endian
  const littleEndian = byteOrder === 1;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);

  const geomType = view.getUint32(offset + 1, littleEndian);
  // Mask off high bits for EWKB (SRID flags etc): type is in lower 8 bits for standard types
  const baseType = geomType & 0xFF;

  let pos = offset + 5;

  if (baseType === 1) {
    // Point: x, y
    if (pos + 16 > data.length) return null;
    const x = view.getFloat64(pos, littleEndian); pos += 8;
    const y = view.getFloat64(pos, littleEndian); pos += 8;
    return { type: 'Point', coordinates: [x, y] };
  }

  if (baseType === 2) {
    // LineString: numPoints, then x,y pairs
    if (pos + 4 > data.length) return null;
    const numPoints = view.getUint32(pos, littleEndian); pos += 4;
    const coords: number[][] = [];
    for (let i = 0; i < numPoints; i++) {
      if (pos + 16 > data.length) break;
      const x = view.getFloat64(pos, littleEndian); pos += 8;
      const y = view.getFloat64(pos, littleEndian); pos += 8;
      // Skip Z/M if present (geomType > 1000)
      if (geomType >= 1000 && geomType < 2000) { pos += 8; } // Z
      if (geomType >= 2000 && geomType < 3000) { pos += 8; } // M
      if (geomType >= 3000) { pos += 16; } // ZM
      coords.push([x, y]);
    }
    return { type: 'LineString', coordinates: coords };
  }

  if (baseType === 5) {
    // MultiLineString: numLines, then each is a full WKB LineString
    if (pos + 4 > data.length) return null;
    const numLines = view.getUint32(pos, littleEndian); pos += 4;
    const allLines: number[][][] = [];
    for (let l = 0; l < numLines; l++) {
      const sub = parseWKB(data, pos);
      if (sub && sub.type === 'LineString') {
        allLines.push(sub.coordinates as number[][]);
        // Advance pos past this sub-geometry
        // Re-calculate: 5 (header) + 4 (numPoints) + numPoints * 16
        const subNumPoints = (sub.coordinates as number[][]).length;
        pos += 5 + 4 + subNumPoints * 16;
        // Adjust for Z/M
        const subByteOrder2 = data[pos - 5 - 4 - subNumPoints * 16];
        const subLe = subByteOrder2 === 1;
        const subType = view.getUint32(pos - 5 - 4 - subNumPoints * 16 + 1, subLe);
        if (subType >= 1000 && subType < 2000) pos += subNumPoints * 8;
        if (subType >= 2000 && subType < 3000) pos += subNumPoints * 8;
        if (subType >= 3000) pos += subNumPoints * 16;
      } else {
        break;
      }
    }
    return { type: 'MultiLineString', coordinates: allLines };
  }

  return { type: 'Unknown', coordinates: [] };
}

// ── Main parser ─────────────────────────────────────────────────────────────

/**
 * Parse GeoPackage (.gpkg) file — SQLite-based spatial format.
 * Uses sql.js (SQLite compiled to WASM) to read the database.
 */
export async function parseGPKGData(
  buffer: ArrayBuffer,
  fileName: string,
  log: LogFn = () => {}
): Promise<RawTrecho[]> {
  log(`[GPKG] Lendo GeoPackage: ${fileName}`);

  // 1. Dynamic import sql.js
  let SQL: any;
  try {
    const initSqlJs = (await import('sql.js')).default;
    try {
      // Try loading WASM from public dir first
      SQL = await initSqlJs({
        locateFile: (file: string) => `/sql-wasm.wasm`,
      });
    } catch {
      // Fallback: try CDN
      log('[GPKG] WASM local nao encontrado, tentando CDN...');
      SQL = await initSqlJs({
        locateFile: (file: string) => `https://sql.js.org/dist/${file}`,
      });
    }
  } catch (err: any) {
    log(`[ERRO] Falha ao carregar sql.js: ${err.message}`);
    throw new Error(
      'Falha ao carregar sql.js (SQLite WASM). ' +
      'Instale com: npm install sql.js e copie sql-wasm.wasm para public/'
    );
  }

  // 2. Open database from ArrayBuffer
  let db: any;
  try {
    db = new SQL.Database(new Uint8Array(buffer));
  } catch (err: any) {
    log(`[ERRO] Arquivo nao e um SQLite valido: ${err.message}`);
    throw new Error('Arquivo nao e um GeoPackage/SQLite valido.');
  }

  try {
    // 3. Find feature tables from gpkg_contents
    let featureTables: { tableName: string; srsId: number }[] = [];
    try {
      const contentsResult = db.exec(
        "SELECT table_name, srs_id FROM gpkg_contents WHERE data_type = 'features'"
      );
      if (contentsResult.length > 0) {
        const rows = contentsResult[0].values as any[][];
        featureTables = rows.map((r: any[]) => ({
          tableName: String(r[0]),
          srsId: Number(r[1]) || 0,
        }));
      }
    } catch {
      // gpkg_contents might not exist — scan for tables with geometry columns
      log('[GPKG] gpkg_contents nao encontrada, procurando tabelas com geometria...');
    }

    if (featureTables.length === 0) {
      // Fallback: list all user tables and check for blob columns
      const tablesResult = db.exec(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'gpkg_%' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'rtree_%'"
      );
      if (tablesResult.length > 0) {
        featureTables = (tablesResult[0].values as any[][]).map((r: any[]) => ({
          tableName: String(r[0]),
          srsId: 0,
        }));
      }
    }

    if (featureTables.length === 0) {
      log('[ERRO] Nenhuma tabela de features encontrada no GeoPackage');
      throw new Error('GeoPackage sem tabelas de features');
    }

    log(`[GPKG] ${featureTables.length} tabela(s) de features: ${featureTables.map(t => t.tableName).join(', ')}`);

    // Read geometry column names from gpkg_geometry_columns
    const geomColumnMap: Record<string, string> = {};
    try {
      const geomColResult = db.exec(
        "SELECT table_name, column_name FROM gpkg_geometry_columns"
      );
      if (geomColResult.length > 0) {
        for (const row of geomColResult[0].values as any[][]) {
          geomColumnMap[String(row[0])] = String(row[1]);
        }
      }
    } catch {
      // Not critical — we'll auto-detect geometry columns
    }

    // 4. For each feature table, query all rows
    const trechos: RawTrecho[] = [];
    let featureCount = 0;

    for (const { tableName } of featureTables) {
      let result: any[];
      try {
        result = db.exec(`SELECT * FROM "${tableName}"`);
      } catch (err: any) {
        log(`[AVISO] Erro ao ler tabela ${tableName}: ${err.message}`);
        continue;
      }

      if (result.length === 0) continue;

      const columns: string[] = result[0].columns;
      const rows: any[][] = result[0].values;
      const geomColName = geomColumnMap[tableName] || detectGeometryColumn(columns);

      log(`[GPKG] Tabela "${tableName}": ${rows.length} registros, ${columns.length} colunas`);
      if (columns.length > 0) {
        const sampleCols = columns.filter(c => c !== geomColName).slice(0, 15);
        log(`[GPKG] Colunas: ${sampleCols.join(', ')}${geomColName ? ` + geom(${geomColName})` : ''}`);
      }

      const geomColIdx = geomColName ? columns.indexOf(geomColName) : -1;

      for (const row of rows) {
        featureCount++;

        // Build properties object (excluding geometry column)
        const props: Record<string, any> = {};
        for (let c = 0; c < columns.length; c++) {
          if (c === geomColIdx) continue;
          props[columns[c]] = row[c];
        }

        const mapped = mapProperties(props);

        // Parse geometry
        let coordX = 0, coordY = 0, coordXFim = 0, coordYFim = 0;
        let extensao = parseNum(mapped.Extensao);

        if (geomColIdx >= 0 && row[geomColIdx]) {
          const geomData = row[geomColIdx] as Uint8Array;
          const geom = parseGpkgGeometry(geomData);

          if (geom) {
            if (geom.type === 'LineString') {
              const coords = geom.coordinates as number[][];
              if (coords.length >= 2) {
                coordX = coords[0][0];
                coordY = coords[0][1];
                coordXFim = coords[coords.length - 1][0];
                coordYFim = coords[coords.length - 1][1];
                if (extensao === 0) {
                  let len = 0;
                  for (let i = 1; i < coords.length; i++) {
                    const dx = coords[i][0] - coords[i - 1][0];
                    const dy = coords[i][1] - coords[i - 1][1];
                    len += Math.sqrt(dx * dx + dy * dy);
                  }
                  extensao = +(len.toFixed(2));
                }
              }
            } else if (geom.type === 'MultiLineString') {
              const lines = geom.coordinates as number[][][];
              if (lines.length > 0 && lines[0].length >= 2) {
                coordX = lines[0][0][0];
                coordY = lines[0][0][1];
                const lastLine = lines[lines.length - 1];
                coordXFim = lastLine[lastLine.length - 1][0];
                coordYFim = lastLine[lastLine.length - 1][1];
                if (extensao === 0) {
                  let len = 0;
                  for (const line of lines) {
                    for (let i = 1; i < line.length; i++) {
                      const dx = line[i][0] - line[i - 1][0];
                      const dy = line[i][1] - line[i - 1][1];
                      len += Math.sqrt(dx * dx + dy * dy);
                    }
                  }
                  extensao = +(len.toFixed(2));
                }
              }
            } else if (geom.type === 'Point') {
              const pt = geom.coordinates as number[];
              coordX = pt[0];
              coordY = pt[1];
            }
          }
        }

        const ctM = parseNum(mapped.Cota_Ter_M);
        const ctJ = parseNum(mapped.Cota_Ter_J);
        const cfM = parseNum(mapped.Cota_Col_M);
        const cfJ = parseNum(mapped.Cota_Col_J);
        let prof = parseNum(mapped.Prof_Col_M);
        if (prof === 0 && ctM > 0 && cfM > 0) prof = ctM - cfM;

        let dn = parseNum(mapped.Diametro);
        if (dn > 2 && dn <= 3000) { /* keep mm */ }
        else if (dn > 0 && dn <= 2) dn = Math.round(dn * 1000);
        else dn = 200;

        trechos.push({
          pvInicio: String(mapped.Montante || `PV-${featureCount}`).trim(),
          pvFim: String(mapped.Jusante || `PV-${featureCount + 1}`).trim(),
          comprimento_m: extensao,
          dn_mm: dn,
          material: String(mapped.Material || 'PVC').trim(),
          cotaTerrenoInicio: ctM,
          cotaTerrenoFim: ctJ,
          cotaFundoInicio: cfM,
          cotaFundoFim: cfJ,
          profInicio_m: prof,
          nomeRua: String(mapped.Nome_Rua || '').trim(),
          coordX_inicio: coordX,
          coordY_inicio: coordY,
          coordX_fim: coordXFim,
          coordY_fim: coordYFim,
        });
      }
    }

    log(`[OK] ${featureCount} features → ${trechos.length} trechos`);
    return trechos;
  } finally {
    db.close();
  }
}

/**
 * Auto-detect which column holds geometry data based on common naming patterns.
 */
function detectGeometryColumn(columns: string[]): string {
  const geomNames = ['geom', 'geometry', 'the_geom', 'shape', 'wkb_geometry', 'ogc_geom'];
  const lower = columns.map(c => c.toLowerCase());
  for (const name of geomNames) {
    const idx = lower.indexOf(name);
    if (idx >= 0) return columns[idx];
  }
  // Fallback: return empty (no geometry column detected)
  return '';
}
