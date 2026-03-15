import { useState, useCallback, useRef } from 'react';
import type { LogEntry } from '@/lib/engines/engineeringTypes';

export function useProcessingLog() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const logsRef = useRef<LogEntry[]>([]);

  const addLog = useCallback((level: LogEntry['level'], module: string, message: string) => {
    const entry: LogEntry = {
      timestamp: new Date().toLocaleTimeString('pt-BR'),
      level,
      module,
      message,
    };
    logsRef.current = [...logsRef.current, entry];
    setLogs([...logsRef.current]);
  }, []);

  const clearLogs = useCallback(() => {
    logsRef.current = [];
    setLogs([]);
  }, []);

  return { logs, addLog, clearLogs };
}
