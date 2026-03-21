/**
 * importWorker.ts — Web Worker for heavy file parsing.
 *
 * Runs DXF, CSV, GeoJSON, XLSX, and IFC parsing off the main thread
 * so the UI stays responsive during large file imports (e.g. 27km / 2000 trechos).
 *
 * Uses the SAME parsers as ImportarDados.tsx (@/lib/parsers/*) so results are identical.
 *
 * Usage (from main thread):
 *   const worker = new Worker(new URL('./importWorker.ts', import.meta.url), { type: 'module' });
 *   worker.postMessage({ id, format, content, buffer, fileName });
 *   worker.onmessage = (e) => { ... };
 */

import {
  parseDXFComplete,
  parseCSVContent,
  parseGeoJSONContent,
  parseXLSXContent,
  parseIFCContent,
  type ParseResult,
} from './importParsers';

import { parseDXFData } from '@/lib/parsers/dxfParser';
import {
  parseCSV,
  parseGeoJSON,
} from '@/lib/parsers/universalParser';
// Note: XLSX depends on global SheetJS (CDN), LandXML uses DOMParser,
// SHP/GPKG need async libs — these stay on the main thread.
import type { RawImport, RawTrecho } from '@/types/core';

// ── Message types ──

export interface WorkerRequest {
  id: string;
  /** 'DXF' | 'CSV' | 'TXT' | 'GeoJSON' | 'XLSX' | 'IFC' | 'LandXML' — parser mode */
  format: string;
  /** Text content for text-based formats (DXF, CSV, GeoJSON, IFC, LandXML) */
  content?: string;
  /** ArrayBuffer for binary formats (XLSX, IFC) */
  buffer?: ArrayBuffer;
  fileName: string;
  /** 'raw' uses @/lib/parsers/* returning RawTrecho[]; 'engine' uses importParsers returning ParseResult */
  mode?: 'raw' | 'engine';
}

export interface WorkerResponse {
  id: string;
  type: 'result' | 'error' | 'progress';
  /** Result from importParsers (engine mode) */
  result?: ParseResult;
  /** Result from @/lib/parsers/* (raw mode) — RawTrecho array + logs */
  rawResult?: { trechos: RawTrecho[]; logs: string[]; layers?: string[]; formato: string };
  error?: string;
  progress?: number;
  status?: string;
}

// ── Worker handler ──

const ctx = self as unknown as DedicatedWorkerGlobalScope;

ctx.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const { id, format, content, buffer, fileName, mode = 'raw' } = e.data;

  const sendProgress = (pct: number, status?: string) => {
    ctx.postMessage({ id, type: 'progress', progress: pct, status } as WorkerResponse);
  };

  try {
    // ── RAW mode: use @/lib/parsers/* (same as ImportarDados.tsx) ──
    if (mode === 'raw') {
      const logs: string[] = [];
      const logFn = (msg: string) => { logs.push(msg); };

      sendProgress(5, `Analisando arquivo ${format}...`);

      switch (format) {
        case 'DXF': {
          sendProgress(10, 'Analisando arquivo DXF...');
          const dxfResult = parseDXFData(content!, logFn);
          sendProgress(90, 'Finalizando...');
          ctx.postMessage({
            id, type: 'result',
            rawResult: { trechos: dxfResult.trechos, logs, layers: dxfResult.layers, formato: 'DXF' },
          } as WorkerResponse);
          return;
        }
        case 'CSV':
        case 'TXT': {
          sendProgress(10, 'Analisando CSV...');
          const csvResult: RawImport = parseCSV(content!, fileName, logFn);
          sendProgress(90, 'Finalizando...');
          ctx.postMessage({
            id, type: 'result',
            rawResult: { trechos: csvResult.trechos, logs, formato: 'CSV' },
          } as WorkerResponse);
          return;
        }
        case 'GeoJSON': {
          sendProgress(10, 'Analisando GeoJSON...');
          const json = JSON.parse(content!);
          const geoResult: RawImport = parseGeoJSON(json, fileName, logFn);
          sendProgress(90, 'Finalizando...');
          ctx.postMessage({
            id, type: 'result',
            rawResult: { trechos: geoResult.trechos, logs, formato: 'GeoJSON' },
          } as WorkerResponse);
          return;
        }
        // XLSX, IFC, SHP, GPKG, LandXML stay on main thread (external dependencies)
        default:
          throw new Error(`Formato nao suportado no worker (raw): ${format}`);
      }
    }

    // ── ENGINE mode: use importParsers (original behavior) ──
    let result: ParseResult;

    switch (format) {
      case 'DXF':
        result = parseDXFComplete(content!, fileName, sendProgress);
        break;
      case 'CSV':
      case 'TXT':
        sendProgress(10);
        result = parseCSVContent(content!, fileName);
        break;
      case 'GeoJSON':
        sendProgress(10);
        result = parseGeoJSONContent(content!, fileName);
        break;
      case 'XLSX':
        sendProgress(10);
        result = parseXLSXContent(buffer!, fileName);
        break;
      case 'IFC':
        sendProgress(10);
        result = parseIFCContent(content!, fileName);
        break;
      default:
        throw new Error(`Formato nao suportado no worker: ${format}`);
    }

    ctx.postMessage({ id, type: 'result', result } as WorkerResponse);
  } catch (err: any) {
    ctx.postMessage({
      id,
      type: 'error',
      error: err.message || 'Erro ao processar arquivo',
    } as WorkerResponse);
  }
};
