import { useParams, useNavigate } from 'react-router-dom';
import { useCallback } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { SummaryCards } from '@/components/dashboard/SummaryCards';
import { DataTableView } from '@/components/dashboard/DataTableView';
import { ChartsView } from '@/components/dashboard/ChartsView';
import { ConfigPanel } from '@/components/dashboard/ConfigPanel';
import { HydraulicView } from '@/components/dashboard/HydraulicView';
import { LogViewer } from '@/components/dashboard/LogViewer';
import { useProcessingLog } from '@/hooks/useProcessingLog';
import { useProjectStore, setDadosBrutos, setConfig, processarCalculos } from '@/store/useProjectStore';
import { parseCSVData, SAMPLE_CSV } from '@/lib/csvParser';
import { exportarExcel, exportarHTML } from '@/lib/excelExport';
import { exportShapefile, exportGeoJSON } from '@/lib/shapefileExport';
import { toast } from 'sonner';
import {
  Droplets, Calculator, DollarSign, Calendar, BarChart3,
  Play, FileSpreadsheet, FileText, Upload, CheckCircle, Wrench,
  Waves, Download
} from 'lucide-react';

const MODULE_TABS = [
  { id: 'esgoto', label: 'Rede de Esgoto', icon: Droplets },
  { id: 'hidraulica', label: 'Hidráulica (QEsg)', icon: Waves },
  { id: 'quantitativos', label: 'Quantitativos', icon: Calculator },
  { id: 'orcamento', label: 'Orçamento', icon: DollarSign },
  { id: 'cronograma', label: 'Cronograma', icon: Calendar },
  { id: 'trechos', label: 'Configuração', icon: Wrench },
  { id: 'graficos', label: 'Gráficos', icon: BarChart3 },
];

const HydroNetwork = () => {
  const { module } = useParams();
  const navigate = useNavigate();
  const activeTab = module || 'esgoto';
  const { logs, addLog, clearLogs } = useProcessingLog();
  const project = useProjectStore();
  const { dadosBrutos, trechosCalculados, resumo, config } = project;
  const hasData = dadosBrutos.length > 0;
  const hasCalcs = trechosCalculados.length > 0;

  const handleTabChange = (tab: string) => {
    navigate(`/hydronetwork/${tab}`, { replace: true });
  };

  const handleProcessar = useCallback(() => {
    processarCalculos(addLog);
    toast.success('Cálculos concluídos!');
  }, [addLog]);

  const handleQuickLoad = useCallback(() => {
    clearLogs();
    addLog('INFO', 'Sistema', '📂 Carregando dados de exemplo...');
    const trechos = parseCSVData(SAMPLE_CSV, addLog);
    setDadosBrutos(trechos);
    toast.success(`${trechos.length} trechos carregados!`);
  }, [addLog, clearLogs]);

  const handleExportExcel = () => {
    if (!resumo) return;
    exportarExcel(trechosCalculados, resumo, config);
    toast.success('Excel exportado!');
  };

  const handleExportHTML = () => {
    if (!resumo) return;
    exportarHTML(trechosCalculados, resumo, config, logs);
    toast.success('HTML Dashboard exportado!');
  };

  const handleExportSHP = async () => {
    const data = trechosCalculados.length > 0 ? trechosCalculados : dadosBrutos;
    try {
      await exportShapefile(data);
      toast.success('Shapefile (ZIP) exportado!');
    } catch (err) {
      toast.error('Erro ao exportar SHP. Tente GeoJSON.');
      exportGeoJSON(data);
    }
  };

  const handleExportGeoJSON = () => {
    const data = trechosCalculados.length > 0 ? trechosCalculados : dadosBrutos;
    exportGeoJSON(data);
    toast.success('GeoJSON exportado!');
  };

  return (
    <SidebarLayout
      title="HydroNetwork"
      actions={
        <div className="flex items-center gap-2 flex-wrap">
          {!hasData && (
            <Button variant="outline" size="sm" onClick={handleQuickLoad} className="font-mono text-xs gap-1.5">
              <Upload className="w-3.5 h-3.5" /> Dados Exemplo
            </Button>
          )}
          {hasData && !hasCalcs && (
            <Button size="sm" onClick={handleProcessar} className="sabesp-gradient border-0 text-white font-mono text-xs gap-1.5">
              <Play className="w-3.5 h-3.5" /> Processar
            </Button>
          )}
          {hasData && (
            <>
              <Button variant="outline" size="sm" onClick={handleExportSHP} className="font-mono text-xs gap-1.5">
                <Download className="w-3.5 h-3.5" /> SHP
              </Button>
              <Button variant="outline" size="sm" onClick={handleExportGeoJSON} className="font-mono text-xs gap-1.5">
                <Download className="w-3.5 h-3.5" /> GeoJSON
              </Button>
            </>
          )}
          {hasCalcs && (
            <>
              <Button variant="outline" size="sm" onClick={handleExportExcel} className="font-mono text-xs gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
              </Button>
              <Button variant="outline" size="sm" onClick={handleExportHTML} className="font-mono text-xs gap-1.5">
                <FileText className="w-3.5 h-3.5" /> HTML
              </Button>
              <Button size="sm" onClick={() => navigate('/nota-servico')} className="font-mono text-xs gap-1.5 bg-blue-700 hover:bg-blue-600 text-white border-0">
                <FileText className="w-3.5 h-3.5" /> Notas de Serviço
              </Button>
            </>
          )}
        </div>
      }
    >
      <div className="space-y-6">
        {/* Status bar */}
        {hasData && (
          <Card className="p-3 border-primary/30 bg-primary/5">
            <div className="flex items-center gap-3 flex-wrap">
              <CheckCircle className="w-4 h-4 text-green-500" />
              <span className="font-mono text-xs">
                {dadosBrutos.length} trechos carregados
                {hasCalcs && ` | R$ ${resumo?.totalCustoBDI.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} total`}
              </span>
              {hasData && !hasCalcs && (
                <Button size="sm" variant="default" onClick={handleProcessar} className="ml-auto font-mono text-xs gap-1.5 sabesp-gradient border-0 text-white">
                  <Play className="w-3.5 h-3.5" /> Processar Cálculos
                </Button>
              )}
            </div>
          </Card>
        )}

        {/* Summary cards */}
        {resumo && <SummaryCards resumo={resumo} config={config} />}

        {/* Module tabs */}
        <Tabs value={activeTab} onValueChange={handleTabChange}>
          <TabsList className="w-full justify-start overflow-x-auto">
            {MODULE_TABS.map(tab => (
              <TabsTrigger key={tab.id} value={tab.id} className="gap-1.5 font-mono text-xs">
                <tab.icon className="w-3.5 h-3.5" /> {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="esgoto">
            {hasData ? (
              <DataTableView trechos={hasCalcs ? trechosCalculados : dadosBrutos} mode={hasCalcs ? 'calculado' : 'bruto'} />
            ) : (
              <EmptyState onLoad={handleQuickLoad} />
            )}
          </TabsContent>

          <TabsContent value="hidraulica">
            {hasData ? (
              <HydraulicView trechos={hasCalcs ? trechosCalculados : dadosBrutos} />
            ) : (
              <EmptyState onLoad={handleQuickLoad} />
            )}
          </TabsContent>

          <TabsContent value="quantitativos">
            {hasCalcs ? (
              <DataTableView trechos={trechosCalculados} mode="quantitativos" />
            ) : (
              <NeedCalcs hasData={hasData} onProcess={handleProcessar} onLoad={handleQuickLoad} />
            )}
          </TabsContent>

          <TabsContent value="orcamento">
            {hasCalcs ? (
              <DataTableView trechos={trechosCalculados} mode="custos" />
            ) : (
              <NeedCalcs hasData={hasData} onProcess={handleProcessar} onLoad={handleQuickLoad} />
            )}
          </TabsContent>

          <TabsContent value="cronograma">
            {hasCalcs ? (
              <DataTableView trechos={trechosCalculados} mode="custos" />
            ) : (
              <NeedCalcs hasData={hasData} onProcess={handleProcessar} onLoad={handleQuickLoad} />
            )}
          </TabsContent>

          <TabsContent value="trechos">
            <ConfigPanel config={config} onConfigChange={(c) => setConfig(c)} />
          </TabsContent>

          <TabsContent value="graficos">
            {hasCalcs && resumo ? (
              <ChartsView trechos={trechosCalculados} resumo={resumo} />
            ) : (
              <NeedCalcs hasData={hasData} onProcess={handleProcessar} onLoad={handleQuickLoad} />
            )}
          </TabsContent>
        </Tabs>

        {/* Logs */}
        <LogViewer logs={logs} />
      </div>
    </SidebarLayout>
  );
};

function EmptyState({ onLoad }: { onLoad: () => void }) {
  const navigate = useNavigate();
  return (
    <Card className="p-12 text-center space-y-4">
      <Droplets className="w-12 h-12 mx-auto text-muted-foreground" />
      <h3 className="font-mono font-bold text-lg">Nenhum dado carregado</h3>
      <p className="text-sm text-muted-foreground font-mono">Importe um arquivo ou use dados de exemplo.</p>
      <div className="flex items-center justify-center gap-3">
        <Button onClick={() => navigate('/importar')} variant="outline" className="font-mono text-xs gap-1.5">
          <Upload className="w-3.5 h-3.5" /> Importar Arquivo
        </Button>
        <Button onClick={onLoad} className="font-mono text-xs gap-1.5 sabesp-gradient border-0 text-white">
          <FileSpreadsheet className="w-3.5 h-3.5" /> Dados de Exemplo
        </Button>
      </div>
    </Card>
  );
}

function NeedCalcs({ hasData, onProcess, onLoad }: { hasData: boolean; onProcess: () => void; onLoad: () => void }) {
  return (
    <Card className="p-12 text-center space-y-4">
      <Calculator className="w-12 h-12 mx-auto text-muted-foreground" />
      <h3 className="font-mono font-bold text-lg">
        {hasData ? 'Dados carregados — processar cálculos' : 'Nenhum dado carregado'}
      </h3>
      <div className="flex items-center justify-center gap-3">
        {hasData ? (
          <Button onClick={onProcess} className="font-mono text-xs gap-1.5 sabesp-gradient border-0 text-white">
            <Play className="w-3.5 h-3.5" /> Processar Cálculos
          </Button>
        ) : (
          <Button onClick={onLoad} className="font-mono text-xs gap-1.5 sabesp-gradient border-0 text-white">
            <FileSpreadsheet className="w-3.5 h-3.5" /> Carregar Exemplo
          </Button>
        )}
      </div>
    </Card>
  );
}

export default HydroNetwork;
