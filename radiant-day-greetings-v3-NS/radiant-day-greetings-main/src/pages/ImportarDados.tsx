import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Upload, FileSpreadsheet, Map, FileText, Merge, FileCode, Layers, Box, Settings2, AlertTriangle } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { useProcessingLog } from '@/hooks/useProcessingLog';
import { parseCSVData, parseXLSXData, parseCoordenadas, mergeCoordenadas, SAMPLE_CSV, getCSVHeaders, parseCSVWithMapping, CANONICAL_COLUMNS } from '@/lib/csvParser';
import { parseDXFData } from '@/lib/dxfParser';
import { parseDWGData } from '@/lib/dwgParser';
import { parseIFCData } from '@/lib/ifcParser';
import { parseLandXMLData } from '@/lib/landxmlParser';
import { parseSHPData } from '@/lib/shpParser';
import { setDadosBrutos } from '@/store/useProjectStore';
import type { TrechoRede } from '@/lib/engineeringTypes';
import { toast } from 'sonner';
import { LogViewer } from '@/components/dashboard/LogViewer';
import { ImportPreview } from '@/components/import/ImportPreview';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const ImportarDados = () => {
  const navigate = useNavigate();
  const { logs, addLog, clearLogs } = useProcessingLog();
  const [trechosTemp, setTrechosTemp] = useState<TrechoRede[]>([]);
  const [coordFile, setCoordFile] = useState<string | null>(null);
  // Preview state
  const [previewData, setPreviewData] = useState<{ trechos: TrechoRede[]; format: string; fileName: string } | null>(null);
  // Column mapping state
  const [showMapping, setShowMapping] = useState(false);
  const [csvText, setCsvText] = useState<string>('');
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvSample, setCsvSample] = useState<string[][]>([]);
  const [columnMapping, setColumnMapping] = useState<Record<string, number>>({});
  const [headerRowIdx, setHeaderRowIdx] = useState(0);

  const finalizarImport = useCallback((trechos: TrechoRede[]) => {
    setDadosBrutos(trechos);
    toast.success(`${trechos.length} trechos carregados!`);
    navigate('/hydronetwork/esgoto');
  }, [navigate]);

  // Show preview instead of immediately importing
  const showPreview = useCallback((trechos: TrechoRede[], format: string, fileName: string) => {
    setPreviewData({ trechos, format, fileName });
  }, []);

  const handlePreviewConfirm = useCallback((trechos: TrechoRede[]) => {
    setPreviewData(null);
    setTrechosTemp(trechos);
    finalizarImport(trechos);
  }, [finalizarImport]);

  const handlePreviewCancel = useCallback(() => {
    setPreviewData(null);
  }, []);

  const handleFileUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    clearLogs();

    const ext = file.name.split('.').pop()?.toLowerCase();
    addLog('INFO', 'Sistema', `📂 Arquivo: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`);

    // DWG — try binary extraction, single-line guidance if empty
    if (ext === 'dwg') {
      addLog('INFO', 'Sistema', '🔧 Processando DWG...');
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const buffer = ev.target?.result as ArrayBuffer;
          let trechos = parseDWGData(buffer, file.name, addLog);
          
          // Fallback: try as text (some DWG contain DXF-like content)
          if (trechos.length === 0) {
            try {
              const text = new TextDecoder('latin1').decode(buffer);
              if (text.includes('ENTITIES') || text.includes('INSERT')) {
                addLog('INFO', 'Sistema', '📄 Tentando como DXF embutido...');
                trechos = parseDXFData(text, addLog);
              }
            } catch { /* not text-readable */ }
          }
          
          if (trechos.length > 0) {
            showPreview(trechos, 'DWG', file.name);
          } else {
            addLog('WARNING', 'Sistema', '⚠️ DWG binário — salve como DXF no AutoCAD (comando DXFOUT) e reimporte.');
            toast.warning('DWG sem dados extraíveis. Salve como DXF no AutoCAD (DXFOUT).');
          }
        } catch (err) {
          addLog('ERROR', 'Sistema', `Erro DWG: ${err}`);
          toast.error('Erro ao processar DWG');
        }
      };
      reader.readAsArrayBuffer(file);
      return;
    }

    // IFC — process directly
    if (ext === 'ifc') {
      addLog('INFO', 'Sistema', '🏗️ Processando arquivo IFC (BIM)...');
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          const buffer = ev.target?.result as ArrayBuffer;
          const trechos = await parseIFCData(buffer, file.name, addLog);
          if (trechos.length > 0) {
            showPreview(trechos, 'IFC', file.name);
          } else {
            addLog('WARNING', 'Sistema', '⚠️ Nenhuma tubulação no IFC. Exporte como DXF ou CSV.');
            toast.warning('Nenhuma tubulação encontrada no IFC.');
          }
        } catch (err) {
          addLog('ERROR', 'Sistema', `Erro IFC: ${err}`);
          toast.error('Erro ao processar IFC.');
        }
      };
      reader.readAsArrayBuffer(file);
      return;
    }

    // SHP / ZIP → ArrayBuffer
    if (ext === 'shp' || ext === 'zip') {
      addLog('INFO', 'Sistema', `🗺️ Lendo Shapefile${ext === 'zip' ? ' (ZIP)' : ''}...`);
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          const buffer = ev.target?.result as ArrayBuffer;
          const trechos = await parseSHPData(buffer, file.name, addLog);
          if (trechos.length > 0) {
            showPreview(trechos, 'SHP', file.name);
          } else {
            addLog('ERROR', 'Sistema', 'Nenhum trecho encontrado no Shapefile');
            toast.error('Nenhum trecho encontrado');
          }
        } catch (err) {
          addLog('ERROR', 'Sistema', `Erro SHP: ${err}`);
          toast.error('Erro ao processar Shapefile.');
        }
      };
      reader.readAsArrayBuffer(file);
      return;
    }

    // XLS/XLSX → ArrayBuffer
    if (ext === 'xls' || ext === 'xlsx') {
      addLog('INFO', 'Sistema', `📊 Lendo planilha ${ext.toUpperCase()}...`);
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const buffer = ev.target?.result as ArrayBuffer;
          const trechos = parseXLSXData(buffer, file.name, addLog);
          if (trechos.length > 0) {
            showPreview(trechos, ext.toUpperCase(), file.name);
          } else {
            addLog('ERROR', 'Sistema', 'Nenhum trecho encontrado na planilha');
            toast.error('Nenhum trecho encontrado');
          }
        } catch (err) {
          addLog('ERROR', 'Sistema', `Erro: ${err}`);
          toast.error('Erro ao processar planilha');
        }
      };
      reader.readAsArrayBuffer(file);
      return;
    }

    // Text-based: CSV, DXF, XML
    const tryParse = (text: string) => {
      let trechos: TrechoRede[];
      let format = ext?.toUpperCase() || 'TXT';

      if (ext === 'dxf') {
        trechos = parseDXFData(text, addLog);
        format = 'DXF';
      } else if (ext === 'xml') {
        trechos = parseLandXMLData(text, addLog);
        format = 'LandXML';
      } else {
        trechos = parseCSVData(text, addLog);
        format = 'CSV';
      }

      if (trechos.length === 0 && (ext === 'csv' || ext === 'txt')) {
        addLog('WARNING', 'Sistema', '⚠️ Nenhum trecho detectado automaticamente. Abrindo mapeamento manual...');
        const { headers, sampleRows } = getCSVHeaders(text);
        setCsvText(text);
        setCsvHeaders(headers);
        setCsvSample(sampleRows);
        setShowMapping(true);
        setColumnMapping({});
        setHeaderRowIdx(0);
        toast.info('Mapeie as colunas manualmente.');
        return;
      }

      if (trechos.length === 0) {
        addLog('ERROR', 'Sistema', 'Nenhum trecho encontrado');
        toast.error('Nenhum trecho encontrado');
        return;
      }
      showPreview(trechos, format, file.name);
    };

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        tryParse(ev.target?.result as string);
      } catch (err) {
        addLog('ERROR', 'Sistema', `Erro: ${err}`);
        toast.error('Erro ao processar arquivo');
      }
    };
    reader.readAsText(file, 'utf-8');
  }, [addLog, clearLogs, showPreview]);

  const handleCoordUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    addLog('INFO', 'Coordenadas', `📂 Arquivo: ${file.name}`);

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const text = ev.target?.result as string;
        const coords = parseCoordenadas(text, addLog);
        if (trechosTemp.length > 0) {
          const merged = mergeCoordenadas(trechosTemp, coords, addLog);
          setTrechosTemp(merged);
          finalizarImport(merged);
        } else {
          setCoordFile(text);
          addLog('INFO', 'Coordenadas', 'Coordenadas carregadas. Importe a rede para fazer o merge.');
          toast.info('Coordenadas prontas. Agora importe o arquivo de rede.');
        }
      } catch (err) {
        addLog('ERROR', 'Coordenadas', `Erro: ${err}`);
      }
    };
    reader.readAsText(file, 'latin1');
  }, [addLog, trechosTemp, finalizarImport]);

  const handleLoadSample = useCallback(() => {
    clearLogs();
    addLog('INFO', 'Sistema', '📂 Carregando dados de exemplo...');
    const trechos = parseCSVData(SAMPLE_CSV, addLog);
    showPreview(trechos, 'Exemplo', 'dados_demo.csv');
  }, [addLog, clearLogs, showPreview]);

  const handleApplyMapping = useCallback(() => {
    if (!csvText) return;
    const trechos = parseCSVWithMapping(csvText, columnMapping, headerRowIdx, addLog);
    if (trechos.length === 0) {
      addLog('ERROR', 'Sistema', 'Nenhum trecho encontrado com o mapeamento definido');
      toast.error('Nenhum trecho encontrado. Verifique o mapeamento.');
      return;
    }
    setShowMapping(false);
    showPreview(trechos, 'CSV (mapeado)', 'arquivo.csv');
  }, [csvText, columnMapping, headerRowIdx, addLog, showPreview]);

  // If preview is active, show only preview
  if (previewData) {
    return (
      <SidebarLayout title="Importar Dados">
        <div className="max-w-6xl mx-auto space-y-4">
          <ImportPreview
            trechos={previewData.trechos}
            sourceFormat={previewData.format}
            fileName={previewData.fileName}
            onConfirm={handlePreviewConfirm}
            onCancel={handlePreviewCancel}
          />
          {logs.length > 0 && <LogViewer logs={logs} />}
        </div>
      </SidebarLayout>
    );
  }

  return (
    <SidebarLayout title="Importar Dados">
      <div className="max-w-5xl mx-auto space-y-8">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center space-y-3">
          <h2 className="font-mono font-bold text-2xl uppercase tracking-tight">Importar Dados da Rede</h2>
          <p className="text-muted-foreground font-mono text-sm">
            Todos os formatos passam por preview editável antes da importação.
          </p>
        </motion.div>

        {/* Main import cards */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          <label className="cursor-pointer">
            <Card className="p-5 hover:shadow-lg transition-all hover:border-primary/50 text-center space-y-3 group h-full">
              <FileSpreadsheet className="w-9 h-9 mx-auto text-muted-foreground group-hover:text-primary transition-colors" />
              <div className="font-mono font-semibold text-xs uppercase">XLS / XLSX</div>
              <p className="text-[10px] text-muted-foreground font-mono">Civil 3D, ProSaneamento<br/>Cabeçalho mesclado OK</p>
              <input type="file" accept=".xls,.xlsx" className="hidden" onChange={handleFileUpload} />
            </Card>
          </label>

          <label className="cursor-pointer">
            <Card className="p-5 hover:shadow-lg transition-all hover:border-primary/50 text-center space-y-3 group h-full">
              <Upload className="w-9 h-9 mx-auto text-muted-foreground group-hover:text-primary transition-colors" />
              <div className="font-mono font-semibold text-xs uppercase">CSV</div>
              <p className="text-[10px] text-muted-foreground font-mono">Separador ; ou ,<br/>Decimal brasileiro OK</p>
              <input type="file" accept=".csv,.txt" className="hidden" onChange={handleFileUpload} />
            </Card>
          </label>

          <label className="cursor-pointer">
            <Card className="p-5 hover:shadow-lg transition-all hover:border-primary/50 text-center space-y-3 group h-full">
              <Map className="w-9 h-9 mx-auto text-muted-foreground group-hover:text-primary transition-colors" />
              <div className="font-mono font-semibold text-xs uppercase">DXF</div>
              <p className="text-[10px] text-muted-foreground font-mono">Civil 3D / AutoCAD<br/>Parsing completo + layers</p>
              <input type="file" accept=".dxf" className="hidden" onChange={handleFileUpload} />
            </Card>
          </label>

          <label className="cursor-pointer">
            <Card className="p-5 hover:shadow-lg transition-all hover:border-primary/50 text-center space-y-3 group h-full">
              <Box className="w-9 h-9 mx-auto text-muted-foreground group-hover:text-primary transition-colors" />
              <div className="font-mono font-semibold text-xs uppercase">DWG</div>
              <p className="text-[10px] text-muted-foreground font-mono">AutoCAD / Civil 3D<br/>Tenta extrair → guia DXF</p>
              <input type="file" accept=".dwg" className="hidden" onChange={handleFileUpload} />
            </Card>
          </label>

          <label className="cursor-pointer">
            <Card className="p-5 hover:shadow-lg transition-all hover:border-primary/50 text-center space-y-3 group h-full">
              <Layers className="w-9 h-9 mx-auto text-muted-foreground group-hover:text-primary transition-colors" />
              <div className="font-mono font-semibold text-xs uppercase">IFC (BIM)</div>
              <p className="text-[10px] text-muted-foreground font-mono">IfcPipeSegment<br/>WebAssembly + texto STEP</p>
              <input type="file" accept=".ifc" className="hidden" onChange={handleFileUpload} />
            </Card>
          </label>

          <label className="cursor-pointer">
            <Card className="p-5 hover:shadow-lg transition-all hover:border-primary/50 text-center space-y-3 group h-full">
              <FileCode className="w-9 h-9 mx-auto text-muted-foreground group-hover:text-primary transition-colors" />
              <div className="font-mono font-semibold text-xs uppercase">LandXML</div>
              <p className="text-[10px] text-muted-foreground font-mono">Civil 3D Export<br/>PipeNetwork + Structs</p>
              <input type="file" accept=".xml" className="hidden" onChange={handleFileUpload} />
            </Card>
          </label>

          <label className="cursor-pointer">
            <Card className="p-5 hover:shadow-lg transition-all hover:border-primary/50 text-center space-y-3 group h-full">
              <Layers className="w-9 h-9 mx-auto text-muted-foreground group-hover:text-primary transition-colors" />
              <div className="font-mono font-semibold text-xs uppercase">SHP / ZIP</div>
              <p className="text-[10px] text-muted-foreground font-mono">Shapefile (QGIS, ArcGIS)<br/>.zip com .shp+.dbf+.shx</p>
              <input type="file" accept=".shp,.zip" className="hidden" onChange={handleFileUpload} />
            </Card>
          </label>

          <Card className="p-5 hover:shadow-lg transition-all hover:border-primary/50 text-center space-y-3 cursor-pointer group h-full"
            onClick={handleLoadSample}>
            <FileText className="w-9 h-9 mx-auto text-muted-foreground group-hover:text-primary transition-colors" />
            <div className="font-mono font-semibold text-xs uppercase">Exemplo</div>
            <p className="text-[10px] text-muted-foreground font-mono">7 trechos demo<br/>Dados completos</p>
          </Card>
        </div>

        {/* Coordinate merge */}
        <Card className="p-5 border-dashed">
          <div className="flex items-center gap-4 flex-wrap">
            <Merge className="w-8 h-8 text-muted-foreground shrink-0" />
            <div className="flex-1">
              <div className="font-mono font-semibold text-xs uppercase">Coordenadas (opcional)</div>
              <p className="text-[10px] text-muted-foreground font-mono mt-1">
                Upload do Coordenadas.csv (X;Y;NOME_PV) para associar coordenadas UTM aos PVs.
              </p>
            </div>
            <label className="cursor-pointer">
              <Button variant="outline" size="sm" className="font-mono text-xs gap-1.5" asChild>
                <span><Upload className="w-3.5 h-3.5" /> Coordenadas.csv</span>
              </Button>
              <input type="file" accept=".csv,.txt" className="hidden" onChange={handleCoordUpload} />
            </label>
          </div>
        </Card>

        {/* Column Mapping UI */}
        {showMapping && (
          <Card className="p-6 border-2 border-primary/30 space-y-4">
            <div className="flex items-center gap-3">
              <Settings2 className="w-5 h-5 text-primary" />
              <h3 className="font-mono font-bold text-sm uppercase">Mapeamento Manual de Colunas</h3>
            </div>
            <p className="text-xs text-muted-foreground font-mono">
              As colunas não foram detectadas automaticamente. Associe cada campo à coluna correspondente.
            </p>

            {csvSample.length > 0 && (
              <div className="overflow-x-auto border rounded">
                <table className="text-[10px] font-mono w-full">
                  <thead>
                    <tr className="bg-muted/50">
                      {csvHeaders.map((h, i) => (
                        <th key={i} className="px-2 py-1 text-left border-r whitespace-nowrap">
                          <span className="text-muted-foreground">Col {i}:</span> {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {csvSample.slice(0, 3).map((row, ri) => (
                      <tr key={ri} className="border-t">
                        {row.map((cell, ci) => (
                          <td key={ci} className="px-2 py-0.5 border-r whitespace-nowrap max-w-[120px] truncate">{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {CANONICAL_COLUMNS.map(col => (
                <div key={col.name} className="space-y-1">
                  <label className="text-[10px] font-mono font-medium flex items-center gap-1">
                    {col.required && <span className="text-destructive">*</span>}
                    {col.name}
                    <span className="text-muted-foreground">— {col.description}</span>
                  </label>
                  <Select
                    value={columnMapping[col.name] !== undefined ? String(columnMapping[col.name]) : 'none'}
                    onValueChange={(val) => {
                      setColumnMapping(prev => {
                        const next = { ...prev };
                        if (val === 'none') delete next[col.name];
                        else next[col.name] = parseInt(val);
                        return next;
                      });
                    }}
                  >
                    <SelectTrigger className="h-7 text-[10px] font-mono">
                      <SelectValue placeholder="— não mapeado —" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">— não mapeado —</SelectItem>
                      {csvHeaders.map((h, i) => (
                        <SelectItem key={i} value={String(i)}>
                          Col {i}: {h || '(vazio)'}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </div>

            <div className="flex gap-3">
              <Button onClick={handleApplyMapping} size="sm" className="font-mono text-xs">
                ✓ Aplicar Mapeamento
              </Button>
              <Button onClick={() => setShowMapping(false)} variant="outline" size="sm" className="font-mono text-xs">
                Cancelar
              </Button>
            </div>
          </Card>
        )}

        {/* Logs */}
        {logs.length > 0 && <LogViewer logs={logs} />}
      </div>
    </SidebarLayout>
  );
};

export default ImportarDados;
