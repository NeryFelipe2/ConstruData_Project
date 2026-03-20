import { useState } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Download, FileText, Copy, Globe, FileSpreadsheet, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { getTrechos } from "@/lib/store";
import type { Trecho } from "@/lib/store";
import { loadDemoProject } from "@/store/useProjectStore";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

type FilterMode = "todos" | "com_cota" | "sem_cota";

function applyFilter(trechos: Trecho[], filter: FilterMode): Trecho[] {
  if (filter === "com_cota") return trechos.filter(t => t.cotaTerrenoMontante !== 0 || t.cotaFundoMontante !== 0);
  if (filter === "sem_cota") return trechos.filter(t => t.cotaTerrenoMontante === 0 && t.cotaFundoMontante === 0);
  return trechos;
}

function buildGeoJSON(trechos: Trecho[]): string {
  const features = trechos.map(t => {
    const hasCoords = t.coordX && t.coordY && t.coordXJusante && t.coordYJusante;
    const geometry = hasCoords
      ? { type: "LineString" as const, coordinates: [[t.coordX!, t.coordY!], [t.coordXJusante!, t.coordYJusante!]] }
      : { type: "Point" as const, coordinates: [0, 0] };

    return {
      type: "Feature" as const,
      geometry,
      properties: {
        id: t.id || `${t.montante}-${t.jusante}`,
        montante: t.montante,
        jusante: t.jusante,
        extensao: t.extensao,
        dn: t.dn,
        material: t.material,
        cotaTerrenoMontante: t.cotaTerrenoMontante,
        cotaTerrenoJusante: t.cotaTerrenoJusante,
        cotaFundoMontante: t.cotaFundoMontante,
        cotaFundoJusante: t.cotaFundoJusante,
        profundidade: t.profundidade,
        declividade: t.declividade,
        nomeRua: t.nomeRua,
      },
    };
  });

  // Add PV points (unique montante/jusante)
  const pvSet = new Map<string, { x: number; y: number; ct: number; cf: number }>();
  trechos.forEach(t => {
    if (t.coordX && t.coordY) {
      pvSet.set(t.montante, { x: t.coordX, y: t.coordY, ct: t.cotaTerrenoMontante, cf: t.cotaFundoMontante });
    }
    if (t.coordXJusante && t.coordYJusante) {
      pvSet.set(t.jusante, { x: t.coordXJusante, y: t.coordYJusante, ct: t.cotaTerrenoJusante, cf: t.cotaFundoJusante });
    }
  });

  pvSet.forEach((pv, nome) => {
    features.push({
      type: "Feature",
      geometry: { type: "Point" as const, coordinates: [pv.x, pv.y] },
      properties: {
        id: nome,
        montante: nome,
        jusante: "",
        extensao: 0,
        dn: 0,
        material: "",
        cotaTerrenoMontante: pv.ct,
        cotaTerrenoJusante: 0,
        cotaFundoMontante: pv.cf,
        cotaFundoJusante: 0,
        profundidade: pv.ct - pv.cf,
        declividade: 0,
        nomeRua: "",
      },
    });
  });

  return JSON.stringify({
    type: "FeatureCollection",
    crs: { type: "name", properties: { name: "urn:ogc:def:crs:EPSG::31983" } },
    features,
  }, null, 2);
}

function buildCSV(trechos: Trecho[]): string {
  const BOM = "\uFEFF";
  const headers = ["ID", "Montante", "Jusante", "Extensao_m", "DN_mm", "Material",
    "CT_Mont", "CT_Jus", "CF_Mont", "CF_Jus", "Prof_m", "Decl", "Rua",
    "X_Mont", "Y_Mont", "X_Jus", "Y_Jus"];
  const rows = trechos.map(t => [
    t.id || `${t.montante}-${t.jusante}`,
    t.montante, t.jusante,
    (t.extensao ?? 0).toFixed(2), t.dn.toString(), t.material,
    (t.cotaTerrenoMontante ?? 0).toFixed(3), (t.cotaTerrenoJusante ?? 0).toFixed(3),
    (t.cotaFundoMontante ?? 0).toFixed(3), (t.cotaFundoJusante ?? 0).toFixed(3),
    (t.profundidade ?? 0).toFixed(2), (t.declividade ?? 0).toFixed(6), t.nomeRua,
    (t.coordX ?? 0).toFixed(3), (t.coordY ?? 0).toFixed(3),
    (t.coordXJusante ?? 0).toFixed(3), (t.coordYJusante ?? 0).toFixed(3),
  ].join(";"));

  return BOM + [headers.join(";"), ...rows].join("\n");
}

function downloadBlob(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function ExportarDados() {
  const [filter, setFilter] = useState<FilterMode>("todos");
  const allTrechos = getTrechos();
  const trechos = applyFilter(allTrechos, filter);

  const handleExportGeoJSON = () => {
    if (trechos.length === 0) { toast.error("Nenhum trecho para exportar"); return; }
    const json = buildGeoJSON(trechos);
    downloadBlob(json, `rede_esgoto_${trechos.length}t.geojson`, "application/geo+json");
    toast.success(`GeoJSON exportado: ${trechos.length} trechos`);
  };

  const handleExportCSV = () => {
    if (trechos.length === 0) { toast.error("Nenhum trecho para exportar"); return; }
    const csv = buildCSV(trechos);
    downloadBlob(csv, `rede_esgoto_${trechos.length}t.csv`, "text/csv;charset=utf-8");
    toast.success(`CSV exportado: ${trechos.length} trechos`);
  };

  const handleCopyClipboard = async () => {
    if (trechos.length === 0) { toast.error("Nenhum trecho para copiar"); return; }
    const csv = buildCSV(trechos);
    try {
      await navigator.clipboard.writeText(csv);
      toast.success(`${trechos.length} trechos copiados para a area de transferencia`);
    } catch {
      toast.error("Falha ao copiar para clipboard");
    }
  };

  const comCota = allTrechos.filter(t => t.cotaTerrenoMontante !== 0 || t.cotaFundoMontante !== 0).length;
  const semCota = allTrechos.length - comCota;

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <AppSidebar />
        <main className="flex-1 p-6 overflow-auto">
          <div className="max-w-6xl mx-auto space-y-6">
            <div>
              <h1 className="text-2xl font-bold font-mono">Exportar Dados</h1>
              <p className="text-muted-foreground font-mono text-sm">
                Exporte a rede de esgoto em GeoJSON, CSV ou copie para a area de transferencia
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
                {/* Filter + stats */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-mono">Filtro de Exportacao</CardTitle>
                    <CardDescription className="font-mono text-xs">
                      {allTrechos.length} trechos total | {comCota} com cota | {semCota} sem cota
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-4">
                      <Select value={filter} onValueChange={(v) => setFilter(v as FilterMode)}>
                        <SelectTrigger className="w-48 font-mono text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="todos" className="font-mono text-xs">Todos ({allTrechos.length})</SelectItem>
                          <SelectItem value="com_cota" className="font-mono text-xs">Com cota ({comCota})</SelectItem>
                          <SelectItem value="sem_cota" className="font-mono text-xs">Sem cota ({semCota})</SelectItem>
                        </SelectContent>
                      </Select>
                      <Badge variant="outline" className="font-mono text-xs">
                        {trechos.length} trechos selecionados
                      </Badge>
                    </div>
                  </CardContent>
                </Card>

                {/* Export buttons */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  <Card className="cursor-pointer hover:border-blue-300 transition-colors" onClick={handleExportGeoJSON}>
                    <CardContent className="pt-6">
                      <div className="flex items-center gap-4">
                        <div className="h-12 w-12 rounded-lg bg-blue-100 flex items-center justify-center">
                          <Globe className="h-6 w-6 text-blue-600" />
                        </div>
                        <div>
                          <p className="font-mono font-medium text-sm">GeoJSON</p>
                          <p className="font-mono text-xs text-muted-foreground">
                            FeatureCollection EPSG:31983
                          </p>
                        </div>
                      </div>
                      <Button className="w-full mt-4 font-mono text-xs" variant="outline">
                        <Download className="h-3 w-3 mr-2" /> Baixar .geojson
                      </Button>
                    </CardContent>
                  </Card>

                  <Card className="cursor-pointer hover:border-green-300 transition-colors" onClick={handleExportCSV}>
                    <CardContent className="pt-6">
                      <div className="flex items-center gap-4">
                        <div className="h-12 w-12 rounded-lg bg-green-100 flex items-center justify-center">
                          <FileText className="h-6 w-6 text-green-600" />
                        </div>
                        <div>
                          <p className="font-mono font-medium text-sm">CSV</p>
                          <p className="font-mono text-xs text-muted-foreground">
                            Ponto-e-virgula, UTF-8 BOM
                          </p>
                        </div>
                      </div>
                      <Button className="w-full mt-4 font-mono text-xs" variant="outline">
                        <Download className="h-3 w-3 mr-2" /> Baixar .csv
                      </Button>
                    </CardContent>
                  </Card>

                  <Card className="cursor-pointer hover:border-purple-300 transition-colors" onClick={handleCopyClipboard}>
                    <CardContent className="pt-6">
                      <div className="flex items-center gap-4">
                        <div className="h-12 w-12 rounded-lg bg-purple-100 flex items-center justify-center">
                          <Copy className="h-6 w-6 text-purple-600" />
                        </div>
                        <div>
                          <p className="font-mono font-medium text-sm">Clipboard</p>
                          <p className="font-mono text-xs text-muted-foreground">
                            Copiar CSV para area de transferencia
                          </p>
                        </div>
                      </div>
                      <Button className="w-full mt-4 font-mono text-xs" variant="outline">
                        <Copy className="h-3 w-3 mr-2" /> Copiar
                      </Button>
                    </CardContent>
                  </Card>
                </div>

                {/* Backend download links */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-mono flex items-center gap-2">
                      <FileSpreadsheet className="h-4 w-4" />
                      Downloads do Backend
                    </CardTitle>
                    <CardDescription className="font-mono text-xs">
                      Arquivos gerados pelo servidor (se disponivel)
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex gap-2">
                      <a href={`${API_URL}/api/download/csv`} target="_blank" rel="noopener noreferrer">
                        <Button variant="outline" className="font-mono text-xs">
                          <Download className="h-3 w-3 mr-1" /> CSV (Backend)
                        </Button>
                      </a>
                      <a href={`${API_URL}/api/download/xlsx`} target="_blank" rel="noopener noreferrer">
                        <Button variant="outline" className="font-mono text-xs">
                          <FileSpreadsheet className="h-3 w-3 mr-1" /> XLSX (Backend)
                        </Button>
                      </a>
                    </div>
                  </CardContent>
                </Card>

                {/* Preview table */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-mono">
                      Preview ({trechos.length} trechos)
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="max-h-80 overflow-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            {["ID", "Montante", "Jusante", "Ext (m)", "DN", "CT Mont", "CF Mont", "Rua"].map(h => (
                              <TableHead key={h} className="font-mono text-[10px] px-2">{h}</TableHead>
                            ))}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {trechos.slice(0, 30).map((t, i) => (
                            <TableRow key={i}>
                              <TableCell className="font-mono text-[10px] px-2">{t.id || i + 1}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">{t.montante}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">{t.jusante}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">{(t.extensao ?? 0).toFixed(1)}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">{t.dn}</TableCell>
                              <TableCell className="font-mono text-[10px] px-2">
                                {t.cotaTerrenoMontante !== 0 ? (t.cotaTerrenoMontante ?? 0).toFixed(3) : <span className="text-yellow-500">-</span>}
                              </TableCell>
                              <TableCell className="font-mono text-[10px] px-2">
                                {t.cotaFundoMontante !== 0 ? (t.cotaFundoMontante ?? 0).toFixed(3) : <span className="text-yellow-500">-</span>}
                              </TableCell>
                              <TableCell className="font-mono text-[10px] px-2 truncate max-w-[120px]">{t.nomeRua}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                      {trechos.length > 30 && (
                        <p className="text-xs text-muted-foreground font-mono mt-2 text-center">
                          Mostrando 30 de {trechos.length} trechos
                        </p>
                      )}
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
