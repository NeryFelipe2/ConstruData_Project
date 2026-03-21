/**
 * useCronogramaTrechos — Hook para cálculo de cronograma CPM vinculado a trechos
 * 
 * @example
 * ```tsx
 * const { calcular, tarefas, duracaoTotal, caminhoCritico, isCalculating, error } = useCronogramaTrechos();
 * 
 * await calcular(trechos, { incluir_pvs: true, data_inicio: '2026-03-20' });
 * ```
 */
import { useState, useCallback } from 'react';
import { toast } from 'sonner';

export interface TarefaCronograma {
  id: string;
  nome: string;
  trecho_ids: string[];
  duracao_dias: number;
  inicio_mais_cedo: number;
  fim_mais_cedo: number;
  inicio_mais_tarde: number;
  fim_mais_tarde: number;
  folga_total: number;
  folga_livre: number;
  critica: boolean;
  predecessores: string[];
  tipo_servico: 'escavacao' | 'assentamento' | 'reaterro' | 'pavimentacao' | 'pv';
  equipe: string;
  produtividade_m_dia: number;
  percentual_concluido: number;
  data_inicio_prevista?: string;
  data_fim_prevista?: string;
}

export interface CronogramaResult {
  ok: boolean;
  tarefas: TarefaCronograma[];
  duracao_total_dias: number;
  caminho_critico: string[];
  equipes_necessarias: Record<string, number>;
  total_tarefas: number;
  total_trechos: number;
  alertas: string[];
  marco_inicial: string;
  marco_final: string;
}

export interface CronogramaOptions {
  incluir_pvs?: boolean;
  data_inicio?: string;
}

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001';

export function useCronogramaTrechos() {
  const [tarefas, setTarefas] = useState<TarefaCronograma[]>([]);
  const [duracaoTotal, setDuracaoTotal] = useState(0);
  const [caminhoCritico, setCaminhoCritico] = useState<string[]>([]);
  const [equipesNecessarias, setEquipesNecessarias] = useState<Record<string, number>>({});
  const [alertas, setAlertas] = useState<string[]>([]);
  const [isCalculating, setIsCalculating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const calcular = useCallback(async (
    trechos: any[],
    options: CronogramaOptions = {}
  ): Promise<CronogramaResult | null> => {
    setIsCalculating(true);
    setError(null);

    const { incluir_pvs = true, data_inicio } = options;

    try {
      const response = await fetch(`${BASE_URL}/api/cronograma_trechos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trechos,
          incluir_pvs,
          data_inicio,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.erro || 'Erro ao calcular cronograma');
      }

      const result: CronogramaResult = await response.json();

      setTarefas(result.tarefas);
      setDuracaoTotal(result.duracao_total_dias);
      setCaminhoCritico(result.caminho_critico);
      setEquipesNecessarias(result.equipes_necessarias);
      setAlertas(result.alertas);

      toast.success(
        `Cronograma calculado: ${result.duracao_total_dias} dias`,
        {
          description: `${result.total_tarefas} tarefas · ${result.caminho_critico.length} críticas`,
        }
      );

      return result;
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Erro desconhecido';
      setError(errorMsg);
      toast.error(`Erro no cronograma: ${errorMsg}`);
      return null;
    } finally {
      setIsCalculating(false);
    }
  }, []);

  const reset = useCallback(() => {
    setTarefas([]);
    setDuracaoTotal(0);
    setCaminhoCritico([]);
    setEquipesNecessarias({});
    setAlertas([]);
    setError(null);
  }, []);

  // Helpers
  const getTarefaById = useCallback((id: string) => {
    return tarefas.find(t => t.id === id);
  }, [tarefas]);

  const getTarefasCriticas = useCallback(() => {
    return tarefas.filter(t => t.critica);
  }, [tarefas]);

  const getTarefasPorTipo = useCallback((tipo: string) => {
    return tarefas.filter(t => t.tipo_servico === tipo);
  }, [tarefas]);

  const getTarefasPorTrecho = useCallback((trechoId: string) => {
    return tarefas.filter(t => t.trecho_ids.includes(trechoId));
  }, [tarefas]);

  const getEquipesResumo = useCallback(() => {
    return Object.entries(equipesNecessarias).map(([nome, qtd]) => ({
      nome,
      quantidade: qtd,
    }));
  }, [equipesNecessarias]);

  const getProgressoGeral = useCallback(() => {
    if (tarefas.length === 0) return 0;
    const total = tarefas.reduce((acc, t) => acc + t.percentual_concluido, 0);
    return total / tarefas.length;
  }, [tarefas]);

  return {
    // Estado
    tarefas,
    duracaoTotal,
    caminhoCritico,
    equipesNecessarias,
    alertas,
    isCalculating,
    error,

    // Ações
    calcular,
    reset,

    // Helpers
    getTarefaById,
    getTarefasCriticas,
    getTarefasPorTipo,
    getTarefasPorTrecho,
    getEquipesResumo,
    getProgressoGeral,
  };
}

export default useCronogramaTrechos;
