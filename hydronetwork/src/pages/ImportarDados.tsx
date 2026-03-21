import { useState, useCallback, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Upload, FileSpreadsheet, Map, FileText, Box, Layers, FileCode, Merge,
  Settings2, CheckCircle, AlertCircle, Download, Trash2, Server, Monitor,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { SidebarLayout } from "@/components/layouts/SidebarLayout";
import { DXFImportDialog } from "@/components/import/DXFImportDialog";
import { setTrechos, getTrechos, loadDemoData, type Trecho } from "@/lib/store";
import { setDadosBrutos, getProjectState } from "@/store/useProjectStore";
import type { TrechoRede } from "@/lib/engines/engineeringTypes";
import type { RawTrecho } from "@/types/core";
import type { WorkerResponse } from "@/engine/importWorkerTypes";

// LogFn é um type-only import (erasado pelo bundler)
type LogFn = (msg: string) => void;

// Inline constant to avoid importing universalParser at module level
const CANONICAL_COLUMNS = [
  { name: 'Montante', required: true, description: 'PV de montante (inicio)' },
  { name: 'Jusante', required: false, description: 'PV de jusante (fim)' },
  { name: 'Trecho_Num', required: false, description: 'Numero/ID do trecho' },
  { name: 'Extensao', required: true, description: 'Comprimento do trecho (m)' },
  { name: 'Diametro', required: false, description: 'Diametro do tubo (mm ou m)' },
  { name: 'Material', required: false, description: 'Material do tubo' },
  { name: 'Declividade', required: false, description: 'Declividade (m/m)' },
  { name: 'Cota_Ter_M', required: false, description: 'Cota do terreno montante' },
  { name: 'Cota_Ter_J', required: false, description: 'Cota do terreno jusante' },
  { name: 'Cota_Col_M', required: false, description: 'Cota do coletor/fundo montante' },
  { name: 'Cota_Col_J', required: false, description: 'Cota do coletor/fundo jusante' },
  { name: 'Prof_Col_M', required: false, description: 'Profundidade montante (m)' },
  { name: 'Prof_Col_J', required: false, description: 'Profundidade jusante (m)' },
  { name: 'Tipo_Acessorio', required: false, description: 'Tipo do acessorio/no' },
  { name: 'Nome_Rua', required: false, description: 'Nome da rua/logradouro' },
  { name: 'Coord_X', required: false, description: 'Coordenada X / Este (UTM)' },
  { name: 'Coord_Y', required: false, description: 'Coordenada Y / Norte (UTM)' },
  { name: 'Vazao', required: false, description: 'Vazao (m3/s ou L/s)' },
  { name: 'Pavimento', required: false, description: 'Tipo de pavimento' },
  { name: 'Area', required: false, description: 'Area / bairro / setor' },
  { name: 'Nucleo', required: false, description: 'Tag do nucleo' },
];

// Import lazy para evitar TDZ
let _universalParser: any = null;
const getUniversalParser = async () => {
  if (!_universalParser) {
    _universalParser = await import("@/lib/parsers/universalParser");
  }
  return _universalParser;
};

// Helper functions para parse
const parseCSV = async (text: string, fileName: string, logFn: any) => {
  const parser = await getUniversalParser();
  return parser.parseCSV(text, fileName, logFn);
};

const getCSVPreview = async (text: string) => {
  const parser = await getUniversalParser();
  return parser.getCSVPreview(text);
};

const parseGeoJSON = async (json: any, fileName: string, logFn: any) => {
  const parser = await getUniversalParser();
  return parser.parseGeoJSON(json, fileName, logFn);
};

const detectarFormato = async (fileName: string) => {
  const parser = await getUniversalParser();
  return parser.detectarFormato(fileName);
};

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";
const MAX_FILE_SIZE = 50 * 1024 * 1024;

/** Convert RawTrecho[] → Trecho[] for store */
function rawToStore(raws: RawTrecho[]): Trecho[] {
  return raws.map((t, i) => ({
    id: `T-${String(i + 1).padStart(3, '0')}`,
    montante: t.pvInicio,
    jusante: t.pvFim,
    extensao: t.comprimento_m,
    dn: t.dn_mm,
    material: (t.material || 'PVC').replace('Tubo ', ''),
    cotaTerrenoMontante: t.cotaTerrenoInicio ?? 0,
    cotaTerrenoJusante: t.cotaTerrenoFim ?? 0,
    cotaFundoMontante: t.cotaFundoInicio ?? 0,
    cotaFundoJusante: t.cotaFundoFim ?? 0,
    profundidade: ((t.profInicio_m ?? 0) + (t.profFim_m ?? 0)) / 2,
    declividade: t.comprimento_m > 0 && (t.cotaFundoInicio ?? 0) > 0 && (t.cotaFundoFim ?? 0) > 0
      ? Math.abs((t.cotaFundoInicio ?? 0) - (t.cotaFundoFim ?? 0)) / t.comprimento_m
      : 0,
    nomeRua: t.nomeRua || '',
    coordX: t.coordX_inicio ?? 0,
    coordY: t.coordY_inicio ?? 0,
    coordXJusante: t.coordX_fim ?? 0,
    coordYJusante: t.coordY_fim ?? 0,
  }));
}

/** Sync data to BOTH stores (old + nery useProjectStore) so all pages see the data */
function syncToProjectStore(trechos: Trecho[]) {
  // Convert Trecho (old format) → TrechoRede (nery format) for useProjectStore
  const trechosRede: TrechoRede[] = trechos.map(t => ({
    montante: t.montante,
    jusante: t.jusante,
    extensao: t.extensao,
    dn: (t.dn > 2 ? t.dn / 1000 : t.dn) || 0.2,  // store expects meters
    material: t.material || 'PVC',
    cotaTerrenoMontante: t.cotaTerrenoMontante ?? 0,
    cotaTerrenoJusante: t.cotaTerrenoJusante ?? 0,
    cotaFundoMontante: t.cotaFundoMontante ?? 0,
    cotaFundoJusante: t.cotaFundoJusante ?? 0,
    profundidade: t.profundidade ?? 0,
    declividade: t.declividade ?? 0,
    tipoAcessorio: 'PV',
    nomeRua: t.nomeRua || '',
    coordX: t.coordX ?? 0,
    coordY: t.coordY ?? 0,
    coordXJusante: t.coordXJusante ?? 0,
    coordYJusante: t.coordYJusante ?? 0,
    vazaoM3s: 0,
    diametroCalculado: 0,
  }));
  setDadosBrutos(trechosRede);
}

export default function ImportarDados() {
  const navigate = useNavigate();
  const [logs, setLogs] = useState<{ level: string; module: string; message: string }[]>([]);
  const [importedCount, setImportedCount] = useState(getTrechos().length);
  const [previewTrechos, setPreviewTrechos] = useState<Trecho[]>([]);
  const [previewInfo, setPreviewInfo] = useState<{ format: string; fileName: string } | null>(null);
  const [downloadLinks, setDownloadLinks] = useState<{ csv?: string; xlsx?: string }>({});
  
  // DXF Stream Import Dialog
  const [dxfDialogOpen, setDxfDialogOpen] = useState(false);

  // Worker + progress state
  const [importProgress, setImportProgress] = useState(0);
  const [importStatus, setImportStatus] = useState('');
  const workerRef = useRef<Worker | null>(null);

  // Create worker on mount, terminate on unmount
  useEffect(() => {
    const w = new Worker(
      new URL('../engine/importWorker.ts', import.meta.url),
      { type: 'module' }
    );
    workerRef.current = w;
    return () => { w.terminate(); workerRef.current = null; };
  }, []);

  // Manual column mapping state
  const [showMapping, setShowMapping] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvSample, setCsvSample] = useState<string[][]>([]);
  const [columnMapping, setColumnMapping] = useState<Record<string, number>>({});

  const addLog = useCallback((level: string, module: string, message: string) => {
    setLogs(prev => [...prev, { level, module, message }]);
  }, []);
  const clearLogs = useCallback(() => setLogs([]), []);

  const logFn: LogFn = useCallback((msg: string) => {
    const level = msg.includes('[ERRO]') ? 'ERROR' : msg.includes('[AVISO]') ? 'WARNING' : msg.includes('[OK]') ? 'SUCCESS' : 'INFO';
    addLog(level, 'Parser', msg);
  }, [addLog]);

  // ── Handler DXF Stream Import ────────────────────────────────────────────
  const handleDXFImportComplete = useCallback((result: any) => {
    if (result.ok && result.trechos && result.trechos.length > 0) {
      const trechos = rawToStore(result.trechos);
      showPreview(trechos, 'DXF (Stream)', 'arquivo.dxf');
      setDxfDialogOpen(false);
    }
  }, [showPreview]);

  // ── Finalizar importação ─────────────────────────────────────────────────
  const finalizarImport = useCallback((trechos: Trecho[]) => {
    // Duplicate detection: O(1) lookup via Set instead of O(n²) nested loop
    const existing = getProjectState().dadosBrutos;
    if (existing.length > 0) {
      const existingSet = new Set(existing.map(e => `${e.montante}|${e.jusante}`));
      const dups = trechos.filter(n => existingSet.has(`${(n as any).montante}|${(n as any).jusante}`));
      if (dups.length > 0) {
        const labels = dups.slice(0, 3).map((d: any) => `${d.montante}→${d.jusante}`).join(', ');
        toast.warning(`${dups.length} trecho(s) já cadastrado(s)`, {
          description: labels + (dups.length > 3 ? ` +${dups.length - 3} mais` : ''),
          duration: 8000,
        });
      }
    }
    setTrechos(trechos);           // old store (localStorage cdt_trechos4)
    syncToProjectStore(trechos);   // nery store (useProjectStore) → feeds Dashboard, HydroNetwork, etc.
    setImportedCount(trechos.length);
    setPreviewTrechos([]);
    setPreviewInfo(null);
    toast.success(`${trechos.length} trechos importados!`);
    navigate('/importar/rede-esgoto');
  }, [navigate]);

  // ── Preview (antes de confirmar) ─────────────────────────────────────────
  const showPreview = useCallback((trechos: Trecho[], format: string, fileName: string) => {
    setPreviewTrechos(trechos);
    setPreviewInfo({ format, fileName });
  }, []);

  // ── Parse via Web Worker (DXF, CSV, GeoJSON) ────────────────────────────
  const parseInWorker = useCallback((
    format: string,
    content: string,
    fileName: string,
  ) => {
    const worker = workerRef.current;
    if (!worker) {
      addLog('ERROR', 'Sistema', 'Worker nao disponivel, processando na thread principal...');
      return false; // fallback to main thread
    }

    setImportProgress(0);
    setImportStatus(`Analisando arquivo ${format}...`);

    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    worker.onmessage = (ev: MessageEvent<WorkerResponse>) => {
      const msg = ev.data;
      if (msg.id !== id) return;

      if (msg.type === 'progress') {
        setImportProgress(msg.progress ?? 0);
        if (msg.status) setImportStatus(msg.status);
        return;
      }

      if (msg.type === 'error') {
        setImportProgress(0);
        setImportStatus('');
        addLog('ERROR', 'Sistema', `Erro: ${msg.error}`);
        toast.error(msg.error || 'Erro ao processar arquivo');
        return;
      }

      // type === 'result'
      setImportProgress(100);
      setImportStatus('Concluido!');

      const raw = msg.rawResult;
      if (!raw) {
        setImportProgress(0);
        setImportStatus('');
        addLog('ERROR', 'Sistema', 'Worker retornou resultado vazio');
        return;
      }

      // Replay worker logs into UI
      for (const log of raw.logs) {
        const level = log.includes('[ERRO]') ? 'ERROR' : log.includes('[AVISO]') ? 'WARNING' : log.includes('[OK]') ? 'SUCCESS' : 'INFO';
        addLog(level, 'Parser', log);
      }

      if (raw.layers && raw.layers.length > 0) {
        addLog('INFO', 'Sistema', `Layers: ${raw.layers.slice(0, 10).join(', ')}`);
      }

      if (raw.trechos.length > 0) {
        showPreview(rawToStore(raw.trechos), format, fileName);
      } else {
        addLog('WARNING', 'Sistema', 'Nenhum trecho encontrado.');
        toast.warning('Nenhum trecho encontrado');
      }

      // Clear progress after brief delay
      setTimeout(() => { setImportProgress(0); setImportStatus(''); }, 1500);
    };

    worker.postMessage({ id, format, content, fileName, mode: 'raw' });
    return true; // worker accepted
  }, [addLog, showPreview]);

  // ── Handler de arquivo ───────────────────────────────────────────────────
  const handleFileUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    clearLogs();

    if (file.size > MAX_FILE_SIZE) {
      toast.error(`Arquivo muito grande (${((file.size / 1024 / 1024) ?? 0).toFixed(1)}MB > 50MB)`);
      return;
    }

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    addLog('INFO', 'Sistema', `Arquivo: ${file.name} (${((file.size / 1024) ?? 0).toFixed(1)} KB)`);

    // DWG — try browser extraction first, then backend
    if (ext === 'dwg') {
      addLog('INFO', 'Sistema', 'Processando DWG...');
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          const buffer = ev.target?.result as ArrayBuffer;
          const trechos = (await lazyParseDWG())(buffer, file.name, logFn);
          if (trechos.length > 0) {
            showPreview(rawToStore(trechos), 'DWG', file.name);
          } else {
            // Fallback: try as DXF text
            try {
              const text = new TextDecoder('latin1').decode(buffer);
              if (text.includes('ENTITIES')) {
                addLog('INFO', 'Sistema', 'Tentando como DXF embutido...');
                const result = (await lazyParseDXF())(text, logFn);
                if (result.trechos.length > 0) {
                  showPreview(rawToStore(result.trechos), 'DWG→DXF', file.name);
                  return;
                }
              }
            } catch { /* not text */ }
            addLog('WARNING', 'Sistema', 'DWG sem dados extraiveis. Salve como DXF (DXFOUT) e reimporte.');
            toast.warning('DWG sem dados. Salve como DXF no AutoCAD (DXFOUT).');
          }
        } catch (err: any) {
          addLog('ERROR', 'Sistema', `Erro DWG: ${err.message}`);
          toast.error('Erro ao processar DWG');
        }
      };
      reader.readAsArrayBuffer(file);
      return;
    }

    // XLSX — ArrayBuffer
    if (ext === 'xls' || ext === 'xlsx') {
      addLog('INFO', 'Sistema', `Lendo planilha ${ext.toUpperCase()}...`);
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          const buffer = ev.target?.result as ArrayBuffer;
          if (typeof (window as any).XLSX !== 'undefined') {
            const wb = (window as any).XLSX.read(buffer, { type: 'array' });
            const sheetName = wb.SheetNames[0];
            const rows: any[][] = (window as any).XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '' });
            const csvLines = rows.map((r: any[]) => r.join(';')).join('\n');
            const result = await parseCSV(csvLines, file.name, logFn);
            if (result.trechos.length > 0) {
              showPreview(rawToStore(result.trechos), ext.toUpperCase(), file.name);
            } else {
              addLog('ERROR', 'Sistema', 'Nenhum trecho encontrado na planilha');
              toast.error('Nenhum trecho encontrado');
            }
          } else {
            addLog('WARNING', 'Sistema', 'SheetJS nao disponivel. Use CSV como alternativa.');
            toast.error('Para XLSX, exporte como CSV no Excel');
          }
        } catch (err: any) {
          addLog('ERROR', 'Sistema', `Erro: ${err.message}`);
          toast.error('Erro ao processar planilha');
        }
      };
      reader.readAsArrayBuffer(file);
      return;
    }

    // SHP / ZIP → shpjs
    if (ext === 'shp' || ext === 'zip') {
      addLog('INFO', 'Sistema', `Lendo Shapefile ${ext.toUpperCase()}...`);
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          const buffer = ev.target?.result as ArrayBuffer;
          const trechos = await (await lazyParseSHP())(buffer, file.name, logFn);
          if (trechos.length > 0) {
            showPreview(rawToStore(trechos), 'SHP', file.name);
          } else {
            addLog('ERROR', 'Sistema', 'Nenhum trecho encontrado no Shapefile');
            toast.error('Nenhum trecho encontrado');
          }
        } catch (err: any) {
          addLog('ERROR', 'Sistema', `Erro SHP: ${err.message}`);
          toast.error(err.message);
        }
      };
      reader.readAsArrayBuffer(file);
      return;
    }

    // GPKG — GeoPackage (SQLite spatial)
    if (ext === 'gpkg') {
      addLog('INFO', 'Sistema', 'Lendo GeoPackage...');
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          const buffer = ev.target?.result as ArrayBuffer;
          const trechos = await (await lazyParseGPKG())(buffer, file.name, logFn);
          if (trechos.length > 0) {
            showPreview(rawToStore(trechos), 'GPKG', file.name);
          } else {
            addLog('ERROR', 'Sistema', 'Nenhum trecho encontrado no GeoPackage');
            toast.error('Nenhum trecho encontrado');
          }
        } catch (err: any) {
          addLog('ERROR', 'Sistema', `Erro GPKG: ${err.message}`);
          toast.error(err.message);
        }
      };
      reader.readAsArrayBuffer(file);
      return;
    }

    // IFC — STEP text parser
    if (ext === 'ifc') {
      addLog('INFO', 'Sistema', 'Processando IFC (BIM)...');
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          const buffer = ev.target?.result as ArrayBuffer;
          const trechos = await (await lazyParseIFC())(buffer, file.name, logFn);
          if (trechos.length > 0) {
            showPreview(rawToStore(trechos), 'IFC', file.name);
          } else {
            addLog('WARNING', 'Sistema', 'Nenhuma tubulacao no IFC. Exporte como DXF ou CSV.');
            toast.warning('Nenhuma tubulacao encontrada no IFC.');
          }
        } catch (err: any) {
          addLog('ERROR', 'Sistema', `Erro IFC: ${err.message}`);
          toast.error('Erro ao processar IFC');
        }
      };
      reader.readAsArrayBuffer(file);
      return;
    }

    // Text-based: CSV, DXF, GeoJSON, XML
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const text = ev.target?.result as string;

        if (ext === 'dxf') {
          // Offload DXF parsing to Web Worker (main perf bottleneck)
          if (!parseInWorker('DXF', text, file.name)) {
            // Fallback: main thread
            const result = (await lazyParseDXF())(text, logFn);
            if (result.trechos.length > 0) {
              addLog('INFO', 'Sistema', `Layers: ${result.layers.slice(0, 10).join(', ')}`);
              showPreview(rawToStore(result.trechos), 'DXF', file.name);
            } else {
              addLog('WARNING', 'Sistema', 'Nenhum trecho encontrado. Tente via Backend (ACIS).');
              toast.warning('Sem trechos. Tente Backend (ACIS).');
            }
          }
        } else if (ext === 'xml') {
          // LandXML uses DOMParser — must stay on main thread
          const trechos = (await lazyParseLandXML())(text, logFn);
          if (trechos.length > 0) {
            showPreview(rawToStore(trechos), 'LandXML', file.name);
          } else {
            addLog('ERROR', 'Sistema', 'Nenhum trecho no LandXML');
            toast.error('Nenhum trecho encontrado');
          }
        } else if (ext === 'geojson' || ext === 'json') {
          // Offload GeoJSON to worker
          if (!parseInWorker('GeoJSON', text, file.name)) {
            const json = JSON.parse(text);
            const result = parseGeoJSON(json, file.name, logFn);
            if (result.trechos.length > 0) {
              showPreview(rawToStore(result.trechos), 'GeoJSON', file.name);
            } else {
              addLog('ERROR', 'Sistema', 'Nenhum trecho no GeoJSON');
              toast.error('Nenhum trecho encontrado');
            }
          }
        } else {
          // CSV — offload to worker
          if (!parseInWorker('CSV', text, file.name)) {
            const result = await parseCSV(text, file.name, logFn);
            if (result.trechos.length > 0) {
              showPreview(rawToStore(result.trechos), 'CSV', file.name);
            } else {
              // Fallback: mapeamento manual
              addLog('WARNING', 'Sistema', 'Nenhum trecho detectado. Abrindo mapeamento manual...');
              const preview = await getCSVPreview(text);
              setCsvText(text);
              setCsvHeaders(preview.headers);
              setCsvSample(preview.sampleRows);
              setColumnMapping({});
              setShowMapping(true);
              toast.info('Mapeie as colunas manualmente.');
            }
          }
        }
      } catch (err: any) {
        addLog('ERROR', 'Sistema', `Erro: ${err.message}`);
        toast.error('Erro ao processar arquivo');
      }
    };
    reader.readAsText(file, 'latin1');
  }, [addLog, clearLogs, logFn, showPreview, parseInWorker]);

  // ── Backend (ACIS) ───────────────────────────────────────────────────────
  const processInBackend = useCallback(async (file: File) => {
    addLog('INFO', 'Backend', `Enviando ${file.name} para ${API_URL}/api/upload-dxf...`);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const xhr = new XMLHttpRequest();
      const response = await new Promise<any>((resolve, reject) => {
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable && Math.round((e.loaded / e.total) * 100) >= 100) {
            addLog('INFO', 'Backend', 'Upload completo. Processando DXF (ACIS binary)...');
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve(JSON.parse(xhr.responseText));
          else {
            try { reject(new Error(JSON.parse(xhr.responseText).detail || `HTTP ${xhr.status}`)); }
            catch { reject(new Error(`HTTP ${xhr.status}`)); }
          }
        };
        xhr.onerror = () => reject(new Error('Erro de rede. Backend offline?'));
        xhr.ontimeout = () => reject(new Error('Timeout'));
        xhr.timeout = 120000;
        xhr.open('POST', `${API_URL}/api/upload-dxf`);
        xhr.send(formData);
      });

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

      if (response.downloads) {
        setDownloadLinks({
          csv: response.downloads.csv ? `${API_URL}${response.downloads.csv}` : undefined,
          xlsx: response.downloads.xlsx ? `${API_URL}${response.downloads.xlsx}` : undefined,
        });
      }

      const r = response.resumo || {};
      addLog('SUCCESS', 'Backend', `${r.n_trechos || trechos.length} trechos, ${r.n_caixas || 0} caixas (ACIS)`);
      if (response.tempo_s) addLog('INFO', 'Backend', `Tempo: ${response.tempo_s}s`);

      if (trechos.length > 0) {
        showPreview(trechos, 'DXF (ACIS)', file.name);
      } else {
        addLog('ERROR', 'Backend', 'Nenhum trecho extraido');
        toast.error('Nenhum trecho encontrado');
      }
    } catch (err: any) {
      addLog('ERROR', 'Backend', err.message);
      toast.error(err.message);
    }
  }, [addLog, showPreview]);

  // ── Aplicar mapeamento manual ────────────────────────────────────────────
  const handleApplyMapping = useCallback(async () => {
    if (!csvText) return;
    // Re-parse with the user's column mapping hints
    // For now, re-run parseCSV which should pick up most cases
    const result = await parseCSV(csvText, 'manual.csv', logFn);
    if (result.trechos.length > 0) {
      setShowMapping(false);
      showPreview(rawToStore(result.trechos), 'CSV (mapeado)', 'arquivo.csv');
    } else {
      addLog('ERROR', 'Sistema', 'Nenhum trecho com o mapeamento');
      toast.error('Nenhum trecho encontrado');
    }
  }, [csvText, logFn, addLog, showPreview]);

  // ── Demo data ────────────────────────────────────────────────────────────
  const handleLoadSample = useCallback(() => {
    clearLogs();
    loadDemoData();
    const trechos = getTrechos();
    syncToProjectStore(trechos);
    setImportedCount(trechos.length);
    addLog('SUCCESS', 'Sistema', `${trechos.length} trechos demo carregados`);
    toast.success('Dados demo carregados');
  }, [addLog, clearLogs]);

  const handleClear = useCallback(() => {
    setTrechos([]);
    setImportedCount(0);
    setPreviewTrechos([]);
    setPreviewInfo(null);
    setDownloadLinks({});
    addLog('INFO', 'Sistema', 'Dados limpos');
    toast.info('Dados removidos');
  }, [addLog]);

  const storedTrechos = getTrechos();

  // ── PREVIEW MODE ─────────────────────────────────────────────────────────
  if (previewInfo && previewTrechos.length > 0) {
    const totalExt = previewTrechos.reduce((s, t) => s + t.extensao, 0);
    const withCotas = previewTrechos.filter(t => t.cotaTerrenoMontante !== 0).length;
    const ruas = new Set(previewTrechos.map(t => t.nomeRua).filter(Boolean)).size;

    return (
      <SidebarLayout title="Importar Dados">
        <div className="max-w-6xl mx-auto space-y-4">
          {/* Preview header */}
          <Card className="p-5 border-2 border-green-200 bg-green-50/30">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div className="flex items-center gap-3">
                <CheckCircle className="h-6 w-6 text-green-600" />
                <div>
                  <h2 className="font-mono font-bold text-sm uppercase">
                    {previewTrechos.length} trechos detectados
                  </h2>
                  <p className="text-xs text-muted-foreground font-mono mt-0.5">
                    {previewInfo.fileName} ({previewInfo.format}) | {(totalExt ?? 0).toFixed(0)}m total | {ruas} ruas | {withCotas} com cotas
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" className="font-mono text-xs" onClick={() => { setPreviewTrechos([]); setPreviewInfo(null); }}>
                  Cancelar
                </Button>
                <Button size="sm" className="font-mono text-xs" onClick={() => finalizarImport(previewTrechos)}>
                  Confirmar Importacao ({previewTrechos.length} trechos)
                </Button>
              </div>
            </div>
          </Card>

          {/* Preview table */}
          <Card className="p-4">
            <div className="max-h-[500px] overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {['#', 'Montante', 'Jusante', 'Ext (m)', 'DN', 'CT Mont', 'CF Mont', 'Prof', 'Decliv', 'Rua'].map(h => (
                      <TableHead key={h} className="font-mono text-[10px] uppercase">{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {previewTrechos.slice(0, 100).map((t, i) => (
                    <TableRow key={i}>
                      <TableCell className="font-mono text-xs text-muted-foreground">{i + 1}</TableCell>
                      <TableCell className="font-mono text-xs font-medium">{t.montante}</TableCell>
                      <TableCell className="font-mono text-xs">{t.jusante}</TableCell>
                      <TableCell className="font-mono text-xs">{(t.extensao ?? 0).toFixed(1)}</TableCell>
                      <TableCell className="font-mono text-xs">{t.dn}</TableCell>
                      <TableCell className="font-mono text-xs">
                        {t.cotaTerrenoMontante !== 0 ? (t.cotaTerrenoMontante ?? 0).toFixed(3) : <span className="text-yellow-500">-</span>}
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {t.cotaFundoMontante !== 0 ? (t.cotaFundoMontante ?? 0).toFixed(3) : <span className="text-yellow-500">-</span>}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{(t.profundidade ?? 0).toFixed(2)}</TableCell>
                      <TableCell className="font-mono text-xs">
                        {t.declividade > 0 ? ((t.declividade * 1000) ?? 0).toFixed(2) + ' ‰' : '-'}
                      </TableCell>
                      <TableCell className="font-mono text-xs truncate max-w-[150px]">{t.nomeRua}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {previewTrechos.length > 100 && (
                <p className="text-xs text-muted-foreground font-mono mt-2 text-center">
                  Mostrando 100 de {previewTrechos.length} trechos
                </p>
              )}
            </div>
          </Card>

          {/* Logs */}
          {logs.length > 0 && <LogCard logs={logs} />}
        </div>
      </SidebarLayout>
    );
  }

  // ── MAIN VIEW: Grid de cards por formato ─────────────────────────────────
  return (
    <SidebarLayout
      title="Importar Dados"
      actions={
        importedCount > 0 ? (
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="font-mono text-[10px]">
              {importedCount} trechos em memoria
            </Badge>
            <Button variant="outline" size="sm" className="font-mono text-xs h-7" onClick={handleClear}>
              <Trash2 className="h-3 w-3 mr-1" /> Limpar
            </Button>
            <Button size="sm" className="font-mono text-xs h-7" onClick={() => navigate('/importar/rede-esgoto')}>
              Ver Rede
            </Button>
          </div>
        ) : undefined
      }
    >
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Title */}
        <div className="text-center space-y-3">
          <h2 className="font-mono font-bold text-2xl uppercase tracking-tight">Importar Dados da Rede</h2>
          <p className="text-muted-foreground font-mono text-sm">
            Todos os formatos passam por preview editavel antes da importacao.
          </p>
        </div>

        {/* Progress bar during import */}
        {importProgress > 0 && (
          <Card className="p-4 border-2 border-blue-200 bg-blue-50/30 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-medium">{importStatus || 'Processando...'}</span>
              <span className="font-mono text-xs text-muted-foreground">{importProgress}%</span>
            </div>
            <Progress value={importProgress} className="h-2" />
          </Card>
        )}

        {/* Grid de cards por formato */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          <FormatCard
            icon={FileSpreadsheet}
            label="XLS / XLSX"
            desc={"Civil 3D, ProSaneamento\nCabecalho mesclado OK"}
            accept=".xls,.xlsx"
            onUpload={handleFileUpload}
          />
          <FormatCard
            icon={Upload}
            label="CSV"
            desc={"Separador ; ou ,\nDecimal brasileiro OK"}
            accept=".csv,.txt"
            onUpload={handleFileUpload}
          />
          <FormatCard
            icon={Map}
            label="DXF"
            desc={"Civil 3D / AutoCAD\nXDATA ProSaneamento"}
            accept=".dxf"
            onUpload={handleFileUpload}
          />
          <Card 
            className="p-5 hover:shadow-lg transition-all hover:border-primary/50 text-center space-y-3 group h-full cursor-pointer border-blue-500/50 bg-blue-500/5"
            onClick={() => setDxfDialogOpen(true)}
          >
            <FileCode className="w-9 h-9 mx-auto text-blue-500 group-hover:text-blue-600 transition-colors" />
            <div className="font-mono font-semibold text-xs uppercase">DXF Stream</div>
            <p className="text-[10px] text-muted-foreground font-mono whitespace-pre-line">
              Arquivos Grandes (27km+)\nProgresso em Tempo Real
            </p>
          </Card>
          <FormatCard
            icon={Box}
            label="DWG"
            desc={"AutoCAD / Civil 3D\nEnvia para Backend (ACIS)"}
            accept=".dwg"
            onUpload={handleFileUpload}
          />
          <FormatCard
            icon={Layers}
            label="IFC (BIM)"
            desc={"IfcPipeSegment\nEm desenvolvimento"}
            accept=".ifc"
            onUpload={handleFileUpload}
          />
          <FormatCard
            icon={FileCode}
            label="GeoJSON"
            desc={"QGIS, Mapbox\nTrechos + nucleos"}
            accept=".geojson,.json"
            onUpload={handleFileUpload}
          />
          <FormatCard
            icon={Layers}
            label="SHP / ZIP"
            desc={"Shapefile (QGIS, ArcGIS)\nshpjs no browser"}
            accept=".shp,.zip"
            onUpload={handleFileUpload}
          />
          <FormatCard
            icon={Layers}
            label="GeoPackage"
            desc={"QGIS, ArcGIS Pro\nSQLite + geometria"}
            accept=".gpkg"
            onUpload={handleFileUpload}
          />
          <FormatCard
            icon={FileCode}
            label="LandXML"
            desc={"Civil 3D Export\nPipeNetwork + Structs"}
            accept=".xml"
            onUpload={handleFileUpload}
          />
          <Card
            className="p-5 hover:shadow-lg transition-all hover:border-primary/50 text-center space-y-3 cursor-pointer group h-full"
            onClick={handleLoadSample}
          >
            <FileText className="w-9 h-9 mx-auto text-muted-foreground group-hover:text-primary transition-colors" />
            <div className="font-mono font-semibold text-xs uppercase">Exemplo</div>
            <p className="text-[10px] text-muted-foreground font-mono">5 trechos demo{'\n'}Dados completos</p>
          </Card>
        </div>

        {/* Backend DXF upload */}
        <Card className="p-5 border-dashed">
          <div className="flex items-center gap-4 flex-wrap">
            <Server className="w-8 h-8 text-muted-foreground shrink-0" />
            <div className="flex-1">
              <div className="font-mono font-semibold text-xs uppercase">Backend (ACIS 3D)</div>
              <p className="text-[10px] text-muted-foreground font-mono mt-1">
                Para DXF com 3DSOLIDs (ProSaneamento com blocos ACIS). Requer backend Python rodando.
              </p>
            </div>
            <label className="cursor-pointer">
              <Button variant="outline" size="sm" className="font-mono text-xs gap-1.5" asChild>
                <span><Upload className="w-3.5 h-3.5" /> Enviar DXF para Backend</span>
              </Button>
              <input type="file" accept=".dxf,.dwg" className="hidden" onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) { clearLogs(); addLog('INFO', 'Sistema', `Arquivo: ${file.name}`); processInBackend(file); }
                e.target.value = '';
              }} />
            </label>
          </div>
        </Card>

        {/* Downloads do backend */}
        {(downloadLinks.csv || downloadLinks.xlsx) && (
          <div className="flex gap-2">
            {downloadLinks.csv && (
              <a href={downloadLinks.csv} target="_blank" rel="noopener noreferrer">
                <Button variant="outline" size="sm" className="font-mono text-xs">
                  <Download className="h-3 w-3 mr-1" /> CSV
                </Button>
              </a>
            )}
            {downloadLinks.xlsx && (
              <a href={downloadLinks.xlsx} target="_blank" rel="noopener noreferrer">
                <Button variant="outline" size="sm" className="font-mono text-xs">
                  <Download className="h-3 w-3 mr-1" /> XLSX
                </Button>
              </a>
            )}
          </div>
        )}

        {/* Manual column mapping */}
        {showMapping && (
          <Card className="p-6 border-2 border-primary/30 space-y-4">
            <div className="flex items-center gap-3">
              <Settings2 className="w-5 h-5 text-primary" />
              <h3 className="font-mono font-bold text-sm uppercase">Mapeamento Manual de Colunas</h3>
            </div>
            <p className="text-xs text-muted-foreground font-mono">
              As colunas nao foram detectadas automaticamente. Associe cada campo a coluna correspondente.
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
                      <SelectValue placeholder="— nao mapeado —" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">— nao mapeado —</SelectItem>
                      {csvHeaders.map((h, i) => (
                        <SelectItem key={i} value={String(i)}>Col {i}: {h || '(vazio)'}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </div>

            <div className="flex gap-3">
              <Button onClick={handleApplyMapping} size="sm" className="font-mono text-xs">
                Aplicar Mapeamento
              </Button>
              <Button onClick={() => setShowMapping(false)} variant="outline" size="sm" className="font-mono text-xs">
                Cancelar
              </Button>
            </div>
          </Card>
        )}

        {/* Stored trechos info */}
        {storedTrechos.length > 0 && !previewInfo && (
          <Card className="p-4">
            <div className="flex items-center gap-3">
              <CheckCircle className="h-5 w-5 text-green-500" />
              <div className="flex-1">
                <p className="font-mono text-sm font-medium">{storedTrechos.length} trechos em memoria</p>
                <p className="text-xs text-muted-foreground font-mono">
                  {(storedTrechos.reduce((s, t) => s + t.extensao, 0) ?? 0).toFixed(0)}m total |{' '}
                  {new Set(storedTrechos.map(t => t.nomeRua).filter(Boolean)).size} ruas
                </p>
              </div>
              <Button size="sm" className="font-mono text-xs" onClick={() => navigate('/importar/rede-esgoto')}>
                Ver Rede
              </Button>
            </div>
          </Card>
        )}

        {/* Logs */}
        {logs.length > 0 && <LogCard logs={logs} />}
      </div>

      {/* DXF Stream Import Dialog */}
      <DXFImportDialog
        open={dxfDialogOpen}
        onOpenChange={setDxfDialogOpen}
        onImportComplete={handleDXFImportComplete}
      />
    </SidebarLayout>
  );
}

// ── FormatCard component ───────────────────────────────────────────────────
function FormatCard({ icon: Icon, label, desc, accept, onUpload }: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  desc: string;
  accept: string;
  onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <label className="cursor-pointer">
      <Card className="p-5 hover:shadow-lg transition-all hover:border-primary/50 text-center space-y-3 group h-full">
        <Icon className="w-9 h-9 mx-auto text-muted-foreground group-hover:text-primary transition-colors" />
        <div className="font-mono font-semibold text-xs uppercase">{label}</div>
        <p className="text-[10px] text-muted-foreground font-mono whitespace-pre-line">{desc}</p>
        <input type="file" accept={accept} className="hidden" onChange={onUpload} />
      </Card>
    </label>
  );
}

// ── LogCard component ──────────────────────────────────────────────────────
function LogCard({ logs }: { logs: { level: string; module: string; message: string }[] }) {
  return (
    <Card className="p-4">
      <h3 className="font-mono font-bold text-xs uppercase mb-2">Log de Importacao</h3>
      <div className="bg-gray-950 text-green-400 font-mono text-xs p-4 rounded-lg max-h-56 overflow-y-auto space-y-1">
        {logs.map((log, i) => (
          <div key={i} className="flex items-start gap-2">
            <span className="text-gray-500 select-none">{String(i + 1).padStart(2, '0')}</span>
            <span className={
              log.level === 'ERROR' ? 'text-red-400' :
              log.level === 'WARNING' ? 'text-yellow-400' :
              log.level === 'SUCCESS' ? 'text-green-300 font-bold' :
              ''
            }>[{log.module}] {log.message}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}
