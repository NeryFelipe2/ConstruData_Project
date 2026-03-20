// ============================================================================
// ifcParser.ts — Parser IFC (BIM) para rede de esgoto
// Ported from nery/src/lib/ifcParser.ts
//
// Extrai: IfcPipeSegment, IfcFlowSegment, IfcDistributionElement
// Estratégia: parse STEP text (sem dependência WASM)
// ============================================================================

import type { RawTrecho } from '../../types/core';

export type LogFn = (msg: string) => void;

function parseNum(val: any): number {
  if (val === null || val === undefined) return 0;
  const n = parseFloat(String(val).replace(',', '.'));
  return isNaN(n) ? 0 : n;
}

/** Parse IFC STEP text and extract pipe entities */
function parseIFCText(text: string, log: LogFn): RawTrecho[] {
  const lines = text.split('\n');
  const entities = new Map<string, string>();

  for (const line of lines) {
    const match = line.match(/^(#\d+)\s*=\s*(.+);?\s*$/);
    if (match) entities.set(match[1], match[2]);
  }

  log(`[IFC] ${entities.size} entidades STEP encontradas`);

  const pipeEntities: { id: string; content: string }[] = [];
  const structEntities: { id: string; content: string }[] = [];

  for (const [id, content] of entities) {
    const upper = content.toUpperCase();
    if (upper.startsWith('IFCPIPESEGMENT') || upper.startsWith('IFCFLOWSEGMENT') ||
        (upper.includes('PIPE') && upper.startsWith('IFC'))) {
      pipeEntities.push({ id, content });
    }
    if (upper.startsWith('IFCJUNCTIONBOX') || upper.startsWith('IFCDISTRIBUTIONPORT') ||
        upper.startsWith('IFCFLOWFITTING') || upper.startsWith('IFCPIPEFITTING')) {
      structEntities.push({ id, content });
    }
  }

  log(`[IFC] Tubulacoes: ${pipeEntities.length} | Estruturas: ${structEntities.length}`);

  const trechos: RawTrecho[] = [];

  for (let i = 0; i < pipeEntities.length; i++) {
    const pipe = pipeEntities[i];

    // Extract name from STEP format: TYPE('guid', #ref, 'Name', 'Description', ...)
    const nameMatch = pipe.content.match(/[,(]'([^']*)'[,)]/g);
    let name = '';
    let description = '';
    if (nameMatch && nameMatch.length >= 3) {
      name = (nameMatch[2] || '').replace(/[',]/g, '').trim();
      if (nameMatch[3]) description = nameMatch[3].replace(/[',]/g, '').trim();
    }

    // Search for DN, length, material in related property sets
    let dn = 0;
    let length = 0;
    let material = '';

    for (const [, propContent] of entities) {
      if (propContent.includes(pipe.id)) {
        const diamMatch = propContent.match(/(?:Diameter|DN|NominalDiameter)[^,]*[,\s]+([\d.]+)/i);
        if (diamMatch) dn = parseNum(diamMatch[1]);

        const lenMatch = propContent.match(/(?:Length|Comprimento)[^,]*[,\s]+([\d.]+)/i);
        if (lenMatch) length = parseNum(lenMatch[1]);

        const matMatch = propContent.match(/(?:Material|PipeMaterial)[^,]*'([^']+)'/i);
        if (matMatch) material = matMatch[1];
      }
    }

    // DN from name fallback
    if (dn === 0) {
      const dnFromName = (name + ' ' + description).match(/(\d{2,4})/);
      if (dnFromName) {
        const val = parseInt(dnFromName[1]);
        if (val >= 50 && val <= 3000) dn = val;
      }
    }

    // Keep DN in mm
    if (dn > 0 && dn <= 2) dn = Math.round(dn * 1000);
    if (dn === 0) dn = 200;

    trechos.push({
      pvInicio: name || `PIPE-${i + 1}`,
      pvFim: `PIPE-${i + 2}`,
      comprimento_m: length,
      dn_mm: dn,
      material: material || 'PVC',
      nomeRua: description,
    });
  }

  return trechos;
}

/** Main IFC parser — reads ArrayBuffer, returns RawTrecho[] */
export async function parseIFCData(buffer: ArrayBuffer, fileName: string, log: LogFn): Promise<RawTrecho[]> {
  log(`[IFC] Lendo: ${fileName} (${((buffer.byteLength / 1024) ?? 0).toFixed(0)} KB)`);

  // Parse as STEP text (no WASM dependency)
  const text = new TextDecoder('utf-8').decode(buffer);

  // Verify it's IFC
  if (!text.includes('ISO-10303-21') && !text.includes('IFC')) {
    log('[ERRO] Arquivo nao parece ser IFC (STEP)');
    return [];
  }

  const trechos = parseIFCText(text, log);

  if (trechos.length > 0) {
    log(`[OK] ${trechos.length} tubulacoes extraidas do IFC`);
  } else {
    log('[AVISO] Nenhuma tubulacao encontrada no IFC.');
    log('[IFC] Dica: verifique se o modelo contem IfcPipeSegment. Exporte CSV via Revit Schedule.');
  }

  return trechos;
}
