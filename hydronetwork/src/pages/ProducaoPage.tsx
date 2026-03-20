import { useMemo } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, LineChart, Line } from "recharts";
import { Activity, Target } from "lucide-react";
import { getTrechos } from "@/lib/store";
import { loadDemoProject } from "@/store/useProjectStore";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { calcCronograma, calcLPS } from "@/lib/scheduleEngine";

export default function ProducaoPage() {
  const trechos = getTrechos();
  const gantt = useMemo(() => calcCronograma(trechos), [trechos]);
  const lps = useMemo(() => calcLPS(trechos, gantt), [trechos, gantt]);

  const totalPlan = trechos.reduce((s, t) => s + t.extensao, 0);
  const totalExec = trechos.reduce((s, t) => s + (t.metrosExec || 0), 0);
  const ppcGeral = totalPlan > 0 ? ((totalExec / totalPlan * 100) ?? 0).toFixed(1) : '0';

  const concluidos = trechos.filter(t => t.status === 'concluido').length;
  const emAndamento = trechos.filter(t => t.status === 'em_andamento').length;

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <AppSidebar />
        <main className="flex-1 p-6 overflow-auto">
          <div className="max-w-7xl mx-auto space-y-6">
            <div>
              <h1 className="text-2xl font-bold font-mono">Producao — Last Planner System</h1>
              <p className="text-sm text-muted-foreground font-mono">
                Planejado x Executado | PPC Semanal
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
                <div className="grid grid-cols-5 gap-3">
                  {[
                    { label: 'Planejado', val: `${(totalPlan ?? 0).toFixed(0)}m` },
                    { label: 'Executado', val: `${(totalExec ?? 0).toFixed(0)}m` },
                    { label: 'PPC Geral', val: `${ppcGeral}%` },
                    { label: 'Concluidos', val: String(concluidos) },
                    { label: 'Em Andamento', val: String(emAndamento) },
                  ].map(k => (
                    <Card key={k.label}>
                      <CardContent className="pt-4 text-center">
                        <p className="font-mono text-[10px] text-muted-foreground">{k.label}</p>
                        <p className="font-mono text-xl font-bold">{k.val}</p>
                      </CardContent>
                    </Card>
                  ))}
                </div>

                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-mono flex items-center gap-2">
                      <Target className="h-4 w-4" /> PPC Semanal (Last Planner)
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={lps}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                        <XAxis dataKey="semana" tick={{ fontSize: 10, fontFamily: 'monospace' }} tickFormatter={v => `S${v}`} />
                        <YAxis tick={{ fontSize: 10, fontFamily: 'monospace' }} />
                        <Tooltip contentStyle={{ fontFamily: 'monospace', fontSize: 11 }} />
                        <Legend />
                        <Bar dataKey="planejado" fill="#93c5fd" name="Planejado (m)" />
                        <Bar dataKey="executado" fill="#3b82f6" name="Executado (m)" />
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-mono">Status por Trecho</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="overflow-auto max-h-[400px]">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            {['Trecho', 'Rua', 'Ext', 'Exec', '% Concl', 'Status'].map(h => (
                              <TableHead key={h} className="font-mono text-[10px] px-2">{h}</TableHead>
                            ))}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {trechos.map((t, i) => (
                            <TableRow key={i}>
                              <TableCell className="font-mono text-[10px] px-2">{t.montante}&rarr;{t.jusante}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2 truncate max-w-[100px]">{t.nomeRua}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">{(t.extensao ?? 0).toFixed(1)}m</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">{((t.metrosExec || 0) ?? 0).toFixed(1)}m</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">{((t.pctConcluido || 0) ?? 0).toFixed(0)}%</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">
                                <Badge variant="outline" className={`text-[10px] ${
                                  t.status === 'concluido' ? 'bg-green-100 text-green-800' :
                                  t.status === 'em_andamento' ? 'bg-blue-100 text-blue-800' :
                                  'bg-gray-100 text-gray-600'
                                }`}>
                                  {t.status || 'planejado'}
                                </Badge>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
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
