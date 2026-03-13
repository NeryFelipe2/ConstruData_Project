import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { ConfigPanel } from '@/components/dashboard/ConfigPanel';
import { useProjectStore, setConfig } from '@/store/useProjectStore';

const ConfigPage = () => {
  const { config } = useProjectStore();
  return (
    <SidebarLayout title="Configurações">
      <div className="max-w-4xl">
        <ConfigPanel config={config} onConfigChange={(c) => setConfig(c)} />
      </div>
    </SidebarLayout>
  );
};

export default ConfigPage;
