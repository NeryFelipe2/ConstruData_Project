// ============================================================================
// Motor de Custos — Base SINAPI + SABESP + Custos Customizados
// Referências: SINAPI 03/2025, SABESP Tabela de Preços 2025
// ============================================================================

export interface CostItem {
  codigo: string;
  descricao: string;
  unidade: string;
  precoUnitario: number;
  origem: 'SINAPI' | 'SABESP' | 'CUSTOM';
  categoria: string;
  dataRef: string;
  regiao?: string;
}

export interface CostComposition {
  codigo: string;
  descricao: string;
  unidade: string;
  categoria: string;
  insumos: Array<{
    codigoInsumo: string;
    descricao: string;
    unidade: string;
    coeficiente: number;
    precoUnitario: number;
  }>;
  custoTotal: number;
  origem: 'SINAPI' | 'SABESP' | 'CUSTOM';
}

// ── SINAPI Base (São Paulo - 03/2025, sem desoneração) ───────────────────────
export const SINAPI_BASE: CostItem[] = [
  // Escavação
  { codigo: 'SINAPI-93358', descricao: 'Escavação manual de vala com profundidade até 1,50m, em solo de 1ª categoria', unidade: 'm³', precoUnitario: 52.85, origem: 'SINAPI', categoria: 'Escavação', dataRef: '03/2025', regiao: 'SP' },
  { codigo: 'SINAPI-93382', descricao: 'Escavação mecanizada de vala com profundidade até 3,00m, retroescavadeira', unidade: 'm³', precoUnitario: 11.42, origem: 'SINAPI', categoria: 'Escavação', dataRef: '03/2025', regiao: 'SP' },
  { codigo: 'SINAPI-93383', descricao: 'Escavação mecanizada de vala com profundidade entre 3,00m e 6,00m', unidade: 'm³', precoUnitario: 16.89, origem: 'SINAPI', categoria: 'Escavação', dataRef: '03/2025', regiao: 'SP' },
  
  // Reaterro
  { codigo: 'SINAPI-93392', descricao: 'Reaterro compactado de vala com equipamento compactador', unidade: 'm³', precoUnitario: 31.45, origem: 'SINAPI', categoria: 'Reaterro', dataRef: '03/2025', regiao: 'SP' },
  { codigo: 'SINAPI-93393', descricao: 'Reaterro manual de vala com compactação manual', unidade: 'm³', precoUnitario: 42.67, origem: 'SINAPI', categoria: 'Reaterro', dataRef: '03/2025', regiao: 'SP' },
  
  // Lastro e envoltória
  { codigo: 'SINAPI-94993', descricao: 'Lastro de areia para assentamento de tubulação', unidade: 'm³', precoUnitario: 98.50, origem: 'SINAPI', categoria: 'Lastro/Envoltória', dataRef: '03/2025', regiao: 'SP' },
  { codigo: 'SINAPI-94994', descricao: 'Envoltória de areia para proteção de tubulação', unidade: 'm³', precoUnitario: 98.50, origem: 'SINAPI', categoria: 'Lastro/Envoltória', dataRef: '03/2025', regiao: 'SP' },
  
  // Tubulação PVC
  { codigo: 'SINAPI-89356', descricao: 'Assentamento de tubo PVC JE DN 150mm para esgoto', unidade: 'm', precoUnitario: 42.18, origem: 'SINAPI', categoria: 'Tubulação', dataRef: '03/2025', regiao: 'SP' },
  { codigo: 'SINAPI-89357', descricao: 'Assentamento de tubo PVC JE DN 200mm para esgoto', unidade: 'm', precoUnitario: 58.92, origem: 'SINAPI', categoria: 'Tubulação', dataRef: '03/2025', regiao: 'SP' },
  { codigo: 'SINAPI-89358', descricao: 'Assentamento de tubo PVC JE DN 250mm para esgoto', unidade: 'm', precoUnitario: 78.45, origem: 'SINAPI', categoria: 'Tubulação', dataRef: '03/2025', regiao: 'SP' },
  { codigo: 'SINAPI-89359', descricao: 'Assentamento de tubo PVC JE DN 300mm para esgoto', unidade: 'm', precoUnitario: 102.30, origem: 'SINAPI', categoria: 'Tubulação', dataRef: '03/2025', regiao: 'SP' },
  { codigo: 'SINAPI-89360', descricao: 'Assentamento de tubo PVC JE DN 400mm para esgoto', unidade: 'm', precoUnitario: 158.75, origem: 'SINAPI', categoria: 'Tubulação', dataRef: '03/2025', regiao: 'SP' },
  
  // Fornecimento de tubos PVC
  { codigo: 'SINAPI-00370', descricao: 'Tubo PVC Ocre JE DN 150mm para esgoto sanitário', unidade: 'm', precoUnitario: 22.85, origem: 'SINAPI', categoria: 'Material Tubulação', dataRef: '03/2025', regiao: 'SP' },
  { codigo: 'SINAPI-00371', descricao: 'Tubo PVC Ocre JE DN 200mm para esgoto sanitário', unidade: 'm', precoUnitario: 38.42, origem: 'SINAPI', categoria: 'Material Tubulação', dataRef: '03/2025', regiao: 'SP' },
  { codigo: 'SINAPI-00372', descricao: 'Tubo PVC Ocre JE DN 250mm para esgoto sanitário', unidade: 'm', precoUnitario: 56.80, origem: 'SINAPI', categoria: 'Material Tubulação', dataRef: '03/2025', regiao: 'SP' },
  { codigo: 'SINAPI-00373', descricao: 'Tubo PVC Ocre JE DN 300mm para esgoto sanitário', unidade: 'm', precoUnitario: 82.15, origem: 'SINAPI', categoria: 'Material Tubulação', dataRef: '03/2025', regiao: 'SP' },
  
  // PV - Poço de Visita
  { codigo: 'SINAPI-89704', descricao: 'Poço de visita em concreto, D=1,00m, profundidade até 1,50m', unidade: 'un', precoUnitario: 2850.00, origem: 'SINAPI', categoria: 'Poço de Visita', dataRef: '03/2025', regiao: 'SP' },
  { codigo: 'SINAPI-89705', descricao: 'Poço de visita em concreto, D=1,00m, profundidade até 3,00m', unidade: 'un', precoUnitario: 4200.00, origem: 'SINAPI', categoria: 'Poço de Visita', dataRef: '03/2025', regiao: 'SP' },
  { codigo: 'SINAPI-89706', descricao: 'Poço de visita em concreto, D=1,20m, profundidade até 6,00m', unidade: 'un', precoUnitario: 8500.00, origem: 'SINAPI', categoria: 'Poço de Visita', dataRef: '03/2025', regiao: 'SP' },
  
  // Pavimentação
  { codigo: 'SINAPI-94990', descricao: 'Reposição de pavimento asfáltico com CBUQ, esp. 5cm', unidade: 'm²', precoUnitario: 85.32, origem: 'SINAPI', categoria: 'Pavimentação', dataRef: '03/2025', regiao: 'SP' },
  { codigo: 'SINAPI-94991', descricao: 'Base de brita graduada simples (BGS), esp. 15cm', unidade: 'm²', precoUnitario: 28.90, origem: 'SINAPI', categoria: 'Pavimentação', dataRef: '03/2025', regiao: 'SP' },
  { codigo: 'SINAPI-73948', descricao: 'Reposição de passeio em concreto fck 15MPa, esp. 8cm', unidade: 'm²', precoUnitario: 48.75, origem: 'SINAPI', categoria: 'Pavimentação', dataRef: '03/2025', regiao: 'SP' },
  
  // Sinalização
  { codigo: 'SINAPI-74209', descricao: 'Sinalização de trânsito para obras em via pública', unidade: 'm', precoUnitario: 8.50, origem: 'SINAPI', categoria: 'Sinalização', dataRef: '03/2025', regiao: 'SP' },
  { codigo: 'SINAPI-74210', descricao: 'Desvio de tráfego com cavaletes e cones', unidade: 'm', precoUnitario: 12.80, origem: 'SINAPI', categoria: 'Sinalização', dataRef: '03/2025', regiao: 'SP' },
  
  // Escoramento
  { codigo: 'SINAPI-83446', descricao: 'Escoramento de vala com pranchas de madeira, profundidade até 2m', unidade: 'm²', precoUnitario: 35.20, origem: 'SINAPI', categoria: 'Escoramento', dataRef: '03/2025', regiao: 'SP' },
  { codigo: 'SINAPI-83447', descricao: 'Escoramento de vala com pranchas metálicas, profundidade até 4m', unidade: 'm²', precoUnitario: 52.80, origem: 'SINAPI', categoria: 'Escoramento', dataRef: '03/2025', regiao: 'SP' },
  
  // Bombeamento
  { codigo: 'SINAPI-83619', descricao: 'Rebaixamento de lençol freático com ponteiras filtrantes', unidade: 'h', precoUnitario: 185.00, origem: 'SINAPI', categoria: 'Drenagem', dataRef: '03/2025', regiao: 'SP' },
  
  // Ramal domiciliar
  { codigo: 'SINAPI-89391', descricao: 'Ramal domiciliar em PVC DN 100mm com selim e cap', unidade: 'un', precoUnitario: 302.64, origem: 'SINAPI', categoria: 'Ramal', dataRef: '03/2025', regiao: 'SP' },
];

// ── SABESP Base (Tabela de Preços de Obras 2025) ─────────────────────────────
export const SABESP_BASE: CostItem[] = [
  // Escavação
  { codigo: 'SAB-02.01.01', descricao: 'Escavação mecanizada em solo 1ª cat. até 2m', unidade: 'm³', precoUnitario: 14.25, origem: 'SABESP', categoria: 'Escavação', dataRef: '01/2025' },
  { codigo: 'SAB-02.01.02', descricao: 'Escavação mecanizada em solo 1ª cat. 2 a 4m', unidade: 'm³', precoUnitario: 18.92, origem: 'SABESP', categoria: 'Escavação', dataRef: '01/2025' },
  { codigo: 'SAB-02.01.03', descricao: 'Escavação mecanizada em solo 1ª cat. 4 a 6m', unidade: 'm³', precoUnitario: 24.55, origem: 'SABESP', categoria: 'Escavação', dataRef: '01/2025' },
  { codigo: 'SAB-02.01.10', descricao: 'Escavação manual em solo 1ª cat. até 1,5m', unidade: 'm³', precoUnitario: 55.80, origem: 'SABESP', categoria: 'Escavação', dataRef: '01/2025' },
  
  // Reaterro
  { codigo: 'SAB-02.03.01', descricao: 'Reaterro compactado de vala com placa vibratória', unidade: 'm³', precoUnitario: 28.40, origem: 'SABESP', categoria: 'Reaterro', dataRef: '01/2025' },
  { codigo: 'SAB-02.03.02', descricao: 'Reaterro manual com compactação manual', unidade: 'm³', precoUnitario: 38.90, origem: 'SABESP', categoria: 'Reaterro', dataRef: '01/2025' },
  
  // Tubulação PVC esgoto
  { codigo: 'SAB-05.01.01', descricao: 'Fornecimento e assentamento PVC JE DN 150mm esgoto', unidade: 'm', precoUnitario: 65.03, origem: 'SABESP', categoria: 'Tubulação', dataRef: '01/2025' },
  { codigo: 'SAB-05.01.02', descricao: 'Fornecimento e assentamento PVC JE DN 200mm esgoto', unidade: 'm', precoUnitario: 97.34, origem: 'SABESP', categoria: 'Tubulação', dataRef: '01/2025' },
  { codigo: 'SAB-05.01.03', descricao: 'Fornecimento e assentamento PVC JE DN 250mm esgoto', unidade: 'm', precoUnitario: 135.25, origem: 'SABESP', categoria: 'Tubulação', dataRef: '01/2025' },
  { codigo: 'SAB-05.01.04', descricao: 'Fornecimento e assentamento PVC JE DN 300mm esgoto', unidade: 'm', precoUnitario: 184.60, origem: 'SABESP', categoria: 'Tubulação', dataRef: '01/2025' },
  { codigo: 'SAB-05.01.05', descricao: 'Fornecimento e assentamento PVC JE DN 400mm esgoto', unidade: 'm', precoUnitario: 285.40, origem: 'SABESP', categoria: 'Tubulação', dataRef: '01/2025' },
  
  // Tubulação PEAD
  { codigo: 'SAB-05.02.01', descricao: 'Fornecimento e assentamento PEAD PE100 DN 200mm', unidade: 'm', precoUnitario: 142.50, origem: 'SABESP', categoria: 'Tubulação', dataRef: '01/2025' },
  { codigo: 'SAB-05.02.02', descricao: 'Fornecimento e assentamento PEAD PE100 DN 300mm', unidade: 'm', precoUnitario: 248.80, origem: 'SABESP', categoria: 'Tubulação', dataRef: '01/2025' },
  
  // PV
  { codigo: 'SAB-06.01.01', descricao: 'PV pré-moldado concreto D=600mm até 1,5m', unidade: 'un', precoUnitario: 2450.00, origem: 'SABESP', categoria: 'Poço de Visita', dataRef: '01/2025' },
  { codigo: 'SAB-06.01.02', descricao: 'PV pré-moldado concreto D=1000mm até 3,0m', unidade: 'un', precoUnitario: 4850.00, origem: 'SABESP', categoria: 'Poço de Visita', dataRef: '01/2025' },
  { codigo: 'SAB-06.01.03', descricao: 'PV pré-moldado concreto D=1200mm até 6,0m', unidade: 'un', precoUnitario: 9200.00, origem: 'SABESP', categoria: 'Poço de Visita', dataRef: '01/2025' },
  
  // Pavimentação
  { codigo: 'SAB-08.01.01', descricao: 'Reposição de pavimento CBUQ, esp. 5cm', unidade: 'm²', precoUnitario: 92.45, origem: 'SABESP', categoria: 'Pavimentação', dataRef: '01/2025' },
  { codigo: 'SAB-08.01.02', descricao: 'Base de BGS, esp. 15cm', unidade: 'm²', precoUnitario: 32.60, origem: 'SABESP', categoria: 'Pavimentação', dataRef: '01/2025' },
  { codigo: 'SAB-08.02.01', descricao: 'Reposição de passeio concreto fck 15MPa', unidade: 'm²', precoUnitario: 52.30, origem: 'SABESP', categoria: 'Pavimentação', dataRef: '01/2025' },
  
  // Ramal
  { codigo: 'SAB-07.01.01', descricao: 'Ramal domiciliar PVC DN 100mm completo', unidade: 'un', precoUnitario: 345.00, origem: 'SABESP', categoria: 'Ramal', dataRef: '01/2025' },
  
  // Lastro
  { codigo: 'SAB-03.01.01', descricao: 'Lastro e envoltória de areia para tubulação', unidade: 'm³', precoUnitario: 105.20, origem: 'SABESP', categoria: 'Lastro/Envoltória', dataRef: '01/2025' },
  
  // Escoramento
  { codigo: 'SAB-02.05.01', descricao: 'Escoramento contínuo de madeira até 2m', unidade: 'm²', precoUnitario: 38.50, origem: 'SABESP', categoria: 'Escoramento', dataRef: '01/2025' },
  { codigo: 'SAB-02.05.02', descricao: 'Escoramento metálico blindagem até 4m', unidade: 'm²', precoUnitario: 58.20, origem: 'SABESP', categoria: 'Escoramento', dataRef: '01/2025' },
];

// ── Cost Database Manager ────────────────────────────────────────────────────

const CUSTOM_COSTS_KEY = 'sabesp-custom-costs';

export function getAllCosts(): CostItem[] {
  const custom = getCustomCosts();
  return [...SINAPI_BASE, ...SABESP_BASE, ...custom];
}

export function getCustomCosts(): CostItem[] {
  try {
    const raw = localStorage.getItem(CUSTOM_COSTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

export function saveCustomCosts(costs: CostItem[]) {
  localStorage.setItem(CUSTOM_COSTS_KEY, JSON.stringify(costs));
}

export function addCustomCost(cost: CostItem) {
  const costs = getCustomCosts();
  costs.push(cost);
  saveCustomCosts(costs);
}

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
  const iCodigo = getIdx(['codigo', 'code', 'cod']);
  const iDesc = getIdx(['descricao', 'descrição', 'description', 'desc']);
  const iUnid = getIdx(['unidade', 'unit', 'und']);
  const iPreco = getIdx(['preco', 'preço', 'price', 'valor', 'custo', 'cost']);
  const iCat = getIdx(['categoria', 'category', 'cat']);
  
  const items: CostItem[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(sep).map(c => c.replace(/"/g, '').trim());
    const preco = parseFloat((cols[iPreco] ?? '0').replace(/[^\d.,]/g, '').replace(',', '.'));
    if (isNaN(preco) || preco <= 0) continue;
    
    items.push({
      codigo: cols[iCodigo] ?? `CUSTOM-${i}`,
      descricao: cols[iDesc] ?? `Item customizado ${i}`,
      unidade: cols[iUnid] ?? 'un',
      precoUnitario: preco,
      origem: 'CUSTOM',
      categoria: cols[iCat] ?? 'Geral',
      dataRef: new Date().toLocaleDateString('pt-BR', { month: '2-digit', year: 'numeric' }),
    });
  }
  return items;
}

export function getCostsByCategory(): Record<string, CostItem[]> {
  const all = getAllCosts();
  const grouped: Record<string, CostItem[]> = {};
  all.forEach(c => {
    if (!grouped[c.categoria]) grouped[c.categoria] = [];
    grouped[c.categoria].push(c);
  });
  return grouped;
}

export function findCostByCodigo(codigo: string): CostItem | undefined {
  return getAllCosts().find(c => c.codigo === codigo);
}

export function searchCosts(query: string): CostItem[] {
  const q = query.toLowerCase();
  return getAllCosts().filter(c =>
    c.codigo.toLowerCase().includes(q) ||
    c.descricao.toLowerCase().includes(q) ||
    c.categoria.toLowerCase().includes(q)
  );
}

// ── BDI Calculator (Acórdão TCU 2622/2013) ──────────────────────────────────

export interface BDIParams {
  administracao: number;  // %
  risco: number;          // %
  lucro: number;          // %
  financeiro: number;     // %
  tributos: number;       // % (ISS + PIS + COFINS + CPRB)
}

export function calcularBDI(params: BDIParams): number {
  const AC = 1 + params.administracao / 100;
  const R = 1 + params.risco / 100;
  const DF = 1 + params.financeiro / 100;
  const L = 1 + params.lucro / 100;
  const I = params.tributos / 100;
  
  return ((AC * R * DF * L) / (1 - I)) - 1;
}

export const BDI_REFERENCES = {
  'Obras de Saneamento (TCU)': { administracao: 4.0, risco: 1.27, lucro: 7.40, financeiro: 1.23, tributos: 5.65 },
  'Obras Rodoviárias (TCU)': { administracao: 4.97, risco: 0.97, lucro: 6.16, financeiro: 0.59, tributos: 5.65 },
  'SABESP Padrão': { administracao: 8.0, risco: 2.0, lucro: 10.0, financeiro: 1.5, tributos: 3.5 },
  'DERSA': { administracao: 5.0, risco: 1.5, lucro: 8.0, financeiro: 1.0, tributos: 5.65 },
} as const;
