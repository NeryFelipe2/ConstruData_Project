/**
 * Exportação direta para Shapefile (.shp/.dbf/.shx/.prj) no navegador
 * Usa @mapbox/shp-write para gerar ZIP com todos os componentes
 */
import type { TrechoRede, TrechoCalculado } from './engineeringTypes';

interface ShpFeature {
  type: 'Feature';
  geometry: {
    type: 'Point' | 'LineString';
    coordinates: number[] | number[][];
  };
  properties: Record<string, string | number>;
}

/**
 * Gera GeoJSON FeatureCollection a partir dos trechos
 */
export function trechosToGeoJSON(
  trechos: (TrechoRede | TrechoCalculado)[],
  includeLines: boolean = true
): { type: 'FeatureCollection'; features: ShpFeature[] } {
  const features: ShpFeature[] = [];

  // Pontos (PVs)
  const pvSet = new Set<string>();
  for (const t of trechos) {
    if (t.coordX === 0 && t.coordY === 0) continue;

    if (!pvSet.has(t.montante)) {
      pvSet.add(t.montante);
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [t.coordX, t.coordY] },
        properties: {
          nome: t.montante,
          tipo: 'PV',
          cota_ter: t.cotaTerrenoMontante,
          cota_col: t.cotaFundoMontante,
          profund: t.profundidade,
        },
      });
    }
  }

  // Linhas (Trechos)
  if (includeLines) {
    // Build coord map
    const coordMap = new Map<string, [number, number]>();
    for (const t of trechos) {
      if (t.coordX !== 0 && t.coordY !== 0) {
        coordMap.set(t.montante, [t.coordX, t.coordY]);
      }
    }

    for (const t of trechos) {
      const start = coordMap.get(t.montante);
      const end = coordMap.get(t.jusante);
      if (!start || !end) continue;

      const isCalc = 'custoTotalBDI' in t;
      const props: Record<string, string | number> = {
        mont: t.montante,
        jus: t.jusante,
        ext_m: t.extensao,
        dn_mm: t.dn * 1000,
        material: t.material,
        decliv: t.declividade,
        prof_m: t.profundidade,
        rua: t.nomeRua || '',
      };

      if (isCalc) {
        const tc = t as TrechoCalculado;
        props.vol_esc = +tc.volumeEscavacao.toFixed(2);
        props.custo_bdi = +tc.custoTotalBDI.toFixed(2);
        props.dias = +tc.diasTotalTrecho.toFixed(1);
        props.status = tc.status;
      }

      features.push({
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [start, end],
        },
        properties: props,
      });
    }
  }

  return {
    type: 'FeatureCollection',
    features,
  } as { type: 'FeatureCollection'; features: ShpFeature[] };
}

/**
 * Exporta como GeoJSON
 */
export function exportGeoJSON(trechos: (TrechoRede | TrechoCalculado)[], filename: string = 'rede_esgoto') {
  const geojson = trechosToGeoJSON(trechos);
  const blob = new Blob([JSON.stringify(geojson, null, 2)], { type: 'application/geo+json' });
  downloadBlob(blob, `${filename}.geojson`);
}

/**
 * Exporta como Shapefile (ZIP com .shp, .shx, .dbf, .prj)
 */
export async function exportShapefile(
  trechos: (TrechoRede | TrechoCalculado)[],
  filename: string = 'rede_esgoto'
) {
  const shpwrite = await import('@mapbox/shp-write');
  const geojson = trechosToGeoJSON(trechos);

  // Separate points and lines
  const points = {
    type: 'FeatureCollection' as const,
    features: geojson.features.filter((f: any) => f.geometry.type === 'Point'),
  };
  const lines = {
    type: 'FeatureCollection' as const,
    features: geojson.features.filter((f: any) => f.geometry.type === 'LineString'),
  };

  // Use shp-write zip method
  const options = {
    folder: filename,
    filename: filename,
    outputType: 'blob' as const,
    compression: 'STORE' as const,
    types: {
      point: points.features.length > 0 ? 'pvs' : undefined,
      polyline: lines.features.length > 0 ? 'trechos' : undefined,
    },
  };

  try {
    // shp-write expects the full GeoJSON
    const zipBlob = await (shpwrite as any).zip(geojson, options);
    downloadBlob(zipBlob as Blob, `${filename}.zip`);
  } catch (err) {
    // Fallback: export each type separately
    console.warn('shp-write zip failed, trying alternative:', err);

    if (points.features.length > 0) {
      const pointsZip = await (shpwrite as any).zip(points, {
        ...options,
        folder: `${filename}_pvs`,
        filename: `${filename}_pvs`,
      });
      downloadBlob(pointsZip as Blob, `${filename}_pvs.zip`);
    }

    if (lines.features.length > 0) {
      const linesZip = await (shpwrite as any).zip(lines, {
        ...options,
        folder: `${filename}_trechos`,
        filename: `${filename}_trechos`,
      });
      downloadBlob(linesZip as Blob, `${filename}_trechos.zip`);
    }
  }
}

/**
 * Exporta CSV formatado para GIS (com coordenadas)
 */
export function exportCSVGIS(trechos: (TrechoRede | TrechoCalculado)[], filename: string = 'rede_esgoto') {
  const header = 'id;montante;jusante;dn_mm;extensao_m;material;profundidade_m;declividade;nome_rua;coord_x;coord_y\n';
  const rows = trechos.map((t, i) =>
    `${i + 1};${t.montante};${t.jusante};${t.dn * 1000};${t.extensao};${t.material};${t.profundidade};${t.declividade};"${t.nomeRua}";${t.coordX};${t.coordY}`
  ).join('\n');
  const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8' });
  downloadBlob(blob, `${filename}.csv`);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
