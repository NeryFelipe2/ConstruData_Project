import { useMemo } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertCircle } from "lucide-react";
import { getTrechos } from "@/lib/store";
import type { Trecho } from "@/lib/store";
import { loadDemoProject } from "@/store/useProjectStore";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { MapContainer, TileLayer, CircleMarker, Polyline, Popup, LayerGroup, LayersControl } from "react-leaflet";
import "leaflet/dist/leaflet.css";

function utmToLatLon(x: number, y: number): [number, number] {
  // Simplified UTM Zone 23S -> WGS84 for Santos/SP region
  const lat = -23.5 - (7356000 - y) / 111320;
  const lon = -45.0 - (370000 - x) / (111320 * Math.cos(-23.96 * Math.PI / 180));
  return [lat, lon];
}

interface PVInfo {
  nome: string;
  latLon: [number, number];
  ct: number;
  cf: number;
  hasCota: boolean;
}

interface TrechoLine {
  trecho: Trecho;
  from: [number, number];
  to: [number, number];
  color: string;
  weight: number;
}

function getLineColor(t: Trecho): string {
  const decl = t.declividade ?? 0;
  if (decl === 0 && t.cotaFundoMontante === 0 && t.cotaFundoJusante === 0) return "#9ca3af"; // gray - no data
  if (decl < 0 || (t.cotaFundoMontante > 0 && t.cotaFundoJusante > 0 && t.cotaFundoMontante < t.cotaFundoJusante)) return "#ef4444"; // red - negative
  return "#3b82f6"; // blue - normal
}

function getLineWeight(dn: number): number {
  if (dn >= 300) return 4;
  if (dn >= 200) return 3;
  return 2;
}

export default function MapaRedeEsgoto() {
  const allTrechos = getTrechos();

  const { pvs, lines, center, hasCoords } = useMemo(() => {
    const pvMap = new Map<string, PVInfo>();
    const lineList: TrechoLine[] = [];
    let sumLat = 0, sumLon = 0, count = 0;

    // Build PV map
    allTrechos.forEach(t => {
      if (t.coordX && t.coordY) {
        const ll = utmToLatLon(t.coordX, t.coordY);
        pvMap.set(t.montante, {
          nome: t.montante, latLon: ll,
          ct: t.cotaTerrenoMontante, cf: t.cotaFundoMontante,
          hasCota: t.cotaTerrenoMontante !== 0 || t.cotaFundoMontante !== 0,
        });
        sumLat += ll[0]; sumLon += ll[1]; count++;
      }
      if (t.coordXJusante && t.coordYJusante) {
        const ll = utmToLatLon(t.coordXJusante, t.coordYJusante);
        pvMap.set(t.jusante, {
          nome: t.jusante, latLon: ll,
          ct: t.cotaTerrenoJusante, cf: t.cotaFundoJusante,
          hasCota: t.cotaTerrenoJusante !== 0 || t.cotaFundoJusante !== 0,
        });
        sumLat += ll[0]; sumLon += ll[1]; count++;
      }
    });

    // Build lines
    allTrechos.forEach(t => {
      const pvFrom = pvMap.get(t.montante);
      const pvTo = pvMap.get(t.jusante);
      if (pvFrom && pvTo) {
        lineList.push({
          trecho: t,
          from: pvFrom.latLon,
          to: pvTo.latLon,
          color: getLineColor(t),
          weight: getLineWeight(t.dn),
        });
      }
    });

    const centerPt: [number, number] = count > 0
      ? [sumLat / count, sumLon / count]
      : [-23.96, -46.33]; // Santos fallback

    return {
      pvs: Array.from(pvMap.values()),
      lines: lineList,
      center: centerPt,
      hasCoords: count > 0,
    };
  }, [allTrechos]);

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <AppSidebar />
        <main className="flex-1 p-6 overflow-auto">
          <div className="max-w-7xl mx-auto space-y-6">
            <div className="flex justify-between items-center">
              <div>
                <h1 className="text-2xl font-bold font-mono">Mapa da Rede de Esgoto</h1>
                <p className="text-sm text-muted-foreground font-mono">
                  {allTrechos.length} trechos | {pvs.length} PVs | Leaflet + OpenStreetMap
                </p>
              </div>
              <div className="flex gap-2">
                <Badge className="bg-blue-100 text-blue-800 font-mono text-[10px]">Decl. normal</Badge>
                <Badge className="bg-red-100 text-red-800 font-mono text-[10px]">Decl. negativa</Badge>
                <Badge className="bg-gray-100 text-gray-800 font-mono text-[10px]">Sem dados</Badge>
                <Badge className="bg-green-100 text-green-800 font-mono text-[10px]">PV c/ cota</Badge>
                <Badge className="bg-yellow-100 text-yellow-800 font-mono text-[10px]">PV s/ cota</Badge>
              </div>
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
            ) : !hasCoords ? (
              <Card>
                <CardContent className="pt-6">
                  <div className="text-center py-12">
                    <AlertCircle className="h-12 w-12 mx-auto mb-4 text-yellow-500" />
                    <p className="text-lg font-mono font-medium">Sem coordenadas UTM</p>
                    <p className="text-sm text-muted-foreground font-mono mt-1">
                      Os trechos importados nao possuem coordenadas (coordX/coordY). Importe via DXF com XDATA.
                    </p>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className="p-0">
                  <div style={{ height: "calc(100vh - 200px)", minHeight: 500 }}>
                    <MapContainer
                      center={center}
                      zoom={16}
                      style={{ height: "100%", width: "100%" }}
                      className="rounded-lg"
                    >
                      <TileLayer
                        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                      />

                      <LayersControl position="topright">
                        <LayersControl.Overlay checked name="Tubos">
                          <LayerGroup>
                            {lines.map((line, i) => (
                              <Polyline
                                key={`line-${i}`}
                                positions={[line.from, line.to]}
                                pathOptions={{ color: line.color, weight: line.weight, opacity: 0.8 }}
                              >
                                <Popup>
                                  <div className="font-mono text-xs space-y-1">
                                    <p className="font-bold">{line.trecho.montante} &rarr; {line.trecho.jusante}</p>
                                    <p>Rua: {line.trecho.nomeRua || "-"}</p>
                                    <p>Ext: {(line.trecho.extensao ?? 0).toFixed(1)}m | DN: {line.trecho.dn}mm</p>
                                    <p>Material: {line.trecho.material}</p>
                                    <p>CF Mont: {(line.trecho.cotaFundoMontante ?? 0).toFixed(3)} | CF Jus: {(line.trecho.cotaFundoJusante ?? 0).toFixed(3)}</p>
                                    <p>Decl: {((line.trecho.declividade * 1000) ?? 0).toFixed(2)} mm/m</p>
                                  </div>
                                </Popup>
                              </Polyline>
                            ))}
                          </LayerGroup>
                        </LayersControl.Overlay>

                        <LayersControl.Overlay checked name="PVs">
                          <LayerGroup>
                            {pvs.map((pv, i) => (
                              <CircleMarker
                                key={`pv-${i}`}
                                center={pv.latLon}
                                radius={5}
                                pathOptions={{
                                  color: pv.hasCota ? "#16a34a" : "#eab308",
                                  fillColor: pv.hasCota ? "#22c55e" : "#facc15",
                                  fillOpacity: 0.8,
                                  weight: 2,
                                }}
                              >
                                <Popup>
                                  <div className="font-mono text-xs space-y-1">
                                    <p className="font-bold">{pv.nome}</p>
                                    <p>CT: {pv.ct !== 0 ? (pv.ct ?? 0).toFixed(3) : "-"}</p>
                                    <p>CF: {pv.cf !== 0 ? (pv.cf ?? 0).toFixed(3) : "-"}</p>
                                    <p>Prof: {pv.ct !== 0 && pv.cf !== 0 ? ((pv.ct - pv.cf) ?? 0).toFixed(2) : "-"}m</p>
                                  </div>
                                </Popup>
                              </CircleMarker>
                            ))}
                          </LayerGroup>
                        </LayersControl.Overlay>
                      </LayersControl>
                    </MapContainer>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </main>
      </div>
    </SidebarProvider>
  );
}
