/* The periods the Broker P&L page counts over, 1, 3 or 6 months or since the first of January, against a stretch as a question or a form writes it. The nearest is taken, and said where it is another than was asked for (ERRORS M1937: "1 tahun terakhir" was three months without a word, and
   every "year" was "this year", which in January is a few days). */
import { inDigits } from './said-in.ts';

const DAYS: [RegExp, number][] = [[/^(?:hari|hr|days?|d)$/i, 1], [/^(?:minggu|pekan|weeks?|w)$/i, 5], [/^(?:bulan|months?|m)$/i, 21], [/^(?:tahun|years?|y)$/i, 245]], THIS_YEAR = /\b(?:ytd|this\s+year|year\s+to\s+date|tahun\s+ini|(?:sejak\s+)?awal\s+tahun|sepanjang\s+tahun)\b/i;
const LONG: Record<string, number> = { '1m': 21, '3m': 63, '6m': 126 }, T: Record<string, [string, string]> = { '1m': ['1 bulan', '1 month'], '3m': ['3 bulan', '3 months'], '6m': ['6 bulan', '6 months'], ytd: ['sejak awal tahun', 'since January'] };
/** the trading days there have been this year, up to a day; a whole year where none is given */
const sinceJanuary = (last?: string | null): number => last ? Math.max(1, Math.round((Date.parse(last) - Date.parse(`${last.slice(0, 4)}-01-01`)) / 864e5 * 245 / 365)) : 245;
const long = (n: string, u: string): number => Number(n) * (DAYS.find(([w]) => w.test(u))?.[1] ?? 0);
/** the one stretch a question names; none, or several, which are of other things as well: null. `months`: said in months or years, as the page's own periods are */
export function spanSaid(q: string): { said: string; days: number; months: boolean; year?: 1 } | null {
  const w = inDigits(q).replace(/\bse(minggu|pekan|bulan|tahun)\b/gi, '1 $1'), y = THIS_YEAR.exec(w); if (y) return { said: y[0], days: 0, months: true, year: 1 };
  const xs = [...w.matchAll(/(?<![\d.,])(\d{1,3})\s*(hari|hr|days?|minggu|pekan|weeks?|bulan|months?|tahun|years?)\b/gi)]; return xs.length === 1 ? { said: xs[0][0], days: long(xs[0][1], xs[0][2]), months: /^(?:bulan|month|tahun|year)/i.test(xs[0][2]) } : null;
}
/** The page's period nearest to a stretch as it is written: "3 months", "20 days", "This year". Nothing that can be read is the page's own three months. `last`: the newest day of the broker data, for how long this year is so far */
export function heldPeriod(word: string, last?: string | null): string {
  if (THIS_YEAR.test(word)) return 'ytd'; const n = /^\s*(\d+)\s*(\w*)/.exec(word), days = n ? long(n[1], n[2]) || Number(n[1]) : /year|tahun/i.test(word) ? 245 : 0; if (!days) return '3m';
  return days <= 30 ? '1m' : days <= 80 ? '3m' : days <= 150 ? '6m' : Math.abs(sinceJanuary(last) - days) < days - LONG['6m'] ? 'ytd' : '6m';
}
/** said where the period taken is another than the one the question names; '' where it is that one, or the question names none */
export function otherPeriod(q: string, period: string, last: string | null | undefined, id: boolean): string {
  const x = spanSaid(q); if (!x || x.year ? !x || period === 'ytd' : Math.abs((LONG[period] ?? sinceJanuary(last)) - x.days) <= .15 * x.days) return ''; const [i, e] = T[period] ?? T['3m'];
  return id ? `Untung rugi broker dihitung untuk 1, 3 atau 6 bulan, atau sejak awal tahun: untuk "${x!.said}" dipakai ${i}.` : `What brokers won or lost is counted over 1, 3 or 6 months, or since January: for "${x!.said}" it is ${e}.`;
}
