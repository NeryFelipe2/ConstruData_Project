import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { LogEntry } from '@/lib/engines/engineeringTypes';

interface Props {
  logs: LogEntry[];
}

const levelColors: Record<string, string> = {
  INFO: 'text-[hsl(210,100%,55%)]',
  SUCCESS: 'text-[hsl(160,60%,45%)]',
  WARNING: 'text-[hsl(35,95%,55%)]',
  ERROR: 'text-destructive',
  DEBUG: 'text-muted-foreground',
};

const levelIcons: Record<string, string> = {
  INFO: 'ℹ️',
  SUCCESS: '✅',
  WARNING: '⚠️',
  ERROR: '❌',
  DEBUG: '🔍',
};

export function LogViewer({ logs }: Props) {
  const [expanded, setExpanded] = useState(true);

  if (logs.length === 0) return null;

  return (
    <Card className="overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between p-3 bg-muted/50 hover:bg-muted transition-colors"
      >
        <div className="flex items-center gap-2 text-sm font-semibold">
          📝 Logs de Processamento
          <span className="text-xs font-normal text-muted-foreground">({logs.length} entradas)</span>
        </div>
        {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>
      {expanded && (
        <div className="max-h-64 overflow-auto p-3 bg-card font-mono text-xs space-y-0.5">
          {logs.map((log, i) => (
            <div key={i} className={`${levelColors[log.level] || 'text-foreground'} leading-relaxed`}>
              <span className="text-muted-foreground">[{log.timestamp}]</span>{' '}
              <span>{levelIcons[log.level]}</span>{' '}
              <span className="font-semibold">[{log.module}]</span>{' '}
              {log.message}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
