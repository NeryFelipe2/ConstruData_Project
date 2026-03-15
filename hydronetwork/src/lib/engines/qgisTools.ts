// ============================================================================
// qgisTools.ts — Geração QML + .qgs para QGIS (MODULE 21)
// ============================================================================

import type { TrechoRede } from './engineeringTypes';

/** Gera QML style para layer de trechos (colorido por DN) */
export function gerarQMLTrechos(): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<qgis styleCategories="Symbology|Labeling" version="3.34">
  <renderer-v2 type="categorizedSymbol" attr="dn_mm">
    <categories>
      <category value="150" symbol="0" label="DN 150" render="true"/>
      <category value="200" symbol="1" label="DN 200" render="true"/>
      <category value="250" symbol="2" label="DN 250" render="true"/>
      <category value="300" symbol="3" label="DN 300" render="true"/>
      <category value="400" symbol="4" label="DN 400" render="true"/>
    </categories>
    <symbols>
      <symbol name="0" type="line"><layer class="SimpleLine"><prop k="line_color" v="65,105,225,255"/><prop k="line_width" v="0.5"/></layer></symbol>
      <symbol name="1" type="line"><layer class="SimpleLine"><prop k="line_color" v="34,139,34,255"/><prop k="line_width" v="0.7"/></layer></symbol>
      <symbol name="2" type="line"><layer class="SimpleLine"><prop k="line_color" v="255,165,0,255"/><prop k="line_width" v="0.9"/></layer></symbol>
      <symbol name="3" type="line"><layer class="SimpleLine"><prop k="line_color" v="220,20,60,255"/><prop k="line_width" v="1.1"/></layer></symbol>
      <symbol name="4" type="line"><layer class="SimpleLine"><prop k="line_color" v="128,0,128,255"/><prop k="line_width" v="1.3"/></layer></symbol>
    </symbols>
  </renderer-v2>
  <labeling type="simple">
    <settings>
      <text-style fieldName="montante || ' → ' || jusante" fontSize="8" fontFamily="Arial"/>
    </settings>
  </labeling>
</qgis>`;
}

/** Gera QML style para PVs (colorido por profundidade) */
export function gerarQMLPVs(): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<qgis styleCategories="Symbology|Labeling" version="3.34">
  <renderer-v2 type="graduatedSymbol" attr="cotaTerreno">
    <ranges>
      <range lower="0" upper="50" symbol="0" label="0-50m"/>
      <range lower="50" upper="100" symbol="1" label="50-100m"/>
      <range lower="100" upper="200" symbol="2" label="100-200m"/>
    </ranges>
    <symbols>
      <symbol name="0" type="marker"><layer class="SimpleMarker"><prop k="color" v="65,105,225,255"/><prop k="size" v="3"/></layer></symbol>
      <symbol name="1" type="marker"><layer class="SimpleMarker"><prop k="color" v="34,139,34,255"/><prop k="size" v="3"/></layer></symbol>
      <symbol name="2" type="marker"><layer class="SimpleMarker"><prop k="color" v="220,20,60,255"/><prop k="size" v="3"/></layer></symbol>
    </symbols>
  </renderer-v2>
  <labeling type="simple">
    <settings><text-style fieldName="nome" fontSize="7"/></settings>
  </labeling>
</qgis>`;
}

// Stub GIS operations for FerramentasGIS page
export function bufferLayer(_features: any[], _dist: number) { return []; }
export function proximityAnalysis(_a: any[], _b: any[]) { return []; }
export function intersectLayers(_a: any[], _b: any[]) { return []; }
export function clipLayer(_a: any[], _b: any[]) { return []; }
export function dissolveLayer(_features: any[]) { return []; }
export function generateContours(_points: any[], _interval: number) { return []; }
export function calculateLayerStats(_features: any[]) { return { area: 0, perimeter: 0, count: 0 }; }
export function generateSlopeMap(_points: any[]) { return []; }
export const computeLayerStats = calculateLayerStats;
export type GISOperation = { id: string; name: string; description: string; category: string };
export const GIS_OPERATIONS: GISOperation[] = [
  { id: 'buffer', name: 'Buffer', description: 'Zona de influencia', category: 'Geometria' },
  { id: 'intersect', name: 'Interseção', description: 'Cruzamento de layers', category: 'Sobreposição' },
  { id: 'clip', name: 'Recorte', description: 'Recortar por mascara', category: 'Sobreposição' },
  { id: 'dissolve', name: 'Dissolve', description: 'Unir feições', category: 'Geometria' },
  { id: 'contour', name: 'Curvas de Nivel', description: 'Gerar isolinhas', category: 'Terreno' },
];

/** Download QML file */
export function downloadQML(content: string, filename: string) {
  const blob = new Blob([content], { type: 'application/xml' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
}
