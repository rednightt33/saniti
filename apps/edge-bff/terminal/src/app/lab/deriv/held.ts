/* EXEC-ASSET-DERIVATIVES UD994 (the user 2026-12-28: "kenapa 3 days dan tidak ada opsi untuk atur rolling days-nya?"): what is left of the longs and shorts opened in any number
   of days, and what of it is at a loss, from rows of any length. The rule of data/derivativeRows.ts `trapped`: a lot stands at its row's close; every closing of a side takes the
   same part off all of that side still open; nothing is said until the days are known, nor while more than UNKNOWN_MOST of what open interest moved in them is of an unknown side.
   From 5-minute rows it is the published 3-day figure; from hourly ones 2.5 % off in the median at 3 days and 1.4 % at 7 (LIT and PEPE, December 2026: the lots of an hour stand at one
   price). A lot at the mean of its row's prices, or spread over them, was no nearer. */
import { DAY, UNKNOWN_MOST } from '../../../data/derivativeRows';

type N = number | null;
/** one row: its start and its end in seconds, its close, open interest at its end, longs and shorts opened, longs and shorts closed (coins) */
export interface HeldRow { t: number; end: number; c: N; oi: N; xl: N; xs: N; yl: N; ys: N }
/** at a row's end: longs and shorts at a loss (USDT at the price they came in), and the mean price all of them came in at */
export interface Held { tl: number; ts: number; el: N; es: N }

/** sums over the prices, so that a year of hours is read as fast as a day: add at a price, ask for all below one */
class Sums {
  private v: Float64Array; private n: Int32Array;
  constructor(size: number) { this.v = new Float64Array(size + 1); this.n = new Int32Array(size + 1) }
  add(at: number, x: number, count: number) { for (let i = at + 1; i < this.v.length; i += i & -i) { this.v[i] += x; this.n[i] += count } }
  /** of the ranks under `at` */
  under(at: number): [number, number] { let x = 0, n = 0; for (let i = at; i > 0; i -= i & -i) { x += this.v[i]; n += this.n[i] } return [x, n] }
}
interface Lot { end: number; rank: number; coins: number; value: number }

/** -> beside each row what is held at its end, null where it is not known */
export function heldOver(rows: readonly HeldRow[], days: number): (Held | null)[] {
  const span = Math.max(1, Math.floor(days) || 1) * DAY, prices = [...new Set(rows.map(r => r.c).filter((c): c is number => c !== null))].sort((a, b) => a - b), rank = new Map(prices.map((p, i) => [p, i]));
  const sides = [0, 1].map(() => ({ lots:[] as Lot[], head:0, kept:0, coins:0, sums:new Sums(prices.length) })), moves: [number, number, number][] = [];
  let first: number | null = null, was: number | null = null, head = 0, all = 0, blind = 0;
  const move = (end: number, a: number, u: number) => { if (a > 0) { moves.push([end, a, u]); all += a; blind += u } };
  return rows.map(r => {
    const known = r.xl !== null && r.xs !== null && r.yl !== null && r.ys !== null && r.oi !== null && r.c !== null, net = known ? r.xl! + r.xs! - r.yl! - r.ys! : 0, began = known ? r.oi! - net : 0;
    if (known) {
      /* what moved between the row before and this one's beginning nobody saw */
      if (was !== null) { const hole = Math.abs(began - was); if (hole > 1e-6 * Math.abs(was)) move(r.end, hole, hole) }
      move(r.end, r.xl! + r.xs! + r.yl! + r.ys!, 0);
      [[r.xl!, r.yl!], [r.xs!, r.ys!]].forEach(([opened, closed], k) => {
        const s = sides[k]; if (closed > 0 && began > 0) s.kept += Math.log1p(-Math.min(closed / began, .999));
        /* a lot is kept as large as it was when nothing had closed yet; far from there the numbers are made anew */
        if (s.kept < -300) { const f = Math.exp(s.kept); s.sums = new Sums(prices.length); s.coins = 0; for (let i = s.head; i < s.lots.length; i++) { const x = s.lots[i]; x.coins *= f; x.value *= f; s.coins += x.coins; s.sums.add(x.rank, x.value, 1) } s.kept = 0 }
        if (opened > 0) { const coins = opened * Math.exp(-s.kept), x = { end:r.end, rank:rank.get(r.c!)!, coins, value:coins * r.c! }; s.lots.push(x); s.coins += coins; s.sums.add(x.rank, x.value, 1) }
      });
    } else if (r.oi !== null && was !== null) { const a = Math.abs(r.oi - was); move(r.end, a, a) }
    if (r.oi !== null) { was = r.oi; first ??= r.t }
    while (head < moves.length && moves[head][0] <= r.end - span) { all -= moves[head][1]; blind -= moves[head++][2] }
    for (const s of sides) while (s.head < s.lots.length && s.lots[s.head].end <= r.end - span) { const x = s.lots[s.head++]; s.coins -= x.coins; s.sums.add(x.rank, -x.value, -1) }
    if (r.c === null || r.oi === null || first === null || r.end - first < span || blind > UNKNOWN_MOST * all + 1e-9 * Math.abs(was ?? 0)) return null;
    const at = rank.get(r.c)!, [L, S] = sides, of = (s: typeof L, above: boolean): [number, N] => {
      const f = Math.exp(s.kept), [low, few] = s.sums.under(at), [upTo, some] = s.sums.under(at + 1), [value, count] = s.sums.under(prices.length);
      const n = above ? count - some : few, loss = above ? value - upTo : low; return [n ? Math.max(0, loss) * f : 0, count ? value / s.coins : null] };
    const [tl, el] = of(L, true), [ts, es] = of(S, false); return { tl, ts, el, es };
  });
}
/** what is held at the end of each candle: the last row that ends in it, where one does. `starts`: the candles, `ends` where each one ends */
export function heldOn(rows: readonly HeldRow[], days: number, starts: readonly number[], ends: readonly number[]): Record<keyof Held, N[]> {
  const got = heldOver(rows, days), out: Record<keyof Held, N[]> = { tl:[], ts:[], el:[], es:[] }; let k = 0;
  starts.forEach((t, i) => { while (k < rows.length && rows[k].end <= ends[i]) k++; const h = k && rows[k - 1].t >= t ? got[k - 1] : null; for (const c of ['tl', 'ts', 'el', 'es'] as const) out[c].push(h ? h[c] : null) });
  return out;
}
