// ============================================================================
// exporters/index.ts — Exportadores: QML, CSV, MD, HTML Dashboard
// ============================================================================

import { Nucleo, Trecho, ConfigProjeto, r2 } from '../types/core';
import { PipelineResult } from '../pipeline/autoPipeline';

// ── QML (estilo QGIS) ───────────────────────────────────────────────────

export function gerarQML(): string {
  const cats = [
    { valor: 'Sem dados', cor: '170,170,170,255', label: 'Sem dados' },
    { valor: 'Baixo',     cor: '0,200,83,255',    label: 'Baixo (≤30d)' },
    { valor: 'Medio',     cor: '255,214,0,255',   label: 'Médio (31–90d)' },
    { valor: 'Alto',      cor: '255,109,0,255',   label: 'Alto (91–180d)' },
    { valor: 'Critico',   cor: '213,0,0,255',     label: 'Crítico (>180d)' },
  ];

  let catXml = '';
  let symXml = '';
  cats.forEach((c, i) => {
    catXml += `    <category value="${c.valor}" label="${c.label}" render="true" symbol="${i}"/>\n`;
    symXml += `    <symbol name="${i}" type="marker" alpha="1">
      <layer class="SimpleMarker">
        <prop k="color" v="${c.cor}"/>
        <prop k="outline_color" v="80,80,80,255"/>
        <prop k="outline_width" v="0.3"/>
        <prop k="size" v="5"/>
        <prop k="size_unit" v="MM"/>
        <prop k="name" v="circle"/>
      </layer>
    </symbol>\n`;
  });

  return `<!DOCTYPE qgis PUBLIC "http://mrcc.com/qgis.dtd" "SYSTEM">
<qgis version="3.0" styleCategories="AllStyleCategories">
  <renderer-v2 type="categorizedSymbol" attr="URGENCIA" forcerasterrender="0" enableorderby="0">
    <categories>
${catXml}    </categories>
    <symbols>
${symXml}    </symbols>
  </renderer-v2>
  <labeling type="simple">
    <settings>
      <text-style fieldName="TAG" fontSize="7" fontFamily="Arial" textColor="0,0,0,255"/>
      <placement placement="0"/>
      <rendering scaleVisibility="1" scaleMin="1" scaleMax="50000"/>
    </settings>
  </labeling>
</qgis>`;
}

// ── CSV (nucleos enriquecido) ────────────────────────────────────────────

export function gerarCSVNucleos(nucleos: Nucleo[]): string {
  const campos = [
    'tag', 'nome', 'setor', 'ligAgua', 'ligEsgoto', 'ligTotal', 'domicilios',
    'tipoTerreno', 'dificuldade', 'coeficiente',
    'extAgua_m', 'extEsgoto_m', 'extTotal_m', 'metragemReal_m',
    'volEscavacao_m3', 'volReaterro_m3', 'numPVs', 'areaPavim_m2',
    'custoRedeAgua', 'custoRedeEsgoto', 'custoEscavacao', 'custoReaterro',
    'custoPVs', 'custoRamaisAgua', 'custoRamaisEsgoto', 'custoCaixas',
    'custoPavimento', 'custoFixo', 'custoSubtotal', 'custoBDI', 'custoTotal',
    'custoPorMetro', 'custoPorLigacao', 'eficiencia',
    'diasNecessarios', 'semanas', 'meses', 'equipes30d',
    'urgencia', 'corHeatmap', 'prioridade',
    'rankCusto', 'rankLigacoes', 'rankTempo', 'pctDoTotal',
    'dataInicio', 'dataFim',
  ];

  const header = '\uFEFF' + campos.join(','); // BOM + header
  const rows = nucleos.map(n =>
    campos.map(c => {
      const val = (n as any)[c];
      if (val === undefined || val === null) return '';
      if (typeof val === 'string' && val.includes(',')) return `"${val}"`;
      return String(val);
    }).join(',')
  );

  return [header, ...rows].join('\n');
}

// ── Relatório técnico MD ─────────────────────────────────────────────────

export function gerarRelatorioMD(result: PipelineResult, cfg: ConfigProjeto): string {
  const r = result.resumo;
  const ativos = result.nucleos.filter(n => n.ligTotal > 0);
  const totalLigAgua = ativos.reduce((s, n) => s + n.ligAgua, 0);
  const totalLigEsg = ativos.reduce((s, n) => s + n.ligEsgoto, 0);

  const top10 = [...ativos].sort((a, b) => b.custoTotal - a.custoTotal).slice(0, 10);

  const heatmapRows = result.heatmap
    .map(h => `| ${h.nivel} | ${h.nucleos} | ${(h.ligacoes ?? 0).toLocaleString('pt-BR')} | R$ ${(h.custo ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 0 })} |`)
    .join('\n');

  const top10Rows = top10
    .map((n, i) => `| ${i + 1} | ${n.tag} | ${n.nome.substring(0, 40)} | ${(n.ligTotal ?? 0).toLocaleString('pt-BR')} | R$ ${(n.custoTotal ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 0 })} | ${n.urgencia} |`)
    .join('\n');

  const now = new Date();
  const dataStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  return `# RELATÓRIO — SE LIGA NA REDE SANTOS SP  (ConstruData/HydroNetwork)
**Gerado:** ${dataStr}  |  **BDI:** ${cfg.bdiPercent}%  |  **Prod.:** ${cfg.produtividade_m_dia} m/eq/dia

## RESUMO
| Indicador | Valor |
|---|---|
| Núcleos mapeados | ${result.nucleos.length} |
| Núcleos ativos | ${ativos.length} |
| Trechos | ${r?.totalTrechos || 0} |
| Extensão total | ${r?(.extensaoTotal_m ?? 0).toLocaleString('pt-BR')} m |
| Ligações ÁGUA | ${(totalLigAgua ?? 0).toLocaleString('pt-BR')} |
| Ligações ESGOTO | ${(totalLigEsg ?? 0).toLocaleString('pt-BR')} |
| **TOTAL LIGAÇÕES** | **${r?(.ligacoesTotal ?? 0).toLocaleString('pt-BR')}** |
| **CUSTO TOTAL** | **R$ ${r?(.custoTotal ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}** |
| Equipes | ${r?.numEquipes || 0} |
| Semanas | ${r?.totalSemanas || 0} |

## HEATMAP
| Nível | Núcleos | Ligações | Custo |
|---|---|---|---|
${heatmapRows}

## TOP 10 CUSTO
| # | TAG | Nome | Lig | Custo | Urgência |
|---|---|---|---|---|---|
${top10Rows}
`;
}

// ── GeoJSON Ordens de Serviço ────────────────────────────────────────────

export function gerarGeoJSONOS(nucleos: Nucleo[]): string {
  const features = nucleos.filter(n => n.ligTotal > 0).map((n, i) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [0, 0] },
    properties: {
      numero: `OS-${String(i + 1).padStart(4, '0')}`,
      nome: n.nome,
      setor: n.setor,
      urgencia: n.urgencia,
      status: 'planejamento',
      ligacoes: n.ligTotal,
      extensao: n.extTotal_m,
      custo_total: n.custoTotal,
      percent_concluido: 0,
      material: 'PVC',
      dn_agua: 50,
      dn_esgoto: 200,
    },
  }));

  return JSON.stringify({ type: 'FeatureCollection', features }, null, 2);
}

// ── CSV Trechos (detalhamento) ───────────────────────────────────────────

export function gerarCSVTrechos(trechos: Trecho[]): string {
  const campos = [
    'id', 'pvInicio', 'pvFim', 'nomeRua', 'area',
    'comprimento_m', 'dn_mm', 'material', 'profMedia_m',
    'declividade', 'tipoPavimento',
    'velocidadeManning', 'tensaoTrativaPA', 'lamina_yd', 'okGeral',
    'escavacao_m3', 'reaterro_m3', 'asfalto_m2',
    'subtotalSemBDI', 'totalComBDI', 'percentDoTotal',
    'equipe', 'dataInicioPlan', 'dataFimPlan', 'duracaoDias',
    'statusExec', 'pctConcluido',
  ];

  const header = '\uFEFF' + campos.join(',');
  const rows = trechos.map(t =>
    campos.map(c => {
      const val = (t as any)[c];
      if (val === undefined || val === null) return '';
      if (typeof val === 'boolean') return val ? '✓' : '✗';
      if (typeof val === 'string' && val.includes(',')) return `"${val}"`;
      return String(val);
    }).join(',')
  );

  return [header, ...rows].join('\n');
}
