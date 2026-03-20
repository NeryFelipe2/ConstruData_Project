/**
 * Painel de Cálculos Hidráulicos QEsg — Evoluído
 * Manning, Tensão Trativa, Velocidade Crítica, Lâmina d'água
 * + Seção Transversal SVG, Perfil Longitudinal, Curva Chave Y/D
 */
import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { calcularHidraulica, MANNING_TABLE, type HydraulicResult } from '@/lib/engines/hydraulicCalcs';
import type { TrechoRede, TrechoCalculado } from '@/lib/engines/engineeringTypes';
import { CheckCircle, AlertTriangle, XCircle, Waves, TrendingDown, CircleDot, BarChart3 } from 'lucide-react';
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip as RTooltip, Legend, Area, AreaChart, ReferenceLine, ComposedChart, Bar, Scatter, ScatterChart,
} from 'recharts';
import { motion } from 'framer-motion';

interface Props {
  trechos: (TrechoRede | TrechoCalculado)[];
}

const fmtN = (n: number, d = 2) => (n ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });

// ═══════════════════════════════════════════════════════════════════
// CROSS SECTION SVG — seção transversal do tubo com lâmina d'água
// ═══════════════════════════════════════════════════════════════════
function CrossSectionSVG({ result, dn }: { result: HydraulicResult; dn: number }) {
  const size = 220;
  const cx = size / 2;
  const cy = size / 2;
  const R = 80; // visual radius
  const YD = Math.min(result.relacaoYD, 1);
  
  // Water level Y from bottom of circle
  const waterY = cy + R - (YD * 2 * R);
  
  // Calculate chord for water surface
  const dy = waterY - cy;
  const halfChord = dy * dy <= R * R ? Math.sqrt(R * R - dy * dy) : 0;

  // Water fill path using arc
  const startX = cx - halfChord;
  const endX = cx + halfChord;
  
  // Build water path: line across water surface, then arc along bottom
  const largeArc = YD > 0.5 ? 1 : 0;
  const waterPath = YD > 0 && YD < 1
    ? `M ${startX} ${waterY} A ${R} ${R} 0 ${largeArc} 0 ${endX} ${waterY} A ${R} ${R} 0 ${1 - largeArc} 0 ${startX} ${waterY} Z`
    : YD >= 1
    ? `M ${cx - R} ${cy} A ${R} ${R} 0 1 0 ${cx + R} ${cy} A ${R} ${R} 0 1 0 ${cx - R} ${cy} Z`
    : '';

  const ydPercent = ((YD * 100) ?? 0).toFixed(1);
  const statusColor = !result.atendeYDMax ? 'hsl(var(--destructive))' : YD > 0.5 ? 'hsl(45, 90%, 50%)' : 'hsl(var(--primary))';

  return (
    <svg width={size} height={size + 40} viewBox={`0 0 ${size} ${size + 40}`} className="mx-auto">
      {/* Background grid */}
      <defs>
        <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M 20 0 L 0 0 0 20" fill="none" stroke="hsl(var(--border))" strokeWidth="0.3" />
        </pattern>
        <clipPath id="pipeClip">
          <circle cx={cx} cy={cy} r={R} />
        </clipPath>
      </defs>
      <rect width={size} height={size} fill="url(#grid)" rx="8" />
      
      {/* Pipe wall */}
      <circle cx={cx} cy={cy} r={R} fill="none" stroke="hsl(var(--foreground))" strokeWidth="3" opacity={0.3} />
      <circle cx={cx} cy={cy} r={R - 1.5} fill="hsl(var(--muted))" opacity={0.3} />

      {/* Water fill */}
      {waterPath && (
        <path d={waterPath} fill={statusColor} opacity={0.35} clipPath="url(#pipeClip)" />
      )}
      
      {/* Water surface line */}
      {YD > 0 && YD < 1 && (
        <line x1={startX} y1={waterY} x2={endX} y2={waterY} stroke={statusColor} strokeWidth="2" strokeDasharray="4 2" />
      )}

      {/* Diameter line */}
      <line x1={cx} y1={cy - R - 8} x2={cx} y2={cy + R + 8} stroke="hsl(var(--muted-foreground))" strokeWidth="0.8" strokeDasharray="3 3" />
      
      {/* Y arrow */}
      {YD > 0.05 && (
        <>
          <line x1={cx + R + 15} y1={cy + R} x2={cx + R + 15} y2={waterY} stroke={statusColor} strokeWidth="2" markerEnd="url(#arrowUp)" />
          <text x={cx + R + 20} y={(cy + R + waterY) / 2 + 4} fontSize="10" fill={statusColor} fontWeight="bold">Y</text>
        </>
      )}
      
      {/* D arrow */}
      <line x1={cx - R - 15} y1={cy - R} x2={cx - R - 15} y2={cy + R} stroke="hsl(var(--muted-foreground))" strokeWidth="1" />
      <text x={cx - R - 25} y={cy + 4} fontSize="10" fill="hsl(var(--muted-foreground))" fontWeight="bold" textAnchor="end">D</text>

      {/* Labels */}
      <text x={cx} y={size + 14} textAnchor="middle" fontSize="13" fontWeight="bold" fill="hsl(var(--foreground))">
        Y/D = {ydPercent}%
      </text>
      <text x={cx} y={size + 30} textAnchor="middle" fontSize="10" fill="hsl(var(--muted-foreground))">
        DN {fmtN(dn * 1000, 0)} mm · V={fmtN(result.velocidadeEfetiva, 2)} m/s · σ={fmtN(result.tensaoTrativa, 2)} Pa
      </text>
    </svg>
  );
}

// ═══════════════════════════════════════════════════════════════════
// Y/D KEY CURVE — Curva Chave (Q/Qf vs Y/D & V/Vf vs Y/D)
// ═══════════════════════════════════════════════════════════════════
function YDKeyCurve({ selectedResult }: { selectedResult: { result: HydraulicResult } | null }) {
  const curveData = useMemo(() => {
    const points = [];
    for (let yd = 0.01; yd <= 1.0; yd += 0.01) {
      const theta = 2 * Math.acos(1 - 2 * yd);
      const aRatio = (theta - Math.sin(theta)) / (2 * Math.PI); // A/Af
      const pRatio = theta / (2 * Math.PI); // P/Pf
      const rhRatio = pRatio > 0 ? aRatio / pRatio : 0; // Rh/Rhf
      const qRatio = aRatio * Math.pow(rhRatio, 2 / 3); // Q/Qf (Manning)
      const vRatio = aRatio > 0 ? qRatio / aRatio : 0; // V/Vf

      points.push({
        yd: Math.round(yd * 100),
        qRatio: Math.round(qRatio * 1000) / 1000,
        vRatio: Math.round(vRatio * 1000) / 1000,
        aRatio: Math.round(aRatio * 1000) / 1000,
      });
    }
    return points;
  }, []);

  const operatingPoint = selectedResult ? {
    yd: Math.round(selectedResult.result.relacaoYD * 100),
    qRatio: selectedResult.result.vazaoPlena > 0
      ? (selectedResult.result.velocidadeEfetiva * selectedResult.result.areaEfetiva) / (selectedResult.result.vazaoPlena)
      : 0,
    vRatio: selectedResult.result.velocidadePlena > 0
      ? selectedResult.result.velocidadeEfetiva / selectedResult.result.velocidadePlena
      : 0,
  } : null;

  return (
    <ResponsiveContainer width="100%" height={350}>
      <ComposedChart data={curveData} margin={{ top: 10, right: 30, left: 0, bottom: 5 }}>
        <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
        <XAxis
          dataKey="yd"
          label={{ value: 'Y/D (%)', position: 'insideBottom', offset: -3, fontSize: 11 }}
          fontSize={10}
        />
        <YAxis
          label={{ value: 'Razão', angle: -90, position: 'insideLeft', fontSize: 11 }}
          fontSize={10}
          domain={[0, 1.1]}
        />
        <RTooltip
          formatter={(value: number, name: string) => [(value ?? 0).toFixed(3), name]}
          labelFormatter={(v) => `Y/D = ${v}%`}
          contentStyle={{ fontSize: 11, background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}
        />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        <Line type="monotone" dataKey="qRatio" name="Q/Qf" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} />
        <Line type="monotone" dataKey="vRatio" name="V/Vf" stroke="hsl(210, 80%, 55%)" strokeWidth={2} dot={false} strokeDasharray="5 3" />
        <Line type="monotone" dataKey="aRatio" name="A/Af" stroke="hsl(var(--muted-foreground))" strokeWidth={1} dot={false} strokeDasharray="2 2" />
        <ReferenceLine y={1} stroke="hsl(var(--destructive))" strokeDasharray="4 4" strokeWidth={1} label={{ value: 'Plena', fontSize: 9, fill: 'hsl(var(--destructive))' }} />
        <ReferenceLine x={75} stroke="hsl(45, 90%, 50%)" strokeDasharray="4 4" strokeWidth={1} label={{ value: 'Y/D máx', fontSize: 9, fill: 'hsl(45, 90%, 50%)' }} />
        {operatingPoint && (
          <ReferenceLine x={operatingPoint.yd} stroke="hsl(var(--primary))" strokeWidth={2} label={{ value: '●', fontSize: 14, fill: 'hsl(var(--primary))' }} />
        )}
      </ComposedChart>
    </ResponsiveContainer>
  );
}

// ═══════════════════════════════════════════════════════════════════
// LONGITUDINAL PROFILE — Perfil longitudinal (terreno + fundo)
// ═══════════════════════════════════════════════════════════════════
function LongitudinalProfile({ trechos }: { trechos: (TrechoRede | TrechoCalculado)[] }) {
  const profileData = useMemo(() => {
    if (trechos.length === 0) return [];
    const points: Array<{ dist: number; label: string; cotaTerreno: number; cotaFundo: number; profundidade: number; dn: number }> = [];
    let distAcc = 0;

    // First point
    const first = trechos[0];
    points.push({
      dist: 0,
      label: first.montante,
      cotaTerreno: first.cotaTerrenoMontante,
      cotaFundo: first.cotaFundoMontante,
      profundidade: first.cotaTerrenoMontante - first.cotaFundoMontante,
      dn: first.dn * 1000,
    });

    for (const t of trechos) {
      distAcc += t.extensao;
      points.push({
        dist: Math.round(distAcc * 10) / 10,
        label: t.jusante,
        cotaTerreno: t.cotaTerrenoJusante,
        cotaFundo: t.cotaFundoJusante,
        profundidade: t.cotaTerrenoJusante - t.cotaFundoJusante,
        dn: t.dn * 1000,
      });
    }
    return points;
  }, [trechos]);

  if (profileData.length === 0) return null;

  const minCota = Math.min(...profileData.map(p => p.cotaFundo)) - 1;
  const maxCota = Math.max(...profileData.map(p => p.cotaTerreno)) + 1;

  return (
    <ResponsiveContainer width="100%" height={350}>
      <AreaChart data={profileData} margin={{ top: 10, right: 30, left: 10, bottom: 30 }}>
        <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
        <XAxis
          dataKey="dist"
          label={{ value: 'Distância (m)', position: 'insideBottom', offset: -15, fontSize: 11 }}
          fontSize={10}
        />
        <YAxis
          domain={[minCota, maxCota]}
          label={{ value: 'Cota (m)', angle: -90, position: 'insideLeft', fontSize: 11 }}
          fontSize={10}
        />
        <RTooltip
          formatter={(value: number, name: string) => [fmtN(value, 2) + ' m', name]}
          labelFormatter={(v) => `Dist: ${v} m`}
          contentStyle={{ fontSize: 11, background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}
        />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        <Area
          type="monotone"
          dataKey="cotaTerreno"
          name="Terreno"
          stroke="hsl(25, 60%, 45%)"
          fill="hsl(25, 60%, 45%)"
          fillOpacity={0.15}
          strokeWidth={2}
        />
        <Area
          type="monotone"
          dataKey="cotaFundo"
          name="Fundo do Tubo"
          stroke="hsl(var(--primary))"
          fill="hsl(var(--primary))"
          fillOpacity={0.1}
          strokeWidth={2}
          strokeDasharray="5 3"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

// ═══════════════════════════════════════════════════════════════════
// MAIN HYDRAULIC VIEW
// ═══════════════════════════════════════════════════════════════════
export function HydraulicView({ trechos }: Props) {
  const [selectedTrecho, setSelectedTrecho] = useState<number>(0);
  const [subTab, setSubTab] = useState('tabela');

  const results = useMemo(() => {
    return trechos.map(t => {
      const n = MANNING_TABLE[t.material] || 0.013;
      const result = calcularHidraulica({
        diametro: t.dn,
        declividade: t.declividade,
        manning: n,
        vazao: t.vazaoM3s || 0.005,
      });
      return { trecho: t, result };
    });
  }, [trechos]);

  const totalOk = results.filter(r => r.result.alertas.length === 0).length;
  const totalAlertas = results.filter(r => r.result.alertas.length > 0 && r.result.atendeTensaoMin).length;
  const totalErros = results.filter(r => !r.result.atendeTensaoMin).length;

  const currentResult = results[selectedTrecho] || results[0];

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

      {/* Sub-tabs for charts */}
      <Tabs value={subTab} onValueChange={setSubTab}>
        <TabsList>
          <TabsTrigger value="tabela" className="gap-1.5 text-xs">
            <BarChart3 className="w-3.5 h-3.5" /> Tabela
          </TabsTrigger>
          <TabsTrigger value="secao" className="gap-1.5 text-xs">
            <CircleDot className="w-3.5 h-3.5" /> Seção Transversal
          </TabsTrigger>
          <TabsTrigger value="perfil" className="gap-1.5 text-xs">
            <TrendingDown className="w-3.5 h-3.5" /> Perfil Longitudinal
          </TabsTrigger>
          <TabsTrigger value="curva" className="gap-1.5 text-xs">
            <Waves className="w-3.5 h-3.5" /> Curva Chave Y/D
          </TabsTrigger>
        </TabsList>

        {/* ═══ TABELA ═══ */}
        <TabsContent value="tabela">
          <Card className="overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8"></TableHead>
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
                  const isSelected = selectedTrecho === i;

                  return (
                    <TableRow
                      key={i}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-primary/10 border-l-2 border-l-primary' :
                        hasError ? 'bg-destructive/5' : hasWarning ? 'bg-amber-500/5' : 'hover:bg-muted/50'
                      }`}
                      onClick={() => setSelectedTrecho(i)}
                    >
                      <TableCell className="px-2">
                        {isSelected && <div className="w-2 h-2 rounded-full bg-primary" />}
                      </TableCell>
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
        </TabsContent>

        {/* ═══ SEÇÃO TRANSVERSAL ═══ */}
        <TabsContent value="secao">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Trecho selector + SVG */}
            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm">Seção Transversal</CardTitle>
                  <Select value={String(selectedTrecho)} onValueChange={v => setSelectedTrecho(+v)}>
                    <SelectTrigger className="w-[200px] h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {results.map((r, i) => (
                        <SelectItem key={i} value={String(i)} className="text-xs">
                          {r.trecho.montante}→{r.trecho.jusante}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </CardHeader>
              <CardContent className="flex justify-center pb-4">
                {currentResult && (
                  <motion.div key={selectedTrecho} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.3 }}>
                    <CrossSectionSVG result={currentResult.result} dn={currentResult.trecho.dn} />
                  </motion.div>
                )}
              </CardContent>
            </Card>

            {/* Detail card */}
            {currentResult && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">
                    Detalhes Hidráulicos — {currentResult.trecho.montante}→{currentResult.trecho.jusante}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <DetailRow label="DN" value={`${fmtN(currentResult.trecho.dn * 1000, 0)} mm`} />
                    <DetailRow label="Material" value={currentResult.trecho.material} />
                    <DetailRow label="Declividade" value={`${fmtN(currentResult.trecho.declividade * 100, 3)} %`} />
                    <DetailRow label="Manning (n)" value={fmtN(MANNING_TABLE[currentResult.trecho.material] || 0.013, 4)} />
                    <div className="col-span-2"><hr className="border-border" /></div>
                    <DetailRow label="Q projeto" value={`${fmtN((currentResult.trecho.vazaoM3s || 0.005) * 1000, 2)} L/s`} />
                    <DetailRow label="Q plena" value={`${fmtN(currentResult.result.vazaoPlena * 1000, 2)} L/s`} />
                    <DetailRow label="Y/D" value={`${fmtN(currentResult.result.relacaoYD * 100, 1)} %`} highlight={!currentResult.result.atendeYDMax} />
                    <DetailRow label="Lâmina (Y)" value={`${fmtN(currentResult.result.laminaAgua * 1000, 1)} mm`} />
                    <DetailRow label="Velocidade" value={`${fmtN(currentResult.result.velocidadeEfetiva, 3)} m/s`} highlight={!currentResult.result.atendeVelocMax} />
                    <DetailRow label="Vel. Crítica" value={`${fmtN(currentResult.result.velocidadeCritica, 3)} m/s`} />
                    <DetailRow label="Tensão Trativa" value={`${fmtN(currentResult.result.tensaoTrativa, 2)} Pa`} highlight={!currentResult.result.atendeTensaoMin} />
                    <DetailRow label="Rh efetivo" value={`${fmtN(currentResult.result.raioHidEfetivo * 1000, 1)} mm`} />
                    <DetailRow label="Área efetiva" value={`${fmtN(currentResult.result.areaEfetiva * 10000, 2)} cm²`} />
                    <DetailRow label="Perím. molhado" value={`${fmtN(currentResult.result.perimetroEfetivo * 100, 2)} cm`} />
                  </div>
                  {currentResult.result.alertas.length > 0 && (
                    <div className="mt-3 p-2 rounded bg-destructive/5 border border-destructive/20 space-y-1">
                      {currentResult.result.alertas.map((a, i) => (
                        <div key={i} className="text-[10px] text-destructive flex items-start gap-1">
                          <XCircle className="w-3 h-3 mt-0.5 shrink-0" /> {a}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        {/* ═══ PERFIL LONGITUDINAL ═══ */}
        <TabsContent value="perfil">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <TrendingDown className="w-4 h-4" /> Perfil Longitudinal — Terreno vs Fundo do Tubo
              </CardTitle>
            </CardHeader>
            <CardContent>
              <LongitudinalProfile trechos={trechos} />
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══ CURVA CHAVE Y/D ═══ */}
        <TabsContent value="curva">
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Waves className="w-4 h-4" /> Curva Chave — Relações Hidráulicas (Seção Circular)
                </CardTitle>
                {currentResult && (
                  <Badge variant="outline" className="text-[10px]">
                    Ponto operacional: {currentResult.trecho.montante}→{currentResult.trecho.jusante} (Y/D={fmtN(currentResult.result.relacaoYD * 100, 1)}%)
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <YDKeyCurve selectedResult={currentResult} />
              <div className="mt-3 grid grid-cols-3 gap-3 text-[10px] text-muted-foreground">
                <div className="flex items-center gap-1.5">
                  <div className="w-4 h-0.5 bg-primary" /> Q/Qf — Vazão relativa
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-4 h-0.5 bg-[hsl(210,80%,55%)]" style={{ borderBottom: '2px dashed' }} /> V/Vf — Velocidade relativa
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-4 h-0.5 bg-muted-foreground opacity-50" /> A/Af — Área relativa
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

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

function DetailRow({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex justify-between items-center py-1 px-2 rounded bg-muted/20">
      <span className="text-muted-foreground">{label}</span>
      <span className={`font-mono font-semibold ${highlight ? 'text-destructive' : ''}`}>{value}</span>
    </div>
  );
}
