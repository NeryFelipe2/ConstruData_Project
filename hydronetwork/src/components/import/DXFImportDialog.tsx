/**
 * DXFImportDialog — Dialog de importação DXF com barra de progresso em tempo real
 * Para arquivos grandes (>10MB, 27km+ de rede)
 */
import { useState, useCallback } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { FileUp, Loader2, CheckCircle2, AlertTriangle, X } from 'lucide-react';
import { useDXFImport, type DXFImportResult } from '@/hooks/useDXFImport';
import { toast } from 'sonner';

interface DXFImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImportComplete?: (result: DXFImportResult) => void;
}

export function DXFImportDialog({
  open,
  onOpenChange,
  onImportComplete,
}: DXFImportDialogProps) {
  const [dragOver, setDragOver] = useState(false);
  const { upload, progress, isProcessing, error, result, cancel, reset } = useDXFImport();

  const handleFile = useCallback(async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.dxf')) {
      toast.error('Por favor selecione um arquivo DXF');
      return;
    }

    const fileSizeMB = (file.size / 1024 / 1024).toFixed(2);
    toast.info(`Importando DXF (${fileSizeMB}MB)...`);

    const useStream = file.size > 5 * 1024 * 1024; // Usar streaming se > 5MB
    const result = await upload(file, useStream);

    if (result && onImportComplete) {
      onImportComplete(result);
    }
  }, [upload, onImportComplete]);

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
    if (isProcessing) {
      cancel();
    }
    reset();
    onOpenChange(false);
  }, [isProcessing, cancel, reset, onOpenChange]);

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileUp className="h-5 w-5" />
            Importar DXF
          </DialogTitle>
          <DialogDescription>
            Importe arquivos DXF do ProSaneamento/AutoCAD com XDATA PH_DATTUB/PH_DATIDN
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Área de Drop */}
          {!isProcessing && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              className={`
                border-2 border-dashed rounded-lg p-8 text-center transition-colors
                ${dragOver 
                  ? 'border-blue-500 bg-blue-500/10' 
                  : 'border-muted-foreground/25 hover:border-blue-500/50'
                }
              `}
            >
              <FileUp className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
              <p className="text-sm font-medium mb-2">
                Arraste um arquivo DXF ou clique para selecionar
              </p>
              <p className="text-xs text-muted-foreground">
                Suporta arquivos grandes (27km+ de rede) com progresso em tempo real
              </p>
              <input
                type="file"
                accept=".dxf"
                onChange={onFileSelect}
                className="hidden"
                id="dxf-file-input"
              />
              <Button
                variant="outline"
                className="mt-4"
                onClick={() => document.getElementById('dxf-file-input')?.click()}
              >
                Selecionar Arquivo
              </Button>
            </div>
          )}

          {/* Progresso */}
          {isProcessing && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span className="text-sm font-medium">
                    {progress?.message || 'Processando...'}
                  </span>
                </div>
                <Badge variant="outline">
                  {progress?.percent.toFixed(1)}%
                </Badge>
              </div>

              <Progress value={progress?.percent || 0} className="h-2" />

              <div className="grid grid-cols-3 gap-4 text-center">
                <div className="bg-muted/50 rounded p-2">
                  <div className="text-xs text-muted-foreground">PVs</div>
                  <div className="text-lg font-bold font-mono">
                    {progress?.pvs || 0}
                  </div>
                </div>
                <div className="bg-muted/50 rounded p-2">
                  <div className="text-xs text-muted-foreground">Tubos</div>
                  <div className="text-lg font-bold font-mono">
                    {progress?.tubos || 0}
                  </div>
                </div>
                <div className="bg-muted/50 rounded p-2">
                  <div className="text-xs text-muted-foreground">Tempo</div>
                  <div className="text-lg font-bold font-mono">
                    {progress?.elapsed.toFixed(1) || '0.0'}s
                  </div>
                </div>
              </div>

              <Button
                variant="outline"
                className="w-full"
                onClick={cancel}
                disabled={!isProcessing}
              >
                <X className="h-4 w-4 mr-2" />
                Cancelar
              </Button>
            </div>
          )}

          {/* Erro */}
          {error && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {/* Sucesso */}
          {result && result.ok && (
            <div className="space-y-4">
              <Alert className="border-green-500 bg-green-500/10 text-green-700">
                <CheckCircle2 className="h-4 w-4" />
                <AlertDescription>
                  Importação concluída com sucesso!
                </AlertDescription>
              </Alert>

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-muted/50 rounded p-3">
                  <div className="text-xs text-muted-foreground">PVs</div>
                  <div className="text-2xl font-bold font-mono">
                    {result.pv_count}
                  </div>
                </div>
                <div className="bg-muted/50 rounded p-3">
                  <div className="text-xs text-muted-foreground">Tubos</div>
                  <div className="text-2xl font-bold font-mono">
                    {result.tubo_count}
                  </div>
                </div>
                <div className="bg-muted/50 rounded p-3">
                  <div className="text-xs text-muted-foreground">Trechos</div>
                  <div className="text-2xl font-bold font-mono">
                    {result.trechos.length}
                  </div>
                </div>
                <div className="bg-muted/50 rounded p-3">
                  <div className="text-xs text-muted-foreground">Layers</div>
                  <div className="text-2xl font-bold font-mono">
                    {result.layers.length}
                  </div>
                </div>
              </div>

              {result.errors && result.errors.length > 0 && (
                <Alert variant="destructive">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription>
                    <strong>Erros:</strong>
                    <ul className="mt-2 space-y-1 text-xs">
                      {result.errors.slice(0, 5).map((err, i) => (
                        <li key={i} className="font-mono">{err}</li>
                      ))}
                      {result.errors.length > 5 && (
                        <li className="text-muted-foreground">
                          +{result.errors.length - 5} erros adicionais
                        </li>
                      )}
                    </ul>
                  </AlertDescription>
                </Alert>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          {result && (
            <Button onClick={handleClose}>
              Fechar
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default DXFImportDialog;
