/**
 * Painel de Cálculos Hidráulicos QEsg
 * Manning, Tensão Trativa, Velocidade Crítica, Lâmina d'água
 */
import { useMemo } from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { calcularHidraulica, MANNING_TABLE, type HydraulicResult } from '@/lib/hydraulicCalcs';
import type { TrechoRede, TrechoCalculado } from '@/lib/engineeringTypes';
import { CheckCircle, AlertTriangle, XCircle } from 'lucide-react';

interface Props {
  trechos: (TrechoRede | TrechoCalculado)[];
}

const fmtN = (n: number, d = 2) => n.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });

export function HydraulicView({ trechos }: Props) {
  const results = useMemo(() => {
    return trechos.map(t => {
      const n = MANNING_TABLE[t.material] || 0.013;
      const result = calcularHidraulica({
        diametro: t.dn,
        declividade: t.declividade,
        manning: n,
        vazao: t.vazaoM3s || 0.005, // default 5 L/s
      });
      return { trecho: t, result };
    });
  }, [trechos]);

  const totalOk = results.filter(r => r.result.alertas.length === 0).length;
  const totalAlertas = results.filter(r => r.result.alertas.length > 0 && r.result.atendeTensaoMin).length;
  const totalErros = results.filter(r => !r.result.atendeTensaoMin).length;

  return (
    <div className="space-y-4">
      {/* Summary */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="p-4 flex items-center gap-3">
          <CheckCircle className="w-5 h-5 text-green-500" />
          <div>
            <div className="text-xl font-bold tabular-nums">{totalOk}</div>
            <div className="text-xs text-muted-foreground">Conformes</div>
          </div>
        </Card>
        <Card className="p-4 flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-500" />
          <div>
            <div className="text-xl font-bold tabular-nums">{totalAlertas}</div>
            <div className="text-xs text-muted-foreground">Alertas</div>
          </div>
        </Card>
        <Card className="p-4 flex items-center gap-3">
          <XCircle className="w-5 h-5 text-destructive" />
          <div>
            <div className="text-xl font-bold tabular-nums">{totalErros}</div>
            <div className="text-xs text-muted-foreground">Não conforme</div>
          </div>
        </Card>
      </div>

      {/* Reference */}
      <Card className="p-3 bg-muted/30">
        <div className="font-mono text-[10px] text-muted-foreground space-y-0.5">
          <div><strong>Fórmulas:</strong> Manning: Q = (1/n)·A·Rh^(2/3)·I^(1/2) | Tensão Trativa: σ = γ·Rh·I | Vel. Crítica: Vc = 6·√(g·Rh)</div>
          <div><strong>Critérios ABNT NBR 9649:</strong> σ ≥ 1.0 Pa | V ≤ Vc ou 5 m/s | Y/D ≤ 75%</div>
        </div>
      </Card>

      {/* Table */}
      <Card className="overflow-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="whitespace-nowrap">Trecho</TableHead>
              <TableHead className="text-right whitespace-nowrap">DN (mm)</TableHead>
              <TableHead className="text-right whitespace-nowrap">I (%)</TableHead>
              <TableHead className="text-right whitespace-nowrap">n</TableHead>
              <TableHead className="text-right whitespace-nowrap">Q proj (L/s)</TableHead>
              <TableHead className="text-right whitespace-nowrap">Q plena (L/s)</TableHead>
              <TableHead className="text-right whitespace-nowrap">Y/D (%)</TableHead>
              <TableHead className="text-right whitespace-nowrap">V (m/s)</TableHead>
              <TableHead className="text-right whitespace-nowrap">σ (Pa)</TableHead>
              <TableHead className="text-right whitespace-nowrap">Vc (m/s)</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {results.map(({ trecho: t, result: r }, i) => {
              const hasError = !r.atendeTensaoMin || !r.atendeVelocMax;
              const hasWarning = !r.atendeYDMax;
              const status = hasError ? 'erro' : hasWarning ? 'alerta' : 'ok';

              return (
                <TableRow key={i} className={hasError ? 'bg-destructive/5' : hasWarning ? 'bg-amber-500/5' : ''}>
                  <TableCell className="font-mono text-xs">{t.montante}→{t.jusante}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtN(t.dn * 1000, 0)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtN(t.declividade * 100, 3)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtN(MANNING_TABLE[t.material] || 0.013, 3)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtN((t.vazaoM3s || 0.005) * 1000, 1)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtN(r.vazaoPlena * 1000, 1)}</TableCell>
                  <TableCell className={`text-right tabular-nums font-semibold ${!r.atendeYDMax ? 'text-amber-600' : ''}`}>
                    {fmtN(r.relacaoYD * 100, 1)}
                  </TableCell>
                  <TableCell className={`text-right tabular-nums ${!r.atendeVelocMax ? 'text-destructive font-semibold' : ''}`}>
                    {fmtN(r.velocidadeEfetiva, 2)}
                  </TableCell>
                  <TableCell className={`text-right tabular-nums font-semibold ${!r.atendeTensaoMin ? 'text-destructive' : 'text-green-600'}`}>
                    {fmtN(r.tensaoTrativa, 2)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{fmtN(r.velocidadeCritica, 2)}</TableCell>
                  <TableCell>
                    <Badge variant={status === 'ok' ? 'default' : status === 'alerta' ? 'secondary' : 'destructive'}>
                      {status === 'ok' ? '✓' : status === 'alerta' ? '⚠' : '✗'}
                    </Badge>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      {/* Alertas detail */}
      {results.some(r => r.result.alertas.length > 0) && (
        <Card className="p-4 space-y-2">
          <h4 className="font-mono font-semibold text-xs uppercase">Alertas Hidráulicos</h4>
          <div className="space-y-1 max-h-48 overflow-auto">
            {results.filter(r => r.result.alertas.length > 0).map(({ trecho: t, result: r }, i) => (
              <div key={i} className="font-mono text-[11px]">
                <span className="font-semibold">{t.montante}→{t.jusante}:</span>{' '}
                {r.alertas.map((a, j) => (
                  <span key={j} className="text-destructive">{a}{j < r.alertas.length - 1 ? ' | ' : ''}</span>
                ))}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
