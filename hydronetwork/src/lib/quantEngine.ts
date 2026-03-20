// Quantitativos de vala — escavação, lastro, envoltório, brita, reaterro, pavimentação
import { getDIE } from './engine';
import type { Trecho } from './store';

export interface Quantitativos {
  escavacao: number;
  lastro: number;
  envoltorio: number;
  brita: number;
  reaterro: number;
  pavimentacao: number;
  escoramento: number;
  tuboBarras: number;
}

export function calcQuantitativos(t: Trecho): Quantitativos {
  const die = getDIE(t.dn, t.material);
  const prof = t.profundidade || ((t.cotaTerrenoMontante - t.cotaFundoMontante + t.cotaTerrenoJusante - t.cotaFundoJusante) / 2);
  const largVala = Math.max(0.70, die + 0.40);
  const ext = t.extensao;

  // Escavação (m³) = largura × profundidade × extensão
  const escavacao = +((largVala * prof * ext) ?? 0).toFixed(2);

  // Lastro de brita (0.05m)
  const lastro = +((largVala * 0.05 * ext) ?? 0).toFixed(2);

  // Envoltório (areia) — até 0.30m acima do tubo
  const envoltorio = +((largVala * (die + 0.30) * ext - Math.PI * (die / 2) ** 2 * ext) ?? 0).toFixed(2);

  // Brita (para cama + envoltório inferior)
  const brita = +((largVala * 0.10 * ext) ?? 0).toFixed(2);

  // Reaterro (m³) = escavação - (lastro + envoltório + volume tubo)
  const volTubo = Math.PI * (die / 2) ** 2 * ext;
  const reaterro = +((escavacao - lastro - envoltorio - brita - volTubo) ?? 0).toFixed(2);

  // Pavimentação (m²) — largura da vala × extensão
  const pavimentacao = +((largVala * ext) ?? 0).toFixed(2);

  // Escoramento (m²) — 2 faces × profundidade × extensão (se prof > 1.25m)
  const escoramento = prof > 1.25 ? +((2 * prof * ext) ?? 0).toFixed(2) : 0;

  // Tubo em barras de 6m
  const tuboBarras = Math.ceil(ext / 6);

  return { escavacao, lastro, envoltorio, brita, reaterro, pavimentacao, escoramento, tuboBarras };
}
