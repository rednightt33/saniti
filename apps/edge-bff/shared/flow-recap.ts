/* Who is buying a stock, what did they pay, are they still in (EXEC UD1184; the user 2027-01-03, of the landing page's three questions: "Who is buying, harus bisa dijawab. What did they pay? Harus bisa dijawab. Kemudian are they still in juga harus dijawab", "Dan akurat"). The three are worked out
   here together, of the same trades since the same day, for apart they contradicted one another: who bought was told of 10 days, what was left of 3 months. Read by the AI Screener (apps/screener-table/src/recap.ts) and by the Terminal's Flow recap.

     who      the three brokers that bought the most shares on balance since that day, as the Terminal's Loaders
     paid     the rupiah of all a broker bought since, over its shares (FL18)
     still    what is left of the most it has held since that day; a holding never goes below nothing, for what was sold beyond it was held before
     left     of the three that held the most at some time, those with less than half of it now: whoever sells falls off the list of buyers, and would be told of by nobody

   The regular market. The lots stand in the shares of the published prices, as the rows come (edge-bff/backtest/src/core/datafile.ts onPriceBasis). */
import type { BrokerRowsLike } from '../screener/src/core/flowmetrics.ts';

export const BUYERS = 3, LEFT = 2, MOSTLY_OUT = 50, /** the shares of a lot */ LOT = 100;
/** `net`, `bought` in rupiah, `lots` bought on balance, `avg` what it paid a share (null: it bought none), `held` in % of the most lots it held (`top`) */
export interface RecapRow { code: string; net: number; lots: number; bought: number; avg: number | null; top: number; held: number }
export interface Recap { from: string; to: string; /** broker days in it */ days: number; buyers: RecapRow[]; left: RecapRow[]; /** what foreign clients bought on balance, rupiah; the domestic ones sold it */ foreign: number; /** what the buyers paid together a share, and what is left of their most together */ together: { avg: number; held: number } | null }

export function recapOf(R: BrokerRowsLike, r: { from: string; to: string }): Recap {
  const reg = R.boards.indexOf('Regular'), abroad = R.investor_types.indexOf('Foreign'), N = R.brokers.length, D = R.dates.length, lots = new Float64Array(N * D), net = new Float64Array(N), bought = new Float64Array(N), paid = new Float64Array(N), seen = new Uint8Array(D); let foreign = 0;
  for (let k = 0; k < R.rows; k++) { const d = R.D[k], day = R.dates[d]; if (day < r.from || day > r.to || R.M[k] !== reg) continue; const b = R.B[k]; seen[d] = 1; lots[b * D + d] += R.BL[k] - R.SL[k]; net[b] += R.BV[k] - R.SV[k]; bought[b] += R.BV[k]; paid[b] += R.BL[k]; if (R.I[k] === abroad) foreign += R.BV[k] - R.SV[k] }
  // the days in their order, whatever order the rows came in
  const days = Array.from({ length: D }, (_, d) => d).filter(d => seen[d]).sort((a, b) => R.dates[a] < R.dates[b] ? -1 : 1), rows: RecapRow[] = [];
  for (let b = 0; b < N; b++) { let sum = 0, run = 0, top = 0; for (const d of days) { const x = lots[b * D + d]; sum += x; run = Math.max(0, run + x); top = Math.max(top, run) } if (bought[b] || net[b]) rows.push({ code: R.brokers[b], net: net[b], lots: sum, bought: bought[b], avg: paid[b] ? bought[b] / (paid[b] * LOT) : null, top, held: top ? 100 * run / top : 0 }) }
  const by = (of: (x: RecapRow) => number) => (a: RecapRow, b: RecapRow) => of(b) - of(a) || (a.code < b.code ? -1 : 1), buyers = rows.filter(x => x.lots > 0).sort(by(x => x.lots)).slice(0, BUYERS), left = [...rows].sort(by(x => x.top)).slice(0, BUYERS).filter(x => x.top && x.held < MOSTLY_OUT && !buyers.includes(x)).slice(0, LEFT);
  const sum = (of: (x: RecapRow) => number) => buyers.reduce((s, x) => s + of(x), 0), shares = sum(x => x.avg ? x.bought / x.avg : 0), most = sum(x => x.top);
  return { from: days.length ? R.dates[days[0]] : r.from, to: days.length ? R.dates[days.at(-1)!] : r.to, days: days.length, buyers, left, foreign, together: shares && most ? { avg: sum(x => x.bought) / shares, held: sum(x => x.held * x.top) / most } : null };
}
