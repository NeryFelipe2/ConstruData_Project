// ============================================================================
// civil3dAdvanced.ts — Scripts LISP/SCR para Civil 3D (MODULE 22)
// ============================================================================

import type { TrechoRede } from './engineeringTypes';

// Types and stubs for Civil3DAvancado page
export interface SurfacePoint { x: number; y: number; z: number; }
export interface Surface { name: string; points: SurfacePoint[]; triangles: number[][]; }
export interface Alignment { name: string; points: { station: number; x: number; y: number }[]; length: number; }
export interface Profile { alignment: string; points: { station: number; elevation: number }[]; }
export interface CrossSection { station: number; areaCorte: number; areaAterro: number; }
export interface EarthworkResult { volumeCorte: number; volumeAterro: number; balance: number; sections: CrossSection[]; }
export function generateTINSurface(points: SurfacePoint[]): Surface { return { name: 'TIN', points, triangles: [] }; }
export function createAlignment(points: { x: number; y: number }[]): Alignment { let len = 0; for (let i = 1; i < points.length; i++) len += Math.sqrt((points[i].x - points[i-1].x)**2 + (points[i].y - points[i-1].y)**2); return { name: 'AL-1', points: points.map((p, i) => ({ station: i * 10, x: p.x, y: p.y })), length: len }; }
export function createProfile(alignment: Alignment, surface: Surface): Profile { return { alignment: alignment.name, points: alignment.points.map(p => ({ station: p.station, elevation: 100 })) }; }
export function calcularVolumesMovimentoTerra(sections: CrossSection[], dist: number): EarthworkResult { const vc = sections.reduce((s, cs) => s + cs.areaCorte * dist, 0); const va = sections.reduce((s, cs) => s + cs.areaAterro * dist, 0); return { volumeCorte: vc, volumeAterro: va, balance: vc - va, sections }; }
export function exportLandXML(surface: Surface, alignment: Alignment): string { return `<?xml version="1.0"?><LandXML><Surface name="${surface.name}"/></LandXML>`; }
export function parseLandXML(xml: string): { surface: Surface | null; alignment: Alignment | null } { return { surface: null, alignment: null }; }

/** Gera script LISP para inserir PVs no Civil 3D */
export function gerarLISPInsertPVs(trechos: TrechoRede[]): string {
  const pvs = new Map<string, { x: number; y: number; ct: number }>();
  trechos.forEach(t => {
    if (t.coordX && !pvs.has(t.montante)) {
      pvs.set(t.montante, { x: t.coordX, y: t.coordY, ct: t.cotaTerrenoMontante });
    }
  });

  let lisp = `;;; ConstruData — Inserir PVs no Civil 3D\n;;; Gerado em ${new Date().toISOString()}\n;;; ${pvs.size} PVs\n\n(defun C:CDT-INSERT-PVS (/ pt nome)\n  (command "._UNDO" "_Begin")\n  (setvar "CMDECHO" 0)\n`;

  pvs.forEach((pv, nome) => {
    lisp += `  (command "._INSERT" "PV_BLOCK" (list ${(pv.x ?? 0).toFixed(4)} ${(pv.y ?? 0).toFixed(4)} ${(pv.ct ?? 0).toFixed(4)}) 1 1 0)\n`;
    lisp += `  (command "._-MTEXT" (list ${((pv.x + 1) ?? 0).toFixed(4)} ${((pv.y + 1) ?? 0).toFixed(4)}) "h" "0.5" "" "${nome}" "")\n`;
  });

  lisp += `  (setvar "CMDECHO" 1)\n  (command "._UNDO" "_End")\n  (princ (strcat "\\n" (itoa ${pvs.size}) " PVs inseridos."))\n  (princ)\n)\n`;
  return lisp;
}

/** Gera script SCR para desenhar trechos */
export function gerarSCRTrechos(trechos: TrechoRede[]): string {
  let scr = `;;; ConstruData — Desenhar trechos\n;;; ${trechos.length} trechos\n\n_LAYER _Make REDE_ESGOTO _Color 3 REDE_ESGOTO \n\n`;

  trechos.forEach(t => {
    if (t.coordX && (t.coordXJusante ?? 0) !== 0) {
      scr += `_LINE ${(t.coordX ?? 0).toFixed(4)},${(t.coordY ?? 0).toFixed(4)} ${(t.coordXJusante ?? 0).toFixed(4)},${(t.coordYJusante ?? 0).toFixed(4)} \n`;
    }
  });

  return scr;
}

/** Gera XML ProSaneamento para importação */
export function gerarXMLProSaneamento(trechos: TrechoRede[]): string {
  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<ProSaneamento version="2.0">\n  <Rede>\n`;

  trechos.forEach((t, i) => {
    xml += `    <Trecho id="${i + 1}">\n`;
    xml += `      <Montante>${t.montante}</Montante>\n`;
    xml += `      <Jusante>${t.jusante}</Jusante>\n`;
    xml += `      <Extensao>${(t.extensao ?? 0).toFixed(2)}</Extensao>\n`;
    xml += `      <DN>${((t.dn * 1000) ?? 0).toFixed(0)}</DN>\n`;
    xml += `      <Material>${t.material}</Material>\n`;
    xml += `      <CotaTerMont>${(t.cotaTerrenoMontante ?? 0).toFixed(3)}</CotaTerMont>\n`;
    xml += `      <CotaTerJus>${(t.cotaTerrenoJusante ?? 0).toFixed(3)}</CotaTerJus>\n`;
    xml += `      <CotaColMont>${(t.cotaFundoMontante ?? 0).toFixed(3)}</CotaColMont>\n`;
    xml += `      <CotaColJus>${(t.cotaFundoJusante ?? 0).toFixed(3)}</CotaColJus>\n`;
    xml += `    </Trecho>\n`;
  });

  xml += `  </Rede>\n</ProSaneamento>`;
  return xml;
}

/** Download script file */
export function downloadScript(content: string, filename: string, type: string = 'text/plain') {
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
}
