import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DollarSign } from "lucide-react";
import { getTrechos } from "@/lib/store";
import { loadDemoProject } from "@/store/useProjectStore";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { calcCustoTrecho, DEFAULT_SINAPI } from "@/lib/costEngine";

export default function MedicaoPage() {
  const trechos = getTrechos();
  const fmt = (v: number) => (v ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  const medicoes = trechos.map((t, i) => {
    const custo = calcCustoTrecho(t);
    const pct = t.pctConcluido || 0;
    return {
      id: t.id || `T-${i + 1}`,
      trecho: `${t.montante}\u2192${t.jusante}`,
      rua: t.nomeRua,
      total: custo.custoComBDI,
      med1: custo.custoComBDI * Math.min(pct / 100, 0.3),
      med2: custo.custoComBDI * Math.max(0, Math.min(pct / 100 - 0.3, 0.3)),
      med3: custo.custoComBDI * Math.max(0, pct / 100 - 0.6),
      acumulado: custo.custoComBDI * (pct / 100),
      saldo: custo.custoComBDI * (1 - pct / 100),
      pct,
    };
  });

  const totalContrato = medicoes.reduce((s, m) => s + m.total, 0);
  const totalAcum = medicoes.reduce((s, m) => s + m.acumulado, 0);
  const totalSaldo = medicoes.reduce((s, m) => s + m.saldo, 0);

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <AppSidebar />
        <main className="flex-1 p-6 overflow-auto">
          <div className="max-w-7xl mx-auto space-y-6">
            <div>
              <h1 className="text-2xl font-bold font-mono">Medicao Mensal</h1>
              <p className="text-sm text-muted-foreground font-mono">
                Medicao por trecho | BDI {DEFAULT_SINAPI.bdi_pct}%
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
                    { label: 'Contrato', val: fmt(totalContrato) },
                    { label: 'Acumulado', val: fmt(totalAcum) },
                    { label: 'Saldo', val: fmt(totalSaldo) },
                    { label: '% Executado', val: `${totalContrato > 0 ? ((totalAcum / totalContrato * 100) ?? 0).toFixed(1) : 0}%` },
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
                    <CardTitle className="text-sm font-mono flex items-center gap-2">
                      <DollarSign className="h-4 w-4" /> Medicoes por Trecho
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="overflow-auto max-h-[500px]">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            {['ID', 'Trecho', 'Rua', 'Contrato', 'MED.1', 'MED.2', 'MED.3', 'Acumulado', 'Saldo', '%'].map(h => (
                              <TableHead key={h} className="font-mono text-[10px] px-2">{h}</TableHead>
                            ))}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {medicoes.map(m => (
                            <TableRow key={m.id}>
                              <TableCell className="font-mono text-[10px] px-2">{m.id}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">{m.trecho}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2 truncate max-w-[80px]">{m.rua}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">{fmt(m.total)}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">{fmt(m.med1)}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">{fmt(m.med2)}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">{fmt(m.med3)}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2 font-bold">{fmt(m.acumulado)}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">{fmt(m.saldo)}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">
                                <Badge variant="outline" className="text-[10px]">{m.pct}%</Badge>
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
