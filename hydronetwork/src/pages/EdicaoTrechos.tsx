import { useState, useCallback } from 'react';
import { SidebarLayout } from '@/components/layouts/SidebarLayout';
import { TrechosEditor } from '@/components/trechos/TrechosEditor';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useNavigate } from 'react-router-dom';
import { Edit3, Calendar, Map as MapIcon, DollarSign, FileSpreadsheet, Play, Download, Settings2 } from 'lucide-react';
import { useProjectStore, processarCalculos, loadDemoProject } from '@/store/useProjectStore';
import { exportarPlanejamentoXLSX, DEFAULT_PREMISSAS, type PremissasPlanejamento } from '@/lib/engines/planejamentoExport';
import { toast } from 'sonner';

export default function EdicaoTrechos() {
  const navigate = useNavigate();
  const { dadosBrutos, trechosCalculados, resumo, config } = useProjectStore();
  const [showPremissas, setShowPremissas] = useState(false);
  const [premissas, setPremissas] = useState<PremissasPlanejamento>({
    ...DEFAULT_PREMISSAS,
    totalLigacoes: Math.ceil(dadosBrutos.length * 6), // ~6 ligações por trecho
  });

  const handleProcessar = useCallback(() => {
    if (dadosBrutos.length === 0) {
      toast.error('Importe dados primeiro');
      return;
    }
    processarCalculos((level, module, msg) => {
      console.log(`[${level}] ${module}: ${msg}`);
    });
    toast.success('Cálculos processados');
  }, [dadosBrutos]);

  const handleExportarPlanejamento = useCallback(async () => {
    if (dadosBrutos.length === 0) {
      toast.error('Importe dados primeiro');
      return;
    }

    const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

    // Converter dadosBrutos para o formato da API
    const trechosPayload = dadosBrutos.map(t => ({
      montante: t.montante,
      jusante: t.jusante,
      extensao: t.extensao,
      dn: t.dn,
      material: t.material || 'PVC',
      cotaTerrenoMontante: t.cotaTerrenoMontante || 0,
      cotaTerrenoJusante: t.cotaTerrenoJusante || 0,
      cotaFundoMontante: t.cotaFundoMontante || 0,
      cotaFundoJusante: t.cotaFundoJusante || 0,
      profundidade: t.profundidade || 1.0,
      declividade: t.declividade || 0.005,
      nomeRua: t.nomeRua || '',
      coordX: t.coordX || 0,
      coordY: t.coordY || 0,
    }));

    const configPayload = {
      nome: config.projeto.nome,
      contrato: config.projeto.contrato,
      engenheiro: config.projeto.engenheiroResponsavel,
      bdiPercent: config.bdi.percentual,
      larguraMinima: config.vala.larguraMinima,
      folgaLateral: config.vala.folgaLateral,
      lastroAreia: config.vala.lastroAreia,
      envoltorioAreia: config.vala.envoltorioAreia,
      fatorEmpolamento: config.vala.fatorEmpolamento,
      percAsfalto: config.pavimentacao.percAsfalto,
      percPasseio: config.pavimentacao.percPasseio,
      prodEscavacao: config.produtividades.prodEscavacaoM3d,
      prodAssentamento: config.produtividades.prodAssentamentoMd,
      dataInicio: config.projeto.dataInicio,
      duracaoMeses: 24,
    };

    toast.info('Gerando planejamento formatado...');

    try {
      const resp = await fetch(`${API_URL}/api/gerar-planejamento`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trechos: trechosPayload, config: configPayload }),
      });

      if (!resp.ok) {
        const err = await resp.json().catch(() => ({ detail: `HTTP ${resp.status}` }));
        throw new Error(err.detail || `Erro ${resp.status}`);
      }

      const blob = await resp.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `planejamento_${dadosBrutos.length}_trechos_sabesp.xlsx`;
      a.click();
      toast.success('Planejamento XLSX gerado!');
    } catch (err: any) {
      // Fallback: gerar no browser (sem formatação bonita)
      toast.warning(`Backend offline — gerando versão simplificada. (${err.message})`);
      if (resumo && trechosCalculados.length > 0) {
        exportarPlanejamentoXLSX(dadosBrutos, trechosCalculados, resumo, config, premissas);
      }
    }
  }, [dadosBrutos, trechosCalculados, resumo, config, premissas]);

  const updatePremissa = (key: keyof PremissasPlanejamento, value: number) => {
    setPremissas(prev => ({ ...prev, [key]: value }));
  };

  return (
    <SidebarLayout
      title="Edição por Trechos"
      actions={
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="font-mono text-[10px]">
            {dadosBrutos.length} trechos
          </Badge>
          {resumo && (
            <Badge variant="outline" className="font-mono text-[10px]">
              R$ {(resumo.totalCustoBDI ?? 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}
            </Badge>
          )}
          <Button variant="outline" size="sm" className="font-mono text-xs gap-1" onClick={handleProcessar}>
            <Play className="w-3 h-3" /> Processar
          </Button>
          <Button variant="outline" size="sm" className="font-mono text-xs gap-1" onClick={() => setShowPremissas(!showPremissas)}>
            <Settings2 className="w-3 h-3" /> Premissas
          </Button>
          <Button size="sm" className="font-mono text-xs gap-1" onClick={handleExportarPlanejamento} disabled={!resumo}>
            <FileSpreadsheet className="w-3 h-3" /> Gerar Planejamento
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Edit3 className="w-5 h-5 text-primary" />
            <h1 className="text-lg font-mono font-bold">Editor de Trechos</h1>
            <span className="text-xs font-mono text-muted-foreground">
              Edite → Processe → Gere Planejamento SABESP
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="font-mono text-xs gap-1" onClick={() => navigate('/importar/cronograma')}>
              <Calendar className="w-3 h-3" /> Cronograma
            </Button>
            <Button variant="outline" size="sm" className="font-mono text-xs gap-1" onClick={() => navigate('/hydronetwork/orcamento')}>
              <DollarSign className="w-3 h-3" /> Custos
            </Button>
            <Button variant="outline" size="sm" className="font-mono text-xs gap-1" onClick={() => navigate('/hydronetwork/mapa')}>
              <MapIcon className="w-3 h-3" /> Mapa
            </Button>
          </div>
        </div>

        {/* Premissas panel */}
        {showPremissas && (
          <Card className="p-4">
            <h3 className="font-mono font-bold text-sm mb-3 flex items-center gap-2">
              <Settings2 className="w-4 h-4" /> Premissas do Planejamento
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {([
                ['totalLigacoes', 'Total Ligações', 'un'],
                ['populacaoAtendida', 'População', 'hab'],
                ['demandaPerCapita', 'Demanda', 'l/hab.dia'],
                ['k1', 'K1', ''],
                ['k2', 'K2', ''],
                ['perdasRede', 'Perdas', '%'],
                ['vidaUtilAnos', 'Vida Útil', 'anos'],
                ['taxaCrescimento', 'Crescimento', '%/ano'],
                ['duracaoMeses', 'Duração', 'meses'],
                ['custoIndiretoPerc', 'Custo Indireto', '%'],
                ['reservaTecnicaPerc', 'Reserva Técnica', '%'],
              ] as [keyof PremissasPlanejamento, string, string][]).map(([key, label, unit]) => (
                <div key={key} className="space-y-1">
                  <Label className="text-[10px]">{label} {unit && <span className="text-muted-foreground">({unit})</span>}</Label>
                  <Input
                    type="number"
                    step="any"
                    value={premissas[key]}
                    onChange={(e) => updatePremissa(key, parseFloat(e.target.value) || 0)}
                    className="h-7 text-xs tabular-nums"
                  />
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* Resumo rápido */}
        {resumo && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <Card className="p-3">
              <div className="text-lg font-bold tabular-nums">{resumo.totalTrechos}</div>
              <div className="text-[10px] text-muted-foreground">Trechos</div>
            </Card>
            <Card className="p-3">
              <div className="text-lg font-bold tabular-nums">{(resumo.totalExtensao ?? 0).toFixed(0)}m</div>
              <div className="text-[10px] text-muted-foreground">Extensão</div>
            </Card>
            <Card className="p-3">
              <div className="text-lg font-bold tabular-nums">{(resumo.totalVolumeEscavacao ?? 0).toFixed(0)}m³</div>
              <div className="text-[10px] text-muted-foreground">Escavação</div>
            </Card>
            <Card className="p-3">
              <div className="text-lg font-bold tabular-nums">R$ {(((resumo.totalCustoBDI ?? 0) / 1000) ?? 0).toFixed(0)}k</div>
              <div className="text-[10px] text-muted-foreground">Custo BDI</div>
            </Card>
            <Card className="p-3">
              <div className="text-lg font-bold tabular-nums">{(resumo.totalDias ?? 0).toFixed(0)}d</div>
              <div className="text-[10px] text-muted-foreground">Prazo</div>
            </Card>
          </div>
        )}

        {/* Fluxo */}
        {dadosBrutos.length === 0 && (
          <Card className="p-6 text-center space-y-3">
            <p className="text-muted-foreground font-mono text-sm">Nenhum trecho carregado</p>
            <div className="flex items-center justify-center gap-2">
              <Button onClick={() => navigate('/importar')} className="font-mono text-xs">
                <Download className="w-3 h-3 mr-1" /> Importar Dados
              </Button>
              <Button variant="outline" onClick={() => { loadDemoProject(); toast.success('Dados demo carregados (5 trechos SABESP Santos)'); }} className="font-mono text-xs">
                Carregar Demo SABESP
              </Button>
            </div>
          </Card>
        )}

        {/* Editor */}
        {dadosBrutos.length > 0 && <TrechosEditor />}
      </div>
    </SidebarLayout>
  );
}
