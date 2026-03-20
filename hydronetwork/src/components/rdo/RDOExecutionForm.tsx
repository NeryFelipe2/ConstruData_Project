// ============================================================================
// RDO Execution Form v3.0 — Registro de Execução Integrado + Workflow
// ============================================================================

import { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import { toast } from 'sonner';
import {
  Plus, Trash2, Camera, MapPin, Users, Truck, Package, Save, AlertTriangle,
  CheckCircle2, CloudRain, Sun, Cloud, CloudLightning, Clock, FileText,
  Edit3, Layers, DollarSign, Calculator, Upload, Link2, ArrowRight,
} from 'lucide-react';
import { useProjectStore } from '@/store/useProjectStore';
import { eventBus, EVENTS } from '@/lib/engines/eventBus';
import {
  type ExecutionRecord, type TeamAllocation, type EquipmentUsage, type MaterialConsumption,
  type Occurrence, type OccurrenceType, type AlertSeverity,
  syncTrechoProgress, saveExecutionRecords, loadExecutionRecords, saveOccurrences, loadOccurrences,
  createAlert, calculateQuantitativos, initWorkflow,
} from '@/lib/engines/rdoIntegration';
import { getAllCosts, type CostItem } from '@/lib/engines/costDatabase';
import type { TrechoRede, TrechoCalculado } from '@/lib/engines/engineeringTypes';
import type { ClimaCond } from '@/lib/engines/rdoEngine';

const CLIMA_OPTIONS: { value: ClimaCond; label: string; icon: React.ReactNode }[] = [
  { value: 'bom', label: 'Bom', icon: <Sun className="w-4 h-4 text-amber-500" /> },
  { value: 'nublado', label: 'Nublado', icon: <Cloud className="w-4 h-4 text-slate-400" /> },
  { value: 'chuva', label: 'Chuva', icon: <CloudRain className="w-4 h-4 text-blue-500" /> },
  { value: 'impraticavel', label: 'Impraticável', icon: <CloudLightning className="w-4 h-4 text-red-500" /> },
];

const OCCURRENCE_TYPES: { value: OccurrenceType; label: string }[] = [
  { value: 'technical', label: 'Técnica' }, { value: 'environmental', label: 'Ambiental' },
  { value: 'social', label: 'Social' }, { value: 'juridical', label: 'Jurídica' },
  { value: 'climatic', label: 'Climática' }, { value: 'safety', label: 'Segurança' },
];

const SERVICE_TYPES = ['Escavação', 'Assentamento', 'Reaterro', 'Pavimentação', 'Teste Hidrostático', 'PV/Poço', 'Ramal', 'Sinalização'];

interface RDOExecutionFormProps {
  rdoId: string;
  date: string;
  onSave?: (records: ExecutionRecord[]) => void;
}

export function RDOExecutionForm({ rdoId, date, onSave }: RDOExecutionFormProps) {
  const { trechosCalculados, dadosBrutos } = useProjectStore();
  const trechos = trechosCalculados.length > 0 ? trechosCalculados : dadosBrutos;
  const costs = getAllCosts();

  const [selectedTrechos, setSelectedTrechos] = useState<number[]>([]);
  const [records, setRecords] = useState<ExecutionRecord[]>([]);
  const [showOccurrenceDialog, setShowOccurrenceDialog] = useState(false);
  const [searchTrecho, setSearchTrecho] = useState('');

  const [currentRecord, setCurrentRecord] = useState<Partial<ExecutionRecord>>({
    serviceType: 'Assentamento',
    team: { encarregado: 0, oficial: 0, ajudante: 0, operador: 0, totalHH: 0 },
    equipment: [], materials: [],
  });

  const [occurrenceForm, setOccurrenceForm] = useState<Partial<Occurrence>>({
    type: 'technical', severity: 'medium', status: 'open',
  });

  useEffect(() => {
    const existing = loadExecutionRecords().filter(r => r.rdoId === rdoId);
    if (existing.length > 0) setRecords(existing);
  }, [rdoId]);

  const filteredTrechos = useMemo(() => {
    if (!searchTrecho) return trechos.map((_, i) => i);
    const s = searchTrecho.toLowerCase();
    return trechos.map((t, i) => ({ t, i })).filter(({ t }) =>
      t.montante.toLowerCase().includes(s) || t.jusante.toLowerCase().includes(s) || t.nomeRua.toLowerCase().includes(s)
    ).map(({ i }) => i);
  }, [trechos, searchTrecho]);

  const toggleTrecho = (idx: number) => {
    setSelectedTrechos(prev => prev.includes(idx) ? prev.filter(i => i !== idx) : [...prev, idx]);
  };

  const addEquipment = () => setCurrentRecord(p => ({ ...p, equipment: [...(p.equipment || []), { name: '', quantity: 1, hours: 8, costPerHour: 150 }] }));
  const updateEquipment = (idx: number, field: keyof EquipmentUsage, value: any) => {
    setCurrentRecord(p => { const u = [...(p.equipment || [])]; (u[idx] as any)[field] = value; return { ...p, equipment: u }; });
  };
  const removeEquipment = (idx: number) => setCurrentRecord(p => ({ ...p, equipment: p.equipment?.filter((_, i) => i !== idx) }));

  const addMaterial = () => setCurrentRecord(p => ({ ...p, materials: [...(p.materials || []), { codigo: '', descricao: '', quantity: 0, unit: 'un', unitCost: 0 }] }));
  const updateMaterial = (idx: number, field: keyof MaterialConsumption, value: any) => {
    setCurrentRecord(p => {
      const u = [...(p.materials || [])]; (u[idx] as any)[field] = value;
      if (field === 'codigo') {
        const c = costs.find(c => c.codigo === value);
        if (c) { u[idx].descricao = c.descricao; u[idx].unit = c.unidade; u[idx].unitCost = c.precoUnitario; }
      }
      return { ...p, materials: u };
    });
  };
  const removeMaterial = (idx: number) => setCurrentRecord(p => ({ ...p, materials: p.materials?.filter((_, i) => i !== idx) }));

  const updateTeam = (field: keyof TeamAllocation, value: number) => {
    setCurrentRecord(p => {
      const team = { ...p.team!, [field]: value };
      team.totalHH = (team.encarregado + team.oficial + team.ajudante + team.operador) * 8;
      return { ...p, team };
    });
  };

  const calcCost = () => {
    const mat = (currentRecord.materials || []).reduce((s, m) => s + m.quantity * m.unitCost, 0);
    const eq = (currentRecord.equipment || []).reduce((s, e) => s + e.hours * e.costPerHour, 0);
    const mo = (currentRecord.team?.totalHH || 0) * 25;
    return { materialCost: mat, equipCost: eq, laborCost: mo, total: mat + eq + mo };
  };

  // Auto-calculate quantitativos for selected trechos
  const autoQuantitativos = useMemo(() => {
    if (selectedTrechos.length === 0) return null;
    let totalEscavacao = 0, totalReaterro = 0, totalTubulacao = 0, totalPavimento = 0;
    selectedTrechos.forEach(idx => {
      const t = trechos[idx];
      if (!t) return;
      const { quantitativos } = calculateQuantitativos(t, costs);
      totalEscavacao += quantitativos.escavacao.volume;
      totalReaterro += quantitativos.reaterro.volume;
      totalTubulacao += quantitativos.tubulacao.metragem;
      totalPavimento += quantitativos.pavimentacao.area;
    });
    return { escavacao: totalEscavacao, reaterro: totalReaterro, tubulacao: totalTubulacao, pavimento: totalPavimento };
  }, [selectedTrechos, trechos, costs]);

  const handleSaveRecord = () => {
    if (selectedTrechos.length === 0) { toast.error('Selecione ao menos um trecho'); return; }
    if (!currentRecord.quantityExecuted || currentRecord.quantityExecuted <= 0) { toast.error('Informe a quantidade executada'); return; }

    const newRecords: ExecutionRecord[] = selectedTrechos.map(idx => {
      const trecho = trechos[idx];
      return {
        id: crypto.randomUUID(), rdoId, date, trechoIndex: idx,
        trechoName: `${trecho.montante}→${trecho.jusante}`,
        serviceType: currentRecord.serviceType || 'Assentamento',
        quantityPlanned: trecho.extensao,
        quantityExecuted: currentRecord.quantityExecuted!,
        unit: 'm', team: currentRecord.team!,
        equipment: currentRecord.equipment || [],
        materials: currentRecord.materials || [],
        notes: currentRecord.notes,
        productivityReal: currentRecord.quantityExecuted,
        productivityPlanned: 50,
      };
    });

    const allRecords = [...records, ...newRecords];
    setRecords(allRecords);
    saveExecutionRecords([...loadExecutionRecords(), ...newRecords]);

    // Sync with all modules
    newRecords.forEach(rec => syncTrechoProgress(rec.trechoIndex, rec.quantityExecuted, trechos, []));

    // Emit RDO execution event
    eventBus.emit(EVENTS.RDO_EXECUTION_SAVED, newRecords);

    toast.success(`${newRecords.length} registro(s) salvos e sincronizados com todos os módulos`);
    onSave?.(allRecords);

    // Reset
    setSelectedTrechos([]);
    setCurrentRecord({ serviceType: 'Assentamento', team: { encarregado: 0, oficial: 0, ajudante: 0, operador: 0, totalHH: 0 }, equipment: [], materials: [] });
  };

  const handleSendForApproval = () => {
    if (records.length === 0) { toast.error('Registre ao menos um serviço antes de enviar'); return; }
    initWorkflow(rdoId);
    toast.success('RDO enviado para aprovação — Nível 1: Fiscal de Campo');
  };

  const handleSaveOccurrence = () => {
    if (!occurrenceForm.title || !occurrenceForm.description) { toast.error('Preencha título e descrição'); return; }
    const occ: Occurrence = {
      id: crypto.randomUUID(), rdoId, date,
      type: occurrenceForm.type!, severity: occurrenceForm.severity!, title: occurrenceForm.title!,
      description: occurrenceForm.description!, impactDays: occurrenceForm.impactDays,
      impactCost: occurrenceForm.impactCost,
      trechoIndices: selectedTrechos.length > 0 ? selectedTrechos : undefined,
      status: 'open',
    };
    saveOccurrences([...loadOccurrences(), occ]);
    eventBus.emit(EVENTS.RDO_OCCURRENCE_CREATED, occ);
    toast.success('Ocorrência registrada e notificada');
    setShowOccurrenceDialog(false);
    setOccurrenceForm({ type: 'technical', severity: 'medium', status: 'open' });
  };

  const costSummary = calcCost();
  const fmtCurrency = (n: number) => (n ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  return (
    <div className="space-y-4">
      <Tabs defaultValue="trechos">
        <TabsList className="w-full justify-start">
          <TabsTrigger value="trechos" className="gap-1 text-xs"><Edit3 className="w-3 h-3" /> Trechos</TabsTrigger>
          <TabsTrigger value="equipe" className="gap-1 text-xs"><Users className="w-3 h-3" /> Equipe</TabsTrigger>
          <TabsTrigger value="equipamentos" className="gap-1 text-xs"><Truck className="w-3 h-3" /> Equipamentos</TabsTrigger>
          <TabsTrigger value="materiais" className="gap-1 text-xs"><Package className="w-3 h-3" /> Materiais</TabsTrigger>
          <TabsTrigger value="resumo" className="gap-1 text-xs"><Calculator className="w-3 h-3" /> Resumo</TabsTrigger>
        </TabsList>

        {/* ═══ TRECHOS ═══ */}
        <TabsContent value="trechos" className="space-y-3">
          <div className="flex items-center gap-2">
            <Input placeholder="Buscar PV, rua..." value={searchTrecho} onChange={e => setSearchTrecho(e.target.value)} className="h-8 text-xs flex-1" />
            <Badge variant="outline" className="text-[10px] h-8 px-2">{selectedTrechos.length} sel.</Badge>
          </div>

          <ScrollArea className="h-48 border rounded-lg">
            <div className="p-2 space-y-1">
              {filteredTrechos.map(idx => {
                const t = trechos[idx];
                if (!t) return null;
                const existingRecs = loadExecutionRecords().filter(r => r.trechoIndex === idx);
                const totalExec = existingRecs.reduce((s, r) => s + r.quantityExecuted, 0);
                const pct = t.extensao > 0 ? Math.min(100, (totalExec / t.extensao) * 100) : 0;
                return (
                  <div key={idx} className={`flex items-center gap-2 p-2 rounded cursor-pointer hover:bg-muted/50 transition-colors ${selectedTrechos.includes(idx) ? 'bg-primary/10 border border-primary/30' : ''}`}
                    onClick={() => toggleTrecho(idx)}>
                    <Checkbox checked={selectedTrechos.includes(idx)} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs">{t.montante}→{t.jusante}</span>
                        <span className="text-[10px] text-muted-foreground truncate">{t.nomeRua}</span>
                      </div>
                      {pct > 0 && <Progress value={pct} className="h-1 mt-1" />}
                    </div>
                    <Badge variant="outline" className="text-[10px]">{(t.extensao ?? 0).toFixed(0)}m</Badge>
                    <Badge variant="outline" className="text-[10px]">{t.material}</Badge>
                    {pct > 0 && <Badge variant={pct >= 100 ? 'default' : 'secondary'} className="text-[10px]">{(pct ?? 0).toFixed(0)}%</Badge>}
                  </div>
                );
              })}
              {trechos.length === 0 && (
                <div className="text-center py-4 text-muted-foreground text-xs">Nenhum trecho. Importe dados primeiro.</div>
              )}
            </div>
          </ScrollArea>

          {/* Auto quantitativos */}
          {autoQuantitativos && (
            <Card className="p-3 bg-muted/30">
              <div className="text-[10px] font-mono text-muted-foreground uppercase mb-1">Quantitativos automáticos</div>
              <div className="grid grid-cols-4 gap-2 text-[10px] font-mono">
                <div><span className="text-muted-foreground">Escavação:</span> {(autoQuantitativos.escavacao ?? 0).toFixed(1)}m³</div>
                <div><span className="text-muted-foreground">Reaterro:</span> {(autoQuantitativos.reaterro ?? 0).toFixed(1)}m³</div>
                <div><span className="text-muted-foreground">Tubulação:</span> {(autoQuantitativos.tubulacao ?? 0).toFixed(1)}m</div>
                <div><span className="text-muted-foreground">Pavimento:</span> {(autoQuantitativos.pavimento ?? 0).toFixed(1)}m²</div>
              </div>
            </Card>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Tipo de Serviço</Label>
              <Select value={currentRecord.serviceType || 'Assentamento'} onValueChange={v => setCurrentRecord(p => ({ ...p, serviceType: v }))}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SERVICE_TYPES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Quantidade Executada (m)</Label>
              <Input type="number" value={currentRecord.quantityExecuted || ''} onChange={e => setCurrentRecord(p => ({ ...p, quantityExecuted: parseFloat(e.target.value) || 0 }))} className="h-8 text-xs font-mono" placeholder="0.00" />
            </div>
          </div>

          <div>
            <Label className="text-xs">Observações</Label>
            <Textarea value={currentRecord.notes || ''} onChange={e => setCurrentRecord(p => ({ ...p, notes: e.target.value }))} className="text-xs h-16" placeholder="Observações sobre a execução..." />
          </div>
        </TabsContent>

        {/* ═══ EQUIPE ═══ */}
        <TabsContent value="equipe" className="space-y-3">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {(['encarregado', 'oficial', 'ajudante', 'operador'] as const).map(role => (
              <div key={role}>
                <Label className="text-xs capitalize">{role}</Label>
                <Input type="number" min={0} value={currentRecord.team?.[role] || 0} onChange={e => updateTeam(role, parseInt(e.target.value) || 0)} className="h-8 text-xs font-mono" />
              </div>
            ))}
          </div>
          <Card className="p-3 bg-muted/30">
            <div className="flex justify-between text-xs"><span className="text-muted-foreground">Total HH (8h/dia):</span><span className="font-mono font-bold">{currentRecord.team?.totalHH || 0} HH</span></div>
            <div className="flex justify-between mt-1 text-xs"><span className="text-muted-foreground">Custo (R$25/HH):</span><span className="font-mono font-bold text-primary">{fmtCurrency((currentRecord.team?.totalHH || 0) * 25)}</span></div>
          </Card>
        </TabsContent>

        {/* ═══ EQUIPAMENTOS ═══ */}
        <TabsContent value="equipamentos" className="space-y-3">
          <div className="flex justify-between items-center">
            <Label className="text-xs">Equipamentos utilizados:</Label>
            <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={addEquipment}><Plus className="w-3 h-3" /> Adicionar</Button>
          </div>
          {(currentRecord.equipment || []).map((eq, idx) => (
            <div key={idx} className="grid grid-cols-[1fr_60px_60px_80px_32px] gap-2 items-end">
              <div><Label className="text-[10px]">Nome</Label><Input value={eq.name} onChange={e => updateEquipment(idx, 'name', e.target.value)} className="h-8 text-xs" placeholder="Retroescavadeira" /></div>
              <div><Label className="text-[10px]">Qtd</Label><Input type="number" min={1} value={eq.quantity} onChange={e => updateEquipment(idx, 'quantity', parseInt(e.target.value) || 1)} className="h-8 text-xs font-mono" /></div>
              <div><Label className="text-[10px]">Horas</Label><Input type="number" min={0} value={eq.hours} onChange={e => updateEquipment(idx, 'hours', parseFloat(e.target.value) || 0)} className="h-8 text-xs font-mono" /></div>
              <div><Label className="text-[10px]">R$/hora</Label><Input type="number" min={0} value={eq.costPerHour} onChange={e => updateEquipment(idx, 'costPerHour', parseFloat(e.target.value) || 0)} className="h-8 text-xs font-mono" /></div>
              <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-destructive" onClick={() => removeEquipment(idx)}><Trash2 className="w-3 h-3" /></Button>
            </div>
          ))}
          {(currentRecord.equipment || []).length === 0 && <div className="text-center py-4 text-muted-foreground text-xs">Nenhum equipamento</div>}
          {(currentRecord.equipment || []).length > 0 && (
            <Card className="p-3 bg-muted/30"><div className="flex justify-between text-xs"><span className="text-muted-foreground">Custo total equipamentos:</span><span className="font-mono font-bold text-primary">{fmtCurrency(costSummary.equipCost)}</span></div></Card>
          )}
        </TabsContent>

        {/* ═══ MATERIAIS ═══ */}
        <TabsContent value="materiais" className="space-y-3">
          <div className="flex justify-between items-center">
            <Label className="text-xs">Materiais consumidos:</Label>
            <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={addMaterial}><Plus className="w-3 h-3" /> Adicionar</Button>
          </div>
          {(currentRecord.materials || []).map((mat, idx) => (
            <div key={idx} className="grid grid-cols-[100px_1fr_60px_50px_80px_32px] gap-2 items-end">
              <div><Label className="text-[10px]">Código</Label><Input value={mat.codigo} onChange={e => updateMaterial(idx, 'codigo', e.target.value)} className="h-8 text-xs font-mono" placeholder="SINAPI-XXX" list={`costs-${idx}`} /><datalist id={`costs-${idx}`}>{costs.slice(0, 20).map(c => <option key={c.codigo} value={c.codigo}>{c.descricao}</option>)}</datalist></div>
              <div><Label className="text-[10px]">Descrição</Label><Input value={mat.descricao} onChange={e => updateMaterial(idx, 'descricao', e.target.value)} className="h-8 text-xs" /></div>
              <div><Label className="text-[10px]">Qtd</Label><Input type="number" min={0} value={mat.quantity} onChange={e => updateMaterial(idx, 'quantity', parseFloat(e.target.value) || 0)} className="h-8 text-xs font-mono" /></div>
              <div><Label className="text-[10px]">Und</Label><Input value={mat.unit} onChange={e => updateMaterial(idx, 'unit', e.target.value)} className="h-8 text-xs" /></div>
              <div><Label className="text-[10px]">R$/und</Label><Input type="number" min={0} value={mat.unitCost} onChange={e => updateMaterial(idx, 'unitCost', parseFloat(e.target.value) || 0)} className="h-8 text-xs font-mono" /></div>
              <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-destructive" onClick={() => removeMaterial(idx)}><Trash2 className="w-3 h-3" /></Button>
            </div>
          ))}
          {(currentRecord.materials || []).length === 0 && <div className="text-center py-4 text-muted-foreground text-xs">Nenhum material</div>}
          {(currentRecord.materials || []).length > 0 && (
            <Card className="p-3 bg-muted/30"><div className="flex justify-between text-xs"><span className="text-muted-foreground">Custo total materiais:</span><span className="font-mono font-bold text-primary">{fmtCurrency(costSummary.materialCost)}</span></div></Card>
          )}
        </TabsContent>

        {/* ═══ RESUMO ═══ */}
        <TabsContent value="resumo" className="space-y-3">
          <Card className="p-4">
            <h4 className="font-medium text-sm mb-3 flex items-center gap-2"><Calculator className="w-4 h-4" /> Resumo da Execução</h4>
            <div className="space-y-2">
              <div className="flex justify-between text-xs"><span className="text-muted-foreground">Trechos selecionados:</span><span className="font-mono font-bold">{selectedTrechos.length}</span></div>
              <div className="flex justify-between text-xs"><span className="text-muted-foreground">Extensão total:</span><span className="font-mono font-bold">{(selectedTrechos.reduce((s, i) => s + (trechos[i]?.extensao || 0), 0) ?? 0).toFixed(1)} m</span></div>
              <div className="flex justify-between text-xs"><span className="text-muted-foreground">Executado hoje:</span><span className="font-mono font-bold">{(currentRecord.quantityExecuted ?? 0).toFixed(1) || 0} m</span></div>
              <Separator className="my-2" />
              <div className="flex justify-between text-xs"><span className="text-muted-foreground">Mão de obra:</span><span className="font-mono">{fmtCurrency(costSummary.laborCost)}</span></div>
              <div className="flex justify-between text-xs"><span className="text-muted-foreground">Equipamentos:</span><span className="font-mono">{fmtCurrency(costSummary.equipCost)}</span></div>
              <div className="flex justify-between text-xs"><span className="text-muted-foreground">Materiais:</span><span className="font-mono">{fmtCurrency(costSummary.materialCost)}</span></div>
              <Separator className="my-2" />
              <div className="flex justify-between font-bold"><span>CUSTO TOTAL:</span><span className="text-primary text-lg font-mono">{fmtCurrency(costSummary.total)}</span></div>
            </div>
          </Card>

          {/* Sync preview */}
          <Card className="p-4 border-primary/30 bg-primary/5">
            <h4 className="font-medium text-xs mb-2 flex items-center gap-2"><Link2 className="w-3.5 h-3.5" /> Ao salvar, serão sincronizados:</h4>
            <div className="grid grid-cols-2 gap-1 text-[10px] text-muted-foreground">
              <div className="flex items-center gap-1"><CheckCircle2 className="w-3 h-3 text-emerald-500" /> Edição por Trechos — atualiza % concluído</div>
              <div className="flex items-center gap-1"><CheckCircle2 className="w-3 h-3 text-emerald-500" /> Cronograma Gantt — recalcula duração</div>
              <div className="flex items-center gap-1"><CheckCircle2 className="w-3 h-3 text-emerald-500" /> Motor de Custos — custo real acumulado</div>
              <div className="flex items-center gap-1"><CheckCircle2 className="w-3 h-3 text-emerald-500" /> Mapa Interativo — status do trecho</div>
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Actions */}
      <div className="flex items-center gap-2 pt-2">
        <Button className="flex-1 gap-1.5" onClick={handleSaveRecord}><Save className="w-4 h-4" /> Salvar e Sincronizar</Button>
        <Button variant="outline" className="gap-1.5" onClick={() => setShowOccurrenceDialog(true)}><AlertTriangle className="w-4 h-4" /> Ocorrência</Button>
        {records.length > 0 && (
          <Button variant="secondary" className="gap-1.5" onClick={handleSendForApproval}><ArrowRight className="w-4 h-4" /> Enviar Aprovação</Button>
        )}
      </div>

      {/* Saved records */}
      {records.length > 0 && (
        <Card className="p-3">
          <h4 className="text-xs font-medium mb-2 flex items-center gap-1"><CheckCircle2 className="w-3 h-3 text-emerald-500" /> Registros salvos ({records.length})</h4>
          <div className="space-y-1">
            {records.map(rec => (
              <div key={rec.id} className="flex items-center justify-between text-[10px] text-muted-foreground">
                <span className="font-mono">{rec.trechoName}</span>
                <span>{rec.quantityExecuted}m — {rec.serviceType} — {fmtCurrency(
                  rec.materials.reduce((s, m) => s + m.quantity * m.unitCost, 0) +
                  rec.equipment.reduce((s, e) => s + e.hours * e.costPerHour, 0) +
                  rec.team.totalHH * 25
                )}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Occurrence dialog */}
      <Dialog open={showOccurrenceDialog} onOpenChange={setShowOccurrenceDialog}>
        <DialogContent>
          <DialogHeader><DialogTitle className="flex items-center gap-2"><AlertTriangle className="w-5 h-5 text-amber-500" /> Registrar Ocorrência</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Tipo</Label>
                <Select value={occurrenceForm.type} onValueChange={v => setOccurrenceForm(p => ({ ...p, type: v as OccurrenceType }))}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent>{OCCURRENCE_TYPES.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent></Select>
              </div>
              <div>
                <Label className="text-xs">Severidade</Label>
                <Select value={occurrenceForm.severity} onValueChange={v => setOccurrenceForm(p => ({ ...p, severity: v as AlertSeverity }))}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="critical">Crítica</SelectItem><SelectItem value="high">Alta</SelectItem><SelectItem value="medium">Média</SelectItem><SelectItem value="low">Baixa</SelectItem></SelectContent></Select>
              </div>
            </div>
            <div><Label className="text-xs">Título</Label><Input value={occurrenceForm.title || ''} onChange={e => setOccurrenceForm(p => ({ ...p, title: e.target.value }))} className="h-8 text-xs" placeholder="Interferência com rede elétrica" /></div>
            <div><Label className="text-xs">Descrição</Label><Textarea value={occurrenceForm.description || ''} onChange={e => setOccurrenceForm(p => ({ ...p, description: e.target.value }))} className="text-xs h-20" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label className="text-xs">Impacto prazo (dias)</Label><Input type="number" min={0} value={occurrenceForm.impactDays || ''} onChange={e => setOccurrenceForm(p => ({ ...p, impactDays: parseInt(e.target.value) || 0 }))} className="h-8 text-xs font-mono" /></div>
              <div><Label className="text-xs">Impacto custo (R$)</Label><Input type="number" min={0} value={occurrenceForm.impactCost || ''} onChange={e => setOccurrenceForm(p => ({ ...p, impactCost: parseFloat(e.target.value) || 0 }))} className="h-8 text-xs font-mono" /></div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowOccurrenceDialog(false)}>Cancelar</Button>
            <Button onClick={handleSaveOccurrence} className="gap-1"><Save className="w-4 h-4" /> Registrar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
