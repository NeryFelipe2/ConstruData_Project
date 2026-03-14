import { useMemo } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { Calendar } from "lucide-react";
import { getTrechos } from "@/lib/store";
import { calcCronograma, type GanttItem } from "@/lib/scheduleEngine";
import { DEFAULT_SINAPI } from "@/lib/costEngine";

export default function CronogramaPage() {
  const trechos = getTrechos();
  const gantt = useMemo(() => calcCronograma(trechos), [trechos]);

  const maxSemana = gantt.length > 0 ? Math.max(...gantt.map(g => g.semanaFim)) : 0;
  const totalDias = gantt.length > 0 ? Math.max(...gantt.map(g => g.semanaFim * 5)) : 0;

  const ganttChartData = useMemo(() => {
    return gantt.map(g => ({
      trecho: g.trecho.length > 20 ? g.trecho.slice(0, 20) + '...' : g.trecho,
      inicio: g.semanaInicio,
      duracao: g.semanaFim - g.semanaInicio + 1,
      equipe: g.equipe,
    }));
  }, [gantt]);

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <AppSidebar />
        <main className="flex-1 p-6 overflow-auto">
          <div className="max-w-7xl mx-auto space-y-6">
            <div>
              <h1 className="text-2xl font-bold font-mono">Cronograma de Execucao</h1>
              <p className="text-sm text-muted-foreground font-mono">
                Prod. {DEFAULT_SINAPI.prod_m_dia} m/eq/dia | 2 equipes | {maxSemana} semanas
              </p>
            </div>

            {trechos.length === 0 ? (
              <Card>
                <CardContent className="pt-6 text-center text-muted-foreground font-mono text-sm">
                  Importe dados primeiro.
                </CardContent>
              </Card>
            ) : (
              <>
                <div className="grid grid-cols-4 gap-3">
                  {[
                    { label: 'Trechos', val: String(gantt.length) },
                    { label: 'Semanas', val: String(maxSemana) },
                    { label: 'Dias uteis', val: String(totalDias) },
                    { label: 'Extensao', val: `${trechos.reduce((s, t) => s + t.extensao, 0).toFixed(0)}m` },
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
                      <Calendar className="h-4 w-4" /> Gantt por Semana
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ResponsiveContainer width="100%" height={Math.max(300, gantt.length * 30)}>
                      <BarChart data={ganttChartData} layout="vertical" margin={{ left: 120 }}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                        <XAxis type="number" tick={{ fontSize: 10, fontFamily: 'monospace' }} label={{ value: 'Semana', position: 'bottom' }} />
                        <YAxis type="category" dataKey="trecho" tick={{ fontSize: 9, fontFamily: 'monospace' }} width={120} />
                        <Tooltip contentStyle={{ fontFamily: 'monospace', fontSize: 11 }} />
                        <Legend />
                        <Bar dataKey="inicio" stackId="a" fill="transparent" name="" />
                        <Bar dataKey="duracao" stackId="a" fill="#3b82f6" name="Duracao (sem)" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-mono">Detalhamento</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="overflow-auto max-h-[400px]">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            {['ID', 'Trecho', 'Rua', 'Ext (m)', 'Duracao (d)', 'Sem. Inicio', 'Sem. Fim', 'Equipe'].map(h => (
                              <TableHead key={h} className="font-mono text-[10px] px-2">{h}</TableHead>
                            ))}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {gantt.map(g => (
                            <TableRow key={g.id}>
                              <TableCell className="font-mono text-[10px] px-2">{g.id}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">{g.trecho}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2 truncate max-w-[100px]">{g.rua}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">{g.extensao.toFixed(1)}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">{g.duracao}d</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">S{g.semanaInicio}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">S{g.semanaFim}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">
                                <Badge variant="outline" className="text-[10px]">{g.equipe}</Badge>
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
