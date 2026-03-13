import { useState, useCallback, useRef, useEffect } from "react";
import { SidebarLayout } from "@/components/layouts/SidebarLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import {
  FileText, Upload, Download, Printer, Play, Plus, Trash2,
  ChevronDown, ChevronUp, AlertTriangle, CheckCircle, XCircle,
  Layers, BarChart3, Waves, Eye, Copy, RefreshCw, Zap,
} from "lucide-react";
import {
  calcularOSE, gerarPerfilSVG, gerarDemoOS, trechoToPVs, oseToExcelRows,
  getDIE, DIE_TABLE, type NotaServico, type PVDado, type EstacaoOSE, type OSEConfig,
} from "@/lib/notaServico";
import { parseDXFData } from "@/lib/dxfParser";
import { useProjectStore } from "@/store/useProjectStore";
import { useProcessingLog } from "@/hooks/useProcessingLog";
import type { TrechoRede } from "@/lib/engineeringTypes";

// ── Types ────────────────────────────────────────────────────────────────────

interface PVFormData extends PVDado {
  id: string;
}

const MATERIALS = ['PVC', 'PEAD', 'Concreto', 'Cerâmica', 'Ferro Fundido'];
const DNS = [75, 100, 150, 200, 250, 300, 400, 500, 600, 800, 1000];

// ── Helpers ──────────────────────────────────────────────────────────────────

function fmt3(v: number) { return v.toFixed(3); }
function fmt2(v: number) { return v.toFixed(2); }
function fmtM(v: number) { return v.toFixed(0) + 'm'; }

function statusBadge(s: EstacaoOSE['status']) {
  if (s === 'ok') return <Badge className="bg-green-900/40 text-green-400 border-green-800 text-[9px] font-mono uppercase">OK</Badge>;
  if (s === 'alerta') return <Badge className="bg-yellow-900/40 text-yellow-400 border-yellow-800 text-[9px] font-mono uppercase">⚠ ALT</Badge>;
  return <Badge className="bg-red-900/40 text-red-400 border-red-800 text-[9px] font-mono uppercase">✕ ERR</Badge>;
}

function exportCSV(ns: NotaServico) {
  const rows = oseToExcelRows(ns);
  const csv = rows.map(r => Object.values(r).join(';')).join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `OS_${ns.numOS}_${ns.pvMontante}-${ns.pvJusante}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printNS(ns: NotaServico, perfilSVG: string) {
  const win = window.open('', '_blank', 'width=1200,height=900');
  if (!win) { toast.error('Popup bloqueado'); return; }
  win.document.write(buildPrintHTML(ns, perfilSVG));
  win.document.close();
  setTimeout(() => win.print(), 600);
}

function buildPrintHTML(ns: NotaServico, perfilSVG: string): string {
  const rows = ns.estacoes.map(e => `
    <tr class="${e.isPV ? 'pv-row' : ''} ${e.status !== 'ok' ? 'alert-row' : ''}">
      <td class="bold">${e.nome}</td>
      <td>${e.distParcial > 0 ? fmt2(e.distParcial) : '—'}</td>
      <td>${fmt3(e.CT)}</td>
      <td>${e.I_permil > 0 ? fmt2(e.I_permil) : '—'}</td>
      <td class="bold blue">${fmt3(e.GI)}</td>
      <td>${fmt3(e.G)}</td>
      <td>${e.DIE.toFixed(3)}</td>
      <td>${fmt3(e.GS)}</td>
      <td>${fmt3(e.CR)}</td>
      <td class="bold red">${fmt2(e.PGI)}</td>
      <td class="${e.HR < 0.9 ? 'warn' : ''}">${fmt2(e.HR)}</td>
      <td>${fmt2(e.AR)}</td>
      <td>${e.vol0_1 > 0 ? fmt3(e.vol0_1) : ''}</td>
      <td>${e.vol1_2 > 0 ? fmt3(e.vol1_2) : ''}</td>
      <td>${e.vol2_3 > 0 ? fmt3(e.vol2_3) : ''}</td>
      <td>${e.vol3_4 > 0 ? fmt3(e.vol3_4) : ''}</td>
      <td>${e.vol4plus > 0 ? fmt3(e.vol4plus) : ''}</td>
      <td class="bold">${e.volTotal > 0 ? fmt3(e.volTotal) : ''}</td>
      <td>${e.velocidade > 0 ? fmt2(e.velocidade) : '—'}</td>
      <td>${e.tensaoTrativa > 0 ? fmt2(e.tensaoTrativa) : '—'}</td>
    </tr>`).join('');

  return `<!DOCTYPE html><html lang="pt-BR"><head>
    <meta charset="UTF-8"/>
    <title>OS ${ns.numOS} — ${ns.pvMontante} → ${ns.pvJusante}</title>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      body { font-family: 'Courier New', monospace; font-size: 9pt; color: #111; background: #fff; }
      .header { border-bottom: 2px solid #000; padding: 6px 0; margin-bottom: 8px; }
      .header h1 { font-size: 11pt; font-weight: bold; text-transform: uppercase; letter-spacing: .05em; }
      .header-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 4px; margin-top: 4px; }
      .hf { display: flex; gap: 4px; font-size: 8pt; }
      .hf-l { color: #555; min-width: 80px; }
      .hf-v { font-weight: bold; }
      table { width: 100%; border-collapse: collapse; font-size: 7.5pt; margin-bottom: 8px; }
      th { background: #111; color: #fff; padding: 3px 4px; text-align: center; font-size: 7pt; border: 0.5pt solid #333; }
      td { padding: 2.5px 4px; border: 0.5pt solid #ccc; text-align: right; }
      td:first-child { text-align: left; }
      tr:nth-child(even) td { background: #f9f9f9; }
      .pv-row td { background: #eef3ff !important; font-weight: bold; }
      .alert-row td { background: #fff9e6 !important; }
      .bold { font-weight: bold; }
      .blue { color: #1e40af; }
      .red { color: #991b1b; }
      .warn { color: #92400e; }
      .totals td { background: #f0f0f0 !important; font-weight: bold; border-top: 1.5pt solid #000; }
      .perfil { page-break-before: always; }
      .summary-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 8px; }
      .sum-box { border: 1pt solid #ccc; padding: 4px; }
      .sum-val { font-size: 13pt; font-weight: bold; }
      .sum-lbl { font-size: 7pt; color: #555; text-transform: uppercase; letter-spacing: .04em; }
      @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
    </style></head><body>
    <div class="header">
      <h1>Nota de Serviço de Esgoto — ${ns.titulo}</h1>
      <div class="header-grid">
        <div>
          <div class="hf"><span class="hf-l">N.O.S.:</span><span class="hf-v">${ns.numOS}</span></div>
          <div class="hf"><span class="hf-l">Logradouro:</span><span class="hf-v">${ns.rua}</span></div>
          <div class="hf"><span class="hf-l">Trecho:</span><span class="hf-v">${ns.pvMontante} → ${ns.pvJusante}</span></div>
        </div>
        <div>
          <div class="hf"><span class="hf-l">DN:</span><span class="hf-v">${ns.dn}mm ${ns.material}</span></div>
          <div class="hf"><span class="hf-l">Extensão:</span><span class="hf-v">${ns.extensao}m</span></div>
          <div class="hf"><span class="hf-l">Estações:</span><span class="hf-v">${ns.estacoes.length}</span></div>
        </div>
        <div>
          <div class="hf"><span class="hf-l">Data:</span><span class="hf-v">${ns.dataGeracao}</span></div>
          <div class="hf"><span class="hf-l">Norma:</span><span class="hf-v">ABNT NBR 9649 / SANEPAR</span></div>
        </div>
      </div>
    </div>

    <div class="summary-grid">
      <div class="sum-box"><div class="sum-val">${ns.extensao}m</div><div class="sum-lbl">Extensão Total</div></div>
      <div class="sum-box"><div class="sum-val">${ns.resumoVolumes.total.toFixed(2)} m³</div><div class="sum-lbl">Volume Total Escavação</div></div>
      <div class="sum-box"><div class="sum-val" style="color:${ns.resumoHidraulico.hrMinimo < 0.9 ? 'red' : '#111'}">${ns.resumoHidraulico.hrMinimo.toFixed(2)}m</div><div class="sum-lbl">HR mínimo (min 0.90m)</div></div>
      <div class="sum-box"><div class="sum-val">${ns.resumoHidraulico.profMaxima.toFixed(2)}m</div><div class="sum-lbl">Profundidade Máxima</div></div>
    </div>

    <table>
      <thead><tr>
        <th>Poço</th><th>B(m)</th><th>CT</th><th>I(‰)</th><th>GI</th><th>G</th>
        <th>DIE</th><th>GS</th><th>CR</th><th>PGI</th><th>HR</th><th>AR</th>
        <th>V0-1</th><th>V1-2</th><th>V2-3</th><th>V3-4</th><th>V>4</th><th>VTot</th>
        <th>V(m/s)</th><th>σ(Pa)</th>
      </tr></thead>
      <tbody>${rows}</tbody>
      <tr class="totals">
        <td colspan="12" style="text-align:right">TOTAIS:</td>
        <td>${ns.resumoVolumes.vol0_1.toFixed(3)}</td>
        <td>${ns.resumoVolumes.vol1_2.toFixed(3)}</td>
        <td>${ns.resumoVolumes.vol2_3.toFixed(3)}</td>
        <td>${ns.resumoVolumes.vol3_4.toFixed(3)}</td>
        <td>${ns.resumoVolumes.vol4plus.toFixed(3)}</td>
        <td>${ns.resumoVolumes.total.toFixed(3)}</td>
        <td></td><td></td>
      </tr>
    </table>

    <div class="perfil">
      <div class="header"><h1>Perfil Longitudinal</h1></div>
      <div style="margin-top:8px">${perfilSVG}</div>
    </div>
  </body></html>`;
}

// ── PV Form Component ─────────────────────────────────────────────────────────

interface PVFormProps {
  pv: PVFormData;
  label: string;
  onChange: (pv: PVFormData) => void;
}

function PVForm({ pv, label, onChange }: PVFormProps) {
  const upd = (k: keyof PVDado, v: string | number) => onChange({ ...pv, [k]: v });
  return (
    <Card className="border-border">
      <CardHeader className="py-2 px-3 border-b border-border">
        <CardTitle className="text-xs font-mono uppercase tracking-wider text-muted-foreground">{label}</CardTitle>
      </CardHeader>
      <CardContent className="p-3 grid grid-cols-2 gap-2">
        <div><Label className="text-[10px] font-mono uppercase text-muted-foreground">Nome / ID</Label>
          <Input value={pv.nome} onChange={e => upd('nome', e.target.value)} className="h-7 text-xs font-mono"/></div>
        <div><Label className="text-[10px] font-mono uppercase text-muted-foreground">Tipo</Label>
          <Select value={pv.tipo} onValueChange={v => upd('tipo', v)}>
            <SelectTrigger className="h-7 text-xs font-mono"><SelectValue/></SelectTrigger>
            <SelectContent>{['PV','PI','PE','TL','CX'].map(t => <SelectItem key={t} value={t} className="text-xs font-mono">{t}</SelectItem>)}</SelectContent>
          </Select></div>
        <div><Label className="text-[10px] font-mono uppercase text-muted-foreground">CT — Cota Terreno (m)</Label>
          <Input type="number" step="0.001" value={pv.cotaTerreno} onChange={e => upd('cotaTerreno', parseFloat(e.target.value)||0)} className="h-7 text-xs font-mono"/></div>
        <div><Label className="text-[10px] font-mono uppercase text-muted-foreground">GI — Cota Fundo (m)</Label>
          <Input type="number" step="0.001" value={pv.cotaFundo} onChange={e => upd('cotaFundo', parseFloat(e.target.value)||0)} className="h-7 text-xs font-mono"/></div>
        <div><Label className="text-[10px] font-mono uppercase text-muted-foreground">DN (mm)</Label>
          <Select value={String(pv.dn)} onValueChange={v => upd('dn', parseInt(v))}>
            <SelectTrigger className="h-7 text-xs font-mono"><SelectValue/></SelectTrigger>
            <SelectContent>{DNS.map(d => <SelectItem key={d} value={String(d)} className="text-xs font-mono">DN {d}mm</SelectItem>)}</SelectContent>
          </Select></div>
        <div><Label className="text-[10px] font-mono uppercase text-muted-foreground">Material</Label>
          <Select value={pv.material} onValueChange={v => upd('material', v)}>
            <SelectTrigger className="h-7 text-xs font-mono"><SelectValue/></SelectTrigger>
            <SelectContent>{MATERIALS.map(m => <SelectItem key={m} value={m} className="text-xs font-mono">{m}</SelectItem>)}</SelectContent>
          </Select></div>
        <div className="col-span-2"><Label className="text-[10px] font-mono uppercase text-muted-foreground">Logradouro</Label>
          <Input value={pv.nomeRua||''} onChange={e => upd('nomeRua', e.target.value)} className="h-7 text-xs font-mono" placeholder="Nome da rua"/></div>
        <div className="col-span-2 text-[10px] font-mono text-muted-foreground pt-1">
          DIE = <span className="text-blue-400 font-bold">{getDIE(pv.dn, pv.material).toFixed(3)}m</span>
          <span className="mx-2 text-border">|</span>
          Prof. = <span className={`font-bold ${pv.cotaTerreno - pv.cotaFundo < 0.9 ? 'text-red-400' : 'text-green-400'}`}>
            {(pv.cotaTerreno - pv.cotaFundo).toFixed(3)}m
          </span>
          <span className="mx-2 text-border">|</span>
          HR≈ <span className={`font-bold ${(pv.cotaTerreno - pv.cotaFundo - getDIE(pv.dn, pv.material)) < 0.9 ? 'text-yellow-400' : 'text-green-400'}`}>
            {(pv.cotaTerreno - pv.cotaFundo - getDIE(pv.dn, pv.material)).toFixed(3)}m
          </span>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function NotaServicoPage() {
  const { trechosCalculados, dadosBrutos } = useProjectStore();
  const { addLog } = useProcessingLog();

  const [pvMont, setPvMont] = useState<PVFormData>({
    id: 'mont', nome: 'PV-01', cotaTerreno: 756.840, cotaFundo: 754.890,
    dn: 200, material: 'PVC', tipo: 'PV', nomeRua: 'Rua das Acácias',
  });
  const [pvJus, setPvJus] = useState<PVFormData>({
    id: 'jus', nome: 'PV-02', cotaTerreno: 755.920, cotaFundo: 753.560,
    dn: 200, material: 'PVC', tipo: 'PV', nomeRua: 'Rua das Acácias',
  });
  const [numOS, setNumOS] = useState('NS-001');
  const [extensao, setExtensao] = useState(52.3);
  const [espacamento, setEspacamento] = useState(20);
  const [arPadrao, setArPadrao] = useState(0);
  const [popContrib, setPopContrib] = useState(120);
  const [k1, setK1] = useState(1.2);
  const [k2, setK2] = useState(1.5);
  const [coefRet, setCoefRet] = useState(0.8);
  const [taxaPC, setTaxaPC] = useState(200);

  const [ns, setNS] = useState<NotaServico | null>(null);
  const [perfilSVG, setPerfilSVG] = useState('');
  const [activeTab, setActiveTab] = useState('entrada');
  const [loading, setLoading] = useState(false);
  const [selectedTrecho, setSelectedTrecho] = useState<string>('');
  const [showFullTable, setShowFullTable] = useState(false);
  const [highlightAlerts, setHighlightAlerts] = useState(true);
  const [lightProfile, setLightProfile] = useState(false);
  const [showIntermediate, setShowIntermediate] = useState(true);
  const perfilRef = useRef<HTMLDivElement>(null);

  // Load from project store
  const allTrechos: TrechoRede[] = [...(trechosCalculados || []), ...(dadosBrutos || [])];
  const trechoOptions = allTrechos.filter(t => t.cotaTerrenoMontante > 0 || t.cotaFundoMontante > 0);

  function loadFromTrecho(id: string) {
    const t = allTrechos.find(t => `${t.montante}→${t.jusante}` === id);
    if (!t) return;
    const { mont, jus } = trechoToPVs(t);
    const dnMm = t.dn > 2 ? t.dn : t.dn * 1000;
    setPvMont({ id: 'mont', ...mont, dn: dnMm });
    setPvJus({ id: 'jus', ...jus, dn: dnMm });
    setExtensao(t.extensao);
    toast.success(`Trecho ${t.montante}→${t.jusante} carregado`);
  }

  function loadFromDXFFile(file: File) {
    setLoading(true);
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const text = e.target?.result as string;
        const trechos = parseDXFData(text, (level, mod, msg) => addLog(level as any, mod, msg));
        if (trechos.length > 0) {
          const first = trechos[0];
          const { mont, jus } = trechoToPVs(first);
          const dnMm = first.dn > 2 ? first.dn : first.dn * 1000;
          setPvMont({ id: 'mont', ...mont, dn: dnMm });
          setPvJus({ id: 'jus', ...jus, dn: dnMm });
          setExtensao(first.extensao);
          toast.success(`DXF lido: ${trechos.length} trechos. Primeiro carregado.`);
        } else {
          toast.warning('DXF sem dados de cotas. Preencha manualmente.');
        }
      } catch (err) {
        toast.error(`Erro ao ler DXF: ${err}`);
      }
      setLoading(false);
    };
    reader.readAsText(file);
  }

  function calcular() {
    setLoading(true);
    try {
      const pvMontFull: any = { ...pvMont, extensao };
      const cfg: Partial<OSEConfig> = {
        espacamento, arPadrao, popContribuinte: popContrib,
        k1, k2, coefRetorno: coefRet, taxaPerCapita: taxaPC,
      };
      const result = calcularOSE(pvMontFull, pvJus, numOS, cfg);
      const svg = gerarPerfilSVG(result, { lightMode: lightProfile, showIntermediate, width: 1100 });
      setNS(result);
      setPerfilSVG(svg);
      setActiveTab('ose');
      addLog('SUCCESS', 'Nota de Serviço', `OS ${numOS}: ${result.estacoes.length} estações | ${result.resumoVolumes.total.toFixed(2)} m³ | Prof.max ${result.resumoHidraulico.profMaxima.toFixed(2)}m`);
      toast.success(`OS ${numOS} gerada: ${result.estacoes.length} estações`);
    } catch (err) {
      toast.error(`Erro no cálculo: ${err}`);
    }
    setLoading(false);
  }

  function loadDemo() {
    const { pvMont: m, pvJus: j } = gerarDemoOS();
    setPvMont({ id: 'mont', ...m });
    setPvJus({ id: 'jus', ...j });
    setExtensao((m as any).extensao || 52.3);
    setNumOS('NS-DEMO-001');
    toast.info('Dados de demonstração carregados');
  }

  // Regenerate profile on theme toggle
  useEffect(() => {
    if (ns) {
      setPerfilSVG(gerarPerfilSVG(ns, { lightMode: lightProfile, showIntermediate, width: 1100 }));
    }
  }, [lightProfile, showIntermediate]);

  // ── Stats cards ──────────────────────────────────────────────────────────

  const statCards = ns ? [
    { label: 'Extensão', value: `${ns.extensao}m`, color: 'text-blue-400' },
    { label: 'Estações', value: ns.estacoes.length, color: 'text-purple-400' },
    { label: 'Vol.Escavação', value: `${ns.resumoVolumes.total.toFixed(2)} m³`, color: 'text-orange-400' },
    { label: 'Prof.Máxima', value: `${ns.resumoHidraulico.profMaxima.toFixed(2)}m`, color: 'text-yellow-400' },
    { label: 'HR Mínimo', value: `${ns.resumoHidraulico.hrMinimo.toFixed(2)}m`, color: ns.resumoHidraulico.atendeHR ? 'text-green-400' : 'text-red-400' },
    { label: 'Decl.Média', value: `${ns.resumoHidraulico.declivMediaPP.toFixed(2)}‰`, color: 'text-cyan-400' },
    { label: 'Vel.Máx', value: `${ns.resumoHidraulico.velMax.toFixed(3)} m/s`, color: 'text-green-400' },
    { label: 'σ Min', value: `${ns.resumoHidraulico.tensaoTrativaMin.toFixed(2)} Pa`, color: ns.resumoHidraulico.atendeTensao ? 'text-green-400' : 'text-red-400' },
  ] : [];

  const alertCount = ns ? ns.estacoes.reduce((s, e) => s + e.alertas.length, 0) : 0;

  return (
    <SidebarLayout title="Nota de Serviço de Esgoto">
      <div className="space-y-4 max-w-[1400px]">

        {/* HEADER */}
        <div className="sabesp-gradient p-5 flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <FileText className="w-5 h-5 text-white" />
              <h2 className="font-mono font-bold text-base text-white uppercase tracking-wide">
                Nota de Serviço de Esgoto
              </h2>
            </div>
            <p className="font-mono text-[11px] text-white/75 max-w-lg">
              Geração automática de OS por trecho PV→PV com perfil longitudinal, tabela SANEPAR completa
              e cálculos de volumes por faixa de profundidade. Formato OSE-SANEPAR_xlsx compatível.
            </p>
          </div>
          <div className="flex gap-2 flex-shrink-0">
            <Button size="sm" variant="outline"
              className="border-white/30 text-white hover:bg-white/10 font-mono text-[10px] uppercase gap-1"
              onClick={loadDemo}>
              <Zap className="w-3.5 h-3.5"/> Demo
            </Button>
            {ns && (
              <>
                <Button size="sm" variant="outline"
                  className="border-white/30 text-white hover:bg-white/10 font-mono text-[10px] uppercase gap-1"
                  onClick={() => exportCSV(ns)}>
                  <Download className="w-3.5 h-3.5"/> CSV/Excel
                </Button>
                <Button size="sm" variant="outline"
                  className="border-white/30 text-white hover:bg-white/10 font-mono text-[10px] uppercase gap-1"
                  onClick={() => printNS(ns, perfilSVG)}>
                  <Printer className="w-3.5 h-3.5"/> Imprimir PDF
                </Button>
              </>
            )}
          </div>
        </div>

        {/* STAT CARDS */}
        {ns && (
          <div className="grid grid-cols-4 lg:grid-cols-8 gap-2">
            {statCards.map(s => (
              <Card key={s.label} className="border-border bg-card">
                <CardContent className="p-2 text-center">
                  <div className={`font-mono text-base font-bold ${s.color}`}>{s.value}</div>
                  <div className="font-mono text-[9px] text-muted-foreground uppercase tracking-wider mt-0.5">{s.label}</div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* NORM COMPLIANCE */}
        {ns && (
          <div className="flex gap-2 flex-wrap">
            {[
              { ok: ns.resumoHidraulico.atendeHR, label: 'HR ≥ 0.90m', norm: 'NBR 9649' },
              { ok: ns.resumoHidraulico.atendeTensao, label: 'σ ≥ 1.0 Pa', norm: 'NBR 9649' },
              { ok: ns.resumoHidraulico.atendeVelMin, label: 'V ≥ 0.6 m/s', norm: 'NBR 9649' },
              { ok: ns.resumoHidraulico.velMax <= 5, label: 'V ≤ 5.0 m/s', norm: 'NBR 9649' },
              { ok: ns.resumoHidraulico.declivMediaPP >= 0.5, label: 'I ≥ 0.5‰', norm: 'NBR 9649' },
              { ok: alertCount === 0, label: `${alertCount} alertas`, norm: 'Geral' },
            ].map(c => (
              <div key={c.label} className={`flex items-center gap-1.5 font-mono text-[10px] px-2 py-1 border ${c.ok ? 'border-green-800 bg-green-950/30 text-green-400' : 'border-red-800 bg-red-950/30 text-red-400'}`}>
                {c.ok ? <CheckCircle className="w-3 h-3"/> : <XCircle className="w-3 h-3"/>}
                {c.label} <span className="opacity-50">·{c.norm}</span>
              </div>
            ))}
          </div>
        )}

        {/* TABS */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="font-mono text-xs bg-card border border-border">
            <TabsTrigger value="entrada">Entrada de Dados</TabsTrigger>
            <TabsTrigger value="ose" disabled={!ns}>Tabela OSE</TabsTrigger>
            <TabsTrigger value="perfil" disabled={!ns}>Perfil Longitudinal</TabsTrigger>
            <TabsTrigger value="volumes" disabled={!ns}>Volumes</TabsTrigger>
            <TabsTrigger value="hidraulica" disabled={!ns}>Hidráulica</TabsTrigger>
          </TabsList>

          {/* ── ENTRADA ── */}
          <TabsContent value="entrada" className="space-y-4">
            {/* DXF / Trecho loader */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card className="border-border">
                <CardHeader className="py-2 px-3 border-b border-border">
                  <CardTitle className="text-xs font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5"/> Carregar DXF
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3 space-y-2">
                  <div className="border border-dashed border-border p-3 text-center cursor-pointer hover:border-accent transition-colors"
                    onClick={() => document.getElementById('dxf-input')?.click()}>
                    <Upload className="w-6 h-6 mx-auto mb-1 text-muted-foreground opacity-50"/>
                    <p className="font-mono text-[10px] text-muted-foreground">
                      Arraste ou clique para carregar DXF (ProSaneamento/Civil 3D)
                    </p>
                    <input id="dxf-input" type="file" accept=".dxf" className="hidden"
                      onChange={e => e.target.files?.[0] && loadFromDXFFile(e.target.files[0])}/>
                  </div>
                  <p className="font-mono text-[9px] text-muted-foreground/60">
                    Lê XDATA ProSaneamento: PH_DATIDN, PH_DATTUB, PH_DATCNX, PS_DATRUA
                  </p>
                </CardContent>
              </Card>

              <Card className="border-border">
                <CardHeader className="py-2 px-3 border-b border-border">
                  <CardTitle className="text-xs font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5"/> Carregar do Projeto
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3 space-y-2">
                  {trechoOptions.length > 0 ? (
                    <>
                      <Select value={selectedTrecho} onValueChange={v => { setSelectedTrecho(v); loadFromTrecho(v); }}>
                        <SelectTrigger className="h-7 text-xs font-mono">
                          <SelectValue placeholder="Selecionar trecho..."/>
                        </SelectTrigger>
                        <SelectContent>
                          {trechoOptions.map(t => (
                            <SelectItem key={`${t.montante}→${t.jusante}`} value={`${t.montante}→${t.jusante}`} className="text-xs font-mono">
                              {t.montante} → {t.jusante} — {t.extensao}m DN{Math.round(t.dn > 2 ? t.dn : t.dn * 1000)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="font-mono text-[9px] text-muted-foreground/60">
                        {trechoOptions.length} trechos com cotas disponíveis
                      </p>
                    </>
                  ) : (
                    <div className="font-mono text-[10px] text-muted-foreground/60 p-3 text-center border border-border">
                      Nenhum trecho com cotas no projeto.<br/>
                      Importe um DXF ou carregue dados na aba HydroNetwork.
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* PV Forms */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <PVForm pv={pvMont} label="PV Montante (Início do Trecho)" onChange={setPvMont}/>
              <PVForm pv={pvJus} label="PV Jusante (Fim do Trecho)" onChange={setPvJus}/>
            </div>

            {/* Configuration */}
            <Card className="border-border">
              <CardHeader className="py-2 px-3 border-b border-border">
                <CardTitle className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
                  Configuração do Cálculo
                </CardTitle>
              </CardHeader>
              <CardContent className="p-3">
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                  <div><Label className="text-[10px] font-mono uppercase text-muted-foreground">N.O.S.</Label>
                    <Input value={numOS} onChange={e => setNumOS(e.target.value)} className="h-7 text-xs font-mono"/></div>
                  <div><Label className="text-[10px] font-mono uppercase text-muted-foreground">Extensão (m)</Label>
                    <Input type="number" step="0.1" value={extensao} onChange={e => setExtensao(parseFloat(e.target.value)||0)} className="h-7 text-xs font-mono"/></div>
                  <div><Label className="text-[10px] font-mono uppercase text-muted-foreground">Espaçamento Estacas (m)</Label>
                    <Select value={String(espacamento)} onValueChange={v => setEspacamento(parseInt(v))}>
                      <SelectTrigger className="h-7 text-xs font-mono"><SelectValue/></SelectTrigger>
                      <SelectContent>{[5,10,15,20,25,50].map(v => <SelectItem key={v} value={String(v)} className="text-xs font-mono">a {v}m</SelectItem>)}</SelectContent>
                    </Select></div>
                  <div><Label className="text-[10px] font-mono uppercase text-muted-foreground">AR Padrão (m)</Label>
                    <Input type="number" step="0.01" value={arPadrao} onChange={e => setArPadrao(parseFloat(e.target.value)||0)} className="h-7 text-xs font-mono"/></div>
                  <div><Label className="text-[10px] font-mono uppercase text-muted-foreground">Pop. Contribuinte</Label>
                    <Input type="number" value={popContrib} onChange={e => setPopContrib(parseInt(e.target.value)||0)} className="h-7 text-xs font-mono"/></div>
                  <div><Label className="text-[10px] font-mono uppercase text-muted-foreground">Taxa per capita (L/h.d)</Label>
                    <Input type="number" value={taxaPC} onChange={e => setTaxaPC(parseInt(e.target.value)||200)} className="h-7 text-xs font-mono"/></div>
                  <div><Label className="text-[10px] font-mono uppercase text-muted-foreground">K1 diário</Label>
                    <Input type="number" step="0.1" value={k1} onChange={e => setK1(parseFloat(e.target.value)||1.2)} className="h-7 text-xs font-mono"/></div>
                  <div><Label className="text-[10px] font-mono uppercase text-muted-foreground">K2 horário</Label>
                    <Input type="number" step="0.1" value={k2} onChange={e => setK2(parseFloat(e.target.value)||1.5)} className="h-7 text-xs font-mono"/></div>
                  <div><Label className="text-[10px] font-mono uppercase text-muted-foreground">Coef. Retorno (C)</Label>
                    <Input type="number" step="0.05" value={coefRet} onChange={e => setCoefRet(parseFloat(e.target.value)||0.8)} className="h-7 text-xs font-mono"/></div>
                </div>

                {/* Preview */}
                <div className="mt-3 p-2 bg-muted/10 border border-border font-mono text-[10px] grid grid-cols-2 md:grid-cols-4 gap-2">
                  <div>Declividade: <span className="text-blue-400 font-bold">
                    {extensao > 0 ? (((pvMont.cotaFundo - pvJus.cotaFundo) / extensao) * 1000).toFixed(3) : '—'}‰
                  </span></div>
                  <div>DIE: <span className="text-blue-400 font-bold">{getDIE(pvMont.dn, pvMont.material).toFixed(3)}m</span></div>
                  <div>Largura vala: <span className="text-blue-400 font-bold">
                    {Math.max(0.7, getDIE(pvMont.dn, pvMont.material) + 0.08).toFixed(3)}m
                  </span></div>
                  <div>Estações: <span className="text-blue-400 font-bold">
                    {espacamento > 0 ? Math.floor(extensao / espacamento) + 2 : 2}
                  </span></div>
                  <div>Vazão proj: <span className="text-blue-400 font-bold">
                    {Math.max(1.5, (popContrib * taxaPC * coefRet * k1 * k2) / 86400).toFixed(3)} L/s
                  </span></div>
                  <div>HR montante: <span className={`font-bold ${(pvMont.cotaTerreno - pvMont.cotaFundo - getDIE(pvMont.dn, pvMont.material)) < 0.9 ? 'text-red-400' : 'text-green-400'}`}>
                    {(pvMont.cotaTerreno - pvMont.cotaFundo - getDIE(pvMont.dn, pvMont.material)).toFixed(3)}m
                  </span></div>
                  <div>HR jusante: <span className={`font-bold ${(pvJus.cotaTerreno - pvJus.cotaFundo - getDIE(pvJus.dn, pvJus.material)) < 0.9 ? 'text-red-400' : 'text-green-400'}`}>
                    {(pvJus.cotaTerreno - pvJus.cotaFundo - getDIE(pvJus.dn, pvJus.material)).toFixed(3)}m
                  </span></div>
                </div>

                <div className="mt-3 flex gap-2">
                  <Button onClick={calcular} disabled={loading}
                    className="bg-accent hover:bg-accent/90 font-mono text-xs uppercase gap-2 flex-1">
                    <Play className="w-4 h-4"/>
                    {loading ? 'Calculando...' : `▶ Gerar Nota de Serviço OS ${numOS}`}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ── TABELA OSE ── */}
          <TabsContent value="ose">
            {ns && (
              <div className="space-y-3">
                {/* OS Header */}
                <Card className="border-border">
                  <CardContent className="p-3">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 font-mono text-[10px]">
                      <div><span className="text-muted-foreground">N.O.S.:</span> <span className="font-bold text-foreground">{ns.numOS}</span></div>
                      <div><span className="text-muted-foreground">Trecho:</span> <span className="font-bold text-blue-400">{ns.pvMontante} → {ns.pvJusante}</span></div>
                      <div><span className="text-muted-foreground">Logradouro:</span> <span className="font-bold">{ns.rua}</span></div>
                      <div><span className="text-muted-foreground">DN / Material:</span> <span className="font-bold">{ns.dn}mm {ns.material}</span></div>
                      <div><span className="text-muted-foreground">Extensão:</span> <span className="font-bold">{ns.extensao}m</span></div>
                      <div><span className="text-muted-foreground">Estações:</span> <span className="font-bold">{ns.estacoes.length}</span></div>
                      <div><span className="text-muted-foreground">Norma:</span> <span className="font-bold">ABNT NBR 9649 / SANEPAR OSE</span></div>
                      <div><span className="text-muted-foreground">Data:</span> <span className="font-bold">{ns.dataGeracao}</span></div>
                    </div>
                  </CardContent>
                </Card>

                {/* Controls */}
                <div className="flex gap-2 items-center flex-wrap">
                  <Button size="sm" variant="outline" onClick={() => setHighlightAlerts(!highlightAlerts)}
                    className="font-mono text-[10px] uppercase gap-1">
                    <Eye className="w-3 h-3"/> {highlightAlerts ? 'Ocultar' : 'Mostrar'} Alertas
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setShowFullTable(!showFullTable)}
                    className="font-mono text-[10px] uppercase gap-1">
                    {showFullTable ? <ChevronUp className="w-3 h-3"/> : <ChevronDown className="w-3 h-3"/>}
                    {showFullTable ? 'Compactar' : 'Expandir'} Tabela
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => exportCSV(ns)}
                    className="font-mono text-[10px] uppercase gap-1">
                    <Download className="w-3 h-3"/> Exportar CSV
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => printNS(ns, perfilSVG)}
                    className="font-mono text-[10px] uppercase gap-1">
                    <Printer className="w-3 h-3"/> Imprimir
                  </Button>
                  {alertCount > 0 && (
                    <div className="flex items-center gap-1 font-mono text-[10px] text-yellow-400">
                      <AlertTriangle className="w-3.5 h-3.5"/> {alertCount} alerta{alertCount > 1 ? 's' : ''}
                    </div>
                  )}
                </div>

                {/* Main OSE Table */}
                <Card className="border-border">
                  <div className="overflow-x-auto">
                    <table className="w-full font-mono text-[10px] border-collapse">
                      <thead>
                        <tr className="bg-card border-b border-border">
                          <th className="p-1.5 text-left text-muted-foreground border-r border-border min-w-[70px] sticky left-0 bg-card">Poço</th>
                          <th className="p-1.5 text-right text-muted-foreground border-r border-border min-w-[48px]" title="Distância Parcial">B(m)</th>
                          <th className="p-1.5 text-right text-muted-foreground border-r border-border min-w-[64px]" title="Cota do Terreno">CT</th>
                          <th className="p-1.5 text-right text-muted-foreground border-r border-border min-w-[52px]" title="Declividade ‰">I(‰)</th>
                          <th className="p-1.5 text-right text-blue-500 border-r border-border min-w-[64px]" title="Geratriz Inferior Interna">GI</th>
                          <th className="p-1.5 text-right text-muted-foreground border-r border-border min-w-[56px]" title="Gabarito">G</th>
                          <th className="p-1.5 text-right text-muted-foreground border-r border-border min-w-[52px]" title="Diâmetro Externo">DIE</th>
                          <th className="p-1.5 text-right text-muted-foreground border-r border-border min-w-[64px]" title="Geratriz Superior">GS</th>
                          <th className="p-1.5 text-right text-muted-foreground border-r border-border min-w-[64px]" title="Cota da Régua">CR</th>
                          <th className="p-1.5 text-right text-orange-400 border-r border-border min-w-[52px]" title="Profundidade GI">PGI</th>
                          <th className="p-1.5 text-right text-muted-foreground border-r border-border min-w-[48px]" title="Altura Recobrimento">HR</th>
                          <th className="p-1.5 text-right text-muted-foreground border-r border-border min-w-[40px]" title="Altura Régua">AR</th>
                          <th className="p-1.5 text-right text-muted-foreground border-r border-border min-w-[52px] bg-green-950/10">0-1m</th>
                          <th className="p-1.5 text-right text-muted-foreground border-r border-border min-w-[52px] bg-green-950/10">1-2m</th>
                          <th className="p-1.5 text-right text-muted-foreground border-r border-border min-w-[52px] bg-yellow-950/10">2-3m</th>
                          <th className="p-1.5 text-right text-muted-foreground border-r border-border min-w-[52px] bg-orange-950/10">3-4m</th>
                          <th className="p-1.5 text-right text-muted-foreground border-r border-border min-w-[52px] bg-red-950/10">&gt;4m</th>
                          <th className="p-1.5 text-right font-bold text-foreground border-r border-border min-w-[60px]">V.Tot</th>
                          {showFullTable && <>
                            <th className="p-1.5 text-right text-muted-foreground border-r border-border min-w-[52px]">Q(L/s)</th>
                            <th className="p-1.5 text-right text-muted-foreground border-r border-border min-w-[52px]">V(m/s)</th>
                            <th className="p-1.5 text-right text-muted-foreground border-r border-border min-w-[52px]">Y/D%</th>
                            <th className="p-1.5 text-right text-muted-foreground min-w-[52px]">σ(Pa)</th>
                          </>}
                        </tr>
                      </thead>
                      <tbody>
                        {ns.estacoes.map((e, i) => {
                          const isAlert = highlightAlerts && e.status !== 'ok';
                          return (
                            <tr key={i}
                              className={`border-b border-border/50 hover:bg-muted/5 transition-colors
                                ${e.isPV ? 'bg-blue-950/10' : ''}
                                ${isAlert ? 'bg-yellow-950/20' : ''}`}
                              title={e.alertas.length > 0 ? e.alertas.join(' | ') : undefined}>
                              <td className={`p-1.5 font-bold border-r border-border/50 sticky left-0 ${e.isPV ? 'bg-blue-950/20 text-blue-300' : 'bg-card text-foreground'}`}>
                                {e.nome}
                                {e.isPV && <span className="ml-1 text-[8px] text-blue-500 opacity-70">PV</span>}
                              </td>
                              <td className="p-1.5 text-right border-r border-border/50 text-muted-foreground">
                                {e.distParcial > 0 ? fmt2(e.distParcial) : '—'}
                              </td>
                              <td className="p-1.5 text-right border-r border-border/50">{fmt3(e.CT)}</td>
                              <td className="p-1.5 text-right border-r border-border/50 text-cyan-400">
                                {e.I_permil > 0 ? fmt2(e.I_permil) : '—'}
                              </td>
                              <td className="p-1.5 text-right border-r border-border/50 text-blue-400 font-bold">{fmt3(e.GI)}</td>
                              <td className="p-1.5 text-right border-r border-border/50">{fmt3(e.G)}</td>
                              <td className="p-1.5 text-right border-r border-border/50 text-muted-foreground">{e.DIE.toFixed(3)}</td>
                              <td className="p-1.5 text-right border-r border-border/50">{fmt3(e.GS)}</td>
                              <td className="p-1.5 text-right border-r border-border/50">{fmt3(e.CR)}</td>
                              <td className={`p-1.5 text-right border-r border-border/50 font-bold ${e.PGI > 4 ? 'text-red-400' : e.PGI > 3 ? 'text-orange-400' : 'text-yellow-400'}`}>
                                {fmt2(e.PGI)}
                              </td>
                              <td className={`p-1.5 text-right border-r border-border/50 ${e.HR < 0.9 ? 'text-red-400 font-bold' : 'text-muted-foreground'}`}>
                                {fmt2(e.HR)}
                              </td>
                              <td className="p-1.5 text-right border-r border-border/50 text-muted-foreground">{fmt2(e.AR)}</td>
                              <td className="p-1.5 text-right border-r border-border/50 bg-green-950/5 text-green-400">
                                {e.vol0_1 > 0 ? fmt3(e.vol0_1) : ''}
                              </td>
                              <td className="p-1.5 text-right border-r border-border/50 bg-green-950/5 text-green-400">
                                {e.vol1_2 > 0 ? fmt3(e.vol1_2) : ''}
                              </td>
                              <td className="p-1.5 text-right border-r border-border/50 bg-yellow-950/5 text-yellow-400">
                                {e.vol2_3 > 0 ? fmt3(e.vol2_3) : ''}
                              </td>
                              <td className="p-1.5 text-right border-r border-border/50 bg-orange-950/5 text-orange-400">
                                {e.vol3_4 > 0 ? fmt3(e.vol3_4) : ''}
                              </td>
                              <td className="p-1.5 text-right border-r border-border/50 bg-red-950/5 text-red-400">
                                {e.vol4plus > 0 ? fmt3(e.vol4plus) : ''}
                              </td>
                              <td className="p-1.5 text-right border-r border-border/50 font-bold text-foreground">
                                {e.volTotal > 0 ? fmt3(e.volTotal) : '—'}
                              </td>
                              {showFullTable && <>
                                <td className="p-1.5 text-right border-r border-border/50">{e.vazao > 0 ? fmt2(e.vazao) : '—'}</td>
                                <td className={`p-1.5 text-right border-r border-border/50 ${e.velocidade < 0.6 && e.velocidade > 0 ? 'text-red-400' : ''}`}>
                                  {e.velocidade > 0 ? fmt3(e.velocidade) : '—'}
                                </td>
                                <td className="p-1.5 text-right border-r border-border/50">{e.laminaYD > 0 ? e.laminaYD.toFixed(1)+'%' : '—'}</td>
                                <td className={`p-1.5 text-right ${e.tensaoTrativa < 1 && e.tensaoTrativa > 0 ? 'text-red-400 font-bold' : ''}`}>
                                  {e.tensaoTrativa > 0 ? fmt2(e.tensaoTrativa) : '—'}
                                </td>
                              </>}
                            </tr>
                          );
                        })}
                        {/* Totals row */}
                        <tr className="border-t-2 border-border bg-muted/10 font-bold">
                          <td className="p-1.5 text-right border-r border-border/50 sticky left-0 bg-muted/20 font-bold text-foreground" colSpan={12}>
                            TOTAIS →
                          </td>
                          <td className="p-1.5 text-right border-r border-border/50 bg-green-950/10 text-green-400 font-bold">{ns.resumoVolumes.vol0_1.toFixed(3)}</td>
                          <td className="p-1.5 text-right border-r border-border/50 bg-green-950/10 text-green-400 font-bold">{ns.resumoVolumes.vol1_2.toFixed(3)}</td>
                          <td className="p-1.5 text-right border-r border-border/50 bg-yellow-950/10 text-yellow-400 font-bold">{ns.resumoVolumes.vol2_3.toFixed(3)}</td>
                          <td className="p-1.5 text-right border-r border-border/50 bg-orange-950/10 text-orange-400 font-bold">{ns.resumoVolumes.vol3_4.toFixed(3)}</td>
                          <td className="p-1.5 text-right border-r border-border/50 bg-red-950/10 text-red-400 font-bold">{ns.resumoVolumes.vol4plus.toFixed(3)}</td>
                          <td className="p-1.5 text-right font-bold text-white text-sm">{ns.resumoVolumes.total.toFixed(3)} m³</td>
                          {showFullTable && <td colSpan={4}/>}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </Card>

                {/* Alert panel */}
                {alertCount > 0 && highlightAlerts && (
                  <Card className="border-yellow-800/50 bg-yellow-950/10">
                    <CardHeader className="py-2 px-3 border-b border-yellow-800/30">
                      <CardTitle className="text-xs font-mono uppercase tracking-wider text-yellow-400 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5"/> {alertCount} Alertas de Verificação
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="p-3 space-y-1">
                      {ns.estacoes.filter(e => e.alertas.length > 0).map((e, i) => (
                        <div key={i} className="flex gap-2 items-start">
                          <span className="font-mono text-[10px] text-blue-400 min-w-[70px] font-bold">{e.nome}</span>
                          <div className="flex flex-col gap-0.5">
                            {e.alertas.map((a, j) => (
                              <span key={j} className="font-mono text-[10px] text-yellow-300">{a}</span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                )}
              </div>
            )}
          </TabsContent>

          {/* ── PERFIL LONGITUDINAL ── */}
          <TabsContent value="perfil">
            {ns && (
              <div className="space-y-3">
                <div className="flex gap-2 items-center flex-wrap">
                  <Button size="sm" variant="outline" onClick={() => setLightProfile(!lightProfile)}
                    className="font-mono text-[10px] uppercase gap-1">
                    {lightProfile ? '🌙 Escuro' : '☀ Claro'}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setShowIntermediate(!showIntermediate)}
                    className="font-mono text-[10px] uppercase gap-1">
                    <Eye className="w-3 h-3"/> {showIntermediate ? 'Só PVs' : 'Todas estacas'}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => {
                    const svg = perfilRef.current?.querySelector('svg');
                    if (!svg) return;
                    const blob = new Blob([svg.outerHTML], { type: 'image/svg+xml' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `Perfil_${ns.numOS}.svg`;
                    a.click();
                  }} className="font-mono text-[10px] uppercase gap-1">
                    <Download className="w-3 h-3"/> SVG
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => printNS(ns, perfilSVG)}
                    className="font-mono text-[10px] uppercase gap-1">
                    <Printer className="w-3 h-3"/> Imprimir
                  </Button>
                  <div className="font-mono text-[10px] text-muted-foreground ml-2">
                    EV: 10x · Cotas em metros · SIRGAS 2000
                  </div>
                </div>
                <Card className={`border-border overflow-hidden ${lightProfile ? 'bg-white' : 'bg-[#0d1117]'}`}>
                  <div ref={perfilRef} className="overflow-x-auto"
                    dangerouslySetInnerHTML={{ __html: perfilSVG }}/>
                </Card>
              </div>
            )}
          </TabsContent>

          {/* ── VOLUMES ── */}
          <TabsContent value="volumes">
            {ns && (
              <div className="space-y-4">
                {/* Volume bars */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <Card className="border-border md:col-span-2">
                    <CardHeader className="py-2 px-3 border-b border-border">
                      <CardTitle className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
                        Volumes por Faixa de Profundidade (SANEPAR)
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 space-y-3">
                      {[
                        { label: '0 – 1m', val: ns.resumoVolumes.vol0_1, color: 'bg-green-500', pct: ns.resumoVolumes.total > 0 ? ns.resumoVolumes.vol0_1 / ns.resumoVolumes.total : 0 },
                        { label: '1 – 2m', val: ns.resumoVolumes.vol1_2, color: 'bg-cyan-500', pct: ns.resumoVolumes.total > 0 ? ns.resumoVolumes.vol1_2 / ns.resumoVolumes.total : 0 },
                        { label: '2 – 3m', val: ns.resumoVolumes.vol2_3, color: 'bg-yellow-500', pct: ns.resumoVolumes.total > 0 ? ns.resumoVolumes.vol2_3 / ns.resumoVolumes.total : 0 },
                        { label: '3 – 4m', val: ns.resumoVolumes.vol3_4, color: 'bg-orange-500', pct: ns.resumoVolumes.total > 0 ? ns.resumoVolumes.vol3_4 / ns.resumoVolumes.total : 0 },
                        { label: '> 4m', val: ns.resumoVolumes.vol4plus, color: 'bg-red-500', pct: ns.resumoVolumes.total > 0 ? ns.resumoVolumes.vol4plus / ns.resumoVolumes.total : 0 },
                      ].map(b => (
                        <div key={b.label} className="space-y-1">
                          <div className="flex justify-between font-mono text-[10px]">
                            <span className="text-muted-foreground">{b.label}</span>
                            <span className="text-foreground font-bold">{b.val.toFixed(3)} m³ <span className="text-muted-foreground font-normal">({(b.pct * 100).toFixed(1)}%)</span></span>
                          </div>
                          <div className="h-3 bg-muted/20 rounded-none">
                            <div className={`h-full ${b.color} transition-all duration-700`} style={{ width: `${b.pct * 100}%` }}/>
                          </div>
                        </div>
                      ))}
                      <div className="border-t border-border pt-3 flex justify-between font-mono text-xs">
                        <span className="text-muted-foreground font-bold">TOTAL ESCAVAÇÃO:</span>
                        <span className="text-foreground font-bold text-base">{ns.resumoVolumes.total.toFixed(3)} m³</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[10px] font-mono border-t border-border pt-2">
                        <div className="text-muted-foreground">Área de vala: <span className="text-blue-400">{ns.resumoVolumes.area_vala.toFixed(2)} m²</span></div>
                        <div className="text-muted-foreground">Vol./metro: <span className="text-blue-400">{ns.extensao > 0 ? (ns.resumoVolumes.total / ns.extensao).toFixed(3) : '—'} m³/m</span></div>
                        <div className="text-muted-foreground">Prof. média: <span className="text-blue-400">{ns.resumoHidraulico.profMedia.toFixed(3)}m</span></div>
                        <div className="text-muted-foreground">Prof. máxima: <span className="text-blue-400">{ns.resumoHidraulico.profMaxima.toFixed(3)}m</span></div>
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="border-border">
                    <CardHeader className="py-2 px-3 border-b border-border">
                      <CardTitle className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
                        Seção Tipo de Vala
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="p-4">
                      {/* SVG cross section */}
                      <div className="flex justify-center">
                        <svg viewBox="0 0 200 260" width="180" height="240" className="font-mono text-[8px]">
                          {/* Ground */}
                          <rect x="0" y="0" width="200" height="40" fill="#1a2a1a" opacity="0.6"/>
                          <text x="100" y="20" textAnchor="middle" fontSize="9" fill="#6b7280">Superfície</text>
                          {/* Trench */}
                          <rect x="60" y="40" width="80" height="180" fill="#1a1a2e" opacity="0.8" stroke="#3b82f6" strokeWidth="1.5"/>
                          {/* HR zone */}
                          <rect x="60" y="40" width="80" height="40" fill="#1e3a5f" opacity="0.5"/>
                          <line x1="60" y1="80" x2="140" y2="80" stroke="#60a5fa" strokeWidth="0.8" strokeDasharray="3,2"/>
                          {/* Pipe */}
                          <circle cx="100" cy="130" r="28" fill="#0f172a" stroke="#3b82f6" strokeWidth="2"/>
                          <circle cx="100" cy="130" r="22" fill="#1e3a8a" opacity="0.3"/>
                          {/* Pipe bottom (GI) */}
                          <line x1="60" y1="158" x2="140" y2="158" stroke="#f59e0b" strokeWidth="0.8" strokeDasharray="3,2"/>
                          {/* Bedding */}
                          <rect x="60" y="200" width="80" height="20" fill="#2d1b00" opacity="0.8"/>
                          {/* Dimensions */}
                          <line x1="55" y1="40" x2="55" y2="80" stroke="#6b7280" strokeWidth="0.8"/>
                          <text x="50" y="62" textAnchor="middle" fontSize="7" fill="#6b7280" transform="rotate(-90,50,62)">HR</text>
                          <line x1="55" y1="80" x2="55" y2="220" stroke="#6b7280" strokeWidth="0.8"/>
                          <text x="30" y="150" textAnchor="middle" fontSize="7" fill="#6b7280" transform="rotate(-90,30,150)">PGI</text>
                          {/* Width arrow */}
                          <line x1="60" y1="235" x2="140" y2="235" stroke="#6b7280" strokeWidth="0.8" markerEnd="url(#arrow)"/>
                          <text x="100" y="248" textAnchor="middle" fontSize="8" fill="#6b7280">
                            L = {Math.max(0.7, getDIE(pvMont.dn, pvMont.material) + 0.08).toFixed(2)}m
                          </text>
                          {/* Labels */}
                          <text x="100" y="112" textAnchor="middle" fontSize="8" fill="#93c5fd">GS</text>
                          <text x="100" y="130" textAnchor="middle" fontSize="10" fill="#3b82f6" fontWeight="bold">DN {pvMont.dn}</text>
                          <text x="100" y="148" textAnchor="middle" fontSize="8" fill="#f59e0b">GI</text>
                          <text x="148" y="46" fontSize="7" fill="#6b7280">CT</text>
                          <text x="148" y="85" fontSize="7" fill="#60a5fa">GS</text>
                        </svg>
                      </div>
                      <div className="mt-2 space-y-1 font-mono text-[9px] text-muted-foreground">
                        <div className="flex justify-between"><span>DIE:</span><span className="text-blue-400">{getDIE(pvMont.dn, pvMont.material).toFixed(3)}m</span></div>
                        <div className="flex justify-between"><span>Larg. Vala:</span><span className="text-blue-400">{Math.max(0.7, getDIE(pvMont.dn, pvMont.material) + 0.08).toFixed(3)}m</span></div>
                        <div className="flex justify-between"><span>HR montante:</span><span className={(pvMont.cotaTerreno - pvMont.cotaFundo - getDIE(pvMont.dn, pvMont.material)) < 0.9 ? 'text-red-400' : 'text-green-400'}>
                          {(pvMont.cotaTerreno - pvMont.cotaFundo - getDIE(pvMont.dn, pvMont.material)).toFixed(3)}m
                        </span></div>
                        <div className="text-[8px] mt-2 text-muted-foreground/60 border-t border-border pt-2">
                          Fórmula SANEPAR:<br/>
                          L = max(0.70, DIE+0.08)<br/>
                          Vol = B × L × f(PGI)
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {/* Volume per station chart */}
                <Card className="border-border">
                  <CardHeader className="py-2 px-3 border-b border-border">
                    <CardTitle className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
                      Volume por Estação
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-4">
                    <div className="overflow-x-auto">
                      <table className="font-mono text-[10px] w-full border-collapse">
                        <thead>
                          <tr className="border-b border-border">
                            <th className="p-1 text-left text-muted-foreground">Estação</th>
                            <th className="p-1 text-right text-green-400">0-1m</th>
                            <th className="p-1 text-right text-cyan-400">1-2m</th>
                            <th className="p-1 text-right text-yellow-400">2-3m</th>
                            <th className="p-1 text-right text-orange-400">3-4m</th>
                            <th className="p-1 text-right text-red-400">&gt;4m</th>
                            <th className="p-1 text-right font-bold text-foreground">Total</th>
                            <th className="p-1 text-right text-muted-foreground">PGI</th>
                            <th className="p-1 text-right text-muted-foreground">L.Vala</th>
                          </tr>
                        </thead>
                        <tbody>
                          {ns.estacoes.filter(e => e.volTotal > 0).map((e, i) => (
                            <tr key={i} className="border-b border-border/30 hover:bg-muted/5">
                              <td className={`p-1 font-bold ${e.isPV ? 'text-blue-400' : 'text-foreground'}`}>{e.nome}</td>
                              <td className="p-1 text-right text-green-400">{e.vol0_1 > 0 ? e.vol0_1.toFixed(3) : '—'}</td>
                              <td className="p-1 text-right text-cyan-400">{e.vol1_2 > 0 ? e.vol1_2.toFixed(3) : '—'}</td>
                              <td className="p-1 text-right text-yellow-400">{e.vol2_3 > 0 ? e.vol2_3.toFixed(3) : '—'}</td>
                              <td className="p-1 text-right text-orange-400">{e.vol3_4 > 0 ? e.vol3_4.toFixed(3) : '—'}</td>
                              <td className="p-1 text-right text-red-400">{e.vol4plus > 0 ? e.vol4plus.toFixed(3) : '—'}</td>
                              <td className="p-1 text-right font-bold">{e.volTotal.toFixed(3)}</td>
                              <td className={`p-1 text-right ${e.PGI > 4 ? 'text-red-400' : 'text-muted-foreground'}`}>{e.PGI.toFixed(2)}m</td>
                              <td className="p-1 text-right text-muted-foreground">{e.larguraVala.toFixed(3)}m</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </TabsContent>

          {/* ── HIDRÁULICA ── */}
          <TabsContent value="hidraulica">
            {ns && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {[
                    { label: 'Decl. Média', value: `${ns.resumoHidraulico.declivMediaPP.toFixed(3)}‰`, ok: ns.resumoHidraulico.declivMediaPP >= 0.5, norm: '≥0.5‰' },
                    { label: 'Vel. Máxima', value: `${ns.resumoHidraulico.velMax.toFixed(3)} m/s`, ok: ns.resumoHidraulico.velMax <= 5, norm: '≤5.0 m/s' },
                    { label: 'Vel. Mínima', value: `${ns.resumoHidraulico.velMin.toFixed(3)} m/s`, ok: ns.resumoHidraulico.atendeVelMin, norm: '≥0.6 m/s' },
                    { label: 'σ Mínima', value: `${ns.resumoHidraulico.tensaoTrativaMin.toFixed(2)} Pa`, ok: ns.resumoHidraulico.atendeTensao, norm: '≥1.0 Pa' },
                    { label: 'HR Mínimo', value: `${ns.resumoHidraulico.hrMinimo.toFixed(3)}m`, ok: ns.resumoHidraulico.atendeHR, norm: '≥0.90m' },
                    { label: 'Prof. Máxima', value: `${ns.resumoHidraulico.profMaxima.toFixed(3)}m`, ok: ns.resumoHidraulico.profMaxima <= 6, norm: '≤6.0m' },
                    { label: 'Prof. Média', value: `${ns.resumoHidraulico.profMedia.toFixed(3)}m`, ok: true, norm: 'info' },
                    { label: 'Vazão Proj.', value: `${ns.resumoHidraulico.vazaoMax.toFixed(3)} L/s`, ok: true, norm: 'Q projeto' },
                  ].map(c => (
                    <Card key={c.label} className={`border-border ${!c.ok ? 'border-red-800/60 bg-red-950/10' : 'bg-card'}`}>
                      <CardContent className="p-3 text-center">
                        <div className={`font-mono text-xl font-bold ${c.ok ? 'text-foreground' : 'text-red-400'}`}>{c.value}</div>
                        <div className="font-mono text-[9px] text-muted-foreground uppercase tracking-wider mt-1">{c.label}</div>
                        <div className={`font-mono text-[9px] mt-1 flex items-center justify-center gap-1 ${c.ok ? 'text-green-500' : 'text-red-400'}`}>
                          {c.ok ? <CheckCircle className="w-2.5 h-2.5"/> : <XCircle className="w-2.5 h-2.5"/>}
                          {c.norm}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>

                <Card className="border-border">
                  <CardHeader className="py-2 px-3 border-b border-border">
                    <CardTitle className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
                      Verificação por Estação — Manning + ABNT NBR 9649
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    <div className="overflow-x-auto">
                      <table className="w-full font-mono text-[10px] border-collapse">
                        <thead>
                          <tr className="border-b border-border bg-muted/10">
                            <th className="p-1.5 text-left text-muted-foreground border-r border-border">Estação</th>
                            <th className="p-1.5 text-right text-muted-foreground border-r border-border">I(‰)</th>
                            <th className="p-1.5 text-right text-muted-foreground border-r border-border">Q proj(L/s)</th>
                            <th className="p-1.5 text-right text-muted-foreground border-r border-border">Q plena(L/s)</th>
                            <th className="p-1.5 text-right text-muted-foreground border-r border-border">V(m/s)</th>
                            <th className="p-1.5 text-right text-muted-foreground border-r border-border">Y/D(%)</th>
                            <th className="p-1.5 text-right text-muted-foreground border-r border-border">σ(Pa)</th>
                            <th className="p-1.5 text-center text-muted-foreground">NBR</th>
                          </tr>
                        </thead>
                        <tbody>
                          {ns.estacoes.filter(e => e.I_permil > 0).map((e, i) => {
                            const vOk = e.velocidade >= 0.6 && e.velocidade <= 5;
                            const ydOk = e.laminaYD <= 75;
                            const ttOk = e.tensaoTrativa >= 1.0;
                            const allOk = vOk && ydOk && ttOk;
                            return (
                              <tr key={i} className={`border-b border-border/30 hover:bg-muted/5 ${!allOk ? 'bg-yellow-950/10' : ''}`}>
                                <td className={`p-1.5 font-bold border-r border-border/50 ${e.isPV ? 'text-blue-400' : ''}`}>{e.nome}</td>
                                <td className="p-1.5 text-right border-r border-border/50 text-cyan-400">{e.I_permil.toFixed(3)}</td>
                                <td className="p-1.5 text-right border-r border-border/50">{e.vazao.toFixed(3)}</td>
                                <td className="p-1.5 text-right border-r border-border/50 text-muted-foreground">{e.vazaoPlena.toFixed(3)}</td>
                                <td className={`p-1.5 text-right border-r border-border/50 font-bold ${!vOk ? 'text-red-400' : 'text-green-400'}`}>
                                  {e.velocidade.toFixed(3)}
                                </td>
                                <td className={`p-1.5 text-right border-r border-border/50 ${!ydOk ? 'text-orange-400' : ''}`}>
                                  {e.laminaYD.toFixed(1)}%
                                </td>
                                <td className={`p-1.5 text-right border-r border-border/50 ${!ttOk ? 'text-red-400 font-bold' : ''}`}>
                                  {e.tensaoTrativa.toFixed(2)}
                                </td>
                                <td className="p-1.5 text-center">
                                  {allOk
                                    ? <span className="text-green-400 font-bold">✓</span>
                                    : <span className="text-red-400 font-bold">✕</span>}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <div className="p-3 border-t border-border font-mono text-[9px] text-muted-foreground/60 grid grid-cols-3 gap-2">
                      <span>Manning n={MANNING_TABLE[pvMont.material] || 0.013} ({pvMont.material})</span>
                      <span>DN {pvMont.dn}mm | DIE {getDIE(pvMont.dn, pvMont.material).toFixed(3)}m</span>
                      <span>ABNT NBR 9649:1986 | V≥0.6m/s | σ≥1.0Pa | Y/D≤75%</span>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </SidebarLayout>
  );
}

// Export Manning table for display
const MANNING_TABLE: Record<string, number> = {
  PVC: 0.013, PEAD: 0.011, Concreto: 0.015, Cerâmica: 0.014, 'Ferro Fundido': 0.014,
};
