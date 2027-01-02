/* What brokers paid for a stock, or sold it at, with any setting (EXEC UD1175; the user 2027-01-02: "loaders, broker X Y Z or insti inti dan investor type specific bisa?", "bukan hanya loaders tapi rolling vwap, anchored etc"): the average price of the six largest buyers
   among the institutional brokers, of foreigners alone, over 13 days or between two days. The table holds the choices of the catalog of a few of these; any other is worked out for every stock when it is asked for, from the broker days on the disk (deals.ts).

   What works a figure out is the Terminal's own formula (terminal/src/calc/flow.ts). Whose trades are counted is settled before it: the formula is given the rows of those brokers and clients alone, so its "top 6" are the six largest among them. Between two days it is given the candles
   of those days, and the price of now to hold the line against.

   The lots stand on the shares of the published prices (shared/price-basis.ts), as the chart has them. Where a corporate action is not decided yet there is no figure across it, and the answer names the stock (ERRORS M1814). */
import { lotFactor, type LotStep } from '../../edge-bff/shared/price-basis.ts';
import { brokerFlowRows } from '../../edge-bff/screener/src/core/flowmetrics.ts';
import { sliceContext } from '../../edge-bff/screener/src/core/flowscreener.ts';
import { computeFlow, loadersTable, type FlowContext } from '../../edge-bff/terminal/src/calc/flow.ts';
import type { ResolvedSeries } from '../../edge-bff/screener/src/core/metrics.ts';
import { compute, reader, type Bound } from './calc.ts';
import type { Deals, Rows } from './deals.ts';
import { EVERYONE, LOADERS, MOST_TOP } from './payers.ts';
import type { Bars } from './prices.ts';

/** One such figure. `n`: over its last so many candles, or since the candle so many before; `dates` in its place: of the days between those two, held against the price of now */
export interface Paid {
  metric: string; params: Record<string, unknown>; mode: 'window' | 'since'; n: number; dates?: { from: string; to: string };
  /** the brokers and clients that are counted: "AK", "AK:F", "@Institutional-heavy:D", "*:F" of every broker its foreign clients; none: all of them (payers.ts `whose`) */ of: string[];
  /** on how many of its newest days it is told */ days: number;
  /** what is told of it: the formula's own number (a percent), the price itself, or how far the last price is from it as a line (calc.ts compute) */ as: 'number' | 'price' | 'line' | /** who they are, by their places among the brokers, the largest first */ 'names' }
export interface PaidFrom { deals: Deals; bars: Bars; /** the market day it is, its place among those of the bars */ to: number; names: readonly string[]; classes: Record<string, string>; steps: Record<string, LotStep[]>; open: Record<string, { ex: string }[]>; /** the loaders' lines that were worked out, by whose and when: the gap, the line and the names are told of one reading */ lines?: Map<string, Lines> }
/** of each stock that has one, by its place: the loaders' line, the close it is held against, and who they are */ export type Lines = [number, { line: Num; close: Num; codes: string[] }][];

/** which sides of each broker are counted, by its place: 1 domestic, 2 foreign */
export function whoseOf(of: readonly string[], brokers: readonly string[], classes: Record<string, string>): Uint8Array {
  const out = new Uint8Array(brokers.length + 1).fill(of.length ? 0 : 3); for (const x of of) { const [, type, code, side] = /^(?:@([^:]+)|([^:@]+))(?::([DF]+))?$/.exec(x) ?? [], bit = !side || side.length > 1 ? 3 : side === 'F' ? 2 : 1; brokers.forEach((b, k) => { if (type ? classes[b] === type : b === code || code === EVERYONE) out[k] |= bit }) } return out;
}
/** the candles a stock may have missed broker data on, before the first its figure reads */
const SPARE = 5;
/** An average price since a candle is that of the window which begins there, for those it is of are settled over the same days: one reading of a stock's rows then gives it on every day (tests/paid.test.ts holds the two equal) */
const TWIN: Record<string, string> = { FL18: 'FL17', FL45: 'FL39', FL44: 'FL43' };
/** What is made of each broker's sums over the whole stretch, whatever it did on which day of it: the formula is then given the stretch as one candle. The cost of shares still held and each day's own largest buyers are not */
const SUMMED = new Set([...Object.entries(TWIN).flat(), LOADERS]);

type Num = number | null;
/** the rows of candles a to e as the formulas read them, each broker's added up into one candle whose price is `close` */
function asOne(r: Rows, at: Int32Array, a: number, e: number, close: Num, day: string): FlowContext {
  const B = r.brokers.length, had = new Uint8Array(B), xs = new Float64Array(4 * B); for (let k = 0; k < r.rows; k++) { const t = at[r.D[k]]; if (t < a || t > e) continue; const b = r.B[k], o = 4 * b; had[b] = 1; xs[o] += r.BV[k]; xs[o + 1] += r.SV[k]; xs[o + 2] += r.BL[k]; xs[o + 3] += r.SL[k] } return oneDay(r.brokers, had, xs, close, day);
}
/** the sums of some brokers (`had` 1, by their places: rupiah and lots bought and sold) as one candle of the formulas */
function oneDay(brokers: readonly string[], had: Uint8Array, xs: Float64Array, close: Num, day: string): FlowContext {
  // lots are whole shares; adding them up leaves a rest of some 1e-12, by which a broker that sold all it bought stood among the loaders (PEGE, ERRORS M2077)
  for (let b = 0; b < had.length; b++) if (had[b]) for (const c of [2, 3]) xs[4 * b + c] = Math.round(xs[4 * b + c] * 1e5) / 1e5;
  const ks = Array.from(had.keys()).filter(b => had[b]).sort((x, y) => brokers[x] < brokers[y] ? -1 : 1); const n = ks.length, col = (c: number) => { const out = new Float64Array(n); for (let k = 0; k < n; k++) out[k] = xs[4 * ks[k] + c]; return out }, none = new Float64Array(n).fill(NaN);
  return { rows: { n, N: 1, t: new Int32Array(n), b: Uint16Array.from(ks.keys()), inv: new Uint8Array(n), brd: new Uint8Array(n), bv: col(0), sv: col(1), bl: col(2), sl: col(3), bf: none, sf: none, brokers: ks.map(b => brokers[b]), has: new Uint8Array([1]) }, dates: [day], close: [close], before: null, volume: [null], insider: [], classification: {} } as unknown as FlowContext;
}
/** the line of the brokers that bought the most lots on balance, over the context's one candle: what all of them paid over the shares they bought, as the Terminal's Loaders box reads a group (loadersView.ts combinedRow) */
export function loadersLine(c: FlowContext, top: number): { line: Num; codes: string[] } {
  const T = loadersTable(c, { side: 'load', top, cost: 'avg', boards: ['Regular'], start: c.dates[0], end: c.dates[0] } as never), codes = T.rows.slice(0, T.nl).map(r => r.b), R = c.rows, own = new Set(codes); let V = 0, L = 0; for (let k = 0; k < R.n; k++) if (own.has(R.brokers[R.b[k]])) { V += R.bv[k]; L += R.bl[k] } return { line: L > 0 ? V / (100 * L) : null, codes };
}
const valueOf = (metric: string, c: FlowContext, params: Record<string, unknown>): Num[] => (computeFlow(metric, c, params as never) as Record<string, Num[]>).value ?? [], real = (x: unknown): Num => typeof x === 'number' && Number.isFinite(x) ? x : null;
/** the figure of a stretch that is one candle, and who it is of */
function ofOne(p: Paid, c: FlowContext, close: Num): { v: Num; codes: string[] } { if (p.metric !== LOADERS) return { v: real(valueOf(TWIN[p.metric] ?? p.metric, c, { ...p.params, window: 1 })[0]), codes: [] }; const { line, codes } = loadersLine(c, p.params.top as number); return { codes, v: p.as === 'names' ? codes.length : p.as === 'price' || line === null ? line : close === null ? null : 100 * (close / line - 1) } }
/** a stock's figure on its newest candles, by their places among all its candles; `at`: the one it is told of */
function figureOf(p: Paid, r: Rows, T: readonly string[], C: readonly Num[], steps: LotStep[] | undefined, open: readonly { ex: string }[] | undefined): { s: Num[]; at: number; codes?: string[] } | null {
  const end = T.length - 1, lo = T.findIndex(d => d >= r.dates[r.D[0]]), final = r.dates[r.D[r.rows - 1]]; let hi = end; while (hi >= 0 && T[hi] > final) hi--; if (lo < 0 || hi < lo) return null;
  if (steps?.length) { const f = lotFactor(steps); for (let k = 0; k < r.rows; k++) { const x = f(r.dates[r.D[k]]); if (x !== 1) { r.BL[k] *= x; r.SL[k] *= x } } }
  // the candle of each broker day, counted from the first that is read; a day that is no candle of the stock is left out, as the formulas leave it
  const at = new Int32Array(r.dates.length).fill(-1), has = new Uint8Array(hi - lo + 1); for (let k = 0, t = lo; k < r.rows; k++) { const d = r.D[k]; if (k && d === r.D[k - 1]) continue; while (t <= hi && T[t] < r.dates[d]) t++; if (T[t] === r.dates[d]) { at[d] = t - lo; has[t - lo] = 1 } }
  const first = has.indexOf(1), z = has.lastIndexOf(1), s: Num[] = new Array(T.length).fill(null); if (first < 0) return null;
  // across a corporate action that is not decided the lots are of two kinds of shares
  const whole = (a: number) => !open?.some(x => x.ex > T[lo + a] && x.ex <= T[end]), W = p.mode === 'window' ? p.n : p.n + 1, twin = TWIN[p.metric] ?? p.metric;
  let all: FlowContext | null = null, who: string[] = []; const context = () => all ??= { rows: brokerFlowRows(r, T.slice(lo, hi + 1)), dates: T.slice(lo, hi + 1), close: C.slice(lo, hi + 1), before: null, volume: new Array(hi - lo + 1).fill(null), insider: [], classification: {} } as unknown as FlowContext;
  /** what stood on candle e, counted from candle a, beside the price of candle `k` */
  const told = (a: number, e: number, k: number): Num => { if (a < first || !has[e] || !whole(a)) return null;
    if (SUMMED.has(p.metric)) { const x = ofOne(p, asOne(r, at, a, e, C[k], T[lo + e]), C[k]); who = x.codes; return x.v }
    const c = sliceContext(context(), a, e); return real(valueOf(p.metric, p.dates ? { ...c, close: c.close.map(() => C[k]) } : c, { ...p.params, ...(p.mode === 'window' ? { window: e - a + 1 } : { anchor: c.dates[0] }) })[e - a]) };
  if (p.dates) { s[end] = told(first, z, end); return { s, at: end, codes: who } }
  // the loaders' line is held against the price of every candle, those after the last broker day too; the others stand on their broker days, as the table's do
  if (p.as === 'names') { s[end] = told(z - W + 1, z, end); return { s, at: end, codes: who } }
  // (who they are is told of the newest candle alone: the one before it, for a crossing, overwrote it where the prices end with the broker data, ERRORS M2085)
  if (p.metric === LOADERS) { let codes: string[] = []; for (let k = end; k >= lo && k >= end - p.days; k--) { let e = Math.min(hi, k) - lo; while (e >= 0 && !has[e]) e--; s[k] = told(e - W + 1, e, k); if (k === end) codes = s[k] === null ? [] : who } return { s, at: end, codes } }
  // over a window the formula gives every day at once
  const every = p.days > 1 && (p.mode === 'window' || p.metric in TWIN) ? valueOf(twin, context(), { ...p.params, window: W }) : null;
  for (let e = z; e >= 0 && e >= z - p.days; e--) s[lo + e] = every ? whole(Math.max(0, e - W + 1)) ? real(every[e]) : null : told(e - W + 1, e, lo + e); return { s, at: lo + z };
}

/** the place of the first day on or after one */ const firstFrom = (T: readonly string[], day: string): number => { let lo = 0, hi = T.length; while (lo < hi) { const m = lo + hi >> 1; if (T[m] < day) lo = m + 1; else hi = m } return lo };
/** the prices of so many stocks are asked for together */ const ASKED = 64;
/** The figure of every stock, the newest day first, as the table's blocks are; null where no stock has one. `bound`: of a line, the same figure with settings the catalog has: by it its crossings are told */
export async function paidFigure(p: Paid, from: PaidFrom, bound: Bound | null, rest: () => Promise<void>): Promise<{ t: Uint16Array; v: Float32Array; n: number; days: number } | null> {
  const { deals: W, bars: B, names, to } = from, lines = p.metric === LOADERS && (p.dates || p.days === 1) ? from.lines : undefined, same = lines && JSON.stringify([{ ...p, as: 0 }, W.id, to]), ofLine = (x: Lines[number][1]): Float32Array => { const out = new Float32Array(p.as === 'names' ? MOST_TOP : 1).fill(NaN); if (p.as === 'names') x.codes.slice(0, MOST_TOP).forEach((b, j) => { out[j] = W.brokers.indexOf(b) }); else if (x.line !== null && (p.as === 'price' || x.close !== null)) out[0] = p.as === 'price' ? x.line : 100 * (x.close! / x.line - 1); return out },
    block = (all: [number, Float32Array][], wide: number) => { if (!all.length) return null; all.sort((a, b) => a[0] - b[0]); const n = all.length, v = new Float32Array(n * wide); all.forEach(([, x], q) => x.forEach((y, d) => { v[d * n + q] = y })); return { t: Uint16Array.from(all, x => x[0]), v, n, days: wide } }, told = (xs: Lines) => block(xs.flatMap(([k, x]) => { const y = ofLine(x); return y.some(v => !Number.isNaN(v)) ? [[k, y] as [number, Float32Array]] : [] }), p.as === 'names' ? MOST_TOP : 1);
  /** each stock's figure between two days by what each broker did in them all in all (deals.ts `totals`); of what is not told by that, by its rows */
  const figures = async (q: Paid, use: (t: string, y: ReturnType<typeof figureOf>) => void): Promise<void> => {
    if (!p.dates || !SUMMED.has(p.metric)) return W.each(want, whose, (t, r) => { const { T, C } = its.get(t)!; use(t, figureOf(q, r, T, C, from.steps[t], from.open[t])) }, rest);
    await W.totals(want.map(w => w.t), p.dates.from, p.dates.to, whose, { days: (t, ds) => { const { T } = its.get(t)!; let on = 0, k = firstFrom(T, ds[0]); ds.forEach((d, j) => { while (k < T.length && T[k] < d) k++; if (T[k] === d) on |= 1 << j }); return on }, factor: (t, ds) => { const s = from.steps[t]; if (!s?.length) return 1; const f = lotFactor(s), x = f(ds[0]); return ds.every(d => f(d) === x) ? x : NaN } },
      (t, x) => { const { T, C } = its.get(t)!, end = T.length - 1, s: Num[] = new Array(T.length).fill(null); if (from.open[t]?.some(y => y.ex > x.first && y.ex <= T[end])) return use(t, { s, at: end }); for (let k = 2; k < x.sums.length; k += 4) { x.sums[k] /= 100; x.sums[k + 1] /= 100 } const y = ofOne(q, oneDay(W.brokers, x.had, x.sums, C[end], x.last), C[end]); s[end] = y.v; use(t, { s, at: end, codes: y.codes }) }, rest);
  };
  if (lines?.has(same!)) return told(lines.get(same!)!); const whose = whoseOf(p.of, W.brokers, from.classes), its = new Map<string, { k: number; T: string[]; C: number[] }>(), want: { t: string; from: string; to: string }[] = [], need = p.n + p.days + SPARE, day = p.dates ? Math.max(0, B.dayAt(p.dates.from)) : 0;
  for (let a = 0; a < names.length; a += ASKED) { await Promise.all(names.slice(a, a + ASKED).map(async (t, j) => { const k = a + j; let x = p.dates ? await B.newest(t, to, 0, day) : await B.newest(t, to, need); if (!x.T.length) return; if (p.dates) { its.set(t, { k, ...x }); want.push({ t, ...p.dates }); return }
    // as far back as its own candles say: a stock that missed days reads older ones
    let z = x.T.length - 1; while (z >= 0 && x.T[z] > W.last) z--; if (z < 0) return; if (z + 1 < need && x.T.length >= need) { x = await B.newest(t, to, need + x.T.length - 1 - z); z = x.T.length - 1; while (x.T[z] > W.last) z-- } its.set(t, { k, ...x }); want.push({ t, from: x.T[Math.max(0, z + 1 - need)], to: x.T[z] }) })); await rest() }
  if (lines) { const its1: Lines = []; await figures({ ...p, as: 'price' }, (t, y) => { const { k, C } = its.get(t)!; if (y) its1.push([k, { line: y.s[y.at], close: real(C[y.at]), codes: y.codes ?? [] }]) }); if (lines.size >= 8) lines.delete(lines.keys().next().value!); lines.set(same!, its1); return told(its1) }
  const all: [number, Float32Array][] = [], wide = bound ? bound.width : p.as === 'names' ? MOST_TOP : p.days, at = new Map(W.brokers.map((b, k) => [b, k]));
  await figures(p, (t, y) => { const { k, T, C } = its.get(t)!; if (!y) return; const out = new Float32Array(wide).fill(NaN);
    if (p.as === 'names') { if (y.s[y.at] !== null) y.codes!.slice(0, wide).forEach((b, j) => { out[j] = at.get(b)! }) } else if (bound) { const q = reader({ bars: { ticker: t, dates: T, bars: { T, O: C, H: C, L: C, C, V: C } } /* a line is held against the close */, rows: () => undefined, flow: { first: null, last: null, classification: {} } } as never, () => undefined); compute(bound, q.t, (s: ResolvedSeries) => (s as { flowEntry?: unknown }).flowEntry ? y.s : q.full(s), y.at, out, 0) }
    else for (let d = 0; d < wide && y.at - d >= 0; d++) { const v = y.s[y.at - d]; if (v !== null) out[d] = v }
    if (out.some(v => !Number.isNaN(v))) all.push([k, out]) });
  return block(all, wide);
}
