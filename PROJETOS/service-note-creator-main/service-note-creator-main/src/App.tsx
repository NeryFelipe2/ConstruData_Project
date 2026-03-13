import { useState, useCallback } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { Toaster as Sonner } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Sidebar from '@/components/Sidebar';
import Topbar from '@/components/Topbar';
import Dashboard from '@/pages/Dashboard';
import NotaServico from '@/pages/NotaServico';
import RedeEsgoto from '@/pages/RedeEsgoto';
import Configuracoes from '@/pages/Configuracoes';
import ImportarDados from '@/pages/ImportarDados';
import { getOS, getTrechos, saveAll } from '@/lib/store';
import { toast } from 'sonner';

const queryClient = new QueryClient();

const PAGE_TITLES: Record<string, string> = {
  dashboard: 'Dashboard', importar: 'Importar', esgoto: 'Rede de Esgoto',
  ns: 'Notas de Serviço OSE', hidraulica: 'Hidráulica QEsg', quant: 'Quantitativos',
  orc: 'Orçamento', epanet: 'EPANET', cron: 'Cronograma', mapa: 'Mapa',
  cfg: 'Configurações', db: 'Banco de Dados', rdo: 'RDO Hydro Hub',
};

function PlaceholderPage({ title }: { title: string }) {
  return (
    <div className="fade-in">
      <div className="section-header">{title}</div>
      <div className="cd-card">
        <div className="text-[9px] text-muted-foreground p-8 text-center">
          Módulo em desenvolvimento. Use as <strong>Notas de Serviço OSE</strong> ou <strong>Rede de Esgoto</strong> para funcionalidades completas.
        </div>
      </div>
    </div>
  );
}

function AppContent() {
  const [page, setPage] = useState('dashboard');

  const handleNavigate = useCallback((p: string) => {
    setPage(p);
    window.scrollTo(0, 0);
  }, []);

  const handleSave = useCallback(() => {
    saveAll();
    toast.success('Projeto salvo!');
  }, []);

  const osCount = getOS().length;
  const trechoCount = getTrechos().length;

  const renderPage = () => {
    switch (page) {
      case 'dashboard': return <Dashboard onNavigate={handleNavigate} />;
      case 'ns': return <NotaServico />;
      case 'esgoto': return <RedeEsgoto onNavigate={handleNavigate} />;
      case 'importar': return <ImportarDados onNavigate={handleNavigate} />;
      case 'cfg': return <Configuracoes />;
      case 'db': return <Configuracoes />;
      default: return <PlaceholderPage title={PAGE_TITLES[page] || page} />;
    }
  };

  return (
    <div className="flex min-h-screen">
      <Sidebar activePage={page} onNavigate={handleNavigate} osCount={osCount} trechoCount={trechoCount} />
      <div className="ml-[230px] flex-1 flex flex-col min-h-screen">
        <Topbar title={PAGE_TITLES[page] || page} osCount={osCount} trechoCount={trechoCount} onSave={handleSave} onNavigate={handleNavigate} />
        <div className="p-5 flex-1">{renderPage()}</div>
        <div className="sticky bottom-0 z-40 border-t border-border px-4 py-1.5 text-[7px] text-sidebar-foreground flex items-center gap-3.5 flex-wrap" style={{ background: 'hsl(0 0% 3%)' }}>
          <span className="flex items-center gap-1"><span className="dot-pulse bg-cd-green" /> Online</span>
          <span>💾 {osCount} OS · {trechoCount} trechos</span>
          <span>ConstruData v4.0 · OSE SANEPAR · localStorage</span>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Sonner />
        <BrowserRouter>
          <AppContent />
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
}
