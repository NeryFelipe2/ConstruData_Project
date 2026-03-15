import { useState, useCallback, useRef } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Upload, FileText, CheckCircle, AlertCircle, Download, Trash2, Server, Monitor, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { parseDxfXdata } from "@/lib/dxfXdataParser";
import { setTrechos, getTrechos, loadDemoData, type Trecho } from "@/lib/store";
import { useNavigate } from "react-router-dom";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

type ProcessMode = 'browser' | 'backend';
type Status = 'idle' | 'reading' | 'uploading' | 'processing' | 'done' | 'error';

export default function ImportarDados() {
  const navigate = useNavigate();
  const [dragOver, setDragOver] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [importedCount, setImportedCount] = useState(getTrechos().length);
  const [status, setStatus] = useState<Status>('idle');
  const [progress, setProgress] = useState(0);
  const [mode, setMode] = useState<ProcessMode>('browser');
  const [fileName, setFileName] = useState('');
  const [fileSize, setFileSize] = useState(0);
  const [downloadLinks, setDownloadLinks] = useState<{ csv?: string; xlsx?: string }>({});
  const abortRef = useRef<AbortController | null>(null);

  const addLog = (msg: string) => setLogs(prev => [...prev, msg]);

  // ── Processar no BROWSER (TypeScript — XDATA do ProSaneamento) ────────────
  const processInBrowser = useCallback((file: File) => {
    setStatus('reading');
    setProgress(10);
    addLog(`[Browser] Lendo ${file.name}...`);

    const reader = new FileReader();
    reader.onprogress = (e) => {
      if (e.lengthComputable) setProgress(Math.round((e.loaded / e.total) * 40));
    };
    reader.onload = (e) => {
      const text = e.target?.result as string;
      setProgress(50);
      setStatus('processing');
      addLog('[Browser] Parseando XDATA do ProSaneamento...');

      if (file.name.toLowerCase().endsWith('.dxf')) {
        const { pvs, tubos, logs: parseLogs } = parseDxfXdata(text);
        parseLogs.forEach(l => addLog(`[Parser] ${l}`));

        if (tubos.length === 0) {
          addLog('[AVISO] Nenhum trecho com XDATA encontrado. Tente o modo Backend (ACIS).');
          toast.error('Nenhum trecho encontrado. Tente modo Backend.');
          setStatus('error');
          return;
        }

        setProgress(80);
        const trechos: Trecho[] = tubos.map((t, i) => {
          const pvi = pvs.get(t.pvIni);
          const pvf = pvs.get(t.pvFim);
          return {
            id: `T-${String(i + 1).padStart(3, '0')}`,
            montante: t.pvIni, jusante: t.pvFim,
            extensao: t.ext, dn: t.dn,
            material: t.material.replace('Tubo ', ''),
            cotaTerrenoMontante: pvi?.ct ?? 0, cotaTerrenoJusante: pvf?.ct ?? 0,
            cotaFundoMontante: pvi?.cf ?? 0, cotaFundoJusante: pvf?.cf ?? 0,
            profundidade: ((pvi?.prof ?? 0) + (pvf?.prof ?? 0)) / 2,
            declividade: t.ext > 0 ? Math.abs((pvi?.cf ?? 0) - (pvf?.cf ?? 0)) / t.ext : 0,
            nomeRua: t.rua, coordX: t.x1, coordY: t.y1,
            coordXJusante: t.x2, coordYJusante: t.y2,
          };
        });

        setTrechos(trechos);
        setImportedCount(trechos.length);
        setProgress(100);
        setStatus('done');
        addLog(`[OK] ${trechos.length} trechos importados com cotas XDATA`);
        toast.success(`${trechos.length} trechos importados`);

      } else if (file.name.toLowerCase().endsWith('.csv')) {
        const lines = text.split(/\r?\n/).filter(l => l.trim());
        if (lines.length < 2) { toast.error('CSV vazio'); setStatus('error'); return; }
        const delim = lines[0].includes(';') ? ';' : ',';
        const headers = lines[0].split(delim).map(h => h.trim().toLowerCase());
        const trechos: Trecho[] = [];

        for (let r = 1; r < lines.length; r++) {
          const cols = lines[r].split(delim).map(c => c.trim());
          if (cols.length < 4) continue;
          const get = (keys: string[]) => {
            for (const k of keys) {
              const idx = headers.findIndex(h => h.includes(k));
              if (idx >= 0 && cols[idx]) return cols[idx];
            }
            return '';
          };
          trechos.push({
            id: `T-${String(trechos.length + 1).padStart(3, '0')}`,
            montante: get(['montante', 'pv_mont', 'mont']) || `PV-${r}A`,
            jusante: get(['jusante', 'pv_jus', 'jus']) || `PV-${r}B`,
            extensao: parseFloat(get(['extensao', 'ext', 'comprimento'])) || 0,
            dn: parseInt(get(['dn', 'diametro', 'diam'])) || 200,
            material: get(['material', 'mat']) || 'PVC',
            cotaTerrenoMontante: parseFloat(get(['ct_mont', 'cota_terreno_mont', 'cota_ter'])) || 0,
            cotaTerrenoJusante: parseFloat(get(['ct_jus', 'cota_terreno_jus'])) || 0,
            cotaFundoMontante: parseFloat(get(['cf_mont', 'cota_fundo_mont', 'cota_col', 'gi_mont'])) || 0,
            cotaFundoJusante: parseFloat(get(['cf_jus', 'cota_fundo_jus', 'gi_jus'])) || 0,
            profundidade: parseFloat(get(['prof', 'profundidade'])) || 0,
            declividade: parseFloat(get(['decl', 'declividade'])) || 0,
            nomeRua: get(['rua', 'nome_rua', 'logradouro']) || '',
          });
        }

        if (trechos.length > 0) {
          setTrechos(trechos);
          setImportedCount(trechos.length);
          setProgress(100);
          setStatus('done');
          addLog(`[OK] ${trechos.length} trechos importados do CSV`);
          toast.success(`${trechos.length} trechos importados`);
        } else { toast.error('Nenhum trecho no CSV'); setStatus('error'); }
      } else {
        toast.error('Formato nao suportado');
        setStatus('error');
      }
    };
    reader.readAsText(file, 'latin1');
  }, []);

  // ── Processar no BACKEND (Python — ACIS 3DSOLIDs) ────────────────────────
  const processInBackend = useCallback(async (file: File) => {
    setStatus('uploading');
    setProgress(0);
    addLog(`[Backend] Enviando ${file.name} para ${API_URL}/api/upload-dxf...`);

    const formData = new FormData();
    formData.append('file', file);

    abortRef.current = new AbortController();

    try {
      const xhr = new XMLHttpRequest();
      const response = await new Promise<any>((resolve, reject) => {
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) {
            const pct = Math.round((e.loaded / e.total) * 60);
            setProgress(pct);
            if (pct === 60) {
              setStatus('processing');
              addLog('[Backend] Upload completo. Processando DXF (ACIS binary)...');
            }
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(JSON.parse(xhr.responseText));
          } else {
            try {
              const err = JSON.parse(xhr.responseText);
              reject(new Error(err.detail || `HTTP ${xhr.status}`));
            } catch {
              reject(new Error(`HTTP ${xhr.status}`));
            }
          }
        };
        xhr.onerror = () => reject(new Error('Erro de rede. Backend offline?'));
        xhr.ontimeout = () => reject(new Error('Timeout — DXF muito grande?'));
        xhr.timeout = 120000;
        xhr.open('POST', `${API_URL}/api/upload-dxf`);
        xhr.send(formData);
      });

      setProgress(90);

      // Converter response do backend para Trecho[] do store
      const trechos: Trecho[] = (response.trechos || []).map((t: any, i: number) => ({
        id: t.id || `T-${String(i + 1).padStart(3, '0')}`,
        montante: t.montante || t.pvInicio || '',
        jusante: t.jusante || t.pvFim || '',
        extensao: t.extensao_m || t.comprimento_m || 0,
        dn: t.dn_mm || 200,
        material: (t.material || 'PVC').replace('Tubo ', ''),
        cotaTerrenoMontante: t.cota_ter_m || t.cotaTerrenoInicio || 0,
        cotaTerrenoJusante: t.cota_ter_j || t.cotaTerrenoFim || 0,
        cotaFundoMontante: t.cota_col_m || t.cotaFundoInicio || 0,
        cotaFundoJusante: t.cota_col_j || t.cotaFundoFim || 0,
        profundidade: t.prof_m || t.profMedia_m || 0,
        declividade: t.declividade || 0,
        nomeRua: t.nome_rua || t.nomeRua || '',
        coordX: t.x_montante || t.coordX_inicio || 0,
        coordY: t.y_montante || t.coordY_inicio || 0,
        coordXJusante: t.x_jusante || t.coordX_fim || 0,
        coordYJusante: t.y_jusante || t.coordY_fim || 0,
      }));

      if (trechos.length > 0) {
        setTrechos(trechos);
        setImportedCount(trechos.length);
      }

      // Downloads
      if (response.downloads) {
        setDownloadLinks({
          csv: response.downloads.csv ? `${API_URL}${response.downloads.csv}` : undefined,
          xlsx: response.downloads.xlsx ? `${API_URL}${response.downloads.xlsx}` : undefined,
        });
      }

      // Log do resumo
      const r = response.resumo || {};
      addLog(`[Backend] ${r.n_trechos || trechos.length} trechos, ${r.n_caixas || 0} caixas`);
      addLog(`[Backend] ${r.caixas_com_cota || 0} caixas com cota 3D (ACIS)`);
      addLog(`[Backend] Extensao total: ${r.extensao_total || 0}m`);
      if (response.tempo_s) addLog(`[Backend] Tempo: ${response.tempo_s}s`);

      // Log entries do extrator
      (response.log || []).forEach((entry: any) => {
        if (typeof entry === 'string') addLog(`  ${entry}`);
        else if (entry.message) addLog(`  [${entry.level}] ${entry.message}`);
      });

      setProgress(100);
      setStatus('done');
      toast.success(`${trechos.length} trechos importados via backend (ACIS)`);

    } catch (err: any) {
      addLog(`[ERRO] ${err.message}`);
      toast.error(err.message);
      setStatus('error');
    }
  }, []);

  // ── Handler principal ─────────────────────────────────────────────────────
  const processFile = useCallback((file: File) => {
    // Validacoes
    if (file.size > MAX_FILE_SIZE) {
      toast.error(`Arquivo muito grande (${(file.size / 1024 / 1024).toFixed(1)}MB > 50MB)`);
      return;
    }

    const ext = file.name.toLowerCase().split('.').pop();
    if (!['dxf', 'csv', 'dwg'].includes(ext || '')) {
      toast.error('Formato invalido. Use .dxf, .csv ou .dwg');
      return;
    }

    setFileName(file.name);
    setFileSize(file.size);
    setLogs([`Arquivo: ${file.name} (${(file.size / 1024).toFixed(0)} KB)`]);
    setProgress(0);
    setDownloadLinks({});

    // DWG sempre vai pro backend (nao da pra parsear no browser)
    if (ext === 'dwg') {
      processInBackend(file);
    } else if (mode === 'backend') {
      processInBackend(file);
    } else {
      processInBrowser(file);
    }
  }, [mode, processInBrowser, processInBackend]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  }, [processFile]);

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    e.target.value = '';
  }, [processFile]);

  const handleDemo = () => {
    loadDemoData();
    setImportedCount(getTrechos().length);
    setLogs(['Dados demo carregados (5 trechos)']);
    setStatus('done');
    setProgress(100);
    toast.success('Dados demo carregados');
  };

  const handleClear = () => {
    setTrechos([]);
    setImportedCount(0);
    setStatus('idle');
    setProgress(0);
    setDownloadLinks({});
    setLogs(prev => [...prev, 'Dados limpos']);
    toast.info('Dados removidos');
  };

  const trechos = getTrechos();
  const isProcessing = status === 'reading' || status === 'uploading' || status === 'processing';

  const statusLabel = {
    idle: '', reading: 'Lendo arquivo...', uploading: 'Enviando para servidor...',
    processing: 'Processando DXF...', done: 'Concluido', error: 'Erro',
  }[status];

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <AppSidebar />
        <main className="flex-1 p-6 overflow-auto">
          <div className="max-w-6xl mx-auto space-y-6">
            <div className="flex justify-between items-start">
              <div>
                <h1 className="text-2xl font-bold font-mono">Importar Dados</h1>
                <p className="text-muted-foreground font-mono text-sm">
                  Arraste um arquivo DXF, DWG ou CSV para importar trechos
                </p>
              </div>

              {/* Mode toggle */}
              <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
                <button
                  onClick={() => setMode('browser')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono transition-colors ${
                    mode === 'browser' ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  <Monitor className="h-3 w-3" /> Browser (XDATA)
                </button>
                <button
                  onClick={() => setMode('backend')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono transition-colors ${
                    mode === 'backend' ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  <Server className="h-3 w-3" /> Backend (ACIS 3D)
                </button>
              </div>
            </div>

            {/* Drop zone */}
            <Card>
              <CardContent className="pt-6">
                <div
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={handleDrop}
                  className={`border-2 border-dashed rounded-lg p-10 text-center transition-all cursor-pointer ${
                    dragOver
                      ? 'border-blue-500 bg-blue-50 scale-[1.02]'
                      : isProcessing
                        ? 'border-yellow-400 bg-yellow-50/50'
                        : status === 'done'
                          ? 'border-green-400 bg-green-50/30'
                          : status === 'error'
                            ? 'border-red-400 bg-red-50/30'
                            : 'border-gray-300 hover:border-gray-400'
                  }`}
                  onClick={() => !isProcessing && document.getElementById('file-input')?.click()}
                >
                  {isProcessing ? (
                    <Loader2 className="h-12 w-12 mx-auto mb-4 text-yellow-500 animate-spin" />
                  ) : status === 'done' ? (
                    <CheckCircle className="h-12 w-12 mx-auto mb-4 text-green-500" />
                  ) : status === 'error' ? (
                    <AlertCircle className="h-12 w-12 mx-auto mb-4 text-red-500" />
                  ) : (
                    <Upload className={`h-12 w-12 mx-auto mb-4 text-gray-400 transition-transform ${dragOver ? 'scale-125' : ''}`} />
                  )}

                  <p className="text-lg font-mono font-medium">
                    {isProcessing ? statusLabel : status === 'done' && fileName
                      ? `${fileName} importado`
                      : 'Arraste o arquivo DXF, DWG ou CSV aqui'}
                  </p>

                  {fileName && !isProcessing && status !== 'idle' && (
                    <p className="text-xs text-muted-foreground font-mono mt-1">
                      {fileName} ({(fileSize / 1024).toFixed(0)} KB)
                    </p>
                  )}

                  {status === 'idle' && (
                    <p className="text-sm text-muted-foreground mt-1 font-mono">
                      ou clique para selecionar |{' '}
                      <span className="text-blue-500">
                        Modo: {mode === 'browser' ? 'Browser (XDATA)' : 'Backend (ACIS 3D)'}
                      </span>
                    </p>
                  )}

                  <div className="flex gap-2 justify-center mt-4">
                    <Badge variant="outline">.dxf</Badge>
                    <Badge variant="outline">.dwg</Badge>
                    <Badge variant="outline">.csv</Badge>
                    {mode === 'backend' && <Badge className="bg-blue-100 text-blue-800 text-[10px]">ACIS 3D</Badge>}
                  </div>

                  <input
                    id="file-input"
                    type="file"
                    accept=".dxf,.dwg,.csv"
                    onChange={handleFileInput}
                    className="hidden"
                    disabled={isProcessing}
                  />
                </div>

                {/* Progress bar */}
                {(isProcessing || status === 'done') && (
                  <div className="mt-4 space-y-1">
                    <div className="flex justify-between text-xs font-mono text-muted-foreground">
                      <span>{statusLabel}</span>
                      <span>{progress}%</span>
                    </div>
                    <Progress value={progress} className="h-2" />
                  </div>
                )}

                {/* Action buttons */}
                <div className="flex gap-2 mt-4 flex-wrap">
                  <Button variant="outline" onClick={handleDemo} className="font-mono text-xs" disabled={isProcessing}>
                    <Download className="h-3 w-3 mr-1" /> Dados Demo
                  </Button>
                  {importedCount > 0 && (
                    <>
                      <Button variant="outline" onClick={handleClear} className="font-mono text-xs" disabled={isProcessing}>
                        <Trash2 className="h-3 w-3 mr-1" /> Limpar
                      </Button>
                      {downloadLinks.csv && (
                        <a href={downloadLinks.csv} target="_blank" rel="noopener noreferrer">
                          <Button variant="outline" className="font-mono text-xs">
                            <Download className="h-3 w-3 mr-1" /> CSV
                          </Button>
                        </a>
                      )}
                      {downloadLinks.xlsx && (
                        <a href={downloadLinks.xlsx} target="_blank" rel="noopener noreferrer">
                          <Button variant="outline" className="font-mono text-xs">
                            <Download className="h-3 w-3 mr-1" /> XLSX
                          </Button>
                        </a>
                      )}
                      <Button onClick={() => navigate('/importar/rede-esgoto')} className="font-mono text-xs ml-auto">
                        Ver Rede ({importedCount} trechos) &rarr;
                      </Button>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Logs */}
            {logs.length > 0 && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-mono">Log de Importacao</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="bg-gray-950 text-green-400 font-mono text-xs p-4 rounded-lg max-h-56 overflow-y-auto space-y-1">
                    {logs.map((log, i) => (
                      <div key={i} className="flex items-start gap-2">
                        <span className="text-gray-500 select-none">{String(i + 1).padStart(2, '0')}</span>
                        <span className={
                          log.includes('[ERRO]') ? 'text-red-400' :
                          log.includes('[AVISO]') ? 'text-yellow-400' :
                          log.includes('[OK]') ? 'text-green-300 font-bold' :
                          ''
                        }>{log}</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Preview table */}
            {trechos.length > 0 && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-mono flex items-center gap-2">
                    <CheckCircle className="h-4 w-4 text-green-500" />
                    {trechos.length} Trechos Importados
                  </CardTitle>
                  <CardDescription className="font-mono text-xs">
                    {new Set(trechos.map(t => t.nomeRua).filter(Boolean)).size} ruas |{' '}
                    {trechos.reduce((s, t) => s + t.extensao, 0).toFixed(0)}m total |{' '}
                    {trechos.filter(t => t.cotaTerrenoMontante !== 0).length} com cotas
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="max-h-96 overflow-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          {['ID', 'Montante', 'Jusante', 'Ext (m)', 'DN', 'CT Mont', 'CF Mont', 'Prof', 'Rua'].map(h => (
                            <TableHead key={h} className="font-mono text-xs">{h}</TableHead>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {trechos.slice(0, 50).map((t, i) => (
                          <TableRow key={i}>
                            <TableCell className="font-mono text-xs">{t.id || i + 1}</TableCell>
                            <TableCell className="font-mono text-xs">{t.montante}</TableCell>
                            <TableCell className="font-mono text-xs">{t.jusante}</TableCell>
                            <TableCell className="font-mono text-xs">{t.extensao.toFixed(1)}</TableCell>
                            <TableCell className="font-mono text-xs">{t.dn}</TableCell>
                            <TableCell className="font-mono text-xs">
                              {t.cotaTerrenoMontante !== 0 ? t.cotaTerrenoMontante.toFixed(3) : <span className="text-yellow-500">-</span>}
                            </TableCell>
                            <TableCell className="font-mono text-xs">
                              {t.cotaFundoMontante !== 0 ? t.cotaFundoMontante.toFixed(3) : <span className="text-yellow-500">-</span>}
                            </TableCell>
                            <TableCell className="font-mono text-xs">{t.profundidade.toFixed(2)}</TableCell>
                            <TableCell className="font-mono text-xs truncate max-w-[150px]">{t.nomeRua}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    {trechos.length > 50 && (
                      <p className="text-xs text-muted-foreground font-mono mt-2 text-center">
                        Mostrando 50 de {trechos.length} trechos
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </main>
      </div>
    </SidebarProvider>
  );
}
