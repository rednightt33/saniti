/* The candles the engine reads: closed 5-minute candles (columns, times in UTC seconds, oldest first) and the higher
   timeframes summed from them. A candle that never traded is missing, not filled, so every step goes by time, not by count. */
export const STEP = 300, HOUR = 3600;
export const TF_S: Readonly<Record<string, number>> = { '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '4h': 14400 };
export interface Bars { t: number[]; o: number[]; h: number[]; l: number[]; c: number[] }
export const empty = (): Bars => ({ t: [], o: [], h: [], l: [], c: [] });

/** a higher timeframe on UTC days, and for every 5m candle the newest higher candle closed at its close (-1: none yet).
    Its first candle is left out when the data starts inside it. */
export interface Higher extends Bars { s: number; closed: Int32Array; ends: Uint8Array }
export function higher(b: Bars, s: number): Higher {
  const q = { ...empty(), s, closed: new Int32Array(b.t.length).fill(-1), ends: new Uint8Array(b.t.length) }, n = b.t.length;
  const from = n && b.t[0] % s ? b.t[0] - b.t[0] % s + s : -Infinity;
  for (let i = 0; i < n; i++) {
    const t = b.t[i] - b.t[i] % s, k = q.t.length - 1;
    if (t < from) continue;
    if (k < 0 || q.t[k] !== t) { q.t.push(t); q.o.push(b.o[i]); q.h.push(b.h[i]); q.l.push(b.l[i]); q.c.push(b.c[i]) }
    else { q.h[k] = Math.max(q.h[k], b.h[i]); q.l[k] = Math.min(q.l[k], b.l[i]); q.c[k] = b.c[i] }
    const last = q.t.length - 1;
    q.closed[i] = t + s <= b.t[i] + STEP ? last : last - 1;
    // the candle that ends its higher candle: the last by the clock, or the last there is when the next one is of a later one
    q.ends[i] = t + s <= b.t[i] + STEP || (i + 1 < n && b.t[i + 1] >= t + s) ? 1 : 0;
  }
  return q;
}
