/**
 * useDXFImport — Hook para importação DXF com progresso em tempo real
 * Usa Server-Sent Events (SSE) para mostrar progresso do parse de arquivos grandes
 *
 * @example
 * ```tsx
 * const { upload, progress, isProcessing, error, result } = useDXFImport();
 *
 * const handleFile = async (file: File) => {
 *   await upload(file);
 *   if (result) {
 *     console.log(`${result.trechos.length} trechos importados`);
 *   }
 * };
 * ```
 */
import { useState, useCallback, useRef } from 'react';
import { toast } from 'sonner';

export interface DXFProgress {
  percent: number;
  pvs: number;
  tubos: number;
  message: string;
  elapsed: number;
}

export interface DXFImportResult {
  ok: boolean;
  trechos: any[];
  pvs: Record<string, { x: number; y: number; pi: number }>;
  layers: string[];
  pv_count: number;
  tubo_count: number;
  errors?: string[];
}

export interface UseDXFImportReturn {
  upload: (file: File, useStream?: boolean) => Promise<DXFImportResult | null>;
  progress: DXFProgress | null;
  isProcessing: boolean;
  error: string | null;
  result: DXFImportResult | null;
  cancel: () => void;
  reset: () => void;
}

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001';

export function useDXFImport(): UseDXFImportReturn {
  const [progress, setProgress] = useState<DXFProgress | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DXFImportResult | null>(null);
  
  const eventSourceRef = useRef<EventSource | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const cancel = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsProcessing(false);
    setProgress(null);
    setError('Importação cancelada pelo usuário');
  }, []);

  const reset = useCallback(() => {
    setProgress(null);
    setIsProcessing(false);
    setError(null);
    setResult(null);
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  const upload = useCallback(async (
    file: File,
    useStream: boolean = true
  ): Promise<DXFImportResult | null> => {
    reset();
    setIsProcessing(true);
    setError(null);

    const formData = new FormData();
    formData.append('file', file);

    try {
      if (useStream && file.size > 5 * 1024 * 1024) {
        // Usar streaming para arquivos > 5MB
        return await uploadWithStream(formData);
      } else {
        // Upload tradicional para arquivos pequenos
        return await uploadTraditional(formData);
      }
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Erro desconhecido';
      setError(errorMsg);
      toast.error(`Erro na importação DXF: ${errorMsg}`);
      setIsProcessing(false);
      return null;
    }
  }, [reset]);

  const uploadWithStream = async (formData: FormData): Promise<DXFImportResult | null> => {
    return new Promise((resolve, reject) => {
      abortControllerRef.current = new AbortController();
      
      // Criar EventSource para SSE
      const xhr = new XMLHttpRequest();
      eventSourceRef.current = xhr as any;

      xhr.open('POST', `${BASE_URL}/api/processar_dxf_stream`, true);

      xhr.onprogress = () => {
        // Progresso do download (não do parse)
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          // Já processamos os eventos SSE
          setIsProcessing(false);
        }
      };

      xhr.onerror = () => {
        reject(new Error('Erro de conexão com o servidor'));
        setIsProcessing(false);
      };

      // Parse dos eventos SSE
      let lastProgress: DXFProgress | null = null;

      const parseEvent = (data: string) => {
        try {
          const parsed = JSON.parse(data);
          
          if (parsed.percent !== undefined) {
            lastProgress = {
              percent: parsed.percent,
              pvs: parsed.pvs || 0,
              tubos: parsed.tubos || 0,
              message: parsed.message || '',
              elapsed: parsed.elapsed || 0,
            };
            setProgress(lastProgress);
          }
        } catch (e) {
          console.error('Erro ao parsear evento SSE:', e);
        }
      };

      // Processar stream de eventos
      let buffer = '';
      
      xhr.onreadystatechange = () => {
        if (xhr.readyState === 3 && xhr.responseText) {
          // Dados parciais chegando
          const newText = xhr.responseText.slice(buffer.length);
          buffer = xhr.responseText;
          
          const lines = newText.split('\n');
          let currentEvent = '';
          
          for (const line of lines) {
            if (line.startsWith('event: ')) {
              currentEvent = line.slice(7);
            } else if (line.startsWith('data: ')) {
              const data = line.slice(6);
              
              if (currentEvent === 'progress') {
                parseEvent(data);
              } else if (currentEvent === 'complete') {
                try {
                  const result: DXFImportResult = JSON.parse(data);
                  setResult(result);
                  setIsProcessing(false);
                  
                  if (result.ok) {
                    toast.success(
                      `DXF importado: ${result.pv_count} PVs, ${result.tubo_count} tubos, ${result.trechos.length} trechos`
                    );
                    resolve(result);
                  } else {
                    const errorMsg = result.errors?.[0] || 'Erro na importação';
                    setError(errorMsg);
                    toast.error(errorMsg);
                    resolve(result);
                  }
                } catch (e) {
                  reject(e);
                }
              } else if (currentEvent === 'error') {
                try {
                  const { erro } = JSON.parse(data);
                  setError(erro);
                  toast.error(`Erro: ${erro}`);
                  reject(new Error(erro));
                } catch (e) {
                  reject(e);
                }
              }
            }
          }
        }
      };

      xhr.send(formData);
    });
  };

  const uploadTraditional = async (formData: FormData): Promise<DXFImportResult | null> => {
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      // Simular progresso para upload tradicional
      const progressInterval = setInterval(() => {
        setProgress(prev => {
          const newPercent = prev ? Math.min(prev.percent + 5, 90) : 5;
          return {
            percent: newPercent,
            pvs: 0,
            tubos: 0,
            message: 'Processando...',
            elapsed: 0,
          };
        });
      }, 500);

      const response = await fetch(`${BASE_URL}/api/processar_dxf`, {
        method: 'POST',
        body: formData,
        signal: controller.signal,
      });

      clearInterval(progressInterval);

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.erro || 'Erro na importação');
      }

      const data = await response.json();
      
      setProgress({
        percent: 100,
        pvs: data.pv_count || 0,
        tubos: data.tubo_count || 0,
        message: 'Concluído',
        elapsed: 0,
      });

      const result: DXFImportResult = {
        ok: data.ok,
        trechos: data.trechos || [],
        pvs: data.pvs || {},
        layers: data.layers || [],
        pv_count: data.pv_count || 0,
        tubo_count: data.tubo_count || 0,
        errors: data.errors || [],
      };

      setResult(result);
      setIsProcessing(false);

      if (result.ok) {
        toast.success(
          `DXF importado: ${result.pv_count} PVs, ${result.tubo_count} tubos`
        );
      }

      return result;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error('Upload cancelado');
      }
      throw err;
    }
  };

  return {
    upload,
    progress,
    isProcessing,
    error,
    result,
    cancel,
    reset,
  };
}

export default useDXFImport;
