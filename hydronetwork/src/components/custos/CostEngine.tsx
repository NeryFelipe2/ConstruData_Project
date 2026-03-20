import { useState, useMemo, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import {
  DollarSign, Search, Upload, Download, Plus, Edit3, Trash2,
  Database, FileSpreadsheet, TrendingUp, PieChart, Settings2, BookOpen
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
  PieChart as RechartsPie, Pie, Cell,
} from 'recharts';
import {
  type CostItem, getAllCosts, getCustomCosts, saveCustomCosts,
  importCostsFromCSV, searchCosts, getCostsByCategory, addCustomCost,
  removeCustomCost, calcularBDI, BDI_REFERENCES, type BDIParams,
  SINAPI_BASE, SABESP_BASE,
} from '@/lib/engines/costDatabase';
import { eventBus, EVENTS } from '@/lib/engines/eventBus';
import { useProjectStore } from '@/store/useProjectStore';
import type { TrechoCalculado } from '@/lib/engines/engineeringTypes';

const COLORS = [
  'hsl(var(--primary))', 'hsl(210, 70%, 55%)', 'hsl(150, 60%, 45%)',
  'hsl(45, 80%, 55%)', 'hsl(280, 60%, 55%)', 'hsl(0, 60%, 55%)',
  'hsl(180, 50%, 45%)', 'hsl(var(--destructive))',
];

export function CostEngine() {
  const { trechosCalculados, config } = useProjectStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('catalogo');
  const [selectedCategoria, setSelectedCategoria] = useState<string>('all');
  const [selectedOrigem, setSelectedOrigem] = useState<string>('all');
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [newItem, setNewItem] = useState<Partial<CostItem>>({ origem: 'CUSTOM', categoria: 'Geral', unidade: 'un' });
  const [bdiParams, setBdiParams] = useState<BDIParams>(BDI_REFERENCES['SABESP Padrão']);
  const fileRef = useRef<HTMLInputElement>(null);

  const allCosts = useMemo(() => getAllCosts(), []);
  const customCosts = useMemo(() => getCustomCosts(), []);

  const filteredCosts = useMemo(() => {
    let items = searchQuery ? searchCosts(searchQuery) : allCosts;
    if (selectedCategoria !== 'all') items = items.filter(c => c.categoria === selectedCategoria);
    if (selectedOrigem !== 'all') items = items.filter(c => c.origem === selectedOrigem);
    return items;
  }, [allCosts, searchQuery, selectedCategoria, selectedOrigem]);

  const categories = useMemo(() => [...new Set(allCosts.map(c => c.categoria))].sort(), [allCosts]);
  const bdiCalc = useMemo(() => calcularBDI(bdiParams), [bdiParams]);

  // Cost summary from trechos
  const trechoSummary = useMemo(() => {
    if (trechosCalculados.length === 0) return null;
    const byCateg: Record<string, number> = {};
    let total = 0;
    trechosCalculados.forEach((t: TrechoCalculado) => {
      byCateg['Escavação'] = (byCateg['Escavação'] ?? 0) + t.custoEscavacao;
      byCateg['Lastro/Envoltória'] = (byCateg['Lastro/Envoltória'] ?? 0) + t.custoLastro + t.custoEnvoltorio;
      byCateg['Reaterro'] = (byCateg['Reaterro'] ?? 0) + t.custoReaterro;
      byCateg['Assentamento'] = (byCateg['Assentamento'] ?? 0) + t.custoAssentamento;
      byCateg['Pavimentação'] = (byCateg['Pavimentação'] ?? 0) + t.custoPavimentacaoAsfalto + t.custoPavimentacaoPasseio;
      total += t.custoTotal;
    });
    return { byCateg, total, totalBDI: total * (1 + config.bdi.percentual / 100) };
  }, [trechosCalculados, config]);

  const handleImportCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      const items = importCostsFromCSV(text);
      if (items.length === 0) { toast.error('Nenhum item válido encontrado'); return; }
      const existing = getCustomCosts();
      saveCustomCosts([...existing, ...items]);
      eventBus.emit(EVENTS.CUSTOS_CUSTOM_IMPORTED, items.length);
      toast.success(`${items.length} custos importados`);
    };
    reader.readAsText(file);
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleAddItem = () => {
    if (!newItem.descricao || !newItem.precoUnitario) { toast.error('Preencha descrição e preço'); return; }
    const item: CostItem = {
      codigo: newItem.codigo || `CUSTOM-${Date.now()}`,
      descricao: newItem.descricao || '',
      unidade: newItem.unidade || 'un',
      precoUnitario: newItem.precoUnitario || 0,
      origem: 'CUSTOM',
      categoria: newItem.categoria || 'Geral',
      dataRef: new Date().toLocaleDateString('pt-BR', { month: '2-digit', year: 'numeric' }),
    };
    addCustomCost(item);
    setShowAddDialog(false);
    toast.success(`Item ${item.codigo} adicionado`);
  };

  const handleRemoveCustom = (codigo: string) => {
    removeCustomCost(codigo);
    toast.info('Item removido');
  };

  const exportCatalogo = () => {
    const headers = ['Codigo', 'Descricao', 'Unidade', 'Preco_Unitario', 'Origem', 'Categoria', 'Data_Ref'].join(';');
    const rows = filteredCosts.map(c => [c.codigo, c.descricao, c.unidade, c.precoUnitario, c.origem, c.categoria, c.dataRef].join(';'));
    const csv = [headers, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'catalogo_custos.csv';
    a.click();
    toast.success('Catálogo exportado');
  };

  const fmt = (v: number) => `R$ ${(v ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;

  const costChartData = useMemo(() => {
    if (!trechoSummary) return [];
    return Object.entries(trechoSummary.byCateg).map(([name, value]) => ({ name, value: Math.round(value) }));
  }, [trechoSummary]);

  return (
    <div className="space-y-4">
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="font-mono text-xs">
          <TabsTrigger value="catalogo"><Database className="w-3 h-3 mr-1" /> Catálogo ({allCosts.length})</TabsTrigger>
          <TabsTrigger value="orcamento"><DollarSign className="w-3 h-3 mr-1" /> Orçamento</TabsTrigger>
          <TabsTrigger value="bdi"><Settings2 className="w-3 h-3 mr-1" /> BDI</TabsTrigger>
          <TabsTrigger value="custom"><Upload className="w-3 h-3 mr-1" /> Importar Custos</TabsTrigger>
        </TabsList>

        {/* ── CATÁLOGO ── */}
        <TabsContent value="catalogo" className="space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <Input placeholder="Buscar código, descrição..." value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)} className="pl-8 h-8 text-xs font-mono" />
            </div>
            <Select value={selectedOrigem} onValueChange={setSelectedOrigem}>
              <SelectTrigger className="w-[120px] h-8 text-xs font-mono"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs font-mono">Todas</SelectItem>
                <SelectItem value="SINAPI" className="text-xs font-mono">SINAPI</SelectItem>
                <SelectItem value="SABESP" className="text-xs font-mono">SABESP</SelectItem>
                <SelectItem value="CUSTOM" className="text-xs font-mono">Customizado</SelectItem>
              </SelectContent>
            </Select>
            <Select value={selectedCategoria} onValueChange={setSelectedCategoria}>
              <SelectTrigger className="w-[150px] h-8 text-xs font-mono"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs font-mono">Todas categorias</SelectItem>
                {categories.map(c => <SelectItem key={c} value={c} className="text-xs font-mono">{c}</SelectItem>)}
              </SelectContent>
            </Select>
            <Badge variant="outline" className="text-[10px] h-8 px-2 font-mono">{filteredCosts.length} itens</Badge>
            <Button variant="outline" size="sm" className="h-8 text-xs font-mono gap-1" onClick={exportCatalogo}>
              <Download className="w-3 h-3" /> CSV
            </Button>
          </div>

          {/* Summary by origin */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'SINAPI', count: SINAPI_BASE.length, color: 'text-blue-600' },
              { label: 'SABESP', count: SABESP_BASE.length, color: 'text-green-600' },
              { label: 'Customizado', count: customCosts.length, color: 'text-orange-600' },
            ].map(({ label, count, color }) => (
              <Card key={label} className="p-2">
                <div className={`font-mono text-xs font-bold ${color}`}>{count}</div>
                <div className="font-mono text-[9px] text-muted-foreground uppercase">{label}</div>
              </Card>
            ))}
          </div>

          <Card className="overflow-auto max-h-[500px]">
            <table className="w-full text-[10px] font-mono">
              <thead className="bg-muted/50 sticky top-0">
                <tr>
                  {['Código', 'Descrição', 'Und', 'Preço Unit.', 'Origem', 'Categoria', 'Ref.'].map(h => (
                    <th key={h} className="px-2 py-1.5 text-left font-medium text-muted-foreground uppercase tracking-wider whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredCosts.slice(0, 200).map(c => (
                  <tr key={c.codigo} className="border-t border-border hover:bg-muted/30">
                    <td className="px-2 py-1 font-bold text-primary">{c.codigo}</td>
                    <td className="px-2 py-1 max-w-[300px]">{c.descricao}</td>
                    <td className="px-2 py-1">{c.unidade}</td>
                    <td className="px-2 py-1 text-right tabular-nums font-bold">{fmt(c.precoUnitario)}</td>
                    <td className="px-2 py-1">
                      <Badge variant={c.origem === 'SINAPI' ? 'default' : c.origem === 'SABESP' ? 'secondary' : 'outline'} className="text-[8px] px-1">
                        {c.origem}
                      </Badge>
                    </td>
                    <td className="px-2 py-1 text-muted-foreground">{c.categoria}</td>
                    <td className="px-2 py-1 text-muted-foreground">{c.dataRef}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </TabsContent>

        {/* ── ORÇAMENTO ── */}
        <TabsContent value="orcamento" className="space-y-4">
          {trechoSummary ? (
            <>
              <div className="grid grid-cols-3 gap-3">
                <Card className="p-3">
                  <div className="font-mono text-lg font-bold">{fmt(trechoSummary.total)}</div>
                  <div className="font-mono text-[9px] text-muted-foreground uppercase">Custo Direto</div>
                </Card>
                <Card className="p-3">
                  <div className="font-mono text-lg font-bold text-primary">{fmt(trechoSummary.totalBDI)}</div>
                  <div className="font-mono text-[9px] text-muted-foreground uppercase">Com BDI ({config.bdi.percentual}%)</div>
                </Card>
                <Card className="p-3">
                  <div className="font-mono text-lg font-bold">{trechosCalculados.length}</div>
                  <div className="font-mono text-[9px] text-muted-foreground uppercase">Trechos</div>
                </Card>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-mono flex items-center gap-2">
                      <PieChart className="w-4 h-4 text-primary" /> Distribuição por Serviço
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ResponsiveContainer width="100%" height={250}>
                      <RechartsPie>
                        <Pie data={costChartData} cx="50%" cy="50%" innerRadius={40} outerRadius={90}
                          dataKey="value" nameKey="name"
                          label={({ name, percent }) => `${name} ${((percent * 100) ?? 0).toFixed(0)}%`}
                          labelLine={false} style={{ fontSize: 9, fontFamily: 'monospace' }}>
                          {costChartData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                        </Pie>
                        <Tooltip formatter={(v: number) => fmt(v)}
                          contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 11, fontFamily: 'monospace' }} />
                      </RechartsPie>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-mono flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-primary" /> Custo por Serviço
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ResponsiveContainer width="100%" height={250}>
                      <BarChart data={costChartData} margin={{ left: 0, right: 10 }}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                        <XAxis dataKey="name" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 9 }} angle={-25} textAnchor="end" height={60} />
                        <YAxis tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 9 }} tickFormatter={v => `${((v / 1000) ?? 0).toFixed(0)}k`} />
                        <Tooltip formatter={(v: number) => fmt(v)}
                          contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 11, fontFamily: 'monospace' }} />
                        <Bar dataKey="value" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name="Custo" />
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              </div>

              {/* Detail table */}
              <Card className="overflow-auto max-h-[400px]">
                <table className="w-full text-[10px] font-mono">
                  <thead className="bg-muted/50 sticky top-0">
                    <tr>
                      {['Trecho', 'Ext.', 'DN', 'Escavação', 'Lastro', 'Reaterro', 'Assentamento', 'Pavim.', 'Total', 'Total BDI'].map(h => (
                        <th key={h} className="px-2 py-1.5 text-right font-medium text-muted-foreground uppercase tracking-wider whitespace-nowrap first:text-left">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {trechosCalculados.map((t, i) => (
                      <tr key={i} className="border-t border-border hover:bg-muted/30">
                        <td className="px-2 py-1 text-left font-bold text-primary">{t.montante}→{t.jusante}</td>
                        <td className="px-2 py-1 text-right">{(t.extensao ?? 0).toFixed(0)}m</td>
                        <td className="px-2 py-1 text-right">{((t.dn * 1000) ?? 0).toFixed(0)}</td>
                        <td className="px-2 py-1 text-right tabular-nums">{fmt(t.custoEscavacao)}</td>
                        <td className="px-2 py-1 text-right tabular-nums">{fmt(t.custoLastro)}</td>
                        <td className="px-2 py-1 text-right tabular-nums">{fmt(t.custoReaterro)}</td>
                        <td className="px-2 py-1 text-right tabular-nums">{fmt(t.custoAssentamento)}</td>
                        <td className="px-2 py-1 text-right tabular-nums">{fmt(t.custoPavimentacaoAsfalto + t.custoPavimentacaoPasseio)}</td>
                        <td className="px-2 py-1 text-right tabular-nums font-bold">{fmt(t.custoTotal)}</td>
                        <td className="px-2 py-1 text-right tabular-nums font-bold text-primary">{fmt(t.custoTotalBDI)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            </>
          ) : (
            <Card className="p-8 text-center">
              <DollarSign className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
              <p className="font-mono text-sm text-muted-foreground">Processe os cálculos na aba "Rede de Esgoto" para ver o orçamento.</p>
            </Card>
          )}
        </TabsContent>

        {/* ── BDI ── */}
        <TabsContent value="bdi" className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-mono flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-primary" /> Cálculo BDI (Acórdão TCU 2622/2013)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {[
                  { label: 'Administração Central (%)', key: 'administracao' as const },
                  { label: 'Risco (%)', key: 'risco' as const },
                  { label: 'Lucro (%)', key: 'lucro' as const },
                  { label: 'Despesas Financeiras (%)', key: 'financeiro' as const },
                  { label: 'Tributos (%)', key: 'tributos' as const },
                ].map(({ label, key }) => (
                  <div key={key}>
                    <Label className="font-mono text-[9px] text-muted-foreground uppercase">{label}</Label>
                    <Input type="number" step="0.1" value={bdiParams[key]}
                      onChange={e => setBdiParams(prev => ({ ...prev, [key]: parseFloat(e.target.value) || 0 }))}
                      className="h-8 text-xs font-mono" />
                  </div>
                ))}
                <div>
                  <Label className="font-mono text-[9px] text-muted-foreground uppercase">BDI Calculado</Label>
                  <div className="h-8 flex items-center font-mono text-lg font-bold text-primary">
                    {((bdiCalc * 100) ?? 0).toFixed(2)}%
                  </div>
                </div>
              </div>

              <Separator />

              <div>
                <Label className="font-mono text-[9px] text-muted-foreground uppercase mb-2 block">Referências</Label>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(BDI_REFERENCES).map(([name, params]) => (
                    <Button key={name} variant="outline" size="sm" className="text-[10px] font-mono h-7"
                      onClick={() => setBdiParams(params)}>
                      {name} ({((calcularBDI(params) * 100) ?? 0).toFixed(1)}%)
                    </Button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── IMPORTAR CUSTOS ── */}
        <TabsContent value="custom" className="space-y-4">
          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" size="sm" className="font-mono text-xs gap-1" onClick={() => fileRef.current?.click()}>
              <Upload className="w-3 h-3" /> Importar CSV de Custos
            </Button>
            <Button variant="outline" size="sm" className="font-mono text-xs gap-1" onClick={() => setShowAddDialog(true)}>
              <Plus className="w-3 h-3" /> Adicionar Item Manual
            </Button>
            <input ref={fileRef} type="file" accept=".csv,.txt" className="hidden" onChange={handleImportCSV} />
          </div>

          <Card className="p-3">
            <div className="font-mono text-[10px] text-muted-foreground mb-2">
              <strong>Formato CSV esperado:</strong> Codigo;Descricao;Unidade;Preco;Categoria
            </div>
            <div className="font-mono text-[10px] text-muted-foreground">
              Separadores aceitos: vírgula (,) ou ponto-e-vírgula (;). Preços com vírgula ou ponto decimal.
            </div>
          </Card>

          {customCosts.length > 0 && (
            <Card className="overflow-auto max-h-[400px]">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-mono flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-primary" /> Custos Customizados ({customCosts.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <table className="w-full text-[10px] font-mono">
                  <thead className="bg-muted/50">
                    <tr>
                      {['Código', 'Descrição', 'Und', 'Preço', 'Categoria', ''].map(h => (
                        <th key={h} className="px-2 py-1.5 text-left text-muted-foreground">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {customCosts.map(c => (
                      <tr key={c.codigo} className="border-t border-border hover:bg-muted/30">
                        <td className="px-2 py-1 font-bold">{c.codigo}</td>
                        <td className="px-2 py-1">{c.descricao}</td>
                        <td className="px-2 py-1">{c.unidade}</td>
                        <td className="px-2 py-1 text-right font-bold">{fmt(c.precoUnitario)}</td>
                        <td className="px-2 py-1 text-muted-foreground">{c.categoria}</td>
                        <td className="px-2 py-1">
                          <Button variant="ghost" size="sm" className="h-5 w-5 p-0" onClick={() => handleRemoveCustom(c.codigo)}>
                            <Trash2 className="w-3 h-3 text-destructive" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      {/* ── Add Item Dialog ── */}
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-mono text-sm"><Plus className="w-4 h-4 inline mr-1" /> Novo Item de Custo</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs font-mono">Código</Label>
              <Input value={newItem.codigo || ''} onChange={e => setNewItem({ ...newItem, codigo: e.target.value })}
                placeholder="CUSTOM-001" className="h-8 text-xs font-mono" />
            </div>
            <div>
              <Label className="text-xs font-mono">Unidade</Label>
              <Input value={newItem.unidade || ''} onChange={e => setNewItem({ ...newItem, unidade: e.target.value })}
                placeholder="m³" className="h-8 text-xs font-mono" />
            </div>
            <div className="col-span-2">
              <Label className="text-xs font-mono">Descrição</Label>
              <Input value={newItem.descricao || ''} onChange={e => setNewItem({ ...newItem, descricao: e.target.value })}
                placeholder="Descrição do serviço..." className="h-8 text-xs font-mono" />
            </div>
            <div>
              <Label className="text-xs font-mono">Preço Unitário (R$)</Label>
              <Input type="number" step="0.01" value={newItem.precoUnitario || ''}
                onChange={e => setNewItem({ ...newItem, precoUnitario: parseFloat(e.target.value) || 0 })}
                className="h-8 text-xs font-mono" />
            </div>
            <div>
              <Label className="text-xs font-mono">Categoria</Label>
              <Input value={newItem.categoria || ''} onChange={e => setNewItem({ ...newItem, categoria: e.target.value })}
                placeholder="Geral" className="h-8 text-xs font-mono" />
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline" size="sm">Cancelar</Button></DialogClose>
            <Button size="sm" onClick={handleAddItem}>Adicionar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
