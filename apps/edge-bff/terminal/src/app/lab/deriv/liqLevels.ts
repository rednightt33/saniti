/* Liquidation Levels (DV22, EXEC UD1178; the user 2027-01-02: "liquidatin price tidak ada ya?", "Perkiraan zona ke depan", "Bangun ketiganya"): where the exchange would close who came in, had he this leverage. Pure
   functions; the drawing is liqLevelsPaint.ts, the settings liqLevelsDef.ts; what was measured before it is in verification/asset_door/liquidation_mockup/README.md.

   Every rise of open interest in a row is one long and one short at the row's middle price (who was aggressive, as Loaders splits it, fitted what was really liquidated no better); every fall takes the same part off all that
   is still open. A level is known from the candle after its row, ends at the candle that reaches it, or when its position is older than asked. No exchange tells anybody's leverage: a size is a comparison, never an amount. */
export const MARGIN = .005, LEVERAGES = [10, 25, 50, 100] as const;
export type Side = 0 | 1;                                     // 0: longs, closed below where they came in; 1: shorts, above
/** a row of the contract, [t, end): its last price, open interest at its end, longs and shorts opened, longs and shorts closed (coins) */
export interface LiqRow { t: number; end: number; c: number | null; oi: number | null; xl: number | null; xs: number | null; yl: number | null; ys: number | null }
/** a candle of the chart, [t, end) */
export interface LiqBar { t: number; end: number; h: number; l: number }
/** `t`: when its position came in; it stands on the candles [a, b), b: one past the last while it still does; `q` x `left[i]`: what is left of it at the end of candle i, in parts of the open interest when it came in */
export interface Level { side: Side; lev: number; price: number; t: number; a: number; b: number; q: number }
export interface Levels { list: Level[]; /** of everything that was open, what is left at the end of each candle (a factor: only its ratio from one candle to another says something) */ left: Float64Array; n: number }
export const levelPrice = (side: Side, entry: number, lev: number) => side ? entry * (1 + 1 / lev) / (1 + MARGIN) : entry * (1 - 1 / lev) / (1 - MARGIN);

/** the first index from `a` on whose value is at or under (`low`), or at or over, a price: a tree of the extremes, so that a chart of 5 minutes over 30 days asks it a hundred thousand times in a few milliseconds */
function reach(v: ArrayLike<number>, low: boolean) {
  const n = v.length; let size = 1; while (size < n) size *= 2; const none = low ? Infinity : -Infinity, T = new Float64Array(2 * size).fill(none), best = low ? Math.min : Math.max; for (let i = 0; i < n; i++) T[size + i] = Number.isFinite(v[i]) ? v[i] : none; for (let i = size - 1; i; i--) T[i] = best(T[2 * i], T[2 * i + 1]);
  return (a: number, price: number): number => { if (a >= n) return n; let i = a + size; const hit = (k: number) => low ? T[k] <= price : T[k] >= price;
    for (;;) { if (hit(i)) { while (i < size) i = hit(2 * i) ? 2 * i : 2 * i + 1; return Math.min(n, i - size) } while (i & 1) { if (i === 1) return n; i >>= 1 } if (i === 0) return n; i++ } };
}
/** the first index whose value is `t` or later */
const from = (v: ArrayLike<number>, t: number) => { let a = 0, b = v.length; while (a < b) { const m = (a + b) >> 1; if (v[m] >= t) b = m; else a = m + 1 } return a };

/** `rows` and `bars` oldest first; the rows may be finer than the candles and begin before them */
export function levelsOf(rows: readonly LiqRow[], bars: readonly LiqBar[], levs: readonly number[], days: number): Levels {
  const n = bars.length, m = rows.length, kept = new Float64Array(m + 1), price = new Float64Array(m), came = new Float64Array(m), closes = new Float64Array(m); let last: number | null = null;
  rows.forEach((r, i) => { const now = r.c ?? last, up = (r.xl ?? 0) + (r.xs ?? 0), down = (r.yl ?? 0) + (r.ys ?? 0), began = (r.oi ?? 0) - up + down;
    kept[i + 1] = kept[i] + (down > 0 && began > 0 ? Math.log1p(-Math.min(down / began, .999)) : 0); closes[i] = now ?? NaN;
    if (now !== null && up > 0 && r.oi) { price[i] = ((last ?? now) + now) / 2; came[i] = up / r.oi } last = now });
  const ends = Float64Array.from(rows, r => r.end), starts = Float64Array.from(bars, b => b.t), left = Float64Array.from(bars, b => Math.exp(kept[from(ends, b.end + 1e-6)]));
  const below = reach(Float64Array.from(bars, b => b.l), true), above = reach(Float64Array.from(bars, b => b.h), false), under = reach(closes, true), over = reach(closes, false), list: Level[] = [], newest = n ? bars[n - 1].end : 0;
  for (let i = 0; i < m; i++) { if (!came[i]) continue; const a = from(starts, rows[i].end), old = rows[i].t + days * 86400, past = old < newest ? from(starts, old) : n; if (past <= a && a < n) continue;
    /* the rows left of the candle it came in on: a day's candle does not say in which order its prices came, its hours do */
    const next = a < n ? from(ends, starts[a] + 1e-6) : m, q = came[i] * Math.exp(-kept[i + 1]);
    for (const lev of levs) for (const side of [0, 1] as const) { const p = levelPrice(side, price[i], lev); if ((side ? over : under)(i + 1, p) < next) continue;
      const b = Math.min(past, (side ? above : below)(a, p)); if (b > a || a === n) list.push({ side, lev, price:p, t:rows[i].t, a, b, q }) } }
  return { list, left, n };
}
/** what still stands after the newest candle, with what is left of it */
export const standing = ({ list, left, n }: Levels) => { const k = n ? left[n - 1] : 0; return list.filter(x => x.b === n).map(x => ({ ...x, w:x.q * k })) };

export interface Zone { side: Side; lo: number; hi: number; w: number; /** the candle its first position is known from */ a: number; /** the leverage most of it has */ lev: number; /** when its first and its last position came in */ t: [number, number] }
export const REACH = .12, GRAIN = .0015;                      // how far from the price a zone is looked for; a zone's finest step: parts of the price
/** the `most` largest zones of a side: round the fullest step of price, as far as it holds half of it, never over another */
export function zonesOf(all: readonly (Level & { w: number })[], side: Side, price: number, most: number): Zone[] {
  const step = price * GRAIN, at = (x: Level) => Math.floor(x.price / step), live = all.filter(x => x.side === side && x.w > 0 && Math.abs(x.price / price - 1) < REACH && (side ? x.price > price : x.price < price)), bins = new Map<number, number>(); for (const x of live) bins.set(at(x), (bins.get(at(x)) ?? 0) + x.w);
  const of = (k: number) => bins.get(k) ?? 0, soft = (k: number) => of(k) * .5 + (of(k - 1) + of(k + 1)) * .25, used = new Set<number>(), out: Zone[] = [];
  for (const k of [...bins.keys()].sort((a, b) => soft(b) - soft(a) || a - b)) { if (out.length >= most) break; if ([-3, -2, -1, 0, 1, 2, 3].some(d => used.has(k + d))) continue;
    const top = soft(k); let a = k, b = k; while (k - a < 4 && !used.has(a - 2) && soft(a - 1) >= top * .5) a--; while (b - k < 4 && !used.has(b + 2) && soft(b + 1) >= top * .5) b++; for (let i = a; i <= b; i++) used.add(i);
    const mine = live.filter(x => at(x) >= a && at(x) <= b), by = new Map<number, number>(); let w = 0, first = Infinity, t0 = Infinity, t1 = -Infinity; for (const x of mine) { w += x.w; first = Math.min(first, x.a); t0 = Math.min(t0, x.t); t1 = Math.max(t1, x.t); by.set(x.lev, (by.get(x.lev) ?? 0) + x.w) }
    out.push({ side, lo:a * step, hi:(b + 1) * step, w, a:first, lev:[...by].sort((p, q) => q[1] - p[1])[0][0], t:[t0, t1] }) }
  return out;
}
/** what stood in every step of price on each candle, longs and shorts. A level adds itself where it begins and takes itself off where it ends; a step is worked out when it is asked for, so that a chart of eight thousand
    candles holds the steps in sight alone. `full`: what is drawn in full, so that the few largest do not make the rest pale: read on `LOOKS` of the newest `RECENT` candles, for the whole of it held a zoom up by a quarter of a second */
const RECENT = 400, LOOKS = 16;
/** the levels of each side by price, sorted once for all steps they are drawn in; `first`: the candle the first of them stands on */
const SORTED = new WeakMap<Levels, { first: number; by: { x: Level[]; p: Float64Array }[] }>();
function sorted(L: Levels) { let got = SORTED.get(L); if (!got) { const on = L.list.filter(x => x.a < L.n); got = { first:on.reduce((a, x) => Math.min(a, x.a), L.n), by:([0, 1] as const).map(s => { const x = on.filter(y => y.side === s).sort((a, b) => a.price - b.price); return { x, p:Float64Array.from(x, y => y.price) } }) }; SORTED.set(L, got) } return got }
export class Heat {
  readonly full: number;
  readonly step: number;
  /** the candle the first level stands on */
  readonly first: number;
  /** how many candles it was made of */
  readonly n: number;
  private readonly L: Levels;
  private readonly by: { x: Level[]; p: Float64Array }[];
  private readonly rows = new Map<string, Float32Array>();
  private readonly sums: Float64Array;
  constructor(L: Levels, step: number) {
    this.L = L; this.step = step; const { left, n } = L, { first, by } = sorted(L); this.sums = new Float64Array(n + 1); this.first = first; this.n = n; this.by = by;
    const looks = [...new Set(Array.from({ length:LOOKS }, (_, i) => Math.max(0, n - 1 - Math.round(i * RECENT / LOOKS))))], m = looks.length, early = looks[m - 1] ?? 0, sum = new Float64Array(m), all: number[] = [];
    for (const { x, p } of by) { let k = NaN; const put = () => { for (let i = 0; i < m; i++) { if (sum[i] > 0) all.push(sum[i]); sum[i] = 0 } };
      for (let j = 0; j < x.length; j++) { const y = x[j]; if (y.b <= early) continue; const at = Math.floor(p[j] / step); if (at !== k) { put(); k = at } for (let i = 0; i < m; i++) if (y.a <= looks[i] && looks[i] < y.b) sum[i] += y.q * left[looks[i]] } put() }
    const sizes = Float64Array.from(all).sort(); this.full = sizes[Math.floor(sizes.length * .985)] || 1;
  }
  /** writes what stood at a step into `out` and says on which candles, [from, to): nothing before, nothing after, and what `out` holds there is not this step's. Null: no level has this price */
  read(side: Side, k: number, out: Float32Array): [number, number] | null {
    const { x, p } = this.by[side], of = (k: number) => { let a = 0, b = p.length; while (a < b) { const m = (a + b) >> 1; if (Math.floor(p[m] / this.step) >= k) b = m; else a = m + 1 } return a }, from = of(k), to = of(k + 1); if (from === to) return null;
    const { left, n } = this.L, r = this.sums; let lo = n, hi = 0; for (let i = from; i < to; i++) { const l = x[i]; r[l.a] += l.q; r[l.b] -= l.q; if (l.a < lo) lo = l.a; if (l.b > hi) hi = l.b }
    /* what is left of the sums once all has gone is the last digit of what stood there, not a level */
    let s = 0, most = 0; for (let i = lo; i < hi; i++) { s += r[i]; r[i] = 0; if (s > most) most = s; out[i] = s > most * 1e-12 ? s * left[i] : 0 } r[hi] = 0; return [lo, hi];
  }
  at(side: Side, k: number): Float32Array | null { const id = `${side}|${k}`, had = this.rows.get(id); if (had) return had; const r = new Float32Array(this.n); if (!this.read(side, k, r)) return null; this.rows.set(id, r); return r }
}
