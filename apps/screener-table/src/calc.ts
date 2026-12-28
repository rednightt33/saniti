/* What one stock contributes to the table: every series of series.json computed with the Screener's own modules
   (metrics.ts resolveSeries, condition.ts bindTest and conditionSignal, evaluate.ts compareAt, the Terminal's formulas behind them), read
   at the bar the Screener evaluates: the stock's last bar on or before the evaluation date, and for a Flow series its last candle with data.

   Two shortcuts, each the same formula on the same rows (tests/calc.test.ts holds them equal to the plain way):
   - one broker: the other brokers' rows of a day, investor type and board are summed into one row before the formula
     runs, since a figure of a chosen broker reads the others as a sum only (stage 0: 46,000 pairs in 5 minutes, not an hour);
   - a broker's cost since N days ago (the entries whose `compute` is `anchored`): each day's cut of the rows is made
     once for all of them (flowscreener.ts anchoredAt makes it per indicator).

   What is kept of a series (Float32): a number its newest KEEP days; a line how far the first side is from the second now (positive
   above), the side it is on (1 above, 2 below, 3 both, 0 neither), how many days ago it last crossed above and below, then how many days ago it last stood above and below; a signal how many days ago its state and its event were last seen;
   a figure against its own past (past.ts) its newest PAST_WHEN days.
   NEVER: not within WITHIN days. NaN: no value (too little history, no data). */
import '@edge-lab';
import { resolveSeries, tickerCalc, type ResolvedSeries, type TickerBars, type TickerCalc } from '../../edge-bff/screener/src/core/metrics.ts';
import { bindTest, conditionSignal, type BindContext, type BoundCondition } from '../../edge-bff/screener/src/core/condition.ts';
import { compareAt, evaluationBar, valueAt, viewOfSeries, type Operand } from '../../edge-bff/screener/src/core/evaluate.ts';
import { brokerFlowRows, type BrokerRowsLike, type TickerFlow } from '../../edge-bff/screener/src/core/flowmetrics.ts';
import { firstCandle, sliceContext, terminalParams } from '../../edge-bff/screener/src/core/flowscreener.ts';
import { Calc } from '../../edge-bff/backtest/src/core/conditions.ts';
import type { Frames } from '../../edge-bff/backtest/src/core/frames.ts';
import { computeFlow } from '../../edge-bff/terminal/src/calc/flow.ts';
import { BY_ID } from '../../edge-bff/backtest/src/core/registry.ts';
import { BROKER, CLASS, PAST_WHEN, WITHIN, atTf, fits, type FrameInfo, type PastKind } from './keys.ts';
import { pastInto } from './past.ts';

export const KEEP = 21;            // days kept of a number: today and the 20 before it, all that 20 days of crossings and a change over 10 need
export const NEVER = -1;
export type Group = 'tech' | 'mtf' | 'flow' | 'trade' | 'past' | `tech-${string}`;   // what a series reads: daily prices, several timeframes at once, broker data, trade data, broker data of more days (past.ts), the prices of one shorter timeframe

export interface SeriesDef { key: string; group: Group; broker?: 1; kind: 'num' | 'line' | 'sig' | 'past'; ref?: any; /** of kind past: against what, and over how many days */ past?: [PastKind, number]; lhs?: any; rhs?: any; pct?: 1; now?: any; ev?: any }
export const widthOf = (s: Pick<SeriesDef, 'kind'>): number => s.kind === 'num' ? KEEP : s.kind === 'past' ? PAST_WHEN : s.kind === 'line' ? 6 : 2;
/** the two sides of a line for one direction: above and below may read another bar of the second side (a Donchian band
    holds the day's own high, so "above" reads the band of the day before; condition.ts compareLag), so both can be true */
type Side = { v: number } | { r: ResolvedSeries }; type Pair = [Side, Side];
export interface Bound { def: SeriesDef; width: number; num?: ResolvedSeries; above?: Pair; below?: Pair; now?: BoundCondition; ev?: BoundCondition }

/** The price series on the candles of a shorter timeframe: the same formulas, read at the stock's last candle, one step back being
    one candle. Left out: what counts from the start of a period longer than the candles kept (keys.ts fits). A figure scaled
    to a year takes the candles a year of the timeframe, not the days of one. */
export function onFrame(defs: readonly SeriesDef[], day: Record<string, string>, tf: string, f: FrameInfo): SeriesDef[] {
  return defs.filter(d => d.group === 'tech' && !(d.key.split('.')[0] in day)).flatMap(def => { const d = structuredClone(def); let ok = true;
    const walk = (o: any): void => { if (!o || typeof o !== 'object') return; if (o.kind === 'indicator') { if (BY_ID[o.indicator]?.params.some((p: any) => p.key === 'annualization_periods')) o.params = { ...o.params, annualization_periods: Math.round(f.per_year) }; ok &&= fits(o.params ?? {}, f) } Object.values(o).forEach(walk) };
    walk([d.ref, d.lhs, d.rhs, d.now, d.ev]); return ok ? [{ ...d, key: atTf(d.key, tf), group: `tech-${tf}` as Group }] : [] });
}
/** the brokers of a class in the place of its name: the class is each publication's own (IDX_Broker_Profile), so a broker that changes it is counted in the new one */
export const membersOf = (def: SeriesDef, classes: Record<string, string>): SeriesDef => { const name = def.ref?.params?.brokers?.[0]; if (typeof name !== 'string' || !name.startsWith(CLASS)) return def; const own = Object.keys(classes).filter(b => classes[b] === name.slice(CLASS.length)).sort(); if (!own.length) throw new Error(`No broker of the class ${name.slice(CLASS.length)} is named in this publication.`); return { ...def, ref: { ...def.ref, params: { ...def.ref.params, brokers: own } } } };
/** The series bound to a publication, and those it cannot give with the reason (a data set it does not carry). */
export function bindAll(defs: readonly SeriesDef[], ctx: BindContext): { bound: Bound[]; refused: Record<string, string> } {
  // a figure of broker types (FL34, FL56, FL57) has its earlier days too, by the types of today, as the Backtest reads it and the Terminal draws it (the user 2026-12-28, UD992: allowed, and said wherever such days are told: words.ts TYPES_TODAY). The core keeps it to its newest day (the user 2026-11-07), and the current Screener with it
  const own = { ...ctx, flowReach: KEEP, flow: ctx.flow && { ...ctx.flow, brokers: undefined, allDates: true } } as BindContext, bound: Bound[] = [], refused: Record<string, string> = {}, classes = (ctx as { brokerClasses?: Record<string, string> }).brokerClasses ?? {};
  const pair = (def: SeriesDef, op: 'gt' | 'lt'): Pair => { const rs = [...bindTest('side', { kind: 'state', lhs: def.lhs, op, rhs: def.rhs } as any, 'series', own).series]; return [def.lhs, def.rhs].map((s): Side => 'value' in s ? { v: s.value } : { r: rs.shift()! }) as Pair };
  for (const def0 of defs) try {
    const def = membersOf(def0, classes);
    const b: Bound = { def, width: widthOf(def) };
    if (def.kind === 'past' || def.kind === 'num') b.num = resolveSeries(def.ref, 'series', own as any);
    else if (def.kind === 'line') { b.above = pair(def, 'gt'); b.below = pair(def, 'lt') }
    else { if (def.now) b.now = bindTest('now', def.now, 'series', own); if (def.ev) b.ev = bindTest('event', def.ev, 'series', own) }
    bound.push(b);
  } catch (e) { refused[def0.key] = String((e as Error).message).slice(0, 300) }
  return { bound, refused };
}

export interface StockInput { bars: TickerBars; flow: Omit<TickerFlow, 'rows' | 'memo' | 'meter'>; rows(): BrokerRowsLike | undefined; /** the stock's intraday bars, for the formulas that read them (as the Backtest gives them, engine.ts) */ frames?: Frames }
/** The series of one stock, each computed once. `share: false` leaves the anchored entries to the core (the tests compare the two). */
export function reader(s: StockInput, rows: () => BrokerRowsLike | undefined, share = true): { t: TickerCalc; full: (r: ResolvedSeries) => ArrayLike<number | null | undefined> } {
  const flow: TickerFlow = { ...s.flow, rows, memo: new Map() as any }, t = { ...tickerCalc({ ...s.bars, flow } as TickerBars), ...(s.frames ? { calc: new Calc(s.bars.bars, undefined, { dates: s.bars.dates as string[], readFrames: s.frames }) } : {}) } as TickerCalc, done = new Map<string, ArrayLike<any>>(), cuts = new Map<string, any>(); let ctx: any = null, lo = 0;
  const context = () => { if (ctx) return ctx; const D = t.dates as string[], num = (x: unknown) => typeof x === 'number' && Number.isFinite(x) ? x : null, C = t.bars.C as ArrayLike<unknown>, V = t.bars.V as ArrayLike<unknown>; let hi = D.length; lo = 0;
    if (flow.first === null || flow.last === null) hi = 0; else { while (lo < hi && D[lo] < flow.first!) lo++; while (hi > lo && D[hi - 1] > flow.last!) hi-- }
    const dates = D.slice(lo, hi), have = rows(); return ctx = { rows: brokerFlowRows(have ?? EMPTY, dates), dates, close: dates.map((_, i) => num(C[lo + i])), before: lo > 0 ? num(C[lo - 1]) : null, volume: dates.map((_, i) => num(V[lo + i])), insider: [], classification: { ...flow.classification } } };
  function anchored(r: any): (number | null)[] {
    const c = context(), p = r.ref.params, n = p.anchor_sessions as number, q = terminalParams(r.flowEntry, p), R = c.rows, out: (number | null)[] = new Array(t.dates.length).fill(null); let last = R.N - 1; while (last >= 0 && !R.has[last]) last--;
    for (let d = Math.max(n, last - KEEP); d <= last; d++) { if (!R.has[d] || d - n < firstCandle(R)) continue; const k = `${n}:${d}`; let cut = cuts.get(k); if (!cut) cuts.set(k, cut = sliceContext(c, d - n, d));
      const v = (computeFlow(r.flowEntry.id, cut, { ...q, anchor: c.dates[d - n] }) as any)[r.ref.output]; out[lo + d] = v && typeof v[n] === 'number' ? v[n] : null }
    return out;
  }
  return { t, full: r => { let x = done.get(r.key); if (!x) done.set(r.key, x = share && (r as any).flowEntry?.compute === 'anchored' ? anchored(r) : r.full(t)); return x } };
}
const EMPTY: BrokerRowsLike = { rows: 0, dates: [], brokers: [], investor_types: ['Domestic', 'Foreign'], boards: ['Regular', 'Nego', 'Tunai'], D: [], B: [], I: [], M: [], BV: [], SV: [], BL: [], SL: [], BF: [], SF: [] };

/** Two sides that differ by less than arithmetic can tell are equal: an average kept as a running sum of a price that stands still is
    159.99999999999997, not above or under a close of 160, and nothing crossed anything on that day. */
const HAIR = 1e-9;
export function even(p: Operand, q: Operand): [Operand, Operand] {
  if (typeof p === 'number') return typeof q === 'number' ? [p, q] : [p, { ...q, get: i => near(p, q.get(i)) }];
  return [p, typeof q === 'number' ? q : { ...q, get: i => near(p.get(i), q.get(i)) }];
}
const near = (x: number, y: number): number => Math.abs(x - y) <= HAIR * Math.max(Math.abs(x), Math.abs(y)) ? x : y;
/** a pair that reads the second side of the day before: where both sides are true (today's low is the new low line, and under the
    one of yesterday) it is the pair that was broken, so the distance shown is to that line */
const lagged = (p: Pair): boolean => 'r' in p[1] && /"fn":"lag"/.test(String(p[1].r.key));
/** One series of a stock into `out` at `o`, read at bar `at` (none: every place stays NaN). */
export function compute(b: Bound, t: TickerCalc, full: (r: ResolvedSeries) => ArrayLike<any>, at: number, out: Float32Array, o: number): void {
  out.fill(NaN, o, o + b.width); if (at < 0) return;
  if (b.num && b.def.past) { pastInto(full(b.num), b.def.past, at, out, o); return }
  if (b.num) { const s = full(b.num); for (let d = 0; d < KEEP && at - d >= 0; d++) { const x = s[at - d]; if (typeof x === 'number' && Number.isFinite(x)) out[o + d] = x } return }
  if (b.above && b.below) {
    const view = ([p, q]: Pair): [Operand, Operand] => even(...([p, q].map(s => 'v' in s ? s.v : viewOfSeries(full(s.r))) as [Operand, Operand])), val = (x: Operand) => valueAt(x, at), U = view(b.above), D = view(b.below);
    // the side is the core's comparison; the distance is what a person reads beside it. A line may have ended (a Supertrend
    // that turned): then there is no side today, and its last crossing still counts
    const above = compareAt(U[0], 'gt', U[1], at), below = compareAt(D[0], 'lt', D[1], at), [x, y] = (above && below ? lagged(b.below!) ? D : U : above ? U : D).map(val), both = Number.isFinite(x) && Number.isFinite(y);
    if (both) { out[o] = b.def.pct ? (y ? (x / y - 1) * 100 : NaN) : x - y; out[o + 1] = +above + 2 * +below } let up = NEVER, down = NEVER;
    for (let d = 0; d < WITHIN; d++) { if (up < 0 && compareAt(U[0], 'crosses_above', U[1], at - d)) up = d; if (down < 0 && compareAt(D[0], 'crosses_below', D[1], at - d)) down = d }
    // where it last stood is not where it last crossed: from a day of two equal sides it crosses to either (ERRORS M1568)
    let over = NEVER, under = NEVER; for (let d = 0; d < WITHIN; d++) { if (over < 0 && compareAt(U[0], 'gt', U[1], at - d)) over = d; if (under < 0 && compareAt(D[0], 'lt', D[1], at - d)) under = d }
    if (both || up >= 0 || down >= 0 || over >= 0 || under >= 0) { out[o + 2] = up; out[o + 3] = down; out[o + 4] = over; out[o + 5] = under } return;
  }
  for (const [q, c] of [[0, b.now], [1, b.ev]] as const) { if (!c) continue; const s = conditionSignal(c, full as any, t.dates.length); if (!s) continue; out[o + q] = NEVER; for (let d = 0; d < WITHIN && at - d >= 0; d++) if (s[at - d]) { out[o + q] = d; break } }
}

/** What a series says on every bar of a stock, by the same comparisons `compute` reads its last one with (history.ts): a number's figures; on which side of a line it stands (1 above, 2 below, 3 both) and where it crossed; where a signal's state and its event are on */
export function everyBar(b: Bound, t: TickerCalc, full: (r: ResolvedSeries) => ArrayLike<any>): { num?: ArrayLike<any>; side?(i: number): number; up?(i: number): boolean; down?(i: number): boolean; on?: ArrayLike<any>[] } {
  if (b.num) return { num: full(b.num) };
  if (b.above && b.below) { const [U, D] = [b.above, b.below].map(([p, q]) => even(...([p, q].map(s => 'v' in s ? s.v : viewOfSeries(full(s.r))) as [Operand, Operand]))); return { side: i => +compareAt(U[0], 'gt', U[1], i) + 2 * +compareAt(D[0], 'lt', D[1], i), up: i => !!compareAt(U[0], 'crosses_above', U[1], i), down: i => !!compareAt(D[0], 'crosses_below', D[1], i) } }
  return { on: [b.now, b.ev].flatMap(c => { const s = c && conditionSignal(c, full as any, t.dates.length); return s ? [s] : [] }) };
}

/** The rows of one broker under the name the series are bound with, and the others of each day, investor type and board
    summed into one row. */
export function oneBroker(R: BrokerRowsLike, code: string): BrokerRowsLike {
  const b = R.brokers.indexOf(code), nI = R.investor_types.length, nM = R.boards.length, cells = R.dates.length * nI * nM, V = ['BV', 'SV', 'BL', 'SL', 'BF', 'SF'] as const, sum = V.map(() => new Float64Array(cells)), has = new Uint8Array(cells), own: number[] = [];
  for (let i = 0; i < R.rows; i++) { if (R.B[i] === b) { own.push(i); continue } const q = (R.D[i] * nI + R.I[i]) * nM + R.M[i]; has[q] = 1; for (let v = 0; v < 6; v++) sum[v][q] += R[V[v]][i] }
  // in the order of the days, as the store holds them
  const at: [number, number][] = own.map(i => [R.D[i], i]); for (let q = 0; q < cells; q++) if (has[q]) at.push([Math.floor(q / (nI * nM)), -1 - q]); at.sort((x, y) => x[0] - y[0]);
  const n = at.length, X: any = { rows: n, dates: R.dates, brokers: [BROKER, '~others'], investor_types: R.investor_types, boards: R.boards, D: new Uint16Array(n), B: new Uint16Array(n), I: new Uint8Array(n), M: new Uint8Array(n) }; for (const v of V) X[v] = new Float64Array(n);
  at.forEach(([d, i], j) => { X.D[j] = d; if (i >= 0) { X.I[j] = R.I[i]; X.M[j] = R.M[i]; for (const v of V) X[v][j] = R[v][i] } else { const q = -1 - i; X.B[j] = 1; X.I[j] = Math.floor(q / nM) % nI; X.M[j] = q % nM; V.forEach((v, k) => { X[v][j] = sum[k][q] }) } });
  return X;
}
/** The brokers a stock's rows name, sorted. */
export const brokersOf = (R: BrokerRowsLike): string[] => { const u = new Uint8Array(R.brokers.length); for (let i = 0; i < R.rows; i++) u[R.B[i]] = 1; return R.brokers.filter((_, k) => u[k]) };

/** The bar a series is read at: the last on or before the evaluation date; for a Flow series the last of those with data of its kind. */
export function barOf(dates: readonly string[], E: string, days?: Iterable<string>): number {
  const at = evaluationBar(dates, E); if (!days) return at; const has = days instanceof Set ? days : new Set(days); for (let i = at; i >= 0; i--) if (has.has(dates[i])) return i; return -1;
}
/** the series both groups read */
export const lendable = (past: readonly Bound[]): Set<string> => new Set(past.map(b => b.num!.key));
/** Series worked out once for two groups: the figures compared with their own past are made over more days (past.ts), and the figures of today are the newest of them */
export interface Lent { keys: ReadonlySet<string>; full: (r: ResolvedSeries) => ArrayLike<number | null | undefined> }
/** Every plain series of a group (`bound`, none of them for one broker) on a stock. `lent`: series that are taken from another reader of the same bars */
export function stockBlock(bound: readonly Bound[], s: StockInput, at: number, share = true, lent?: Lent): Float32Array {
  const own = reader(s, s.rows, share), { t } = own, full = lent ? (r: ResolvedSeries) => (lent.keys.has(r.key) ? lent : own).full(r) : own.full, out = new Float32Array(bound.reduce((a, b) => a + b.width, 0)); let o = 0; for (const b of bound) { compute(b, t, full, at, out, o); o += b.width } return out;
}
/** The series of one broker on a stock. `whole: true` runs them on every row (the tests compare). */
export function brokerBlock(bound: readonly Bound[], s: StockInput, R: BrokerRowsLike, code: string, at: number, whole = false): Float32Array {
  const rows = whole ? { ...R, brokers: R.brokers.map(c => c === code ? BROKER : c === BROKER ? '~' + BROKER : c) } : oneBroker(R, code); return stockBlock(bound, { ...s, rows: () => rows }, at, !whole);
}
