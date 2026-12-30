/* What a figure says on every bar of one stock, from its candles and its broker rows alone: the one reading of a condition that the Screener's service (apps/screener-table src/calc.ts, after.ts) and a page both use (EXEC UD1034, the
   Terminal's chat: the days of a chart older than the 21 the service keeps are worked out in the reader's browser, "yang cepat dan efisien"). Nothing here reads a file, a table or a page. Whoever loads it brings the lab's formulas in first
   (`import '@edge-lab'`), as the service does. */
import { resolveSeries, tickerCalc, type ResolvedSeries, type TickerBars, type TickerCalc } from '../screener/src/core/metrics.ts';
import { bindTest, conditionSignal, type BindContext, type BoundCondition } from '../screener/src/core/condition.ts';
import { compareAt, viewOfSeries, type Operand } from '../screener/src/core/evaluate.ts';
import { brokerFlowRows, type BrokerRowsLike, type TickerFlow } from '../screener/src/core/flowmetrics.ts';
import { firstCandle, sliceContext, terminalParams } from '../screener/src/core/flowscreener.ts';
import { Calc } from '../backtest/src/core/conditions.ts';
import type { Frames } from '../backtest/src/core/frames.ts';
import { computeFlow } from '../terminal/src/calc/flow.ts';
import { BROKER, CLASS, PAST_WHEN, type PastKind } from '../screener2/src/keys.ts';

export const KEEP = 21;            // days kept of a number: today and the 20 before it, all that 20 days of crossings and a change over 10 need
export type Group = 'tech' | 'mtf' | 'flow' | 'trade' | 'past' | `tech-${string}`;   // what a series reads: daily prices, several timeframes at once, broker data, trade data, broker data of more days (past.ts), the prices of one shorter timeframe

export interface SeriesDef { key: string; group: Group; broker?: 1; kind: 'num' | 'line' | 'sig' | 'past'; ref?: any; /** of kind past: against what, and over how many days */ past?: [PastKind, number]; lhs?: any; rhs?: any; pct?: 1; now?: any; ev?: any }
export const widthOf = (s: Pick<SeriesDef, 'kind'>): number => s.kind === 'num' ? KEEP : s.kind === 'past' ? PAST_WHEN : s.kind === 'line' ? 6 : 2;
/** the two sides of a line for one direction: above and below may read another bar of the second side (a Donchian band
    holds the day's own high, so "above" reads the band of the day before; condition.ts compareLag), so both can be true */
export type Side = { v: number } | { r: ResolvedSeries }; export type Pair = [Side, Side];
export interface Bound { def: SeriesDef; width: number; num?: ResolvedSeries; above?: Pair; below?: Pair; now?: BoundCondition; ev?: BoundCondition }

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
/** what of a condition its days are read by: the kind of its figure and the size of its unit, and of a figure it is compared with */
export interface OnDays { kind: string; op: string; v: number | null; v2: number | null; n: number; w?: number; sh: number; times?: number; /** how many of the series' own units the number of the condition counts in: 1e9 for "Rp B" */ scale: number; /** its unit, for a percent that is nothing but arithmetic's rest */ pct?: 1; rp?: 1; with?: { how: string; scale: number } }
/** On which bars a condition holds, as the Screener would say on each of them (screen.ts column, daily). `x`: its own figure on a bar, `y`: the one it is compared with */
export function holdsOn(c: OnDays, N: number, x0: (i: number) => number, y: ((i: number) => number) | null, bars: () => ReturnType<typeof everyBar>): Uint8Array {
  const now = new Uint8Array(N), cross = c.op[0] === 'x'; let last = c.w ?? 1;
  if (c.kind === 'number') { const scale = c.scale; let x = (i: number) => { const v = x0(i); return c.pct && Math.abs(v) < 1e-9 ? 0 : v }, k = scale;
    if (c.with && y) { const ko = c.with.scale, own = x; const as = c.with.how === 'size' ? Math.abs : (v: number) => v; x = c.with.how !== 'per' ? j => as(own(j) / scale) - as(y(j) / ko * (ko / scale)) : j => { const z = y(j) / scale; return z > 0 ? own(j) / scale / z * (c.rp ? 100 : 1) : NaN }; k = 1 }
    const lo = Math.fround((c.v ?? 0) * k), hi = Math.fround((c.v2 ?? 0) * k), at = c.sh ? (j: number) => x(j) - x(j - c.sh) : x; let was = NaN;
    for (let j = c.sh; j < N; j++) { const y = Math.fround(at(j)); if (cross) { now[j] = +(c.op === 'xu' ? was <= lo && y > lo : was >= lo && y < lo); was = y } else now[j] = +(c.op === 'gt' ? y > lo : c.op === 'lt' ? y < lo : c.op === 'bt' ? y >= lo && y <= hi : y < lo || y > hi) } if (cross) last = c.n;
  } else if (c.kind === 'line') { const b = bars(); for (let j = 0; j < N; j++) now[j] = +(cross ? (c.op === 'xu' ? b.up! : b.down!)(j) : (b.side!(j) & (c.op === 'ab' ? 1 : 2)) !== 0); if (cross) last = c.n }
  else { const on = bars().on!; for (let j = 0; j < N; j++) now[j] = +on.some(s => !!s[j]); last = c.n }
  // on one, or on so many, of the newest candles; no signal is none in all of them
  const out = new Uint8Array(N), need = c.times ?? 1; let n = 0; for (let j = 0; j < N; j++) { n += now[j]; if (j >= last) n -= now[j - last]; out[j] = +(c.op === 'out' ? n === 0 : n >= need) } return out;
}
