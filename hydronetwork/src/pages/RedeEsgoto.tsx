import { useState } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Search, Plus, Download, Trash2, Edit, CheckCircle, AlertCircle, ArrowUpDown } from "lucide-react";
import { toast } from "sonner";
import { getTrechos, setTrechos, updateTrecho, loadDemoData, type Trecho } from "@/lib/store";
import { hydro, getManningN } from "@/lib/engine";

export default function RedeEsgoto() {
  const [trechos, setLocal] = useState<Trecho[]>(getTrechos());
  const [search, setSearch] = useState('');
  const [editIdx, setEditIdx] = useState<number | null>(null);
  const [sortCol, setSortCol] = useState<string>('');
  const [sortAsc, setSortAsc] = useState(true);

  const refresh = () => setLocal([...getTrechos()]);

  const filtered = trechos.filter(t => {
    if (!search) return true;
    const s = search.toLowerCase();
    return t.montante.toLowerCase().includes(s) || t.jusante.toLowerCase().includes(s) ||
      t.nomeRua.toLowerCase().includes(s) || t.material.toLowerCase().includes(s);
  });

  const sorted = [...filtered].sort((a, b) => {
    if (!sortCol) return 0;
    const av = (a as any)[sortCol], bv = (b as any)[sortCol];
    const cmp = typeof av === 'number' ? av - bv : String(av).localeCompare(String(bv));
    return sortAsc ? cmp : -cmp;
  });

  const toggleSort = (col: string) => {
    if (sortCol === col) setSortAsc(!sortAsc);
    else { setSortCol(col); setSortAsc(true); }
  };

  const handleDelete = (idx: number) => {
    const newTrechos = trechos.filter((_, i) => i !== idx);
    setTrechos(newTrechos);
    refresh();
    toast.info('Trecho removido');
  };

  const handleDemo = () => {
    loadDemoData();
    refresh();
    toast.success('Dados demo carregados');
  };

  const handleFieldChange = (idx: number, field: keyof Trecho, value: string) => {
    const numFields = ['extensao', 'dn', 'cotaTerrenoMontante', 'cotaTerrenoJusante', 'cotaFundoMontante', 'cotaFundoJusante', 'profundidade', 'declividade'];
    const parsed = numFields.includes(field) ? parseFloat(value) || 0 : value;
    updateTrecho(idx, { [field]: parsed });
    refresh();
  };

  const totalExt = trechos.reduce((s, t) => s + t.extensao, 0);
  const ruas = new Set(trechos.map(t => t.nomeRua).filter(Boolean));

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <AppSidebar />
        <main className="flex-1 p-6 overflow-auto">
          <div className="max-w-7xl mx-auto space-y-6">
            <div className="flex justify-between items-center">
              <div>
                <h1 className="text-2xl font-bold font-mono">Rede de Esgoto</h1>
                <p className="text-sm text-muted-foreground font-mono">
                  {trechos.length} trechos | {ruas.size} ruas | {(totalExt ?? 0).toFixed(0)}m
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Search className="h-4 w-4 text-muted-foreground" />
                <Input placeholder="Buscar..." value={search} onChange={e => setSearch(e.target.value)}
                  className="w-48 font-mono text-xs" />
                {trechos.length === 0 && (
                  <Button variant="outline" size="sm" onClick={handleDemo} className="font-mono text-xs">
                    <Download className="h-3 w-3 mr-1" /> Demo
                  </Button>
                )}
              </div>
            </div>

            <Card>
              <CardContent className="pt-4">
                <div className="overflow-auto max-h-[600px]">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {[
                          { key: 'montante', label: 'Montante' },
                          { key: 'jusante', label: 'Jusante' },
                          { key: 'extensao', label: 'Ext (m)' },
                          { key: 'dn', label: 'DN' },
                          { key: 'material', label: 'Mat' },
                          { key: 'cotaTerrenoMontante', label: 'CT Mont' },
                          { key: 'cotaTerrenoJusante', label: 'CT Jus' },
                          { key: 'cotaFundoMontante', label: 'CF Mont' },
                          { key: 'cotaFundoJusante', label: 'CF Jus' },
                          { key: 'profundidade', label: 'Prof' },
                          { key: 'nomeRua', label: 'Rua' },
                          { key: '_actions', label: '' },
                        ].map(h => (
                          <TableHead key={h.key} className="font-mono text-[10px] px-2 cursor-pointer select-none"
                            onClick={() => h.key !== '_actions' && toggleSort(h.key)}>
                            <span className="flex items-center gap-1">
                              {h.label}
                              {sortCol === h.key && <ArrowUpDown className="h-3 w-3" />}
                            </span>
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sorted.map((t, i) => {
                        const realIdx = trechos.indexOf(t);
                        const isEditing = editIdx === realIdx;
                        const n = getManningN(t.material);
                        const decl = t.extensao > 0 ? Math.abs(t.cotaFundoMontante - t.cotaFundoJusante) / t.extensao * 1000 : 0;
                        const hy = hydro(t.dn / 1000, decl, n, 1.5);
                        const ok = hy.tt >= 1 && (t.cotaTerrenoMontante - t.cotaFundoMontante) >= 0.9;

                        return (
                          <TableRow key={i} className={ok ? '' : 'bg-red-50/50'}>
                            {isEditing ? (
                              <>
                                <TableCell className="px-1"><Input className="h-6 text-[10px] font-mono w-16" value={t.montante} onChange={e => handleFieldChange(realIdx, 'montante', e.target.value)} /></TableCell>
                                <TableCell className="px-1"><Input className="h-6 text-[10px] font-mono w-16" value={t.jusante} onChange={e => handleFieldChange(realIdx, 'jusante', e.target.value)} /></TableCell>
                                <TableCell className="px-1"><Input className="h-6 text-[10px] font-mono w-14" type="number" value={t.extensao} onChange={e => handleFieldChange(realIdx, 'extensao', e.target.value)} /></TableCell>
                                <TableCell className="px-1"><Input className="h-6 text-[10px] font-mono w-14" type="number" value={t.dn} onChange={e => handleFieldChange(realIdx, 'dn', e.target.value)} /></TableCell>
                                <TableCell className="px-1"><Input className="h-6 text-[10px] font-mono w-12" value={t.material} onChange={e => handleFieldChange(realIdx, 'material', e.target.value)} /></TableCell>
                                <TableCell className="px-1"><Input className="h-6 text-[10px] font-mono w-16" type="number" step="0.001" value={t.cotaTerrenoMontante} onChange={e => handleFieldChange(realIdx, 'cotaTerrenoMontante', e.target.value)} /></TableCell>
                                <TableCell className="px-1"><Input className="h-6 text-[10px] font-mono w-16" type="number" step="0.001" value={t.cotaTerrenoJusante} onChange={e => handleFieldChange(realIdx, 'cotaTerrenoJusante', e.target.value)} /></TableCell>
                                <TableCell className="px-1"><Input className="h-6 text-[10px] font-mono w-16" type="number" step="0.001" value={t.cotaFundoMontante} onChange={e => handleFieldChange(realIdx, 'cotaFundoMontante', e.target.value)} /></TableCell>
                                <TableCell className="px-1"><Input className="h-6 text-[10px] font-mono w-16" type="number" step="0.001" value={t.cotaFundoJusante} onChange={e => handleFieldChange(realIdx, 'cotaFundoJusante', e.target.value)} /></TableCell>
                                <TableCell className="font-mono text-[10px] px-2">{(t.profundidade ?? 0).toFixed(2)}</TableCell>
                                <TableCell className="px-1"><Input className="h-6 text-[10px] font-mono w-24" value={t.nomeRua} onChange={e => handleFieldChange(realIdx, 'nomeRua', e.target.value)} /></TableCell>
                                <TableCell className="px-1">
                                  <Button size="sm" variant="ghost" className="h-5 w-5 p-0" onClick={() => setEditIdx(null)}>
                                    <CheckCircle className="h-3 w-3 text-green-500" />
                                  </Button>
                                </TableCell>
                              </>
                            ) : (
                              <>
                                <TableCell className="font-mono text-[10px] px-2">{t.montante}</TableCell>
                                <TableCell className="font-mono text-[10px] px-2">{t.jusante}</TableCell>
                                <TableCell className="font-mono text-[10px] px-2">{(t.extensao ?? 0).toFixed(1)}</TableCell>
                                <TableCell className="font-mono text-[10px] px-2">{t.dn}</TableCell>
                                <TableCell className="font-mono text-[10px] px-2">{t.material}</TableCell>
                                <TableCell className="font-mono text-[10px] px-2">{(t.cotaTerrenoMontante ?? 0).toFixed(3)}</TableCell>
                                <TableCell className="font-mono text-[10px] px-2">{(t.cotaTerrenoJusante ?? 0).toFixed(3)}</TableCell>
                                <TableCell className="font-mono text-[10px] px-2">{(t.cotaFundoMontante ?? 0).toFixed(3)}</TableCell>
                                <TableCell className="font-mono text-[10px] px-2">{(t.cotaFundoJusante ?? 0).toFixed(3)}</TableCell>
                                <TableCell className="font-mono text-[10px] px-2">{(t.profundidade ?? 0).toFixed(2)}</TableCell>
                                <TableCell className="font-mono text-[10px] px-2 truncate max-w-[120px]">{t.nomeRua}</TableCell>
                                <TableCell className="px-1">
                                  <div className="flex gap-0.5">
                                    <Button size="sm" variant="ghost" className="h-5 w-5 p-0" onClick={() => setEditIdx(realIdx)}>
                                      <Edit className="h-3 w-3" />
                                    </Button>
                                    <Button size="sm" variant="ghost" className="h-5 w-5 p-0" onClick={() => handleDelete(realIdx)}>
                                      <Trash2 className="h-3 w-3 text-red-400" />
                                    </Button>
                                  </div>
                                </TableCell>
                              </>
                            )}
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    </SidebarProvider>
  );
}
