/* EXEC-REFINE-23DEC D27 (UD609 A, the user 2026-12-24: "A adalah kondisi sebelum saya meng-close tab, dan ketika saya buka, maka
   tampilan langsung seperti zoom in pada screenshot B"; "1-3 = A"; ERRORS M1094): the view a chart was left with, per layout,
   chart, ticker and timeframe. This file is the rule alone: what is written for a view and what a written view gives back on
   today's candles; app/keptView.ts reads and writes it on the page.

   - The dates are kept as the number of candles shown and where the right edge stands: its distance from the newest candle
     while that one is in view (the view then follows new candles), the date under it otherwise. Never a pixel: the same dates
     fill a wider or a narrower chart.
   - The price axis is kept only when it was set by hand. It comes back only while a candle in view still stands in it (a split
     or a long absence can leave it empty: then the auto-fit).
   - The default view is not kept: no entry means the default. */
export interface Span { from: number; to: number }
/** n: candles shown; e: the right edge's distance from the last candle's place, or from the candle of day `d`; p: the price
    axis set by hand; m: the unit that axis was in */
export interface Kept { n: number; e: number; d?: string; p?: [number, number]; m?: string }

/** how many views an account keeps (the ones looked at last): about 12 kB, one stored setting */
export const VIEWS = 200;
const round = (v: number) => Math.round(v * 100) / 100;
/** a price to seven figures: a rupiah price, a yield and a return alike */
const price = (v: number) => +v.toPrecision(7);

export const viewKey = (layout: string | null, chart: number, ticker: string, tf: string) =>
  `${layout ? layout.replace(/^lay_/, '').slice(0, 12) : ''}|${chart}|${ticker.toUpperCase()}|${tf.toLowerCase()}`;

/** the view `r` of a chart on `dates` as it is kept */
export function keptOf(r: Span, dates: readonly string[], axis: Span | null, unit: string): Kept {
  const N = dates.length, n = round(r.to - r.from), out: Kept = r.to >= N - 1 ? { n, e:round(r.to - N) }
    : (() => { const i = Math.max(0, Math.min(N - 1, Math.floor(r.to))); return { n, e:round(r.to - i), d:dates[i] } })();
  if (axis) { out.p = [price(axis.from), price(axis.to)]; out.m = unit }
  return out;
}
/** the dates a kept view shows on `dates`; null when it cannot be shown (a damaged entry, a day before the first candle) */
export function spanOf(k: Kept | null | undefined, dates: readonly string[]): Span | null {
  const N = dates.length;
  if (!k || !N || !Number.isFinite(k.n) || !Number.isFinite(k.e) || k.n < 2) return null;
  let at = N;
  if (k.d !== undefined) { if (typeof k.d !== 'string' || k.d < dates[0]) return null;
    let lo = 0, hi = N - 1; at = 0; while (lo <= hi) { const m = (lo + hi) >> 1; if (dates[m] <= k.d) { at = m; lo = m + 1 } else hi = m - 1 } }
  const to = at + k.e, from = to - k.n;
  return from < N - 1 && to > 0 ? { from, to } : null;
}
/** the price axis a kept view shows: only in the unit it was set in, and only while a candle in view stands in it */
export function axisOf(k: Kept | null | undefined, view: Span, bars: readonly { low: number; high: number }[], unit: string): Span | null {
  const p = k?.p;
  if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1]) || !(p[1] > p[0]) || (k!.m ?? '') !== unit) return null;
  for (let i = Math.max(0, Math.ceil(view.from)); i <= Math.min(bars.length - 1, Math.floor(view.to)); i++)
    if (bars[i].high >= p[0] && bars[i].low <= p[1]) return { from:p[0], to:p[1] };
  return null;
}

/** every kept view of the stored text, the one looked at last at the end */
export function readViews(text: string | null): Record<string, Kept> {
  try { const o = JSON.parse(text || 'null'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {} } catch { return {} }
}
/** the stored text with the view `key` kept (null: the default view, no entry), `VIEWS` at most */
export function withView(text: string | null, key: string, k: Kept | null): string {
  const all = readViews(text); delete all[key]; if (k) all[key] = k;
  const keys = Object.keys(all);
  for (const old of keys.slice(0, Math.max(0, keys.length - VIEWS))) delete all[old];
  return JSON.stringify(all);
}
