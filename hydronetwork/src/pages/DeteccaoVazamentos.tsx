import { useState } from 'react';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Search, Droplets, AlertTriangle, ChevronRight, Play, BarChart3, DollarSign } from 'lucide-react';
import {
  simularVazamento,
  calcularBalancoHidrico,
  DEFAULT_LEAK_SCENARIOS,
  type LeakScenario,
  type LeakResult,
  type WaterBalanceResult,
} from '@/lib/engines/leakDetection';
import { toast } from 'sonner';

export default function DeteccaoVazamentos() {
  const [scenarios, setScenarios] = useState<LeakScenario[]>([...DEFAULT_LEAK_SCENARIOS]);
  const [leakResults, setLeakResults] = useState<LeakResult[]>([]);
  const [balanceInputs, setBalanceInputs] = useState({
    volumeEntrada: 50000, volumeMedido: 32000, comprimentoRede: 25,
    ligacoes: 3500, pressaoMedia: 28, horasFornecimento: 720,
  });
  const [balance, setBalance] = useState<WaterBalanceResult | null>(null);

  const runLeakSim = () => {
    const results = scenarios.map(s => simularVazamento(s, 25));
    setLeakResults(results);
    const total = results.reduce((s, r) => s + r.annualCost, 0);
    toast.success(`${results.length} cenários simulados`, {
      description: `Custo anual estimado: R$ ${(total ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
    });
  };

  const runBalance = () => {
    const res = calcularBalancoHidrico(
      balanceInputs.volumeEntrada,
      balanceInputs.volumeMedido,
      balanceInputs.comprimentoRede,
      balanceInputs.ligacoes,
      balanceInputs.pressaoMedia,
      balanceInputs.horasFornecimento,
    );
    setBalance(res);
    toast.success(`Balanço hídrico calculado — Perdas: ${res.indicePerdas}%`, {
      description: `ILI: ${res.ili} · Perda real: ${res.perdaReal} m³/mês`,
    });
  };

  const severityColors: Record<string, string> = {
    insignificante: 'bg-muted text-muted-foreground',
    baixa: 'bg-green-500/15 text-green-700',
    media: 'bg-yellow-500/15 text-yellow-700',
    alta: 'bg-orange-500/15 text-orange-700',
    critica: 'bg-destructive/15 text-destructive',
  };

  return (
    <SidebarLayout>
      <div className="p-6 space-y-6 max-w-7xl mx-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-mono font-bold tracking-tight text-foreground flex items-center gap-2">
              <Search className="w-6 h-6 text-primary" />
              LeakDB — Detecção de Vazamentos
            </h1>
            <p className="text-sm text-muted-foreground mt-1 font-mono">
              Modelagem dependente de pressão · Balanço hídrico IWA · Detecção de anomalias
            </p>
          </div>
        </div>

        <Tabs defaultValue="leaks" className="space-y-4">
          <TabsList className="font-mono text-xs">
            <TabsTrigger value="leaks" className="gap-1"><Droplets className="w-3 h-3" />Vazamentos</TabsTrigger>
            <TabsTrigger value="balance" className="gap-1"><BarChart3 className="w-3 h-3" />Balanço Hídrico</TabsTrigger>
          </TabsList>

          <TabsContent value="leaks" className="space-y-4">
            <div className="flex justify-end">
              <Button size="sm" onClick={runLeakSim} className="font-mono text-xs gap-1">
                <Play className="w-3 h-3" /> Simular Vazamentos
              </Button>
            </div>

            {/* Scenarios table */}
            <div className="overflow-auto rounded border border-border">
              <table className="w-full text-xs font-mono">
                <thead className="bg-muted/50">
                  <tr>
                    {['ID', 'Nó', 'Tipo', 'Área (mm²)', 'Cd', 'Vazão (L/s)', 'Volume/ano (m³)', 'Custo/ano (R$)', 'Severidade'].map(h => (
                      <th key={h} className="px-3 py-2 text-left font-medium text-muted-foreground uppercase tracking-wider text-[10px]">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {scenarios.map((s, idx) => {
                    const res = leakResults[idx];
                    return (
                      <tr key={s.id} className="border-t border-border hover:bg-muted/30">
                        <td className="px-3 py-1.5 font-bold text-primary">{s.id}</td>
                        <td className="px-3 py-1.5">{s.nodeId}</td>
                        <td className="px-3 py-1.5">{s.type}</td>
                        <td className="px-3 py-1.5">
                          <Input type="number" className="h-7 w-20 text-xs" value={s.area_mm2}
                            onChange={e => setScenarios(prev => prev.map((ss, i) => i === idx ? { ...ss, area_mm2: parseFloat(e.target.value) || 0 } : ss))} />
                        </td>
                        <td className="px-3 py-1.5">{s.coefficient}</td>
                        <td className="px-3 py-1.5 font-bold">{res?.leakFlow ?? '—'}</td>
                        <td className="px-3 py-1.5">{(res?.annualVolume ?? 0).toLocaleString('pt-BR') ?? '—'}</td>
                        <td className="px-3 py-1.5 font-bold">{res ? `R$ ${(res.annualCost ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : '—'}</td>
                        <td className="px-3 py-1.5">
                          {res && <Badge className={`text-[10px] ${severityColors[res.severity]}`}>{res.severity}</Badge>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {leakResults.length > 0 && (
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: 'Vazão Total', value: `${(leakResults.reduce((s, r) => s + (r.leakFlow ?? 0), 0) ?? 0).toFixed(3)} L/s` },
                  { label: 'Volume Anual', value: `${(leakResults.reduce((s, r) => s + (r.annualVolume ?? 0), 0) ?? 0).toLocaleString('pt-BR')} m³` },
                  { label: 'Custo Anual', value: `R$ ${(leakResults.reduce((s, r) => s + (r.annualCost ?? 0), 0) ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` },
                ].map(item => (
                  <Card key={item.label}>
                    <CardContent className="pt-3 pb-3 text-center">
                      <div className="font-mono text-base font-bold text-foreground">{item.value}</div>
                      <div className="text-[10px] font-mono text-muted-foreground uppercase">{item.label}</div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="balance" className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="pb-3"><CardTitle className="font-mono text-sm">Parâmetros do Sistema</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  {[
                    { key: 'volumeEntrada', label: 'Volume Entrada (m³/mês)', val: balanceInputs.volumeEntrada },
                    { key: 'volumeMedido', label: 'Volume Medido (m³/mês)', val: balanceInputs.volumeMedido },
                    { key: 'comprimentoRede', label: 'Extensão da Rede (km)', val: balanceInputs.comprimentoRede },
                    { key: 'ligacoes', label: 'Nº de Ligações', val: balanceInputs.ligacoes },
                    { key: 'pressaoMedia', label: 'Pressão Média (m.c.a.)', val: balanceInputs.pressaoMedia },
                  ].map(item => (
                    <div key={item.key} className="space-y-1">
                      <Label className="font-mono text-xs text-muted-foreground">{item.label}</Label>
                      <Input type="number" className="font-mono text-sm h-9" value={item.val}
                        onChange={e => setBalanceInputs(prev => ({ ...prev, [item.key]: parseFloat(e.target.value) || 0 }))} />
                    </div>
                  ))}
                  <Button onClick={runBalance} className="w-full font-mono text-xs">Calcular Balanço Hídrico</Button>
                </CardContent>
              </Card>

              {balance ? (
                <Card>
                  <CardHeader className="pb-3"><CardTitle className="font-mono text-sm">Resultado — Balanço IWA</CardTitle></CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { label: 'Índice de Perdas', value: `${balance.indicePerdas}%`, warn: balance.indicePerdas > 25 },
                        { label: 'ILI', value: (balance.ili ?? 0).toFixed(2), warn: balance.ili > 4 },
                        { label: 'Perda Real', value: `${(balance.perdaReal ?? 0).toLocaleString('pt-BR')} m³/mês` },
                        { label: 'Perda Aparente', value: `${(balance.perdaAparente ?? 0).toLocaleString('pt-BR')} m³/mês` },
                      ].map(item => (
                        <div key={item.label} className={`rounded p-2.5 ${item.warn ? 'bg-destructive/10 border border-destructive/20' : 'bg-muted/40'}`}>
                          <div className={`font-mono text-base font-bold ${item.warn ? 'text-destructive' : ''}`}>{item.value}</div>
                          <div className="font-mono text-[10px] text-muted-foreground uppercase">{item.label}</div>
                        </div>
                      ))}
                    </div>
                    <Separator />
                    {balance.recommendations.map((r, i) => (
                      <div key={i} className="flex items-start gap-2 text-xs font-mono text-muted-foreground">
                        <ChevronRight className="w-3 h-3 shrink-0 mt-0.5 text-primary" />{r}
                      </div>
                    ))}
                  </CardContent>
                </Card>
              ) : (
                <Card className="border-dashed">
                  <CardContent className="flex flex-col items-center justify-center h-full min-h-[300px] text-muted-foreground">
                    <DollarSign className="w-8 h-8 mb-2 opacity-30" />
                    <p className="font-mono text-xs text-center">Preencha os parâmetros e clique em<br />Calcular Balanço Hídrico</p>
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </SidebarLayout>
  );
}
