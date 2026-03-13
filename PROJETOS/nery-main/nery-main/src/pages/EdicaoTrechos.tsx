import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { TrechosEditor } from '@/components/trechos/TrechosEditor';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';
import { Edit3, Calendar, Map, DollarSign } from 'lucide-react';

/**
 * Standalone "Edição por Trechos" page.
 * Works independently but is fully integrated via EventBus with
 * Cronograma, Mapa and Custos modules.
 */
export default function EdicaoTrechos() {
  const navigate = useNavigate();

  return (
    <SidebarLayout
      title="Edição por Trechos"
      actions={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="font-mono text-xs gap-1" onClick={() => navigate('/cronograma-obras')}>
            <Calendar className="w-3 h-3" /> Cronograma
          </Button>
          <Button variant="outline" size="sm" className="font-mono text-xs gap-1" onClick={() => navigate('/motor-custos')}>
            <DollarSign className="w-3 h-3" /> Custos
          </Button>
          <Button variant="outline" size="sm" className="font-mono text-xs gap-1" onClick={() => navigate('/mapa')}>
            <Map className="w-3 h-3" /> Mapa
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Edit3 className="w-5 h-5 text-primary" />
          <h1 className="text-lg font-mono font-bold">Editor de Trechos</h1>
          <span className="text-xs font-mono text-muted-foreground">
            Duplo clique para editar · Seleção em lote · Histórico de alterações
          </span>
        </div>
        <TrechosEditor />
      </div>
    </SidebarLayout>
  );
}
