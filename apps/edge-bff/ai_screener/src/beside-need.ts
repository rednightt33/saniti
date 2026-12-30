/* What only the chart has of some days looked for (EXEC UD1052 step 2, ERRORS M1722): the service keeps the broker data of one stock for 160 days, its chart those of years. The service sends the series it reads (`need`), the page reads them on its own candles by the same formulas (over-days.ts) and
   sends the four numbers each figure is compared by (shared/alike.ts): its average over those candles, where it went, and what is usual of both. */
import { two, type Two } from '../../shared/alike.ts';
import type { ChartData, DaysRead } from './over-days.ts';
import type * as OverDays from './over-days.ts';

export interface Need { ask: unknown; read: DaysRead; from: string; to: string; n: number }
export function chartHas(need: Need, x: ChartData, O: Pick<typeof OverDays, 'overChart'>): Record<string, [number, number, number, number]> {
  const out: Record<string, [number, number, number, number]> = {}, z = x.dates.findLastIndex(d => d.slice(0, 10) <= need.to), a = z - need.n + 1; if (a < 0 || x.dates[z].slice(0, 10) < need.from) return out;
  for (const c of need.read.conds) {
    const y = O.overChart({ ...need.read, logic: 'all', need: 1, parts: [[0]], conds: [{ ...c, how: { ...c.how, op: 'gt', v: -1e30 } }] }, x); if (!y) continue; const v: (number | null)[] = x.dates.map(() => null); for (const o of y.on) v[o.k] = o.v[c.id];
    const mine = two(v, a, need.n); if (!mine) continue; const all: Two[] = []; for (let k = 0; k + need.n <= v.length; k++) { const t = two(v, k, need.n); if (t) all.push(t) }
    const sd = ([0, 1] as const).map(j => { const m = all.reduce((s, t) => s + t[j], 0) / all.length; return Math.sqrt(all.reduce((s, t) => s + (t[j] - m) ** 2, 0) / all.length) }); out[c.id] = [mine[0], mine[1], sd[0], sd[1]].map(t => Number(t.toPrecision(6))) as [number, number, number, number];
  }
  return out;
}
