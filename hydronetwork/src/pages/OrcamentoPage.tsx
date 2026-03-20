import { useMemo, useState } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Legend } from "recharts";
import { DollarSign, TrendingUp } from "lucide-react";
import { getTrechos } from "@/lib/store";
import { loadDemoProject } from "@/store/useProjectStore";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { calcCustoTrecho, calcCurvaABC, DEFAULT_SINAPI } from "@/lib/costEngine";

export default function OrcamentoPage() {
  const trechos = getTrechos();

  const custos = useMemo(() => trechos.map(t => ({
    trecho: `${t.montante}\u2192${t.jusante}`,
    rua: t.nomeRua,
    ext: t.extensao,
    ...calcCustoTrecho(t),
  })), [trechos]);

  const curvaABC = useMemo(() => calcCurvaABC(trechos), [trechos]);

  const totalSemBDI = custos.reduce((s, c) => s + c.custoTotal, 0);
  const totalComBDI = custos.reduce((s, c) => s + c.custoComBDI, 0);

  const fmt = (v: number) => (v ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <AppSidebar />
        <main className="flex-1 p-6 overflow-auto">
          <div className="max-w-7xl mx-auto space-y-6">
            <div>
              <h1 className="text-2xl font-bold font-mono">Orcamento SINAPI</h1>
              <p className="text-sm text-muted-foreground font-mono">
                Precos SINAPI Santos/SP | BDI {DEFAULT_SINAPI.bdi_pct}% (Acordao TCU 2622/2013)
              </p>
            </div>

            {trechos.length === 0 ? (
              <Card>
                <CardContent className="pt-6 text-center space-y-3">
                  <p className="text-muted-foreground font-mono text-sm">Importe dados primeiro.</p>
                  <Button variant="outline" onClick={() => { loadDemoProject(); toast.success('Dados demo carregados (5 trechos SABESP Santos)'); }} className="font-mono text-xs">
                    Carregar Demo SABESP
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <>
                <div className="grid grid-cols-4 gap-3">
                  {[
                    { label: 'Total s/ BDI', val: fmt(totalSemBDI) },
                    { label: `Total c/ BDI ${DEFAULT_SINAPI.bdi_pct}%`, val: fmt(totalComBDI) },
                    { label: 'Custo/m', val: fmt(totalComBDI / trechos.reduce((s, t) => s + t.extensao, 0)) },
                    { label: 'Trechos', val: String(trechos.length) },
                  ].map(k => (
                    <Card key={k.label}>
                      <CardContent className="pt-4 text-center">
                        <p className="font-mono text-[10px] text-muted-foreground">{k.label}</p>
                        <p className="font-mono text-lg font-bold">{k.val}</p>
                      </CardContent>
                    </Card>
                  ))}
                </div>

                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-mono">Custos por Trecho</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="overflow-auto max-h-[400px]">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            {['Trecho', 'Rua', 'Ext', 'Tubo', 'Escav.', 'Reat.', 'PV', 'Pavim.', 'Total', 'c/ BDI'].map(h => (
                              <TableHead key={h} className="font-mono text-[10px] px-2">{h}</TableHead>
                            ))}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {custos.map((c, i) => (
                            <TableRow key={i}>
                              <TableCell className="font-mono text-[10px] px-2">{c.trecho}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2 truncate max-w-[100px]">{c.rua}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">{(c.ext ?? 0).toFixed(1)}m</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">{fmt(c.custoTubo)}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">{fmt(c.custoEscav)}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">{fmt(c.custoReat)}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">{fmt(c.custoPV)}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">{fmt(c.custoPavim)}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2 font-bold">{fmt(c.custoTotal)}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2 font-bold text-blue-600">{fmt(c.custoComBDI)}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-mono flex items-center gap-2">
                      <TrendingUp className="h-4 w-4" /> Curva ABC
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ResponsiveContainer width="100%" height={300}>
                      <AreaChart data={curvaABC.map((c, i) => ({ idx: i + 1, pct: c.pctAcum, custo: c.custoTotal }))}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                        <XAxis dataKey="idx" tick={{ fontSize: 9, fontFamily: 'monospace' }} />
                        <YAxis tick={{ fontSize: 10, fontFamily: 'monospace' }} domain={[0, 100]} />
                        <Tooltip contentStyle={{ fontFamily: 'monospace', fontSize: 11 }} />
                        <Area type="monotone" dataKey="pct" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.2} strokeWidth={2} name="% Acumulado" />
                      </AreaChart>
                    </ResponsiveContainer>
                    <div className="flex gap-4 mt-2 justify-center">
                      <Badge className="bg-red-100 text-red-800">A (80%): {curvaABC.filter(c => c.classe === 'A').length} itens</Badge>
                      <Badge className="bg-yellow-100 text-yellow-800">B (95%): {curvaABC.filter(c => c.classe === 'B').length} itens</Badge>
                      <Badge className="bg-green-100 text-green-800">C (100%): {curvaABC.filter(c => c.classe === 'C').length} itens</Badge>
                    </div>
                  </CardContent>
                </Card>
              </>
            )}
          </div>
        </main>
      </div>
    </SidebarProvider>
  );
}
