import { useMemo } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertCircle, Ruler, MapPin, ArrowDownUp, CheckCircle, DollarSign, Droplets } from "lucide-react";
import { getTrechos, getOS } from "@/lib/store";
import type { Trecho } from "@/lib/store";
import { loadDemoProject } from "@/store/useProjectStore";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { calcCustoTrecho } from "@/lib/costEngine";
import { hydro, getManningN } from "@/lib/engine";

interface RuaSummary {
  rua: string;
  count: number;
  extensao: number;
  dnMin: number;
  dnMax: number;
  status: "ok" | "atencao" | "critico";
}

function checkHydraulic(t: Trecho): boolean {
  const n = getManningN(t.material);
  const decl = t.extensao > 0
    ? Math.abs(t.cotaFundoMontante - t.cotaFundoJusante) / t.extensao * 1000
    : 0;
  const hy = hydro(t.dn / 1000, decl, n, 1.5);
  return hy.tt >= 1 && (t.cotaTerrenoMontante - t.cotaFundoMontante) >= 0.9;
}

function getRuaStatus(trechos: Trecho[]): "ok" | "atencao" | "critico" {
  const okCount = trechos.filter(checkHydraulic).length;
  const pct = trechos.length > 0 ? okCount / trechos.length : 0;
  if (pct >= 0.8) return "ok";
  if (pct >= 0.5) return "atencao";
  return "critico";
}

const statusColors: Record<string, string> = {
  ok: "bg-green-100 text-green-800",
  atencao: "bg-yellow-100 text-yellow-800",
  critico: "bg-red-100 text-red-800",
};

const statusLabels: Record<string, string> = {
  ok: "OK",
  atencao: "Atencao",
  critico: "Critico",
};

export default function DashboardSaneamento() {
  const allTrechos = getTrechos();

  const { kpis, ruaSummaries } = useMemo(() => {
    const totalTrechos = allTrechos.length;
    const ruas = new Set(allTrechos.map(t => t.nomeRua).filter(Boolean));
    const totalRuas = ruas.size;
    const extensaoTotal = allTrechos.reduce((s, t) => s + t.extensao, 0);
    const comCotas = allTrechos.filter(t => t.cotaTerrenoMontante !== 0 || t.cotaFundoMontante !== 0).length;
    const pctCotas = totalTrechos > 0 ? (comCotas / totalTrechos) * 100 : 0;

    // Cost
    let custoTotal = 0;
    allTrechos.forEach(t => {
      try {
        const c = calcCustoTrecho(t);
        custoTotal += c.custoComBDI;
      } catch {
        // ignore cost calc errors
      }
    });

    // Hydraulic OK count
    const hydroOk = allTrechos.filter(checkHydraulic).length;

    // Group by street
    const ruaMap = new Map<string, Trecho[]>();
    allTrechos.forEach(t => {
      const rua = t.nomeRua || "(sem rua)";
      if (!ruaMap.has(rua)) ruaMap.set(rua, []);
      ruaMap.get(rua)!.push(t);
    });

    const summaries: RuaSummary[] = Array.from(ruaMap.entries()).map(([rua, trechos]) => {
      const dns = trechos.map(t => t.dn);
      return {
        rua,
        count: trechos.length,
        extensao: trechos.reduce((s, t) => s + t.extensao, 0),
        dnMin: Math.min(...dns),
        dnMax: Math.max(...dns),
        status: getRuaStatus(trechos),
      };
    }).sort((a, b) => b.extensao - a.extensao);

    return {
      kpis: { totalTrechos, totalRuas, extensaoTotal, pctCotas, custoTotal, hydroOk },
      ruaSummaries: summaries,
    };
  }, [allTrechos]);

  const kpiCards = [
    { label: "Total Trechos", value: kpis.totalTrechos.toString(), icon: Ruler, color: "text-blue-600", bg: "bg-blue-100" },
    { label: "Total Ruas", value: kpis.totalRuas.toString(), icon: MapPin, color: "text-purple-600", bg: "bg-purple-100" },
    { label: "Extensao Total", value: `${(kpis.extensaoTotal ?? 0).toFixed(0)}m`, icon: ArrowDownUp, color: "text-green-600", bg: "bg-green-100" },
    { label: "% Com Cotas", value: `${(kpis.pctCotas ?? 0).toFixed(1)}%`, icon: CheckCircle, color: "text-cyan-600", bg: "bg-cyan-100" },
    { label: "Custo Estimado", value: `R$ ${((kpis.custoTotal / 1000) ?? 0).toFixed(0)}k`, icon: DollarSign, color: "text-amber-600", bg: "bg-amber-100" },
    { label: "Hidraulica OK", value: `${kpis.hydroOk}/${kpis.totalTrechos}`, icon: Droplets, color: "text-teal-600", bg: "bg-teal-100" },
  ];

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <AppSidebar />
        <main className="flex-1 p-6 overflow-auto">
          <div className="max-w-7xl mx-auto space-y-6">
            <div>
              <h1 className="text-2xl font-bold font-mono">Dashboard Saneamento</h1>
              <p className="text-sm text-muted-foreground font-mono">
                Resumo geral da rede de esgoto importada
              </p>
            </div>

            {allTrechos.length === 0 ? (
              <Card className="card-3d">
                <CardContent className="py-12 text-center space-y-4">
                  <AlertCircle className="h-12 w-12 mx-auto text-primary/30" />
                  <p className="text-lg font-mono font-medium">Nenhum dado importado</p>
                  <p className="text-sm text-muted-foreground font-mono">
                    Importe dados ou carregue o demo SABESP Santos
                  </p>
                  <Button onClick={() => { loadDemoProject(); toast.success('Demo SABESP carregado — 5 trechos Santos'); }}>
                    Carregar Demo
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <>
                {/* KPI Cards */}
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                  {kpiCards.map((kpi, i) => (
                    <Card key={i}>
                      <CardContent className="pt-4 pb-4">
                        <div className="flex items-center gap-3">
                          <div className={`h-10 w-10 rounded-lg ${kpi.bg} flex items-center justify-center`}>
                            <kpi.icon className={`h-5 w-5 ${kpi.color}`} />
                          </div>
                          <div>
                            <p className="font-mono text-lg font-bold">{kpi.value}</p>
                            <p className="font-mono text-[10px] text-muted-foreground">{kpi.label}</p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>

                {/* Summary table by street */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-mono">Resumo por Rua</CardTitle>
                    <CardDescription className="font-mono text-xs">
                      {ruaSummaries.length} ruas | ordenado por extensao
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="max-h-[500px] overflow-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            {["Rua", "Trechos", "Extensao (m)", "DN", "Status"].map(h => (
                              <TableHead key={h} className="font-mono text-[10px] px-2">{h}</TableHead>
                            ))}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {ruaSummaries.map((r, i) => (
                            <TableRow key={i}>
                              <TableCell className="font-mono text-[10px] px-2 max-w-[200px] truncate">{r.rua}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">{r.count}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">{(r.extensao ?? 0).toFixed(1)}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">
                                {r.dnMin === r.dnMax ? r.dnMin : `${r.dnMin}-${r.dnMax}`}
                              </TableCell>
                              <TableCell className="px-2">
                                <Badge className={`font-mono text-[10px] ${statusColors[r.status]}`}>
                                  {statusLabels[r.status]}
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
