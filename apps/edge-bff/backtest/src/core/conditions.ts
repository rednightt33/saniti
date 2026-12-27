/* Entry and exit conditions on one ticker's bars, with the semantics of the backtest page (backtest.html `regEval`,
   `cmpSeries`, the CATALOG conditions, `signalsFor` and `exitSeries`), computed on the Terminal's verified indicator
   outputs instead of the page's demo formulas. A condition is a 0/1 series aligned with the bars:
   - bar 0 is never true (the page starts every comparison at bar 1);
   - a bar where either side is not a finite number is false, and a cross also needs both sides on the bar before;
   - price against an output the lag probe marks (compare-lag.json, e.g. Donchian's bands, which hold today's high and
     low) reads that output on the prior bar, as the Screener does (EXEC-BACKTEST-REVAMP K5 a, ERRORS M451);
   - "within N bars" keeps, per condition, the last bar it was true; the entry is true on bar i when at least `need`
     conditions were true on one of the bars i-N+1..i (they need not be true on the same bar).
   Flow and broker conditions (kind 'flow': CATALOG fnet, broker, top5) read the ticker's broker files through
   flow.ts (the Terminal's flow definitions, values in IDR); the Calc carries them as its second argument. Whether
   the page and the worker offer them is catalog.flow.available (CONTRACT.md section 3), not decided here. */
import { F, isN } from '../../../terminal/src/calc/indicators.ts';
import type { Bars, Num, Out, Params } from '../../../terminal/src/calc/indicators.ts';
import type { FlowData } from './flow.ts';
import type { BasisAction, BrokerColumns, TradeDays } from './datafile.ts';
import { brokerNet, rollingSum, top5Accumulation } from './flow.ts';
import { ValidationError, indicator, readsTimeframes, resolveParams } from './registry.ts';
import { projectSignal } from './frames.ts';
import type { Frames } from './frames.ts';
import { DAILY, afterSession, atLeast, isTimeframe } from './timekey.ts';
import lagDoc from './compare-lag.json' with { type: 'json' };

/** EXEC-TERMINAL-ALERTS A1 (go user 2026-12-17: "Go 1A 2A"): `crosses` is a cross either way (TradingView's
    "Crossing"), offered to the grammar's EVENT and the alerts; the legacy indicator conditions keep OPS. */
export type Op = 'gt' | 'lt' | 'crosses_above' | 'crosses_below' | 'crosses';
/** EXEC-TERMINAL-ALERTS A1: a series against a channel (TradingView's Entering / Exiting / Inside / Outside Channel). */
export type ChannelOp = 'enters' | 'exits' | 'inside' | 'outside';
export const CHANNEL_OPS: readonly ChannelOp[] = ['enters', 'exits', 'inside', 'outside'];
export interface Side { type: 'price' | 'output' | 'value'; output?: string; value?: number }
export interface IndicatorCondition { id: string; enabled?: boolean; timeframe?: string; kind: 'indicator'; indicator: string; params?: Params; lhs: Side; op: Op; rhs: Side }
export interface PriceActionCondition { id: string; enabled?: boolean; timeframe?: string; kind: 'price_action'; type: string; params?: Params; op?: string; value?: number }
export interface FlowCondition { id: string; enabled?: boolean; timeframe?: string; kind: 'flow'; type: string; params?: { length?: unknown; broker?: unknown; [key: string]: unknown }; op?: string; value?: number }
/** EXEC-BACKTEST-REVAMP P1-P2: a condition in the Screener's grammar (its `test`: VALUE, STATE, EVENT or window over
    metric references, transforms and patterns; screener core contract.ts Test), evaluated per bar by the grammar the
    worker installs (installGrammar). The core never imports the Screener core (it imports this core: one direction,
    no module cycle, Stage A Agent 3); a page or a process without the grammar refuses such a condition. */
export interface TestCondition { id: string; enabled?: boolean; timeframe?: string; kind: 'test'; test: unknown }
export type Condition = IndicatorCondition | PriceActionCondition | FlowCondition | TestCondition;
export type Signal = Uint8Array;

/** What the grammar needs besides the bars: the ticker, its bar dates and the index's bars (vs_index), when the caller
    has them (the engine and the worker's preview do). */
export interface CalcMeta {
  ticker?: string; dates?: readonly string[]; index?: { dates: readonly string[]; bars: Bars };
  /** EXEC-BACKTEST-REVAMP P3: the ticker's broker rows as columns and the brokers' classification (IDX_Broker_Profile,
      today's labels used on every date: user decision 5, 2026-11-15), for the Flow indicators in the grammar */
  /** EXEC-BACKTEST-REVAMP P9: the ticker's price actions with their broker basis (datafile.ts brokerBasis); the
      columns' lots are already on the price basis (onPriceBasis) */
  /** EXEC-TRADE-FLOW-IND: `trade`, the ticker's trade flow sessions (datafile.ts tradeFlowDays), for the Flow indicators
      that need them; absent when the run reads none */
  broker?: { columns: BrokerColumns; classification: Readonly<Record<string, string>>; basis?: readonly BasisAction[]; trade?: TradeDays };
  /** EXEC-MULTI-TIMEFRAME: an intraday run's other timeframes of the ticker (frames.ts frameSet); absent in a daily run
      and on a frame's own Calc. A condition of another timeframe is computed on that frame and put on these bars as of
      (conditionSeries). */
  frames?: Frames;
  /** EXEC-ALPHA-SMI-MTF: a daily run's other timeframes of the ticker, for the formulas that read them only (Calc
      withFrames); `frames` stays the intraday run's mark */
  readFrames?: Frames;
  /** EXEC-ALERT-LINE-GAP decision 6 (the user 2026-12-18): the alert worker's reading of a live bar against a Flow line.
      Set only by the alert worker on a frame of an alert that reads the bars and the broker data: a Flow value series
      carries its last value in the broker data's window onto the bars after the window (the latest published value, as
      the chart shows it while the day's broker data is not out). Never set by the Screener or the Backtest. */
  carryFlow?: boolean;
  /** EXEC-ALERT-LINE-GAP (the load test of 2026-12-18): the alert worker's published broker data (an object that stays the
      same while the file does), so the Calcs of one ticker's live bars share the Flow computations of the data's window
      (backtest-worker grammar.ts tickerFlow). Never set by the Screener or the Backtest. */
  flowShare?: object;
}
/** What the grammar noted while it read the ticker's broker data (EXEC-BACKTEST-REVAMP P3; the engine turns it into the
    run's FLOW_* warnings for the period and the trades' flags): the most sessions a Flow series read before its bar
    (null: its whole history), and the bars where a Flow value reads across a basis that the data up to that bar leaves
    unsettled (basis.ts basisDistorted). EXEC-PRICE-DISTORTION (user 2026-11-24, UD41 A: "value harus tetap ditampilkan
    as is dengan badge"; ERRORS M561): such a value is used as computed and only noted here (FLOW_BASIS_CHANGE, a trade's
    flags.distortions); before it the value was left empty (ERRORS M450). */
export interface FlowNotes {
  depth: number | null; distorted: Set<number>;
  /** the bars where a Flow value an entry condition reads is distorted (the trades' `flow` flag; the grammar's
      noteEntryFlow; re-check 2026-11-25: the run-wide `distorted` holds the exit conditions' too) */
  entry?: Set<number>;
  /** the earliest date a point-in-time Flow series reads (its anchor or start; P4) */
  first?: string;
  /** a point-in-time cohort reads the Nego or Cash board (negotiated crossings; P4, FLOW_CROSSING_BOARDS) */
  crossing?: boolean;
}

/** The per-bar evaluation of a TestCondition: a 0/1 series on the Calc's bars, with the grammar's own rules (EVENT
    `within` per condition, bar 0 false, a series without a value up to `last` refused as INDICATOR_OUTPUT_EMPTY). */
export interface GrammarEvaluator {
  signal(c: Calc, cond: TestCondition, field: string, last?: number): Signal;
  /** whether the test reads the broker data (a Flow reference): a session's broker values are known after it (decision
      "2A"), so an intraday run computes such a test on the daily bars (conditionSeries) */
  readsBroker?(cond: TestCondition): boolean;
}
let GRAMMAR: GrammarEvaluator | null = null;
/** Installs the grammar (the backtest worker at start, in every compute thread); null removes it (tests). */
export function installGrammar(g: GrammarEvaluator | null): void { GRAMMAR = g }

const OPS: Op[] = ['gt', 'lt', 'crosses_above', 'crosses_below'];
type Series = ReadonlyArray<Num | undefined>;
const val = (s: Series | null, v: number, i: number): number => s ? (isN(s[i]) ? s[i] as number : NaN) : v;

/** Per-ticker memo of indicator outputs, keyed by function and parameters, and of flow series (the ticker's flow
    data, flow.ts flowData on the same bars, when its broker files were loaded). */
export class Calc {
  bars: Bars; n: number; memo = new Map<string, Out>(); flow?: FlowData; flowMemo = new Map<string, Float64Array>(); meta: CalcMeta;
  /** series of the grammar and of the worker's Flow indicators, keyed by the resolved series (no threshold), so the
      sensitivity grid's cells reuse them (EXEC-BACKTEST-REVAMP: Stage B Agent 6) */
  seriesMemo = new Map<string, ArrayLike<number | null | undefined>>();
  /** set by the grammar when a condition reads the Flow indicators (FlowNotes) */
  flowNotes: FlowNotes | null = null;
  /** EXEC-PRICE-DISTORTION (D-4): per bar, the first bar a condition's series read up to that bar reads (the Screener's
      lookback rule, evaluate.ts lookbackStart; 0 for a series that reads its whole history), the earliest over the
      series the grammar computed on this Calc; null when no grammar condition ran (a trade then reads its signal bar
      only). The engine flags a trade whose signal window or holding period contains a price distortion. */
  reach: Int32Array | null = null;
  constructor(bars: Bars, flow?: FlowData, meta: CalcMeta = {}) {
    this.bars = bars; this.n = bars.C.length;
    if (flow && flow.fnet.length !== this.n) throw new RangeError(`Calc: flow data has ${flow.fnet.length} bars, the prices ${this.n}.`);
    if (meta.dates && meta.dates.length !== this.n) throw new RangeError(`Calc: ${meta.dates.length} dates for ${this.n} bars.`);
    this.flow = flow; this.meta = meta;
  }
  out(key: string, params: Params): Out {
    const id = key + JSON.stringify(params);
    let o = this.memo.get(id);
    if (!o) { const tfs = readsTimeframes(key, params); o = F[key](tfs.length ? this.withFrames(tfs) : this.bars, params); this.memo.set(id, o) }
    return o;
  }
  /** EXEC-ALPHA-SMI-MTF (UD252, UD255 A, UD256 A): the bars of a formula that reads other timeframes, with `mtf`
      (terminal calc/mtf.ts): this Calc's timeframe, when each bar's close is known and each named timeframe's bars, from
      the frames the run loaded (frames.ts; a timeframe not loaded or not published has none and gives no value). A Calc
      without frames is daily, its closes known after each session. The formula puts each value on these bars as of their
      close, the rule of frames.ts (backtest-worker tests/mtf_align.test.ts). */
  withFrames(tfs: readonly string[]): Bars {
    const fr = this.meta.frames ?? this.meta.readFrames, dates = this.meta.dates ?? [], base = fr?.base ?? DAILY, frames: Record<string, unknown> = {};
    for (const tf of tfs) {
      if (tf === base) continue;
      const c = fr?.calc(tf);
      if (c && c.meta.dates) frames[tf] = { T: c.meta.dates, O: c.bars.O, H: c.bars.H, L: c.bars.L, C: c.bars.C };
    }
    return { ...this.bars, T: dates as string[], mtf: { base, close: fr?.close ?? dates.map(afterSession), ends: fr?.ends, frames } } as Bars;
  }
  flowSeries(key: string, make: () => Float64Array): Float64Array {
    let s = this.flowMemo.get(key);
    if (!s) { s = make(); this.flowMemo.set(key, s) }
    return s;
  }
}

/** a OP b on every bar (b is a series or a constant), with the page's comparison rules. */
export function compare(a: Series, op: Op, b: Series | null, v: number, n: number): Signal {
  const r = new Uint8Array(n);
  for (let i = 1; i < n; i++) {
    const x = val(a, 0, i), y = val(b, v, i);
    if (Number.isNaN(x) || Number.isNaN(y)) continue;
    const px = val(a, 0, i - 1), py = val(b, v, i - 1);
    r[i] = op === 'gt' ? +(x > y) : op === 'lt' ? +(x < y) : op === 'crosses_above' ? +(px <= py && x > y)
      : op === 'crosses_below' ? +(px >= py && x < y) : +((px <= py && x > y) || (px >= py && x < y));
  }
  return r;
}

/** EXEC-TERMINAL-ALERTS A1: `a` against the channel between `upper` and `lower` (each a series, or null for the constant
    uv / lv) on every bar, with compare's rules: bar 0 never true; a missing value on the bar (and, for enters and exits,
    on the bar before) false. The channel is [min(upper, lower), max(upper, lower)], both bounds included, so bounds
    given the other way round, or crossing each other, never make an empty channel. inside: a inside it; outside: a
    above or below it; enters: inside on the bar and outside on the bar before; exits: the other way. */
export function channel(a: Series, op: ChannelOp, upper: Series | null, uv: number, lower: Series | null, lv: number, n: number): Signal {
  const r = new Uint8Array(n);
  const where = (i: number): number => {                     // 1 inside, 0 outside, -1 a value missing
    const x = val(a, 0, i), u = val(upper, uv, i), l = val(lower, lv, i);
    if (Number.isNaN(x) || Number.isNaN(u) || Number.isNaN(l)) return -1;
    return x >= Math.min(u, l) && x <= Math.max(u, l) ? 1 : 0;
  };
  for (let i = 1; i < n; i++) {
    const now = where(i);
    if (now < 0) continue;
    if (op === 'inside') { r[i] = +(now === 1); continue }
    if (op === 'outside') { r[i] = +(now === 0); continue }
    const before = where(i - 1);
    if (before < 0) continue;
    r[i] = op === 'enters' ? +(now === 1 && before === 0) : +(now === 0 && before === 1);
  }
  return r;
}

function side(c: Calc, s: Side, outs: Out, outputs: string[], priceInput: 'close' | 'volume', field: string, allowValue: boolean): Series | null {
  if (!s || typeof s !== 'object') throw new ValidationError('INVALID_CONDITION', field, `${field} is required.`);
  if (s.type === 'price') return priceInput === 'volume' ? c.bars.V : c.bars.C;
  if (s.type === 'output') {
    if (!outputs.includes(s.output as string)) throw new ValidationError('UNKNOWN_OUTPUT', `${field}.output`, `${field}.output must be one of ${outputs.join(', ')}.`);
    return outs[s.output as string];
  }
  if (s.type === 'value' && allowValue) {
    if (typeof s.value !== 'number' || !Number.isFinite(s.value)) throw new ValidationError('INVALID_CONDITION', `${field}.value`, `${field}.value must be a number.`);
    return null;
  }
  throw new ValidationError('INVALID_CONDITION', `${field}.type`, `${field}.type must be ${allowValue ? 'output or value' : 'price or output'}.`);
}

/** Whether a series has a value on one of the bars 0..last. */
function anyValue(s: ArrayLike<Num | undefined>, last: number, ok: (v: Num | undefined) => boolean): boolean {
  for (let i = 0; i <= last && i < s.length; i++) if (ok(s[i])) return true;
  return false;
}
/* `last`: the last bar the caller can see (a backtest: the ticker's last bar inside the period; not given: every bar).
   Whether a series has any value at all (INDICATOR_OUTPUT_EMPTY, FLOW_OUTPUT_EMPTY, FLOW_UNAVAILABLE) is decided on
   the bars up to it, so bars published after a backtest's period never decide whether its conditions can run, nor
   the error's message (no look-ahead); the series themselves are computed on every bar and are causal. A portfolio
   and the signals preview read such a condition as false on every bar instead, as a series is before its first
   value, unless the entry cannot switch on without it (signals.ts tickerSignals): what a ticker trades up to a day
   then never depends on its bars after that day either. */
const upTo = (last: number | undefined) => last === undefined ? '' : ' up to the end of the period';

/** The outputs a comparison with a bar field reads one bar late, by indicator id and output (compare-lag.json, written
    by the Screener's registry generator from its lag probe: one derivation for both). */
type Lag = { field: 'close' | 'volume'; gt: 0 | 1; lt: 0 | 1 };
const COMPARE_LAG = (lagDoc as { price_compare_lag: Record<string, Record<string, Lag>> }).price_compare_lag;
/** The series one bar later (bar i holds bar i-1; bar 0 has no value). */
const priorBar = (s: Series): Series => { const o: (Num | undefined)[] = new Array(s.length); for (let i = 1; i < s.length; i++) o[i] = s[i - 1]; return o };
/** The output side a price comparison reads: on the prior bar where the probe says the output holds today's bar
    (price gt / crosses_above reads the gt entry, lt / crosses_below the lt entry; the price is always the left side). */
export function comparedOutput(id: string, output: string, priceInput: 'close' | 'volume', op: Op, s: Series): Series {
  const lag = COMPARE_LAG[id]?.[output], dir = op === 'gt' || op === 'crosses_above' ? 'gt' : 'lt';
  return lag && lag.field === priceInput && lag[dir] === 1 ? priorBar(s) : s;
}

export function indicatorCondition(c: Calc, cond: IndicatorCondition, field = 'condition', last?: number): Signal {
  const r = indicator(cond.indicator, `${field}.indicator`), params = resolveParams(r, cond.params, `${field}.params`);
  if (!OPS.includes(cond.op)) throw new ValidationError('INVALID_CONDITION', `${field}.op`, `${field}.op must be one of ${OPS.join(', ')}.`);
  const outs = c.out(r.key, params);
  const a = side(c, cond.lhs, outs, r.outputs, r.price_input, `${field}.lhs`, false);
  const b = side(c, cond.rhs, outs, r.outputs, r.price_input, `${field}.rhs`, true);
  // parameters the registry accepts can still leave an output without a single value (CCI constant 0, a length longer
  // than the history, a volume indicator on an index); that is an error, not a condition that is silently never true
  for (const [s, f] of [[a, `${field}.lhs`], [b, `${field}.rhs`]] as [Series | null, string][])
    if (s && !anyValue(s, last ?? c.n - 1, isN)) throw new ValidationError('INDICATOR_OUTPUT_EMPTY', f, `${f}: ${r.id} with these parameters has no value on this ticker's bars${upTo(last)}.`);
  const rhs = b && cond.lhs.type === 'price' && cond.rhs.type === 'output' ? comparedOutput(r.id, cond.rhs.output as string, r.price_input, cond.op, b) : b;
  return compare(a as Series, cond.op, rhs, b ? 0 : cond.rhs.value as number, c.n);
}

/* ---- price-action and pattern conditions of the page (CATALOG: dip, breakout, volspike, macross, macd) ---- */
const num = (p: Params, key: string, def: number, field: string, integer = true, min = 1): number => {
  const v = p[key] === undefined ? def : p[key];
  if (typeof v !== 'number' || !Number.isFinite(v) || (integer && !Number.isInteger(v)) || v < min)
    throw new ValidationError('INVALID_PARAM', `${field}.${key}`, `${field}.${key} must be ${integer ? 'a whole number' : 'a number'} of at least ${min}.`);
  return v;
};
const threshold = (cond: PriceActionCondition, field: string): number => {
  const spec = PRICE_ACTION[cond.type].value as ThresholdRange;
  if (typeof cond.value !== 'number' || !Number.isFinite(cond.value)) throw new ValidationError('INVALID_CONDITION', `${field}.value`, `${field}.value must be a number.`);
  if (!inRange(spec, cond.value)) throw new ValidationError('VALUE_OUT_OF_RANGE', `${field}.value`, `${field}.value is a ${spec.unit} and must be ${spec.open ? 'above' : 'at least'} ${spec.min}.`);
  return cond.value;
};

/* value: what the threshold measures and the range that quantity can take; a threshold outside it is refused (a
   percent typed where a fraction is expected, -3 for -3%, would otherwise give a condition that is never true).
   min with open = true: the value must be above min; open = false: at least min. A one-day return is above -1 (a
   close of 0 is not a price); a volume ratio is at least 0 (volume and its average are never negative), and 0 is a
   valid, trivial threshold (true on every bar with volume) that the page's sensitivity grid reaches from 2. */
export interface ThresholdRange { unit: string; min: number; open: boolean }
export const PRICE_ACTION: Record<string, { ops: string[]; params: Record<string, number>; value: false | ThresholdRange }> = {
  dip: { ops: ['lte'], params: {}, value: { unit: 'one-day return, fraction', min: -1, open: true } },     // return <= value
  breakout: { ops: ['close_above_high'], params: { length: 20 }, value: false },     // close > highest high of the previous N bars
  volspike: { ops: ['gt'], params: { length: 20 }, value: { unit: 'volume ratio', min: 0, open: false } },  // volume / SMA(volume, N) ending the bar before > value
  macross: { ops: ['golden_cross', 'fast_above_slow'], params: { fast_length: 20, slow_length: 50 }, value: false },
  macd: { ops: ['bullish_divergence', 'crosses_above_signal', 'histogram_positive'], params: { fast_length: 12, slow_length: 26, signal_length: 9 }, value: false },
};
const inRange = (r: ThresholdRange, v: number) => r.open ? v > r.min : v >= r.min;
/** Whether a price-action threshold is inside what its quantity can take (PRICE_ACTION value); true for a type
    without a threshold or an unknown type (those are refused by priceActionCondition itself). The sensitivity grid
    (robustness.ts) asks this before it runs a cell. */
export function thresholdAccepted(type: string, value: number): boolean {
  const spec = Object.prototype.hasOwnProperty.call(PRICE_ACTION, type) ? PRICE_ACTION[type].value : false;
  return !spec || (Number.isFinite(value) && inRange(spec, value));
}

/* bullish divergence (page `bullDiv`): a swing low confirmed k bars later, below the previous swing low within `look`
   bars, while the MACD line makes a higher low; flagged on the confirmation bar, so it uses no later data */
export function bullishDivergence(low: Series, line: Series, look = 40, k = 3): Signal {
  const n = low.length, out = new Uint8Array(n), piv: number[] = [], l = (i: number) => val(low, 0, i), m = (i: number) => val(line, 0, i);
  for (let i = k; i < n - k; i++) {
    let isLow = !Number.isNaN(l(i));                                  // a missing low is never a swing low
    for (let j = 1; j <= k && isLow; j++) if (!(l(i) <= l(i - j)) || !(l(i) <= l(i + j))) isLow = false;
    if (isLow) piv.push(i);
  }
  for (let p = 1; p < piv.length; p++) {
    const a = piv[p - 1], b = piv[p];
    if (b - a > look) continue;
    if (l(b) < l(a) && m(b) > m(a)) out[b + k] = 1;                   // NaN on either side compares false
  }
  return out;
}

export function priceActionCondition(c: Calc, cond: PriceActionCondition, field = 'condition'): Signal {
  const spec = PRICE_ACTION[cond.type];
  if (!spec) throw new ValidationError('UNKNOWN_CONDITION', `${field}.type`, `${field}.type must be one of ${Object.keys(PRICE_ACTION).join(', ')}.`);
  const op = cond.op === undefined ? spec.ops[0] : cond.op;             // absent: the type's operator (contract.ts op?)
  if (!spec.ops.includes(op)) throw new ValidationError('INVALID_CONDITION', `${field}.op`, `${field}.op must be one of ${spec.ops.join(', ')}.`);
  const p = cond.params === undefined ? {} : cond.params, f = `${field}.params`;
  if (p === null || typeof p !== 'object' || Array.isArray(p)) throw new ValidationError('INVALID_PARAMS', f, `${f} must be an object.`);
  for (const key of Object.keys(p)) if (!(key in spec.params)) throw new ValidationError('PARAM_NOT_ACCEPTED', `${f}.${key}`, `${cond.type} does not accept ${key}.`);
  const { C, H, L, V } = c.bars, n = c.n, r = new Uint8Array(n);
  const at = (s: Series, i: number) => isN(s[i]) ? s[i] as number : NaN;
  if (cond.type === 'dip') {
    const v = threshold(cond, field);
    for (let i = 1; i < n; i++) r[i] = +(at(C, i) / at(C, i - 1) - 1 <= v);
  } else if (cond.type === 'breakout') {
    const len = num(p, 'length', spec.params.length, f);
    for (let i = len; i < n; i++) { let m = -Infinity; for (let j = i - len; j < i; j++) m = Math.max(m, at(H, j)); r[i] = +(at(C, i) > m) }
  } else if (cond.type === 'volspike') {
    const len = num(p, 'length', spec.params.length, f), v = threshold(cond, field), avg = c.out('volume_sma', { length: len }).volume_sma;
    for (let i = len; i < n; i++) r[i] = +(at(V, i) / at(avg, i - 1) > v);
  } else if (cond.type === 'macross') {
    const fast = num(p, 'fast_length', spec.params.fast_length, f), slow = num(p, 'slow_length', spec.params.slow_length, f);
    const a = c.out('sma', { length: fast, source: 'close' }).sma, b = c.out('sma', { length: slow, source: 'close' }).sma;
    return op === 'golden_cross' ? compare(a, 'crosses_above', b, 0, n) : compare(a, 'gt', b, 0, n);
  } else {
    const q = { fast_length: num(p, 'fast_length', 12, f), slow_length: num(p, 'slow_length', 26, f), signal_length: num(p, 'signal_length', 9, f), source: 'close' };
    const m = c.out('macd', q);
    if (op === 'bullish_divergence') return bullishDivergence(L, m.macd);
    if (op === 'crosses_above_signal') return compare(m.macd, 'crosses_above', m.signal, 0, n);
    return compare(m.histogram, 'gt', null, 0, n);
  }
  return r;
}

/* ---- flow and broker conditions of the page (CATALOG: fnet, broker, top5), values in IDR ---- */
/* fnet: foreign net summed over `length` bars gt | lt value; broker: the broker's net summed over `length` bars gt
   value; top5: the page's top-5 accumulation over `length` bars gt value. The page compares in Rp B (x / 1e9 > val);
   the wire carries IDR (contract.ts), so the comparison is x > value. */
export const FLOW: Record<string, { ops: string[]; params: string[] }> = {
  fnet: { ops: ['gt', 'lt'], params: ['length'] },
  broker: { ops: ['gt'], params: ['length', 'broker'] },
  top5: { ops: ['gt'], params: ['length'] },
};

/** The checks a flow condition must pass without any data (type, operator, parameters, value), so a request can be
    refused before its broker files are downloaded. */
export function flowConditionShape(cond: FlowCondition, field = 'condition'): { type: string; op: 'gt' | 'lt'; length: number; broker: string | null; value: number } {
  const spec = Object.prototype.hasOwnProperty.call(FLOW, cond.type) ? FLOW[cond.type] : undefined;
  if (!spec) throw new ValidationError('UNKNOWN_CONDITION', `${field}.type`, `${field}.type must be one of ${Object.keys(FLOW).join(', ')}.`);
  if (!spec.ops.includes(cond.op as string)) throw new ValidationError('INVALID_CONDITION', `${field}.op`, `${field}.op must be ${spec.ops.join(' or ')}.`);
  const p = cond.params, f = `${field}.params`;
  if (!p || typeof p !== 'object' || Array.isArray(p)) throw new ValidationError('INVALID_PARAMS', f, `${f} must be an object.`);
  for (const key of Object.keys(p)) if (!spec.params.includes(key)) throw new ValidationError('PARAM_NOT_ACCEPTED', `${f}.${key}`, `${cond.type} does not accept ${key}.`);
  const length = p.length;
  if (typeof length !== 'number' || !Number.isInteger(length) || length < 1) throw new ValidationError('INVALID_PARAM', `${f}.length`, `${f}.length must be a whole number of at least 1.`);
  let broker: string | null = null;
  if (cond.type === 'broker') {
    if (typeof p.broker !== 'string' || !p.broker) throw new ValidationError('INVALID_PARAM', `${f}.broker`, `${f}.broker must be a broker code.`);
    broker = p.broker;
  }
  if (typeof cond.value !== 'number' || !Number.isFinite(cond.value)) throw new ValidationError('INVALID_CONDITION', `${field}.value`, `${field}.value must be a number (IDR).`);
  return { type: cond.type, op: cond.op as 'gt' | 'lt', length, broker, value: cond.value };
}

/** A flow condition on the ticker's flow data. Without flow data every flow condition is FLOW_UNAVAILABLE, whatever
    its shape (CONTRACT.md section 3 refuses them all while flow is unavailable); then the shape; then what needs the
    data: no broker row on any price bar (FLOW_UNAVAILABLE), a series without any value on the ticker's bars (a window
    longer than the bars with broker data: FLOW_OUTPUT_EMPTY, the rule of INDICATOR_OUTPUT_EMPTY). A broker without a
    row on this ticker's bars did not trade it: its net is 0 on every bar with broker data (flow.ts brokerNet), so its
    condition is evaluated; whether the code is a broker at all is checked against the published broker list by the
    caller (the worker's validation, UNKNOWN_BROKER). Both data checks look at the bars up to `last` only (see
    indicatorCondition). */
export function flowCondition(c: Calc, cond: FlowCondition, field = 'condition', last?: number): Signal {
  const flow = c.flow, n = c.n, unavailable = (why: string) => new ValidationError('FLOW_UNAVAILABLE', field, `${field}: flow conditions need the ticker's broker data, which ${why}.`);
  if (!flow) throw unavailable('is not available');
  const q = flowConditionShape(cond, field);
  const to = Math.min(flow.to, last ?? n - 1);
  if (!(flow.from <= to)) throw unavailable(`has no row on any of its price bars${upTo(last)}`);
  const s = q.type === 'top5' ? c.flowSeries(`top5|${q.length}`, () => top5Accumulation(flow, q.length))
    : q.type === 'fnet' ? c.flowSeries(`fnet|${q.length}`, () => rollingSum(flow.fnet, q.length, flow.from, flow.to))
    : c.flowSeries(`broker|${q.broker}|${q.length}`, () => rollingSum(brokerNet(flow, q.broker as string), q.length, flow.from, flow.to));
  if (!anyValue(s, to, v => Number.isFinite(v)))
    throw new ValidationError('FLOW_OUTPUT_EMPTY', `${field}.params.length`, `${field}: ${q.type} over ${q.length} bars has no value on this ticker's bars${upTo(last)} (its broker data covers ${to - flow.from + 1} price bars).`);
  if (q.type === 'top5') {
    const r = new Uint8Array(n);
    for (let i = 0; i < n; i++) r[i] = +(s[i] > q.value);                  // NaN (no value) compares false
    return r;
  }
  return compare(s as unknown as Series, q.op, null, q.value, n);     // the page's cmpSeries: bar 0 never, NaN false
}

/* ---- the timeframe a condition reads (EXEC-MULTI-TIMEFRAME, UD172 B, user 2026-12-07) ---- */
/** Whether a condition reads the broker data, whose values of a session are known after it (decision "2A"): a flow card,
    or a test with a Flow reference. */
const readsBroker = (cond: Condition): boolean => cond.kind === 'flow' || (cond.kind === 'test' && !!GRAMMAR?.readsBroker?.(cond));
/** The timeframe a condition is computed on in a run on `base` bars: its own `timeframe` (absent: the run's), which must
    be the run's or a higher one; a condition that reads the broker data is computed on the daily bars whatever the run
    (absent or 'daily' only). Refusals name the field and the way out (AGENTS.md "Gates and evidence"). */
export function conditionTimeframe(cond: Condition, base: string, field: string): string {
  const tf = (cond as { timeframe?: unknown }).timeframe, at = `${field}.timeframe`;
  if (tf !== undefined && !isTimeframe(tf))
    throw new ValidationError('INVALID_TIMEFRAME', at, `${at} must be daily or a timeframe the catalog lists (catalog timeframes), or left out to read the run's bars (right: "timeframe": "daily"; wrong: "timeframe": ${JSON.stringify(tf)}).`);
  if (readsBroker(cond)) {
    if (tf !== undefined && tf !== DAILY)
      throw new ValidationError('INVALID_TIMEFRAME', at, `${at}: this condition reads the broker data, which is published per session, so it reads the daily bars; set its timeframe to daily or leave it out (right: "timeframe": "daily"; wrong: "timeframe": ${JSON.stringify(tf)}).`);
    return DAILY;
  }
  const own = (tf as string | undefined) ?? base;
  if (!atLeast(own, base))
    throw new ValidationError('INVALID_TIMEFRAME', at, `${at}: a condition reads its run's timeframe or a higher one; this run is ${base}, so ${own} is too short. Leave the timeframe out or choose ${base} or higher.`);
  return own;
}
/** A condition of another timeframe on the run's bars: computed on that frame's Calc up to the frame bar the run's bar
    `last` can see, then put on the run's bars as of (frames.ts: a run's bar reads the frame's last bar known by its
    close; a broker value from the first bar of the next session). The bars the grammar notes as read (Calc.reach) go
    onto the run's bars as the first run bar of each frame bar's session or time. */
function onFrame(c: Calc, f: Frames, tf: string, cond: Condition, field: string, last?: number): Signal {
  const fc = f.calc(tf);
  if (!fc) throw new ValidationError('TIMEFRAME_UNAVAILABLE', `${field}.timeframe`, `${field}: the ${tf} bars of ${c.meta.ticker ?? 'this stock'} are not published, so this condition cannot be read; choose another timeframe for it.`);
  const idx = f.index(tf, readsBroker(cond));
  const fl = last === undefined ? undefined : last < 0 || !idx.length ? -1 : idx[Math.min(last, idx.length - 1)];
  const { timeframe: _tf, ...own } = cond as Condition & { timeframe?: string };
  const s = conditionSeries(fc, own as Condition, field, fl);
  // a frame bar's value reads its own bars from its start (and further back when the grammar noted a lookback): the run's
  // bars from the first one in that span are read, so a trade's price-distortion flag covers them (over-marks, never
  // under-marks; Calc.reach)
  const keys = fc.meta.dates ?? [], at = c.meta.dates ?? [], reach = c.reach ??= Int32Array.from({ length: c.n }, (_, i) => i);
  const first = (j: number) => { const k = keys[fc.reach ? fc.reach[j] : j]; let lo = 0, hi = at.length; while (lo < hi) { const m = (lo + hi) >> 1; if (at[m] < k) lo = m + 1; else hi = m } return lo };
  for (let i = 0; i < c.n; i++) { const j = idx[i]; if (j >= 0) { const r = first(j); if (r < reach[i]) reach[i] = r } }
  return projectSignal(s, idx);
}

/** A condition's 0/1 series on the ticker's bars; `last` as in indicatorCondition (price-action conditions have no
    data check). In an intraday run (CalcMeta.frames) a condition of another timeframe is read from its frame
    (conditionTimeframe, onFrame); in a daily run a condition reads the daily bars (absent or 'daily'). */
export function conditionSeries(c: Calc, cond: Condition, field = 'condition', last?: number): Signal {
  if (!cond || typeof cond !== 'object') throw new ValidationError('INVALID_CONDITION', field, `${field} must be an object.`);
  const frames = c.meta.frames;
  if (frames) {
    const tf = conditionTimeframe(cond, frames.base, field);
    if (tf !== frames.base) return onFrame(c, frames, tf, cond, field, last);
  } else if ((cond as { timeframe?: unknown }).timeframe !== undefined) conditionTimeframe(cond, DAILY, field);
  // EXEC-PRICE-DISTORTION D-4 (re-check 2026-11-25): an entry condition of a kind the grammar does not compute (indicator,
  // flow, breakout cards of the page's own builder) adds no lookback the grammar could measure: its trades read the
  // whole history for their price-distortion flag (over-marks, never under-marks; Calc.reach)
  if (cond.kind !== 'test' && field.startsWith('entry')) c.reach = new Int32Array(c.n);
  if (cond.kind === 'indicator') return indicatorCondition(c, cond, field, last);
  if (cond.kind === 'price_action') return priceActionCondition(c, cond, field);
  if (cond.kind === 'flow') return flowCondition(c, cond, field, last);
  if (cond.kind === 'test') {
    if (!GRAMMAR) throw new ValidationError('CONDITION_UNAVAILABLE', `${field}.kind`, `${field}: a condition in the Screener's form (kind test) is computed by the backtest worker, not here.`);
    return GRAMMAR.signal(c, cond, field, last);
  }
  throw new ValidationError('UNKNOWN_CONDITION', `${field}.kind`, `${field}.kind must be indicator, price_action, flow or test.`);
}

export type EntryLogic = 'all' | 'any' | 'at_least';

export const WINDOW_BARS = { min: 1, max: 20 };                  // the page's "within N bars" input (min 1, max 20)

/** How many of `count` active entry conditions combineEntry needs true within the window: all of them, one, or
    at_least (above the count: all of them, as on the page). */
export const entryNeed = (logic: EntryLogic, atLeast: number | undefined, count: number): number =>
  logic === 'all' ? count : logic === 'any' ? 1 : Math.min(atLeast as number, count);

/** The combined entry state (page `signalsFor`). Inputs outside the page's controls are refused, never adjusted:
    logic all/any/at_least, a whole window of 1-20 bars, and at_least a whole number of at least 1. As on the page, an
    at_least above the number of active conditions means all of them (a condition switched off keeps the rule usable). */
export function combineEntry(series: Signal[], logic: EntryLogic, atLeast: number | undefined, windowBars: number, n: number, windows?: readonly number[]): Signal {
  if (!['all', 'any', 'at_least'].includes(logic)) throw new ValidationError('INVALID_ENTRY', 'entry.logic', 'entry.logic must be all, any or at_least.');
  if (!Number.isInteger(windowBars) || windowBars < WINDOW_BARS.min || windowBars > WINDOW_BARS.max)
    throw new ValidationError('INVALID_ENTRY', 'entry.window_bars', `entry.window_bars must be a whole number from ${WINDOW_BARS.min} to ${WINDOW_BARS.max}.`);
  if (logic === 'at_least' && !(Number.isInteger(atLeast) && (atLeast as number) >= 1))
    throw new ValidationError('INVALID_ENTRY', 'entry.at_least', 'entry.at_least must be a whole number of at least 1.');
  const entry = new Uint8Array(n);
  if (!series.length) return entry;
  const need = entryNeed(logic, atLeast, series.length);
  // EXEC-BACKTEST-REVAMP P2: a condition of the grammar applies its own EVENT `within` and is not widened again by the
  // entry window (windows[k] = 1); every other condition keeps the page's window
  const W = series.map((_, k) => windows?.[k] ?? windowBars), recent = series.map(() => -1e9);
  for (let i = 0; i < n; i++) {
    let met = 0;
    for (let k = 0; k < series.length; k++) { if (series[k][i]) recent[k] = i; if (i - recent[k] < W[k]) met++ }
    entry[i] = met >= need ? 1 : 0;
  }
  return entry;
}

/** The exit-signal state (page `exitSeries`): any or all of the active exit conditions on the same bar. */
export function combineExit(series: Signal[], logic: 'any' | 'all', n: number): Signal {
  if (logic !== 'any' && logic !== 'all') throw new ValidationError('INVALID_EXIT', 'exit.signals.logic', 'exit.signals.logic must be any or all.');
  const r = new Uint8Array(n);
  if (!series.length) return r;
  for (let i = 0; i < n; i++) { let hit = 0; for (const s of series) hit += s[i]; r[i] = logic === 'all' ? +(hit === series.length) : +(hit > 0) }
  return r;
}

/** Bars inside [from, to] where a signal switches on (false on the bar before, true on this one): the chart's arrows. */
export function switchOns(s: Signal, from: number, to: number): number[] {
  const out: number[] = [];
  for (let i = Math.max(0, from); i <= to && i < s.length; i++) if (s[i] && !(i > 0 && s[i - 1])) out.push(i);
  return out;
}

/** Bars inside [from, to] where a signal is true (the chips' "true on N days"). */
export function trueBars(s: Signal, from: number, to: number): number {
  let n = 0;
  for (let i = Math.max(0, from); i <= to && i < s.length; i++) n += s[i];
  return n;
}
