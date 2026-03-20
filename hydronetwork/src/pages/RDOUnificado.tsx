/**
 * RDO Unificado v2.0 — Centro de Integração Orquestrador + Medição & Curva S
 * Baseado em RDOHydro com tabs extras de Medição Mensal e Curva S
 * Conecta todos os módulos: Trechos, Gantt, Custos, Mapa, Simulações, LPS
 */
import { useState, useMemo, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  ResponsiveContainer, Tooltip as RTooltip, Legend, PieChart, Pie, Cell,
} from 'recharts';
import {
  ClipboardList, Plus, Trash2, FileText, BarChart3, Calendar, TrendingUp,
  DollarSign, Droplets, CloudRain, Sun, Cloud, CloudLightning, Target,
  CheckCircle2, Download, Users, Package, Truck, Wrench, Thermometer,
  Eye, Edit, Search, Filter, Play, Database, Zap, RotateCcw, Map,
  Layers, Link2, Bell, Activity, ExternalLink, RefreshCw, Settings,
  Upload, AlertTriangle, Clock, Waves, Shield, Building, Globe,
  Calculator, Ruler,
} from 'lucide-react';
import {
  type RDO, type ExecutedService, type SegmentProgress, type FinancialEntry,
  type RDOStatus, type SystemType, type ClimaCond, type DashboardMetrics,
  generateId, saveRDOs, loadRDOs, deleteRDO, validateRDO,
  calculateDashboardMetrics, getStatusColor, getStatusLabel, exportRDOsToCSV,
  DEFAULT_SERVICES, FINANCIAL_CATEGORIES, saveFinancials, loadFinancials, createSampleRDOs,
  exportRDOToPDF,
} from '@/lib/engines/rdoEngine';
import { IntegrationDashboard } from '@/components/rdo/IntegrationDashboard';
import { RDOExecutionForm } from '@/components/rdo/RDOExecutionForm';
import { useProjectStore, loadDemoProject } from '@/store/useProjectStore';
import { eventBus, EVENTS } from '@/lib/engines/eventBus';
import {
  loadAlerts, loadOccurrences, loadExecutionRecords,
  exportRDOToTXT, exportQuantitativosCSV,
  gerarMedicoesMensais, gerarCurvaS,
  type IntegrationAlert, type Occurrence,
  type MedicaoMensal, type CurvaSPonto,
} from '@/lib/engines/rdoIntegration';
import { gerarCronogramaPadrao, type Task } from '@/lib/engines/projectSchedule';

const fmt = (n: number, d = 1) => (n ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtCurrency = (n: number) => (n ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const CLIMA_ICONS: Record<ClimaCond, React.ReactNode> = {
  bom: <Sun className="w-4 h-4 text-amber-500" />,
  nublado: <Cloud className="w-4 h-4 text-muted-foreground" />,
  chuva: <CloudRain className="w-4 h-4 text-blue-500" />,
  impraticavel: <CloudLightning className="w-4 h-4 text-destructive" />,
};

function generateMonths(start: string, count: number): string[] {
  const months: string[] = [];
  const [y, m] = start.split('-').map(Number);
  for (let i = 0; i < count; i++) {
    const date = new Date(y, m - 1 + i, 1);
    months.push(
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
    );
  }
  return months;
}

// ══════════════════════════════════════════════════════════════
// MAIN PAGE
// ══════════════════════════════════════════════════════════════
export default function RDOUnificado() {
  const navigate = useNavigate();
  const { trechosCalculados, dadosBrutos, resumo, config } = useProjectStore();
  const trechos = trechosCalculados.length > 0 ? trechosCalculados : dadosBrutos;

  const [rdos, setRdos] = useState<RDO[]>(() => loadRDOs());
  const [financials, setFinancials] = useState<FinancialEntry[]>(() => loadFinancials());
  const [activeTab, setActiveTab] = useState('integracao');
  const [showNewRDO, setShowNewRDO] = useState(false);
  const [showNewFinancial, setShowNewFinancial] = useState(false);
  const [selectedRDO, setSelectedRDO] = useState<RDO | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [tasks, setTasks] = useState<Task[]>(() => gerarCronogramaPadrao('Obra Principal', 500));

  // Load data from other modules
  const alerts = loadAlerts();
  const occurrences = loadOccurrences();
  const execRecords = loadExecutionRecords();

  const metrics = useMemo(() => calculateDashboardMetrics(rdos), [rdos]);
  const unreadAlerts = alerts.filter(a => !a.read).length;
  const openOccurrences = occurrences.filter(o => o.status !== 'resolved').length;

  const updateRDOs = useCallback((newRDOs: RDO[]) => {
    setRdos(newRDOs);
    saveRDOs(newRDOs);
  }, []);

  const handleLoadSample = useCallback(() => {
    const sample = createSampleRDOs();
    updateRDOs(sample);
    toast.success(`${sample.length} RDOs de exemplo carregados!`);
  }, [updateRDOs]);

  const handleDeleteRDO = useCallback((id: string) => {
    updateRDOs(deleteRDO(rdos, id));
    toast.info('RDO removido');
  }, [rdos, updateRDOs]);

  const handleExportCSV = useCallback(() => {
    const csv = exportRDOsToCSV(rdos);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `rdo_unificado_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('CSV exportado!');
  }, [rdos]);

  const handleExportTXT = useCallback(() => {
    if (rdos.length === 0) { toast.error('Nenhum RDO para exportar'); return; }
    const rdo = selectedRDO || rdos[0];
    const txt = exportRDOToTXT(rdo, execRecords);
    const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `RDO_${rdo.date}_${rdo.projectName.replace(/\s+/g, '_')}.txt`;
    a.click();
    toast.success('TXT exportado (formatado para Excel)');
  }, [rdos, selectedRDO, execRecords]);

  const handleExportQuantitativos = useCallback(() => {
    if (trechos.length === 0) { toast.error('Nenhum trecho disponivel'); return; }
    const csv = exportQuantitativosCSV(trechos);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `quantitativos_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    toast.success('Quantitativos exportados!');
  }, [trechos]);

  const handleStatusChange = useCallback((id: string, newStatus: RDOStatus) => {
    const updated = rdos.map(r => r.id === id ? { ...r, status: newStatus, updatedAt: new Date().toISOString() } : r);
    updateRDOs(updated);
    toast.success(`RDO ${getStatusLabel(newStatus)}`);
  }, [rdos, updateRDOs]);

  const filteredRDOs = useMemo(() => {
    let data = rdos;
    if (searchTerm) {
      const s = searchTerm.toLowerCase();
      data = data.filter(r => r.projectName.toLowerCase().includes(s) || r.date.includes(s) || (r.responsavel || '').toLowerCase().includes(s));
    }
    if (filterStatus !== 'all') data = data.filter(r => r.status === filterStatus);
    return data.sort((a, b) => b.date.localeCompare(a.date));
  }, [rdos, searchTerm, filterStatus]);

  // ===================== MEDICAO DATA =====================================
  const medicoes = useMemo<MedicaoMensal[]>(() => {
    const now = new Date();
    const startMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const extensao = trechosCalculados.reduce((s, t) => s + (t.extensao ?? 0), 0);
    const custo = extensao * 350; // estimativa R$/m
    const meses = generateMonths(startMonth, 12);
    return gerarMedicoesMensais(extensao || 1000, custo || 350000, meses);
  }, [trechosCalculados]);

  // ===================== CURVA S DATA =====================================
  const curvaS = useMemo<CurvaSPonto[]>(() => {
    return gerarCurvaS(medicoes, 12, 'scurve');
  }, [medicoes]);

  return (
    <SidebarLayout
      title="RDO Unificado — Centro de Integracao"
      actions={
        <div className="flex items-center gap-2 flex-wrap">
          {/* Quick nav buttons */}
          <Button variant="outline" size="sm" className="gap-1.5 text-xs" onClick={() => navigate('/edicao-trechos')}>
            <Edit className="w-3 h-3" /> Trechos
          </Button>
          <Button variant="outline" size="sm" className="gap-1.5 text-xs" onClick={() => navigate('/cronograma-obras')}>
            <Calendar className="w-3 h-3" /> Cronograma
          </Button>
          <Button variant="outline" size="sm" className="gap-1.5 text-xs" onClick={() => navigate('/motor-custos')}>
            <DollarSign className="w-3 h-3" /> Custos
          </Button>
          <Button variant="outline" size="sm" className="gap-1.5 text-xs" onClick={() => navigate('/mapa')}>
            <Map className="w-3 h-3" /> Mapa
          </Button>

          <Separator orientation="vertical" className="h-6" />

          {rdos.length === 0 && (
            <Button variant="outline" size="sm" onClick={handleLoadSample} className="gap-1.5">
              <Database className="w-3.5 h-3.5" /> Exemplo
            </Button>
          )}
          <Button size="sm" onClick={() => setShowNewRDO(true)} className="gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90">
            <Plus className="w-3.5 h-3.5" /> Novo RDO
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Summary strip */}
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
          <Card className="p-3 border-primary/30 bg-primary/5">
            <div className="flex items-center gap-4 flex-wrap text-xs font-medium">
              <span><strong>{rdos.length}</strong> RDOs</span>
              <Separator orientation="vertical" className="h-4" />
              <span><strong>{trechos.length}</strong> Trechos</span>
              <Separator orientation="vertical" className="h-4" />
              <span><strong>{fmt(metrics.totalExecuted, 0)}</strong> / {fmt(metrics.totalPlanned, 0)} m executados</span>
              <Separator orientation="vertical" className="h-4" />
              <Progress value={metrics.progressPercent} className="h-1.5 w-24" />
              <span className="font-bold">{fmt(metrics.progressPercent, 1)}%</span>
              <Separator orientation="vertical" className="h-4" />
              {unreadAlerts > 0 && (
                <Badge variant="destructive" className="text-[10px] gap-1">
                  <Bell className="w-3 h-3" /> {unreadAlerts} alertas
                </Badge>
              )}
              {openOccurrences > 0 && (
                <Badge variant="outline" className="text-[10px] gap-1 border-amber-500 text-amber-600">
                  <AlertTriangle className="w-3 h-3" /> {openOccurrences} ocorrencias
                </Badge>
              )}
            </div>
          </Card>
        </motion.div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="w-full justify-start overflow-x-auto">
            <TabsTrigger value="integracao" className="gap-1.5 text-xs">
              <Layers className="w-3.5 h-3.5" /> Integracao
            </TabsTrigger>
            <TabsTrigger value="execucao" className="gap-1.5 text-xs">
              <Play className="w-3.5 h-3.5" /> Registro Diario
            </TabsTrigger>
            <TabsTrigger value="dashboard" className="gap-1.5 text-xs">
              <BarChart3 className="w-3.5 h-3.5" /> Dashboard
            </TabsTrigger>
            <TabsTrigger value="lista" className="gap-1.5 text-xs">
              <ClipboardList className="w-3.5 h-3.5" /> RDOs
            </TabsTrigger>
            <TabsTrigger value="ocorrencias" className="gap-1.5 text-xs">
              <AlertTriangle className="w-3.5 h-3.5" /> Ocorrencias
              {openOccurrences > 0 && <Badge variant="outline" className="ml-1 text-[9px] h-4 px-1">{openOccurrences}</Badge>}
            </TabsTrigger>
            <TabsTrigger value="financeiro" className="gap-1.5 text-xs">
              <DollarSign className="w-3.5 h-3.5" /> Financeiro
            </TabsTrigger>
            <TabsTrigger value="medicao" className="gap-1.5 text-xs">
              <Ruler className="w-3.5 h-3.5" /> Medicao
            </TabsTrigger>
            <TabsTrigger value="curvas" className="gap-1.5 text-xs">
              <TrendingUp className="w-3.5 h-3.5" /> Curva S
            </TabsTrigger>
            <TabsTrigger value="exportar" className="gap-1.5 text-xs">
              <Download className="w-3.5 h-3.5" /> Exportar
            </TabsTrigger>
          </TabsList>

          {/* === INTEGRACAO === */}
          <TabsContent value="integracao">
            <IntegrationDashboard rdos={rdos} tasks={tasks} />
          </TabsContent>

          {/* === REGISTRO DIARIO === */}
          <TabsContent value="execucao">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Play className="w-4 h-4" /> Registro de Execucao — {new Date().toLocaleDateString('pt-BR')}
                </CardTitle>
                <CardDescription className="text-xs">
                  Registre servicos, equipe, equipamentos e materiais. Os dados serao sincronizados automaticamente com todos os modulos.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <RDOExecutionForm
                  rdoId={generateId()}
                  date={new Date().toISOString().split('T')[0]}
                  onSave={(records) => {
                    toast.success(`${records.length} registros sincronizados com sucesso`);
                  }}
                />
              </CardContent>
            </Card>
          </TabsContent>

          {/* === DASHBOARD === */}
          <TabsContent value="dashboard">
            {rdos.length === 0 ? (
              <WelcomeRDO onLoadSample={handleLoadSample} onNewRDO={() => setShowNewRDO(true)} />
            ) : (
              <DashboardView metrics={metrics} rdos={rdos} financials={financials} />
            )}
          </TabsContent>

          {/* === LISTA RDOs === */}
          <TabsContent value="lista">
            <RDOListView
              rdos={filteredRDOs}
              totalRdos={rdos.length}
              searchTerm={searchTerm}
              setSearchTerm={setSearchTerm}
              filterStatus={filterStatus}
              setFilterStatus={setFilterStatus}
              onStatusChange={handleStatusChange}
              onView={setSelectedRDO}
              onDelete={handleDeleteRDO}
            />
          </TabsContent>

          {/* === OCORRENCIAS === */}
          <TabsContent value="ocorrencias">
            <OccurrencesView occurrences={occurrences} />
          </TabsContent>

          {/* === FINANCEIRO === */}
          <TabsContent value="financeiro">
            <FinancialView financials={financials} setFinancials={(f) => { setFinancials(f); saveFinancials(f); }} onShowAdd={() => setShowNewFinancial(true)} />
          </TabsContent>

          {/* === MEDICAO === */}
          <TabsContent value="medicao" className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Ruler className="w-4 h-4" /> Boletim de Medicao Mensal
                </CardTitle>
                <CardDescription className="text-xs">
                  12 meses de medicoes geradas a partir da extensao total dos trechos ({fmt(trechosCalculados.reduce((s, t) => s + (t.extensao ?? 0), 0), 0)} m)
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="border rounded-md overflow-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Mes</TableHead>
                        <TableHead className="text-xs text-center">Med#</TableHead>
                        <TableHead className="text-xs text-right">Metros</TableHead>
                        <TableHead className="text-xs text-right">Acum (m)</TableHead>
                        <TableHead className="text-xs text-right">% Exec</TableHead>
                        <TableHead className="text-xs text-right">Valor (R$)</TableHead>
                        <TableHead className="text-xs text-right">Val Acum (R$)</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {medicoes.map(m => (
                        <TableRow key={m.mesRef} className="hover:bg-muted/50">
                          <TableCell className="font-mono text-xs">{m.mesRef}</TableCell>
                          <TableCell className="text-xs text-center">{m.numMedicao}</TableCell>
                          <TableCell className="text-xs text-right font-mono">{fmt(m.metrosExecutados)}</TableCell>
                          <TableCell className="text-xs text-right font-mono">{fmt(m.metrosAcumulados)}</TableCell>
                          <TableCell className="text-xs text-right">
                            <Badge variant={m.percentExec > 0 ? 'default' : 'secondary'} className="text-[10px]">
                              {fmt(m.percentExec)}%
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-right font-mono">{(m.valorMedido ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</TableCell>
                          <TableCell className="text-xs text-right font-mono">{(m.valorAcumulado ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* === CURVA S === */}
          <TabsContent value="curvas" className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <TrendingUp className="w-4 h-4" /> Curva S — Planejado vs Executado
                </CardTitle>
                <CardDescription className="text-xs">
                  Curva de avanço fisico acumulado com distribuicao S-curve sobre 12 meses
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-[350px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={curvaS} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                      <XAxis
                        dataKey="mesRef"
                        tick={{ fontSize: 10, fontFamily: 'monospace' }}
                      />
                      <YAxis
                        tick={{ fontSize: 10, fontFamily: 'monospace' }}
                        domain={[0, 100]}
                        unit="%"
                      />
                      <RTooltip
                        contentStyle={{ fontSize: 11, fontFamily: 'monospace', background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}
                        formatter={(value: number) => [`${(value ?? 0).toFixed(1)}%`]}
                      />
                      <Area
                        type="monotone"
                        dataKey="planejado"
                        name="Planejado"
                        stroke="hsl(var(--muted-foreground))"
                        fill="hsl(var(--muted))"
                        fillOpacity={0.3}
                        strokeDasharray="5 5"
                        strokeWidth={2}
                      />
                      <Area
                        type="monotone"
                        dataKey="executado"
                        name="Executado"
                        stroke="hsl(var(--primary))"
                        fill="hsl(var(--primary))"
                        fillOpacity={0.15}
                        strokeWidth={2}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                {/* Legend */}
                <div className="flex items-center justify-center gap-6 mt-3 text-xs font-mono text-muted-foreground">
                  <div className="flex items-center gap-1">
                    <div className="w-4 h-[2px] border-t-2 border-dashed border-muted-foreground" />
                    Planejado
                  </div>
                  <div className="flex items-center gap-1">
                    <div className="w-4 h-[2px] bg-primary" />
                    Executado
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* === EXPORTAR === */}
          <TabsContent value="exportar">
            <ExportView
              onExportCSV={handleExportCSV}
              onExportTXT={handleExportTXT}
              onExportQuantitativos={handleExportQuantitativos}
              onExportPDF={() => {
                if (selectedRDO) exportRDOToPDF(selectedRDO);
                else if (rdos.length > 0) { exportRDOToPDF(rdos[0]); toast.info('Exportando RDO mais recente'); }
                else toast.error('Nenhum RDO disponivel');
              }}
              hasRDOs={rdos.length > 0}
              hasTrechos={trechos.length > 0}
            />
          </TabsContent>
        </Tabs>
      </div>

      {/* New RDO Dialog */}
      <NewRDODialog open={showNewRDO} onOpenChange={setShowNewRDO} onSave={(rdo) => { updateRDOs([...rdos, rdo]); setShowNewRDO(false); toast.success('RDO criado!'); }} />

      {/* New Financial Dialog */}
      <NewFinancialDialog open={showNewFinancial} onOpenChange={setShowNewFinancial} onSave={(entry) => {
        const updated = [...financials, entry];
        setFinancials(updated); saveFinancials(updated); setShowNewFinancial(false); toast.success('Lancamento adicionado!');
      }} />

      {/* RDO Detail Dialog */}
      {selectedRDO && (
        <Dialog open={!!selectedRDO} onOpenChange={() => setSelectedRDO(null)}>
          <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <FileText className="w-5 h-5" /> RDO — {selectedRDO.date}
              </DialogTitle>
            </DialogHeader>
            <RDODetailView rdo={selectedRDO} />
            <div className="flex justify-end gap-2 mt-4">
              <Button variant="outline" size="sm" className="gap-1.5" onClick={() => { exportRDOToPDF(selectedRDO); }}>
                <FileText className="w-3.5 h-3.5" /> Exportar PDF
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </SidebarLayout>
  );
}

// ══════════════════════════════════════════════════════════════
// WELCOME
// ══════════════════════════════════════════════════════════════
function WelcomeRDO({ onLoadSample, onNewRDO }: { onLoadSample: () => void; onNewRDO: () => void }) {
  const navigate = useNavigate();

  return (
    <div className="space-y-6">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <Card className="p-8 text-center bg-gradient-to-br from-primary/5 to-accent/5 border-primary/20">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-primary flex items-center justify-center mb-4">
            <Layers className="w-8 h-8 text-primary-foreground" />
          </div>
          <h2 className="text-2xl font-bold mb-2">RDO Unificado — Centro de Integracao</h2>
          <p className="text-muted-foreground max-w-lg mx-auto">
            Plataforma unificada que conecta todos os modulos: Edicao por Trechos, Cronograma Gantt, Motor de Custos, Mapa Interativo, Simulacoes, Medicao Mensal, Curva S e sistemas externos (QGIS, LPS).
          </p>
        </Card>
      </motion.div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <Card className="p-4 hover:border-primary/50 transition-colors cursor-pointer group" onClick={onNewRDO}>
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center mb-3 group-hover:bg-primary/20 transition-colors">
              <Plus className="w-5 h-5 text-primary" />
            </div>
            <h3 className="font-semibold text-sm mb-1">Novo RDO</h3>
            <p className="text-[10px] text-muted-foreground">Registre servicos, equipe e ocorrencias do dia</p>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
          <Card className="p-4 hover:border-primary/50 transition-colors cursor-pointer group" onClick={() => navigate('/edicao-trechos')}>
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center mb-3 group-hover:bg-blue-500/20 transition-colors">
              <Edit className="w-5 h-5 text-blue-500" />
            </div>
            <h3 className="font-semibold text-sm mb-1">Edicao por Trechos</h3>
            <p className="text-[10px] text-muted-foreground">Edite parametros tecnicos de cada trecho</p>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
          <Card className="p-4 hover:border-primary/50 transition-colors cursor-pointer group" onClick={() => navigate('/cronograma-obras')}>
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center mb-3 group-hover:bg-emerald-500/20 transition-colors">
              <Calendar className="w-5 h-5 text-emerald-500" />
            </div>
            <h3 className="font-semibold text-sm mb-1">Cronograma Gantt</h3>
            <p className="text-[10px] text-muted-foreground">Gerencie tarefas e dependencias</p>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
          <Card className="p-4 hover:border-primary/50 transition-colors cursor-pointer group" onClick={onLoadSample}>
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center mb-3 group-hover:bg-amber-500/20 transition-colors">
              <Database className="w-5 h-5 text-amber-500" />
            </div>
            <h3 className="font-semibold text-sm mb-1">Carregar Exemplo</h3>
            <p className="text-[10px] text-muted-foreground">Dados de demonstracao para explorar</p>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// RDO LIST VIEW
// ══════════════════════════════════════════════════════════════
function RDOListView({ rdos, totalRdos, searchTerm, setSearchTerm, filterStatus, setFilterStatus, onStatusChange, onView, onDelete }: {
  rdos: RDO[];
  totalRdos: number;
  searchTerm: string;
  setSearchTerm: (v: string) => void;
  filterStatus: string;
  setFilterStatus: (v: string) => void;
  onStatusChange: (id: string, status: RDOStatus) => void;
  onView: (rdo: RDO) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Buscar por projeto, data, responsavel..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="pl-9 h-9" />
        </div>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-[140px] h-9"><Filter className="w-3.5 h-3.5 mr-1.5" /><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            <SelectItem value="rascunho">Rascunho</SelectItem>
            <SelectItem value="enviado">Enviado</SelectItem>
            <SelectItem value="aprovado">Aprovado</SelectItem>
            <SelectItem value="rejeitado">Rejeitado</SelectItem>
          </SelectContent>
        </Select>
        <Badge variant="outline" className="h-9 px-3 text-xs">{rdos.length} / {totalRdos}</Badge>
      </div>

      {rdos.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          <ClipboardList className="w-10 h-10 mx-auto mb-2 opacity-30" />
          <p className="text-sm">Nenhum RDO encontrado</p>
        </Card>
      ) : (
        <Card className="overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="whitespace-nowrap">Data</TableHead>
                <TableHead>Projeto / Obra</TableHead>
                <TableHead>Responsavel</TableHead>
                <TableHead className="text-center">Servicos</TableHead>
                <TableHead className="text-center">Trechos</TableHead>
                <TableHead>Clima</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-24">Acoes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rdos.map(rdo => (
                <TableRow key={rdo.id} className="hover:bg-muted/50">
                  <TableCell className="font-mono text-xs whitespace-nowrap">{rdo.date}</TableCell>
                  <TableCell>
                    <div className="text-xs font-medium">{rdo.projectName}</div>
                    {rdo.obraName && <div className="text-[10px] text-muted-foreground">{rdo.obraName}</div>}
                  </TableCell>
                  <TableCell className="text-xs">{rdo.responsavel || '—'}</TableCell>
                  <TableCell className="text-center"><Badge variant="outline" className="text-[10px]">{rdo.services.length}</Badge></TableCell>
                  <TableCell className="text-center"><Badge variant="outline" className="text-[10px]">{rdo.segments.length}</Badge></TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      {rdo.climaManha && CLIMA_ICONS[rdo.climaManha]}
                      {rdo.climaTarde && CLIMA_ICONS[rdo.climaTarde]}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Select value={rdo.status} onValueChange={(v) => onStatusChange(rdo.id, v as RDOStatus)}>
                      <SelectTrigger className="h-7 text-[10px] w-[100px]" style={{ borderColor: getStatusColor(rdo.status) }}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="rascunho">Rascunho</SelectItem>
                        <SelectItem value="enviado">Enviado</SelectItem>
                        <SelectItem value="aprovado">Aprovado</SelectItem>
                        <SelectItem value="rejeitado">Rejeitado</SelectItem>
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => onView(rdo)}>
                        <Eye className="w-3.5 h-3.5" />
                      </Button>
                      <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-destructive hover:text-destructive" onClick={() => onDelete(rdo.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// OCCURRENCES VIEW
// ══════════════════════════════════════════════════════════════
function OccurrencesView({ occurrences }: { occurrences: Occurrence[] }) {
  const severityColors: Record<string, string> = {
    critical: 'bg-red-500',
    high: 'bg-orange-500',
    medium: 'bg-yellow-500',
    low: 'bg-blue-500',
  };

  const statusLabels: Record<string, string> = {
    open: 'Aberta',
    in_progress: 'Em Andamento',
    resolved: 'Resolvida',
    escalated: 'Escalada',
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" /> Ocorrencias Registradas
        </h3>
        <Badge variant="outline" className="text-xs">
          {occurrences.filter(o => o.status !== 'resolved').length} abertas
        </Badge>
      </div>

      {occurrences.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          <CheckCircle2 className="w-10 h-10 mx-auto mb-2 opacity-30" />
          <p className="text-sm">Nenhuma ocorrencia registrada</p>
        </Card>
      ) : (
        <div className="space-y-2">
          {occurrences.map(occ => (
            <Card key={occ.id} className={`p-3 ${occ.status === 'resolved' ? 'opacity-60' : ''}`}>
              <div className="flex items-start gap-3">
                <div className={`w-3 h-3 rounded-full mt-1 ${severityColors[occ.severity]}`} />
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-sm">{occ.title}</span>
                    <Badge variant="outline" className="text-[10px]">{statusLabels[occ.status]}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{occ.description}</p>
                  <div className="flex items-center gap-3 mt-2 text-[10px] text-muted-foreground">
                    <span>{occ.date}</span>
                    <span className="capitalize">{occ.type}</span>
                    {occ.impactDays && <span className="text-amber-600">+{occ.impactDays} dias</span>}
                    {occ.impactCost && <span className="text-red-600">+{fmtCurrency(occ.impactCost)}</span>}
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// EXPORT VIEW
// ══════════════════════════════════════════════════════════════
function ExportView({ onExportCSV, onExportTXT, onExportQuantitativos, onExportPDF, hasRDOs, hasTrechos }: {
  onExportCSV: () => void;
  onExportTXT: () => void;
  onExportQuantitativos: () => void;
  onExportPDF: () => void;
  hasRDOs: boolean;
  hasTrechos: boolean;
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      <Card className="p-4">
        <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center mb-3">
          <FileText className="w-5 h-5 text-emerald-500" />
        </div>
        <h4 className="font-medium text-sm mb-1">RDO em CSV</h4>
        <p className="text-[10px] text-muted-foreground mb-3">Lista de RDOs em formato CSV</p>
        <Button size="sm" variant="outline" className="w-full gap-1.5" onClick={onExportCSV} disabled={!hasRDOs}>
          <Download className="w-3.5 h-3.5" /> Exportar
        </Button>
      </Card>

      <Card className="p-4">
        <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center mb-3">
          <FileText className="w-5 h-5 text-blue-500" />
        </div>
        <h4 className="font-medium text-sm mb-1">RDO em TXT</h4>
        <p className="text-[10px] text-muted-foreground mb-3">Formatado para Excel com separadores</p>
        <Button size="sm" variant="outline" className="w-full gap-1.5" onClick={onExportTXT} disabled={!hasRDOs}>
          <Download className="w-3.5 h-3.5" /> Exportar
        </Button>
      </Card>

      <Card className="p-4">
        <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center mb-3">
          <Calculator className="w-5 h-5 text-amber-500" />
        </div>
        <h4 className="font-medium text-sm mb-1">Quantitativos</h4>
        <p className="text-[10px] text-muted-foreground mb-3">Escavacao, reaterro, pavimento por trecho</p>
        <Button size="sm" variant="outline" className="w-full gap-1.5" onClick={onExportQuantitativos} disabled={!hasTrechos}>
          <Download className="w-3.5 h-3.5" /> Exportar
        </Button>
      </Card>

      <Card className="p-4">
        <div className="w-10 h-10 rounded-xl bg-red-500/10 flex items-center justify-center mb-3">
          <FileText className="w-5 h-5 text-red-500" />
        </div>
        <h4 className="font-medium text-sm mb-1">RDO em PDF</h4>
        <p className="text-[10px] text-muted-foreground mb-3">Relatorio completo para impressao</p>
        <Button size="sm" variant="outline" className="w-full gap-1.5" onClick={onExportPDF} disabled={!hasRDOs}>
          <Download className="w-3.5 h-3.5" /> Exportar
        </Button>
      </Card>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// DASHBOARD VIEW
// ══════════════════════════════════════════════════════════════
function DashboardView({ metrics, rdos, financials }: { metrics: DashboardMetrics; rdos: RDO[]; financials: FinancialEntry[] }) {
  const progressData = [
    { name: 'Agua', value: metrics.aguaProgress.percent, color: 'hsl(217, 91%, 60%)' },
    { name: 'Esgoto', value: metrics.esgotoProgress.percent, color: 'hsl(142, 71%, 45%)' },
    { name: 'Drenagem', value: metrics.drenagemProgress.percent, color: 'hsl(45, 93%, 47%)' },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="p-3">
          <div className="text-xs text-muted-foreground">Total Planejado</div>
          <div className="text-xl font-bold font-mono">{fmt(metrics.totalPlanned, 0)} m</div>
        </Card>
        <Card className="p-3">
          <div className="text-xs text-muted-foreground">Executado</div>
          <div className="text-xl font-bold font-mono text-primary">{fmt(metrics.totalExecuted, 0)} m</div>
        </Card>
        <Card className="p-3">
          <div className="text-xs text-muted-foreground">Restante</div>
          <div className="text-xl font-bold font-mono">{fmt(metrics.remaining, 0)} m</div>
        </Card>
        <Card className="p-3">
          <div className="text-xs text-muted-foreground">Progresso</div>
          <div className="text-xl font-bold font-mono">{fmt(metrics.progressPercent, 1)}%</div>
          <Progress value={metrics.progressPercent} className="h-1 mt-1" />
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="p-4">
          <h4 className="text-sm font-medium mb-3 flex items-center gap-2">
            <BarChart3 className="w-4 h-4" /> Progresso por Sistema
          </h4>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={progressData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                <YAxis tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" domain={[0, 100]} />
                <RTooltip
                  contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}
                  formatter={(v: number) => `${(v ?? 0).toFixed(1)}%`}
                />
                <Bar dataKey="value" name="% Concluido" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4">
          <h4 className="text-sm font-medium mb-3 flex items-center gap-2">
            <Target className="w-4 h-4" /> Distribuicao
          </h4>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={progressData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={70}
                  paddingAngle={2}
                  dataKey="value"
                  nameKey="name"
                >
                  {progressData.map((entry, index) => (
                    <Cell key={index} fill={entry.color} />
                  ))}
                </Pie>
                <RTooltip
                  contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}
                  formatter={(v: number) => `${(v ?? 0).toFixed(1)}%`}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// FINANCIAL VIEW
// ══════════════════════════════════════════════════════════════
function FinancialView({ financials, setFinancials, onShowAdd }: { financials: FinancialEntry[]; setFinancials: (f: FinancialEntry[]) => void; onShowAdd: () => void }) {
  const totalDespesas = financials.filter(f => f.type === 'despesa').reduce((s, f) => s + f.value, 0);
  const totalReceitas = financials.filter(f => f.type === 'receita').reduce((s, f) => s + f.value, 0);
  const saldo = totalReceitas - totalDespesas;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">Controle Financeiro</h3>
        <Button size="sm" variant="outline" className="gap-1.5" onClick={onShowAdd}>
          <Plus className="w-3.5 h-3.5" /> Lancamento
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Card className="p-3">
          <div className="text-xs text-muted-foreground">Receitas</div>
          <div className="text-lg font-bold text-emerald-600 font-mono">{fmtCurrency(totalReceitas)}</div>
        </Card>
        <Card className="p-3">
          <div className="text-xs text-muted-foreground">Despesas</div>
          <div className="text-lg font-bold text-red-600 font-mono">{fmtCurrency(totalDespesas)}</div>
        </Card>
        <Card className="p-3">
          <div className="text-xs text-muted-foreground">Saldo</div>
          <div className={`text-lg font-bold font-mono ${saldo >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
            {fmtCurrency(saldo)}
          </div>
        </Card>
      </div>

      {financials.length > 0 && (
        <Card className="overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Categoria</TableHead>
                <TableHead>Descricao</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead className="w-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {financials.map(f => (
                <TableRow key={f.id}>
                  <TableCell className="font-mono text-xs">{f.date}</TableCell>
                  <TableCell className="text-xs">{f.category}</TableCell>
                  <TableCell className="text-xs">{f.description}</TableCell>
                  <TableCell className={`text-right font-mono text-xs ${f.type === 'receita' ? 'text-emerald-600' : 'text-red-600'}`}>
                    {f.type === 'receita' ? '+' : '-'} {fmtCurrency(f.value)}
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="sm" className="h-6 w-6 p-0 text-destructive" onClick={() => setFinancials(financials.filter(x => x.id !== f.id))}>
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// NEW RDO DIALOG
// ══════════════════════════════════════════════════════════════
function NewRDODialog({ open, onOpenChange, onSave }: { open: boolean; onOpenChange: (v: boolean) => void; onSave: (rdo: RDO) => void }) {
  const [form, setForm] = useState({
    date: new Date().toISOString().split('T')[0],
    projectName: '',
    obraName: '',
    responsavel: '',
    climaManha: 'bom' as ClimaCond,
    climaTarde: 'bom' as ClimaCond,
    temperatura: 25,
  });

  const handleSave = () => {
    if (!form.projectName.trim()) { toast.error('Nome do projeto e obrigatorio'); return; }

    const rdo: RDO = {
      id: generateId(),
      projectId: 'proj-01',
      date: form.date,
      projectName: form.projectName,
      obraName: form.obraName,
      responsavel: form.responsavel,
      status: 'rascunho',
      climaManha: form.climaManha,
      climaTarde: form.climaTarde,
      temperatura: form.temperatura,
      services: [],
      segments: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    onSave(rdo);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Plus className="w-5 h-5" /> Novo RDO
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Data</Label>
              <Input type="date" value={form.date} onChange={e => setForm(p => ({ ...p, date: e.target.value }))} className="h-8 text-xs" />
            </div>
            <div>
              <Label className="text-xs">Temperatura (C)</Label>
              <Input type="number" value={form.temperatura} onChange={e => setForm(p => ({ ...p, temperatura: parseInt(e.target.value) || 0 }))} className="h-8 text-xs" />
            </div>
          </div>

          <div>
            <Label className="text-xs">Nome do Projeto *</Label>
            <Input value={form.projectName} onChange={e => setForm(p => ({ ...p, projectName: e.target.value }))} className="h-8 text-xs" placeholder="Rede Coletora - Setor Norte" />
          </div>

          <div>
            <Label className="text-xs">Nome da Obra</Label>
            <Input value={form.obraName} onChange={e => setForm(p => ({ ...p, obraName: e.target.value }))} className="h-8 text-xs" placeholder="Obra 2026-001" />
          </div>

          <div>
            <Label className="text-xs">Responsavel</Label>
            <Input value={form.responsavel} onChange={e => setForm(p => ({ ...p, responsavel: e.target.value }))} className="h-8 text-xs" placeholder="Eng. Silva" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Clima Manha</Label>
              <Select value={form.climaManha} onValueChange={v => setForm(p => ({ ...p, climaManha: v as ClimaCond }))}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="bom">Bom</SelectItem>
                  <SelectItem value="nublado">Nublado</SelectItem>
                  <SelectItem value="chuva">Chuva</SelectItem>
                  <SelectItem value="impraticavel">Impraticavel</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Clima Tarde</Label>
              <Select value={form.climaTarde} onValueChange={v => setForm(p => ({ ...p, climaTarde: v as ClimaCond }))}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="bom">Bom</SelectItem>
                  <SelectItem value="nublado">Nublado</SelectItem>
                  <SelectItem value="chuva">Chuva</SelectItem>
                  <SelectItem value="impraticavel">Impraticavel</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSave} className="gap-1">
            <CheckCircle2 className="w-4 h-4" /> Criar RDO
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ══════════════════════════════════════════════════════════════
// NEW FINANCIAL DIALOG
// ══════════════════════════════════════════════════════════════
function NewFinancialDialog({ open, onOpenChange, onSave }: { open: boolean; onOpenChange: (v: boolean) => void; onSave: (entry: FinancialEntry) => void }) {
  const [form, setForm] = useState({
    date: new Date().toISOString().split('T')[0],
    category: 'Materiais',
    description: '',
    value: 0,
    type: 'despesa' as 'despesa' | 'receita',
  });

  const handleSave = () => {
    if (!form.description.trim()) { toast.error('Descricao e obrigatoria'); return; }
    if (form.value <= 0) { toast.error('Valor deve ser maior que zero'); return; }

    onSave({
      id: generateId(),
      ...form,
    });

    setForm({ date: new Date().toISOString().split('T')[0], category: 'Materiais', description: '', value: 0, type: 'despesa' });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <DollarSign className="w-5 h-5" /> Novo Lancamento
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Data</Label>
              <Input type="date" value={form.date} onChange={e => setForm(p => ({ ...p, date: e.target.value }))} className="h-8 text-xs" />
            </div>
            <div>
              <Label className="text-xs">Tipo</Label>
              <Select value={form.type} onValueChange={v => setForm(p => ({ ...p, type: v as 'despesa' | 'receita' }))}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="despesa">Despesa</SelectItem>
                  <SelectItem value="receita">Receita</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label className="text-xs">Categoria</Label>
            <Select value={form.category} onValueChange={v => setForm(p => ({ ...p, category: v }))}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {FINANCIAL_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="text-xs">Descricao</Label>
            <Input value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} className="h-8 text-xs" placeholder="Compra de materiais" />
          </div>

          <div>
            <Label className="text-xs">Valor (R$)</Label>
            <Input type="number" min={0} step={0.01} value={form.value} onChange={e => setForm(p => ({ ...p, value: parseFloat(e.target.value) || 0 }))} className="h-8 text-xs font-mono" />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSave} className="gap-1">
            <CheckCircle2 className="w-4 h-4" /> Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ══════════════════════════════════════════════════════════════
// RDO DETAIL VIEW
// ══════════════════════════════════════════════════════════════
function RDODetailView({ rdo }: { rdo: RDO }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="p-2 rounded-lg bg-muted/30">
          <div className="text-[10px] text-muted-foreground uppercase">Projeto</div>
          <div className="font-medium text-xs">{rdo.projectName}</div>
        </div>
        <div className="p-2 rounded-lg bg-muted/30">
          <div className="text-[10px] text-muted-foreground uppercase">Obra</div>
          <div className="font-medium text-xs">{rdo.obraName || '—'}</div>
        </div>
        <div className="p-2 rounded-lg bg-muted/30">
          <div className="text-[10px] text-muted-foreground uppercase">Responsavel</div>
          <div className="font-medium text-xs">{rdo.responsavel || '—'}</div>
        </div>
        <div className="p-2 rounded-lg bg-muted/30">
          <div className="text-[10px] text-muted-foreground uppercase">Status</div>
          <Badge variant="outline" style={{ borderColor: getStatusColor(rdo.status) }} className="text-[10px]">
            {getStatusLabel(rdo.status)}
          </Badge>
        </div>
      </div>

      {rdo.services.length > 0 && (
        <div>
          <h4 className="text-xs font-medium mb-2">Servicos Executados</h4>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">Servico</TableHead>
                <TableHead className="text-xs text-right">Quantidade</TableHead>
                <TableHead className="text-xs">Unidade</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rdo.services.map(s => (
                <TableRow key={s.id}>
                  <TableCell className="text-xs">{s.serviceName}</TableCell>
                  <TableCell className="text-xs text-right font-mono">{fmt(s.quantity)}</TableCell>
                  <TableCell className="text-xs">{s.unit}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {rdo.segments.length > 0 && (
        <div>
          <h4 className="text-xs font-medium mb-2">Avanco de Trechos</h4>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">Trecho</TableHead>
                <TableHead className="text-xs">Sistema</TableHead>
                <TableHead className="text-xs text-right">Planejado</TableHead>
                <TableHead className="text-xs text-right">Hoje</TableHead>
                <TableHead className="text-xs text-right">%</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rdo.segments.map(s => {
                const pct = s.plannedTotal > 0 ? ((s.executedBefore + s.executedToday) / s.plannedTotal) * 100 : 0;
                return (
                  <TableRow key={s.id}>
                    <TableCell className="text-xs font-mono">{s.segmentName}</TableCell>
                    <TableCell className="text-xs capitalize">{s.system}</TableCell>
                    <TableCell className="text-xs text-right font-mono">{fmt(s.plannedTotal)}m</TableCell>
                    <TableCell className="text-xs text-right font-mono">{fmt(s.executedToday)}m</TableCell>
                    <TableCell className="text-xs text-right font-mono">{fmt(pct)}%</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {rdo.notes && (
        <div>
          <h4 className="text-xs font-medium mb-1">Observacoes</h4>
          <p className="text-xs text-muted-foreground bg-muted/30 p-2 rounded">{rdo.notes}</p>
        </div>
      )}

      {rdo.occurrences && (
        <div>
          <h4 className="text-xs font-medium mb-1">Ocorrencias</h4>
          <p className="text-xs text-red-600 bg-red-500/10 p-2 rounded">{rdo.occurrences}</p>
        </div>
      )}
    </div>
  );
}
