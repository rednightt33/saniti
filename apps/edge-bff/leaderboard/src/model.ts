/* EXEC-LEADERBOARD: the page's pure computations (the unit tests' target, tests/model.test.ts), on the page's shapes
   (src/types.ts). The formulas are the prototype's calculation spec (verification/leaderboard/input/calculation-spec.md)
   with the user's decisions of 2026-12-07: every window counts broker sessions and ends at the broker date (decision 1,
   AUDIT D-01, D-09); a percentile needs at least 60 comparators of the previous 252 (decision 9); a non-regular history
   shorter than its window gives no figure, never a zero (D-20); a missing input gives null, never a made-up number. */
import type { NonReg, NRRow, Num, Series, Stock } from './types.ts';
import { fin } from './fmt.ts';
import { orderInTurn, orderRows, type SortKey } from '../../shared/table-sort.ts';
export type { SortKey };

/** the last index of `dates` (ascending) at or before `d`, or −1 */
export function endIdx(dates: string[], d: string): number {
  let lo = 0, hi = dates.length - 1, r = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (dates[m] <= d) { r = m; lo = m + 1 } else hi = m - 1 }
  return r;
}
/** the first index of `dates` at or after `d`, or dates.length */
export const startIdx = (dates: string[], d: string) => { const e = endIdx(dates, d); return e >= 0 && dates[e] === d ? e : e + 1 };
/** the sum of a[a0..a1] (a session without a value counts 0: no trade, no net); null when the window leaves the series,
    and null when no session of the window has a value (C1207-A05: a stock with no trade in the window has no figure, as
    the publisher's value_* and fnet_* of the same windows, never a made-up 0) */
export function sumRange(a: Num[] | undefined, a0: number, a1: number): Num {
  if (!a || a0 < 0 || a1 >= a.length || a1 < a0) return null;
  let s = 0, any = false;
  for (let i = a0; i <= a1; i++) { const v = a[i]; if (fin(v)) { s += v; any = true } }
  return any ? s : null;
}
/** a window's session range [a, E] on a date list (oldest first): the n sessions ending at the last date at or before
    `end`, or the Custom range from..to matched by date on this list (C1207-E01: a window is always found on the axis of
    the series it is applied to, never on another list's indexes); null when the window starts before the list (the
    series cannot answer it: the caller says why) or holds no session */
export function winOn(dates: string[], w: { n: number; end: string } | { from: string; to: string }): [number, number] | null {
  if ('from' in w) {
    if (!dates.length || w.from < dates[0]) return null;
    const a = startIdx(dates, w.from), E = endIdx(dates, w.to);
    return a <= E ? [a, E] : null;
  }
  const E = endIdx(dates, w.end), a = E - w.n + 1;
  return a >= 0 && w.n > 0 ? [a, E] : null;
}
/** the sum of the n sessions ending at E */
export const winSum = (a: Num[] | undefined, E: number, n: number): Num => sumRange(a, E - n + 1, E);
/** the sessions of [a0, a1] in which the value was above zero (a net buyer) */
export function buyDays(a: Num[] | undefined, a0: number, a1: number): number | null {
  if (!a || a0 < 0 || a1 >= a.length) return null;
  let k = 0; for (let i = a0; i <= a1; i++) if (fin(a[i]) && (a[i] as number) > 0) k++;
  return k;
}
export const sellDays = (a: Num[] | undefined, a0: number, a1: number): number | null => {
  if (!a || a0 < 0 || a1 >= a.length) return null;
  let k = 0; for (let i = a0; i <= a1; i++) if (fin(a[i]) && (a[i] as number) < 0) k++;
  return k;
};
/** sessions in a row with the same sign up to E (+ buying, − selling; 0 when E is flat or has no trade) */
export function streak(a: Num[] | undefined, E: number): number {
  if (!a || E < 0 || E >= a.length || !fin(a[E]) || a[E] === 0) return 0;
  const sg = Math.sign(a[E] as number); let k = 0;
  for (let i = E; i >= 0 && fin(a[i]) && Math.sign(a[i] as number) === sg; i--) k++;
  return k * sg;
}
/** the sum of the n sessions ending at E when every one has a value, else null (a window over a session the stock did not
    trade is no comparator: the publisher's and the worker's z-score rule, LEADERBOARD_FORMULAS.md 2.6) */
export function fullSum(a: Num[], E: number, n: number): Num {
  if (E - n + 1 < 0 || E >= a.length) return null;
  let s = 0;
  for (let i = E - n + 1; i <= E; i++) { const v = a[i]; if (!fin(v)) return null; s += v }
  return s;
}
/** the share (0–100) of the previous `back` same-length window sums that lie strictly below the window of n sessions
    ending at E (calculation-spec: "jumlah pembanding < now ÷ banyaknya × 100"); a window with a session without a value
    is skipped, as in the publisher's and the worker's zscore (leaderboard.py, leaderboard.ts); null under `min`
    comparators */
export function pctlOwn(a: Num[] | undefined, E: number, n: number, min = 60, back = 252): Num {
  if (!a) return null;
  const now = fullSum(a, E, n); if (!fin(now)) return null;
  let below = 0, cnt = 0;
  for (let j = E - 1; j >= E - back && j - n + 1 >= 0; j--) { const v = fullSum(a, j, n); if (fin(v)) { cnt++; if (v < now) below++ } }
  return cnt >= min ? (below / cnt) * 100 : null;
}
/** the same on a series of sums kept as numbers (a market or sector series) */
export const pctlSeries = (a: Num[], E: number, n: number, min = 60, back = 252) => pctlOwn(a, E, n, min, back);

/** net ÷ value traded (%): the window's net against the 20-session average value × the sessions */
export const netPerValue = (net: Num, size: Num, n: number): Num => (fin(net) && fin(size) && size > 0 && n > 0 ? (net / (size * n)) * 100 : null);

/* ---------------- the universe ---------------- */
export interface Uni { sec: string[]; ind: string[]; idx: string[] }
export const uniEmpty = (u: Uni) => !u.sec.length && !u.ind.length && !u.idx.length;
/** whether a stock passes the liquidity cut (its 20-session average value above `gate`) */
export const liquid = (s: Stock, gate: number) => fin(s.size) && s.size > gate;
/** the Universe picks: within a group any pick, across groups every group (the prototype's rule) */
export function picked(s: Stock, u: Uni, members: Map<string, Set<string>>): boolean {
  if (u.sec.length && !u.sec.includes(s.sector)) return false;
  if (u.ind.length && !(s.industry && u.ind.includes(s.industry))) return false;
  if (u.idx.length && !u.idx.some(k => members.get(k)?.has(s.t))) return false;
  return true;
}

/* ---------------- ranks ---------------- */
export interface Ranked<T> { t: string; v: number; x: T }
/** the `n` largest above `cut` (highest first) and the `n` smallest below it (lowest first); ties by ticker */
export function sides<T>(rows: Ranked<T>[], n: number, cut = 0): [Ranked<T>[], Ranked<T>[]] {
  const up = rows.filter(r => r.v > cut).sort((a, b) => b.v - a.v || (a.t < b.t ? -1 : 1)).slice(0, n);
  const dn = rows.filter(r => r.v < cut).sort((a, b) => a.v - b.v || (a.t < b.t ? -1 : 1)).slice(0, n);
  return [up, dn];
}
/** every row ranked from the highest to the lowest (the window's rank chart) */
export const ranked = <T>(rows: Ranked<T>[]) => rows.slice().sort((a, b) => b.v - a.v || (a.t < b.t ? -1 : 1));

/** the FL24 level of a top-3 score */
export const tbLevel = (v: Num): 'bigAcc' | 'acc' | 'neu' | 'dist' | 'bigDist' | null =>
  !fin(v) ? null : v >= 10 ? 'bigAcc' : v >= 6 ? 'acc' : v <= -10 ? 'bigDist' : v <= -6 ? 'dist' : 'neu';

/** f5: the score CR3 − 3/k of every stock with k ≥ 10, and its percentile within its buyer-count group (five groups of
    equal size by k; the prototype's F5W); null in a group of fewer than F5_PCTL_MIN stocks (a rank among one to four says
    nothing; UD950, the user 2026-12-27) */
export const F5_PCTL_MIN = 5;
export function f5Scores(items: { t: string; k: Num; cr3: Num }[]): Map<string, { e: number; k: number; cr3: number; p: Num }> {
  const out = new Map<string, { e: number; k: number; cr3: number; p: Num }>();
  const ok = items.filter(x => fin(x.k) && fin(x.cr3) && (x.k as number) >= 10).map(x => ({ t: x.t, k: x.k as number, cr3: x.cr3 as number, e: (x.cr3 as number) - 3 / (x.k as number) }));
  ok.sort((a, b) => a.k - b.k || (a.t < b.t ? -1 : 1));
  const G = 5;
  for (let g = 0; g < G; g++) {
    const m = ok.filter((_, i) => Math.min(G - 1, Math.floor((i / ok.length) * G)) === g).sort((a, b) => a.e - b.e);
    m.forEach((x, i) => out.set(x.t, { e: x.e, k: x.k, cr3: x.cr3, p: m.length >= F5_PCTL_MIN ? (i / (m.length - 1)) * 100 : null }));
  }
  return out;
}

/* ---------------- the treemap (the Overview's squarify) ---------------- */
export interface Rect { i: number; x: number; y: number; w: number; h: number }
export function squarify(vals: number[], x: number, y: number, w: number, h: number): Rect[] {
  const items = vals.map((v, i) => ({ i, v: Math.max(0, v) })).filter(o => o.v > 0);
  const total = items.reduce((s, o) => s + o.v, 0), out: Rect[] = [];
  if (!total || w <= 0 || h <= 0) return out;
  const scale = (w * h) / total;
  let rest = items.map(o => ({ ...o, a: o.v * scale })), X = x, Y = y, Wd = w, Ht = h;
  const worst = (row: { a: number }[], side: number) => {
    const s = row.reduce((t, o) => t + o.a, 0), mx = Math.max(...row.map(o => o.a)), mn = Math.min(...row.map(o => o.a));
    return Math.max((side * side * mx) / (s * s), (s * s) / (side * side * mn));
  };
  while (rest.length) {
    const side = Math.min(Wd, Ht); let row = [rest[0]], k = 1;
    while (k < rest.length && worst([...row, rest[k]], side) <= worst(row, side)) { row.push(rest[k]); k++ }
    const s = row.reduce((t, o) => t + o.a, 0);
    if (Wd >= Ht) { const cw = s / Ht; let cy = Y; for (const o of row) { const ch = o.a / cw; out.push({ i: o.i, x: X, y: cy, w: cw, h: ch }); cy += ch } X += cw; Wd -= cw }
    else { const rh = s / Wd; let cx = X; for (const o of row) { const cw = o.a / rh; out.push({ i: o.i, x: cx, y: Y, w: cw, h: rh }); cx += cw } Y += rh; Ht -= rh }
    rest = rest.slice(k);
  }
  return out;
}

/* ---------------- the non-regular rows ---------------- */
export interface NRFilter { board: 'all' | 'nego' | 'cash'; brokers: string[]; cls: string; clsOf: Map<string, string> }
/** a row counts for the board, and for a broker pick or a class when its buyer or its seller is in it (the prototype's
    rule, LB-I14, LB-I15) */
export function nrKeep(r: NRRow, f: NRFilter): boolean {
  if (f.board !== 'all' && r.board !== f.board) return false;
  if (f.brokers.length && !r.buyers.concat(r.sellers).some(x => f.brokers.includes(x.b))) return false;
  if (f.cls !== 'all' && !r.buyers.concat(r.sellers).some(x => f.clsOf.get(x.b) === f.cls)) return false;
  return true;
}
/** the picked brokers' own part of a row: the larger of what they bought and what they sold in it (a broker that crossed
    its clients' block bought and sold the same shares: once), and what their foreign clients bought and sold. The whole row
    counted before (ERRORS M1097: BBCA's Rp 78.7B stood as BB's, which traded Rp 294,000 in it). Without a pick or a class
    the row stays as it is */
export function nrOwn(r: NRRow, f: NRFilter): NRRow {
  if (!f.brokers.length && f.cls === 'all') return r;
  const mine = (x: { b: string }) => (!f.brokers.length || f.brokers.includes(x.b)) && (f.cls === 'all' || f.clsOf.get(x.b) === f.cls);
  const sum = (xs: NRRow['buyers'], foreign = false) => xs.reduce((a, x) => a + (mine(x) && (!foreign || x.f === 'F') && fin(x.v) ? x.v : 0), 0);
  return { ...r, own: { v: Math.max(sum(r.buyers), sum(r.sellers)), fb: sum(r.buyers, true), fs: sum(r.sellers, true) } };
}
/** a row's value as the figures count it */
export const nrVal = (r: NRRow): number => r.own?.v ?? r.v;
/** `all`: every broker's value of the same rows, the base of a share of the stock's whole value */
export interface NRStock { t: string; v: number; all: number; rows: number; nego: number; cash: number; premV: number; premOk: boolean; shares: number; pxOk: boolean; fb: number; fs: number; fOk: boolean }
/** per stock over a set of rows: the value, the value-weighted premium (null when a row lacks one, calculation-spec), the
    value-weighted price (Σ value ÷ Σ value/price), the foreign gross buy and sell */
export function nrPerStock(rows: NRRow[]): Map<string, NRStock> {
  const m = new Map<string, NRStock>();
  for (const r of rows) {
    let o = m.get(r.t);
    if (!o) m.set(r.t, (o = { t: r.t, v: 0, all: 0, rows: 0, nego: 0, cash: 0, premV: 0, premOk: true, shares: 0, pxOk: true, fb: 0, fs: 0, fOk: true }));
    const v = nrVal(r), fb = r.own ? r.own.fb : r.fb, fs = r.own ? r.own.fs : r.fs;
    o.v += v; o.all += r.v; o.rows++; if (r.board === 'nego') o.nego += v; else o.cash += v;
    if (fin(r.prem)) o.premV += r.prem * v; else o.premOk = false;
    if (fin(r.px) && r.px > 0) o.shares += v / r.px; else o.pxOk = false;
    if (fin(fb) && fin(fs)) { o.fb += fb; o.fs += fs } else o.fOk = false;
  }
  return m;
}
export const nrPrem = (o: NRStock): Num => (o.premOk && o.v > 0 ? o.premV / o.v : null);
export const nrPx = (o: NRStock): Num => (o.pxOk && o.shares > 0 ? o.v / o.shares : null);
export const nrFNet = (o: NRStock): Num => (o.fOk ? o.fb - o.fs : null);
/** Nego and Cash value per session of `sessions` (rows on other dates are left out) */
export function nrPerSession(rows: NRRow[], sessions: string[]): { nego: number[]; cash: number[] } {
  const ix = new Map(sessions.map((d, i) => [d, i])), nego = sessions.map(() => 0), cash = sessions.map(() => 0);
  for (const r of rows) { const i = ix.get(r.d); if (i === undefined) continue; if (r.board === 'nego') nego[i] += nrVal(r); else cash[i] += nrVal(r) }
  return { nego, cash };
}
/** the Nego and Cash value per session of `sessions` for a board: the recent file's market series, or the rows' sums
    (the full file); both give the same numbers (CONTRACT.md 3.1, tests/split.test.ts) */
export function nrMarket(nr: NonReg, board: 'all' | 'nego' | 'cash'): { nego: number[]; cash: number[] } {
  const zero = () => nr.sessions.map(() => 0);
  if (nr.market) return { nego: board === 'cash' ? zero() : nr.market.nego.slice(), cash: board === 'nego' ? zero() : nr.market.cash.slice() };
  return nrPerSession(nr.rows.filter(r => board === 'all' || r.board === board), nr.sessions);
}
/** each stock's non-regular value per session of `sessions` for a board: the recent file's daily series, or the rows' sums */
export function nrStockSeries(nr: NonReg, tickers: Iterable<string>, board: 'all' | 'nego' | 'cash'): Map<string, number[]> {
  const out = new Map<string, number[]>(), want = new Set(tickers);
  if (nr.daily) {
    for (const t of want) {
      const a = nr.sessions.map(() => 0);
      for (const b of ['nego', 'cash'] as const) { if (board !== 'all' && board !== b) continue; const x = nr.daily[b].get(t); if (x) x.forEach((v, i) => { a[i] += v }) }
      out.set(t, a);
    }
    return out;
  }
  const at = new Map(nr.sessions.map((d, i) => [d, i]));
  for (const t of want) out.set(t, nr.sessions.map(() => 0));
  for (const r of nr.rows) { if (!want.has(r.t) || (board !== 'all' && r.board !== board)) continue; const i = at.get(r.d); if (i !== undefined) (out.get(r.t) as number[])[i] += r.v }
  return out;
}
/** b3: the stock's value in the window of n sessions ending at E against the mean of its previous `back` same-length
    window sums; null when the history (from index `first`) is shorter than back + n sessions (D-20) */
export function ownAvgRatio(perSession: number[], E: number, n: number, first: number, back = 252): Num {
  if (E - n + 1 - back < first) return null;
  const now = winSum(perSession, E, n) as number;
  let s = 0, c = 0;
  for (let j = E - 1; j >= E - back; j--) { s += winSum(perSession, j, n) as number; c++ }
  const avg = s / c;
  return avg > 0 ? now / avg : null;
}

/* ---------------- tables ---------------- */
/* The header sort is EDGE's one rule (shared/table-sort.ts, UI_TABLES_LAYOUT.md T9; EXEC-UI-CONSISTENCY decision 1A):
   table.ts takes its click rule, its mark and its note from there. The page keeps only the row order of its own rows,
   which read their figures through a getter and keep a row without a figure last whatever the direction. */
/** rows in the order of the keys (up to three): numbers and text, nulls last whatever the direction; `own` = the table's own
    order, its keys in turn (orderInTurn), not the reader's added ranks */
export function multiSort<T>(rows: T[], keys: SortKey[], get: (r: T, k: string) => number | string | null | undefined, own = false): T[] {
  if (!keys.length) return rows;
  return (own ? orderInTurn : orderRows)(rows, keys, (a, b, { k, dir }) => {
    const x = get(a, k), y = get(b, k), xn = x === null || x === undefined || (typeof x === 'number' && !Number.isFinite(x)), yn = y === null || y === undefined || (typeof y === 'number' && !Number.isFinite(y));
    if (xn || yn) return xn && yn ? 0 : xn ? 1 : -1;
    return (typeof x === 'string' ? x.localeCompare(String(y)) : (x as number) - (y as number)) * dir;
  });
}
/** the search of a table: ticker or name contains the query (case-insensitive) */
export const matches = (q: string, ...texts: (string | null | undefined)[]) => !q || texts.some(t => (t ?? '').toUpperCase().includes(q.trim().toUpperCase()));

/** the rows a scrolled view shows, [first, last) (as the Broker P&L page's vSpan/vWindow) */
export function vRange(scrollTop: number, viewH: number, rowH: number, n: number, over = 20): [number, number] {
  const f = Math.max(0, Math.floor(scrollTop / rowH) - over), l = Math.min(n, Math.ceil((scrollTop + viewH) / rowH) + over);
  return [f, Math.max(f, l)];
}

/** the dates of the Custom range snapped to sessions: an end on a non-session goes to the session before, a start to the
    session after; a start after the end moves to the session before the end (fixed true) */
export function snapRange(dates: string[], from: string, to: string): { a: number; b: number; fixed: boolean } {
  let b = endIdx(dates, to); if (b < 0) b = 0;
  let a = startIdx(dates, from); let fixed = false;
  if (a > b) { a = Math.max(0, b - 1); fixed = true }
  return { a, b, fixed };
}
/** the series of a group for a stock, aligned to `dates` (a different date list is matched by date, never by position:
    D-01) */
export function aligned(src: Series, t: string, dates: string[], sign = 1): Num[] | undefined {
  const a = src.byT.get(t); if (!a) return undefined;
  if (src.dates === dates || (src.dates.length === dates.length && src.dates[0] === dates[0] && src.dates[src.dates.length - 1] === dates[dates.length - 1]))
    return sign === 1 ? a : a.map(v => (fin(v) ? -v : v));
  const ix = new Map(src.dates.map((d, i) => [d, i]));
  return dates.map(d => { const i = ix.get(d); const v = i === undefined ? null : a[i]; return fin(v) ? v * sign : null });
}
