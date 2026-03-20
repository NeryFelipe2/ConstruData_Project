import { useState, useMemo } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FileText, Calculator, BarChart3, Droplets, Layers, Save, Trash2, AlertCircle, CheckCircle } from "lucide-react";
import { toast } from "sonner";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Legend } from "recharts";
import { getTrechos, getOS, addOS, deleteOS, getCFG, type Trecho } from "@/lib/store";
import { calcOSE, type OSEResult, type MontJusConfig, type CalcConfig, f2, f3 } from "@/lib/engine";
import { calcQuantitativos } from "@/lib/quantEngine";
import { loadDemoProject } from "@/store/useProjectStore";

export default function NotaServico() {
  const trechos = getTrechos();
  const [osList, setOsList] = useState<OSEResult[]>(getOS());
  const [selectedTrecho, setSelectedTrecho] = useState<number>(0);
  const [activeNS, setActiveNS] = useState<OSEResult | null>(null);
  const cfg = getCFG();

  const calcular = () => {
    if (trechos.length === 0) {
      toast.error('Importe dados primeiro');
      return;
    }
    const t = trechos[selectedTrecho];
    const mont: MontJusConfig = {
      nome: t.montante, tipo: 'PV', ct: t.cotaTerrenoMontante,
      gi: t.cotaFundoMontante, dn: t.dn, mat: t.material, rua: t.nomeRua,
    };
    const jus: MontJusConfig = {
      nome: t.jusante, tipo: 'PV', ct: t.cotaTerrenoJusante,
      gi: t.cotaFundoJusante, dn: t.dn, mat: t.material,
    };
    const calcCfg: CalcConfig = {
      numOS: `NS-${String(selectedTrecho + 1).padStart(3, '0')}`,
      extensao: t.extensao, espacamento: 20, arPadrao: 0,
      pop: cfg.pc, taxa: 0.2, k1: cfg.k1, k2: cfg.k2, coef: cfg.c,
    };
    const ns = calcOSE(mont, jus, calcCfg);
    addOS(ns);
    setActiveNS(ns);
    setOsList(getOS());
    toast.success(`NS ${ns.numOS} calculada`);
  };

  const handleDelete = (numOS: string) => {
    deleteOS(numOS);
    setOsList(getOS());
    if (activeNS?.numOS === numOS) setActiveNS(null);
    toast.info('NS removida');
  };

  const profileData = useMemo(() => {
    if (!activeNS) return [];
    return activeNS.estacoes.map(e => ({
      nome: e.nome,
      dist: e.dA,
      CT: e.CT,
      GI: e.GI,
      GS: e.GS,
    }));
  }, [activeNS]);

  const volumeData = useMemo(() => {
    if (!activeNS) return [];
    return activeNS.estacoes.filter(e => e.dP > 0).map(e => ({
      nome: e.nome,
      'Esc 0-1m': e.v0,
      'Esc 1-2m': e.v1,
      'Esc 2-3m': e.v2,
      'Esc 3-4m': e.v3,
      'Esc >4m': e.v4,
    }));
  }, [activeNS]);

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <AppSidebar />
        <main className="flex-1 p-6 overflow-auto">
          <div className="max-w-7xl mx-auto space-y-6">
            <h1 className="text-2xl font-bold font-mono">Nota de Servico OSE</h1>

            {trechos.length === 0 && (
              <Card className="card-3d">
                <CardContent className="py-12 text-center space-y-4">
                  <Droplets className="w-12 h-12 text-primary/30 mx-auto" />
                  <p className="font-mono text-sm text-muted-foreground">Sem trechos importados. Carregue o demo para comecar.</p>
                  <Button onClick={() => { loadDemoProject(); toast.success('Demo SABESP carregado'); }} className="gap-2">
                    <Calculator className="w-4 h-4" /> Carregar Demo
                  </Button>
                </CardContent>
              </Card>
            )}

            <Tabs defaultValue="salvos" className="w-full">
              <TabsList className="font-mono">
                <TabsTrigger value="salvos"><FileText className="h-3 w-3 mr-1" /> OS Salvas ({osList.length})</TabsTrigger>
                <TabsTrigger value="entrada"><Calculator className="h-3 w-3 mr-1" /> Entrada PV&rarr;PV</TabsTrigger>
                <TabsTrigger value="tabela">Tabela OSE</TabsTrigger>
                <TabsTrigger value="perfil"><BarChart3 className="h-3 w-3 mr-1" /> Perfil</TabsTrigger>
                <TabsTrigger value="volumes"><Layers className="h-3 w-3 mr-1" /> Volumes</TabsTrigger>
                <TabsTrigger value="hidraulica"><Droplets className="h-3 w-3 mr-1" /> Hidraulica</TabsTrigger>
              </TabsList>

              {/* TAB: OS Salvas */}
              <TabsContent value="salvos" className="space-y-4">
                {osList.length === 0 ? (
                  <Card>
                    <CardContent className="pt-6 text-center text-muted-foreground font-mono text-sm">
                      Nenhuma NS calculada. Va na aba "Entrada PV&rarr;PV" para calcular.
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {osList.map(ns => (
                      <Card key={ns.numOS} className="cursor-pointer hover:ring-2 ring-blue-500 transition-all"
                        onClick={() => setActiveNS(ns)}>
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm font-mono flex justify-between">
                            <span>{ns.numOS}</span>
                            <Badge variant={ns.hidro.ttOk && ns.hidro.hrOk ? 'default' : 'destructive'} className="text-[10px]">
                              {ns.hidro.ttOk && ns.hidro.hrOk ? 'OK' : 'NOK'}
                            </Badge>
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-1">
                          <p className="font-mono text-xs">{ns.pvMont} &rarr; {ns.pvJus}</p>
                          <p className="font-mono text-xs text-muted-foreground">{ns.rua}</p>
                          <p className="font-mono text-xs">DN{ns.dn} {ns.mat} | {ns.extensao}m</p>
                          <div className="flex gap-1 mt-2">
                            <Button size="sm" variant="ghost" className="h-6 text-xs font-mono"
                              onClick={(e) => { e.stopPropagation(); setActiveNS(ns); }}>
                              Ver
                            </Button>
                            <Button size="sm" variant="ghost" className="h-6 text-xs font-mono text-red-500"
                              onClick={(e) => { e.stopPropagation(); handleDelete(ns.numOS); }}>
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>

              {/* TAB: Entrada PV→PV */}
              <TabsContent value="entrada" className="space-y-4">
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-mono">Selecionar Trecho</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {trechos.length === 0 ? (
                      <p className="text-sm text-muted-foreground font-mono">Importe dados primeiro na pagina Importar Dados.</p>
                    ) : (
                      <>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <Label className="font-mono text-xs">Trecho</Label>
                            <Select value={String(selectedTrecho)} onValueChange={v => setSelectedTrecho(Number(v))}>
                              <SelectTrigger className="font-mono text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {trechos.map((t, i) => (
                                  <SelectItem key={i} value={String(i)} className="font-mono text-xs">
                                    {t.montante} &rarr; {t.jusante} ({t.nomeRua})
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>

                        {trechos[selectedTrecho] && (
                          <div className="grid grid-cols-4 gap-3 text-xs font-mono">
                            <div><Label className="text-[10px]">Montante</Label><p>{trechos[selectedTrecho].montante}</p></div>
                            <div><Label className="text-[10px]">Jusante</Label><p>{trechos[selectedTrecho].jusante}</p></div>
                            <div><Label className="text-[10px]">Extensao</Label><p>{trechos[selectedTrecho].extensao}m</p></div>
                            <div><Label className="text-[10px]">DN</Label><p>{trechos[selectedTrecho].dn}mm {trechos[selectedTrecho].material}</p></div>
                            <div><Label className="text-[10px]">CT Mont</Label><p>{(trechos[selectedTrecho].cotaTerrenoMontante ?? 0).toFixed(3)}</p></div>
                            <div><Label className="text-[10px]">CT Jus</Label><p>{(trechos[selectedTrecho].cotaTerrenoJusante ?? 0).toFixed(3)}</p></div>
                            <div><Label className="text-[10px]">CF Mont</Label><p>{(trechos[selectedTrecho].cotaFundoMontante ?? 0).toFixed(3)}</p></div>
                            <div><Label className="text-[10px]">CF Jus</Label><p>{(trechos[selectedTrecho].cotaFundoJusante ?? 0).toFixed(3)}</p></div>
                          </div>
                        )}

                        <Button onClick={calcular} className="font-mono">
                          <Calculator className="h-4 w-4 mr-2" /> Calcular NS
                        </Button>
                      </>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              {/* TAB: Tabela OSE */}
              <TabsContent value="tabela">
                {!activeNS ? (
                  <Card><CardContent className="pt-6 text-center text-muted-foreground font-mono text-sm">Selecione ou calcule uma NS primeiro.</CardContent></Card>
                ) : (
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm font-mono">{activeNS.numOS} — {activeNS.pvMont} &rarr; {activeNS.pvJus} | DN{activeNS.dn} {activeNS.mat}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="overflow-auto max-h-[500px]">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              {['Est.', 'dP', 'dA', 'CT', 'I\u2030', 'GI', 'GS', 'PGI', 'HR', 'V(m3)', 'Vel', 'y/D', '\u03C4', 'St'].map(h => (
                                <TableHead key={h} className="font-mono text-[10px] px-2">{h}</TableHead>
                              ))}
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {activeNS.estacoes.map((e, i) => (
                              <TableRow key={i} className={e.ok ? '' : 'bg-red-50'}>
                                <TableCell className="font-mono text-[10px] px-2 font-bold">{e.nome}</TableCell>
                                <TableCell className="font-mono text-[10px] px-2">{(e.dP ?? 0).toFixed(1)}</TableCell>
                                <TableCell className="font-mono text-[10px] px-2">{(e.dA ?? 0).toFixed(1)}</TableCell>
                                <TableCell className="font-mono text-[10px] px-2">{(e.CT ?? 0).toFixed(3)}</TableCell>
                                <TableCell className="font-mono text-[10px] px-2">{(e.Ip ?? 0).toFixed(2)}</TableCell>
                                <TableCell className="font-mono text-[10px] px-2">{(e.GI ?? 0).toFixed(3)}</TableCell>
                                <TableCell className="font-mono text-[10px] px-2">{(e.GS ?? 0).toFixed(3)}</TableCell>
                                <TableCell className="font-mono text-[10px] px-2">{(e.PGI ?? 0).toFixed(2)}</TableCell>
                                <TableCell className="font-mono text-[10px] px-2">{(e.HR ?? 0).toFixed(2)}</TableCell>
                                <TableCell className="font-mono text-[10px] px-2">{(e.vT ?? 0).toFixed(2)}</TableCell>
                                <TableCell className="font-mono text-[10px] px-2">{(e.vel ?? 0).toFixed(3)}</TableCell>
                                <TableCell className="font-mono text-[10px] px-2">{(e.yd ?? 0).toFixed(1)}%</TableCell>
                                <TableCell className="font-mono text-[10px] px-2">{(e.tt ?? 0).toFixed(2)}</TableCell>
                                <TableCell className="font-mono text-[10px] px-2">
                                  {e.ok ? <CheckCircle className="h-3 w-3 text-green-500" /> : <AlertCircle className="h-3 w-3 text-red-500" />}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </TabsContent>

              {/* TAB: Perfil Longitudinal */}
              <TabsContent value="perfil">
                {!activeNS ? (
                  <Card><CardContent className="pt-6 text-center text-muted-foreground font-mono text-sm">Selecione ou calcule uma NS primeiro.</CardContent></Card>
                ) : (
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm font-mono">Perfil Longitudinal — {activeNS.numOS}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ResponsiveContainer width="100%" height={400}>
                        <AreaChart data={profileData} margin={{ top: 10, right: 30, left: 10, bottom: 30 }}>
                          <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                          <XAxis dataKey="dist" tick={{ fontSize: 10, fontFamily: 'monospace' }} label={{ value: 'Distancia (m)', position: 'bottom', fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 10, fontFamily: 'monospace' }} label={{ value: 'Cota (m)', angle: -90, position: 'insideLeft', fontSize: 11 }} domain={['auto', 'auto']} />
                          <Tooltip contentStyle={{ fontFamily: 'monospace', fontSize: 11 }} />
                          <Area type="monotone" dataKey="CT" stroke="#8B7355" fill="#8B7355" fillOpacity={0.1} strokeWidth={2} name="Terreno (CT)" />
                          <Area type="monotone" dataKey="GI" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.2} strokeWidth={2.5} name="Soleira (GI)" />
                          <Area type="monotone" dataKey="GS" stroke="#93c5fd" fill="none" strokeWidth={1} strokeDasharray="4 3" name="GS" />
                          <Legend />
                        </AreaChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>
                )}
              </TabsContent>

              {/* TAB: Volumes */}
              <TabsContent value="volumes">
                {!activeNS ? (
                  <Card><CardContent className="pt-6 text-center text-muted-foreground font-mono text-sm">Selecione ou calcule uma NS primeiro.</CardContent></Card>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
                      {[
                        { label: '0-1m', val: activeNS.rv.v0, color: 'bg-green-100 text-green-800' },
                        { label: '1-2m', val: activeNS.rv.v1, color: 'bg-yellow-100 text-yellow-800' },
                        { label: '2-3m', val: activeNS.rv.v2, color: 'bg-orange-100 text-orange-800' },
                        { label: '3-4m', val: activeNS.rv.v3, color: 'bg-red-100 text-red-800' },
                        { label: '>4m', val: activeNS.rv.v4, color: 'bg-red-200 text-red-900' },
                        { label: 'Total', val: activeNS.rv.tot, color: 'bg-blue-100 text-blue-800' },
                      ].map(v => (
                        <Card key={v.label}>
                          <CardContent className="pt-4 text-center">
                            <p className="font-mono text-[10px] text-muted-foreground">{v.label}</p>
                            <p className={`font-mono text-lg font-bold ${v.color} rounded px-2 py-1 mt-1`}>{(v.val ?? 0).toFixed(2)}</p>
                            <p className="font-mono text-[10px] text-muted-foreground">m3</p>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                    <Card>
                      <CardContent className="pt-6">
                        <ResponsiveContainer width="100%" height={300}>
                          <BarChart data={volumeData}>
                            <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                            <XAxis dataKey="nome" tick={{ fontSize: 9, fontFamily: 'monospace' }} />
                            <YAxis tick={{ fontSize: 10, fontFamily: 'monospace' }} />
                            <Tooltip contentStyle={{ fontFamily: 'monospace', fontSize: 11 }} />
                            <Legend />
                            <Bar dataKey="Esc 0-1m" stackId="a" fill="#22c55e" />
                            <Bar dataKey="Esc 1-2m" stackId="a" fill="#eab308" />
                            <Bar dataKey="Esc 2-3m" stackId="a" fill="#f97316" />
                            <Bar dataKey="Esc 3-4m" stackId="a" fill="#ef4444" />
                            <Bar dataKey="Esc >4m" stackId="a" fill="#991b1b" />
                          </BarChart>
                        </ResponsiveContainer>
                      </CardContent>
                    </Card>
                  </div>
                )}
              </TabsContent>

              {/* TAB: Hidraulica */}
              <TabsContent value="hidraulica">
                {!activeNS ? (
                  <Card><CardContent className="pt-6 text-center text-muted-foreground font-mono text-sm">Selecione ou calcule uma NS primeiro.</CardContent></Card>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      {[
                        { label: 'Recobrimento Min', val: `${(activeNS.hidro.hrMin ?? 0).toFixed(2)}m`, ok: activeNS.hidro.hrOk, ref: '>= 0.90m (NBR 9649)' },
                        { label: 'Tensao Trativa Min', val: `${(activeNS.hidro.ttMin ?? 0).toFixed(2)} Pa`, ok: activeNS.hidro.ttOk, ref: '>= 1.0 Pa' },
                        { label: 'Vel. Maxima', val: `${(activeNS.hidro.velMax ?? 0).toFixed(3)} m/s`, ok: activeNS.hidro.vMaxOk, ref: '<= 5.0 m/s' },
                        { label: 'Vel. Minima', val: `${(activeNS.hidro.velMin ?? 0).toFixed(3)} m/s`, ok: activeNS.hidro.vMinOk, ref: '>= 0.6 m/s' },
                        { label: 'Decl. Media', val: `${(activeNS.hidro.dM ?? 0).toFixed(2)}\u2030`, ok: activeNS.hidro.iOk, ref: '>= 0.5\u2030' },
                        { label: 'Vazao Projeto', val: `${(activeNS.hidro.q ?? 0).toFixed(3)} L/s`, ok: true, ref: '' },
                        { label: 'Prof. Maxima', val: `${(activeNS.hidro.pMax ?? 0).toFixed(2)}m`, ok: activeNS.hidro.pMax <= 6, ref: '<= 6.0m' },
                        { label: 'Prof. Media', val: `${(activeNS.hidro.pMed ?? 0).toFixed(2)}m`, ok: true, ref: '' },
                      ].map(h => (
                        <Card key={h.label}>
                          <CardContent className="pt-4">
                            <div className="flex items-center gap-2 mb-1">
                              {h.ok ? <CheckCircle className="h-4 w-4 text-green-500" /> : <AlertCircle className="h-4 w-4 text-red-500" />}
                              <p className="font-mono text-[10px] text-muted-foreground">{h.label}</p>
                            </div>
                            <p className="font-mono text-lg font-bold">{h.val}</p>
                            {h.ref && <p className="font-mono text-[10px] text-muted-foreground">{h.ref}</p>}
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </div>
        </main>
      </div>
    </SidebarProvider>
  );
}
