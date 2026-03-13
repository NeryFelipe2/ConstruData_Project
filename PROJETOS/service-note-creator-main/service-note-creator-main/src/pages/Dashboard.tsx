import { getOS, getTrechos } from '@/lib/store';
import { dbSize } from '@/lib/engine';

interface DashboardProps {
  onNavigate: (page: string) => void;
}

export default function Dashboard({ onNavigate }: DashboardProps) {
  const os = getOS();
  const trechos = getTrechos();
  const ext = trechos.reduce((s, t) => s + t.extensao, 0);
  const pvs = new Set(trechos.flatMap(t => [t.montante, t.jusante])).size;

  return (
    <div className="fade-in">
      <div className="hero-section">
        <h2 className="text-sm font-bold tracking-[.06em] uppercase mb-1.5 text-foreground relative z-10">
          Sistema Integrado de Engenharia · v4 · RDO Hydro Hub
        </h2>
        <p className="text-[9px] text-foreground/65 max-w-xl leading-[1.75] mb-3.5 relative z-10">
          Plataforma completa com banco de dados local (localStorage) — RDO como hub central de integração,
          DXF ProSaneamento/Civil 3D, Notas de Serviço OSE formato SANEPAR, perfil longitudinal SVG,
          quantitativos, orçamento SINAPI, Gantt CPM, Motor de Custos BDI TCU 2622/2013.
        </p>
        <div className="flex gap-[7px] flex-wrap relative z-10">
          <button className="btn-pri" onClick={() => onNavigate('importar')}>↑ Importar DXF / CSV</button>
          <button className="btn-out-cd" onClick={() => onNavigate('ns')}>📋 Notas de Serviço OSE</button>
        </div>
      </div>

      <div className="section-header">Projeto Atual</div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 mb-4">
        <div className="sc-card"><div className="sc-value text-[hsl(217,90%,72%)]">{trechos.length}</div><div className="sc-label">Trechos</div></div>
        <div className="sc-card"><div className="sc-value text-[hsl(160,60%,65%)]">{ext.toFixed(0)}m</div><div className="sc-label">Extensão</div></div>
        <div className="sc-card"><div className="sc-value text-[hsl(25,95%,60%)]">0m³</div><div className="sc-label">Vol. Escavação</div></div>
        <div className="sc-card"><div className="sc-value text-[hsl(263,70%,68%)]">R$0</div><div className="sc-label">Custo BDI</div></div>
        <div className="sc-card"><div className="sc-value text-[hsl(330,80%,68%)]">{pvs}</div><div className="sc-label">PVs</div></div>
        <div className="sc-card"><div className="sc-value text-[hsl(160,60%,65%)]">{os.length}</div><div className="sc-label">OS Salvas</div></div>
      </div>

      <div className="section-header mt-4">Módulos</div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        {[
          { id: 'ns', title: 'Notas de Serviço OSE ★', desc: 'Tabela SANEPAR PV→PV · Perfil · Volumes por faixa · NBR 9649', color: 'hsl(224,47%,33%)', iconColor: 'hsl(213,94%,79%)' },
          { id: 'importar', title: 'Importar Dados', desc: 'CSV · DXF ProSaneamento · XDATA PH_DATIDN/PH_DATTUB', color: 'hsl(214,60%,22%)', iconColor: 'hsl(213,94%,79%)' },
          { id: 'hidraulica', title: 'Hidráulica QEsg', desc: 'Manning · Tensão trativa · Y/D · ABNT NBR 9649', color: 'hsl(160,84%,20%)', iconColor: 'hsl(160,74%,70%)' },
          { id: 'db', title: 'Banco de Dados Local', desc: `localStorage · ${dbSize()}KB · sem internet · sem servidor`, color: 'hsl(24,10%,15%)', iconColor: 'hsl(33,10%,64%)' },
        ].map(mod => (
          <div
            key={mod.id}
            className="cd-card cursor-pointer hover:border-accent transition-colors"
            onClick={() => onNavigate(mod.id)}
          >
            <div className="flex gap-2.5">
              <div className="w-9 h-9 flex items-center justify-center flex-shrink-0" style={{ background: mod.color }}>
                <span style={{ color: mod.iconColor, fontSize: '16px' }}>📋</span>
              </div>
              <div>
                <div className="text-[10px] font-bold mb-1" style={{ color: mod.iconColor }}>{mod.title}</div>
                <div className="text-[8px] text-muted-foreground leading-[1.5]">{mod.desc}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
