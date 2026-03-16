/**
 * RDOUnificado.tsx — Relatorio Diario de Obra Unificado
 * Combina RDO original (Supabase) e Hydro RDO (localStorage) em uma unica pagina.
 */
import { useState, useMemo, useCallback, useEffect } from 'react';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { useProjectStore } from '@/store/useProjectStore';
import {
  getRDOs, saveRDO, excluirRDO, DEFAULT_SERVICES,
  type RDOEntry,
} from '@/lib/engines/rdoEngine';
import {
  gerarMedicoesMensais, gerarCurvaS,
  type MedicaoMensal, type CurvaSPonto,
} from '@/lib/engines/rdoIntegration';
import {
  FileText, Plus, Trash2, Download, MapPin, Calendar, Users, Wrench,
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
interface EquipRow {
  nome: string;
  qtd: number;
  horas: number;
  custoHora: number;
}

const TERRENO_OPTS = ['seco', 'umido', 'lamacento', 'alagado'] as const;
const CLIMA_OPTS = ['bom', 'nublado', 'chuva', 'impraticavel'] as const;
const HH_RATE = 25; // R$/HH

function generateMonths(start: string, count: number): string[] {
  const months: string[] = [];
  const [y, m] = start.split('-').map(Number);
  for (let i = 0; i < count; i++) {
    const date = new Date(y, m - 1 + i, 1);
    months.push(
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
    );
  }
  return months;
}

function downloadCSV(content: string, filename: string) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export default function RDOUnificado() {
  const { trechosCalculados } = useProjectStore();

  // ---- shared state ----
  const [rdos, setRdos] = useState<RDOEntry[]>([]);
  const [activeTab, setActiveTab] = useState('novo');

  const reload = useCallback(() => setRdos(getRDOs()), []);
  useEffect(() => { reload(); }, [reload]);

  // ===================== TAB 1 — Novo RDO =================================
  const [data, setData] = useState(new Date().toISOString().slice(0, 10));
  const [terreno, setTerreno] = useState<string>('seco');
  const [clima, setClima] = useState<string>('bom');
  const [gps, setGps] = useState<string>('');

  // equipe
  const [encarregado, setEncarregado] = useState(1);
  const [oficial, setOficial] = useState(2);
  const [ajudante, setAjudante] = useState(3);
  const [operador, setOperador] = useState(1);
  const totalHH = (encarregado + oficial + ajudante + operador) * 8;
  const custoHH = totalHH * HH_RATE;

  // equipamentos
  const [equips, setEquips] = useState<EquipRow[]>([
    { nome: 'Retroescavadeira', qtd: 1, horas: 8, custoHora: 180 },
  ]);
  const addEquip = () =>
    setEquips(prev => [...prev, { nome: '', qtd: 1, horas: 8, custoHora: 0 }]);
  const removeEquip = (i: number) =>
    setEquips(prev => prev.filter((_, idx) => idx !== i));
  const updateEquip = (i: number, field: keyof EquipRow, val: string | number) =>
    setEquips(prev => prev.map((e, idx) => (idx === i ? { ...e, [field]: val } : e)));

  // servico / trecho
  const [servico, setServico] = useState(DEFAULT_SERVICES[0]);
  const [trechoId, setTrechoId] = useState('');
  const [metros, setMetros] = useState(0);
  const [obs, setObs] = useState('');

  const handleGPS = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation nao suportado');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coord = `${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`;
        setGps(coord);
        toast.success(`GPS: ${coord}`);
      },
      () => toast.error('Falha ao obter GPS'),
    );
  };

  const handleSave = () => {
    const rdo: RDOEntry = {
      id: `RDO-${Date.now().toString(36)}`,
      data,
      condicaoTempo: clima as RDOEntry['condicaoTempo'],
      equipe: `Enc:${encarregado} Of:${oficial} Aj:${ajudante} Op:${operador}`,
      efetivo: [
        { cargo: 'Encarregado', qtd: encarregado },
        { cargo: 'Oficial', qtd: oficial },
        { cargo: 'Ajudante', qtd: ajudante },
        { cargo: 'Operador', qtd: operador },
      ],
      equipamentos: equips.map(e => ({ nome: e.nome, qtd: e.qtd, horas: e.horas })),
      trechoId,
      servicosExecutados: servico,
      metrosAvancados: metros,
      fotos: [],
      observacoes: `[Terreno:${terreno}]${gps ? ` [GPS:${gps}]` : ''} ${obs}`.trim(),
      assinatura: '',
      status: 'rascunho',
    };
    saveRDO(rdo);
    reload();
    toast.success('RDO salvo com sucesso');
    // reset
    setMetros(0);
    setObs('');
    setActiveTab('historico');
  };

  // ===================== TAB 2 — Historico =================================
  const [filtroInicio, setFiltroInicio] = useState('');
  const [filtroFim, setFiltroFim] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const rdosFiltrados = useMemo(() => {
    let list = [...rdos].sort((a, b) => b.data.localeCompare(a.data));
    if (filtroInicio) list = list.filter(r => r.data >= filtroInicio);
    if (filtroFim) list = list.filter(r => r.data <= filtroFim);
    return list;
  }, [rdos, filtroInicio, filtroFim]);

  const handleDelete = (id: string) => {
    excluirRDO(id);
    reload();
    toast.info('RDO excluido');
  };

  const handleExportCSV = () => {
    const header = 'Data;Trecho;Metros;Status;Equipe;Servico;Obs\n';
    const rows = rdosFiltrados.map(r =>
      `${r.data};${r.trechoId};${r.metrosAvancados};${r.status};${r.equipe};${r.servicosExecutados};${r.observacoes}`,
    ).join('\n');
    downloadCSV(header + rows, `rdos_export_${Date.now()}.csv`);
    toast.success('CSV exportado');
  };

  // ===================== TAB 3 — Medicao ==================================
  const medicoes = useMemo<MedicaoMensal[]>(() => {
    const extensao = trechosCalculados.reduce((s, t) => s + (t.extensao ?? 0), 0);
    const custo = extensao * 350; // estimativa R$/m
    const meses = generateMonths(data.slice(0, 7), 12);
    return gerarMedicoesMensais(extensao || 1000, custo || 350000, meses);
  }, [trechosCalculados, data]);

  // ===================== TAB 4 — Curva S ==================================
  const curvaS = useMemo<CurvaSPonto[]>(() => {
    return gerarCurvaS(medicoes, 12, 'scurve');
  }, [medicoes]);

  // ===================== RENDER ==========================================
  return (
    <SidebarLayout>
      <div className="p-4 md:p-6 space-y-4 font-mono">
        <div className="flex items-center gap-3">
          <FileText className="h-6 w-6 text-primary" />
          <h1 className="text-xl font-bold tracking-tight">RDO Unificado</h1>
          <Badge variant="outline" className="text-xs">
            {rdos.length} registros
          </Badge>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="novo" className="text-xs gap-1">
              <Plus className="h-3 w-3" /> Novo RDO
            </TabsTrigger>
            <TabsTrigger value="historico" className="text-xs gap-1">
              <Calendar className="h-3 w-3" /> Historico
            </TabsTrigger>
            <TabsTrigger value="medicao" className="text-xs gap-1">
              <FileText className="h-3 w-3" /> Medicao
            </TabsTrigger>
            <TabsTrigger value="curvas" className="text-xs gap-1">
              <Wrench className="h-3 w-3" /> Curva S
            </TabsTrigger>
          </TabsList>

          {/* ============== TAB NOVO RDO ============== */}
          <TabsContent value="novo" className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Plus className="h-4 w-4" /> Novo Relatorio Diario de Obra
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                {/* Row 1: Data / Terreno / Clima / GPS */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Data</Label>
                    <Input
                      type="date"
                      value={data}
                      onChange={e => setData(e.target.value)}
                      className="font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Terreno</Label>
                    <Select value={terreno} onValueChange={setTerreno}>
                      <SelectTrigger className="text-xs font-mono">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TERRENO_OPTS.map(t => (
                          <SelectItem key={t} value={t} className="text-xs font-mono">
                            {t}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Clima</Label>
                    <Select value={clima} onValueChange={setClima}>
                      <SelectTrigger className="text-xs font-mono">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CLIMA_OPTS.map(c => (
                          <SelectItem key={c} value={c} className="text-xs font-mono">
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">GPS</Label>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full text-xs font-mono"
                      onClick={handleGPS}
                    >
                      <MapPin className="h-3 w-3 mr-1" />
                      {gps || 'Capturar GPS'}
                    </Button>
                  </div>
                </div>

                <Separator />

                {/* Equipe */}
                <div>
                  <Label className="text-xs font-semibold flex items-center gap-1 mb-2">
                    <Users className="h-3 w-3" /> Equipe
                  </Label>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {[
                      { label: 'Encarregado', val: encarregado, set: setEncarregado },
                      { label: 'Oficial', val: oficial, set: setOficial },
                      { label: 'Ajudante', val: ajudante, set: setAjudante },
                      { label: 'Operador', val: operador, set: setOperador },
                    ].map(({ label, val, set }) => (
                      <div key={label} className="space-y-1">
                        <Label className="text-xs">{label}</Label>
                        <Input
                          type="number"
                          min={0}
                          value={val}
                          onChange={e => set(Number(e.target.value))}
                          className="font-mono text-xs"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 text-xs text-muted-foreground font-mono">
                    Total HH: {totalHH}h | Custo HH: R$ {custoHH.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} (R${HH_RATE}/HH)
                  </div>
                </div>

                <Separator />

                {/* Equipamentos */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <Label className="text-xs font-semibold flex items-center gap-1">
                      <Wrench className="h-3 w-3" /> Equipamentos
                    </Label>
                    <Button variant="ghost" size="sm" onClick={addEquip} className="text-xs h-6">
                      <Plus className="h-3 w-3 mr-1" /> Adicionar
                    </Button>
                  </div>
                  <div className="space-y-2">
                    {equips.map((eq, i) => (
                      <div key={i} className="grid grid-cols-5 gap-2 items-end">
                        <div className="col-span-1 space-y-1">
                          <Label className="text-[10px]">Nome</Label>
                          <Input
                            value={eq.nome}
                            onChange={e => updateEquip(i, 'nome', e.target.value)}
                            className="font-mono text-xs"
                            placeholder="Ex: Retro"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[10px]">Qtd</Label>
                          <Input
                            type="number"
                            min={0}
                            value={eq.qtd}
                            onChange={e => updateEquip(i, 'qtd', Number(e.target.value))}
                            className="font-mono text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[10px]">Horas</Label>
                          <Input
                            type="number"
                            min={0}
                            value={eq.horas}
                            onChange={e => updateEquip(i, 'horas', Number(e.target.value))}
                            className="font-mono text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[10px]">R$/h</Label>
                          <Input
                            type="number"
                            min={0}
                            value={eq.custoHora}
                            onChange={e => updateEquip(i, 'custoHora', Number(e.target.value))}
                            className="font-mono text-xs"
                          />
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removeEquip(i)}
                          className="h-8 text-destructive"
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    ))}
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground font-mono">
                    Custo equip: R$ {equips.reduce((s, e) => s + e.qtd * e.horas * e.custoHora, 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </div>
                </div>

                <Separator />

                {/* Servico / Trecho / Metros */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Servico</Label>
                    <Select value={servico} onValueChange={setServico}>
                      <SelectTrigger className="text-xs font-mono">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {DEFAULT_SERVICES.map(s => (
                          <SelectItem key={s} value={s} className="text-xs font-mono">
                            {s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Trecho</Label>
                    <Select value={trechoId} onValueChange={setTrechoId}>
                      <SelectTrigger className="text-xs font-mono">
                        <SelectValue placeholder="Selecione trecho" />
                      </SelectTrigger>
                      <SelectContent>
                        {trechosCalculados.length > 0 ? (
                          trechosCalculados.map(t => (
                            <SelectItem
                              key={t.id ?? `${t.pvMontante}-${t.pvJusante}`}
                              value={t.id ?? `${t.pvMontante}-${t.pvJusante}`}
                              className="text-xs font-mono"
                            >
                              {t.pvMontante} → {t.pvJusante} ({t.extensao?.toFixed(1)}m)
                            </SelectItem>
                          ))
                        ) : (
                          <SelectItem value="sem-trecho" className="text-xs font-mono">
                            Nenhum trecho importado
                          </SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Metros avancados</Label>
                    <Input
                      type="number"
                      min={0}
                      step={0.1}
                      value={metros}
                      onChange={e => setMetros(Number(e.target.value))}
                      className="font-mono text-xs"
                    />
                  </div>
                </div>

                {/* Observacoes */}
                <div className="space-y-1">
                  <Label className="text-xs">Observacoes</Label>
                  <Textarea
                    value={obs}
                    onChange={e => setObs(e.target.value)}
                    className="font-mono text-xs min-h-[60px]"
                    placeholder="Observacoes, ocorrencias, justificativas..."
                  />
                </div>

                {/* Status + Save */}
                <div className="flex items-center justify-between pt-2">
                  <Badge variant="secondary" className="text-xs font-mono">
                    rascunho
                  </Badge>
                  <Button onClick={handleSave} className="text-xs font-mono">
                    <FileText className="h-3 w-3 mr-1" /> Salvar RDO
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ============== TAB HISTORICO ============== */}
          <TabsContent value="historico" className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Calendar className="h-4 w-4" /> Historico de RDOs
                  </CardTitle>
                  <Button variant="outline" size="sm" onClick={handleExportCSV} className="text-xs font-mono">
                    <Download className="h-3 w-3 mr-1" /> Exportar CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                {/* Filtros */}
                <div className="flex gap-3 items-end">
                  <div className="space-y-1">
                    <Label className="text-xs">De</Label>
                    <Input
                      type="date"
                      value={filtroInicio}
                      onChange={e => setFiltroInicio(e.target.value)}
                      className="font-mono text-xs w-[150px]"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Ate</Label>
                    <Input
                      type="date"
                      value={filtroFim}
                      onChange={e => setFiltroFim(e.target.value)}
                      className="font-mono text-xs w-[150px]"
                    />
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs"
                    onClick={() => { setFiltroInicio(''); setFiltroFim(''); }}
                  >
                    Limpar
                  </Button>
                </div>

                {/* Table */}
                <div className="border rounded-md overflow-auto">
                  <table className="w-full text-xs font-mono">
                    <thead className="bg-muted/50">
                      <tr>
                        <th className="p-2 text-left">Data</th>
                        <th className="p-2 text-left">Trecho</th>
                        <th className="p-2 text-right">Metros</th>
                        <th className="p-2 text-center">Status</th>
                        <th className="p-2 text-left">Equipe</th>
                        <th className="p-2 text-center">Acoes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rdosFiltrados.length === 0 && (
                        <tr>
                          <td colSpan={6} className="p-4 text-center text-muted-foreground">
                            Nenhum RDO encontrado
                          </td>
                        </tr>
                      )}
                      {rdosFiltrados.map(r => (
                        <>
                          <tr
                            key={r.id}
                            className="border-t cursor-pointer hover:bg-muted/30 transition-colors"
                            onClick={() => setExpandedId(expandedId === r.id ? null : r.id)}
                          >
                            <td className="p-2">{r.data}</td>
                            <td className="p-2">{r.trechoId || '-'}</td>
                            <td className="p-2 text-right">{r.metrosAvancados.toFixed(1)}</td>
                            <td className="p-2 text-center">
                              <Badge
                                variant={
                                  r.status === 'aprovado' ? 'default' :
                                  r.status === 'rejeitado' ? 'destructive' :
                                  'secondary'
                                }
                                className="text-[10px]"
                              >
                                {r.status}
                              </Badge>
                            </td>
                            <td className="p-2 truncate max-w-[120px]">{r.equipe}</td>
                            <td className="p-2 text-center">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-6 w-6 p-0 text-destructive"
                                onClick={e => { e.stopPropagation(); handleDelete(r.id); }}
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </td>
                          </tr>
                          {expandedId === r.id && (
                            <tr key={`${r.id}-detail`} className="bg-muted/20">
                              <td colSpan={6} className="p-3 space-y-1">
                                <div><span className="text-muted-foreground">Servico:</span> {r.servicosExecutados}</div>
                                <div><span className="text-muted-foreground">Clima:</span> {r.condicaoTempo}</div>
                                <div><span className="text-muted-foreground">Efetivo:</span> {r.efetivo?.map(e => `${e.cargo}:${e.qtd}`).join(', ') || '-'}</div>
                                <div><span className="text-muted-foreground">Equipamentos:</span> {r.equipamentos?.map(e => `${e.nome}(${e.qtd}x${e.horas}h)`).join(', ') || '-'}</div>
                                <div><span className="text-muted-foreground">Obs:</span> {r.observacoes || '-'}</div>
                              </td>
                            </tr>
                          )}
                        </>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ============== TAB MEDICAO ============== */}
          <TabsContent value="medicao" className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <FileText className="h-4 w-4" /> Boletim de Medicao Mensal
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="border rounded-md overflow-auto">
                  <table className="w-full text-xs font-mono">
                    <thead className="bg-muted/50">
                      <tr>
                        <th className="p-2 text-left">Mes</th>
                        <th className="p-2 text-center">Med#</th>
                        <th className="p-2 text-right">Metros</th>
                        <th className="p-2 text-right">Acum (m)</th>
                        <th className="p-2 text-right">% Exec</th>
                        <th className="p-2 text-right">Valor (R$)</th>
                        <th className="p-2 text-right">Val Acum (R$)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {medicoes.map(m => (
                        <tr key={m.mesRef} className="border-t hover:bg-muted/30">
                          <td className="p-2">{m.mesRef}</td>
                          <td className="p-2 text-center">{m.numMedicao}</td>
                          <td className="p-2 text-right">{m.metrosExecutados.toFixed(1)}</td>
                          <td className="p-2 text-right">{m.metrosAcumulados.toFixed(1)}</td>
                          <td className="p-2 text-right">
                            <Badge variant={m.percentExec > 0 ? 'default' : 'secondary'} className="text-[10px]">
                              {m.percentExec.toFixed(1)}%
                            </Badge>
                          </td>
                          <td className="p-2 text-right">{m.valorMedido.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
                          <td className="p-2 text-right">{m.valorAcumulado.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ============== TAB CURVA S ============== */}
          <TabsContent value="curvas" className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Wrench className="h-4 w-4" /> Curva S — Planejado vs Executado
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-[350px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={curvaS} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                      <XAxis
                        dataKey="mesRef"
                        tick={{ fontSize: 10, fontFamily: 'monospace' }}
                      />
                      <YAxis
                        tick={{ fontSize: 10, fontFamily: 'monospace' }}
                        domain={[0, 100]}
                        unit="%"
                      />
                      <Tooltip
                        contentStyle={{ fontSize: 11, fontFamily: 'monospace' }}
                        formatter={(value: number) => [`${value.toFixed(1)}%`]}
                      />
                      <Area
                        type="monotone"
                        dataKey="planejado"
                        name="Planejado"
                        stroke="hsl(var(--muted-foreground))"
                        fill="hsl(var(--muted))"
                        fillOpacity={0.3}
                        strokeDasharray="5 5"
                        strokeWidth={2}
                      />
                      <Area
                        type="monotone"
                        dataKey="executado"
                        name="Executado"
                        stroke="hsl(var(--primary))"
                        fill="hsl(var(--primary))"
                        fillOpacity={0.15}
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                {/* Legend */}
                <div className="flex items-center justify-center gap-6 mt-3 text-xs font-mono text-muted-foreground">
                  <div className="flex items-center gap-1">
                    <div className="w-4 h-[2px] border-t-2 border-dashed border-muted-foreground" />
                    Planejado
                  </div>
                  <div className="flex items-center gap-1">
                    <div className="w-4 h-[2px] bg-primary" />
                    Executado
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </SidebarLayout>
  );
}
