import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import {
  Edit3, Save, X, Search, Filter, Trash2, Copy, ChevronDown, ChevronUp,
  Layers, MapPin, Download, Upload, Plus, RotateCcw, Eye, EyeOff,
  CheckSquare, ArrowUpDown, History, AlertTriangle, Ruler, Waves
} from 'lucide-react';
import type { TrechoRede, TrechoCalculado } from '@/lib/engines/engineeringTypes';
import { eventBus, EVENTS } from '@/lib/engines/eventBus';
import { useProjectStore, setDadosBrutos, processarCalculos } from '@/store/useProjectStore';
import { useProcessingLog } from '@/hooks/useProcessingLog';

const MATERIALS = ['PVC', 'Concreto', 'PEAD', 'Ferro Fundido', 'FoFo', 'Manilha Cerâmica', 'Aço'];
const DNS_COMERCIAIS = [100, 150, 200, 250, 300, 350, 400, 500, 600, 800, 1000];

interface EditingCell {
  row: number;
  field: keyof TrechoRede;
}

type SortField = 'montante' | 'jusante' | 'extensao' | 'dn' | 'profundidade' | 'declividade' | 'nomeRua';
type SortDir = 'asc' | 'desc';

/** 
 * Standalone TrechosEditor — can work independently or integrate via EventBus.
 * Supports inline cell editing, batch operations, and emits events on changes.
 */
export function TrechosEditor() {
  const { dadosBrutos, trechosCalculados, config } = useProjectStore();
  const { addLog } = useProcessingLog();
  const trechos = trechosCalculados.length > 0 ? trechosCalculados : dadosBrutos;
  const hasCalcs = trechosCalculados.length > 0;

  // Selection & editing state
  const [selectedRows, setSelectedRows] = useState<Set<number>>(new Set());
  const [editingCell, setEditingCell] = useState<EditingCell | null>(null);
  const [editValue, setEditValue] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterMaterial, setFilterMaterial] = useState<string>('all');
  const [sortField, setSortField] = useState<SortField>('montante');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [showBatchDialog, setShowBatchDialog] = useState(false);
  const [batchField, setBatchField] = useState<string>('material');
  const [batchValue, setBatchValue] = useState<string>('');
  const [changeHistory, setChangeHistory] = useState<Array<{ time: string; desc: string }>>([]);
  const [showHistory, setShowHistory] = useState(false);

  const editInputRef = useRef<HTMLInputElement>(null);

  // Listen for external selection events (from map)
  useEffect(() => {
    const unsub = eventBus.on(EVENTS.MAPA_TRECHO_CLICKED, (index: number) => {
      setSelectedRows(new Set([index]));
    });
    const unsub2 = eventBus.on(EVENTS.MAPA_SELECTION_CHANGED, (indices: number[]) => {
      setSelectedRows(new Set(indices));
    });
    return () => { unsub(); unsub2(); };
  }, []);

  // Filtered + sorted data
  const filteredIndices = useMemo(() => {
    const indices: number[] = [];
    for (let i = 0; i < trechos.length; i++) {
      const t = trechos[i];
      // Search
      if (searchTerm) {
        const s = searchTerm.toLowerCase();
        if (!t.montante.toLowerCase().includes(s) && !t.jusante.toLowerCase().includes(s) &&
            !t.nomeRua.toLowerCase().includes(s) && !t.material.toLowerCase().includes(s)) continue;
      }
      // Filter status
      if (filterStatus !== 'all' && hasCalcs && 'status' in t && (t as any).status !== filterStatus) continue;
      // Filter material
      if (filterMaterial !== 'all' && t.material !== filterMaterial) continue;
      indices.push(i);
    }
    // Sort
    indices.sort((a, b) => {
      const ta = trechos[a]; const tb = trechos[b];
      let va: any, vb: any;
      switch (sortField) {
        case 'extensao': va = ta.extensao; vb = tb.extensao; break;
        case 'dn': va = ta.dn; vb = tb.dn; break;
        case 'profundidade': va = ta.profundidade; vb = tb.profundidade; break;
        case 'declividade': va = ta.declividade; vb = tb.declividade; break;
        case 'nomeRua': va = ta.nomeRua; vb = tb.nomeRua; break;
        case 'jusante': va = ta.jusante; vb = tb.jusante; break;
        default: va = ta.montante; vb = tb.montante;
      }
      const cmp = typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb));
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return indices;
  }, [trechos, searchTerm, filterStatus, filterMaterial, sortField, sortDir, hasCalcs]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortField(field); setSortDir('asc'); }
  };

  const selectAll = () => {
    if (selectedRows.size === filteredIndices.length) setSelectedRows(new Set());
    else setSelectedRows(new Set(filteredIndices));
  };

  const toggleRow = (idx: number) => {
    const next = new Set(selectedRows);
    if (next.has(idx)) next.delete(idx); else next.add(idx);
    setSelectedRows(next);
    eventBus.emit(EVENTS.TRECHO_SELECTED, Array.from(next));
  };

  // ── Cell editing ──────────────────────────────────────────────────────────
  const startEdit = (row: number, field: keyof TrechoRede) => {
    const t = dadosBrutos[row];
    if (!t) return;
    setEditingCell({ row, field });
    const val = t[field];
    setEditValue(field === 'dn' ? String((val as number) * 1000) : String(val ?? ''));
    setTimeout(() => editInputRef.current?.focus(), 50);
  };

  const saveEdit = useCallback(() => {
    if (!editingCell) return;
    const { row, field } = editingCell;
    const t = { ...dadosBrutos[row] };
    const oldVal = t[field];

    let newVal: any = editValue;
    if (['extensao', 'cotaTerrenoMontante', 'cotaTerrenoJusante', 'cotaFundoMontante', 'cotaFundoJusante', 'profundidade', 'declividade', 'vazaoM3s', 'diametroCalculado', 'coordX', 'coordY'].includes(field)) {
      newVal = parseFloat(editValue.replace(',', '.')) || 0;
    }
    if (field === 'dn') {
      newVal = (parseFloat(editValue) || 150) / 1000;
    }

    (t as any)[field] = newVal;

    // Auto-recalculate declividade if cotas changed
    if (['cotaFundoMontante', 'cotaFundoJusante', 'extensao'].includes(field) && t.extensao > 0) {
      t.declividade = (t.cotaFundoMontante - t.cotaFundoJusante) / t.extensao;
    }
    // Auto-recalculate profundidade
    if (['cotaTerrenoMontante', 'cotaFundoMontante'].includes(field)) {
      t.profundidade = t.cotaTerrenoMontante - t.cotaFundoMontante;
    }

    const updated = [...dadosBrutos];
    updated[row] = t;
    setDadosBrutos(updated);

    const desc = `Trecho ${t.montante}→${t.jusante}: ${field} ${oldVal} → ${newVal}`;
    setChangeHistory(prev => [{ time: new Date().toLocaleTimeString('pt-BR'), desc }, ...prev.slice(0, 49)]);
    eventBus.emit(EVENTS.TRECHO_UPDATED, row, { [field]: newVal });
    setEditingCell(null);
  }, [editingCell, editValue, dadosBrutos]);

  const cancelEdit = () => setEditingCell(null);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') saveEdit();
    if (e.key === 'Escape') cancelEdit();
  };

  // ── Batch edit ────────────────────────────────────────────────────────────
  const applyBatchEdit = () => {
    if (selectedRows.size === 0) { toast.error('Selecione trechos primeiro'); return; }
    const updated = [...dadosBrutos];
    const indices = Array.from(selectedRows);
    const changes: Record<string, any> = {};

    indices.forEach(idx => {
      const t = { ...updated[idx] };
      if (batchField === 'material') { t.material = batchValue; changes.material = batchValue; }
      else if (batchField === 'dn') { t.dn = (parseFloat(batchValue) || 150) / 1000; changes.dn = t.dn; }
      else if (batchField === 'profundidade') { t.profundidade = parseFloat(batchValue) || 1.5; changes.profundidade = t.profundidade; }
      else if (batchField === 'tipoAcessorio') { t.tipoAcessorio = batchValue; changes.tipoAcessorio = batchValue; }
      updated[idx] = t;
    });

    setDadosBrutos(updated);
    setShowBatchDialog(false);
    const desc = `Edição em lote: ${indices.length} trechos → ${batchField} = ${batchValue}`;
    setChangeHistory(prev => [{ time: new Date().toLocaleTimeString('pt-BR'), desc }, ...prev.slice(0, 49)]);
    eventBus.emit(EVENTS.TRECHO_BATCH_UPDATED, indices, changes);
    toast.success(`${indices.length} trechos atualizados em lote`);
  };

  const deleteTrecho = (idx: number) => {
    const t = dadosBrutos[idx];
    setDadosBrutos(dadosBrutos.filter((_, i) => i !== idx));
    eventBus.emit(EVENTS.TRECHO_DELETED, idx);
    toast.info(`Trecho ${t.montante}→${t.jusante} removido`);
  };

  const handleRecalculate = () => {
    processarCalculos(addLog);
    eventBus.emit(EVENTS.TRECHOS_RECALCULATED);
    toast.success('Cálculos reprocessados');
  };

  const exportCSV = () => {
    const headers = ['Montante', 'Jusante', 'Rua', 'Extensao', 'DN_mm', 'Material', 'CT_Mont', 'CT_Jus', 'CF_Mont', 'CF_Jus', 'Prof', 'Decliv', 'Tipo'].join(';');
    const rows = dadosBrutos.map(t =>
      [t.montante, t.jusante, t.nomeRua, t.extensao, t.dn * 1000, t.material, t.cotaTerrenoMontante, t.cotaTerrenoJusante, t.cotaFundoMontante, t.cotaFundoJusante, t.profundidade, t.declividade, t.tipoAcessorio].join(';')
    );
    const csv = [headers, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'trechos_editados.csv';
    a.click();
    toast.success('CSV exportado');
  };

  const fmtN = (n: number, d = 2) => (n ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });

  const SortIcon = ({ field }: { field: SortField }) => (
    <ArrowUpDown className={`w-3 h-3 ml-0.5 inline ${sortField === field ? 'text-primary' : 'text-muted-foreground/40'}`} />
  );

  const renderCell = (row: number, field: keyof TrechoRede, display: string, width = 'w-20') => {
    const isEditing = editingCell?.row === row && editingCell?.field === field;
    if (isEditing) {
      return (
        <Input
          ref={editInputRef}
          value={editValue}
          onChange={e => setEditValue(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={saveEdit}
          className={`h-6 text-[10px] font-mono ${width} px-1`}
        />
      );
    }
    return (
      <span
        className="cursor-pointer hover:bg-primary/10 px-1 py-0.5 rounded transition-colors inline-block"
        onDoubleClick={() => startEdit(row, field)}
        title="Clique duplo para editar"
      >
        {display}
      </span>
    );
  };

  const materials = useMemo(() => [...new Set(dadosBrutos.map(t => t.material))], [dadosBrutos]);

  return (
    <div className="space-y-3">
      {/* ── Toolbar ── */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <Input placeholder="Buscar PV, rua, material..." value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)} className="pl-8 h-8 text-xs font-mono" />
        </div>
        {hasCalcs && (
          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger className="w-[110px] h-8 text-xs font-mono">
              <Filter className="w-3 h-3 mr-1" /><SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs font-mono">Todos</SelectItem>
              <SelectItem value="ok" className="text-xs font-mono">✓ OK</SelectItem>
              <SelectItem value="alerta" className="text-xs font-mono">⚠ Alerta</SelectItem>
              <SelectItem value="erro" className="text-xs font-mono">✗ Erro</SelectItem>
            </SelectContent>
          </Select>
        )}
        <Select value={filterMaterial} onValueChange={setFilterMaterial}>
          <SelectTrigger className="w-[120px] h-8 text-xs font-mono">
            <SelectValue placeholder="Material" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="text-xs font-mono">Todos</SelectItem>
            {materials.map(m => <SelectItem key={m} value={m} className="text-xs font-mono">{m}</SelectItem>)}
          </SelectContent>
        </Select>

        <Separator orientation="vertical" className="h-6" />

        <Badge variant="outline" className="h-8 px-2 text-[10px] font-mono">
          {selectedRows.size > 0 ? `${selectedRows.size} sel.` : ''} {filteredIndices.length}/{trechos.length}
        </Badge>

        {selectedRows.size > 0 && (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="outline" size="sm" className="h-8 text-xs font-mono gap-1" onClick={() => setShowBatchDialog(true)}>
                  <Layers className="w-3 h-3" /> Editar Lote
                </Button>
              </TooltipTrigger>
              <TooltipContent>Editar {selectedRows.size} trechos selecionados</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}

        <Separator orientation="vertical" className="h-6" />

        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="outline" size="sm" className="h-8" onClick={handleRecalculate}>
                <RotateCcw className="w-3 h-3" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Reprocessar cálculos</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="outline" size="sm" className="h-8" onClick={exportCSV}>
                <Download className="w-3 h-3" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Exportar CSV editado</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="outline" size="sm" className="h-8" onClick={() => setShowHistory(!showHistory)}>
                <History className="w-3 h-3" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Histórico de alterações</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>

      {/* ── Change History ── */}
      {showHistory && changeHistory.length > 0 && (
        <Card className="p-3">
          <div className="text-[10px] font-mono text-muted-foreground mb-1 uppercase tracking-wider flex items-center gap-1">
            <History className="w-3 h-3" /> Últimas {changeHistory.length} alterações
          </div>
          <div className="max-h-32 overflow-auto space-y-0.5">
            {changeHistory.map((h, i) => (
              <div key={i} className="text-[10px] font-mono text-muted-foreground">
                <span className="text-foreground/70">{h.time}</span> — {h.desc}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* ── Data Table ── */}
      <Card className="overflow-auto">
        <div className="min-w-[1200px]">
          <table className="w-full text-[10px] font-mono">
            <thead className="bg-muted/50 sticky top-0 z-10">
              <tr>
                <th className="px-1 py-1.5 w-8">
                  <Checkbox checked={selectedRows.size === filteredIndices.length && filteredIndices.length > 0}
                    onCheckedChange={selectAll} />
                </th>
                <th className="px-2 py-1.5 text-left cursor-pointer hover:text-primary" onClick={() => toggleSort('montante')}>
                  Mont. <SortIcon field="montante" />
                </th>
                <th className="px-2 py-1.5 text-left cursor-pointer hover:text-primary" onClick={() => toggleSort('jusante')}>
                  Jus. <SortIcon field="jusante" />
                </th>
                <th className="px-2 py-1.5 text-left cursor-pointer hover:text-primary" onClick={() => toggleSort('nomeRua')}>
                  Rua <SortIcon field="nomeRua" />
                </th>
                <th className="px-2 py-1.5 text-right cursor-pointer hover:text-primary" onClick={() => toggleSort('extensao')}>
                  Ext.(m) <SortIcon field="extensao" />
                </th>
                <th className="px-2 py-1.5 text-right cursor-pointer hover:text-primary" onClick={() => toggleSort('dn')}>
                  DN(mm) <SortIcon field="dn" />
                </th>
                <th className="px-2 py-1.5 text-left">Material</th>
                <th className="px-2 py-1.5 text-right">CT Mont</th>
                <th className="px-2 py-1.5 text-right">CT Jus</th>
                <th className="px-2 py-1.5 text-right">CF Mont</th>
                <th className="px-2 py-1.5 text-right">CF Jus</th>
                <th className="px-2 py-1.5 text-right cursor-pointer hover:text-primary" onClick={() => toggleSort('profundidade')}>
                  Prof.(m) <SortIcon field="profundidade" />
                </th>
                <th className="px-2 py-1.5 text-right cursor-pointer hover:text-primary" onClick={() => toggleSort('declividade')}>
                  Decliv.(%) <SortIcon field="declividade" />
                </th>
                <th className="px-2 py-1.5 text-left">Tipo</th>
                {hasCalcs && <th className="px-2 py-1.5">Status</th>}
                {hasCalcs && <th className="px-2 py-1.5 text-right">Custo BDI</th>}
                <th className="px-2 py-1.5 w-8"></th>
              </tr>
            </thead>
            <tbody>
              {filteredIndices.map(idx => {
                const t = trechos[idx];
                const isSelected = selectedRows.has(idx);
                const calc = hasCalcs && 'status' in t ? t as TrechoCalculado : null;
                return (
                  <tr key={idx} className={`border-t border-border hover:bg-muted/30 transition-colors ${
                    isSelected ? 'bg-primary/5' : ''
                  } ${calc?.status === 'erro' ? 'bg-destructive/5' : calc?.status === 'alerta' ? 'bg-amber-50' : ''}`}>
                    <td className="px-1 py-1">
                      <Checkbox checked={isSelected} onCheckedChange={() => toggleRow(idx)} />
                    </td>
                    <td className="px-2 py-1 font-bold text-primary">{renderCell(idx, 'montante', t.montante, 'w-16')}</td>
                    <td className="px-2 py-1 font-bold">{renderCell(idx, 'jusante', t.jusante, 'w-16')}</td>
                    <td className="px-2 py-1 text-muted-foreground">{renderCell(idx, 'nomeRua', t.nomeRua || '—', 'w-28')}</td>
                    <td className="px-2 py-1 text-right tabular-nums">{renderCell(idx, 'extensao', fmtN(t.extensao, 1))}</td>
                    <td className="px-2 py-1 text-right tabular-nums">{renderCell(idx, 'dn', fmtN(t.dn * 1000, 0))}</td>
                    <td className="px-2 py-1">{renderCell(idx, 'material', t.material, 'w-20')}</td>
                    <td className="px-2 py-1 text-right tabular-nums">{renderCell(idx, 'cotaTerrenoMontante', fmtN(t.cotaTerrenoMontante))}</td>
                    <td className="px-2 py-1 text-right tabular-nums">{renderCell(idx, 'cotaTerrenoJusante', fmtN(t.cotaTerrenoJusante))}</td>
                    <td className="px-2 py-1 text-right tabular-nums">{renderCell(idx, 'cotaFundoMontante', fmtN(t.cotaFundoMontante))}</td>
                    <td className="px-2 py-1 text-right tabular-nums">{renderCell(idx, 'cotaFundoJusante', fmtN(t.cotaFundoJusante))}</td>
                    <td className="px-2 py-1 text-right tabular-nums">{renderCell(idx, 'profundidade', fmtN(t.profundidade))}</td>
                    <td className="px-2 py-1 text-right tabular-nums">{renderCell(idx, 'declividade', fmtN(t.declividade * 100, 3))}</td>
                    <td className="px-2 py-1">{renderCell(idx, 'tipoAcessorio', t.tipoAcessorio, 'w-14')}</td>
                    {hasCalcs && calc && (
                      <td className="px-2 py-1">
                        <Badge variant={calc.status === 'ok' ? 'default' : calc.status === 'alerta' ? 'secondary' : 'destructive'} className="text-[9px] px-1">
                          {calc.status === 'ok' ? '✓' : calc.status === 'alerta' ? '⚠' : '✗'}
                        </Badge>
                      </td>
                    )}
                    {hasCalcs && calc && (
                      <td className="px-2 py-1 text-right tabular-nums font-bold">
                        R$ {fmtN(calc.custoTotalBDI)}
                      </td>
                    )}
                    <td className="px-1 py-1">
                      <Button variant="ghost" size="sm" className="h-5 w-5 p-0" onClick={() => deleteTrecho(idx)}>
                        <Trash2 className="w-3 h-3 text-muted-foreground hover:text-destructive" />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filteredIndices.length === 0 && (
            <div className="text-center py-8 text-muted-foreground font-mono text-xs">
              Nenhum trecho encontrado. Importe dados ou adicione manualmente.
            </div>
          )}
        </div>
      </Card>

      {/* Hint */}
      <div className="text-[10px] font-mono text-muted-foreground flex items-center gap-3">
        <span className="flex items-center gap-1"><Edit3 className="w-3 h-3" /> Duplo clique para editar</span>
        <span>Enter salva · Esc cancela</span>
        <span className="flex items-center gap-1"><CheckSquare className="w-3 h-3" /> Selecione + "Editar Lote" para alterações em massa</span>
      </div>

      {/* ── Batch Edit Dialog ── */}
      <Dialog open={showBatchDialog} onOpenChange={setShowBatchDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-mono text-sm flex items-center gap-2">
              <Layers className="w-4 h-4 text-primary" />
              Edição em Lote — {selectedRows.size} trechos
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs font-mono">Campo a editar</Label>
              <Select value={batchField} onValueChange={setBatchField}>
                <SelectTrigger className="h-8 text-xs font-mono"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="material" className="text-xs font-mono">Material</SelectItem>
                  <SelectItem value="dn" className="text-xs font-mono">DN (mm)</SelectItem>
                  <SelectItem value="profundidade" className="text-xs font-mono">Profundidade (m)</SelectItem>
                  <SelectItem value="tipoAcessorio" className="text-xs font-mono">Tipo Acessório</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs font-mono">Novo valor</Label>
              {batchField === 'material' ? (
                <Select value={batchValue} onValueChange={setBatchValue}>
                  <SelectTrigger className="h-8 text-xs font-mono"><SelectValue placeholder="Selecionar..." /></SelectTrigger>
                  <SelectContent>
                    {MATERIALS.map(m => <SelectItem key={m} value={m} className="text-xs font-mono">{m}</SelectItem>)}
                  </SelectContent>
                </Select>
              ) : batchField === 'dn' ? (
                <Select value={batchValue} onValueChange={setBatchValue}>
                  <SelectTrigger className="h-8 text-xs font-mono"><SelectValue placeholder="DN..." /></SelectTrigger>
                  <SelectContent>
                    {DNS_COMERCIAIS.map(d => <SelectItem key={d} value={String(d)} className="text-xs font-mono">{d} mm</SelectItem>)}
                  </SelectContent>
                </Select>
              ) : (
                <Input value={batchValue} onChange={e => setBatchValue(e.target.value)}
                  placeholder="Novo valor..." className="h-8 text-xs font-mono" />
              )}
            </div>
            <div className="p-2 rounded bg-amber-50 border border-amber-200 text-[10px] font-mono text-amber-800">
              <AlertTriangle className="w-3 h-3 inline mr-1" />
              Esta ação alterará {selectedRows.size} trechos simultaneamente. Confirme antes de prosseguir.
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline" size="sm" className="text-xs font-mono">Cancelar</Button></DialogClose>
            <Button size="sm" className="text-xs font-mono" onClick={applyBatchEdit}>
              Aplicar a {selectedRows.size} trechos
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
