// ============================================================================
// costDatabase.ts — Base SINAPI + SABESP + Custom (MODULE 11)
// Ported from nery/src/lib/costDatabase.ts
// ============================================================================

export interface CostItem {
  codigo: string;
  descricao: string;
  unidade: string;
  precoUnitario: number;
  origem: 'SINAPI' | 'SABESP' | 'CUSTOM';
  categoria: string;
  dataRef: string;
}

export interface BDIParams {
  administracao: number;
  risco: number;
  lucro: number;
  financeiro: number;
  tributos: number;
}

// ── SINAPI Base (SP - 03/2025) ──────────────────────────────────────────────

export const SINAPI_BASE: CostItem[] = [
  { codigo: 'SINAPI-93358', descricao: 'Escavação manual vala até 1,50m', unidade: 'm³', precoUnitario: 52.85, origem: 'SINAPI', categoria: 'Escavação', dataRef: '03/2025' },
  { codigo: 'SINAPI-93382', descricao: 'Escavação mecanizada vala até 3,00m', unidade: 'm³', precoUnitario: 11.42, origem: 'SINAPI', categoria: 'Escavação', dataRef: '03/2025' },
  { codigo: 'SINAPI-93383', descricao: 'Escavação mecanizada vala 3,00m a 6,00m', unidade: 'm³', precoUnitario: 16.89, origem: 'SINAPI', categoria: 'Escavação', dataRef: '03/2025' },
  { codigo: 'SINAPI-93392', descricao: 'Reaterro compactado mecanizado', unidade: 'm³', precoUnitario: 31.45, origem: 'SINAPI', categoria: 'Reaterro', dataRef: '03/2025' },
  { codigo: 'SINAPI-93393', descricao: 'Reaterro manual compactado', unidade: 'm³', precoUnitario: 42.67, origem: 'SINAPI', categoria: 'Reaterro', dataRef: '03/2025' },
  { codigo: 'SINAPI-94993', descricao: 'Lastro de areia', unidade: 'm³', precoUnitario: 98.50, origem: 'SINAPI', categoria: 'Lastro/Envoltória', dataRef: '03/2025' },
  { codigo: 'SINAPI-94994', descricao: 'Envoltória de areia', unidade: 'm³', precoUnitario: 98.50, origem: 'SINAPI', categoria: 'Lastro/Envoltória', dataRef: '03/2025' },
  { codigo: 'SINAPI-89356', descricao: 'Assentamento PVC JE DN 150mm', unidade: 'm', precoUnitario: 42.18, origem: 'SINAPI', categoria: 'Tubulação', dataRef: '03/2025' },
  { codigo: 'SINAPI-89357', descricao: 'Assentamento PVC JE DN 200mm', unidade: 'm', precoUnitario: 58.92, origem: 'SINAPI', categoria: 'Tubulação', dataRef: '03/2025' },
  { codigo: 'SINAPI-89358', descricao: 'Assentamento PVC JE DN 250mm', unidade: 'm', precoUnitario: 78.45, origem: 'SINAPI', categoria: 'Tubulação', dataRef: '03/2025' },
  { codigo: 'SINAPI-89359', descricao: 'Assentamento PVC JE DN 300mm', unidade: 'm', precoUnitario: 102.30, origem: 'SINAPI', categoria: 'Tubulação', dataRef: '03/2025' },
  { codigo: 'SINAPI-89360', descricao: 'Assentamento PVC JE DN 400mm', unidade: 'm', precoUnitario: 158.75, origem: 'SINAPI', categoria: 'Tubulação', dataRef: '03/2025' },
  { codigo: 'SINAPI-00370', descricao: 'Tubo PVC DN 150mm esgoto', unidade: 'm', precoUnitario: 22.85, origem: 'SINAPI', categoria: 'Material', dataRef: '03/2025' },
  { codigo: 'SINAPI-00371', descricao: 'Tubo PVC DN 200mm esgoto', unidade: 'm', precoUnitario: 38.42, origem: 'SINAPI', categoria: 'Material', dataRef: '03/2025' },
  { codigo: 'SINAPI-00372', descricao: 'Tubo PVC DN 250mm esgoto', unidade: 'm', precoUnitario: 56.80, origem: 'SINAPI', categoria: 'Material', dataRef: '03/2025' },
  { codigo: 'SINAPI-00373', descricao: 'Tubo PVC DN 300mm esgoto', unidade: 'm', precoUnitario: 82.15, origem: 'SINAPI', categoria: 'Material', dataRef: '03/2025' },
  { codigo: 'SINAPI-89704', descricao: 'PV concreto D=1,00m até 1,50m', unidade: 'un', precoUnitario: 2850.00, origem: 'SINAPI', categoria: 'Poço de Visita', dataRef: '03/2025' },
  { codigo: 'SINAPI-89705', descricao: 'PV concreto D=1,00m até 3,00m', unidade: 'un', precoUnitario: 4200.00, origem: 'SINAPI', categoria: 'Poço de Visita', dataRef: '03/2025' },
  { codigo: 'SINAPI-89706', descricao: 'PV concreto D=1,20m até 6,00m', unidade: 'un', precoUnitario: 8500.00, origem: 'SINAPI', categoria: 'Poço de Visita', dataRef: '03/2025' },
  { codigo: 'SINAPI-94990', descricao: 'Reposição pavimento CBUQ 5cm', unidade: 'm²', precoUnitario: 85.32, origem: 'SINAPI', categoria: 'Pavimentação', dataRef: '03/2025' },
  { codigo: 'SINAPI-94991', descricao: 'Base BGS 15cm', unidade: 'm²', precoUnitario: 28.90, origem: 'SINAPI', categoria: 'Pavimentação', dataRef: '03/2025' },
  { codigo: 'SINAPI-73948', descricao: 'Reposição passeio concreto 8cm', unidade: 'm²', precoUnitario: 48.75, origem: 'SINAPI', categoria: 'Pavimentação', dataRef: '03/2025' },
  { codigo: 'SINAPI-89391', descricao: 'Ramal domiciliar PVC DN 100mm', unidade: 'un', precoUnitario: 302.64, origem: 'SINAPI', categoria: 'Ramal', dataRef: '03/2025' },
  { codigo: 'SINAPI-83446', descricao: 'Escoramento madeira até 2m', unidade: 'm²', precoUnitario: 35.20, origem: 'SINAPI', categoria: 'Escoramento', dataRef: '03/2025' },
  { codigo: 'SINAPI-83447', descricao: 'Escoramento metálico até 4m', unidade: 'm²', precoUnitario: 52.80, origem: 'SINAPI', categoria: 'Escoramento', dataRef: '03/2025' },
];

// ── SABESP Base (01/2025) ───────────────────────────────────────────────────

export const SABESP_BASE: CostItem[] = [
  { codigo: 'SAB-02.01.01', descricao: 'Escavação mecanizada até 2m', unidade: 'm³', precoUnitario: 14.25, origem: 'SABESP', categoria: 'Escavação', dataRef: '01/2025' },
  { codigo: 'SAB-02.01.02', descricao: 'Escavação mecanizada 2 a 4m', unidade: 'm³', precoUnitario: 18.92, origem: 'SABESP', categoria: 'Escavação', dataRef: '01/2025' },
  { codigo: 'SAB-02.03.01', descricao: 'Reaterro compactado placa', unidade: 'm³', precoUnitario: 28.40, origem: 'SABESP', categoria: 'Reaterro', dataRef: '01/2025' },
  { codigo: 'SAB-05.01.01', descricao: 'PVC JE DN 150mm esgoto', unidade: 'm', precoUnitario: 65.03, origem: 'SABESP', categoria: 'Tubulação', dataRef: '01/2025' },
  { codigo: 'SAB-05.01.02', descricao: 'PVC JE DN 200mm esgoto', unidade: 'm', precoUnitario: 97.34, origem: 'SABESP', categoria: 'Tubulação', dataRef: '01/2025' },
  { codigo: 'SAB-05.01.03', descricao: 'PVC JE DN 250mm esgoto', unidade: 'm', precoUnitario: 135.25, origem: 'SABESP', categoria: 'Tubulação', dataRef: '01/2025' },
  { codigo: 'SAB-05.01.04', descricao: 'PVC JE DN 300mm esgoto', unidade: 'm', precoUnitario: 184.60, origem: 'SABESP', categoria: 'Tubulação', dataRef: '01/2025' },
  { codigo: 'SAB-06.01.01', descricao: 'PV D=600mm até 1,5m', unidade: 'un', precoUnitario: 2450.00, origem: 'SABESP', categoria: 'Poço de Visita', dataRef: '01/2025' },
  { codigo: 'SAB-06.01.02', descricao: 'PV D=1000mm até 3,0m', unidade: 'un', precoUnitario: 4850.00, origem: 'SABESP', categoria: 'Poço de Visita', dataRef: '01/2025' },
  { codigo: 'SAB-06.01.03', descricao: 'PV D=1200mm até 6,0m', unidade: 'un', precoUnitario: 9200.00, origem: 'SABESP', categoria: 'Poço de Visita', dataRef: '01/2025' },
  { codigo: 'SAB-08.01.01', descricao: 'Reposição CBUQ 5cm', unidade: 'm²', precoUnitario: 92.45, origem: 'SABESP', categoria: 'Pavimentação', dataRef: '01/2025' },
  { codigo: 'SAB-08.02.01', descricao: 'Reposição passeio concreto', unidade: 'm²', precoUnitario: 52.30, origem: 'SABESP', categoria: 'Pavimentação', dataRef: '01/2025' },
  { codigo: 'SAB-07.01.01', descricao: 'Ramal domiciliar completo', unidade: 'un', precoUnitario: 345.00, origem: 'SABESP', categoria: 'Ramal', dataRef: '01/2025' },
  { codigo: 'SAB-03.01.01', descricao: 'Lastro/envoltória areia', unidade: 'm³', precoUnitario: 105.20, origem: 'SABESP', categoria: 'Lastro/Envoltória', dataRef: '01/2025' },
];

// ── API ─────────────────────────────────────────────────────────────────────

const CUSTOM_KEY = 'cdt-custom-costs';

export function getAllCosts(): CostItem[] {
  return [...SINAPI_BASE, ...SABESP_BASE, ...getCustomCosts()];
}

export function getCustomCosts(): CostItem[] {
  try { const r = localStorage.getItem(CUSTOM_KEY); return r ? JSON.parse(r) : []; } catch { return []; }
}

export function saveCustomCosts(costs: CostItem[]) { localStorage.setItem(CUSTOM_KEY, JSON.stringify(costs)); }

export function addCustomCost(cost: CostItem) { const c = getCustomCosts(); c.push(cost); saveCustomCosts(c); }

export function removeCustomCost(codigo: string) {
  const costs = getCustomCosts().filter(c => c.codigo !== codigo);
  saveCustomCosts(costs);
}

export function importCostsFromCSV(text: string): CostItem[] {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];
  const sep = lines[0].includes(';') ? ';' : ',';
  const headers = lines[0].split(sep).map(h => h.replace(/"/g, '').trim().toLowerCase());
  const getIdx = (terms: string[]) => headers.findIndex(h => terms.some(t => h.includes(t)));
  const iCodigo = getIdx(['codigo', 'code']); const iDesc = getIdx(['descricao', 'desc']);
  const iUnid = getIdx(['unidade', 'unit']); const iPreco = getIdx(['preco', 'valor', 'custo']);
  const iCat = getIdx(['categoria', 'cat']);
  const items: CostItem[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(sep).map(c => c.replace(/"/g, '').trim());
    const preco = parseFloat((cols[iPreco] ?? '0').replace(/[^\d.,]/g, '').replace(',', '.'));
    if (isNaN(preco) || preco <= 0) continue;
    items.push({ codigo: cols[iCodigo] ?? `CUSTOM-${i}`, descricao: cols[iDesc] ?? `Item ${i}`, unidade: cols[iUnid] ?? 'un', precoUnitario: preco, origem: 'CUSTOM', categoria: cols[iCat] ?? 'Geral', dataRef: new Date().toLocaleDateString('pt-BR', { month: '2-digit', year: 'numeric' }) });
  }
  return items;
}

export function findCostByCodigo(codigo: string): CostItem | undefined {
  return getAllCosts().find(c => c.codigo === codigo);
}

export function searchCosts(query: string): CostItem[] {
  const q = query.toLowerCase();
  return getAllCosts().filter(c => c.codigo.toLowerCase().includes(q) || c.descricao.toLowerCase().includes(q) || c.categoria.toLowerCase().includes(q));
}

export function getCostsByCategory(): Record<string, CostItem[]> {
  const grouped: Record<string, CostItem[]> = {};
  getAllCosts().forEach(c => { (grouped[c.categoria] ??= []).push(c); });
  return grouped;
}

/** BDI conforme Acórdão TCU 2622/2013 */
export function calcularBDI(p: BDIParams): number {
  return ((1 + p.administracao / 100) * (1 + p.risco / 100) * (1 + p.financeiro / 100) * (1 + p.lucro / 100)) / (1 - p.tributos / 100) - 1;
}

export const BDI_REFERENCES = {
  'Saneamento (TCU)': { administracao: 4.0, risco: 1.27, lucro: 7.40, financeiro: 1.23, tributos: 5.65 },
  'SABESP Padrão': { administracao: 8.0, risco: 2.0, lucro: 10.0, financeiro: 1.5, tributos: 3.5 },
} as const;
