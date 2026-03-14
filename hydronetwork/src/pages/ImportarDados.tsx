import { useState, useCallback } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Upload, FileText, CheckCircle, AlertCircle, Download, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { parseDxfXdata } from "@/lib/dxfXdataParser";
import { setTrechos, getTrechos, loadDemoData, type Trecho } from "@/lib/store";
import { useNavigate } from "react-router-dom";

export default function ImportarDados() {
  const navigate = useNavigate();
  const [dragOver, setDragOver] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [importedCount, setImportedCount] = useState(getTrechos().length);
  const [importing, setImporting] = useState(false);

  const processFile = useCallback((file: File) => {
    setImporting(true);
    setLogs([`Lendo ${file.name} (${(file.size / 1024).toFixed(0)} KB)...`]);

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;

      if (file.name.toLowerCase().endsWith('.dxf')) {
        const { pvs, tubos, logs: parseLogs } = parseDxfXdata(text);
        setLogs(prev => [...prev, ...parseLogs]);

        if (tubos.length === 0) {
          setLogs(prev => [...prev, 'Nenhum trecho encontrado. Verifique se o DXF tem XDATA do ProSaneamento.']);
          toast.error('Nenhum trecho encontrado no DXF');
          setImporting(false);
          return;
        }

        const trechos: Trecho[] = tubos.map((t, i) => {
          const pvi = pvs.get(t.pvIni);
          const pvf = pvs.get(t.pvFim);
          return {
            id: `T-${String(i + 1).padStart(3, '0')}`,
            montante: t.pvIni,
            jusante: t.pvFim,
            extensao: t.ext,
            dn: t.dn,
            material: t.material.replace('Tubo ', ''),
            cotaTerrenoMontante: pvi?.ct ?? 0,
            cotaTerrenoJusante: pvf?.ct ?? 0,
            cotaFundoMontante: pvi?.cf ?? 0,
            cotaFundoJusante: pvf?.cf ?? 0,
            profundidade: ((pvi?.prof ?? 0) + (pvf?.prof ?? 0)) / 2,
            declividade: t.ext > 0 ? Math.abs((pvi?.cf ?? 0) - (pvf?.cf ?? 0)) / t.ext : 0,
            nomeRua: t.rua,
            coordX: t.x1,
            coordY: t.y1,
            coordXJusante: t.x2,
            coordYJusante: t.y2,
          };
        });

        setTrechos(trechos);
        setImportedCount(trechos.length);
        setLogs(prev => [...prev, `${trechos.length} trechos importados com cotas XDATA do ProSaneamento`]);
        toast.success(`${trechos.length} trechos importados com sucesso`);
      } else if (file.name.toLowerCase().endsWith('.csv')) {
        // CSV simple parser — semicolon or comma separated
        const lines = text.split(/\r?\n/).filter(l => l.trim());
        if (lines.length < 2) {
          toast.error('CSV vazio ou sem dados');
          setImporting(false);
          return;
        }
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
            cotaTerrenoMontante: parseFloat(get(['ct_mont', 'cota_terreno_mont'])) || 0,
            cotaTerrenoJusante: parseFloat(get(['ct_jus', 'cota_terreno_jus'])) || 0,
            cotaFundoMontante: parseFloat(get(['cf_mont', 'cota_fundo_mont', 'gi_mont'])) || 0,
            cotaFundoJusante: parseFloat(get(['cf_jus', 'cota_fundo_jus', 'gi_jus'])) || 0,
            profundidade: parseFloat(get(['prof', 'profundidade'])) || 0,
            declividade: parseFloat(get(['decl', 'declividade'])) || 0,
            nomeRua: get(['rua', 'nome_rua', 'logradouro']) || '',
          });
        }

        if (trechos.length > 0) {
          setTrechos(trechos);
          setImportedCount(trechos.length);
          setLogs(prev => [...prev, `${trechos.length} trechos importados do CSV`]);
          toast.success(`${trechos.length} trechos importados`);
        } else {
          toast.error('Nenhum trecho encontrado no CSV');
        }
      } else {
        toast.error('Formato não suportado. Use .dxf ou .csv');
      }

      setImporting(false);
    };

    reader.readAsText(file, 'latin1');
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  }, [processFile]);

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  }, [processFile]);

  const handleDemo = () => {
    loadDemoData();
    setImportedCount(getTrechos().length);
    setLogs(['Dados demo carregados (5 trechos)']);
    toast.success('Dados demo carregados');
  };

  const handleClear = () => {
    setTrechos([]);
    setImportedCount(0);
    setLogs(prev => [...prev, 'Dados limpos']);
    toast.info('Dados removidos');
  };

  const trechos = getTrechos();

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <AppSidebar />
        <main className="flex-1 p-6 overflow-auto">
          <div className="max-w-6xl mx-auto space-y-6">
            <div>
              <h1 className="text-2xl font-bold font-mono">Importar Dados</h1>
              <p className="text-muted-foreground font-mono text-sm">
                Arraste um arquivo DXF (ProSaneamento) ou CSV para importar trechos
              </p>
            </div>

            {/* Drop zone */}
            <Card>
              <CardContent className="pt-6">
                <div
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={handleDrop}
                  className={`border-2 border-dashed rounded-lg p-12 text-center transition-colors cursor-pointer ${
                    dragOver ? 'border-blue-500 bg-blue-50' : 'border-gray-300 hover:border-gray-400'
                  }`}
                  onClick={() => document.getElementById('file-input')?.click()}
                >
                  <Upload className="h-12 w-12 mx-auto mb-4 text-gray-400" />
                  <p className="text-lg font-mono font-medium">
                    {importing ? 'Processando...' : 'Arraste o arquivo DXF ou CSV aqui'}
                  </p>
                  <p className="text-sm text-muted-foreground mt-1 font-mono">
                    ou clique para selecionar
                  </p>
                  <div className="flex gap-2 justify-center mt-4">
                    <Badge variant="outline">.dxf</Badge>
                    <Badge variant="outline">.csv</Badge>
                  </div>
                  <input
                    id="file-input"
                    type="file"
                    accept=".dxf,.csv"
                    onChange={handleFileInput}
                    className="hidden"
                  />
                </div>

                <div className="flex gap-2 mt-4">
                  <Button variant="outline" onClick={handleDemo} className="font-mono text-xs">
                    <Download className="h-3 w-3 mr-1" /> Dados Demo
                  </Button>
                  {importedCount > 0 && (
                    <>
                      <Button variant="outline" onClick={handleClear} className="font-mono text-xs">
                        <Trash2 className="h-3 w-3 mr-1" /> Limpar
                      </Button>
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
                  <CardTitle className="text-sm font-mono">Log de Importação</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="bg-gray-950 text-green-400 font-mono text-xs p-4 rounded-lg max-h-48 overflow-y-auto space-y-1">
                    {logs.map((log, i) => (
                      <div key={i} className="flex items-start gap-2">
                        <span className="text-gray-500 select-none">{String(i + 1).padStart(2, '0')}</span>
                        <span>{log}</span>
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
                          <TableHead className="font-mono text-xs">ID</TableHead>
                          <TableHead className="font-mono text-xs">Montante</TableHead>
                          <TableHead className="font-mono text-xs">Jusante</TableHead>
                          <TableHead className="font-mono text-xs">Ext (m)</TableHead>
                          <TableHead className="font-mono text-xs">DN</TableHead>
                          <TableHead className="font-mono text-xs">CT Mont</TableHead>
                          <TableHead className="font-mono text-xs">CF Mont</TableHead>
                          <TableHead className="font-mono text-xs">Prof</TableHead>
                          <TableHead className="font-mono text-xs">Rua</TableHead>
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
                              {t.cotaTerrenoMontante !== 0 ? t.cotaTerrenoMontante.toFixed(3) : (
                                <span className="text-yellow-500">-</span>
                              )}
                            </TableCell>
                            <TableCell className="font-mono text-xs">
                              {t.cotaFundoMontante !== 0 ? t.cotaFundoMontante.toFixed(3) : (
                                <span className="text-yellow-500">-</span>
                              )}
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
