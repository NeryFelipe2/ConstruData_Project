import {
  Home, Upload, Droplets, FileSpreadsheet, Calculator,
  Calendar, Map, Settings, BarChart3, DollarSign,
  FileText, Layers, ChevronDown, Wrench, Globe, Download,
  Waves, Brain, FolderOpen, Zap, Shield, Search, Route,
  Edit3,
} from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent,
  SidebarGroupLabel, SidebarMenu, SidebarMenuButton, SidebarMenuItem,
  SidebarHeader, SidebarFooter,
} from "@/components/ui/sidebar";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

interface SidebarSection {
  key: string;
  label: string;
  items: { title: string; url: string; icon: React.ComponentType<{ className?: string }> }[];
}

const sections: SidebarSection[] = [
  {
    key: "main",
    label: "Menu Principal",
    items: [
      { title: "Dashboard", url: "/dashboard", icon: Home },
      { title: "Importar Dados", url: "/importar", icon: Upload },
    ],
  },
  {
    key: "hydro",
    label: "HydroNetwork",
    items: [
      { title: "Rede de Esgoto", url: "/hydronetwork/esgoto", icon: Droplets },
      { title: "Edição por Trechos", url: "/edicao-trechos", icon: Edit3 },
      { title: "Quantitativos", url: "/hydronetwork/quantitativos", icon: Calculator },
      { title: "Motor de Custos", url: "/motor-custos", icon: DollarSign },
      { title: "Configuração", url: "/hydronetwork/trechos", icon: Wrench },
    ],
  },
  {
    key: "qwater",
    label: "QWater / QEsg",
    items: [
      { title: "Simulação EPANET", url: "/simulacao-epanet", icon: Waves },
      { title: "Dimensionamento (pypeflow)", url: "/dimensionamento", icon: Wrench },
      { title: "Transientes (TSNet)", url: "/transientes", icon: Zap },
      { title: "Resiliência (WNTR)", url: "/resiliencia", icon: Shield },
      { title: "Vazamentos (LeakDB)", url: "/vazamentos", icon: Search },
    ],
  },
  {
    key: "gis",
    label: "GIS / GeoAI",
    items: [
      { title: "GeoAI · Análise Espacial", url: "/geoai", icon: Brain },
      { title: "QGIS / Global Mapper", url: "/ferramentas-gis", icon: Globe },
      { title: "Mapa Interativo", url: "/mapa", icon: Map },
      { title: "Civil3D Avançado", url: "/civil3d", icon: Layers },
    ],
  },
  {
    key: "rdo",
    label: "Centro de Integração",
    items: [
      { title: "RDO Hydro · Orquestrador", url: "/rdo-hydro", icon: FolderOpen },
      { title: "Cronograma CPM / Gantt", url: "/cronograma-obras", icon: Calendar },
    ],
  },
  {
    key: "visualization",
    label: "Visualização",
    items: [
      { title: "Gráficos", url: "/hydronetwork/graficos", icon: BarChart3 },
      { title: "Mapa Interativo", url: "/mapa", icon: Map },
    ],
  },
  {
    key: "export",
    label: "Exportação",
    items: [
      { title: "Exportar Excel", url: "/exportar/excel", icon: FileSpreadsheet },
      { title: "Exportar HTML", url: "/exportar/html", icon: FileText },
      { title: "Exportar GeoJSON/SHP", url: "/exportar/geo", icon: Globe },
      { title: "Download Completo", url: "/exportar/tudo", icon: Download },
    ],
  },
  {
    key: "system",
    label: "Sistema",
    items: [
      { title: "Configurações", url: "/config", icon: Settings },
      { title: "Logs", url: "/logs", icon: Layers },
    ],
  },
];

export function AppSidebar() {
  const location = useLocation();

  return (
    <Sidebar>
      <SidebarHeader className="p-4 border-b border-sidebar-border">
        <NavLink to="/" className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-none bg-[hsl(var(--sabesp-blue))] flex items-center justify-center">
            <Droplets className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="font-mono font-bold text-sm text-sidebar-foreground tracking-tight uppercase">
              ConstruData
            </div>
            <div className="font-mono text-[10px] text-sidebar-foreground/60 uppercase tracking-widest">
              Engenharia SABESP
            </div>
          </div>
        </NavLink>
      </SidebarHeader>

      <SidebarContent className="px-2 py-2">
        {sections.map((section) => (
          <Collapsible key={section.key} defaultOpen className="group/collapsible">
            <SidebarGroup>
              <CollapsibleTrigger asChild>
                <SidebarGroupLabel className="cursor-pointer flex items-center justify-between font-mono text-[10px] uppercase tracking-widest text-sidebar-foreground/50 hover:text-sidebar-foreground/80 transition-colors">
                  {section.label}
                  <ChevronDown className="w-3 h-3 transition-transform group-data-[state=closed]/collapsible:rotate-[-90deg]" />
                </SidebarGroupLabel>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {section.items.map((item) => {
                      const isActive = location.pathname === item.url || location.pathname.startsWith(item.url + '/');
                      return (
                        <SidebarMenuItem key={item.title}>
                          <SidebarMenuButton asChild isActive={isActive}>
                            <NavLink to={item.url} className="font-mono text-xs">
                              <item.icon className="w-4 h-4" />
                              <span>{item.title}</span>
                            </NavLink>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      );
                    })}
                  </SidebarMenu>
                </SidebarGroupContent>
              </CollapsibleContent>
            </SidebarGroup>
          </Collapsible>
        ))}
      </SidebarContent>

      <SidebarFooter className="p-3 border-t border-sidebar-border">
        <div className="font-mono text-[9px] text-sidebar-foreground/40 text-center uppercase">
          Sistema Integrado de Engenharia v2.0
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
