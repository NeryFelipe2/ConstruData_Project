import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import type { TrechoRede, TrechoCalculado } from '@/lib/engines/engineeringTypes';

interface Props {
  trechos: (TrechoRede | TrechoCalculado)[];
  mode: 'bruto' | 'calculado' | 'quantitativos' | 'custos';
}

const fmtN = (n: number, d = 2) => (n ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtR$ = (n: number) => `R$ ${(n ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;

function isCalculado(t: TrechoRede | TrechoCalculado): t is TrechoCalculado {
  return 'volumeEscavacao' in t;
}

export function DataTableView({ trechos, mode }: Props) {
  if (mode === 'bruto' || mode === 'calculado') {
    return (
      <Card className="overflow-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="whitespace-nowrap">Montante</TableHead>
              <TableHead className="whitespace-nowrap">Jusante</TableHead>
              <TableHead className="whitespace-nowrap">Rua</TableHead>
              <TableHead className="whitespace-nowrap text-right">Ext. (m)</TableHead>
              <TableHead className="whitespace-nowrap text-right">DN (mm)</TableHead>
              <TableHead>Material</TableHead>
              <TableHead className="whitespace-nowrap text-right">CT Mont.</TableHead>
              <TableHead className="whitespace-nowrap text-right">CT Jus.</TableHead>
              <TableHead className="whitespace-nowrap text-right">CF Mont.</TableHead>
              <TableHead className="whitespace-nowrap text-right">CF Jus.</TableHead>
              <TableHead className="whitespace-nowrap text-right">Prof. (m)</TableHead>
              <TableHead className="whitespace-nowrap text-right">Decliv. (%)</TableHead>
              {mode === 'calculado' && <TableHead>Status</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {trechos.map((t, i) => (
              <TableRow key={i}>
                <TableCell className="font-mono text-xs">{t.montante}</TableCell>
                <TableCell className="font-mono text-xs">{t.jusante}</TableCell>
                <TableCell className="text-xs">{t.nomeRua}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtN(t.extensao, 0)}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtN(t.dn * 1000, 0)}</TableCell>
                <TableCell className="text-xs">{t.material}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtN(t.cotaTerrenoMontante, 1)}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtN(t.cotaTerrenoJusante, 1)}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtN(t.cotaFundoMontante, 1)}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtN(t.cotaFundoJusante, 1)}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtN(t.profundidade, 1)}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtN(t.declividade * 100, 3)}</TableCell>
                {mode === 'calculado' && isCalculado(t) && (
                  <TableCell>
                    <Badge variant={t.status === 'ok' ? 'default' : t.status === 'alerta' ? 'secondary' : 'destructive'}>
                      {t.status}
                    </Badge>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    );
  }

  if (mode === 'quantitativos') {
    const calc = trechos.filter(isCalculado);
    return (
      <Card className="overflow-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Trecho</TableHead>
              <TableHead className="text-right">Esc. (m³)</TableHead>
              <TableHead className="text-right">Lastro (m³)</TableHead>
              <TableHead className="text-right">Envolt. (m³)</TableHead>
              <TableHead className="text-right">Reat. (m³)</TableHead>
              <TableHead className="text-right">Exced. (m³)</TableHead>
              <TableHead className="text-right">Asfalto (m²)</TableHead>
              <TableHead className="text-right">Passeio (m²)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {calc.map((t, i) => (
              <TableRow key={i}>
                <TableCell className="font-mono text-xs">{t.montante}→{t.jusante}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtN(t.volumeEscavacao)}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtN(t.volumeLastro)}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtN(t.volumeEnvoltorio)}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtN(t.volumeReaterro)}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtN(t.volumeExcedente)}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtN(t.areaPavimentacaoAsfalto)}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtN(t.areaPavimentacaoPasseio)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    );
  }

  // mode === 'custos'
  const calc = trechos.filter(isCalculado);
  return (
    <Card className="overflow-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Trecho</TableHead>
            <TableHead className="text-right">Escavação</TableHead>
            <TableHead className="text-right">Lastro</TableHead>
            <TableHead className="text-right">Envoltório</TableHead>
            <TableHead className="text-right">Reaterro</TableHead>
            <TableHead className="text-right">Assent.</TableHead>
            <TableHead className="text-right">Pav. Asf.</TableHead>
            <TableHead className="text-right">Total BDI</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {calc.map((t, i) => (
            <TableRow key={i}>
              <TableCell className="font-mono text-xs">{t.montante}→{t.jusante}</TableCell>
              <TableCell className="text-right tabular-nums text-xs">{fmtR$(t.custoEscavacao)}</TableCell>
              <TableCell className="text-right tabular-nums text-xs">{fmtR$(t.custoLastro)}</TableCell>
              <TableCell className="text-right tabular-nums text-xs">{fmtR$(t.custoEnvoltorio)}</TableCell>
              <TableCell className="text-right tabular-nums text-xs">{fmtR$(t.custoReaterro)}</TableCell>
              <TableCell className="text-right tabular-nums text-xs">{fmtR$(t.custoAssentamento)}</TableCell>
              <TableCell className="text-right tabular-nums text-xs">{fmtR$(t.custoPavimentacaoAsfalto)}</TableCell>
              <TableCell className="text-right tabular-nums text-xs font-semibold">{fmtR$(t.custoTotalBDI)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}
