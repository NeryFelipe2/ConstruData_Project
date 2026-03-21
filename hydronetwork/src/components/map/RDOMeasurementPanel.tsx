/**
 * RDOMeasurementPanel — Painel de medição de obra integrado ao RDO
 * 
 * Permite:
 * - Selecionar trechos para medição
 * - Informar percentual executado
 * - Adicionar fotos e observações
 * - Exportar para RDO
 * 
 * Integração com:
 * - Cronograma (tarefas vinculadas)
 * - Mapa (highlight de trechos)
 * - RDO (exportação de medição)
 */
import { useState, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import {
  CheckCircle2,
  Clock,
  Download,
  MapPin,
  Camera,
  FileText,
  Trash2,
  Plus,
  Activity,
  Ruler,
  Percent,
} from 'lucide-react';
import { toast } from 'sonner';
import type { RawTrecho, TrechoCalculado } from '@/types/core';

export interface RDOMeasurement {
  trechoId: string;
  trechoNome: string;
  extensaoTotal: number;
  extensaoExecutada: number;
  percentualExecutado: number;
  dataInicio?: string;
  dataFim?: string;
  observacoes?: string;
  fotos?: string[];
  statusExec: 'pendente' | 'em_andamento' | 'concluido' | 'paralisado';
}

export interface RDOMeasurementPanelProps {
  trechosSelecionados: (RawTrecho | TrechoCalculado)[];
  onAddMeasurement: (measurement: RDOMeasurement) => void;
  onUpdateMeasurement: (measurement: RDOMeasurement) => void;
  onRemoveMeasurement: (trechoId: string) => void;
  measurements: RDOMeasurement[];
  onClose: () => void;
}

const STATUS_EXEC_LABELS: Record<string, string> = {
  pendente: 'Pendente',
  em_andamento: 'Em Andamento',
  concluido: 'Concluído',
  paralisado: 'Paralisado',
};

const STATUS_EXEC_CORES: Record<string, string> = {
  pendente: 'bg-gray-500',
  em_andamento: 'bg-blue-500',
  concluido: 'bg-green-500',
  paralisado: 'bg-red-500',
};

export function RDOMeasurementPanel({
  trechosSelecionados,
  onAddMeasurement,
  onUpdateMeasurement,
  onRemoveMeasurement,
  measurements,
  onClose,
}: RDOMeasurementPanelProps) {
  const [activeTab, setActiveTab] = useState<'lista' | 'adicionar' | 'exportar'>('lista');
  const [editingMeasurement, setEditingMeasurement] = useState<RDOMeasurement | null>(null);

  // Estatísticas de medição
  const stats = useMemo(() => {
    const totalTrechos = measurements.length;
    const totalExtensao = measurements.reduce((acc, m) => acc + m.extensaoTotal, 0);
    const totalExecutado = measurements.reduce((acc, m) => acc + m.extensaoExecutada, 0);
    const percentualGeral = totalExtensao > 0 ? (totalExecutado / totalExtensao) * 100 : 0;
    
    const concluidos = measurements.filter(m => m.statusExec === 'concluido').length;
    const emAndamento = measurements.filter(m => m.statusExec === 'em_andamento').length;
    const pendentes = measurements.filter(m => m.statusExec === 'pendente').length;
    
    return {
      totalTrechos,
      totalExtensao,
      totalExecutado,
      percentualGeral,
      concluidos,
      emAndamento,
      pendentes,
    };
  }, [measurements]);

  // Adicionar trecho à medição
  const handleAddTrecho = useCallback((trecho: RawTrecho | TrechoCalculado) => {
    const existing = measurements.find(m => m.trechoId === (trecho.id || `${trecho.montante}-${trecho.jusante}`));
    
    if (existing) {
      toast.warning('Trecho já adicionado à medição');
      return;
    }
    
    const extensao = trecho.extensao || 0;
    const measurement: RDOMeasurement = {
      trechoId: trecho.id || `${trecho.montante}-${trecho.jusante}`,
      trechoNome: `${trecho.montante} → ${trecho.jusante}`,
      extensaoTotal: extensao,
      extensaoExecutada: 0,
      percentualExecutado: 0,
      statusExec: 'pendente',
    };
    
    onAddMeasurement(measurement);
    toast.success('Trecho adicionado à medição');
  }, [measurements, onAddMeasurement]);

  // Atualizar medição
  const handleUpdateMeasurement = useCallback((updated: RDOMeasurement) => {
    // Calcular extensão executada baseada no percentual
    const extensaoExecutada = (updated.percentualExecutado / 100) * updated.extensaoTotal;
    const updatedWithCalc = {
      ...updated,
      extensaoExecutada: Math.round(extensaoExecutada * 100) / 100,
    };
    
    onUpdateMeasurement(updatedWithCalc);
  }, [onUpdateMeasurement]);

  // Exportar para RDO
  const handleExportToRDO = useCallback(() => {
    const rdoData = {
      data: new Date().toISOString().slice(0, 10),
      tipo: 'Medição de Obra',
      trechos: measurements.map(m => ({
        id: m.trechoId,
        nome: m.trechoNome,
        extensao_total: m.extensaoTotal,
        extensao_executada: m.extensaoExecutada,
        percentual: m.percentualExecutado,
        status: m.statusExec,
      })),
      resumo: {
        total_trechos: stats.totalTrechos,
        total_extensao: stats.totalExtensao,
        total_executado: stats.totalExecutado,
        percentual_geral: stats.percentualGeral,
      },
    };
    
    // Copiar para clipboard
    navigator.clipboard.writeText(JSON.stringify(rdoData, null, 2));
    toast.success('Medição copiada para clipboard! Cole no RDO');
    
    // Ou baixar como JSON
    const blob = new Blob([JSON.stringify(rdoData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `medicao_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    
    toast.success('Arquivo de medição baixado');
  }, [measurements, stats]);

  return (
    <Card className="w-96 shadow-lg border-2">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Ruler className="h-4 w-4" />
            Medição RDO
          </CardTitle>
          <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={onClose}>
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Stats */}
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-muted/50 rounded p-2 text-center">
            <div className="text-xs text-muted-foreground">Total</div>
            <div className="text-lg font-bold">{stats.totalTrechos}</div>
            <div className="text-[10px] text-muted-foreground">{stats.totalExtensao.toFixed(0)}m</div>
          </div>
          <div className="bg-muted/50 rounded p-2 text-center">
            <div className="text-xs text-muted-foreground">Executado</div>
            <div className="text-lg font-bold text-green-600">{stats.percentualGeral.toFixed(1)}%</div>
            <div className="text-[10px] text-muted-foreground">{stats.totalExecutado.toFixed(0)}m</div>
          </div>
        </div>

        {/* Progresso Geral */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Progresso Geral</span>
            <span className="font-mono">{stats.percentualGeral.toFixed(1)}%</span>
          </div>
          <Progress value={stats.percentualGeral} className="h-2" />
        </div>

        {/* Status Badges */}
        <div className="flex gap-2">
          <Badge variant="outline" className="text-xs">
            <CheckCircle2 className="h-3 w-3 mr-1 text-green-500" />
            {stats.concluidos}
          </Badge>
          <Badge variant="outline" className="text-xs">
            <Clock className="h-3 w-3 mr-1 text-blue-500" />
            {stats.emAndamento}
          </Badge>
          <Badge variant="outline" className="text-xs">
            <Activity className="h-3 w-3 mr-1 text-gray-500" />
            {stats.pendentes}
          </Badge>
        </div>

        <Separator />

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="w-full">
            <TabsTrigger value="lista" className="flex-1 text-xs">Lista</TabsTrigger>
            <TabsTrigger value="adicionar" className="flex-1 text-xs">Adicionar</TabsTrigger>
            <TabsTrigger value="exportar" className="flex-1 text-xs">Exportar</TabsTrigger>
          </TabsList>

          <TabsContent value="lista" className="space-y-2 mt-2">
            <ScrollArea className="h-64">
              <div className="space-y-2">
                {measurements.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground text-xs">
                    <MapPin className="h-8 w-8 mx-auto mb-2 opacity-50" />
                    <p>Nenhuma medição adicionada</p>
                    <p>Selecione trechos no mapa</p>
                  </div>
                ) : (
                  measurements.map((m) => (
                    <div
                      key={m.trechoId}
                      className="border rounded p-2 space-y-2 hover:bg-muted/30"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium truncate flex-1">
                          {m.trechoNome}
                        </span>
                        <Badge
                          variant="secondary"
                          className={`text-[10px] ${STATUS_EXEC_CORES[m.statusExec] || 'bg-gray-500'} text-white`}
                        >
                          {STATUS_EXEC_LABELS[m.statusExec]}
                        </Badge>
                      </div>
                      
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                          <span>{m.extensaoExecutada.toFixed(1)}m / {m.extensaoTotal.toFixed(1)}m</span>
                          <span className="font-mono">{m.percentualExecutado.toFixed(0)}%</span>
                        </div>
                        <Progress value={m.percentualExecutado} className="h-1.5" />
                      </div>
                      
                      <div className="flex gap-1">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-6 text-xs flex-1"
                          onClick={() => setEditingMeasurement(m)}
                        >
                          Editar
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-6 w-6 p-0"
                          onClick={() => onRemoveMeasurement(m.trechoId)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </ScrollArea>
          </TabsContent>

          <TabsContent value="adicionar" className="space-y-2 mt-2">
            <ScrollArea className="h-64">
              <div className="space-y-2">
                {trechosSelecionados
                  .filter((t) => !measurements.find(m => m.trechoId === (t.id || `${t.montante}-${t.jusante}`)))
                  .map((trecho) => (
                    <div
                      key={trecho.id || `${trecho.montante}-${trecho.jusante}`}
                      className="border rounded p-2 hover:bg-muted/30 cursor-pointer"
                      onClick={() => handleAddTrecho(trecho)}
                    >
                      <div className="flex items-center gap-2">
                        <Plus className="h-4 w-4 text-green-500" />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-medium truncate">
                            {trecho.montante} → {trecho.jusante}
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            {trecho.extensao?.toFixed(1)}m | DN{(trecho as any).dn || 200}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                
                {trechosSelecionados.filter((t) => !measurements.find(m => m.trechoId === (t.id || `${t.montante}-${t.jusante}`))).length === 0 && (
                  <div className="text-center py-8 text-muted-foreground text-xs">
                    <CheckCircle2 className="h-8 w-8 mx-auto mb-2 opacity-50" />
                    <p>Todos os trechos selecionados já foram adicionados</p>
                  </div>
                )}
              </div>
            </ScrollArea>
          </TabsContent>

          <TabsContent value="exportar" className="space-y-4 mt-2">
            <div className="text-center py-4">
              <FileText className="h-12 w-12 mx-auto mb-3 text-blue-500" />
              <p className="text-sm font-medium">Exportar Medição</p>
              <p className="text-xs text-muted-foreground mt-1">
                {measurements.length} trechos · {stats.totalExecutado.toFixed(0)}m executados
              </p>
            </div>
            
            <Button
              className="w-full"
              onClick={handleExportToRDO}
              disabled={measurements.length === 0}
            >
              <Download className="h-4 w-4 mr-2" />
              Exportar para RDO
            </Button>
            
            <div className="text-[10px] text-muted-foreground text-center">
              Copia JSON para clipboard e baixa arquivo
            </div>
          </TabsContent>
        </Tabs>

        {/* Edit Dialog (inline) */}
        {editingMeasurement && (
          <div className="border rounded p-3 space-y-3 bg-muted/30">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium">Editar Medição</span>
              <Button
                variant="ghost"
                size="sm"
                className="h-5 w-5 p-0"
                onClick={() => setEditingMeasurement(null)}
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
            
            <div className="space-y-2">
              <Label className="text-xs">Percentual Executado</Label>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={editingMeasurement.percentualExecutado}
                  onChange={(e) =>
                    handleUpdateMeasurement({
                      ...editingMeasurement,
                      percentualExecutado: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="h-8 text-xs"
                />
                <Percent className="h-4 w-4 text-muted-foreground" />
              </div>
            </div>
            
            <div className="space-y-2">
              <Label className="text-xs">Status de Execução</Label>
              <select
                value={editingMeasurement.statusExec}
                onChange={(e) =>
                  handleUpdateMeasurement({
                    ...editingMeasurement,
                    statusExec: e.target.value as any,
                  })
                }
                className="w-full h-8 px-2 text-xs border rounded"
              >
                {Object.entries(STATUS_EXEC_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
            
            <div className="space-y-2">
              <Label className="text-xs">Observações</Label>
              <Textarea
                value={editingMeasurement.observacoes || ''}
                onChange={(e) =>
                  handleUpdateMeasurement({
                    ...editingMeasurement,
                    observacoes: e.target.value,
                  })
                }
                placeholder="Adicionar observações..."
                className="text-xs min-h-[60px]"
              />
            </div>
            
            <div className="flex gap-2">
              <Button
                size="sm"
                className="flex-1 text-xs"
                onClick={() => {
                  onUpdateMeasurement(editingMeasurement);
                  setEditingMeasurement(null);
                  toast.success('Medição atualizada');
                }}
              >
                <CheckCircle2 className="h-3 w-3 mr-1" />
                Salvar
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="flex-1 text-xs"
                onClick={() => setEditingMeasurement(null)}
              >
                Cancelar
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default RDOMeasurementPanel;
