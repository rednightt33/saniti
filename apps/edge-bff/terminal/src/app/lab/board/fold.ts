/* EXEC-INDICATOR-BOARD stage 1: longer candles from the published 5-minute files. Every timeframe of a coin is summed from the same 5 minutes (apps/asset-publisher), and a table of
   eleven coins that opened each timeframe's own files would read 44 MB instead of 14 (measured 2026-12-29 on the bucket). A coin trades all day and its clock is UTC; a stock's
   candles are cut at its sessions and are not made here. */
import { COLUMNS, DAY, type Row, STEP, sumRows } from '../../../data/derivativeRows';

export interface Candles { t: number[]; o: number[]; h: number[]; l: number[]; c: number[]; v: number[] }
const none = (): Candles => ({ t:[], o:[], h:[], l:[], c:[], v:[] });

/** candles of `step` seconds from shorter ones, oldest first; the first is left out where the files begin inside it */
export function foldCandles(five: Candles, step: number): Candles {
  const out = none(); let whole = five.t.length > 0 && five.t[0] % step === 0, at = whole ? NaN : five.t[0] - five.t[0] % step;
  for (let i = 0; i < five.t.length; i++) {
    const open = five.t[i] - five.t[i] % step, j = out.t.length - 1;
    if (!whole) { if (open === at) continue; whole = true }
    if (open !== at || j < 0) { at = open; out.t.push(open); out.o.push(five.o[i]); out.h.push(five.h[i]); out.l.push(five.l[i]); out.c.push(five.c[i]); out.v.push(five.v[i] || 0); continue }
    out.h[j] = Math.max(out.h[j], five.h[i]); out.l[j] = Math.min(out.l[j], five.l[i]); out.c[j] = five.c[i]; out.v[j] += five.v[i] || 0;
  }
  return out;
}

const FUTURES = ['f', 'fu', 'lo', 'sh', 'fv', 'xl', 'xs', 'yl', 'ys'], SPOT = ['s', 'su', 'sv'], HELD = ['tl', 'ts', 'el', 'es'], at = (names: string[]) => names.map(n => (COLUMNS as readonly string[]).indexOf(n));
const F = at(FUTURES), S = at(SPOT), H = at(HELD), PRICE = COLUMNS.indexOf('c'), SPOT_NET = COLUMNS.indexOf('s');
/** the contract's published 5-minute documents as one document of `step` seconds, in the form Rows.addFile reads. The publisher's rule for a missing 5 minutes (derivatives.py rows_of,
    wants_all): where Binance's own files of the day are in, nobody traded in it; in the newest days, not in yet, it is a hole in a market that trades all the time, and the candle's sums are
    unknown, never smaller. Readings at its end stay */
const NOT_IN_YET = 2 * DAY;                                      // derivatives.py AGAIN_S: the days whose live rows may still be corrected
export function foldContract(docs: readonly any[], step: number): any {
  const sorted = docs.filter(d => d.t?.length).sort((a, b) => a.t[0] - b.t[0]), newest = sorted[sorted.length - 1], groups = new Map<number, Row[]>();
  for (const d of sorted) { const cols = COLUMNS.map(n => d[n] ?? []); (d.t as number[]).forEach((t, i) => { const open = t - t % step, g = groups.get(open) ?? groups.set(open, []).get(open)!; g.push(cols.map(c => c[i] ?? null)) }) }
  const first = sorted[0]?.t[0]; if (first % step) groups.delete(first - first % step);
  const every = newest?.every ?? { futures:false, spot:false }, due = step / STEP, known = newest ? newest.t[newest.t.length - 1] + STEP - NOT_IN_YET : 0, rows = [...groups].sort((a, b) => a[0] - b[0]).map(([t, parts]): [number, Row] => {
    const row = sumRows(parts), futures = parts.filter(r => r[PRICE] !== null).length, spot = parts.filter(r => r[SPOT_NET] !== null).length;
    if (every.futures && t >= known && futures && futures < due) for (const k of F) row[k] = null;
    if (every.spot && t >= known && spot && spot < due) for (const k of S) row[k] = null;
    for (const k of H) row[k] = parts[parts.length - 1][k];                          // what is held is known at the candle's end or not at all
    return [t, row];
  });
  const paid = { t:[] as number[], rate:[] as number[], h:[] as number[] }; for (const d of sorted) for (const k of ['t', 'rate', 'h'] as const) paid[k].push(...d.paid?.[k] ?? []);
  return { schema_version:1, dataset:'derivatives', ticker:newest?.ticker, every, t:rows.map(([t]) => t), ...Object.fromEntries(COLUMNS.map((n, k) => [n, rows.map(([, r]) => r[k])])), paid };
}
