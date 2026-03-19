import { motion } from 'framer-motion';
import { Card } from '@/components/ui/card';
import type { ResumoGeral } from '@/lib/engines/engineeringTypes';
import type { SystemConfig } from '@/lib/engines/engineeringConfig';

interface Props {
  resumo: ResumoGeral;
  config: SystemConfig;
}

const fmt = (n: number | null | undefined) => (n ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
const fmtR$ = (n: number | null | undefined) => `R$ ${(n ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;

export function SummaryCards({ resumo, config }: Props) {
  const cards = [
    { label: 'Trechos', value: (resumo.totalTrechos ?? 0).toString(), unit: 'un', color: 'text-[hsl(210,100%,55%)]' },
    { label: 'Extensão Total', value: fmt(resumo.totalExtensao), unit: 'm', color: 'text-[hsl(190,80%,45%)]' },
    { label: 'Vol. Escavação', value: fmt(resumo.totalVolumeEscavacao), unit: 'm³', color: 'text-[hsl(35,95%,55%)]' },
    { label: 'Custo c/ BDI', value: fmtR$(resumo.totalCustoBDI), unit: '', color: 'text-[hsl(160,60%,45%)]' },
    { label: 'Prazo Estimado', value: fmt(resumo.totalDias), unit: 'dias', color: 'text-[hsl(270,60%,55%)]' },
    { label: 'Alertas', value: `${(resumo.trechosComAlerta ?? 0) + (resumo.trechosComErro ?? 0)}`, unit: '', color: (resumo.trechosComErro ?? 0) > 0 ? 'text-destructive' : 'text-[hsl(35,95%,55%)]' },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
      {cards.map((c, i) => (
        <motion.div
          key={c.label}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.05 }}
        >
          <Card className="stat-card p-4 space-y-1">
            <div className={`text-2xl font-bold tabular-nums ${c.color}`}>
              {c.value}
              {c.unit && <span className="text-xs font-normal text-muted-foreground ml-1">{c.unit}</span>}
            </div>
            <div className="text-xs text-muted-foreground">{c.label}</div>
          </Card>
        </motion.div>
      ))}
    </div>
  );
}
