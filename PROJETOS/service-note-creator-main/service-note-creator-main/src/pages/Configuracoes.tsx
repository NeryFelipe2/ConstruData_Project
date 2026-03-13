import { useState } from 'react';
import { getCFG, updateCFG, exportBackup, importBackup, clearAll, getOS, getTrechos } from '@/lib/store';
import { dbSize } from '@/lib/engine';
import { toast } from 'sonner';

export default function Configuracoes() {
  const cfg = getCFG();
  const [n, setN] = useState(String(cfg.n));
  const [k1, setK1] = useState(String(cfg.k1));
  const [k2, setK2] = useState(String(cfg.k2));
  const [c, setC] = useState(String(cfg.c));
  const [pc, setPc] = useState(String(cfg.pc));
  const [bdi, setBdi] = useState(String(cfg.bdi));

  const save = () => {
    updateCFG({ n: +n, k1: +k1, k2: +k2, c: +c, pc: +pc, bdi: +bdi });
    toast.success('Config salva');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const count = await importBackup(f);
      toast.success('Importado: ' + count + ' OS');
    } catch { toast.error('Arquivo inválido'); }
  };

  const handleClear = () => {
    if (!confirm('Apagar TODOS os dados?')) return;
    clearAll();
    toast.success('Banco limpo');
  };

  return (
    <div className="fade-in">
      <div className="section-header">Configurações</div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="cd-card">
          <div className="cd-card-title">Parâmetros Padrão</div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1"><label className="fl">n Manning</label><input className="fi" value={n} onChange={e => setN(e.target.value)} /></div>
            <div className="flex flex-col gap-1"><label className="fl">K1</label><input className="fi" value={k1} onChange={e => setK1(e.target.value)} /></div>
            <div className="flex flex-col gap-1"><label className="fl">K2</label><input className="fi" value={k2} onChange={e => setK2(e.target.value)} /></div>
            <div className="flex flex-col gap-1"><label className="fl">C retorno</label><input className="fi" value={c} onChange={e => setC(e.target.value)} /></div>
            <div className="flex flex-col gap-1"><label className="fl">Per capita (L/h.d)</label><input className="fi" value={pc} onChange={e => setPc(e.target.value)} /></div>
            <div className="flex flex-col gap-1"><label className="fl">BDI (%)</label><input className="fi" value={bdi} onChange={e => setBdi(e.target.value)} /></div>
          </div>
          <button className="btn-acc-cd mt-2" onClick={save}>💾 Salvar</button>
        </div>
        <div className="cd-card">
          <div className="cd-card-title">Banco de Dados · localStorage</div>
          <div className="text-[8px] text-muted-foreground leading-[2] mb-2.5">
            OS salvas: {getOS().length}<br />
            Trechos: {getTrechos().length}<br />
            Tamanho: {dbSize()} KB<br />
            Engine: localStorage
          </div>
          <div className="flex gap-1.5 flex-wrap">
            <button className="btn-out-cd" onClick={exportBackup}>↓ Exportar JSON</button>
            <label className="btn-out-cd cursor-pointer">
              ↑ Importar JSON
              <input type="file" className="hidden" accept=".json" onChange={handleImport} />
            </label>
            <button className="btn-red-cd" onClick={handleClear}>🗑 Limpar Tudo</button>
          </div>
        </div>
      </div>
    </div>
  );
}
