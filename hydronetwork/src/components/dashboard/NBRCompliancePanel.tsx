/**
 * QEsg — NBR Compliance Dashboard + DN Optimization
 * Visual compliance check panel and automatic diameter suggestion
 */
import { useMemo, useState, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip as RTooltip, PieChart, Pie, Cell, RadarChart, Radar,
  PolarGrid, PolarAngleAxis, PolarRadiusAxis, Legend,
} from 'recharts';
import {
  CheckCircle2, AlertTriangle, XCircle, Wrench, Zap, TrendingDown,
  Waves, Ruler, ArrowDownToLine, Target, Shield, Download,
  ChevronRight, Lightbulb, DollarSign, RefreshCw,
} from 'lucide-react';
import { calcularHidraulica, MANNING_TABLE, type HydraulicResult } from '@/lib/engines/hydraulicCalcs';
import type { TrechoRede, TrechoCalculado } from '@/lib/engines/engineeringTypes';

const fmt = (n: number, d = 2) => (n ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });

interface Props {
  trechos: (TrechoRede | TrechoCalculado)[];
}

interface NBRCheck {
  id: string;
  label: string;
  norma: string;
  icon: React.ElementType;
  check: (t: TrechoRede, hr: HydraulicResult) => boolean;
  getMessage: (t: TrechoRede, hr: HydraulicResult) => string;
}

const NBR_CHECKS: NBRCheck[] = [
  {
    id: 'dn_min', label: 'DN Mínimo', norma: 'NBR 9649 §5.1.3',
    icon: Ruler,
    check: (t) => (t.dn > 2 ? t.dn : t.dn * 1000) >= 100,
    getMessage: (t) => `DN ${((t.dn > 2 ? t.dn : t.dn * 1000) ?? 0).toFixed(0)}mm ${(t.dn > 2 ? t.dn : t.dn * 1000) >= 100 ? '≥' : '<'} 100mm`,
  },
  {
    id: 'tensao', label: 'Tensão Trativa', norma: 'NBR 9649 §5.1.4',
    icon: Waves,
    check: (_, hr) => hr.atendeTensaoMin,
    getMessage: (_, hr) => `σ = ${fmt(hr.tensaoTrativa)} Pa ${hr.atendeTensaoMin ? '≥' : '<'} 1.0 Pa`,
  },
  {
    id: 'yd', label: 'Relação Y/D', norma: 'NBR 9649 §5.1.5',
    icon: ArrowDownToLine,
    check: (_, hr) => hr.atendeYDMax,
    getMessage: (_, hr) => `Y/D = ${((hr.relacaoYD * 100) ?? 0).toFixed(1)}% ${hr.atendeYDMax ? '≤' : '>'} 75%`,
  },
  {
    id: 'veloc', label: 'Velocidade', norma: 'NBR 9649 §5.1.6',
    icon: TrendingDown,
    check: (_, hr) => hr.atendeVelocMax,
    getMessage: (_, hr) => `V = ${fmt(hr.velocidadeEfetiva)} m/s ${hr.atendeVelocMax ? '≤' : '>'} Vc = ${fmt(hr.velocidadeCritica)} m/s`,
  },
  {
    id: 'recobrimento', label: 'Recobrimento Mínimo', norma: 'NBR 9649 §5.2.1',
    icon: Shield,
    check: (t) => t.profundidade >= 0.90,
    getMessage: (t) => `Prof = ${fmt(t.profundidade)}m ${t.profundidade >= 0.90 ? '≥' : '<'} 0.90m`,
  },
];

const DNS_COMERCIAIS = [100, 150, 200, 250, 300, 350, 400, 500, 600, 800, 1000];

interface DNOptimization {
  trechoId: string;
  montante: string;
  jusante: string;
  dnAtual: number;
  dnOtimo: number;
  vazao: number;
  economiaPercent: number;
  atende: boolean;
}

export function NBRCompliancePanel({ trechos }: Props) {
  const [showOptimization, setShowOptimization] = useState(false);

  // Run all hydraulic checks
  const results = useMemo(() => {
    return trechos.map(t => {
      const dn = t.dn > 2 ? t.dn / 1000 : t.dn;
      const manning = MANNING_TABLE[t.material] || 0.013;
      const hr = calcularHidraulica({
        diametro: dn,
        declividade: t.declividade,
        manning,
        vazao: t.vazaoM3s || 0.005,
      });
      return { trecho: t, hr };
    });
  }, [trechos]);

  // NBR compliance summary
  const compliance = useMemo(() => {
    return NBR_CHECKS.map(check => {
      const passing = results.filter(r => check.check(r.trecho, r.hr)).length;
      const total = results.length;
      return {
        ...check,
        passing,
        total,
        percent: total > 0 ? (passing / total) * 100 : 0,
      };
    });
  }, [results]);

  const overallCompliance = useMemo(() => {
    const totalChecks = compliance.length * results.length;
    const passingChecks = compliance.reduce((s, c) => s + c.passing, 0);
    return totalChecks > 0 ? (passingChecks / totalChecks) * 100 : 0;
  }, [compliance, results]);

  // Non-compliant segments
  const nonCompliant = useMemo(() => {
    return results.filter(r =>
      NBR_CHECKS.some(c => !c.check(r.trecho, r.hr))
    ).map(r => ({
      trecho: r.trecho,
      hr: r.hr,
      issues: NBR_CHECKS.filter(c => !c.check(r.trecho, r.hr)),
    }));
  }, [results]);

  // DN Optimization
  const optimizations = useMemo<DNOptimization[]>(() => {
    return results.map(r => {
      const t = r.trecho;
      const dnAtualMm = t.dn > 2 ? t.dn : t.dn * 1000;
      const manning = MANNING_TABLE[t.material] || 0.013;

      // Find minimum DN that passes all checks
      let dnOtimo = dnAtualMm;
      for (const dn of DNS_COMERCIAIS) {
        if (dn < 100) continue;
        const hr = calcularHidraulica({
          diametro: dn / 1000,
          declividade: t.declividade,
          manning,
          vazao: t.vazaoM3s || 0.005,
        });
        if (hr.atendeTensaoMin && hr.atendeYDMax && hr.atendeVelocMax) {
          dnOtimo = dn;
          break;
        }
      }

      const economia = dnAtualMm > 0 ? ((dnAtualMm - dnOtimo) / dnAtualMm) * 100 : 0;

      return {
        trechoId: `${t.montante}-${t.jusante}`,
        montante: t.montante,
        jusante: t.jusante,
        dnAtual: dnAtualMm,
        dnOtimo,
        vazao: (t.vazaoM3s || 0.005) * 1000,
        economiaPercent: Math.max(0, economia),
        atende: NBR_CHECKS.every(c => c.check(t, r.hr)),
      };
    });
  }, [results]);

  const totalSavings = optimizations.filter(o => o.dnOtimo < o.dnAtual).length;

  // Radar chart data
  const radarData = compliance.map(c => ({
    subject: c.label,
    value: c.percent,
    fullMark: 100,
  }));

  // Status distribution for pie chart
  const statusDist = useMemo(() => {
    let ok = 0, alerta = 0, erro = 0;
    results.forEach(r => {
      const issues = NBR_CHECKS.filter(c => !c.check(r.trecho, r.hr));
      if (issues.length === 0) ok++;
      else if (issues.length <= 2) alerta++;
      else erro++;
    });
    return [
      { name: 'Conforme', value: ok, color: 'hsl(142, 71%, 45%)' },
      { name: 'Alerta', value: alerta, color: 'hsl(45, 93%, 47%)' },
      { name: 'Não Conforme', value: erro, color: 'hsl(0, 84%, 60%)' },
    ].filter(d => d.value > 0);
  }, [results]);

  if (trechos.length === 0) {
    return (
      <Card className="p-8 text-center text-muted-foreground">
        <Shield className="w-10 h-10 mx-auto mb-2 opacity-30" />
        <p className="text-sm">Carregue dados para verificar conformidade NBR</p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Overall score */}
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <Card className={`p-4 border-l-4 ${overallCompliance >= 80 ? 'border-l-green-500' : overallCompliance >= 50 ? 'border-l-amber-500' : 'border-l-destructive'}`}>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-3">
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${overallCompliance >= 80 ? 'bg-green-500/10' : overallCompliance >= 50 ? 'bg-amber-500/10' : 'bg-destructive/10'}`}>
                {overallCompliance >= 80 ? <CheckCircle2 className="w-6 h-6 text-green-600" /> : overallCompliance >= 50 ? <AlertTriangle className="w-6 h-6 text-amber-600" /> : <XCircle className="w-6 h-6 text-destructive" />}
              </div>
              <div>
                <div className="text-2xl font-bold tabular-nums">{fmt(overallCompliance, 1)}%</div>
                <div className="text-xs text-muted-foreground">Conformidade Geral — NBR 9649</div>
              </div>
            </div>
            <div className="text-right text-xs">
              <div><strong>{results.length}</strong> trechos analisados</div>
              <div className="text-muted-foreground">{nonCompliant.length} com não conformidades</div>
            </div>
          </div>
          <Progress value={overallCompliance} className="h-2" />
        </Card>
      </motion.div>

      {/* Check cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {compliance.map(c => (
          <Card key={c.id} className={`p-3 ${c.percent >= 100 ? 'border-green-500/30' : c.percent >= 50 ? 'border-amber-500/30' : 'border-destructive/30'}`}>
            <div className="flex items-center gap-2 mb-2">
              <c.icon className={`w-4 h-4 ${c.percent >= 100 ? 'text-green-600' : c.percent >= 50 ? 'text-amber-600' : 'text-destructive'}`} />
              <span className="text-[10px] font-semibold">{c.label}</span>
            </div>
            <div className="text-lg font-bold tabular-nums">{c.passing}/{c.total}</div>
            <Progress value={c.percent} className="h-1.5 mt-1" />
            <div className="text-[9px] text-muted-foreground mt-1">{c.norma}</div>
          </Card>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">Radar de Conformidade</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={250}>
              <RadarChart data={radarData}>
                <PolarGrid stroke="hsl(var(--border))" />
                <PolarAngleAxis dataKey="subject" tick={{ fontSize: 9 }} />
                <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 8 }} />
                <Radar name="Conformidade" dataKey="value" stroke="hsl(var(--primary))" fill="hsl(var(--primary))" fillOpacity={0.3} />
              </RadarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">Status dos Trechos</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={250}>
              <PieChart>
                <Pie data={statusDist} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={4}>
                  {statusDist.map((d, i) => <Cell key={i} fill={d.color} />)}
                </Pie>
                <RTooltip contentStyle={{ fontSize: 11, background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* DN Optimization */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm flex items-center gap-1.5">
                <Lightbulb className="w-4 h-4 text-amber-500" /> Otimização de DN
              </CardTitle>
              <CardDescription className="text-[10px]">
                Sugere o menor DN comercial que atende todas as verificações NBR 9649
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" className="text-xs gap-1.5" onClick={() => setShowOptimization(!showOptimization)}>
              {showOptimization ? 'Ocultar' : 'Mostrar'} Detalhes
            </Button>
          </div>
          {totalSavings > 0 && (
            <Badge variant="secondary" className="text-[10px] mt-1 gap-1">
              <TrendingDown className="w-3 h-3" /> {totalSavings} trecho(s) podem ter DN reduzido
            </Badge>
          )}
        </CardHeader>
        {showOptimization && (
          <CardContent>
            <div className="overflow-auto max-h-80">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-[10px]">Trecho</TableHead>
                    <TableHead className="text-[10px] text-right">Q (L/s)</TableHead>
                    <TableHead className="text-[10px] text-right">DN Atual</TableHead>
                    <TableHead className="text-[10px] text-right">DN Ótimo</TableHead>
                    <TableHead className="text-[10px]">Status</TableHead>
                    <TableHead className="text-[10px]">Sugestão</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {optimizations.map(o => (
                    <TableRow key={o.trechoId} className={o.dnOtimo < o.dnAtual ? 'bg-green-500/5' : o.dnOtimo > o.dnAtual ? 'bg-amber-500/5' : ''}>
                      <TableCell className="font-mono text-xs">{o.montante}→{o.jusante}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs">{fmt(o.vazao, 1)}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs">{o.dnAtual}mm</TableCell>
                      <TableCell className="text-right tabular-nums text-xs font-bold">{o.dnOtimo}mm</TableCell>
                      <TableCell>
                        {o.atende
                          ? <Badge variant="default" className="text-[9px] gap-0.5"><CheckCircle2 className="w-2.5 h-2.5" /> OK</Badge>
                          : <Badge variant="destructive" className="text-[9px] gap-0.5"><XCircle className="w-2.5 h-2.5" /> NC</Badge>
                        }
                      </TableCell>
                      <TableCell className="text-[10px]">
                        {o.dnOtimo < o.dnAtual
                          ? <span className="text-green-600 font-medium">↓ Reduzir para {o.dnOtimo}mm</span>
                          : o.dnOtimo > o.dnAtual
                          ? <span className="text-amber-600 font-medium">↑ Aumentar para {o.dnOtimo}mm</span>
                          : <span className="text-muted-foreground">— Mantém</span>
                        }
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        )}
      </Card>

      {/* Non-compliant details */}
      {nonCompliant.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-500" /> Trechos Não Conformes ({nonCompliant.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 max-h-60 overflow-auto">
              {nonCompliant.map((nc, i) => (
                <div key={i} className="p-2 rounded border border-border/50 hover:bg-muted/30 transition-colors">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono text-xs font-bold">{nc.trecho.montante}→{nc.trecho.jusante}</span>
                    <Badge variant="destructive" className="text-[9px]">{nc.issues.length} falha(s)</Badge>
                  </div>
                  <div className="space-y-0.5">
                    {nc.issues.map(issue => (
                      <div key={issue.id} className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                        <XCircle className="w-3 h-3 text-destructive" />
                        <span><strong>{issue.label}:</strong> {issue.getMessage(nc.trecho, nc.hr)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
