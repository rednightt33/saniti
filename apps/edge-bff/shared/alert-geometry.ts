/* EXEC-TERMINAL-ALERTS A5 (go user 2026-12-17: "Go 1A 2A"; apps/edge-bff/alerts/CONTRACT.md section 3): the value of a
   chart drawing on each bar of a series, for a drawing condition of an alert. One pure module: the alert worker fires
   with it and the Terminal's dialog shows "now 9,860" with it, so both read a line the same way.

   - A point's time is the drawing library's (terminal/src/app/drawings.ts): 'YYYY-MM-DD' (a daily point), a business day
     {year, month, day}, or a number, the chart's seconds of an intraday candle (its key's wall clock read as UTC,
     terminal/src/data/chartTime.ts). It is placed on the bar that holds it: the last bar whose key is at or before it.
   - A point after the last bar, or before the first, sits where the chart draws it (barIndexOf, ERRORS M1748). The line
     between two points then goes on per bar (decision 2A, the user 2026-12-17: a weekend or a holiday is not a bar).
   - Lines: trend-line, ray and extended-line are linear in the bar index through their two points and extend to the
     right per bar (decision 2A), to the left only when drawn so (style.extendLeft; an extended line by default);
     horizontal-line is its price on every bar, horizontal-ray from its bar on. A parallel channel: its first line and
     the line through its third point parallel to it (upper, lower), by the same rule. A rectangle and a price range:
     their top and bottom, between their two bars, or beyond where the drawing is extended (style.extendLeft/Right). A fib retracement: the price of a level
     (0 at the second point, 1 at the first, the library's own rule, reversed with style.reverse), from the later point
     on. A long or short position: its target and stop from its entry bar to the box's right edge (its second point's
     bar; UD348 C, the user 2026-12-18: "berhenti di ujung kanan, dan dialog menyebutkannya"), without a second point
     from its entry bar on (style.profitLevel, style.stopLevel; the library's defaults of 100 price steps when unset).
   A value outside where the drawing is defined is NaN: no condition reads it. */

export interface AlertPoint { time: unknown; price: number }
export interface AlertDrawing { id?: string; type?: string; kind?: string; points?: AlertPoint[]; style?: Record<string, unknown> }
/** per bar: one line (`value`), or the two edges of a zone (`upper`, `lower`); NaN where it is not defined */
export interface DrawingSeries { value?: Float64Array; upper?: Float64Array; lower?: Float64Array }

export const LINE_KINDS = ['trend-line', 'ray', 'extended-line', 'horizontal-line', 'horizontal-ray'] as const;
export const ZONE_KINDS = ['parallel-channel', 'rectangle', 'price-range'] as const;
export const LEVEL_KINDS = ['fib-retracement'] as const;
export const POSITION_KINDS = ['long-position', 'short-position'] as const;
const PRICE_STEP = 0.01;                         // the library's default pip (lightweight-charts-drawing No(): 100 steps)

const pad = (n: number) => String(n).padStart(2, '0');
/** A point's time as a bar key: 'YYYY-MM-DD' or 'YYYY-MM-DDTHH:MM' (null when it is not a time). */
export function keyOfTime(t: unknown): string | null {
  if (typeof t === 'string' && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(t)) return t;
  if (typeof t === 'number' && Number.isFinite(t)) return new Date(t * 1000).toISOString().slice(0, 16);
  if (t && typeof t === 'object') {
    const d = t as { year?: unknown; month?: unknown; day?: unknown };
    if ([d.year, d.month, d.day].every(x => Number.isInteger(x))) return `${d.year}-${pad(d.month as number)}-${pad(d.day as number)}`;
  }
  return null;
}

/** a bar key as the chart's clock has it: seconds, the key's wall clock read as UTC (terminal/src/data/chartTime.ts) */
const secondsOf = (k: string): number => Date.parse(`${k.length > 10 ? k : k + 'T00:00'}:00Z`) / 1000;
/** the distance between two candles: the middle one of the newest 50 (the drawing library's _e) */
function gapOf(keys: readonly string[]): number {
  const gaps: number[] = [];
  for (let i = Math.max(1, keys.length - 50); i < keys.length; i++) { const g = secondsOf(keys[i]) - secondsOf(keys[i - 1]); if (g > 0) gaps.push(g) }
  return gaps.length ? gaps.sort((x, y) => x - y)[Math.floor(gaps.length / 2)] : 86400;
}

/** The bar index of a point's key, the one the chart draws it at (the drawing library's gn): the last bar at or before it; after the last bar and before the first, its distance in time over the distance between two
    candles, a part of a candle included. So a line with a point in the future, or one older than the candles read, stands where the person sees it (the audit of 2026-12-30, ERRORS M1748: weekends were left out,
    0.85 % off on a coin's daily line and 160 for 133 on an hourly one; and a point before the first candle left the alert without a line, silent for ever). null: there are no bars. */
export function barIndexOf(keys: readonly string[], key: string): number | null {
  if (!keys.length) return null;
  const k = keys[0].length > 10 && key.length <= 10 ? key + 'T00:00' : keys[0].length <= 10 ? key.slice(0, 10) : key, last = keys.length - 1;
  if (k < keys[0]) return (secondsOf(k) - secondsOf(keys[0])) / gapOf(keys);
  if (k >= keys[last]) return last + (secondsOf(k) - secondsOf(keys[last])) / gapOf(keys);
  let lo = 0, hi = last;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (keys[mid] <= k) lo = mid; else hi = mid - 1 }
  return lo;
}

const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const kindOf = (d: AlertDrawing) => d.type ?? d.kind ?? '';

/** The drawing's value on each of `keys` (CONTRACT.md section 3), or null when the drawing cannot be read as a line, a
    zone, a level or a position (a brush, a text, a pattern) or its points are not usable. `level`: a fib level. */
export function drawingSeries(d: AlertDrawing, keys: readonly string[], level?: number): DrawingSeries | null {
  const kind = kindOf(d), pts = (d.points ?? []).filter(p => p && finite(p.price));
  const n = keys.length, at = pts.map(p => { const k = keyOfTime(p.time); return k === null ? null : barIndexOf(keys, k) });
  const nan = () => new Float64Array(n).fill(NaN);
  const line = (i1: number, p1: number, i2: number, p2: number, from: number, to = n - 1) => {
    const out = nan();
    if (i1 === i2) return null;
    for (let i = Math.max(0, Math.ceil(from)); i <= to && i < n; i++) out[i] = p1 + (p2 - p1) * (i - i1) / (i2 - i1);
    return out;
  };
  if (kind === 'horizontal-line' && pts.length >= 1) return { value: nan().fill(pts[0].price) };
  if (kind === 'horizontal-ray' && pts.length >= 1) {
    const from = at[0] ?? 0, out = nan();
    for (let i = Math.max(0, Math.ceil(from)); i < n; i++) out[i] = pts[0].price;
    return { value: out };
  }
  // a line starts at its first bar unless it is drawn extended to the left (the library's style.extendLeft; an extended
  // line by default); to the right every line goes on per bar (decision 2A), whatever its style draws
  const leftOf = (i1: number, i2: number) => (d.style?.extendLeft ?? kind === 'extended-line') ? 0 : Math.min(i1, i2);
  if ((kind === 'trend-line' || kind === 'ray' || kind === 'extended-line') && pts.length >= 2 && at[0] !== null && at[1] !== null) {
    const [i1, i2] = [at[0] as number, at[1] as number];
    const v = line(i1, pts[0].price, i2, pts[1].price, leftOf(i1, i2));
    return v ? { value: v } : null;
  }
  if (kind === 'parallel-channel' && pts.length >= 3 && at[0] !== null && at[1] !== null && at[2] !== null) {
    const [i1, i2, i3] = at as number[], base = line(i1, pts[0].price, i2, pts[1].price, leftOf(i1, i2));
    if (!base) return null;
    const offset = pts[2].price - (pts[0].price + (pts[1].price - pts[0].price) * (i3 - i1) / (i2 - i1));
    const other = base.map(v => v + offset);
    return { upper: base.map((v, i) => Math.max(v, other[i])), lower: base.map((v, i) => Math.min(v, other[i])) };
  }
  if ((kind === 'rectangle' || kind === 'price-range') && pts.length >= 2 && at[0] !== null && at[1] !== null) {
    // between its two bars, or beyond them where the library's style draws it extended (extendLeft, extendRight)
    const a = d.style?.extendLeft ? 0 : Math.min(at[0] as number, at[1] as number), b = d.style?.extendRight ? n - 1 : Math.max(at[0] as number, at[1] as number);
    const hi = Math.max(pts[0].price, pts[1].price), lo = Math.min(pts[0].price, pts[1].price), upper = nan(), lower = nan();
    for (let i = Math.max(0, Math.ceil(a)); i <= b && i < n; i++) { upper[i] = hi; lower[i] = lo }
    return { upper, lower };
  }
  if (kind === 'fib-retracement' && pts.length >= 2 && at[0] !== null && at[1] !== null && finite(level)) {
    const reverse = !!d.style?.reverse, start = reverse ? pts[1].price : pts[0].price, end = reverse ? pts[0].price : pts[1].price;
    const price = end + level * (start - end), out = nan();
    for (let i = Math.max(0, Math.ceil(Math.max(at[0] as number, at[1] as number))); i < n; i++) out[i] = price;
    return { value: out };
  }
  if ((kind === 'long-position' || kind === 'short-position') && pts.length >= 1) {
    const entry = pts[0].price, side = kind === 'long-position' ? 1 : -1, s = d.style ?? {};
    const span = pts[1] && finite(pts[1].price) ? Math.abs(pts[1].price - entry) : 0;
    const profit = finite(s.profitLevel) ? s.profitLevel as number : span || PRICE_STEP * 100;
    const stop = finite(s.stopLevel) ? s.stopLevel as number : span || PRICE_STEP * 100;
    const from = at[0] ?? 0, target = nan(), stopAt = nan();
    const to = pts[1] && at[1] !== null && at[1] !== undefined ? Math.max(at[1] as number, from) : n - 1;   // UD348 C: its right edge
    for (let i = Math.max(0, Math.ceil(from)); i <= to && i < n; i++) { target[i] = entry + side * profit; stopAt[i] = entry - side * stop }
    return side > 0 ? { upper: target, lower: stopAt } : { upper: stopAt, lower: target };
  }
  return null;
}

/** The kinds a drawing condition offers its ops on (CONTRACT.md 2.1); empty for a drawing that has no alert. */
export function opsOf(kind: string): readonly string[] {
  if ((LINE_KINDS as readonly string[]).includes(kind) || (LEVEL_KINDS as readonly string[]).includes(kind)) return ['crosses', 'crosses_above', 'crosses_below', 'gt', 'lt'];
  if ((ZONE_KINDS as readonly string[]).includes(kind)) return ['enters', 'exits', 'inside', 'outside'];
  if ((POSITION_KINDS as readonly string[]).includes(kind)) return ['target_hit', 'stop_hit'];
  return [];
}
