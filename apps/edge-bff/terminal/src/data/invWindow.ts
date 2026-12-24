/* EXEC-FEATURE-ADD-17DEC FA6 (the user 2026-12-17, sixteen mockup rounds, then "Finalize the HTML"; the design:
   verification/broker_inventory_window/EDGE_mockup_broker_inventory_window_final.html): the figures behind the Broker
   inventory window, apart from its drawing (app/invWindow.ts), so the tests read them without a page.

   A line is one broker on one investor side: Both (all its clients), F (its foreign clients) or D (its domestic clients),
   UD410/UD412 and C20; the same broker may be drawn twice (F and D). Its daily net (lots or value) is read from the
   published broker rows [broker, investor, board, bv, sv, bl, sl] of each session, on one board choice. Its line adds up
   that net from the first session drawn, so it is exactly 0 there (the user, mockup v13: "the beginning of the Alt B
   section adalah harusnya 0"), and the table's Net is the line's end. Corr. is UD414 A: the line's daily net against the
   day's price change (the session's daily close over the previous price session's), over the sessions of the view or the
   pick. Pure: no DOM. */
import type { BrokerRow } from './types';
import { splitShade } from './brokerAgg';

export type Side = 'B' | 'F' | 'D';
/** a line of the window: broker `b`, side `s`; `a` how EDGE picked it (A: the Broker Inventory rule; Follower or Absorber:
    EDGE algo A1 or A2), absent for a broker the user added */
export interface Line { b: string; s: Side; a?: 'A' | 'Follower' | 'Absorber' }
export const SIDE_INV: Record<Side, string> = { B:'All', F:'Foreign', D:'Domestic' };
export const SIDE_WORD: Record<Side, string> = { B:'Both', F:'F', D:'D' };
/** a line's key and label: the code alone for Both, "AK·F" / "AK·D" for a side (C20) */
export const lineKey = (l: { b: string; s: Side }) => l.s === 'B' ? l.b : `${l.b}·${l.s}`;
/** EXEC-REFINE-23DEC D3: a list with broker b on it, as Both when no line of it is there yet (one already there, on any side, stays) */
export const joinLine = (lines: Line[], b: string): Line[] => lines.some(l => l.b === b) ? lines : [...lines, { b, s:'B' }];
export const keyCode = (k: string) => k.split('·')[0];
/** the tag after a line's name: Follower or Absorber only (mockup v11: the rule's brokers carry the A alone) */
export const lineTag = (l: Line) => l.a === 'Follower' || l.a === 'Absorber' ? l.a : '';
/** a list read back from storage: well formed lines only, each key once */
export function cleanLines(x: unknown): Line[] {
  if (!Array.isArray(x)) return [];
  const out: Line[] = [], seen = new Set<string>();
  for (const o of x as any[]) {
    if (!o || typeof o.b !== 'string' || !/^[A-Z0-9]{1,6}$/.test(o.b) || !['B', 'F', 'D'].includes(o.s)) continue;
    const l: Line = { b:o.b, s:o.s, ...(['A', 'Follower', 'Absorber'].includes(o.a) ? { a:o.a } : {}) }, k = lineKey(l);
    if (!seen.has(k)) { seen.add(k); out.push(l) }
  }
  return out;
}

/* ---------------------------------------------------------------- the daily closes ---------------------------------- */
/** the daily sessions' closes behind any timeframe. ERRORS (FA6): the window and Auto-pick read `M.intraday.daily` before
    `M.dailyClose`; live, both are the daily price rows (data/live.ts), so one source is named here for every reader:
    the daily closes (`dailyClose`), else an intraday chart's daily rows, else the chart's own closes (the fixture, whose
    candles are the sessions). */
export interface CloseSrc { d: string[]; c: number[]; o?: number[]; h?: number[]; l?: number[] }
export function dailyCloses(M: { dailyClose?: CloseSrc; intraday?: { days: string[]; daily: { c: number; o?: number; h?: number; l?: number }[] } }, chart: { dates: string[]; closes: number[] }): CloseSrc {
  if (M.dailyClose?.d?.length) return M.dailyClose;
  if (M.intraday?.days?.length) { const r = M.intraday.daily, bars = r.some(x => x.o !== undefined);
    return { d:M.intraday.days, c:r.map(x => x.c), ...(bars ? { o:r.map(x => x.o ?? NaN), h:r.map(x => x.h ?? NaN), l:r.map(x => x.l ?? NaN) } : {}) } }
  return { d:chart.dates.map(x => String(x).slice(0, 10)), c:chart.closes };
}
/** each broker session's close and price change, NaN where the price has none (a session before the price data, a
    missing close, or no price session before it) */
export interface SessionPrices { close: Float64Array; ret: Float64Array; first: number;
  /** EXEC-REFINE-23DEC D22: each session's open, high and low for the candles (a value the source leaves out is the close, the
      high and the low never inside the open and the close); null when the source holds closes only */
  bars: { o: Float64Array; h: Float64Array; l: Float64Array } | null }
export function sessionPrices(dates: readonly string[], src: CloseSrc): SessionPrices {
  const at = new Map<string, number>(); src.d.forEach((d, k) => at.set(String(d).slice(0, 10), k));
  const N = dates.length, close = new Float64Array(N).fill(NaN), ret = new Float64Array(N).fill(NaN);
  const bars = src.o && src.h && src.l ? { o:new Float64Array(N).fill(NaN), h:new Float64Array(N).fill(NaN), l:new Float64Array(N).fill(NaN) } : null;
  let first = -1;
  for (let i = 0; i < N; i++) {
    const k = at.get(dates[i]); if (k === undefined) continue;
    const c = src.c[k]; if (!(c > 0)) continue;
    close[i] = c; if (first < 0) first = i;
    if (bars) { const o = src.o![k] > 0 ? src.o![k] : c; bars.o[i] = o; bars.h[i] = Math.max(o, c, src.h![k] > 0 ? src.h![k] : 0); bars.l[i] = Math.min(o, c, src.l![k] > 0 ? src.l![k] : Infinity) }
    const p = k > 0 ? src.c[k - 1] : NaN; if (p > 0) ret[i] = c / p - 1;
  }
  return { close, ret, first, bars };
}
/** EXEC-REFINE-23DEC D22: the candles of the sessions a..b as drawn: one a session while a session is at least MIN_CANDLE px
    wide, else the fewest whole sessions that are (open of the first, high and low of all, close of the last), on groups that
    start at the same sessions whatever the view, so a move never regroups them. Sessions without a price draw none. */
export const MIN_CANDLE = 2;
export const candleGroup = (stepPx: number) => stepPx >= MIN_CANDLE ? 1 : Math.max(1, Math.ceil(MIN_CANDLE / Math.max(1e-6, stepPx) - 1e-9));
export interface Candle { i0: number; i1: number; o: number; h: number; l: number; c: number }
export function sessionCandles(p: SessionPrices, a: number, b: number, group: number): Candle[] {
  const B = p.bars, out: Candle[] = []; if (!B) return out;
  const N = p.close.length;
  for (let g = Math.floor(Math.max(0, a) / group) * group; g <= b && g < N; g += group) {
    let c: Candle | null = null;
    for (let i = g; i < Math.min(N, g + group); i++) {
      if (!Number.isFinite(p.close[i])) continue;
      if (!c) c = { i0:g, i1:Math.min(N, g + group) - 1, o:B.o[i], h:B.h[i], l:B.l[i], c:p.close[i] };
      else { if (B.h[i] > c.h) c.h = B.h[i]; if (B.l[i] < c.l) c.l = B.l[i]; c.c = p.close[i] }
    }
    if (c) out.push(c);
  }
  return out;
}

/* ---------------------------------------------------------------- the lines' sessions -------------------------------- */
/** each line's daily net (the unit asked), its net lots (Corr. reads lots: the same whatever the unit shown; an index's
    value) and running sums of its net, its buy value and buy lots, so any range is read in O(1) */
export interface LineData { key: string; net: Float64Array; lots: Float64Array; cum: Float64Array; cbv: Float64Array; cbl: Float64Array }
export function lineData(rowsOf: (d: number) => BrokerRow[], N: number, lines: readonly Line[], board: string, unit: 'lot' | 'value', lotsOk = true): LineData[] {
  const out = lines.map(l => ({ key:lineKey(l), net:new Float64Array(N), lots:new Float64Array(N), cum:new Float64Array(N), cbv:new Float64Array(N), cbl:new Float64Array(N), bv:new Float64Array(N), bl:new Float64Array(N) }));
  const by = new Map<string, number[]>();
  lines.forEach((l, k) => { const a = by.get(l.b) || []; a.push(k); by.set(l.b, a) });
  for (let d = 0; d < N; d++) for (const r of rowsOf(d)) {
    const ks = by.get(r[0]); if (!ks || (board !== 'All' && r[2] !== board)) continue;
    for (const k of ks) {
      const s = lines[k].s; if (s !== 'B' && r[1] !== SIDE_INV[s]) continue;
      const o = out[k], n = unit === 'lot' ? r[5] - r[6] : r[3] - r[4];
      o.net[d] += n; o.lots[d] += lotsOk ? r[5] - r[6] : r[3] - r[4]; o.bv[d] += r[3]; o.bl[d] += r[5];
    }
  }
  return out.map(o => {
    let c = 0, v = 0, l = 0;
    for (let d = 0; d < N; d++) { c += o.net[d]; v += o.bv[d]; l += o.bl[d]; o.cum[d] = c; o.cbv[d] = v; o.cbl[d] = l }
    return { key:o.key, net:o.net, lots:o.lots, cum:o.cum, cbv:o.cbv, cbl:o.cbl };
  });
}
/** the value drawn on session i for a range starting at a0: the net added up after a0 (0 at a0), or the session's net */
export const valueAt = (L: LineData, a0: number, i: number, cum: boolean) => cum ? L.cum[i] - L.cum[a0] : L.net[i];
const sumRange = (a: Float64Array, a0: number, a1: number) => a[a1] - (a0 > 0 ? a[a0 - 1] : 0);

/** Pearson's correlation over the pairs where both are finite; NaN under 3 pairs or without variation */
export function pearson(x: ArrayLike<number>, y: ArrayLike<number>): number {
  let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < x.length; i++) {
    const a = x[i], b = y[i]; if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    n++; sx += a; sy += b; sxx += a * a; syy += b * b; sxy += a * b;
  }
  if (n < 3) return NaN;
  const vx = sxx - sx * sx / n, vy = syy - sy * sy / n;
  return vx > 0 && vy > 0 ? (sxy - sx * sy / n) / Math.sqrt(vx * vy) : NaN;
}

/** a row of the table: the line over sessions a0..a1 (inclusive). end, hi, lo: its drawn values (0 at a0); ab: its average
    buy price (buy value ÷ (buy lots × 100), NaN without a buy); vs: the last close over ab, in %; days: the sessions with
    a net buy, in %; cr: Corr. (UD414 A) */
export interface RangeRow { k: string; end: number; hi: number; lo: number; ab: number; vs: number; days: number; cr: number }
export function rangeRow(L: LineData, a0: number, a1: number, close: ArrayLike<number>, ret: ArrayLike<number>): RangeRow {
  let hi = 0, lo = 0, pos = 0;
  for (let i = a0; i <= a1; i++) { const v = L.cum[i] - L.cum[a0]; if (v > hi) hi = v; if (v < lo) lo = v; if (L.net[i] > 0) pos++ }
  const bv = sumRange(L.cbv, a0, a1), bl = sumRange(L.cbl, a0, a1), ab = bl > 0 ? bv / (bl * 100) : NaN;
  let last = NaN; for (let i = a1; i >= a0 && !Number.isFinite(last); i--) last = close[i];
  const x: number[] = [], y: number[] = [];
  for (let i = a0; i <= a1; i++) { x.push(L.lots[i]); y.push(ret[i]) }
  return { k:L.key, end:L.cum[a1] - L.cum[a0], hi, lo, ab, vs:Number.isFinite(ab) && Number.isFinite(last) ? (last / ab - 1) * 100 : NaN,
    days:a1 >= a0 ? 100 * pos / (a1 - a0 + 1) : NaN, cr:pearson(x, y) };
}

/* ---------------------------------------------------------------- axes ---------------------------------------------- */
/** a nice step for about n intervals over a span (1, 2, 2.5, 5 x 10^k, the nearest to span / n: the mockup's) */
export function niceStep(span: number, n: number): number {
  const raw = (span || 1) / n, mag = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map(m => m * mag).reduce((a, b) => Math.abs(b - raw) < Math.abs(a - raw) ? b : a);
}
/** a pane's value domain at its default view: lo..hi rounded out to whole steps, so its top and bottom grid lines sit at
    the plot's edges and the two panes' top lines are the same distance under their titles (mockup v8); its step is the
    pane's tick step at that view (C9) */
export function niceDomain(lo: number, hi: number, n: number): [number, number, number] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0, 1, 0.5];
  const st = niceStep(hi - lo, n);
  const a = Math.floor(lo / st + 1e-9) * st;
  let b = Math.ceil(hi / st - 1e-9) * st;
  if (b - a < st / 2) b = a + st;
  return [+a.toFixed(10), +b.toFixed(10), st];
}
/** a domain stretched by a relative window r0..r1 (−1..1 is the domain itself; C4 stretches it) */
export const stretch = ([lo, hi]: readonly number[], r0: number, r1: number): [number, number] => {
  const c = (lo + hi) / 2, h = (hi - lo) / 2; return [c + r0 * h, c + r1 * h];
};

/* ---------------------------------------------------------------- colours (C20, B4) --------------------------------- */
/* the one shade rule lives in data/brokerAgg.ts (FA5 and FA6 read it, KS-23) */
export { badgeInk, contrast, SPLIT_INK as INK } from './brokerAgg';
/** a Domestic line's colour (C20, UD412 "Pakai B4"): brokerAgg's splitShade, apart from the chart's other colours */
export const lightShade = (c: string, others: readonly string[] = []) => splitShade(c, others);

/* ---------------------------------------------------------------- EDGE pick (UD417) --------------------------------- */
/** the Broker Inventory rule's next buyer and next seller not drawn yet (mockup v9: 3 + 2 becomes 4 + 3). `buyers` the rule's
    buyers in its order (its movers, then the largest net buyers that fill), `sellers` its sellers; a broker counts as
    drawn with any of its lines */
export function nextRulePicks(lines: readonly Line[], buyers: readonly string[], sellers: readonly string[]): string[] {
  const has = new Set(lines.map(l => l.b)), b = buyers.find(x => !has.has(x)), out = b ? [b] : [];
  const s = sellers.find(x => !has.has(x) && x !== b); if (s) out.push(s);
  return out;
}
/** an EDGE algo pick's members (A1 Followers: the strongest Corr. first; A2 Absorbers: the most negative first): the first
    `n` brokers not drawn yet, each added as Both, one line for all its clients (UD428 B, the user 2026-12-17, as the final
    mockup said: "added as Both"; before, each was added on its own side, F or D). A member is a broker on one investor side
    (EDGE_ALGO.md section 1), so a broker drawn on any side counts as drawn (as the Broker Inventory rule's picks,
    nextRulePicks), and a broker that is a member on both sides is added once, at its stronger place */
export function nextMembers(lines: readonly Line[], members: readonly { code: string; side: 'F' | 'D'; corr: number }[], role: 'Follower' | 'Absorber', n = 3): Line[] {
  const has = new Set(lines.map(l => l.b)), sorted = [...members].sort((a, b) => role === 'Follower' ? b.corr - a.corr : a.corr - b.corr);
  const out: Line[] = [];
  for (const m of sorted) { if (out.length >= n) break; if (!has.has(m.code)) { has.add(m.code); out.push({ b:m.code, s:'B', a:role }) } }
  return out;
}

/* ---------------------------------------------------------------- the view ------------------------------------------- */
/** the right room of the default view in sessions (mockup v7-v10: about 4 % of the view, widened until the widest end
    badge and its leader fit, at most 30 % of the plot) */
export function rightRoom(N: number, badgeW: number, plotW: number): number {
  const fr = Math.min(0.3, (Math.max(40, badgeW) + 20) / Math.max(200, plotW));
  return Math.max(Math.round(N * 0.04), Math.ceil(N * fr / (1 - fr)));
}
/** EXEC-REFINE-17DEC RF34 (UD487 C, the user 2026-12-19: "mulai dari 2018 saja agar tidak ada blank space merah spt terlampir"):
    the window's default view (and Reset zoom) starts at the first broker session that has a daily close (`first`, from
    sessionPrices), so no price pane is drawn empty before the prices begin; with no close at all (first < 0) or the close
    there from the first session, the whole range. The older sessions stay reachable: a zoom out or a move left reaches 0.
    Its end and the room after the last session as before (rightRoom over the sessions it shows). [x0, x1] */
export function homeSpan(N: number, first: number, badgeW: number, plotW: number): [number, number] {
  const x0 = first > 0 && first < N ? first : 0;
  return [x0, Math.max(N - 1, x0 + 1) + rightRoom(N - x0, badgeW, plotW)];
}
/** the line-end badges that fit the pane's height (C10: a label that fits nowhere is left out and counted): all of them,
    or the ones whose lines end farthest from 0 (`ends` their values), in their list order */
export function fitLabels(ends: readonly number[], top: number, bottom: number, gap = 15): number[] {
  const room = Math.max(1, Math.floor((bottom - top) / gap) + 1), all = ends.map((_, k) => k);
  if (ends.length <= room) return all;
  return all.sort((a, b) => Math.abs(ends[b]) - Math.abs(ends[a]) || a - b).slice(0, room).sort((a, b) => a - b);
}
/** the line-end badges stacked so none covers another: each at its line's end, pushed down to `gap` px under the one
    above, the column kept inside top..bottom */
export function stackLabels(ys: readonly number[], top: number, bottom: number, gap = 15): number[] {
  const o = ys.map((y, k) => ({ y, k })).sort((a, b) => a.y - b.y || a.k - b.k), out = new Array(ys.length).fill(0);
  let last = -Infinity;
  for (const t of o) { t.y = Math.max(t.y, last + gap, top); last = t.y }
  let next = Infinity;                                   // then up from the bottom: only the badges pushed past it move
  for (let j = o.length - 1; j >= 0; j--) { o[j].y = Math.min(o[j].y, next - gap, bottom); next = o[j].y }
  for (const t of o) out[t.k] = t.y;
  return out;
}

/** Esc in the window (mockup v12): the first of these that holds is undone, one per press */
export type EscStep = 'cancel-pick' | 'close-menu' | 'clear-pick' | 'clear-lock' | null;
export const escStep = (s: { picking: boolean; menu: boolean; pick: boolean; lock: boolean }): EscStep =>
  s.picking ? 'cancel-pick' : s.menu ? 'close-menu' : s.pick ? 'clear-pick' : s.lock ? 'clear-lock' : null;

/** the weekdays after `last` (YYYY-MM-DD), `n` of them: the dates the axis writes in the room after the data */
export function weekdaysAfter(last: string, n: number): string[] {
  const out: string[] = [], d = new Date(last + 'T00:00:00Z');
  while (out.length < n) { d.setUTCDate(d.getUTCDate() + 1); const w = d.getUTCDay(); if (w && w < 6) out.push(d.toISOString().slice(0, 10)) }
  return out;
}
