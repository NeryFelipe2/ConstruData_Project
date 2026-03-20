// ============================================================================
// universalParser.ts — Parser Universal Multi-formato (MODULE 01)
// Detecta: DXF, CSV, XLSX, GeoJSON, SHP → normaliza para RawImport
//
// Porta lógica de:
//   - nery/src/lib/csvParser.ts (delimiter detection, column mapping, compound headers)
//   - processar_sabesp_v3.py (MAPA_COLUNAS, encoding fallback, PV normalization)
//   - dxfXdataParser.ts (XDATA ProSaneamento)
//
// Formatos CSV suportados:
//   - ProSaneamento export (;  decimal ","  cp1252/latin-1)
//   - Civil 3D merged 2-line headers
//   - REDE_EXTRAIDO.csv / rede_saneamento_base.csv
//   - Qualquer CSV com colunas mapeáveis
// ============================================================================

import type { RawImport, RawTrecho, RawNucleo } from '../../types/core';
import { parseDxfXdata } from '../dxfXdataParser';

// ── Log callback type ────────────────────────────────────────────────────────
export type LogFn = (msg: string) => void;
const noop: LogFn = () => {};

// ============================================================================
// NORMALIZAÇÃO DE TEXTO (remove acentos, lowercase, trim)
// ============================================================================
function normalize(s: any): string {
  if (s === null || s === undefined) return '';
  return String(s)
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

// ============================================================================
// PARSE NUMÉRICO (suporta "1.234,56" europeu e "1,234.56" americano)
// ============================================================================
function parseNum(val: any): number {
  if (val === null || val === undefined) return 0;
  let s = String(val).trim();
  // Skip error values
  if (s === '' || s === '-' || s.includes('#DIV') || s.includes('#REF') || s.includes('#N/A') || s.toUpperCase() === 'NAN') return 0;
  // European format: 1.234,56 → 1234.56
  if (s.includes(',') && s.includes('.')) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else {
    s = s.replace(',', '.');
  }
  s = s.replace(/\s/g, '');
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

// ============================================================================
// NORMALIZAÇÃO DE NOME DE PV
// "P,V, 80" → "PV 80" | "P.V. 80" → "PV 80" | "PV-80" → "PV 80"
// ============================================================================
function normalizePV(raw: string): string {
  if (!raw) return '';
  let s = String(raw).trim().toUpperCase();
  // Remove quotes
  s = s.replace(/^["']|["']$/g, '');
  // "P,V, 80" / "P, V, 80" / "P.V. 80" → "PV 80"
  s = s.replace(/^P[\s,.\-]*V[\s,.\-]*/i, 'PV ');
  // "P,I, 10" → "PI 10"
  s = s.replace(/^P[\s,.\-]*I[\s,.\-]*/i, 'PI ');
  // Collapse multiple spaces
  s = s.replace(/\s+/g, ' ').trim();
  // "PV80" → "PV 80" (add space between letters and digits)
  s = s.replace(/^(PV|PI)(\d)/, '$1 $2');
  return s;
}

// ============================================================================
// DETECÇÃO DE DELIMITADOR (;  ,  \t  |)
// ============================================================================
function detectDelimiter(text: string): string {
  const firstLines = text.split('\n').slice(0, 15);
  const delimiters = [';', ',', '\t', '|'];
  const scores: Record<string, number> = {};

  for (const d of delimiters) {
    const counts = firstLines.map(line => {
      let count = 0;
      let inQuotes = false;
      for (const ch of line) {
        if (ch === '"') inQuotes = !inQuotes;
        else if (ch === d && !inQuotes) count++;
      }
      return count;
    }).filter(c => c > 0);

    if (counts.length > 0) {
      const avg = counts.reduce((a, b) => a + b, 0) / counts.length;
      const consistency = counts.every(c => Math.abs(c - avg) <= 2) ? 2 : 1;
      scores[d] = avg * consistency * counts.length;
    } else {
      scores[d] = 0;
    }
  }

  // Prefer ; for ProSaneamento, then , then \t then |
  let best = ';';
  let bestScore = 0;
  for (const [d, s] of Object.entries(scores)) {
    if (s > bestScore) { bestScore = s; best = d; }
  }
  return best;
}

// ============================================================================
// PARSE CSV LINE (handles quoted fields correctly)
// ============================================================================
function parseCSVLine(line: string, delimiter: string): string[] {
  const values: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && i + 1 < line.length && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === delimiter && !inQuotes) {
      values.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  values.push(current.trim());
  return values;
}

// ============================================================================
// MAPA DE COLUNAS CANÔNICAS — aliases extensivos
// Combina nery/csvParser.ts + processar_sabesp_v3.py MAPA_COLUNAS
// ============================================================================
const MAPA_COLUNAS: [string, string[]][] = [
  ['Montante', [
    'montante', 'pv_montante', 'pv montante', 'from_node', 'start_node',
    'no_montante', 'no montante', 'node_from', 'inlet', 'pv mont', 'pv_mont',
    'mont', 'pv inicio', 'pv_inicio',
  ]],
  ['Jusante', [
    'jusante', 'pv_jusante', 'pv jusante', 'to_node', 'end_node',
    'no_jusante', 'no jusante', 'node_to', 'outlet', 'pv jus', 'pv_jus',
    'jus', 'pv fim', 'pv_fim',
  ]],
  ['Trecho_Num', [
    'numero', 'trecho', 'num', 'segment', 'cod', 'codigo', 'trecho_num', 'id',
  ]],
  ['Extensao', [
    'extensao', 'comprimento', 'ext', 'length', 'comp', 'dist', 'distancia',
    'ext.', 'comprimento (m)', 'extensao (m)', 'ext.(m)', 'ext (m)', 'l',
    'ext.(m)', 'extensao(m)',
  ]],
  ['Diametro', [
    'diametro', 'dn', 'diam', 'diameter', 'diam.', 'dn (mm)', 'diametro (mm)',
    'dn_mm', 'dn(mm)',
  ]],
  ['Material', [
    'material', 'mat', 'tipo_tubo', 'pipe_material', 'tipo tubo',
  ]],
  ['Declividade', [
    'declividade', 'decliv', 'slope', 'i (m/m)', 'decliv.', 'inclinacao',
    'i_mm', 'declividade (m/m)', 'i(m/m)', 'decl',
  ]],
  ['Cota_Ter_M', [
    'cota ter montante', 'cota terr montante', 'cota terreno montante',
    'ct_mont', 'cota_terreno_montante', 'ct mont', 'cota ter. montante',
    'cota terr. montante', 'rim_elev_in', 'ground_elev_start',
    'ct mont.', 'cota_ter_montante', 'cotaterrmontante', 'cota ter',
  ]],
  ['Cota_Ter_J', [
    'cota ter jusante', 'cota terr jusante', 'cota terreno jusante',
    'ct_jus', 'cota_terreno_jusante', 'ct jus', 'cota ter. jusante',
    'cota terr. jusante', 'rim_elev_out', 'ground_elev_end',
    'ct jus.', 'cota_ter_jusante', 'cotaterrjusante',
  ]],
  ['Cota_Col_M', [
    'cota colet montante', 'cota coletor montante', 'cota col montante',
    'cota_fundo_montante', 'cf_mont', 'cota col. montante',
    'cota colet. montante', 'invert_elev_in', 'cf mont',
    'gi mont', 'gi mont.', 'gi_mont', 'cota_col_montante',
    'cotacolmontante', 'cota fundo montante',
  ]],
  ['Cota_Col_J', [
    'cota colet jusante', 'cota coletor jusante', 'cota col jusante',
    'cota_fundo_jusante', 'cf_jus', 'cota col. jusante',
    'cota colet. jusante', 'invert_elev_out', 'cf jus',
    'gi jus', 'gi jus.', 'gi_jus', 'cota_col_jusante',
    'cotacoljusante', 'cota fundo jusante',
  ]],
  ['Prof_Col_M', [
    'prof colet montante', 'prof montante', 'profundidade montante',
    'prof colet. montante', 'prof.colet. montante', 'profundidade',
    'prof', 'depth', 'prof_m', 'prof (m)', 'prof_montante',
    'prof_col_montante', 'profmontante', 'prof ini', 'prof_ini',
    'prof inicio',
  ]],
  ['Prof_Col_J', [
    'prof colet jusante', 'prof jusante', 'profundidade jusante',
    'prof colet. jusante', 'prof.colet. jusante', 'prof_jusante',
    'prof_col_jusante', 'profjusante', 'prof fim', 'prof_fim',
  ]],
  ['Tipo_Acessorio', [
    'tipo_acessorio', 'acessorio', 'structure_type', 'node_type',
    'tipo acessorio', 'tipo pv',
  ]],
  ['Nome_Rua', [
    'nome_rua', 'rua', 'logradouro', 'via', 'street', 'endereco',
    'nome rua', 'nome da rua',
  ]],
  ['Coord_X', [
    'coord_x', 'x', 'utm_e', 'este', 'longitude', 'lon', 'easting', 'e',
    'x_montante', 'xmontante', 'x montante',
  ]],
  ['Coord_Y', [
    'coord_y', 'y', 'utm_n', 'norte', 'latitude', 'lat', 'northing', 'n',
    'y_montante', 'ymontante', 'y montante',
  ]],
  ['Vazao', [
    'vazao_m3_s', 'vazao', 'vazao (l/s)', 'q (l/s)', 'flow', 'q',
    'vazao(l/s)', 'q(l/s)',
  ]],
  ['Pavimento', [
    'pavimento', 'tipo_pav', 'tipo pavimento', 'revestimento', 'piso',
  ]],
  ['Area', [
    'area', 'bairro', 'setor', 'zona', 'regiao',
  ]],
  ['Nucleo', [
    'nucleo', 'tag', 'tag_nucleo', 'nucleo_tag',
  ]],
];

// ============================================================================
// COLUMN MATCHING (3-tier: exact → startsWith → contains)
// ============================================================================
function findColumnIndex(normalizedHeaders: string[], possibleNames: string[]): number {
  const normNames = possibleNames.map(normalize);

  // Priority 1: Exact match
  for (const name of normNames) {
    const idx = normalizedHeaders.indexOf(name);
    if (idx !== -1) return idx;
  }

  // Priority 2: Starts with
  for (const name of normNames) {
    if (name.length < 2) continue;
    const idx = normalizedHeaders.findIndex(h => h.startsWith(name) || name.startsWith(h));
    if (idx !== -1 && normalizedHeaders[idx].length > 1) return idx;
  }

  // Priority 3: Contains (for long names only to avoid false positives)
  for (const name of normNames) {
    if (name.length < 3) continue;
    const idx = normalizedHeaders.findIndex(h =>
      (h.length >= 3 && h.includes(name)) || (name.length >= 3 && name.includes(h) && h.length >= 3)
    );
    if (idx !== -1) return idx;
  }

  return -1;
}

function mapearColunas(cabecalhos: string[]): Map<string, number> {
  const normCols = cabecalhos.map(c => normalize(c));
  const mapa = new Map<string, number>();

  for (const [canonico, variantes] of MAPA_COLUNAS) {
    const idx = findColumnIndex(normCols, variantes);
    if (idx !== -1) {
      mapa.set(canonico, idx);
    }
  }
  return mapa;
}

// ============================================================================
// CONSTRUIR CABEÇALHO COMPOSTO (Civil 3D 2 linhas mescladas)
// Ex: row0 = ["Cota Ter", "", "Cota Col", ""]
//     row1 = ["Montante", "Jusante", "Montante", "Jusante"]
//     →  ["cota ter montante", "cota ter jusante", "cota col montante", "cota col jusante"]
// ============================================================================
function construirCabecalhoComposto(h1: string[], h2: string[]): string[] {
  const result: string[] = [];
  // h1 = parent row (may have merged cells → empty cells carry forward)
  let lastParent = '';
  for (let i = 0; i < Math.max(h1.length, h2.length); i++) {
    const raw1 = normalize(h1[i] || '');
    const raw2 = normalize(h2[i] || '');

    // Track parent header (merged cell propagation)
    if (raw1 && raw1 !== '0' && raw1 !== 'nan' && raw1 !== 'none') {
      lastParent = raw1;
    }
    const parent = (raw1 && raw1 !== '0' && raw1 !== 'nan' && raw1 !== 'none') ? raw1 : lastParent;

    if (!raw2 || raw2 === '0' || raw2 === parent || raw2 === 'nan' || raw2 === 'none') {
      result.push(parent || raw2);
    } else if (!parent) {
      result.push(raw2);
    } else {
      result.push(`${parent} ${raw2}`.trim());
    }
  }
  return result;
}

// ============================================================================
// ENCONTRAR LINHA DE CABEÇALHO (busca nas primeiras 30 linhas)
// ============================================================================
function encontrarLinhaCabecalho(rows: string[][]): number {
  const keyWords = [
    'montante', 'jusante', 'extensao', 'comprimento', 'diametro', 'dn',
    'trecho', 'from_node', 'to_node', 'cota', 'prof', 'pv',
  ];

  for (let i = 0; i < Math.min(30, rows.length); i++) {
    const vals = rows[i].map(v => normalize(v));
    const matchCount = keyWords.filter(kw => vals.some(v => v.includes(kw))).length;
    if (matchCount >= 2) return i;
  }
  return -1;
}

// ============================================================================
// É LINHA DE "RUA" SEPARADORA? (ProSaneamento coloca "Rua X" como separador)
// ============================================================================
function isRowSeparator(row: string[], headerLen: number): boolean {
  // A "Rua" separator line typically has only 1-2 non-empty cells
  const nonEmpty = row.filter(c => c.trim() !== '').length;
  if (nonEmpty <= 2 && headerLen > 5) {
    const joined = row.join(' ').trim().toLowerCase();
    if (joined.startsWith('rua ') || joined.startsWith('av ') || joined.startsWith('r.')) return true;
  }
  // Also skip "Total" / "Soma" rows
  const first = normalize(row[0] || '');
  if (['total', 'soma', 'subtotal', 'resumo'].includes(first)) return true;
  return false;
}

// ============================================================================
// EXTRAIR DADOS MAPEADOS DE LINHAS CRUAS
// ============================================================================
function extrairDados(rows: string[][], log: LogFn): { dados: Record<string, any>[]; mapa: Map<string, number> } {
  const linhaCab = encontrarLinhaCabecalho(rows);

  if (linhaCab === -1) {
    log('[AVISO] Cabecalho nao encontrado nas primeiras 30 linhas — tentando linha 0');
    const cabecalhos = rows[0] || [];
    const mapa = mapearColunas(cabecalhos);
    if (mapa.size === 0) {
      log('[ERRO] Nenhuma coluna reconhecida');
      return { dados: [], mapa };
    }
    const dados = extrairComMapa(rows.slice(1), mapa, cabecalhos.length, log);
    return { dados, mapa };
  }

  log(`[Parser] Cabecalho encontrado na linha ${linhaCab + 1}`);

  // Build compound header (Civil 3D merged)
  const h1 = linhaCab > 0 ? rows[linhaCab - 1] : rows[linhaCab];
  const h2 = rows[linhaCab];

  // Only use compound if the parent row has meaningful data
  const parentMeaningful = h1 !== h2 && h1.filter(c => normalize(c) !== '').length >= 2;
  const cabecalhos = parentMeaningful
    ? construirCabecalhoComposto(h1, h2)
    : h2.map(c => normalize(c));

  log(`[Parser] Colunas: ${cabecalhos.slice(0, 12).join(' | ')}${cabecalhos.length > 12 ? ' ...' : ''}`);

  const mapa = mapearColunas(cabecalhos);
  const mapeadas = Array.from(mapa.entries()).map(([k, v]) => `${k}[${v}]`);
  const ausentes = MAPA_COLUNAS.filter(([c]) => !mapa.has(c)).map(([c]) => c);
  log(`[Parser] Mapeadas: ${mapeadas.join(', ')}`);
  if (ausentes.length > 0 && ausentes.length < MAPA_COLUNAS.length) {
    log(`[Parser] Nao mapeadas: ${ausentes.join(', ')}`);
  }

  const dataRows = rows.slice(linhaCab + 1);
  const dados = extrairComMapa(dataRows, mapa, cabecalhos.length, log);
  return { dados, mapa };
}

function extrairComMapa(rows: string[][], mapa: Map<string, number>, headerLen: number, log: LogFn): Record<string, any>[] {
  const keyCol = mapa.get('Montante') ?? mapa.get('Trecho_Num') ?? mapa.get('Extensao');
  const result: Record<string, any>[] = [];
  let skipped = 0;

  for (const row of rows) {
    // Skip separator rows ("Rua X", "Total", etc.)
    if (isRowSeparator(row, headerLen)) { skipped++; continue; }

    // Skip if key column is empty/invalid
    if (keyCol !== undefined) {
      const val = normalize(row[keyCol] || '');
      if (!val || val === 'nan' || val === 'none' || val === 'total' || val === 'soma') continue;
    }

    const obj: Record<string, any> = {};
    let hasData = false;
    for (const [canonico, idx] of mapa) {
      if (idx < row.length) {
        obj[canonico] = row[idx];
        if (row[idx] !== null && row[idx] !== undefined && row[idx].trim() !== '') hasData = true;
      }
    }
    if (hasData) result.push(obj);
  }

  if (skipped > 0) log(`[Parser] ${skipped} linhas separadoras ignoradas`);
  log(`[Parser] ${result.length} registros extraidos`);
  return result;
}

// ============================================================================
// CONVERTER DADOS MAPEADOS PARA RawTrecho[]
// ============================================================================
function converterParaTrechos(dados: Record<string, any>[], log: LogFn): RawTrecho[] {
  const trechos: RawTrecho[] = [];

  for (let i = 0; i < dados.length; i++) {
    const d = dados[i];
    try {
      const cotaTerM = parseNum(d.Cota_Ter_M);
      const cotaTerJ = parseNum(d.Cota_Ter_J);
      const cotaColM = parseNum(d.Cota_Col_M);
      const cotaColJ = parseNum(d.Cota_Col_J);
      const extensao = parseNum(d.Extensao);
      let profIni = parseNum(d.Prof_Col_M);
      let profFim = parseNum(d.Prof_Col_J);
      let declividade = parseNum(d.Declividade);

      // Derive profundidade from cotas if missing
      if (profIni === 0 && cotaTerM > 0 && cotaColM > 0) {
        profIni = +((cotaTerM - cotaColM) ?? 0).toFixed(3);
      }
      if (profFim === 0 && cotaTerJ > 0 && cotaColJ > 0) {
        profFim = +((cotaTerJ - cotaColJ) ?? 0).toFixed(3);
      }
      // Derive declividade from cotas if missing
      if (declividade === 0 && extensao > 0 && cotaColM > 0 && cotaColJ > 0) {
        declividade = +(((Math.abs(cotaColM - cotaColJ) / extensao)) ?? 0).toFixed(6);
      }

      // DN: if > 2, assume mm; otherwise assume m and convert
      let dn = parseNum(d.Diametro);
      if (dn > 0 && dn <= 2) dn = Math.round(dn * 1000);
      if (dn === 0) dn = 200; // default

      // Normalize PV names
      const pvInicio = normalizePV(d.Montante || d.Trecho_Num || `PV ${i + 1}`);
      const pvFim = normalizePV(d.Jusante || `PV ${i + 2}`);

      // Skip if no PV and no extension
      if (!pvInicio && extensao === 0) continue;

      const trecho: RawTrecho = {
        pvInicio,
        pvFim,
        comprimento_m: extensao,
        dn_mm: dn,
        material: String(d.Material || 'PVC').trim(),
        profInicio_m: profIni,
        profFim_m: profFim,
        cotaTerrenoInicio: cotaTerM,
        cotaTerrenoFim: cotaTerJ,
        cotaFundoInicio: cotaColM,
        cotaFundoFim: cotaColJ,
        tipoPavimento: String(d.Pavimento || 'CIMENTADO').trim(),
        coordX_inicio: parseNum(d.Coord_X),
        coordY_inicio: parseNum(d.Coord_Y),
        nomeRua: String(d.Nome_Rua || '').trim(),
        area: String(d.Area || '').trim(),
        nucleoTag: String(d.Nucleo || '').trim(),
      };

      trechos.push(trecho);
    } catch (err) {
      log(`[ERRO] Linha ${i + 1}: ${err}`);
    }
  }

  return trechos;
}

// ============================================================================
// DETECTAR FORMATO POR EXTENSÃO
// ============================================================================
export function detectarFormato(nome: string): string {
  const ext = nome.split('.').pop()?.toLowerCase() || '';
  if (ext === 'dxf') return 'dxf';
  if (ext === 'dwg') return 'dwg';
  if (ext === 'csv' || ext === 'tsv') return 'csv';
  if (ext === 'xlsx' || ext === 'xls') return 'xlsx';
  if (ext === 'shp') return 'shp';
  if (ext === 'gpkg') return 'gpkg';
  if (ext === 'geojson' || ext === 'json') return 'geojson';
  if (ext === 'ifc') return 'ifc';
  return 'desconhecido';
}

// ============================================================================
// PARSER CSV — ROBUSTO PROSANEAMENTO
// ============================================================================
export function parseCSV(texto: string, arquivo: string, log: LogFn = noop): RawImport {
  log(`[CSV] Iniciando parse de ${arquivo}`);

  // Remove BOM
  const clean = texto.replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/).filter(l => l.trim().length > 0);

  if (lines.length < 2) {
    log('[AVISO] CSV vazio ou com apenas cabecalho');
    return { trechos: [], nucleos: [], formato: 'csv', arquivo };
  }

  // Detect delimiter
  const delimiter = detectDelimiter(clean);
  log(`[CSV] Delimitador: "${delimiter === '\t' ? 'TAB' : delimiter}" | ${lines.length} linhas`);

  // Parse all lines
  const rows = lines.map(l => parseCSVLine(l, delimiter));

  // Check first row col count for sanity
  const avgCols = rows.slice(0, 5).reduce((s, r) => s + r.length, 0) / Math.min(5, rows.length);
  log(`[CSV] ~${Math.round(avgCols)} colunas por linha`);

  // Detect if this is nucleos data or trechos data
  const header0 = rows[0].map(c => normalize(c));
  if (header0.some(h => h.includes('tag')) && header0.some(h => h.includes('lig') || h.includes('agua'))) {
    log('[CSV] Detectado: tabela de nucleos');
    return parseCSVNucleos(rows, arquivo, delimiter, log);
  }

  // Extract mapped data
  const { dados, mapa } = extrairDados(rows, log);
  if (dados.length === 0) {
    log('[AVISO] Nenhum dado extraido do CSV');
    return { trechos: [], nucleos: [], formato: 'csv', arquivo };
  }

  // Convert to trechos
  const trechos = converterParaTrechos(dados, log);

  // Stats
  const withCotas = trechos.filter(t => (t.cotaTerrenoInicio ?? 0) !== 0).length;
  const withCoords = trechos.filter(t => (t.coordX_inicio ?? 0) !== 0).length;
  const totalExt = trechos.reduce((s, t) => s + t.comprimento_m, 0);
  log(`[OK] ${trechos.length} trechos | ${(totalExt ?? 0).toFixed(0)}m total | ${withCotas} com cotas | ${withCoords} com coordenadas`);

  return { trechos, nucleos: [], formato: 'csv', arquivo };
}

function parseCSVNucleos(rows: string[][], arquivo: string, delimiter: string, log: LogFn): RawImport {
  const header = rows[0].map(c => normalize(c));
  const nucleos: RawNucleo[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const get = (keys: string[]) => {
      for (const k of keys) {
        const idx = header.findIndex(h => h.includes(k));
        if (idx >= 0 && row[idx]) return row[idx].trim();
      }
      return '';
    };
    const tag = get(['tag']);
    if (!tag) continue;
    nucleos.push({
      tag,
      nome: get(['nome', 'nucleosbsp']),
      setor: get(['setor', 'setor_abst']),
      municipio: get(['municipio']) || 'SANTOS',
      ligAgua: parseInt(get(['lig_agua', 'agua_regularizar'])) || 0,
      ligEsgoto: parseInt(get(['lig_esg', 'lig_esgoto', 'esgoto_regularizar'])) || 0,
      domicilios: parseInt(get(['domic', 'domicilios', 'domic_sbsp'])) || 0,
    });
  }

  log(`[OK] ${nucleos.length} nucleos importados`);
  return { trechos: [], nucleos, formato: 'csv', arquivo };
}

// ============================================================================
// PARSER XLSX (via SheetJS — loaded externally or via CDN)
// ============================================================================
declare var XLSX: any;

export function parseXLSX(buffer: ArrayBuffer, arquivo: string, log: LogFn = noop): RawImport {
  if (typeof XLSX === 'undefined') {
    throw new Error('SheetJS (XLSX) nao carregado. Adicione via CDN.');
  }

  log(`[XLSX] Lendo ${arquivo}`);
  const wb = XLSX.read(buffer, { type: 'array' });

  // Try to find best sheet
  const trechosAbas = ['DETALHAMENTO', 'TRECHOS', 'TRECHOS_PLAN', 'CUSTOS POR TRECHO', 'REDE'];
  const nucleosAbas = ['TODOS_NUCLEOS', 'NUCLEOS', 'ATRIB_QGIS'];

  let trechos: RawTrecho[] = [];
  let nucleos: RawNucleo[] = [];

  // Try trechos sheets first, then first sheet as fallback
  let usedSheet = '';
  for (const nome of trechosAbas) {
    const sheet = wb.Sheets[nome];
    if (sheet) {
      const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
      if (rows.length > 1) {
        const strRows = rows.map((r: any[]) => r.map((c: any) => String(c ?? '')));
        const { dados } = extrairDados(strRows, log);
        trechos = converterParaTrechos(dados, log);
        usedSheet = nome;
        break;
      }
    }
  }

  // Fallback to first sheet
  if (trechos.length === 0 && wb.SheetNames.length > 0) {
    const nome = wb.SheetNames[0];
    const sheet = wb.Sheets[nome];
    const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    if (rows.length > 1) {
      const strRows = rows.map((r: any[]) => r.map((c: any) => String(c ?? '')));
      const { dados } = extrairDados(strRows, log);
      trechos = converterParaTrechos(dados, log);
      usedSheet = nome;
    }
  }

  // Try nucleos sheets
  for (const nome of nucleosAbas) {
    const sheet = wb.Sheets[nome];
    if (sheet) {
      const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
      if (rows.length > 1) {
        const strRows = rows.map((r: any[]) => r.map((c: any) => String(c ?? '')));
        const parsed = parseCSVNucleos(strRows, arquivo, ';', log);
        nucleos = parsed.nucleos;
        break;
      }
    }
  }

  if (usedSheet) log(`[XLSX] Aba usada: "${usedSheet}"`);
  log(`[OK] ${trechos.length} trechos, ${nucleos.length} nucleos`);
  return { trechos, nucleos, formato: 'xlsx', arquivo };
}

// ============================================================================
// PARSER GeoJSON
// ============================================================================
export function parseGeoJSON(json: any, arquivo: string, log: LogFn = noop): RawImport {
  if (!json?.features) {
    log('[AVISO] GeoJSON sem features');
    return { trechos: [], nucleos: [], formato: 'geojson', arquivo };
  }

  const features = json.features;
  log(`[GeoJSON] ${features.length} features`);
  const props0 = features[0]?.properties || {};

  // Detect nucleos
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
    log(`[OK] ${nucleos.length} nucleos`);
    return { trechos: [], nucleos, formato: 'geojson', arquivo };
  }

  // Detect trechos (LineString features with montante/jusante or pipe properties)
  const trechos: RawTrecho[] = [];
  for (const f of features) {
    const p = f.properties || {};
    const geom = f.geometry;

    // Try to build a trecho from properties
    const pvI = normalizePV(p.Montante || p.montante || p.PV_INICIO || p.from_node || '');
    const pvF = normalizePV(p.Jusante || p.jusante || p.PV_FIM || p.to_node || '');
    const ext = parseNum(p.Extensao || p.extensao || p.comprimento || p.length);

    if ((pvI || pvF) && ext > 0) {
      let x1 = 0, y1 = 0, x2 = 0, y2 = 0;
      if (geom?.type === 'LineString' && geom.coordinates?.length >= 2) {
        [x1, y1] = geom.coordinates[0];
        [x2, y2] = geom.coordinates[geom.coordinates.length - 1];
      }
      trechos.push({
        pvInicio: pvI || `PV-${trechos.length + 1}A`,
        pvFim: pvF || `PV-${trechos.length + 1}B`,
        comprimento_m: ext,
        dn_mm: parseInt(p.DN || p.dn || p.diametro || '200') || 200,
        material: p.Material || p.material || 'PVC',
        nomeRua: p.Nome_Rua || p.rua || p.logradouro || '',
        coordX_inicio: x1, coordY_inicio: y1,
        coordX_fim: x2, coordY_fim: y2,
        cotaTerrenoInicio: parseNum(p.CT_MONT || p.cota_terreno_montante),
        cotaTerrenoFim: parseNum(p.CT_JUS || p.cota_terreno_jusante),
        cotaFundoInicio: parseNum(p.CF_MONT || p.cota_fundo_montante),
        cotaFundoFim: parseNum(p.CF_JUS || p.cota_fundo_jusante),
      });
    }
  }

  log(`[OK] ${trechos.length} trechos`);
  return { trechos, nucleos: [], formato: 'geojson', arquivo };
}

// ============================================================================
// PARSER DXF (via dxfXdataParser.ts — XDATA ProSaneamento)
// ============================================================================
export function parseDXF(texto: string, arquivo: string, log: LogFn = noop): RawImport {
  log('[DXF] Parseando XDATA ProSaneamento...');
  const { pvs, tubos, logs: parseLogs } = parseDxfXdata(texto);
  parseLogs.forEach(l => log(`[DXF] ${l}`));

  const trechos: RawTrecho[] = tubos.map(t => {
    const pvi = pvs.get(t.pvIni);
    const pvf = pvs.get(t.pvFim);
    return {
      pvInicio: t.pvIni,
      pvFim: t.pvFim,
      comprimento_m: t.ext,
      dn_mm: t.dn,
      material: t.material.replace('Tubo ', ''),
      nomeRua: t.rua,
      cotaTerrenoInicio: pvi?.ct ?? 0,
      cotaTerrenoFim: pvf?.ct ?? 0,
      cotaFundoInicio: pvi?.cf ?? 0,
      cotaFundoFim: pvf?.cf ?? 0,
      profInicio_m: pvi?.prof ?? 0,
      profFim_m: pvf?.prof ?? 0,
      coordX_inicio: t.x1,
      coordY_inicio: t.y1,
      coordX_fim: t.x2,
      coordY_fim: t.y2,
    };
  });

  // Fallback: if no XDATA found, try basic TEXT/MTEXT scan for PV labels
  if (trechos.length === 0) {
    log('[DXF] Sem XDATA — tentando scan basico de TEXT/MTEXT...');
    const basicTrechos = parseDXFBasico(texto, log);
    if (basicTrechos.length > 0) {
      return { trechos: basicTrechos, nucleos: [], formato: 'dxf', arquivo };
    }
  }

  const withCT = trechos.filter(t => (t.cotaTerrenoInicio ?? 0) !== 0).length;
  log(`[OK] ${trechos.length} trechos | ${withCT} com cotas XDATA`);
  return { trechos, nucleos: [], formato: 'dxf', arquivo };
}

// Basic DXF fallback: scan TEXT entities for PV names
function parseDXFBasico(texto: string, log: LogFn): RawTrecho[] {
  const trechos: RawTrecho[] = [];
  const linhas = texto.split(/\r?\n/);
  const pvs = new Map<string, { x: number; y: number; z: number }>();
  let i = 0;

  while (i < linhas.length) {
    const line = linhas[i].trim();
    if (line === 'TEXT' || line === 'MTEXT') {
      let nome = '', x = 0, y = 0, z = 0;
      let j = i + 1;
      while (j < linhas.length && linhas[j].trim() !== '0') {
        const code = parseInt(linhas[j].trim());
        const val = linhas[j + 1]?.trim() || '';
        if (code === 1 && /PV|PI/i.test(val)) nome = normalizePV(val);
        if (code === 10) x = parseFloat(val);
        if (code === 20) y = parseFloat(val);
        if (code === 30) z = parseFloat(val);
        j += 2;
      }
      if (nome) pvs.set(nome, { x, y, z });
    }
    i++;
  }

  const pvList = Array.from(pvs.entries());
  for (let k = 0; k < pvList.length - 1; k++) {
    const [nomeA, a] = pvList[k];
    const [nomeB, b] = pvList[k + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const comp = Math.sqrt(dx * dx + dy * dy);
    if (comp > 0.1 && comp < 500) {
      trechos.push({
        pvInicio: nomeA, pvFim: nomeB,
        comprimento_m: Math.round(comp * 100) / 100,
        dn_mm: 200,
        cotaTerrenoInicio: a.z, cotaTerrenoFim: b.z,
        coordX_inicio: a.x, coordY_inicio: a.y,
        coordX_fim: b.x, coordY_fim: b.y,
      });
    }
  }

  if (trechos.length > 0) log(`[DXF] Fallback: ${pvs.size} PVs, ${trechos.length} trechos`);
  return trechos;
}

// ============================================================================
// DISPATCHER UNIVERSAL
// ============================================================================
export async function parseUniversal(
  conteudo: string | ArrayBuffer,
  nomeArquivo: string,
  log: LogFn = noop
): Promise<RawImport> {
  const formato = detectarFormato(nomeArquivo);
  log(`[Parser] Formato: ${formato} | Arquivo: ${nomeArquivo}`);

  switch (formato) {
    case 'csv':
      return parseCSV(conteudo as string, nomeArquivo, log);

    case 'xlsx':
      return parseXLSX(conteudo as ArrayBuffer, nomeArquivo, log);

    case 'geojson': {
      const json = typeof conteudo === 'string'
        ? JSON.parse(conteudo)
        : JSON.parse(new TextDecoder().decode(conteudo as ArrayBuffer));
      return parseGeoJSON(json, nomeArquivo, log);
    }

    case 'dxf':
      return parseDXF(conteudo as string, nomeArquivo, log);

    case 'dwg': {
      const { parseDWGData } = await import('./dwgParser');
      const trechos = parseDWGData(conteudo as ArrayBuffer, nomeArquivo, log);
      return { trechos, nucleos: [], formato, arquivo: nomeArquivo };
    }

    case 'shp': {
      const { parseSHPData } = await import('./shpParser');
      const trechos = await parseSHPData(conteudo as ArrayBuffer, nomeArquivo, log);
      return { trechos, nucleos: [], formato, arquivo: nomeArquivo };
    }

    case 'ifc': {
      const { parseIFCData } = await import('./ifcParser');
      const trechos = await parseIFCData(conteudo as ArrayBuffer, nomeArquivo, log);
      return { trechos, nucleos: [], formato, arquivo: nomeArquivo };
    }

    case 'gpkg': {
      const { parseGPKGData } = await import('./gpkgParser');
      const trechos = await parseGPKGData(conteudo as ArrayBuffer, nomeArquivo, log);
      return { trechos, nucleos: [], formato, arquivo: nomeArquivo };
    }

    default:
      throw new Error(`Formato nao suportado: ${formato} (${nomeArquivo})`);
  }
}

// ============================================================================
// EXPORTED CANONICAL COLUMNS (for manual mapping UI)
// ============================================================================
export const CANONICAL_COLUMNS = MAPA_COLUNAS.map(([name, aliases]) => ({
  name,
  aliases,
  required: ['Montante', 'Extensao'].includes(name),
  description: {
    'Montante': 'PV de montante (inicio)',
    'Jusante': 'PV de jusante (fim)',
    'Trecho_Num': 'Numero/ID do trecho',
    'Extensao': 'Comprimento do trecho (m)',
    'Diametro': 'Diametro do tubo (mm ou m)',
    'Material': 'Material do tubo',
    'Declividade': 'Declividade (m/m)',
    'Cota_Ter_M': 'Cota do terreno montante',
    'Cota_Ter_J': 'Cota do terreno jusante',
    'Cota_Col_M': 'Cota do coletor/fundo montante',
    'Cota_Col_J': 'Cota do coletor/fundo jusante',
    'Prof_Col_M': 'Profundidade montante (m)',
    'Prof_Col_J': 'Profundidade jusante (m)',
    'Tipo_Acessorio': 'Tipo do acessorio/no',
    'Nome_Rua': 'Nome da rua/logradouro',
    'Coord_X': 'Coordenada X / Este (UTM)',
    'Coord_Y': 'Coordenada Y / Norte (UTM)',
    'Vazao': 'Vazao (m3/s ou L/s)',
    'Pavimento': 'Tipo de pavimento',
    'Area': 'Area / bairro / setor',
    'Nucleo': 'Tag do nucleo',
  }[name] || name,
}));

// ============================================================================
// HELPER: Get CSV preview (headers + sample rows for manual mapping UI)
// ============================================================================
export function getCSVPreview(texto: string): {
  headers: string[];
  delimiter: string;
  sampleRows: string[][];
  headerRow: number;
  autoMapping: Map<string, number>;
} {
  const clean = texto.replace(/^\uFEFF/, '');
  const delimiter = detectDelimiter(clean);
  const lines = clean.split(/\r?\n/).filter(l => l.trim().length > 0);
  const rows = lines.slice(0, 30).map(l => parseCSVLine(l, delimiter));
  const headerRow = encontrarLinhaCabecalho(rows);
  const hr = headerRow >= 0 ? headerRow : 0;
  const headers = rows[hr] || [];
  const autoMapping = mapearColunas(headers);

  return {
    headers,
    delimiter,
    sampleRows: rows.slice(hr + 1, hr + 6),
    headerRow: hr,
    autoMapping,
  };
}

// ============================================================================
// COMPATIBILITY ALIASES (nery csvParser API)
// ============================================================================

/** Alias for parseCSV — compatibility with nery Dashboard */
export function parseCSVData(text: string, _log?: any): any[] {
  const result = parseCSV(text, 'input.csv', typeof _log === 'function' ? _log : () => {});
  return result.trechos;
}

/** Sample CSV data for demo */
export const SAMPLE_CSV = `montante;jusante;extensao;dn;material;cota_terreno_montante;cota_terreno_jusante;cota_fundo_montante;cota_fundo_jusante;profundidade;declividade;nome_rua
PV-01;PV-02;150;200;PVC;100.0;98.5;95.0;93.5;5.0;0.010;Rua A
PV-02;PV-03;200;200;PVC;98.5;96.0;93.5;91.0;5.0;0.013;Rua A
PV-03;PV-04;180;250;PVC;96.0;93.5;91.0;88.5;4.5;0.014;Rua B
PV-04;PV-05;220;300;Concreto;93.5;91.0;88.5;86.0;5.0;0.011;Rua B
PV-05;PV-06;170;300;Concreto;91.0;88.5;86.0;83.5;4.5;0.015;Rua C`;
