// ============================================================================
// RDOExportButtons — Export PDF/Excel/CSV + Sync to backend
// Used in ControleCampo and RDODailySummary
// ============================================================================

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FileText, FileSpreadsheet, FileDown, RefreshCw, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { getAllMedicoes } from '@/store/useProjectStore';
import { downloadRDOPdf, downloadRDOXlsx, downloadRDOCsv, syncMedicoes } from '@/lib/rdoApi';
import type { RDOReportConfig } from '@/lib/rdoApi';

interface RDOExportButtonsProps {
  config?: RDOReportConfig;
  className?: string;
}

export function RDOExportButtons({ config = {}, className = '' }: RDOExportButtonsProps) {
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingXlsx, setExportingXlsx] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const medicoes = getAllMedicoes();

  const handleExportPdf = async () => {
    if (medicoes.length === 0) {
      toast.warning('Nenhuma medicao para exportar');
      return;
    }
    setExportingPdf(true);
    try {
      await downloadRDOPdf(medicoes, config);
      toast.success('PDF exportado com sucesso');
    } catch (err) {
      toast.error(`Erro ao exportar PDF: ${err instanceof Error ? err.message : 'erro desconhecido'}`);
    }
    setExportingPdf(false);
  };

  const handleExportXlsx = async () => {
    if (medicoes.length === 0) {
      toast.warning('Nenhuma medicao para exportar');
      return;
    }
    setExportingXlsx(true);
    try {
      await downloadRDOXlsx(medicoes, config);
      toast.success('Excel exportado com sucesso');
    } catch (err) {
      toast.error(`Erro ao exportar Excel: ${err instanceof Error ? err.message : 'erro desconhecido'}`);
    }
    setExportingXlsx(false);
  };

  const handleExportCsv = async () => {
    if (medicoes.length === 0) {
      toast.warning('Nenhuma medicao para exportar');
      return;
    }
    setExportingCsv(true);
    try {
      await downloadRDOCsv(medicoes, config);
      toast.success('CSV exportado com sucesso');
    } catch (err) {
      toast.error(`Erro ao exportar CSV: ${err instanceof Error ? err.message : 'erro desconhecido'}`);
    }
    setExportingCsv(false);
  };

  const handleSync = async () => {
    if (medicoes.length === 0) {
      toast.warning('Nenhuma medicao para sincronizar');
      return;
    }
    setSyncing(true);
    try {
      const result = await syncMedicoes(medicoes);
      toast.success(`${result.synced} medicoes sincronizadas`);
    } catch (err) {
      toast.warning('Sem conexao — medicoes salvas para sincronizar depois');
    }
    setSyncing(false);
  };

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <Button
        variant="outline"
        size="sm"
        className="h-8 text-xs font-mono gap-1.5"
        onClick={handleExportPdf}
        disabled={exportingPdf || medicoes.length === 0}
      >
        {exportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
        Exportar PDF
      </Button>

      <Button
        variant="outline"
        size="sm"
        className="h-8 text-xs font-mono gap-1.5"
        onClick={handleExportXlsx}
        disabled={exportingXlsx || medicoes.length === 0}
      >
        {exportingXlsx ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
        Exportar Excel
      </Button>

      <Button
        variant="outline"
        size="sm"
        className="h-8 text-xs font-mono gap-1.5"
        onClick={handleExportCsv}
        disabled={exportingCsv || medicoes.length === 0}
      >
        {exportingCsv ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
        Exportar CSV
      </Button>

      <Button
        variant="default"
        size="sm"
        className="h-8 text-xs font-mono gap-1.5"
        onClick={handleSync}
        disabled={syncing || medicoes.length === 0}
      >
        {syncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
        Sincronizar ({medicoes.length})
      </Button>
    </div>
  );
}

export default RDOExportButtons;
