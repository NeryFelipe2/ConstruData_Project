import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SidebarLayout } from "@/components/layouts/SidebarLayout";
import { useProjectStore, processarCalculos, setDadosBrutos } from "@/store/useProjectStore";
import { parseCSVData, SAMPLE_CSV } from "@/lib/parsers/universalParser";
import { useProcessingLog } from "@/hooks/useProcessingLog";
import { SummaryCards } from "@/components/dashboard/SummaryCards";
import { toast } from "sonner";
import {
  Upload, Droplets, Calculator, DollarSign, Calendar,
  Map, BarChart3, FileSpreadsheet, ArrowRight, Wrench, Waves,
  Layers, Play, Zap
} from "lucide-react";

const modules = [
  { title: "Importar Dados", desc: "DXF, CSV, XLS — direto do CAD", icon: Upload, url: "/importar", color: "hsl(var(--sabesp-blue))" },
  { title: "Rede de Esgoto", desc: "Dados brutos e validação", icon: Droplets, url: "/hydronetwork/esgoto", color: "hsl(var(--sabesp-cyan))" },
  { title: "Hidráulica (QEsg)", desc: "Manning, tensão trativa, Y/D", icon: Waves, url: "/hydronetwork/hidraulica", color: "hsl(var(--sabesp-blue))" },
  { title: "Quantitativos", desc: "Volumes, áreas, materiais", icon: Calculator, url: "/hydronetwork/quantitativos", color: "hsl(var(--sabesp-green))" },
  { title: "Orçamento", desc: "Custos unitários e BDI", icon: DollarSign, url: "/hydronetwork/orcamento", color: "hsl(var(--sabesp-orange))" },
  { title: "Cronograma", desc: "Prazos e planejamento", icon: Calendar, url: "/hydronetwork/cronograma", color: "hsl(var(--sabesp-purple))" },
  { title: "Gráficos", desc: "Visualização interativa", icon: BarChart3, url: "/hydronetwork/graficos", color: "hsl(var(--sabesp-blue))" },
  { title: "Mapa Interativo", desc: "PVs e trechos no mapa", icon: Map, url: "/mapa", color: "hsl(var(--sabesp-green))" },
  { title: "Exportar SHP/GeoJSON", desc: "Shapefile, Excel, HTML, CSV", icon: Layers, url: "/exportar/excel", color: "hsl(var(--sabesp-orange))" },
];

const Dashboard = () => {
  const navigate = useNavigate();
  const { addLog, clearLogs } = useProcessingLog();
  const project = useProjectStore();
  const { dadosBrutos, trechosCalculados, resumo, config } = project;
  const hasData = dadosBrutos.length > 0;
  const hasCalcs = trechosCalculados.length > 0;

  const handleQuickStart = () => {
    clearLogs();
    addLog('INFO', 'Sistema', '⚡ Quick Start: carregando e processando...');
    const trechos = parseCSVData(SAMPLE_CSV, addLog);
    setDadosBrutos(trechos);
    processarCalculos(addLog);
    toast.success('Dados de exemplo carregados e processados!');
    navigate('/hydronetwork/esgoto');
  };

  return (
    <SidebarLayout title="Dashboard">
      <div className="space-y-8 max-w-6xl">
        {/* Hero */}
        <div className="sabesp-gradient p-8 text-white rounded-2xl overflow-hidden relative">
          <div className="absolute inset-0 mesh-gradient pointer-events-none" />
          <h2 className="font-mono font-bold text-2xl uppercase tracking-tight">
            Sistema Integrado de Engenharia
          </h2>
          <p className="mt-2 text-white/80 font-mono text-sm max-w-2xl">
            Plataforma completa: do DXF/CAD ao Shapefile — cálculos hidráulicos (Manning/QEsg), 
            quantitativos, custos BDI e mapa interativo com exportação SHP.
          </p>
          <div className="flex flex-wrap gap-3 mt-4">
            <Button
              onClick={() => navigate("/importar")}
              className="bg-white text-foreground hover:bg-white/90 font-mono uppercase text-xs tracking-wider gap-2"
            >
              <Upload className="w-4 h-4" /> Importar Dados
            </Button>
            <Button
              onClick={handleQuickStart}
              variant="outline"
              className="border-white/30 text-white hover:bg-white/10 font-mono uppercase text-xs tracking-wider gap-2"
            >
              <Zap className="w-4 h-4" /> Quick Start (Demo)
            </Button>
          </div>
        </div>

        {/* Live summary if data exists */}
        {resumo && (
          <div className="space-y-3">
            <h3 className="font-mono font-bold text-xs uppercase tracking-widest text-muted-foreground">
              Projeto Atual
            </h3>
            <SummaryCards resumo={resumo} config={config} />
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => navigate('/hydronetwork/esgoto')} className="font-mono text-xs gap-1.5">
                <Droplets className="w-3.5 h-3.5" /> Ver Rede
              </Button>
              <Button size="sm" variant="outline" onClick={() => navigate('/mapa')} className="font-mono text-xs gap-1.5">
                <Map className="w-3.5 h-3.5" /> Ver Mapa
              </Button>
              <Button size="sm" variant="outline" onClick={() => navigate('/exportar/excel')} className="font-mono text-xs gap-1.5">
                <Layers className="w-3.5 h-3.5" /> Exportar
              </Button>
            </div>
          </div>
        )}

        {/* Module Grid */}
        <div>
          <h3 className="font-mono font-bold text-xs uppercase tracking-widest text-muted-foreground mb-4">
            Módulos
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {modules.map((mod) => (
              <Card
                key={mod.title}
                className="card-3d cursor-pointer group"
                onClick={() => navigate(mod.url)}
              >
                <CardHeader className="pb-2">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center shadow-md"
                      style={{ backgroundColor: mod.color }}
                    >
                      <mod.icon className="w-5 h-5 text-white" />
                    </div>
                    <div className="flex-1">
                      <CardTitle className="text-sm font-mono">{mod.title}</CardTitle>
                    </div>
                    <ArrowRight className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground font-mono">{mod.desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </SidebarLayout>
  );
};

export default Dashboard;
