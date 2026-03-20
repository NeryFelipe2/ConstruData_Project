// ============================================================================
// shapefileExport.ts — Exportação GeoJSON/Shapefile (MODULE 20)
// Gera GeoJSON para download (SHP via backend ou shp-write)
// ============================================================================

import type { TrechoRede } from './engineeringTypes';

export interface GeoJSONFeature {
  type: 'Feature';
  geometry: { type: string; coordinates: any };
  properties: Record<string, any>;
}

/** Exportar trechos como GeoJSON (LineString) */
export function exportarGeoJSON(trechos: TrechoRede[], nome: string = 'rede_esgoto'): string {
  const features: GeoJSONFeature[] = trechos.map(t => ({
    type: 'Feature',
    geometry: {
      type: 'LineString',
      coordinates: [
        [t.coordX, t.coordY],
        [t.coordXJusante ?? t.coordX, t.coordYJusante ?? t.coordY],
      ],
    },
    properties: {
      montante: t.montante, jusante: t.jusante,
      extensao: t.extensao, dn_mm: t.dn * 1000,
      material: t.material, nomeRua: t.nomeRua,
      cotaTerM: t.cotaTerrenoMontante, cotaTerJ: t.cotaTerrenoJusante,
      cotaColM: t.cotaFundoMontante, cotaColJ: t.cotaFundoJusante,
      profundidade: t.profundidade, declividade: t.declividade,
    },
  }));

  const geojson = { type: 'FeatureCollection', name: nome, features };
  return JSON.stringify(geojson, null, 2);
}

/** Exportar PVs como GeoJSON (Point) */
export function exportarPVsGeoJSON(trechos: TrechoRede[]): string {
  const pvs = new Map<string, { x: number; y: number; ct: number; cf: number }>();
  trechos.forEach(t => {
    if (t.coordX && !pvs.has(t.montante)) {
      pvs.set(t.montante, { x: t.coordX, y: t.coordY, ct: t.cotaTerrenoMontante, cf: t.cotaFundoMontante });
    }
  });

  const features = [...pvs.entries()].map(([nome, pv]) => ({
    type: 'Feature' as const,
    geometry: { type: 'Point', coordinates: [pv.x, pv.y] },
    properties: { nome, cotaTerreno: pv.ct, cotaFundo: pv.cf },
  }));

  return JSON.stringify({ type: 'FeatureCollection', features }, null, 2);
}

/** Alias for exportarGeoJSON — compatibility with nery */
export const exportGeoJSON = exportarGeoJSON;

/** Export as CSV-GIS (compatibility) */
export function exportCSVGIS(trechos: TrechoRede[], nome: string = 'rede') {
  const header = 'montante;jusante;extensao;dn_mm;material;ct_mont;ct_jus;cf_mont;cf_jus;coordX;coordY;rua';
  const rows = trechos.map(t => [t.montante, t.jusante, (t.extensao ?? 0).toFixed(2), ((t.dn * 1000) ?? 0).toFixed(0), t.material, (t.cotaTerrenoMontante ?? 0).toFixed(3), (t.cotaTerrenoJusante ?? 0).toFixed(3), (t.cotaFundoMontante ?? 0).toFixed(3), (t.cotaFundoJusante ?? 0).toFixed(3), (t.coordX ?? 0).toFixed(2), (t.coordY ?? 0).toFixed(2), t.nomeRua].join(';'));
  const csv = [header, ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${nome}.csv`;
  a.click();
}

/** Alias for downloadGeoJSON — compatibility */
export function exportShapefile(trechos: TrechoRede[], nome: string = 'rede_esgoto') {
  const content = exportarGeoJSON(trechos, nome);
  downloadGeoJSON(content, `${nome}.geojson`);
}

/** Download GeoJSON as file */
export function downloadGeoJSON(content: string, filename: string) {
  const blob = new Blob([content], { type: 'application/geo+json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename.endsWith('.geojson') ? filename : `${filename}.geojson`;
  a.click();
}
