/* What the groups of brokers did in a stock on the days before those its figures are read from (EXEC UD1184). A round reads the newest 160 broker days (publication.ts), enough for every figure but one: where a stock's money flow stands (terminal/src/app/lab/shares/state.ts) needs 20 days and the 120 before them, so it was
   known for some 21 days, and a buying that had ended a month ago read as one that never was strong. The days before are in the broker sums already (flows.ts: every published day since 2025-01-02, by class of broker): taken from there, nothing more is fetched.

   A day comes back as broker rows, one for each group, so the Terminal's own function reads them as it reads any others and no formula stands here. They are for a figure of groups alone (own-bar.ts `groups`): who a broker was is not in them. Wrong days are no days: where the sums lack one of them, or are of another
   version or other classes, there is nothing, and the figure is not told at all. */
import type { BrokerRowsLike } from '../../edge-bff/screener/src/core/flowmetrics.ts';
import { Flows, holdsDays, type DayRef } from './flows.ts';
import { ALL, rowOf, sideOf, SIDES } from './sums.ts';

const INST = 'Institutional-heavy', RETAIL = 'Retail-heavy', of = (cls: string): string[] => SIDES.map(s => rowOf('Regular', sideOf(cls, s)));
/** what is taken of a day: net of the institutional and of the retail brokers, all that was bought in the regular market, and in every market */
const LISTS = [of(INST), of(RETAIL), [rowOf('Regular', ALL)], [rowOf('Regular,Nego,Cash', ALL)]], K = LISTS.length;
/** a group as one broker, by a name no broker has, and its class; the third is everybody else */
const NAMES = ['~I', '~R', '~O']; export const GROUP_CLASS: Record<string, string> = { [NAMES[0]]: INST, [NAMES[1]]: RETAIL };
export interface Older { days: string[]; /** [stock][day][what is taken], rupiah; the stocks as they were asked for */ v: Float64Array }

/** those days from the broker sums in `dir`, by these stocks; null where the sums do not hold exactly them */
export async function olderDays(dir: string, days: readonly DayRef[], classes: Record<string, string>, tickers: readonly string[]): Promise<Older | null> {
  if (!days.length || !holdsDays(dir, days, classes)) return null; const F = new Flows(dir);
  try { const at = tickers.map(t => F.stocks.indexOf(t)), D = days.length, v = new Float64Array(new SharedArrayBuffer(tickers.length * D * K * 8)); await F.byDay(LISTS, D, (d, q, x) => at.forEach((s, j) => { if (s >= 0) v[(j * D + d) * K + q] = x[s] })); return { days: days.map(d => d.date), v } } finally { F.close() }
}
/** the broker rows of a stock with those days before them */
export function withOlder(o: Older, stock: number, r: BrokerRowsLike | undefined): BrokerRowsLike | undefined {
  const D = o.days.length, x = o.v.subarray(stock * D * K, (stock + 1) * D * K), rows: [day: number, who: number, market: number, buy: number, sell: number][] = []; for (let d = 0; d < D; d++) { const [i, t, all, every] = x.subarray(d * K, (d + 1) * K); if (!every) continue;
    // a group by what it bought net; what was bought in all stays what it was. A day with trades of another market alone is a day with data too
    const inst = Math.max(0, i), retail = Math.max(0, t); rows.push([d, 0, 0, inst, Math.max(0, -i)], [d, 1, 0, retail, Math.max(0, -t)], [d, 2, 0, all - inst - retail, 0]); if (every > all) rows.push([d, 2, 1, every - all, 0]) }
  if (!rows.length) return r; const n = rows.length, N = n + (r?.rows ?? 0), B = NAMES.length, F64 = (k: 'BV' | 'SV' | 'BL' | 'SL', own: (q: (typeof rows)[number]) => number) => { const y = new Float64Array(N); rows.forEach((q, j) => { y[j] = own(q) }); for (let j = 0; j < (r?.rows ?? 0); j++) y[n + j] = Number(r![k][j]) || 0; return y }, place = (k: 'D' | 'B' | 'I' | 'M', own: (q: (typeof rows)[number]) => number, more: number | readonly number[]) => { const y = new Int32Array(N); rows.forEach((q, j) => { y[j] = own(q) }); for (let j = 0; j < (r?.rows ?? 0); j++) y[n + j] = typeof more === 'number' ? r![k][j] + more : more[r![k][j]]; return y };
  const types = ['Domestic', ...(r?.investor_types ?? [])], boards = ['Regular', 'Nego', ...(r?.boards ?? [])], none = new Float64Array(N).fill(NaN);
  return { rows: N, dates: [...o.days, ...(r?.dates ?? [])], brokers: [...NAMES, ...(r?.brokers ?? [])], investor_types: types, boards, D: place('D', q => q[0], D), B: place('B', q => q[1], B), I: place('I', () => 0, 1), M: place('M', q => q[2], 2), BV: F64('BV', q => q[3]), SV: F64('SV', q => q[4]), BL: F64('BL', () => 0), SL: F64('SL', () => 0), BF: none, SF: none };
}
