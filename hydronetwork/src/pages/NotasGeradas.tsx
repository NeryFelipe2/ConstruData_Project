import { useState, useMemo } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FileText, Search, CheckCircle, AlertCircle, Download } from "lucide-react";
import { getOS, type Trecho } from "@/lib/store";
import type { OSEResult } from "@/lib/engine";
import { useNavigate } from "react-router-dom";
import { loadDemoProject } from "@/store/useProjectStore";
import { toast } from "sonner";

export default function NotasGeradas() {
  const navigate = useNavigate();
  const osList = getOS();
  const [search, setSearch] = useState('');

  const grouped = useMemo(() => {
    const map = new Map<string, OSEResult[]>();
    for (const ns of osList) {
      const rua = ns.rua || 'Sem rua';
      if (!map.has(rua)) map.set(rua, []);
      map.get(rua)!.push(ns);
    }
    return map;
  }, [osList]);

  const filtered = useMemo(() => {
    if (!search) return grouped;
    const s = search.toLowerCase();
    const out = new Map<string, OSEResult[]>();
    for (const [rua, nsList] of grouped) {
      const matches = nsList.filter(ns =>
        ns.numOS.toLowerCase().includes(s) ||
        ns.rua.toLowerCase().includes(s) ||
        ns.pvMont.toLowerCase().includes(s) ||
        ns.pvJus.toLowerCase().includes(s)
      );
      if (matches.length > 0 || rua.toLowerCase().includes(s)) {
        out.set(rua, matches.length > 0 ? matches : nsList);
      }
    }
    return out;
  }, [grouped, search]);

  const totalExt = osList.reduce((s, ns) => s + ns.extensao, 0);
  const totalOK = osList.filter(ns => ns.hidro.ttOk && ns.hidro.hrOk).length;

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <AppSidebar />
        <main className="flex-1 p-6 overflow-auto">
          <div className="max-w-7xl mx-auto space-y-6">
            <div className="flex justify-between items-center">
              <div>
                <h1 className="text-2xl font-bold font-mono">Notas de Servico Geradas</h1>
                <p className="text-sm text-muted-foreground font-mono">
                  {osList.length} NS | {(totalExt ?? 0).toFixed(0)}m | {totalOK}/{osList.length} OK
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Search className="h-4 w-4 text-muted-foreground" />
                <Input placeholder="Buscar..." value={search} onChange={e => setSearch(e.target.value)}
                  className="w-64 font-mono text-xs" />
              </div>
            </div>

            {osList.length === 0 ? (
              <Card className="card-3d">
                <CardContent className="py-12 text-center space-y-4">
                  <FileText className="h-12 w-12 mx-auto text-primary/30" />
                  <p className="font-mono text-sm text-muted-foreground">Nenhuma NS gerada ainda.</p>
                  <div className="flex gap-3 justify-center">
                    <Button onClick={() => { loadDemoProject(); toast.success('Demo SABESP carregado'); }} className="gap-2">
                      Carregar Demo
                    </Button>
                    <Button variant="outline" className="font-mono text-xs" onClick={() => navigate('/importar/nota-servico')}>
                      Ir para Nota de Servico
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              [...filtered.entries()].map(([rua, nsList]) => (
                <Card key={rua}>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-mono flex items-center gap-2">
                      <FileText className="h-4 w-4" />
                      {rua}
                      <Badge variant="outline" className="text-[10px] ml-2">{nsList.length} NS</Badge>
                      <Badge variant="outline" className="text-[10px]">
                        {(nsList.reduce((s, ns) => s + ns.extensao, 0) ?? 0).toFixed(0)}m
                      </Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="font-mono text-[10px]">NS</TableHead>
                          <TableHead className="font-mono text-[10px]">Montante</TableHead>
                          <TableHead className="font-mono text-[10px]">Jusante</TableHead>
                          <TableHead className="font-mono text-[10px]">Ext</TableHead>
                          <TableHead className="font-mono text-[10px]">DN</TableHead>
                          <TableHead className="font-mono text-[10px]">Vol (m3)</TableHead>
                          <TableHead className="font-mono text-[10px]">HR min</TableHead>
                          <TableHead className="font-mono text-[10px]">Tau min</TableHead>
                          <TableHead className="font-mono text-[10px]">Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {nsList.map(ns => {
                          const ok = ns.hidro.ttOk && ns.hidro.hrOk;
                          return (
                            <TableRow key={ns.numOS} className={ok ? '' : 'bg-red-50'}
                              onClick={() => navigate('/importar/nota-servico')}
                              style={{ cursor: 'pointer' }}>
                              <TableCell className="font-mono text-[10px] font-bold">{ns.numOS}</TableCell>
                              <TableCell className="font-mono text-[10px]">{ns.pvMont}</TableCell>
                              <TableCell className="font-mono text-[10px]">{ns.pvJus}</TableCell>
                              <TableCell className="font-mono text-[10px]">{ns.extensao}m</TableCell>
                              <TableCell className="font-mono text-[10px]">{ns.dn} {ns.mat}</TableCell>
                              <TableCell className="font-mono text-[10px]">{(ns.rv.tot ?? 0).toFixed(1)}</TableCell>
                              <TableCell className="font-mono text-[10px]">{(ns.hidro.hrMin ?? 0).toFixed(2)}</TableCell>
                              <TableCell className="font-mono text-[10px]">{(ns.hidro.ttMin ?? 0).toFixed(2)}</TableCell>
                              <TableCell>
                                {ok ? <CheckCircle className="h-3 w-3 text-green-500" /> : <AlertCircle className="h-3 w-3 text-red-500" />}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </main>
      </div>
    </SidebarProvider>
  );
}
