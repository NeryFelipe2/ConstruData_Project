import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { type SystemConfig, DEFAULT_CONFIG } from '@/lib/engines/engineeringConfig';

interface Props {
  config: SystemConfig;
  onConfigChange: (c: SystemConfig) => void;
}

export function ConfigPanel({ config: rawConfig, onConfigChange }: Props) {
  // Merge with defaults to handle old localStorage data missing new keys
  const config: SystemConfig = {
    ...DEFAULT_CONFIG,
    ...rawConfig,
    vala: { ...DEFAULT_CONFIG.vala, ...rawConfig?.vala },
    pavimentacao: { ...DEFAULT_CONFIG.pavimentacao, ...rawConfig?.pavimentacao },
    pv: { ...DEFAULT_CONFIG.pv, ...rawConfig?.pv },
    produtividades: { ...DEFAULT_CONFIG.produtividades, ...rawConfig?.produtividades },
    custos: { ...DEFAULT_CONFIG.custos, ...rawConfig?.custos },
    bdi: { ...DEFAULT_CONFIG.bdi, ...rawConfig?.bdi },
    hidraulica: { ...DEFAULT_CONFIG.hidraulica, ...rawConfig?.hidraulica },
    validacao: { ...DEFAULT_CONFIG.validacao, ...rawConfig?.validacao },
    saidas: { ...DEFAULT_CONFIG.saidas, ...rawConfig?.saidas },
    projeto: { ...DEFAULT_CONFIG.projeto, ...rawConfig?.projeto },
  };

  const updateParam = (path: string, value: number | boolean | string) => {
    const c = JSON.parse(JSON.stringify(config)) as SystemConfig;
    const parts = path.split('.');
    let obj: any = c;
    for (let i = 0; i < parts.length - 1; i++) obj = obj[parts[i]];
    obj[parts[parts.length - 1]] = value;
    onConfigChange(c);
  };

  const Field = ({ label, path, unit, value }: { label: string; path: string; unit: string; value: number }) => (
    <div className="space-y-1">
      <Label className="text-xs">{label} <span className="text-muted-foreground">({unit})</span></Label>
      <Input
        type="number"
        step="any"
        value={value}
        onChange={(e) => updateParam(path, parseFloat(e.target.value) || 0)}
        className="h-8 text-sm tabular-nums"
      />
    </div>
  );

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {/* Geometria da Vala */}
      <Card className="p-4 space-y-3">
        <h3 className="font-semibold text-sm">📐 Geometria da Vala (NBR 9649)</h3>
        <Field label="Largura Mínima" path="vala.larguraMinima" unit="m" value={config.vala.larguraMinima} />
        <Field label="Folga Lateral" path="vala.folgaLateral" unit="m" value={config.vala.folgaLateral} />
        <Field label="Talude H:V" path="vala.taludeHV" unit="H:V" value={config.vala.taludeHV} />
        <Field label="Lastro Areia" path="vala.lastroAreia" unit="m" value={config.vala.lastroAreia} />
        <Field label="Envoltório Areia" path="vala.envoltorioAreia" unit="m" value={config.vala.envoltorioAreia} />
        <Field label="Fator Empolamento" path="vala.fatorEmpolamento" unit="x" value={config.vala.fatorEmpolamento} />
        <div className="flex items-center gap-2">
          <Switch checked={config.vala.drenoAtivo} onCheckedChange={(v) => updateParam('vala.drenoAtivo', v)} />
          <Label className="text-xs">Dreno Ativo</Label>
        </div>
      </Card>

      {/* Custos Unitários */}
      <Card className="p-4 space-y-3">
        <h3 className="font-semibold text-sm">💰 Custos (SINAPI/SABESP)</h3>
        <Field label="Escavação" path="custos.escavacaoM3" unit="R$/m³" value={config.custos.escavacaoM3} />
        <Field label="Reaterro" path="custos.reaterroM3" unit="R$/m³" value={config.custos.reaterroM3} />
        <Field label="Asfalto" path="custos.asfaltoM2" unit="R$/m²" value={config.custos.asfaltoM2} />
        <Field label="Passeio" path="custos.passeioM2" unit="R$/m²" value={config.custos.passeioM2} />
        <Field label="PV (un)" path="custos.pvUn" unit="R$" value={config.custos.pvUn} />
        <Field label="Tubo 150mm" path="custos.tubo150M" unit="R$/m" value={config.custos.tubo150M} />
        <Field label="Tubo 200mm" path="custos.tubo200M" unit="R$/m" value={config.custos.tubo200M} />
        <Field label="Tubo 300mm" path="custos.tubo300M" unit="R$/m" value={config.custos.tubo300M} />
      </Card>

      {/* Produtividades */}
      <Card className="p-4 space-y-3">
        <h3 className="font-semibold text-sm">⚙️ Produtividade & BDI</h3>
        <Field label="Prod. Escavação" path="produtividades.prodEscavacaoM3d" unit="m³/dia" value={config.produtividades.prodEscavacaoM3d} />
        <Field label="Prod. Assentamento" path="produtividades.prodAssentamentoMd" unit="m/dia" value={config.produtividades.prodAssentamentoMd} />
        <Field label="Prod. Revestimento" path="produtividades.prodRevestimentoM2d" unit="m²/dia" value={config.produtividades.prodRevestimentoM2d} />
        <Field label="Eficiência Campo" path="produtividades.eficienciaCampo" unit="0-1" value={config.produtividades.eficienciaCampo} />
        <Field label="BDI" path="bdi.percentual" unit="%" value={config.bdi.percentual} />
        <Field label="% Asfalto" path="pavimentacao.percAsfalto" unit="0-1" value={config.pavimentacao.percAsfalto} />
        <Field label="% Passeio" path="pavimentacao.percPasseio" unit="0-1" value={config.pavimentacao.percPasseio} />
      </Card>

      {/* Hidráulica */}
      <Card className="p-4 space-y-3">
        <h3 className="font-semibold text-sm">🌊 Hidráulica (NBR 9649)</h3>
        <Field label="Coef. Manning" path="hidraulica.coefManning" unit="n" value={config.hidraulica.coefManning} />
        <Field label="V mín" path="hidraulica.vMinMs" unit="m/s" value={config.hidraulica.vMinMs} />
        <Field label="τ mín" path="hidraulica.tauMinPa" unit="Pa" value={config.hidraulica.tauMinPa} />
        <Field label="Decliv. mín" path="hidraulica.declMin" unit="m/m" value={config.hidraulica.declMin} />
        <Field label="Lâmina máx" path="hidraulica.liqMaxFrac" unit="Y/D" value={config.hidraulica.liqMaxFrac} />
        <Field label="K1 (hora)" path="hidraulica.k1Hora" unit="" value={config.hidraulica.k1Hora} />
        <Field label="K2 (minuto)" path="hidraulica.k2Minuto" unit="" value={config.hidraulica.k2Minuto} />
      </Card>

      {/* Validação */}
      <Card className="p-4 space-y-3">
        <h3 className="font-semibold text-sm">🔍 Validação</h3>
        <Field label="Prof. mín" path="validacao.profMinM" unit="m" value={config.validacao.profMinM} />
        <Field label="Prof. máx" path="validacao.profMaxM" unit="m" value={config.validacao.profMaxM} />
        <Field label="Ext. mín" path="validacao.extMinM" unit="m" value={config.validacao.extMinM} />
        <Field label="Ext. máx" path="validacao.extMaxM" unit="m" value={config.validacao.extMaxM} />
        <Field label="Decliv. máx" path="validacao.declMax" unit="m/m" value={config.validacao.declMax} />
        <Field label="Tolerância Medição" path="validacao.toleranciaMedicaoPerc" unit="%" value={config.validacao.toleranciaMedicaoPerc} />
      </Card>

      {/* Projeto */}
      <Card className="p-4 space-y-3">
        <h3 className="font-semibold text-sm">📋 Projeto</h3>
        <div className="space-y-1">
          <Label className="text-xs">Nome do Projeto</Label>
          <Input value={config.projeto.nome} onChange={(e) => updateParam('projeto.nome', e.target.value)} className="h-8 text-sm" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Contrato</Label>
          <Input value={config.projeto.contrato} onChange={(e) => updateParam('projeto.contrato', e.target.value)} className="h-8 text-sm" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Engenheiro</Label>
          <Input value={config.projeto.engenheiroResponsavel} onChange={(e) => updateParam('projeto.engenheiroResponsavel', e.target.value)} className="h-8 text-sm" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Data Início</Label>
          <Input type="date" value={config.projeto.dataInicio} onChange={(e) => updateParam('projeto.dataInicio', e.target.value)} className="h-8 text-sm" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Data Fim Contratual</Label>
          <Input type="date" value={config.projeto.dataFimContratual} onChange={(e) => updateParam('projeto.dataFimContratual', e.target.value)} className="h-8 text-sm" />
        </div>
      </Card>
    </div>
  );
}
