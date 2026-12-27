/* One condition bound to its series, evaluated on one ticker (EXEC-SCREENER; report TARGET ARCHITECTURE 6.9 condition
   engine, 6.10 stages, 6.12 remarks; API CONTRACT 8.5 cells and conditions[]). bindCondition resolves a validated
   condition once per request (every reference through metrics.ts, transforms.ts and the registry), and its evaluate()
   reads the ticker's tails through the caller's one series() path (report 6.7: precomputed and dynamic are the same
   call), applies evaluate.ts at the ticker's evaluation bar and returns the wire cell with its NA reason and its
   PRICE_BREAK_IN_LOOKBACK remark. The rules it adds to evaluate.ts, exactly:
   - a bar-field side compared with a series whose compareLag is 1 for that direction (report 6.8 lag probe: Donchian's
     prior band; rolling_max(high, n)) reads the lagged series transform lag(x, 1), resolved like any transform and
     cached under its own key, never a shifted view of the tail (evaluate.ts header). The direction is the bar field's:
     price gt / crosses_above x reads compareLag.gt, lt / crosses_below reads compareLag.lt;
   - a side the ticker lacks an input for (metrics.ts missingInput: IHSG volume) is a view with inputMissing set, so
     its NA is NULL_AT_EVALUATION (TEST PLAN 10b.3);
   - the remark: on a row with PRICE_BREAK remarks, the cell is marked when the lookback of any side it read contains an
     ex-date (evaluate.ts priceBreakRemark); a side's lookback is its window (a pattern's stated window, else the first
     valid bar's) for window-class series, the whole history for recursive, cumulative and calendar ones, one bar for a
     bar field; an EVENT cross extends each side's lookback by `within` (the cross at the window's first bar reads the
     bar before it), an EVENT pattern by `within - 1` (its stated window already holds that bar); a cross-section value
     reads (at - window, at]; universe attributes never carry it (report 6.12). EXEC-PRICE-DISTORTION D-5 (user
     2026-11-24, flow cells marked too): a flow side is marked over the sessions it reads (flowStart: its flowDepth plus
     the test's within, ending at the evaluated candle, or from the loaded window's start when its output reads so, never
     before the stock's first candle with broker data), with PRICE_BREAK_IN_LOOKBACK only when its output reads the
     close or the volume (the registry's outputs[].reads), with FLOW_BASIS_IN_LOOKBACK when it reads the broker lots and
     those sessions cross an action of TickerInput.flowBasis; its price operands keep their own lookbacks; a window test
     adds its own sessions for both (cellOf, bindWindow). The cell carries remark_dates, the dates crossed;
   - a universe attribute is the snapshot row's value (S2, O(1)); a null attribute is NA INSUFFICIENT_HISTORY (it is
     null only for too few bars); a metric whose applies_to excludes the ticker is NA NOT_APPLICABLE;
   - a cross-section value (return_rank) is a population-level value read from the caller (S1, xsection.ts); null is NA
     INSUFFICIENT_HISTORY (no return over the window at the ticker's bar);
   - EXEC-SCREENER-FLOW-CANDLES P5a (verification/screener/P5_FLOW.md section 1): a test that reads a flow indicator
     (flowmetrics.ts) is evaluated at the stock's last candle with broker data on or before its evaluation bar (P10 a;
     flowBarOf over the broker-data series; none in the window: NA FLOW_UNAVAILABLE), a session of it without broker data
     is NA FLOW_UNAVAILABLE, its sessions (the indicator's own plus the operators' N, the window's length, the event's
     within) may not exceed the loaded window (K1, LIMIT_EXCEEDED broker_depth, when ctx.flow names the window), its
     remark follows D-5 above, and the output types of OPERATORS.md section 4 (typeAllows: no fixed value,
     range or rank on lots per transaction and price levels, no range, cross or measure on a 0/1 signal; K7 "=" and "!="
     only on D, F and B) and the same-unit rule of operators 7 and 8 (sameUnit) apply to it.
   Worker-side module (imports the backtest core through metrics.ts). */
import type { Bars } from '../../../terminal/src/calc/indicators.ts';
import type {
  Cell, CellRemark, ChannelTest, ConditionDef, FlowRef, MetricRef, NaReason, ParamMap, PatternRef, RankRef, ResolvedParams, Side, Test, TestKind, UniverseRow, ValueTest, WindowTest, XsectionRef,
} from './contract.ts';
import { CHANNEL_OPS, FLOW_DATA_WORDS, WINDOW_MODES } from './contract.ts';
import type { FlowData } from './contract.ts';
import { channel } from '../../../backtest/src/core/conditions.ts';
import { ScreenerError } from './errors.ts';
import { METRICS_CATALOG, appliesTo, metricSpec, resolveCatalogParams } from './catalog.ts';
import type { MetricDefinition, MetricsCatalog } from './catalog.ts';
import {
  cellRemarkOf, compareAt, crossSignal, crossedDates, evaluateChannel, evaluateEvent, evaluateWindow, valuePasses, evaluateState, evaluateStatePattern, evaluateValue,
  lookbackSides, naReason, seriesLookbackStart, signalAt, toCell, viewOfSeries, viewOfTail,
} from './evaluate.ts';
import type { BarView, Evaluation, Operand, SessionOutcome } from './evaluate.ts';
import { laggedSeries, missingInput, notSeriesRefusal, resolveSeries } from './metrics.ts';
import type { ResolvedSeries, SeriesSource, Tail, TestPlace, TickerBars } from './metrics.ts';
import { canonicalJson } from '../../../backtest/src/core/hash.ts';
import { operatorTakes, outputType, resolveSignal } from './transforms.ts';
import { FLOW_BY_ID, FLOW_DESIGN_SESSIONS, PRESENCE_OF, depthRefusal, heldSessions, readsFlow, resolveFlowParams } from './flowmetrics.ts';
import type { FlowBindContext } from './flowmetrics.ts';
import { FLOW_READS, INDICATORS, SBY_ID, flowDataOf, isDefaultParams } from './registry.ts';
import { isServed } from './served.ts';
import type { ParamOptions } from './registry.ts';
import { priceBreakDates } from './universe.ts';

/** What a binding needs besides the condition: the parameter options (caps), IHSG's bars (vs_index), the technical
    within limit and the metric catalog. */
export interface BindContext extends ParamOptions {
  index?: TickerBars;
  withinMax: number;
  catalog?: MetricsCatalog;
  /** EXEC-SCREENER-FLOW-CANDLES P5a: the loaded broker window (the worker's data.broker_window and whether its reference
      file carries the broker classification). With it a flow condition is checked against the window (K1 depth, the
      availability rule, an anchor date); without it (the core's own tests, a pre-warm binding) it is not */
  flow?: FlowBindContext;
  /** P5b cost: binding for a screen (screen.ts runScreen; the worker's cost estimate): each flow series is resolved
      under the reach its test reads (an event's within, a window's length and its inner test's), so an anchored series
      is computed only on the sessions read (flowmetrics.ts resolveFlow). Off for a preview, which draws whole series. */
  flowLazy?: boolean;
  /** set by bindTest from the test when flowLazy (metrics.ts SeriesResolveContext) */
  flowReach?: number | null;
  /** EXEC-TERMINAL-ALERTS A6 (the user 2026-12-17: the thirteen conditions on the indicators, the Alpha and the Flow
      indicators): the test reads one stock, an alert's. The output-type rules of OPERATORS.md section 4 (typeAllows: no
      value test on lots per transaction or a price level, no cross of lots against a fixed number, ...) keep a screen of
      many stocks on one date comparable; on one stock they are the person's choice, so they are not applied. The
      Screener and the Backtest never set it. */
  oneStock?: boolean;
  /** where the test sits (metrics.ts TestPlace; bindWindow sets 'window' for its inner test, a metric filter's binding
      'filter'): a refusal of a reference that is not a series says how to pass there. Default a condition. */
  place?: TestPlace;
}

/** What evaluating a condition reads for one ticker; the worker answers it from its snapshot. */
export interface TickerInput {
  ticker: string;
  dates: readonly string[];
  bars: Bars;
  /** the evaluation bar: the ticker's last bar on or before E (evaluate.ts evaluationBar); in the snapshot its last bar */
  at: number;
  /** the ticker's universe row (attributes and remarks; universe.ts) */
  row: UniverseRow;
  ihsgCalendar: readonly string[];
  /** the caller's one series path for this ticker (metrics.ts series(ctx, tickerCalc(t), r)) */
  /** a series of the ticker; `windowStart`: where the data it reads starts when that is later than the ticker's own window
      (a formula that reads an intraday frame cut to its newest bars, read on a daily screen: UD260 A) */
  series(r: ResolvedSeries): { tail: Tail; source: SeriesSource; windowStart?: string };
  /** a population-level value (stage S1) by the bound condition's xsection key; null when the ticker has none */
  xsection(key: string): number | null;
  /** the snapshot's answer of metrics.ts missingInput for this ticker, when the caller has one (TickerBars.missing) */
  missing?: TickerBars['missing'];
  /** EXEC-PRICE-DISTORTION D-5: the ex dates of the ticker's price-affecting actions inside the loaded broker window
      whose broker lots are not on one basis with the lots after them (the actions file's `basis` terms, pending,
      unresolved, or none: R2; the worker's snapshot, ScreenEnv.flowBasisDates); a flow cell whose output reads the lots
      and whose sessions cross one carries FLOW_BASIS_IN_LOOKBACK. Absent: none */
  flowBasis?: readonly string[];
  /** EXEC-MULTI-TIMEFRAME F3 (UD176 A): the key of the first bar of an intraday window that was cut before older bars (the
      publisher's newest window_bars bars of the ticker); a value that reads past it carries WINDOW_START_IN_LOOKBACK.
      Absent: the ticker's whole history is here (every daily input, an intraday ticker with fewer bars than the window) */
  windowStart?: string;
}

/** A population-level metric a condition reads (report 6.10 stage S1; xsection.ts). rankOf: operator 11 (contract.ts
    RankRef), the series whose value at each ticker's evaluation bar is ranked against the filtered universe (decision C);
    absent for the fixed-population return_rank. */
export interface XsectionNeed { key: string; metric: string; params: ParamMap; window: number; rankOf?: ResolvedSeries }

/** One side of a STATE or EVENT comparison, bound. */
type BoundSide = { kind: 'value'; value: number } | { kind: 'series'; r: ResolvedSeries };

/** A condition bound once per request (report 6.9). evaluate() is pure per ticker (the planner's premise, plan.ts). */
export interface BoundCondition {
  id: string;
  kind: TestKind;
  /** the test with every reference normalized (parameters and arguments complete; validate.ts uses it) */
  test: Test;
  /** every series the condition reads, lagged sides included (pre-warm, the S2 / S3 choice, the cost model) */
  series: ResolvedSeries[];
  xsection: XsectionNeed | null;
  universeAttr: string | null;
  /** the per-condition summary fields of report 8.5 conditions[] that do not depend on the run */
  summary: { metric: string; params_resolved: ResolvedParams; is_default: boolean; unit: string | null };
  /** a window test's inner comparison and window (operators 5, 9, 10): conditionSignal reads them */
  window?: { inner: BoundCondition; mode: WindowTest['mode']; length: number; count: number };
  /** P5a: the condition reads a flow indicator: evaluate() reads it at the stock's last candle with broker data on or
      before the evaluation bar (P10 a; eval_date that candle's date, source flow, eval_date_basis flow_date) */
  readsFlow: boolean;
  /** the datasets its flow series read (ERRORS M1403); absent without one */
  flowData?: readonly FlowData[];
  evaluate(input: TickerInput): { cell: Cell; source: SeriesSource };
  /** evaluate() at input.at exactly (a window test reads its inner test on each of its sessions this way); for a
      condition without flow it is evaluate() */
  evaluateAt(input: TickerInput): { cell: Cell; source: SeriesSource };
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const isValueSide = (s: Side): s is { value: number } => isObj(s) && !('kind' in s) && 'value' in s;

/** The start of a series' lookback at input.at (evaluate.ts seriesLookbackStart: the stated window of a pattern, the
    effective window of a recursive output, UD55, else lookbackStart), on the ticker's bars. */
const startOf = (r: ResolvedSeries, tail: Tail, input: TickerInput, extra: number): number | null =>
  seriesLookbackStart(r, input.bars, tail.firstValid, input.at, extra);
/** The first bar a series' value at input.at reads, null for the whole history (EXEC-ALERT-LINE-GAP open part a): the
    earliest start over what the lookback rule reads of it (evaluate.ts lookbackSides): its own (startOf, on `tail`) and,
    for a local operator, each series it reads over its sessions, on that series' own first value (a bar field: its one
    bar and those sessions; `tail` is r's own, read through input.series when not given). gap in standard deviations over
    N sessions of SMA(20) reads back N + 20 bars. */
function readStart(r: ResolvedSeries, tail: Tail | undefined, input: TickerInput, extra: number): number | null {
  let lo = Infinity;
  for (const s of lookbackSides(r, extra)) {
    const st = s.r.kind === 'price' ? input.at - s.extra : startOf(s.r, s.r === r && tail ? tail : input.series(s.r).tail, input, s.extra);
    if (st === null) return null;
    if (st < lo) lo = st;
  }
  return lo;
}

/** Reads a series for one ticker as a view; checks that the tail holds the bars an evaluation at `at` reads. A bar
    before the tail reads as missing, which is exact when the full series has no value before the tail (its firstValid
    is in it, or it has none): a flow series, whose values all lie in the loaded broker window (metrics.ts series keeps
    every one of them in its tail), is read at the stock's last candle with broker data (P10 a), which is behind its
    last price bar when the broker data is behind the prices, and an event there scans within_max sessions back from it
    (QA unit B: "tail of FL32.buy on BBCA starts at bar 269, but bar 268 is needed" with the broker data one session
    behind). A series with values before its tail (a price indicator) is read at its last bar only. */
function read(input: TickerInput, r: ResolvedSeries, reach: number): { view: BarView; tail: Tail; source: SeriesSource; windowStart?: string } {
  const { tail, source, windowStart } = input.series(r);
  if (input.at - reach < tail.from && tail.firstValid >= 0 && tail.firstValid < tail.from)
    throw new RangeError(`condition: the tail of ${r.label} on ${input.ticker} starts at bar ${tail.from}, but bar ${input.at - reach} is needed (evaluate at the last bar)`);
  return { view: viewOfTail(tail, missingInput(input, r.inputs, input.at) !== null), tail, source, ...(windowStart !== undefined ? { windowStart } : {}) };
}

/** The bound side of a STATE / EVENT comparison (a side that is not a series: metrics.ts notSeriesRefusal). */
function bindSide(s: Side, field: string, ctx: BindContext, test: 'state' | 'event'): BoundSide {
  if (isValueSide(s)) {
    if (typeof s.value !== 'number' || !Number.isFinite(s.value)) throw new ScreenerError('INVALID_CONDITION', `${field}.value must be a number.`, `${field}.value`);
    return { kind: 'value', value: s.value };
  }
  return { kind: 'series', r: resolveSeries(s as MetricRef, field, ctx, { as: 'side', test }) };
}

/** The display name of a side (report 8.5 conditions[].metric: '<id>.<output>', '<lhs> x <rhs>'). */
const nameOf = (s: BoundSide) => s.kind === 'value' ? String(s.value) : s.r.label;

/** A condition (normalized by validate.ts, or a preset's) bound to its series. `field` is its path in the request
    ('definition.conditions[2]'); a reference problem is the ScreenerError naming it. */
export function bindCondition(def: ConditionDef, field: string, ctx: BindContext): BoundCondition {
  return bindTest(def.id, def.test, `${field}.test`, ctx);
}
/** One test bound to its series under the cell id `id`; `f` is the test's own path (a condition's
    'definition.conditions[2].test', a metric filter's 'definition.universe.metric_filters[0]'). A test that reads a
    flow indicator (P5a) is checked against the loaded window (K1: its sessions plus the test's within or length, when
    ctx.flow names the window) and evaluated at the stock's last candle with broker data (withFlow). */
export function bindTest(id: string, test: Test, f: string, ctx: BindContext): BoundCondition {
  // P5b: for a screen, the series are resolved under the reach of the outermost test (a window's inner test keeps it)
  const c = ctx.flowLazy && ctx.flowReach === undefined ? { ...ctx, flowReach: readSessions(test) } : ctx;
  return withFlow(bindTestRaw(id, test, f, c), f, ctx);
}
type RawBound = Omit<BoundCondition, 'readsFlow' | 'evaluateAt'>;
/** The sessions a test reads beyond its series' own (K1, OPERATORS.md section 3): an event's within, a window's
    length (plus what its inner test reads). */
const testSessions = (t: Test): number => t.kind === 'event' ? t.within : t.kind === 'window' ? t.length + testSessions(t.test)
  : t.kind === 'channel' ? +(t.op === 'enters' || t.op === 'exits') : 0;
/** testSessions of a test not yet checked (a malformed one reads none; bindTestRaw refuses it). */
const readSessions = (t: unknown): number => {
  if (!isObj(t)) return 0;
  const n = (v: unknown) => Number.isInteger(v) && (v as number) > 0 ? v as number : 0;
  return t.kind === 'event' ? n(t.within) : t.kind === 'window' ? n(t.length) + readSessions(t.test)
    : t.kind === 'channel' ? +(t.op === 'enters' || t.op === 'exits') : 0;
};
/** The bar of a ticker's last candle with broker data on or before `at` (P10 a), from the broker-data series
    (flowmetrics.ts FLOW_PRESENCE); -1 when it has none in the window. */
export function flowBarOf(tail: Tail, at: number): number {
  for (let i = Math.min(at, tail.n - 1); i >= tail.from && i >= 0; i--) if (tail.values[i - tail.from] === 1) return i;
  return -1;
}
/** The bar of a ticker's last candle, on or before `at`, with every dataset the flow series read (ERRORS M1403: each has its
    own last session; one that reads the broker data alone is read where it always was); -1 when it has none. */
export function flowBar(series: (r: ResolvedSeries) => { tail: Tail }, data: readonly FlowData[], at: number): number {
  for (let i = at; ;) {
    let j = i;
    for (const d of data) j = flowBarOf(series(PRESENCE_OF[d]).tail, j);
    if (j === i || j < 0) return j;
    i = j;
  }
}
const hasFlowData = (input: TickerInput, data: readonly FlowData[], i: number): boolean =>
  data.every(d => { const { tail } = input.series(PRESENCE_OF[d]); return i >= tail.from && i < tail.n && tail.values[i - tail.from] === 1 });
/** The cell of a flow condition on a stock without the data it reads in the window: NA FLOW_UNAVAILABLE, no evaluation date. */
const noFlowCell = (b: RawBound, input: TickerInput): Cell => naCellOf(b, 'FLOW_UNAVAILABLE', input.ihsgCalendar);
/** An NA cell of a bound condition evaluated nowhere (no evaluation date; the nulls its kind carries, contract.ts Cell):
    a flow condition without broker data (FLOW_UNAVAILABLE), and (EXEC-MULTI-TIMEFRAME F3, screen.ts) a condition on an
    intraday timeframe for a stock with no bar of it (INSUFFICIENT_HISTORY). */
export function naCellOf(b: Pick<BoundCondition, 'id' | 'kind' | 'test' | 'summary'>, reason: NaReason, ihsgCalendar: readonly string[]): Cell {
  const k = b.kind, e: Evaluation = { status: 'na', reason,
    ...(k === 'value' || k === 'window' ? { value: null } : {}), ...(k === 'state' || (k === 'event' && 'lhs' in ((b.test as { signal?: object }).signal ?? {})) ? { lhs: null, rhs: null } : {}),
    ...(k === 'event' || k === 'window' ? { eventBar: null, barsAgo: null, lastEventBar: null } : {}) };
  return toCell(b.id, e, { dates: [], at: -1, ihsgCalendar, unit: b.summary.unit, remark: null });
}
/** A bound test with the flow rules (P5a): without a flow series it is unchanged; with one, the depth check (K1, when the
    window is known: every flow series' sessions plus the test's within or length at most the loaded sessions), the
    evaluation at the last candle with broker data (evaluate) or at the given bar (evaluateAt), and FLOW_UNAVAILABLE as
    the reason of an NA on a session without broker data. */
function withFlow(b: RawBound, f: string, ctx: BindContext): BoundCondition {
  const flows = b.series.filter(readsFlow);
  if (!flows.length) return { ...b, readsFlow: false, evaluateAt: b.evaluate };
  const data = [...new Set(flows.flatMap(flowDataOf))];
  if (ctx.flow) {
    const extra = testSessions(b.test);
    for (const r of flows) {
      if (typeof r.flowDepth !== 'number') continue;
      const own = typeof r.flowOwn === 'number' ? r.flowOwn : r.flowDepth, total = r.flowDepth + extra;
      for (const d of flowDataOf(r)) {
        const held = heldSessions(ctx.flow, d);
        if (total > held) throw depthRefusal(f, `${r.label}${own !== r.flowDepth ? ' with its operators' : ''}`, own, total - own, held, FLOW_DATA_WORDS[d]);
      }
    }
  }
  const evaluateAt = (input: TickerInput) => {
    const r = b.evaluate(input);
    return r.cell.status === 'na' && r.cell.reason !== 'FLOW_UNAVAILABLE' && !hasFlowData(input, data, input.at) ? { ...r, cell: { ...r.cell, reason: 'FLOW_UNAVAILABLE' as const } } : r;
  };
  return {
    ...b, readsFlow: true, flowData: data, evaluateAt,
    evaluate: input => {
      const at = flowBar(r => input.series(r), data, input.at);
      return at < 0 ? { cell: noFlowCell(b, input), source: 'dynamic' } : evaluateAt({ ...input, at });
    },
  };
}
function bindTestRaw(id: string, test: Test, f: string, ctx: BindContext): RawBound {
  const t = test as Test, catalog = ctx.catalog ?? METRICS_CATALOG;
  if (!isObj(t)) throw new ScreenerError('INVALID_CONDITION', `${f} must be a test.`, f);
  if (t.kind === 'value') return bindValue(id, t, f, ctx, catalog);
  if (t.kind === 'state') {
    if ('pattern' in t && t.pattern) return bindPattern(id, 'state', t.pattern as PatternRef, 0, `${f}.pattern`, ctx);
    const st = t as Extract<Test, { kind: 'state'; lhs: Side }>;
    return bindCompare(id, 'state', st.lhs, st.op, st.rhs, 0, f, ctx);
  }
  if (t.kind === 'event') {
    const within = t.within;
    if (!(Number.isInteger(within) && within >= 1 && within <= ctx.withinMax))
      throw new ScreenerError('INVALID_CONDITION', `${f}.within must be a whole number of sessions from 1 to ${ctx.withinMax}.`, `${f}.within`);
    const sig = t.signal as unknown as Record<string, unknown>;
    if (!isObj(sig)) throw new ScreenerError('INVALID_CONDITION', `${f}.signal must be a cross or a pattern.`, `${f}.signal`);
    if ('pattern' in sig) return bindPattern(id, 'event', sig.pattern as PatternRef, within, `${f}.signal.pattern`, ctx);
    return bindCompare(id, 'event', sig.lhs as Side, sig.op as 'crosses_above' | 'crosses_below' | 'crosses', sig.rhs as Side, within, `${f}.signal`, ctx);
  }
  if (t.kind === 'channel') return bindChannel(id, t, f, ctx);
  if (t.kind === 'window') return bindWindow(id, t, f, ctx);
  throw new ScreenerError('INVALID_CONDITION', `${f}.kind must be value, state, event, channel or window.`, `${f}.kind`, { allowed: ['value', 'state', 'event', 'channel', 'window'] });
}

function bindValue(id: string, t: ValueTest, f: string, ctx: BindContext, catalog: MetricsCatalog): RawBound {
  const m = t.metric as MetricRef;
  if (!isObj(m)) throw new ScreenerError('INVALID_CONDITION', `${f}.metric must be a metric reference.`, `${f}.metric`);
  const rule = { op: t.op, value: t.value, value2: t.value2 };
  const testOf = (metric: MetricRef): ValueTest => ({ kind: 'value', metric, op: t.op, value: t.value, ...(t.op === 'between' || t.op === 'outside' ? { value2: t.value2 } : {}) });
  // K7 (OPERATORS.md operator 1): "=" and "!=" only on a whole-number value; any other is refused naming it
  const wholeOnly = (whole: boolean, name: string, unit: string | null) => {
    if ((t.op === 'eq' || t.op === 'ne') && !whole)
      throw new ScreenerError('INVALID_CONDITION', `${f}.op: "=" and "!=" are offered only on whole-number values (a count of sessions, a run, a number of brokers); ${name}${unit ? ` (${unit})` : ''} is continuous, so an exact match almost never happens: use >=, <= or a range (right: rising run = 3; wrong: RSI = 30).`, `${f}.op`, { allowed: ['gt', 'lt', 'ge', 'le', 'between', 'outside'] });
  };
  if (m.kind === 'universe') {
    const spec = universeSpec(m.attr, `${f}.metric.attr`, catalog);
    wholeOnly(['sessions', 'days', 'years'].includes(String(spec.unit)), spec.label || spec.id, spec.unit);
    return {
      id, kind: 'value', test: testOf({ kind: 'universe', attr: spec.id }), series: [], xsection: null, universeAttr: spec.id,
      summary: { metric: spec.id, params_resolved: {}, is_default: true, unit: spec.unit },
      evaluate: input => {
        let e: Evaluation;
        if (!appliesTo(spec.applies_to, input.row)) e = { status: 'na', reason: 'NOT_APPLICABLE', value: null };
        else {
          const x = (input.row as unknown as Record<string, unknown>)[spec.id];
          e = typeof x === 'number' && Number.isFinite(x) ? { status: valuePasses(x, rule) ? 'pass' : 'fail', reason: null, value: x } : { status: 'na', reason: 'INSUFFICIENT_HISTORY', value: null };
        }
        return { cell: toCell(id, e, { dates: input.dates, at: input.at, ihsgCalendar: input.ihsgCalendar, unit: spec.unit, remark: null }), source: 'precomputed' };
      },
    };
  }
  if (m.kind === 'xsection') {
    const x = xsectionNeed(m, `${f}.metric`, catalog);
    wholeOnly(false, x.metric, 'rank');
    return {
      id, kind: 'value', test: testOf({ kind: 'xsection', metric: x.metric, params: x.params } as XsectionRef), series: [], xsection: x, universeAttr: null,
      summary: { metric: x.metric, params_resolved: x.params, is_default: canonicalJson(x.params) === canonicalJson(defaultsOf(metricSpec('xsection', x.metric, 'm', catalog))), unit: metricSpec('xsection', x.metric, 'm', catalog).unit },
      evaluate: input => {
        const v = input.xsection(x.key);
        const e: Evaluation = typeof v === 'number' && Number.isFinite(v) ? { status: valuePasses(v, rule) ? 'pass' : 'fail', reason: null, value: v } : { status: 'na', reason: 'INSUFFICIENT_HISTORY', value: null };
        const ex = priceBreakDates(input.row);
        const { remark, dates } = cellRemarkOf(ex.length ? crossedDates([input.at - x.window], input.dates, input.at, ex) : [], []);
        return { cell: toCell(id, e, { dates: input.dates, at: input.at, ihsgCalendar: input.ihsgCalendar, unit: null, remark, remarkDates: dates }), source: 'precomputed' };
      },
    };
  }
  if (m.kind === 'rank') return bindRank(id, m as RankRef, t, f, ctx, catalog);
  if (m.kind === 'pattern') throw notSeriesRefusal(m, `${f}.metric`, { as: 'value' }, ctx.place, catalog);
  const r0 = resolveSeries(m, `${f}.metric`, ctx);
  /* EXEC-ALERT-LINE-GAP (ERRORS M950): a gap compares the price with its line, so it reads the line the way a STATE or
     EVENT comparison of the price with that line does (bindCompare `lagged`): at the session before where the line's
     compareLag says so for the test's direction (Donchian's bands, rolling_max of the high: a band that holds the
     session's own high or low). Above By (gt, ge) reads compareLag.gt, Below By (lt, le) compareLag.lt; a range reads
     the line as given. The definition keeps the line as given (the echo is the unlagged gap): every client sends the
     plain line and the rule lives here once. */
  const gapSide = m.kind === 'transform' && (m as { fn?: string }).fn === 'gap'
    ? (t.op === 'gt' || t.op === 'ge' ? 'gt' : t.op === 'lt' || t.op === 'le' ? 'lt' : null) : null;
  const gapOf = gapSide ? (m as { of?: MetricRef }).of : undefined;
  const r = gapSide && isObj(gapOf) && resolveSeries(gapOf as MetricRef, `${f}.metric.of`, ctx).compareLag[gapSide] === 1
    ? resolveSeries({ ...(m as object), of: { kind: 'transform', fn: 'lag', of: gapOf, args: { bars: 1 } } } as unknown as MetricRef, `${f}.metric`, ctx) : r0;
  // OPERATORS.md section 4 (operators 1 and 15 by the output type: not on lots per transaction or a price level; no
  // range on a 0/1 signal), then K7
  typeAllows(r, t.op === 'between' || t.op === 'outside' ? 'range' : 'value', `${f}.op`, false, ctx);
  wholeOnly(r.integer === true, r.label, r.unit as string | null);
  return {
    id, kind: 'value', test: testOf(r0.ref), series: [r], xsection: null, universeAttr: null,
    summary: summaryOf([{ kind: 'series', r }], r.label, r.unit, catalog),
    evaluate: input => {
      const { view, tail, source, windowStart } = read(input, r, 0);
      const e = evaluateValue(view, rule, input.at);
      return { cell: cellOf(id, e, input, r.unit, [{ r, tail, extra: 0, ws: windowStart }]), source };
    },
  };
}

/* ---- the output types of OPERATORS.md section 4 (P5a: the flow kinds of flow-kinds.json) ------------------------------ */

const OPS = METRICS_CATALOG.operators;
/** Refuses a test the operators block does not offer on the series' output type (tests[].not_on; not_against_value: a
    cross of lots per transaction against a fixed number), naming the series, its type and what it takes, with a right
    and a wrong example (AGENTS.md "Gates and evidence"). A series without a type takes every test. */
function typeAllows(r: ResolvedSeries, key: 'value' | 'range' | 'cross' | 'rank', f: string, againstValue = false, ctx?: { oneStock?: boolean }): void {
  if (ctx?.oneStock) return;                                       // EXEC-TERMINAL-ALERTS A6 (BindContext.oneStock)
  const type = outputType(r), spec = OPS.tests.find(x => x.key === key);
  if (!type || !spec) return;
  if (!(spec.not_on || []).includes(type) && !(againstValue && (spec.not_against_value || []).includes(type))) return;
  const measures = [...new Set(OPS.measures.filter(m => !m.not_on.includes(type)).map(m => m.label))];
  const tests = OPS.tests.filter(x => !(x.not_on || []).includes(type)).map(x => x.label);
  const right = measures.length ? `${measures[0].toLowerCase()} of it, then a value` : tests[0]?.toLowerCase() ?? 'another test';
  throw new ScreenerError('INVALID_CONDITION', `${f}: ${r.label} ${OPS.types[type]?.words ?? `is of type ${type}`}, so "${spec.label}"${againstValue ? ' against a fixed value' : ''} is not offered on it. It takes ${measures.length ? `the measures ${measures.join(', ')}` : 'no measure'}${tests.length ? ` and the tests ${tests.join(', ')}` : ''} (right: ${right}; wrong: ${r.label} ${key === 'cross' ? 'crossing a fixed value' : key === 'rank' ? 'ranked across stocks' : key === 'range' ? 'inside a range' : 'above a fixed value'}).`,
    f, { allowed: [...measures, ...tests] });
}
/** OPERATORS.md operators 7 and 8 between two series of which one reads a flow indicator: the same unit (a price level
    with a price level, a percent with a percent, lots with lots), else refused naming both units. */
function sameUnit(a: ResolvedSeries, b: ResolvedSeries, f: string): void {
  if (a.unit !== null && a.unit === b.unit && a.comparableWith === b.comparableWith) return;
  const words = (x: ResolvedSeries) => x.unit === null ? 'without a unit' : x.comparableWith ? `a ${x.comparableWith === 'close' ? 'price' : 'volume'} level` : `in ${x.unit}`;
  throw new ScreenerError('INVALID_CONDITION', `${f}: ${a.label} is ${words(a)} and ${b.label} is ${words(b)}; a comparison of two series needs the same unit (right: close against Buy VWAP · Rolling, both price levels; wrong: Top Brokers · % against the close).`, f, { allowed: [String(a.unit)] });
}

/** The measure that compares a series with a second one (OPERATORS.md operator 7; the operators block's measure with
    `second`): its not_on decides which output types a STATE between two series takes. */
const SECOND = OPS.measures.find(m => m.second)?.fn;
function bindCompare(id: string, kind: 'state' | 'event', lhs: Side, op: string, rhs: Side, within: number, f: string, ctx: BindContext): RawBound {
  const ops = kind === 'state' ? ['gt', 'lt'] : ['crosses_above', 'crosses_below', 'crosses'];
  if (!ops.includes(op)) throw new ScreenerError('INVALID_CONDITION', `${f}.op must be ${ops.join(' or ')}.`, `${f}.op`, { allowed: ops });
  if (!isObj(lhs) || !isObj(rhs)) throw new ScreenerError('INVALID_CONDITION', `${f}: lhs and rhs are both required.`, f);
  const L0 = bindSide(lhs, `${f}.lhs`, ctx, kind), R0 = bindSide(rhs, `${f}.rhs`, ctx, kind);
  // the lag probe's rule (report 6.8): a bar field compared with a series that same-bar comparisons can never pass
  // reads the series' previous bar. The bar field's direction decides the lag: price gt / crosses_above x reads
  // x.compareLag.gt; with the bar field on the right (x gt price, i.e. price lt x) the direction turns over
  const isBar = (s: BoundSide) => s.kind === 'series' && s.r.kind === 'price';
  // EXEC-TERMINAL-ALERTS A1: a cross either way has no single direction, so a level the bar field can only be compared
  // with one bar late in one direction (Donchian's upper and lower: price_compare_lag) is refused, naming the fix
  if (op === 'crosses') for (const [bar, other, side] of [[L0, R0, 'rhs'], [R0, L0, 'lhs']] as const)
    if (isBar(bar) && other.kind === 'series' && !isBar(other) && (other.r.compareLag.gt === 1 || other.r.compareLag.lt === 1))
      throw new ScreenerError('INVALID_CONDITION', `${f}.op: ${other.r.label} holds the bar's own high or low, so the price is compared with it one bar late, and the lag depends on the direction; "crosses" (either way) has none. Use crosses_above or crosses_below (right: close crosses above Donchian upper; wrong: close crosses Donchian upper).`, `${f}.op`, { allowed: ['crosses_above', 'crosses_below'], side });
  const up = op === 'gt' || op === 'crosses_above';
  const lagged = (s: BoundSide, d: 'gt' | 'lt', field: string): BoundSide => s.kind === 'series' && s.r.compareLag[d] === 1 ? { kind: 'series', r: laggedSeries(s.r, field, ctx) } : s;
  const L = isBar(R0) && !isBar(L0) ? lagged(L0, up ? 'lt' : 'gt', `${f}.lhs`) : L0;
  const R = isBar(L0) && !isBar(R0) ? lagged(R0, up ? 'gt' : 'lt', `${f}.rhs`) : R0;
  // OPERATORS.md section 4: a STATE between two series is operator 7 read as its sign (lhs - rhs > 0), so a side whose
  // output type the comparison with a second series is not offered on (a 0/1 signal) is refused, naming that side
  if (kind === 'state' && L0.kind === 'series' && R0.kind === 'series' && SECOND) for (const [s, side] of [[L0, 'lhs'], [R0, 'rhs']] as const) operatorTakes(SECOND, s.r, `${f}.${side}`);
  // P5a: a flow series against a value (operators 1 and 8 by its output type) or against a second series (operators 7
  // and 8: the same unit)
  if (L0.kind === 'series' && R0.kind === 'series' && (readsFlow(L0.r) || readsFlow(R0.r))) {
    sameUnit(L0.r, R0.r, `${f}.rhs`);
    if (kind === 'event') for (const [s, side] of [[L0, 'lhs'], [R0, 'rhs']] as const) typeAllows(s.r, 'cross', `${f}.${side}`, false, ctx);
  } else for (const [s, other, side] of [[L0, R0, 'lhs'], [R0, L0, 'rhs']] as const)
    if (s.kind === 'series' && other.kind === 'value') typeAllows(s.r, kind === 'event' ? 'cross' : 'value', `${f}.${side}`, kind === 'event', ctx);
  const sides = [L, R];
  const series = sides.flatMap(s => s.kind === 'series' ? [s.r] : []);
  const norm = (s: BoundSide): Side => s.kind === 'value' ? { value: s.value } : s.r.ref;
  const test: Test = kind === 'state'
    ? { kind: 'state', lhs: norm(L0), op: op as 'gt' | 'lt', rhs: norm(R0) }
    : { kind: 'event', signal: { lhs: norm(L0), op: op as 'crosses_above' | 'crosses_below' | 'crosses', rhs: norm(R0) }, within };
  // report 8.5: '<id>.<output>' for a level against the price (the example's condition b), '<lhs> x <rhs>' for two
  // references, the reference alone against a value
  const name = isBar(L0) && R0.kind === 'series' ? R0.r.label : isBar(R0) && L0.kind === 'series' ? L0.r.label
    : R0.kind === 'value' ? nameOf(L0) : L0.kind === 'value' ? nameOf(R0) : `${nameOf(L0)} x ${nameOf(R0)}`;
  const unitOf = (s: BoundSide) => s.kind === 'series' && !isBar(s) ? s.r.unit : null;
  const unit = (unitOf(L0) ?? unitOf(R0) ?? (L0.kind === 'series' ? L0.r.unit : R0.kind === 'series' ? R0.r.unit : null)) as string | null;
  const reach = kind === 'event' ? ctx.withinMax : 0;
  return {
    id, kind, test, series, xsection: null, universeAttr: null,
    summary: summaryOf([L0, R0], name, unit, ctx.catalog ?? METRICS_CATALOG),
    evaluate: input => {
      const reads = sides.map(s => s.kind === 'value' ? null : read(input, s.r, reach));
      const operand = (k: number): Operand => sides[k].kind === 'value' ? (sides[k] as { value: number }).value : reads[k]!.view;
      const lv = operand(0), rv = operand(1);
      const e = kind === 'state'
        ? evaluateState(lv, op as 'gt' | 'lt', rv, input.at)
        : evaluateEvent(crossSignal(lv, op as 'crosses_above' | 'crosses_below' | 'crosses', rv), within, ctx.withinMax, input.at, { lhs: lv, rhs: rv });
      const read2 = sides.flatMap((s, k) => s.kind === 'value' ? [] : [{ r: s.r, tail: reads[k]!.tail, extra: kind === 'event' ? within : 0, ws: reads[k]!.windowStart }]);
      // a bar field is the snapshot itself (never computed for a request), so only the other sides decide the source
      const source: SeriesSource = reads.every((x, k) => !x || x.source === 'precomputed' || (sides[k] as { r: ResolvedSeries }).r.kind === 'price') ? 'precomputed' : 'dynamic';
      return { cell: cellOf(id, e, input, unit, read2), source };
    },
  };
}

/** CHANNEL (EXEC-TERMINAL-ALERTS A1; contract.ts ChannelTest): `of` (a series) against upper and lower, each a series or
    a value. The rules of a STATE comparison apply to each bound against `of` (bindCompare): a flow series and its bound
    in the same unit, an output type the catalog offers a value or range test on, a level the bar field is compared with
    one bar late read that way (upper as a level crossed upwards, lower as one crossed downwards). Both bounds constant
    with upper below lower is refused (the channel would be read the other way round, which a typo never means). */
function bindChannel(id: string, t: ChannelTest, f: string, ctx: BindContext): RawBound {
  if (!(CHANNEL_OPS as readonly string[]).includes(t.op as string))
    throw new ScreenerError('INVALID_CONDITION', `${f}.op must be one of ${CHANNEL_OPS.join(', ')}.`, `${f}.op`, { allowed: [...CHANNEL_OPS] });
  if (!isObj(t.of) || isValueSide(t.of as unknown as Side)) throw new ScreenerError('INVALID_CONDITION', `${f}.of must be a series reference (the value tested against the channel), not a number.`, `${f}.of`);
  if (!isObj(t.upper) || !isObj(t.lower)) throw new ScreenerError('INVALID_CONDITION', `${f}: upper and lower are both required (a series or {"value": number}).`, f);
  const O = bindSide(t.of, `${f}.of`, ctx, 'state'), U0 = bindSide(t.upper, `${f}.upper`, ctx, 'state'), W0 = bindSide(t.lower, `${f}.lower`, ctx, 'state');
  if (U0.kind === 'value' && W0.kind === 'value' && U0.value < W0.value)
    throw new ScreenerError('INVALID_CONDITION', `${f}.upper (${U0.value}) must be at least lower (${W0.value}) (right: upper 120, lower 80; wrong: upper 80, lower 120).`, `${f}.upper`);
  const isBar = (s: BoundSide) => s.kind === 'series' && s.r.kind === 'price';
  const lagged = (s: BoundSide, d: 'gt' | 'lt', field: string): BoundSide => s.kind === 'series' && s.r.compareLag[d] === 1 ? { kind: 'series', r: laggedSeries(s.r, field, ctx) } : s;
  const U = isBar(O) && !isBar(U0) ? lagged(U0, 'gt', `${f}.upper`) : U0;
  const W = isBar(O) && !isBar(W0) ? lagged(W0, 'lt', `${f}.lower`) : W0;
  if (O.kind === 'series') for (const [b, side] of [[U0, 'upper'], [W0, 'lower']] as const) {
    if (b.kind === 'series' && (readsFlow(O.r) || readsFlow(b.r))) sameUnit(O.r, b.r, `${f}.${side}`);
    else if (b.kind === 'series' && SECOND) { operatorTakes(SECOND, O.r, `${f}.of`); operatorTakes(SECOND, b.r, `${f}.${side}`) }
    else if (b.kind === 'value') typeAllows(O.r, 'range', `${f}.of`, false, ctx);
  }
  const sides = [O, U, W];
  const series = sides.flatMap(s => s.kind === 'series' ? [s.r] : []);
  const norm = (s: BoundSide): Side => s.kind === 'value' ? { value: s.value } : s.r.ref;
  const test: Test = { kind: 'channel', of: (O as { r: ResolvedSeries }).r.ref as MetricRef, op: t.op, upper: norm(U0), lower: norm(W0) };
  const name = `${nameOf(O)} ${t.op} ${nameOf(U0)} to ${nameOf(W0)}`;
  const unit = O.kind === 'series' && !isBar(O) ? O.r.unit : (U0.kind === 'series' ? U0.r.unit : W0.kind === 'series' ? W0.r.unit : null);
  const reach = +(t.op === 'enters' || t.op === 'exits');
  return {
    id, kind: 'channel' as TestKind, test, series, xsection: null, universeAttr: null,
    summary: summaryOf([O, U0, W0], name, unit as string | null, ctx.catalog ?? METRICS_CATALOG),
    evaluate: input => {
      const reads = sides.map(s => s.kind === 'value' ? null : read(input, s.r, reach));
      const operand = (k: number): Operand => sides[k].kind === 'value' ? (sides[k] as { value: number }).value : reads[k]!.view;
      const e = evaluateChannel(operand(0), t.op, operand(1), operand(2), input.at);
      const read2 = sides.flatMap((s, k) => s.kind === 'value' ? [] : [{ r: s.r, tail: reads[k]!.tail, extra: reach, ws: reads[k]!.windowStart }]);
      const source: SeriesSource = reads.every((x, k) => !x || x.source === 'precomputed' || (sides[k] as { r: ResolvedSeries }).r.kind === 'price') ? 'precomputed' : 'dynamic';
      return { cell: cellOf(id, e, input, unit as string | null, read2), source };
    },
  };
}

function bindPattern(id: string, kind: 'state' | 'event', p: PatternRef, within: number, f: string, ctx: BindContext): RawBound {
  if (!isObj(p) || (p as { kind?: unknown }).kind !== 'pattern') throw new ScreenerError('INVALID_CONDITION', `${f} must be a pattern reference {"kind":"pattern","type":...}.`, f);
  const r = resolveSignal(p, f, ctx);
  const spec = metricSpec('pattern', r.ref && (r.ref as PatternRef).type, f, ctx.catalog ?? METRICS_CATALOG);
  if (!spec.tests.includes(kind)) throw new ScreenerError('INVALID_CONDITION', `${f}: ${spec.id} is offered as ${spec.tests.join(' or ')}, not as ${kind}.`, f, { allowed: spec.tests });
  const test: Test = kind === 'state' ? { kind: 'state', pattern: r.ref as PatternRef } : { kind: 'event', signal: { pattern: r.ref as PatternRef }, within };
  const params = (r.ref as PatternRef).params || {};
  return {
    id, kind, test, series: [r], xsection: null, universeAttr: null,
    summary: { metric: spec.id, params_resolved: params, is_default: canonicalJson(params) === canonicalJson(defaultsOf(spec)), unit: null },
    evaluate: input => {
      const { view, tail, source, windowStart } = read(input, r, kind === 'event' ? ctx.withinMax : 0);
      const e = kind === 'state' ? evaluateStatePattern(view, input.at) : evaluateEvent(i => signalAt(view, i), within, ctx.withinMax, input.at);
      // an EVENT reads the signal on bars [at - within + 1, at], each over its own window (which already holds the bar
      // before that a cross reads), so the lookback extends by within - 1 bars, not by within as a cross's sides do
      return { cell: cellOf(id, e, input, null, [{ r, tail, extra: kind === 'event' ? within - 1 : 0, ws: windowStart }]), source };
    },
  };
}

/** The units whose values depend on a stock's price level or share count (a price, a price difference, a volume): a
    rank across stocks of them only orders the stocks by price or size (OPERATORS.md section 4: a price level is not
    comparable across stocks), so operator 11 is not offered on them. */
const RANK_TEST = METRICS_CATALOG.operators.tests.find(t => t.key === 'rank');
const NOT_RANKED: readonly string[] = RANK_TEST?.not_on_units ?? [];
const RANK_LEVELS = RANK_TEST?.not_on_levels !== false;
/** Operator 11 (OPERATORS.md; contract.ts RankRef): a VALUE test on the percent rank 0-100 of `of` at each ticker's
    evaluation bar against the filtered universe (the caller's S1 values, screen.ts crossSections, decision C). A
    ticker whose own value is missing is NA with its series' reason; the cell remark follows the ranked series'
    lookback, as a VALUE test on it would. */
function bindRank(id: string, m: RankRef, t: ValueTest, f: string, ctx: BindContext, catalog: MetricsCatalog): RawBound {
  if (!isObj(m.of)) throw new ScreenerError('INVALID_CONDITION', `${f}.metric.of must be the metric reference to rank.`, `${f}.metric.of`);
  const of = resolveSeries(m.of as MetricRef, `${f}.metric.of`, ctx, { as: 'rank' });
  if ((RANK_LEVELS && of.comparableWith !== null) || NOT_RANKED.includes(String(of.unit)))
    throw new ScreenerError('INVALID_CONDITION', `${f}.metric.of: ${of.label} is ${of.comparableWith ? 'a price or volume level' : `in ${of.unit}`}, which depends on each stock's price or size, so ranking it across stocks only orders them by price or size. Rank a series that compares across stocks: a percent, an oscillator, a percentile or a z-score (right: rank of RSI or of a change in %; wrong: rank of the close).`, `${f}.metric.of`);
  typeAllows(of, 'rank', `${f}.metric.of`);
  if (t.op === 'eq' || t.op === 'ne') throw new ScreenerError('INVALID_CONDITION', `${f}.op: "=" and "!=" are for whole numbers; a rank is a percent 0-100: use >=, <= or a range (right: rank >= 90; wrong: rank = 90).`, `${f}.op`, { allowed: ['gt', 'lt', 'ge', 'le', 'between', 'outside'] });
  const norm: RankRef = { kind: 'rank', of: of.ref };
  const x: XsectionNeed = { key: canonicalJson(norm), metric: 'rank', params: {}, window: 0, rankOf: of };
  const rule = { op: t.op, value: t.value, value2: t.value2 };
  const two = t.op === 'between' || t.op === 'outside';
  const base = summaryOf([{ kind: 'series', r: of }], `rank(${of.label})`, 'percentile', catalog);
  return {
    id, kind: 'value', test: { kind: 'value', metric: norm, op: t.op, value: t.value, ...(two ? { value2: t.value2 } : {}) },
    series: [of], xsection: x, universeAttr: null, summary: base,
    evaluate: input => {
      const v = input.xsection(x.key), { view, tail, source, windowStart } = read(input, of, 0);
      const e: Evaluation = typeof v === 'number' && Number.isFinite(v) ? { status: valuePasses(v, rule) ? 'pass' : 'fail', reason: null, value: v }
        : { status: 'na', reason: naReason(view, input.at) ?? 'NULL_AT_EVALUATION', value: null };
      return { cell: cellOf(id, e, input, 'percentile', [{ r: of, tail, extra: 0, ws: windowStart }]), source };
    },
  };
}

/** The refusal of a window's count (OPERATORS.md operator 9; section 5 "K > N"; AGENTS.md "Gates and evidence"): the
    rule (a whole number of sessions from 1 to the window's length), what is wrong with the count given, and a right and
    a wrong example, the wrong one the count given (QA unit C: "0 of 5" was answered with "6 of 5", and a count sent as
    text with "3 of 5 cannot be met"). A count left out (or null) is "required". */
function countRefusal(f: string, count: unknown, L: number): ScreenerError {
  const right = `${Math.min(3, L)} of ${L}`;
  if (count === undefined || count === null)
    return new ScreenerError('INVALID_CONDITION', `${f}.count is required with mode at_least: how many of the ${L} sessions must pass, a whole number from 1 to ${L} (right: ${right}; wrong: no count, or 0 of ${L}).`, `${f}.count`);
  const n = typeof count === 'number' && Number.isFinite(count) ? count : null;
  const why = n === null ? `${JSON.stringify(count)} is not a number` : !Number.isInteger(n) ? `${n} is not a whole number of sessions`
    : n < 1 ? `${n} is below 1, so the test would pass without a single passing session` : `${n} is more than the ${L} sessions of the window, so it can never be met`;
  return new ScreenerError('INVALID_CONDITION', `${f}.count must be a whole number of sessions from 1 to the window length ${L}: ${why} (right: ${right}; wrong: ${n === null ? JSON.stringify(count) : n} of ${L}).`, `${f}.count`);
}

/** Operators 5, 9, 10 (OPERATORS.md; contract.ts WindowTest): the inner VALUE or STATE comparison, bound once, read on
    each of the `length` sessions ending at the evaluation bar by evaluating it with the evaluation bar moved there (the
    same code, lags and NA reasons as the condition alone; its tails hold within_max + 1 bars, so every session up to
    within_max back is in them), then evaluate.ts evaluateWindow. The cell's remark is set when the inner cell of any
    session carries one (the union of their lookbacks). */
function bindWindow(id: string, t: WindowTest, f: string, ctx: BindContext): RawBound {
  if (!(WINDOW_MODES as readonly string[]).includes(t.mode as string))
    throw new ScreenerError('INVALID_CONDITION', `${f}.mode must be one of ${WINDOW_MODES.join(', ')}.`, `${f}.mode`, { allowed: [...WINDOW_MODES] });
  const L = t.length;
  if (!(Number.isInteger(L) && L >= 1 && L <= ctx.withinMax))
    throw new ScreenerError('INVALID_CONDITION', `${f}.length must be a whole number of sessions from 1 to ${ctx.withinMax}.`, `${f}.length`);
  let count = 1;
  if (t.mode === 'at_least') {
    count = t.count as number;
    if (!(Number.isInteger(count) && count >= 1 && count <= L)) throw countRefusal(f, t.count, L);
  } else if (t.count !== undefined) throw new ScreenerError('INVALID_CONDITION', `${f}.count is used only with mode at_least; remove it.`, `${f}.count`);
  const it = t.test as unknown as Record<string, unknown>;
  // the inner test (OPERATORS.md 5, 9, 10: "an inner condition"): a value test, a state comparison or pattern, or an event
  // (a cross or a pattern) read on each session, i.e. within 1
  if (!isObj(it) || (it.kind !== 'value' && it.kind !== 'state' && it.kind !== 'event' && it.kind !== 'channel'))
    throw new ScreenerError('INVALID_CONDITION', `${f}.test must be a value test, a state test, a channel test or an event with within 1 on the ticker's bars.`, `${f}.test`, { allowed: ['value', 'state', 'event', 'channel'] });
  if (it.kind === 'event' && it.within !== 1)
    throw new ScreenerError('INVALID_CONDITION', `${f}.test.within must be 1 inside a window: the window counts the sessions on which the cross or pattern happened (right: crosses above 70 on 3 of the last 10 sessions = an event with within 1 in a window of 10; wrong: within 5 inside it).`, `${f}.test.within`);
  // an event inside a window is read one session at a time: bound with within_max 1, so its tail read reaches one bar back;
  // a refusal of its references says how to pass inside a window (metrics.ts notSeriesRefusal)
  const inner = bindTest(id, t.test as Test, `${f}.test`, { ...ctx, place: 'window', ...(it.kind === 'event' ? { withinMax: 1 } : {}) });
  // OPERATORS.md section 4: a window mode the catalog does not offer on the inner series' output type (a streak of a run)
  const spec = METRICS_CATALOG.operators.tests.find(x => x.key === t.mode), type = inner.series.length ? outputType(inner.series[0]) : null;
  if (type && spec?.not_on?.includes(type))
    throw new ScreenerError('INVALID_CONDITION', `${f}.mode: ${inner.series[0].label} ${METRICS_CATALOG.operators.types[type].words}, so "${spec.label}" is not offered on it: it already counts sessions in a row. Test the run itself (right: rising run >= 3; wrong: rising run >= 1 for 3 sessions in a row).`, `${f}.mode`, { allowed: WINDOW_MODES.filter(m => m !== t.mode) });
  // a value per stock at the evaluation date (a universe attribute, a cross-sectional value, a rank) has no sessions to count
  if (inner.xsection || inner.universeAttr !== null)
    throw notSeriesRefusal((t.test as ValueTest).metric, `${f}.test.metric`, { as: 'value' }, 'window', ctx.catalog ?? METRICS_CATALOG);
  const test: WindowTest = { kind: 'window', mode: t.mode, length: L, ...(t.mode === 'at_least' ? { count } : {}), test: inner.test as WindowTest['test'] };
  const innerReads = seriesReads(inner.series);
  const word = t.mode === 'ever' ? `ever in ${L}` : t.mode === 'at_least' ? `${count} of ${L}` : `${L} in a row`;
  return {
    id, kind: 'window', test, series: inner.series, xsection: null, universeAttr: null, window: { inner, mode: t.mode, length: L, count },
    summary: { ...inner.summary, metric: `${inner.summary.metric} (${word})`, unit: 'sessions' },
    evaluate: input => {
      // the tails are read once per ticker, not once per session (the series path keys every read)
      const memo = new Map<ResolvedSeries, ReturnType<TickerInput['series']>>();
      const at = input.at, moved: TickerInput = { ...input, series: r => { let x = memo.get(r); if (!x) { x = input.series(r); memo.set(r, x) } return x } };
      let dynamic = false, inner1: CellRemark | null = null, lotsHit = false, windowHit = false, windowDate: string | undefined;
      const crossed = new Set<string>();
      const outcome = (i: number): SessionOutcome => {
        const r = inner.evaluateAt({ ...moved, at: i });
        if (r.source === 'dynamic') dynamic = true;
        // EXEC-MULTI-TIMEFRAME F3: a session whose value starts at the intraday window is not a distortion; it is kept
        // apart and named only when nothing else marks the window
        if (r.cell.remark === 'WINDOW_START_IN_LOOKBACK') { windowHit = true; windowDate ??= r.cell.remark_dates?.[0] }
        else if (r.cell.remark) { inner1 ??= r.cell.remark; if (r.cell.remark === 'FLOW_BASIS_IN_LOOKBACK') lotsHit = true; for (const d of r.cell.remark_dates ?? []) crossed.add(d) }
        return r.cell.status === 'na' ? { status: 'na', reason: r.cell.reason ?? 'NULL_AT_EVALUATION' } : { status: r.cell.status === 'pass' ? 'pass' : 'fail' };
      };
      const e = evaluateWindow(outcome, t.mode, L, count, at);
      // the window itself spans sessions at-L+1 .. at: a date after its first session mixes the two sides of a break in
      // the count, even where each session alone reads one bar (a bar field: QA2 2026-11-07 D1) or one candle's lots (lots
      // per transaction, EXEC-PRICE-DISTORTION D-5): for a price break when the inner test reads prices, for an action
      // whose lots are not on one basis when it reads the lots of a flow output
      const ex = priceBreakDates(input.row), lots = input.flowBasis ?? [];
      if (ex.length && innerReads.price) for (const d of crossedDates([at - L + 1], input.dates, at, ex)) crossed.add(d);
      if (lots.length && innerReads.lots) {
        const hit = crossedDates([Math.max(at - L + 1, flowFirst(moved))], input.dates, at, lots);
        if (hit.length) { lotsHit = true; for (const d of hit) crossed.add(d) }
      }
      const remark: CellRemark | null = lotsHit ? 'FLOW_BASIS_IN_LOOKBACK' : crossed.size || inner1 ? 'PRICE_BREAK_IN_LOOKBACK' : null;
      // the window's own sessions reaching before the intraday window's first bar count as reading past it too; a session
      // whose series reads a cut frame of its own (UD260 A: a daily input reading an intraday frame) names that start
      if (!remark && (windowHit || (input.windowStart !== undefined && at - L + 1 < 0))) {
        const start = windowDate ?? input.windowStart;
        return { cell: toCell(id, e, { dates: input.dates, at, ihsgCalendar: input.ihsgCalendar, unit: 'sessions', remark: 'WINDOW_START_IN_LOOKBACK', remarkDates: start === undefined ? [] : [start] }), source: dynamic ? 'dynamic' : 'precomputed' };
      }
      return { cell: toCell(id, e, { dates: input.dates, at, ihsgCalendar: input.ihsgCalendar, unit: 'sessions', remark, remarkDates: [...crossed].sort() }), source: dynamic ? 'dynamic' : 'precomputed' };
    },
  };
}

/* ---- helpers ------------------------------------------------------------------------------------------------------- */

/** One series a cell read at input.at, with the sessions its test reads beyond the series' own (an EVENT's within). */
/** `ws`: the start of the data the series reads when its own (TickerInput.series windowStart, UD260 A) */
interface ReadSide { r: ResolvedSeries; tail: Tail; extra: number; ws?: string }
/** The ticker's first candle, in the loaded window, with the data a flow series reads (the first value of its presence
    series; at when it has none, so nothing before it is read). */
const flowFirst = (input: TickerInput, r?: ResolvedSeries): number => {
  const first = (r ? flowDataOf(r) : ['broker'] as const).map(d => input.series(PRESENCE_OF[d]).tail.firstValid);
  return first.some(f => f < 0) ? input.at : Math.max(...first);
};
/** EXEC-PRICE-DISTORTION D-5: the first candle a flow series' values at input.at read: from the loaded window's start
    when its output reads so (flowFromStart) or its depth is not known, else its flowDepth plus the test's sessions
    ending at input.at, never before the first candle with broker data (no lot before it is read). */
function flowStart(input: TickerInput, r: ResolvedSeries, extra: number): number {
  const first = flowFirst(input, r);
  return r.flowFromStart !== false || typeof r.flowDepth !== 'number' ? first : Math.max(first, input.at - (r.flowDepth + extra) + 1);
}
/** What the series of a test read that a price break or an action's lot basis distorts: prices (a series that is not
    flow; a flow output reading the close or the volume, or one with price operands) and broker lots (a flow output
    reading them). */
function seriesReads(series: readonly ResolvedSeries[]): { price: boolean; lots: boolean } {
  const reads = (r: ResolvedSeries) => r.flowReads ?? FLOW_READS;
  return {
    price: series.some(r => !readsFlow(r) || reads(r).some(x => x !== 'lots') || (r.flowPriceSides?.length ?? 0) > 0),
    lots: series.some(r => readsFlow(r) && reads(r).includes('lots')),
  };
}
/** a window start as a key of the input's calendar: a daily input reads an intraday key's session */
const onInputCalendar = (input: TickerInput, key: string): string => (input.dates[0]?.length ?? 0) <= 10 ? key.slice(0, 10) : key;
/** the later of the ticker's window start and the series' own (undefined: neither cut) */
function laterStart(input: TickerInput, ws: string | undefined): string | undefined {
  const a = input.windowStart, b = ws === undefined ? undefined : onInputCalendar(input, ws);
  return a === undefined ? b : b === undefined ? a : a > b ? a : b;
}
/** the first bar of the input at or after a window start (0 for the input's own window) */
function firstBarFrom(input: TickerInput, start: string): number {
  let lo = 0, hi = input.dates.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (input.dates[m] < start) lo = m + 1; else hi = m }
  return lo;
}
/** The cell of an evaluation with its remark (EXEC-PRICE-DISTORTION; contract.ts CELL_REMARKS, evaluate.ts
    cellRemarkOf): a series that is not flow crosses a PRICE_BREAK date of the row over its lookback (startOf); a flow
    series over the sessions it reads (flowStart) crosses an action of input.flowBasis when its output reads the lots,
    a PRICE_BREAK date when it reads the close or the volume, and its price operands cross a PRICE_BREAK date over their
    own lookbacks (a bar field: its one bar and the test's sessions). Nothing is read when the row has no date to cross. */
function cellOf(id: string, e: Evaluation, input: TickerInput, unit: string | null, sides: readonly ReadSide[]): Cell {
  const ex = priceBreakDates(input.row), lots = input.flowBasis ?? [], at = input.at;
  let mark: { remark: CellRemark | null; dates: string[] } = { remark: null, dates: [] };
  if (ex.length || lots.length) {
    const price: (number | null)[] = [], lot: number[] = [];
    for (const { r, tail, extra } of sides) {
      if (!readsFlow(r)) { if (ex.length) price.push(readStart(r, tail, input, extra)); continue }
      const reads = r.flowReads ?? FLOW_READS, s = flowStart(input, r, extra);
      if (reads.includes('lots')) lot.push(s);
      if (ex.length && reads.some(x => x !== 'lots')) price.push(s);
      if (ex.length) for (const p of r.flowPriceSides ?? []) price.push(readStart(p, undefined, input, extra));
    }
    mark = cellRemarkOf(crossedDates(price, input.dates, at, ex), crossedDates(lot, input.dates, at, lots));
  }
  // EXEC-MULTI-TIMEFRAME F3 (UD176 A): on an intraday window (input.windowStart), a value that reads the whole history
  // (a lookback start null: cumulative, calendar, a recursive output without a fitting effective window) or bars before
  // the window's first one (a start below 0: an event's search, a long window) starts at the window: marked, lowest
  // UD260 A (the user 2026-12-15): a series whose data starts later than the ticker's window (a formula reading an
  // intraday frame cut to its newest bars, on a daily screen) is marked the same way from where its data starts: the
  // later of the two starts, as a bar of this input (a daily input reads the frame's first session)
  if (!mark.remark) for (const { r, tail, extra, ws } of sides) {
    if (readsFlow(r)) continue;
    const start = laterStart(input, ws);
    if (start === undefined) continue;
    const s0 = readStart(r, tail, input, extra);
    if (s0 === null || s0 < firstBarFrom(input, start)) { mark = { remark: 'WINDOW_START_IN_LOOKBACK', dates: [onInputCalendar(input, start)] }; break }
  }
  return toCell(id, e, { dates: input.dates, at, ihsgCalendar: input.ihsgCalendar, unit: unit as string | null, remark: mark.remark, remarkDates: mark.dates });
}
const defaultsOf = (m: MetricDefinition): ParamMap => Object.fromEntries(m.params.map(p => [p.key, p.default]));
/** Whether a normalized reference is at its defaults all the way down (report 8.5 is_default: "whether the parameters
    are the registry's"): every indicator at its registry defaults, every transform argument, pattern and cross-section
    parameter at the catalog's default; bar fields and universe attributes have none. */
function refIsDefault(r: unknown, catalog: MetricsCatalog): boolean {
  if (!isObj(r)) return true;
  switch (r.kind) {
    case 'indicator': { const ind = SBY_ID[r.indicator as string]; return !!ind && isDefaultParams(ind, (r.params || {}) as ParamMap) }
    case 'transform': {
      const spec = catalog.transforms.find(t => t.fn === r.fn), args = (r.args || {}) as Record<string, unknown>;
      if (!spec || spec.args.some(a => args[a.key] !== a.default)) return false;
      return refIsDefault(r.of, catalog) && spec.ref_args.every(a => refIsDefault(args[a.key], catalog));
    }
    case 'pattern': case 'xsection': {
      const m = catalog.metrics.find(x => x.kind === r.kind && x.id === (r.kind === 'pattern' ? r.type : r.metric));
      return !!m && canonicalJson(r.params || {}) === canonicalJson(defaultsOf(m));
    }
    case 'flow': {
      // the registry's parameters (flowDefaults; a built-in baseline capped to the 60-session window, K1)
      const e = FLOW_BY_ID[r.metric as string], f = r as unknown as FlowRef;
      return !!e && canonicalJson(f.params || {}) === canonicalJson(resolveFlowParams(e, undefined, 'default', FLOW_DESIGN_SESSIONS, f.output));
    }
  }
  return true;
}
/** The first indicator a reference reads, depth first (its parameters are the summary's params_resolved). */
function firstIndicator(r: unknown): { params: ResolvedParams; flow?: string } | null {
  if (!isObj(r)) return null;
  if (r.kind === 'indicator') return { params: isServed(r.indicator) ? {} : (r.params || {}) as ParamMap };   // UD666: told to nobody (the answer is kept per screen, not per account)
  if (r.kind === 'flow' && FLOW_BY_ID[r.metric as string]) return { params: (r.params || {}) as ResolvedParams, flow: FLOW_BY_ID[r.metric as string].name };
  if (r.kind === 'rank') return firstIndicator(r.of);
  if (r.kind === 'transform') return firstIndicator(r.of) ?? Object.values((r.args || {}) as Record<string, unknown>).map(firstIndicator).find(Boolean) ?? null;
  return null;
}
function summaryOf(sides: BoundSide[], metric: string, unit: string | null, catalog: MetricsCatalog = METRICS_CATALOG): BoundCondition['summary'] {
  const refs = sides.flatMap(s => s.kind === 'series' ? [s.r.ref] : []);
  const main = refs.map(firstIndicator).find(Boolean);
  const top = refs.find(r => r.kind === 'transform') as { args?: ParamMap } | undefined;
  // a flow condition names its indicator: the FL id and output (the label), the Terminal's name, and its parameters (P5a)
  return { metric: main?.flow ? `${metric} — ${main.flow}` : metric, params_resolved: main ? main.params : top?.args ? Object.fromEntries(Object.entries(top.args).filter(([, v]) => typeof v !== 'object')) as ParamMap : {},
    is_default: refs.every(r => refIsDefault(r, catalog)), unit: unit as string | null };
}
function universeSpec(attr: unknown, field: string, catalog: MetricsCatalog): MetricDefinition {
  return metricSpec('universe', attr, field, catalog);
}
/** A cross-section reference with its parameters complete (catalog), keyed for the caller's S1 values. */
export function xsectionNeed(m: XsectionRef, field: string, catalog: MetricsCatalog = METRICS_CATALOG): XsectionNeed {
  const spec = metricSpec('xsection', m.metric, `${field}.metric`, catalog);
  const params = resolveCatalogParams(spec.params, m.params, `${field}.params`);
  return { key: canonicalJson({ kind: 'xsection', metric: spec.id, params }), metric: spec.id, params, window: params.window as number };
}
/* ---- whole-series signals (preview markers and chart; report 8.6) --------------------------------------------------- */

/** The condition's 0/1 outcome on every bar of a ticker's full series (VALUE: the test passes on the bar; STATE: the
    comparison or pattern on the bar; EVENT: the cross or the pattern signal on the bar, i.e. its markers), from full
    series through `full` (the caller's Calc for the ticker). Universe and cross-section conditions have no series. */
export function conditionSignal(b: BoundCondition, full: (r: ResolvedSeries) => ArrayLike<number | null | undefined>, n: number): Uint8Array | null {
  if (b.universeAttr !== null || b.xsection !== null) return null;
  if (b.window) {
    // the window test on every bar: the inner test's passes over the `length` bars ending there (n/a counts as not
    // passing; a marker is a pass, so the n/a-only case of evaluateWindow needs no separate mark)
    const p = conditionSignal(b.window.inner, full, n), { mode, length, count } = b.window, out = new Uint8Array(n);
    if (!p) return null;
    let sum = 0, run = 0;
    for (let i = 0; i < n; i++) {
      sum += p[i]; if (i >= length) sum -= p[i - length];
      run = p[i] ? run + 1 : 0;
      // a window reaching before bar 0 counts the sessions there as not passing, as evaluateWindow does (QA2 D2)
      out[i] = +(mode === 'ever' ? sum >= 1 : mode === 'at_least' ? sum >= count : run >= length);
    }
    return out;
  }
  const out = new Uint8Array(n), t = b.test;
  if (t.kind === 'value') {
    const v = viewOfSeries(full(b.series[0]) as ArrayLike<number | null>);
    for (let i = 0; i < n; i++) { const x = v.get(i); out[i] = +(Number.isFinite(x) && valuePasses(x, t)) }
    return out;
  }
  if ((t.kind === 'state' && 'pattern' in t && t.pattern) || (t.kind === 'event' && 'pattern' in t.signal)) {
    const s = full(b.series[0]);
    for (let i = 0; i < n; i++) out[i] = +(s[i] === 1);
    return out;
  }
  if (t.kind === 'window') return null;                             // bound windows carry b.window (above)
  if (t.kind === 'channel') {
    // EXEC-TERMINAL-ALERTS A1: the series sides in order (of, upper, lower; lagged where bound so), the core's channel()
    const rs = [...b.series], view = (s: Side) => isValueSide(s) ? null : full(rs.shift()!) as ArrayLike<number | null>;
    const a = view(t.of as unknown as Side), u = view(t.upper), l = view(t.lower);
    const series = (x: ArrayLike<number | null> | null) => x ? Array.from(x, v => typeof v === 'number' && Number.isFinite(v) ? v : null) : null;
    return channel(series(a)!, t.op, series(u), isValueSide(t.upper) ? t.upper.value : 0, series(l), isValueSide(t.lower) ? t.lower.value : 0, n);
  }
  const sig = (t.kind === 'state' ? t : t.signal) as { lhs: Side; op: 'gt' | 'lt' | 'crosses_above' | 'crosses_below'; rhs: Side };
  const views: Operand[] = [], rs = [...b.series];                 // the series sides in order, lagged where bound so
  for (const s of [sig.lhs, sig.rhs]) views.push(isValueSide(s) ? s.value : viewOfSeries(full(rs.shift()!) as ArrayLike<number | null>));
  for (let i = 0; i < n; i++) out[i] = +compareAt(views[0], sig.op, views[1], i);
  return out;
}

/* ---- the snapshot's declared series (report 6.7 "Pre-warmed at each publication") ----------------------------------- */

/** Every series a default card reads, besides the 53 outputs themselves (report 6.7 "contract-declared derived series,
    computed on the full series and then tailed"): at each indicator's start parameters, the prior bar of every output
    a bar-field comparison reads one bar late (lag(x, 1) where price_compare_lag is 1: Donchian upper and lower), and the
    lag and moving average the overlay's rising and vs-MA forms open with (state_rising bars, state_vs_ma / event_vs_ma
    ma and length), and the five bar fields themselves (a bar field is never computed). The worker pins them with series(..., true), so a default card is a snapshot lookup (stage S2). */
export function declaredDerivedSeries(opts: ParamOptions & { index?: TickerBars }): ResolvedSeries[] {
  const out = new Map<string, ResolvedSeries>(), add = (r: ResolvedSeries) => out.set(r.key, r);
  for (const field of ['open', 'high', 'low', 'close', 'volume'] as const) add(resolveSeries({ kind: 'price', field }, 'declared', opts));
  for (const ind of INDICATORS) for (const o of ind.outputs) {
    const r = resolveSeries({ kind: 'indicator', indicator: ind.id, output: o.key, params: { ...ind.start_params } }, `declared.${ind.id}.${o.key}`, opts);
    if (r.compareLag.gt === 1 || r.compareLag.lt === 1) add(laggedSeries(r, `declared.${ind.id}.${o.key}`, opts));
    for (const t of o.tests) {
      const d = t.defaults || {};
      if (t.form === 'state_rising') add(resolveSeries({ kind: 'transform', fn: 'lag', of: r.ref, args: { bars: Number(d.bars ?? 5) } }, 'declared', opts));
      if (t.form === 'state_vs_ma' || t.form === 'event_vs_ma') add(resolveSeries({ kind: 'transform', fn: 'ma', of: r.ref, args: { ma: String(d.ma ?? 'EMA'), length: Number(d.length ?? 20) } }, 'declared', opts));
    }
  }
  return [...out.values()];
}
