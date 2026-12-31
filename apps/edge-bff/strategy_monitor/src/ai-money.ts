/* The page of the AI traders shows no money of an account (the user 2026-12-31: "saya tidak mau melihat angka dolar dimanapun, karena ini bisa merusak psikologi"): its own figures are in percent and R. In the words of
   EDGE and of the AI traders an amount beside its R goes and the R stays; that of a balance, a risk or a position is covered. What the market did in dollars (liquidations, volume) is data and stays. */
const M = String.raw`(?:[-−+–]\s?)?(?:US)?\$\s?\d(?:[\d.,]*\d)?(?![\d.,]*\d|\s?(?:ribu|rb|juta|jt|miliar|milyar|triliun|thousand|million|billion|[KMB]\b))`, R = String.raw`[-−+–]?\d[\d.,]*\s?R\b`;
const FORMS: [RegExp, string][] = [[new RegExp(`${M}\\s?\\((${R})\\)`, 'g'), '$1'], [new RegExp(`${M},\\s(${R})`, 'g'), '$1'], [new RegExp(`(${R})(?:\\s?\\(${M}\\)|,\\s${M})`, 'g'), '$1'], [new RegExp(`(${R}\\s?\\()${M}\\s`, 'g'), '$1'],
  [new RegExp(`\\b((?:saldo|ekuitas|modal|balance|equity|risiko|risk|nilai posisi|position|rugi|untung|laba|loss|loses?|lost|gain|profit)[a-z]*(?:\\s[a-z]+){0,3}\\s)${M}`, 'gi'), '$1•••']];
export const noMoney = (s: string): string => s.includes('$') ? FORMS.reduce((t, [f, to]) => t.replace(f, to), s) : s;
/** every text of an answer, as it is shown */
export function quiet<T>(x: T): T {
  if (typeof x === 'string') return noMoney(x) as T; if (Array.isArray(x)) return x.map(quiet) as T;
  if (x && typeof x === 'object') { const o = x as Record<string, unknown>; for (const k in o) { const v = o[k]; if (typeof v === 'string' ? v.includes('$') : v !== null && typeof v === 'object') o[k] = quiet(v) } } return x;
}
