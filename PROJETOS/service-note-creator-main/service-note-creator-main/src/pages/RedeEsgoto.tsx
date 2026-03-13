import { useState } from 'react';
import { getTrechos, loadDemoData, setTrechos } from '@/lib/store';
import { getDIE, getManningN, hydro, f2, f3 } from '@/lib/engine';
import { toast } from 'sonner';

interface RedeEsgotoProps {
  onNavigate: (page: string) => void;
}

export default function RedeEsgoto({ onNavigate }: RedeEsgotoProps) {
  const [, setRefresh] = useState(0);
  const [search, setSearch] = useState('');
  const trechos = getTrechos();

  const filtered = trechos.filter(t => {
    if (!search) return true;
    const s = search.toLowerCase();
    return t.montante.toLowerCase().includes(s) || t.jusante.toLowerCase().includes(s) || (t.nomeRua || '').toLowerCase().includes(s);
  });

  const ext = trechos.reduce((s, t) => s + t.extensao, 0);
  const pvs = new Set(trechos.flatMap(t => [t.montante, t.jusante])).size;

  const trechoStatus = (t: typeof trechos[0]) => {
    const dn = t.dn > 2 ? t.dn : t.dn * 1000;
    const die = getDIE(dn, t.material);
    const hr = (t.cotaTerrenoMontante || 0) - (t.cotaFundoMontante || 0) - die;
    const decl = (t.declividade || 0) * 1000;
    if (hr < 0.6 || decl < 0) return 'err';
    if (hr < 0.9 || decl < 0.5) return 'warn';
    return 'ok';
  };

  const handleDemo = () => {
    loadDemoData();
    setRefresh(r => r + 1);
    toast.success('Demo carregado: ' + getTrechos().length + ' trechos');
  };

  const handleNewTrecho = () => {
    const n = trechos.length + 1;
    const newTrechos = [...trechos, {
      montante: 'PV-' + String(n).padStart(2, '0'), jusante: 'PV-' + String(n + 1).padStart(2, '0'),
      extensao: 50, dn: 200, material: 'PVC', cotaTerrenoMontante: 750, cotaTerrenoJusante: 749,
      cotaFundoMontante: 748, cotaFundoJusante: 746.9, profundidade: 2, declividade: 0.022, nomeRua: '',
    }];
    setTrechos(newTrechos);
    setRefresh(r => r + 1);
    toast.success('Novo trecho criado');
  };

  const handleDel = (idx: number) => {
    if (!confirm('Apagar trecho?')) return;
    const newTrechos = [...trechos];
    newTrechos.splice(idx, 1);
    setTrechos(newTrechos);
    setRefresh(r => r + 1);
    toast.success('Excluído');
  };

  const okCount = trechos.filter(t => trechoStatus(t) === 'ok').length;
  const warnCount = trechos.filter(t => trechoStatus(t) === 'warn').length;
  const errCount = trechos.filter(t => trechoStatus(t) === 'err').length;

  return (
    <div className="fade-in">
      <div className="flex justify-between items-center flex-wrap gap-2 mb-2.5">
        <div>
          <div className="text-[11px] font-bold mb-0.5">Rede de Esgoto — Trechos</div>
          <div className="text-[8px] text-muted-foreground">{trechos.length} trechos · {ext.toFixed(0)}m · {pvs} PVs</div>
        </div>
        <div className="flex gap-1.5 flex-wrap">
          <button className="btn-acc-cd" onClick={handleNewTrecho}>+ Novo</button>
          <button className="btn-out-cd" onClick={handleDemo}>⚡ Demo</button>
          <button className="btn-blue-cd" onClick={() => onNavigate('ns')}>📋 OS</button>
        </div>
      </div>

      <div className="flex gap-1.5 items-center mb-2.5 flex-wrap">
        <input className="fi" style={{ width: 160 }} placeholder="🔍 Buscar..." value={search} onChange={e => setSearch(e.target.value)} />
        <div className="ml-auto text-[8px]">
          <span className="text-[hsl(160,60%,65%)]">{okCount} OK</span> ·{' '}
          <span className="text-[hsl(43,96%,56%)]">{warnCount} ⚠</span> ·{' '}
          <span className="text-[hsl(0,86%,71%)]">{errCount} ✕</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {filtered.map((t, idx) => {
          const dn = t.dn > 2 ? t.dn : t.dn * 1000;
          const die = getDIE(dn, t.material);
          const decl = (t.declividade || 0) * 1000;
          const hr = (t.cotaTerrenoMontante || 0) - (t.cotaFundoMontante || 0) - die;
          const hy = hydro(dn / 1000, decl, getManningN(t.material), 1.5);
          const lv = Math.max(0.7, die + 0.08);
          const pgi = (t.cotaTerrenoMontante || 0) - (t.cotaFundoMontante || 0);
          const vol = t.extensao * lv * (pgi > 0 ? pgi : 0.8);
          const st = trechoStatus(t);
          const stColors = { ok: 'hsl(160,84%,39%)', warn: 'hsl(38,92%,50%)', err: 'hsl(0,72%,51%)' };
          return (
            <div key={idx} className="cd-card" style={{ borderLeft: `3px solid ${stColors[st]}` }}>
              <div className="flex justify-between mb-1">
                <div className="text-[10px] font-bold text-[hsl(217,90%,72%)]">{t.montante} → {t.jusante}</div>
                <span className="text-[11px] font-bold" style={{ color: stColors[st] }}>{st === 'ok' ? '✓' : st === 'warn' ? '⚠' : '✕'}</span>
              </div>
              <div className="text-[8px] text-[hsl(215,15%,60%)] mb-[7px]">DN{dn}mm {t.material} · {t.extensao}m · {t.nomeRua || '—'}</div>
              <div className="grid grid-cols-3 gap-1 mb-2">
                <div className="p-1 text-[7px] text-muted-foreground" style={{ background: 'hsl(var(--background))' }}><span className="text-[9px] font-bold block mb-px" style={{ color: 'hsl(186,100%,50%)' }}>{decl.toFixed(2)}‰</span>Decliv.</div>
                <div className="p-1 text-[7px] text-muted-foreground" style={{ background: 'hsl(var(--background))' }}><span className="text-[9px] font-bold block mb-px" style={{ color: hr < 0.9 ? 'hsl(0,86%,71%)' : 'hsl(160,60%,65%)' }}>{hr.toFixed(2)}m</span>HR</div>
                <div className="p-1 text-[7px] text-muted-foreground" style={{ background: 'hsl(var(--background))' }}><span className="text-[9px] font-bold block mb-px" style={{ color: 'hsl(25,95%,60%)' }}>{vol.toFixed(1)}m³</span>Volume</div>
              </div>
              <div className="flex gap-1 flex-wrap">
                <button className="btn-blue-cd" onClick={() => onNavigate('ns')}>📋 OS</button>
                <button className="btn-red-cd" onClick={() => handleDel(idx)}>✕</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
