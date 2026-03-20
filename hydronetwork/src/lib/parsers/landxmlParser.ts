// ============================================================================
// landxmlParser.ts — Parser LandXML (Civil 3D export)
// Ported from nery/src/lib/landxmlParser.ts
//
// Extrai: <PipeNetwork>, <Pipe>, <Structure> (PVs)
// Cotas: <Invert> e <Rim> elevations
// ============================================================================

import type { RawTrecho } from '../../types/core';

export type LogFn = (msg: string) => void;

export function parseLandXMLData(xmlText: string, log: LogFn): RawTrecho[] {
  log('[XML] Parseando LandXML...');

  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'text/xml');

  const parseError = doc.querySelector('parsererror');
  if (parseError) {
    log(`[ERRO] XML invalido: ${parseError.textContent?.slice(0, 100)}`);
    return [];
  }

  // Extract Structures (PVs) with coordinates
  const estruturas = new Map<string, { x: number; y: number; z: number }>();
  const structs = doc.querySelectorAll('Struct');
  for (const struct of structs) {
    const name = struct.getAttribute('name') || '';
    const center = struct.querySelector('Center');
    if (center?.textContent) {
      const coords = center.textContent.trim().split(/\s+/).map(Number);
      if (coords.length >= 2) {
        estruturas.set(name, {
          y: coords[0], // LandXML: northing first
          x: coords[1],
          z: coords[2] || 0,
        });
      }
    }
  }

  log(`[XML] ${estruturas.size} estruturas (PVs)`);

  // Extract Pipes
  const trechos: RawTrecho[] = [];
  const pipes = doc.querySelectorAll('Pipe');

  for (const pipe of pipes) {
    const refStart = pipe.getAttribute('refStart') || '';
    const refEnd = pipe.getAttribute('refEnd') || '';
    const length = parseFloat(pipe.getAttribute('length') || '0');
    if (length <= 0) continue;

    // Diameter from CircPipe
    let dn = 200;
    const circPipe = pipe.querySelector('CircPipe');
    if (circPipe) {
      let d = parseFloat(circPipe.getAttribute('diameter') || '0');
      if (d > 0 && d <= 2) d = Math.round(d * 1000);
      if (d >= 50) dn = d;
    }

    const coordMont = estruturas.get(refStart);
    const coordJus = estruturas.get(refEnd);

    // Invert elevations
    const invStart = parseFloat(pipe.getAttribute('inverteElStart') || '0');
    const invEnd = parseFloat(pipe.getAttribute('inverteElEnd') || '0');

    const ctM = coordMont?.z || 0;
    const ctJ = coordJus?.z || 0;
    const cfM = invStart || 0;
    const cfJ = invEnd || 0;

    let prof = 0;
    if (ctM > 0 && cfM > 0) prof = +((ctM - cfM) ?? 0).toFixed(3);

    trechos.push({
      pvInicio: refStart || `PV-${trechos.length + 1}`,
      pvFim: refEnd || `PV-${trechos.length + 2}`,
      comprimento_m: +((length ?? 0).toFixed(2)),
      dn_mm: dn,
      material: 'PVC',
      cotaTerrenoInicio: ctM,
      cotaTerrenoFim: ctJ,
      cotaFundoInicio: cfM,
      cotaFundoFim: cfJ,
      profInicio_m: prof,
      nomeRua: '',
      coordX_inicio: coordMont?.x || 0,
      coordY_inicio: coordMont?.y || 0,
      coordX_fim: coordJus?.x || 0,
      coordY_fim: coordJus?.y || 0,
    });
  }

  // Fallback: Alignments
  if (trechos.length === 0) {
    log('[XML] Nenhum PipeNetwork. Verificando Alignments...');
    const alignments = doc.querySelectorAll('Alignment');
    for (const align of alignments) {
      const name = align.getAttribute('name') || `AL-${trechos.length + 1}`;
      const length = parseFloat(align.getAttribute('length') || '0');
      if (length > 0) {
        trechos.push({
          pvInicio: `${name}-INI`,
          pvFim: `${name}-FIM`,
          comprimento_m: +((length ?? 0).toFixed(2)),
          dn_mm: 200,
          nomeRua: name,
        });
      }
    }
  }

  log(`[OK] LandXML: ${estruturas.size} PVs, ${trechos.length} trechos`);
  return trechos;
}
