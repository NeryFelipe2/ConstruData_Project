/**
 * Types shared between importWorker.ts and ImportarDados.tsx.
 * Separated to avoid importing the worker module (which has side effects)
 * into the main thread.
 */

export interface WorkerRequest {
  id: string;
  format: string;
  content?: string;
  buffer?: ArrayBuffer;
  fileName: string;
  mode?: 'raw' | 'engine';
}

export interface WorkerResponse {
  id: string;
  type: 'result' | 'error' | 'progress';
  result?: any;
  rawResult?: { trechos: any[]; logs: string[]; layers?: string[]; formato: string };
  error?: string;
  progress?: number;
  status?: string;
}
