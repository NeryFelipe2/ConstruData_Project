/**
 * UniversalImportDialog — Dialog de importação CAD/GIS universal
 * 
 * Formatos suportados:
 * - DXF (AutoCAD, Civil 3D)
 * - DWG (via conversor)
 * - LandXML (Civil 3D, Topografia)
 * - Shapefile (QGIS, ArcGIS)
 * - GeoPackage (QGIS)
 * - KML/KMZ (Google Earth, Global Mapper)
 * - GPX (GPS)
 * - IFC (BIM - futuro)
 */
import { useState, useCallback, useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Upload, FileUp, AlertTriangle, CheckCircle2, Download,
  HelpCircle, Layers, Map, Box, Globe, Activity,
} from 'lucide-react';
import { toast } from 'sonner';

interface UniversalImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImportComplete?: (result: any) => void;
}

const FORMATOS = [
  {
    id: 'dxf',
    nome: 'DXF',
    descricao: 'AutoCAD, Civil 3D',
    icon: FileUp,
    accept: '.dxf',
    cor: 'text-blue-500',
  },
  {
    id: 'dwg',
    nome: 'DWG',
    descricao: 'AutoCAD (requer conversão)',
    icon: FileUp,
    accept: '.dwg',
    cor: 'text-blue-600',
  },
  {
    id: 'landxml',
    nome: 'LandXML',
    descricao: 'Civil 3D, Topografia',
    icon: Map,
    accept: '.xml,.landxml',
    cor: 'text-green-500',
  },
  {
    id: 'shp',
    nome: 'Shapefile',
    descricao: 'QGIS, ArcGIS',
    icon: Layers,
    accept: '.shp',
    cor: 'text-orange-500',
  },
  {
    id: 'gpkg',
    nome: 'GeoPackage',
    descricao: 'QGIS',
    icon: Box,
    accept: '.gpkg',
    cor: 'text-purple-500',
  },
  {
    id: 'kml',
    nome: 'KML/KMZ',
    descricao: 'Google Earth, Global Mapper',
    icon: Globe,
    accept: '.kml,.kmz',
    cor: 'text-red-500',
  },
];

export function UniversalImportDialog({
  open,
  onOpenChange,
  onImportComplete,
}: UniversalImportDialogProps) {
  const [dragOver, setDragOver] = useState(false);
  const [selectedFormat, setSelectedFormat] = useState<string>('dxf');
  const [isImporting, setIsImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [importStatus, setImportStatus] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(async (file: File) => {
    setIsImporting(true);
    setProgress(0);
    
    // Simular progresso
    const progressInterval = setInterval(() => {
      setProgress(prev => Math.min(prev + 10, 90));
    }, 200);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('format', selectedFormat);

      const response = await fetch('http://localhost:5001/api/importar_cad_gis', {
        method: 'POST',
        body: formData,
      });

      clearInterval(progressInterval);
      setProgress(100);

      if (!response.ok) {
        throw new Error('Erro na importação');
      }

      const result = await response.json();
      
      setImportStatus('✅ Importação concluída!');
      toast.success(`Importado: ${result.trechos?.length || 0} trechos, ${result.pvs?.length || 0} PVs`);
      
      if (onImportComplete) {
        onImportComplete(result);
      }

      setTimeout(() => {
        onOpenChange(false);
        setImportStatus('');
      }, 1500);

    } catch (err) {
      clearInterval(progressInterval);
      const errorMsg = err instanceof Error ? err.message : 'Erro desconhecido';
      setImportStatus(`❌ Erro: ${errorMsg}`);
      toast.error(`Erro na importação: ${errorMsg}`);
    } finally {
      setIsImporting(false);
    }
  }, [selectedFormat, onImportComplete, onOpenChange]);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);

    const file = e.dataTransfer.files[0];
    if (file) {
      handleFile(file);
    }
  }, [handleFile]);

  const onFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFile(file);
    }
  }, [handleFile]);

  const handleClose = useCallback(() => {
    if (!isImporting) {
      onOpenChange(false);
      setImportStatus('');
      setProgress(0);
    }
  }, [isImporting, onOpenChange]);

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5" />
            Importação CAD/GIS Universal
          </DialogTitle>
          <DialogDescription>
            Importe arquivos de AutoCAD, Civil 3D, QGIS, Global Mapper e mais
          </DialogDescription>
        </DialogHeader>

        <Tabs value={selectedFormat} onValueChange={setSelectedFormat}>
          <TabsList className="grid grid-cols-3 h-auto">
            {FORMATOS.map((fmt) => (
              <TabsTrigger key={fmt.id} value={fmt.id} className="text-xs flex flex-col items-center py-2">
                <fmt.icon className={`h-4 w-4 mb-1 ${fmt.cor}`} />
                {fmt.nome}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value={selectedFormat} className="space-y-4 mt-4">
            {/* Informações do formato */}
            {(() => {
              const fmt = FORMATOS.find(f => f.id === selectedFormat);
              return fmt ? (
                <Alert>
                  <HelpCircle className="h-4 w-4" />
                  <AlertDescription>
                    <strong>{fmt.nome}</strong> — {fmt.descricao}
                    {selectedFormat === 'dwg' && (
                      <div className="mt-2 text-xs">
                        ⚠️ DWG requer conversão prévia para DXF. Use o{' '}
                        <a
                          href="https://www.opendesign.com/guestfiles/oda_file_converter"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-500 underline"
                        >
                          ODA File Converter
                        </a>
                      </div>
                    )}
                  </AlertDescription>
                </Alert>
              ) : null;
            })()}

            {/* Área de Drop */}
            {!isImporting ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={onDrop}
                className={`
                  border-2 border-dashed rounded-lg p-12 text-center transition-colors
                  ${dragOver 
                    ? 'border-blue-500 bg-blue-500/10' 
                    : 'border-muted-foreground/25 hover:border-blue-500/50'
                  }
                `}
              >
                <Upload className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                <p className="text-sm font-medium mb-2">
                  Arraste um arquivo {selectedFormat.toUpperCase()} ou clique para selecionar
                </p>
                <p className="text-xs text-muted-foreground mb-4">
                  {FORMATOS.find(f => f.id === selectedFormat)?.accept}
                </p>
                <input
                  type="file"
                  accept={FORMATOS.find(f => f.id === selectedFormat)?.accept}
                  onChange={onFileSelect}
                  className="hidden"
                  id="cad-gis-file-input"
                />
                <Button
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Selecionar Arquivo
                </Button>
              </div>
            ) : (
              <Card>
                <CardContent className="pt-6 space-y-4">
                  <div className="flex items-center gap-2">
                    {progress < 100 ? (
                      <Activity className="h-4 w-4 animate-spin text-blue-500" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 text-green-500" />
                    )}
                    <span className="text-sm font-medium">{importStatus || 'Importando...'}</span>
                  </div>
                  <Progress value={progress} className="h-2" />
                  {progress >= 100 && (
                    <p className="text-xs text-green-600">
                      ✅ Importação concluída com sucesso!
                    </p>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Formatos suportados */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Formatos suportados:</p>
              <div className="flex flex-wrap gap-2">
                {FORMATOS.map((fmt) => (
                  <Badge key={fmt.id} variant="outline" className="text-xs">
                    <fmt.icon className={`h-3 w-3 mr-1 ${fmt.cor}`} />
                    {fmt.nome}
                  </Badge>
                ))}
              </div>
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose} disabled={isImporting}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default UniversalImportDialog;
