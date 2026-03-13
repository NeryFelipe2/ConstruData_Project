import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { LogViewer } from '@/components/dashboard/LogViewer';
import { useProcessingLog } from '@/hooks/useProcessingLog';

const LogsPage = () => {
  const { logs } = useProcessingLog();
  return (
    <SidebarLayout title="Logs de Processamento">
      <LogViewer logs={logs} />
    </SidebarLayout>
  );
};

export default LogsPage;
