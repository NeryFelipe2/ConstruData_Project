// ============================================================================
// dxfParser.ts — Parser DXF completo (ProSaneamento XDATA + Civil 3D layers)
// Ported from nery/src/lib/dxfParser.ts
//
// Duas fases:
//   1) Raw XDATA scan: PH_DATIDN, PH_DATCNX, PH_DATTUB, PS_DATRUA
//   2) Fallback geometria: layers TUBO_PVC, PONTOS-*, CAIXA*, PIPE, etc.
// ============================================================================

import type { RawTrecho } from '../../types/core';

export type LogFn = (msg: string) => void;

// ── Raw XDATA structures ────────────────────────────────────────────────────

interface IdnGroup { value: number; label: string; }

interface RawPVData {
  handle: string; layer: string;
  x: number; y: number; z: number;
  blockName: string;
  idnGroups: IdnGroup[];
  cnxType: string; cnxDN: string; cnxDepths: number[]; cnxCotaTer: number;
  nomeRua: string;
}

interface RawTuboData {
  handle: string; layer: string;
  vertices: { x: number; y: number }[];
  material: string; dn: string; dnNum: number;
  nomeRua: string;
  handleMontante: string; handleJusante: string;
}

interface PVInfo {
  name: string; number: number;
  x: number; y: number;
  cotaTerreno: number; cotaFundo: number; profundidade: number;
  type: string; handle: string; nomeRua: string;
}

export interface DXFParseResult {
  trechos: RawTrecho[];
  layers: string[];
  pvCount: number;
  tuboCount: number;
}

// ── Layer patterns ──────────────────────────────────────────────────────────

const PIPE_LAYERS = [
  /TUBO/i, /REDE/i, /COLETOR/i, /ESGOTO/i, /PIPE/i, /SEWER/i,
  /^C-SSWR-PIPE/i, /^C-STRM-PIPE/i, /^AECC-PIPE/i,
  /TUBULA/i, /CONDUTO/i, /INTERCEPTOR/i, /EMISSARIO/i,
  /RAMAL/i, /LIGACAO/i,
];

const STRUCTURE_LAYERS = [
  /\bPV\b/i, /POCO/i, /MANHOLE/i, /CAIXA/i, /VISITA/i,
  /^C-SSWR-STRUC/i, /^AECC-STRUC/i, /PONTOS/i, /NODE/i,
];

function matchesPatterns(layer: string, patterns: RegExp[]): boolean {
  return patterns.some(p => p.test(layer));
}

// ── Raw DXF Scanner (XDATA) ────────────────────────────────────────────────

function scanRawDXF(text: string, log: LogFn): { pvs: RawPVData[]; tubos: RawTuboData[]; layers: Set<string> } {
  const lines = text.split(/\r?\n/);
  const pvs: RawPVData[] = [];
  const tubos: RawTuboData[] = [];
  const layers = new Set<string>();
  let i = 0;
  const total = lines.length;

  function peek(): number { return i < total ? parseInt(lines[i].trim(), 10) : -1; }
  function read(): { code: number; value: string } | null {
    if (i >= total - 1) return null;
    const code = parseInt(lines[i].trim(), 10);
    const value = lines[i + 1]?.trim() ?? '';
    i += 2;
    return { code, value };
  }

  // Find ENTITIES
  while (i < total && lines[i].trim() !== 'ENTITIES') i++;
  if (i >= total) return { pvs, tubos, layers };
  i++;

  while (i < total) {
    const pair = read();
    if (!pair) break;
    if (pair.code === 0 && pair.value === 'ENDSEC') break;

    // ── INSERT (PV/PI) ──
    if (pair.code === 0 && pair.value === 'INSERT') {
      const pv: RawPVData = {
        handle: '', layer: '', x: 0, y: 0, z: 0, blockName: '',
        idnGroups: [], cnxType: '', cnxDN: '', cnxDepths: [], cnxCotaTer: 0, nomeRua: '',
      };

      while (i < total) {
        if (peek() === 0) break;
        const p = read();
        if (!p) break;

        if (p.code === 5) pv.handle = p.value;
        else if (p.code === 8) { pv.layer = p.value; layers.add(p.value); }
        else if (p.code === 2) pv.blockName = p.value;
        else if (p.code === 10) pv.x = parseFloat(p.value) || 0;
        else if (p.code === 20) pv.y = parseFloat(p.value) || 0;
        else if (p.code === 30) pv.z = parseFloat(p.value) || 0;

        // XDATA: PH_DATIDN
        else if (p.code === 1001 && p.value === 'PH_DATIDN') {
          while (i < total) {
            const xc = peek();
            if (xc === 0 || xc === 1001) break;
            const xp = read();
            if (!xp) break;
            if (xp.code === 1002 && xp.value === '{') {
              const grp: IdnGroup = { value: 0, label: '' };
              while (i < total) {
                const gc = peek();
                if (gc === 1002) { read(); break; }
                if (gc === 0 || gc === 1001) break;
                const gp = read();
                if (!gp) break;
                if (gp.code === 1040) grp.value = parseFloat(gp.value) || 0;
                else if (gp.code === 1000 && !grp.label) grp.label = gp.value.trim();
              }
              if (grp.label) pv.idnGroups.push(grp);
            }
          }
        }
        // XDATA: PH_DATCNX
        else if (p.code === 1001 && p.value === 'PH_DATCNX') {
          while (i < total) {
            const xc = peek();
            if (xc === 0 || xc === 1001) break;
            const xp = read();
            if (!xp) break;
            if (xp.code === 1000 && !pv.cnxType) pv.cnxType = xp.value;
            else if (xp.code === 1000 && !pv.cnxDN) pv.cnxDN = xp.value;
            else if (xp.code === 1040) pv.cnxDepths.push(parseFloat(xp.value) || 0);
          }
          if (pv.cnxDepths.length > 0) pv.cnxCotaTer = pv.cnxDepths[pv.cnxDepths.length - 1];
        }
        // XDATA: PS_DATRUA
        else if (p.code === 1001 && p.value === 'PS_DATRUA') {
          while (i < total) {
            const xc = peek();
            if (xc === 0 || xc === 1001) break;
            const xp = read();
            if (!xp) break;
            if (xp.code === 1000 && xp.value && !pv.nomeRua) pv.nomeRua = xp.value;
          }
        }
        // Skip other XDATA apps
        else if (p.code === 1001) {
          while (i < total) { const xc = peek(); if (xc === 0 || xc === 1001) break; read(); }
        }
      }
      if (pv.idnGroups.length > 0 || pv.cnxType) pvs.push(pv);
    }

    // ── LWPOLYLINE (tubo) ──
    else if (pair.code === 0 && pair.value === 'LWPOLYLINE') {
      const tubo: RawTuboData = {
        handle: '', layer: '', vertices: [],
        material: '', dn: '', dnNum: 0, nomeRua: '',
        handleMontante: '', handleJusante: '',
      };

      while (i < total) {
        if (peek() === 0) break;
        const p = read();
        if (!p) break;

        if (p.code === 5) tubo.handle = p.value;
        else if (p.code === 8) { tubo.layer = p.value; layers.add(p.value); }
        else if (p.code === 10) {
          const vx = parseFloat(p.value) || 0;
          let vy = 0;
          if (peek() === 20) { const yp = read(); if (yp) vy = parseFloat(yp.value) || 0; }
          tubo.vertices.push({ x: vx, y: vy });
        }
        // XDATA: PH_DATTUB
        else if (p.code === 1001 && p.value === 'PH_DATTUB') {
          const strs: string[] = [];
          const handles: string[] = [];
          while (i < total) {
            const xc = peek();
            if (xc === 0 || xc === 1001) break;
            const xp = read();
            if (!xp) break;
            if (xp.code === 1000) strs.push(xp.value);
            else if (xp.code === 1005) handles.push(xp.value);
          }
          if (strs.length > 0) tubo.material = strs[0];
          for (const s of strs) {
            const n = parseInt(s);
            if (n >= 50 && n <= 3000) { tubo.dn = s; tubo.dnNum = n; break; }
          }
          if (handles.length >= 2) {
            tubo.handleMontante = handles[0];
            tubo.handleJusante = handles[1];
          }
        }
        // PS_DATRUA
        else if (p.code === 1001 && p.value === 'PS_DATRUA') {
          while (i < total) {
            const xc = peek();
            if (xc === 0 || xc === 1001) break;
            const xp = read();
            if (!xp) break;
            if (xp.code === 1000 && xp.value && !tubo.nomeRua) tubo.nomeRua = xp.value;
          }
        }
        else if (p.code === 1001) {
          while (i < total) { const xc = peek(); if (xc === 0 || xc === 1001) break; read(); }
        }
      }
      if (tubo.layer.toUpperCase().includes('TUBO') || tubo.handleMontante) tubos.push(tubo);
    }
  }

  return { pvs, tubos, layers };
}

// ── Build PV Map ────────────────────────────────────────────────────────────

function buildPVMap(rawPVs: RawPVData[]): Map<string, PVInfo> {
  const pvMap = new Map<string, PVInfo>();

  for (const raw of rawPVs) {
    let pvNumber = 0, ct = 0, cf = 0, prof = 0;
    for (const grp of raw.idnGroups) {
      const label = grp.label.toUpperCase().trim();
      if (label.startsWith('P.I') || label.startsWith('P.V')) pvNumber = grp.value;
      else if (label.startsWith('C.T')) ct = grp.value;
      else if (label.startsWith('C.F')) cf = grp.value;
      else if (label.startsWith('P.F')) prof = grp.value;
    }
    if (ct === 0 && raw.cnxCotaTer !== 0) ct = raw.cnxCotaTer;
    const pvType = raw.cnxType || 'PV';
    const name = pvNumber > 0 ? `${pvType} ${String(Math.floor(pvNumber)).padStart(2, '0')}` : `${pvType}-${raw.handle}`;

    pvMap.set(raw.handle, {
      name, number: pvNumber,
      x: raw.x, y: raw.y,
      cotaTerreno: ct,
      cotaFundo: cf || (ct && prof ? +((ct - prof) ?? 0).toFixed(4) : 0),
      profundidade: prof || (ct && cf ? +((ct - cf) ?? 0).toFixed(4) : 0),
      type: pvType, handle: raw.handle, nomeRua: raw.nomeRua,
    });
  }
  return pvMap;
}

// ── Build trechos from tubes + PV map ───────────────────────────────────────

function buildTrechos(tubos: RawTuboData[], pvMap: Map<string, PVInfo>): RawTrecho[] {
  const trechos: RawTrecho[] = [];

  for (const tubo of tubos) {
    const pvM = pvMap.get(tubo.handleMontante);
    const pvJ = pvMap.get(tubo.handleJusante);
    if (!pvM && !pvJ && !tubo.handleMontante && !tubo.handleJusante) continue;

    let ext = 0;
    for (let j = 0; j < tubo.vertices.length - 1; j++) {
      const v1 = tubo.vertices[j], v2 = tubo.vertices[j + 1];
      ext += Math.sqrt((v2.x - v1.x) ** 2 + (v2.y - v1.y) ** 2);
    }
    if (ext < 0.01) continue;

    let dn = tubo.dnNum;
    if (dn > 2 && dn <= 3000) dn = dn; // keep mm
    if (dn === 0) dn = 200;

    const ctM = pvM?.cotaTerreno || 0;
    const ctJ = pvJ?.cotaTerreno || 0;
    const cfM = pvM?.cotaFundo || 0;
    const cfJ = pvJ?.cotaFundo || 0;

    trechos.push({
      pvInicio: pvM?.name || `PT-${tubo.handle}A`,
      pvFim: pvJ?.name || `PT-${tubo.handle}B`,
      comprimento_m: +((ext ?? 0).toFixed(2)),
      dn_mm: dn,
      material: (tubo.material || 'PVC').replace('Tubo ', ''),
      cotaTerrenoInicio: ctM,
      cotaTerrenoFim: ctJ,
      cotaFundoInicio: cfM,
      cotaFundoFim: cfJ,
      profInicio_m: pvM?.profundidade || 0,
      profFim_m: pvJ?.profundidade || 0,
      nomeRua: tubo.nomeRua || pvM?.nomeRua || pvJ?.nomeRua || '',
      coordX_inicio: pvM?.x || tubo.vertices[0]?.x || 0,
      coordY_inicio: pvM?.y || tubo.vertices[0]?.y || 0,
      coordX_fim: pvJ?.x || tubo.vertices[tubo.vertices.length - 1]?.x || 0,
      coordY_fim: pvJ?.y || tubo.vertices[tubo.vertices.length - 1]?.y || 0,
    });
  }
  return trechos;
}

// ── Fallback: geometry-only parse (LINE/LWPOLYLINE on pipe layers) ──────────

function fallbackGeometryParse(text: string, layers: Set<string>, log: LogFn): RawTrecho[] {
  const lines = text.split(/\r?\n/);
  const trechos: RawTrecho[] = [];
  let i = 0;
  const total = lines.length;
  let idx = 0;

  // Find ENTITIES
  while (i < total && lines[i].trim() !== 'ENTITIES') i++;
  if (i >= total) return trechos;
  i++;

  let entType = '', entLayer = '';
  let startX = 0, startY = 0, endX = 0, endY = 0;
  const verts: { x: number; y: number }[] = [];

  while (i < total - 1) {
    const code = parseInt(lines[i].trim(), 10);
    const val = lines[i + 1]?.trim() ?? '';

    if (code === 0) {
      // Process previous entity
      if (matchesPatterns(entLayer, PIPE_LAYERS)) {
        if (entType === 'LINE' && (startX !== 0 || startY !== 0)) {
          const ext = Math.sqrt((endX - startX) ** 2 + (endY - startY) ** 2);
          if (ext > 0.5) {
            idx++;
            trechos.push({
              pvInicio: `PT-${idx}A`, pvFim: `PT-${idx}B`,
              comprimento_m: +((ext ?? 0).toFixed(2)), dn_mm: 200,
              coordX_inicio: startX, coordY_inicio: startY,
              coordX_fim: endX, coordY_fim: endY,
            });
          }
        } else if ((entType === 'LWPOLYLINE' || entType === 'POLYLINE') && verts.length >= 2) {
          let ext = 0;
          for (let j = 0; j < verts.length - 1; j++) {
            ext += Math.sqrt((verts[j + 1].x - verts[j].x) ** 2 + (verts[j + 1].y - verts[j].y) ** 2);
          }
          if (ext > 0.5) {
            idx++;
            trechos.push({
              pvInicio: `PT-${idx}A`, pvFim: `PT-${idx}B`,
              comprimento_m: +((ext ?? 0).toFixed(2)), dn_mm: 200,
              coordX_inicio: verts[0].x, coordY_inicio: verts[0].y,
              coordX_fim: verts[verts.length - 1].x, coordY_fim: verts[verts.length - 1].y,
            });
          }
        }
      }
      // Reset for next entity
      entType = val;
      entLayer = '';
      startX = startY = endX = endY = 0;
      verts.length = 0;
      if (val === 'ENDSEC') break;
    } else if (code === 8) { entLayer = val; layers.add(val); }
    else if (entType === 'LINE') {
      if (code === 10) startX = parseFloat(val) || 0;
      else if (code === 20) startY = parseFloat(val) || 0;
      else if (code === 11) endX = parseFloat(val) || 0;
      else if (code === 21) endY = parseFloat(val) || 0;
    } else if (entType === 'LWPOLYLINE' || entType === 'POLYLINE') {
      if (code === 10) {
        const vx = parseFloat(val) || 0;
        let vy = 0;
        if (i + 2 < total && parseInt(lines[i + 2].trim(), 10) === 20) {
          vy = parseFloat(lines[i + 3]?.trim() ?? '0') || 0;
        }
        verts.push({ x: vx, y: vy });
      }
    }

    i += 2;
  }

  return trechos;
}

// ── Main parser ─────────────────────────────────────────────────────────────

export function parseDXFData(text: string, log: LogFn): DXFParseResult {
  log('[DXF] Fase 1: Escaneando XDATA ProSaneamento...');
  const { pvs, tubos, layers } = scanRawDXF(text, log);

  if (pvs.length > 0 || tubos.length > 0) {
    log(`[DXF] ${pvs.length} PVs (INSERT+XDATA) + ${tubos.length} tubos (LWPOLYLINE+XDATA)`);
    const pvMap = buildPVMap(pvs);
    const trechos = buildTrechos(tubos, pvMap);

    if (trechos.length > 0) {
      const withCotas = trechos.filter(t => (t.cotaTerrenoInicio ?? 0) !== 0).length;
      const withRua = trechos.filter(t => t.nomeRua).length;
      log(`[OK] ${trechos.length} trechos via XDATA | ${pvMap.size} PVs | ${withCotas} com cotas | ${withRua} com rua`);
      return { trechos, layers: [...layers], pvCount: pvMap.size, tuboCount: tubos.length };
    }
  }

  // Fallback: geometry
  log('[DXF] XDATA nao encontrado. Fallback geometrico (layers TUBO/PIPE)...');
  const fallback = fallbackGeometryParse(text, layers, log);

  if (fallback.length > 0) {
    log(`[OK] ${fallback.length} trechos (geometria, sem cotas XDATA)`);
  } else {
    log('[AVISO] Nenhum trecho encontrado. Verifique layers e formato do DXF.');
  }

  return { trechos: fallback, layers: [...layers], pvCount: 0, tuboCount: 0 };
}

// ── Get DXF layers list ─────────────────────────────────────────────────────

export function getDXFLayers(text: string): { name: string; isPipe: boolean; isStructure: boolean }[] {
  const layers = new Set<string>();
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length - 1; i += 2) {
    if (parseInt(lines[i].trim(), 10) === 8) layers.add(lines[i + 1].trim());
  }
  return [...layers].map(name => ({
    name,
    isPipe: matchesPatterns(name, PIPE_LAYERS),
    isStructure: matchesPatterns(name, STRUCTURE_LAYERS),
  })).sort((a, b) => {
    const as = (a.isPipe ? 2 : 0) + (a.isStructure ? 1 : 0);
    const bs = (b.isPipe ? 2 : 0) + (b.isStructure ? 1 : 0);
    return bs - as;
  });
}
