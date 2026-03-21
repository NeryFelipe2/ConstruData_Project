/**
 * GISFiltersPanel — Painel de filtros por atributos para o MapaInterativo
 * 
 * Filtros disponíveis:
 * - Por DN (diâmetro)
 * - Por material
 * - Por status de execução
 * - Por profundidade
 * - Por rua/bairro
 */
import { useState, useMemo, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Filter, X, Search, RefreshCw } from 'lucide-react';
import type { RawTrecho, TrechoCalculado } from '@/types/core';

export interface GISFilters {
  dns: number[];
  materiais: string[];
  statusExec: string[];
  profundidadeMin?: number;
  profundidadeMax?: number;
  buscaRua?: string;
}

export interface GISFiltersPanelProps {
  trechos: (RawTrecho | TrechoCalculado)[];
  filters: GISFilters;
  onFiltersChange: (filters: GISFilters) => void;
  onClose: () => void;
}

const DN_OPTIONS = [75, 100, 150, 200, 250, 300, 400, 500, 600, 800];
const MATERIAL_OPTIONS = ['PVC', 'PEAD', 'Concreto', 'Cerâmica', 'Aço', 'FFoFo'];
const STATUS_EXEC_OPTIONS = ['pendente', 'em_andamento', 'concluido', 'paralisado'];

export function GISFiltersPanel({
  trechos,
  filters,
  onFiltersChange,
  onClose,
}: GISFiltersPanelProps) {
  const [localFilters, setLocalFilters] = useState<GISFilters>(filters);

  // Estatísticas dos trechos
  const stats = useMemo(() => {
    const dns = new Set<number>();
    const materiais = new Set<string>();
    const statusExec = new Set<string>();
    let minProf = Infinity;
    let maxProf = -Infinity;

    trechos.forEach((t) => {
      const dn = (t as any).dn || (t as any).dn_mm || 200;
      const material = (t as any).material || 'PVC';
      const status = (t as any).statusExec || (t as any).status || 'pendente';
      const prof = (t as any).profundidade || 0;

      dns.add(dn);
      materiais.add(material);
      statusExec.add(status);

      if (prof > 0) {
        minProf = Math.min(minProf, prof);
        maxProf = Math.max(maxProf, prof);
      }
    });

    return {
      dns: Array.from(dns).sort((a, b) => a - b),
      materiais: Array.from(materiais).sort(),
      statusExec: Array.from(statusExec).sort(),
      minProf: minProf === Infinity ? 0 : minProf,
      maxProf: maxProf === -Infinity ? 10 : maxProf,
    };
  }, [trechos]);

  // Contar trechos filtrados
  const filteredCount = useMemo(() => {
    return trechos.filter((t) => {
      const dn = (t as any).dn || (t as any).dn_mm || 200;
      const material = (t as any).material || 'PVC';
      const status = (t as any).statusExec || (t as any).status || 'pendente';
      const prof = (t as any).profundidade || 0;
      const rua = ((t as any).nomeRua || '').toLowerCase();

      if (localFilters.dns.length > 0 && !localFilters.dns.includes(dn)) return false;
      if (localFilters.materiais.length > 0 && !localFilters.materiais.includes(material)) return false;
      if (localFilters.statusExec.length > 0 && !localFilters.statusExec.includes(status)) return false;
      if (localFilters.profundidadeMin !== undefined && prof < localFilters.profundidadeMin) return false;
      if (localFilters.profundidadeMax !== undefined && prof > localFilters.profundidadeMax) return false;
      if (localFilters.buscaRua && !rua.includes(localFilters.buscaRua.toLowerCase())) return false;

      return true;
    }).length;
  }, [trechos, localFilters]);

  // Aplicar filtros
  const applyFilters = useCallback(() => {
    onFiltersChange(localFilters);
  }, [localFilters, onFiltersChange]);

  // Limpar filtros
  const clearFilters = useCallback(() => {
    const empty: GISFilters = {
      dns: [],
      materiais: [],
      statusExec: [],
      profundidadeMin: undefined,
      profundidadeMax: undefined,
      buscaRua: undefined,
    };
    setLocalFilters(empty);
    onFiltersChange(empty);
  }, [onFiltersChange]);

  // Toggle DN
  const toggleDN = useCallback((dn: number) => {
    setLocalFilters((prev) => ({
      ...prev,
      dns: prev.dns.includes(dn) ? prev.dns.filter((d) => d !== dn) : [...prev.dns, dn],
    }));
  }, []);

  // Toggle Material
  const toggleMaterial = useCallback((material: string) => {
    setLocalFilters((prev) => ({
      ...prev,
      materiais: prev.materiais.includes(material)
        ? prev.materiais.filter((m) => m !== material)
        : [...prev.materiais, material],
    }));
  }, []);

  // Toggle Status
  const toggleStatus = useCallback((status: string) => {
    setLocalFilters((prev) => ({
      ...prev,
      statusExec: prev.statusExec.includes(status)
        ? prev.statusExec.filter((s) => s !== status)
        : [...prev.statusExec, status],
    }));
  }, []);

  // Cores por status
  const statusColors: Record<string, string> = {
    pendente: 'bg-gray-500',
    em_andamento: 'bg-blue-500',
    concluido: 'bg-green-500',
    paralisado: 'bg-red-500',
  };

  return (
    <Card className="w-80 shadow-lg border-2">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Filter className="h-4 w-4" />
            Filtros GIS
          </CardTitle>
          <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={onClose}>
            <X className="h-3 w-3" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Contador */}
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">Trechos filtrados:</span>
          <Badge variant="secondary" className="font-mono">
            {filteredCount} / {trechos.length}
          </Badge>
        </div>

        <Separator />

        {/* Busca por rua */}
        <div className="space-y-2">
          <Label className="text-xs font-medium">Buscar Rua/Bairro</Label>
          <div className="relative">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Digite o nome da rua..."
              value={localFilters.buscaRua || ''}
              onChange={(e) => setLocalFilters((prev) => ({ ...prev, buscaRua: e.target.value }))}
              className="pl-8 h-9 text-xs"
            />
          </div>
        </div>

        {/* Filtro por DN */}
        <div className="space-y-2">
          <Label className="text-xs font-medium">Diâmetro (DN)</Label>
          <ScrollArea className="h-20">
            <div className="flex flex-wrap gap-1">
              {DN_OPTIONS.map((dn) => (
                <Badge
                  key={dn}
                  variant={localFilters.dns.includes(dn) ? 'default' : 'outline'}
                  className="cursor-pointer text-xs h-6"
                  onClick={() => toggleDN(dn)}
                >
                  DN{dn}
                </Badge>
              ))}
            </div>
          </ScrollArea>
        </div>

        {/* Filtro por Material */}
        <div className="space-y-2">
          <Label className="text-xs font-medium">Material</Label>
          <ScrollArea className="h-20">
            <div className="space-y-1">
              {MATERIAL_OPTIONS.map((material) => (
                <div key={material} className="flex items-center gap-2">
                  <Checkbox
                    id={`material-${material}`}
                    checked={localFilters.materiais.includes(material)}
                    onCheckedChange={() => toggleMaterial(material)}
                  />
                  <Label
                    htmlFor={`material-${material}`}
                    className="text-xs cursor-pointer flex-1"
                  >
                    {material}
                  </Label>
                  {stats.materiais.includes(material) && (
                    <Badge variant="outline" className="text-[10px] h-5">
                      {trechos.filter((t) => ((t as any).material || 'PVC') === material).length}
                    </Badge>
                  )}
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>

        {/* Filtro por Status */}
        <div className="space-y-2">
          <Label className="text-xs font-medium">Status de Execução</Label>
          <div className="space-y-1">
            {STATUS_EXEC_OPTIONS.map((status) => (
              <div key={status} className="flex items-center gap-2">
                <Checkbox
                  id={`status-${status}`}
                  checked={localFilters.statusExec.includes(status)}
                  onCheckedChange={() => toggleStatus(status)}
                />
                <Label
                  htmlFor={`status-${status}`}
                  className="text-xs cursor-pointer flex-1 flex items-center gap-2"
                >
                  <div className={`w-2 h-2 rounded-full ${statusColors[status] || 'bg-gray-400'}`} />
                  {status.replace('_', ' ')}
                </Label>
                {stats.statusExec.includes(status) && (
                  <Badge variant="outline" className="text-[10px] h-5">
                    {trechos.filter((t) => ((t as any).statusExec || (t as any).status || 'pendente') === status).length}
                  </Badge>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Filtro por Profundidade */}
        <div className="space-y-2">
          <Label className="text-xs font-medium">
            Profundidade (m): {localFilters.profundidadeMin?.toFixed(1) || '0'} - {localFilters.profundidadeMax?.toFixed(1) || '10'}
          </Label>
          <div className="px-2">
            <Slider
              value={[localFilters.profundidadeMin || 0, localFilters.profundidadeMax || 10]}
              min={0}
              max={10}
              step={0.5}
              onValueChange={([min, max]) =>
                setLocalFilters((prev) => ({
                  ...prev,
                  profundidadeMin: min === 0 ? undefined : min,
                  profundidadeMax: max === 10 ? undefined : max,
                }))
              }
              className="my-4"
            />
          </div>
        </div>

        <Separator />

        {/* Ações */}
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            className="flex-1 text-xs"
            onClick={clearFilters}
          >
            <RefreshCw className="h-3 w-3 mr-1" />
            Limpar
          </Button>
          <Button
            size="sm"
            className="flex-1 text-xs"
            onClick={applyFilters}
          >
            Aplicar ({filteredCount})
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default GISFiltersPanel;
