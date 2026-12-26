/* EXEC-TERMINAL-LOOK 2 (user 2026-11-06: "hilangkan .00 decimal harusnya 1,320"; "1A": the decimals follow the
   instrument's own data, not a list): the price axis writes a price with thousands separators and as many decimals as the
   instrument's prices carry. IDX shares trade in whole Rupiah (0 decimals: 1,320), an index carries two (7,123.45), a bond
   keeps its three. Derived from the prices, so a new data source is covered without a code change. */
import { numberFormat } from './intlCache';

/* ERRORS M1130 (EXEC-CRYPTO-PAGES T0, the user 2026-12-24): a price below 1 takes the decimals it needs. `max` is the most
   decimals of a price of 1 and more (the user's two for a share or an index; a back-adjusted price carries noise beyond
   it); the same `max` on a coin at 0.00000412 wrote 0.00, and a price below 0.000001 counted as "written exactly" with
   no decimals at all, since the rounding test read it as 0. Below 1 the most is what writes SMALL_DIGITS significant
   digits (0.00000412: up to 11 decimals, 8 used), and a price that is not 0 is never written exactly by 0. */
export const SMALL_DIGITS = 6;
/** the most decimals of a price of 1 and more read off the prices of an instrument whose source gives no decimals (UD714): an
    exchange's price step is at most this fine there (USDCUSDT 1.00099: 5) */
export const FEED_DECIMALS = 8;
const most = (a: number, max: number) => a >= 1 || a === 0 ? max : Math.max(max, SMALL_DIGITS - 1 - Math.floor(Math.log10(a)));
/** the fewest decimals that write every price exactly: 0..max for a price of 1 and more (a price with more keeps `max`),
    as many as SMALL_DIGITS significant digits take for a price below 1 */
export function priceDecimals(values: Iterable<number>, max = 4): number {
  let need = 0;
  for (const v of values) {
    if (!Number.isFinite(v)) continue;
    const a = Math.abs(v), cap = most(a, max);
    let d = need;
    while (d < cap) {
      const x = a * 10 ** d, whole = Math.round(x);
      if ((whole !== 0 || a === 0) && Math.abs(x - whole) <= 1e-6 * Math.max(1, x)) break;
      d++;
    }
    need = d;
  }
  return need;
}

/** a price with thousands separators and exactly `decimals` decimals: 1,320 · 7,123.45 · 4.108 */
export function priceText(v: number, decimals: number): string {
  if (!Number.isFinite(v)) return '';
  return numberFormat('en-US', { minimumFractionDigits:decimals, maximumFractionDigits:decimals }).format(v);
}

/** EXEC-CRYPTO-PAGES T2: the longest price a price axis of these bars writes at `decimals` (its highest high or its lowest
    low), so the axis can be given the room its instrument needs */
export function widestPriceText(bars: { high?: number; low?: number; close?: number }[], decimals: number): string {
  let hi = -Infinity, lo = Infinity;
  for (const b of bars) { const h = b.high ?? b.close, l = b.low ?? b.close; if (Number.isFinite(h) && h! > hi) hi = h!; if (Number.isFinite(l) && l! < lo) lo = l! }
  const a = priceText(hi, decimals), b = priceText(lo, decimals);
  return a.length >= b.length ? a : b;
}

/** a price text with every digit as wide as the font's widest one: the axis writes other prices of the same length, and a 1 is
    narrower than a 0 (BTCUSDT at 5M: the highest price had two of them, so 50,400.00 began on the toolbar's edge; ERRORS M1165) */
export function roomiest(text: string, width: (digit: string) => number): string {
  const widest = [...'0123456789'].reduce((a, d) => width(d) > width(a) ? d : a, '0');
  return text.replace(/\d/g, widest);
}

/** the decimals of a bar list (open, high, low, close) */
export function barDecimals(bars: { open?: number; high?: number; low?: number; close?: number }[], max = 4): number {
  function* all() { for (const b of bars) { if (b.open != null) yield b.open; if (b.high != null) yield b.high; if (b.low != null) yield b.low; if (b.close != null) yield b.close } }
  return priceDecimals(all(), max);
}

/* ERRORS M682 (UD236, the user 2026-12-14: "2A", "M682 benarkan juga"): the decimals follow the instrument's recent
   prices, not its whole loaded history. 230 shares carry adjusted prices with four or five decimals before 2021-09 (BBRI
   2021-01-04 open 4048.7317); one of them lifted the whole chart to "2,800.00". The recent window is the last RECENT_DAYS
   of the series (the newest bar's time minus a year), and never fewer than the last RECENT_LEAST bars, whatever the
   timeframe (a weekly or monthly chart built from the same adjusted days is covered too). An older price shows rounded
   to those decimals. */
export const RECENT_DAYS = 365;
export const RECENT_LEAST = 20;
type Timed = { time?: unknown; open?: number; high?: number; low?: number; close?: number };
/** a bar's time in seconds: Unix seconds, a 'YYYY-MM-DD' day, or a business-day object; NaN when it has none */
function secondsOf(t: unknown): number {
  if (typeof t === 'number') return t;
  if (typeof t === 'string') return Date.parse(t.slice(0, 10) + 'T00:00:00Z') / 1000;
  if (t && typeof t === 'object' && 'year' in (t as any)) { const d = t as { year: number; month: number; day: number }; return Date.UTC(d.year, d.month - 1, d.day) / 1000 }
  return NaN;
}
/** the decimals of the bars of the last `days` (at least the last `least` bars): the instrument's recent prices */
export function recentDecimals(bars: Timed[], max = 4, days = RECENT_DAYS, least = RECENT_LEAST): number {
  const n = bars.length;
  if (!n) return 0;
  const end = secondsOf(bars[n - 1].time);
  let from = Math.max(0, n - least);
  if (Number.isFinite(end)) { const edge = end - days * 86400; let i = n; while (i > 0 && secondsOf(bars[i - 1].time) >= edge) i--; from = Math.min(from, i) }
  return barDecimals(bars.slice(from), max);
}

/** UD246 / UD249 1A (the user 2026-12-14): a candle's change against the candle before it, as the legend line writes it:
    the price change in the instrument's decimals and the percent with two, signed ("+15 (+0.53%)", U+2212 for a fall,
    no sign for none), with its tone; null without both closes */
export function changeText(prev: number | null | undefined, close: number | null | undefined, decimals: number): { text: string; tone: 'up' | 'down' | 'flat' } | null {
  if (typeof prev !== 'number' || typeof close !== 'number' || !Number.isFinite(prev) || !Number.isFinite(close) || prev === 0) return null;
  const d = +(close - prev).toFixed(decimals), tone = d > 0 ? 'up' : d < 0 ? 'down' : 'flat', sign = d > 0 ? '+' : d < 0 ? '\u2212' : '';
  const pct = Math.abs(d / prev * 100).toFixed(2);
  return { text:`${sign}${priceText(Math.abs(d), decimals)} (${sign}${pct}%)`, tone };
}
