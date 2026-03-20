// ============================================================================
// shpParser.ts — Parser Shapefile via shpjs (browser-side)
// Ported from nery/src/lib/shpParser.ts
//
// Aceita:
//   - .zip contendo .shp + .dbf + .shx (.prj opcional)
//   - .shp isolado (vai dar erro pedindo o .zip)
// ============================================================================

import type { RawTrecho, RawNucleo } from '../../types/core';

export type LogFn = (msg: string) => void;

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

export async function parseSHPData(buffer: ArrayBuffer, fileName: string, log: LogFn): Promise<RawTrecho[]> {
  log(`[SHP] Lendo Shapefile: ${fileName}`);

  const ext = fileName.split('.').pop()?.toLowerCase();

  // Check bare .shp (not zip)
  if (ext === 'shp') {
    const header = new Uint8Array(buffer.slice(0, 4));
    const isZip = header[0] === 0x50 && header[1] === 0x4B && header[2] === 0x03 && header[3] === 0x04;
    if (!isZip) {
      log('[ERRO] Arquivo .shp isolado. Compacte .shp + .dbf + .shx em um .zip.');
      throw new Error('Shapefile (.shp) isolado. Envie um .zip contendo .shp + .dbf + .shx + .prj');
    }
  }

  // Dynamic import shpjs
  const shp = await import('shpjs');
  const geojson = await shp.default(buffer);
  const collections = Array.isArray(geojson) ? geojson : [geojson];

  const trechos: RawTrecho[] = [];
  let featureCount = 0;

  for (const fc of collections) {
    if (!fc.features) continue;
    log(`[SHP] ${fc.features.length} features, tipo: ${fc.features[0]?.geometry?.type || '?'}`);

    if (fc.features[0]?.properties) {
      const sampleKeys = Object.keys(fc.features[0].properties).slice(0, 15);
      log(`[SHP] Colunas: ${sampleKeys.join(', ')}`);
    }

    for (const feature of fc.features) {
      featureCount++;
      const props = feature.properties || {};
      const mapped = mapProperties(props);
      const geom = feature.geometry;

      let coordX = 0, coordY = 0, coordXFim = 0, coordYFim = 0;
      let extensao = parseNum(mapped.Extensao);

      if (geom) {
        if (geom.type === 'LineString' && geom.coordinates?.length >= 2) {
          coordX = geom.coordinates[0][0];
          coordY = geom.coordinates[0][1];
          coordXFim = geom.coordinates[geom.coordinates.length - 1][0];
          coordYFim = geom.coordinates[geom.coordinates.length - 1][1];
          if (extensao === 0) {
            let len = 0;
            for (let i = 1; i < geom.coordinates.length; i++) {
              const dx = geom.coordinates[i][0] - geom.coordinates[i - 1][0];
              const dy = geom.coordinates[i][1] - geom.coordinates[i - 1][1];
              len += Math.sqrt(dx * dx + dy * dy);
            }
            extensao = +((len ?? 0).toFixed(2));
          }
        } else if (geom.type === 'Point' && geom.coordinates) {
          coordX = geom.coordinates[0];
          coordY = geom.coordinates[1];
        } else if (geom.type === 'MultiLineString' && geom.coordinates?.[0]?.length >= 2) {
          coordX = geom.coordinates[0][0][0];
          coordY = geom.coordinates[0][0][1];
        }
      }

      const ctM = parseNum(mapped.Cota_Ter_M);
      const ctJ = parseNum(mapped.Cota_Ter_J);
      const cfM = parseNum(mapped.Cota_Col_M);
      const cfJ = parseNum(mapped.Cota_Col_J);
      let prof = parseNum(mapped.Prof_Col_M);
      if (prof === 0 && ctM > 0 && cfM > 0) prof = ctM - cfM;

      let dn = parseNum(mapped.Diametro);
      if (dn > 2 && dn <= 3000) { /* keep mm */ } else if (dn > 0 && dn <= 2) dn = Math.round(dn * 1000);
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
}
