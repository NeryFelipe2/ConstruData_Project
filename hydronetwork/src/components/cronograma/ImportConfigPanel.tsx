import { useState, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Upload, Download, FileSpreadsheet, Settings2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { type Task } from '@/lib/engines/projectSchedule';
import { toast } from 'sonner';

type FieldKey = 'id' | 'wbs' | 'name' | 'duration' | 'predecessors' | 'resourceName' | 'unitCost' | 'percentComplete';

const FIELD_LABELS: Record<FieldKey, string> = {
  id: 'ID',
  wbs: 'WBS',
  name: 'Nome da Tarefa',
  duration: 'Duração (dias)',
  predecessors: 'Predecessoras',
  resourceName: 'Recurso',
  unitCost: 'Custo/dia (R$)',
  percentComplete: '% Conclusão',
};

interface Props {
  onImport: (tasks: Task[]) => void;
}

export function ImportConfigPanel({ onImport }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRows, setCsvRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Record<FieldKey, string>>({
    id: '', wbs: '', name: '', duration: '', predecessors: '', resourceName: '', unitCost: '', percentComplete: '',
  });

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      if (!text) return;

      const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
      if (lines.length < 2) { toast.error('Arquivo deve ter pelo menos 2 linhas (cabeçalho + dados)'); return; }

      const sep = lines[0].includes(';') ? ';' : ',';
      const headers = lines[0].split(sep).map(h => h.replace(/"/g, '').trim());
      const rows = lines.slice(1).map(l => l.split(sep).map(c => c.replace(/"/g, '').trim()));

      setCsvHeaders(headers);
      setCsvRows(rows);

      // Auto-map by similarity
      const autoMap = { ...mapping };
      (Object.keys(FIELD_LABELS) as FieldKey[]).forEach(field => {
        const lower = field.toLowerCase();
        const match = headers.find(h => {
          const hl = h.toLowerCase();
          return hl === lower || hl.includes(lower) ||
            (field === 'name' && (hl.includes('nome') || hl.includes('tarefa') || hl.includes('task'))) ||
            (field === 'duration' && (hl.includes('dura') || hl.includes('dias'))) ||
            (field === 'predecessors' && (hl.includes('pred') || hl.includes('depend'))) ||
            (field === 'unitCost' && (hl.includes('custo') || hl.includes('cost') || hl.includes('r$'))) ||
            (field === 'percentComplete' && (hl.includes('%') || hl.includes('percent') || hl.includes('concl'))) ||
            (field === 'resourceName' && (hl.includes('recurso') || hl.includes('resource')));
        });
        if (match) autoMap[field] = match;
      });
      setMapping(autoMap);
      toast.success(`${rows.length} linhas carregadas · ${headers.length} colunas detectadas`);
    };
    reader.readAsText(file);
  };

  const executeImport = () => {
    if (!mapping.name || !mapping.duration) {
      toast.error('Mapeie pelo menos "Nome" e "Duração"');
      return;
    }

    const headerIdx = (col: string) => csvHeaders.indexOf(col);
    const tasks: Task[] = csvRows.map((row, i) => {
      const get = (field: FieldKey) => {
        const col = mapping[field];
        if (!col) return '';
        const idx = headerIdx(col);
        return idx >= 0 ? row[idx] ?? '' : '';
      };

      return {
        id: get('id') || `T${i}`,
        wbs: get('wbs') || `${i + 1}`,
        name: get('name') || `Tarefa ${i + 1}`,
        duration: parseInt(get('duration')) || 5,
        predecessors: get('predecessors') ? get('predecessors').split(/[,;]/).map(s => s.trim()).filter(Boolean) : [],
        resourceName: get('resourceName') || undefined,
        unitCost: parseFloat(get('unitCost').replace(/[^\d.,]/g, '').replace(',', '.')) || 0,
        percentComplete: parseFloat(get('percentComplete').replace(',', '.')) || 0,
      };
    }).filter(t => t.name.trim());

    if (tasks.length === 0) { toast.error('Nenhuma tarefa válida encontrada'); return; }

    onImport(tasks);
    toast.success(`${tasks.length} tarefas importadas com sucesso`);
  };

  const downloadTemplate = () => {
    const header = 'ID;WBS;Nome;Duração;Predecessoras;Recurso;Custo/dia;% Conclusão';
    const sample = [
      'T0;1;Mobilização;5;;Adm;2000;0',
      'T1;2;Topografia;3;T0;Topografia;1500;0',
      'T2;3;Escavação;10;T1;Escavação;3500;0',
    ].join('\n');
    const csv = `${header}\n${sample}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'template_cronograma.csv';
    a.click();
    toast.success('Template CSV baixado');
  };

  return (
    <div className="space-y-4">
      {/* Upload & template */}
      <div className="flex gap-3 flex-wrap">
        <Button variant="outline" size="sm" className="font-mono text-xs gap-1" onClick={() => fileRef.current?.click()}>
          <Upload className="w-3 h-3" /> Carregar CSV / TXT
        </Button>
        <Button variant="outline" size="sm" className="font-mono text-xs gap-1" onClick={downloadTemplate}>
          <Download className="w-3 h-3" /> Baixar Template
        </Button>
        <input ref={fileRef} type="file" accept=".csv,.txt,.tsv" className="hidden" onChange={handleFile} />
      </div>

      {csvHeaders.length > 0 && (
        <>
          {/* Mapping config */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-mono flex items-center gap-2">
                <Settings2 className="w-4 h-4 text-primary" />
                Mapeamento de Colunas
                <Badge variant="secondary" className="text-[9px]">{csvHeaders.length} colunas</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-3">
                {(Object.keys(FIELD_LABELS) as FieldKey[]).map(field => (
                  <div key={field}>
                    <Label className="font-mono text-[9px] text-muted-foreground uppercase tracking-wider">
                      {FIELD_LABELS[field]}
                      {(field === 'name' || field === 'duration') && <span className="text-destructive"> *</span>}
                    </Label>
                    <Select value={mapping[field]} onValueChange={v => setMapping(prev => ({ ...prev, [field]: v }))}>
                      <SelectTrigger className="h-7 text-xs font-mono">
                        <SelectValue placeholder="— selecionar —" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__" className="text-xs font-mono text-muted-foreground">— nenhum —</SelectItem>
                        {csvHeaders.map(h => (
                          <SelectItem key={h} value={h} className="text-xs font-mono">{h}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>

              <div className="flex justify-end mt-4">
                <Button size="sm" className="font-mono text-xs gap-1" onClick={executeImport}>
                  <CheckCircle2 className="w-3 h-3" /> Importar Tarefas
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Preview */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-mono flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-primary" />
                Pré-visualização ({csvRows.length} linhas)
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-auto max-h-[300px]">
              <table className="w-full text-[10px] font-mono">
                <thead className="bg-muted/50 sticky top-0">
                  <tr>
                    <th className="px-2 py-1 text-left text-muted-foreground">#</th>
                    {csvHeaders.map(h => (
                      <th key={h} className="px-2 py-1 text-left text-muted-foreground whitespace-nowrap">
                        {h}
                        {Object.entries(mapping).find(([, v]) => v === h) && (
                          <span className="text-primary ml-1">
                            ← {FIELD_LABELS[(Object.entries(mapping).find(([, v]) => v === h)![0] as FieldKey)]}
                          </span>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {csvRows.slice(0, 20).map((row, i) => (
                    <tr key={i} className="border-t border-border hover:bg-muted/30">
                      <td className="px-2 py-1 text-muted-foreground">{i + 1}</td>
                      {csvHeaders.map((h, j) => (
                        <td key={j} className="px-2 py-1 whitespace-nowrap">{row[j] ?? ''}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {csvRows.length > 20 && (
                <div className="text-center text-[10px] font-mono text-muted-foreground py-2">
                  ... e mais {csvRows.length - 20} linhas
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {csvHeaders.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center">
            <FileSpreadsheet className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
            <p className="font-mono text-sm text-muted-foreground">Carregue um arquivo CSV ou baixe o template</p>
            <p className="font-mono text-[10px] text-muted-foreground/60 mt-1">Separadores aceitos: vírgula (,) ou ponto-e-vírgula (;)</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
