import { useState, useCallback, useMemo } from 'react';
import { calcOSE, generateProfile, f2, f3, getDIE, type OSEResult, type MontJusConfig, type CalcConfig } from '@/lib/engine';
import { getOS, addOS, deleteOS, getCFG } from '@/lib/store';
import { toast } from 'sonner';

export default function NotaServico() {
  const [activeTab, setActiveTab] = useState(0);
  const [curNS, setCurNS] = useState<OSEResult | null>(null);
  const [, setRefresh] = useState(0);

  // Form state
  const [mont, setMont] = useState<MontJusConfig>({ nome: 'PV-01', tipo: 'PV', ct: 756.840, gi: 754.890, dn: 200, mat: 'PVC', rua: 'Rua das Acácias' });
  const [jus, setJus] = useState<MontJusConfig>({ nome: 'PV-02', tipo: 'PV', ct: 755.920, gi: 753.560, dn: 200, mat: 'PVC' });
  const [cfg, setCfg] = useState<CalcConfig>({ numOS: 'NS-001', extensao: 52.3, espacamento: 20, arPadrao: 0, pop: 120, taxa: 200, k1: 1.2, k2: 1.5, coef: 0.8 });

  const os = getOS();

  const preview = useMemo(() => {
    const die = getDIE(mont.dn, mont.mat);
    const decl = cfg.extensao > 0 ? ((mont.gi - jus.gi) / cfg.extensao) * 1000 : 0;
    const lv = Math.max(0.7, die + 0.08);
    const esp = cfg.espacamento || 20;
    const nEst = esp > 0 ? Math.floor(cfg.extensao / esp) + 2 : 2;
    const hrM = mont.ct - mont.gi - die;
    const hrJ = jus.ct - jus.gi - die;
    const qProj = Math.max(1.5, (cfg.pop * cfg.taxa * cfg.coef * cfg.k1 * cfg.k2) / 86400);
    return { decl: f2(decl), die: f3(die), lv: f3(lv), est: nEst, hrM: f3(hrM), hrJ: f3(hrJ), q: f3(qProj) };
  }, [mont, jus, cfg]);

  const handleCalc = useCallback(() => {
    const result = calcOSE(mont, jus, cfg);
    addOS(result);
    setCurNS(result);
    setActiveTab(2);
    toast.success('OS ' + result.numOS + ' gerada e salva!');
  }, [mont, jus, cfg]);

  const loadOS = useCallback((numOS: string) => {
    const rec = getOS().find(o => o.numOS === numOS);
    if (!rec) return;
    setCurNS(rec);
    if (rec.estacoes?.[0]) {
      setMont({ nome: rec.pvMont, tipo: 'PV', ct: rec.estacoes[0].CT, gi: rec.estacoes[0].GI, dn: rec.dn, mat: rec.mat, rua: rec.rua });
      const last = rec.estacoes[rec.estacoes.length - 1];
      setJus({ nome: rec.pvJus, tipo: 'PV', ct: last.CT, gi: last.GI, dn: rec.dn, mat: rec.mat });
      setCfg(prev => ({ ...prev, numOS: rec.numOS, extensao: rec.extensao }));
    }
    setActiveTab(2);
    toast.success('OS ' + numOS + ' carregada');
  }, []);

  const delOS = useCallback((numOS: string) => {
    if (!confirm('Apagar OS ' + numOS + '?')) return;
    deleteOS(numOS);
    setRefresh(r => r + 1);
    toast.success('OS excluída');
  }, []);

  const loadDemo = () => {
    setMont({ nome: 'PV-01', tipo: 'PV', ct: 756.840, gi: 754.890, dn: 200, mat: 'PVC', rua: 'Rua das Acácias' });
    setJus({ nome: 'PV-02', tipo: 'PV', ct: 755.920, gi: 753.560, dn: 200, mat: 'PVC' });
    setCfg({ numOS: 'NS-DEMO-001', extensao: 52.3, espacamento: 20, arPadrao: 0, pop: 120, taxa: 200, k1: 1.2, k2: 1.5, coef: 0.8 });
    setActiveTab(1);
    toast.success('Demo carregado');
  };

  const tabs = [
    { label: '📋 OS Salvas', enabled: true },
    { label: '⚙ Entrada', enabled: true },
    { label: 'Tabela OSE', enabled: !!curNS },
    { label: 'Perfil', enabled: !!curNS },
    { label: 'Volumes', enabled: !!curNS },
    { label: 'Hidráulica', enabled: !!curNS },
  ];

  return (
    <div className="fade-in">
      {/* Hero */}
      <div className="hero-section" style={{ padding: '18px 20px', marginBottom: 14 }}>
        <h2 className="text-xs font-bold mb-1 text-foreground relative z-10">Nota de Serviço de Esgoto · Formato OSE SANEPAR</h2>
        <p className="text-[9px] text-foreground/65 mb-3 relative z-10">
          Tabela PV→PV com estacas · GI·GS·CR·G·PGI·HR·AR · Volumes por faixa (fórmula SANEPAR) · Perfil Longitudinal SVG · Manning · NBR 9649 · <strong>Dados salvos via localStorage</strong>
        </p>
        <div className="flex gap-1.5 flex-wrap relative z-10">
          <button className="btn-pri" onClick={() => setActiveTab(1)}>+ Nova OS</button>
          <button className="btn-out-cd" onClick={loadDemo}>⚡ Demo</button>
          {curNS && <button className="btn-out-cd" onClick={() => window.print()}>🖨 Imprimir PDF</button>}
          {curNS && <button className="btn-out-cd" onClick={() => exportCSV(curNS)}>↓ CSV</button>}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border mb-4 overflow-x-auto gap-0">
        {tabs.map((tab, i) => (
          <button
            key={i}
            className={`text-[8px] py-[7px] px-3.5 cursor-pointer border-b-2 font-mono tracking-[.06em] whitespace-nowrap transition-all ${
              activeTab === i ? 'text-accent-foreground border-accent' : 'text-muted-foreground border-transparent hover:text-foreground'
            }`}
            disabled={!tab.enabled}
            onClick={() => tab.enabled && setActiveTab(i)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 0: OS List */}
      {activeTab === 0 && (
        <div>
          {os.length === 0 ? (
            <div className="p-9 text-center text-[9px] text-muted-foreground border border-border">
              Nenhuma OS salva. Clique em <strong>+ Nova OS</strong> ou <strong>⚡ Demo</strong> para começar.
            </div>
          ) : (
            <div className="flex flex-col gap-[7px]">
              {[...os].reverse().map(o => (
                <div key={o.numOS} className="cd-card flex items-center justify-between gap-2.5 cursor-pointer hover:border-accent transition-colors">
                  <div>
                    <div className="text-[13px] font-bold text-accent-foreground">{o.numOS}</div>
                    <div className="text-[8px] text-muted-foreground mt-0.5">{o.pvMont} → {o.pvJus} · DN{o.dn}mm {o.mat} · {o.extensao}m</div>
                    <div className="text-[7px] text-sidebar-foreground mt-1 flex gap-2.5 flex-wrap">
                      <span>📍 {o.rua || '—'}</span>
                      <span>📦 {o.rv?.tot || 0} m³</span>
                      <span>📏 {o.hidro?.pMax || 0}m prof.max</span>
                      <span className={o.hidro?.hrOk ? 'text-[hsl(160,60%,65%)]' : 'text-[hsl(0,86%,71%)]'}>{o.hidro?.hrOk ? '✓ HR ok' : '⚠ HR!'}</span>
                      <span>💾 {o.data || ''}</span>
                    </div>
                  </div>
                  <div className="flex gap-1.5 flex-shrink-0 items-center">
                    <button className="btn-blue-cd" onClick={() => loadOS(o.numOS)}>↗ Abrir</button>
                    <button className="btn-red-cd" onClick={() => delOS(o.numOS)}>✕</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 1: Input */}
      {activeTab === 1 && (
        <div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-3">
            {/* Montante */}
            <div className="cd-card">
              <div className="cd-card-title" style={{ color: 'hsl(217,90%,72%)' }}>▲ PV Montante — Início do Trecho</div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1"><label className="fl">Nome / ID</label><input className="fi" value={mont.nome} onChange={e => setMont({ ...mont, nome: e.target.value })} /></div>
                <div className="flex flex-col gap-1"><label className="fl">Tipo</label><select className="fi" value={mont.tipo} onChange={e => setMont({ ...mont, tipo: e.target.value })}><option>PV</option><option>PI</option><option>PE</option><option>TL</option></select></div>
                <div className="flex flex-col gap-1"><label className="fl">CT — Cota Terreno (m)</label><input className="fi" type="number" step="0.001" value={mont.ct} onChange={e => setMont({ ...mont, ct: +e.target.value })} /></div>
                <div className="flex flex-col gap-1"><label className="fl">GI — Cota Fundo (m)</label><input className="fi" type="number" step="0.001" value={mont.gi} onChange={e => setMont({ ...mont, gi: +e.target.value })} /></div>
                <div className="flex flex-col gap-1"><label className="fl">DN (mm)</label><select className="fi" value={mont.dn} onChange={e => setMont({ ...mont, dn: +e.target.value })}><option>100</option><option>150</option><option>200</option><option>250</option><option>300</option><option>400</option><option>500</option><option>600</option></select></div>
                <div className="flex flex-col gap-1"><label className="fl">Material</label><select className="fi" value={mont.mat} onChange={e => setMont({ ...mont, mat: e.target.value })}><option>PVC</option><option>PEAD</option><option>Concreto</option><option>Cerâmica</option></select></div>
                <div className="flex flex-col gap-1 col-span-2"><label className="fl">Logradouro</label><input className="fi" value={mont.rua || ''} onChange={e => setMont({ ...mont, rua: e.target.value })} /></div>
              </div>
            </div>
            {/* Jusante */}
            <div className="cd-card">
              <div className="cd-card-title" style={{ color: 'hsl(43,96%,56%)' }}>▼ PV Jusante — Fim do Trecho</div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1"><label className="fl">Nome / ID</label><input className="fi" value={jus.nome} onChange={e => setJus({ ...jus, nome: e.target.value })} /></div>
                <div className="flex flex-col gap-1"><label className="fl">Tipo</label><select className="fi" value={jus.tipo} onChange={e => setJus({ ...jus, tipo: e.target.value })}><option>PV</option><option>PI</option><option>PE</option><option>TL</option></select></div>
                <div className="flex flex-col gap-1"><label className="fl">CT — Cota Terreno (m)</label><input className="fi" type="number" step="0.001" value={jus.ct} onChange={e => setJus({ ...jus, ct: +e.target.value })} /></div>
                <div className="flex flex-col gap-1"><label className="fl">GI — Cota Fundo (m)</label><input className="fi" type="number" step="0.001" value={jus.gi} onChange={e => setJus({ ...jus, gi: +e.target.value })} /></div>
                <div className="flex flex-col gap-1"><label className="fl">DN (mm)</label><select className="fi" value={jus.dn} onChange={e => setJus({ ...jus, dn: +e.target.value })}><option>100</option><option>150</option><option>200</option><option>250</option><option>300</option><option>400</option><option>500</option><option>600</option></select></div>
                <div className="flex flex-col gap-1"><label className="fl">Material</label><select className="fi" value={jus.mat} onChange={e => setJus({ ...jus, mat: e.target.value })}><option>PVC</option><option>PEAD</option><option>Concreto</option><option>Cerâmica</option></select></div>
              </div>
            </div>
          </div>
          {/* Config */}
          <div className="cd-card">
            <div className="cd-card-title">Configuração do Cálculo</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 mb-3">
              <div className="flex flex-col gap-1"><label className="fl">N.O.S.</label><input className="fi" value={cfg.numOS} onChange={e => setCfg({ ...cfg, numOS: e.target.value })} /></div>
              <div className="flex flex-col gap-1"><label className="fl">Extensão (m)</label><input className="fi" type="number" step="0.1" value={cfg.extensao} onChange={e => setCfg({ ...cfg, extensao: +e.target.value })} /></div>
              <div className="flex flex-col gap-1"><label className="fl">Espaç. Estacas</label><select className="fi" value={cfg.espacamento} onChange={e => setCfg({ ...cfg, espacamento: +e.target.value })}><option value="5">a 5m</option><option value="10">a 10m</option><option value="15">a 15m</option><option value="20">a 20m</option><option value="25">a 25m</option><option value="50">a 50m</option><option value="0">Só PVs</option></select></div>
              <div className="flex flex-col gap-1"><label className="fl">AR — Alt.Régua (m)</label><input className="fi" type="number" step="0.01" value={cfg.arPadrao} onChange={e => setCfg({ ...cfg, arPadrao: +e.target.value })} /></div>
              <div className="flex flex-col gap-1"><label className="fl">Pop. Contribuinte</label><input className="fi" type="number" value={cfg.pop} onChange={e => setCfg({ ...cfg, pop: +e.target.value })} /></div>
              <div className="flex flex-col gap-1"><label className="fl">Taxa per capita (L/h.d)</label><input className="fi" type="number" value={cfg.taxa} onChange={e => setCfg({ ...cfg, taxa: +e.target.value })} /></div>
              <div className="flex flex-col gap-1"><label className="fl">K1 diário</label><input className="fi" type="number" step="0.1" value={cfg.k1} onChange={e => setCfg({ ...cfg, k1: +e.target.value })} /></div>
              <div className="flex flex-col gap-1"><label className="fl">K2 horário</label><input className="fi" type="number" step="0.1" value={cfg.k2} onChange={e => setCfg({ ...cfg, k2: +e.target.value })} /></div>
              <div className="flex flex-col gap-1"><label className="fl">Coef. Retorno (C)</label><input className="fi" type="number" step="0.05" value={cfg.coef} onChange={e => setCfg({ ...cfg, coef: +e.target.value })} /></div>
            </div>
            {/* Preview */}
            <div className="cd-card mb-3" style={{ background: 'hsl(0 0% 4%)' }}>
              <div className="grid grid-cols-4 gap-[7px] text-[8px] text-muted-foreground">
                <div>Declividade: <span className="text-[hsl(217,90%,72%)]">{preview.decl}‰</span></div>
                <div>DIE: <span className="text-[hsl(217,90%,72%)]">{preview.die}m</span></div>
                <div>L.Vala: <span className="text-[hsl(217,90%,72%)]">{preview.lv}m</span></div>
                <div>Estações: <span className="text-[hsl(217,90%,72%)]">{preview.est}</span></div>
                <div>Vazão proj.: <span className="text-[hsl(160,60%,65%)]">{preview.q} L/s</span></div>
                <div>HR mont.: <span>{preview.hrM}m</span></div>
                <div>HR jus.: <span>{preview.hrJ}m</span></div>
              </div>
            </div>
            <button className="btn-acc-cd w-full justify-center py-2.5" onClick={handleCalc}>
              ▶ GERAR NOTA DE SERVIÇO
            </button>
          </div>
        </div>
      )}

      {/* Tab 2: OSE Table */}
      {activeTab === 2 && curNS && <OSETable ns={curNS} />}

      {/* Tab 3: Profile */}
      {activeTab === 3 && curNS && (
        <div>
          <div className="flex gap-1.5 flex-wrap mb-2.5">
            <button className="btn-out-cd" onClick={() => { const svg = generateProfile(curNS); downloadSVG(svg, curNS.numOS); }}>↓ SVG</button>
            <button className="btn-out-cd" onClick={() => window.print()}>🖨 Imprimir</button>
            <span className="text-[7px] text-muted-foreground py-1 ml-1">EV:10x · SIRGAS 2000 · NBR 9649</span>
          </div>
          <div className="overflow-x-auto border border-border" dangerouslySetInnerHTML={{ __html: generateProfile(curNS) }} />
        </div>
      )}

      {/* Tab 4: Volumes */}
      {activeTab === 4 && curNS && <VolumesTab ns={curNS} />}

      {/* Tab 5: Hidráulica */}
      {activeTab === 5 && curNS && <HidraulicaTab ns={curNS} />}
    </div>
  );
}

function OSETable({ ns }: { ns: OSEResult }) {
  const alerts = ns.estacoes.flatMap(e => e.al);
  return (
    <div>
      <div className="cd-card mb-2.5">
        <div className="text-[9px]"><strong>{ns.numOS}</strong> · {ns.pvMont} → {ns.pvJus} · DN{ns.dn}mm {ns.mat} · {ns.extensao}m · {ns.rua}</div>
      </div>
      <div className="flex gap-1.5 flex-wrap mb-2.5">
        {ns.hidro.hrOk ? <span className="np-ok">✓ HR ≥ 0.90m</span> : <span className="np-fail">✕ HR &lt; 0.90m</span>}
        {ns.hidro.iOk ? <span className="np-ok">✓ I ≥ 0.5‰</span> : <span className="np-fail">✕ I &lt; 0.5‰</span>}
        {ns.hidro.ttOk ? <span className="np-ok">✓ σ ≥ 1.0Pa</span> : <span className="np-fail">✕ σ &lt; 1.0Pa</span>}
        {ns.hidro.vMinOk ? <span className="np-ok">✓ V ≥ 0.6</span> : <span className="np-fail">✕ V &lt; 0.6</span>}
        {ns.hidro.vMaxOk ? <span className="np-ok">✓ V ≤ 5.0</span> : <span className="np-fail">✕ V &gt; 5.0</span>}
      </div>
      {alerts.length > 0 && (
        <div className="text-[8px] leading-[1.8] p-2 mb-2.5 border" style={{ background: 'hsla(38,92%,50%,.04)', borderColor: 'hsla(38,92%,50%,.15)', color: 'hsl(43,96%,56%)' }}>
          ⚠ {alerts.length} alertas: {alerts.join(' · ')}
        </div>
      )}
      <div className="overflow-auto max-h-[60vh]">
        <table className="ot-table">
          <thead>
            <tr>
              <th>Poço</th><th title="Distância Parcial">B (m)</th><th title="Cota Terreno">CT</th>
              <th title="Declividade ‰">I (‰)</th><th title="Geratriz Inferior" style={{ color: 'hsl(217,90%,72%)' }}>GI</th>
              <th title="Gabarito">G</th><th title="Diâm.Externo">DIE</th><th title="Geratriz Superior">GS</th>
              <th title="Cota Régua">CR</th><th title="Prof. GI" style={{ color: 'hsl(25,95%,60%)' }}>PGI</th>
              <th title="Recobrimento">HR</th><th title="Alt. Régua">AR</th>
              <th style={{ color: 'hsl(160,60%,65%)' }}>0-1m</th><th style={{ color: 'hsl(160,60%,65%)' }}>1-2m</th>
              <th style={{ color: 'hsl(43,96%,56%)' }}>2-3m</th><th style={{ color: 'hsl(25,95%,60%)' }}>3-4m</th>
              <th style={{ color: 'hsl(0,86%,71%)' }}>&gt;4m</th>
              <th style={{ color: 'hsl(0,0%,100%)', fontWeight: 700 }}>V.Tot</th>
            </tr>
          </thead>
          <tbody>
            {ns.estacoes.map((e, i) => (
              <tr key={i} style={e.isPV ? { background: 'hsla(217,90%,56%,.05)' } : e.al.length ? { background: 'hsla(38,92%,50%,.03)' } : {}}>
                <td style={e.isPV ? { color: 'hsl(213,94%,79%)' } : {}}>{e.nome}</td>
                <td>{e.dP > 0 ? f2(e.dP) : '—'}</td>
                <td>{f3(e.CT)}</td>
                <td style={{ color: 'hsl(186,100%,50%)' }}>{e.Ip > 0 ? f2(e.Ip) : '—'}</td>
                <td style={{ color: 'hsl(217,90%,72%)', fontWeight: 700 }}>{f3(e.GI)}</td>
                <td>{f3(e.G)}</td><td>{e.die}</td><td>{f3(e.GS)}</td><td>{f3(e.CR)}</td>
                <td style={{ color: e.PGI > 4 ? 'hsl(0,86%,71%)' : 'hsl(25,95%,60%)', fontWeight: 700 }}>{f2(e.PGI)}</td>
                <td style={e.HR < 0.9 ? { color: 'hsl(0,86%,71%)', fontWeight: 700 } : {}}>{f2(e.HR)}</td>
                <td>{f2(e.AR)}</td>
                <td style={{ color: 'hsl(160,60%,65%)' }}>{e.v0 > 0 ? f3(e.v0) : '—'}</td>
                <td style={{ color: 'hsl(160,60%,65%)' }}>{e.v1 > 0 ? f3(e.v1) : '—'}</td>
                <td style={{ color: 'hsl(43,96%,56%)' }}>{e.v2 > 0 ? f3(e.v2) : '—'}</td>
                <td style={{ color: 'hsl(25,95%,60%)' }}>{e.v3 > 0 ? f3(e.v3) : '—'}</td>
                <td style={{ color: 'hsl(0,86%,71%)' }}>{e.v4 > 0 ? f3(e.v4) : '—'}</td>
                <td style={{ fontWeight: 700 }}>{e.vT > 0 ? f3(e.vT) : '—'}</td>
              </tr>
            ))}
            <tr style={{ background: 'hsla(0,0%,100%,.03)', fontWeight: 700, borderTop: '1px solid hsl(0 0% 17%)' }}>
              <td>TOTAIS</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td>
              <td style={{ color: 'hsl(160,60%,65%)' }}>{f3(ns.rv.v0)}</td>
              <td style={{ color: 'hsl(160,60%,65%)' }}>{f3(ns.rv.v1)}</td>
              <td style={{ color: 'hsl(43,96%,56%)' }}>{f3(ns.rv.v2)}</td>
              <td style={{ color: 'hsl(25,95%,60%)' }}>{f3(ns.rv.v3)}</td>
              <td style={{ color: 'hsl(0,86%,71%)' }}>{f3(ns.rv.v4)}</td>
              <td>{f3(ns.rv.tot)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

function VolumesTab({ ns }: { ns: OSEResult }) {
  const tot = ns.rv.tot || 1;
  const bars = [
    { l: '0–1m', v: ns.rv.v0, c: 'hsl(160,60%,65%)' },
    { l: '1–2m', v: ns.rv.v1, c: 'hsl(160,60%,65%)' },
    { l: '2–3m', v: ns.rv.v2, c: 'hsl(43,96%,56%)' },
    { l: '3–4m', v: ns.rv.v3, c: 'hsl(25,95%,60%)' },
    { l: '>4m', v: ns.rv.v4, c: 'hsl(0,86%,71%)' },
  ];
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
      <div>
        <div className="cd-card mb-2.5">
          <div className="cd-card-title">Volumes por Faixa — Fórmula SANEPAR OSE</div>
          {bars.map(b => (
            <div key={b.l} className="flex items-center gap-2 mb-[7px]">
              <span className="text-[8px] text-muted-foreground w-10 flex-shrink-0">{b.l}</span>
              <div className="flex-1 h-2.5" style={{ background: 'hsl(0 0% 7%)' }}>
                <div className="h-full transition-all duration-700" style={{ width: `${(b.v / tot * 100).toFixed(1)}%`, background: b.c }} />
              </div>
              <span className="text-[8px] w-[75px] text-right flex-shrink-0" style={{ color: b.c }}>
                {f3(b.v)} m³ <span className="text-muted-foreground">({(b.v / tot * 100).toFixed(1)}%)</span>
              </span>
            </div>
          ))}
          <div className="border-t border-border pt-2.5 mt-2.5 flex justify-between text-[10px]">
            <span className="text-muted-foreground">TOTAL ESCAVAÇÃO:</span>
            <span className="font-bold text-sm">{f3(ns.rv.tot)} m³</span>
          </div>
        </div>
        <div className="cd-card">
          <div className="cd-card-title">Volume por Estação</div>
          <div className="overflow-x-auto max-h-[300px]">
            <table className="ot-table">
              <thead>
                <tr>
                  <th>Estação</th><th style={{ color: 'hsl(160,60%,65%)' }}>0-1</th><th style={{ color: 'hsl(160,60%,65%)' }}>1-2</th>
                  <th style={{ color: 'hsl(43,96%,56%)' }}>2-3</th><th style={{ color: 'hsl(25,95%,60%)' }}>3-4</th>
                  <th style={{ color: 'hsl(0,86%,71%)' }}>&gt;4</th><th>Total</th><th>PGI</th><th>L.Vala</th>
                </tr>
              </thead>
              <tbody>
                {ns.estacoes.filter(e => e.vT > 0).map((e, i) => (
                  <tr key={i}>
                    <td style={e.isPV ? { color: 'hsl(213,94%,79%)' } : {}}>{e.nome}</td>
                    <td style={{ color: 'hsl(160,60%,65%)' }}>{e.v0 > 0 ? f3(e.v0) : '—'}</td>
                    <td style={{ color: 'hsl(160,60%,65%)' }}>{e.v1 > 0 ? f3(e.v1) : '—'}</td>
                    <td style={{ color: 'hsl(43,96%,56%)' }}>{e.v2 > 0 ? f3(e.v2) : '—'}</td>
                    <td style={{ color: 'hsl(25,95%,60%)' }}>{e.v3 > 0 ? f3(e.v3) : '—'}</td>
                    <td style={{ color: 'hsl(0,86%,71%)' }}>{e.v4 > 0 ? f3(e.v4) : '—'}</td>
                    <td style={{ fontWeight: 700 }}>{f3(e.vT)}</td>
                    <td style={e.PGI > 4 ? { color: 'hsl(0,86%,71%)' } : {}}>{f2(e.PGI)}m</td>
                    <td>{f3(e.L)}m</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div className="cd-card">
        <div className="cd-card-title">Seção Tipo de Vala</div>
        <div className="flex justify-center">
          <svg viewBox="0 0 200 265" width="175" height="235">
            <rect x="0" y="0" width="200" height="38" fill="#111" />
            <text x="100" y="22" textAnchor="middle" fontSize="9" fill="#555">Superfície (CT)</text>
            <rect x="58" y="38" width="84" height="182" fill="#0a0f1a" stroke="#3b82f6" strokeWidth="1.5" />
            <rect x="58" y="38" width="84" height="38" fill="#1e3a5f" fillOpacity=".5" />
            <line x1="58" y1="76" x2="142" y2="76" stroke="#60a5fa" strokeWidth=".8" strokeDasharray="3,2" />
            <circle cx="100" cy="132" r="30" fill="#060d1a" stroke="#3b82f6" strokeWidth="2" />
            <circle cx="100" cy="132" r="24" fill="#1e3a8a" fillOpacity=".3" />
            <text x="100" y="136" textAnchor="middle" fontSize="10" fill="#60a5fa" fontWeight="bold">DN {ns.dn}</text>
            <line x1="58" y1="162" x2="142" y2="162" stroke="#f59e0b" strokeWidth=".8" strokeDasharray="3,2" />
            <rect x="58" y="200" width="84" height="20" fill="#2a1400" fillOpacity=".9" />
            <text x="50" y="44" fontSize="7" fill="#555">CT</text>
            <text x="50" y="80" fontSize="7" fill="#60a5fa">GS</text>
            <text x="50" y="165" fontSize="7" fill="#f59e0b">GI</text>
            <text x="100" y="252" textAnchor="middle" fontSize="8" fill="#555">L = {Math.max(0.7, ns.die + 0.08).toFixed(3)}m</text>
          </svg>
        </div>
        <div className="text-[8px] text-muted-foreground mt-2 leading-[1.9]">
          DIE = <span className="text-[hsl(217,90%,72%)]">{f3(ns.die)}m</span><br />
          Larg. vala = <span className="text-[hsl(217,90%,72%)]">{f3(Math.max(0.7, ns.die + 0.08))}m</span> = max(0.70; DIE+0.08)<br />
          Material = <span className="text-[hsl(217,90%,72%)]">{ns.mat}</span><br />
          n Manning = <span className="text-[hsl(217,90%,72%)]">{ns.n}</span>
        </div>
        <div className="text-[7px] text-sidebar-foreground mt-2.5 border-t border-border pt-[7px] leading-[1.9]">
          Fórmula SANEPAR (DEF):<br />
          L = max(0.70; DIE + 0.08)<br />
          M = B×L×IF(PGI&lt;1;PGI;1)<br />
          N = B×L×IF(PGI&gt;1;IF(PGI&lt;2;PGI-1;1);0)<br />
          O..Q idem para 2-3, 3-4, &gt;4m
        </div>
      </div>
    </div>
  );
}

function HidraulicaTab({ ns }: { ns: OSEResult }) {
  const cards = [
    { l: 'Decl. Média', v: ns.hidro.dM + '‰', ok: ns.hidro.iOk, norm: '≥0.5‰' },
    { l: 'Vel. Máxima', v: ns.hidro.velMax + ' m/s', ok: ns.hidro.vMaxOk, norm: '≤5.0 m/s' },
    { l: 'Vel. Mínima', v: ns.hidro.velMin + ' m/s', ok: ns.hidro.vMinOk, norm: '≥0.6 m/s' },
    { l: 'σ Mínima', v: ns.hidro.ttMin + ' Pa', ok: ns.hidro.ttOk, norm: '≥1.0 Pa' },
    { l: 'HR Mínimo', v: ns.hidro.hrMin + 'm', ok: ns.hidro.hrOk, norm: '≥0.90m' },
    { l: 'Prof. Máxima', v: ns.hidro.pMax + 'm', ok: ns.hidro.pMax <= 6, norm: '≤6.0m' },
    { l: 'Prof. Média', v: ns.hidro.pMed + 'm', ok: true, norm: 'info' },
    { l: 'Vazão Proj.', v: ns.hidro.q + ' L/s', ok: true, norm: 'QP' },
  ];
  return (
    <div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3.5">
        {cards.map(c => (
          <div key={c.l} className="sc-card" style={!c.ok ? { borderColor: 'hsl(0,56%,25%)', background: 'hsla(0,56%,25%,.1)' } : {}}>
            <div className="sc-value text-sm" style={!c.ok ? { color: 'hsl(0,86%,71%)' } : {}}>{c.v}</div>
            <div className="sc-label">{c.l}</div>
            <div className="text-[7px] mt-1" style={{ color: c.ok ? 'hsl(160,60%,65%)' : 'hsl(0,86%,71%)' }}>{c.ok ? '✓' : '✕'} {c.norm}</div>
          </div>
        ))}
      </div>
      <div className="cd-card">
        <div className="cd-card-title">Verificação NBR 9649 por Estação</div>
        <div className="overflow-x-auto max-h-[55vh]">
          <table className="ot-table">
            <thead>
              <tr>
                <th>Estação</th><th>I (‰)</th><th>Q proj</th><th>Q plena</th>
                <th>V (m/s)</th><th>Y/D%</th><th>σ (Pa)</th><th style={{ textAlign: 'center' }}>NBR</th>
              </tr>
            </thead>
            <tbody>
              {ns.estacoes.filter(e => e.Ip > 0).map((e, i) => {
                const vOk = e.vel >= 0.6 && e.vel <= 5, ydOk = e.yd <= 75, ttOk = e.tt >= 1;
                const ok = vOk && ydOk && ttOk;
                return (
                  <tr key={i} style={!ok ? { background: 'hsla(38,92%,50%,.04)' } : {}}>
                    <td style={e.isPV ? { color: 'hsl(213,94%,79%)' } : {}}>{e.nome}</td>
                    <td style={{ color: 'hsl(186,100%,50%)' }}>{f3(e.Ip)}</td>
                    <td>{f3(e.q)}</td>
                    <td style={{ color: 'var(--mu)' }}>{f3(e.qP)}</td>
                    <td style={{ color: !vOk ? 'hsl(0,86%,71%)' : 'hsl(160,60%,65%)', fontWeight: !vOk ? 700 : 400 }}>{e.vel.toFixed(4)}</td>
                    <td style={!ydOk ? { color: 'hsl(25,95%,60%)' } : {}}>{f2(e.yd)}%</td>
                    <td style={!ttOk ? { color: 'hsl(0,86%,71%)', fontWeight: 700 } : {}}>{f2(e.tt)}</td>
                    <td style={{ textAlign: 'center', fontWeight: 700, color: ok ? 'hsl(160,60%,65%)' : 'hsl(0,86%,71%)' }}>{ok ? '✓' : '✕'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="text-[7px] text-sidebar-foreground mt-2 border-t border-border pt-[7px] flex gap-4">
          <span>n={ns.n} ({ns.mat})</span>
          <span>DN {ns.dn}mm · DIE {ns.die}m</span>
          <span>NBR 9649 · V≥0.6 · σ≥1.0Pa · Y/D≤75%</span>
        </div>
      </div>
    </div>
  );
}

function exportCSV(ns: OSEResult) {
  const hdr = 'Poço;B(m);CT;I(‰);GI;G;DIE;GS;CR;PGI;HR;AR;Vol.0-1;Vol.1-2;Vol.2-3;Vol.3-4;Vol.>4;V.Total;Q(L/s);V(m/s);Y/D%;σ(Pa)';
  const rows = ns.estacoes.map(e => [e.nome, e.dP > 0 ? e.dP : '', e.CT, e.Ip > 0 ? e.Ip : '', e.GI, e.G, e.die, e.GS, e.CR, e.PGI, e.HR, e.AR, e.v0 || '', e.v1 || '', e.v2 || '', e.v3 || '', e.v4 || '', e.vT || '', e.q || '', e.vel || '', e.yd || '', e.tt || ''].join(';'));
  const csv = '\uFEFF' + hdr + '\n' + rows.join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `OS_${ns.numOS}_${ns.pvMont}-${ns.pvJus}.csv`;
  a.click();
}

function downloadSVG(svg: string, numOS: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  a.download = `Perfil_${numOS}.svg`;
  a.click();
}
