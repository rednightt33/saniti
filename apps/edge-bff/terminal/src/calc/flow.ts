/* ==========================================================================
   Flow indicators FL01-FL39 of the EDGE terminal (EXEC-TERMINAL-FLOW-IND, user go 2026-10-30).
   Pure calculations, no DOM, like calc/indicators.ts: `FLOW[id](ctx, params)` returns `{ output: (number|null)[] }`
   aligned with the chart's candles (null = no value; a candle without broker data is never 0).

   Contract: verification/terminal_api/flow_indicators/FLOW_INDICATORS_SPEC.xlsx (names, parameters, defaults: the
   generated registry src/data/flowRegistry.json) and FORMULAS.md next to it (every formula and the shared conventions:
   filter, window, ratio and null rules, Top-N cohort, bandar, mid-rank percentile). Checked against an independent
   recomputation from Feature 05 (verification/terminal_api/flow_indicators/oracle/).

   One shape of raw data for every caller (FlowRows): the published broker rows with the candle they belong to. The
   Terminal builds it in its worker (data/worker.ts flowRows); the Screener and the Backtest can build the same from
   backtest/src/core/datafile.ts brokerRows, so the three show the same numbers.
   ========================================================================== */

import REG from '../data/flowRegistry.json' with { type: 'json' };
import { sma } from './indicators';
import { blockSpikes } from './edgeIndicators';
import { fdQuadrant, fdShown } from './fd';
import { InvPick, LIST_MAX, closeReturn } from './invPick';
import { GROUPS, TYPE_INVESTORS, listOfParams, parseEntry, parseList, typedInvestors, type PickEntry } from '../../../shared/broker-entries';

export type Num = number | null;
export type Series = Num[];
export type FlowParams = Record<string, any>;
export type FlowOut = Record<string, Series>;

export const BOARDS = ['Regular', 'Nego', 'Cash'] as const;
export const INVESTORS = ['Foreign', 'Domestic'] as const;

/** The broker rows of one ticker, columnar. bf/sf NaN = the source has no transaction count for the row. */
export interface FlowRows {
  n: number;                // rows
  N: number;                // candles
  t: Int32Array;            // the row's candle
  b: Uint16Array;           // index into brokers
  inv: Uint8Array;          // index into INVESTORS
  brd: Uint8Array;          // index into BOARDS
  bv: Float64Array; sv: Float64Array; bl: Float64Array; sl: Float64Array; bf: Float64Array; sf: Float64Array;
  brokers: string[];
  has: Uint8Array;          // 1 when the candle has at least one broker row
}
export interface InsiderRow { t: number; value: number }  // candle, signed value (BUY +, SELL -)
/** EXEC-TRADE-FLOW-IND: a stock's trade flow per candle (the published dataset `trade_flow`: the Regular board's trades of
    the whole day split by the side whose order came last, the aggressive buys and the aggressive sells), each measure
    added over the candle's sessions: Rupiah (bv, sv), lots (bl, sl) and trades (bf, sf; NaN where the source has no
    count). has[t] = 1 on a candle with a published row; a candle without one is never read as 0. */
export interface TradeFlow { has: Uint8Array; bv: Float64Array; sv: Float64Array; bl: Float64Array; sl: Float64Array; bf: Float64Array; sf: Float64Array }
/** TradeFlow from plain day rows (tests, and callers with row objects). `candleOf` maps a date to its candle (or -1);
    the rows of one candle are added. */
export function tradeFlow(rows: { d: string; bv: number; sv: number; bl: number; sl: number; bf?: number | null; sf?: number | null }[], N: number, candleOf: (d: string) => number): TradeFlow {
  const T: TradeFlow = { has:new Uint8Array(N), bv:new Float64Array(N), sv:new Float64Array(N), bl:new Float64Array(N), sl:new Float64Array(N), bf:new Float64Array(N), sf:new Float64Array(N) };
  for (const r of rows) {
    const t = candleOf(r.d); if (t < 0 || t >= N) continue;
    T.has[t] = 1; T.bv[t] += r.bv || 0; T.sv[t] += r.sv || 0; T.bl[t] += r.bl || 0; T.sl[t] += r.sl || 0;
    T.bf[t] += r.bf == null ? NaN : r.bf; T.sf[t] += r.sf == null ? NaN : r.sf;
  }
  return T;
}
export interface FlowContext {
  rows: FlowRows;
  dates: string[];          // the candles' first session dates
  close: Series;
  /** the close of the candle before the first one, for a caller whose candles are a window cut from a longer history (the
      Screener); absent: the first candle is the first there is. A value that reads the close before a candle asks
      closeBefore (below), never close[t - 1]: at a window's first candle that is a missing close, told as "no change"
      (ERRORS M1404) */
  before?: Num;
  volume: Series;
  insider: InsiderRow[];
  classification: Record<string, string>;  // broker code -> Institutional-heavy | Retail-heavy | Mixed | Niche
  index?: boolean;          // EXEC-IHSG-FLOW: the rows are an index's market aggregate (FL28 reads them, not the volume)
  trade?: TradeFlow | null; // EXEC-TRADE-FLOW-IND: the stock's trade flow on the candles (absent or null: not loaded, or none published)
}

/** the close of the candle before t: the caller's own when t is the first candle of its window */
export const closeBefore = (c: Pick<FlowContext, 'close' | 'before'>, t: number): Num => t > 0 ? c.close[t - 1] ?? null : c.before ?? null;

const BOARD_INDEX: Record<string, number> = { Regular:0, Nego:1, Cash:2, Tunai:2 };
const INVESTOR_INDEX: Record<string, number> = { Foreign:0, Domestic:1 };
export const boardIndex = (m: string) => BOARD_INDEX[m] ?? (/nego/i.test(m) ? 1 : /cash|tunai/i.test(m) ? 2 : 0);
export const investorIndex = (i: string) => INVESTOR_INDEX[i] ?? 1;

/** FlowRows from plain rows (tests, and callers with row objects). `candleOf` maps a date to its candle (or -1). */
export function flowRows(rows: { d: string; b: string; i: string; m: string; bv: number; sv: number; bl: number; sl: number; bf?: number | null; sf?: number | null }[],
  N: number, candleOf: (d: string) => number): FlowRows {
  const keep = rows.filter(r => candleOf(r.d) >= 0), n = keep.length, brokers = [...new Set(keep.map(r => r.b))].sort();
  const at = new Map(brokers.map((b, k) => [b, k]));
  const out: FlowRows = { n, N, t:new Int32Array(n), b:new Uint16Array(n), inv:new Uint8Array(n), brd:new Uint8Array(n),
    bv:new Float64Array(n), sv:new Float64Array(n), bl:new Float64Array(n), sl:new Float64Array(n), bf:new Float64Array(n), sf:new Float64Array(n),
    brokers, has:new Uint8Array(N) };
  keep.forEach((r, k) => {
    const t = candleOf(r.d);
    out.t[k] = t; out.b[k] = at.get(r.b)!; out.inv[k] = investorIndex(r.i); out.brd[k] = boardIndex(r.m);
    out.bv[k] = r.bv || 0; out.sv[k] = r.sv || 0; out.bl[k] = r.bl || 0; out.sl[k] = r.sl || 0;
    out.bf[k] = r.bf == null ? NaN : r.bf; out.sf[k] = r.sf == null ? NaN : r.sf;
    out.has[t] = 1;
  });
  return out;
}

/* ---- per-filter grid: per broker prefix sums over the candles (a window sum is two lookups) ----
   A prefix difference P[t+1] - P[a] carries the rounding of the cumulative total, not of the window: on a measure with
   fractions (lots: odd lots, and lots adjusted for corporate actions such as BRPT 2016) a broker's running total of
   1e8 lots leaves about 1e-8 lot of noise in a one-candle sum (BBCA 0.26 lot read as 0.2599999905, checked against the
   oracle 2026-10-30). So a measure keeps a second, compensated array (`lo`, the running rounding error) whenever its
   cells are not all integers or its total passes 2^53; the window sum is then exact to the last digit. Whole-number
   measures below 2^53 (rupiah, transaction counts on today's data) need no second array: their prefix sums are exact. */
const MEASURES = ['bv', 'sv', 'bl', 'sl', 'bf', 'sf'] as const;
type Measure = typeof MEASURES[number];
type Col = Measure | 'miss';                     // miss: rows without bf/sf
interface Grid {
  R: FlowRows; B: number; N: number;
  keep: Int32Array;                              // the rows that pass the filter
  pre: Partial<Record<Col, Float64Array>>;       // per broker prefix over candles: [b * (N + 1) + t + 1]
  lo: Partial<Record<Col, Float64Array>>;        // its compensation, when the measure needs one
  tot: Partial<Record<Col, Float64Array>>;       // all brokers prefix: [t + 1]
  totLo: Partial<Record<Col, Float64Array>>;
  cohorts: Map<string, Map<number, number[]>>;   // cohorts by rule, then by window (cohort)
  /* EXEC-FL-UPDATE: the boards and investors it was built for, and the grids of one investor type on the same boards
     (a member of a typed list reads its own type: memberGrid) */
  boards: readonly string[] | null; investors: string[];
  subs: (Grid | undefined)[];
}
/* a few filters per ticker are in use at once (up to about 15 MB each on the largest tickers, only the measures an
   indicator reads are built): the last GRIDS are kept */
const GRIDS = 4;
const gridCache = new WeakMap<FlowRows, Map<string, Grid>>();

/** running sums of `arr` in place over [o+1 .. o+n]; with `lo`, compensated (TwoSum) so hi + lo is the exact sum */
function runSum(arr: Float64Array, lo: Float64Array | undefined, o: number, n: number) {
  if (!lo) { for (let t = o + 1; t <= o + n; t++) arr[t] += arr[t - 1]; return }
  let hi = 0, err = 0;
  for (let t = o + 1; t <= o + n; t++) {
    const x = arr[t], s = hi + x, bb = s - hi;
    err += (hi - (s - bb)) + (x - bb); hi = s;
    arr[t] = hi; lo[t] = err;
  }
}
/** hi[j] + lo[j] - (hi[i] + lo[i]), exact before the final rounding */
function diff(hi: Float64Array, lo: Float64Array | undefined, j: number, i: number): number {
  const a = hi[j], b = hi[i], s = a - b;
  if (!lo) return s;
  const bb = s - a, e = (a - (s - bb)) + (-b - bb);
  return s + (e + (lo[j] - lo[i]));
}

function grid(R: FlowRows, boards: readonly string[] | null, investors: readonly string[] | null): Grid {
  const bs = new Set((boards ?? BOARDS).map(boardIndex)), is = new Set((investors ?? INVESTORS).map(investorIndex));
  const key = [...bs].sort().join() + '|' + [...is].sort().join();
  let per = gridCache.get(R); if (!per) gridCache.set(R, per = new Map());
  const hit = per.get(key); if (hit) { per.delete(key); per.set(key, hit); return hit }
  const okB = [0, 1, 2].map(x => bs.has(x)), okI = [0, 1].map(x => is.has(x)), keep = new Int32Array(R.n);
  let n = 0;
  for (let k = 0; k < R.n; k++) if (okB[R.brd[k]] && okI[R.inv[k]]) keep[n++] = k;
  const g: Grid = { R, B:R.brokers.length, N:R.N, keep:keep.slice(0, n), pre:{}, lo:{}, tot:{}, totLo:{}, cohorts:new Map(),
    boards, investors:INVESTORS.filter((_, i) => is.has(i)), subs:[] };
  per.set(key, g);
  while (per.size > GRIDS) per.delete(per.keys().next().value!);
  return g;
}
/** build measure m of a grid on first use: cell sums (slot t + 1), then running sums per broker and over all brokers */
function build(g: Grid, m: Col): Float64Array {
  const { R, B, N, keep } = g, stride = N + 1, arr = new Float64Array(B * stride), t2 = new Float64Array(stride);
  const { t, b, bf, sf } = R, col = m === 'miss' ? null : R[m], counts = m === 'bf' || m === 'sf';
  for (let j = 0; j < keep.length; j++) {
    const k = keep[j], at = b[k] * stride + t[k] + 1, gap = Number.isNaN(bf[k]) || Number.isNaN(sf[k]);
    if (!col) { if (gap) arr[at] += 1 }
    else if (!counts || !gap) arr[at] += col[k];
  }
  let exact = true, sum = 0;
  for (let j = 0; j < arr.length; j++) { const x = arr[j]; if (x) { if (exact && !Number.isInteger(x)) exact = false; sum += Math.abs(x) } }
  for (let k = 0; k < B; k++) { const o = k * stride; for (let i = 1; i <= N; i++) t2[i] += arr[o + i] }
  const lo = !exact || sum >= 2 ** 53 ? new Float64Array(B * stride) : undefined, totLo = lo ? new Float64Array(stride) : undefined;
  for (let k = 0; k < B; k++) runSum(arr, lo, k * stride, N);
  runSum(t2, totLo, 0, N);
  g.pre[m] = arr; g.tot[m] = t2; g.lo[m] = lo; g.totLo[m] = totLo;
  return arr;
}
/* EXEC-FL-UPDATE F1 (UD267 = A, UD268 = B): a member of a typed broker list ("AK:F") reads only the trades of its own
   investor type. Its grid is the indicator's grid (whose investors are the types the list holds, the market totals'
   too) when the member holds all of them, else the grid of its one type on the same boards. A member is one number: the
   broker's index, plus B x k for the grid of investor k + 1 (k = 0 Foreign, 1 Domestic), so a cohort stays a list of
   numbers and every sum over it (cw, cc, cmiss, hhi, netOf) reads each member from its own grid. */
const memberCode = (g: Grid, b: number, type: readonly string[]) =>
  type.length === g.investors.length ? b : b + g.B * (1 + INVESTORS.indexOf(type[0] as typeof INVESTORS[number]));
function memberGrid(g: Grid, k: number): Grid {
  return g.subs[k] ??= grid(g.R, g.boards, [INVESTORS[k - 1]]);
}
/** sum of measure m of broker b (or a typed list's member) over candles a..t (inclusive) */
const bw = (g: Grid, m: Col, b: number, a: number, t: number): number => {
  if (b >= g.B) return bw(memberGrid(g, Math.floor(b / g.B)), m, b % g.B, a, t);
  const o = b * (g.N + 1), hi = g.pre[m] ?? build(g, m);
  return diff(hi, g.lo[m], o + t + 1, o + a);
};
/** sum over every broker of measure m over candles a..t */
const aw = (g: Grid, m: Col, a: number, t: number) => {
  if (!g.tot[m]) build(g, m);
  return diff(g.tot[m]!, g.totLo[m], t + 1, a);
};

const div = (a: number, b: number): Num => b !== 0 && Number.isFinite(a) && Number.isFinite(b) ? a / b : null;
const firsts = new WeakMap<FlowRows, number>();
const firstData = (R: FlowRows) => {
  let f = firsts.get(R);
  if (f === undefined) { f = R.N; for (let t = 0; t < R.N; t++) if (R.has[t]) { f = t; break } firsts.set(R, f) }
  return f;
};
const lastData = (R: FlowRows) => { for (let t = R.N - 1; t >= 0; t--) if (R.has[t]) return t; return -1 };
/** the window a..t of length W ending at t, or null when t has no data or the window starts before the first data */
function win(R: FlowRows, t: number, W: number): number | null {
  const a = t - W + 1;
  return R.has[t] && W >= 1 && a >= firstData(R) ? a : null;
}
const series = (N: number): Series => new Array(N).fill(null);
const int = (v: any, d: number) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= 1 ? n : d };

/* ---- a figure against the user's threshold ----
   The figures are computed in floating point from exact data, so a value that equals the threshold exactly can land a
   hair either side of it (DAYA 2025-10-02: 1000 -> 1030 is a 3% move, computed 3.0000000000000027, which failed
   "move <= 3%"; checked against the oracle 2026-10-30). A difference below 1e-12 of the larger magnitude is equality,
   so ">=" and "<=" hold and ">" does not. A threshold of 0 stays exact. */
const near = (x: number, th: number) => Math.abs(x - th) <= 1e-12 * Math.max(Math.abs(x), Math.abs(th));
export const atLeast = (x: number, th: number) => x >= th || near(x, th);
export const atMost = (x: number, th: number) => x <= th || near(x, th);
export const above = (x: number, th: number) => x > th && !near(x, th);

/* ---- cohorts ---- */
const SCORE: Record<string, (g: Grid, b: number, a: number, t: number) => number> = {
  net_buy:(g, b, a, t) => bw(g, 'bv', b, a, t) - bw(g, 'sv', b, a, t),
  gross_buy:(g, b, a, t) => bw(g, 'bv', b, a, t),
  net_sell:(g, b, a, t) => bw(g, 'sv', b, a, t) - bw(g, 'bv', b, a, t),
  gross_sell:(g, b, a, t) => bw(g, 'sv', b, a, t),
  gross_buy_lots:(g, b, a, t) => bw(g, 'bl', b, a, t),
};
/* EXEC-TERMINAL-IND-EDIT K1, K2, R1 (user 2026-11-05: "C diperluas ke FL01–FL05", "Pakai R1", "Ok untuk kelompok A"): on an
   indicator with a Side (FL01-FL05, FL08, FL13, FL14, FL33) Rank says how brokers are ranked (Net or Gross) and the side
   says which ones: the Buy line is the top N buyers by net or gross buy, the Sell line the top N sellers by net or gross
   sell. A saved "net_sell" from before R1 reads as Net. Selected brokers and all brokers are the same on both sides. */
export const SIDE_RANKS = ['net_buy', 'gross_buy'] as const;
export function sideParams(p: FlowParams, side: 'buy' | 'sell'): FlowParams {
  const gross = p.rank === 'gross_buy' || p.rank === 'gross_sell';
  return { ...p, rank:side === 'buy' ? (gross ? 'gross_buy' : 'net_buy') : (gross ? 'gross_sell' : 'net_sell') };
}
/** the top `n` brokers by score over a..t (score > 0; ties by broker code). A selection, not a sort: N is small. */
function topBrokers(g: Grid, R: FlowRows, a: number, t: number, n: number, basis: string): number[] {
  const f = SCORE[basis] || SCORE.net_buy;
  return topOf(R, n, b => f(g, b, a, t));
}
/** the top `n` of score(b) over every broker (score > 0; ties by broker code) */
function topOf(R: FlowRows, n: number, score: (b: number) => number): number[] {
  const ids: number[] = [], sc: number[] = [];
  for (let b = 0; b < R.brokers.length; b++) {
    const s = score(b);
    if (!(s > 0) || ids.length === n && s <= sc[n - 1] && !(s === sc[n - 1] && R.brokers[b] < R.brokers[ids[n - 1]])) continue;
    let j = ids.length;
    while (j > 0 && (sc[j - 1] < s || sc[j - 1] === s && R.brokers[b] < R.brokers[ids[j - 1]])) j--;
    ids.splice(j, 0, b); sc.splice(j, 0, s);
    if (ids.length > n) { ids.pop(); sc.pop() }
  }
  return ids;
}
/** the cohort at t for window a..t: null = every broker. Kept per grid, so the parts of one indicator (FL09 reads four
    others) and a recompute with the same rule rank each window once. */
function cohort(g: Grid, R: FlowRows, p: FlowParams, a: number, t: number): number[] | null {
  const scope = p.scope ?? 'topn';
  if (scope === 'all') return null;
  const sel = scope === 'selected', key = sel ? 'sel|' + [...(p.brokers || [])].sort().join() : `top|${int(p.top, 3)}|${p.rank || 'net_buy'}`;
  let memo = g.cohorts.get(key); if (!memo) g.cohorts.set(key, memo = new Map());
  const at = sel ? -1 : a * (g.N + 1) + t;
  let C = memo.get(at);
  if (C === undefined) {
    if (sel) C = selectedMembers(g, R, p.brokers);
    else C = topBrokers(g, R, a, t, int(p.top, 3), p.rank || 'net_buy');
    memo.set(at, C);
  }
  return C;
}
/** The members of a chosen broker list in grid g: a legacy list (codes only) the brokers' indices, as before; a typed list
    each broker, or each broker of a group's classification, with its investor type (memberCode). A broker the rows do not
    have is no member (as before). */
function selectedMembers(g: Grid, R: FlowRows, list: unknown): number[] {
  const at = new Map(R.brokers.map((b, k) => [b, k])), out: number[] = [], seen = new Set<number>();
  const add = (code: string, e: PickEntry) => {
    const b = at.get(code); if (b === undefined) return;
    const m = e.type === null ? b : memberCode(g, b, TYPE_INVESTORS[e.type]);
    if (!seen.has(m)) { seen.add(m); out.push(m) }
  };
  for (const e of parseList(list)) {
    if (e.group) for (const code of Object.keys(ctxClass)) { if (ctxClass[code] === GROUPS[e.group].cls) add(code, e) }
    else add(e.code!, e);
  }
  return out.sort((x, y) => x - y);
}
/** the broker list an indicator's grid follows: the chosen brokers of a Selected scope, a list with no scope (FL23,
    FL52), FL57's chosen list (shared/broker-entries.ts, one rule with the Terminal's title, ERRORS M764) */
const listOf = listOfParams;
/** sum of measure m over the cohort and window */
const cw = (g: Grid, C: number[] | null, m: Measure, a: number, t: number) => C ? C.reduce((s, b) => s + bw(g, m, b, a, t), 0) : aw(g, m, a, t);
/** the cohort's rows in the window lack transaction counts */
const cmiss = (g: Grid, C: number[] | null, a: number, t: number) => (C ? C.reduce((s, b) => s + bw(g, 'miss', b, a, t), 0) : aw(g, 'miss', a, t)) > 0;
/** one candle's sum of measure m over the cohort */
const cc = (g: Grid, C: number[] | null, m: Measure, k: number) => C ? C.reduce((s, b) => s + bw(g, m, b, k, k), 0) : aw(g, m, k, k);

const boardOnly = (p: FlowParams) => grid0(p, true);
let ctxRows: FlowRows;                                    // set by each call (the functions below are synchronous)
let ctxClass: Record<string, string> = {};                // the call's broker classification (a typed list's groups)
/** the grid of p's boards and investors; with a typed broker list (EXEC-FL-UPDATE, UD268 = B) the investors are the types
    the list holds, not the Investor type row */
function grid0(p: FlowParams, boardsOnly = false) {
  return grid(ctxRows, p.boards ?? null, boardsOnly ? null : typedInvestors(listOf(p)) ?? p.investors ?? null);
}

/** For every candle: fn(window start, candle) when the window is valid, else null. */
function each(R: FlowRows, W: number, fn: (a: number, t: number) => Num): Series {
  const out = series(R.N);
  for (let t = 0; t < R.N; t++) { const a = win(R, t, W); if (a !== null) out[t] = fn(a, t) }
  return out;
}

/* ---- side indicators (FL01-FL05, FL13): Buy, Sell or Both ---- */
function sided(p: FlowParams, buy: () => Series, sell: () => Series): FlowOut {
  const side = p.side || 'buy';
  return side === 'both' ? { buy:buy(), sell:sell() } : side === 'sell' ? { sell:sell() } : { buy:buy() };
}
/** sided, each line with its own cohort (sideParams): the buyers for Buy, the sellers for Sell */
const mirrored = (p: FlowParams, one: (q: FlowParams, side: 'buy' | 'sell') => Series): FlowOut =>
  sided(p, () => one(sideParams(p, 'buy'), 'buy'), () => one(sideParams(p, 'sell'), 'sell'));

/* ---- percentile (mid-rank, prior-only) ---- */
export function percentile(x: Series, baseline: number): Series {
  const out = series(x.length);
  let first = -1;
  for (let t = 0; t < x.length; t++) if (x[t] !== null) { first = t; break }
  if (first < 0) return out;
  for (let t = 0; t < x.length; t++) {
    const v = x[t];
    if (v === null || t - baseline < first) continue;
    let lt = 0, eq = 0, n = 0;
    for (let k = t - baseline; k < t; k++) { const w = x[k]; if (w === null) continue; n++; if (w < v) lt++; else if (w === v) eq++ }
    if (n) out[t] = 100 * (lt + 0.5 * eq) / n;
  }
  return out;
}

/** mean and sample standard deviation (n - 1, as Feature_06 stddev_samp) of values in order; shared with the cards */
export function meanSd(h: number[]): { mean: number; sd: number } | null {
  if (h.length < 2) return null;
  let s = 0; for (const v of h) s += v;
  const mean = s / h.length; let q = 0; for (const v of h) q += (v - mean) ** 2;
  return { mean, sd:Math.sqrt(q / (h.length - 1)) };
}
/* ---- z-score (U1, user 2026-11-05): (x - mean) / sd of the same series' non-null values at the `baseline` candles before
   t (t excluded), ready as the percentile is; null with fewer than 2 values or no spread ---- */
export function zscore(x: Series, baseline: number): Series {
  const out = series(x.length);
  let first = -1;
  for (let t = 0; t < x.length; t++) if (x[t] !== null) { first = t; break }
  if (first < 0) return out;
  for (let t = 0; t < x.length; t++) {
    const v = x[t];
    if (v === null || t - baseline < first) continue;
    const h: number[] = []; for (let k = t - baseline; k < t; k++) { const w = x[k]; if (w !== null) h.push(w) }
    const m = meanSd(h);
    if (m && m.sd > 0) out[t] = (v - m.mean) / m.sd;
  }
  return out;
}

/** FL32 Activity Spike: the measure's buy and sell columns */
const SPIKE: Record<string, [Measure, Measure]> = { tx:['bf', 'sf'], value:['bv', 'sv'], lot:['bl', 'sl'] };
/** one side's spike: the measure today ÷ its mean over the baseline candles before (FL32, FL40) */
function spike(c: FlowContext, p: FlowParams, m: Measure): Series {
  const R = c.rows, g = grid0(p), bsl = int(p.baseline, 20), tx = m === 'bf' || m === 'sf';
  return each(R, bsl + 1, (a, t) => tx && aw(g, 'miss', a, t) > 0 ? null : div(aw(g, m, t, t), aw(g, m, a, t - 1) / bsl));
}
/** FL46's measure of one side's cohort over a..t: gross buy, gross sell, net buy (buy - sell) or net sell, in the unit */
const UNIT_COLS: Record<string, [Measure, Measure]> = { value:['bv', 'sv'], lot:['bl', 'sl'], tx:['bf', 'sf'] };
function ratioSide(c: FlowContext, p: FlowParams, pre: string) {
  const q: FlowParams = { scope:p[pre + 'scope'], brokers:p[pre + 'brokers'], top:p[pre + 'top'], rank:p[pre + 'rank'], boards:p[pre + 'boards'], investors:p[pre + 'investors'] };
  const g = grid0(q), [b, s] = UNIT_COLS[p.unit] || UNIT_COLS.value, m = p[pre + 'measure'] || 'gross_buy', tx = p.unit === 'tx';
  return { q, g, at:(a: number, t: number): Num => {
    const C = cohort(g, c.rows, q, a, t);
    if (tx && cmiss(g, C, a, t)) return null;
    const B = cw(g, C, b, a, t), S = cw(g, C, s, a, t);
    return m === 'gross_buy' ? B : m === 'gross_sell' ? S : m === 'net_buy' ? B - S : S - B;
  } };
}

/* ---- the indicators ---- */
type Fn = (ctx: FlowContext, p: FlowParams) => FlowOut;
const W = (p: FlowParams, d = 1) => int(p.window, d);

function sizeLot(ctx: FlowContext, p: FlowParams, side: 'buy' | 'sell'): Series {
  const R = ctx.rows, g = grid0(p), [l, f] = side === 'buy' ? ['bl', 'bf'] as const : ['sl', 'sf'] as const;
  return each(R, W(p), (a, t) => { const C = cohort(g, R, p, a, t); return cmiss(g, C, a, t) ? null : div(cw(g, C, l, a, t), cw(g, C, f, a, t)) });
}
function sizeVsMarket(ctx: FlowContext, p: FlowParams, side: 'buy' | 'sell'): Series {
  const R = ctx.rows, g = grid0(p), [l, f] = side === 'buy' ? ['bl', 'bf'] as const : ['sl', 'sf'] as const;
  return each(R, W(p), (a, t) => {
    const C = cohort(g, R, p, a, t);
    if (cmiss(g, C, a, t) || cmiss(g, null, a, t)) return null;
    const vs = div(cw(g, C, l, a, t), aw(g, l, a, t)), fs = div(cw(g, C, f, a, t), aw(g, f, a, t));
    return vs === null || fs === null ? null : div(vs, fs);
  });
}
function marketShare(ctx: FlowContext, p: FlowParams): Series {        // FL07
  const R = ctx.rows, g = grid0(p), d = p.denom === 'filter' ? g : boardOnly(p);
  return each(R, W(p), (a, t) => { const C = cohort(g, R, p, a, t), v = div(cw(g, C, 'bl', a, t), aw(d, 'bl', a, t)); return v === null ? null : 100 * v });
}
/** FL11 (and FL21's x): 100 × the cohort's net (or, FL21 to-do 10, its gross buy or gross sell) / TBV */
function flowTurnover(ctx: FlowContext, p: FlowParams): Series {
  const R = ctx.rows, g = grid0(p), d = p.denom === 'filter' ? g : boardOnly(p);
  const num = (C: number[] | null, a: number, t: number) => p.measure === 'gross_buy' ? cw(g, C, 'bv', a, t) : p.measure === 'gross_sell' ? cw(g, C, 'sv', a, t)
    : cw(g, C, 'bv', a, t) - cw(g, C, 'sv', a, t);
  return each(R, W(p), (a, t) => { const C = cohort(g, R, p, a, t), v = div(num(C, a, t), aw(d, 'bv', a, t)); return v === null ? null : 100 * v });
}
function imbalance(ctx: FlowContext, p: FlowParams): Series {          // FL10
  const R = ctx.rows, g = grid0(p);
  return each(R, W(p), (a, t) => { const C = cohort(g, R, p, a, t); if (cmiss(g, C, a, t)) return null; const bf = cw(g, C, 'bf', a, t), sf = cw(g, C, 'sf', a, t); return div(bf - sf, bf + sf) });
}
/** FL13 (EXEC-TERMINAL-IND-EDIT to-do 5, 6; user 2026-11-05 "Okay 1-1 ya. ini FL 13 selesai"): the sum of the squared
    shares of the cohort's brokers in one side's total (lots, or Rupiah with unit 'value'); the denominator is every broker;
    all brokers = the HHI of the side. The Top-N is ranked over the window and kept for it (Q3 "A"). */
function hhi(ctx: FlowContext, p: FlowParams, side: 'buy' | 'sell'): Series {
  const R = ctx.rows, g = grid0(p), m: Measure = p.unit === 'value' ? (side === 'buy' ? 'bv' : 'sv') : (side === 'buy' ? 'bl' : 'sl');
  return each(R, W(p), (a, t) => {
    const tot = aw(g, m, a, t); if (!tot) return null;
    const C = cohort(g, R, p, a, t);
    if (C && !C.length) return null;            // no member (no seller among the top N, no selected broker): no value, not 0
    let s = 0;
    if (C) for (const b of C) { const x = bw(g, m, b, a, t) / tot; s += x * x }
    else for (let b = 0; b < g.B; b++) { const x = bw(g, m, b, a, t) / tot; s += x * x }
    return s;
  });
}
/** each broker's net over a..t in Rupiah or (unit 'lot') in lots, its own sign (to-do 6, A4) */
const netOf = (g: Grid, p: FlowParams, b: number, a: number, t: number) =>
  p.unit === 'lot' ? bw(g, 'bl', b, a, t) - bw(g, 'sl', b, a, t) : bw(g, 'bv', b, a, t) - bw(g, 'sv', b, a, t);
/** U3 (user 2026-11-05): a Top-N share minus the even share N/k (k brokers on that side; N = the brokers taken), in points */
const evenShare = (p: FlowParams, taken: number, k: number) => p.even && k ? 100 * taken / k : 0;
/** bandar: the N largest net buyers and net sellers over a..t; [sum of buyers' net, sum of sellers' net (negative)] */
function bandar(g: Grid, R: FlowRows, a: number, t: number, n: number): [number, number] {
  const nets = new Float64Array(g.B);                    // each broker's net once, for both sides
  for (let b = 0; b < g.B; b++) nets[b] = bw(g, 'bv', b, a, t) - bw(g, 'sv', b, a, t);
  const buy = topOf(R, n, b => nets[b]), sell = topOf(R, n, b => -nets[b]);
  return [buy.reduce((s, b) => s + nets[b], 0), sell.reduce((s, b) => s + nets[b], 0)];
}
function balancePct(ctx: FlowContext, p: FlowParams, Wd: number): Series {  // FL24
  const R = ctx.rows, g = grid0(p);
  return each(R, W(p, Wd), (a, t) => { const [nb, ns] = bandar(g, R, a, t, int(p.top, 3)), v = div(nb + ns, aw(g, 'bv', a, t)); return v === null ? null : 100 * v });
}
function rollingVwap(ctx: FlowContext, p: FlowParams, Wd: number): Series {  // FL17
  const R = ctx.rows, g = grid0(p);
  return each(R, W(p, Wd), (a, t) => { const C = cohort(g, R, p, a, t); return div(cw(g, C, 'bv', a, t), 100 * cw(g, C, 'bl', a, t)) });
}
/** the anchor candle: the first candle on or after the anchor date */
function anchorAt(ctx: FlowContext, anchor: any): number {
  const d = typeof anchor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(anchor) ? anchor : ctx.dates[0];
  const i = ctx.dates.findIndex(x => x >= d);
  return i < 0 ? ctx.rows.N : i;
}
/** the frozen cohort of FL18-FL20: ranked once from the anchor to the last candle with data */
function frozen(ctx: FlowContext, p: FlowParams, g: Grid, a: number): number[] | null {
  const R = ctx.rows, scope = p.scope ?? 'topn';
  if (scope !== 'topn') return cohort(g, R, p, a, a);
  const last = lastData(R);
  return last < a ? [] : topBrokers(g, R, a, last, int(p.top, 3), p.rank || 'net_buy');
}
function anchoredVwap(ctx: FlowContext, p: FlowParams): Series {        // FL18
  const R = ctx.rows, g = grid0(p), a = anchorAt(ctx, p.anchor), C = frozen(ctx, p, g, a), out = series(R.N);
  for (let t = a; t < R.N; t++) if (R.has[t]) out[t] = div(cw(g, C, 'bv', a, t), 100 * cw(g, C, 'bl', a, t));
  return out;
}
/* EXEC-IC-NOPOS (user 2026-11-11, "garis putus, opsi A"): `noPos` marks the candles with data where the cohort holds no
   net position since the anchor (Q <= 0): no implied cost there, and the legend says why instead of a silent gap */
function impliedCost(ctx: FlowContext, p: FlowParams, noPos?: number[]): Series {         // FL19
  const R = ctx.rows, g = grid0(p), a = anchorAt(ctx, p.anchor), C = frozen(ctx, p, g, a), out = series(R.N);
  let Q = 0, K = 0;
  for (let k = a; k < R.N; k++) {
    if (!R.has[k]) continue;
    const bl = cc(g, C, 'bl', k), sl = cc(g, C, 'sl', k), bv = cc(g, C, 'bv', k), q = bl - sl;
    if (q > 0) { const price = bv / bl; K = Q <= 0 ? Math.max(Q + q, 0) * price : K + q * price }
    else if (q < 0 && Q > 0) K = K * Math.max(Q + q, 0) / Q;
    Q += q;
    out[k] = Q > 0 ? K / (100 * Q) : null;
    if (noPos && !(Q > 0)) noPos[k] = 1;
  }
  return out;
}
/* EXEC-TERMINAL-IND-EDIT (user 2026-11-05, FL34 "tambahkan change ... daily to daily"; U2 for FL11): a change line, the
   value now minus the value `lag` candles earlier, in the indicator's own unit (percentage points for a %) */
export const lagOf = (p: FlowParams) => p.lag === 'window' ? int(p.window, 1) : int(p.lag, 1);
export const changeOf = (x: Series, lag: number): Series => x.map((v, t) => t - lag < 0 || v === null || x[t - lag] === null ? null : v - (x[t - lag] as number));
/* UD185 (the user 2026-12-10: R8 on FL34, "B": the sessions before each day; the look-back in the settings): the band of
   a series' mean ± k standard deviations (population; k = 1 for FL34's band) over the `n` values before t (t itself not
   included, so a day is read against its own past only); missing unless all n are present. `band` says where the value
   is: 0 outside and >= 0, 1 outside and < 0, 2 inside and >= 0, 3 inside and < 0 (the bar's colour: solid outside, faded
   inside). EXEC-FL-SD-REF (the user 2026-12-15): the Reference line "Standard deviation" is this band with the user's k
   and look-back (refRead below), so FL34's band and the reference band are one formula. */
export function pastBand(x: Series, n: number, k = 1): { upper: Series; lower: Series; band: Series } {
  const upper = series(x.length), lower = series(x.length), band = series(x.length);
  if (!(n >= 2)) return { upper, lower, band };
  let run = 0;
  for (let t = 0; t < x.length; t++) {
    if (run >= n) {
      let s = 0, q = 0;
      for (let k = t - n; k < t; k++) { const v = x[k] as number; s += v; q += v * v }
      const m = s / n, sd = k * Math.sqrt(Math.max(0, q / n - m * m)), v = x[t];
      upper[t] = m + sd; lower[t] = m - sd;
      /* CHK1210-A2-7: a tolerance of the float sums (a constant series is inside its zero-width band, not outside) */
      const eps = 1e-9 * Math.max(1, Math.abs(m));
      if (v !== null) band[t] = (v > m + sd + eps || v < m - sd - eps ? 0 : 2) + (v >= 0 ? 0 : 1);
    }
    run = x[t] === null ? 0 : run + 1;
  }
  return { upper, lower, band };
}
const distance = (close: Series, ref: Series): Series => ref.map((r, t) => { const c = close[t]; return r === null || c === null || !r ? null : 100 * (c / r - 1) });

/** FL23 default brokers: the three largest net buyers (all boards and investors) over the last 20 candles with data */
export function defaultInventoryBrokers(R: FlowRows): string[] {
  const g = grid(R, null, null), idx: number[] = [];
  for (let t = R.N - 1; t >= 0 && idx.length < 20; t--) if (R.has[t]) idx.push(t);
  if (!idx.length) return [];
  return topBrokers(g, R, idx[idx.length - 1], idx[0], 3, 'net_buy').map(b => R.brokers[b]);
}
/** FL23's default brokers (the token `auto_c`): EXEC-TERMINAL-INV-UI (user 2026-12-07, "Opsi B: FL23 juga diubah"; was
    EXEC-BROKER-INV-PANEL's two largest net buyers and the largest net seller, user 2026-11-06 "3B"): the rule of
    calc/invPick.ts, "3 penggerak + 2 penjual" (4 + 3 until the user 2026-12-07, "1A OK", UD150: the 20 most active
    brokers' 3 net buyers with the highest positive Corr. of Broker P&L, then the 2 largest net sellers, net buyers filling
    the places left; at most 5 in one choice, the list the Terminal draws growing to 7 as the view moves), over the candles from
    the first candle on or after `p.start` to the last candle with data, on the chosen boards and investors; the Corr.
    reads the candles' closes (a daily chart: the sessions). The Backtest's point-in-time FL23 chooses the same way each
    day from its start to that day (apps/backtest-worker/src/pit/compute.ts), so on the last candle both agree. */
export function autoInventoryBrokers(ctx: FlowContext, p: FlowParams): string[] {
  const R = ctx.rows;
  let t = R.N - 1; while (t >= 0 && !R.has[t]) t--;
  const a = Math.min(anchorAt(ctx, p.start), t);
  if (t < 0 || a < 0) return [];
  const okB = new Set((p.boards ?? BOARDS).map(boardIndex)), okI = new Set((p.investors ?? INVESTORS).map(investorIndex));
  const P = new InvPick(R.brokers), on = candleRows(R);
  for (let k = a; k <= t; k++) {
    P.begin();
    for (let j = on.start[k]; j < on.start[k + 1]; j++) {
      const i = on.row[j]; if (!okB.has(R.brd[i])) continue;
      P.traded(R.bv[i]);
      if (okI.has(R.inv[i])) P.row(R.b[i], R.inv[i], R.bv[i], R.sv[i], R.bl[i], R.sl[i]);
    }
    P.end(closeReturn(ctx.close[k], closeBefore(ctx, k)));
  }
  return P.pick().codes;
}
/** the rows of each candle, in their order (start[k] .. start[k + 1] in row) */
const byCandle = new WeakMap<FlowRows, { start: Int32Array; row: Int32Array }>();
function candleRows(R: FlowRows): { start: Int32Array; row: Int32Array } {
  let v = byCandle.get(R);
  if (!v) {
    const start = new Int32Array(R.N + 1), row = new Int32Array(R.n);
    for (let k = 0; k < R.n; k++) start[R.t[k] + 1]++;
    for (let t = 0; t < R.N; t++) start[t + 1] += start[t];
    const at = start.slice(0, R.N);
    for (let k = 0; k < R.n; k++) row[at[R.t[k]]++] = k;
    byCandle.set(R, v = { start, row });
  }
  return v;
}
/** FL34 default lists: the brokers of a classification */
export const classBrokers = (ctx: FlowContext, cls: string) => Object.keys(ctx.classification).filter(b => ctx.classification[b] === cls).sort();
const resolveBrokers = (ctx: FlowContext, v: any, fallback: () => string[]): string[] =>
  Array.isArray(v) ? v : typeof v === 'string' && v.startsWith('class:') ? classBrokers(ctx, v.slice(6)) : fallback();

/* ---- EXEC-FLOW-NEW-3 (user 2026-11-08) ---- */
/** the Foreign × Domestic parts per candle, the map's formula: the Top N net buyers and the Top N net sellers of the window
    (ranked on every investor type of the chosen boards), their net split into foreign and domestic trades, each over the
    window's buy value of every broker, in %. x + y = the Bandar Balance % (FL24) of the same Top N, boards and window. */
/** the mean of the last n values at each point, where all n exist (null otherwise) */
export function meanOfLast(a: Series, n: number): Series {
  const out = series(a.length); let sum = 0, run = 0;
  for (let t = 0; t < a.length; t++) {
    const v = a[t]; if (v === null) { sum = 0; run = 0; continue }
    sum += v; run++; if (run > n) { sum -= a[t - n]!; run = n }
    if (run === n) out[t] = sum / n;
  }
  return out;
}
export function fdParts(ctx: FlowContext, p: FlowParams): { x: Series; y: Series } {
  const R = ctx.rows, bds = p.boards ?? null, gA = grid(R, bds, null), gF = grid(R, bds, ['Foreign']), gD = grid(R, bds, ['Domestic']);
  const N = int(p.top, 3), x = series(R.N), y = series(R.N), Wn = W(p, 1), nets = new Float64Array(gA.B);
  for (let t = 0; t < R.N; t++) {
    const a = win(R, t, Wn); if (a === null) continue;
    const tb = aw(gA, 'bv', a, t); if (!(tb > 0)) continue;
    for (let b = 0; b < gA.B; b++) nets[b] = bw(gA, 'bv', b, a, t) - bw(gA, 'sv', b, a, t);
    let f = 0, d = 0;
    for (const b of [...topOf(R, N, b => nets[b]), ...topOf(R, N, b => -nets[b])]) {
      f += bw(gF, 'bv', b, a, t) - bw(gF, 'sv', b, a, t); d += bw(gD, 'bv', b, a, t) - bw(gD, 'sv', b, a, t);
    }
    x[t] = 100 * f / tb; y[t] = 100 * d / tb;
  }
  return { x, y };
}
export interface LoaderRow { b: string; lots: number; cost: number | null; dist: number | null; buyDays: number; days: number; line: Series }
/** FL51 Loaders: over the candles s..e (p.start, p.end: dates; the caller resolves "the view"), each broker's net lots on
    the chosen boards and investors; the three largest loaders and the two largest net sellers, each with its cost (p.cost
    'avg': buy value ÷ (buy lots × 100) since s; 'model': FL19's implied cost of the position still held, for that broker
    alone), the distance of the last close from it, its net-buy days, and its running cost line; `share` = the three
    loaders' lots over the lots of every broker that added to its position. */
export function loadersTable(ctx: FlowContext, p: FlowParams): { rows: LoaderRow[]; share: number | null; s: number; e: number; nl?: number; ns?: number } {
  ctxRows = ctx.rows;                                     // called directly by the Terminal, not only through FLOW
  const R = ctx.rows, g = grid0(p), s = anchorAt(ctx, p.start);
  let e = R.N - 1;
  if (typeof p.end === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.end)) { e = -1; for (let k = 0; k < ctx.dates.length; k++) if (ctx.dates[k] <= p.end) e = k }
  e = Math.min(e, R.N - 1);
  if (s > e) return { rows:[], share:null, s, e, nl:0, ns:0 };
  const net = new Float64Array(g.B);
  for (let b = 0; b < g.B; b++) net[b] = bw(g, 'bl', b, s, e) - bw(g, 'sl', b, s, e);
  /* option E (user 2026-11-08): p.side 'load' | 'sell' | 'both' and p.top N; with both sides the sellers are as many, at
     most 5 (the default 3 + 3); without p.side the box of 2026-11-08 (3 loaders, 2 sellers) */
  const N = int(p.top, 3), side = p.side ?? null;
  const nl = side === 'sell' ? 0 : side ? N : 3, ns = side === 'load' ? 0 : side === 'both' ? Math.min(N, 5) : side === 'sell' ? N : 2;
  const load = nl ? topOf(R, nl, b => net[b]) : [], sell = ns ? topOf(R, ns, b => -net[b]) : [];
  let pos = 0; for (let b = 0; b < g.B; b++) if (net[b] > 0) pos += net[b];
  let last: number | null = null; for (let k = e; k >= s && last === null; k--) if (ctx.close[k] !== null && R.has[k]) last = ctx.close[k] as number;
  const row = (b: number): LoaderRow => {
    const line = series(R.N); let BV = 0, BL = 0, Q = 0, K = 0, buyDays = 0, days = 0, cost: number | null = null;
    for (let k = s; k <= e; k++) {
      if (!R.has[k]) continue;
      days++;
      const bl = bw(g, 'bl', b, k, k), sl = bw(g, 'sl', b, k, k), bv = bw(g, 'bv', b, k, k), q = bl - sl;
      if (q > 0) buyDays++;
      BV += bv; BL += bl;
      if (q > 0) { const price = bl ? bv / bl : 0; K = Q <= 0 ? Math.max(Q + q, 0) * price : K + q * price }
      else if (q < 0 && Q > 0) K = K * Math.max(Q + q, 0) / Q;
      Q += q;
      cost = p.cost === 'model' ? (Q > 0 ? K / (100 * Q) : null) : (BL > 0 ? BV / (100 * BL) : null);
      line[k] = cost;
    }
    return { b:R.brokers[b], lots:net[b], cost, dist:cost && last !== null ? 100 * (last / cost - 1) : null, buyDays, days, line };
  };
  return { rows:[...load.map(row), ...sell.map(row)], share:pos > 0 && load.length ? 100 * load.reduce((x, b) => x + net[b], 0) / pos : null, s, e, nl:load.length, ns:sell.length };
}

export const FLOW: Record<string, Fn> = {
  FL01:(c, p) => mirrored(p, (q, side) => sizeLot(c, q, side)),
  FL02:(c, p) => {
    const R = c.rows, g = grid0(p), one = (q: FlowParams, v: Measure, f: Measure) => each(R, W(q), (a, t) => { const C = cohort(g, R, q, a, t); return cmiss(g, C, a, t) ? null : div(cw(g, C, v, a, t), cw(g, C, f, a, t)) });
    return mirrored(p, (q, side) => side === 'buy' ? one(q, 'bv', 'bf') : one(q, 'sv', 'sf'));
  },
  FL03:(c, p) => {
    const R = c.rows, g = grid0(p), one = (q: FlowParams, m: Measure) => each(R, W(q), (a, t) => { const v = div(cw(g, cohort(g, R, q, a, t), m, a, t), aw(g, m, a, t)); return v === null ? null : 100 * v });
    return mirrored(p, (q, side) => one(q, side === 'buy' ? 'bl' : 'sl'));
  },
  FL04:(c, p) => {
    const R = c.rows, g = grid0(p), one = (q: FlowParams, m: Measure) => each(R, W(q), (a, t) => { const C = cohort(g, R, q, a, t); if (cmiss(g, null, a, t)) return null; const v = div(cw(g, C, m, a, t), aw(g, m, a, t)); return v === null ? null : 100 * v });
    return mirrored(p, (q, side) => one(q, side === 'buy' ? 'bf' : 'sf'));
  },
  FL05:(c, p) => mirrored(p, (q, side) => sizeVsMarket(c, q, side)),
  FL06:(c, p) => {
    const R = c.rows, g = grid0(p);
    return { ratio:each(R, W(p), (a, t) => {
      const C = cohort(g, R, p, a, t); if (cmiss(g, C, a, t)) return null;
      const b = div(cw(g, C, 'bl', a, t), cw(g, C, 'bf', a, t)), s = div(cw(g, C, 'sl', a, t), cw(g, C, 'sf', a, t));
      return b === null || s === null ? null : div(b, s);
    }) };
  },
  FL07:(c, p) => ({ value:marketShare(c, p) }),
  FL08:(c, p) => { const side = p.side === 'sell' ? 'sell' : 'buy'; return { value:percentile(sizeLot(c, sideParams(p, side), side), int(p.baseline, 250)) } },
  FL09:(c, p) => {
    const pct = percentile(sizeLot(c, p, 'buy'), int(p.baseline, 250)), ratio = sizeVsMarket(c, p, 'buy');
    const part = marketShare(c, { ...p, denom:'board' }), flow = flowTurnover(c, { ...p, denom:'board', measure:'net' }), imb = p.use_imb ? imbalance(c, p) : null;
    return { value:pct.map((x, t) => {
      const ins = [x, ratio[t], part[t], flow[t], ...(imb ? [imb[t]] : [])];
      if (ins.some(v => v === null)) return null;
      const ok = atLeast(x!, Number(p.pct_min)) && atLeast(ratio[t]!, Number(p.ratio_min)) && atLeast(part[t]!, Number(p.part_min))
        && above(flow[t]!, Number(p.flow_min)) && (!imb || atLeast(imb[t]!, Number(p.imb_min)));
      return ok ? 1 : 0;
    }) };
  },
  FL10:(c, p) => ({ value:imbalance(c, p) }),
  /* to-do 7 (user 2026-11-04 "Okay pakai A"): one denominator, every investor's gross buy on the chosen boards */
  FL11:(c, p) => { const v = flowTurnover(c, { ...p, denom:'board', measure:'net' }); return { value:v, change:changeOf(v, lagOf(p)) } },
  FL12:(c, p) => {
    const R = c.rows, g = grid0(p), w = W(p, 5);
    return { value:each(R, w, (a, t) => { const C = cohort(g, R, p, a, t); let n = 0; for (let k = a; k <= t; k++) if (cc(g, C, 'bv', k) - cc(g, C, 'sv', k) > 0) n++; return 100 * n / w }) };
  },
  FL13:(c, p) => mirrored(p, (q, side) => hhi(c, q, side)),
  /* to-do 5, K2 (user 2026-11-05 "FL14 warisi parameter"; "tiga broker paling atas dikurang tiga broker sisi lainnya"):
     FL13 Buy of the top buyers minus FL13 Sell of the top sellers */
  /* UD186 (the user 2026-12-10, "go with A"): FL14's own 10-day average line (EXEC-FLOW-NEW-3) is replaced by the reference
     line every listed indicator has in the Terminal (data/refLine.ts; its Average defaults to 10 sessions for FL14) */
  FL14:(c, p) => { const b = hhi(c, sideParams(p, 'buy'), 'buy'), s = hhi(c, sideParams(p, 'sell'), 'sell');
    return { asym:b.map((x, t) => x === null || s[t] === null ? null : x - s[t]!) } },
  FL15:(c, p) => {
    const R = c.rows, g = grid0(p), m: Measure = p.unit === 'value' ? 'bv' : 'bl', rank = p.unit === 'value' ? 'gross_buy' : 'gross_buy_lots';
    return { value:each(R, W(p), (a, t) => {
      const top = topBrokers(g, R, a, t, int(p.top, 3), rank), v = div(top.reduce((s, b) => s + bw(g, m, b, a, t), 0), aw(g, m, a, t));
      if (v === null) return null;
      let k = 0; if (p.even) for (let b = 0; b < g.B; b++) if (bw(g, m, b, a, t) > 0) k++;
      return 100 * v - evenShare(p, top.length, k);
    }) };
  },
  FL16:(c, p) => {
    const R = c.rows, g = grid0(p);
    return { value:each(R, W(p), (a, t) => {
      const pos: number[] = [];
      for (let b = 0; b < g.B; b++) { const n = netOf(g, p, b, a, t); if (n > 0) pos.push(n) }
      pos.sort((x, y) => y - x);
      const taken = pos.slice(0, int(p.top, 3)), all = pos.reduce((s, x) => s + x, 0), v = div(taken.reduce((s, x) => s + x, 0), all);
      return v === null ? null : 100 * v - evenShare(p, taken.length, pos.length);
    }) };
  },
  FL17:(c, p) => ({ value:rollingVwap(c, p, 20) }),
  FL18:(c, p) => ({ value:anchoredVwap(c, p) }),
  FL19:(c, p) => { const z = new Array(c.rows.N).fill(0); return { value:impliedCost(c, p, z), _noPos:z } },
  FL20:(c, p) => { const z = new Array(c.rows.N).fill(0); return { value:distance(c.close, impliedCost(c, p, z)), _noPos:z } },
  FL21:(c, p) => ({ value:percentile(flowTurnover(c, { ...p, denom:'board' }), int(p.baseline, 250)) }),
  FL22:(c, p) => {
    const R = c.rows, g = grid0(p);
    return { value:each(R, W(p), (a, t) => {
      let active = 0, buyers = 0;
      for (let b = 0; b < g.B; b++) { const bv = bw(g, 'bv', b, a, t), sv = bw(g, 'sv', b, a, t); if (bv > 0 || sv > 0) { active++; if (bv - sv > 0) buyers++ } }
      return active ? (p.measure === 'count' ? buyers : 100 * buyers / active) : null;     // U6: the count of net buyers
    }) };
  },
  FL23:(c, p) => {
    const R = c.rows, g = grid0(p), brokers = resolveBrokers(c, p.brokers, () => p.brokers === 'auto_c' ? autoInventoryBrokers(c, p) : defaultInventoryBrokers(R)).slice(0, LIST_MAX);   // at most 7 lines (EXEC-TERMINAL-INV-UI: was 5)
    const s = anchorAt(c, p.start), value = p.unit === 'value', daily = p.view === 'daily', out: FlowOut = {};
    /* EXEC-FL-UPDATE (UD270): a line per entry of the list, a typed one ("AK:F", "@inst:D") on its own investor type, a
       group the sum of its brokers; a legacy code as before (a broker the rows do not have draws 0) */
    const lines = brokers.map(entry => {
      const M = parseEntry(entry) ? selectedMembers(g, R, [entry]) : [], o = series(R.N); let acc = 0;
      for (let k = s; k < R.N; k++) {
        if (!R.has[k]) continue;
        let d = 0;
        for (const b of M) d += value ? bw(g, 'bv', b, k, k) - bw(g, 'sv', b, k, k) : bw(g, 'bl', b, k, k) - bw(g, 'sl', b, k, k);
        acc += d; o[k] = daily ? d : acc;
      }
      out[entry] = o;
      return o;
    });
    if (p.total) out.total = series(R.N).map((_, k) => lines.length && lines.every(l => l[k] !== null) ? lines.reduce((x, l) => x + (l[k] as number), 0) : null);
    return out;
  },
  FL24:(c, p) => ({ value:balancePct(c, p, 10) }),
  FL25:(c, p) => {
    const R = c.rows, g = grid0(p);
    return { value:each(R, W(p, 10), (a, t) => { const [nb, ns] = bandar(g, R, a, t, int(p.top, 3)); return nb + ns }) };
  },
  FL26:(c, p) => {
    const R = c.rows, g = grid0(p), L = W(p, 60), out = series(R.N);
    let prev = 0;
    for (let t = 0; t < R.N; t++) {
      let C: number[] | null = null;
      if ((p.scope ?? 'all') === 'topn') { const a = win(R, t, L); if (a === null) { prev = 0; continue } C = cohort(g, R, p, a, t) }
      else if (!R.has[t]) { prev = 0; continue }
      else C = cohort(g, R, p, t, t);
      const n = cc(g, C, 'bv', t) - cc(g, C, 'sv', t);
      const s = n > 0 ? (prev > 0 ? prev + 1 : 1) : n < 0 ? (prev < 0 ? prev - 1 : -1) : 0;
      prev = Math.max(-L, Math.min(L, s));
      out[t] = prev;
    }
    return { value:out };
  },
  FL27:(c, p) => {
    const r = int(p.recent, 5), bsl = int(p.baseline, 20), volx = Number(p.volx), move = Number(p.move), out = series(c.rows.N);
    const mean = (a: number, b: number) => { let s = 0; for (let k = a; k <= b; k++) { const v = c.volume[k]; if (v === null) return null; s += v } return s / (b - a + 1) };
    for (let t = r + bsl - 1; t < c.rows.N; t++) {
      const s1 = mean(t - r + 1, t), s0 = mean(t - r - bsl + 1, t - r), c1 = c.close[t], c0 = c.close[t - r];
      if (s1 === null || s0 === null || c1 === null || c0 === null || !s0 || !c0) continue;
      out[t] = atLeast(s1 / s0, volx) && atMost(100 * Math.abs(c1 / c0 - 1), move) ? 1 : 0;
    }
    /* to-do 18 (user 2026-11-05): two broker triggers beside it, each candle on its own (every board and investor): net =
       Σ net of the N largest net buyers ÷ |Σ net of the N largest net sellers| ≥ X; gross = Σ gross buy of the N largest
       buyers ÷ Σ gross sell of the N largest sellers ≥ X. Optional marks (off by default in the Style tab). */
    const R = c.rows, g = grid(R, null, null), net = series(R.N), gross = series(R.N);
    for (let k = 0; k < R.N; k++) {
      if (!R.has[k]) continue;
      const nets = Array.from({ length:g.B }, (_, b) => bw(g, 'bv', b, k, k) - bw(g, 'sv', b, k, k));
      const nb = topOf(R, int(p.n_net, 3), b => nets[b]).reduce((x, b) => x + nets[b], 0), ns = topOf(R, int(p.n_net, 3), b => -nets[b]).reduce((x, b) => x - nets[b], 0);
      const vn = div(nb, ns); net[k] = vn === null ? null : atLeast(vn, Number(p.x_net)) ? 1 : 0;
      const gb = topOf(R, int(p.n_gross, 3), b => bw(g, 'bv', b, k, k)).reduce((x, b) => x + bw(g, 'bv', b, k, k), 0);
      const gs = topOf(R, int(p.n_gross, 3), b => bw(g, 'sv', b, k, k)).reduce((x, b) => x + bw(g, 'sv', b, k, k), 0);
      const vg = div(gb, gs); gross[k] = vg === null ? null : atLeast(vg, Number(p.x_gross)) ? 1 : 0;
    }
    return { value:out, net, gross };
  },
  FL28:(c, p) => {
    const n = int(p.window, 20), out = series(c.rows.N);
    /* EXEC-IHSG-FLOW (user 2026-11-03: "FL28 tetap hitung"): an index has no volume; its traded value is the buy value
       of every broker that day (every board and investor: each trade has one buyer) */
    if (c.index) {
      const g = grid(c.rows, null, null);
      for (let t = n - 1; t < c.rows.N; t++) {
        let s = 0, ok = true;
        for (let k = t - n + 1; k <= t; k++) { if (!c.rows.has[k]) { ok = false; break } s += aw(g, 'bv', k, k) }
        if (ok) out[t] = s / n;
      }
      return { value:out };
    }
    for (let t = n - 1; t < c.rows.N; t++) {
      let s = 0, ok = true;
      for (let k = t - n + 1; k <= t; k++) { const cl = c.close[k], v = c.volume[k]; if (cl === null || v === null) { ok = false; break } s += cl * v }
      if (ok) out[t] = s / n;
    }
    return { value:out };
  },
  FL29:(c, p) => {
    const R = c.rows, g = grid0(p), n = int(p.top, 3), D = W(p, 20), th = Number(p.threshold) || 0;
    const nbs = series(R.N).map((_, k) => { if (!R.has[k]) return null; const [nb, ns] = bandar(g, R, k, k, n); return nb + ns });
    const bal = nbs.map((x, k) => { if (x === null) return null; const v = div(x, aw(g, 'bv', k, k)); return v === null ? null : 100 * v });
    /* to-do 12 (user 2026-11-05 "C"): beside the days, the size: 100 × Σ(NB + NS) / Σ TBV over the days, each day's own
       bandar (a day without broker data adds 0 to both) */
    const balance = each(R, D, (a, t) => { let s = 0, T = 0; for (let k = a; k <= t; k++) if (nbs[k] !== null) { s += nbs[k]!; T += aw(g, 'bv', k, k) } const v = div(s, T); return v === null ? null : 100 * v });
    return { value:each(R, D, (a, t) => { let k2 = 0; for (let k = a; k <= t; k++) if (bal[k] !== null && above(bal[k]!, th)) k2++; return 100 * k2 / D }), balance };
  },
  FL30:(c, p) => {
    const R = c.rows, all = grid(R, null, p.investors ?? null), cross = grid(R, ['Nego', 'Cash'], p.investors ?? null);
    return { value:each(R, W(p, 20), (a, t) => { const v = div(aw(cross, 'bv', a, t), aw(all, 'bv', a, t)); return v === null ? null : 100 * v }) };
  },
  FL31:(c, p) => {
    const N = c.rows.N, w = W(p, 20), per = new Float64Array(N);
    for (const r of c.insider) if (r.t >= 0 && r.t < N) per[r.t] += r.value;
    const out = series(N);
    for (let t = w - 1; t < N; t++) { let s = 0; for (let k = t - w + 1; k <= t; k++) s += per[k]; out[t] = s }
    return { value:out };
  },
  /* to-do 2 (user 2026-11-04 "P2 Ok", "P1 Pisahkan", "Keduanya", "pertahankan di tempat"): Activity Spike: the measure
     (transactions, value or lots) of one side today ÷ its mean over the baseline candles before; Both = two lines */
  FL32:(c, p) => { const mf = SPIKE[p.measure] || SPIKE.tx; return sided(p, () => spike(c, p, mf[0]), () => spike(c, p, mf[1])) },
  /* to-do 4 (user 2026-11-05 "(iv) Top-N per hari, bawaan tetap semua broker, Side ya"): the cohort of each candle is that
     candle's own Top-N (the side picks buyers or sellers, R1); value and transactions are added over each period */
  FL33:(c, p) => {
    const R = c.rows, g = grid0(p), r = int(p.recent, 5), bsl = int(p.baseline, 20);
    const one = (q: FlowParams, v: Measure, f: Measure) => each(R, r + bsl, (a, t) => {
      let V1 = 0, F1 = 0, V0 = 0, F0 = 0;
      for (let k = a; k <= t; k++) {
        const C = cohort(g, R, q, k, k);
        if (cmiss(g, C, k, k)) return null;
        if (k > t - r) { V1 += cc(g, C, v, k); F1 += cc(g, C, f, k) } else { V0 += cc(g, C, v, k); F0 += cc(g, C, f, k) }
      }
      const now = div(V1, F1), before = div(V0, F0);
      return now === null || before === null || !before ? null : 100 * (now / before - 1);
    });
    return mirrored(p, (q, side) => side === 'buy' ? one(q, 'bv', 'bf') : one(q, 'sv', 'sf'));
  },
  FL34:(c, p) => {
    const R = c.rows, g = grid0(p);
    const inst = new Set(resolveBrokers(c, p.inst, () => classBrokers(c, 'Institutional-heavy'))), retail = new Set(resolveBrokers(c, p.retail, () => classBrokers(c, 'Retail-heavy')));
    /* no list (the classification has not arrived) or a broker in both lists: no value, never a 0 */
    if (!inst.size && !retail.size || [...inst].some(b => retail.has(b))) return { value:series(R.N), change:series(R.N), upper:series(R.N), lower:series(R.N), band:series(R.N) };
    const idx = (s: Set<string>) => R.brokers.map((b, k) => s.has(b) ? k : -1).filter(k => k >= 0), I = idx(inst), Rt = idx(retail);
    const value = each(R, W(p, 20), (a, t) => {
      const net = (C: number[]) => cw(g, C, 'bv', a, t) - cw(g, C, 'sv', a, t), v = div(net(I) - net(Rt), aw(g, 'bv', a, t));
      return v === null ? null : 100 * v;
    });
    /* to-do 17 (user 2026-11-05): the bars stay FL34, a line shows its change (1, 5 or 20 sessions back, points) */
    return { value, change:changeOf(value, lagOf(p)), ...pastBand(value, int(p.sd_len, 120)) };
  },
  FL35:(c, p) => {
    const R = c.rows, g = grid0(p), D = W(p, 20);
    return { value:each(R, D, (a, t) => {
      const [b] = topBrokers(g, R, a, t, 1, 'net_buy'); if (b === undefined) return null;
      let n = 0; for (let k = a; k <= t; k++) if (bw(g, 'bv', b, k, k) - bw(g, 'sv', b, k, k) > 0) n++;
      return 100 * n / D;
    }) };
  },
  FL36:(c, p) => {
    const R = c.rows, g = grid0(p), d = boardOnly(p);
    return { value:each(R, W(p, 20), (a, t) => { const C = cohort(g, R, p, a, t), v = div(cw(g, C, 'bv', a, t) + cw(g, C, 'sv', a, t), 2 * aw(d, 'bv', a, t)); return v === null ? null : 100 * v }) };
  },
  FL37:(c, p) => {
    const R = c.rows, g = grid0(p);
    const x = each(R, W(p, 20), (a, t) => { const C = cohort(g, R, p, a, t); return cw(g, C, 'bv', a, t) - cw(g, C, 'sv', a, t) });
    return { value:(p.stat === 'z' ? zscore : percentile)(x, int(p.baseline, 250)) };     // U1: percentile or z-score
  },
  /* to-do 5, 6 (user 2026-11-05 "Okay. Masukan ke review."): the cohort's squared shares of the net buyers' positive net
     (Rupiah, or lots with their own sign); a selected broker with net <= 0 adds 0; all brokers = every net buyer */
  FL38:(c, p) => {
    const R = c.rows, g = grid0(p);
    return { value:each(R, W(p, 20), (a, t) => {
      const nets = new Float64Array(g.B); let all = 0;
      for (let b = 0; b < g.B; b++) { nets[b] = netOf(g, p, b, a, t); if (nets[b] > 0) all += nets[b] }
      if (!all) return null;
      const C = cohort(g, R, p, a, t);
      if (C && !C.length) return null;          // no member: no value (as FL13); a member with net <= 0 adds 0
      let s = 0;
      /* a typed list's member (EXEC-FL-UPDATE) is one participant: its net on its own investor type */
      for (const b of C ?? nets.keys()) { const x = b < g.B ? nets[b] : netOf(g, p, b, a, t); if (x > 0) s += (x / all) ** 2 }
      return s;
    }) };
  },
  /* to-do 16 (user 2026-11-05): FL39 takes FL17's defaults (20 candles, every board) */
  FL39:(c, p) => ({ value:distance(c.close, rollingVwap(c, p, 20)) }),

  /* ---- EXEC-TERMINAL-IND-EDIT new indicators (user 2026-11-04/05; FLOW_INDICATOR_REVIEW.md, SCREENER_LIBRARY.md) ---- */
  /* FL40 Activity Spike · Balance (to-do 3): the buy side's spike ÷ the sell side's spike, same measure and baseline */
  FL40:(c, p) => {
    const mf = SPIKE[p.measure] || SPIKE.tx, b = spike(c, p, mf[0]), s = spike(c, p, mf[1]);
    return { value:b.map((x, t) => x === null || s[t] === null ? null : div(x, s[t]!)) };
  },
  /* FL41 Net Flow / Average Turnover (to-do 8): FL11's net over W × the mean daily turnover (every investor's gross buy,
     board filter) of the N candles before t; null with fewer than N earlier candles */
  FL41:(c, p) => {
    const R = c.rows, g = grid0(p), d = boardOnly(p), n = int(p.baseline, 20);
    return { value:each(R, W(p), (a, t) => {
      if (t - n < firstData(R)) return null;
      const C = cohort(g, R, p, a, t), v = div(cw(g, C, 'bv', a, t) - cw(g, C, 'sv', a, t), (t - a + 1) * aw(d, 'bv', t - n, t - 1) / n);
      return v === null ? null : 100 * v;
    }) };
  },
  /* FL42 Buy VWAP · Rolling · Daily Top-N (to-do 13, cara B): each candle's own N largest net buyers, their gross buy
     (Rp) over their bought lots summed over the window; a candle with fewer than N net buyers leaves no value (A6) */
  FL42:(c, p) => {
    const R = c.rows, g = grid0(p), N = int(p.top, 3);
    /* each candle's own Top-N once (a window of 250 re-ranked every candle 250 times: 2.5 s on 2,500 candles, verification
       2026-11-05); the window then adds the candles' sums in order */
    const dv = new Float64Array(R.N), dl = new Float64Array(R.N), short = new Uint8Array(R.N);
    for (let k = 0; k < R.N; k++) {
      if (!R.has[k]) continue;
      const C = topBrokers(g, R, k, k, N, 'net_buy');
      if (C.length < N) { short[k] = 1; continue }
      dv[k] = cc(g, C, 'bv', k); dl[k] = cc(g, C, 'bl', k);
    }
    return { value:each(R, W(p, 20), (a, t) => {
      let V = 0, L = 0;
      for (let k = a; k <= t; k++) { if (short[k]) return null; V += dv[k]; L += dl[k] }
      return div(V, 100 * L);
    }) };
  },
  /* FL43, FL44 (to-do 14, "Persis seperti FL 17 dan 18"): the cohort's gross sell (Rp) over its sold lots */
  FL43:(c, p) => {
    const R = c.rows, g = grid0(p);
    return { value:each(R, W(p, 20), (a, t) => { const C = cohort(g, R, p, a, t); return div(cw(g, C, 'sv', a, t), 100 * cw(g, C, 'sl', a, t)) }) };
  },
  FL44:(c, p) => {
    const R = c.rows, g = grid0(p), a = anchorAt(c, p.anchor), C = frozen(c, p, g, a), out = series(R.N);
    for (let t = a; t < R.N; t++) if (R.has[t]) out[t] = div(cw(g, C, 'sv', a, t), 100 * cw(g, C, 'sl', a, t));
    return { value:out };
  },
  /* FL45 Buy VWAP · Anchored · Distance % (to-do 15): 100 (close / FL18 - 1) */
  FL45:(c, p) => ({ value:distance(c.close, anchoredVwap(c, p)) }),
  /* FL46 Flow Ratio (to-do 20): 100 × numerator ÷ denominator, each its own measure, broker scope and filter; one unit and
     window; a day whose denominator is 0 or below has no value */
  FL46:(c, p) => {
    const R = c.rows, num = ratioSide(c, p, 'num_'), den = ratioSide(c, p, 'den_');
    return { value:each(R, W(p), (a, t) => { const x = num.at(a, t), y = den.at(a, t); return x === null || y === null || !(y > 0) ? null : 100 * x / y }) };
  },
  /* FL47 Net Buy Intensity (U4; M-NET-INTENSITY): 100 × Σ max(net_b, 0) ÷ Σ gross buy over the window, every broker on the
     filter; or its percentile in the stock's own history */
  FL47:(c, p) => {
    const R = c.rows, g = grid0(p);
    const x = each(R, W(p, 5), (a, t) => {
      let pos = 0; for (let b = 0; b < g.B; b++) { const n = bw(g, 'bv', b, a, t) - bw(g, 'sv', b, a, t); if (n > 0) pos += n }
      const v = div(pos, aw(g, 'bv', a, t)); return v === null ? null : 100 * v;
    });
    return { value:p.stat === 'pct' ? percentile(x, int(p.baseline, 252)) : x };
  },
  /* FL48 Bandar Balance · Imbalance (U5; M-TOPN-RATIO): each broker's net over the window first, then the N largest net
     buyers (B) and net sellers (S, |net|): (B - S) / (B + S), or B / S; null unless N on each side */
  FL48:(c, p) => {
    const R = c.rows, g = grid0(p), N = int(p.top, 3);
    return { value:each(R, W(p, 5), (a, t) => {
      const nets = new Float64Array(g.B); for (let b = 0; b < g.B; b++) nets[b] = bw(g, 'bv', b, a, t) - bw(g, 'sv', b, a, t);
      const buy = topOf(R, N, b => nets[b]), sell = topOf(R, N, b => -nets[b]);
      if (buy.length < N || sell.length < N) return null;
      const B = buy.reduce((x, b) => x + nets[b], 0), S = sell.reduce((x, b) => x - nets[b], 0);
      return p.form === 'ratio' ? div(B, S) : div(B - S, B + S);
    }) };
  },
  /* EXEC-FLOW-NEW-3 (user 2026-11-08): the Foreign × Domestic map's parts per candle. FL49 the quadrant code (fdQuadrant on
     the figures as shown), FL50 the parts themselves */
  FL49:(c, p) => { const { x, y } = fdParts(c, p); return { value:x.map((v, t) => v === null || y[t] === null ? null : fdQuadrant(fdShown(v, y[t]!).x, fdShown(v, y[t]!).y)) } },
  /* FL50: the parts as the map and Top brokers show them (fdShown, two decimals that add up to the verdict) */
  FL50:(c, p) => { const { x, y } = fdParts(c, p), sh = x.map((v, t) => v === null || y[t] === null ? null : fdShown(v, y[t]!));
    return { foreign:sh.map(s => s && s.x), domestic:sh.map(s => s && s.y), verdict:sh.map(s => s && s.r) } },
  /* FL51 Loaders: the cost lines of the period's loaders the box lists (the box's table is loadersTable) */
  FL51:(c, p) => { const T = loadersTable(c, p), out: FlowOut = {}; for (const r of T.rows.slice(0, T.nl ?? 0)) out[r.b] = r.line; return out },
  /* FL52: Broker Inventory on the price chart, the brokers the panel holds (given as p.brokers), FL23's own formula */
  FL52:(c, p) => FLOW.FL23(c, { ...p, brokers:Array.isArray(p.brokers) ? p.brokers : defaultInventoryBrokers(c.rows), view:'cum', total:false }),
};

for (const id of Object.keys(FLOW)) { const fn = FLOW[id]; FLOW[id] = (c, p) => { ctxRows = c.rows; ctxClass = c.classification || {}; return fn(c, p) } }

/* EXEC-MU-ACCOUNTS step 3 of the user's sequence of 2026-11-23 (the lab Flow indicator's registration point;
   INDICATOR_BETA_TO_LIVE.md "A lab Flow indicator"): a lab Flow indicator's formula is not written in FLOW above, which
   every public build carries, but in src/lab/index.ts, which only the alias '@edge-lab' reaches (the lab build, the
   workers, their compute threads and the registry generators), and registered here. */
export type FlowFn = Fn;
/** Registers a lab Flow indicator's formula under its registry id, wrapped as every formula of FLOW is (the shared
    helpers read the call's rows). An id that already has a formula is refused, so a lab formula never replaces a
    released one, and so is anything but an FL id. */
export function registerFlow(id: string, fn: FlowFn): void {
  if (!/^FL\d{2,}$/.test(id)) throw new Error(`registerFlow: ${JSON.stringify(id)} is not a Flow indicator id (FLnn)`);
  if (Object.prototype.hasOwnProperty.call(FLOW, id)) throw new Error(`registerFlow: ${id} already has a formula`);
  FLOW[id] = (c, p) => { ctxRows = c.rows; ctxClass = c.classification || {}; return fn(c, p) };
}
/** The building blocks the formulas above are made of, for a lab formula (src/lab/index.ts): the call's broker grid
    (grid0 reads the rows of the call registerFlow wraps), the window, the Top-N cohort and its sums, the ratio and null
    rules of FORMULAS.md. A lab formula that needs another block adds it here, in its lab commit; a block that stays
    out is never a reason to copy one (two copies of a rule drift). What a block returns is shared with the released
    formulas (the grid and the cohorts are kept per call's rows): a lab formula reads it and never changes it; the
    cohort is handed out as a copy (check of steps 2-3, 2026-11-23, F6: a lab formula that sorted it would have changed
    a released output another principal is served). */
const cohortCopy = (...a: Parameters<typeof cohort>) => { const C = cohort(...a); return C ? C.slice() : C };
export const flowKit = { grid0, boardOnly, each, sided, mirrored, cohort:cohortCopy, cw, cmiss, cc, bw, aw, div, W, win, series, int,
  firstData, lastData, topBrokers, topOf, netOf, distance, percentile, zscore, meanSd, changeOf, lagOf, pastBand,
  /* EXEC-ALPHA-INDICATORS (2026-12-06): a broker list as FL34 reads it (a list, or a classification token) */
  resolveBrokers, classBrokers,
  /* EXEC-FL-UPDATE: the members of a chosen list in a grid (a typed list's brokers each on its own investor type) */
  selected:(g: Grid, R: FlowRows, list: unknown) => selectedMembers(g, R, list) } as const;
/** lots per transaction of p's cohort on one side, the cohort ranked exactly as p says (no side rule): the series FL08 and
    FL09 rank, read by their cards for the history */
export function transactionSize(ctx: FlowContext, p: FlowParams, side: 'buy' | 'sell'): Series { ctxRows = ctx.rows; ctxClass = ctx.classification || {}; return sizeLot(ctx, p, side) }

/* A parameter the caller leaves out takes the agreed default of the registry (FLOW_INDICATORS_SPEC.xlsx, Parameter_Terminal),
   never a fallback written in a function: FL26 without `scope` read 'all' in one place and 'topn' in another (Reviewer A,
   A4, 2026-10-30). The Terminal always sends every parameter; the Screener and the Backtest may not. */
const DEFAULTS: Record<string, FlowParams> = Object.fromEntries((REG as any).indicators.map((r: any) =>
  [r.id, Object.fromEntries(r.params.filter((q: any) => q.default !== undefined && q.kind !== 'button' && q.kind !== 'fixed').map((q: any) => [q.key, q.default]))]));
export const flowDefaults = (id: string): FlowParams => structuredClone(DEFAULTS[id] || {});

/** Run one indicator; an unknown id answers no output. EXEC-FL-SD-REF: an indicator with a Reference line chosen also
    answers where each of its series is against that line (withRefTests), the outputs the Screener and the Backtest test. */
export function computeFlow(id: string, ctx: FlowContext, params: FlowParams): FlowOut {
  const fn = FLOW[id];
  if (!fn) return {};
  const given = Object.fromEntries(Object.entries(params || {}).filter(([, v]) => v !== undefined));
  const p = { ...flowDefaults(id), ...given };
  return withRefTests(id, fn(ctx, p), p);
}

/* ---- EXEC-TERMINAL-REFINE R7 (UD279 A, the user 2026-12-15: "Misalkan user klik top N 3, rank top by N ... Maka bisa
   dijelaskan saja angka 3% kalau seleksinya ini, artinya adalah ini"): what a value at candle t reads, for the sentences
   of the Terminal's settings dialog ("Arti angka ini"), by the same ranking as the formulas above (cohort, topBrokers,
   topOf, frozen), so the brokers named are the brokers counted. Read once when the dialog paints, never per candle. ---- */
export interface FlowFacts {
  /** the Top-N cohort the value reads (a sided indicator: the line's side; FL18-FL20, FL44, FL45: frozen at the anchor) */
  codes?: string[];
  /** the N largest net buyers and net sellers of the window (FL24, FL25, FL48); FL14 its top buyers and top sellers */
  buy?: string[]; sell?: string[];
  /** FL15 the brokers that bought in the window, FL16 its net buyers (the even share divides by it) */
  k?: number;
  /** FL35 the window's largest net buyer */
  top?: string;
  /** FL46 the numerator's and the denominator's Top-N cohorts */
  num?: string[]; den?: string[];
}
/** How an indicator's brokers are named (the Terminal's src/data/flowTexts.json `facts`, written by
    scripts/build_flow_registry.py READING, so no shipped code names an indicator id): 'cohort' the Top-N cohort of the
    window ending at t (the default); 'sided' the line's own side's (sideParams: FL01-FL05, FL08, FL13); 'sided_day' the
    side's Top-N of the day t alone (FL33); 'both_sides' the top buyers and the top sellers (FL14); 'frozen' ranked once
    from the anchor to the last candle with data (FL18-FL20, FL44, FL45); 'bandar' the N largest net buyers and net
    sellers (FL24, FL25, FL48); 'gross_top' and 'net_top' FL15's and FL16's N and their count k; 'top_buyer' FL35's;
    'ratio_sides' FL46's two cohorts; 'none' no brokers. tests/calc/flow_facts.test.ts holds each to its formula. */
export type FactsRule = 'cohort' | 'sided' | 'sided_day' | 'both_sides' | 'frozen' | 'bandar' | 'gross_top' | 'net_top' | 'top_buyer' | 'ratio_sides' | 'none';
export function flowFacts(id: string, rule: FactsRule | string, ctx: FlowContext, params: FlowParams, t: number, side: 'buy' | 'sell' = 'buy'): FlowFacts {
  const given = Object.fromEntries(Object.entries(params || {}).filter(([, v]) => v !== undefined));
  const p: FlowParams = { ...flowDefaults(id), ...given }, R = ctx.rows;
  ctxRows = R; ctxClass = ctx.classification || {};
  if (rule === 'none' || !R.n || t < 0 || t >= R.N || !R.has[t]) return {};
  const names = (C: number[] | null | undefined) => C ? C.filter(b => b < R.brokers.length).map(b => R.brokers[b]) : undefined;
  const a = rule === 'sided_day' ? t : win(R, t, W(p));
  if (a === null) return {};
  if (rule === 'ratio_sides') {
    const one = (pre: string) => { const q = ratioSide(ctx, p, pre).q; return q.scope === 'topn' ? names(cohort(grid0(q), R, q, a, t)) : undefined };
    return { num:one('num_'), den:one('den_') };
  }
  const g = grid0(p), N = int(p.top, 3);
  if (rule === 'bandar') {
    const nets = new Float64Array(g.B); for (let b = 0; b < g.B; b++) nets[b] = bw(g, 'bv', b, a, t) - bw(g, 'sv', b, a, t);
    return { buy:names(topOf(R, N, b => nets[b])), sell:names(topOf(R, N, b => -nets[b])) };
  }
  if (rule === 'gross_top') {
    const m: Measure = p.unit === 'value' ? 'bv' : 'bl'; let k = 0; for (let b = 0; b < g.B; b++) if (bw(g, m, b, a, t) > 0) k++;
    return { codes:names(topBrokers(g, R, a, t, N, p.unit === 'value' ? 'gross_buy' : 'gross_buy_lots')), k };
  }
  if (rule === 'net_top') {
    let k = 0; for (let b = 0; b < g.B; b++) if (netOf(g, p, b, a, t) > 0) k++;
    return { codes:names(topOf(R, N, b => netOf(g, p, b, a, t))), k };
  }
  if (rule === 'top_buyer') { const [b] = topBrokers(g, R, a, t, 1, 'net_buy'); return b === undefined ? {} : { top:R.brokers[b] } }
  if (p.scope !== 'topn') return {};
  if (rule === 'both_sides') return { buy:names(cohort(g, R, sideParams(p, 'buy'), a, t)), sell:names(cohort(g, R, sideParams(p, 'sell'), a, t)) };
  if (rule === 'frozen') return { codes:names(frozen(ctx, p, g, anchorAt(ctx, p.anchor))) };
  return { codes:names(cohort(g, R, rule === 'sided' || rule === 'sided_day' ? sideParams(p, side) : p, a, t)) };
}

/* ==========================================================================
   The reference line of a Flow indicator (UD186, the user 2026-12-10; EXEC-FL-SD-REF, the user 2026-12-15): every
   indicator whose registry entry has the parameter `ref` (scripts/build_flow_registry.py ref_params; 28 today), one
   formula for the Terminal's line and colour (data/refLine.ts), the Screener and the Backtest (computeFlow above).
   - Average: the mean of the last n values up to the candle, the candle included, only where all n exist (a gap starts
     it again): meanOfLast, the rule FL14's 10-day line had.
   - Percentile: the q-th percentile of the last n values up to the candle (linear interpolation between the closest
     ranks, Excel PERCENTILE.INC), only where all n exist.
   - Standard deviation (EXEC-FL-SD-REF, UD282: "Pakai 1 SD 120 sesi"; the candle itself is not counted, the user: "tidak"):
     two lines, the mean ± k standard deviations (population) of the n values BEFORE the candle, only where all n exist:
     pastBand, FL34's band with the user's k.
   Every line reads the candle and the ones before it, never a later one (the Backtest's look-ahead gate computes every
   choice through computeFlow: apps/backtest-worker/tests/lookahead.test.ts).
   ========================================================================== */
export interface RefChoice { kind: 'avg' | 'pctl' | 'sd'; n: number; q: number; k?: number }

/** the reference line chosen in p (`ref`; `ref_avg`; `ref_pct` over `ref_window`; `ref_sd` over `ref_sd_len`), or null when
    it is off; a number outside its rule takes the registry's default */
export function refOf(p: any): RefChoice | null {
  const k = p?.ref;
  if (k === 'avg') { const n = Math.floor(Number(p.ref_avg)); return { kind:'avg', n:n >= 2 ? n : 20, q:0 } }
  if (k === 'pctl') { const n = Math.floor(Number(p.ref_window)), q = Number(p.ref_pct); return { kind:'pctl', n:n >= 2 ? n : 40, q:q > 0 && q < 100 ? q : 90 } }
  if (k === 'sd') { const n = Math.floor(Number(p.ref_sd_len)), s = Number(p.ref_sd); return { kind:'sd', n:n >= 2 ? n : 120, q:0, k:s > 0 && Number.isFinite(s) ? s : 1 } }
  return null;
}

/** the q-th percentile of the last n values up to t, t included; missing unless all n are present */
export function percentileOfLast(x: Series, n: number, q: number): Series {
  const out: Series = new Array(x.length).fill(null);
  if (!(n >= 1) || !(q >= 0 && q <= 100)) return out;
  /* CHK1210-A4-8: the window kept sorted as it moves (one value out, one in, each placed by a binary search), not sorted
     again at every candle: 60,000 intraday candles at n = 250 took 2.5 s */
  const h = (n - 1) * q / 100, lo = Math.floor(h), w: number[] = [];
  const at = (v: number) => { let a = 0, b = w.length; while (a < b) { const m = (a + b) >> 1; if (w[m] < v) a = m + 1; else b = m } return a };
  for (let t = 0; t < x.length; t++) {
    const v = x[t];
    if (v === null) { w.length = 0; continue }            // a gap starts the window again
    if (w.length === n) w.splice(at(x[t - n] as number), 1);
    w.splice(at(v), 0, v);
    if (w.length === n) out[t] = lo + 1 < n ? w[lo] + (h - lo) * (w[lo + 1] - w[lo]) : w[lo];
  }
  return out;
}

/** A series read against its reference line: the line (a band's upper line), a band's lower line, and per candle whether
    the value is above the line (a band: above its upper line), below it (a band: below its lower line) and, for a band,
    outside it on either side: 1 or 0, null where the value or the line is missing (the line's first n candles). A band
    decides outside as FL34's does (pastBand's tolerance: a constant series is inside its zero-width band). */
export interface RefRead { line: Series; lower: Series | null; above: Series; below: Series; out: Series | null }
export function refRead(x: Series, c: RefChoice): RefRead {
  if (c.kind === 'sd') {
    const { upper, lower, band } = pastBand(x, c.n, c.k ?? 1), N = x.length;
    const above = series(N), below = series(N), out = series(N);
    for (let t = 0; t < N; t++) {
      const v = x[t], b = band[t];
      if (v === null || b === null) continue;
      const outside = b < 2, high = outside && v > ((upper[t] as number) + (lower[t] as number)) / 2;
      out[t] = outside ? 1 : 0; above[t] = high ? 1 : 0; below[t] = outside && !high ? 1 : 0;
    }
    return { line:upper, lower, above, below, out };
  }
  const line = c.kind === 'avg' ? meanOfLast(x, c.n) : percentileOfLast(x, c.n, c.q);
  /* ERRORS M1413 (A3-F3): the band's tolerance (pastBand) here too: a running mean keeps the rounding of values that left
     its window, so a value equal to its line read above or below it (GOTO, a flat 0 against an average of -1.9e-16) */
  const side = (f: (v: number, l: number, eps: number) => boolean): Series => x.map((v, t) => {
    const l = line[t]; return v === null || l === null ? null : f(v, l, 1e-9 * Math.max(1, Math.abs(l))) ? 1 : 0 });
  return { line, lower:null, above:side((v, l, eps) => v > l + eps), below:side((v, l, eps) => v < l - eps), out:null };
}

/** the outputs a reference line is drawn for: the indicator's own series, not its helper lines */
export const REF_SKIP: ReadonlySet<string> = new Set(['change', 'upper', 'lower', 'band', 'zero']);
/** a parameter of the reference line (the choice `ref` and every number shown only with one of its choices): it changes
    no value of the indicator's own series, only the reference tests computeFlow adds (the Screener's probes skip it) */
export const isRefParam = (q: { key: string; when?: Record<string, unknown> }): boolean => q.key === 'ref' || (!!q.when && 'ref' in q.when);
/** where a series is against its reference line, as the outputs computeFlow adds (`<series>_<test>`): above the line (a
    band: its upper line), below it (a band: its lower line), outside a band on either side (a band only) */
export const REF_TESTS = ['above', 'below', 'out'] as const;
export type RefTest = typeof REF_TESTS[number];
/* derived from the registry, never a list of ids: every indicator with the parameter `ref`, each of its own series */
/* EXEC-TRADE-FLOW-IND: an entry may name them itself (`ref_outputs`: its own series among several lines, e.g. the fast
   line but not the slow one, a value but not the state that colours it) */
const REF_KEYS: Record<string, string[]> = Object.fromEntries((REG as any).indicators.filter((r: any) => r.params.some((q: any) => q.key === 'ref'))
  .map((r: any) => [r.id, Array.isArray(r.ref_outputs) ? r.outputs.filter((k: string) => r.ref_outputs.includes(k)) : r.outputs.filter((k: string) => !REF_SKIP.has(k))]));
/** the series of indicator `id` a reference line is drawn for (none without the parameter `ref`) */
export const refKeysOf = (id: string): readonly string[] => REF_KEYS[id] || [];

/** computeFlow's answer with, when a reference line is chosen, `<k>_above`, `<k>_below` and (a band) `<k>_out` for every
    series k the line is drawn for (refRead) */
function withRefTests(id: string, out: FlowOut, p: FlowParams): FlowOut {
  const keys = REF_KEYS[id], c = keys && refOf(p);
  if (!c) return out;
  for (const k of keys) {
    const x = out[k]; if (!Array.isArray(x)) continue;
    const r = refRead(x, c);
    out[k + '_above'] = r.above; out[k + '_below'] = r.below;
    if (r.out) out[k + '_out'] = r.out;
  }
  return out;
}

/* ==== EXEC-LIVE-PARITY stage 3 (the user 2026-12-27: "B. Buka semua, termasuk indikator baru", "Mulai tahap 3"): FL53-FL62 released, their formulas
   moved here from src/lab/index.ts as they were (lab since 2026-12-06 to 2026-12-24). ==== */
const K = flowKit;
/* ==== EXEC-ALPHA-INDICATORS: the Flow indicators FL53-FL56 (lab since 2026-12-06), from the broker rows ==== */

/** FA of each candle from p's boards (every broker, both investor types; each trade counted once, on its buy side): the
    lots bought x 100 shares / the buy transactions^3 x the display multiplier, summed over the candle first (the
    specification's rule 4: never an average of smaller FAs). Missing where the candle has no broker row, a row without
    its transaction count, or no transaction. `vol` is the same shares, for FL54's z-score. */
export function faOf(c: FlowContext, p: FlowParams): { fa: Series; vol: Series } {
  const R = c.rows, g = K.grid0({ ...p, investors: null }), k = Number(p.multiplier), fa = K.series(R.N), vol = K.series(R.N);
  if (!(Number.isFinite(k) && k > 0)) return { fa, vol };
  for (let t = 0; t < R.N; t++) {
    if (!R.has[t]) continue;
    vol[t] = K.aw(g, 'bl', t, t) * 100;
    if (K.cmiss(g, null, t, t)) continue;
    const f = K.aw(g, 'bf', t, t);
    if (f > 0) fa[t] = (vol[t] as number) / f ** 3 * k;
  }
  return { fa, vol };
}
/** The q-th percentile (0-100, linear interpolation between the closest ranks: Excel PERCENTILE.INC, Pine
    ta.percentile_linear_interpolation) of the last n values up to t, t included; missing unless all n are present. */
export function percentileLine(x: Series, n: number, q: number): Series {
  const out: Series = new Array(x.length).fill(null);
  if (!(q >= 0 && q <= 100)) return out;
  let run = 0;
  for (let t = 0; t < x.length; t++) {
    run = x[t] === null ? 0 : run + 1;
    if (run < n) continue;
    const w = (x.slice(t - n + 1, t + 1) as number[]).sort((a, b) => a - b), h = (n - 1) * q / 100, lo = Math.floor(h);
    out[t] = lo + 1 < n ? w[lo] + (h - lo) * (w[lo + 1] - w[lo]) : w[lo];
  }
  return out;
}
const flag = (x: Series, line: Series): Series => x.map((v, i) => v === null || line[i] === null ? null : above(v, line[i] as number) ? 1 : 0);

/* FL53 EDGE Frequency Analyzer (the user: "bisa dikalkulate dulu baru nanti di indikator tersebut kita bisa tambahkan
   average line, rolling percentile"): FA, its average (SMA) and its rolling percentile line, each adjustable, and
   whether FA is above each line */
registerFlow('FL53', (c, p) => {
  const { fa } = faOf(c, p), average = sma(fa, K.int(p.avg, 20)), pctl = percentileLine(fa, Math.max(2, K.int(p.pct_window, 40)), Number(p.pct));
  return { fa, average, pctl, above_avg: flag(fa, average), above_pctl: flag(fa, pctl) };
});
/* FL54 EDGE Block Frequency Anomaly (the user's "B ... jadi saya bisa contrast"): I62's rules on FL53's FA and the same
   broker volume, so the orange bar of the two can be compared */
registerFlow('FL54', (c, p) => {
  const { fa, vol } = faOf(c, p);
  const { fa_average, ...rest } = blockSpikes(fa, vol, { ...p, average_length: K.int(p.average_length, 55), z_length: K.int(p.z_length, 60) });
  return { fa, average: fa_average, ...rest };
});
/** The Rupiah net buy (buy value - sell value) of the brokers C (null: every broker) on grid g over the last W candles */
const netOver = (c: FlowContext, p: FlowParams, g: ReturnType<typeof K.grid0>, C: number[] | null) => {
  const value = K.each(c.rows, K.W(p, 50), (a, t) => K.cw(g, C, 'bv', a, t) - K.cw(g, C, 'sv', a, t));
  return { value, zero: value.map(v => v === null ? null : 0) };
};
/* FL55 Foreign Strength (the user's answer "Total rupiah net buy"): the foreign investors' net buy in Rupiah, every
   broker, over the rolling period; its zero line carries the zones (green above, red below) */
registerFlow('FL55', (c, p) => netOver(c, p, K.grid0({ ...p, investors: ['Foreign'] }), null));
/* FL56 Broker Strength (the user's answer "Satu kelompok"): the same for one broker group, the institutional-heavy (the
   default) or the retail-heavy list, each list editable and reset to today's classification as FL34's; an empty list
   draws nothing, never a 0 */
registerFlow('FL56', (c, p) => {
  const R = c.rows, retail = p.group === 'retail';
  const want = new Set(K.resolveBrokers(c, retail ? p.retail : p.inst, () => K.classBrokers(c, retail ? 'Retail-heavy' : 'Institutional-heavy')));
  if (!want.size) return { value: K.series(R.N), zero: K.series(R.N) };
  return netOver(c, p, K.grid0(p), R.brokers.map((b, k) => want.has(b) ? k : -1).filter(k => k >= 0));
});

/* ==== UD185: FL57 Group Activity Bubbles (lab since 2026-12-10) ====
   The user 2026-12-09/10: "ketika ada satu investor group atau broker atau the broker group, membeli atau menjual, maka ada
   bubble di candle"; "seberapa besar mereka net buy dan net sell in LOT. Kalau besar maka makin besar"; "ambang relatif bisa
   di adjust top X % dan X prev sessions ... Minimal lot. Tanpa ambang." `net`: the group's net lots of the candle (bought
   minus sold, the chosen boards and investor types); `shown`: 1 when the candle passes the rule, 0 when it does not (null
   while it cannot be told). Relative reads only the N earlier candles that have a value, never t's later ones. */
export function bubbleShown(net: Series, rule: string, topPct: number, n: number, minLots: number): Series {
  const out: Series = new Array(net.length).fill(null);
  /* CHK1210-A3-7: the N earlier candles WITH a value (a candle without broker rows is skipped, it does not start the count
     again); CHK1210-A3-3: the rank in whole numbers ((100 - X) x N / 100), a float product fell one rank short */
  const past: number[] = [];
  for (let t = 0; t < net.length; t++) {
    const v = net[t];
    if (v === null) continue;
    if (rule === 'none') out[t] = v !== 0 ? 1 : 0;
    else if (rule === 'min') out[t] = v !== 0 && Math.abs(v) >= minLots ? 1 : 0;
    else if (past.length >= n) {
      const h = past.slice(past.length - n).sort((a, b) => a - b), q = Math.min(n - 1, Math.floor((100 - topPct) * n / 100 + 1e-9));
      out[t] = v !== 0 && Math.abs(v) >= h[q] ? 1 : 0;
    }
    past.push(Math.abs(v));
  }
  return out;
}
registerFlow('FL57', (c, p) => {
  const R = c.rows, g = K.grid0(p), net = K.series(R.N), group = String(p.group ?? 'investor');
  const list = group === 'inst' ? K.resolveBrokers(c, p.inst, () => K.classBrokers(c, 'Institutional-heavy'))
    : group === 'retail' ? K.resolveBrokers(c, p.retail, () => K.classBrokers(c, 'Retail-heavy'))
    : group === 'list' ? K.resolveBrokers(c, p.list, () => []) : null;
  /* EXEC-FL-UPDATE (UD270): the chosen list may name each broker's investor type, or a group (shared/broker-entries.ts) */
  const C = group === 'list' ? K.selected(g, R, list) : list ? R.brokers.map((b, k) => list.includes(b) ? k : -1).filter(k => k >= 0) : null;
  if (!C || C.length) for (let t = 0; t < R.N; t++) if (R.has[t]) net[t] = K.cw(g, C, 'bl', t, t) - K.cw(g, C, 'sl', t, t);
  const pct = Number(p.top_pct), minLots = Number(p.min_lots);
  return { net, shown: bubbleShown(net, String(p.rule ?? 'relative'), pct >= 1 && pct <= 100 ? pct : 20, Math.max(2, K.int(p.lookback, 120)), Number.isFinite(minLots) && minLots >= 0 ? minLots : 100000) };
});

/* ==== EXEC-TRADE-FLOW-IND: the five Trade Flow indicators (lab since 2026-12-24) ====
   The user 2026-12-24: "kita bisa mulai dulu dari indikator trade flow yang tadi sudah kamu buat mockupnya ... ready di
   terminal, screener Dan backtest". They read the stock's trade flow (FlowContext.trade, calc/flow.ts TradeFlow): per
   candle the Rupiah, lots and trades of the aggressive buys (B) and the aggressive sells (S), the side whose order came
   last, Regular board, the whole day. Formulas and evidence: verification/stockbit_intraday_flow/README.md, "Indicator
   candidates", and indicator_study/ (s3, s5, s7); each value at a candle reads that candle and earlier ones only.
   Shared rules: no value on a candle without trade flow, nor while a window reaches before the first candle that has
   it; inside a window a candle without trade flow adds nothing; a ratio whose divisor is 0 has no value. */
type TradeMeasure = 'bv' | 'sv' | 'bl' | 'sl' | 'bf' | 'sf';
interface TradeSums { N: number; first: number; has: Uint8Array; pre: Record<TradeMeasure, Float64Array>; miss: Partial<Record<TradeMeasure, Int32Array>>; day(m: TradeMeasure, t: number): number }
const tradeMemo = new WeakMap<object, TradeSums>();
/** the trade flow of the call's candles with running sums (one pass per context); null when the context carries none. A
    count the source lacks (NaN) is counted beside the sum (`miss`), never added to it: added, one such candle left every
    later candle without a value, not only the windows that read it (ERRORS M1414, A3-F2) */
function tradeOf(c: FlowContext): TradeSums | null {
  const T = c.trade, N = c.rows.N;
  if (!T || T.has.length < N) return null;
  let s = tradeMemo.get(T);
  if (!s || s.N !== N) {
    let first = N; for (let t = 0; t < N; t++) if (T.has[t]) { first = t; break }
    const pre = {} as Record<TradeMeasure, Float64Array>;
    const miss: TradeSums['miss'] = {};
    for (const m of ['bv', 'sv', 'bl', 'sl', 'bf', 'sf'] as const) {
      const a = new Float64Array(N + 1); let gone: Int32Array | null = null;
      for (let t = 0; t < N; t++) {
        const v = T.has[t] ? T[m][t] : 0, ok = Number.isFinite(v);
        a[t + 1] = a[t] + (ok ? v : 0);
        if (!ok) gone ??= new Int32Array(N + 1).fill(0);
        if (gone) gone[t + 1] = gone[t] + (ok ? 0 : 1);
      }
      pre[m] = a; if (gone) miss[m] = gone;
    }
    s = { N, first, has: T.has, pre, miss, day: (m, t) => T.has[t] ? T[m][t] : 0 };
    tradeMemo.set(T, s);
  }
  return s;
}
/** the sum of measure m over the candles a..t; NaN when one of them has no figure of m */
const tsum = (s: TradeSums, m: TradeMeasure, a: number, t: number) => { const g = s.miss[m]; return g && g[t + 1] > g[a] ? NaN : s.pre[m][t + 1] - s.pre[m][a] };
/** for every candle with trade flow whose window of W candles lies inside the data: fn(window start, candle) */
function eachTrade(c: FlowContext, W: number, fn: (s: TradeSums, a: number, t: number) => Num): Series {
  const out = K.series(c.rows.N), s = tradeOf(c);
  if (s && W >= 1) for (let t = 0; t < s.N; t++) { const a = t - W + 1; if (s.has[t] && a >= s.first) out[t] = fn(s, a, t) }
  return out;
}
const pct = (a: number, b: number): Num => { const v = K.div(a, b); return v === null ? null : 100 * v };
/** 100 x (B - S) / (B + S) in Rupiah over the last W candles */
const netRatio = (c: FlowContext, W: number): Series => eachTrade(c, W, (s, a, t) => { const B = tsum(s, 'bv', a, t), S = tsum(s, 'sv', a, t); return pct(B - S, B + S) });
/** the candle's direction against the close before it: 1 up, -1 down, 0 flat or not known (no close on either) */
const candleDir = (c: FlowContext, t: number) => { const x = c.close[t], y = closeBefore(c, t); return x === null || y === null ? 0 : x > y ? 1 : x < y ? -1 : 0 };

/* FL58 Trade Flow · Net Ratio: the net of the aggressive buys over all aggressive trades, in %, over the window; its slow
   line the same over a longer window */
registerFlow('FL58', (c, p) => ({ value: netRatio(c, K.W(p, 5)), slow: netRatio(c, K.int(p.slow_window, 20)) }));

/* FL59 Trade Flow · Up-Day Net: the same net ratio counted only on the candles of the window that closed above the close
   before them (`value`), and only on those that closed below it (`down`); no value while the window holds no such candle
   with a trade */
registerFlow('FL59', (c, p) => {
  const one = (dir: 1 | -1) => eachTrade(c, K.W(p, 20), (s, a, t) => {
    let B = 0, S = 0;
    for (let k = a; k <= t; k++) if (candleDir(c, k) === dir) { B += s.day('bv', k); S += s.day('sv', k) }
    return pct(B - S, B + S);
  });
  return { value: one(1), down: one(-1) };
});

/* FL60 Trade Flow · Price Gap: per candle the average price the aggressive buyers paid over the average price the
   aggressive sellers got, minus 1 (a candle needs lots on both sides; its sessions' lots are on one share basis, put
   there by the caller (shared/price-basis.ts tradedSteps, ERRORS M1401), so a split inside a weekly or monthly candle does
   not move it), then the mean over the window weighted by each candle's traded Rupiah, in % */
registerFlow('FL60', (c, p) => ({ value: eachTrade(c, K.W(p, 20), (s, a, t) => {
  let num = 0, den = 0;
  for (let k = a; k <= t; k++) {
    const B = s.day('bv', k), S = s.day('sv', k), bl = s.day('bl', k), sl = s.day('sl', k);
    if (!(B > 0 && S > 0 && bl > 0 && sl > 0)) continue;
    num += ((B / bl) / (S / sl) - 1) * (B + S); den += B + S;
  }
  return pct(num, den);
}) }));

/* FL61 Trade Flow · Unexplained Move: how far the price moved beyond what its own trade flow explains. Per candle x = the
   net ratio of the candle as a fraction (0 without a trade) and y = the close's change in % (limited to +-35, 0 where a
   close is missing). The line y = a + b x is fitted on the F candles BEFORE the candle (least squares), the candle's
   residual is y - (a + b x), and the value is the sum of the last W residuals over (the sample standard deviation of y
   over the last F candles x sqrt(W)): in standard deviations. `zone` is 1 at or above +level, 2 at or below -level, else 0
   (the Terminal's colours). */
export const MOVE_LIMIT = 35;
registerFlow('FL61', (c, p) => {
  const N = c.rows.N, W = K.W(p, 5), F = Math.max(3, K.int(p.baseline, 60)), level = Number(p.level) > 0 ? Number(p.level) : 1.5;
  const value = K.series(N), zone = K.series(N), s = tradeOf(c);
  if (!s) return { value, zone };
  const x = new Float64Array(N), y = new Float64Array(N);
  for (let t = 0; t < N; t++) {
    const B = s.day('bv', t), S = s.day('sv', t); x[t] = B + S > 0 ? (B - S) / (B + S) : 0;
    const a = c.close[t], b = closeBefore(c, t); y[t] = a === null || b === null || !b ? 0 : Math.max(-MOVE_LIMIT, Math.min(MOVE_LIMIT, 100 * (a / b - 1)));
  }
  const run = (v: (t: number) => number) => { const a = new Float64Array(N + 1); for (let t = 0; t < N; t++) a[t + 1] = a[t] + v(t); return a };
  const px = run(t => x[t]), py = run(t => y[t]), pxx = run(t => x[t] * x[t]), pxy = run(t => x[t] * y[t]), pyy = run(t => y[t] * y[t]);
  const over = (q: Float64Array, a: number, t: number) => q[t + 1] - q[a];
  /* the residual of candle k, its line fitted on k - F .. k - 1 */
  const res = new Float64Array(N).fill(NaN);
  for (let k = s.first + F; k < N; k++) {
    const a = k - F, mx = over(px, a, k - 1) / F, my = over(py, a, k - 1) / F, vx = over(pxx, a, k - 1) / F - mx * mx;
    if (!(vx > 1e-12)) continue;
    const b = (over(pxy, a, k - 1) / F - mx * my) / vx;
    res[k] = y[k] - (my - b * mx + b * x[k]);
  }
  for (let t = s.first + F + W - 1; t < N; t++) {
    if (!s.has[t]) continue;
    let sum = 0; for (let k = t - W + 1; k <= t; k++) sum += res[k];
    const a = t - F + 1, my = over(py, a, t) / F, sd = Math.sqrt(Math.max(0, (over(pyy, a, t) - F * my * my) / (F - 1)));
    if (!Number.isFinite(sum) || !(sd > 0)) continue;
    const v = sum / (sd * Math.sqrt(W));
    value[t] = v; zone[t] = v >= level ? 1 : v <= -level ? 2 : 0;
  }
  return { value, zone };
});

/* FL62 Trade Flow · Ticket Size Ratio: the Rupiah per aggressive buy trade over the Rupiah per aggressive sell trade,
   each summed over the window first; no value where a count is missing or a side has no trade */
registerFlow('FL62', (c, p) => ({ value: eachTrade(c, K.W(p, 20), (s, a, t) => {
  const b = K.div(tsum(s, 'bv', a, t), tsum(s, 'bf', a, t)), q = K.div(tsum(s, 'sv', a, t), tsum(s, 'sf', a, t));
  return b === null || q === null ? null : K.div(b, q);
}) }));
