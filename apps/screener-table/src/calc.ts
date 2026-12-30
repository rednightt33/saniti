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
import type { ResolvedSeries, TickerCalc } from '../../edge-bff/screener/src/core/metrics.ts';
import { conditionSignal } from '../../edge-bff/screener/src/core/condition.ts';
import { compareAt, evaluationBar, valueAt, viewOfSeries, type Operand } from '../../edge-bff/screener/src/core/evaluate.ts';
import type { BrokerRowsLike } from '../../edge-bff/screener/src/core/flowmetrics.ts';
import { BY_ID } from '../../edge-bff/backtest/src/core/registry.ts';
import { KEEP, even, oneBroker, reader, type Bound, type Group, type Pair, type SeriesDef, type StockInput } from '../../edge-bff/shared/every-bar.ts';
import { BROKER, WITHIN, atTf, fits, type FrameInfo } from './keys.ts';
import { pastInto } from './past.ts';
// what a figure says on every bar is the page's reading too (UD1034)
export * from '../../edge-bff/shared/every-bar.ts';

export const NEVER = -1;

/** The price series on the candles of a shorter timeframe: the same formulas, read at the stock's last candle, one step back being
    one candle. Left out: what counts from the start of a period longer than the candles kept (keys.ts fits). A figure scaled
    to a year takes the candles a year of the timeframe, not the days of one. */
export function onFrame(defs: readonly SeriesDef[], day: Record<string, string>, tf: string, f: FrameInfo): SeriesDef[] {
  return defs.filter(d => d.group === 'tech' && !(d.key.split('.')[0] in day)).flatMap(def => { const d = structuredClone(def); let ok = true;
    const walk = (o: any): void => { if (!o || typeof o !== 'object') return; if (o.kind === 'indicator') { if (BY_ID[o.indicator]?.params.some((p: any) => p.key === 'annualization_periods')) o.params = { ...o.params, annualization_periods: Math.round(f.per_year) }; ok &&= fits(o.params ?? {}, f) } Object.values(o).forEach(walk) };
    walk([d.ref, d.lhs, d.rhs, d.now, d.ev]); return ok ? [{ ...d, key: atTf(d.key, tf), group: `tech-${tf}` as Group }] : [] });
}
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
