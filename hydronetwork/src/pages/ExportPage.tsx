import { useState } from 'react';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useProjectStore } from '@/store/useProjectStore';
import { useProcessingLog } from '@/hooks/useProcessingLog';
import { exportarExcel, exportarHTML } from '@/lib/engines/excelExport';
import { exportShapefile, exportGeoJSON, exportCSVGIS } from '@/lib/engines/shapefileExport';
import { toast } from 'sonner';
import { FileSpreadsheet, FileText, Globe, Download, AlertCircle, Layers,MapIcon } from 'lucide-react';

const ExportPage = () => {
  const { trechosCalculados, dadosBrutos, resumo, config } = useProjectStore();
  const { logs } = useProcessingLog();
  const hasCalcs = trechosCalculados.length > 0 && resumo;
  const hasData = dadosBrutos.length > 0;
  const trechos = trechosCalculados.length > 0 ? trechosCalculados : dadosBrutos;
  const [exporting, setExporting] = useState(false);

  const handleExcel = () => {
    if (!resumo) return;
    exportarExcel(trechosCalculados, resumo, config);
    toast.success('Excel exportado!');
  };

  const handleHTML = () => {
    if (!resumo) return;
    exportarHTML(trechosCalculados, resumo, config, logs);
    toast.success('HTML Dashboard exportado!');
  };

  const handleGeoJSON = () => {
    exportGeoJSON(trechos);
    toast.success('GeoJSON exportado!');
  };

  const handleSHP = async () => {
    setExporting(true);
    try {
      await exportShapefile(trechos);
      toast.success('Shapefile (ZIP) exportado! Abra no QGIS.');
    } catch {
      toast.error('Erro SHP. Exportando GeoJSON...');
      exportGeoJSON(trechos);
    }
    setExporting(false);
  };

  const handleCSV = () => {
    exportCSVGIS(trechos);
    toast.success('CSV GIS exportado!');
  };

  return (
    <SidebarLayout title="Exportação">
      <div className="max-w-4xl mx-auto space-y-6">
        {!hasData && (
          <Card className="p-4 border-amber-500/30 bg-amber-500/5">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600" />
              <span className="font-mono text-xs text-amber-700">
                Importe dados antes de exportar.
              </span>
            </div>
          </Card>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* SHP - DESTAQUE */}
          <Card className="border-primary/40 bg-primary/5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 font-mono text-sm">
                <Layers className="w-5 h-5 text-primary" /> Shapefile (.shp)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-muted-foreground font-mono">
                ZIP com .shp + .dbf + .shx + .prj. Abre direto no QGIS, ArcGIS, Google Earth Pro.
              </p>
              <Button onClick={handleSHP} disabled={!hasData || exporting} className="w-full font-mono text-xs gap-1.5 sabesp-gradient border-0 text-white">
                <Download className="w-3.5 h-3.5" /> {exporting ? 'Gerando...' : 'Exportar SHP'}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 font-mono text-sm">
                <Globe className="w-5 h-5" /> GeoJSON
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-muted-foreground font-mono">
                Formato universal GIS. PVs (pontos) + Trechos (linhas) com todos os atributos.
              </p>
              <Button onClick={handleGeoJSON} disabled={!hasData} className="w-full font-mono text-xs gap-1.5">
                <Download className="w-3.5 h-3.5" /> Exportar GeoJSON
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 font-mono text-sm">
                <FileSpreadsheet className="w-5 h-5" /> Excel (.xlsx)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-muted-foreground font-mono">
                6 abas: Dados, Quantitativos, Custos, Cronograma, Resumo, Parâmetros.
              </p>
              <Button onClick={handleExcel} disabled={!hasCalcs} className="w-full font-mono text-xs gap-1.5">
                <Download className="w-3.5 h-3.5" /> Exportar Excel
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 font-mono text-sm">
                <FileText className="w-5 h-5" /> HTML Dashboard
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-muted-foreground font-mono">
                Arquivo auto-contido com tabelas, resumo e logs. Abre no navegador.
              </p>
              <Button onClick={handleHTML} disabled={!hasCalcs} className="w-full font-mono text-xs gap-1.5">
                <Download className="w-3.5 h-3.5" /> Exportar HTML
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 font-mono text-sm">
                <MapIcon className="w-5 h-5" /> CSV GIS
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-muted-foreground font-mono">
                CSV com coordenadas para importar no QGIS como camada delimitada.
              </p>
              <Button onClick={handleCSV} disabled={!hasData} className="w-full font-mono text-xs gap-1.5">
                <Download className="w-3.5 h-3.5" /> Exportar CSV GIS
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </SidebarLayout>
  );
};

export default ExportPage;
