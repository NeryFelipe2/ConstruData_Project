// ============================================================================
// RDO Integration Dashboard v3.0 — Painel de Orquestração Central
// ============================================================================

import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { toast } from 'sonner';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  ResponsiveContainer, Tooltip as RTooltip, Legend, PieChart, Pie, Cell,
} from 'recharts';
import {
  Activity, Bell, Calendar, CheckCircle2, Clock, DollarSign, Edit3,
  ExternalLink, Globe, Layers, Link2, Map, Droplets, Shield,
  TrendingDown, TrendingUp, AlertTriangle, Zap, Building, Cloud,
  Waves, RefreshCw, Eye, EyeOff, BarChart3, Target, Users,
  FileText, Download, Upload, Settings, ArrowRight, Cpu, Brain,
} from 'lucide-react';
import {
  type IntegrationModule, type IntegrationAlert, type EVMIndicators,
  type CurvaSData, type PredictiveAnalysis, type WorkflowState,
  type LPSConnection, type QGISConnection,
  INTEGRATION_MODULES, loadAlerts, saveAlerts, calculateEVM, generateCurvaS,
  loadExecutionRecords, loadOccurrences, generatePredictiveAnalysis,
  loadLPSConfig, saveLPSConfig, loadQGISConfig,
  exportToPrimaveraP6XML, exportToMSProjectXML, exportToSAPIDOC, exportToTOTVS, exportToGeoJSON,
  loadWorkflows, getApprovalLabel, getApprovalLevels,
} from '@/lib/engines/rdoIntegration';
import { useProjectStore } from '@/store/useProjectStore';
import type { Task } from '@/lib/engines/projectSchedule';
import type { RDO } from '@/lib/engines/rdoEngine';

const ICON_MAP: Record<string, React.ElementType> = {
  Edit3, Calendar, DollarSign, Map, Waves, Zap, Shield, Droplets, Globe, Building, Cloud, Layers,
};

const SEVERITY_COLORS: Record<string, string> = {
  critical: 'bg-red-500', high: 'bg-orange-500', medium: 'bg-yellow-500',
  low: 'bg-blue-500', info: 'bg-slate-400',
};

const STATUS_COLORS: Record<string, string> = {
  connected: 'bg-emerald-500', disconnected: 'bg-slate-400',
  syncing: 'bg-blue-500 animate-pulse', error: 'bg-red-500',
};

const CATEGORY_LABELS: Record<string, string> = {
  core: 'Módulos Core', simulation: 'Simulações', external: 'Externos', gis: 'GIS / Geoespacial',
};

interface IntegrationDashboardProps {
  rdos: RDO[];
  tasks: Task[];
  plannedBudget?: number;
}

export function IntegrationDashboard({ rdos, tasks, plannedBudget = 1000000 }: IntegrationDashboardProps) {
  const navigate = useNavigate();
  const { trechosCalculados, dadosBrutos } = useProjectStore();
  const trechos = trechosCalculados.length > 0 ? trechosCalculados : dadosBrutos;

  const [alerts, setAlerts] = useState<IntegrationAlert[]>([]);
  const [showAllAlerts, setShowAllAlerts] = useState(false);
  const [modules] = useState<IntegrationModule[]>(INTEGRATION_MODULES);
  const [activeSubTab, setActiveSubTab] = useState('overview');
  const [showLPSDialog, setShowLPSDialog] = useState(false);
  const [lpsConnections, setLpsConnections] = useState<LPSConnection[]>(() => loadLPSConfig());

  useEffect(() => { setAlerts(loadAlerts()); }, []);

  const executionRecords = loadExecutionRecords();
  const occurrences = loadOccurrences();
  const workflows = loadWorkflows();

  const evm = useMemo<EVMIndicators>(() => calculateEVM(tasks, executionRecords, plannedBudget), [tasks, executionRecords, plannedBudget]);

  const curvaS = useMemo<CurvaSData[]>(() => {
    const start = new Date(); start.setDate(start.getDate() - 30);
    const end = new Date(); end.setDate(end.getDate() + 60);
    return generateCurvaS(tasks, start, end);
  }, [tasks]);

  const prediction = useMemo<PredictiveAnalysis>(
    () => generatePredictiveAnalysis(evm, tasks, executionRecords),
    [evm, tasks, executionRecords]
  );

  const metrics = useMemo(() => {
    const totalTrechos = trechos.length;
    const totalExtensao = trechos.reduce((s, t) => s + t.extensao, 0);
    const totalTasks = tasks.length;
    const completedTasks = tasks.filter(t => (t.percentComplete || 0) >= 100).length;
    const avgProgress = tasks.reduce((s, t) => s + (t.percentComplete || 0), 0) / (totalTasks || 1);
    const totalPlannedCost = tasks.reduce((s, t) => s + (t.duration * (t.unitCost || 0)), 0);
    const openOccurrences = occurrences.filter(o => o.status !== 'resolved').length;
    const unreadAlerts = alerts.filter(a => !a.read).length;
    const totalExecutedMeters = executionRecords.reduce((s, r) => s + r.quantityExecuted, 0);
    return { totalTrechos, totalExtensao, totalTasks, completedTasks, avgProgress, totalPlannedCost, openOccurrences, unreadAlerts, totalExecutedMeters };
  }, [trechos, tasks, occurrences, alerts, executionRecords]);

  const markAlertRead = (id: string) => {
    const updated = alerts.map(a => a.id === id ? { ...a, read: true } : a);
    setAlerts(updated); saveAlerts(updated);
  };

  const clearAlerts = () => { saveAlerts([]); setAlerts([]); };

  const handleExportLPS = (type: string) => {
    let content = '';
    let filename = '';
    switch (type) {
      case 'primavera': content = exportToPrimaveraP6XML(tasks, 'Obra SABESP'); filename = 'primavera_p6.xml'; break;
      case 'msproject': content = exportToMSProjectXML(tasks, 'Obra SABESP'); filename = 'ms_project.xml'; break;
      case 'sap': content = exportToSAPIDOC(executionRecords, 'CC-001'); filename = 'sap_idoc.txt'; break;
      case 'totvs': content = exportToTOTVS(executionRecords); filename = 'totvs_protheus.csv'; break;
      case 'geojson': content = exportToGeoJSON(trechos, executionRecords); filename = 'obra_status.geojson'; break;
      default: return;
    }
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    toast.success(`Exportação ${type.toUpperCase()} concluída`);
  };

  const fmtN = (n: number, d = 0) => (n ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const fmtCurrency = (n: number) => (n ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  const displayedAlerts = showAllAlerts ? alerts : alerts.slice(0, 8);
  const modulesByCategory = useMemo(() => {
    const grouped: Record<string, IntegrationModule[]> = {};
    modules.forEach(m => {
      if (!grouped[m.category]) grouped[m.category] = [];
      grouped[m.category].push(m);
    });
    return grouped;
  }, [modules]);

  return (
    <div className="space-y-4">
      <Tabs value={activeSubTab} onValueChange={setActiveSubTab}>
        <TabsList className="text-xs">
          <TabsTrigger value="overview" className="gap-1"><BarChart3 className="w-3 h-3" /> Visão Geral</TabsTrigger>
          <TabsTrigger value="modules" className="gap-1"><Layers className="w-3 h-3" /> Módulos</TabsTrigger>
          <TabsTrigger value="lps" className="gap-1"><Cloud className="w-3 h-3" /> LPS / ERP</TabsTrigger>
          <TabsTrigger value="qgis" className="gap-1"><Globe className="w-3 h-3" /> QGIS</TabsTrigger>
          <TabsTrigger value="workflow" className="gap-1"><CheckCircle2 className="w-3 h-3" /> Aprovações</TabsTrigger>
          <TabsTrigger value="predictive" className="gap-1"><Brain className="w-3 h-3" /> Preditivo</TabsTrigger>
        </TabsList>

        {/* ═══ OVERVIEW ═══ */}
        <TabsContent value="overview" className="space-y-4">
          {/* Summary cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
            <Card className="p-3 hover:border-primary/50 transition-colors cursor-pointer" onClick={() => navigate('/edicao-trechos')}>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center"><Edit3 className="w-4 h-4 text-primary" /></div>
                <div><div className="text-xs text-muted-foreground">Trechos</div><div className="font-bold text-lg">{metrics.totalTrechos}</div></div>
              </div>
              <div className="text-[10px] text-muted-foreground mt-1">{fmtN(metrics.totalExtensao)}m total</div>
            </Card>
            <Card className="p-3 hover:border-primary/50 transition-colors cursor-pointer" onClick={() => navigate('/cronograma-obras')}>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center"><Calendar className="w-4 h-4 text-blue-500" /></div>
                <div><div className="text-xs text-muted-foreground">Tarefas</div><div className="font-bold text-lg">{metrics.completedTasks}/{metrics.totalTasks}</div></div>
              </div>
              <Progress value={metrics.avgProgress} className="h-1 mt-2" />
            </Card>
            <Card className="p-3 hover:border-primary/50 transition-colors cursor-pointer" onClick={() => navigate('/motor-custos')}>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center"><DollarSign className="w-4 h-4 text-emerald-500" /></div>
                <div><div className="text-xs text-muted-foreground">Custo Plan.</div><div className="font-bold text-sm">{fmtCurrency(metrics.totalPlannedCost)}</div></div>
              </div>
            </Card>
            <Card className="p-3">
              <div className="flex items-center gap-2">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${evm.cpi >= 1 ? 'bg-emerald-500/10' : 'bg-red-500/10'}`}>
                  {evm.cpi >= 1 ? <TrendingUp className="w-4 h-4 text-emerald-500" /> : <TrendingDown className="w-4 h-4 text-red-500" />}
                </div>
                <div><div className="text-xs text-muted-foreground">CPI</div><div className={`font-bold text-lg ${evm.cpi >= 1 ? 'text-emerald-600' : 'text-red-600'}`}>{(evm.cpi ?? 0).toFixed(2)}</div></div>
              </div>
            </Card>
            <Card className="p-3">
              <div className="flex items-center gap-2">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${evm.spi >= 1 ? 'bg-emerald-500/10' : 'bg-orange-500/10'}`}>
                  <Clock className={`w-4 h-4 ${evm.spi >= 1 ? 'text-emerald-500' : 'text-orange-500'}`} />
                </div>
                <div><div className="text-xs text-muted-foreground">SPI</div><div className={`font-bold text-lg ${evm.spi >= 1 ? 'text-emerald-600' : 'text-orange-600'}`}>{(evm.spi ?? 0).toFixed(2)}</div></div>
              </div>
            </Card>
            <Card className="p-3 hover:border-primary/50 transition-colors cursor-pointer" onClick={() => setShowAllAlerts(!showAllAlerts)}>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center relative">
                  <Bell className="w-4 h-4 text-amber-500" />
                  {metrics.unreadAlerts > 0 && <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 text-[10px] text-white flex items-center justify-center font-bold">{metrics.unreadAlerts}</span>}
                </div>
                <div><div className="text-xs text-muted-foreground">Alertas</div><div className="font-bold text-lg">{alerts.length}</div></div>
              </div>
            </Card>
          </div>

          {/* Curva S + EVM */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card className="lg:col-span-2">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-mono flex items-center gap-2"><BarChart3 className="w-4 h-4" /> Curva S — Previsto vs. Realizado</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={curvaS}>
                      <defs>
                        <linearGradient id="colorPlanned" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/><stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                        </linearGradient>
                        <linearGradient id="colorExecuted" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="hsl(142, 71%, 45%)" stopOpacity={0.3}/><stop offset="95%" stopColor="hsl(142, 71%, 45%)" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
                      <YAxis tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" tickFormatter={v => `${((v/1000) ?? 0).toFixed(0)}k`} />
                      <RTooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', fontSize: 11 }} formatter={(v: number) => fmtCurrency(v)} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Area type="monotone" dataKey="plannedCumulative" name="Previsto" stroke="hsl(var(--primary))" fill="url(#colorPlanned)" strokeWidth={2} />
                      <Area type="monotone" dataKey="executedCumulative" name="Realizado" stroke="hsl(142, 71%, 45%)" fill="url(#colorExecuted)" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* EVM + Alerts */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-mono flex items-center gap-2"><Target className="w-4 h-4" /> EVM</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: 'PV', value: evm.pv },
                    { label: 'EV', value: evm.ev },
                    { label: 'AC', value: evm.ac },
                    { label: 'EAC', value: evm.eac },
                  ].map(({ label, value }) => (
                    <div key={label} className="p-2 rounded-lg bg-muted/50">
                      <div className="text-[10px] text-muted-foreground uppercase">{label}</div>
                      <div className="font-mono font-bold text-xs">{fmtCurrency(value)}</div>
                    </div>
                  ))}
                </div>
                <Separator />
                <div className="space-y-1">
                  <div className="flex justify-between text-xs"><span>CV</span><span className={`font-mono font-bold ${evm.cv >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{evm.cv >= 0 ? '+' : ''}{fmtCurrency(evm.cv)}</span></div>
                  <div className="flex justify-between text-xs"><span>SV</span><span className={`font-mono font-bold ${evm.sv >= 0 ? 'text-emerald-600' : 'text-orange-600'}`}>{evm.sv >= 0 ? '+' : ''}{fmtCurrency(evm.sv)}</span></div>
                  <div className="flex justify-between text-xs"><span>TCPI</span><span className="font-mono font-bold">{(evm.tcpi ?? 0).toFixed(2)}</span></div>
                </div>
                <div className={`p-2 rounded-lg text-center ${evm.cpi >= 1 && evm.spi >= 1 ? 'bg-emerald-500/10 text-emerald-700' : evm.cpi < 0.9 || evm.spi < 0.9 ? 'bg-red-500/10 text-red-700' : 'bg-amber-500/10 text-amber-700'}`}>
                  <div className="text-[10px] uppercase font-medium">Status</div>
                  <div className="font-bold text-xs">{evm.cpi >= 1 && evm.spi >= 1 ? 'No Controle' : evm.cpi < 0.9 || evm.spi < 0.9 ? 'Atenção' : 'Monitorar'}</div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Alerts */}
          {alerts.length > 0 && (
            <Card>
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <CardTitle className="text-sm font-mono flex items-center gap-2">
                  <Bell className="w-4 h-4" /> Alertas
                  {metrics.unreadAlerts > 0 && <Badge variant="destructive" className="text-[10px] h-5">{metrics.unreadAlerts}</Badge>}
                </CardTitle>
                <Button variant="ghost" size="sm" className="h-6 text-[10px]" onClick={clearAlerts}>Limpar</Button>
              </CardHeader>
              <CardContent>
                <ScrollArea className="max-h-48">
                  <div className="space-y-1.5">
                    {displayedAlerts.map(alert => (
                      <div key={alert.id} className={`p-2 rounded-lg border text-xs cursor-pointer hover:bg-muted/50 ${!alert.read ? 'bg-muted/30 border-primary/30' : ''}`} onClick={() => markAlertRead(alert.id)}>
                        <div className="flex items-start gap-2">
                          <div className={`w-2 h-2 rounded-full mt-1 ${SEVERITY_COLORS[alert.severity]}`} />
                          <div className="flex-1 min-w-0">
                            <div className="font-medium truncate">{alert.title}</div>
                            <div className="text-muted-foreground text-[10px] line-clamp-1">{alert.message}</div>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-[10px] text-muted-foreground">{new Date(alert.timestamp).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                              {alert.actionLabel && alert.actionRoute && (
                                <Button variant="link" size="sm" className="h-4 p-0 text-[10px]" onClick={(e) => { e.stopPropagation(); navigate(alert.actionRoute!); }}>
                                  {alert.actionLabel} <ExternalLink className="w-2.5 h-2.5 ml-0.5" />
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
                {alerts.length > 8 && (
                  <Button variant="ghost" size="sm" className="w-full mt-2 text-xs" onClick={() => setShowAllAlerts(!showAllAlerts)}>
                    {showAllAlerts ? 'Menos' : `Ver todos (${alerts.length})`}
                  </Button>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* ═══ MODULES ═══ */}
        <TabsContent value="modules" className="space-y-4">
          {Object.entries(modulesByCategory).map(([cat, mods]) => (
            <div key={cat}>
              <h4 className="text-xs font-mono font-bold text-muted-foreground uppercase tracking-wider mb-2">{CATEGORY_LABELS[cat] || cat}</h4>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                {mods.map(mod => {
                  const IconComp = ICON_MAP[mod.icon] || Activity;
                  return (
                    <button key={mod.id} onClick={() => navigate(mod.route)}
                      className={`p-3 rounded-lg border text-left hover:border-primary/50 transition-all group ${mod.status === 'connected' ? 'border-border' : 'border-dashed border-muted-foreground/30'}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <div className={`w-2 h-2 rounded-full ${STATUS_COLORS[mod.status]}`} />
                        <IconComp className={`w-4 h-4 ${mod.status === 'connected' ? 'text-primary' : 'text-muted-foreground'}`} />
                      </div>
                      <div className="text-xs font-medium truncate group-hover:text-primary transition-colors">{mod.name}</div>
                      {mod.description && <div className="text-[9px] text-muted-foreground mt-0.5 line-clamp-1">{mod.description}</div>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </TabsContent>

        {/* ═══ LPS / ERP ═══ */}
        <TabsContent value="lps" className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-mono flex items-center gap-2"><Cloud className="w-4 h-4" /> Integração com Sistemas Externos (LPS)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-xs text-muted-foreground">Exporte dados do RDO Hydro para sistemas de gestão empresarial. Cada formato segue o padrão nativo do sistema de destino.</p>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {[
                  { id: 'primavera', name: 'Primavera P6', desc: 'Oracle Primavera — XML/XER', icon: '📊', color: 'bg-orange-500/10', enabled: tasks.length > 0 },
                  { id: 'msproject', name: 'MS Project', desc: 'Microsoft Project — XML', icon: '📅', color: 'bg-blue-500/10', enabled: tasks.length > 0 },
                  { id: 'sap', name: 'SAP PS', desc: 'SAP Project System — IDOC', icon: '🏢', color: 'bg-indigo-500/10', enabled: executionRecords.length > 0 },
                  { id: 'totvs', name: 'TOTVS Protheus', desc: 'Integração via arquivo CSV', icon: '🔧', color: 'bg-emerald-500/10', enabled: executionRecords.length > 0 },
                  { id: 'geojson', name: 'QGIS GeoJSON', desc: 'Status da obra georreferenciado', icon: '🌍', color: 'bg-teal-500/10', enabled: trechos.length > 0 },
                ].map(lps => (
                  <Card key={lps.id} className={`p-4 ${!lps.enabled ? 'opacity-50' : ''}`}>
                    <div className={`w-10 h-10 rounded-xl ${lps.color} flex items-center justify-center text-lg mb-2`}>{lps.icon}</div>
                    <h4 className="font-medium text-sm">{lps.name}</h4>
                    <p className="text-[10px] text-muted-foreground mb-3">{lps.desc}</p>
                    <Button size="sm" variant="outline" className="w-full gap-1.5 text-xs" onClick={() => handleExportLPS(lps.id)} disabled={!lps.enabled}>
                      <Download className="w-3.5 h-3.5" /> Exportar
                    </Button>
                  </Card>
                ))}
              </div>

              <Separator />

              <div>
                <h4 className="text-xs font-mono font-bold mb-2">Dados disponíveis para exportação</h4>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-2 rounded bg-muted/50"><span className="text-muted-foreground">Tarefas Gantt:</span> <strong>{tasks.length}</strong></div>
                  <div className="p-2 rounded bg-muted/50"><span className="text-muted-foreground">Registros Exec.:</span> <strong>{executionRecords.length}</strong></div>
                  <div className="p-2 rounded bg-muted/50"><span className="text-muted-foreground">Trechos:</span> <strong>{trechos.length}</strong></div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══ QGIS ═══ */}
        <TabsContent value="qgis" className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-mono flex items-center gap-2"><Globe className="w-4 h-4" /> Integração QGIS / GIS</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-xs text-muted-foreground">Sincronize dados entre o RDO Hydro e QGIS. Exporte camadas com status de execução para análise espacial.</p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <Card className="p-4">
                  <h4 className="font-medium text-sm mb-2 flex items-center gap-2"><Upload className="w-4 h-4" /> Exportar para QGIS</h4>
                  <p className="text-[10px] text-muted-foreground mb-3">Gera GeoJSON com status de execução de cada trecho, pronto para carregar como camada no QGIS.</p>
                  <Button size="sm" variant="outline" className="w-full gap-1.5 text-xs" onClick={() => handleExportLPS('geojson')} disabled={trechos.length === 0}>
                    <Download className="w-3.5 h-3.5" /> Exportar GeoJSON
                  </Button>
                </Card>
                <Card className="p-4">
                  <h4 className="font-medium text-sm mb-2 flex items-center gap-2"><Download className="w-4 h-4" /> Importar de QGIS</h4>
                  <p className="text-[10px] text-muted-foreground mb-3">Importe GeoJSON/SHP do QGIS com alterações de projeto para validação no RDO.</p>
                  <Button size="sm" variant="outline" className="w-full gap-1.5 text-xs" disabled>
                    <Upload className="w-3.5 h-3.5" /> Importar (em breve)
                  </Button>
                </Card>
              </div>

              <Card className="p-3 bg-muted/30">
                <div className="text-xs font-mono">
                  <div className="flex justify-between"><span>CRS:</span><strong>EPSG:31983 (SIRGAS 2000 / UTM 23S)</strong></div>
                  <div className="flex justify-between mt-1"><span>Features:</span><strong>{trechos.length} trechos</strong></div>
                  <div className="flex justify-between mt-1"><span>Atributos:</span><strong>montante, jusante, extensão, DN, material, status, % executado</strong></div>
                </div>
              </Card>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══ WORKFLOW / APPROVALS ═══ */}
        <TabsContent value="workflow" className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-mono flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> Workflow de Aprovações</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-muted-foreground">Fluxo multi-nível: Fiscal → Residente → Gestor → Cliente</p>

              {workflows.length === 0 ? (
                <div className="text-center py-6 text-muted-foreground text-xs">
                  <CheckCircle2 className="w-8 h-8 mx-auto mb-2 opacity-30" />
                  <p>Nenhum workflow ativo. Crie um RDO e envie para aprovação.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {workflows.slice(-10).reverse().map(wf => (
                    <Card key={wf.rdoId} className="p-3">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-mono text-xs font-bold">RDO {wf.rdoId.slice(0, 8)}</span>
                        {wf.completedAt ? (
                          <Badge variant="default" className="text-[10px] bg-emerald-600">Aprovado</Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px]">Nível: {getApprovalLabel(wf.currentLevel)}</Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        {getApprovalLevels().map((level, i) => {
                          const step = wf.steps.find(s => s.level === level);
                          const color = step?.action === 'approved' ? 'bg-emerald-500' : step?.action === 'rejected' ? 'bg-red-500' : step?.action === 'pending' ? 'bg-amber-500 animate-pulse' : 'bg-muted';
                          return (
                            <TooltipProvider key={level}>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <div className="flex items-center gap-1">
                                    <div className={`w-6 h-6 rounded-full ${color} flex items-center justify-center text-[10px] text-white font-bold`}>{i + 1}</div>
                                    {i < 3 && <ArrowRight className="w-3 h-3 text-muted-foreground" />}
                                  </div>
                                </TooltipTrigger>
                                <TooltipContent className="text-xs">
                                  <p className="font-bold">{getApprovalLabel(level)}</p>
                                  {step?.approverName && <p>{step.approverName}</p>}
                                  {step?.notes && <p className="text-muted-foreground">{step.notes}</p>}
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          );
                        })}
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══ PREDICTIVE ═══ */}
        <TabsContent value="predictive" className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-mono flex items-center gap-2"><Brain className="w-4 h-4" /> Análise Preditiva</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <Card className="p-3">
                  <div className="text-[10px] text-muted-foreground uppercase">Conclusão Estimada</div>
                  <div className="font-mono font-bold text-sm mt-1">{prediction.estimatedCompletionDate}</div>
                </Card>
                <Card className="p-3">
                  <div className="text-[10px] text-muted-foreground uppercase">Risco de Atraso</div>
                  <div className={`font-mono font-bold text-lg mt-1 ${prediction.delayRisk > 50 ? 'text-red-600' : prediction.delayRisk > 25 ? 'text-amber-600' : 'text-emerald-600'}`}>{prediction.delayRisk}%</div>
                  <Progress value={prediction.delayRisk} className="h-1 mt-1" />
                </Card>
                <Card className="p-3">
                  <div className="text-[10px] text-muted-foreground uppercase">Risco Custo</div>
                  <div className={`font-mono font-bold text-lg mt-1 ${prediction.costOverrunRisk > 50 ? 'text-red-600' : prediction.costOverrunRisk > 25 ? 'text-amber-600' : 'text-emerald-600'}`}>{prediction.costOverrunRisk}%</div>
                  <Progress value={prediction.costOverrunRisk} className="h-1 mt-1" />
                </Card>
                <Card className="p-3">
                  <div className="text-[10px] text-muted-foreground uppercase">Confiança</div>
                  <div className="font-mono font-bold text-lg mt-1 text-primary">{prediction.confidence}%</div>
                  <Progress value={prediction.confidence} className="h-1 mt-1" />
                </Card>
              </div>

              <Card className={`p-4 ${prediction.delayRisk > 50 ? 'border-red-500/50 bg-red-500/5' : prediction.delayRisk > 25 ? 'border-amber-500/50 bg-amber-500/5' : 'border-emerald-500/50 bg-emerald-500/5'}`}>
                <div className="flex items-start gap-3">
                  <Cpu className="w-5 h-5 mt-0.5 text-primary" />
                  <div>
                    <h4 className="font-medium text-sm mb-1">Recomendação do Sistema</h4>
                    <p className="text-xs text-muted-foreground">{prediction.recommendation}</p>
                  </div>
                </div>
              </Card>

              <div className="grid grid-cols-2 gap-3">
                <Card className="p-3">
                  <div className="text-[10px] text-muted-foreground uppercase mb-2">Indicadores Avançados</div>
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between"><span>TCPI (To-Complete):</span><span className="font-mono font-bold">{(evm.tcpi ?? 0).toFixed(2)}</span></div>
                    <div className="flex justify-between"><span>VAC:</span><span className={`font-mono font-bold ${evm.vac >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{fmtCurrency(evm.vac)}</span></div>
                    <div className="flex justify-between"><span>ETC:</span><span className="font-mono font-bold">{fmtCurrency(evm.etc)}</span></div>
                    <div className="flex justify-between"><span>EAC:</span><span className="font-mono font-bold">{fmtCurrency(evm.eac)}</span></div>
                  </div>
                </Card>
                <Card className="p-3">
                  <div className="text-[10px] text-muted-foreground uppercase mb-2">Dados do Modelo</div>
                  <div className="space-y-1.5 text-xs text-muted-foreground">
                    <div className="flex justify-between"><span>Registros de execução:</span><span className="font-mono">{executionRecords.length}</span></div>
                    <div className="flex justify-between"><span>Dias com dados:</span><span className="font-mono">{new Set(executionRecords.map(r => r.date)).size}</span></div>
                    <div className="flex justify-between"><span>Metros executados:</span><span className="font-mono">{fmtN(metrics.totalExecutedMeters)}</span></div>
                    <div className="flex justify-between"><span>Ocorrências abertas:</span><span className="font-mono">{metrics.openOccurrences}</span></div>
                  </div>
                </Card>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
