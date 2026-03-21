import { lazy, Suspense, Component, type ReactNode, type ErrorInfo } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { useAlertNotifications } from "@/hooks/useAlertNotifications";
import { useProductionUpdates } from "@/hooks/useProductionUpdates";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import MaintenanceOverlay from "@/components/MaintenanceOverlay";
import { FeedbackWidget } from "@/components/feedback/FeedbackWidget";
import { OfflineIndicator } from "@/components/OfflineIndicator";

// Eagerly loaded (landing & auth — critical path)
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import NotFound from "./pages/NotFound";

// Lazy-loaded pages for code splitting & faster initial load
const Dashboard = lazy(() => import("./pages/Dashboard"));
const ProductionControl = lazy(() => import("./pages/ProductionControl"));
const RDO = lazy(() => import("./pages/RDO"));
const RDONew = lazy(() => import("./pages/RDONew"));
const RDOHistory = lazy(() => import("./pages/RDOHistory"));
const RDOPhotos = lazy(() => import("./pages/RDOPhotos"));
const RDOUnificado = lazy(() => import("./pages/RDOUnificado"));
const Alerts = lazy(() => import("./pages/Alerts"));
const Settings = lazy(() => import("./pages/Settings"));
const ConnectionReports = lazy(() => import("./pages/ConnectionReports"));
const Occurrences = lazy(() => import("./pages/Occurrences"));
const Admin = lazy(() => import("./pages/Admin"));
const Backup = lazy(() => import("./pages/Backup"));
const Support = lazy(() => import("./pages/Support"));
const HelpCenter = lazy(() => import("./pages/HelpCenter"));
const SentimentDashboard = lazy(() => import("./pages/SentimentDashboard"));
const UserMetrics = lazy(() => import("./pages/UserMetrics"));
const CustomDashboard = lazy(() => import("./pages/CustomDashboard"));
const Onboarding = lazy(() => import("./pages/Onboarding"));
const HydroNetwork = lazy(() => import("./pages/HydroNetwork"));
const HydroNetworkLanding = lazy(() => import("./pages/HydroNetworkLanding"));
const ModulesCatalog = lazy(() => import("./pages/ModulesCatalog"));
const Projects = lazy(() => import("./pages/Projects"));
const ProjectHistory = lazy(() => import("./pages/ProjectHistory"));
const ProjectDelays = lazy(() => import("./pages/ProjectDelays"));
const InteractiveMap = lazy(() => import("./pages/InteractiveMap"));
const LeanConstraints = lazy(() => import("./pages/LeanConstraints"));
const LeanDashboard = lazy(() => import("./pages/LeanDashboard"));
const QADiagnostics = lazy(() => import("./pages/QADiagnostics"));
const ApprovalControl = lazy(() => import("./pages/ApprovalControl"));
const Tutorials = lazy(() => import("./pages/Tutorials"));
const Licitacoes = lazy(() => import("./pages/Licitacoes"));
const HubNoticias = lazy(() => import("./pages/HubNoticias"));

// ConstruData Saneamento modules
const ImportarDados = lazy(() => import("./pages/ImportarDados"));
const RedeEsgoto = lazy(() => import("./pages/RedeEsgoto"));
const NotaServico = lazy(() => import("./pages/NotaServico"));
const NotasGeradas = lazy(() => import("./pages/NotasGeradas"));
const PerfilLongitudinal = lazy(() => import("./pages/PerfilLongitudinal"));
const OrcamentoPage = lazy(() => import("./pages/OrcamentoPage"));
const CronogramaPage = lazy(() => import("./pages/CronogramaPage"));
const ProducaoPage = lazy(() => import("./pages/ProducaoPage"));
const MedicaoPage = lazy(() => import("./pages/MedicaoPage"));
const DashboardSaneamento = lazy(() => import("./pages/DashboardSaneamento"));
const MapaRedeEsgoto = lazy(() => import("./pages/MapaRedeEsgoto"));
const ExportarDados = lazy(() => import("./pages/ExportarDados"));

// Nery pages (advanced modules)
const EdicaoTrechos = lazy(() => import("./pages/EdicaoTrechos"));
const MapaInterativo = lazy(() => import("./pages/MapaInterativo"));
const ExportPage = lazy(() => import("./pages/ExportPage"));
const MotorCustos = lazy(() => import("./pages/MotorCustos"));
const CronogramaObras = lazy(() => import("./pages/CronogramaObras"));
const CronogramaTrechosPage = lazy(() => import("./pages/CronogramaTrechosPage"));
const CronogramaHydro = lazy(() => import("./pages/CronogramaHydro"));
const ControleCampo = lazy(() => import("./pages/ControleCampo"));
const RDOHydro = lazy(() => import("./pages/RDOHydro"));
const SimulacaoEPANET = lazy(() => import("./pages/SimulacaoEPANET"));
const TransientesHidraulicos = lazy(() => import("./pages/TransientesHidraulicos"));
const ResilienciaRede = lazy(() => import("./pages/ResilienciaRede"));
const DeteccaoVazamentos = lazy(() => import("./pages/DeteccaoVazamentos"));
const EpanetDesktop = lazy(() => import("./pages/EpanetDesktop"));
const DimensionamentoTubulacao = lazy(() => import("./pages/DimensionamentoTubulacao"));
const FerramentasGIS = lazy(() => import("./pages/FerramentasGIS"));
const GeoAIAnalise = lazy(() => import("./pages/GeoAIAnalise"));
const Civil3DAvancado = lazy(() => import("./pages/Civil3DAvancado"));
const ConfigPage = lazy(() => import("./pages/ConfigPage"));
const LogsPage = lazy(() => import("./pages/LogsPage"));

// Pages referenced by navigate() but previously missing routes
const Budgets = lazy(() => import("./pages/Budgets"));
const Prices = lazy(() => import("./pages/Prices"));
const Materials = lazy(() => import("./pages/Materials"));
const MaterialsDashboard = lazy(() => import("./pages/MaterialsDashboard"));
const MaintenanceQRCodes = lazy(() => import("./pages/MaintenanceQRCodes"));
const SystemTest = lazy(() => import("./pages/SystemTest"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes before data is considered stale
      gcTime: 15 * 60 * 1000,   // 15 minutes before unused data is garbage collected
      retry: 1,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    },
  },
});

const PageLoader = () => (
  <div className="flex items-center justify-center min-h-screen">
    <div className="text-center">
      <img src="/logo.svg" alt="ConstruData" className="h-10 mx-auto animate-pulse mb-3" />
      <p className="text-sm font-mono text-muted-foreground">Carregando...</p>
    </div>
  </div>
);

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error('[ErrorBoundary]', error, info); }
  render() {
    if (this.state.error) {
      return (
        <div className="flex items-center justify-center min-h-screen p-6">
          <div className="max-w-lg text-center space-y-4">
            <h2 className="text-lg font-mono font-bold text-destructive">Erro ao carregar pagina</h2>
            <pre className="text-xs font-mono text-left bg-muted p-4 rounded overflow-auto max-h-48">
              {this.state.error.message}{'\n'}{this.state.error.stack?.slice(0, 500)}
            </pre>
            <button onClick={() => { this.setState({ error: null }); window.location.reload(); }}
              className="px-4 py-2 bg-primary text-primary-foreground rounded text-sm font-mono">
              Recarregar
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const AppContent = () => {
  useAlertNotifications();
  useProductionUpdates();

  return (
    <BrowserRouter>
      <ErrorBoundary>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Public routes */}
          <Route path="/" element={<Index />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/hydronetwork-landing" element={<HydroNetworkLanding />} />

          {/* Protected routes - require authentication */}
          <Route path="/onboarding" element={<ProtectedRoute><Onboarding /></ProtectedRoute>} />
          <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          <Route path="/custom-dashboard" element={<ProtectedRoute><CustomDashboard /></ProtectedRoute>} />
          <Route path="/production-control" element={<ProtectedRoute><ProductionControl /></ProtectedRoute>} />
          <Route path="/rdo" element={<ProtectedRoute><RDOUnificado /></ProtectedRoute>} />
          <Route path="/rdo-new" element={<ProtectedRoute><RDOUnificado /></ProtectedRoute>} />
          <Route path="/rdo-history" element={<ProtectedRoute><RDOUnificado /></ProtectedRoute>} />
          <Route path="/rdo-photos" element={<ProtectedRoute><RDOUnificado /></ProtectedRoute>} />
          <Route path="/alerts" element={<ProtectedRoute><Alerts /></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
          <Route path="/connection-reports" element={<ProtectedRoute><ConnectionReports /></ProtectedRoute>} />
          <Route path="/occurrences" element={<ProtectedRoute><Occurrences /></ProtectedRoute>} />
          <Route path="/admin" element={<ProtectedRoute><Admin /></ProtectedRoute>} />
          <Route path="/admin/metrics" element={<ProtectedRoute><UserMetrics /></ProtectedRoute>} />
          <Route path="/backup" element={<ProtectedRoute><Backup /></ProtectedRoute>} />
          <Route path="/support" element={<ProtectedRoute><Support /></ProtectedRoute>} />
          <Route path="/help-center" element={<ProtectedRoute><HelpCenter /></ProtectedRoute>} />
          <Route path="/sentiment-dashboard" element={<ProtectedRoute><SentimentDashboard /></ProtectedRoute>} />
          <Route path="/projects" element={<ProtectedRoute><Projects /></ProtectedRoute>} />
          <Route path="/projects/:id/history" element={<ProtectedRoute><ProjectHistory /></ProtectedRoute>} />
          <Route path="/project-delays" element={<ProtectedRoute><ProjectDelays /></ProtectedRoute>} />
          <Route path="/projects/:projectId/map" element={<ProtectedRoute><InteractiveMap /></ProtectedRoute>} />
          <Route path="/lean-constraints" element={<ProtectedRoute><LeanConstraints /></ProtectedRoute>} />
          <Route path="/lean-dashboard" element={<ProtectedRoute><LeanDashboard /></ProtectedRoute>} />
          <Route path="/hydronetwork" element={<ProtectedRoute><HydroNetwork /></ProtectedRoute>} />
          <Route path="/hydronetwork/:module" element={<ProtectedRoute><HydroNetwork /></ProtectedRoute>} />
          <Route path="/modules" element={<ProtectedRoute><ModulesCatalog /></ProtectedRoute>} />
          <Route path="/qa" element={<ProtectedRoute><QADiagnostics /></ProtectedRoute>} />
          <Route path="/approval-control" element={<ProtectedRoute><ApprovalControl /></ProtectedRoute>} />
          <Route path="/tutorials" element={<ProtectedRoute><Tutorials /></ProtectedRoute>} />
          <Route path="/licitacoes" element={<ProtectedRoute><Licitacoes /></ProtectedRoute>} />
          <Route path="/hub-noticias" element={<ProtectedRoute><HubNoticias /></ProtectedRoute>} />

          {/* ConstruData Saneamento routes */}
          <Route path="/importar" element={<ProtectedRoute><ImportarDados /></ProtectedRoute>} />
          <Route path="/importar/rede-esgoto" element={<ProtectedRoute><RedeEsgoto /></ProtectedRoute>} />
          <Route path="/importar/nota-servico" element={<ProtectedRoute><NotaServico /></ProtectedRoute>} />
          <Route path="/importar/notas-geradas" element={<ProtectedRoute><NotasGeradas /></ProtectedRoute>} />
          <Route path="/importar/perfil" element={<ProtectedRoute><PerfilLongitudinal /></ProtectedRoute>} />
          <Route path="/importar/orcamento" element={<ProtectedRoute><OrcamentoPage /></ProtectedRoute>} />
          <Route path="/importar/cronograma" element={<ProtectedRoute><CronogramaPage /></ProtectedRoute>} />
          <Route path="/importar/producao" element={<ProtectedRoute><ProducaoPage /></ProtectedRoute>} />
          <Route path="/importar/medicao" element={<ProtectedRoute><MedicaoPage /></ProtectedRoute>} />
          <Route path="/importar/dashboard" element={<ProtectedRoute><DashboardSaneamento /></ProtectedRoute>} />
          <Route path="/importar/mapa" element={<ProtectedRoute><MapaRedeEsgoto /></ProtectedRoute>} />
          <Route path="/importar/exportar" element={<ProtectedRoute><ExportarDados /></ProtectedRoute>} />

          {/* HydroNetwork routes (sidebar URLs) */}
          <Route path="/hydronetwork/edicao-trecho" element={<ProtectedRoute><EdicaoTrechos /></ProtectedRoute>} />
          <Route path="/hydronetwork/esgoto" element={<ProtectedRoute><HydroNetwork /></ProtectedRoute>} />
          <Route path="/hydronetwork/agua" element={<ProtectedRoute><DimensionamentoTubulacao /></ProtectedRoute>} />
          <Route path="/hydronetwork/drenagem" element={<ProtectedRoute><GeoAIAnalise /></ProtectedRoute>} />
          <Route path="/hydronetwork/quantitativos" element={<ProtectedRoute><HydroNetwork /></ProtectedRoute>} />
          <Route path="/hydronetwork/orcamento" element={<ProtectedRoute><MotorCustos /></ProtectedRoute>} />
          <Route path="/hydronetwork/bdi" element={<ProtectedRoute><MotorCustos /></ProtectedRoute>} />
          <Route path="/hydronetwork/planejamento" element={<ProtectedRoute><CronogramaHydro /></ProtectedRoute>} />
          <Route path="/hydronetwork/cronograma-cpm" element={<ProtectedRoute><CronogramaObras /></ProtectedRoute>} />
          <Route path="/hydronetwork/perfil" element={<ProtectedRoute><HydroNetwork /></ProtectedRoute>} />
          <Route path="/hydronetwork/mapa" element={<ProtectedRoute><MapaInterativo /></ProtectedRoute>} />
          <Route path="/hydronetwork/exportacao" element={<ProtectedRoute><ExportPage /></ProtectedRoute>} />
          <Route path="/hydronetwork/rdo" element={<ProtectedRoute><RDOUnificado /></ProtectedRoute>} />
          <Route path="/hydronetwork/rdo-planejamento" element={<ProtectedRoute><RDOUnificado /></ProtectedRoute>} />
          <Route path="/hydronetwork/rdo-historico" element={<ProtectedRoute><RDOUnificado /></ProtectedRoute>} />
          <Route path="/hydronetwork/fotos-validacao" element={<ProtectedRoute><RDOUnificado /></ProtectedRoute>} />
          {/* Simulação */}
          <Route path="/hydronetwork/epanet" element={<ProtectedRoute><EpanetDesktop /></ProtectedRoute>} />
          <Route path="/hydronetwork/epanet-pro" element={<ProtectedRoute><EpanetDesktop /></ProtectedRoute>} />
          <Route path="/hydronetwork/deteccao-vazamentos" element={<ProtectedRoute><DeteccaoVazamentos /></ProtectedRoute>} />
          <Route path="/hydronetwork/swmm" element={<ProtectedRoute><SimulacaoEPANET /></ProtectedRoute>} />
          <Route path="/hydronetwork/elevatoria" element={<ProtectedRoute><Civil3DAvancado /></ProtectedRoute>} />
          <Route path="/hydronetwork/recalque" element={<ProtectedRoute><ResilienciaRede /></ProtectedRoute>} />
          <Route path="/hydronetwork/transientes" element={<ProtectedRoute><TransientesHidraulicos /></ProtectedRoute>} />
          {/* Integrações */}
          <Route path="/hydronetwork/qgis" element={<ProtectedRoute><FerramentasGIS /></ProtectedRoute>} />
          <Route path="/hydronetwork/openproject" element={<ProtectedRoute><CronogramaObras /></ProtectedRoute>} />
          <Route path="/hydronetwork/projectlibre" element={<ProtectedRoute><CronogramaObras /></ProtectedRoute>} />
          <Route path="/hydronetwork/revisao" element={<ProtectedRoute><HydroNetwork /></ProtectedRoute>} />
          <Route path="/hydronetwork/lps" element={<ProtectedRoute><CronogramaObras /></ProtectedRoute>} />
          <Route path="/hydronetwork/topografia" element={<ProtectedRoute><ImportarDados /></ProtectedRoute>} />
          <Route path="/hydronetwork/economia" element={<ProtectedRoute><HydroNetwork /></ProtectedRoute>} />
          <Route path="/hydronetwork/caesb" element={<ProtectedRoute><HydroNetwork /></ProtectedRoute>} />
          <Route path="/hydronetwork/caesb-preprojeto" element={<ProtectedRoute><HydroNetwork /></ProtectedRoute>} />
          {/* Aliases — URLs usadas em navigate() de varias paginas */}
          <Route path="/cronograma-obras" element={<ProtectedRoute><CronogramaObras /></ProtectedRoute>} />
          <Route path="/cronograma-trechos" element={<ProtectedRoute><CronogramaTrechosPage /></ProtectedRoute>} />
          <Route path="/cronograma-hydro" element={<ProtectedRoute><CronogramaHydro /></ProtectedRoute>} />
          <Route path="/hydronetwork/cronograma" element={<ProtectedRoute><CronogramaHydro /></ProtectedRoute>} />
          <Route path="/mapa" element={<ProtectedRoute><MapaInterativo /></ProtectedRoute>} />
          <Route path="/motor-custos" element={<ProtectedRoute><MotorCustos /></ProtectedRoute>} />
          <Route path="/mapa-interativo" element={<ProtectedRoute><MapaInterativo /></ProtectedRoute>} />
          <Route path="/edicao-trechos" element={<ProtectedRoute><EdicaoTrechos /></ProtectedRoute>} />
          <Route path="/controle-campo" element={<ProtectedRoute><ControleCampo /></ProtectedRoute>} />
          <Route path="/rdo-unificado" element={<ProtectedRoute><RDOUnificado /></ProtectedRoute>} />
          <Route path="/budgets" element={<ProtectedRoute><Budgets /></ProtectedRoute>} />
          <Route path="/prices" element={<ProtectedRoute><Prices /></ProtectedRoute>} />
          <Route path="/materials" element={<ProtectedRoute><Materials /></ProtectedRoute>} />
          <Route path="/materials/dashboard" element={<ProtectedRoute><MaterialsDashboard /></ProtectedRoute>} />
          <Route path="/maintenance-qr-codes" element={<ProtectedRoute><MaintenanceQRCodes /></ProtectedRoute>} />
          <Route path="/system-test" element={<ProtectedRoute><SystemTest /></ProtectedRoute>} />
          <Route path="/exportar/excel" element={<ProtectedRoute><ExportarDados /></ProtectedRoute>} />
          {/* Config + Logs */}
          <Route path="/config" element={<ProtectedRoute><ConfigPage /></ProtectedRoute>} />
          <Route path="/logs" element={<ProtectedRoute><LogsPage /></ProtectedRoute>} />

          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      </ErrorBoundary>
      <FeedbackWidget />
      <OfflineIndicator />
    </BrowserRouter>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AuthProvider>
        <MaintenanceOverlay />
        <Toaster />
        <Sonner />
        <AppContent />
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
