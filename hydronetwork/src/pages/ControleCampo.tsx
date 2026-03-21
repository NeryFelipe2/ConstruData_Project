import { useState, useMemo, useRef, useCallback } from 'react';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import {
  useProjectStore, loadDemoProject, updateTrechoStatus, getProjectState,
  addMedicao, getMedicoesTrecho, getProgressoTrecho, removeMedicao,
  type ServicoTipo, type MedicaoTrecho as MedicaoTrechoType,
} from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import {
  MapPin, List, AlertTriangle, Play, Upload,
  CheckCircle2, Clock, Shovel, PauseCircle, Eye,
  Search, Filter, History, User, Save, Plus, Trash2,
  Ruler, Layers, TrendingUp,
} from 'lucide-react';
import { MapContainer, TileLayer, Polyline, Popup, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { useVirtualizer } from '@tanstack/react-virtual';
import type { TrechoRede } from '@/lib/engines/engineeringTypes';
import { RDODailySummary } from '@/components/rdo/RDODailySummary';
import { RDOExportButtons } from '@/components/rdo/RDOExportButtons';

// ── Status config ──
type StatusExec = TrechoRede['statusExec'];

const STATUS_CONFIG: Record<NonNullable<StatusExec>, { label: string; color: string; mapColor: string; icon: React.ComponentType<any> }> = {
  planejado:    { label: 'Planejado',     color: 'bg-slate-100 text-slate-700',    mapColor: '#94a3b8', icon: Clock },
  levantado:    { label: 'Levantado',     color: 'bg-amber-100 text-amber-800',    mapColor: '#f59e0b', icon: Eye },
  em_andamento: { label: 'Em Andamento',  color: 'bg-blue-100 text-blue-800',      mapColor: '#3b82f6', icon: Shovel },
  concluido:    { label: 'Concluído',     color: 'bg-green-100 text-green-800',    mapColor: '#16a34a', icon: CheckCircle2 },
  paralisado:   { label: 'Paralisado',    color: 'bg-red-100 text-red-800',        mapColor: '#ef4444', icon: PauseCircle },
};


const SERVICO_CONFIG: Record<ServicoTipo, { label: string; color: string }> = {
  escavacao:     { label: 'Escavação',     color: 'bg-amber-500' },
  assentamento:  { label: 'Assentamento',  color: 'bg-blue-500' },
  reaterro:      { label: 'Reaterro',      color: 'bg-orange-500' },
  pavimentacao:  { label: 'Pavimentação',  color: 'bg-slate-500' },
  teste:         { label: 'Teste',         color: 'bg-green-500' },
};

function getMapColor(t: TrechoRede): string {
  if (t.statusExec && STATUS_CONFIG[t.statusExec]) return STATUS_CONFIG[t.statusExec].mapColor;
  return '#94a3b8'; // default: planejado
}

/**
 * UTM → WGS84 (hemisfério sul, compatível com SIRGAS 2000 / SAD69)
 * Algoritmo: projeção Transversa de Mercator inversa (Bowring / Karney simplificado)
 * @param easting  — coordenada X em metros
 * @param northing — coordenada Y em metros (sem false northing, ex: 7.355.400)
 * @param zone     — fuso UTM (ex: 23 para São Paulo/Santos)
 */
function utmToLatLon(easting: number, northing: number, zone: number = 23): [number, number] {
  const k0 = 0.9996;
  const a = 6378137.0;               // semi-eixo maior WGS84
  const eccSquared = 0.00669438;     // excentricidade² WGS84
  const eccPrimeSquared = eccSquared / (1.0 - eccSquared);

  const x = easting - 500000.0;
  const y = northing - 10000000.0;   // remove false northing hemisférico sul

  const M = y / k0;
  const mu = M / (a * (1 - eccSquared / 4 - 3 * eccSquared ** 2 / 64 - 5 * eccSquared ** 3 / 256));

  const e1 = (1 - Math.sqrt(1 - eccSquared)) / (1 + Math.sqrt(1 - eccSquared));
  const phi1 = mu
    + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu)
    + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu)
    + (151 * e1 ** 3 / 96) * Math.sin(6 * mu);

  const N1 = a / Math.sqrt(1 - eccSquared * Math.sin(phi1) ** 2);
  const T1 = Math.tan(phi1) ** 2;
  const C1 = eccPrimeSquared * Math.cos(phi1) ** 2;
  const R1 = a * (1 - eccSquared) / (1 - eccSquared * Math.sin(phi1) ** 2) ** 1.5;
  const D = x / (N1 * k0);

  const latRad = phi1 - (N1 * Math.tan(phi1) / R1) * (
    D ** 2 / 2
    - (5 + 3 * T1 + 10 * C1 - 4 * C1 ** 2 - 9 * eccPrimeSquared) * D ** 4 / 24
    + (61 + 90 * T1 + 298 * C1 + 45 * T1 ** 2 - 252 * eccPrimeSquared - 3 * C1 ** 2) * D ** 6 / 720
  );

  const lon0Rad = ((zone - 1) * 6 - 180 + 3) * Math.PI / 180;
  const lonRad = lon0Rad + (
    D
    - (1 + 2 * T1 + C1) * D ** 3 / 6
    + (5 - 2 * C1 + 28 * T1 - 3 * C1 ** 2 + 8 * eccPrimeSquared + 24 * T1 ** 2) * D ** 5 / 120
  ) / Math.cos(phi1);

  return [latRad * 180 / Math.PI, lonRad * 180 / Math.PI];
}

// ── StatusBadge ──
function StatusBadge({ status }: { status: StatusExec }) {
  const cfg = status ? STATUS_CONFIG[status] : STATUS_CONFIG.planejado;
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1 text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full ${cfg.color}`}>
      <Icon className="w-3 h-3" /> {cfg.label}
    </span>
  );
}

// ── EditStatusRow ──
function EditStatusRow({ index, trecho, onSave }: { index: number; trecho: TrechoRede; onSave: () => void }) {
  const [status, setStatus] = useState<StatusExec>(trecho.statusExec || 'planejado');
  const [resp, setResp] = useState(trecho.responsavel || '');
  const [obs, setObs] = useState('');
  const [showObs, setShowObs] = useState(false);

  const save = () => {
    updateTrechoStatus(index, status, resp, obs);
    setObs('');
    setShowObs(false);
    onSave();
    toast.success(`${trecho.montante}→${trecho.jusante} atualizado`);
  };

  return (
    <div className="flex flex-wrap items-center gap-2 py-2 border-t border-border/40">
      <Select value={status || 'planejado'} onValueChange={v => setStatus(v as StatusExec)}>
        <SelectTrigger className="h-7 w-36 text-xs font-mono">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Object.entries(STATUS_CONFIG).map(([k, v]) => (
            <SelectItem key={k} value={k} className="text-xs font-mono">{v.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input value={resp} onChange={e => setResp(e.target.value)}
        placeholder="Responsável" className="h-7 text-xs font-mono w-36" />
      <Button size="sm" variant="ghost" className="h-7 text-xs gap-1 text-muted-foreground"
        onClick={() => setShowObs(v => !v)}>
        <History className="w-3 h-3" /> obs
      </Button>
      {showObs && (
        <Input value={obs} onChange={e => setObs(e.target.value)}
          placeholder="Observação..." className="h-7 text-xs font-mono w-48" />
      )}
      <Button size="sm" className="h-7 text-xs gap-1" onClick={save}>
        <Save className="w-3 h-3" /> Salvar
      </Button>
    </div>
  );
}

// ── Virtual scrolling list for trechos ──
function VirtualTrechoList({
  parentRef,
  filtered,
  duplicates,
  expandedIndex,
  setExpandedIndex,
  forceRefresh,
}: {
  parentRef: React.RefObject<HTMLDivElement>;
  filtered: Array<{ t: TrechoRede; i: number }>;
  duplicates: number[];
  expandedIndex: number | null;
  setExpandedIndex: (i: number | null) => void;
  forceRefresh: () => void;
}) {
  const rowVirtualizer = useVirtualizer({
    count: filtered.length,
    getScrollElement: () => parentRef.current,
    estimateSize: (index) => {
      const { i } = filtered[index];
      return expandedIndex === i ? 120 : 36;
    },
    overscan: 10,
  });

  return (
    <div style={{ height: `${rowVirtualizer.getTotalSize()}px`, width: '100%', position: 'relative' }}>
      {rowVirtualizer.getVirtualItems().map((virtualRow) => {
        const { t, i } = filtered[virtualRow.index];
        const isExpanded = expandedIndex === i;
        const isDup = duplicates.includes(i);
        return (
          <div
            key={virtualRow.key}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: `${virtualRow.size}px`,
              transform: `translateY(${virtualRow.start}px)`,
            }}
          >
            <table className="w-full text-xs font-mono">
              <tbody>
                <tr
                  className={`border-t border-border/50 hover:bg-muted/30 cursor-pointer ${isDup ? 'bg-amber-50' : ''}`}
                  onClick={() => setExpandedIndex(isExpanded ? null : i)}
                >
                  <td className="px-3 py-2 font-bold whitespace-nowrap">
                    {isDup && <AlertTriangle className="w-3 h-3 text-amber-500 inline mr-1" />}
                    {t.montante} → {t.jusante}
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{(t.extensao ?? 0).toFixed(1)}m</td>
                  <td className="px-3 py-2 text-muted-foreground max-w-[120px] truncate">{t.nomeRua || '—'}</td>
                  <td className="px-3 py-2"><StatusBadge status={t.statusExec} /></td>
                  <td className="px-3 py-2">
                    {t.responsavel ? (
                      <span className="flex items-center gap-1"><User className="w-3 h-3" />{t.responsavel}</span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">{t.dataStatusExec || '—'}</td>
                  <td className="px-3 py-2">
                    <span className="text-muted-foreground text-[10px]">{isExpanded ? '▲' : '▼'}</span>
                  </td>
                </tr>
                {isExpanded && (
                  <tr>
                    <td colSpan={7} className="px-3 bg-muted/20">
                      <EditStatusRow index={i} trecho={t} onSave={forceRefresh} />

                              {/* Measurement panel */}
                              <MedicaoPanel index={i} trecho={t} onUpdate={forceRefresh} />
                      {(t.historico || []).length > 0 && (
                        <div className="pb-2 space-y-1">
                          <div className="text-[10px] uppercase tracking-wide text-muted-foreground mt-2">Histórico:</div>
                          {(t.historico || []).slice(-3).reverse().map((h, hi) => (
                            <div key={hi} className="text-[10px] text-muted-foreground flex gap-2">
                              <span className="text-muted-foreground/60">{h.data}</span>
                              <StatusBadge status={h.status as StatusExec} />
                              {h.responsavel && <span>· {h.responsavel}</span>}
                              {h.obs && <span className="italic">· {h.obs}</span>}
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}


// -- MedicaoPanel: progress bars + form + history per trecho --
function MedicaoPanel({ index, trecho, onUpdate }: { index: number; trecho: TrechoRede; onUpdate: () => void }) {
  const [showForm, setShowForm] = useState(false);
  const [servico, setServico] = useState<ServicoTipo>('assentamento');
  const [metros, setMetros] = useState('');
  const [equipe, setEquipe] = useState(trecho.responsavel || '');
  const [observacao, setObservacao] = useState('');

  const progresso = getProgressoTrecho(index);
  const medicoes = getMedicoesTrecho(index);
  const extensao = trecho.extensao || 0;

  const handleSubmit = () => {
    const m = parseFloat(metros);
    if (!m || m <= 0) { toast.error('Metros deve ser > 0'); return; }
    addMedicao({
      trechoIdx: index,
      data: new Date().toISOString().slice(0, 10),
      servico,
      metrosExecutados: m,
      equipe,
      observacao: observacao || undefined,
    });
    setMetros('');
    setObservacao('');
    setShowForm(false);
    onUpdate();
    toast.success(`+${m}m ${servico} registrado`);
  };

  const handleDelete = (id: string) => {
    removeMedicao(id);
    onUpdate();
    toast.success('Medi\u00e7\u00e3o removida');
  };

  return (
    <div className="py-3 space-y-3">
      {/* Progress bars per service */}
      <div className="space-y-1.5">
        <div className="text-[10px] uppercase tracking-wide text-muted-foreground flex items-center gap-1">
          <Layers className="w-3 h-3" /> Progresso por Servi&#231;o
        </div>
        {(Object.entries(SERVICO_CONFIG) as [ServicoTipo, typeof SERVICO_CONFIG[ServicoTipo]][]).map(([key, cfg]) => {
          const metrosServico = progresso.porServico[key] || 0;
          const pct = extensao > 0 ? Math.min(100, (metrosServico / extensao) * 100) : 0;
          return (
            <div key={key} className="flex items-center gap-2">
              <span className="text-[10px] font-mono w-24 text-muted-foreground">{cfg.label}</span>
              <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                <div className={`h-full ${cfg.color} transition-all duration-300`} style={{ width: `${pct}%` }} />
              </div>
              <span className="text-[10px] font-mono w-20 text-right text-muted-foreground">
                {(metrosServico ?? 0).toFixed(1)}m ({(pct ?? 0).toFixed(0)}%)
              </span>
            </div>
          );
        })}
        <div className="flex items-center gap-2 pt-1 border-t border-border/30">
          <span className="text-[10px] font-mono w-24 font-bold">Global</span>
          <div className="flex-1">
            <Progress value={progresso.percentual} className="h-2.5" />
          </div>
          <span className="text-[10px] font-mono w-20 text-right font-bold">
            {(progresso.percentual ?? 0).toFixed(1)}%
          </span>
        </div>
      </div>

      {/* Add measurement button / form */}
      {!showForm ? (
        <Button size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={() => setShowForm(true)}>
          <Plus className="w-3 h-3" /> Registrar Medi&#231;&#227;o
        </Button>
      ) : (
        <div className="bg-background border border-border rounded-lg p-3 space-y-2">
          <div className="text-[10px] uppercase tracking-wide font-bold text-muted-foreground">Nova Medi&#231;&#227;o</div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <div>
              <Label className="text-[10px] font-mono">Servi&#231;o</Label>
              <Select value={servico} onValueChange={v => setServico(v as ServicoTipo)}>
                <SelectTrigger className="h-7 text-xs font-mono">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.entries(SERVICO_CONFIG) as [ServicoTipo, typeof SERVICO_CONFIG[ServicoTipo]][]).map(([k, v]) => (
                    <SelectItem key={k} value={k} className="text-xs font-mono">{v.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[10px] font-mono">Metros</Label>
              <Input type="number" step="0.1" value={metros} onChange={e => setMetros(e.target.value)}
                placeholder={`max ${extensao.toFixed(1)}`} className="h-7 text-xs font-mono" />
            </div>
            <div>
              <Label className="text-[10px] font-mono">Equipe</Label>
              <Input value={equipe} onChange={e => setEquipe(e.target.value)}
                placeholder="Equipe A" className="h-7 text-xs font-mono" />
            </div>
            <div>
              <Label className="text-[10px] font-mono">Obs</Label>
              <Input value={observacao} onChange={e => setObservacao(e.target.value)}
                placeholder="Opcional" className="h-7 text-xs font-mono" />
            </div>
          </div>
          <div className="flex gap-2">
            <Button size="sm" className="h-7 text-xs gap-1" onClick={handleSubmit}>
              <Save className="w-3 h-3" /> Salvar
            </Button>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setShowForm(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      )}

      {/* Measurement history */}
      {medicoes.length > 0 && (
        <div className="space-y-1">
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground flex items-center gap-1">
            <History className="w-3 h-3" /> Medi&#231;&#245;es ({medicoes.length})
          </div>
          {medicoes.slice(0, 5).map(m => (
            <div key={m.id} className="flex items-center gap-2 text-[10px] font-mono text-muted-foreground group">
              <span className="text-muted-foreground/60 w-20">{m.data}</span>
              <Badge variant="outline" className="text-[9px] px-1.5 py-0">
                {SERVICO_CONFIG[m.servico]?.label || m.servico}
              </Badge>
              <span className="font-bold">{(m.metrosExecutados ?? 0).toFixed(1)}m</span>
              {m.equipe && <span>&#183; {m.equipe}</span>}
              {m.observacao && <span className="italic truncate max-w-[120px]">&#183; {m.observacao}</span>}
              <button onClick={() => handleDelete(m.id)}
                className="ml-auto opacity-0 group-hover:opacity-100 transition-opacity text-destructive hover:text-destructive/80">
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
          {medicoes.length > 5 && (
            <div className="text-[9px] text-muted-foreground/50 font-mono">
              +{medicoes.length - 5} mais...
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Viewport-aware polyline renderer ──
function ViewportPolylines({ lines, onVisibleCount }: {
  lines: Array<{ t: TrechoRede; i: number; from: [number,number]; to: [number,number]; color: string }>;
  onVisibleCount?: (n: number) => void;
}) {
  const map = useMap();
  const [bounds, setBounds] = useState(() => map.getBounds());

  useMapEvents({
    moveend: () => setBounds(map.getBounds()),
    zoomend: () => setBounds(map.getBounds()),
  });

  const visibleLines = useMemo(() => {
    const visible = lines.filter(l =>
      bounds.contains(l.from as any) || bounds.contains(l.to as any)
    );
    onVisibleCount?.(visible.length);
    return visible;
  }, [lines, bounds, onVisibleCount]);

  return (
    <>
      {visibleLines.map(({ t, i, from, to, color }) => (
        <Polyline key={`${t.montante}-${t.jusante}`} positions={[from, to]} color={color} weight={5} opacity={0.85}>
          <Popup>
            <div className="font-mono text-xs space-y-2 min-w-[200px]">
              <div className="font-bold text-sm">{t.montante} → {t.jusante}</div>
              <div className="text-muted-foreground">{t.nomeRua} · {(t.extensao ?? 0).toFixed(1)}m</div>
              <div className="flex items-center gap-2">
                <StatusBadge status={t.statusExec} />
              </div>
              {t.responsavel && (
                <div className="flex items-center gap-1 text-muted-foreground">
                  <User className="w-3 h-3" /> {t.responsavel}
                </div>
              )}
              <div className="border-t pt-2 space-y-1.5">
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Atualizar status:</div>
                <div className="flex flex-wrap gap-1">
                  {Object.entries(STATUS_CONFIG).map(([s, cfg]) => (
                    <button key={s}
                      className={`text-[9px] px-1.5 py-0.5 rounded font-semibold border transition-colors ${(t.statusExec || 'planejado') === s ? 'border-current' : 'border-border'} ${cfg.color}`}
                      onClick={() => { updateTrechoStatus(i, s as StatusExec); toast.success(`${t.montante}→${t.jusante}: ${cfg.label}`); }}
                    >
                      {cfg.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </Popup>
        </Polyline>
      ))}
    </>
  );
}

// ── Main ──
export default function ControleCampo() {
  const navigate = useNavigate();
  const { dadosBrutos } = useProjectStore();
  const [filterStatus, setFilterStatus] = useState<string>('todos');
  const [filterResp, setFilterResp] = useState('');
  const [filterRua, setFilterRua] = useState('');
  const [utmZone, setUtmZone] = useState<number>(23);
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [, setRefresh] = useState(0);
  const [mapVisibleCount, setMapVisibleCount] = useState(0);
  const listParentRef = useRef<HTMLDivElement>(null);

  const forceRefresh = () => setRefresh(n => n + 1);
  const handleVisibleCount = useCallback((n: number) => setMapVisibleCount(n), []);

  // Duplicate detection
  const duplicates = useMemo(() => {
    const seen = new Map<string, number>();
    const dups: number[] = [];
    dadosBrutos.forEach((t, i) => {
      const key = `${t.montante}|${t.jusante}`;
      if (seen.has(key)) { dups.push(i); } else { seen.set(key, i); }
    });
    return dups;
  }, [dadosBrutos]);

  // Stats
  const stats = useMemo(() => {
    const total = dadosBrutos.length;
    const byStatus = Object.fromEntries(
      Object.keys(STATUS_CONFIG).map(s => [s, dadosBrutos.filter(t => (t.statusExec || 'planejado') === s).length])
    ) as Record<NonNullable<StatusExec>, number>;
    const metrosConcluidos = dadosBrutos
      .filter(t => t.statusExec === 'concluido')
      .reduce((s, t) => s + t.extensao, 0);
    const totalMetros = dadosBrutos.reduce((s, t) => s + t.extensao, 0);
    return { total, byStatus, metrosConcluidos, totalMetros };
  }, [dadosBrutos]);

  // Filtered list
  const filtered = useMemo(() => {
    return dadosBrutos.map((t, i) => ({ t, i })).filter(({ t }) => {
      const statusMatch = filterStatus === 'todos' || (t.statusExec || 'planejado') === filterStatus;
      const respMatch = !filterResp || (t.responsavel || '').toLowerCase().includes(filterResp.toLowerCase());
      const ruaMatch = !filterRua || (t.nomeRua || '').toLowerCase().includes(filterRua.toLowerCase());
      return statusMatch && respMatch && ruaMatch;
    });
  }, [dadosBrutos, filterStatus, filterResp, filterRua]);

  // Map lines (trechos with coordinates)
  const lines = useMemo(() => {
    return dadosBrutos.map((t, i) => {
      if (!t.coordX || !t.coordY) return null;
      const from = utmToLatLon(t.coordX, t.coordY, utmZone);
      const to = t.coordXJusante && t.coordYJusante
        ? utmToLatLon(t.coordXJusante, t.coordYJusante, utmZone)
        : null;
      if (!to) return null;
      return { t, i, from, to, color: getMapColor(t) };
    }).filter(Boolean) as Array<{ t: TrechoRede; i: number; from: [number,number]; to: [number,number]; color: string }>;
  }, [dadosBrutos, utmZone]);

  const mapCenter = lines.length > 0
    ? lines[0].from
    : [-23.96, -46.33] as [number, number];

  const hasCoords = lines.length > 0;

  if (dadosBrutos.length === 0) {
    return (
      <SidebarLayout title="Controle de Campo">
        <div className="p-6 max-w-xl mx-auto">
          <Card className="card-3d">
            <CardContent className="py-12 text-center space-y-4">
              <MapPin className="w-12 h-12 text-primary/30 mx-auto" />
              <h3 className="font-mono text-lg font-bold">Sem trechos cadastrados</h3>
              <p className="text-sm text-muted-foreground max-w-sm mx-auto">
                Carregue o demo ou importe os dados da sua rede para rastrear o status de campo de cada trecho.
              </p>
              <div className="flex gap-3 justify-center">
                <Button onClick={() => { loadDemoProject(); toast.success('Demo SABESP carregado'); }}>
                  <Play className="w-4 h-4 mr-2" /> Carregar Demo
                </Button>
                <Button variant="outline" onClick={() => navigate('/importar')}>
                  <Upload className="w-4 h-4 mr-2" /> Importar Dados
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </SidebarLayout>
    );
  }

  return (
    <SidebarLayout title="Controle de Campo">
      <div className="p-4 md:p-6 space-y-4 max-w-7xl mx-auto">

        {/* Daily production summary widget */}
        <RDODailySummary />

        {/* RDO Export + Sync buttons */}
        <RDOExportButtons />

        {/* Duplicate warning */}
        {duplicates.length > 0 && (
          <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 text-amber-800 text-xs font-mono px-4 py-2 rounded-xl">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              <strong>{duplicates.length}</strong> trecho(s) duplicado(s) detectado(s) —
              {dadosBrutos.filter((_, i) => duplicates.includes(i)).slice(0, 3).map(t => ` ${t.montante}→${t.jusante}`).join(',')}
              {duplicates.length > 3 ? '...' : ''}
            </span>
          </div>
        )}

        {/* KPI row */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {Object.entries(STATUS_CONFIG).map(([s, cfg]) => {
            const Icon = cfg.icon;
            const count = stats.byStatus[s as NonNullable<StatusExec>] || 0;
            return (
              <button key={s} onClick={() => setFilterStatus(filterStatus === s ? 'todos' : s)}
                className={`stat-card p-3 text-left rounded-xl border transition-all ${filterStatus === s ? 'ring-2 ring-primary' : ''}`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <div className="w-3 h-3 rounded-full" style={{ background: cfg.mapColor }} />
                  <span className="text-[10px] font-mono uppercase tracking-wide text-muted-foreground">{cfg.label}</span>
                </div>
                <div className="text-xl font-mono font-bold">{count}</div>
                <div className="text-[10px] text-muted-foreground">
                  {(dadosBrutos.filter(t => (t.statusExec || 'planejado') === s).reduce((s, t) => s + t.extensao, 0) ?? 0).toFixed(0)}m
                </div>
              </button>
            );
          })}
        </div>

        {/* Progress bar */}
        <div className="space-y-1">
          <div className="flex justify-between text-xs font-mono text-muted-foreground">
            <span>{(stats.metrosConcluidos ?? 0).toFixed(0)}m concluídos de {(stats.totalMetros ?? 0).toFixed(0)}m totais</span>
            <span>{stats.totalMetros > 0 ? (((stats.metrosConcluidos / stats.totalMetros) * 100) ?? 0).toFixed(1) : 0}%</span>
          </div>
          <div className="h-2 bg-muted rounded-full overflow-hidden">
            <div className="h-full bg-green-500 transition-all duration-500"
              style={{ width: `${stats.totalMetros > 0 ? (stats.metrosConcluidos / stats.totalMetros) * 100 : 0}%` }} />
          </div>
        </div>

        {/* Tabs: Mapa + Lista */}
        <Tabs defaultValue={hasCoords ? 'mapa' : 'lista'}>
          <TabsList>
            <TabsTrigger value="mapa" disabled={!hasCoords} className="gap-1">
              <MapPin className="w-3.5 h-3.5" /> Mapa {!hasCoords && '(sem coords)'}
            </TabsTrigger>
            <TabsTrigger value="lista" className="gap-1">
              <List className="w-3.5 h-3.5" /> Lista ({filtered.length})
            </TabsTrigger>
          </TabsList>

          {/* ── MAPA ── */}
          <TabsContent value="mapa">
            {/* UTM zone selector */}
            <div className="flex items-center gap-2 mb-2 px-1 flex-wrap">
              <span className="text-xs font-mono text-muted-foreground">Fuso UTM:</span>
              {[21, 22, 23, 24, 25].map(z => (
                <button key={z}
                  onClick={() => setUtmZone(z)}
                  className={`px-2.5 py-0.5 rounded font-mono text-xs border transition-colors ${utmZone === z ? 'bg-primary text-primary-foreground border-primary' : 'border-border hover:bg-muted'}`}
                >
                  {z}S
                </button>
              ))}
              <span className="text-[10px] text-muted-foreground ml-1">
                {utmZone === 23 ? '(São Paulo, Santos, Rio)' : utmZone === 22 ? '(Minas, Bahia)' : utmZone === 24 ? '(ES, MG leste)' : utmZone === 21 ? '(PA, TO)' : '(Nordeste)'}
              </span>
            </div>
            <Card className="overflow-hidden rounded-xl border border-border">
              <div className="relative" style={{ height: '60vh', minHeight: 400 }}>
                <MapContainer key={`${mapCenter[0]}-${mapCenter[1]}-${utmZone}`} center={mapCenter} zoom={15} preferCanvas={true} style={{ height: '100%', width: '100%' }}>
                  <TileLayer
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    attribution='&copy; <a href="https://openstreetmap.org">OSM</a>'
                  />
                  <ViewportPolylines lines={lines} onVisibleCount={handleVisibleCount} />
                </MapContainer>

                {/* Visible count badge */}
                <div className="absolute top-4 left-4 z-[1000]">
                  <div className="bg-white/90 backdrop-blur-sm rounded-lg px-3 py-1.5 shadow border border-border">
                    <span className="text-[10px] font-mono text-muted-foreground">
                      {lines.length} trechos (renderizando <strong>{mapVisibleCount}</strong> visíveis)
                    </span>
                    {lines.length > 1000 && (
                      <span className="text-[9px] font-mono text-amber-600 ml-2">⚡ Canvas ativo</span>
                    )}
                  </div>
                </div>

                {/* Legend */}
                <div className="absolute bottom-4 right-4 bg-white/90 backdrop-blur-sm rounded-xl p-3 shadow-lg border border-border z-[1000] space-y-1.5">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-wide text-muted-foreground mb-2">Status</div>
                  {Object.entries(STATUS_CONFIG).map(([s, cfg]) => (
                    <div key={s} className="flex items-center gap-2 text-[10px] font-mono">
                      <div className="w-4 h-2 rounded" style={{ background: cfg.mapColor }} />
                      {cfg.label}
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          </TabsContent>

          {/* ── LISTA ── */}
          <TabsContent value="lista">
            {/* Filters */}
            <div className="flex flex-wrap gap-2 mb-3">
              <div className="flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-muted-foreground" />
                <Select value={filterStatus} onValueChange={setFilterStatus}>
                  <SelectTrigger className="h-8 w-36 text-xs font-mono">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos" className="text-xs font-mono">Todos ({stats.total})</SelectItem>
                    {Object.entries(STATUS_CONFIG).map(([s, cfg]) => (
                      <SelectItem key={s} value={s} className="text-xs font-mono">{cfg.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="relative">
                <User className="absolute left-2.5 top-2 w-3.5 h-3.5 text-muted-foreground" />
                <Input value={filterResp} onChange={e => setFilterResp(e.target.value)}
                  placeholder="Responsável..." className="h-8 pl-8 text-xs font-mono w-40" />
              </div>
              <div className="relative">
                <Search className="absolute left-2.5 top-2 w-3.5 h-3.5 text-muted-foreground" />
                <Input value={filterRua} onChange={e => setFilterRua(e.target.value)}
                  placeholder="Rua..." className="h-8 pl-8 text-xs font-mono w-40" />
              </div>
            </div>

            {/* Table with virtual scrolling for large datasets */}
            <Card className="overflow-hidden rounded-xl">
              {/* Table header (always visible) */}
              <table className="w-full text-xs font-mono">
                <thead className="bg-muted/50">
                  <tr>
                    {['Trecho', 'Extensão', 'Rua', 'Status', 'Responsável', 'Atualizado', ''].map(h => (
                      <th key={h} className="px-3 py-2 text-left text-[10px] uppercase tracking-wider text-muted-foreground whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
              </table>
              {/* Virtualized list body */}
              <div ref={listParentRef} className="overflow-auto" style={{ maxHeight: '60vh' }}>
                <VirtualTrechoList
                  parentRef={listParentRef}
                  filtered={filtered}
                  duplicates={duplicates}
                  expandedIndex={expandedIndex}
                  setExpandedIndex={setExpandedIndex}
                  forceRefresh={forceRefresh}
                />
              </div>
              {filtered.length === 0 && (
                <div className="py-12 text-center text-sm text-muted-foreground font-mono">
                  Nenhum trecho encontrado com os filtros aplicados
                </div>
              )}
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </SidebarLayout>
  );
}
