/**
 * RDO (Relatório Diário de Obra) Engine — Sanitation Networks
 * Ported from github.com/Joaodesouzanery/hydronetwork engine/rdo.ts
 */

export type ServiceUnit = "m" | "m2" | "m3" | "un" | "vb" | "kg" | "h";
export type RDOStatus = "rascunho" | "enviado" | "aprovado" | "rejeitado";
export type SystemType = "agua" | "esgoto" | "drenagem";
export type ClimaCond = "bom" | "nublado" | "chuva" | "impraticavel";

export interface ExecutedService {
  id: string;
  serviceName: string;
  quantity: number;
  unit: ServiceUnit;
  equipment?: string;
  employeeName?: string;
}

export interface SegmentProgress {
  id: string;
  segmentName: string;
  system: SystemType;
  plannedTotal: number;
  executedBefore: number;
  executedToday: number;
  startNode?: string;
  endNode?: string;
}

export interface EquipmentEntry {
  nome: string;
  quantidade: number;
  horas: number;
}

export interface RDO {
  id: string;
  projectId: string;
  date: string;
  projectName: string;
  obraName?: string;
  responsavel?: string;
  status: RDOStatus;
  // Climate
  climaManha?: ClimaCond;
  climaTarde?: ClimaCond;
  climaNoite?: ClimaCond;
  temperatura?: number;
  // Workforce
  encarregado?: number;
  oficial?: number;
  ajudante?: number;
  operador?: number;
  // Equipment
  equipamentos?: EquipmentEntry[];
  // Data
  services: ExecutedService[];
  segments: SegmentProgress[];
  notes?: string;
  occurrences?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinancialEntry {
  id: string;
  date: string;
  category: string;
  description: string;
  value: number;
  type: "despesa" | "receita";
}

export interface DashboardMetrics {
  totalPlanned: number;
  totalExecuted: number;
  remaining: number;
  progressPercent: number;
  aguaProgress: { planned: number; executed: number; percent: number };
  esgotoProgress: { planned: number; executed: number; percent: number };
  drenagemProgress: { planned: number; executed: number; percent: number };
}

// ── Constants ──

export const DEFAULT_SERVICES = [
  { code: "ESC001", name: "Escavação de vala", unit: "m3" as ServiceUnit },
  { code: "REA001", name: "Reaterro compactado", unit: "m3" as ServiceUnit },
  { code: "TUB001", name: "Assentamento de tubulação PVC", unit: "m" as ServiceUnit },
  { code: "TUB002", name: "Assentamento de tubulação PEAD", unit: "m" as ServiceUnit },
  { code: "PV001", name: "Execução de poço de visita", unit: "un" as ServiceUnit },
  { code: "LIG001", name: "Ligação domiciliar de água", unit: "un" as ServiceUnit },
  { code: "LIG002", name: "Ligação domiciliar de esgoto", unit: "un" as ServiceUnit },
  { code: "PAV001", name: "Recomposição de pavimento", unit: "m2" as ServiceUnit },
  { code: "TEST001", name: "Teste hidrostático", unit: "m" as ServiceUnit },
];

export const FINANCIAL_CATEGORIES = [
  "Mão de Obra", "Materiais", "Equipamentos", "Transporte", "Administrativo", "Outros",
];

// ── Helpers ──

export function generateId(): string {
  return crypto.randomUUID();
}

const RDO_STORAGE_KEY = "rdo_hydro_data";
const FINANCIAL_STORAGE_KEY = "rdo_hydro_financials";

export function saveRDOs(rdos: RDO[]): void {
  localStorage.setItem(RDO_STORAGE_KEY, JSON.stringify(rdos));
}

export function loadRDOs(): RDO[] {
  try {
    const data = localStorage.getItem(RDO_STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch { return []; }
}

export function deleteRDO(rdos: RDO[], id: string): RDO[] {
  const updated = rdos.filter(r => r.id !== id);
  saveRDOs(updated);
  return updated;
}

export function saveFinancials(entries: FinancialEntry[]): void {
  localStorage.setItem(FINANCIAL_STORAGE_KEY, JSON.stringify(entries));
}

export function loadFinancials(): FinancialEntry[] {
  try {
    const data = localStorage.getItem(FINANCIAL_STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch { return []; }
}

// ── Metrics ──

export function calculateDashboardMetrics(rdos: RDO[]): DashboardMetrics {
  const allSegments = rdos.flatMap(rdo => rdo.segments);
  const totalPlanned = allSegments.reduce((sum, s) => sum + s.plannedTotal, 0);
  const totalExecuted = allSegments.reduce((sum, s) => sum + s.executedBefore + s.executedToday, 0);

  const calcBySystem = (system: SystemType) => {
    const segs = allSegments.filter(s => s.system === system);
    const planned = segs.reduce((sum, s) => sum + s.plannedTotal, 0);
    const executed = segs.reduce((sum, s) => sum + s.executedBefore + s.executedToday, 0);
    return { planned, executed, percent: planned > 0 ? (executed / planned) * 100 : 0 };
  };

  return {
    totalPlanned,
    totalExecuted,
    remaining: totalPlanned - totalExecuted,
    progressPercent: totalPlanned > 0 ? (totalExecuted / totalPlanned) * 100 : 0,
    aguaProgress: calcBySystem("agua"),
    esgotoProgress: calcBySystem("esgoto"),
    drenagemProgress: calcBySystem("drenagem"),
  };
}

export function validateRDO(rdo: Partial<RDO>): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!rdo.date) errors.push("Data é obrigatória");
  const hasServices = rdo.services && rdo.services.length > 0;
  const hasSegments = rdo.segments && rdo.segments.length > 0;
  if (!hasServices && !hasSegments) {
    errors.push("RDO deve ter pelo menos um serviço ou avanço de trecho");
  }
  if (rdo.services) {
    for (const s of rdo.services) {
      if (!s.serviceName?.trim()) errors.push("Nome do serviço é obrigatório");
      if (s.quantity <= 0) errors.push("Quantidade deve ser maior que zero");
    }
  }
  return { valid: errors.length === 0, errors };
}

export function getStatusColor(status: RDOStatus): string {
  switch (status) {
    case "rascunho": return "hsl(45, 93%, 47%)";
    case "enviado": return "hsl(217, 91%, 60%)";
    case "aprovado": return "hsl(142, 71%, 45%)";
    case "rejeitado": return "hsl(0, 84%, 60%)";
  }
}

export function getStatusLabel(status: RDOStatus): string {
  switch (status) {
    case "rascunho": return "Rascunho";
    case "enviado": return "Enviado";
    case "aprovado": return "Aprovado";
    case "rejeitado": return "Rejeitado";
  }
}

export function exportRDOsToCSV(rdos: RDO[]): string {
  const headers = ["ID", "Data", "Projeto", "Obra", "Responsável", "Status", "Serviços", "Trechos", "Notas"];
  const rows = rdos.map(rdo => [
    rdo.id.slice(0, 8),
    rdo.date,
    rdo.projectName || "",
    rdo.obraName || "",
    rdo.responsavel || "",
    rdo.status,
    rdo.services.length,
    rdo.segments.length,
    (rdo.notes || "").replace(/;/g, ","),
  ]);
  return [headers.join(";"), ...rows.map(row => row.join(";"))].join("\n");
}

// ── PDF Export ──

export function generateRDOPrintHTML(rdo: RDO, projectLogo?: string): string {
  const statusLabel = getStatusLabel(rdo.status);
  const climaLabel = (c?: ClimaCond) => {
    if (!c) return '—';
    const map: Record<ClimaCond, string> = { bom: '☀ Bom', nublado: '☁ Nublado', chuva: '🌧 Chuva', impraticavel: '⛈ Impraticável' };
    return map[c];
  };

  const totalEquipe = (rdo.encarregado || 0) + (rdo.oficial || 0) + (rdo.ajudante || 0) + (rdo.operador || 0);

  const servicesRows = rdo.services.map(s =>
    `<tr><td>${s.serviceName}</td><td class="num">${s.quantity.toLocaleString('pt-BR', { minimumFractionDigits: 1 })}</td><td>${s.unit}</td></tr>`
  ).join('');

  const segmentsRows = rdo.segments.map(seg => {
    const pct = seg.plannedTotal > 0 ? ((seg.executedBefore + seg.executedToday) / seg.plannedTotal * 100).toFixed(1) : '0.0';
    const sysLabel = seg.system === 'esgoto' ? 'Esgoto' : seg.system === 'agua' ? 'Água' : 'Drenagem';
    return `<tr><td>${seg.segmentName}</td><td>${sysLabel}</td><td class="num">${seg.plannedTotal}</td><td class="num">${seg.executedBefore}</td><td class="num">${seg.executedToday}</td><td class="num">${pct}%</td></tr>`;
  }).join('');

  const equipRows = (rdo.equipamentos || []).map(eq =>
    `<tr><td>${eq.nome}</td><td class="num">${eq.quantidade}</td><td class="num">${eq.horas}h</td></tr>`
  ).join('');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<title>RDO — ${rdo.date} — ${rdo.projectName}</title>
<style>
  @page { size: A4; margin: 15mm; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 10pt; color: #1a1a1a; line-height: 1.4; }
  .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #0052A5; padding-bottom: 10px; margin-bottom: 15px; }
  .header-left h1 { font-size: 16pt; color: #0052A5; margin-bottom: 2px; }
  .header-left p { font-size: 9pt; color: #666; }
  .header-right { text-align: right; font-size: 9pt; color: #666; }
  .header-right .status { display: inline-block; padding: 2px 8px; border-radius: 4px; font-weight: bold; color: white; background: #0052A5; }
  .section { margin-bottom: 12px; }
  .section-title { font-size: 10pt; font-weight: bold; color: #0052A5; border-bottom: 1px solid #ddd; padding-bottom: 3px; margin-bottom: 6px; }
  .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .grid-4 { display: grid; grid-template-columns: 1fr 1fr 1fr 1fr; gap: 6px; }
  .field { background: #f5f7fa; padding: 5px 8px; border-radius: 4px; font-size: 9pt; }
  .field label { display: block; color: #888; font-size: 8pt; margin-bottom: 1px; }
  .field strong { color: #1a1a1a; }
  table { width: 100%; border-collapse: collapse; font-size: 9pt; }
  th { background: #0052A5; color: white; padding: 4px 6px; text-align: left; font-size: 8pt; text-transform: uppercase; }
  td { padding: 4px 6px; border-bottom: 1px solid #eee; }
  tr:nth-child(even) td { background: #f9fafb; }
  .num { text-align: right; font-family: 'Courier New', monospace; }
  .notes-box { background: #fffbe6; border: 1px solid #f0e68c; border-radius: 4px; padding: 6px 8px; font-size: 9pt; margin-top: 4px; }
  .occurrences-box { background: #fff0f0; border: 1px solid #f5a5a5; border-radius: 4px; padding: 6px 8px; font-size: 9pt; margin-top: 4px; }
  .footer { margin-top: 30px; border-top: 1px solid #ccc; padding-top: 10px; display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 20px; text-align: center; font-size: 9pt; color: #666; }
  .footer .sig-line { border-top: 1px solid #333; margin-top: 40px; padding-top: 4px; }
  .stamp { border: 2px solid #0052A5; border-radius: 8px; padding: 8px; text-align: center; margin-top: 20px; }
  .stamp .title { font-size: 8pt; color: #0052A5; font-weight: bold; }
  @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style>
</head>
<body>
  <div class="header">
    <div class="header-left">
      <h1>RELATÓRIO DIÁRIO DE OBRA</h1>
      <p>Sistema de Engenharia de Saneamento — RDO Hydro</p>
    </div>
    <div class="header-right">
      <div><strong>Data:</strong> ${rdo.date}</div>
      <div class="status">${statusLabel}</div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">DADOS GERAIS</div>
    <div class="grid-4">
      <div class="field"><label>Projeto</label><strong>${rdo.projectName}</strong></div>
      <div class="field"><label>Obra</label><strong>${rdo.obraName || '—'}</strong></div>
      <div class="field"><label>Responsável</label><strong>${rdo.responsavel || '—'}</strong></div>
      <div class="field"><label>ID</label><strong>${rdo.id.slice(0, 8)}</strong></div>
    </div>
  </div>

  <div class="section">
    <div class="grid-2">
      <div>
        <div class="section-title">CONDIÇÕES CLIMÁTICAS</div>
        <div class="grid-4">
          <div class="field"><label>Manhã</label><strong>${climaLabel(rdo.climaManha)}</strong></div>
          <div class="field"><label>Tarde</label><strong>${climaLabel(rdo.climaTarde)}</strong></div>
          <div class="field"><label>Noite</label><strong>${climaLabel(rdo.climaNoite)}</strong></div>
          <div class="field"><label>Temp.</label><strong>${rdo.temperatura || '—'}°C</strong></div>
        </div>
      </div>
      <div>
        <div class="section-title">MÃO DE OBRA (Total: ${totalEquipe})</div>
        <div class="grid-4">
          <div class="field"><label>Encarregado</label><strong>${rdo.encarregado || 0}</strong></div>
          <div class="field"><label>Oficial</label><strong>${rdo.oficial || 0}</strong></div>
          <div class="field"><label>Ajudante</label><strong>${rdo.ajudante || 0}</strong></div>
          <div class="field"><label>Operador</label><strong>${rdo.operador || 0}</strong></div>
        </div>
      </div>
    </div>
  </div>

  ${equipRows ? `<div class="section">
    <div class="section-title">EQUIPAMENTOS</div>
    <table><thead><tr><th>Equipamento</th><th>Qtd</th><th>Horas</th></tr></thead><tbody>${equipRows}</tbody></table>
  </div>` : ''}

  ${servicesRows ? `<div class="section">
    <div class="section-title">SERVIÇOS EXECUTADOS</div>
    <table><thead><tr><th>Serviço</th><th>Quantidade</th><th>Unidade</th></tr></thead><tbody>${servicesRows}</tbody></table>
  </div>` : ''}

  ${segmentsRows ? `<div class="section">
    <div class="section-title">AVANÇO DE TRECHOS</div>
    <table><thead><tr><th>Trecho</th><th>Sistema</th><th>Planejado (m)</th><th>Anterior (m)</th><th>Hoje (m)</th><th>% Total</th></tr></thead><tbody>${segmentsRows}</tbody></table>
  </div>` : ''}

  ${rdo.notes ? `<div class="section"><div class="section-title">OBSERVAÇÕES</div><div class="notes-box">${rdo.notes}</div></div>` : ''}
  ${rdo.occurrences ? `<div class="section"><div class="section-title">OCORRÊNCIAS</div><div class="occurrences-box">${rdo.occurrences}</div></div>` : ''}

  <div class="footer">
    <div><div class="sig-line">Encarregado de Obra</div></div>
    <div><div class="sig-line">Engenheiro Responsável</div></div>
    <div><div class="sig-line">Fiscal da Contratante</div></div>
  </div>

  <div class="stamp">
    <div class="title">CARIMBO / VISTO</div>
    <div style="height: 50px;"></div>
    <div style="font-size: 7pt; color: #999;">Emitido em ${new Date().toLocaleString('pt-BR')} — RDO Hydro v1.0</div>
  </div>
</body>
</html>`;
}

export function exportRDOToPDF(rdo: RDO): void {
  const html = generateRDOPrintHTML(rdo);
  const printWindow = window.open('', '_blank', 'width=800,height=1100');
  if (!printWindow) return;
  printWindow.document.write(html);
  printWindow.document.close();
  setTimeout(() => printWindow.print(), 500);
}

export function createSampleRDOs(): RDO[] {
  const now = new Date().toISOString();
  const today = new Date().toISOString().split("T")[0];
  const yesterday = new Date(Date.now() - 86400000).toISOString().split("T")[0];
  const twoDaysAgo = new Date(Date.now() - 172800000).toISOString().split("T")[0];

  return [
    {
      id: generateId(), projectId: "proj-01", date: twoDaysAgo, projectName: "Rede Coletora - Setor Norte",
      obraName: "Obra 2026-001", responsavel: "Eng. Silva", status: "aprovado",
      climaManha: "bom", climaTarde: "bom", climaNoite: "bom", temperatura: 28,
      encarregado: 1, oficial: 3, ajudante: 6, operador: 2,
      equipamentos: [{ nome: "Retroescavadeira", quantidade: 1, horas: 8 }, { nome: "Compactador", quantidade: 2, horas: 6 }],
      services: [
        { id: generateId(), serviceName: "Escavação de vala", quantity: 85, unit: "m3" },
        { id: generateId(), serviceName: "Assentamento de tubulação PVC", quantity: 120, unit: "m" },
        { id: generateId(), serviceName: "Reaterro compactado", quantity: 60, unit: "m3" },
      ],
      segments: [
        { id: generateId(), segmentName: "PV-01→PV-02", system: "esgoto", plannedTotal: 150, executedBefore: 0, executedToday: 120 },
        { id: generateId(), segmentName: "PV-02→PV-03", system: "esgoto", plannedTotal: 200, executedBefore: 0, executedToday: 80 },
      ],
      notes: "Execução normal. Solo argiloso no trecho PV-02→PV-03.",
      createdAt: now, updatedAt: now,
    },
    {
      id: generateId(), projectId: "proj-01", date: yesterday, projectName: "Rede Coletora - Setor Norte",
      obraName: "Obra 2026-001", responsavel: "Eng. Silva", status: "enviado",
      climaManha: "nublado", climaTarde: "chuva", climaNoite: "bom", temperatura: 22,
      encarregado: 1, oficial: 2, ajudante: 4, operador: 1,
      equipamentos: [{ nome: "Retroescavadeira", quantidade: 1, horas: 4 }],
      services: [
        { id: generateId(), serviceName: "Assentamento de tubulação PVC", quantity: 60, unit: "m" },
        { id: generateId(), serviceName: "Execução de poço de visita", quantity: 1, unit: "un" },
      ],
      segments: [
        { id: generateId(), segmentName: "PV-02→PV-03", system: "esgoto", plannedTotal: 200, executedBefore: 80, executedToday: 60 },
        { id: generateId(), segmentName: "PV-03→PV-04", system: "agua", plannedTotal: 180, executedBefore: 0, executedToday: 45 },
      ],
      notes: "Chuva no período da tarde. Paralisação de 2h.",
      occurrences: "Interferência com rede de gás na Rua B. Aguardando COMGÁS.",
      createdAt: now, updatedAt: now,
    },
    {
      id: generateId(), projectId: "proj-01", date: today, projectName: "Rede Coletora - Setor Norte",
      obraName: "Obra 2026-001", responsavel: "Eng. Silva", status: "rascunho",
      climaManha: "bom", climaTarde: "bom", climaNoite: "bom", temperatura: 30,
      encarregado: 1, oficial: 3, ajudante: 5, operador: 2,
      equipamentos: [{ nome: "Retroescavadeira", quantidade: 1, horas: 8 }, { nome: "Caminhão Basculante", quantidade: 1, horas: 6 }],
      services: [
        { id: generateId(), serviceName: "Escavação de vala", quantity: 95, unit: "m3" },
        { id: generateId(), serviceName: "Assentamento de tubulação PVC", quantity: 100, unit: "m" },
        { id: generateId(), serviceName: "Recomposição de pavimento", quantity: 45, unit: "m2" },
      ],
      segments: [
        { id: generateId(), segmentName: "PV-03→PV-04", system: "agua", plannedTotal: 180, executedBefore: 45, executedToday: 90 },
        { id: generateId(), segmentName: "PV-04→PV-05", system: "drenagem", plannedTotal: 160, executedBefore: 0, executedToday: 50 },
      ],
      notes: "Boa produtividade. Iniciado trecho de drenagem.",
      createdAt: now, updatedAt: now,
    },
  ];
}
