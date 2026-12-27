/* EXEC-CHART-PATTERNS CP241 (the user 2026-12-26: "ketika kita klik satu ticker dan kita klik ticker yang lain ... take some time to
   load data ... saya mau prosesnya instan kalau bisa"; "ok" to the candles kept since the scan): the candles a chart's first view needs,
   small enough to travel with a scan. The pattern-worker packs them while it holds a stock's bars (packCandles), edge-bff keeps and
   answers them as they are, the Pattern Scan page opens them (openCandles). One module for both ends, so the form has one definition.

   The form, one stock on one timeframe: t0 the first bar's key ('YYYY-MM-DD', or 'YYYY-MM-DD HH:MM' for an intraday bar) and d the gap to
   each next bar in days or minutes; k the decimals of the prices (at most 4, as the scan's rows round theirs), which are then whole
   numbers; c the closes, the first as it is and each next as its change; o, h and l against the bar's own close. No volume: the chart
   draws none, and it is half of the bytes. */
export interface CandlePack { t0: string; d: number[]; k: number; c: number[]; o: number[]; h: number[]; l: number[] }
export interface CandleRows { t: string[]; o: number[]; h: number[]; l: number[]; c: number[] }

/* D5 (EXEC-REFINE-23DEC, the user 2026-12-23): the first view shows three times the pattern's length before it, at least 60 candles */
export const HIST_LENGTHS = 3, HIST_MIN = 60;
/** the candles of history the first view shows before a pattern of `len` bars */
export const historyBars = (len: number) => Math.max(HIST_MIN, HIST_LENGTHS * len);
/** candles past the first view's, and the most a pack holds (a very long pattern then opens on the pack and takes the rest after) */
export const PACK_PAD = 10, PACK_MOST = 1500;
/** the first bar a pack needs so that each pattern ([its first bar, its last]) has its first view */
export const packFrom = (patterns: readonly (readonly [number, number])[], n: number): number =>
  Math.max(0, n - PACK_MOST, Math.min(n, ...patterns.map(([a, b]) => a - historyBars(Math.max(0, b - a)) - PACK_PAD)));

const daily = (key: string) => key.length === 10;
const stamp = (key: string): number => {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?$/.exec(key); if (!m) throw new Error(`candle pack: not a bar key: ${key}`);
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0)) / (m[4] === undefined ? 864e5 : 6e4);
};
const keyOf = (x: number, day: boolean): string => { const s = new Date(x * (day ? 864e5 : 6e4)).toISOString(); return day ? s.slice(0, 10) : `${s.slice(0, 10)} ${s.slice(11, 16)}` };
const DECIMALS = 4, whole = (x: number, f: number) => Math.abs(x * f - Math.round(x * f)) < 1e-6;

/** the bars from `from` on; null when one of them has no price (the chart then takes its own road) or none is left */
export function packCandles(t: readonly string[], o: ArrayLike<number | null>, h: ArrayLike<number | null>, l: ArrayLike<number | null>, c: ArrayLike<number | null>, from = 0): CandlePack | null {
  const n = t.length; if (from >= n) return null;
  const P = [o, h, l, c].map(x => { const y: number[] = []; for (let i = from; i < n; i++) { const p = x[i]; if (typeof p !== 'number' || !Number.isFinite(p)) return null; y.push(p) } return y });
  if (P.some(x => !x)) return null;
  const [O, H, L, C] = P as number[][]; let k = 0; while (k < DECIMALS && ![O, H, L, C].every(x => x.every(p => whole(p, 10 ** k)))) k++;
  const f = 10 ** k, I = (x: number[]) => x.map(p => Math.round(p * f)), ci = I(C), T = t.slice(from).map(stamp);
  return { t0: t[from].replace('T', ' '), d: T.slice(1).map((x, i) => x - T[i]), k, c: ci.map((p, i) => (i ? p - ci[i - 1] : p)), o: I(O).map((p, i) => p - ci[i]), h: I(H).map((p, i) => p - ci[i]), l: I(L).map((p, i) => p - ci[i]) };
}
/** the candles of a pack; an error when its lists do not agree (an answer of another form is no chart) */
export function openCandles(p: CandlePack): CandleRows {
  const n = p.c.length; if (!n || p.d.length !== n - 1 || [p.o, p.h, p.l].some(x => x.length !== n)) throw new Error('candle pack: its lists do not agree');
  const f = 10 ** p.k, day = daily(p.t0), t: string[] = [], c: number[] = []; let x = stamp(p.t0), close = 0;
  for (let i = 0; i < n; i++) { if (i) x += p.d[i - 1]; close += p.c[i]; t.push(keyOf(x, day)); c.push(close) }
  const at = (q: number[]) => q.map((y, i) => (c[i] + y) / f);
  return { t, o: at(p.o), h: at(p.h), l: at(p.l), c: c.map(y => y / f) };
}
