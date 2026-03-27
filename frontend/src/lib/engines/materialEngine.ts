// ============================================================================
// materialEngine.ts — Motor de Materiais e Almoxarifado
// Porta: Planejamento_1000Lig aba GANTT_MATERIAL
// ============================================================================

import type { Trecho, MaterialItem, ConfigProjeto } from '@/types/core';
import { CONFIG_PADRAO, r2 } from '@/types/core';
// SINAPI_SP_2025 available from './costEngine' when needed

/** Consolida lista de materiais a partir dos trechos calculados */
export function consolidarMateriais(trechos: Trecho[], cfg: ConfigProjeto = CONFIG_PADRAO): MaterialItem[] {
  const bdi = cfg.bdiPercent / 100;
  const materiais: MaterialItem[] = [];

  // Tubo PVC DN200
  const extTotal = trechos.reduce((s, t) => s + t.comprimento_m, 0);
  materiais.push({
    codigo: '74125/003', descricao: `Tubo PVC DN ${trechos[0]?.dn_mm || 200}mm`,
    unidade: 'm', qtdTotal: r2(extTotal), custoUnit: cfg.precos.tubo_dn200_m,
    totalSemBDI: r2(extTotal * cfg.precos.tubo_dn200_m),
    totalComBDI: r2(extTotal * cfg.precos.tubo_dn200_m * (1 + bdi)),
    faixa: '—', semanas: [],
  });

  // Areia lastro
  const totalLastro = trechos.reduce((s, t) => s + t.lastro_m3, 0);
  materiais.push({
    codigo: '74060/001', descricao: 'Areia fina lavada (lastro)',
    unidade: 'm³', qtdTotal: r2(totalLastro), custoUnit: 85,
    totalSemBDI: r2(totalLastro * 85), totalComBDI: r2(totalLastro * 85 * (1 + bdi)),
    faixa: '—', semanas: [],
  });

  // Areia envoltório
  const totalEnvol = trechos.reduce((s, t) => s + t.envoltorio_m3, 0);
  materiais.push({
    codigo: '74060/002', descricao: 'Areia fina lavada (envoltório)',
    unidade: 'm³', qtdTotal: r2(totalEnvol), custoUnit: 85,
    totalSemBDI: r2(totalEnvol * 85), totalComBDI: r2(totalEnvol * 85 * (1 + bdi)),
    faixa: '—', semanas: [],
  });

  // Brita
  const totalBrita = trechos.reduce((s, t) => s + t.brita_m3, 0);
  materiais.push({
    codigo: '74061/001', descricao: 'Brita para dreno',
    unidade: 'm³', qtdTotal: r2(totalBrita), custoUnit: 95,
    totalSemBDI: r2(totalBrita * 95), totalComBDI: r2(totalBrita * 95 * (1 + bdi)),
    faixa: '—', semanas: [],
  });

  // PVs
  const totalPVs = trechos.reduce((s, t) => s + t.numPVs, 0);
  materiais.push({
    codigo: '74145/001', descricao: 'PV concreto DN 1200mm',
    unidade: 'un', qtdTotal: totalPVs, custoUnit: cfg.precos.pv_un,
    totalSemBDI: r2(totalPVs * cfg.precos.pv_un),
    totalComBDI: r2(totalPVs * cfg.precos.pv_un * (1 + bdi)),
    faixa: '—', semanas: [],
  });

  // CBUQ
  const totalCBUQ = trechos.reduce((s, t) => s + t.cbuq_m3, 0);
  if (totalCBUQ > 0) {
    materiais.push({
      codigo: '73949/001', descricao: 'CBUQ camada rolamento',
      unidade: 'm³', qtdTotal: r2(totalCBUQ), custoUnit: 320,
      totalSemBDI: r2(totalCBUQ * 320), totalComBDI: r2(totalCBUQ * 320 * (1 + bdi)),
      faixa: '—', semanas: [],
    });
  }

  // BGS
  const totalBGS = trechos.reduce((s, t) => s + t.bgs_m3, 0);
  if (totalBGS > 0) {
    materiais.push({
      codigo: '73948/001', descricao: 'BGS base estabilizada',
      unidade: 'm³', qtdTotal: r2(totalBGS), custoUnit: 85,
      totalSemBDI: r2(totalBGS * 85), totalComBDI: r2(totalBGS * 85 * (1 + bdi)),
      faixa: '—', semanas: [],
    });
  }

  return materiais;
}

/** Distribui materiais por semana (Gantt de suprimentos) */
export function distribuirMaterialSemanal(
  materiais: MaterialItem[],
  trechos: Trecho[],
  semanas: string[]
): MaterialItem[] {
  // Proporção de extensão por semana
  const extPorSemana = new Map<string, number>();
  const extTotal = trechos.reduce((s, t) => s + t.comprimento_m, 0);

  for (const s of semanas) {
    const extSemana = trechos.filter(t => t.semanaExecucao === s).reduce((sum, t) => sum + t.comprimento_m, 0);
    extPorSemana.set(s, extTotal > 0 ? extSemana / extTotal : 0);
  }

  // Distribui cada material proporcionalmente
  for (const m of materiais) {
    m.semanas = semanas.map(s => ({
      semana: s,
      qtd: r2(m.qtdTotal * (extPorSemana.get(s) || 0)),
    }));
  }

  return materiais;
}
