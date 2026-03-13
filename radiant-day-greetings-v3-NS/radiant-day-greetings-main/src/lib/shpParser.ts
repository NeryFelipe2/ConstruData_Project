// Parser Shapefile para dados de rede de esgoto (browser-side via shpjs)
import type { TrechoRede, LogEntry } from './engineeringTypes';

type LogFn = (level: LogEntry['level'], module: string, message: string) => void;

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
          if (!(canonico in mapped)) {
            mapped[canonico] = props[keys[i]];
          }
        }
      }
    }
  }
  return mapped;
}

/**
 * Parse a Shapefile. Accepts:
 * - .zip containing .shp+.dbf+.shx (preferred)
 * - bare .shp (will attempt, but may fail without .dbf)
 */
export async function parseSHPData(buffer: ArrayBuffer, fileName: string, log: LogFn): Promise<TrechoRede[]> {
  log('INFO', 'Parser SHP', `🗺️ Lendo Shapefile: ${fileName}`);

  const ext = fileName.split('.').pop()?.toLowerCase();

  // Check if it's a bare .shp (not a zip)
  if (ext === 'shp') {
    // Check if buffer starts with ZIP magic bytes (PK\x03\x04)
    const header = new Uint8Array(buffer.slice(0, 4));
    const isZip = header[0] === 0x50 && header[1] === 0x4B && header[2] === 0x03 && header[3] === 0x04;
    
    if (!isZip) {
      log('ERROR', 'Parser SHP', '⚠️ Arquivo .shp isolado detectado. O Shapefile precisa dos arquivos .dbf e .shx junto.');
      log('INFO', 'Parser SHP', '💡 Solução: Compacte os arquivos .shp + .dbf + .shx + .prj em um .zip e importe o .zip.');
      log('INFO', 'Parser SHP', '💡 No QGIS: Botão direito no layer → Export → Save As → selecione pasta → compacte os 4 arquivos.');
      throw new Error('Shapefile (.shp) isolado. Envie um .zip contendo .shp + .dbf + .shx + .prj');
    }
  }

  // Dynamic import shpjs
  const shp = await import('shpjs');
  const geojson = await shp.default(buffer);

  const collections = Array.isArray(geojson) ? geojson : [geojson];
  
  const trechos: TrechoRede[] = [];
  let featureCount = 0;

  for (const fc of collections) {
    if (!fc.features) continue;
    
    log('INFO', 'Parser SHP', `FeatureCollection: ${fc.features.length} features, tipo: ${fc.features[0]?.geometry?.type || '?'}`);

    // Log sample properties for debugging
    if (fc.features[0]?.properties) {
      const sampleKeys = Object.keys(fc.features[0].properties).slice(0, 15);
      log('DEBUG', 'Parser SHP', `Colunas: ${sampleKeys.join(', ')}`);
    }

    for (const feature of fc.features) {
      featureCount++;
      const props = feature.properties || {};
      const mapped = mapProperties(props);
      const geom = feature.geometry;

      let coordX = 0, coordY = 0;
      let extensao = parseNum(mapped.Extensao);

      if (geom) {
        if (geom.type === 'LineString' && geom.coordinates?.length >= 2) {
          coordX = geom.coordinates[0][0];
          coordY = geom.coordinates[0][1];
          if (extensao === 0) {
            let len = 0;
            for (let i = 1; i < geom.coordinates.length; i++) {
              const dx = geom.coordinates[i][0] - geom.coordinates[i - 1][0];
              const dy = geom.coordinates[i][1] - geom.coordinates[i - 1][1];
              len += Math.sqrt(dx * dx + dy * dy);
            }
            extensao = Math.round(len * 100) / 100;
          }
        } else if (geom.type === 'Point' && geom.coordinates) {
          coordX = geom.coordinates[0];
          coordY = geom.coordinates[1];
        } else if (geom.type === 'MultiLineString' && geom.coordinates?.[0]?.length >= 2) {
          coordX = geom.coordinates[0][0][0];
          coordY = geom.coordinates[0][0][1];
        }
      }

      const montante = String(mapped.Montante || `PV-${featureCount}`).trim();
      const jusante = String(mapped.Jusante || `PV-${featureCount + 1}`).trim();

      const cotaTerM = parseNum(mapped.Cota_Ter_M);
      const cotaTerJ = parseNum(mapped.Cota_Ter_J);
      const cotaColM = parseNum(mapped.Cota_Col_M);
      const cotaColJ = parseNum(mapped.Cota_Col_J);
      let profundidade = parseNum(mapped.Prof_Col_M);
      let declividade = parseNum(mapped.Declividade);

      if (profundidade === 0 && cotaTerM > 0 && cotaColM > 0) profundidade = cotaTerM - cotaColM;
      if (declividade === 0 && extensao > 0 && cotaColM > 0 && cotaColJ > 0) {
        declividade = Math.abs(cotaColM - cotaColJ) / extensao;
      }

      let dn = parseNum(mapped.Diametro);
      if (dn > 2) dn = dn / 1000;

      trechos.push({
        montante,
        jusante,
        extensao,
        dn: dn || 0.3,
        material: String(mapped.Material || 'PVC').trim(),
        cotaTerrenoMontante: cotaTerM,
        cotaTerrenoJusante: cotaTerJ,
        cotaFundoMontante: cotaColM,
        cotaFundoJusante: cotaColJ,
        profundidade,
        declividade,
        tipoAcessorio: 'PV',
        nomeRua: String(mapped.Nome_Rua || '').trim(),
        coordX,
        coordY,
        vazaoM3s: parseNum(mapped.Vazao),
        diametroCalculado: 0,
      });
    }
  }

  log('SUCCESS', 'Parser SHP', `✓ ${featureCount} features → ${trechos.length} trechos`);
  return trechos;
}
