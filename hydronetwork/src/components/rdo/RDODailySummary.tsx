// ============================================================================
// RDODailySummary — Daily production summary widget
// Shows today's meters, completed trechos, active teams, link to RDO
// ============================================================================

import { useMemo, useState, useEffect } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useNavigate } from 'react-router-dom';
import {
  TrendingUp, Users, CheckCircle2, Ruler, ExternalLink, Activity,
} from 'lucide-react';
import { getProducaoHoje, getAllMedicoes, type MedicaoTrecho } from '@/store/useProjectStore';
import { RDOExportButtons } from '@/components/rdo/RDOExportButtons';

export function RDODailySummary() {
  const navigate = useNavigate();
  const [, setTick] = useState(0);

  // Re-render when store changes
  useEffect(() => {
    const handler = () => setTick(t => t + 1);
    window.addEventListener('project-state-changed', handler);
    return () => window.removeEventListener('project-state-changed', handler);
  }, []);

  const producao = useMemo(() => getProducaoHoje(), []);
  const allMedicoes = useMemo(() => getAllMedicoes(), []);

  // Total historic meters
  const totalMetrosHistorico = useMemo(() =>
    allMedicoes.reduce((s, m) => s + m.metrosExecutados, 0),
    [allMedicoes]
  );

  const hoje = new Date().toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' });

  // If no measurements at all, show minimal prompt
  if (allMedicoes.length === 0) {
    return (
      <Card className="border-dashed border-2 border-primary/20">
        <CardContent className="py-3 px-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-mono text-muted-foreground">
              <Activity className="w-4 h-4 text-primary/40" />
              <span>Nenhuma medi&ccedil;&atilde;o registrada. Expanda um trecho para registrar.</span>
            </div>
            <Button size="sm" variant="ghost" className="h-7 text-xs gap-1" onClick={() => navigate('/rdo-hydro')}>
              <ExternalLink className="w-3 h-3" /> RDO Completo
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="bg-gradient-to-r from-primary/5 to-transparent border-primary/20">
      <CardContent className="py-3 px-4">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-primary" />
            <span className="text-xs font-mono font-bold uppercase tracking-wide">
              Produ&ccedil;&atilde;o Di&aacute;ria
            </span>
            <Badge variant="outline" className="text-[9px] font-mono">{hoje}</Badge>
          </div>
          <Button size="sm" variant="ghost" className="h-7 text-xs gap-1" onClick={() => navigate('/rdo-hydro')}>
            <ExternalLink className="w-3 h-3" /> RDO Completo
          </Button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {/* Metros hoje */}
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center">
              <Ruler className="w-4 h-4 text-blue-600" />
            </div>
            <div>
              <div className="text-lg font-mono font-bold leading-tight">
                {(producao.metrosHoje ?? 0).toFixed(1)}m
              </div>
              <div className="text-[10px] text-muted-foreground font-mono">metros hoje</div>
            </div>
          </div>

          {/* Trechos concluidos hoje */}
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-green-100 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4 text-green-600" />
            </div>
            <div>
              <div className="text-lg font-mono font-bold leading-tight">
                {producao.trechosConcluidos}
              </div>
              <div className="text-[10px] text-muted-foreground font-mono">conclu&iacute;dos hoje</div>
            </div>
          </div>

          {/* Equipes ativas */}
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center">
              <Users className="w-4 h-4 text-amber-600" />
            </div>
            <div>
              <div className="text-lg font-mono font-bold leading-tight">
                {producao.equipesAtivas.length}
              </div>
              <div className="text-[10px] text-muted-foreground font-mono">
                {producao.equipesAtivas.length > 0
                  ? producao.equipesAtivas.slice(0, 2).join(', ')
                  : 'equipes ativas'}
              </div>
            </div>
          </div>

          {/* Total acumulado */}
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-purple-100 flex items-center justify-center">
              <TrendingUp className="w-4 h-4 text-purple-600" />
            </div>
            <div>
              <div className="text-lg font-mono font-bold leading-tight">
                {(totalMetrosHistorico ?? 0).toFixed(0)}m
              </div>
              <div className="text-[10px] text-muted-foreground font-mono">
                acumulado ({allMedicoes.length} medi&ccedil;&otilde;es)
              </div>
            </div>
          </div>
        </div>

        {/* Export + Sync buttons */}
        {allMedicoes.length > 0 && (
          <div className="mt-2 pt-2 border-t border-border/30">
            <RDOExportButtons />
          </div>
        )}

        {/* Today's measurements detail */}
        {producao.medicoesHoje.length > 0 && (
          <div className="mt-2 pt-2 border-t border-border/30">
            <div className="flex flex-wrap gap-1">
              {producao.medicoesHoje.slice(0, 6).map((m, i) => (
                <Badge key={i} variant="secondary" className="text-[9px] font-mono py-0 gap-1">
                  T{m.trechoIdx + 1} {m.servico} +{(m.metrosExecutados ?? 0).toFixed(1)}m
                </Badge>
              ))}
              {producao.medicoesHoje.length > 6 && (
                <Badge variant="outline" className="text-[9px] font-mono py-0">
                  +{producao.medicoesHoje.length - 6} mais
                </Badge>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
