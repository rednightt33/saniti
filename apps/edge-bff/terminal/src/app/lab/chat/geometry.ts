/* What the chat draws on the candles in front (EXEC UD1034): a level with where it comes from, a zone where several peaks and bottoms lie close to it, and a trend line. The prices of the levels are the
   answer's own (EDGE's Support / Resistance indicator, read by the service); the turns that make a zone or a trend line are read here, from the candles in front. Pure: arrays in, shapes out. */

export interface Bars { keys: readonly string[]; H: readonly number[]; L: readonly number[]; C: readonly number[] }
/** a peak or a bottom */
export interface Swing { i: number; v: number; high: boolean }
/** candles looked back over for the swings of a zone and of a trend; how near to a level a swing is, in average ranges; candles at least between the two ends of a trend line */
export const ZONE_BACK = 250, TREND_BACK = 125, NEAR = .5, APART = 5, /** a band thinner than this part of the price is a line to the eye */ THIN = .006;
/** a turn: a high (or a low) that no candle of so many before it and after it reaches */
export const BEFORE = 5, AFTER = 3;

/** every turn of the candles, the oldest first. Of equal ones side by side the first */
export function turns(b: Bars): Swing[] {
  const n = b.C.length, out: Swing[] = [];
  for (let i = BEFORE; i < n - AFTER; i++) for (const high of [true, false]) { const of = high ? b.H : b.L, v = of[i], past = (x: number) => high ? x > v : x < v; let ok = true;
    for (let k = i - BEFORE; ok && k <= i + AFTER; k++) if (k !== i && (past(of[k]) || k < i && of[k] === v)) ok = false; if (ok) out.push({ i, v, high }) }
  return out;
}
/** the average range of a candle over the last 14 */
export function range(b: Bars): number { const n = b.C.length, k = Math.min(14, n - 1); if (k < 1) return 0; let s = 0; for (let i = n - k; i < n; i++) s += Math.max(b.H[i], b.C[i - 1]) - Math.min(b.L[i], b.C[i - 1]); return s / k }

export interface Level { v: number; /** the newest candle that reached it, and whether as its high */ at: number; high: boolean; /** a zone: from the lowest to the highest of the swings near it, since the first of them */ lo?: number; hi?: number; from?: number; touches: number }
/** A price as a level: the candle it is of, and the band of the swings that lie close to it. `high`: a peak (a resistance) is looked for first */
export function level(b: Bars, v: number, high: boolean, xs = turns(b)): Level {
  const n = b.C.length, on = (of: readonly number[]) => { for (let i = n - 1; i >= 0; i--) if (Math.abs(of[i] - v) <= 5e-4 * v) return i; return -1 }, mine = on(high ? b.H : b.L), other = mine < 0 ? on(high ? b.L : b.H) : -1, at = Math.max(mine, other), far = NEAR * range(b);
  const near = xs.filter(s => s.i >= n - ZONE_BACK && Math.abs(s.v - v) <= far), ps = [...near.map(s => s.v), v], lo = Math.min(...ps), hi = Math.max(...ps), from = Math.min(...near.map(s => s.i), at < 0 ? n - 1 : at);
  return { v, at, high: mine >= 0 ? high : !high, touches: near.length, ...(near.length > 1 && hi - lo > THIN * v ? { lo, hi, from } : {}) };
}

export interface Trend { up: boolean; a: Swing; b: Swing; /** where it stands on the newest candle */ now: number }
/** The trend line in force: over two falling peaks while the price is under its average of 50 candles, under two rising bottoms while it is over it, and no close on the other side of it since the first of the two. Of those the nearest to the
    price; of several as near (within an average range) the longest. null: there is none */
export function trend(b: Bars, xs = turns(b)): Trend | null {
  const n = b.C.length; if (n < 20) return null; const last = b.C[n - 1], k = Math.min(50, n), mean = b.C.slice(n - k).reduce((s, x) => s + x, 0) / k, up = last >= mean, ps = xs.filter(s => s.high !== up && s.i >= n - TREND_BACK), all: (Trend & { far: number })[] = [];
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    const p = ps[i], q = ps[j]; if (q.i - p.i < APART || (up ? q.v <= p.v : q.v >= p.v)) continue; const m = (q.v - p.v) / (q.i - p.i), at = (x: number) => p.v + m * (x - p.i); let ok = at(n - 1) > 0; for (let x = p.i; ok && x < n; x++) if (up ? b.C[x] < at(x) * (1 - 1e-9) : b.C[x] > at(x) * (1 + 1e-9)) ok = false;
    if (ok) all.push({ up, a: p, b: q, now: at(n - 1), far: Math.abs(at(n - 1) - last) }) }
  if (!all.length) return null; const least = Math.min(...all.map(x => x.far)), { far: _, ...best } = all.filter(x => x.far <= least + range(b)).sort((x, y) => (y.b.i - y.a.i) - (x.b.i - x.a.i) || x.far - y.far)[0]; return best;
}
