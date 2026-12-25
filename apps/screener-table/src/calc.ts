/* What one stock contributes to the table: every series of series.json computed with the Screener's own modules
   (metrics.ts resolveSeries, condition.ts bindTest and conditionSignal, evaluate.ts compareAt, the Terminal's formulas behind them), read
   at the bar the Screener evaluates: the stock's last bar on or before the evaluation date, and for a Flow series its last candle with data.

   Two shortcuts, each the same formula on the same rows (tests/calc.test.ts holds them equal to the plain way):
   - one broker: the other brokers' rows of a day, investor type and board are summed into one row before the formula
     runs, since a figure of a chosen broker reads the others as a sum only (stage 0: 46,000 pairs in 5 minutes, not an hour);
   - a broker's cost since N days ago (the entries whose `compute` is `anchored`): each day's cut of the rows is made
     once for all of them (flowscreener.ts anchoredAt makes it per indicator).

   What is kept of a series (Float32): a number its newest KEEP days; a line how far the first side is from the second now (positive
   above, 0 on it), then how many days ago it last crossed above and below; a signal how many days ago its state and its event were last seen.
   NEVER: not within WITHIN days. NaN: no value (too little history, no data). */
import '@edge-lab';
import { resolveSeries, tickerCalc, type ResolvedSeries, type TickerBars, type TickerCalc } from '../../edge-bff/screener/src/core/metrics.ts';
import { bindTest, conditionSignal, type BindContext, type BoundCondition } from '../../edge-bff/screener/src/core/condition.ts';
import { compareAt, evaluationBar, viewOfSeries, type Operand } from '../../edge-bff/screener/src/core/evaluate.ts';
import { brokerFlowRows, type BrokerRowsLike, type TickerFlow } from '../../edge-bff/screener/src/core/flowmetrics.ts';
import { firstCandle, sliceContext, terminalParams } from '../../edge-bff/screener/src/core/flowscreener.ts';
import { computeFlow } from '../../edge-bff/terminal/src/calc/flow.ts';
import { BROKER } from './keys.ts';

export const KEEP = 21;            // days kept of a number: today and the 20 before it, all that 20 days of crossings and a change over 10 need
export const WITHIN = 20;          // the most days a person may ask back ("within N days")
export const NEVER = -1;
export type Group = 'tech' | 'flow' | 'trade';
export interface SeriesDef { key: string; group: Group; broker?: 1; kind: 'num' | 'line' | 'sig'; ref?: any; lhs?: any; rhs?: any; pct?: 1; now?: any; ev?: any }
export const widthOf = (s: Pick<SeriesDef, 'kind'>): number => s.kind === 'num' ? KEEP : s.kind === 'line' ? 3 : 2;
type Side = { v: number } | { r: ResolvedSeries };
export interface Bound { def: SeriesDef; width: number; num?: ResolvedSeries; a?: Side; b?: Side; now?: BoundCondition; ev?: BoundCondition }

/** The series bound to a publication, and those it cannot give with the reason (a data set it does not carry). */
export function bindAll(defs: readonly SeriesDef[], ctx: BindContext): { bound: Bound[]; refused: Record<string, string> } {
  const own = { ...ctx, flowReach: KEEP, flow: ctx.flow && { ...ctx.flow, brokers: undefined } } as BindContext, bound: Bound[] = [], refused: Record<string, string> = {};
  const side = (s: any): Side => 'value' in s ? { v: s.value } : { r: resolveSeries(s, 'series', own as any, { as: 'side', test: 'state' }) };
  for (const def of defs) try {
    const b: Bound = { def, width: widthOf(def) };
    if (def.kind === 'num') b.num = resolveSeries(def.ref, 'series', own as any);
    else if (def.kind === 'line') { b.a = side(def.lhs); b.b = side(def.rhs) }
    else { if (def.now) b.now = bindTest('now', def.now, 'series', own); if (def.ev) b.ev = bindTest('event', def.ev, 'series', own) }
    bound.push(b);
  } catch (e) { refused[def.key] = String((e as Error).message).slice(0, 300) }
  return { bound, refused };
}

export interface StockInput { bars: TickerBars; flow: Omit<TickerFlow, 'rows' | 'memo' | 'meter'>; rows(): BrokerRowsLike | undefined }
/** The series of one stock, each computed once. `share: false` leaves the anchored entries to the core (the tests compare the two). */
export function reader(s: StockInput, rows: () => BrokerRowsLike | undefined, share = true): { t: TickerCalc; full: (r: ResolvedSeries) => ArrayLike<number | null | undefined> } {
  const flow: TickerFlow = { ...s.flow, rows, memo: new Map() as any }, t = tickerCalc({ ...s.bars, flow } as TickerBars), done = new Map<string, ArrayLike<any>>(), cuts = new Map<string, any>(); let ctx: any = null, lo = 0;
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

/** One series of a stock into `out` at `o`, read at bar `at` (none: every place stays NaN). */
export function compute(b: Bound, t: TickerCalc, full: (r: ResolvedSeries) => ArrayLike<any>, at: number, out: Float32Array, o: number): void {
  out.fill(NaN, o, o + b.width); if (at < 0) return;
  if (b.num) { const s = full(b.num); for (let d = 0; d < KEEP && at - d >= 0; d++) { const x = s[at - d]; if (typeof x === 'number' && Number.isFinite(x)) out[o + d] = x } return }
  if (b.a && b.b) {
    const view = (s: Side): Operand => 'v' in s ? s.v : viewOfSeries(full(s.r)), val = (s: Side) => 'v' in s ? s.v : full(s.r)[at], A = view(b.a), B = view(b.b), x = val(b.a), y = val(b.b);
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return;
    // the side it is on is the core's comparison; the distance is what a person reads beside it
    const above = compareAt(A, 'gt', B, at), below = compareAt(A, 'lt', B, at), far = b.def.pct ? (y ? (x / y - 1) * 100 : NaN) : x - y;
    out[o] = above ? Math.max(Number.isFinite(far) ? far : 0, 1e-9) : below ? Math.min(Number.isFinite(far) ? far : 0, -1e-9) : 0; out[o + 1] = out[o + 2] = NEVER;
    for (let d = 0; d < WITHIN; d++) { if (out[o + 1] < 0 && compareAt(A, 'crosses_above', B, at - d)) out[o + 1] = d; if (out[o + 2] < 0 && compareAt(A, 'crosses_below', B, at - d)) out[o + 2] = d }
    return;
  }
  for (const [q, c] of [[0, b.now], [1, b.ev]] as const) { if (!c) continue; const s = conditionSignal(c, full as any, t.dates.length); if (!s) continue; out[o + q] = NEVER; for (let d = 0; d < WITHIN && at - d >= 0; d++) if (s[at - d]) { out[o + q] = d; break } }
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
/** Every plain series of a group (`bound`, none of them for one broker) on a stock. */
export function stockBlock(bound: readonly Bound[], s: StockInput, at: number, share = true): Float32Array {
  const { t, full } = reader(s, s.rows, share), out = new Float32Array(bound.reduce((a, b) => a + b.width, 0)); let o = 0; for (const b of bound) { compute(b, t, full, at, out, o); o += b.width } return out;
}
/** The series of one broker on a stock. `whole: true` runs them on every row (the tests compare). */
export function brokerBlock(bound: readonly Bound[], s: StockInput, R: BrokerRowsLike, code: string, at: number, whole = false): Float32Array {
  const rows = whole ? { ...R, brokers: R.brokers.map(c => c === code ? BROKER : c === BROKER ? '~' + BROKER : c) } : oneBroker(R, code); return stockBlock(bound, { ...s, rows: () => rows }, at, !whole);
}
