/* EXEC-TERMINAL-ALERTS A5 (go user 2026-12-17: "Go 1A 2A"; apps/edge-bff/alerts/CONTRACT.md section 3): the value of a
   chart drawing on each bar of a series, for a drawing condition of an alert. One pure module: the alert worker fires
   with it and the Terminal's dialog shows "now 9,860" with it, so both read a line the same way.

   - A point's time is the drawing library's (terminal/src/app/drawings.ts): 'YYYY-MM-DD' (a daily point), a business day
     {year, month, day}, or a number, the chart's seconds of an intraday candle (its key's wall clock read as UTC,
     terminal/src/data/chartTime.ts). It is placed on the bar that holds it: the last bar whose key is at or before it.
   - A point after the last bar sits that many bars further (decision 2A, the user 2026-12-17: a line extends per bar;
     a weekend or a holiday is not a bar): weekdays after the last daily bar; on intraday bars the median number of bars
     a day of the series itself (derived from the data, never a table of sessions).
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

const dayOf = (k: string) => k.slice(0, 10);
const mondayOf = (d: string) => { const t = Date.parse(d + 'T00:00:00Z'), w = (new Date(t).getUTCDay() + 6) % 7; return t - w * 86400000 };
/** daily, weekly or monthly date keys, from the median gap of the newest ones (W: 5 days or more, M: 25 or more) */
function periodOf(keys: readonly string[]): 'D' | 'W' | 'M' {
  const tail = keys.slice(-12), gaps: number[] = [];
  for (let i = 1; i < tail.length; i++) gaps.push((Date.parse(dayOf(tail[i]) + 'T00:00:00Z') - Date.parse(dayOf(tail[i - 1]) + 'T00:00:00Z')) / 86400000);
  if (!gaps.length) return 'D';
  const g = gaps.sort((x, y) => x - y)[Math.floor(gaps.length / 2)];
  return g >= 25 ? 'M' : g >= 5 ? 'W' : 'D';
}
/** the times of day of a weekday's sessions: the newest day of that weekday in the series (the newest day of the series left
    out: it may still be running) that has as many bars as the most of its last four (a full session of that weekday); none
    in the series: a full day's (sessionTimes) */
function weekdayTimes(keys: readonly string[], weekday: number, perDay: number): string[] {
  const days = new Map<string, string[]>(), open = dayOf(keys[keys.length - 1]);      // the newest day may still be running
  for (const x of keys) { const d = dayOf(x); if (d === open || new Date(d + 'T00:00:00Z').getUTCDay() !== weekday) continue; (days.get(d) ?? days.set(d, []).get(d)!).push(x.slice(11, 16)) }
  const last4 = [...days.entries()].slice(-4);
  if (!last4.length) return sessionTimes(keys, perDay);
  const most = Math.max(...last4.map(([, t]) => t.length));
  return [...last4].reverse().find(([, t]) => t.length === most)![1];
}
/** the times of day ('HH:MM') of the bars of the newest day that has perDay bars (a full session), oldest first */
function sessionTimes(keys: readonly string[], perDay: number): string[] {
  let end = keys.length;
  while (end > 0) {
    const day = dayOf(keys[end - 1]);
    let start = end - 1;
    while (start > 0 && dayOf(keys[start - 1]) === day) start--;
    if (end - start >= perDay) return keys.slice(start, end).map(x => x.slice(11, 16));
    end = start;
  }
  return keys.filter(x => dayOf(x) === dayOf(keys[keys.length - 1])).map(x => x.slice(11, 16));
}
function weekdaysBetween(from: string, to: string): number {
  // weekdays after `from` up to and including `to` (both 'YYYY-MM-DD'); 0 when to <= from
  const a = Date.parse(from + 'T00:00:00Z'), b = Date.parse(to + 'T00:00:00Z');
  if (!(b > a)) return 0;
  let n = 0;
  for (let t = a + 86400000; t <= b; t += 86400000) { const w = new Date(t).getUTCDay(); if (w !== 0 && w !== 6) n++ }
  return n;
}
/** The median number of bars a day of an intraday series (its own data); 1 on daily keys. */
export function barsPerDay(keys: readonly string[]): number {
  if (!keys.length || keys[0].length <= 10) return 1;
  const counts: number[] = [];
  let day = dayOf(keys[0]), n = 0;
  for (const k of keys) { if (dayOf(k) === day) n++; else { counts.push(n); day = dayOf(k); n = 1 } }
  counts.push(n);
  const tail = counts.slice(-20).sort((x, y) => x - y);
  return Math.max(1, tail[Math.floor(tail.length / 2)]);
}

/** The bar index of a point's key: the last bar at or before it; after the last bar, that many bars further (per bar,
    decision 2A); before the first bar, null. */
export function barIndexOf(keys: readonly string[], key: string, perDay = barsPerDay(keys)): number | null {
  if (!keys.length) return null;
  const k = keys[0].length > 10 && key.length <= 10 ? key + 'T00:00' : keys[0].length <= 10 ? key.slice(0, 10) : key;
  if (k < keys[0]) return null;
  const last = keys.length - 1;
  if (k <= keys[last]) {
    let lo = 0, hi = last;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (keys[mid] <= k) lo = mid; else hi = mid - 1 }
    return lo;
  }
  if (keys[0].length <= 10) {
    /* ERRORS E2-01 (the re-check of 2026-12-18): on weekly or monthly bars (a date key a week or a month apart) a point after
       the last bar is that many weeks or months on, not weekdays */
    const per = periodOf(keys), a = dayOf(keys[last]), b = dayOf(k);
    // (a point inside the last bar's own week or month is on that bar)
    if (per === 'M') return last + Math.max(0, (+b.slice(0, 4) * 12 + +b.slice(5, 7)) - (+a.slice(0, 4) * 12 + +a.slice(5, 7)));
    if (per === 'W') return last + Math.max(0, Math.round((mondayOf(b) - mondayOf(a)) / (7 * 86400000)));
    return last + Math.max(1, weekdaysBetween(a, b));
  }
  /* ERRORS T-08: on intraday bars a point after the last bar lands on the bar of its time of day, as the chart places it:
     the rest of the last bar's day, the whole weekdays between, then the bars of the point's day up to its time (the
     sessions' times of a full day of the series: the lunch break counted as it is) */
  // ERRORS E2-08 (the re-check of 2026-12-18): each day by the sessions of its own weekday (a Friday's longer break), read
  // from the series; a weekday the series has not got takes a full day's
  const tod = (x: string) => x.slice(11, 16), lastTod = tod(keys[last]), lastDay = dayOf(keys[last]), day = dayOf(k);
  const of = (d: string) => weekdayTimes(keys, new Date(d + 'T00:00:00Z').getUTCDay(), perDay);
  if (day === lastDay) return last + of(lastDay).filter(t => t > lastTod && t <= tod(k)).length;
  let n = last + of(lastDay).filter(t => t > lastTod).length;
  for (let t = Date.parse(lastDay + 'T00:00:00Z') + 86400000; t < Date.parse(day + 'T00:00:00Z'); t += 86400000) {
    const w = new Date(t).getUTCDay();
    if (w !== 0 && w !== 6) n += of(new Date(t).toISOString().slice(0, 10)).length;
  }
  return n + of(day).filter(t => t <= tod(k)).length;
}

const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const kindOf = (d: AlertDrawing) => d.type ?? d.kind ?? '';

/** The drawing's value on each of `keys` (CONTRACT.md section 3), or null when the drawing cannot be read as a line, a
    zone, a level or a position (a brush, a text, a pattern) or its points are not usable. `level`: a fib level. */
export function drawingSeries(d: AlertDrawing, keys: readonly string[], level?: number): DrawingSeries | null {
  const kind = kindOf(d), pts = (d.points ?? []).filter(p => p && finite(p.price));
  const n = keys.length, perDay = barsPerDay(keys), at = pts.map(p => { const k = keyOfTime(p.time); return k === null ? null : barIndexOf(keys, k, perDay) });
  const nan = () => new Float64Array(n).fill(NaN);
  const line = (i1: number, p1: number, i2: number, p2: number, from: number, to = n - 1) => {
    const out = nan();
    if (i1 === i2) return null;
    for (let i = Math.max(0, from); i <= to && i < n; i++) out[i] = p1 + (p2 - p1) * (i - i1) / (i2 - i1);
    return out;
  };
  if (kind === 'horizontal-line' && pts.length >= 1) return { value: nan().fill(pts[0].price) };
  if (kind === 'horizontal-ray' && pts.length >= 1) {
    const from = at[0] ?? 0, out = nan();
    for (let i = Math.max(0, from); i < n; i++) out[i] = pts[0].price;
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
    for (let i = Math.max(0, a); i <= b && i < n; i++) { upper[i] = hi; lower[i] = lo }
    return { upper, lower };
  }
  if (kind === 'fib-retracement' && pts.length >= 2 && at[0] !== null && at[1] !== null && finite(level)) {
    const reverse = !!d.style?.reverse, start = reverse ? pts[1].price : pts[0].price, end = reverse ? pts[0].price : pts[1].price;
    const price = end + level * (start - end), out = nan();
    for (let i = Math.max(0, Math.max(at[0] as number, at[1] as number)); i < n; i++) out[i] = price;
    return { value: out };
  }
  if ((kind === 'long-position' || kind === 'short-position') && pts.length >= 1) {
    const entry = pts[0].price, side = kind === 'long-position' ? 1 : -1, s = d.style ?? {};
    const span = pts[1] && finite(pts[1].price) ? Math.abs(pts[1].price - entry) : 0;
    const profit = finite(s.profitLevel) ? s.profitLevel as number : span || PRICE_STEP * 100;
    const stop = finite(s.stopLevel) ? s.stopLevel as number : span || PRICE_STEP * 100;
    const from = at[0] ?? 0, target = nan(), stopAt = nan();
    const to = pts[1] && at[1] !== null && at[1] !== undefined ? Math.max(at[1] as number, from) : n - 1;   // UD348 C: its right edge
    for (let i = Math.max(0, from); i <= to && i < n; i++) { target[i] = entry + side * profit; stopAt[i] = entry - side * stop }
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
