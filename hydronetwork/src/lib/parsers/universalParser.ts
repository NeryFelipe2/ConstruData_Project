// ============================================================================
// universalParser.ts — Parser Universal Multi-formato
// Detecta: DXF, CSV, XLSX, SHP, GPKG, GeoJSON → normaliza para RawImport
// ============================================================================

import { RawImport, RawTrecho, RawNucleo } from '../types/core';

/** Detecta formato por extensão ou conteúdo */
export function detectarFormato(nome: string, conteudo?: ArrayBuffer): string {
  const ext = nome.split('.').pop()?.toLowerCase() || '';
  if (['dxf'].includes(ext)) return 'dxf';
  if (['csv', 'tsv'].includes(ext)) return 'csv';
  if (['xlsx', 'xls'].includes(ext)) return 'xlsx';
  if (['shp'].includes(ext)) return 'shp';
  if (['gpkg'].includes(ext)) return 'gpkg';
  if (['geojson', 'json'].includes(ext)) return 'geojson';
  return 'desconhecido';
}

// ── Parser CSV ───────────────────────────────────────────────────────────

export function parseCSV(texto: string, arquivo: string): RawImport {
  const linhas = texto.trim().split('\n');
  if (linhas.length < 2) return { trechos: [], nucleos: [], formato: 'csv', arquivo };

  const header = linhas[0].replace(/^\uFEFF/, '').split(',').map(h => h.trim().toUpperCase());
  const rows = linhas.slice(1).map(l => {
    const vals = l.split(',');
    const obj: Record<string, string> = {};
    header.forEach((h, i) => { obj[h] = (vals[i] || '').trim(); });
    return obj;
  });

  // Detectar se é tabela de núcleos ou trechos
  if (header.includes('TAG') && (header.includes('LIG_TOTAL') || header.includes('LIG_AGUA'))) {
    return parseCSVNucleos(rows, arquivo);
  }
  if (header.includes('MONTANTE') || header.includes('PV_INICIO') || header.includes('MONT')) {
    return parseCSVTrechos(rows, arquivo);
  }

  // Tenta inferir
  return parseCSVTrechos(rows, arquivo);
}

function parseCSVTrechos(rows: Record<string, string>[], arquivo: string): RawImport {
  const trechos: RawTrecho[] = rows.map(r => ({
    pvInicio: r['MONTANTE'] || r['PV_INICIO'] || r['MONT'] || r['PV INICIO'] || '',
    pvFim: r['JUSANTE'] || r['PV_FIM'] || r['JUS'] || r['PV FIM'] || '',
    nomeRua: r['RUA'] || r['NOME_RUA'] || r['LOGRADOURO'] || '',
    comprimento_m: parseFloat(r['EXT.(M)'] || r['COMPRIMENTO'] || r['EXT_M'] || r['COMP'] || r['COMP (M)'] || '0'),
    dn_mm: parseInt(r['DN(MM)'] || r['DN'] || r['DN_MM'] || '200'),
    material: r['MATERIAL'] || r['MAT'] || 'PVC',
    profInicio_m: parseFloat(r['PROF INI'] || r['PROF_INI'] || r['PROF INICIO'] || '1.75'),
    profFim_m: parseFloat(r['PROF FIM'] || r['PROF_FIM'] || '1.75'),
    cotaTerrenoInicio: parseFloat(r['CT MONT.'] || r['CT_INI'] || r['CT MONT'] || '0'),
    cotaTerrenoFim: parseFloat(r['CT JUS.'] || r['CT_FIM'] || r['CT JUS'] || '0'),
    cotaFundoInicio: parseFloat(r['GI MONT.'] || r['GI_INI'] || r['GI MONT'] || '0'),
    cotaFundoFim: parseFloat(r['GI JUS.'] || r['GI_FIM'] || r['GI JUS'] || '0'),
    tipoPavimento: r['PAVIMENTO'] || r['TIPO_PAV'] || 'CIMENTADO',
    area: r['AREA'] || r['BAIRRO'] || r['SETOR'] || '',
    nucleoTag: r['NUCLEO'] || r['TAG'] || '',
  })).filter(t => t.pvInicio && t.pvFim && t.comprimento_m > 0);

  return { trechos, nucleos: [], formato: 'csv', arquivo };
}

function parseCSVNucleos(rows: Record<string, string>[], arquivo: string): RawImport {
  const nucleos: RawNucleo[] = rows.map(r => ({
    tag: r['TAG'] || '',
    nome: r['NOME'] || '',
    setor: r['SETOR'] || '',
    municipio: r['MUNICIPIO'] || 'SANTOS',
    ligAgua: parseInt(r['LIG_AGUA'] || '0'),
    ligEsgoto: parseInt(r['LIG_ESG'] || r['LIG_ESGOTO'] || '0'),
    domicilios: parseInt(r['DOMIC'] || r['DOMICILIOS'] || '0'),
  })).filter(n => n.tag);

  return { trechos: [], nucleos, formato: 'csv', arquivo };
}

// ── Parser XLSX (via SheetJS — importado externamente) ───────────────────

export function parseXLSX(workbook: any, arquivo: string): RawImport {
  // Tenta encontrar aba de trechos
  const trechosAbas = ['DETALHAMENTO', 'TRECHOS', 'TRECHOS_PLAN', 'CUSTOS POR TRECHO'];
  const nucleosAbas = ['TODOS_NUCLEOS', 'NUCLEOS', 'ATRIB_QGIS'];

  let trechos: RawTrecho[] = [];
  let nucleos: RawNucleo[] = [];

  for (const nome of trechosAbas) {
    const sheet = workbook.Sheets[nome];
    if (sheet) {
      const data = sheetToArray(sheet);
      if (data.length > 0) {
        const parsed = parseCSVTrechos(data, arquivo);
        trechos = parsed.trechos;
        break;
      }
    }
  }

  for (const nome of nucleosAbas) {
    const sheet = workbook.Sheets[nome];
    if (sheet) {
      const data = sheetToArray(sheet);
      if (data.length > 0) {
        const parsed = parseCSVNucleos(data, arquivo);
        nucleos = parsed.nucleos;
        break;
      }
    }
  }

  return { trechos, nucleos, formato: 'xlsx', arquivo };
}

function sheetToArray(sheet: any): Record<string, string>[] {
  // SheetJS XLSX.utils.sheet_to_json
  if (typeof XLSX !== 'undefined') {
    return (XLSX as any).utils.sheet_to_json(sheet, { defval: '' });
  }
  return [];
}

// ── Parser GeoJSON ───────────────────────────────────────────────────────

export function parseGeoJSON(json: any, arquivo: string): RawImport {
  if (!json?.features) return { trechos: [], nucleos: [], formato: 'geojson', arquivo };

  const features = json.features;
  const props0 = features[0]?.properties || {};

  // Detectar se são trechos (têm montante/jusante) ou núcleos (têm TAG/ligações)
  if (props0.TAG && (props0.LIG_TOTAL !== undefined || props0.AGUA_REGULARIZAR !== undefined)) {
    const nucleos: RawNucleo[] = features.map((f: any) => ({
      tag: f.properties.TAG || f.properties.TAG_NUCLEO || '',
      nome: f.properties.NOME || f.properties.NUCLEOSBSP || '',
      setor: f.properties.SETOR_ABST || f.properties.SETOR || '',
      municipio: f.properties.MUNICIPIO || 'SANTOS',
      ligAgua: parseInt(f.properties.AGUA_REGULARIZAR || f.properties.LIG_AGUA || '0'),
      ligEsgoto: parseInt(f.properties.ESGOTO_REGULARIZAR || f.properties.LIG_ESG || '0'),
      domicilios: parseInt(f.properties.DOMIC_SBSP || f.properties.DOMIC || '0'),
      coordX: f.geometry?.coordinates?.[0] || 0,
      coordY: f.geometry?.coordinates?.[1] || 0,
    }));
    return { trechos: [], nucleos, formato: 'geojson', arquivo };
  }

  if (props0.numero || props0.extensao) {
    // É um GeoJSON de OS → converter para núcleos ou trechos
    const nucleos: RawNucleo[] = features.map((f: any) => ({
      tag: f.properties.numero || '',
      nome: f.properties.nome || '',
      setor: f.properties.setor || '',
      ligAgua: 0,
      ligEsgoto: parseInt(f.properties.ligacoes || '0'),
      domicilios: parseInt(f.properties.ligacoes || '0'),
    }));
    return { trechos: [], nucleos, formato: 'geojson', arquivo };
  }

  return { trechos: [], nucleos: [], formato: 'geojson', arquivo };
}

// ── Parser DXF (simplificado — para dados extraídos) ─────────────────────

export function parseDXF(texto: string, arquivo: string): RawImport {
  const trechos: RawTrecho[] = [];
  const linhas = texto.split('\n');
  let i = 0;

  // Busca por entidades LINE no DXF → interpreta como trechos
  // O parser completo está em dxfParser.ts / importador_dwg_dxf_v5.py
  // Aqui fazemos uma versão simplificada para DXFs já processados
  const pvs: Map<string, { x: number; y: number; z: number }> = new Map();

  while (i < linhas.length) {
    const line = linhas[i].trim();

    // Buscar TEXT/MTEXT com nomes de PV
    if (line === 'TEXT' || line === 'MTEXT') {
      let nome = '', x = 0, y = 0, z = 0;
      let j = i + 1;
      while (j < linhas.length && linhas[j].trim() !== '0') {
        const code = parseInt(linhas[j].trim());
        const val = linhas[j + 1]?.trim() || '';
        if (code === 1 && val.match(/PV/i)) nome = val;
        if (code === 10) x = parseFloat(val);
        if (code === 20) y = parseFloat(val);
        if (code === 30) z = parseFloat(val);
        j += 2;
      }
      if (nome) pvs.set(nome, { x, y, z });
    }
    i++;
  }

  // Se encontrou PVs, gera trechos sequenciais
  const pvList = Array.from(pvs.entries());
  for (let k = 0; k < pvList.length - 1; k++) {
    const [nomeA, a] = pvList[k];
    const [nomeB, b] = pvList[k + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const comp = Math.sqrt(dx * dx + dy * dy);
    if (comp > 0.1 && comp < 500) {
      trechos.push({
        pvInicio: nomeA,
        pvFim: nomeB,
        comprimento_m: Math.round(comp * 100) / 100,
        dn_mm: 200,
        cotaTerrenoInicio: a.z,
        cotaTerrenoFim: b.z,
        coordX_inicio: a.x,
        coordY_inicio: a.y,
        coordX_fim: b.x,
        coordY_fim: b.y,
      });
    }
  }

  return { trechos, nucleos: [], formato: 'dxf', arquivo };
}

// ── Dispatcher universal ─────────────────────────────────────────────────

declare var XLSX: any; // SheetJS global (loaded via CDN)

export function parseUniversal(
  conteudo: string | ArrayBuffer,
  nomeArquivo: string
): RawImport {
  const formato = detectarFormato(nomeArquivo);

  switch (formato) {
    case 'csv':
      return parseCSV(conteudo as string, nomeArquivo);

    case 'xlsx':
      if (typeof XLSX !== 'undefined') {
        const wb = XLSX.read(conteudo, { type: 'array' });
        return parseXLSX(wb, nomeArquivo);
      }
      throw new Error('SheetJS (XLSX) não carregado');

    case 'geojson':
      const json = typeof conteudo === 'string' ? JSON.parse(conteudo) : JSON.parse(new TextDecoder().decode(conteudo as ArrayBuffer));
      return parseGeoJSON(json, nomeArquivo);

    case 'dxf':
      return parseDXF(conteudo as string, nomeArquivo);

    default:
      throw new Error(`Formato não suportado: ${formato} (${nomeArquivo})`);
  }
}
