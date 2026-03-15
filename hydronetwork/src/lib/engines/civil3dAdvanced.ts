// ============================================================================
// civil3dAdvanced.ts — Scripts LISP/SCR para Civil 3D (MODULE 22)
// ============================================================================

import type { TrechoRede } from './engineeringTypes';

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
    lisp += `  (command "._INSERT" "PV_BLOCK" (list ${pv.x.toFixed(4)} ${pv.y.toFixed(4)} ${pv.ct.toFixed(4)}) 1 1 0)\n`;
    lisp += `  (command "._-MTEXT" (list ${(pv.x + 1).toFixed(4)} ${(pv.y + 1).toFixed(4)}) "h" "0.5" "" "${nome}" "")\n`;
  });

  lisp += `  (setvar "CMDECHO" 1)\n  (command "._UNDO" "_End")\n  (princ (strcat "\\n" (itoa ${pvs.size}) " PVs inseridos."))\n  (princ)\n)\n`;
  return lisp;
}

/** Gera script SCR para desenhar trechos */
export function gerarSCRTrechos(trechos: TrechoRede[]): string {
  let scr = `;;; ConstruData — Desenhar trechos\n;;; ${trechos.length} trechos\n\n_LAYER _Make REDE_ESGOTO _Color 3 REDE_ESGOTO \n\n`;

  trechos.forEach(t => {
    if (t.coordX && (t.coordXJusante ?? 0) !== 0) {
      scr += `_LINE ${t.coordX.toFixed(4)},${t.coordY.toFixed(4)} ${(t.coordXJusante ?? 0).toFixed(4)},${(t.coordYJusante ?? 0).toFixed(4)} \n`;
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
    xml += `      <Extensao>${t.extensao.toFixed(2)}</Extensao>\n`;
    xml += `      <DN>${(t.dn * 1000).toFixed(0)}</DN>\n`;
    xml += `      <Material>${t.material}</Material>\n`;
    xml += `      <CotaTerMont>${t.cotaTerrenoMontante.toFixed(3)}</CotaTerMont>\n`;
    xml += `      <CotaTerJus>${t.cotaTerrenoJusante.toFixed(3)}</CotaTerJus>\n`;
    xml += `      <CotaColMont>${t.cotaFundoMontante.toFixed(3)}</CotaColMont>\n`;
    xml += `      <CotaColJus>${t.cotaFundoJusante.toFixed(3)}</CotaColJus>\n`;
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
