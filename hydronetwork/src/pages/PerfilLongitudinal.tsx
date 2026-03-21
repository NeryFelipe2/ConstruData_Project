import { useMemo } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { getTrechos } from "@/lib/store";
import { loadDemoProject } from "@/store/useProjectStore";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export default function PerfilLongitudinal() {
  const trechos = getTrechos();

  const profileData = useMemo(() => {
    if (trechos.length === 0) return [];
    const data: { dist: number; CT: number; CF: number; nome: string }[] = [];
    let distAcum = 0;

    for (const t of trechos) {
      data.push({ dist: +(distAcum ?? 0).toFixed(1), CT: t.cotaTerrenoMontante, CF: t.cotaFundoMontante, nome: t.montante });
      distAcum += t.extensao;
    }
    // Ultimo ponto (jusante do ultimo trecho)
    const last = trechos[trechos.length - 1];
    data.push({ dist: +(distAcum ?? 0).toFixed(1), CT: last.cotaTerrenoJusante, CF: last.cotaFundoJusante, nome: last.jusante });

    return data;
  }, [trechos]);

  const totalExt = trechos.reduce((s, t) => s + t.extensao, 0);
  const ruas = new Set(trechos.map(t => t.nomeRua).filter(Boolean));

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <AppSidebar />
        <main className="flex-1 p-6 overflow-auto">
          <div className="max-w-7xl mx-auto space-y-6">
            <div>
              <h1 className="text-2xl font-bold font-mono">Perfil Longitudinal</h1>
              <p className="text-sm text-muted-foreground font-mono">
                Rede inteira — {trechos.length} trechos | {(totalExt ?? 0).toFixed(0)}m | {ruas.size} ruas
              </p>
            </div>

            {trechos.length === 0 ? (
              <Card>
                <CardContent className="pt-6 text-center space-y-3">
                  <p className="text-muted-foreground font-mono text-sm">Importe dados primeiro na pagina Importar Dados.</p>
                  <Button variant="outline" onClick={() => { loadDemoProject(); toast.success('Dados demo carregados (5 trechos SABESP Santos)'); }} className="font-mono text-xs">
                    Carregar Demo SABESP
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <>
                <div className="grid grid-cols-4 gap-3">
                  {[
                    { label: 'Extensao Total', val: `${(totalExt ?? 0).toFixed(0)}m` },
                    { label: 'CT Max', val: `${(trechos.length > 0 ? Math.max(...trechos.map(t => Math.max(t.cotaTerrenoMontante, t.cotaTerrenoJusante))) : 0).toFixed(2)}m` },
                    { label: 'CF Min', val: `${((() => { const vals = trechos.filter(t => t.cotaFundoJusante !== 0).map(t => Math.min(t.cotaFundoMontante, t.cotaFundoJusante)); return vals.length > 0 ? Math.min(...vals) : 0; })()).toFixed(2)}m` },
                    { label: 'Ruas', val: String(ruas.size) },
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
                    <CardTitle className="text-sm font-mono">Perfil CT + CF</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ResponsiveContainer width="100%" height={500}>
                      <AreaChart data={profileData} margin={{ top: 10, right: 30, left: 10, bottom: 40 }}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                        <XAxis dataKey="dist" tick={{ fontSize: 9, fontFamily: 'monospace' }}
                          label={{ value: 'Distancia (m)', position: 'bottom', fontSize: 11, fontFamily: 'monospace' }} />
                        <YAxis tick={{ fontSize: 10, fontFamily: 'monospace' }} domain={['auto', 'auto']}
                          label={{ value: 'Cota (m)', angle: -90, position: 'insideLeft', fontSize: 11, fontFamily: 'monospace' }} />
                        <Tooltip content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const d = payload[0].payload;
                          return (
                            <div className="bg-white border rounded p-2 shadow font-mono text-xs">
                              <p className="font-bold">{d.nome}</p>
                              <p>Dist: {d.dist}m</p>
                              <p>CT: {(d.CT ?? 0).toFixed(3)}m</p>
                              <p>CF: {(d.CF ?? 0).toFixed(3)}m</p>
                              <p>Prof: {((d.CT - d.CF) ?? 0).toFixed(2)}m</p>
                            </div>
                          );
                        }} />
                        <Legend />
                        <Area type="monotone" dataKey="CT" stroke="#8B7355" fill="#8B7355" fillOpacity={0.1} strokeWidth={2} name="Terreno (CT)" />
                        <Area type="monotone" dataKey="CF" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.15} strokeWidth={2.5} name="Cota Fundo (CF)" />
                      </AreaChart>
                    </ResponsiveContainer>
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
