import { useState } from 'react';
import { MapPin, LayoutGrid, Upload, Droplet, FileText, Hash, DollarSign, Settings, Database, Activity, Calendar, Map } from 'lucide-react';

interface SidebarProps {
  activePage: string;
  onNavigate: (page: string) => void;
  osCount: number;
  trechoCount: number;
}

const groups = [
  {
    label: 'Principal',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
      { id: 'importar', label: 'Importar Dados', icon: Upload },
    ],
  },
  {
    label: '🔴 RDO Hydro',
    labelColor: 'text-cd-rose',
    items: [
      { id: 'rdo', label: 'RDO Central', icon: Activity, badge: 'HUB', isRdo: true },
    ],
  },
  {
    label: 'HydroNetwork',
    items: [
      { id: 'esgoto', label: 'Rede de Esgoto', icon: Droplet },
      { id: 'ns', label: 'Notas de Serviço OSE ★', icon: FileText, highlight: true },
      { id: 'hidraulica', label: 'Hidráulica QEsg', icon: Droplet },
      { id: 'quant', label: 'Quantitativos', icon: Hash },
      { id: 'orc', label: 'Orçamento', icon: DollarSign },
    ],
  },
  {
    label: 'Avançados',
    items: [
      { id: 'epanet', label: 'EPANET / QWater', icon: Activity },
      { id: 'cron', label: 'Cronograma CPM', icon: Calendar },
      { id: 'mapa', label: 'Mapa Interativo', icon: Map },
    ],
  },
  {
    label: 'Sistema',
    items: [
      { id: 'cfg', label: 'Configurações', icon: Settings },
      { id: 'db', label: 'Banco de Dados Local', icon: Database },
    ],
  },
];

export default function Sidebar({ activePage, onNavigate, osCount, trechoCount }: SidebarProps) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const toggle = (label: string) => {
    setCollapsed(prev => ({ ...prev, [label]: !prev[label] }));
  };

  return (
    <nav className="w-[230px] min-w-[230px] bg-sidebar fixed top-0 bottom-0 left-0 z-[100] overflow-y-auto flex flex-col border-r border-sidebar-border">
      <div
        className="p-3.5 border-b border-sidebar-border flex items-center gap-2.5 cursor-pointer"
        onClick={() => onNavigate('dashboard')}
      >
        <div className="w-8 h-8 bg-cd-blue flex items-center justify-center flex-shrink-0">
          <MapPin className="w-4 h-4 text-foreground" />
        </div>
        <div>
          <div className="text-[10px] font-bold tracking-[.12em] uppercase text-foreground">ConstruData</div>
          <div className="text-[7px] text-sidebar-foreground tracking-[.15em] uppercase mt-px">Eng. SABESP · SANEPAR</div>
        </div>
      </div>

      {groups.map(group => (
        <div key={group.label} className="px-1 pt-1">
          <div
            className="text-[7px] text-sidebar-foreground tracking-[.18em] uppercase px-2 py-1.5 flex items-center justify-between cursor-pointer select-none hover:text-muted-foreground"
            onClick={() => toggle(group.label)}
          >
            <span className={group.labelColor || ''}>{group.label}</span>
            <span className="text-[9px] transition-transform" style={{ transform: collapsed[group.label] ? 'rotate(-90deg)' : 'none' }}>▾</span>
          </div>
          {!collapsed[group.label] && (
            <div>
              {group.items.map(item => {
                const Icon = item.icon;
                const isActive = activePage === item.id;
                const isRdo = 'isRdo' in item && item.isRdo;
                const isHl = 'highlight' in item && item.highlight;
                return (
                  <div
                    key={item.id}
                    className={`flex items-center gap-[7px] px-2.5 py-1.5 text-[9px] cursor-pointer transition-all border-l-2 ${
                      isActive
                        ? isRdo
                          ? 'text-cd-rose-light border-l-cd-rose bg-[hsla(347,77%,50%,.08)]'
                          : 'text-accent-foreground border-l-accent bg-[hsla(239,84%,67%,.1)]'
                        : isHl
                          ? 'text-[hsl(217,90%,72%)] border-transparent bg-[hsla(217,90%,56%,.06)] hover:text-foreground hover:bg-[hsla(0,0%,100%,.03)]'
                          : isRdo
                            ? 'text-[hsl(0,56%,25%)] border-transparent hover:text-cd-rose-light hover:bg-[hsla(347,77%,50%,.05)]'
                            : 'text-sidebar-foreground border-transparent hover:bg-[hsla(0,0%,100%,.03)] hover:text-foreground'
                    }`}
                    onClick={() => onNavigate(item.id)}
                  >
                    <Icon className="w-3 h-3 flex-shrink-0 opacity-50" />
                    <span className="flex-1">{item.label}</span>
                    {'badge' in item && item.badge && (
                      <span className="text-[6px] bg-cd-rose text-foreground px-1.5 py-px tracking-[.06em] flex-shrink-0">{item.badge}</span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ))}

      <div className="px-3 py-2 border-t border-sidebar-border mt-auto text-[7px] text-sidebar-foreground tracking-[.06em]">
        v4.0 · {osCount + trechoCount} registros · RDO Hub
      </div>
    </nav>
  );
}
