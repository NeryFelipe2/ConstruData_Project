import { useState, useRef, useCallback } from 'react';
import { setTrechos, getTrechos, loadDemoData } from '@/lib/store';
import { toast } from 'sonner';
import type { Trecho } from '@/lib/store';

interface LogEntry {
  time: string;
  type: 'INFO' | 'OK' | 'WARN' | 'ERR';
  msg: string;
}

interface ImportarDadosProps {
  onNavigate: (page: string) => void;
}

function now() {
  return new Date().toTimeString().slice(0, 8);
}

export default function ImportarDados({ onNavigate }: ImportarDadosProps) {
  const [logs, setLogs] = useState<LogEntry[]>([
    { time: now(), type: 'OK', msg: 'ConstruData v4 · localStorage ativo · aguardando arquivo' },
  ]);
  const [progress, setProgress] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLDivElement>(null);

  const addLog = useCallback((type: LogEntry['type'], msg: string) => {
    setLogs(prev => [...prev, { time: now(), type, msg }]);
    setTimeout(() => {
      if (logRef.current) logRef.current.scrollTop = 99999;
    }, 50);
  }, []);

  const parseCSV = useCallback((txt: string, name: string) => {
    addLog('INFO', 'Parseando CSV...');
    const lines = txt.split(/\r?\n/).filter(l => l.trim());
    const header = lines[0].split(/[;,\t]/);
    addLog('INFO', 'Headers: ' + header.slice(0, 8).join(', '));
    const existing = getTrechos();
    const newTrechos: Trecho[] = [...existing];
    let count = 0;
    for (let i = 1; i < lines.length; i++) {
      const c = lines[i].split(/[;,\t]/);
      if (c.length < 4) continue;
      newTrechos.push({
        montante: c[0] || 'PV-' + i,
        jusante: c[1] || 'PV-' + (i + 1),
        extensao: parseFloat(c[2]) || 0,
        dn: parseFloat(c[3]) || 150,
        material: c[4] || 'PVC',
        cotaTerrenoMontante: parseFloat(c[5]) || 0,
        cotaTerrenoJusante: parseFloat(c[6]) || 0,
        cotaFundoMontante: parseFloat(c[7]) || 0,
        cotaFundoJusante: parseFloat(c[8]) || 0,
        profundidade: parseFloat(c[9]) || 0,
        declividade: parseFloat(c[10]) || 0,
        nomeRua: c[11] || '',
      });
      count++;
      setProgress(Math.round((i / lines.length) * 100));
    }
    setTrechos(newTrechos);
    addLog('OK', count + ' trechos importados de ' + name);
    toast.success(count + ' trechos importados');
    setProgress(null);
  }, [addLog]);

  const parseDXF = useCallback((txt: string, name: string) => {
    addLog('INFO', 'Parseando DXF (scan XDATA ProSaneamento)...');
    const lines = txt.split(/\r?\n/);
    addLog('INFO', name + ': ' + lines.length + ' linhas');
    const existing = getTrechos();
    const newTrechos: Trecho[] = [...existing];
    let tuboCount = 0;
    let inPoly = false;
    let verts: { x: number; y: number }[] = [];
    let curLayer = '';

    for (let i = 0; i < lines.length; i++) {
      const l = lines[i].trim();
      if (l === '0' && lines[i + 1]?.trim() === 'LWPOLYLINE') {
        inPoly = true;
        verts = [];
        curLayer = '';
        i++;
      } else if (inPoly) {
        const code = parseInt(l);
        if (l === '0' && lines[i + 1]?.trim() !== 'VERTEX') {
          if (verts.length >= 2) {
            tuboCount++;
            const ext = verts.reduce((s, _, j) =>
              j > 0 ? s + Math.hypot(verts[j].x - verts[j - 1].x, verts[j].y - verts[j - 1].y) : s, 0);
            newTrechos.push({
              montante: 'PT-' + tuboCount + 'A',
              jusante: 'PT-' + tuboCount + 'B',
              extensao: Math.round(ext * 100) / 100,
              dn: 150,
              material: 'PVC',
              cotaTerrenoMontante: 0,
              cotaTerrenoJusante: 0,
              cotaFundoMontante: 0,
              cotaFundoJusante: 0,
              profundidade: 0,
              declividade: 0,
              nomeRua: curLayer,
            });
          }
          inPoly = false;
        }
        if (code === 8 && lines[i + 1]) curLayer = lines[i + 1].trim();
        if (code === 10 && lines[i + 1]) verts.push({ x: parseFloat(lines[i + 1]), y: 0 });
        if (code === 20 && verts.length > 0) verts[verts.length - 1].y = parseFloat(lines[i + 1] || '0');
      }
      if (i % 1000 === 0) setProgress(Math.round((i / lines.length) * 100));
    }
    setTrechos(newTrechos);
    addLog('OK', 'DXF: ' + tuboCount + ' tubos encontrados (geometria)');
    addLog('WARN', 'Cotas XDATA: abra o DXF com ProSaneamento para obter CT/GI');
    toast.success(tuboCount + ' trechos do DXF');
    setProgress(null);
  }, [addLog]);

  const readFile = useCallback((f: File) => {
    addLog('INFO', 'Lendo: ' + f.name + ' (' + Math.round(f.size / 1024) + 'KB)');
    setProgress(0);
    const r = new FileReader();
    r.onload = (ev) => {
      const txt = ev.target?.result as string;
      if (f.name.endsWith('.csv') || f.name.endsWith('.txt')) {
        parseCSV(txt, f.name);
      } else if (f.name.endsWith('.dxf')) {
        parseDXF(txt, f.name);
      } else {
        addLog('WARN', 'Formato não suportado: ' + f.name);
        setProgress(null);
      }
    };
    r.readAsText(f);
  }, [addLog, parseCSV, parseDXF]);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) readFile(f);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) readFile(f);
  };

  const handleDemo = () => {
    loadDemoData();
    addLog('OK', 'Demo SANEPAR carregado: ' + getTrechos().length + ' trechos');
    toast.success('Demo carregado: ' + getTrechos().length + ' trechos');
  };

  const logColors: Record<string, string> = {
    INFO: 'hsl(217,90%,72%)',
    OK: 'hsl(160,60%,65%)',
    WARN: 'hsl(43,96%,56%)',
    ERR: 'hsl(0,86%,71%)',
  };

  return (
    <div className="fade-in">
      <div className="section-header">Importar Dados</div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div>
          {/* Upload area */}
          <div className="cd-card mb-2.5">
            <div className="cd-card-title">Upload de Arquivo</div>
            <div
              className="border-2 border-dashed p-8 text-center cursor-pointer transition-colors"
              style={{ borderColor: dragging ? 'hsl(var(--accent))' : 'hsl(0 0% 13%)' }}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileRef.current?.click()}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="32" height="32" style={{ margin: '0 auto 8px', display: 'block', opacity: 0.15 }}>
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" />
              </svg>
              <div className="text-[9px] text-muted-foreground">Arraste ou clique para selecionar</div>
              <div className="text-[7px] mt-1" style={{ color: 'hsl(0 0% 20%)' }}>CSV · DXF (ProSaneamento/Civil 3D) · TXT</div>
            </div>
            <input ref={fileRef} type="file" className="hidden" accept=".csv,.dxf,.txt" onChange={handleFile} />
          </div>

          {/* Demo */}
          <div className="cd-card">
            <div className="cd-card-title">Carregar Demo</div>
            <button className="btn-acc-cd w-full mb-1.5" onClick={handleDemo}>⚡ Template Rede de Esgoto SANEPAR</button>
            <button className="btn-out-cd w-full" onClick={() => onNavigate('ns')}>📋 Ir direto para Nota de Serviço</button>
          </div>
        </div>

        {/* Log */}
        <div className="cd-card">
          <div className="cd-card-title">Log de Importação</div>
          <div
            ref={logRef}
            className="font-mono text-[8px] p-2.5 overflow-y-auto leading-[1.9]"
            style={{ background: 'hsl(0 0% 2%)', border: '1px solid hsl(0 0% 9%)', height: 150 }}
          >
            {logs.map((l, i) => (
              <div key={i} className="flex gap-2">
                <span style={{ color: 'hsl(0 0% 17%)', minWidth: 54 }}>{l.time}</span>
                <span style={{ color: logColors[l.type] }}>[{l.type}] {l.msg}</span>
              </div>
            ))}
          </div>
          {progress !== null && (
            <div className="mt-2">
              <div className="text-[8px] text-muted-foreground mb-1">Processando... {progress}%</div>
              <div className="h-1" style={{ background: 'hsl(0 0% 7%)' }}>
                <div className="h-full transition-all" style={{ width: progress + '%', background: 'hsl(var(--accent))' }} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
