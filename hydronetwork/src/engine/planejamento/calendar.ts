// ============================================================================
// calendar.ts — Motor de calendário: feriados BR, dias úteis, avanço de datas
// Algoritmo de Páscoa: Gauss/Meeus (domínio público)
// ============================================================================

/**
 * Calcula a data da Páscoa para um dado ano usando o algoritmo de Gauss/Meeus.
 */
export function calcularPascoa(ano: number): Date {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31); // 3=março, 4=abril
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(ano, mes - 1, dia);
}

/**
 * Retorna os feriados nacionais do Brasil para um dado ano.
 * Inclui feriados fixos + móveis derivados da Páscoa.
 */
export function feriadosNacionais(ano: number): Array<{ data: string; nome: string }> {
  const pascoa = calcularPascoa(ano);

  const offset = (dias: number): string => {
    const dt = new Date(pascoa.getTime());
    dt.setDate(dt.getDate() + dias);
    return dt.toISOString().split('T')[0];
  };

  return [
    { data: `${ano}-01-01`, nome: 'Confraternização Universal' },
    { data: offset(-48),    nome: 'Carnaval (domingo)' },
    { data: offset(-47),    nome: 'Carnaval (segunda)' },
    { data: offset(-46),    nome: 'Carnaval (terça)' },
    { data: offset(-2),     nome: 'Sexta-feira Santa' },
    { data: offset(0),      nome: 'Páscoa' },
    { data: `${ano}-04-21`, nome: 'Tiradentes' },
    { data: `${ano}-05-01`, nome: 'Dia do Trabalho' },
    { data: offset(60),     nome: 'Corpus Christi' },
    { data: `${ano}-09-07`, nome: 'Independência do Brasil' },
    { data: `${ano}-10-12`, nome: 'Nossa Sra. Aparecida' },
    { data: `${ano}-11-02`, nome: 'Finados' },
    { data: `${ano}-11-15`, nome: 'Proclamação da República' },
    { data: `${ano}-12-25`, nome: 'Natal' },
  ];
}

/**
 * Retorna feriados para um intervalo de anos (útil quando obra cruza virada de ano).
 */
export function feriadosIntervalo(anoInicio: number, anoFim: number): Array<{ data: string; nome: string }> {
  const resultado: Array<{ data: string; nome: string }> = [];
  for (let ano = anoInicio; ano <= anoFim; ano++) {
    resultado.push(...feriadosNacionais(ano));
  }
  return resultado;
}

/**
 * Verifica se uma data é dia útil.
 * @param data - Data a verificar
 * @param diasSemana - Dias trabalhados (0=dom, 1=seg, ..., 6=sab). Default [1,2,3,4,5].
 * @param feriadosSet - Set de strings "YYYY-MM-DD" que são feriados.
 */
export function isDiaUtil(
  data: Date,
  diasSemana: number[] = [1, 2, 3, 4, 5],
  feriadosSet: Set<string> = new Set()
): boolean {
  const dow = data.getDay();
  if (!diasSemana.includes(dow)) return false;
  const iso = toISO(data);
  if (feriadosSet.has(iso)) return false;
  return true;
}

/**
 * Avança N dias úteis a partir de uma data (inclusive no dia de início se for útil).
 * Retorna a data do último dia útil contado.
 */
export function avancarDiasUteis(
  inicio: Date,
  diasUteis: number,
  diasSemana: number[] = [1, 2, 3, 4, 5],
  feriadosSet: Set<string> = new Set()
): Date {
  if (diasUteis <= 0) return new Date(inicio.getTime());
  let data = new Date(inicio.getTime());
  let contados = 0;
  // O dia de início não conta — avançamos a partir do dia seguinte
  while (contados < diasUteis) {
    data.setDate(data.getDate() + 1);
    if (isDiaUtil(data, diasSemana, feriadosSet)) {
      contados++;
    }
  }
  return data;
}

/**
 * Conta dias úteis entre duas datas (inclusive nos dois extremos).
 */
export function contarDiasUteis(
  inicio: Date,
  fim: Date,
  diasSemana: number[] = [1, 2, 3, 4, 5],
  feriadosSet: Set<string> = new Set()
): number {
  let data = new Date(inicio.getTime());
  let count = 0;
  while (data <= fim) {
    if (isDiaUtil(data, diasSemana, feriadosSet)) count++;
    data.setDate(data.getDate() + 1);
  }
  return count;
}

/**
 * Avança até o próximo dia útil a partir de uma data (inclui o próprio dia se for útil).
 */
export function proximoDiaUtil(
  data: Date,
  diasSemana: number[] = [1, 2, 3, 4, 5],
  feriadosSet: Set<string> = new Set()
): Date {
  const d = new Date(data.getTime());
  while (!isDiaUtil(d, diasSemana, feriadosSet)) {
    d.setDate(d.getDate() + 1);
  }
  return d;
}

/**
 * Constrói um Set de feriados a partir de um array de { data, nome }.
 */
export function buildFeriadosSet(feriados: Array<{ data: string; nome: string }>): Set<string> {
  return new Set(feriados.map(f => f.data));
}

// Utilitário interno
function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}
