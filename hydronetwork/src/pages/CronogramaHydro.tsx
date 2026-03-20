import { useState, useMemo } from 'react';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { useProjectStore, loadDemoProject } from '@/store/useProjectStore';
import { PlanningModule } from '@/components/hydronetwork/PlanningModule';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Calendar, Play, Upload, Users, Ruler, Clock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import type { PontoTopografico } from '@/engine/reader';
import type { Trecho, NetworkSummary } from '@/engine/domain';
import type { ScheduleResult } from '@/engine/planning';
import { trechosStoreParaPlano, calculadoraInversa } from '@/engine/planejamento';

/**
 * CronogramaHydro — Wrapper page that feeds useProjectStore data
 * into the HydroNetwork PlanningModule (2000+ line component with
 * full scheduling: equipes, produtividade, Gantt by week, curva S, etc.)
 */
export default function CronogramaHydro() {
  const navigate = useNavigate();
  const { dadosBrutos, trechosCalculados } = useProjectStore();
  const [scheduleResult, setScheduleResult] = useState<ScheduleResult | null>(null);

  // Convert useProjectStore TrechoRede → domain Trecho for PlanningModule
  const { pontos, trechos, networkSummary } = useMemo(() => {
    const source = trechosCalculados.length > 0 ? trechosCalculados : dadosBrutos;
    if (source.length === 0) return { pontos: [] as PontoTopografico[], trechos: [] as Trecho[], networkSummary: null };

    const pvSet = new Map<string, PontoTopografico>();
    const domainTrechos: Trecho[] = source.map((t, i) => {
      // Build PV points
      if (!pvSet.has(t.montante)) {
        pvSet.set(t.montante, {
          id: t.montante,
          x: t.coordX ?? 366200 + i * 50,
          y: t.coordY ?? 7355400 + i * 10,
          cota: t.cotaTerrenoMontante,
        });
      }
      if (!pvSet.has(t.jusante)) {
        pvSet.set(t.jusante, {
          id: t.jusante,
          x: t.coordXJusante ?? (t.coordX ?? 366200 + i * 50) + 50,
          y: t.coordYJusante ?? (t.coordY ?? 7355400 + i * 10) + 10,
          cota: t.cotaTerrenoJusante,
        });
      }

      const dnMm = t.dn > 1 ? t.dn : Math.round(t.dn * 1000); // handle both m and mm

      return {
        idInicio: t.montante,
        idFim: t.jusante,
        nome: `${t.montante}-${t.jusante}`,
        comprimento: t.extensao,
        declividade: t.declividade,
        tipoRede: 'esgoto' as const,
        diametroMm: dnMm,
        material: t.material,
        xInicio: t.coordX ?? 0,
        yInicio: t.coordY ?? 0,
        cotaInicio: t.cotaTerrenoMontante,
        xFim: t.coordXJusante ?? 0,
        yFim: t.coordYJusante ?? 0,
        cotaFim: t.cotaTerrenoJusante,
        nomeTrecho: t.nomeRua,
        frenteServico: t.nomeRua,
      } as Trecho;
    });

    const pontos = Array.from(pvSet.values());

    // Build summary
    const summary: NetworkSummary = {
      totalTrechos: domainTrechos.length,
      comprimentoTotal: domainTrechos.reduce((s, t) => s + t.comprimento, 0),
      trechosGravidade: domainTrechos.length,
      trechosElevatoria: 0,
      declividadeMedia: domainTrechos.reduce((s, t) => s + t.declividade, 0) / (domainTrechos.length || 1),
      declividadeMin: Math.min(...domainTrechos.map(t => t.declividade)),
      declividadeMax: Math.max(...domainTrechos.map(t => t.declividade)),
    };

    return { pontos, trechos: domainTrechos, networkSummary: summary };
  }, [dadosBrutos, trechosCalculados]);

  const hasData = trechos.length > 0;

  // Quick stats using the new planning engine
  const quickStats = useMemo(() => {
    if (!hasData || dadosBrutos.length === 0) return null;
    try {
      const plano = trechosStoreParaPlano(dadosBrutos);
      const today = new Date().toISOString().split('T')[0];
      const targetDate = new Date();
      targetDate.setFullYear(targetDate.getFullYear() + 1);
      const inv = calculadoraInversa(plano, { data_inicio: today }, targetDate.toISOString().split('T')[0], 'equipes', 2);
      const totalM = plano.reduce((s, t) => s + t.comp_m, 0);
      return { totalM: Math.round(totalM), equipes: 2, metrosDia: inv.metros_dia_necessarios ?? 0, diasUtil: inv.dias_disponiveis };
    } catch {
      return null;
    }
  }, [hasData, dadosBrutos]);

  return (
    <SidebarLayout title="Cronograma">
      {!hasData ? (
        <div className="p-6 max-w-2xl mx-auto">
          <Card className="card-3d">
            <CardContent className="py-12 text-center space-y-4">
              <Calendar className="w-12 h-12 text-primary/30 mx-auto" />
              <h3 className="font-mono text-lg font-bold">Sem dados para o cronograma</h3>
              <p className="text-sm text-muted-foreground">
                Importe dados ou carregue o demo SABESP Santos para gerar o cronograma completo.
              </p>
              <div className="flex gap-3 justify-center">
                <Button onClick={() => { loadDemoProject(); toast.success('Demo SABESP carregado — 5 trechos'); }} className="gap-2">
                  <Play className="w-4 h-4" /> Carregar Demo
                </Button>
                <Button variant="outline" onClick={() => navigate('/importar')} className="gap-2">
                  <Upload className="w-4 h-4" /> Importar Dados
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
        <>
          {quickStats && (
            <div className="px-4 pt-3 pb-0 flex gap-3 flex-wrap">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground bg-muted/40 rounded-lg px-3 py-1.5">
                <Ruler className="w-3.5 h-3.5" />
                <span className="font-mono font-semibold text-foreground">{(quickStats.totalM ?? 0).toLocaleString('pt-BR')}m</span>
                <span>total</span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground bg-muted/40 rounded-lg px-3 py-1.5">
                <Users className="w-3.5 h-3.5" />
                <span className="font-mono font-semibold text-foreground">{quickStats.equipes}</span>
                <span>equipes</span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground bg-muted/40 rounded-lg px-3 py-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span className="font-mono font-semibold text-foreground">{(quickStats.metrosDia ?? 0).toFixed(1)}m/dia</span>
                <span>necessários (2 eq, 1 ano)</span>
              </div>
            </div>
          )}
          <PlanningModule
          pontos={pontos}
          trechos={trechos}
          networkSummary={networkSummary}
          scheduleResult={scheduleResult}
          setScheduleResult={setScheduleResult}
        />
        </>
      )}
    </SidebarLayout>
  );
}
