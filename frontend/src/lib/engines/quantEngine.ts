// ============================================================================
// quantEngine.ts — Motor de Quantitativos
// Porta: sistema_sabesp_v5.py CONFIG + engineeringCalcs.ts (nery-main)
// Normas: NBR 9649 §5.3-5.4, NBR 9814, DNIT 006/2003, DNIT 031/2004
// ============================================================================

import type { Trecho, ConfigProjeto } from '@/types/core';
import { CONFIG_PADRAO, r2 } from '@/types/core';

/** Retorna o diâmetro interno efetivo (m) a partir do DN (mm) e material */
function getDIE(dn_mm: number, _material?: string): number {
  // Para PVC/RPVC, parede ~6% do DN; para concreto ~8%
  // Simplificação segura: DIE ≈ DN - 2*parede ≈ 0.88*DN (PVC)
  const fator = 0.88;
  return (dn_mm * fator) / 1000; // retorna em metros
}

/** Calcula quantitativos (volumes, áreas) para todos os trechos */
export function calcQuantitativosTrechos(trechos: Trecho[], cfg: ConfigProjeto = CONFIG_PADRAO): Trecho[] {
  const v = cfg.vala;
  const p = cfg.pavimentacao;

  for (const t of trechos) {
    const L = t.comprimento_m;
    const profMed = t.profMedia_m || (t.profInicio_m + t.profFim_m) / 2 || 1.75;
    const die = getDIE(t.dn_mm, t.material);

    // ── Largura da vala (NBR 9649 Tab.1) ──
    // Larg = max(larg_minima, DIE + 2 × folga_lateral)
    const largCalc = die + 2 * v.folgaLateral_m;
    const larg = Math.max(v.larguraMinima_m, largCalc);
    t.larguraVala_m = r2(larg);

    // ── Escavação (m³) ──
    // Volume de vala = largura × profundidade × comprimento
    // Com talude: seção trapezoidal → (larg_fundo + larg_topo) / 2 × prof
    // talude=0 → vertical (padrão SABESP Santos)
    const largTopo = larg + 2 * v.talude * profMed;
    const secao = (larg + largTopo) / 2 * profMed;
    t.escavacao_m3 = r2(secao * L);

    // ── Lastro de areia (NBR 9649 §5.4.1) ──
    t.lastro_m3 = r2(larg * v.lastroAreia_m * L);

    // ── Envoltório de areia (NBR 9649 §5.4.2) ──
    // Envoltório ao redor do tubo: larg × altura_envoltorio × L
    t.envoltorio_m3 = r2(larg * v.envolAreia_m * L);

    // ── Brita para dreno ──
    t.brita_m3 = r2(larg * v.dreno_m * L);

    // ── Reaterro ──
    // Reaterro = escavação - (lastro + envoltório + brita + volume do tubo)
    const volTubo = Math.PI * (die / 2) ** 2 * L;
    const volOcupado = t.lastro_m3 + t.envoltorio_m3 + t.brita_m3 + volTubo;
    t.reaterro_m3 = r2(Math.max(0, t.escavacao_m3 - volOcupado));

    // ── Bota-fora (empolamento) ──
    t.botaFora_m3 = r2((t.escavacao_m3 - t.reaterro_m3) * v.fatorEmpolamento);

    // ── Escoramento (m²) ──
    // 2 faces × profundidade × comprimento (para prof > 1.25m)
    t.escoramento_m2 = profMed > 1.25 ? r2(2 * profMed * L) : 0;

    // ── Pavimentação ──
    const largPav = larg * 1.20; // fator SABESP (recomposição + bordas)
    const areaPav = largPav * L;

    switch (t.tipoPavimento) {
      case 'ASFALTO':
        t.asfalto_m2 = r2(areaPav);
        t.passeio_m2 = 0;
        t.bgs_m3 = r2(areaPav * p.espBGS_m);
        t.cbuq_m3 = r2(areaPav * p.espCBUQ_m);
        break;
      case 'CIMENTADO':
        t.asfalto_m2 = 0;
        t.passeio_m2 = r2(areaPav);
        t.bgs_m3 = r2(areaPav * p.espBGS_m);
        t.cbuq_m3 = 0;
        break;
      case 'PASSEIO':
        t.asfalto_m2 = 0;
        t.passeio_m2 = r2(areaPav);
        t.bgs_m3 = 0;
        t.cbuq_m3 = 0;
        break;
      default: // TERRA
        t.asfalto_m2 = 0;
        t.passeio_m2 = 0;
        t.bgs_m3 = 0;
        t.cbuq_m3 = 0;
    }

    // ── PVs (Poços de Visita) ──
    // 1 PV por trecho (no PV de montante), PV de jusante pertence ao próximo trecho
    const pvDiam = 1.20; // m interno
    const pvEsp = 0.12;  // m parede
    const pvFolga = 0.30;
    const pvBase = 0.15;
    const pvDiamExt = pvDiam + 2 * pvEsp;
    const pvDiamExc = pvDiamExt + 2 * pvFolga;
    const profPV = profMed + pvBase;

    t.numPVs = 1; // 1 PV por trecho
    t.escavacaoPV_m3 = r2(Math.PI * (pvDiamExc / 2) ** 2 * profPV);
    t.concretoPV_m3 = r2(
      Math.PI * ((pvDiamExt / 2) ** 2 - (pvDiam / 2) ** 2) * profPV // paredes
      + Math.PI * (pvDiamExt / 2) ** 2 * pvBase // laje de fundo
      + Math.PI * (pvDiamExt / 2) ** 2 * 0.12   // laje de cobertura
    );

    // ── Ramais ──
    // Estimativa: 2 ramais por trecho (1 água + 1 esgoto) se vala compartilhada
    // Senão: 1 ramal esgoto por trecho
    t.numRamais = t.valaCompartilhada ? 2 : 1;
  }

  return trechos;
}
