import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { CostEngine } from '@/components/custos/CostEngine';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';
import { DollarSign, Calendar, Edit3,MapIcon } from 'lucide-react';

/**
 * Motor de Custos page — SINAPI/SABESP database + custom imports + BDI calculator.
 */
export default function MotorCustos() {
  const navigate = useNavigate();

  return (
    <SidebarLayout
      title="Motor de Custos"
      actions={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="font-mono text-xs gap-1" onClick={() => navigate('/edicao-trechos')}>
            <Edit3 className="w-3 h-3" /> Trechos
          </Button>
          <Button variant="outline" size="sm" className="font-mono text-xs gap-1" onClick={() => navigate('/cronograma-obras')}>
            <Calendar className="w-3 h-3" /> Cronograma
          </Button>
          <Button variant="outline" size="sm" className="font-mono text-xs gap-1" onClick={() => navigate('/mapa')}>
            <MapIcon className="w-3 h-3" /> Mapa
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <DollarSign className="w-5 h-5 text-primary" />
          <h1 className="text-lg font-mono font-bold">Motor de Custos</h1>
          <span className="text-xs font-mono text-muted-foreground">
            SINAPI · SABESP · Custos Customizados · BDI (TCU 2622/2013)
          </span>
        </div>
        <CostEngine />
      </div>
    </SidebarLayout>
  );
}
