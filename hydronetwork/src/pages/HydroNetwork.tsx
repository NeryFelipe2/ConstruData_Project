import { useParams, useNavigate } from 'react-router-dom';
import { useCallback, useState, useMemo, useRef } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { SummaryCards } from '@/components/dashboard/SummaryCards';
import { DataTableView } from '@/components/dashboard/DataTableView';
import { ChartsView } from '@/components/dashboard/ChartsView';
import { ConfigPanel } from '@/components/dashboard/ConfigPanel';
import { HydraulicView } from '@/components/dashboard/HydraulicView';
import { LongitudinalProfile } from '@/components/dashboard/LongitudinalProfile';
import { NBRCompliancePanel } from '@/components/dashboard/NBRCompliancePanel';
import { LogViewer } from '@/components/dashboard/LogViewer';
import { useProcessingLog } from '@/hooks/useProcessingLog';
import { useProjectStore, setDadosBrutos, setConfig, processarCalculos, resetProject } from '@/store/useProjectStore';
import { parseCSVData, SAMPLE_CSV } from '@/lib/parsers/universalParser';
import { exportarExcel, exportarHTML } from '@/lib/engines/excelExport';
import { exportShapefile, exportGeoJSON } from '@/lib/engines/shapefileExport';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import type { TrechoRede } from '@/lib/engines/engineeringTypes';
import {
  Droplets, Calculator, DollarSign, Calendar, BarChart3,
  Play, FileSpreadsheet, FileText, Upload, CheckCircle, Wrench,
  Waves, Download, Plus, Search, Filter, Trash2, RotateCcw,
  ArrowRight, FileUp, Database, Zap, Eye, ChevronDown, ChevronUp,
  AlertTriangle, XCircle, MapPin, Ruler, TrendingDown, Settings2,
  HelpCircle, Layers, ArrowDownToLine
} from 'lucide-react';

const MODULE_TABS = [
  { id: 'esgoto', label: 'Rede de Esgoto', icon: Droplets },
  { id: 'perfil', label: 'Perfil Longitudinal', icon: TrendingDown },
  { id: 'hidraulica', label: 'Hidráulica (QEsg)', icon: Waves },
  { id: 'nbr', label: 'NBR 9649', icon: CheckCircle },
  { id: 'quantitativos', label: 'Quantitativos', icon: Calculator },
  { id: 'orcamento', label: 'Orçamento', icon: DollarSign },
  { id: 'cronograma', label: 'Cronograma', icon: Calendar },
  { id: 'trechos', label: 'Configuração', icon: Wrench },
  { id: 'graficos', label: 'Gráficos', icon: BarChart3 },
];

const MATERIALS = ['PVC', 'Concreto', 'PEAD', 'Ferro Fundido', 'FoFo', 'Manilha Cerâmica', 'Aço'];
const DNS_COMERCIAIS = [100, 150, 200, 250, 300, 350, 400, 500, 600, 800, 1000];

const HydroNetwork = () => {
  const { module } = useParams();
  const navigate = useNavigate();
  const activeTab = module || 'esgoto';
  const { logs, addLog, clearLogs } = useProcessingLog();
  const project = useProjectStore();
  const { dadosBrutos, trechosCalculados, resumo, config } = project;
  const hasData = dadosBrutos.length > 0;
  const hasCalcs = trechosCalculados.length > 0;

  // UI state
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [expandedRow, setExpandedRow] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // New trecho form state
  const [newTrecho, setNewTrecho] = useState<Partial<TrechoRede>>({
    montante: '', jusante: '', extensao: 50, dn: 0.150, material: 'PVC',
    cotaTerrenoMontante: 100, cotaTerrenoJusante: 99.5, cotaFundoMontante: 98.5,
    cotaFundoJusante: 98, profundidade: 1.5, declividade: 0.01, tipoAcessorio: 'PV',
    nomeRua: '', coordX: 0, coordY: 0, vazaoM3s: 0.005, diametroCalculado: 0.150,
  });

  const handleTabChange = (tab: string) => {
    navigate(`/hydronetwork/${tab}`, { replace: true });
  };

  const handleProcessar = useCallback(() => {
    processarCalculos(addLog);
    toast.success('Cálculos concluídos com sucesso!', { description: `${dadosBrutos.length} trechos processados` });
  }, [addLog, dadosBrutos.length]);

  const handleQuickLoad = useCallback(() => {
    clearLogs();
    addLog('INFO', 'Sistema', '📂 Carregando dados de exemplo...');
    const trechos = parseCSVData(SAMPLE_CSV, addLog);
    setDadosBrutos(trechos);
    toast.success(`${trechos.length} trechos carregados!`, { description: 'Dados de exemplo prontos para processamento' });
  }, [addLog, clearLogs]);

  const handleFileImport = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    clearLogs();
    addLog('INFO', 'Importação', `📂 Lendo arquivo: ${file.name}`);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      try {
        const trechos = parseCSVData(text, addLog);
        setDadosBrutos(trechos);
        toast.success(`${trechos.length} trechos importados de ${file.name}`);
      } catch (err) {
        toast.error('Erro ao importar arquivo');
        addLog('ERROR', 'Importação', `❌ ${err}`);
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [addLog, clearLogs]);

  const handleAddTrecho = useCallback(() => {
    const t: TrechoRede = {
      montante: newTrecho.montante || `PV-${dadosBrutos.length + 1}`,
      jusante: newTrecho.jusante || `PV-${dadosBrutos.length + 2}`,
      extensao: newTrecho.extensao || 50,
      dn: newTrecho.dn || 0.150,
      material: newTrecho.material || 'PVC',
      cotaTerrenoMontante: newTrecho.cotaTerrenoMontante || 100,
      cotaTerrenoJusante: newTrecho.cotaTerrenoJusante || 99.5,
      cotaFundoMontante: newTrecho.cotaFundoMontante || 98.5,
      cotaFundoJusante: newTrecho.cotaFundoJusante || 98,
      profundidade: newTrecho.profundidade || 1.5,
      declividade: newTrecho.declividade || 0.01,
      tipoAcessorio: newTrecho.tipoAcessorio || 'PV',
      nomeRua: newTrecho.nomeRua || '',
      coordX: newTrecho.coordX || 0,
      coordY: newTrecho.coordY || 0,
      vazaoM3s: newTrecho.vazaoM3s || 0.005,
      diametroCalculado: newTrecho.dn || 0.150,
    };
    setDadosBrutos([...dadosBrutos, t]);
    setShowAddDialog(false);
    toast.success(`Trecho ${t.montante}→${t.jusante} adicionado`);
    addLog('INFO', 'Manual', `➕ Trecho ${t.montante}→${t.jusante} adicionado manualmente`);
  }, [newTrecho, dadosBrutos, addLog]);

  const handleDeleteTrecho = useCallback((index: number) => {
    const t = dadosBrutos[index];
    const updated = dadosBrutos.filter((_, i) => i !== index);
    setDadosBrutos(updated);
    toast.info(`Trecho ${t.montante}→${t.jusante} removido`);
  }, [dadosBrutos]);

  const handleReset = useCallback(() => {
    resetProject();
    clearLogs();
    toast.info('Projeto resetado');
  }, [clearLogs]);

  const handleExportExcel = () => { if (resumo) { exportarExcel(trechosCalculados, resumo, config); toast.success('Excel exportado!'); } };
  const handleExportHTML = () => { if (resumo) { exportarHTML(trechosCalculados, resumo, config, logs); toast.success('HTML Dashboard exportado!'); } };
  const handleExportSHP = async () => {
    const data = trechosCalculados.length > 0 ? trechosCalculados : dadosBrutos;
    try { await exportShapefile(data); toast.success('Shapefile (ZIP) exportado!'); } catch { exportGeoJSON(data); toast.error('Erro SHP, exportado como GeoJSON'); }
  };
  const handleExportGeoJSON = () => { const data = trechosCalculados.length > 0 ? trechosCalculados : dadosBrutos; exportGeoJSON(data); toast.success('GeoJSON exportado!'); };

  // Filtered data
  const filteredTrechos = useMemo(() => {
    let data = hasCalcs ? trechosCalculados : dadosBrutos;
    if (searchTerm) {
      const s = searchTerm.toLowerCase();
      data = data.filter(t =>
        t.montante.toLowerCase().includes(s) || t.jusante.toLowerCase().includes(s) ||
        t.nomeRua.toLowerCase().includes(s) || t.material.toLowerCase().includes(s)
      );
    }
    if (filterStatus !== 'all' && hasCalcs) {
      data = data.filter(t => 'status' in t && (t as any).status === filterStatus);
    }
    return data;
  }, [hasCalcs, trechosCalculados, dadosBrutos, searchTerm, filterStatus]);

  // Progress steps
  const steps = [
    { label: 'Importar Dados', done: hasData, icon: Upload },
    { label: 'Processar Cálculos', done: hasCalcs, icon: Zap },
    { label: 'Verificar Hidráulica', done: hasCalcs, icon: Waves },
    { label: 'Exportar Resultados', done: false, icon: Download },
  ];
  const currentStep = hasCalcs ? 2 : hasData ? 1 : 0;
  const progressPercent = (currentStep / (steps.length - 1)) * 100;

  return (
    <SidebarLayout
      title="QEsg — Rede de Esgoto"
      actions={
        <div className="flex items-center gap-2 flex-wrap">
          <input ref={fileInputRef} type="file" accept=".csv,.txt,.xlsx,.xls" className="hidden" onChange={handleFileImport} />
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} className="gap-1.5">
                  <FileUp className="w-3.5 h-3.5" /> Importar
                </Button>
              </TooltipTrigger>
              <TooltipContent>Importar CSV, XLSX ou TXT</TooltipContent>
            </Tooltip>

            {!hasData && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="outline" size="sm" onClick={handleQuickLoad} className="gap-1.5">
                    <Database className="w-3.5 h-3.5" /> Exemplo
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Carregar dados de exemplo</TooltipContent>
              </Tooltip>
            )}

            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="outline" size="sm" onClick={() => setShowAddDialog(true)} className="gap-1.5">
                  <Plus className="w-3.5 h-3.5" /> Trecho
                </Button>
              </TooltipTrigger>
              <TooltipContent>Adicionar trecho manualmente</TooltipContent>
            </Tooltip>

            {hasData && !hasCalcs && (
              <Button size="sm" onClick={handleProcessar} className="sabesp-gradient border-0 text-white gap-1.5">
                <Zap className="w-3.5 h-3.5" /> Processar
              </Button>
            )}

            {hasData && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="sm" onClick={handleReset} className="gap-1.5 text-destructive hover:text-destructive">
                    <RotateCcw className="w-3.5 h-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Resetar projeto</TooltipContent>
              </Tooltip>
            )}
          </TooltipProvider>
        </div>
      }
    >
      <div className="space-y-4">
        {/* ═══ WORKFLOW PROGRESS BAR ═══ */}
        <Card className="p-4">
          <div className="flex items-center justify-between mb-2">
            {steps.map((step, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                  step.done ? 'bg-primary text-primary-foreground' :
                  i === currentStep ? 'bg-primary/20 text-primary border-2 border-primary' :
                  'bg-muted text-muted-foreground'
                }`}>
                  {step.done ? <CheckCircle className="w-4 h-4" /> : <step.icon className="w-3.5 h-3.5" />}
                </div>
                <span className={`text-xs hidden sm:inline ${step.done ? 'font-semibold text-foreground' : i === currentStep ? 'font-medium text-primary' : 'text-muted-foreground'}`}>
                  {step.label}
                </span>
                {i < steps.length - 1 && <ArrowRight className="w-3.5 h-3.5 text-muted-foreground mx-1 hidden sm:inline" />}
              </div>
            ))}
          </div>
          <Progress value={progressPercent} className="h-1.5" />
        </Card>

        {/* ═══ STATUS BAR (quando tem dados) ═══ */}
        <AnimatePresence>
          {hasData && (
            <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              <Card className="p-3 border-primary/30 bg-primary/5">
                <div className="flex items-center gap-3 flex-wrap">
                  <CheckCircle className="w-4 h-4 text-primary" />
                  <span className="text-xs font-medium">
                    <strong>{dadosBrutos.length}</strong> trechos carregados
                    {hasCalcs && resumo && (
                      <>
                        {' · '}<strong>{(resumo.totalExtensao ?? 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} m</strong> extensão
                        {' · '}<strong>R$ {(resumo.totalCustoBDI ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong>
                      </>
                    )}
                  </span>
                  {hasCalcs && resumo && resumo.trechosComErro > 0 && (
                    <Badge variant="destructive" className="ml-auto gap-1">
                      <XCircle className="w-3 h-3" /> {resumo.trechosComErro} erros
                    </Badge>
                  )}
                  {hasCalcs && resumo && resumo.trechosComAlerta > 0 && (
                    <Badge variant="secondary" className="gap-1">
                      <AlertTriangle className="w-3 h-3" /> {resumo.trechosComAlerta} alertas
                    </Badge>
                  )}
                  {hasData && !hasCalcs && (
                    <Button size="sm" variant="default" onClick={handleProcessar} className="ml-auto gap-1.5 sabesp-gradient border-0 text-white">
                      <Play className="w-3.5 h-3.5" /> Processar Cálculos
                    </Button>
                  )}
                </div>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Summary cards */}
        {resumo && <SummaryCards resumo={resumo} config={config} />}

        {/* Module tabs */}
        <Tabs value={activeTab} onValueChange={handleTabChange}>
          <TabsList className="w-full justify-start overflow-x-auto">
            {MODULE_TABS.map(tab => (
              <TabsTrigger key={tab.id} value={tab.id} className="gap-1.5 text-xs">
                <tab.icon className="w-3.5 h-3.5" /> {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>

          {/* ═══ ABA ESGOTO — Enhanced ═══ */}
          <TabsContent value="esgoto">
            {hasData ? (
              <div className="space-y-3">
                {/* Toolbar */}
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      placeholder="Buscar por PV, rua, material..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-9 h-9"
                    />
                  </div>
                  {hasCalcs && (
                    <Select value={filterStatus} onValueChange={setFilterStatus}>
                      <SelectTrigger className="w-[140px] h-9">
                        <Filter className="w-3.5 h-3.5 mr-1.5" />
                        <SelectValue placeholder="Filtrar" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todos</SelectItem>
                        <SelectItem value="ok">✓ Conformes</SelectItem>
                        <SelectItem value="alerta">⚠ Alertas</SelectItem>
                        <SelectItem value="erro">✗ Erros</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                  <Badge variant="outline" className="h-9 px-3 text-xs">
                    {filteredTrechos.length} / {dadosBrutos.length}
                  </Badge>

                  {/* Export dropdown */}
                  <Separator orientation="vertical" className="h-6" />
                  <TooltipProvider>
                    <Tooltip><TooltipTrigger asChild>
                      <Button variant="outline" size="sm" onClick={handleExportGeoJSON} className="gap-1.5 h-9"><Download className="w-3.5 h-3.5" /> GeoJSON</Button>
                    </TooltipTrigger><TooltipContent>Exportar GeoJSON</TooltipContent></Tooltip>
                    <Tooltip><TooltipTrigger asChild>
                      <Button variant="outline" size="sm" onClick={handleExportSHP} className="gap-1.5 h-9"><Download className="w-3.5 h-3.5" /> SHP</Button>
                    </TooltipTrigger><TooltipContent>Exportar Shapefile</TooltipContent></Tooltip>
                    {hasCalcs && (
                      <>
                        <Tooltip><TooltipTrigger asChild>
                          <Button variant="outline" size="sm" onClick={handleExportExcel} className="gap-1.5 h-9"><FileSpreadsheet className="w-3.5 h-3.5" /> Excel</Button>
                        </TooltipTrigger><TooltipContent>Exportar planilha Excel</TooltipContent></Tooltip>
                        <Tooltip><TooltipTrigger asChild>
                          <Button variant="outline" size="sm" onClick={handleExportHTML} className="gap-1.5 h-9"><FileText className="w-3.5 h-3.5" /> HTML</Button>
                        </TooltipTrigger><TooltipContent>Exportar Dashboard HTML</TooltipContent></Tooltip>
                      </>
                    )}
                  </TooltipProvider>
                </div>

                {/* Enhanced Table with expandable rows */}
                <EnhancedDataTable
                  trechos={filteredTrechos}
                  hasCalcs={hasCalcs}
                  expandedRow={expandedRow}
                  onToggleRow={(i) => setExpandedRow(expandedRow === i ? null : i)}
                  onDeleteTrecho={handleDeleteTrecho}
                  allTrechos={dadosBrutos}
                />
              </div>
            ) : (
              <WelcomeDashboard
                onLoad={handleQuickLoad}
                onImport={() => fileInputRef.current?.click()}
                onAddManual={() => setShowAddDialog(true)}
                onNavigateImport={() => navigate('/importar')}
              />
            )}
          </TabsContent>

          <TabsContent value="perfil">
            {hasData ? <LongitudinalProfile trechos={hasCalcs ? trechosCalculados : dadosBrutos} /> : <WelcomeDashboard onLoad={handleQuickLoad} onImport={() => fileInputRef.current?.click()} onAddManual={() => setShowAddDialog(true)} onNavigateImport={() => navigate('/importar')} />}
          </TabsContent>

          <TabsContent value="hidraulica">
            {hasData ? <HydraulicView trechos={hasCalcs ? trechosCalculados : dadosBrutos} /> : <WelcomeDashboard onLoad={handleQuickLoad} onImport={() => fileInputRef.current?.click()} onAddManual={() => setShowAddDialog(true)} onNavigateImport={() => navigate('/importar')} />}
          </TabsContent>

          <TabsContent value="nbr">
            {hasData ? <NBRCompliancePanel trechos={hasCalcs ? trechosCalculados : dadosBrutos} /> : <NeedCalcs hasData={hasData} onProcess={handleProcessar} onLoad={handleQuickLoad} />}
          </TabsContent>

          <TabsContent value="quantitativos">
            {hasCalcs ? <DataTableView trechos={trechosCalculados} mode="quantitativos" /> : <NeedCalcs hasData={hasData} onProcess={handleProcessar} onLoad={handleQuickLoad} />}
          </TabsContent>

          <TabsContent value="orcamento">
            {hasCalcs ? <DataTableView trechos={trechosCalculados} mode="custos" /> : <NeedCalcs hasData={hasData} onProcess={handleProcessar} onLoad={handleQuickLoad} />}
          </TabsContent>

          <TabsContent value="cronograma">
            {hasCalcs ? <DataTableView trechos={trechosCalculados} mode="custos" /> : <NeedCalcs hasData={hasData} onProcess={handleProcessar} onLoad={handleQuickLoad} />}
          </TabsContent>

          <TabsContent value="trechos">
            <ConfigPanel config={config} onConfigChange={(c) => setConfig(c)} />
          </TabsContent>

          <TabsContent value="graficos">
            {hasCalcs && resumo ? <ChartsView trechos={trechosCalculados} resumo={resumo} /> : <NeedCalcs hasData={hasData} onProcess={handleProcessar} onLoad={handleQuickLoad} />}
          </TabsContent>
        </Tabs>

        {/* Logs */}
        <LogViewer logs={logs} />
      </div>

      {/* ═══ ADD TRECHO DIALOG ═══ */}
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Plus className="w-5 h-5" /> Adicionar Trecho</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs">PV Montante</Label>
              <Input value={newTrecho.montante} onChange={e => setNewTrecho({ ...newTrecho, montante: e.target.value })} placeholder="PV-001" className="h-9" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">PV Jusante</Label>
              <Input value={newTrecho.jusante} onChange={e => setNewTrecho({ ...newTrecho, jusante: e.target.value })} placeholder="PV-002" className="h-9" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Nome da Rua</Label>
              <Input value={newTrecho.nomeRua} onChange={e => setNewTrecho({ ...newTrecho, nomeRua: e.target.value })} placeholder="Rua exemplo" className="h-9" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Extensão (m)</Label>
              <Input type="number" value={newTrecho.extensao} onChange={e => setNewTrecho({ ...newTrecho, extensao: +e.target.value })} className="h-9" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">DN (mm)</Label>
              <Select value={String((newTrecho.dn || 0.15) * 1000)} onValueChange={v => setNewTrecho({ ...newTrecho, dn: +v / 1000 })}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {DNS_COMERCIAIS.map(d => <SelectItem key={d} value={String(d)}>{d} mm</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Material</Label>
              <Select value={newTrecho.material} onValueChange={v => setNewTrecho({ ...newTrecho, material: v })}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {MATERIALS.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Cota Terreno Mont. (m)</Label>
              <Input type="number" step="0.01" value={newTrecho.cotaTerrenoMontante} onChange={e => setNewTrecho({ ...newTrecho, cotaTerrenoMontante: +e.target.value })} className="h-9" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Cota Terreno Jus. (m)</Label>
              <Input type="number" step="0.01" value={newTrecho.cotaTerrenoJusante} onChange={e => setNewTrecho({ ...newTrecho, cotaTerrenoJusante: +e.target.value })} className="h-9" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Cota Fundo Mont. (m)</Label>
              <Input type="number" step="0.01" value={newTrecho.cotaFundoMontante} onChange={e => setNewTrecho({ ...newTrecho, cotaFundoMontante: +e.target.value })} className="h-9" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Cota Fundo Jus. (m)</Label>
              <Input type="number" step="0.01" value={newTrecho.cotaFundoJusante} onChange={e => setNewTrecho({ ...newTrecho, cotaFundoJusante: +e.target.value })} className="h-9" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Profundidade (m)</Label>
              <Input type="number" step="0.01" value={newTrecho.profundidade} onChange={e => setNewTrecho({ ...newTrecho, profundidade: +e.target.value })} className="h-9" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Vazão (L/s)</Label>
              <Input type="number" step="0.001" value={(newTrecho.vazaoM3s || 0.005) * 1000} onChange={e => setNewTrecho({ ...newTrecho, vazaoM3s: +e.target.value / 1000 })} className="h-9" />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <DialogClose asChild><Button variant="outline">Cancelar</Button></DialogClose>
            <Button onClick={handleAddTrecho} className="sabesp-gradient border-0 text-white gap-1.5">
              <Plus className="w-4 h-4" /> Adicionar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SidebarLayout>
  );
};

// ═══════════════════════════════════════════════════════════════════
// WELCOME DASHBOARD — rich empty state
// ═══════════════════════════════════════════════════════════════════
function WelcomeDashboard({ onLoad, onImport, onAddManual, onNavigateImport }: {
  onLoad: () => void; onImport: () => void; onAddManual: () => void; onNavigateImport: () => void;
}) {
  return (
    <div className="space-y-6">
      {/* Hero */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        <Card className="p-8 text-center bg-gradient-to-br from-primary/5 to-accent/5 border-primary/20">
          <div className="mx-auto w-16 h-16 rounded-2xl sabesp-gradient flex items-center justify-center mb-4">
            <Droplets className="w-8 h-8 text-white" />
          </div>
          <h2 className="text-2xl font-bold mb-2">Rede de Esgoto Sanitário</h2>
          <p className="text-muted-foreground max-w-lg mx-auto">
            Dimensionamento hidráulico conforme <strong>ABNT NBR 9649</strong>, quantitativos de vala, orçamento SINAPI e cronograma de obra.
          </p>
        </Card>
      </motion.div>

      {/* Action cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <Card className="p-6 hover:border-primary/50 transition-colors cursor-pointer group" onClick={onImport}>
            <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mb-4 group-hover:bg-primary/20 transition-colors">
              <FileUp className="w-6 h-6 text-primary" />
            </div>
            <h3 className="font-semibold mb-1">Importar Arquivo</h3>
            <p className="text-xs text-muted-foreground">CSV, XLSX ou TXT com dados de trechos do Civil 3D ou levantamento topográfico</p>
            <Button variant="outline" size="sm" className="mt-4 gap-1.5 w-full">
              <Upload className="w-3.5 h-3.5" /> Selecionar Arquivo
            </Button>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
          <Card className="p-6 hover:border-primary/50 transition-colors cursor-pointer group" onClick={onLoad}>
            <div className="w-12 h-12 rounded-xl bg-accent/30 flex items-center justify-center mb-4 group-hover:bg-accent/50 transition-colors">
              <Database className="w-6 h-6 text-accent-foreground" />
            </div>
            <h3 className="font-semibold mb-1">Dados de Exemplo</h3>
            <p className="text-xs text-muted-foreground">Carregue um projeto exemplo para explorar todas as funcionalidades do sistema</p>
            <Button variant="outline" size="sm" className="mt-4 gap-1.5 w-full">
              <Zap className="w-3.5 h-3.5" /> Carregar Exemplo
            </Button>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
          <Card className="p-6 hover:border-primary/50 transition-colors cursor-pointer group" onClick={onAddManual}>
            <div className="w-12 h-12 rounded-xl bg-muted/50 flex items-center justify-center mb-4 group-hover:bg-muted transition-colors">
              <Plus className="w-6 h-6 text-muted-foreground" />
            </div>
            <h3 className="font-semibold mb-1">Adicionar Manual</h3>
            <p className="text-xs text-muted-foreground">Insira trechos manualmente preenchendo PV, cotas, DN, material e vazão</p>
            <Button variant="outline" size="sm" className="mt-4 gap-1.5 w-full">
              <Plus className="w-3.5 h-3.5" /> Novo Trecho
            </Button>
          </Card>
        </motion.div>
      </div>

      {/* Quick reference */}
      <Card className="p-4">
        <h4 className="text-xs font-semibold uppercase text-muted-foreground mb-3 flex items-center gap-1.5">
          <HelpCircle className="w-3.5 h-3.5" /> Referência Rápida
        </h4>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { icon: Ruler, label: 'DN mín.', value: '150 mm', desc: 'Coletor tronco' },
            { icon: TrendingDown, label: 'Decliv. mín.', value: '0,5%', desc: 'NBR 9649' },
            { icon: Waves, label: 'τ mín.', value: '1,0 Pa', desc: 'Tensão trativa' },
            { icon: Layers, label: 'Y/D máx.', value: '75%', desc: 'Enchimento' },
          ].map((item, i) => (
            <div key={i} className="flex items-start gap-2 p-2 rounded-lg bg-muted/30">
              <item.icon className="w-4 h-4 text-primary mt-0.5" />
              <div>
                <div className="text-xs font-medium">{item.label}: <span className="font-bold">{item.value}</span></div>
                <div className="text-[10px] text-muted-foreground">{item.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// ENHANCED DATA TABLE with expandable rows + actions
// ═══════════════════════════════════════════════════════════════════
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { TrechoCalculado } from '@/lib/engines/engineeringTypes';

const fmtN = (n: number, d = 2) => (n ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });

function isCalculado(t: any): t is TrechoCalculado {
  return 'volumeEscavacao' in t;
}

function EnhancedDataTable({ trechos, hasCalcs, expandedRow, onToggleRow, onDeleteTrecho, allTrechos }: {
  trechos: (TrechoRede | TrechoCalculado)[];
  hasCalcs: boolean;
  expandedRow: number | null;
  onToggleRow: (i: number) => void;
  onDeleteTrecho: (i: number) => void;
  allTrechos: TrechoRede[];
}) {
  return (
    <Card className="overflow-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-8"></TableHead>
            <TableHead className="whitespace-nowrap">Montante</TableHead>
            <TableHead className="whitespace-nowrap">Jusante</TableHead>
            <TableHead className="whitespace-nowrap">Rua</TableHead>
            <TableHead className="text-right whitespace-nowrap">Ext. (m)</TableHead>
            <TableHead className="text-right whitespace-nowrap">DN (mm)</TableHead>
            <TableHead>Material</TableHead>
            <TableHead className="text-right whitespace-nowrap">Prof. (m)</TableHead>
            <TableHead className="text-right whitespace-nowrap">Decliv. (%)</TableHead>
            {hasCalcs && <TableHead>Status</TableHead>}
            <TableHead className="w-10"></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {trechos.map((t, i) => {
            const realIndex = allTrechos.indexOf(t as TrechoRede);
            const isExpanded = expandedRow === i;
            const calc = isCalculado(t) ? t : null;

            return (
              <>
                <TableRow
                  key={i}
                  className={`cursor-pointer hover:bg-muted/50 transition-colors ${
                    calc?.status === 'erro' ? 'bg-destructive/5' : calc?.status === 'alerta' ? 'bg-amber-500/5' : ''
                  }`}
                  onClick={() => onToggleRow(i)}
                >
                  <TableCell className="px-2">
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />}
                  </TableCell>
                  <TableCell className="text-xs font-medium">{t.montante}</TableCell>
                  <TableCell className="text-xs font-medium">{t.jusante}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{t.nomeRua || '—'}</TableCell>
                  <TableCell className="text-right tabular-nums text-xs">{fmtN(t.extensao, 0)}</TableCell>
                  <TableCell className="text-right tabular-nums text-xs">{fmtN(t.dn * 1000, 0)}</TableCell>
                  <TableCell><Badge variant="outline" className="text-[10px]">{t.material}</Badge></TableCell>
                  <TableCell className="text-right tabular-nums text-xs">{fmtN(t.profundidade, 2)}</TableCell>
                  <TableCell className="text-right tabular-nums text-xs">{fmtN(t.declividade * 100, 3)}</TableCell>
                  {hasCalcs && calc && (
                    <TableCell>
                      <Badge variant={calc.status === 'ok' ? 'default' : calc.status === 'alerta' ? 'secondary' : 'destructive'} className="text-[10px]">
                        {calc.status === 'ok' ? '✓ OK' : calc.status === 'alerta' ? '⚠ Alerta' : '✗ Erro'}
                      </Badge>
                    </TableCell>
                  )}
                  <TableCell className="px-2">
                    <Button
                      variant="ghost" size="sm"
                      className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                      onClick={(e) => { e.stopPropagation(); onDeleteTrecho(realIndex >= 0 ? realIndex : i); }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </TableCell>
                </TableRow>

                {/* Expanded detail row */}
                {isExpanded && (
                  <TableRow key={`${i}-detail`} className="bg-muted/20">
                    <TableCell colSpan={hasCalcs ? 11 : 10} className="p-4">
                      <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="space-y-3">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                          <DetailItem label="CT Montante" value={`${fmtN(t.cotaTerrenoMontante, 2)} m`} icon={MapPin} />
                          <DetailItem label="CT Jusante" value={`${fmtN(t.cotaTerrenoJusante, 2)} m`} icon={MapPin} />
                          <DetailItem label="CF Montante" value={`${fmtN(t.cotaFundoMontante, 2)} m`} icon={ArrowDownToLine} />
                          <DetailItem label="CF Jusante" value={`${fmtN(t.cotaFundoJusante, 2)} m`} icon={ArrowDownToLine} />
                          <DetailItem label="Vazão" value={`${fmtN((t.vazaoM3s || 0) * 1000, 1)} L/s`} icon={Waves} />
                          <DetailItem label="Acessório" value={t.tipoAcessorio || 'PV'} icon={Settings2} />
                          {t.coordX ? <DetailItem label="Coord X" value={fmtN(t.coordX, 2)} icon={MapPin} /> : null}
                          {t.coordY ? <DetailItem label="Coord Y" value={fmtN(t.coordY, 2)} icon={MapPin} /> : null}
                        </div>
                        {calc && (
                          <>
                            <Separator />
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                              <DetailItem label="Vol. Escavação" value={`${fmtN(calc.volumeEscavacao)} m³`} icon={Layers} />
                              <DetailItem label="Vol. Reaterro" value={`${fmtN(calc.volumeReaterro)} m³`} icon={Layers} />
                              <DetailItem label="Custo Total" value={`R$ ${fmtN(calc.custoTotal)}`} icon={DollarSign} />
                              <DetailItem label="Custo c/ BDI" value={`R$ ${fmtN(calc.custoTotalBDI)}`} icon={DollarSign} />
                              <DetailItem label="Dias Escav." value={`${fmtN(calc.diasEscavacao, 1)} dias`} icon={Calendar} />
                              <DetailItem label="Dias Assent." value={`${fmtN(calc.diasAssentamento, 1)} dias`} icon={Calendar} />
                              <DetailItem label="Dias Total" value={`${fmtN(calc.diasTotalTrecho, 1)} dias`} icon={Calendar} />
                              <DetailItem label="Área Asfalto" value={`${fmtN(calc.areaPavimentacaoAsfalto)} m²`} icon={Ruler} />
                            </div>
                            {calc.alertas.length > 0 && (
                              <div className="mt-2 p-2 rounded bg-destructive/10 text-xs text-destructive space-y-0.5">
                                {calc.alertas.map((a, j) => <div key={j}>⚠ {a}</div>)}
                              </div>
                            )}
                          </>
                        )}
                      </motion.div>
                    </TableCell>
                  </TableRow>
                )}
              </>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}

function DetailItem({ label, value, icon: Icon }: { label: string; value: string; icon: any }) {
  return (
    <div className="flex items-center gap-2 p-2 rounded bg-background">
      <Icon className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
      <div>
        <div className="text-muted-foreground text-[10px]">{label}</div>
        <div className="font-medium tabular-nums">{value}</div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
function NeedCalcs({ hasData, onProcess, onLoad }: { hasData: boolean; onProcess: () => void; onLoad: () => void }) {
  return (
    <Card className="p-12 text-center space-y-4">
      <Calculator className="w-12 h-12 mx-auto text-muted-foreground" />
      <h3 className="font-semibold text-lg">
        {hasData ? 'Dados carregados — processar cálculos' : 'Nenhum dado carregado'}
      </h3>
      <p className="text-sm text-muted-foreground max-w-md mx-auto">
        {hasData ? 'Clique para calcular volumes, custos e verificações hidráulicas' : 'Importe dados ou carregue o exemplo para começar'}
      </p>
      <div className="flex items-center justify-center gap-3">
        {hasData ? (
          <Button onClick={onProcess} className="gap-1.5 sabesp-gradient border-0 text-white">
            <Zap className="w-4 h-4" /> Processar Cálculos
          </Button>
        ) : (
          <Button onClick={onLoad} className="gap-1.5 sabesp-gradient border-0 text-white">
            <Database className="w-4 h-4" /> Carregar Exemplo
          </Button>
        )}
      </div>
    </Card>
  );
}

export default HydroNetwork;
