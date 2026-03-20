// ============================================================================
// excelExport.ts — Exportação Excel + HTML (MODULE 19)
// Ported from nery/src/lib/excelExport.ts
// ============================================================================

import type { TrechoCalculado, ResumoGeral } from './engineeringTypes';
import type { SystemConfig } from './engineeringConfig';
import { toLegacyParams } from './engineeringConfig';

declare var XLSX: any;

/** Export HTML dashboard */
export function exportarHTML(trechos: TrechoCalculado[], resumo: ResumoGeral, config: SystemConfig, logs: any[] = []) {
  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Dashboard SABESP</title></head><body>
<h1>${config.projeto.nome}</h1><p>${resumo.totalTrechos} trechos | ${(resumo.totalExtensao ?? 0).toFixed(0)}m | R$ ${(resumo.totalCustoBDI ?? 0).toFixed(2)}</p>
<table border="1"><tr><th>Trecho</th><th>Ext</th><th>DN</th><th>Custo BDI</th></tr>
${trechos.map(t => `<tr><td>${t.montante}→${t.jusante}</td><td>${t.extensao}m</td><td>${t.dn * 1000}mm</td><td>R$ ${(t.custoTotalBDI ?? 0).toFixed(2)}</td></tr>`).join('')}
</table></body></html>`;
  const blob = new Blob([html], { type: 'text/html' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `dashboard_sabesp_${new Date().toISOString().slice(0, 10)}.html`;
  a.click();
}

export function exportarExcel(trechos: TrechoCalculado[], resumo: ResumoGeral, config: SystemConfig) {
  if (typeof XLSX === 'undefined') {
    // Try dynamic import
    import('xlsx').then(mod => {
      const XLSX = mod;
      doExport(XLSX, trechos, resumo, config);
    }).catch(() => {
      alert('SheetJS nao disponivel. Instale xlsx.');
    });
    return;
  }
  doExport(XLSX, trechos, resumo, config);
}

function doExport(XLSX: any, trechos: TrechoCalculado[], resumo: ResumoGeral, config: SystemConfig) {
  const wb = XLSX.utils.book_new();

  // Aba 1: Dados
  const dados = trechos.map(t => ({
    'Montante': t.montante, 'Jusante': t.jusante, 'Rua': t.nomeRua,
    'Ext (m)': t.extensao, 'DN (mm)': t.dn * 1000, 'Material': t.material,
    'CT Mont': t.cotaTerrenoMontante, 'CT Jus': t.cotaTerrenoJusante,
    'CF Mont': t.cotaFundoMontante, 'CF Jus': t.cotaFundoJusante,
    'Prof (m)': t.profundidade, 'Decliv (%)': +((t.declividade * 100) ?? 0).toFixed(3),
    'Status': t.status,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dados), 'Dados');

  // Aba 2: Quantitativos
  const quant = trechos.map(t => ({
    'Trecho': `${t.montante}-${t.jusante}`,
    'Escav (m³)': +(t.volumeEscavacao ?? 0).toFixed(2),
    'Lastro (m³)': +(t.volumeLastro ?? 0).toFixed(2),
    'Envolt (m³)': +(t.volumeEnvoltorio ?? 0).toFixed(2),
    'Reat (m³)': +(t.volumeReaterro ?? 0).toFixed(2),
    'Exc (m³)': +(t.volumeExcedente ?? 0).toFixed(2),
    'Asfalto (m²)': +(t.areaPavimentacaoAsfalto ?? 0).toFixed(2),
    'Passeio (m²)': +(t.areaPavimentacaoPasseio ?? 0).toFixed(2),
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(quant), 'Quantitativos');

  // Aba 3: Custos
  const custos = trechos.map(t => ({
    'Trecho': `${t.montante}-${t.jusante}`,
    'Escav (R$)': +(t.custoEscavacao ?? 0).toFixed(2),
    'Lastro (R$)': +(t.custoLastro ?? 0).toFixed(2),
    'Reat (R$)': +(t.custoReaterro ?? 0).toFixed(2),
    'Assent (R$)': +(t.custoAssentamento ?? 0).toFixed(2),
    'Pav (R$)': +((t.custoPavimentacaoAsfalto + t.custoPavimentacaoPasseio) ?? 0).toFixed(2),
    'Total (R$)': +(t.custoTotal ?? 0).toFixed(2),
    'Total BDI (R$)': +(t.custoTotalBDI ?? 0).toFixed(2),
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(custos), 'Custos');

  // Aba 4: Resumo
  const res = [
    { 'Item': 'Trechos', 'Valor': resumo.totalTrechos, 'Unidade': 'un' },
    { 'Item': 'Extensao', 'Valor': +(resumo.totalExtensao ?? 0).toFixed(2), 'Unidade': 'm' },
    { 'Item': 'Vol Escavacao', 'Valor': +(resumo.totalVolumeEscavacao ?? 0).toFixed(2), 'Unidade': 'm³' },
    { 'Item': 'Custo s/BDI', 'Valor': +(resumo.totalCusto ?? 0).toFixed(2), 'Unidade': 'R$' },
    { 'Item': 'Custo c/BDI', 'Valor': +(resumo.totalCustoBDI ?? 0).toFixed(2), 'Unidade': 'R$' },
    { 'Item': 'Prazo', 'Valor': +(resumo.totalDias ?? 0).toFixed(1), 'Unidade': 'dias' },
    { 'Item': 'Projeto', 'Valor': config.projeto.nome, 'Unidade': '' },
    { 'Item': 'BDI', 'Valor': `${config.bdi.percentual}%`, 'Unidade': '' },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(res), 'Resumo');

  const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `quantitativos_obra_${new Date().toISOString().slice(0, 10)}.xlsx`;
  a.click();
}
