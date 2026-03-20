import { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, X, Pencil, Trash2, Plus, ArrowLeft, Download, Eye, EyeOff, FileCode2, ChevronDown, ChevronUp, MapPin, Ruler, Mountain } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Checkbox } from '@/components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import type { TrechoRede } from '@/lib/engines/engineeringTypes';

interface ImportPreviewProps {
  trechos: TrechoRede[];
  sourceFormat: string;
  fileName: string;
  onConfirm: (trechos: TrechoRede[]) => void;
  onCancel: () => void;
}

const FIELD_CONFIG: Array<{
  key: keyof TrechoRede;
  label: string;
  type: 'text' | 'number';
  width: string;
  essential: boolean;
}> = [
  { key: 'montante', label: 'Montante', type: 'text', width: 'w-24', essential: true },
  { key: 'jusante', label: 'Jusante', type: 'text', width: 'w-24', essential: true },
  { key: 'extensao', label: 'Extensão (m)', type: 'number', width: 'w-20', essential: true },
  { key: 'dn', label: 'DN (m)', type: 'number', width: 'w-16', essential: true },
  { key: 'material', label: 'Material', type: 'text', width: 'w-20', essential: false },
  { key: 'declividade', label: 'Declividade', type: 'number', width: 'w-20', essential: true },
  { key: 'cotaTerrenoMontante', label: 'CT Mont.', type: 'number', width: 'w-18', essential: false },
  { key: 'cotaTerrenoJusante', label: 'CT Jus.', type: 'number', width: 'w-18', essential: false },
  { key: 'cotaFundoMontante', label: 'CF Mont.', type: 'number', width: 'w-18', essential: false },
  { key: 'cotaFundoJusante', label: 'CF Jus.', type: 'number', width: 'w-18', essential: false },
  { key: 'profundidade', label: 'Prof. (m)', type: 'number', width: 'w-18', essential: false },
  { key: 'coordX', label: 'X', type: 'number', width: 'w-22', essential: false },
  { key: 'coordY', label: 'Y', type: 'number', width: 'w-22', essential: false },
  { key: 'nomeRua', label: 'Rua', type: 'text', width: 'w-28', essential: false },
];

// ── LISP Scripts Reference ──────────────────────────────────────────────────
const LISP_SCRIPTS = [
  {
    name: 'extrair_prosaneamento_v5.lsp',
    command: 'EXTRAI_REDE',
    description: 'Extração completa da rede de esgoto (Civil 3D / ProSaneamento)',
    version: 'v5',
    attributes: [
      { tag: 'MONTANTE', field: 'montante', icon: '🔵', desc: 'Nome do PV montante' },
      { tag: 'JUSANTE', field: 'jusante', icon: '🔴', desc: 'Nome do PV jusante' },
      { tag: 'EXTENSAO', field: 'extensao', icon: '📏', desc: 'Comprimento do trecho (m)' },
      { tag: 'DIAMETRO', field: 'dn', icon: '⭕', desc: 'Diâmetro nominal (mm)' },
      { tag: 'DECLIV', field: 'declividade', icon: '📐', desc: 'Declividade (m/m)' },
      { tag: 'COTATERRM', field: 'cotaTerrenoMontante', icon: '⛰️', desc: 'Cota terreno montante' },
      { tag: 'COTATERRJ', field: 'cotaTerrenoJusante', icon: '⛰️', desc: 'Cota terreno jusante' },
      { tag: 'COTACOLM', field: 'cotaFundoMontante', icon: '🔽', desc: 'Cota coletor montante' },
      { tag: 'COTACOLJ', field: 'cotaFundoJusante', icon: '🔽', desc: 'Cota coletor jusante' },
      { tag: 'PROFM', field: 'profundidade', icon: '📍', desc: 'Profundidade montante' },
      { tag: 'PROFJ', field: 'profundidade', icon: '📍', desc: 'Profundidade jusante' },
      { tag: 'X_Montante', field: 'coordX', icon: '🗺️', desc: 'Coordenada X (ponto inserção)' },
      { tag: 'Y_Montante', field: 'coordY', icon: '🗺️', desc: 'Coordenada Y (ponto inserção)' },
    ],
    entities: ['INSERT (blocos com ATTRIB)', 'LWPOLYLINE', 'LINE'],
  },
  {
    name: 'extrair_prosaneamento_v4.lsp',
    command: 'EXTRAI_REDE',
    description: 'Versão corrigida (stringp/consp fix) — mesmos atributos do v5',
    version: 'v4',
    attributes: [
      { tag: 'MONTANTE / PV_MONT', field: 'montante', icon: '🔵', desc: 'Nome PV montante (fallback: PV_MONT)' },
      { tag: 'JUSANTE / PV_JUS', field: 'jusante', icon: '🔴', desc: 'Nome PV jusante (fallback: PV_JUS)' },
      { tag: 'EXTENSAO / COMP', field: 'extensao', icon: '📏', desc: 'Comprimento (fallback: COMP)' },
      { tag: 'DIAMETRO / DN', field: 'dn', icon: '⭕', desc: 'Diâmetro (fallback: DN)' },
      { tag: 'DECLIV / I', field: 'declividade', icon: '📐', desc: 'Declividade (fallback: I)' },
      { tag: 'COTATERRM', field: 'cotaTerrenoMontante', icon: '⛰️', desc: 'Cota terreno montante' },
      { tag: 'COTATERRJ', field: 'cotaTerrenoJusante', icon: '⛰️', desc: 'Cota terreno jusante' },
      { tag: 'COTACOLM', field: 'cotaFundoMontante', icon: '🔽', desc: 'Cota coletor montante' },
      { tag: 'COTACOLJ', field: 'cotaFundoJusante', icon: '🔽', desc: 'Cota coletor jusante' },
    ],
    entities: ['INSERT (blocos com ATTRIB)', 'LWPOLYLINE', 'LINE'],
  },
  {
    name: 'lst_materiais_obra.lsp',
    command: 'GERA_OS',
    description: 'Gera lista de materiais e OS (quantitativos automáticos)',
    version: 'v1',
    attributes: [
      { tag: 'MONTANTE', field: 'montante', icon: '🔵', desc: 'Nome PV montante' },
      { tag: 'JUSANTE', field: 'jusante', icon: '🔴', desc: 'Nome PV jusante' },
      { tag: 'EXTENSAO', field: 'extensao', icon: '📏', desc: 'Extensão do trecho' },
      { tag: 'DIAMETRO', field: 'dn', icon: '⭕', desc: 'DN do tubo' },
      { tag: 'PROFM', field: 'profundidade', icon: '📍', desc: 'Profundidade (para anéis/degraus)' },
    ],
    entities: ['INSERT (blocos de rede)'],
  },
  {
    name: 'gerar_os_civil3d.lsp',
    command: 'GERA_OS_CSV',
    description: 'Ordens de serviço a partir de pipe networks do Civil 3D',
    version: 'v4',
    attributes: [
      { tag: 'MONTANTE', field: 'montante', icon: '🔵', desc: 'PV de montante' },
      { tag: 'JUSANTE', field: 'jusante', icon: '🔴', desc: 'PV de jusante' },
      { tag: 'DIAMETRO', field: 'dn', icon: '⭕', desc: 'Diâmetro nominal' },
      { tag: 'EXTENSAO', field: 'extensao', icon: '📏', desc: 'Extensão' },
    ],
    entities: ['INSERT'],
  },
  {
    name: 'dimen_ph.fas (NBR 5626)',
    command: 'XDATA nos objetos',
    description: 'Dimensionamento hidráulico — dados armazenados como XDATA nos objetos do desenho (cotas, vazões, DN, velocidade, perdas)',
    version: 'compilado',
    attributes: [
      { tag: 'XDATA:Vazão', field: 'vazaoM3s', icon: '💧', desc: 'Vazão calculada (L/min ou m³/s)' },
      { tag: 'XDATA:DN', field: 'dn', icon: '⭕', desc: 'Diâmetro nominal dimensionado' },
      { tag: 'XDATA:Velocidade', field: 'declividade', icon: '⚡', desc: 'Velocidade no trecho (m/s)' },
      { tag: 'XDATA:J (perda unit.)', field: 'declividade', icon: '📐', desc: 'Perda de carga unitária (m/m)' },
      { tag: 'XDATA:Comp.Real', field: 'extensao', icon: '📏', desc: 'Comprimento real do trecho' },
      { tag: 'XDATA:Comp.Total', field: 'extensao', icon: '📏', desc: 'Comp. real + equivalente' },
      { tag: 'XDATA:Perda Carga', field: 'profundidade', icon: '📉', desc: 'Perda de carga total no trecho' },
      { tag: 'XDATA:Pressão Disp.', field: 'cotaTerrenoMontante', icon: '🔵', desc: 'Pressão disponível (mca)' },
      { tag: 'XDATA:Cota', field: 'cotaTerrenoMontante', icon: '⛰️', desc: 'Cota do ponto (m) — última coluna da planilha' },
    ],
    entities: ['XDATA em LINE, LWPOLYLINE, INSERT (app: DIMEN_PH, PLANILHA_PV)'],
  },
  {
    name: 'dim_hid.fas (NBR 10897)',
    command: 'XDATA nos objetos',
    description: 'Dimensionamento de hidrantes — dados XDATA com vazão, DN, velocidade, perdas de carga e cotas',
    version: 'compilado',
    attributes: [
      { tag: 'XDATA:Vazão', field: 'vazaoM3s', icon: '💧', desc: 'Vazão do sprinkler/hidrante' },
      { tag: 'XDATA:DN', field: 'dn', icon: '⭕', desc: 'Diâmetro nominal' },
      { tag: 'XDATA:Velocidade', field: 'declividade', icon: '⚡', desc: 'Velocidade (m/s)' },
      { tag: 'XDATA:Perda Carga', field: 'profundidade', icon: '📉', desc: 'Perda de carga total' },
      { tag: 'XDATA:Cota', field: 'cotaTerrenoMontante', icon: '⛰️', desc: 'Cota do ponto (m)' },
    ],
    entities: ['XDATA em entidades (app: DIM_HID)'],
  },
  {
    name: 'dim_epnt.fas / dim_ramif.fas / dim_anel.fas',
    command: 'XDATA nos objetos',
    description: 'Dimensionamento por ponto extremo, ramificação e anel — dados XDATA complementares',
    version: 'compilado',
    attributes: [
      { tag: 'XDATA:Vazão', field: 'vazaoM3s', icon: '💧', desc: 'Vazão calculada' },
      { tag: 'XDATA:DN', field: 'dn', icon: '⭕', desc: 'Diâmetro dimensionado' },
      { tag: 'XDATA:Comp.Equiv', field: 'extensao', icon: '📏', desc: 'Comprimento equivalente (conexões)' },
      { tag: 'XDATA:Cota', field: 'cotaTerrenoMontante', icon: '⛰️', desc: 'Cota do ponto' },
    ],
    entities: ['XDATA em entidades (app: DIM_EPNT, DIM_RAMIF, DIM_ANEL)'],
  },
];

// Check which LISP attributes were found in the data
function getLispCoverage(trechos: TrechoRede[]) {
  if (trechos.length === 0) return {};
  const sample = trechos.slice(0, 10);
  return {
    montante: sample.some(t => t.montante && t.montante !== ''),
    jusante: sample.some(t => t.jusante && t.jusante !== ''),
    extensao: sample.some(t => t.extensao > 0),
    dn: sample.some(t => t.dn > 0),
    declividade: sample.some(t => t.declividade > 0),
    cotaTerrenoMontante: sample.some(t => t.cotaTerrenoMontante > 0),
    cotaTerrenoJusante: sample.some(t => t.cotaTerrenoJusante > 0),
    cotaFundoMontante: sample.some(t => t.cotaFundoMontante > 0),
    cotaFundoJusante: sample.some(t => t.cotaFundoJusante > 0),
    profundidade: sample.some(t => t.profundidade > 0),
    coordX: sample.some(t => t.coordX !== 0),
    coordY: sample.some(t => t.coordY !== 0),
    vazaoM3s: sample.some(t => t.vazaoM3s > 0),
  };
}

function LispReferencePanel({ trechos, sourceFormat }: { trechos: TrechoRede[]; sourceFormat: string }) {
  const [openScript, setOpenScript] = useState<string | null>(null);
  const coverage = getLispCoverage(trechos);
  const isDxfLike = ['DXF', 'DWG', 'IFC'].includes(sourceFormat.toUpperCase());

  return (
    <Card className="p-4 border-accent/30 bg-accent/5 space-y-3">
      <div className="flex items-center gap-2">
        <FileCode2 className="w-4 h-4 text-accent-foreground" />
        <h4 className="font-mono font-bold text-xs uppercase">Scripts LISP — Referência de Extração</h4>
        {isDxfLike && (
          <Badge variant="secondary" className="text-[9px] ml-auto">
            Mapeamento ativo para {sourceFormat}
          </Badge>
        )}
      </div>
      <p className="text-[10px] text-muted-foreground font-mono">
        Estes scripts definem os atributos que a plataforma busca nos arquivos CAD. 
        {isDxfLike ? ' Os campos com ✅ foram encontrados nos seus dados.' : ' Importe um DXF para ver a cobertura.'}
      </p>

      <div className="space-y-1">
        {LISP_SCRIPTS.map(script => {
          const isOpen = openScript === script.name;
          const foundCount = script.attributes.filter(a => coverage[a.field as keyof typeof coverage]).length;
          const totalAttrs = script.attributes.length;

          return (
            <Collapsible key={script.name} open={isOpen} onOpenChange={() => setOpenScript(isOpen ? null : script.name)}>
              <CollapsibleTrigger className="w-full">
                <div className="flex items-center gap-2 p-2 rounded hover:bg-muted/50 transition-colors cursor-pointer text-left w-full">
                  {isOpen ? <ChevronUp className="w-3 h-3 shrink-0" /> : <ChevronDown className="w-3 h-3 shrink-0" />}
                  <FileCode2 className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span className="font-mono text-[11px] font-semibold flex-1 truncate">{script.name}</span>
                  <Badge variant="outline" className="text-[9px] shrink-0">{script.command}</Badge>
                  {isDxfLike && (
                    <Badge 
                      variant={foundCount === totalAttrs ? 'default' : foundCount > 0 ? 'secondary' : 'destructive'} 
                      className="text-[9px] shrink-0"
                    >
                      {foundCount}/{totalAttrs}
                    </Badge>
                  )}
                </div>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="ml-6 mb-2 space-y-2">
                  <p className="text-[10px] text-muted-foreground font-mono">{script.description}</p>
                  <div className="text-[10px] font-mono text-muted-foreground">
                    Entidades: {script.entities.join(', ')}
                  </div>
                  <div className="grid gap-1">
                    {script.attributes.map(attr => {
                      const found = coverage[attr.field as keyof typeof coverage];
                      return (
                        <div key={attr.tag} className={`flex items-center gap-2 px-2 py-1 rounded text-[10px] font-mono ${
                          found ? 'bg-primary/10 text-foreground' : 'bg-muted/30 text-muted-foreground'
                        }`}>
                          <span className="w-4 text-center">{isDxfLike ? (found ? '✅' : '❌') : attr.icon}</span>
                          <code className="bg-background px-1 rounded font-bold">{attr.tag}</code>
                          <span className="text-muted-foreground">→</span>
                          <span className="flex-1">{attr.desc}</span>
                          <code className="text-primary/70">{attr.field}</code>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </CollapsibleContent>
            </Collapsible>
          );
        })}
      </div>

      {/* Coverage summary */}
      {isDxfLike && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-2 border-t">
          <div className="flex items-center gap-1.5 text-[10px] font-mono">
            <MapPin className="w-3 h-3 text-primary" />
            <span>Coordenadas: {coverage.coordX ? '✅' : '❌'}</span>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] font-mono">
            <Mountain className="w-3 h-3 text-primary" />
            <span>Cotas: {coverage.cotaTerrenoMontante ? '✅' : '❌'}</span>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] font-mono">
            <Ruler className="w-3 h-3 text-primary" />
            <span>Extensão: {coverage.extensao ? '✅' : '❌'}</span>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] font-mono">
            <span className="w-3 h-3 text-center">💧</span>
            <span>Vazão: {coverage.vazaoM3s ? '✅' : '❌'}</span>
          </div>
        </div>
      )}
    </Card>
  );
}

export function ImportPreview({ trechos: initialTrechos, sourceFormat, fileName, onConfirm, onCancel }: ImportPreviewProps) {
  const [trechos, setTrechos] = useState<TrechoRede[]>(() => initialTrechos.map(t => ({ ...t })));
  const [selected, setSelected] = useState<Set<number>>(() => new Set(trechos.map((_, i) => i)));
  const [editingCell, setEditingCell] = useState<{ row: number; field: keyof TrechoRede } | null>(null);
  const [editValue, setEditValue] = useState('');
  const [showAllCols, setShowAllCols] = useState(false);

  const visibleFields = showAllCols ? FIELD_CONFIG : FIELD_CONFIG.filter(f => f.essential);

  const toggleSelect = useCallback((idx: number) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  }, []);

  const toggleAll = useCallback(() => {
    if (selected.size === trechos.length) setSelected(new Set());
    else setSelected(new Set(trechos.map((_, i) => i)));
  }, [selected.size, trechos.length]);

  const startEdit = useCallback((row: number, field: keyof TrechoRede) => {
    setEditingCell({ row, field });
    setEditValue(String(trechos[row][field] ?? ''));
  }, [trechos]);

  const commitEdit = useCallback(() => {
    if (!editingCell) return;
    const { row, field } = editingCell;
    const fieldDef = FIELD_CONFIG.find(f => f.key === field);
    
    setTrechos(prev => {
      const next = [...prev];
      const t = { ...next[row] };
      if (fieldDef?.type === 'number') {
        (t as any)[field] = parseFloat(editValue.replace(',', '.')) || 0;
      } else {
        (t as any)[field] = editValue;
      }
      next[row] = t;
      return next;
    });
    setEditingCell(null);
  }, [editingCell, editValue]);

  const deleteRow = useCallback((idx: number) => {
    setTrechos(prev => prev.filter((_, i) => i !== idx));
    setSelected(prev => {
      const next = new Set<number>();
      for (const s of prev) {
        if (s < idx) next.add(s);
        else if (s > idx) next.add(s - 1);
      }
      return next;
    });
  }, []);

  const addRow = useCallback(() => {
    const newTrecho: TrechoRede = {
      montante: `PV-NOVO-${trechos.length + 1}`,
      jusante: '',
      extensao: 0,
      dn: 0.2,
      material: 'PVC',
      cotaTerrenoMontante: 0,
      cotaTerrenoJusante: 0,
      cotaFundoMontante: 0,
      cotaFundoJusante: 0,
      profundidade: 1.0,
      declividade: 0.005,
      tipoAcessorio: 'PV',
      nomeRua: '',
      coordX: 0,
      coordY: 0,
      vazaoM3s: 0,
      diametroCalculado: 0,
    };
    setTrechos(prev => [...prev, newTrecho]);
    setSelected(prev => new Set([...prev, trechos.length]));
  }, [trechos.length]);

  const handleConfirm = useCallback(() => {
    const selectedTrechos = trechos.filter((_, i) => selected.has(i));
    if (selectedTrechos.length === 0) return;
    onConfirm(selectedTrechos);
  }, [trechos, selected, onConfirm]);

  // Stats
  const withCoords = trechos.filter(t => t.coordX !== 0).length;
  const withElevs = trechos.filter(t => t.cotaTerrenoMontante > 0).length;
  const totalExt = trechos.reduce((s, t) => s + t.extensao, 0);
  const dns = [...new Set(trechos.map(t => t.dn > 1 ? t.dn : t.dn * 1000))];

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
      {/* Header */}
      <Card className="p-4 border-primary/30 bg-primary/5">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h3 className="font-mono font-bold text-sm uppercase flex items-center gap-2">
              <Eye className="w-4 h-4" />
              Preview da Importação
            </h3>
            <p className="text-xs text-muted-foreground font-mono mt-1">
              <Badge variant="outline" className="text-[10px] mr-2">{sourceFormat}</Badge>
              {fileName} — {trechos.length} trechos | {(totalExt ?? 0).toFixed(1)}m | DN: {dns.map(d => `${d}mm`).join(', ')} | {withCoords} georref. | {withElevs} com cotas
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" className="font-mono text-xs gap-1" onClick={() => setShowAllCols(!showAllCols)}>
              {showAllCols ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              {showAllCols ? 'Menos colunas' : 'Todas colunas'}
            </Button>
          </div>
        </div>
      </Card>

      {/* LISP Reference Panel */}
      <LispReferencePanel trechos={trechos} sourceFormat={sourceFormat} />

      {/* Table */}
      <Card className="overflow-hidden">
        <ScrollArea className="max-h-[400px]">
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] font-mono">
              <thead className="bg-muted/70 sticky top-0 z-10">
                <tr>
                  <th className="px-2 py-2 text-left w-8">
                    <Checkbox
                      checked={selected.size === trechos.length && trechos.length > 0}
                      onCheckedChange={toggleAll}
                    />
                  </th>
                  <th className="px-1 py-2 text-center w-6">#</th>
                  {visibleFields.map(f => (
                    <th key={f.key} className={`px-2 py-2 text-left whitespace-nowrap ${f.width}`}>
                      {f.label}
                    </th>
                  ))}
                  <th className="px-2 py-2 w-8"></th>
                </tr>
              </thead>
              <tbody>
                {trechos.map((trecho, idx) => (
                  <tr
                    key={idx}
                    className={`border-t transition-colors ${
                      selected.has(idx) 
                        ? 'bg-background hover:bg-muted/30' 
                        : 'bg-muted/20 opacity-50 hover:opacity-70'
                    }`}
                  >
                    <td className="px-2 py-1">
                      <Checkbox
                        checked={selected.has(idx)}
                        onCheckedChange={() => toggleSelect(idx)}
                      />
                    </td>
                    <td className="px-1 py-1 text-center text-muted-foreground">{idx + 1}</td>
                    {visibleFields.map(f => {
                      const isEditing = editingCell?.row === idx && editingCell?.field === f.key;
                      const val = trecho[f.key as keyof TrechoRede];
                      const safeVal = (typeof val === 'object' || typeof val === 'boolean') ? '—' : val;
                      const displayVal = f.type === 'number' 
                        ? (typeof safeVal === 'number' && safeVal !== 0 ? (safeVal ?? 0).toFixed(f.key === 'coordX' || f.key === 'coordY' ? 2 : 3) : '—')
                        : (safeVal || '—');

                      return (
                        <td key={f.key} className={`px-2 py-1 ${f.width}`}>
                          {isEditing ? (
                            <Input
                              className="h-6 text-[11px] font-mono px-1 w-full"
                              value={editValue}
                              onChange={e => setEditValue(e.target.value)}
                              onBlur={commitEdit}
                              onKeyDown={e => {
                                if (e.key === 'Enter') commitEdit();
                                if (e.key === 'Escape') setEditingCell(null);
                              }}
                              autoFocus
                            />
                          ) : (
                            <span
                              className="cursor-pointer hover:bg-primary/10 px-1 rounded block truncate"
                              onDoubleClick={() => startEdit(idx, f.key)}
                              title={`Duplo clique para editar | ${String(val)}`}
                            >
                              {displayVal}
                            </span>
                          )}
                        </td>
                      );
                    })}
                    <td className="px-1 py-1">
                      <button
                        onClick={() => deleteRow(idx)}
                        className="text-destructive/50 hover:text-destructive transition-colors p-0.5"
                        title="Remover trecho"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ScrollArea>
      </Card>

      {/* Actions */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="font-mono text-xs gap-1" onClick={onCancel}>
            <ArrowLeft className="w-3 h-3" /> Voltar
          </Button>
          <Button variant="outline" size="sm" className="font-mono text-xs gap-1" onClick={addRow}>
            <Plus className="w-3 h-3" /> Adicionar trecho
          </Button>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground font-mono">
            {selected.size} de {trechos.length} selecionados
          </span>
          <Button 
            size="sm" 
            className="font-mono text-xs gap-1.5" 
            onClick={handleConfirm}
            disabled={selected.size === 0}
          >
            <Check className="w-3.5 h-3.5" /> Confirmar e Importar ({selected.size} trechos)
          </Button>
        </div>
      </div>

      <p className="text-[10px] text-muted-foreground font-mono text-center">
        💡 Duplo-clique em qualquer célula para editar. Desmarque trechos que não deseja importar.
      </p>
    </motion.div>
  );
}
