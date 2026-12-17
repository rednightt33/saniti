/* EXEC-SECTOR-ANALYSIS S4: the arithmetic of the page, pure functions (tests/model.test.ts). Every input is a figure of
   the sector files (CONTRACT section 3); this module computes only what depends on the viewer's choice: returns over a
   period, ranks, the rotation map, pair spreads, correlations, beta, breadth shares, advancers and decliners of a horizon,
   industry aggregates of the day. The formulas are the user's final prototype's (verification/sector_analysis/final/
   formulas.md, the logic.js line numbers there), with the decisions of CONTRACT section 1 (periods E, no EMA20 C1, weights D1). */
import type { Breadth, Day, Meta, N, SectorInfo, Series, StocksFile } from './types.ts';
import { companyName } from '../../shared/company-name.ts';   // UD71: a name "Pt …" shows as "PT …"
import { MINUS, cls as signCls, num, pct, price, rp, sign } from '../../shared/fmt.ts';
import { orderRows, sortClick, type SortKey } from '../../shared/table-sort.ts';
export type { N };

/* ===================== numbers and dates (en-US digits, U+2212 minus; the design system's formats) =====================
   The formats are the shared ones (apps/edge-bff/shared/fmt.ts, EXEC-UI-CONSISTENCY decision 7, the user 2026-12-12:
   "7 OK"): a value that rounds to zero prints no sign ("0.00%"). The page adds its units, a figure's colour as printed
   (check 2 BD2-4) and the distance that keeps its minus (check 1 BD-12). */
export { MINUS, num, pct, price, rp, sign };
const NB = '\u00a0';
const fin = (v: N | undefined): v is number => v != null && Number.isFinite(v);
/** up or down as the figure is printed with `dp` decimals (the shared percent and points print 2 by default): a value
    printed "0.00%" has no colour (check 2 BD2-4: the colour came from the unrounded value). `null` keeps the unrounded
    sign, for pctSigned's "−0.0%" (check 1 BD-12) */
export const cls = (v: N | undefined, dp: number | null = 2) => signCls(!fin(v) ? null : dp == null ? v : +v.toFixed(dp));
/** "+1.2%" that keeps the sign of a value that rounds to zero ("−0.0%"), so a distance agrees with its status (check 1
    BD-12: a close just under its EMA read "0.0%" on a row marked Below): the shared percent with that sign */
export const pctSigned = (v: N | undefined, d = 1) => { const t = pct(v, d); return fin(v) && v !== 0 && !/^[+−]/.test(t) ? sign(v) + t : t };
/** "+1.23 pp" (percentage points): the shared percent with its unit */
export const pp = (v: N | undefined, d = 2) => (!fin(v) ? '—' : pct(v, d).slice(0, -1) + ' pp');
/** a signed number without a unit ("+1.2", "−0.4", "0.0" for exactly 0): the shared percent without its unit */
export const ppx = (v: N | undefined, d = 1) => (!fin(v) ? '—' : pct(v, d).slice(0, -1));
/** up or down of a figure as printed by a format function: its own sign when it prints one ("+1.2 pp", "−0.4%"), none
    when every digit it prints is 0 ("0.0 pp"), else the value's sign ("▲3", "0.92") */
export const clsText = (v: N | undefined, t: string) => (/^\+/.test(t) ? 'up' : /^[−-]/.test(t) ? 'down' : /\d/.test(t) && !/[1-9]/.test(t) ? '' : cls(v, null));
/** A share count: "1.2B", "35.6M", "820K" */
export function shares(v: N | undefined) {
  if (!fin(v)) return '—';
  const a = Math.abs(v);
  return a >= 1e9 ? (a / 1e9).toFixed(1) + 'B' : a >= 1e6 ? (a / 1e6).toFixed(1) + 'M' : a >= 1e3 ? (a / 1e3).toFixed(0) + 'K' : a.toFixed(0);
}
/** A stock's weight as its basis reads (decision D1: the basis and its label come from the file; a per-day value of the
    traded-value basis reads "/day", any other basis, market cap later, plain rupiah) */
export const PER_DAY_BASES = new Set(['adv20_value']);
export const weightText = (basis: string | null | undefined, v: N | undefined) => (!fin(v) ? '—' : rp(v) + (basis && PER_DAY_BASES.has(basis) ? '/day' : ''));

export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const utc = (iso: string) => new Date(iso + 'T00:00:00Z');
/** "13 Nov", "Fri 13 Nov", "13 Nov 2026" (no-break spaces) */
export const dateLabel = (iso: string | null | undefined, weekday = false, year = false) => {
  if (!iso) return '—';
  const d = utc(iso);
  return (weekday ? WD[d.getUTCDay()] + NB : '') + d.getUTCDate() + NB + MON[d.getUTCMonth()] + (year ? NB + d.getUTCFullYear() : '');
};
/** a date that carries its year when it is not in the year of `ref` (the page's date): "11 Nov 2025" on a page of
    26 Nov 2026, "4 May" on the same page (check 1 RP-6: a map date a year back printed without its year) */
export const dateIn = (iso: string | null | undefined, ref: string | null | undefined, weekday = false) =>
  dateLabel(iso, weekday, !!iso && !!ref && iso.slice(0, 4) !== ref.slice(0, 4));
/** "20 Aug – 13 Nov"; both ends carry their year when the range crosses a year (defect D11) */
export const rangeLabel = (a: string, b: string, ref?: string | null) => {
  const y = !!a && !!b && (a.slice(0, 4) !== b.slice(0, 4) || (!!ref && b.slice(0, 4) !== ref.slice(0, 4)));
  return a === b ? dateLabel(b, false, y) : `${dateLabel(a, false, y)} – ${dateLabel(b, false, y)}`;
};
/** the same range for a narrow column head (check 3 SB-1): a year written '25, so a range across a year end keeps two
    lines; each date stays whole */
export const rangeShort = (a: string, b: string, ref?: string | null) => rangeLabel(a, b, ref).replace(/\u00a0\d{2}(\d{2})(?!\d)/g, "\u00a0'$1");
/** the date tag under a chart's hover line: "Mon 16 Nov '26" */
export const tagDate = (iso: string) => { const d = utc(iso); return `${WD[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} '${String(d.getUTCFullYear()).slice(2)}` };
/** axis labels of a date axis: the first carries the year when the range crosses years (charts.md) */
export const axisDates = (dates: string[], picks: number[]) => {
  const y = dates.length > 1 && dates[0].slice(0, 4) !== dates[dates.length - 1].slice(0, 4);
  return picks.map((i, k) => dateLabel(dates[i], false, y && k === 0));
};
/** "nice" ticks in steps of 1 / 2 / 2.5 / 5 / 10 x 10^n */
export function ticks(lo: number, hi: number, n = 4): number[] {
  const raw = (hi - lo) / n || 1, p = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 2.5, 5, 10].map(m => m * p).find(m => m >= raw) as number;
  const t: number[] = [];
  for (let v = Math.ceil(lo / st) * st; v <= hi + 1e-9; v += st) t.push(+v.toFixed(6));
  return t;
}
export const axPct = (v: number) => sign(v) + +Math.abs(v).toFixed(1) + '%';

/* ===================== periods (decision E: as the Overview) ===================== */
/** sessions of each period key (CONTRACT 3.1 meta.periods; this is the contract's table, used when a key is missing) */
export const PERIODS: Record<string, number> = { '1D': 1, '3D': 3, '1W': 5, '2W': 10, '1M': 20, '3M': 60, '6M': 120, '1Y': 252 };
export type Hz = number | 'YTD';
/** the last session of the previous calendar year before `end` (the Overview's periodStart YTD), 0 when there is none */
export function ytdBase(dates: string[], end: number): number {
  const y = dates[end].slice(0, 4);
  for (let i = end; i >= 0; i--) if (dates[i].slice(0, 4) < y) return i;
  return 0;
}
/** the index of the start of a period that ends at `end`: n sessions back, or the YTD base */
export const periodStart = (dates: string[], end: number, p: Hz) => (p === 'YTD' ? ytdBase(dates, end) : Math.max(0, end - p));

/* Custom range (decision E: "capped and anchored as the Overview's Custom (F1)"): the first trading day on or after From,
   the last on or before To; a return is measured from the session before the first (base), at most 365 days. A chart of a
   level (the breadth line) has no base: it shows the range from its first session (check 1 BD-7). */
export const CUSTOM_MAX_DAYS = 365;
export interface Range { a: string; b: string }
export interface Span { base: number; first: number; last: number; n: number }
export function rangeIn(dates: string[], r: Range, end = dates.length - 1): Span | null {
  let first = -1, last = -1;
  for (let i = 0; i <= end; i++) { if (first < 0 && dates[i] >= r.a) first = i; if (dates[i] <= r.b) last = i }
  if (first < 0 || last < first) return null;
  return { first, last, base: first - 1, n: last - first + 1 };
}
/** `level`: the range of a level chart (no base session needed); `first`: the first session the card has data for */
export interface RangeOpts { min?: number; max?: number; maxWhy?: string; level?: boolean; first?: number; label?: (s: Span) => string }
/** the first session a Custom range may start on: a return needs the session before it (as the Overview's dates[1]) */
const firstUsable = (o: RangeOpts) => (o.level ? Math.max(0, o.first ?? 0) : Math.max(1, (o.first ?? 0) + 1));
/** what a card prints for a span: a return from the base close ("3 Sep – 26 Nov · 60 sessions"), a level from its first
    session; the Custom popover prints the same words (check 1 OR-6, BD-7: one start date for one range) */
export const spanLabel = (dates: string[], s: Span, level = false) => `${rangeLabel(dates[level ? s.first : s.base], dates[s.last])} · ${s.n} session${s.n === 1 ? '' : 's'}`;
export interface RangeCheck { ok: boolean; msg: string; span?: Span }
/** Why a range cannot be used, or its span and the card's own label of it. A date outside the data is refused, as the
    Overview's Custom (check 1 RP-1: a start before the first session was accepted and the card silently showed 3M).
    `min` sessions; `max` sessions when the card can show no more (the weekly heatmap: 26 weeks, defect D09) */
export function checkRange(dates: string[], end: number, a: string, b: string, o: RangeOpts = {}): RangeCheck {
  const lo = dates[firstUsable(o)], hi = dates[end];
  if (!a || !b) return { ok: false, msg: 'Pick both dates.' };
  if (a > b) return { ok: false, msg: 'The start date is after the end date. Swap them.' };
  if (a < lo || b > hi) return { ok: false, msg: `Pick dates from ${dateLabel(lo, false, true)} to ${dateLabel(hi, false, true)}.` };
  const days = (utc(b).getTime() - utc(a).getTime()) / 86400000;
  if (days > CUSTOM_MAX_DAYS) return { ok: false, msg: `The range is ${Math.round(days)} days. Pick at most 1 year (${CUSTOM_MAX_DAYS} days).` };
  const s = rangeIn(dates, { a, b }, end);
  if (!s || s.base < (o.level ? -1 : 0)) return { ok: false, msg: 'There is no trading day in this range. Pick another.' };
  const min = o.min ?? 5;
  if (s.n < min) return { ok: false, msg: `Pick a range of at least ${min} sessions.` };
  if (o.max && s.n > o.max) return { ok: false, msg: o.maxWhy || `Pick at most ${o.max} sessions.` };
  return { ok: true, span: s, msg: o.label ? o.label(s) : spanLabel(dates, s, o.level) };
}
/** A stored Custom range on the page's data (the address may hold one from another date or publication): never replaced
    silently (check 1 RP-1). Clamped to the sessions the data holds, with what was clamped; null when no session of it is
    left (the card then names the period it shows instead). */
export interface Resolved extends Span { clampStart: boolean; clampEnd: boolean }
export function resolveRange(dates: string[], r: Range, end: number, o: RangeOpts = {}): Resolved | null {
  const s = rangeIn(dates, r, end), lo = firstUsable(o);
  if (!s) return null;
  const first = Math.max(lo, s.first);
  if (s.last < first) return null;
  return { first, last: s.last, base: first - 1, n: s.last - first + 1, clampStart: first > s.first || r.a < dates[0], clampEnd: r.b > dates[end] };
}
/** the sessions of a horizon key at `end` (YTD: since the base of the year) */
export const hzSessions = (dates: string[], end: number, key: string, P: (k: string) => number) => (key === 'YTD' ? end - ytdBase(dates, end) : P(key));
/** the reading of a dot placed at its return over two horizons, x across and y up (check 1 OR-1): the longer horizon is
    the trend, the shorter the turn, whichever axis holds it; two horizons of the same length read neutrally */
export type HzRead = 'both' | 'down' | 'up' | 'turn' | 'xonly' | 'yonly';
export function hzRead(x: N | undefined, y: N | undefined, nx: number, ny: number): HzRead | null {
  if (!fin(x) || !fin(y)) return null;
  if (x >= 0 && y >= 0) return 'both';
  if (x < 0 && y < 0) return 'down';
  if (nx === ny) return x >= 0 ? 'xonly' : 'yonly';
  const shortUp = nx < ny ? x >= 0 : y >= 0;                // up over the shorter horizon, down over the longer
  return shortUp ? 'up' : 'turn';
}

/* ===================== returns and ranks ===================== */
/** % return over n sessions ending at i (logic.js L25) */
export const ret = (a: N[], i: number, n: number): N => (i - n >= 0 && fin(a[i]) && fin(a[i - n]) && (a[i - n] as number) > 0 ? ((a[i] as number) / (a[i - n] as number) - 1) * 100 : null);
/** % return from index b to e */
export const retAt = (a: N[], b: number, e: number): N => (b >= 0 && fin(a[e]) && fin(a[b]) && (a[b] as number) > 0 ? ((a[e] as number) / (a[b] as number) - 1) * 100 : null);
/** cumulative % from b at every index b..e (null where a close is missing) */
export const path = (a: N[], b: number, e: number): N[] => { const out: N[] = []; for (let i = b; i <= e; i++) out.push(retAt(a, b, i)); return out };
export const minus = (x: N, y: N): N => (fin(x) && fin(y) ? x - y : null);
/** rank 1..N, highest value first; a missing value ranks last (logic.js L27) */
export function rankOf(names: string[], val: (n: string) => N): Record<string, number> {
  const o = names.map((n, k) => ({ n, k, v: val(n) })).sort((p, q) => (q.v ?? -Infinity) - (p.v ?? -Infinity) || p.k - q.k);
  const r: Record<string, number> = {};
  o.forEach((x, k) => (r[x.n] = k + 1));
  return r;
}
/** rating 1-99 by `key`, highest first (logic.js L278): round(1 + 98 (N-1-k)/(N-1)); rows without a value get none */
export function rate<T extends Record<string, any>>(list: T[], key: string, out = 'rt'): void {
  const o = list.filter(x => fin(x[key])).sort((p, q) => q[key] - p[key]), n = o.length;
  list.forEach(x => ((x as any)[out] = null));
  o.forEach((x, k) => ((x as any)[out] = n > 1 ? Math.round(1 + (98 * (n - 1 - k)) / (n - 1)) : 99));
}
/** momentum tag (logic.js L279): g = 1W excess − the average week of the 1M excess (1M excess x 5 / 1M sessions) */
export function momTag(e1: N, eM: N, monthSessions = 20): ['Gaining' | 'Steady' | 'Fading', number] | null {
  if (!fin(e1) || !fin(eM)) return null;
  const g = e1 - (eM * 5) / monthSessions;
  return [g > 0.5 ? 'Gaining' : g < -0.5 ? 'Fading' : 'Steady', g];
}
/** weekly blocks of 5 sessions ending at e1 (the newest last), each with 5 sessions before it */
export const weekEnds = (e1: number, nw: number) => Array.from({ length: nw }, (_, k) => e1 - 5 * (nw - 1 - k)).filter(e => e - 5 >= 0);
/** the latest run of weeks with the same sign: +n ahead, −n behind */
export function streak(v: number[]): number {
  let s = 0;
  for (let j = v.length - 1; j >= 0; j--) {
    if (!s) s = v[j] > 0 ? 1 : -1;
    else if ((v[j] > 0) !== (s > 0)) break;
    else s += s > 0 ? 1 : -1;
  }
  return s;
}
/** the deepest fall from a peak inside [b, e], % (logic.js L1424) */
export function maxDrawdown(a: N[], b: number, e: number): N {
  let pk: number | null = null, dd = 0;
  for (let i = b; i <= e; i++) { const v = a[i]; if (!fin(v)) continue; pk = pk == null ? v : Math.max(pk, v); dd = Math.min(dd, (v / pk - 1) * 100) }
  return pk == null ? null : dd;
}

/* ===================== the rotation map (decision A, UD67 2A: our own names; the formula is the prototype's D11) ===================== */
export type Quad = 'Leading' | 'Weakening' | 'Lagging' | 'Improving';
export const QUADS: Quad[] = ['Leading', 'Weakening', 'Lagging', 'Improving'];
/** relative strength = 100 x (sector / benchmark) / its 20-session mean; momentum = 100 x relative strength / its value
    5 sessions earlier (logic.js L29-33, L171-173) */
export function rotation(sec: N[], bench: N[], mean = 20, lag = 5): { rs: N[]; mom: N[] } {
  const n = Math.min(sec.length, bench.length), r: N[] = [], rs: N[] = [], mom: N[] = [];
  for (let i = 0; i < n; i++) r.push(fin(sec[i]) && fin(bench[i]) && (bench[i] as number) > 0 ? (sec[i] as number) / (bench[i] as number) : null);
  for (let i = 0; i < n; i++) {
    let s = 0, ok = i >= mean - 1;
    for (let k = i - mean + 1; ok && k <= i; k++) { if (!fin(r[k])) ok = false; else s += r[k] as number }
    rs.push(ok && fin(r[i]) ? (100 * (r[i] as number)) / (s / mean) : null);
  }
  for (let i = 0; i < n; i++) mom.push(i >= lag && fin(rs[i]) && fin(rs[i - lag]) ? (100 * (rs[i] as number)) / (rs[i - lag] as number) : null);
  return { rs, mom };
}
export const quad = (x: N | undefined, m: N | undefined): Quad | null => (!fin(x) || !fin(m) ? null : x >= 100 ? (m >= 100 ? 'Leading' : 'Weakening') : m >= 100 ? 'Improving' : 'Lagging');
/** the move on the map from i-lb to i: direction 0-360 degrees (0 = relative strength up only, 90 = momentum up only), speed */
export function move(g: { rs: N[]; mom: N[] }, i: number, lb: number): { dx: number; dy: number; deg: number; sp: number } | null {
  const a = g.rs[i], b = g.rs[i - lb], c = g.mom[i], d = g.mom[i - lb];
  if (!fin(a) || !fin(b) || !fin(c) || !fin(d)) return null;
  const dx = a - b, dy = c - d;
  return { dx, dy, deg: ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360, sp: Math.hypot(dx, dy) };
}
/** "Both up", "Turning up", ... (logic.js L1498): the compass reading of a direction in 45-degree slices. No heading
    reuses a quadrant's name (check 1 RP-9: "Weakening" was both a heading and a quadrant) */
export const HEADINGS = ['Strength up', 'Both up', 'Momentum up', 'Turning up', 'Strength down', 'Both down', 'Momentum down', 'Rolling over'] as const;
export const heading = (d: number) => HEADINGS[Math.floor((((d % 360) + 360 + 22.5) % 360) / 45)];
/** one step along Lagging -> Improving -> Leading -> Weakening */
export const clockwise = (a: Quad, b: Quad) => { const o: Quad[] = ['Lagging', 'Improving', 'Leading', 'Weakening']; return (o.indexOf(b) - o.indexOf(a) + 4) % 4 === 1 };

/* ===================== pairs, correlation, beta ===================== */
/** daily simple returns of the sessions (from, to] (null where a close is missing) */
export function dailyRets(a: N[], from: number, to: number): N[] {
  const o: N[] = [];
  for (let i = from + 1; i <= to; i++) o.push(i >= 1 && fin(a[i]) && fin(a[i - 1]) && (a[i - 1] as number) > 0 ? (a[i] as number) / (a[i - 1] as number) - 1 : null);
  return o;
}
/** the pairs where both values are known */
function paired(xa: N[], xb: N[]): [number[], number[]] {
  const a: number[] = [], b: number[] = [];
  for (let i = 0; i < Math.min(xa.length, xb.length); i++) if (fin(xa[i]) && fin(xb[i])) { a.push(xa[i] as number); b.push(xb[i] as number) }
  return [a, b];
}
const mean = (x: number[]) => x.reduce((s, v) => s + v, 0) / x.length;
/** population standard deviation */
export const sdPop = (x: number[]) => { if (!x.length) return NaN; const m = mean(x); return Math.sqrt(x.reduce((s, v) => s + (v - m) ** 2, 0) / x.length) };
/** Pearson correlation of the paired values; null with fewer than 3 pairs or no spread */
export function corr(xa: N[], xb: N[]): N {
  const [a, b] = paired(xa, xb), n = a.length;
  if (n < 3) return null;
  const ma = mean(a), mb = mean(b);
  let c = 0, va = 0, vb = 0;
  for (let i = 0; i < n; i++) { c += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2 }
  return va > 0 && vb > 0 ? c / Math.sqrt(va * vb) : null;
}
/** how many paired values two series hold (the returns a beta or a correlation rests on) */
export const pairedN = (xa: N[], xb: N[]) => paired(xa, xb)[0].length;
/** beta = correlation x sd(asset) / sd(benchmark) (population; = cov / var, logic.js L653-654) */
export function beta(xa: N[], xb: N[]): N {
  const [a, b] = paired(xa, xb), c = corr(a, b), sa = sdPop(a), sb = sdPop(b);
  return c == null || !(sb > 0) ? null : (c * sa) / sb;
}
/** the ratio A / B rebased to 100 at i0 with its moving average and the +-2 sd band of the same window (logic.js L609-613) */
export function ratioBand(A: N[], B: N[], i0: number, i1: number, ma: number) {
  const ra: N[] = A.map((v, i) => (fin(v) && fin(B[i]) && (B[i] as number) > 0 ? v / (B[i] as number) : null));
  const stat = (i: number) => {
    const w: number[] = [];
    for (let k = i - ma + 1; k <= i; k++) { if (k < 0 || !fin(ra[k])) return null; w.push(ra[k] as number) }
    const mu = mean(w);
    return { mu, sd: Math.sqrt(w.reduce((s, v) => s + (v - mu) ** 2, 0) / ma) };
  };
  const base = ra[i0], v: N[] = [], m: N[] = [], up: N[] = [], dn: N[] = [], z: N[] = [];
  for (let i = i0; i <= i1; i++) {
    const s = stat(i), x = ra[i];
    const rb = (q: number) => (fin(base) && base > 0 ? (q / base) * 100 : null);
    v.push(fin(x) ? rb(x) : null);
    m.push(s ? rb(s.mu) : null); up.push(s ? rb(s.mu + 2 * s.sd) : null); dn.push(s ? rb(s.mu - 2 * s.sd) : null);
    z.push(s && s.sd > 0 && fin(x) ? (x - s.mu) / s.sd : null);
  }
  return { v, m, up, dn, z, ra };
}
/** z of the ratio A / B at e against its own w-session mean and population sd (logic.js L559) */
export function pairZ(A: N[], B: N[], w: number, e: number): N {
  const r: number[] = [];
  for (let i = e - w + 1; i <= e; i++) { if (i < 0 || !fin(A[i]) || !fin(B[i]) || !(B[i] as number > 0)) return null; r.push((A[i] as number) / (B[i] as number)) }
  const m = mean(r), sd = Math.sqrt(r.reduce((s, x) => s + (x - m) ** 2, 0) / w);
  return sd ? (r[w - 1] - m) / sd : null;
}

/* ===================== breadth (Feature_08_Group_Daily counts) ===================== */
export const share = (a: N | undefined, n: N | undefined): N => (fin(a) && fin(n) && n > 0 ? (a / n) * 100 : null);
/** % of a group's members above their EMA50 or EMA200 on every date (members with that EMA only, as the Overview) */
export const breadthLine = (b: Breadth | undefined, ms: 50 | 200): N[] => (!b ? [] : (ms === 50 ? b.a50 : b.a200).map((a, i) => share(a, (ms === 50 ? b.n50 : b.n200)[i])));
export interface Counts { u: number; f: number; d: number; N: number }
/** advancers, unchanged and decliners of a return column of the day file (1W, 1M): a stock without the return is not
    counted, so N can be smaller than the group's stocks (the cards say so). The 1D counts are the series' (aud1d), not
    this: the day file's r1d is over market sessions, the series' over each stock's own previous close (check 1 BD-6) */
export function aud(values: N[]): Counts {
  let u = 0, f = 0, d = 0;
  for (const v of values) { if (!fin(v)) continue; if (Math.abs(v) < 1e-9) f++; else if (v > 0) u++; else d++ }
  return { u, f, d, N: u + f + d };
}
/** the 1D advancers, unchanged and decliners of a group as Feature 08 counts them (= the Overview): each stock against its
    own previous final close, so a stock that did not trade on the previous market session still counts (check 1 D-2,
    BD-6: the day file's r1d is null for it). null when the series has no counts for that date */
export function aud1d(b: Breadth | undefined, i: number): Counts | null {
  const u = b?.adv?.[i], f = b?.unch?.[i], d = b?.dec?.[i];
  return fin(u) && fin(f) && fin(d) ? { u, f, d, N: u + f + d } : null;
}
/** sessions in a status by the market's calendar (check 1 D-3: "Days" counted the stock's own bars, so a thinly traded
    stock read 19 days since a date 66 sessions back): from `since` (the status's first session) to `end`, both counted.
    When `since` is older than the series, or unknown because the publisher stopped at its cap, the count is a lower
    bound (`more`): at least the series' sessions to `end`, at least the stock's own count. */
export function statusSessions(dates: string[], end: number, since: string | null, own: N, cap = 300): { n: number; more: boolean } | null {
  if (since) {
    const k = dates.indexOf(since);
    if (k >= 0 && k <= end) { const n = end - k + 1; return n >= cap ? { n: cap, more: true } : { n, more: false } }
    if (since < dates[0]) { const n = Math.max(own ?? 0, end + 1); return n >= cap ? { n: cap, more: true } : { n, more: true } }
    return fin(own) ? { n: own, more: false } : null;
  }
  return fin(own) ? { n: Math.min(cap, own), more: own >= cap } : null;
}
/** a share of flags: 1s over the known flags (a null flag is not counted, as the series' n50 / a50) */
export function flagShare(flags: (0 | 1 | null)[]): { a: number; n: number; p: N } {
  let a = 0, n = 0;
  for (const f of flags) if (f === 0 || f === 1) { n++; a += f }
  return { a, n, p: share(a, n) };
}

/** an axis range that one outlier cannot squeeze (check 1 RP-5: one stock at −56 pp packed 30 dots in a quarter of the
    width): from the lowest to the highest value inside Tukey's fences (quartiles ± 1.5 × the interquartile range), at
    least ±`pad`; a value beyond is drawn hollow at the edge. With fewer than 8 values every value is inside. */
export function axisRange(v: number[], pad = 2): [number, number] {
  const s = v.filter(Number.isFinite).sort((a, b) => a - b);
  if (!s.length) return [-pad, pad];
  let lo = s[0], hi = s[s.length - 1];
  if (s.length >= 8) {
    // check 2 RP2-2: Tukey's whiskers. The axis ends at the most extreme values inside quartile ± 1.5 IQR, not at a fence
    // (± 3 IQR put the axis at −50.6 with no stock between −34 and −50.6, and the zero line at 81% of the width); the
    // values past them are drawn hollow at the edge
    const q = (k: number) => s[Math.floor((s.length - 1) * k)], q1 = q(0.25), q3 = q(0.75), iq = q3 - q1;
    lo = s.find(x => x >= q1 - 1.5 * iq) ?? lo; hi = [...s].reverse().find(x => x <= q3 + 1.5 * iq) ?? hi;
  }
  return [Math.min(-pad, lo), Math.max(pad, hi)];
}
/** carries an index level over the dates without one (the contract: "NULL when a date has no member with both closes
    (the level carries)"; check 1 D-8: a return whose base fell on such a date read "—") */
export function carryLevels(level: N[]): N[] {
  let last: N = null;
  return level.map(v => (fin(v) ? (last = v) : last));
}
/** each stock's % return over a Custom range from its sector's stock file (CONTRACT 3.4, the closes of the series dates):
    close on `last` ÷ close on `base` − 1, the base being the session before the range's first (as the Overview's Custom
    and the day file's returns, over market sessions); null when either close is missing (a suspension, a later listing).
    The dates are the series' (`dates[base]`, `dates[last]`), found by date in the file. User decisions UD83-UD84
    (2026-11-28, V11-V12): a Custom range on the cards that count every stock reads this, never the day file. */
export function rangeReturns(f: StocksFile, dates: string[], base: number, last: number): Map<string, N> {
  const out = new Map<string, N>(), b = f.dates.indexOf(dates[base]), e = f.dates.indexOf(dates[last]);
  f.ticker.forEach((t, k) => out.set(t, b < 0 || e < 0 ? null : retAt(f.close[k] || [], b, e)));
  return out;
}
/** the item a key moves the focus to in a menu of n items (the menu pattern: arrows, Home, End; check 1 BD-9, MX-6) */
export function menuStep(n: number, i: number, key: string): number | null {
  if (!n) return null;
  const to: Record<string, number> = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: n - 1 };
  return key in to ? (to[key] + n) % n : null;
}
/** the last request wins (check 1 BD-5: two quick date picks, the older answer arriving last replaced the newer pick):
    each call is numbered; its result reports whether a newer call started meanwhile */
export function lastWins() {
  let seq = 0;
  return async <T>(p: Promise<T>): Promise<{ stale: boolean; value?: T; error?: unknown }> => {
    const k = ++seq;
    try { const value = await p; return { stale: k !== seq, value } } catch (error) { return { stale: k !== seq, error } }
  };
}

/* ===================== the treemap (logic.js L1195-1205, the squarified layout) ===================== */
export interface Box<T> { o: T; v: number; x: number; y: number; w: number; h: number }
export function squarify<T>(items: { v: number; o: T }[], x: number, y: number, w: number, h: number): Box<T>[] {
  const out: Box<T>[] = [];
  let rest = items.filter(i => i.v > 0), X = x, Y = y, Wd = w, Hh = h;
  while (rest.length && Wd > 0 && Hh > 0) {
    const sh = Math.min(Wd, Hh), area = Wd * Hh, sum0 = rest.reduce((p, i) => p + i.v, 0);
    let row: typeof rest = [], best = Infinity;
    for (const it of rest) {
      const r2 = [...row, it], sm = (r2.reduce((p, i) => p + i.v, 0) / sum0) * area;
      const worst = Math.max(...r2.map(i => { const q = (i.v / sum0) * area; return Math.max((sh * sh * q) / (sm * sm), (sm * sm) / (sh * sh * q)) }));
      if (worst <= best) { best = worst; row = r2 } else break;
    }
    const sm = (row.reduce((p, i) => p + i.v, 0) / sum0) * area, thick = sm / sh;
    let off = 0;
    row.forEach(i => { const len = (i.v / sum0) * area / thick; if (Wd >= Hh) out.push({ ...i, x: X, y: Y + off, w: thick, h: len }); else out.push({ ...i, x: X + off, y: Y, w: len, h: thick }); off += len });
    if (Wd >= Hh) { X += thick; Wd -= thick } else { Y += thick; Hh -= thick }
    rest = rest.slice(row.length);
  }
  return out;
}

/* ===================== the header sort (UI_TABLES_LAYOUT.md T9, shared/table-sort.ts) =====================
   EXEC-UI-CONSISTENCY decision 1A (the user 2026-12-12): the shared rule of a header click (`sortClick`, multiple: a column
   added, turned round, taken out; at most three) and its mark (`sortMark`). A table of this page has a default order (its
   `def`, shown with its mark while the viewer set none); the page adds only what the shared rows sort lacks: a missing
   value goes last whichever way a column runs, and rows equal on every key keep the default order. */
export type { SortKey };
/** the order a table shows: the viewer's keys, else its default */
export const sortKeys = (keys: SortKey[], def: SortKey | null): SortKey[] => (keys.length ? keys : def ? [def] : []);
/** a header click. The first click on the column of the default order turns that order round (it is already shown) */
export const sortTap = (keys: SortKey[], k: string, text: boolean, def: SortKey | null): SortKey[] =>
  sortClick(!keys.length && def && def.k === k ? [def] : keys, k, text);
function cmpKey(p: any, q: any, { k, dir }: SortKey): number {
  const a = p[k], b = q[k];
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return (typeof a === 'string' || typeof b === 'string' ? String(a).localeCompare(String(b)) : a - b) * dir;
}
/** the rows in the table's order (in place): the keys (orderRows: two keys or more add their ranks), then the default order */
export const sortBy = <T>(rows: T[], keys: SortKey[], def: SortKey | null = null): T[] => {
  const out = orderRows(rows, sortKeys(keys, def), cmpKey, (p, q) => (keys.length && def ? cmpKey(p, q, def) : 0));
  rows.splice(0, rows.length, ...out); return rows;
};
/** the keys still shown by the table (a column gone with another period, benchmark or view drops out) */
export const sortKeep = (keys: SortKey[], ok: (k: string) => boolean) => keys.filter(x => ok(x.k));
/** a stored order read from the address: keys of the shared shape only (an address of the old [key, dir] levels drops) */
export const sortValid = (v: unknown): v is SortKey[] => Array.isArray(v) && v.length <= 3 && v.every(x => !!x && typeof x === 'object' && typeof (x as SortKey).k === 'string' && ((x as SortKey).dir === 1 || (x as SortKey).dir === -1));

/* ===================== the files of one date, arranged for the cards ===================== */
export interface Row {
  i: number; t: string; n: string; sec: string; ind: string | null;
  close: N; vol: N; r1d: N; r5d: N; r1m: N; r3m: N; w: N;
  /** EXEC-MCAP M5-3: 20-session average traded value (the Market map's "Value traded" size); null in older files */
  tv: N;
  e50: 0 | 1 | null; e200: 0 | 1 | null; d50: N; d200: N; days50: N; days200: N; since50: string | null; since200: string | null;
}
export const SHORT: Record<string, string> = {
  'Basic Materials': 'Basic Mat.', 'Consumer Cyclicals': 'Cons. Cyc', 'Consumer Non-Cyclicals': 'Non-Cyc', 'Infrastructures': 'Infra',
  'Properties & Real Estate': 'Property', 'Transportation & Logistic': 'Transport', 'Healthcare': 'Health', 'Technology': 'Tech',
};
/** the matrix column heads (logic.js L692) */
export const ABBR: Record<string, string> = {
  'Basic Materials': 'Basic', 'Consumer Cyclicals': 'Cyc', 'Consumer Non-Cyclicals': 'NonCyc', 'Energy': 'Energy', 'Financials': 'Fin',
  'Healthcare': 'Health', 'Industrials': 'Indus', 'Infrastructures': 'Infra', 'Properties & Real Estate': 'Prop', 'Technology': 'Tech', 'Transportation & Logistic': 'Trans',
};
export const MARKET = 'IHSG';
export interface Data {
  meta: Meta; series: Series; day: Day;
  dates: string[]; E: number; market: string; IH: N[];
  names: string[]; info: Record<string, SectorInfo>;
  /** sessions of a period key ('1W', '1M', ...) */
  P(key: string): number;
  sec(name: string): N[];
  short(name: string): string;
  abbr(name: string): string;
  rows: Row[];
  /** the day's stocks of a sector, or every stock for the market ('IHSG') */
  members(name: string): Row[];
  breadth(group: string): Breadth | undefined;
  weightBasis: string | null; weightLabel: string;
  ytd(end?: number): number;
  industries(sector: string): string[];
  /** an industry's index level with the dates without one carried (carryLevels) */
  indLevel(name: string): N[];
  /** the page's date (a date of another year than this one prints its year: dateIn) */
  ref: string;
  /** the stocks of the day without an IDX-IC sector ("Other"): in the market rows only (check 1 D-7) */
  other: number;
}
/** the series index of a date, or of the newest series date before it */
export function seriesEnd(dates: string[], date: string): number {
  let e = -1;
  for (let i = 0; i < dates.length; i++) if (dates[i] <= date) e = i;
  return e;
}
export function makeData(meta: Meta, series: Series, day: Day): Data {
  const dates = series.dates, E = seriesEnd(dates, day.date), market = meta.market || MARKET;
  const names = meta.sectors.map(s => s.name).filter(n => series.sector[n]);
  const info = Object.fromEntries(meta.sectors.map(s => [s.name, s]));
  const s = day.stocks, rows: Row[] = [];
  for (let k = 0; k < s.i.length; k++) {
    const i = s.i[k], t = meta.stocks.ticker[i];
    if (t == null) continue;                    // a position another publication's meta does not hold: no row
    rows.push({ i, t, n: companyName(meta.stocks.name[i]), sec: meta.stocks.sector[i], ind: meta.stocks.industry?.[i] ?? null,
                close: s.close?.[k] ?? null, vol: s.volume?.[k] ?? null, r1d: s.r1d?.[k] ?? null, r5d: s.r5d?.[k] ?? null,
                r1m: s.r1m?.[k] ?? null, r3m: s.r3m?.[k] ?? null, w: s.weight?.[k] ?? null, tv: s.value_20d?.[k] ?? null,
                e50: s.above_ema50?.[k] ?? null, e200: s.above_ema200?.[k] ?? null, d50: s.d_ema50?.[k] ?? null, d200: s.d_ema200?.[k] ?? null,
                days50: s.days50?.[k] ?? null, days200: s.days200?.[k] ?? null, since50: s.since50?.[k] ?? null, since200: s.since200?.[k] ?? null });
  }
  const bySec = new Map<string, Row[]>();
  for (const r of rows) { const g = bySec.get(r.sec) || []; g.push(r); bySec.set(r.sec, g) }
  const indOf = new Map<string, string[]>();
  for (const x of meta.industries || []) { const g = indOf.get(x.sector) || []; g.push(x.name); indOf.set(x.sector, g) }
  const levels = new Map<string, N[]>(), known = new Set(names);
  return {
    indLevel: n => { if (!levels.has(n)) levels.set(n, carryLevels(series.industry?.[n]?.level || [])); return levels.get(n) as N[] },
    ref: dates[E] ?? day.date, other: rows.filter(r => !known.has(r.sec)).length,
    meta, series, day, dates, E, market, IH: series.index[market] || [],
    names, info,
    P: key => meta.periods?.[key] ?? PERIODS[key] ?? (/^\d+D$/.test(key) ? parseInt(key, 10) : NaN),
    sec: n => series.sector[n] || [],
    short: n => (n === market ? market : info[n]?.short && info[n].short !== n ? info[n].short : SHORT[n] || n),
    abbr: n => ABBR[n] || (info[n]?.short || n).slice(0, 6),
    rows,
    members: n => (n === market || n === MARKET ? rows : bySec.get(n) || []),
    breadth: g => series.breadth?.[g === MARKET ? market : g],
    weightBasis: meta.weight_basis ?? null,
    weightLabel: meta.weight_label || 'weight',
    ytd: (end = E) => ytdBase(dates, end),
    industries: sec => indOf.get(sec) || [],
  };
}

/* ===================== EXEC-SECTOR-WINDOWS: a sector's basket and each stock's contribution =====================
   SECTOR_FORMULAS.md section 3 (the user 2026-12-13, "SW1 A"): over the sessions a..b of the series, a stock's weight at the
   start is its share of the sector's weight on session a (CONTRACT 3.4 `weight`), renormalised over the members with a
   close on a and on b; the basket return is the sum of share x return and a stock's contribution its share x return, so
   the contributions add up to the basket return. A file without the shares (an older publication) takes the day file's
   weights of the page's date instead (`from` = 'day'), and the page says so. */
export interface Contribution { t: string; s: number; r: number; c: number }
export interface Basket { rows: Map<string, Contribution>; ret: N; from: 'history' | 'day' | 'none' }
export function basket(f: StocksFile, dates: string[], a: number, b: number, dayWeight?: (t: string) => N): Basket {
  const ix = new Map(f.dates.map((d, i) => [d, i])), ia = ix.get(dates[a]), ib = ix.get(dates[b]);
  const rows = new Map<string, Contribution>();
  if (ia == null || ib == null) return { rows, ret: null, from: 'none' };
  const hist = Array.isArray(f.weight) && f.weight.length === f.ticker.length;
  const from: Basket['from'] = hist ? 'history' : dayWeight ? 'day' : 'none';
  const parts: { t: string; w: number; r: number }[] = [];
  f.ticker.forEach((t, k) => {
    const c = f.close[k], p0 = c?.[ia], p1 = c?.[ib];
    if (!fin(p0) || !fin(p1) || p0 <= 0) return;
    const w = hist ? f.weight![k]?.[ia] : dayWeight ? dayWeight(t) : null;
    if (!fin(w) || w <= 0) return;
    parts.push({ t, w, r: (p1 / p0 - 1) * 100 });
  });
  const tot = parts.reduce((q, x) => q + x.w, 0);
  if (!tot) return { rows, ret: null, from };
  let ret = 0;
  for (const x of parts) { const s = (x.w / tot) * 100, c = (s * x.r) / 100; ret += c; rows.set(x.t, { t: x.t, s, r: x.r, c }) }
  return { rows, ret, from };
}
/** a stock's closes on the series dates (the sector file's dates may be the same publication's: aligned by date) */
export function closesOn(f: StocksFile, dates: string[], t: string): N[] {
  const k = f.ticker.indexOf(t); if (k < 0) return dates.map(() => null);
  const ix = new Map(f.dates.map((d, i) => [d, i])), row = f.close[k] || [];
  return dates.map(d => { const i = ix.get(d); return i == null ? null : row[i] ?? null });
}
/** label placement (CHART_INTERACTIONS.md C10, the user 2026-12-13 "agar tulisan tidak tumpang tindih"): the chosen labels
    first, then the larger dots; each takes the first of eight places around its dot that touches no placed label and no
    other dot inside `bounds` and none of the `fixed` boxes (a chart's own names, such as its quadrants); a chosen label
    always shows (on its right), another with no free place is left out */
export interface LabelIn { x: number; y: number; r: number; text: string; strong: boolean; w: number }
export interface LabelOut { i: number; x: number; y: number }
/** labels beside their points (CHART_INTERACTIONS C10): the first of eight places inside the bounds that covers no placed label,
    no fixed box (a quadrant's name) and no point; a label with no such place is left out, the strong one (the chosen point)
    takes the place covering fewest points instead. SECTOR-QA-20261214 (C-03, A-11): `obstacles` are every drawn point, also
    those without a label (a label sat on an unlabelled stock's dot) */
export function placeLabels(items: LabelIn[], bounds: { x0: number; y0: number; x1: number; y1: number }, fixed: { x0: number; y0: number; x1: number; y1: number }[] = [], obstacles: { x: number; y: number; r: number }[] = []): LabelOut[] {
  const placed: { x0: number; y0: number; x1: number; y1: number }[] = [...fixed], out: LabelOut[] = [];
  const box = (d: { x: number; y: number; r: number }) => ({ x0: d.x - d.r, y0: d.y - d.r, x1: d.x + d.r, y1: d.y + d.r });
  const dots = items.map(box), obs = obstacles.map(box);
  const ov = (b: typeof placed[0], o: typeof placed[0]) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0;
  const hit = (b: typeof placed[0], list: typeof placed) => list.some(o => ov(b, o));
  items.map((d, i) => ({ d, i })).sort((a, b) => Number(b.d.strong) - Number(a.d.strong) || b.d.r - a.d.r).forEach(({ d, i }) => {
    const w = d.w, h = 13, g = d.r + 4;
    const cand: [number, number][] = [[g, -h / 2], [-g - w, -h / 2], [-w / 2, -g - h], [-w / 2, g], [g * 0.7, -g * 0.7 - h], [g * 0.7, g * 0.7], [-g * 0.7 - w, -g * 0.7 - h], [-g * 0.7 - w, g * 0.7]];
    // the other points: the labelled ones and every drawn point (its own excluded by its place)
    const others = [...dots.filter((_, j) => j !== i), ...obs.filter(o => Math.abs((o.x0 + o.x1) / 2 - d.x) > 0.5 || Math.abs((o.y0 + o.y1) / 2 - d.y) > 0.5)];
    let pick = null as typeof placed[0] | null, fall = null as typeof placed[0] | null, fallN = Infinity;
    for (const [dx, dy] of cand) {
      const b = { x0: d.x + dx, y0: d.y + dy, x1: d.x + dx + w, y1: d.y + dy + h };
      if (b.x0 < bounds.x0 || b.x1 > bounds.x1 || b.y0 < bounds.y0 || b.y1 > bounds.y1) continue;
      if (hit(b, placed)) continue;
      const n = others.filter(o => ov(b, o)).length;
      if (!n) { pick = b; break }
      if (n < fallN) { fallN = n; fall = b }
    }
    if (!pick && d.strong) pick = fall || { x0: d.x + g, y0: d.y - h / 2, x1: d.x + g + w, y1: d.y + h / 2 };
    if (!pick) return;
    placed.push(pick); out.push({ i, x: pick.x0, y: pick.y0 + 10 });
  });
  return out;
}
