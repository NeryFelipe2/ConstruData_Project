import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";

// Eagerly loaded
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";

// Lazy loaded
const Dashboard = lazy(() => import("./pages/Dashboard"));
const ImportarDados = lazy(() => import("./pages/ImportarDados"));
const HydroNetwork = lazy(() => import("./pages/HydroNetwork"));
const MapaInterativo = lazy(() => import("./pages/MapaInterativo"));
const ExportPage = lazy(() => import("./pages/ExportPage"));
const ConfigPage = lazy(() => import("./pages/ConfigPage"));
const LogsPage = lazy(() => import("./pages/LogsPage"));
const SimulacaoEPANET = lazy(() => import("./pages/SimulacaoEPANET"));
const GeoAIAnalise = lazy(() => import("./pages/GeoAIAnalise"));
const CronogramaObras = lazy(() => import("./pages/CronogramaObras"));

// Meta-Framework Hídrico — novos módulos
const TransientesPage = lazy(() => import("./pages/TransientesPage"));
const ResilienciaPage = lazy(() => import("./pages/ResilienciaPage"));
const VazamentosPage = lazy(() => import("./pages/VazamentosPage"));
const GasTranSimPage = lazy(() => import("./pages/GasTranSimPage"));
const Civil3DAvancadoPage = lazy(() => import("./pages/Civil3DAvancadoPage"));
const QGISToolsPage = lazy(() => import("./pages/QGISToolsPage"));
const NotaServicoPage = lazy(() => import("./pages/NotaServicoPage"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const PageLoader = () => (
  <div className="flex items-center justify-center min-h-screen">
    <div className="text-center">
      <div className="w-10 h-10 mx-auto mb-3 bg-primary animate-pulse" />
      <p className="text-sm font-mono text-muted-foreground">Carregando...</p>
    </div>
  </div>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/importar" element={<ImportarDados />} />
            <Route path="/hydronetwork" element={<HydroNetwork />} />
            <Route path="/hydronetwork/:module" element={<HydroNetwork />} />
            <Route path="/mapa" element={<MapaInterativo />} />
            <Route path="/exportar/excel" element={<ExportPage />} />
            <Route path="/exportar/html" element={<ExportPage />} />
            <Route path="/exportar/geo" element={<ExportPage />} />
            <Route path="/exportar/tudo" element={<ExportPage />} />
            <Route path="/config" element={<ConfigPage />} />
            <Route path="/logs" element={<LogsPage />} />
            <Route path="/simulacao-epanet" element={<SimulacaoEPANET />} />
            <Route path="/geoai" element={<GeoAIAnalise />} />
            <Route path="/cronograma-obras" element={<CronogramaObras />} />
            {/* Meta-Framework Hídrico */}
            <Route path="/transientes" element={<TransientesPage />} />
            <Route path="/resiliencia" element={<ResilienciaPage />} />
            <Route path="/vazamentos" element={<VazamentosPage />} />
            <Route path="/gastransim" element={<GasTranSimPage />} />
            <Route path="/civil3d-avancado" element={<Civil3DAvancadoPage />} />
            <Route path="/qgis-tools" element={<QGISToolsPage />} />
            <Route path="/nota-servico" element={<NotaServicoPage />} />
            <Route path="/nota-servico/:id" element={<NotaServicoPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
