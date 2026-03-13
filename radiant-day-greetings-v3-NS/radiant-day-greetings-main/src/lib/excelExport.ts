// Exportação Excel - Sistema SABESP v5
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import type { TrechoCalculado, ResumoGeral } from './engineeringTypes';
import type { SystemConfig } from './engineeringConfig';
import { toLegacyConfig } from './engineeringConfig';

export function exportarExcel(
  trechos: TrechoCalculado[],
  resumo: ResumoGeral,
  config: SystemConfig
) {
  const legacy = toLegacyConfig(config);
  const wb = XLSX.utils.book_new();

  // Aba 1: Dados Brutos
  const dadosBrutos = trechos.map(t => ({
    'Montante': t.montante,
    'Jusante': t.jusante,
    'Rua': t.nomeRua,
    'Extensão (m)': t.extensao,
    'DN (mm)': t.dn * 1000,
    'Material': t.material,
    'CT Mont. (m)': t.cotaTerrenoMontante,
    'CT Jus. (m)': t.cotaTerrenoJusante,
    'CF Mont. (m)': t.cotaFundoMontante,
    'CF Jus. (m)': t.cotaFundoJusante,
    'Prof. (m)': t.profundidade,
    'Decliv. (%)': (t.declividade * 100).toFixed(3),
    'Vazão (m³/s)': t.vazaoM3s,
    'Status': t.status,
  }));
  const ws1 = XLSX.utils.json_to_sheet(dadosBrutos);
  XLSX.utils.book_append_sheet(wb, ws1, 'Dados da Rede');

  // Aba 2: Quantitativos
  const quantitativos = trechos.map(t => ({
    'Trecho': `${t.montante}-${t.jusante}`,
    'Vol. Escavação (m³)': +t.volumeEscavacao.toFixed(2),
    'Vol. Lastro (m³)': +t.volumeLastro.toFixed(2),
    'Vol. Envoltório (m³)': +t.volumeEnvoltorio.toFixed(2),
    'Vol. Reaterro (m³)': +t.volumeReaterro.toFixed(2),
    'Vol. Excedente (m³)': +t.volumeExcedente.toFixed(2),
    'Área Asfalto (m²)': +t.areaPavimentacaoAsfalto.toFixed(2),
    'Área Passeio (m²)': +t.areaPavimentacaoPasseio.toFixed(2),
  }));
  const ws2 = XLSX.utils.json_to_sheet(quantitativos);
  XLSX.utils.book_append_sheet(wb, ws2, 'Quantitativos');

  // Aba 3: Custos
  const custos = trechos.map(t => ({
    'Trecho': `${t.montante}-${t.jusante}`,
    'Escavação (R$)': +t.custoEscavacao.toFixed(2),
    'Lastro (R$)': +t.custoLastro.toFixed(2),
    'Envoltório (R$)': +t.custoEnvoltorio.toFixed(2),
    'Reaterro (R$)': +t.custoReaterro.toFixed(2),
    'Assentamento (R$)': +t.custoAssentamento.toFixed(2),
    'Pav. Asfalto (R$)': +t.custoPavimentacaoAsfalto.toFixed(2),
    'Pav. Passeio (R$)': +t.custoPavimentacaoPasseio.toFixed(2),
    'Total s/ BDI (R$)': +t.custoTotal.toFixed(2),
    'Total c/ BDI (R$)': +t.custoTotalBDI.toFixed(2),
  }));
  const ws3 = XLSX.utils.json_to_sheet(custos);
  XLSX.utils.book_append_sheet(wb, ws3, 'Custos');

  // Aba 4: Cronograma
  let diaAcumulado = 0;
  const cronograma = trechos.map(t => {
    const inicio = diaAcumulado;
    diaAcumulado += t.diasTotalTrecho;
    return {
      'Trecho': `${t.montante}-${t.jusante}`,
      'Dias Escavação': +t.diasEscavacao.toFixed(1),
      'Dias Assentamento': +t.diasAssentamento.toFixed(1),
      'Dias Pavimentação': +t.diasPavimentacao.toFixed(1),
      'Total Dias': +t.diasTotalTrecho.toFixed(1),
      'Início (dia)': +inicio.toFixed(1),
      'Fim (dia)': +diaAcumulado.toFixed(1),
    };
  });
  const ws4 = XLSX.utils.json_to_sheet(cronograma);
  XLSX.utils.book_append_sheet(wb, ws4, 'Cronograma');

  // Aba 5: Resumo
  const resumoData = [
    { 'Item': 'Total de Trechos', 'Valor': resumo.totalTrechos, 'Unidade': 'un' },
    { 'Item': 'Extensão Total', 'Valor': +resumo.totalExtensao.toFixed(2), 'Unidade': 'm' },
    { 'Item': 'Volume Escavação', 'Valor': +resumo.totalVolumeEscavacao.toFixed(2), 'Unidade': 'm³' },
    { 'Item': 'Volume Lastro', 'Valor': +resumo.totalVolumeLastro.toFixed(2), 'Unidade': 'm³' },
    { 'Item': 'Volume Envoltório', 'Valor': +resumo.totalVolumeEnvoltorio.toFixed(2), 'Unidade': 'm³' },
    { 'Item': 'Volume Reaterro', 'Valor': +resumo.totalVolumeReaterro.toFixed(2), 'Unidade': 'm³' },
    { 'Item': 'Área Asfalto', 'Valor': +resumo.totalAreaAsfalto.toFixed(2), 'Unidade': 'm²' },
    { 'Item': 'Custo Total (s/ BDI)', 'Valor': +resumo.totalCusto.toFixed(2), 'Unidade': 'R$' },
    { 'Item': 'Custo Total (c/ BDI)', 'Valor': +resumo.totalCustoBDI.toFixed(2), 'Unidade': 'R$' },
    { 'Item': 'Prazo Total', 'Valor': +resumo.totalDias.toFixed(1), 'Unidade': 'dias' },
    { 'Item': 'Projeto', 'Valor': config.projeto.nome, 'Unidade': '' },
    { 'Item': 'Engenheiro', 'Valor': config.projeto.engenheiroResponsavel, 'Unidade': '' },
    { 'Item': 'BDI', 'Valor': `${config.bdi.percentual}%`, 'Unidade': '' },
    { 'Item': 'Contrato', 'Valor': config.projeto.contrato, 'Unidade': '' },
  ];
  const ws5 = XLSX.utils.json_to_sheet(resumoData);
  XLSX.utils.book_append_sheet(wb, ws5, 'Resumo Geral');

  // Aba 6: Parâmetros
  const p = legacy.parametros;
  const params = [
    { 'Parâmetro': 'Largura da Vala', 'Valor': p.larguraVala, 'Unidade': 'm' },
    { 'Parâmetro': 'Talude', 'Valor': `1:${p.talude}`, 'Unidade': '' },
    { 'Parâmetro': 'Espessura Lastro', 'Valor': p.espessuraLastro, 'Unidade': 'm' },
    { 'Parâmetro': 'Espessura Envoltório', 'Valor': p.espessuraEnvoltorio, 'Unidade': 'm' },
    { 'Parâmetro': 'Fator Empolamento', 'Valor': p.fatorEmpolamento, 'Unidade': '' },
    { 'Parâmetro': 'BDI', 'Valor': p.bdi, 'Unidade': '' },
    { 'Parâmetro': 'Custo Escavação', 'Valor': p.custosUnitarios.escavacaoM3, 'Unidade': 'R$/m³' },
    { 'Parâmetro': 'Custo Lastro', 'Valor': p.custosUnitarios.lastroM3, 'Unidade': 'R$/m³' },
    { 'Parâmetro': 'Custo Reaterro', 'Valor': p.custosUnitarios.reaterroM3, 'Unidade': 'R$/m³' },
    { 'Parâmetro': 'Custo Assentamento', 'Valor': p.custosUnitarios.assentamentoM, 'Unidade': 'R$/m' },
    { 'Parâmetro': 'Custo Pav. Asfalto', 'Valor': p.custosUnitarios.pavimentacaoAsfaltoM2, 'Unidade': 'R$/m²' },
    { 'Parâmetro': 'Custo Pav. Passeio', 'Valor': p.custosUnitarios.pavimentacaoPasseioM2, 'Unidade': 'R$/m²' },
    { 'Parâmetro': 'Coef. Manning', 'Valor': config.hidraulica.coefManning, 'Unidade': 'n' },
    { 'Parâmetro': 'V mín', 'Valor': config.hidraulica.vMinMs, 'Unidade': 'm/s' },
    { 'Parâmetro': 'τ mín', 'Valor': config.hidraulica.tauMinPa, 'Unidade': 'Pa' },
  ];
  const ws6 = XLSX.utils.json_to_sheet(params);
  XLSX.utils.book_append_sheet(wb, ws6, 'Parâmetros');

  const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  saveAs(blob, `quantitativos_obra_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportarHTML(
  trechos: TrechoCalculado[],
  resumo: ResumoGeral,
  config: SystemConfig,
  logs: { timestamp: string; level: string; module: string; message: string }[]
) {
  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<title>Dashboard SABESP v5 - ${config.projeto.nome}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Segoe UI', sans-serif; background: #0f172a; color: #e2e8f0; padding: 20px; }
  h1 { color: #38bdf8; margin-bottom: 10px; }
  h2 { color: #7dd3fc; margin: 20px 0 10px; border-bottom: 1px solid #334155; padding-bottom: 5px; }
  table { width: 100%; border-collapse: collapse; margin: 10px 0 20px; font-size: 13px; }
  th { background: #1e3a5f; color: #7dd3fc; padding: 8px; text-align: left; }
  td { padding: 6px 8px; border-bottom: 1px solid #1e293b; }
  tr:hover td { background: #1e293b; }
  .card { background: #1e293b; border-radius: 8px; padding: 16px; margin: 10px 0; }
  .log-entry { font-family: monospace; font-size: 11px; line-height: 1.6; }
  .log-INFO { color: #38bdf8; } .log-SUCCESS { color: #4ade80; }
  .log-WARNING { color: #fbbf24; } .log-ERROR { color: #f87171; }
  .log-DEBUG { color: #94a3b8; }
  .status-ok { color: #4ade80; } .status-alerta { color: #fbbf24; } .status-erro { color: #f87171; }
  .summary-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; }
  .summary-item { background: #0f172a; border: 1px solid #334155; border-radius: 6px; padding: 12px; }
  .summary-value { font-size: 24px; font-weight: bold; color: #38bdf8; }
  .summary-label { font-size: 12px; color: #94a3b8; }
  details { margin: 10px 0; }
  summary { cursor: pointer; color: #38bdf8; font-weight: bold; }
  pre { background: #0f172a; padding: 12px; border-radius: 6px; overflow-x: auto; font-size: 11px; }
</style>
</head>
<body>
<h1>🔧 Dashboard SABESP v5 — ${config.projeto.nome}</h1>
<p>Gerado em: ${new Date().toLocaleString('pt-BR')} | Engenheiro: ${config.projeto.engenheiroResponsavel} | Contrato: ${config.projeto.contrato}</p>

<h2>📊 Resumo Geral</h2>
<div class="summary-grid">
  <div class="summary-item"><div class="summary-value">${resumo.totalTrechos}</div><div class="summary-label">Trechos</div></div>
  <div class="summary-item"><div class="summary-value">${resumo.totalExtensao.toFixed(0)}m</div><div class="summary-label">Extensão Total</div></div>
  <div class="summary-item"><div class="summary-value">${resumo.totalVolumeEscavacao.toFixed(0)}m³</div><div class="summary-label">Vol. Escavação</div></div>
  <div class="summary-item"><div class="summary-value">R$ ${resumo.totalCustoBDI.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</div><div class="summary-label">Custo Total (c/ BDI ${config.bdi.percentual}%)</div></div>
  <div class="summary-item"><div class="summary-value">${resumo.totalDias.toFixed(0)} dias</div><div class="summary-label">Prazo Estimado</div></div>
  <div class="summary-item"><div class="summary-value">${resumo.trechosComAlerta}</div><div class="summary-label">Alertas</div></div>
</div>

<h2>📋 Dados Calculados</h2>
<table>
<tr><th>Trecho</th><th>Rua</th><th>Ext.</th><th>DN</th><th>Prof.</th><th>Esc.(m³)</th><th>Reat.(m³)</th><th>Custo BDI</th><th>Dias</th><th>Status</th></tr>
${trechos.map(t => `<tr>
<td>${t.montante}→${t.jusante}</td>
<td>${t.nomeRua || '-'}</td>
<td>${t.extensao}m</td>
<td>${t.dn * 1000}mm</td>
<td>${t.profundidade}m</td>
<td>${t.volumeEscavacao.toFixed(1)}</td>
<td>${t.volumeReaterro.toFixed(1)}</td>
<td>R$ ${t.custoTotalBDI.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
<td>${t.diasTotalTrecho.toFixed(1)}</td>
<td class="status-${t.status}">${t.status.toUpperCase()}</td>
</tr>`).join('\n')}
</table>

<h2>📝 Logs de Processamento</h2>
<div class="card">
${logs.map(l => `<div class="log-entry log-${l.level}">[${l.timestamp}] [${l.level}] [${l.module}] ${l.message}</div>`).join('\n')}
</div>

<h2>⚙️ Configuração v5</h2>
<details open><summary>Parâmetros Completos</summary>
<pre>${JSON.stringify(config, null, 2)}</pre>
</details>

<hr style="margin:20px 0;border-color:#334155">
<p style="color:#64748b;font-size:11px">Sistema Integrado SABESP v5.0 | ABNT NBR 9649 | NBR 9814 | NBR 12207 | SINAPI/SABESP | Gerado automaticamente</p>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  saveAs(blob, `dashboard_sabesp_v5_${new Date().toISOString().slice(0, 10)}.html`);
}
