/**
 * CronogramaTrechosPage — Cronograma CPM gerado automaticamente a partir dos trechos
 * 
 * Diferenças vs CronogramaObras.tsx:
 * - Tarefas geradas AUTOMATICAMENTE dos trechos
 * - Cada trecho = 3-4 tarefas (escavação, assentamento, reaterro, pavimentação)
 * - Dependências baseadas em sequência hidráulica
 * - Integração com mapa (highlight trechos por tarefa)
 */
import { useState, useMemo, useCallback } from 'react';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Progress } from '@/components/ui/progress';
import {
  Calendar, Clock, AlertTriangle, CheckCircle2, Users, Map as MapIcon,
  Filter, Download, RefreshCw, Play, Pause,
} from 'lucide-react';
import { toast } from 'sonner';
import { useProjectStore } from '@/store/useProjectStore';
import { useCronogramaTrechos, type TarefaCronograma } from '@/hooks/useCronogramaTrechos';
import { eventBus, EVENTS } from '@/lib/engines/eventBus';

// Cores por tipo de serviço
const SERVICOS_CORES: Record<string, string> = {
  escavacao: 'bg-amber-500',
  assentamento: 'bg-blue-500',
  reaterro: 'bg-green-500',
  pavimentacao: 'bg-purple-500',
  pv: 'bg-orange-500',
};

const SERVICOS_LABELS: Record<string, string> = {
  escavacao: 'Escavação',
  assentamento: 'Assentamento',
  reaterro: 'Reaterro',
  pavimentacao: 'Pavimentação',
  pv: 'Poço de Visita',
};

export default function CronogramaTrechosPage() {
  const { trechosCalculados, dadosBrutos } = useProjectStore();
  const trechos = trechosCalculados.length > 0 ? trechosCalculados : dadosBrutos;
  
  const {
    tarefas,
    duracaoTotal,
    caminhoCritico,
    equipesNecessarias,
    alertas,
    isCalculating,
    error,
    calcular,
    reset,
    getTarefasCriticas,
    getTarefasPorTipo,
    getProgressoGeral,
  } = useCronogramaTrechos();

  const [filtroTipo, setFiltroTipo] = useState<string>('todos');
  const [mostrarApenasCriticas, setMostrarApenasCriticas] = useState(false);
  const [dataInicio, setDataInicio] = useState(() => new Date().toISOString().slice(0, 10));

  // Calcular cronograma automaticamente quando trechos mudarem
  const handleCalcular = useCallback(async () => {
    if (trechos.length === 0) {
      toast.error('Nenhum trecho carregado');
      return;
    }

    await calcular(trechos, {
      incluir_pvs: true,
      data_inicio: dataInicio,
    });
  }, [trechos, calcular, dataInicio]);

  // Filtrar tarefas
  const tarefasFiltradas = useMemo(() => {
    return tarefas.filter(t => {
      if (mostrarApenasCriticas && !t.critica) return false;
      if (filtroTipo !== 'todos' && t.tipo_servico !== filtroTipo) return false;
      return true;
    });
  }, [tarefas, filtroTipo, mostrarApenasCriticas]);

  // Estatísticas
  const stats = useMemo(() => {
    const total = tarefas.length;
    const criticas = caminhoCritico.length;
    const concluidas = tarefas.filter(t => t.percentual_concluido >= 100).length;
    const emAndamento = tarefas.filter(t => t.percentual_concluido > 0 && t.percentual_concluido < 100).length;
    const pendentes = tarefas.filter(t => t.percentual_concluido === 0).length;

    return { total, criticas, concluidas, emAndamento, pendentes };
  }, [tarefas, caminhoCritico]);

  // Highlight trechos no mapa
  const highlightTrechos = useCallback((tarefa: TarefaCronograma) => {
    if (tarefa.trecho_ids.length > 0) {
      eventBus.emit(EVENTS.MAP_HIGHLIGHT_TRECHOS, {
        trechoIds: tarefa.trecho_ids,
        duration: 3000,
      });
    }
  }, []);

  return (
    <SidebarLayout
      title="Cronograma de Obra (Vinculado a Trechos)"
      actions={
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleCalcular}
            disabled={isCalculating || trechos.length === 0}
          >
            {isCalculating ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" /> : <Play className="w-4 h-4 mr-2" />}
            {isCalculating ? 'Calculando...' : 'Calcular Cronograma'}
          </Button>
          <Button variant="outline" size="sm" onClick={reset}>
            <Pause className="w-4 h-4 mr-2" />
            Limpar
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Alertas */}
        {alertas.length > 0 && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>
              <ul className="list-disc list-inside space-y-1">
                {alertas.map((alerta, i) => (
                  <li key={i}>{alerta}</li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}

        {/* Stats Cards */}
        {tarefas.length > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <div className="text-xs text-muted-foreground">Duração Total</div>
                    <div className="text-lg font-bold">{duracaoTotal} dias</div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center gap-2">
                  <ClipboardList className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <div className="text-xs text-muted-foreground">Total Tarefas</div>
                    <div className="text-lg font-bold">{stats.total}</div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-red-500" />
                  <div>
                    <div className="text-xs text-muted-foreground">Críticas</div>
                    <div className="text-lg font-bold text-red-500">{stats.criticas}</div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-500" />
                  <div>
                    <div className="text-xs text-muted-foreground">Concluídas</div>
                    <div className="text-lg font-bold text-green-500">{stats.concluidas}</div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-blue-500" />
                  <div>
                    <div className="text-xs text-muted-foreground">Em Andamento</div>
                    <div className="text-lg font-bold text-blue-500">{stats.emAndamento}</div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <div className="text-xs text-muted-foreground">Equipes</div>
                    <div className="text-lg font-bold">{Object.keys(equipesNecessarias).length}</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Filtros */}
        {tarefas.length > 0 && (
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center gap-4 flex-wrap">
                <div className="flex items-center gap-2">
                  <Filter className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-medium">Filtrar:</span>
                </div>
                <Tabs value={filtroTipo} onValueChange={setFiltroTipo}>
                  <TabsList className="h-8">
                    <TabsTrigger value="todos" className="text-xs">Todos</TabsTrigger>
                    <TabsTrigger value="escavacao" className="text-xs">Escavação</TabsTrigger>
                    <TabsTrigger value="assentamento" className="text-xs">Assentamento</TabsTrigger>
                    <TabsTrigger value="reaterro" className="text-xs">Reaterro</TabsTrigger>
                    <TabsTrigger value="pavimentacao" className="text-xs">Pavimentação</TabsTrigger>
                    <TabsTrigger value="pv" className="text-xs">PVs</TabsTrigger>
                  </TabsList>
                </Tabs>
                <Button
                  variant={mostrarApenasCriticas ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setMostrarApenasCriticas(!mostrarApenasCriticas)}
                  className="h-8"
                >
                  <AlertTriangle className="w-3 h-3 mr-2" />
                  Apenas Críticas
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Conteúdo Principal */}
        <Tabs defaultValue="lista" className="space-y-4">
          <TabsList>
            <TabsTrigger value="lista">Lista de Tarefas</TabsTrigger>
            <TabsTrigger value="gantt">Gantt</TabsTrigger>
            <TabsTrigger value="equipes">Equipes</TabsTrigger>
          </TabsList>

          <TabsContent value="lista" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">
                  Tarefas ({tarefasFiltradas.length} de {tarefas.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[500px]">
                  <div className="space-y-2">
                    {tarefasFiltradas.map((tarefa) => (
                      <div
                        key={tarefa.id}
                        className={`
                          flex items-center gap-3 p-3 rounded-lg border cursor-pointer
                          transition-colors hover:bg-muted/50
                          ${tarefa.critica ? 'border-red-300 bg-red-50 dark:bg-red-950/20' : ''}
                        `}
                        onClick={() => highlightTrechos(tarefa)}
                      >
                        {/* Status */}
                        <div className="flex-shrink-0">
                          {tarefa.percentual_concluido >= 100 ? (
                            <CheckCircle2 className="h-4 w-4 text-green-500" />
                          ) : tarefa.percentual_concluido > 0 ? (
                            <Clock className="h-4 w-4 text-blue-500" />
                          ) : (
                            <div className="h-4 w-4 rounded-full border-2 border-muted-foreground/30" />
                          )}
                        </div>

                        {/* Tipo de serviço */}
                        <div className={`
                          flex-shrink-0 w-2 h-8 rounded
                          ${SERVICOS_CORES[tarefa.tipo_servico] || 'bg-gray-500'}
                        `} />

                        {/* Informações */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-sm truncate">{tarefa.nome}</span>
                            {tarefa.critica && (
                              <Badge variant="destructive" className="text-[10px] h-5">
                                Crítica
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-4 text-xs text-muted-foreground mt-1">
                            <span>ID: {tarefa.id}</span>
                            <span>Duração: {tarefa.duracao_dias} dias</span>
                            <span>Início: dia {tarefa.inicio_mais_cedo}</span>
                            <span>Fim: dia {tarefa.fim_mais_cedo}</span>
                            {tarefa.folga_total > 0 && (
                              <span>Folga: {tarefa.folga_total} dias</span>
                            )}
                          </div>
                          {tarefa.percentual_concluido > 0 && (
                            <Progress value={tarefa.percentual_concluido} className="h-1 mt-2" />
                          )}
                        </div>

                        {/* Equipe */}
                        <div className="flex-shrink-0 text-xs text-muted-foreground w-32 truncate">
                          {tarefa.equipe}
                        </div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="gantt" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">Diagrama de Gantt</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-center py-12 text-muted-foreground">
                  <Calendar className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>Diagrama de Gantt em desenvolvimento</p>
                  <p className="text-xs mt-2">
                    Visualização gráfica das tarefas com linha do tempo
                  </p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="equipes" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">Equipes Necessárias</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {Object.entries(equipesNecessarias).map(([nome, qtd]) => (
                    <Card key={nome}>
                      <CardContent className="pt-4">
                        <div className="flex items-center gap-3">
                          <Users className="h-8 w-8 text-muted-foreground" />
                          <div>
                            <div className="text-sm font-medium">{nome}</div>
                            <div className="text-xs text-muted-foreground">
                              {qtd} frente(s) de serviço
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Estado vazio */}
        {tarefas.length === 0 && !isCalculating && (
          <Card className="p-12 text-center">
            <Calendar className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="font-semibold text-lg mb-2">Nenhum cronograma calculado</h3>
            <p className="text-muted-foreground mb-4">
              Clique em "Calcular Cronograma" para gerar automaticamente as tarefas a partir dos trechos
            </p>
            <Button onClick={handleCalcular} disabled={trechos.length === 0}>
              <Play className="w-4 h-4 mr-2" />
              Calcular Agora
            </Button>
          </Card>
        )}

        {/* Loading */}
        {isCalculating && (
          <Card className="p-12 text-center">
            <RefreshCw className="h-12 w-12 mx-auto text-muted-foreground mb-4 animate-spin" />
            <h3 className="font-semibold text-lg mb-2">Calculando cronograma...</h3>
            <p className="text-muted-foreground">
              Gerando tarefas e calculando caminho crítico
            </p>
          </Card>
        )}

        {/* Erro */}
        {error && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </div>
    </SidebarLayout>
  );
}
