// ============================================================================
// PARSER DWG — Extração agressiva de dados de rede de esgoto de DWG binário
// Baseado na arquitetura do importador_dwg_dxf_v5.py (SABESP Engineering Hub)
// 
// ARQUITETURA DWG:
//   Civil 3D armazena: AeccDbPipe, AeccDbStructure (objetos proprietários)
//   Mas strings ASCII ficam embutidas no binário (nomes de PV, layers, atributos)
//   Coordenadas são doubles little-endian (8 bytes cada)
//   ATTRIB tags do ProSaneamento: MONTANTE, JUSANTE, EXTENSAO, DIAMETRO, etc.
//
// VERSÕES SUPORTADAS: AC1006(R10) até AC1040(2026)
// ============================================================================

import type { TrechoRede, LogEntry } from './engineeringTypes';

type LogFn = (level: LogEntry['level'], module: string, message: string) => void;

// ── Constantes ──────────────────────────────────────────────────────────────

const DWG_VERSIONS: Record<string, string> = {
  'AC1006': 'AutoCAD R10',
  'AC1009': 'AutoCAD R12',
  'AC1012': 'AutoCAD R13',
  'AC1014': 'AutoCAD R14',
  'AC1015': 'AutoCAD 2000',
  'AC1018': 'AutoCAD 2004',
  'AC1021': 'AutoCAD 2007',
  'AC1024': 'AutoCAD 2010',
  'AC1027': 'AutoCAD 2013',
  'AC1032': 'AutoCAD 2018',
  'AC1035': 'AutoCAD 2022',
  'AC1037': 'AutoCAD 2024',
  'AC1038': 'AutoCAD 2025 / Civil 3D 2025',
  'AC1040': 'AutoCAD 2026 / Civil 3D 2026',
};

// Layers padrão Civil 3D para redes (NCS + SABESP)
const LAYERS_ESGOTO: Record<string, string> = {
  'C-SSWR-PIPE': 'Esgoto sanitário — tubo',
  'C-SSWR-STRC': 'Esgoto sanitário — PV',
  'C-SSWR': 'Esgoto sanitário',
  'C-STRM-PIPE': 'Drenagem pluvial',
  'C-STRM-STRC': 'Drenagem — estrutura',
  'C-WATR-PIPE': 'Água — pressão',
  'ESGOTO': 'Rede esgoto SABESP',
  'REDE_ESGOTO': 'Rede esgoto',
  'TUBO_ESGOTO': 'Tubo esgoto',
  'TUBO': 'Tubo genérico',
  'TUBO_PVC': 'Tubo PVC',
  'PIPE': 'Pipe',
  'PIPES': 'Pipes',
  'SEWER': 'Sewer',
  'PV': 'Poço de visita',
  'POCO': 'Poço de visita',
  'MANHOLE': 'Manhole',
  'GRAVITY': 'Gravity pipe',
};

// ProSaneamento ATTRIB tags → campo interno
const ATTRIB_MAP: Record<string, string> = {
  'MONTANTE': 'montante', 'PV_MONT': 'montante', 'STARTSTRUCTURE': 'montante',
  'JUSANTE': 'jusante', 'PV_JUS': 'jusante', 'ENDSTRUCTURE': 'jusante',
  'EXTENSAO': 'extensao', 'EXTENSÃO': 'extensao', 'COMP': 'extensao', 
  'COMPRIMENTO': 'extensao', 'LENGTH': 'extensao',
  'DIAMETRO': 'dn', 'DIÂMETRO': 'dn', 'DN': 'dn', 'DN_MM': 'dn',
  'DIAMETER': 'dn', 'INNERDIAMETER': 'dn',
  'DECLIVIDADE': 'declividade', 'DECLIV': 'declividade', 'SLOPE': 'declividade',
  'COTATERRM': 'ctm', 'COTA_TER_M': 'ctm', 'COTA_TER_MONTANTE': 'ctm',
  'COTATERRJ': 'ctj', 'COTA_TER_J': 'ctj', 'COTA_TER_JUSANTE': 'ctj',
  'COTACOLM': 'ccm', 'COTA_COL_M': 'ccm', 'COTA_COL_MONTANTE': 'ccm', 'STARTINVERT': 'ccm',
  'COTACOLJ': 'ccj', 'COTA_COL_J': 'ccj', 'COTA_COL_JUSANTE': 'ccj', 'ENDINVERT': 'ccj',
  'PROFM': 'profM', 'PROF_M': 'profM', 'STARTDEPTH': 'profM',
  'PROFJ': 'profJ', 'PROF_J': 'profJ', 'ENDDEPTH': 'profJ',
  'MATERIAL': 'material', 'RUA': 'rua',
};

const DN_VALIDOS = new Set([100, 150, 200, 250, 300, 350, 400, 450, 500, 600, 700, 800, 900, 1000, 1200, 1400, 1500, 1600]);

// ── Utilidades ──────────────────────────────────────────────────────────────

function parseNum(val: string): number {
  const n = parseFloat(val.replace(',', '.'));
  return isNaN(n) ? 0 : n;
}

function dist2d(x1: number, y1: number, x2: number, y2: number): number {
  return Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
}

// ── Extração de strings do binário ──────────────────────────────────────────

interface ExtractedString {
  text: string;
  offset: number;
}

function extractStrings(buffer: ArrayBuffer, minLen = 2): ExtractedString[] {
  const bytes = new Uint8Array(buffer);
  const results: ExtractedString[] = [];
  let current = '';
  let startOffset = 0;

  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    // Printable ASCII + latin1 accented chars
    if ((b >= 0x20 && b <= 0x7E) || (b >= 0xC0 && b <= 0xFF)) {
      if (current.length === 0) startOffset = i;
      current += String.fromCharCode(b);
    } else {
      if (current.length >= minLen) {
        results.push({ text: current, offset: startOffset });
      }
      current = '';
    }
  }
  if (current.length >= minLen) {
    results.push({ text: current, offset: startOffset });
  }
  return results;
}

// ── Extração de coordenadas (doubles little-endian) ─────────────────────────

interface CoordPair {
  x: number;
  y: number;
  offset: number;
}

function extractCoordinatePairs(buffer: ArrayBuffer): CoordPair[] {
  const view = new DataView(buffer);
  const pairs: CoordPair[] = [];
  
  // Scan for plausible UTM coordinate pairs (two consecutive doubles)
  for (let i = 0; i <= buffer.byteLength - 16; i += 8) {
    try {
      const v1 = view.getFloat64(i, true);
      const v2 = view.getFloat64(i + 8, true);
      
      // UTM coordinates: X ~100000-900000, Y ~1000000-10000000
      if (isFinite(v1) && isFinite(v2) && 
          v1 > 100000 && v1 < 900000 && 
          v2 > 1000000 && v2 < 10000000) {
        pairs.push({ x: v1, y: v2, offset: i });
        i += 8; // skip the Y we just read
      }
    } catch { break; }
  }
  return pairs;
}

// ── Extração de elevações ───────────────────────────────────────────────────

function extractElevations(buffer: ArrayBuffer): number[] {
  const view = new DataView(buffer);
  const elevs: number[] = [];
  
  for (let i = 0; i <= buffer.byteLength - 8; i += 4) {
    try {
      const val = view.getFloat64(i, true);
      // Typical elevation range for Brazilian civil engineering (50-2000m)
      if (isFinite(val) && val > 50 && val < 2000 && 
          Math.abs(val - Math.round(val * 100) / 100) < 0.001) {
        elevs.push(Math.round(val * 1000) / 1000);
      }
    } catch { break; }
  }
  return elevs;
}

// ── Análise de padrões ──────────────────────────────────────────────────────

interface DWGAnalysis {
  version: string;
  pvNames: string[];
  layers: string[];
  attribTags: string[];
  dimensions: number[];
  elevations: number[];
  coords: CoordPair[];
  attribGroups: Array<Record<string, string>>;
  blockNames: string[];
}

function analyzeDWG(buffer: ArrayBuffer, log: LogFn): DWGAnalysis {
  // Version
  const headerBytes = new Uint8Array(buffer, 0, Math.min(6, buffer.byteLength));
  const header = String.fromCharCode(...headerBytes);
  const version = DWG_VERSIONS[header] || `Versão: ${header}`;
  
  log('INFO', 'DWG', `📋 ${version} | ${(buffer.byteLength / 1024).toFixed(0)} KB`);
  
  // Extract all strings
  const strings = extractStrings(buffer, 2);
  log('INFO', 'DWG', `🔍 ${strings.length} strings extraídas do binário`);
  
  const analysis: DWGAnalysis = {
    version,
    pvNames: [],
    layers: [],
    attribTags: [],
    dimensions: [],
    elevations: [],
    coords: [],
    attribGroups: [],
    blockNames: [],
  };
  
  const pvSet = new Set<string>();
  const layerSet = new Set<string>();
  const tagSet = new Set<string>();
  const blockSet = new Set<string>();
  const dimSet = new Set<number>();
  
  for (const { text } of strings) {
    const trimmed = text.trim();
    const upper = trimmed.toUpperCase();
    
    // PV names: PV-01, PV_001, PV 1, PV01A, etc
    if (/^PV[\s_-]?\d{1,5}[A-Z]?$/i.test(trimmed)) {
      pvSet.add(trimmed);
    }
    
    // Layer names de rede
    for (const layerName of Object.keys(LAYERS_ESGOTO)) {
      if (upper === layerName || upper.includes(layerName)) {
        layerSet.add(trimmed);
      }
    }
    // Also detect partial layer matches
    if (/^C-[A-Z]{3,4}-[A-Z]{3,5}$/i.test(trimmed)) {
      layerSet.add(trimmed);
    }
    
    // ATTRIB tag names
    if (ATTRIB_MAP[upper]) {
      tagSet.add(upper);
    }
    
    // Block names (AECC, ProSaneamento, etc.)
    if (/^AECC/i.test(trimmed) || /^PROSANEAMENTO/i.test(trimmed) || 
        /^PS_/i.test(trimmed) || /^SABESP/i.test(trimmed)) {
      blockSet.add(trimmed);
    }
    
    // DN values  
    if (/^\d{2,4}$/.test(trimmed)) {
      const v = parseInt(trimmed);
      if (DN_VALIDOS.has(v)) dimSet.add(v);
    }
    
    // Numeric values that look like lengths (e.g., "12.345", "100.50")
    if (/^\d{1,4}[.,]\d{1,4}$/.test(trimmed)) {
      const v = parseNum(trimmed);
      if (v > 50 && v < 2000) {
        analysis.elevations.push(v);
      }
    }
  }
  
  analysis.pvNames = [...pvSet].sort();
  analysis.layers = [...layerSet];
  analysis.attribTags = [...tagSet];
  analysis.dimensions = [...dimSet];
  analysis.blockNames = [...blockSet];
  
  // Extract coordinate pairs
  analysis.coords = extractCoordinatePairs(buffer);
  
  // ── Build attribute groups ──────────────────────────────────────────────
  // Scan for sequences where ATTRIB tags appear near each other with values
  const stringTexts = strings.map(s => s.text.trim());
  
  let currentGroup: Record<string, string> = {};
  let groupHasData = false;
  
  for (let i = 0; i < stringTexts.length; i++) {
    const s = stringTexts[i];
    const upper = s.toUpperCase();
    
    // Check if this is an ATTRIB tag
    if (ATTRIB_MAP[upper]) {
      // Look for value in next few strings
      for (let j = i + 1; j < Math.min(i + 8, stringTexts.length); j++) {
        const candidate = stringTexts[j].trim();
        if (!candidate) continue;
        
        // Skip if candidate is another ATTRIB tag
        if (ATTRIB_MAP[candidate.toUpperCase()]) break;
        
        // Accept as value if it's numeric, a PV name, or short text
        const isNum = /^[\d.,\-]+$/.test(candidate);
        const isPV = /^PV[\s_-]?\d/i.test(candidate);
        const isShort = candidate.length <= 40 && !candidate.includes('\\');
        
        if (isNum || isPV || isShort) {
          const field = ATTRIB_MAP[upper];
          currentGroup[field] = candidate;
          groupHasData = true;
          break;
        }
      }
    }
    
    // Entity boundary markers
    if (upper === 'INSERT' || upper === 'SEQEND' || upper === 'ENDBLK' || 
        upper === 'ACDB_ENTITY' || upper === 'ACDBBLOCKBEGIN' || upper === 'ACDBENTITY') {
      if (groupHasData && Object.keys(currentGroup).length >= 2) {
        analysis.attribGroups.push({ ...currentGroup });
      }
      currentGroup = {};
      groupHasData = false;
    }
  }
  // Last group
  if (groupHasData && Object.keys(currentGroup).length >= 2) {
    analysis.attribGroups.push(currentGroup);
  }
  
  return analysis;
}

// ── Construção de trechos ───────────────────────────────────────────────────

function buildTrechos(analysis: DWGAnalysis, log: LogFn): TrechoRede[] {
  const trechos: TrechoRede[] = [];
  
  // ── Estratégia 1: Attribute groups (melhor qualidade) ─────────────────
  if (analysis.attribGroups.length > 0) {
    log('INFO', 'DWG', `📦 Estratégia 1: ${analysis.attribGroups.length} grupos de atributos`);
    
    for (let i = 0; i < analysis.attribGroups.length; i++) {
      const g = analysis.attribGroups[i];
      
      let dn = parseNum(g.dn || '0');
      if (dn === 0 && analysis.dimensions.length > 0) dn = analysis.dimensions[0];
      if (dn > 10) dn = dn / 1000; // mm → m
      
      const extensao = parseNum(g.extensao || '0');
      const montante = g.montante || '';
      const jusante = g.jusante || '';
      
      if (!montante && !jusante && extensao === 0) continue;
      
      const coord = i < analysis.coords.length ? analysis.coords[i] : null;
      
      trechos.push({
        montante: montante || `T-${i + 1}`,
        jusante: jusante || `T-${i + 2}`,
        extensao,
        dn: dn || 0.2,
        material: g.material || 'PVC',
        cotaTerrenoMontante: parseNum(g.ctm || '0'),
        cotaTerrenoJusante: parseNum(g.ctj || '0'),
        cotaFundoMontante: parseNum(g.ccm || '0'),
        cotaFundoJusante: parseNum(g.ccj || '0'),
        profundidade: parseNum(g.profM || '0'),
        declividade: parseNum(g.declividade || '0'),
        tipoAcessorio: 'PV',
        nomeRua: g.rua || '',
        coordX: coord?.x || 0,
        coordY: coord?.y || 0,
        vazaoM3s: 0,
        diametroCalculado: 0,
      });
    }
    
    if (trechos.length > 0) return trechos;
  }
  
  // ── Estratégia 2: PV names sequence ───────────────────────────────────
  if (analysis.pvNames.length >= 2) {
    log('INFO', 'DWG', `📦 Estratégia 2: ${analysis.pvNames.length} PVs detectados`);
    
    const defaultDN = analysis.dimensions.length > 0 ? analysis.dimensions[0] / 1000 : 0.2;
    
    for (let i = 0; i < analysis.pvNames.length - 1; i++) {
      const coord = i < analysis.coords.length ? analysis.coords[i] : null;
      const nextCoord = (i + 1) < analysis.coords.length ? analysis.coords[i + 1] : null;
      
      // Calculate length from coordinates if available
      let extensao = 0;
      if (coord && nextCoord) {
        extensao = Math.round(dist2d(coord.x, coord.y, nextCoord.x, nextCoord.y) * 1000) / 1000;
      }
      
      // Try to associate elevations
      const elev1 = i * 2 < analysis.elevations.length ? analysis.elevations[i * 2] : 0;
      const elev2 = i * 2 + 1 < analysis.elevations.length ? analysis.elevations[i * 2 + 1] : 0;
      
      trechos.push({
        montante: analysis.pvNames[i],
        jusante: analysis.pvNames[i + 1],
        extensao,
        dn: defaultDN,
        material: 'PVC',
        cotaTerrenoMontante: elev1,
        cotaTerrenoJusante: elev2,
        cotaFundoMontante: 0,
        cotaFundoJusante: 0,
        profundidade: 0,
        declividade: extensao > 0 && elev1 > 0 && elev2 > 0 ? Math.abs(elev1 - elev2) / extensao : 0,
        tipoAcessorio: 'PV',
        nomeRua: '',
        coordX: coord?.x || 0,
        coordY: coord?.y || 0,
        vazaoM3s: 0,
        diametroCalculado: 0,
      });
    }
    
    if (trechos.length > 0) return trechos;
  }
  
  // ── Estratégia 3: Coordenadas como trechos ────────────────────────────
  if (analysis.coords.length >= 2) {
    log('INFO', 'DWG', `📦 Estratégia 3: ${analysis.coords.length} coordenadas UTM`);
    
    const defaultDN = analysis.dimensions.length > 0 ? analysis.dimensions[0] / 1000 : 0.2;
    
    // Filter out duplicate/very close coordinates
    const uniqueCoords: CoordPair[] = [analysis.coords[0]];
    for (let i = 1; i < analysis.coords.length; i++) {
      const last = uniqueCoords[uniqueCoords.length - 1];
      const d = dist2d(last.x, last.y, analysis.coords[i].x, analysis.coords[i].y);
      if (d > 0.5) { // at least 0.5m apart
        uniqueCoords.push(analysis.coords[i]);
      }
    }
    
    for (let i = 0; i < Math.min(uniqueCoords.length - 1, 500); i++) {
      const c1 = uniqueCoords[i];
      const c2 = uniqueCoords[i + 1];
      const ext = Math.round(dist2d(c1.x, c1.y, c2.x, c2.y) * 1000) / 1000;
      
      if (ext < 0.5 || ext > 500) continue; // skip unreasonable lengths
      
      trechos.push({
        montante: `PV-${String(i + 1).padStart(3, '0')}`,
        jusante: `PV-${String(i + 2).padStart(3, '0')}`,
        extensao: ext,
        dn: defaultDN,
        material: 'PVC',
        cotaTerrenoMontante: 0,
        cotaTerrenoJusante: 0,
        cotaFundoMontante: 0,
        cotaFundoJusante: 0,
        profundidade: 1.0,
        declividade: 0.005,
        tipoAcessorio: 'PV',
        nomeRua: '',
        coordX: c1.x,
        coordY: c1.y,
        vazaoM3s: 0,
        diametroCalculado: 0,
      });
    }
  }
  
  return trechos;
}

// ── Validação NBR 9649 ──────────────────────────────────────────────────────

function validarTrechos(trechos: TrechoRede[], log: LogFn): TrechoRede[] {
  let dnFix = 0, declFix = 0, profFix = 0;
  
  for (const t of trechos) {
    // DN — normalize to mm then to m
    let dnMM = t.dn > 10 ? t.dn : t.dn * 1000;
    if (!DN_VALIDOS.has(dnMM)) {
      let closest = 200;
      let minDiff = Infinity;
      for (const valid of DN_VALIDOS) {
        const diff = Math.abs(valid - dnMM);
        if (diff < minDiff) { minDiff = diff; closest = valid; }
      }
      dnMM = closest;
      dnFix++;
    }
    t.dn = dnMM / 1000;
    
    // Declividade mínima NBR 9649
    if (t.declividade > 0 && t.declividade < 0.002) {
      t.declividade = 0.005;
      declFix++;
    }
    
    // Profundidade mínima
    if (t.profundidade > 0 && t.profundidade < 0.6) {
      t.profundidade = 1.0;
      profFix++;
    }
  }
  
  if (dnFix > 0) log('INFO', 'DWG', `   ↳ ${dnFix} DNs normalizados (NBR 9649)`);
  if (declFix > 0) log('INFO', 'DWG', `   ↳ ${declFix} declividades corrigidas (mín. 0.002)`);
  if (profFix > 0) log('INFO', 'DWG', `   ↳ ${profFix} profundidades corrigidas (mín. 0.6m)`);
  
  return trechos;
}

// ── Parser principal ────────────────────────────────────────────────────────

export function parseDWGData(buffer: ArrayBuffer, fileName: string, log: LogFn): TrechoRede[] {
  log('INFO', 'DWG', `📂 Processando: ${fileName} (${(buffer.byteLength / 1024).toFixed(0)} KB)`);
  
  if (buffer.byteLength < 32) {
    log('ERROR', 'DWG', 'Arquivo muito pequeno ou corrompido');
    return [];
  }
  
  // Analyze
  const analysis = analyzeDWG(buffer, log);
  
  // Report findings
  if (analysis.pvNames.length > 0) {
    log('SUCCESS', 'DWG', `🔎 ${analysis.pvNames.length} PVs: ${analysis.pvNames.slice(0, 8).join(', ')}${analysis.pvNames.length > 8 ? '...' : ''}`);
  }
  if (analysis.layers.length > 0) {
    log('INFO', 'DWG', `🎨 Layers: ${analysis.layers.slice(0, 6).join(', ')}`);
  }
  if (analysis.attribTags.length > 0) {
    log('INFO', 'DWG', `🏷️ Tags: ${analysis.attribTags.join(', ')}`);
  }
  if (analysis.dimensions.length > 0) {
    log('INFO', 'DWG', `📐 DN: ${[...analysis.dimensions].join(', ')} mm`);
  }
  if (analysis.blockNames.length > 0) {
    log('INFO', 'DWG', `📦 Blocos: ${analysis.blockNames.slice(0, 6).join(', ')}`);
  }
  if (analysis.coords.length > 0) {
    log('INFO', 'DWG', `📍 ${analysis.coords.length} coordenadas UTM detectadas`);
  }
  if (analysis.attribGroups.length > 0) {
    log('SUCCESS', 'DWG', `📋 ${analysis.attribGroups.length} grupos de atributos extraídos`);
  }
  
  // Build trechos
  const trechos = buildTrechos(analysis, log);
  
  if (trechos.length > 0) {
    const validated = validarTrechos(trechos, log);
    log('SUCCESS', 'DWG', `✅ ${validated.length} trechos importados do DWG`);
    return validated;
  }
  
  log('WARNING', 'DWG', `⚠️ Extração parcial: ${analysis.pvNames.length} PVs, ${analysis.coords.length} coords, ${analysis.dimensions.length} diâmetros`);
  log('INFO', 'DWG', '💡 Para melhores resultados, exporte como DXF no Civil 3D (File → Save As → DXF)');
  
  return [];
}
