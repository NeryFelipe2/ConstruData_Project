// ============================================================================
// PARSER DXF — ProSaneamento XDATA + Civil 3D
// ============================================================================
// O dxf-parser (npm) NÃO lê XDATA (codes 1000-1071).
// Este parser faz duas passadas:
//   1) dxf-parser para geometria e layers
//   2) Scanner raw para XDATA (PH_DATIDN, PH_DATCNX, PH_DATTUB, PS_DATRUA)
// ============================================================================

import DxfParser from 'dxf-parser';
import type { TrechoRede, LogEntry } from './engineeringTypes';

type LogFn = (level: LogEntry['level'], module: string, message: string) => void;

// ── Raw XDATA structures from ProSaneamento ─────────────────────────────────

interface PH_DATIDN_Group {
  value: number;    // valor numérico (P.I. = número PV, C.T. = cota terreno, C.F. = cota fundo, P.F. = profundidade)
  label: string;    // "P.I. ", "C.T. ", "C.F. ", "P.F. "
}

interface RawPVData {
  handle: string;
  layer: string;
  x: number;
  y: number;
  z: number;
  blockName: string;
  scaleX: number;
  // PH_DATIDN groups
  idnGroups: PH_DATIDN_Group[];
  // PH_DATCNX
  cnxType: string;       // "PI", "PV", "PE", "TL"
  cnxDN: string;         // "100", "150"
  cnxDepths: number[];   // profundidades
  cnxCotaTer: number;    // última 1040 de PH_DATCNX = cota terreno
  // PS_DATRUA
  nomeRua: string;
  // PS_VAZADD
  vazaoAdd: number;
}

interface RawTuboData {
  handle: string;
  layer: string;
  vertices: Array<{ x: number; y: number }>;
  lineWidth: number;
  // PH_DATTUB
  material: string;
  dn: string;
  dnNum: number;
  // PS_DATRUA
  nomeRua: string;
  // PIC_XDTGEN
  numOSE: string;
  // Handle refs to PVs (1005 codes in PH_DATTUB)
  handleMontante: string;
  handleJusante: string;
}

// ── Raw DXF Text Scanner ────────────────────────────────────────────────────
// Scans DXF text line by line to extract entities + XDATA

function scanRawDXF(text: string, log: LogFn): { pvs: RawPVData[]; tubos: RawTuboData[] } {
  const lines = text.split(/\r?\n/);
  const pvs: RawPVData[] = [];
  const tubos: RawTuboData[] = [];

  let i = 0;
  const total = lines.length;

  function readCode(): { code: number; value: string } | null {
    if (i >= total - 1) return null;
    const code = parseInt(lines[i].trim(), 10);
    const value = lines[i + 1]?.trim() ?? '';
    i += 2;
    return { code, value };
  }

  function peekCode(): number {
    if (i >= total) return -1;
    return parseInt(lines[i].trim(), 10);
  }

  // Find ENTITIES section
  while (i < total) {
    const line = lines[i].trim();
    if (line === 'ENTITIES') break;
    i++;
  }
  if (i >= total) {
    log('WARNING', 'Raw Scanner', 'Seção ENTITIES não encontrada');
    return { pvs, tubos };
  }
  i++; // skip ENTITIES

  // Scan entities
  while (i < total) {
    const pair = readCode();
    if (!pair) break;

    // End of ENTITIES section
    if (pair.code === 0 && pair.value === 'ENDSEC') break;

    // ── INSERT entity ──
    if (pair.code === 0 && pair.value === 'INSERT') {
      const pv: RawPVData = {
        handle: '', layer: '', x: 0, y: 0, z: 0, blockName: '', scaleX: 1,
        idnGroups: [], cnxType: '', cnxDN: '', cnxDepths: [], cnxCotaTer: 0,
        nomeRua: '', vazaoAdd: 0,
      };

      // Read entity properties until next entity (code 0) or XDATA (code 1001)
      while (i < total) {
        const code = peekCode();
        if (code === 0) break; // next entity
        
        const p = readCode();
        if (!p) break;

        if (p.code === 5) pv.handle = p.value;
        else if (p.code === 8) pv.layer = p.value;
        else if (p.code === 2) pv.blockName = p.value;
        else if (p.code === 10) pv.x = parseFloat(p.value) || 0;
        else if (p.code === 20) pv.y = parseFloat(p.value) || 0;
        else if (p.code === 30) pv.z = parseFloat(p.value) || 0;
        else if (p.code === 41) pv.scaleX = parseFloat(p.value) || 1;

        // ── XDATA: PH_DATIDN ──
        else if (p.code === 1001 && p.value === 'PH_DATIDN') {
          // Read groups: { 1040:value, 1000:label, 1000:?, 1070:..., 1005:... }
          while (i < total) {
            const xc = peekCode();
            if (xc === 0 || (xc === 1001)) break;
            const xp = readCode();
            if (!xp) break;

            if (xp.code === 1002 && xp.value === '{') {
              // Start of a group
              const grp: PH_DATIDN_Group = { value: 0, label: '' };
              while (i < total) {
                const gc = peekCode();
                if (gc === 1002) { readCode(); break; } // closing }
                if (gc === 0 || gc === 1001) break;
                const gp = readCode();
                if (!gp) break;
                if (gp.code === 1040) grp.value = parseFloat(gp.value) || 0;
                else if (gp.code === 1000 && !grp.label) grp.label = gp.value.trim();
              }
              if (grp.label) pv.idnGroups.push(grp);
            }
          }
        }

        // ── XDATA: PH_DATCNX ──
        else if (p.code === 1001 && p.value === 'PH_DATCNX') {
          while (i < total) {
            const xc = peekCode();
            if (xc === 0 || xc === 1001) break;
            const xp = readCode();
            if (!xp) break;
            if (xp.code === 1000 && !pv.cnxType) pv.cnxType = xp.value;
            else if (xp.code === 1000 && !pv.cnxDN) pv.cnxDN = xp.value;
            else if (xp.code === 1040) pv.cnxDepths.push(parseFloat(xp.value) || 0);
          }
          // Last 1040 in PH_DATCNX is typically cota terreno
          if (pv.cnxDepths.length > 0) {
            pv.cnxCotaTer = pv.cnxDepths[pv.cnxDepths.length - 1];
          }
        }

        // ── XDATA: PS_DATRUA ──
        else if (p.code === 1001 && p.value === 'PS_DATRUA') {
          while (i < total) {
            const xc = peekCode();
            if (xc === 0 || xc === 1001) break;
            const xp = readCode();
            if (!xp) break;
            if (xp.code === 1000 && xp.value && !pv.nomeRua) pv.nomeRua = xp.value;
          }
        }

        // ── XDATA: PS_VAZADD ──
        else if (p.code === 1001 && p.value === 'PS_VAZADD') {
          while (i < total) {
            const xc = peekCode();
            if (xc === 0 || xc === 1001) break;
            const xp = readCode();
            if (!xp) break;
            if (xp.code === 1040) pv.vazaoAdd = parseFloat(xp.value) || 0;
          }
        }

        // ── Skip unknown XDATA apps ──
        else if (p.code === 1001) {
          while (i < total) {
            const xc = peekCode();
            if (xc === 0 || xc === 1001) break;
            readCode();
          }
        }
      }

      // Only keep PVs that have ProSaneamento data
      if (pv.idnGroups.length > 0 || pv.cnxType) {
        pvs.push(pv);
      }
    }

    // ── LWPOLYLINE entity ──
    else if (pair.code === 0 && pair.value === 'LWPOLYLINE') {
      const tubo: RawTuboData = {
        handle: '', layer: '', vertices: [], lineWidth: 0,
        material: '', dn: '', dnNum: 0, nomeRua: '', numOSE: '',
        handleMontante: '', handleJusante: '',
      };

      let vertexCount = 0;

      while (i < total) {
        const code = peekCode();
        if (code === 0) break;

        const p = readCode();
        if (!p) break;

        if (p.code === 5) tubo.handle = p.value;
        else if (p.code === 8) tubo.layer = p.value;
        else if (p.code === 90) vertexCount = parseInt(p.value) || 0;
        else if (p.code === 43) tubo.lineWidth = parseFloat(p.value) || 0;
        else if (p.code === 10) {
          // Start of vertex X — read Y next
          const vx = parseFloat(p.value) || 0;
          let vy = 0;
          if (peekCode() === 20) {
            const yp = readCode();
            if (yp) vy = parseFloat(yp.value) || 0;
          }
          tubo.vertices.push({ x: vx, y: vy });
        }

        // ── XDATA: PH_DATTUB ──
        else if (p.code === 1001 && p.value === 'PH_DATTUB') {
          const strings1000: string[] = [];
          const numbers1040: number[] = [];
          const numbers1070: number[] = [];
          const handles1005: string[] = [];

          while (i < total) {
            const xc = peekCode();
            if (xc === 0 || xc === 1001) break;
            const xp = readCode();
            if (!xp) break;
            if (xp.code === 1000) strings1000.push(xp.value);
            else if (xp.code === 1040) numbers1040.push(parseFloat(xp.value) || 0);
            else if (xp.code === 1070) numbers1070.push(parseInt(xp.value) || 0);
            else if (xp.code === 1071) { /* ignore */ }
            else if (xp.code === 1005) handles1005.push(xp.value);
          }

          // Parse PH_DATTUB structure:
          // 1000: material name (e.g. "Tubo PVC")
          // 1070: tipo (0/1)
          // 1040: comprimento mín
          // 1070: ?
          // 1000: DN string (e.g. "200")
          // 1070: ?
          // 1040: DN float, 1040: DN float
          // 1070: ?
          // 1000: layer name
          // 1040: coef rugosidade
          // 1040: coef
          // 1070: ?
          // 1070: ?
          // 1040: ? (-1.0)
          // 1071: ?
          // 1000: ?
          // 1005: handle montante
          // 1005: handle jusante
          // 1040: ?, 1040: ?

          if (strings1000.length > 0) tubo.material = strings1000[0]; // "Tubo PVC"
          // DN is in strings as "200" or in numbers
          for (const s of strings1000) {
            const num = parseInt(s);
            if (num >= 50 && num <= 3000) {
              tubo.dn = s;
              tubo.dnNum = num;
              break;
            }
          }
          // Fallback: check 1040 values for DN
          if (tubo.dnNum === 0) {
            for (const n of numbers1040) {
              if (n >= 50 && n <= 3000) {
                tubo.dnNum = n;
                tubo.dn = String(n);
                break;
              }
            }
          }
          // Handle references: first = montante, second = jusante
          if (handles1005.length >= 2) {
            tubo.handleMontante = handles1005[0];
            tubo.handleJusante = handles1005[1];
          }
        }

        // ── XDATA: PS_DATRUA ──
        else if (p.code === 1001 && p.value === 'PS_DATRUA') {
          while (i < total) {
            const xc = peekCode();
            if (xc === 0 || xc === 1001) break;
            const xp = readCode();
            if (!xp) break;
            if (xp.code === 1000 && xp.value && !tubo.nomeRua) tubo.nomeRua = xp.value;
          }
        }

        // ── XDATA: PIC_XDTGEN ──
        else if (p.code === 1001 && p.value === 'PIC_XDTGEN') {
          while (i < total) {
            const xc = peekCode();
            if (xc === 0 || xc === 1001) break;
            const xp = readCode();
            if (!xp) break;
            if (xp.code === 1000 && xp.value.startsWith('NUM_OSE')) {
              // Next 1000 has the actual value
            } else if (xp.code === 1000 && xp.value.startsWith('NUM_OSE:')) {
              tubo.numOSE = xp.value.replace('NUM_OSE:', '').trim();
            }
          }
        }

        // ── Skip unknown XDATA ──
        else if (p.code === 1001) {
          while (i < total) {
            const xc = peekCode();
            if (xc === 0 || xc === 1001) break;
            readCode();
          }
        }
      }

      // Only keep tubes that have ProSaneamento data
      if (tubo.layer.toUpperCase().includes('TUBO') || tubo.handleMontante) {
        tubos.push(tubo);
      }
    }

    // ── Skip other entities ──
    // (just advance to next code 0)
  }

  log('INFO', 'Raw Scanner', `📊 Encontrados: ${pvs.length} PVs (INSERT com XDATA) + ${tubos.length} tubos (LWPOLYLINE com XDATA)`);
  return { pvs, tubos };
}

// ── Build PV Map from raw data ──────────────────────────────────────────────

interface PVInfo {
  name: string;
  number: number;
  x: number;
  y: number;
  cotaTerreno: number;
  cotaFundo: number;
  profundidade: number;
  type: string;
  handle: string;
  nomeRua: string;
}

function buildPVMap(rawPVs: RawPVData[], log: LogFn): Map<string, PVInfo> {
  const pvMap = new Map<string, PVInfo>();

  for (const raw of rawPVs) {
    let pvNumber = 0;
    let cotaTerreno = 0;
    let cotaFundo = 0;
    let profundidade = 0;

    for (const grp of raw.idnGroups) {
      const label = grp.label.toUpperCase().trim();
      if (label.startsWith('P.I')) pvNumber = grp.value;
      else if (label.startsWith('C.T')) cotaTerreno = grp.value;
      else if (label.startsWith('C.F')) cotaFundo = grp.value;
      else if (label.startsWith('P.F')) profundidade = grp.value;
    }

    // If no cota from IDN, try from DATCNX
    if (cotaTerreno === 0 && raw.cnxCotaTer !== 0) cotaTerreno = raw.cnxCotaTer;

    const pvType = raw.cnxType || 'PV';
    const name = pvNumber > 0 ? `${pvType}-${pvNumber}` : `${pvType}-${raw.handle}`;

    const pv: PVInfo = {
      name,
      number: pvNumber,
      x: raw.x,
      y: raw.y,
      cotaTerreno,
      cotaFundo,
      profundidade: profundidade || (cotaTerreno !== 0 && cotaFundo !== 0 ? Math.abs(cotaTerreno - cotaFundo) : 0),
      type: pvType,
      handle: raw.handle,
      nomeRua: raw.nomeRua,
    };

    pvMap.set(raw.handle, pv);
    log('DEBUG', 'PV Map', `${name} | CT=${cotaTerreno} | CF=${cotaFundo} | Prof=${pv.profundidade.toFixed(2)} | (${raw.x.toFixed(1)}, ${raw.y.toFixed(1)})`);
  }

  const withCT = [...pvMap.values()].filter(p => p.cotaTerreno !== 0).length;
  const withCF = [...pvMap.values()].filter(p => p.cotaFundo !== 0).length;
  log('INFO', 'PV Map', `✅ ${pvMap.size} PVs mapeados | ${withCT} com C.T. | ${withCF} com C.F.`);
  return pvMap;
}

// ── Build TrechoRede from tubes + PV map ────────────────────────────────────

function buildTrechosFromRaw(tubos: RawTuboData[], pvMap: Map<string, PVInfo>, log: LogFn): TrechoRede[] {
  const trechos: TrechoRede[] = [];
  let matched = 0;
  let unmatched = 0;
  let skipped = 0;

  for (const tubo of tubos) {
    const pvMont = pvMap.get(tubo.handleMontante);
    const pvJus = pvMap.get(tubo.handleJusante);

    const hasRealLink = !!(pvMont || pvJus);
    if (!hasRealLink && !tubo.handleMontante && !tubo.handleJusante) {
      // No handle references at all — skip this orphan tube
      skipped++;
      continue;
    }

    if (pvMont || pvJus) matched++;
    else unmatched++;

    // Calculate extension from vertices
    let extensao = 0;
    for (let j = 0; j < tubo.vertices.length - 1; j++) {
      const v1 = tubo.vertices[j];
      const v2 = tubo.vertices[j + 1];
      extensao += Math.sqrt((v2.x - v1.x) ** 2 + (v2.y - v1.y) ** 2);
    }

    const montante = pvMont?.name || `PT-${tubo.handle}A`;
    const jusante = pvJus?.name || `PT-${tubo.handle}B`;

    const cotaTerM = pvMont?.cotaTerreno || 0;
    const cotaTerJ = pvJus?.cotaTerreno || 0;
    const cotaFundoM = pvMont?.cotaFundo || 0;
    const cotaFundoJ = pvJus?.cotaFundo || 0;
    const profM = pvMont?.profundidade || 0;

    let dn = tubo.dnNum;
    if (dn > 2 && dn <= 3000) dn = dn / 1000; // mm → m
    if (dn === 0) dn = 0.15;

    let declividade = 0;
    if (extensao > 0 && cotaFundoM !== 0 && cotaFundoJ !== 0) {
      declividade = (cotaFundoM - cotaFundoJ) / extensao;
    }

    const nomeRua = tubo.nomeRua || pvMont?.nomeRua || pvJus?.nomeRua || '';
    
    // Use PV coordinates as primary, tube vertices as fallback
    const coordX = pvMont?.x || tubo.vertices[0]?.x || 0;
    const coordY = pvMont?.y || tubo.vertices[0]?.y || 0;
    const coordXJus = pvJus?.x || tubo.vertices[tubo.vertices.length - 1]?.x || 0;
    const coordYJus = pvJus?.y || tubo.vertices[tubo.vertices.length - 1]?.y || 0;

    trechos.push({
      montante,
      jusante,
      extensao: Math.round(extensao * 100) / 100,
      dn,
      material: tubo.material || 'PVC',
      cotaTerrenoMontante: cotaTerM,
      cotaTerrenoJusante: cotaTerJ,
      cotaFundoMontante: cotaFundoM,
      cotaFundoJusante: cotaFundoJ,
      profundidade: profM,
      declividade: Math.round(declividade * 10000) / 10000,
      tipoAcessorio: pvMont?.type || 'PV',
      nomeRua,
      coordX,
      coordY,
      coordXJusante: coordXJus,
      coordYJusante: coordYJus,
      vertices: tubo.vertices.length > 0 ? [...tubo.vertices] : undefined,
      vazaoM3s: 0,
      diametroCalculado: 0,
      vinculado: hasRealLink,
    });
  }

  log('INFO', 'Trechos', `✅ ${trechos.length} trechos | ${matched} com PV vinculado | ${unmatched} sem PV | ${skipped} órfãos ignorados`);
  return trechos;
}

// ── Fallback: Use dxf-parser for generic geometry ───────────────────────────

interface DxfEntity {
  type: string;
  layer?: string;
  vertices?: Array<{ x: number; y: number; z?: number }>;
  startPoint?: { x: number; y: number; z?: number };
  endPoint?: { x: number; y: number; z?: number };
  position?: { x: number; y: number; z?: number };
  text?: string;
  handle?: string;
  name?: string;
  attribs?: Array<{ tag: string; text: string }>;
  [key: string]: unknown;
}

interface DxfResult {
  entities?: DxfEntity[];
  tables?: {
    layer?: {
      layers?: Record<string, { name: string; color?: number; frozen?: boolean; off?: boolean }>;
    };
  };
}

const PIPE_LAYER_PATTERNS = [
  /TUBO/i, /REDE/i, /COLETOR/i, /ESGOTO/i, /PIPE/i, /SEWER/i,
  /^C-SSWR-PIPE/i, /^C-STRM-PIPE/i, /^AECC-PIPE/i,
  /TUBULA/i, /CONDUTO/i, /INTERCEPTOR/i, /EMISSARIO/i,
  /RAMAL/i, /LIGACAO/i,
];

const STRUCTURE_LAYER_PATTERNS = [
  /\bPV\b/i, /POCO/i, /POÇO/i, /MANHOLE/i, /CAIXA/i, /VISITA/i,
  /^C-SSWR-STRUC/i, /^AECC-STRUC/i, /PONTOS/i, /NODE/i,
];

function matchesPatterns(layer: string, patterns: RegExp[]): boolean {
  return patterns.some(p => p.test(layer));
}

function fallbackGeometryParse(dxfText: string, log: LogFn): TrechoRede[] {
  const parser = new DxfParser();
  let dxf: DxfResult;
  try {
    dxf = parser.parseSync(dxfText) as unknown as DxfResult;
  } catch (err) {
    log('ERROR', 'Fallback', `Erro dxf-parser: ${err}`);
    return [];
  }

  if (!dxf?.entities?.length) return [];

  const allLayers = new Set<string>();
  const entityCounts = new Map<string, number>();
  for (const ent of dxf.entities) {
    if (ent.layer) allLayers.add(ent.layer);
    entityCounts.set(ent.type, (entityCounts.get(ent.type) || 0) + 1);
  }

  log('INFO', 'Fallback', `📊 ${allLayers.size} layers | ${dxf.entities.length} entidades | Tipos: ${[...entityCounts.entries()].map(([k, v]) => `${k}(${v})`).join(', ')}`);
  log('INFO', 'Fallback', `📋 Layers: ${[...allLayers].slice(0, 20).join(', ')}`);

  // Extract geometry-only trechos from pipe layers
  const trechos: TrechoRede[] = [];
  let idx = 0;

  for (const ent of dxf.entities) {
    const layer = ent.layer || '';
    if (!matchesPatterns(layer, PIPE_LAYER_PATTERNS)) continue;

    const segments: Array<{ sx: number; sy: number; ex: number; ey: number }> = [];

    if (ent.type === 'LINE' && ent.startPoint && ent.endPoint) {
      segments.push({ sx: ent.startPoint.x, sy: ent.startPoint.y, ex: ent.endPoint.x, ey: ent.endPoint.y });
    } else if ((ent.type === 'LWPOLYLINE' || ent.type === 'POLYLINE') && ent.vertices && ent.vertices.length >= 2) {
      for (let j = 0; j < ent.vertices.length - 1; j++) {
        segments.push({ sx: ent.vertices[j].x, sy: ent.vertices[j].y, ex: ent.vertices[j + 1].x, ey: ent.vertices[j + 1].y });
      }
    }

    for (const seg of segments) {
      const ext = Math.sqrt((seg.ex - seg.sx) ** 2 + (seg.ey - seg.sy) ** 2);
      if (ext < 0.5) continue;
      idx++;
      trechos.push({
        montante: `PT-${idx}A`, jusante: `PT-${idx}B`,
        extensao: Math.round(ext * 100) / 100,
        dn: 0.15, material: 'PVC',
        cotaTerrenoMontante: 0, cotaTerrenoJusante: 0,
        cotaFundoMontante: 0, cotaFundoJusante: 0,
        profundidade: 0, declividade: 0,
        tipoAcessorio: 'PV', nomeRua: '',
        coordX: seg.sx, coordY: seg.sy,
        vazaoM3s: 0, diametroCalculado: 0,
      });
    }
  }

  return trechos;
}

// ══════════════════════════════════════════════════════════════════════════════
// MAIN PARSER
// ══════════════════════════════════════════════════════════════════════════════

export function parseDXFData(dxfText: string, log: LogFn): TrechoRede[] {
  log('INFO', 'Parser DXF', '🗺️ Iniciando leitura do arquivo DXF...');

  // Phase 1: Raw XDATA scan (ProSaneamento)
  log('INFO', 'Parser DXF', '🔍 Fase 1: Escaneando XDATA ProSaneamento (PH_DATIDN, PH_DATTUB, PS_DATRUA)...');
  const { pvs: rawPVs, tubos: rawTubos } = scanRawDXF(dxfText, log);

  if (rawPVs.length > 0 || rawTubos.length > 0) {
    // Phase 2: Build PV map
    log('INFO', 'Parser DXF', `🔍 Fase 2: Montando mapa de PVs...`);
    const pvMap = buildPVMap(rawPVs, log);

    // Phase 3: Build trechos
    log('INFO', 'Parser DXF', `🔍 Fase 3: Vinculando tubos → PVs via handles...`);
    const trechos = buildTrechosFromRaw(rawTubos, pvMap, log);

    if (trechos.length > 0) {
      const withCotas = trechos.filter(t => t.cotaTerrenoMontante !== 0 || t.cotaFundoMontante !== 0).length;
      const withRua = trechos.filter(t => t.nomeRua).length;
      log('SUCCESS', 'Parser DXF', `✅ ${trechos.length} trechos extraídos via XDATA ProSaneamento`);
      log('SUCCESS', 'Parser DXF', `📊 ${pvMap.size} PVs | ${withCotas} com cotas | ${withRua} com nome de rua`);
      return trechos;
    }
  }

  // Phase 4: Fallback to geometry parsing
  log('WARNING', 'Parser DXF', '⚠️ XDATA ProSaneamento não encontrado. Usando fallback geométrico...');
  const fallbackTrechos = fallbackGeometryParse(dxfText, log);

  if (fallbackTrechos.length > 0) {
    log('SUCCESS', 'Parser DXF', `✅ ${fallbackTrechos.length} trechos extraídos (geometria, sem cotas XDATA)`);
  } else {
    log('WARNING', 'Parser DXF', '⚠️ Nenhum trecho encontrado. Verifique layers e formato do DXF.');
    log('INFO', 'Parser DXF', '💡 Dicas: exporte como DXF no Civil 3D, ou use CSV via Report Manager');
  }

  return fallbackTrechos;
}

// ══════════════════════════════════════════════════════════════════════════════
// EXPORTED HELPERS
// ══════════════════════════════════════════════════════════════════════════════

export function getDXFLayers(dxfText: string): { name: string; isPipe: boolean; isStructure: boolean; entityCount: number }[] {
  const parser = new DxfParser();
  let dxf: DxfResult;
  try {
    dxf = parser.parseSync(dxfText) as unknown as DxfResult;
  } catch {
    return [];
  }

  const layerCounts = new Map<string, number>();
  for (const ent of (dxf.entities || [])) {
    const l = ent.layer || '0';
    layerCounts.set(l, (layerCounts.get(l) || 0) + 1);
  }

  return [...layerCounts.entries()].map(([name, count]) => ({
    name,
    isPipe: matchesPatterns(name, PIPE_LAYER_PATTERNS),
    isStructure: matchesPatterns(name, STRUCTURE_LAYER_PATTERNS),
    entityCount: count,
  })).sort((a, b) => {
    const aScore = (a.isPipe ? 2 : 0) + (a.isStructure ? 1 : 0);
    const bScore = (b.isPipe ? 2 : 0) + (b.isStructure ? 1 : 0);
    if (aScore !== bScore) return bScore - aScore;
    return b.entityCount - a.entityCount;
  });
}

export const CAD_FORMATS = {
  dxf: {
    name: 'DXF (Drawing Exchange Format)',
    extensions: ['.dxf'],
    supported: true,
    notes: 'Suporte completo: XDATA ProSaneamento (PH_DATIDN, PH_DATTUB), Civil 3D, INSERT com ATTRIB.',
  },
  dwg: {
    name: 'DWG (AutoCAD Drawing)',
    extensions: ['.dwg'],
    supported: false,
    notes: 'Formato proprietário. Converta para DXF: DXFOUT ou "Salvar Como → DXF".',
    howToConvert: [
      'No AutoCAD: DXFOUT → versão R2018 DXF',
      'No AutoCAD: File → Save As → DXF (*.dxf)',
      'ODA File Converter (gratuito)',
    ],
  },
  ifc: {
    name: 'IFC (Industry Foundation Classes)',
    extensions: ['.ifc'],
    supported: false,
    notes: 'Formato BIM. Exporte CSV via Civil 3D Report Manager.',
  },
};
