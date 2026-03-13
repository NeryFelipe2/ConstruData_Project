// Parser inteligente para dados de rede de esgoto SABESP
// Suporta: CSV, XLS/XLSX, cabeçalho mesclado Civil 3D
// Detecção robusta de delimitador, normalização de acentos, mapeamento flexível

import * as XLSX from 'xlsx';
import type { TrechoRede, LogEntry } from './engineeringTypes';

type LogFn = (level: LogEntry['level'], module: string, message: string) => void;

// ============================================================================
// NORMALIZAÇÃO COM REMOÇÃO DE ACENTOS
// ============================================================================
function normalize(s: any): string {
  if (s === null || s === undefined) return '';
  return String(s)
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // remove diacritics
    .replace(/\s+/g, ' ');
}

function parseNum(val: any): number {
  if (val === null || val === undefined) return 0;
  let s = String(val).trim();
  // Handle European format: 1.234,56 → 1234.56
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
// MAPA DE COLUNAS CANÔNICAS — aliases extensivos
// ============================================================================
const MAPA_COLUNAS: [string, string[]][] = [
  ['Montante',    ['montante', 'pv_montante', 'pv montante', 'from_node', 'start_node', 'no_montante', 'no montante', 'node_from', 'inlet', 'pv mont', 'pv_mont']],
  ['Jusante',     ['jusante', 'pv_jusante', 'pv jusante', 'to_node', 'end_node', 'no_jusante', 'no jusante', 'node_to', 'outlet', 'pv jus', 'pv_jus']],
  ['Trecho_Num',  ['numero', 'trecho', 'num', 'segment', 'id', 'cod', 'codigo', 'trecho_num']],
  ['Extensao',    ['extensao', 'comprimento', 'ext', 'length', 'comp', 'dist', 'distancia', 'ext.', 'comprimento (m)', 'extensao (m)']],
  ['Diametro',    ['diametro', 'dn', 'diam', 'diameter', 'diam.', 'dn (mm)', 'diametro (mm)', 'dn_mm']],
  ['Material',    ['material', 'mat', 'tipo_tubo', 'pipe_material', 'tipo']],
  ['Declividade', ['declividade', 'decliv', 'slope', 'i (m/m)', 'decliv.', 'inclinacao', 'i_mm', 'declividade (m/m)']],
  ['Cota_Ter_M',  ['cota ter montante', 'cota terr montante', 'cota terreno montante', 'ct_mont', 'cota_terreno_montante', 'ct mont', 'cota ter. montante', 'cota terr. montante', 'rim_elev_in', 'ground_elev_start']],
  ['Cota_Ter_J',  ['cota ter jusante', 'cota terr jusante', 'cota terreno jusante', 'ct_jus', 'cota_terreno_jusante', 'ct jus', 'cota ter. jusante', 'cota terr. jusante', 'rim_elev_out', 'ground_elev_end']],
  ['Cota_Col_M',  ['cota colet montante', 'cota coletor montante', 'cota col montante', 'cota_fundo_montante', 'cf_mont', 'cota col. montante', 'cota colet. montante', 'invert_elev_in', 'cf mont']],
  ['Cota_Col_J',  ['cota colet jusante', 'cota coletor jusante', 'cota col jusante', 'cota_fundo_jusante', 'cf_jus', 'cota col. jusante', 'cota colet. jusante', 'invert_elev_out', 'cf jus']],
  ['Prof_Col_M',  ['prof colet montante', 'prof montante', 'profundidade montante', 'prof colet. montante', 'prof.colet. montante', 'profundidade', 'prof', 'depth', 'prof_m', 'prof (m)']],
  ['Prof_Col_J',  ['prof colet jusante', 'prof jusante', 'profundidade jusante', 'prof colet. jusante', 'prof.colet. jusante']],
  ['Tipo_Acessorio', ['tipo_acessorio', 'acessorio', 'tipo', 'structure_type', 'node_type']],
  ['Nome_Rua',    ['nome_rua', 'rua', 'logradouro', 'via', 'street', 'endereco']],
  ['Coord_X',     ['coord_x', 'x', 'utm_e', 'este', 'longitude', 'lon', 'easting', 'e']],
  ['Coord_Y',     ['coord_y', 'y', 'utm_n', 'norte', 'latitude', 'lat', 'northing', 'n']],
  ['Vazao',       ['vazao_m3_s', 'vazao', 'vazao (l/s)', 'q (l/s)', 'flow', 'q']],
];

// ============================================================================
// DETECÇÃO DE DELIMITADOR
// ============================================================================
function detectDelimiter(text: string): string {
  const firstLines = text.split('\n').slice(0, 10);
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
    
    // Prefer delimiter with most consistent non-zero count
    if (counts.length > 0) {
      const avg = counts.reduce((a, b) => a + b, 0) / counts.length;
      const consistency = counts.every(c => Math.abs(c - avg) <= 1) ? 2 : 1;
      scores[d] = avg * consistency * counts.length;
    } else {
      scores[d] = 0;
    }
  }

  let best = ';';
  let bestScore = 0;
  for (const [d, s] of Object.entries(scores)) {
    if (s > bestScore) { bestScore = s; best = d; }
  }
  return best;
}

// ============================================================================
// PARSE CSV LINE (handling quoted fields)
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
// FLEXIBLE COLUMN MATCHING (3-tier: exact → startsWith → contains)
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
    const idx = normalizedHeaders.findIndex(h => h.startsWith(name) || name.startsWith(h));
    if (idx !== -1 && normalizedHeaders[idx].length > 1) return idx;
  }

  // Priority 3: Contains
  for (const name of normNames) {
    if (name.length < 3) continue; // avoid false positives for short names
    const idx = normalizedHeaders.findIndex(h => h.includes(name) || name.includes(h));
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
// ============================================================================
function construirCabecalhoComposto(h1: any[], h2: any[]): string[] {
  const result: string[] = [];
  for (let i = 0; i < Math.max(h1.length, h2.length); i++) {
    const a = normalize(h1[i] || '');
    const b = normalize(h2[i] || '');
    if (!b || b === '0' || b === a || b === 'nan' || b === 'none') {
      result.push(a);
    } else {
      result.push(`${a} ${b}`.trim());
    }
  }
  return result;
}

// ============================================================================
// ENCONTRAR LINHA DE CABEÇALHO — busca flexível
// ============================================================================
function encontrarLinhaCabecalho(rows: any[][]): number {
  const keyWords = ['montante', 'jusante', 'extensao', 'comprimento', 'diametro', 'dn', 'trecho', 'from_node', 'to_node', 'cota', 'prof'];
  
  for (let i = 0; i < Math.min(30, rows.length); i++) {
    const vals = rows[i].map(v => normalize(v));
    const matchCount = keyWords.filter(kw => vals.some(v => v.includes(kw))).length;
    if (matchCount >= 2) return i; // At least 2 keywords found = header row
  }
  return -1;
}

// ============================================================================
// EXTRAIR DADOS DO RAW
// ============================================================================
function extrairDadosDoRaw(rows: any[][], log: LogFn): Record<string, any>[] {
  const linhaCabecalho = encontrarLinhaCabecalho(rows);

  if (linhaCabecalho === -1) {
    log('WARNING', 'Parser', 'Cabeçalho não encontrado nas primeiras 30 linhas — tentando primeira linha');
    return extrairComCabecalhoSimples(rows, log);
  }

  log('INFO', 'Parser', `Cabeçalho encontrado na linha ${linhaCabecalho + 1}`);

  // Construir cabeçalho composto (Civil 3D merged headers)
  const h1 = linhaCabecalho > 0 ? rows[linhaCabecalho - 1] : rows[linhaCabecalho];
  const h2 = rows[linhaCabecalho];
  const cabecalhos = construirCabecalhoComposto(h1, h2);
  log('INFO', 'Parser', `Colunas detectadas: ${cabecalhos.slice(0, 14).join(' | ')}`);

  // Mapear colunas
  const mapa = mapearColunas(cabecalhos);
  const mapeadas = Array.from(mapa.entries()).map(([k, v]) => `${k}→col${v}`);
  const ausentes = MAPA_COLUNAS.filter(([c]) => !mapa.has(c)).map(([c]) => c);
  log('INFO', 'Parser', `Mapeadas: ${mapeadas.join(', ')}`);
  if (ausentes.length > 0) {
    log('WARNING', 'Parser', `Não mapeadas: ${ausentes.join(', ')}`);
  }

  // Identify a key column for row filtering
  const keyCol = mapa.get('Montante') ?? mapa.get('Trecho_Num') ?? mapa.get('Extensao');
  
  // Extrair dados
  const dataRows = rows.slice(linhaCabecalho + 1);
  const result: Record<string, any>[] = [];

  for (const row of dataRows) {
    if (keyCol !== undefined) {
      const val = normalize(row[keyCol] || '');
      if (!val || val === 'nan' || val === 'none' || val === 'total' || val === 'soma') continue;
    }

    const obj: Record<string, any> = {};
    let hasData = false;
    for (const [canonico, idx] of mapa) {
      if (idx < row.length) {
        obj[canonico] = row[idx];
        if (row[idx] !== null && row[idx] !== undefined && String(row[idx]).trim() !== '') hasData = true;
      }
    }
    if (hasData) result.push(obj);
  }

  log('INFO', 'Parser', `${result.length} registros extraídos`);
  return result;
}

function extrairComCabecalhoSimples(rows: any[][], log: LogFn): Record<string, any>[] {
  if (rows.length < 2) return [];
  const cabecalhos = rows[0].map(v => String(v || ''));
  const mapa = mapearColunas(cabecalhos);
  log('INFO', 'Parser', `Modo simples — mapeadas: ${Array.from(mapa.keys()).join(', ')}`);

  if (mapa.size === 0) {
    log('WARNING', 'Parser', 'Nenhuma coluna reconhecida. Use o mapeamento manual.');
    return [];
  }

  const result: Record<string, any>[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const obj: Record<string, any> = {};
    let hasData = false;
    for (const [canonico, idx] of mapa) {
      if (idx < row.length) {
        obj[canonico] = row[idx];
        if (row[idx] !== null && row[idx] !== undefined && String(row[idx]).trim() !== '') hasData = true;
      }
    }
    if (hasData) result.push(obj);
  }
  return result;
}

// ============================================================================
// CONVERTER PARA TrechoRede
// ============================================================================
function converterParaTrechos(dados: Record<string, any>[], log: LogFn): TrechoRede[] {
  const trechos: TrechoRede[] = [];

  for (let i = 0; i < dados.length; i++) {
    const d = dados[i];
    try {
      const cotaTerM = parseNum(d.Cota_Ter_M);
      const cotaTerJ = parseNum(d.Cota_Ter_J);
      const cotaColM = parseNum(d.Cota_Col_M);
      const cotaColJ = parseNum(d.Cota_Col_J);
      const extensao = parseNum(d.Extensao);
      let profundidade = parseNum(d.Prof_Col_M);
      let declividade = parseNum(d.Declividade);

      if (profundidade === 0 && cotaTerM > 0 && cotaColM > 0) {
        profundidade = cotaTerM - cotaColM;
      }
      if (declividade === 0 && extensao > 0 && cotaColM > 0 && cotaColJ > 0) {
        declividade = Math.abs(cotaColM - cotaColJ) / extensao;
      }

      let dn = parseNum(d.Diametro);
      // If DN > 2, assume it's in mm → convert to m
      if (dn > 2) dn = dn / 1000;

      const trecho: TrechoRede = {
        montante: String(d.Montante || d.Trecho_Num || `PV-${i + 1}`).trim(),
        jusante: String(d.Jusante || `PV-${i + 2}`).trim(),
        extensao,
        dn: dn || 0,
        material: String(d.Material || 'PVC').trim(),
        cotaTerrenoMontante: cotaTerM,
        cotaTerrenoJusante: cotaTerJ,
        cotaFundoMontante: cotaColM,
        cotaFundoJusante: cotaColJ,
        profundidade,
        declividade,
        tipoAcessorio: String(d.Tipo_Acessorio || 'PV').trim(),
        nomeRua: String(d.Nome_Rua || '').trim(),
        coordX: parseNum(d.Coord_X),
        coordY: parseNum(d.Coord_Y),
        vazaoM3s: parseNum(d.Vazao),
        diametroCalculado: 0,
      };

      trechos.push(trecho);
    } catch (err) {
      log('ERROR', 'Parser', `Erro na linha ${i + 1}: ${err}`);
    }
  }

  return trechos;
}

// ============================================================================
// PARSE CSV
// ============================================================================
export function parseCSVData(csvText: string, log: LogFn): TrechoRede[] {
  log('INFO', 'Parser CSV', 'Iniciando leitura...');

  const delimiter = detectDelimiter(csvText);
  log('DEBUG', 'Parser CSV', `Delimitador detectado: "${delimiter === '\t' ? 'TAB' : delimiter}"`);

  const lines = csvText.split('\n').filter(l => l.trim().length > 0);
  const rows = lines.map(l => parseCSVLine(l, delimiter));
  log('INFO', 'Parser CSV', `${rows.length} linhas lidas`);

  const dados = extrairDadosDoRaw(rows, log);
  const trechos = converterParaTrechos(dados, log);

  log('SUCCESS', 'Parser CSV', `✓ ${trechos.length} trechos carregados`);
  return trechos;
}

// ============================================================================
// PARSE XLSX/XLS (browser-side via SheetJS)
// ============================================================================
export function parseXLSXData(buffer: ArrayBuffer, fileName: string, log: LogFn): TrechoRede[] {
  log('INFO', 'Parser XLS', `Lendo: ${fileName}`);

  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  log('INFO', 'Parser XLS', `Aba: ${sheetName}`);

  const sheet = wb.Sheets[sheetName];
  const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  log('INFO', 'Parser XLS', `${rows.length} linhas × ${rows[0]?.length || 0} colunas`);

  const dados = extrairDadosDoRaw(rows, log);
  const trechos = converterParaTrechos(dados, log);

  log('SUCCESS', 'Parser XLS', `✓ ${trechos.length} trechos carregados`);
  return trechos;
}

// ============================================================================
// PARSE COORDENADAS (Coordenadas.csv — X;Y;NOME_PV)
// ============================================================================
export interface Coordenada {
  x: number;
  y: number;
  nomePV: string;
  baciaId: number;
}

export function parseCoordenadas(csvText: string, log: LogFn): Coordenada[] {
  log('INFO', 'Coordenadas', 'Lendo arquivo de coordenadas...');

  const delimiter = detectDelimiter(csvText);
  const lines = csvText.split('\n').filter(l => l.trim());
  const coords: Coordenada[] = [];
  let baciaId = 0;

  for (const line of lines) {
    const parts = parseCSVLine(line, delimiter);
    const x = parseNum(parts[0]);
    const y = parseNum(parts[1]);
    const nome = (parts[2] || '').toUpperCase().trim().replace(/\s+/g, ' ');

    if (x === 0 || isNaN(x)) {
      baciaId++;
      continue;
    }

    coords.push({ x, y, nomePV: nome, baciaId });
  }

  log('SUCCESS', 'Coordenadas', `✓ ${coords.length} coordenadas | ${baciaId} bacias`);
  return coords;
}

// ============================================================================
// MERGE COORDENADAS COM TRECHOS
// ============================================================================
export function mergeCoordenadas(trechos: TrechoRede[], coords: Coordenada[], log: LogFn): TrechoRede[] {
  log('INFO', 'Merge', 'Unindo coordenadas com trechos...');

  const coordMap = new Map<string, Coordenada>();
  for (const c of coords) {
    const key = c.nomePV;
    if (key && !coordMap.has(key)) {
      coordMap.set(key, c);
    }
  }

  let matched = 0;
  let unmatched = 0;
  const updated = trechos.map(t => {
    const key = t.montante.toUpperCase().trim().replace(/\s+/g, ' ');
    const coord = coordMap.get(key);
    if (coord) {
      matched++;
      return { ...t, coordX: coord.x, coordY: coord.y };
    } else {
      unmatched++;
      return t;
    }
  });

  log('SUCCESS', 'Merge', `✓ ${matched} com coordenadas | ${unmatched} sem coordenadas`);
  if (unmatched > 0) {
    const semCoord = updated.filter(t => t.coordX === 0).map(t => t.montante);
    log('WARNING', 'Merge', `PVs sem coord: ${semCoord.slice(0, 10).join(', ')}${semCoord.length > 10 ? '...' : ''}`);
  }

  return updated;
}

// ============================================================================
// OBTER CABEÇALHOS DE UM CSV (para mapeamento manual)
// ============================================================================
export function getCSVHeaders(csvText: string): { headers: string[]; delimiter: string; sampleRows: string[][] } {
  const delimiter = detectDelimiter(csvText);
  const lines = csvText.split('\n').filter(l => l.trim().length > 0);
  const rows = lines.slice(0, 20).map(l => parseCSVLine(l, delimiter));
  return {
    headers: rows[0] || [],
    delimiter,
    sampleRows: rows.slice(1, 6),
  };
}

// ============================================================================
// PARSE COM MAPEAMENTO MANUAL
// ============================================================================
export function parseCSVWithMapping(
  csvText: string,
  columnMapping: Record<string, number>, // canonical name → column index
  headerRow: number, // 0-based
  log: LogFn
): TrechoRede[] {
  log('INFO', 'Parser CSV', 'Parseando com mapeamento manual...');

  const delimiter = detectDelimiter(csvText);
  const lines = csvText.split('\n').filter(l => l.trim().length > 0);
  const rows = lines.map(l => parseCSVLine(l, delimiter));

  const dataRows = rows.slice(headerRow + 1);
  const dados: Record<string, any>[] = [];

  for (const row of dataRows) {
    const obj: Record<string, any> = {};
    let hasData = false;
    for (const [canonico, idx] of Object.entries(columnMapping)) {
      if (idx >= 0 && idx < row.length) {
        obj[canonico] = row[idx];
        if (row[idx] && String(row[idx]).trim() !== '') hasData = true;
      }
    }
    if (hasData) dados.push(obj);
  }

  log('INFO', 'Parser CSV', `${dados.length} registros com mapeamento manual`);
  const trechos = converterParaTrechos(dados, log);
  log('SUCCESS', 'Parser CSV', `✓ ${trechos.length} trechos carregados (manual)`);
  return trechos;
}

// ============================================================================
// COLUNAS CANÔNICAS (exportadas para UI de mapeamento)
// ============================================================================
export const CANONICAL_COLUMNS = MAPA_COLUNAS.map(([name, aliases]) => ({
  name,
  aliases,
  required: ['Montante', 'Extensao'].includes(name),
  description: {
    'Montante': 'PV de montante (início)',
    'Jusante': 'PV de jusante (fim)',
    'Trecho_Num': 'Número/ID do trecho',
    'Extensao': 'Comprimento do trecho (m)',
    'Diametro': 'Diâmetro do tubo (mm ou m)',
    'Material': 'Material do tubo',
    'Declividade': 'Declividade (m/m)',
    'Cota_Ter_M': 'Cota do terreno montante',
    'Cota_Ter_J': 'Cota do terreno jusante',
    'Cota_Col_M': 'Cota do coletor montante',
    'Cota_Col_J': 'Cota do coletor jusante',
    'Prof_Col_M': 'Profundidade montante (m)',
    'Prof_Col_J': 'Profundidade jusante (m)',
    'Tipo_Acessorio': 'Tipo do acessório/nó',
    'Nome_Rua': 'Nome da rua/logradouro',
    'Coord_X': 'Coordenada X / Este',
    'Coord_Y': 'Coordenada Y / Norte',
    'Vazao': 'Vazão (m³/s ou L/s)',
  }[name] || name,
}));

// ============================================================================
// SAMPLE DATA
// ============================================================================
export const SAMPLE_CSV = `montante;jusante;extensao;dn;material;cota_terreno_montante;cota_terreno_jusante;cota_fundo_montante;cota_fundo_jusante;profundidade;declividade;tipo_acessorio;nome_rua;coord_x;coord_y;vazao_m3_s;diametro_calculado
PV-01;PV-02;150;0,3;PVC;100,0;98,5;95,0;93,5;5,0;0,0100;PV;Rua A;1000;2000;0,0050;0,25
PV-02;PV-03;200;0,4;PVC;98,5;96,0;93,5;91,0;5,0;0,0125;PV;Rua A;1150;2050;0,0075;0,30
PV-03;PV-04;180;0,4;PVC;96,0;93,5;91,0;88,5;4,5;0,0139;PV;Rua A;1350;2100;0,0085;0,32
PV-04;PV-05;220;0,5;Concreto;93,5;91,0;88,5;86,0;5,0;0,0114;PV;Rua B;1530;2150;0,0110;0,38
PV-05;PV-06;170;0,5;Concreto;91,0;88,5;86,0;83,5;4,5;0,0147;PV;Rua B;1750;2200;0,0125;0,40
PV-06;PV-07;210;0,6;Concreto;88,5;86,0;83,5;81,0;5,0;0,0119;PV;Rua C;1920;2250;0,0145;0,42
PV-07;PE-01;190;0,6;Concreto;86,0;84,0;81,0;79,0;5,0;0,0105;PV;Rua C;2110;2300;0,0160;0,45`;
