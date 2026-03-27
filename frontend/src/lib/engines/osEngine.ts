// ============================================================================
// osEngine.ts — Motor de Ordens de Serviço
// Gera OS por trecho/núcleo + exporta GeoJSON
// ============================================================================

import type { Trecho, Nucleo, OrdemServico } from '@/types/core';

/** Gera uma OS por trecho */
export function gerarOSPorTrecho(trechos: Trecho[]): OrdemServico[] {
  return trechos.map((t, i) => ({
    numero: `OS-${String(i + 1).padStart(4, '0')}`,
    trechoId: t.id,
    nucleoTag: t.nucleoTag,
    pvMontante: t.pvInicio,
    pvJusante: t.pvFim,
    nomeRua: t.nomeRua,
    setor: t.area,
    urgencia: 'Critico' as any, // será recalculado pelo núcleo
    dn: t.dn_mm,
    extensao: t.comprimento_m,
    profMedia: t.profMedia_m,
    custoTotal: t.totalComBDI,
    status: 'planejamento' as const,
    pctConcluido: t.pctConcluido,
    material: t.material,
    ligacoes: t.numRamais,
    coordX: t.coordX_inicio,
    coordY: t.coordY_inicio,
  }));
}

/** Gera uma OS por núcleo (agrupada) */
export function gerarOSPorNucleo(nucleos: Nucleo[]): OrdemServico[] {
  return nucleos.filter(n => n.ligTotal > 0).map((n, i) => ({
    numero: `OS-${String(i + 1).padStart(4, '0')}`,
    trechoId: '',
    nucleoTag: n.tag,
    pvMontante: '',
    pvJusante: '',
    nomeRua: n.nome,
    setor: n.setor,
    urgencia: n.urgencia,
    dn: 200,
    extensao: n.extTotal_m,
    profMedia: 1.75,
    custoTotal: n.custoTotal,
    status: 'planejamento' as const,
    pctConcluido: 0,
    material: 'PVC',
    ligacoes: n.ligTotal,
    coordX: 0,
    coordY: 0,
  }));
}

/** Exporta OS para GeoJSON (formato ordens_servico_sabesp.geojson) */
export function exportarGeoJSON(ordens: OrdemServico[]): object {
  return {
    type: 'FeatureCollection',
    features: ordens.map(os => ({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [os.coordX, os.coordY],
      },
      properties: {
        numero: os.numero,
        nome: os.nomeRua,
        setor: os.setor,
        urgencia: os.urgencia,
        status: os.status,
        ligacoes: os.ligacoes,
        extensao: os.extensao,
        custo_total: os.custoTotal,
        percent_concluido: os.pctConcluido,
        material: os.material,
        dn_agua: 50,
        dn_esgoto: os.dn,
      },
    })),
  };
}

/** Exporta áreas irregulares para GeoJSON */
export function exportarAreasIrregulares(nucleos: Nucleo[]): object {
  return {
    type: 'FeatureCollection',
    features: nucleos.map(n => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [0, 0] }, // coords reais vêm do GPKG
      properties: {
        TAG: n.tag,
        NOME: n.nome,
        MUNICIPIO: n.municipio,
        SETOR_ABST: n.setor,
        TAG_NUCLEO: n.tag,
        NUCLEOSBSP: n.nome,
        AGUA_REGULARIZAR: n.ligAgua,
        ESGOTO_REGULARIZAR: n.ligEsgoto,
        DOMIC_SBSP: n.domicilios,
      },
    })),
  };
}
