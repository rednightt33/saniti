/* A question that stands alone carries no stocks of an answer above (ERRORS M2037; the user 2027-01-01, of "sektor yg paling banyak dibeli asing 5 hari terakhir" answered over the six stocks of the list before it). The model says by `above` 0 that the
   question goes on from nothing, and copies the stocks of the answer above all the same: one of the two is not so. Where the question asks something of many stocks and names none of them, it is the stocks; the answer says so, and the link beside its chips puts them
   back. Nothing is read from the question's words but the codes of stocks. */
import type { Said, Turn } from './chat.ts';

/** a list short enough to have been named is left as it is: two or one may stand in the question by another name ("BCA sama BRI") */
const FEWEST = 3, codes = (xs: readonly unknown[] | undefined): string[] => [...new Set((xs ?? []).map(x => String(x).replace('@', '').trim().toUpperCase()))];
const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every(x => b.includes(x));
export function standsAlone(said: Said, text: string, turns: readonly Turn[], isStock: (t: string) => boolean): { said: Said; n: number } | null {
  const only = codes(said.stocks?.only), many = said.answer === 'table' ? said.table?.shape !== 'figures' : said.answer === 'screen' && (!!said.conditions?.length || !!said.rank || !!said.topics?.some(t => t.is?.length)); if (!many || only.length < FEWEST || only.some(c => new RegExp(`\\b${c}\\b`, 'i').test(text))) return null;
  const its = (t: Turn): string[][] => [codes(t.ask?.uni.only), codes(t.top), codes((t.told ?? '').split(/[^A-Z0-9-]+/).filter(isStock))]; if (!turns.some(t => its(t).some(xs => same(xs, only)))) return null;
  return { said: { ...said, stocks: { ...said.stocks, only: [] } }, n: only.length };
}
export const aloneNote = (n: number, id: boolean): string => id ? `Dihitung dari seluruh pasar, bukan dari ${n} saham di jawaban sebelumnya.` : `Of the whole market, not of the ${n} stocks above.`;
