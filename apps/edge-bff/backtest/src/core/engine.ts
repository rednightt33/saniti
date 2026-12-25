/* The backtest engine: one run of a request on published bars, as the event clock of CONTRACT.md sections 4-6
   (decisions D-E1..E6, K5a, K5c, K9, slots, period_end). Long only, whole IDX lots, no leverage, shorting, fractional
   shares or rebalancing; unused cash stays cash without interest. The output is the Ledger (ledger.ts) that
   result.ts turns into statistics, tables and robustness numbers.

   Per calendar day t of the result calendar (the union of IHSG's bars and the bars of every ticker the run read,
   left out or not, inside the period; PF8):
   before the open the trailing levels move (data up to the previous close only); at the open stops, trailing stops
   and targets that gapped and pending exit-signal sells fill, then entries (sells before buys, same auction); intraday
   stops and targets on the day's range, entry bar included; at the close time exits, new exit signals (sold at the
   next bar's open), the end of the test; then the marks. Cash from an intraday or close sale is usable from the next
   open. Signals, windows and bars_held count the ticker's own bars; a day without a bar of a ticker is not filled in.

   What the period and the picked stocks become on the data (lead decisions 2026-10-26): single mode starts at the
   ticker's first published bar when period.from is earlier (warning PERIOD_CLIPPED); a portfolio keeps its period and
   leaves out a stock whose own data cannot serve the strategy (signals.ts EXCLUDED_CODES, and the loader's
   MarketData.excluded), listed in the warning TICKERS_EXCLUDED, and is refused when every stock is left out
   (UNIVERSE_EMPTY: no cash-only result). The calendar is built from IHSG and every picked stock of MarketData.tickers,
   whether it runs or is left out (PF8, 2026-10-27), so which stocks trade never moves another stock's next calendar
   day. The primary benchmark must have a close on the first calendar day (PERIOD_BEFORE_DATA).

   prepare(data) keeps one indicator memo per ticker (conditions.ts Calc), so the sensitivity grid's reruns of
   run(context, request) recompute only the comparisons, not the indicators. Pure module: no DOM and no Node API. */
import type { BacktestRequest, ExitPhase, ExitReason, Limits, SkippedSignal, SignalTrack } from './contract.ts';
import type { BasisAction, CorporateAction, PriceSeries, BrokerColumns, TradeDays } from './datafile.ts';
import { unknownBasis } from './datafile.ts';
import { capAnomalies, measurable } from '../../../screener/src/core/pricecheck.ts';
import type { FlowData } from './flow.ts';
import type { Ledger, LedgerTrade } from './ledger.ts';
import type { Num, Params } from '../../../terminal/src/calc/indicators.ts';
import { isN } from '../../../terminal/src/calc/indicators.ts';
import display from '../../../terminal/src/data/indRegistry.json' with { type: 'json' };
import { Calc, conditionSeries } from './conditions.ts';
import type { Condition, Signal } from './conditions.ts';
import { priceLevels } from './priceLevels.ts';
import { DAILY, dayOf, isIntradayTf, isTimeframe, periodEnd } from './timekey.ts';
import type { Timeframe } from './timekey.ts';
import { frameSet, projectValues } from './frames.ts';
import { BY_ID, REGISTRY, ValidationError, indicator, resolveParams } from './registry.ts';
import { RANK_BY, barMap, byTicker, conditionsWithin, emptyTrack, isIsoDate, leftOut, liquidity, lowerBound, periodSignals, rankScores, requestConditions, resultCalendar, signalSummary, track, unlessLeftOut, upperBound } from './signals.ts';
import type { BarMap, Exclusion, RankBy, TickerSignals } from './signals.ts';
export { EXCLUDED_CODES } from './signals.ts';
export type { Exclusion } from './signals.ts';

/* ---- input ---------------------------------------------------------------------------------------------- */

/** One ticker's market data, decoded and verified by datafile.ts (and flow.ts for the broker files). In an intraday run
    (MarketData.timeframe, EXEC-MULTI-TIMEFRAME) `prices` are the bars of the run's timeframe and `daily` the stock's
    daily bars: the broker data (`flow`, `broker`) is aligned with the daily bars (it is published per session), and the
    corporate actions and price distortions are read per session; `frames` holds the higher intraday timeframes the
    run's conditions read. */
export interface TickerData {
  prices: PriceSeries;                     // published bars as they are (no adjusted close), bars.T = dates
  corporate_actions: CorporateAction[];    // price-affecting actions only (datafile corporateActions)
  flow?: FlowData;                         // aligned with prices.bars (an intraday run: daily.bars); absent while catalog.flow.available is false
  broker?: BrokerColumns;                  // the broker rows as columns, when a Flow indicator in the grammar reads them (P3)
  basis?: BasisAction[];                   // P9: the price actions' broker basis (absent: unknown, datafile unknownBasis)
  trade?: TradeDays;                       // EXEC-TRADE-FLOW-IND: the trade flow sessions, when a Flow indicator in the grammar needs them
  daily?: PriceSeries;                     // an intraday run only: the stock's daily bars
  frames?: Partial<Record<string, PriceSeries>>;   // an intraday run only: the higher intraday timeframes' bars
}
/** Everything a run reads. IHSG is always present (calendar, IHSG benchmark). Single mode reads the request's ticker;
    portfolio mode reads the request's picked stocks (portfolio.tickers, PF1), and every one of them in `tickers`
    reaches the calendar. excluded: picked stocks the loader left out (portfolio: no published files, DATA_MISSING;
    none of their bars is read); the run lists them in its TICKERS_EXCLUDED warning with the stocks it leaves out
    itself. In portfolio mode `tickers` and `excluded` hold each picked stock exactly once and no other ticker (the
    worker loads exactly the picked stocks); run() refuses other market data (pickedLoaded). */
export interface MarketData {
  ihsg: PriceSeries; tickers: Record<string, TickerData>; excluded?: Exclusion[]; classification?: Readonly<Record<string, string>>;
  /** EXEC-MULTI-TIMEFRAME (user go 2026-12-07): the bars' timeframe (absent: daily). In an intraday run `ihsg` holds
      IHSG's bars of that timeframe (the calendar and the benchmark), `ihsg_frames` its daily bars and those of the
      higher intraday timeframes (the market calendar of a condition on them), and `bars_per_year` the bars a year the
      statistics are annualised with (UD173 B; the catalog's value of the day, recorded in the result, UD175 B). */
  timeframe?: string; bars_per_year?: number; ihsg_frames?: Partial<Record<string, PriceSeries>>;
}

export interface Hooks { progress?(done: number, total: number): void; shouldStop?(): boolean }
/** Thrown by run() when hooks.shouldStop() answers true (job state CANCELLED). */
export class Cancelled extends Error {
  code = 'CANCELLED';
  constructor() { super('The backtest was cancelled.'); this.name = 'Cancelled' }
}

/** Market data that cannot be used as it is (datafile.ts raises the same codes while decoding). */
export class EngineDataError extends Error {
  code: 'DATA_MISSING' | 'DATA_INTEGRITY'; field?: string;
  constructor(code: 'DATA_MISSING' | 'DATA_INTEGRITY', message: string, field?: string) { super(message); this.code = code; this.field = field; this.name = 'EngineDataError' }
}

/* ---- prepared context: per-ticker indicator memos, reused by every run on the same data --------------------- */
interface Prepared {
  ticker: string; data: TickerData; calc: Calc;
  O: readonly number[]; H: readonly number[]; L: readonly number[]; C: readonly number[];
  scores: Partial<Record<RankBy, Num[]>>; liq: Num[] | null; maps: Map<string, BarMap>;
  /** EXEC-PRICE-DISTORTION: the ticker's price distortions, by bar (priceDistortions, once per ticker) */
  distortions?: PriceDistortion[];
  /** an intraday run: per bar, the close of the session before the bar's (the auto-rejection limits' reference, IDX);
      absent in a daily run, where it is the previous bar's close */
  ref?: Float64Array;
}
/** A price distortion of a ticker (EXEC-PRICE-DISTORTION, user 2026-11-24; the Screener's rule, pricecheck.ts, as the
    Screener's row badges read it, universe.ts distortionRemarks): `unadjusted` an action whose ex-date jump is in the
    published history, `uncertain` one from ADJUSTED_HISTORY_BOUNDARY on that cannot be measured (UD43), `anomaly` a
    session beyond the 35 % cap with no action (UD44). `bar` the ticker's first bar on or after the date. */
export interface PriceDistortion { date: string; bar: number; kind: 'unadjusted' | 'uncertain' | 'anomaly' }
/** The ticker's price distortions, by bar. Whether an action's jump is in the history: the publisher's reading of the
    close across it (basis `price`, publisher.py price_check_side, the Python twin of pricecheck.ts verdictOf); null
    there, or no block, is not measured. A rights issue priced above the market (its terms factor below 1) moves no
    price and is no distortion. An action before the boundary that cannot be measured reads as adjusted, as the bulk
    load left it (the Screener's rule). Values are never changed by it: it only flags trades and counts them (PRICE_DISTORTIONS). */
export function priceDistortions(d: TickerData): PriceDistortion[] {
  // EXEC-MULTI-TIMEFRAME: an intraday run reads the actions and the 35 % cap on the daily bars (both are per session) and
  // puts each on the run's first bar of its session
  const src = d.daily ?? d.prices, dates = src.dates, C = src.bars.C as ArrayLike<number | null>, n = dates.length, out: PriceDistortion[] = [];
  if (!n) return out;
  const base = d.prices.dates, nb = base.length;
  const barOf = (x: string) => { let lo = 0, hi = nb; while (lo < hi) { const m = (lo + hi) >> 1; if (base[m] < x) lo = m + 1; else hi = m } return lo };
  const seen = new Set<string>();
  for (const a of d.corporate_actions) {
    if (a.date > dates[n - 1] || seen.has(`${a.type}|${a.date}`)) continue;
    seen.add(`${a.type}|${a.date}`);
    const i = barOf(a.date), b = d.basis?.find(x => x.ex === a.date && x.type === a.type);
    // a rights issue above the market moves no price (pricecheck.ts measurable, the publisher's price_check_side gives
    // it no side): no distortion to flag (re-check round 2, S2-1)
    if (b && typeof b.terms === 'number' && !measurable(a.type, b.terms)) continue;
    // the publisher's side as it wrote it (price_check_side on the closes either side, the twin of the Screener's
    // pricecheck.ts): null is its "cannot be told" (an effect under the size it can tell, or a close missing), never
    // recomputed here from the block's `terms`, which is the lots' factor and not the closes' (re-check round 2, P2-2:
    // CMNP 2020-11-10 read raw here, too small to tell in the publisher and the Screener)
    const side = b?.price ?? null;
    if (side === 'raw') out.push({ date: a.date, bar: i, kind: 'unadjusted' });
    else if (side === null && a.date >= ADJUSTED_HISTORY_BOUNDARY) out.push({ date: a.date, bar: i, kind: 'uncertain' });
  }
  for (const x of capAnomalies(dates, C, d.corporate_actions.map(a => a.date))) out.push({ date: x.date, bar: barOf(x.date), kind: 'anomaly' });
  return out.sort((x, y) => x.bar - y.bar || (x.kind < y.kind ? -1 : x.kind > y.kind ? 1 : 0));
}
/** The flags.distortions of a trade (EXEC-PRICE-DISTORTION, UD41 A, D-4): `flow` when a Flow value its entry
    conditions read on the signal bar reads across an unsettled broker basis (FlowNotes.entry); a price distortion
    inside the bars the signal read (Calc.reach of the signal bar; the signal bar alone when no grammar condition ran)
    through the exit bar (the holding period's prices). An action's break counts when the reach starts before its bar
    (the values mix both sides), an anomaly when the reach holds its bar. */
export function tradeDistortions(p: Prepared, signalBar: number, exitBar: number): { date: string; kind: PriceDistortion['kind'] | 'flow' }[] {
  const start = p.calc.reach ? p.calc.reach[signalBar] : signalBar, out: { date: string; kind: PriceDistortion['kind'] | 'flow' }[] = [];
  const dates = p.data.prices.dates;
  // an intraday run: the Flow values are the daily frame's, read on the signal bar as of (frames.ts)
  const f = p.calc.meta.frames, notes = f ? f.peek(DAILY)?.flowNotes : p.calc.flowNotes, fb = f ? f.index(DAILY, true)[signalBar] : signalBar;
  if (fb >= 0 && (notes?.entry ?? new Set<number>()).has(fb)) out.push({ date: dates[signalBar], kind: 'flow' });
  for (const x of p.distortions ??= priceDistortions(p.data))
    if (x.bar <= exitBar && (x.kind === 'anomaly' ? x.bar >= start : x.bar > start)) out.push({ date: x.date, kind: x.kind });
  return out;
}
export interface Context {
  data: MarketData;
  tickers: Map<string, Prepared>;          // filled on first use
  calendars: Map<string, string[]>;        // result calendars by period and calendar tickers
}

function checkSeries(s: PriceSeries, name: string, ohlc: boolean): void {
  const { dates, bars } = s, n = dates.length;
  if (bars.C.length !== n || (ohlc && (bars.O.length !== n || bars.H.length !== n || bars.L.length !== n)))
    throw new EngineDataError('DATA_INTEGRITY', `${name}: bars and dates have different lengths.`, name);
  for (let i = 0; i < n; i++) {
    if (i && !(dates[i] > dates[i - 1])) throw new EngineDataError('DATA_INTEGRITY', `${name}: dates are not strictly increasing at ${dates[i]}.`, name);
    if (!isN(bars.C[i]) || (ohlc && !(isN(bars.O[i]) && isN(bars.H[i]) && isN(bars.L[i]))))
      throw new EngineDataError('DATA_INTEGRITY', `${name}: the bar of ${dates[i]} has no ${ohlc ? 'open, high, low and close' : 'close'}.`, name);
  }
}

export function prepare(data: MarketData): Context {
  if (!data || !data.ihsg) throw new EngineDataError('DATA_MISSING', 'The IHSG price series is missing.', 'IHSG');
  checkSeries(data.ihsg, data.ihsg.ticker || 'IHSG', false);
  return { data, tickers: new Map(), calendars: new Map() };
}

/** One ticker's Calc over the bars of the run's timeframe (the run's and the signals preview's one way to build it):
    a daily run's carries the flow data, the broker columns and IHSG's bars; an intraday run's carries its frames
    (frames.ts: the daily bars with the broker data, and the higher intraday timeframes), with, per bar, the previous
    session's close (`ref`, the auto-rejection limits' reference). */
export function tickerCalc(data: MarketData, ticker: string, d: TickerData, field: string): { calc: Calc; ref?: Float64Array } {
  const b = d.prices.bars, tf = (data.timeframe ?? DAILY) as Timeframe;
  const broker = () => d.broker ? { broker: { columns: d.broker, classification: data.classification ?? {}, basis: d.basis ?? unknownBasis(d.corporate_actions), ...(d.trade ? { trade: d.trade } : {}) } } : {};
  let calc: Calc, ref: Float64Array | undefined;
  if (tf === DAILY) {
    // conditions.ts Calc takes the ticker's flow data as its second argument (flow conditions, kind 'flow'), and the
    // ticker, its bar dates and IHSG's bars for the grammar (kind test: vs_index)
    // EXEC-ALPHA-SMI-MTF: the intraday bars a formula's timeframe parameters asked for (validate.ts timeframesOf), read
    // by those formulas only (Calc withFrames), as of each daily bar's close
    const read = d.frames && Object.keys(d.frames).length ? frameSet(DAILY, d.prices.dates, data.ihsg.dates, f => {
      const s = d.frames?.[f];
      return s ? { keys: s.dates, calc: new Calc(s.bars, undefined, { ticker, dates: s.dates }) } : null;
    }) : undefined;
    calc = new Calc(b, d.flow, { ticker, dates: d.prices.dates, index: { dates: data.ihsg.dates, bars: data.ihsg.bars }, ...broker(), ...(read ? { readFrames: read } : {}) });
  } else {
    // EXEC-MULTI-TIMEFRAME: the run's bars carry the conditions of its timeframe; a condition of the daily or a higher
    // timeframe (and every one that reads the broker data, on the daily bars) is computed on that frame and read as of
    // (conditions.ts onFrame, frames.ts)
    if (!d.daily) throw new EngineDataError('DATA_MISSING', `${ticker}: an intraday run reads the stock's daily bars too (its broker data, corporate actions and daily conditions), and they were not loaded.`, field);
    checkSeries(d.daily, `${ticker} (daily)`, true);
    const ih = data.ihsg_frames ?? {};
    const frames = frameSet(tf, d.prices.dates, data.ihsg.dates, f => {
      const s = f === DAILY ? d.daily : d.frames?.[f], ix = ih[f];
      if (!s) return null;
      if (f !== DAILY) checkSeries(s, `${ticker} (${f})`, true);
      return { keys: s.dates, calc: new Calc(s.bars, f === DAILY ? d.flow : undefined, { ticker, dates: s.dates,
        ...(ix ? { index: { dates: ix.dates, bars: ix.bars } } : {}), ...(f === DAILY ? broker() : {}) }) };
    });
    calc = new Calc(b, undefined, { ticker, dates: d.prices.dates, index: { dates: data.ihsg.dates, bars: data.ihsg.bars }, frames });
    // the auto-rejection limits are set on the previous session's close: per bar, the daily close before its session
    const dd = d.daily.dates, dc = d.daily.bars.C, keys = d.prices.dates;
    ref = new Float64Array(keys.length).fill(NaN);
    for (let i = 0, j = -1; i < keys.length; i++) { const day = dayOf(keys[i]); while (j + 1 < dd.length && dd[j + 1] < day) j++; if (j >= 0) ref[i] = dc[j] as number }
  }
  return { calc, ...(ref ? { ref } : {}) };
}

function prepared(ctx: Context, ticker: string, field: string): Prepared {
  let p = ctx.tickers.get(ticker);
  if (p) return p;
  const d = ctx.data.tickers[ticker];
  if (!d || !d.prices) throw new EngineDataError('DATA_MISSING', `No price data was loaded for ${ticker}.`, field);
  checkSeries(d.prices, ticker, true);
  const b = d.prices.bars, { calc, ref } = tickerCalc(ctx.data, ticker, d, field);
  p = { ticker, data: d, calc, O: b.O as number[], H: b.H as number[], L: b.L as number[], C: b.C as number[], scores: {}, liq: null, maps: new Map(), ...(ref ? { ref } : {}) };
  ctx.tickers.set(ticker, p);
  return p;
}

/* ---- price lines a stop or a trailing stop can sit on (the page's LEVEL_LINES) ----------------------------- */
/* The page offers the price levels (priceLevels.ts: the outputs the unit probe marks as a price, ERRORS M554) of the
   indicators drawn on the price (indRegistry zone 'overlay'): never a state (Supertrend's direction, +1/-1) or a 0/1
   flag (Inside Bar's ib). Derived from the registries and the probe, not listed by hand. */
const OVERLAY = new Set((display as unknown as { id: string; zone: string }[]).filter(r => r.zone === 'overlay').map(r => r.id));
const levelsOf = (r: { id: string; outputs: string[] }) => r.outputs.filter(o => priceLevels(r.id).includes(o));
export const LEVEL_LINES: { indicator: string; output: string }[] = REGISTRY.indicators
  .filter(r => OVERLAY.has(r.id) && r.available_for_backtest)
  .flatMap(r => levelsOf(r).map(output => ({ indicator: r.id, output })));

export interface Line { key: string; params: Params; output: string }
/** A price line as the page sends it (contract.ts LineRef): a registry overlay indicator, one of its price levels
    (priceLevels.ts), its parameters as the registry takes them. The worker's validate.ts holds the line of a stop or
    trailing mode that is not chosen to it too. */
export function lineOf(ref: unknown, field: string): Line {
  if (!ref || typeof ref !== 'object' || Array.isArray(ref)) throw new ValidationError('INVALID_EXIT', field, `${field} must name an indicator line.`);
  const { indicator: id, output, params } = ref as { indicator?: unknown; output?: unknown; params?: unknown };
  const r = indicator(id, `${field}.indicator`);
  if (!OVERLAY.has(r.id)) throw new ValidationError('INVALID_LINE', `${field}.indicator`, `${field}.indicator: ${r.id} is not drawn on the price, so it is not a price line.`);
  const allowed = levelsOf(r);
  if (typeof output !== 'string' || !allowed.includes(output)) throw new ValidationError('UNKNOWN_OUTPUT', `${field}.output`, `${field}.output must be one of ${allowed.join(', ')}.`);
  return { key: r.key, params: resolveParams(r, params, `${field}.params`), output };
}

/* ---- request checks (CONTRACT section 3) for everything the engine reads ----------------------------------- */
const fail = (code: string, field: string, message: string): never => { throw new ValidationError(code, field, message) };
const object = (v: unknown, code: string, field: string) => { if (!v || typeof v !== 'object' || Array.isArray(v)) fail(code, field, `${field} is required.`) };
const oneOf = (v: unknown, options: readonly string[], code: string, field: string) => { if (typeof v !== 'string' || !options.includes(v)) fail(code, field, `${field} must be one of ${options.join(', ')}.`) };
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const positive = (v: unknown, code: string, field: string) => { if (!finite(v) || !(v > 0)) fail(code, field, `${field} must be a number above 0.`) };
const whole = (v: unknown, min: number, max: number, code: string, field: string) => {
  if (!finite(v) || !Number.isInteger(v) || v < min || v > max) fail(code, field, `${field} must be a whole number${max < Infinity ? ` from ${min} to ${max}` : ` of at least ${min}`}.`);
};
const within = (v: unknown, lo: number, loOpen: boolean, hi: number, hiOpen: boolean, code: string, field: string) => {
  if (!finite(v) || (loOpen ? !(v > lo) : !(v >= lo)) || (hiOpen ? !(v < hi) : !(v <= hi)))
    fail(code, field, `${field} must be in ${loOpen ? '(' : '['}${lo}, ${hi}${hiOpen ? ')' : ']'}.`);
};
/** I30 ATR with RMA smoothing (CONTRACT section 6), its length checked against the registry. */
function atrParams(length: unknown, field: string): Params {
  try { return resolveParams(BY_ID.I30, { length, smoothing_type: 'RMA' }, 'atr') }
  catch (e) { if (e instanceof ValidationError) throw new ValidationError(e.code, field, e.message.replace(/^atr\.length/, field)); throw e }
}
export const MAX_POSITIONS = 12;          // the page's Max positions input (min 1, max this), catalog limits.max_positions (PF5)
export const MAX_PORTFOLIO_TICKERS = 12;  // stocks one portfolio may pick (user N 2026-10-27, PF2), catalog limits.max_portfolio_tickers
/** The limits a portfolio is checked against: the worker's limits.max_positions and limits.max_portfolio_tickers
    (BACKTEST_MAX_POSITIONS, BACKTEST_MAX_PORTFOLIO_TICKERS, which may only lower the ceilings above: config.ts), so a
    refusal names the limit the catalog reports (CWP-2); run() checks against the ceilings. */
export type RunLimits = Pick<Limits, 'max_positions' | 'max_portfolio_tickers'>;
const CEILINGS: RunLimits = { max_positions: MAX_POSITIONS, max_portfolio_tickers: MAX_PORTFOLIO_TICKERS };
export const ADJUSTED_HISTORY_BOUNDARY = '2026-09-12';

/* EXEC-BACKTEST-REVAMP P3 (user decision 4 and K3 a, 2026-11-15; ERRORS M157, M450): what the run's Flow conditions read
   from the broker data, per stock, over the sessions they read (the period, and before it as many sessions as the
   longest Flow series reads: its window or baseline; the whole history for a series that reads all of it):
   - FLOW_PRE_2021: those sessions start before 2021 (the 2016-2020 source misses some brokers on some days);
   - FLOW_BASIS_CHANGE: a Flow value inside the period reads broker lots on another basis than the prices, or across
     an action not decided yet on its bar (FlowNotes.distorted; Stage C2); EXEC-PRICE-DISTORTION (UD41 A): the value
     is used as computed and the trades it opened are flagged (before, it was left empty);
   - FLOW_SOURCE_GAP: days the publisher marks as a source gap (buy and sell totals differ) among those sessions;
   - FLOW_ROWS_DROPPED: broker rows on a day without a price bar, which no Flow value reads (as on the Terminal), per
     board;
   - FLOW_CROSSING_BOARDS (P4): a point-in-time cohort reads the Nego or Cash board;
   - FLOW_LOTS_RESTATED (Stage C2, lens 1 F6): an action whose basis is `terms` falls after the first session read, so the
     broker lots before it are on the published prices' share basis (P9 onPriceBasis), not as the Terminal's chart
     shows them.
   - FLOW_COVERAGE (ERRORS M1403): the trade flow, which a condition reads, starts after the stock's first session of the
     period, or is not published for the stock: before it the condition has no value and cannot pass.
   A stock counts when a condition of the run reads its broker data (a flow condition, or the grammar noted it). */
export const FLOW_PRE_2021 = '2021-01-01';
function flowWarnings(prep: readonly Prepared[], active: ReturnType<typeof requestConditions>, from: string, to: string): Ledger['warnings'] {
  const legacy = [...active.entry, ...active.exit].filter(c => c.cond.kind === 'flow').map(c => Number((c.cond as { params?: { length?: unknown } }).params?.length) || 1);
  const legacyDepth = legacy.length ? Math.max(...legacy) : -1;
  const pre: string[] = [], basis: string[] = [], crossing: string[] = [], lots: string[] = [], gap = new Map<string, number>(), dropped = { Regular: 0, Nego: 0, Cash: 0 }, droppedTickers = new Set<string>();
  // the datasets beside the broker files, loaded only for a run whose conditions read them, with their own first session
  const late: { ticker: string; first: string | null }[] = [];
  for (const p of prep) {
    const T = p.data.trade;
    if (!T) continue;
    const day = (p.data.daily ?? p.data.prices).dates.find(d => d >= from);
    if (day !== undefined && day <= to && !(T.dates.length && T.dates[0] <= day)) late.push({ ticker: p.ticker, first: T.dates[0] ?? null });
  }
  for (const p of prep) {
    // an intraday run: the Flow conditions are the daily frame's (their notes, sessions and broker data; EXEC-MULTI-TIMEFRAME)
    const f = p.calc.meta.frames, notes = (f ? f.peek(DAILY) : p.calc)?.flowNotes ?? null;
    if (legacyDepth < 0 && !notes) continue;
    const dates = (p.data.daily ?? p.data.prices).dates, n = dates.length;
    let i0 = 0; while (i0 < n && dates[i0] < from) i0++;
    let iEnd = n - 1; while (iEnd >= 0 && dates[iEnd] > periodEnd(to)) iEnd--;    // every bar of `to`, intraday too (timekey.ts)
    if (i0 > iEnd) continue;
    const depth = notes && notes.depth === null ? Infinity : Math.max(legacyDepth, notes?.depth ?? 0);
    const start = depth === Infinity ? 0 : Math.max(0, i0 - depth), startDate = dates[start], endDate = dates[iEnd];
    if (startDate < FLOW_PRE_2021 || (notes?.first !== undefined && notes.first < FLOW_PRE_2021 && notes.first <= endDate)) pre.push(p.ticker);
    if (notes?.crossing) crossing.push(p.ticker);
    if (notes && (p.data.basis ?? []).some(a => a.status === 'terms' && a.factor !== 1 && a.ex > startDate)) lots.push(p.ticker);
    // the bars the trade flags read (FlowNotes.entry: the entry conditions' windows, a transform's included) and the raw
    // outputs' own windows (FlowNotes.distorted), so a run with a flagged trade always warns (re-check round 2, B2-2)
    if (notes && [...notes.distorted, ...(notes.entry ?? [])].some(i => i >= i0 && i <= iEnd)) basis.push(p.ticker);
    const g = (p.data.flow?.gap_bars ?? []).filter(i => i >= start && i <= iEnd).length;
    if (g) gap.set(p.ticker, g);
    const u = p.data.flow?.unmatched_dates;
    if (u) for (const b of ['Regular', 'Nego', 'Cash'] as const) {
      const k = u[b].filter(d => d >= startDate && d <= endDate).length;
      if (k) { dropped[b] += k; droppedTickers.add(p.ticker) }
    }
  }
  const out: Ledger['warnings'] = [], list = (t: string[]) => [...t].sort(byTicker), stocks = (k: number) => k === 1 ? '1 stock' : `${k} stocks`;
  if (pre.length) out.push({ code: 'FLOW_PRE_2021', count: pre.length, tickers: list(pre),
    message: `The Flow conditions read broker data from before 2021 for ${stocks(pre.length)}: the 2016-2020 source misses some brokers on some days, so flow values in those years are less complete than later ones.` });
  if (late.length) {
    const some = [...late].sort((a, b) => byTicker(a.ticker, b.ticker)), says = some.slice(0, 3).map(x => x.first ? `${x.ticker} from ${x.first}` : `${x.ticker} has none`).join(', ');
    out.push({ code: 'FLOW_COVERAGE', count: late.length, tickers: list(late.map(x => x.ticker)),
      message: `The trade flow data does not cover the start of the period for ${stocks(late.length)} (${says}${some.length > 3 ? ' and others' : ''}): on the days before it a condition on it has no value and cannot pass, so the run is only informative from there.` });
  }
  if (basis.length) out.push({ code: 'FLOW_BASIS_CHANGE', count: basis.length, tickers: list(basis),
    message: `On some days of the period a Flow value of ${stocks(basis.length)} reads across a split, bonus share or rights issue whose broker data is not on the basis of the published prices, or whose basis is decided only once the 21 days after its ex date have passed, so its lots or broker prices mix two scales. The value is used as computed; the trades it opened are marked "Flow distorted".` });
  if (gap.size) { const days = [...gap.values()].reduce((a, b) => a + b, 0);
    out.push({ code: 'FLOW_SOURCE_GAP', count: days, tickers: list([...gap.keys()]),
      message: `On ${days === 1 ? '1 trading day' : `${days} trading days`} the Flow conditions read (counted per stock), the broker source's buy and sell totals differ: some brokers are missing from those days.` }) }
  if (crossing.length) out.push({ code: 'FLOW_CROSSING_BOARDS', count: crossing.length, tickers: list(crossing),
    message: `A point-in-time broker cohort reads the Nego or Cash board for ${stocks(crossing.length)}: trades there are negotiated crossings between two parties, so one block can make a broker the largest buyer or seller of the whole span.` });
  if (lots.length) out.push({ code: 'FLOW_LOTS_RESTATED', count: lots.length, tickers: list(lots),
    message: `For ${stocks(lots.length)} a split, bonus share or rights issue falls inside the broker data the Flow conditions read: the broker lots before it are put on the share basis of the published prices (lots times the action's factor; rupiah values unchanged), so lot values there differ from the Terminal's chart, which shows the lots as traded.` });
  const nd = dropped.Regular + dropped.Nego + dropped.Cash;
  if (nd) out.push({ code: 'FLOW_ROWS_DROPPED', count: nd, tickers: list([...droppedTickers]),
    message: `Broker rows on days without a price bar are not read by any Flow value (as on the Terminal): ${(['Regular', 'Nego', 'Cash'] as const).filter(b => dropped[b]).map(b => `${dropped[b]} day${dropped[b] === 1 ? '' : 's'} on the ${b} board`).join(', ')} (counted per stock).` });
  return out;
}
/** A portfolio's picked stocks (contract.ts portfolio.tickers, PF1-PF3): a list of 1 to `max` distinct strings, else
    `code` at `field`; the copy in ticker order (the canonical order: the same set in any order is the same request).
    Whether each is a published stock is the worker's check (validate.ts, UNKNOWN_TICKER at `field`[i]); `max` is
    the limit in force (validateRun's limits, the worker's limits.max_portfolio_tickers in validate.ts). */
export function portfolioTickers(v: unknown, max: number, code: string, field: string): string[] {
  if (!Array.isArray(v) || !v.every(t => typeof t === 'string')) fail(code, field, `${field} must be a list of tickers.`);
  const list = v as string[];
  if (!list.length) fail(code, field, `${field} must list at least 1 stock.`);
  if (list.length > max) fail(code, field, `${field} lists ${list.length} stocks; a portfolio may have at most ${max}.`);
  const sorted = [...list].sort(byTicker);
  for (let k = 1; k < sorted.length; k++) if (sorted[k] === sorted[k - 1]) fail(code, field, `${field} lists ${sorted[k]} more than once.`);
  return sorted;
}
const STOP_MODES = ['pct', 'atr', 'rr', 'line', 'none'], TP_MODES = ['pct', 'r', 'atr', 'none'], TRAIL_MODES = ['none', 'pct', 'chandelier', 'line'];

/** The exit settings resolved against the registry: I30 parameters for the ATR stop/target and the chandelier, and
    the price lines of a line stop or a line trailing stop. */
export interface ExitPlan { atr: Params | null; chandelier: Params | null; stopLine: Line | null; trailLine: Line | null }

/** Refuses a request the engine cannot run as the page means it (nothing is clamped or rounded). The conditions
    themselves are checked when they are evaluated on the first ticker (conditions.ts). */
export function validateRun(req: BacktestRequest, ihsgThrough?: string, limits: RunLimits = CEILINGS): ExitPlan {
  object(req, 'INVALID_REQUEST', 'request');
  // EXEC-MULTI-TIMEFRAME: which timeframes the data has is the worker's check (validate.ts, the catalog's timeframes)
  if (req.timeframe !== undefined && !isTimeframe(req.timeframe))
    fail('INVALID_TIMEFRAME', 'timeframe', `timeframe must be daily or a timeframe the catalog lists (catalog timeframes), or left out for daily bars (right: "timeframe": "daily"; wrong: "timeframe": ${JSON.stringify(req.timeframe)}).`);
  oneOf(req.mode, ['single', 'portfolio'], 'INVALID_MODE', 'mode');
  if (req.mode === 'single') {
    object(req.single, 'INVALID_SINGLE', 'single');
    if (typeof req.single!.ticker !== 'string' || !req.single!.ticker) fail('INVALID_SINGLE', 'single.ticker', 'single.ticker is required.');
    oneOf(req.single!.benchmark, ['buy_and_hold', 'ihsg'], 'INVALID_SINGLE', 'single.benchmark');
  } else {
    object(req.portfolio, 'INVALID_PORTFOLIO', 'portfolio');
    const p = req.portfolio!;
    portfolioTickers(p.tickers, limits.max_portfolio_tickers, 'INVALID_PORTFOLIO', 'portfolio.tickers');
    whole(p.max_positions, 1, limits.max_positions, 'INVALID_PORTFOLIO', 'portfolio.max_positions');
    oneOf(p.rank_by, RANK_BY, 'INVALID_PORTFOLIO', 'portfolio.rank_by');
    if (!finite(p.min_avg_value_20d_idr) || p.min_avg_value_20d_idr < 0) fail('INVALID_PORTFOLIO', 'portfolio.min_avg_value_20d_idr', 'portfolio.min_avg_value_20d_idr must be a number of at least 0.');
  }
  object(req.period, 'INVALID_PERIOD', 'period');
  if (!isIsoDate(req.period.from)) fail('INVALID_PERIOD', 'period.from', 'period.from must be a date YYYY-MM-DD.');
  if (!isIsoDate(req.period.to)) fail('INVALID_PERIOD', 'period.to', 'period.to must be a date YYYY-MM-DD.');
  if (req.period.from > req.period.to) fail('INVALID_PERIOD', 'period.to', 'period.to must not be before period.from.');
  if (ihsgThrough !== undefined && req.period.to > ihsgThrough) fail('PERIOD_AFTER_DATA', 'period.to', `period.to is after the latest published bar (${ihsgThrough}).`);

  object(req.sizing, 'INVALID_SIZING', 'sizing');
  if (!finite(req.sizing.capital_idr) || req.sizing.capital_idr < 1) fail('INVALID_SIZING', 'sizing.capital_idr', 'sizing.capital_idr must be a number of at least 1.');
  if (req.mode === 'single') within(req.sizing.allocation_fraction, 0, true, 1, false, 'INVALID_SIZING', 'sizing.allocation_fraction');
  object(req.costs, 'INVALID_COSTS', 'costs');
  for (const k of ['buy_fee', 'sell_fee', 'slippage'] as const) within(req.costs[k], 0, false, 0.1, true, 'INVALID_COSTS', `costs.${k}`);
  if (typeof req.costs.skip_ara_open_gap !== 'boolean') fail('INVALID_COSTS', 'costs.skip_ara_open_gap', 'costs.skip_ara_open_gap must be true or false.');
  within(req.costs.ara_gap_fraction, 0, true, 1, true, 'INVALID_COSTS', 'costs.ara_gap_fraction');

  const X = req.exit;
  object(X, 'INVALID_EXIT', 'exit');
  object(X.stop, 'INVALID_EXIT', 'exit.stop'); object(X.take_profit, 'INVALID_EXIT', 'exit.take_profit'); object(X.trailing, 'INVALID_EXIT', 'exit.trailing');
  oneOf(X.stop.mode, STOP_MODES, 'INVALID_EXIT', 'exit.stop.mode');
  oneOf(X.take_profit.mode, TP_MODES, 'INVALID_EXIT', 'exit.take_profit.mode');
  oneOf(X.trailing.mode, TRAIL_MODES, 'INVALID_EXIT', 'exit.trailing.mode');
  // an R target is measured from a stop; an R:R stop is placed from a target (CONTRACT section 3)
  if (X.take_profit.mode === 'r' && !['pct', 'atr', 'line'].includes(X.stop.mode))
    fail('INVALID_EXIT', 'exit.take_profit.mode', 'An R-multiple target needs a stop in percent, ATR or on a line.');
  if (X.stop.mode === 'rr' && !['pct', 'atr'].includes(X.take_profit.mode))
    fail('INVALID_EXIT', 'exit.stop.mode', 'A reward:risk stop needs a take-profit in percent or ATR.');
  const plan: ExitPlan = { atr: null, chandelier: null, stopLine: null, trailLine: null };
  if (X.stop.mode === 'pct') positive(X.stop.pct, 'INVALID_EXIT', 'exit.stop.pct');
  if (X.stop.mode === 'atr') positive(X.stop.atr_mult, 'INVALID_EXIT', 'exit.stop.atr_mult');
  if (X.stop.mode === 'rr') positive(X.stop.reward_risk_x, 'INVALID_EXIT', 'exit.stop.reward_risk_x');
  if (X.stop.mode === 'line') plan.stopLine = lineOf(X.stop.line, 'exit.stop.line');
  if (X.take_profit.mode === 'pct') positive(X.take_profit.pct, 'INVALID_EXIT', 'exit.take_profit.pct');
  if (X.take_profit.mode === 'r') positive(X.take_profit.r_multiple, 'INVALID_EXIT', 'exit.take_profit.r_multiple');
  if (X.take_profit.mode === 'atr') positive(X.take_profit.atr_mult, 'INVALID_EXIT', 'exit.take_profit.atr_mult');
  if (X.stop.mode === 'atr' || X.take_profit.mode === 'atr') plan.atr = atrParams(X.atr_length, 'exit.atr_length');
  if (X.trailing.mode === 'pct') positive(X.trailing.pct, 'INVALID_EXIT', 'exit.trailing.pct');
  if (X.trailing.mode === 'chandelier') {
    plan.chandelier = atrParams(X.trailing.chandelier_length, 'exit.trailing.chandelier_length');
    positive(X.trailing.chandelier_mult, 'INVALID_EXIT', 'exit.trailing.chandelier_mult');
  }
  if (X.trailing.mode === 'line') plan.trailLine = lineOf(X.trailing.line, 'exit.trailing.line');
  whole(X.max_hold_bars, 0, Infinity, 'INVALID_EXIT', 'exit.max_hold_bars');
  return plan;
}

/* ---- the run ------------------------------------------------------------------------------------------- */

/** A portfolio's stocks with market data: the request's picked stocks (PF1) in ticker order (PF3) that the loader
    loaded. The request and variant hashes carry the picked set, so the market must be that set: each picked stock in
    MarketData.tickers or in MarketData.excluded, once, and no other ticker in either (CWP-1). Anything else is the
    caller's error, never the request's: a plain Error (the worker's INTERNAL_ERROR, logged). */
function pickedLoaded(data: MarketData, req: BacktestRequest): string[] {
  const picked = [...req.portfolio!.tickers].sort(byTicker), want = new Set(picked);
  const loaded = Object.keys(data.tickers), out = (data.excluded ?? []).map(x => x.ticker);
  for (const t of [...loaded, ...out]) if (!want.has(t)) throw new Error(`engine: the market data holds ${t}, which is not a picked stock.`);
  for (const t of picked) {
    const l = loaded.includes(t), n = out.filter(x => x === t).length;
    if (+l + n !== 1)
      throw new Error(`engine: the picked stock ${t} is ${l && n ? 'loaded and left out' : n ? 'left out more than once' : 'neither loaded nor left out'}.`);
  }
  return picked.filter(t => loaded.includes(t));
}

interface Run {
  p: Prepared; m: BarMap; sig: TickerSignals | null;
  events: number[];                        // ticker bars of the entry events inside the period
  atr: Num[] | null; chandelier: Num[] | null; stopLine: Num[] | null; trailLine: Num[] | null;
  score: Num[] | null; liq: Num[] | null;
}
interface Order { r: Run; j: number; ev: number }          // entry event ev on bar j, buy at the open of bar j + 1
interface Position {
  r: Run; j: number; ev: number;
  eb: number; ek: number;                  // entry bar (ticker) and entry day (calendar)
  fill: number; shares: number; cost: number;
  peak: number; stop: number; target: number; trail: number; risk: number | null;
  pending: boolean; mae: number; mfe: number; stale: boolean; both: boolean; ids: string[];
}
const PHASE: Record<ExitPhase, number> = { open: 0, intraday: 1, close: 2 };

export function run(ctx: Context, req: BacktestRequest, hooks: Hooks = {}): Ledger {
  const ihsg = ctx.data.ihsg;
  const plan = validateRun(req, ihsg.dates.length ? dayOf(ihsg.dates[ihsg.dates.length - 1]) : undefined);
  const tf = req.timeframe ?? DAILY, intraday = isIntradayTf(tf);
  if (tf !== (ctx.data.timeframe ?? DAILY)) throw new Error(`engine: the request reads ${tf} bars, the market data holds ${ctx.data.timeframe ?? DAILY} bars.`);
  if (intraday && !(typeof ctx.data.bars_per_year === 'number' && ctx.data.bars_per_year > 0)) throw new Error('engine: an intraday run needs the bars a year of its timeframe (MarketData.bars_per_year).');
  const active = requestConditions(req);
  const single = req.mode === 'single';
  const tickers = single ? [req.single!.ticker] : pickedLoaded(ctx.data, req);
  const tickerField = single ? 'single.ticker' : 'portfolio.tickers';
  const prep = tickers.map(t => prepared(ctx, t, tickerField));
  const warnings: Ledger['warnings'] = [];
  const to = req.period.to;
  let from = req.period.from;
  // single mode: the ticker has no bar, and a buy-and-hold benchmark no value, before its first published bar, so a
  // period that starts earlier starts there (PERIOD_CLIPPED, lead decision 2026-10-26); a portfolio keeps its period
  // (the session of its first bar: an intraday key of the day `from` is not after `from`, timekey.ts)
  const listed = single ? dayOf(prep[0].data.prices.dates[0]) : undefined;
  if (listed !== undefined && listed > from && listed <= to) {
    warnings.push({ code: 'PERIOD_CLIPPED', message: `${prep[0].ticker} has no published bar before ${listed}: the backtest starts on ${listed} instead of the requested ${from}.` });
    from = listed;
  }

  let done = 0, total = prep.length;                                           // tickers, then calendar days
  const tick = (force = false) => {
    if (hooks.shouldStop && hooks.shouldStop()) throw new Cancelled();
    if (hooks.progress && (force || done % 256 === 0)) hooks.progress(done, total);
  };

  /* ---- signals per ticker, on its own bars (full history; events inside the period) ---- */
  const X = req.exit, rankBy = single ? null : req.portfolio!.rank_by;
  const excluded: Exclusion[] = single ? [] : [...(ctx.data.excluded ?? [])];
  const signalled: Omit<Run, 'm'>[] = [];
  for (const p of prep) {
    tick();
    const signals = (): Omit<Run, 'm'> => {
      // a ticker without a bar inside the period cannot trade and has no event there; whether its conditions have any
      // value is decided on its bars up to period.to: bars after the period never leave it out, and in a portfolio a
      // condition without one is false unless the entry cannot switch on without it (signals.ts periodSignals)
      const { sig, events } = periodSignals(p.calc, p.data.prices.dates, req, active, from, to, !single);
      const r: Omit<Run, 'm'> = { p, sig, events, atr: null, chandelier: null, stopLine: null, trailLine: null, score: null, liq: null };
      if (sig && events.length) {
        const c = p.calc;
        if (plan.atr) r.atr = c.out(BY_ID.I30.key, plan.atr).atr;
        if (plan.chandelier) r.chandelier = c.out(BY_ID.I30.key, plan.chandelier).atr;
        if (plan.stopLine) r.stopLine = c.out(plan.stopLine.key, plan.stopLine.params)[plan.stopLine.output];
        if (plan.trailLine) r.trailLine = c.out(plan.trailLine.key, plan.trailLine.params)[plan.trailLine.output];
        const f = c.meta.frames;
        if (rankBy && !f) {
          r.score = p.scores[rankBy] ||= rankScores(c, rankBy, p.data.flow);
          r.liq = p.liq ||= liquidity(c);
        } else if (rankBy && f) {
          // EXEC-MULTI-TIMEFRAME: the foreign net flow (5 sessions) and the 20-session average value are the daily frame's,
          // read on the signal bar as of; ADX, RSI and the volume ratio are the run's bars'
          const dc = f.calc(DAILY) as Calc;
          r.score = p.scores[rankBy] ||= rankBy === 'fnet' ? projectValues(rankScores(dc, 'fnet', p.data.flow), f.index(DAILY, true)) : rankScores(c, rankBy);
          r.liq = p.liq ||= projectValues(liquidity(dc), f.index(DAILY, false));
        }
      }
      return r;
    };
    // portfolio: a ticker whose own data cannot serve the strategy is left out of this run, never the run itself
    const r = single ? signals() : unlessLeftOut(p.ticker, excluded, signals);
    if (r) signalled.push(r);
    done++;
  }
  const left = single ? null : leftOut(excluded, signalled.length, 'portfolio.tickers', 'run');   // UNIVERSE_EMPTY when none is left
  if (left) warnings.push(left);
  warnings.push(...flowWarnings(prep, active, from, to));

  /* ---- the result calendar and the primary benchmark ---- */
  // IHSG and every ticker whose bars the run read, run or left out (PF8, 2026-10-27): which tickers run is decided on
  // their bars up to period.to (signals.ts periodSignals), so a calendar of the run tickers only would let that decision
  // move another ticker's next calendar day (no_next_bar), a path from later bars into earlier trades
  const calKey = `${from}|${to}|${prep.map(p => p.ticker).join(',')}`;
  let dates = ctx.calendars.get(calKey);
  if (!dates) { dates = resultCalendar(from, to, [ihsg.dates, ...prep.map(p => p.data.prices.dates)]); ctx.calendars.set(calKey, dates) }
  const nCal = dates.length, lastDay = nCal - 1;
  if (!nCal) fail('PERIOD_EMPTY', 'period.from', 'The period contains no trading day.');
  total = prep.length + nCal;
  // result.ts scales the benchmark by its close on the first day: it must have one (the shared as-of rule)
  const bench = single && req.single!.benchmark === 'buy_and_hold' ? prep[0].data.prices : ihsg;
  const bm = barMap(bench.dates, dates);
  if (bm.asof[0] < 0) fail('PERIOD_BEFORE_DATA', 'period.from', `The benchmark ${bench.ticker} has no published close on or before ${dates[0]}${bench.dates.length
    ? ` (its first bar is ${bench.dates[0]}); start the period on or after ${bench.dates[0]}` : ' (it has no published bar)'}.`);

  /* ---- the events on the calendar: tracks, orders for the next calendar day, skipped signals ---- */
  const conditions: Ledger['events']['conditions'] = [], entries: Record<string, SignalTrack> = {}, exits: Record<string, SignalTrack> = {};
  const skipped: SkippedSignal[] = [], perTicker: Ledger['per_ticker_signals'] = [];
  const orders: Order[][] = Array.from({ length: nCal }, () => []);
  // DATA_GAP: the distinct (ticker, calendar day) pairs without a bar of a held or signalled ticker; a day can be both
  // (an event before it while the ticker is held), and it counts once
  const gaps = new Set<string>(), gapTickers = new Set<string>();
  const gap = (t: string, k: number) => { gaps.add(`${t}|${k}`); gapTickers.add(t) };
  const skip = (r: Run, j: number, ev: number, reason: SkippedSignal['reason']) =>
    skipped.push({ ticker: r.p.ticker, signal_date: dates![r.m.bar[j]], signal_event: ev, reason });
  for (const s of signalled) {
    let m = s.p.maps.get(calKey);
    if (!m) { m = barMap(s.p.data.prices.dates, dates); s.p.maps.set(calKey, m) }
    const r: Run = { ...s, m }, t = s.p.ticker, sig = s.sig;
    for (const [list, key] of [[active.entry, 'entryConditions'], [active.exit, 'exitConditions']] as const)
      list.forEach((a, k) => conditions.push({ condition_id: a.id, ticker: t, track: sig ? track(sig[key][k].s, m!) : emptyTrack() }));
    entries[t] = sig ? { on: r.events.map(j => m!.bar[j]), runs: track(sig.entry, m).runs } : emptyTrack();
    exits[t] = sig ? track(sig.exit, m) : emptyTrack();
    perTicker.push({ ticker: t, ...signalSummary(entries[t], dates) });
    // every event inside the period becomes an order for the next calendar day, or a skipped signal. EXEC-MULTI-TIMEFRAME
    // (the plan's default, kept by the user's answers of 2026-12-07): in an intraday run a stock without a bar at the
    // next time of the calendar (no trade in that span) buys at the open of its own next bar of the same session; none
    // left in the session is no_next_bar, as a daily run's missing day (a fill is never carried to another session)
    const own = s.p.data.prices.dates;
    r.events.forEach((j, ev) => {
      const kj = m!.bar[j];
      if (kj === lastDay) skip(r, j, ev, 'period_end');                        // the next day is after the period
      else if (m!.cal[kj + 1] === j + 1) orders[kj + 1].push({ r, j, ev });
      else if (intraday && j + 1 <= m!.last && dayOf(own[j + 1]) === dayOf(own[j])) orders[m!.bar[j + 1]].push({ r, j, ev });
      else { skip(r, j, ev, 'no_next_bar'); gap(t, kj + 1) }                   // no stale fills
    });
  }

  /* ---- the event clock ---- */
  const fb = req.costs.buy_fee, fs = req.costs.sell_fee, slip = req.costs.slippage;
  const maxPos = single ? 1 : req.portfolio!.max_positions, minValue = single ? 0 : req.portfolio!.min_avg_value_20d_idr;
  let cash = req.sizing.capital_idr;
  let held: Position[] = [];                                                    // ticker order
  const trades: LedgerTrade[] = [];
  const equity: number[] = new Array(nCal), exposure: number[] = new Array(nCal);

  const levels = (r: Run, fill: number, s: number) => {                         // page exitLevels, signal bar s
    let stop = -1, risk: number | null = null, target = Infinity;
    const a = r.atr ? r.atr[s] : null;
    if (X.stop.mode === 'pct') stop = fill * (1 - X.stop.pct);
    else if (X.stop.mode === 'atr') { if (isN(a)) stop = fill - X.stop.atr_mult * a }
    else if (X.stop.mode === 'line') { const l = r.stopLine![s]; if (isN(l) && l < fill) stop = l }
    if (X.take_profit.mode === 'pct') target = fill * (1 + X.take_profit.pct);
    else if (X.take_profit.mode === 'atr') { if (isN(a)) target = fill + X.take_profit.atr_mult * a }
    if (X.stop.mode === 'rr' && target < Infinity) stop = fill - (target - fill) / X.stop.reward_risk_x;   // reward : risk = 1 : x
    if (stop > 0) risk = fill - stop;
    if (X.take_profit.mode === 'r' && risk) target = fill + X.take_profit.r_multiple * risk;
    return { stop, target, risk };
  };
  const trailLevel = (q: Position, i: number) => {                             // page trailLevel: bars up to i - 1 only, ratchets up
    const { H, C } = q.r.p;
    let t = -1;
    if (X.trailing.mode === 'pct') t = q.peak * (1 - X.trailing.pct);
    else if (X.trailing.mode === 'chandelier') {
      const a = q.r.chandelier![i - 1];
      let hh = -1;
      for (let j = Math.max(q.eb, i - X.trailing.chandelier_length); j < i; j++) hh = Math.max(hh, H[j]);
      if (isN(a)) t = hh - X.trailing.chandelier_mult * a;
    } else if (X.trailing.mode === 'line') { const l = q.r.trailLine![i - 1]; if (isN(l)) t = l }
    if (!(t < C[i - 1])) t = -1;                                                // above the last close: not a stop yet
    return Math.max(q.trail, t);
  };
  const sell = (q: Position, px: number, reason: ExitReason, phase: ExitPhase, k: number, i: number) => {
    const fill = px * (1 - slip), proceeds = fill * q.shares * (1 - fs), pnl = proceeds - q.cost;
    cash += proceeds;
    const t = q.r.p.ticker, entryDate = dates![q.ek], exitDate = dates![k];
    trades.push({
      ticker: t, signal_bar: q.r.m.bar[q.j], signal_event: q.ev,
      entry_bar: q.ek, entry_price: q.fill, exit_bar: k, exit_price: fill, exit_reason: reason, exit_phase: phase,
      shares: q.shares, bars_held: i - q.eb + 1,
      cost_idr: q.cost, proceeds_idr: proceeds, pnl_idr: pnl, return: pnl / q.cost, mae: q.mae, mfe: q.mfe,
      initial_stop: q.stop > 0 ? q.stop : null, initial_target: q.target < Infinity ? q.target : null,
      initial_risk_pct: q.risk ? q.risk / q.fill : null, entry_condition_ids: q.ids,
      flags: {
        corporate_actions: q.r.p.data.corporate_actions.filter(c => c.date > entryDate && c.date <= exitDate).map(c => ({ date: c.date, type: c.type })),
        // the stock's own bars (q.j, i): tradeDistortions reads Calc.reach, FlowNotes.entry and the stock's dates by
        // them; m.bar[q.j] is the run calendar's (re-check round 2, B2-1)
        distortions: tradeDistortions(q.r.p, q.j, i),
        stop_and_target_same_bar: q.both, stale_mark: q.stale,
      },
    });
    held = held.filter(x => x !== q);
  };
  const mark = (q: Position, k: number) => { const i = q.r.m.cal[k]; return i >= 0 ? q.r.p.C[i] : q.r.p.C[q.r.m.asof[k]] };

  for (let k = 0; k < nCal; k++) {
    tick();
    // before the open: trailing levels from data up to the previous close
    for (const q of held) { const i = q.r.m.cal[k]; if (i > q.eb) q.trail = trailLevel(q, i) }
    // 1. open: gaps through the stop or the target, then pending exit signals (ticker order)
    for (const q of [...held]) {
      const i = q.r.m.cal[k];
      if (i < 0) continue;
      const o = q.r.p.O[i], lvl = Math.max(q.stop, q.trail);
      let reason: ExitReason | null = null;
      if (lvl > 0 && o <= lvl) reason = lvl === q.stop ? 'stop_loss' : 'trailing_stop';
      else if (o >= q.target) reason = 'take_profit';
      else if (q.pending) reason = 'exit_signal';
      if (reason) {
        // sold before the day's range: the open is the only price the position saw today (D-E5 MAE)
        q.mae = Math.min(q.mae, o / q.fill - 1); q.mfe = Math.max(q.mfe, o / q.fill - 1);
        sell(q, o, reason, 'open', k, i);
      }
    }
    //    entries: events of the previous bar; the open's proceeds are already cash (same auction)
    const cands: Order[] = [];
    for (const od of orders[k]) {
      const { r, j, ev } = od;
      if (held.some(q => q.r === r)) skip(r, j, ev, 'already_held');
      else if (k === lastDay) skip(r, j, ev, 'period_end');                    // it would close at the same close
      else if (!single && minValue > 0 && !(isN(r.liq![j]) && (r.liq![j] as number) >= minValue)) skip(r, j, ev, 'below_min_value');
      else cands.push(od);
    }
    if (!single) cands.sort((a, b) => {                                         // highest score first, no score last, then ticker
      const x = a.r.score![a.j], y = b.r.score![b.j];
      if (isN(x) && isN(y) && x !== y) return y - x;
      if (isN(x) !== isN(y)) return isN(x) ? -1 : 1;
      return byTicker(a.r.p.ticker, b.r.p.ticker);
    });
    const slots = maxPos - held.length;
    let filled = 0;
    for (const { r, j, ev } of cands) {
      if (filled >= slots) { skip(r, j, ev, 'no_slot'); continue }
      const i = j + 1, o = r.p.O[i];
      // the limit's reference: the previous session's close (an intraday run's bar j + 1 is mostly inside a session)
      if (req.costs.skip_ara_open_gap && o >= (r.p.ref ? r.p.ref[i] : r.p.C[j]) * (1 + req.costs.ara_gap_fraction)) { skip(r, j, ev, 'ara_open_gap'); continue }
      let mv = 0;
      for (const q of held) { const qi = q.r.m.cal[k]; mv += q.shares * (qi >= 0 ? q.r.p.O[qi] : q.r.p.C[q.r.m.asof[k]]) }
      const equityNow = cash + mv;
      const budget = single ? Math.min(cash, equityNow * req.sizing.allocation_fraction) : Math.min(cash, equityNow / maxPos);
      const fill = o * (1 + slip);
      let shares = Math.floor(budget / (fill * (1 + fb)) / 100) * 100;
      // the formula's meaning in exact arithmetic: the cost never exceeds the budget (no leverage); the rounded division
      // can give one lot whose cost, as computed below, is an ulp above it
      while (shares >= 100 && fill * shares * (1 + fb) > budget) shares -= 100;
      if (shares < 100) { skip(r, j, ev, 'insufficient_cash'); continue }
      const cost = fill * shares * (1 + fb);
      cash -= cost;
      const lv = levels(r, fill, j);
      const q: Position = {
        r, j, ev, eb: i, ek: k, fill, shares, cost, peak: fill, stop: lv.stop, target: lv.target, trail: -1, risk: lv.risk,
        pending: false, mae: 0, mfe: 0, stale: false, both: false, ids: conditionsWithin(r.sig!, j),
      };
      held = [...held, q].sort((a, b) => byTicker(a.r.p.ticker, b.r.p.ticker));
      filled++;
    }
    // 2. intraday: stops and targets on the day's range, the positions bought this open included (D-E3)
    for (const q of [...held]) {
      const i = q.r.m.cal[k];
      if (i < 0) continue;
      const { O, H, L } = q.r.p, lvl = Math.max(q.stop, q.trail);
      q.mae = Math.min(q.mae, L[i] / q.fill - 1); q.mfe = Math.max(q.mfe, H[i] / q.fill - 1);
      if (lvl > 0 && L[i] <= lvl) {
        q.both = H[i] >= q.target;                                              // both in one candle: the stop (D-E4)
        sell(q, Math.min(O[i], lvl), lvl === q.stop ? 'stop_loss' : 'trailing_stop', 'intraday', k, i);
      } else if (H[i] >= q.target) sell(q, Math.max(O[i], q.target), 'take_profit', 'intraday', k, i);
    }
    // 3. close: time exit, new exit signals (sold at the next bar's open), the end of the test
    for (const q of [...held]) {
      const i = q.r.m.cal[k];
      if (i >= 0) {
        if (X.max_hold_bars > 0 && i - q.eb + 1 >= X.max_hold_bars) { sell(q, q.r.p.C[i], 'time_exit', 'close', k, i); continue }
        if (q.r.sig!.exit[i] && i > q.eb) q.pending = true;
      }
      if (k === lastDay) {
        if (i < 0) { q.stale = true; gap(q.r.p.ticker, k) }                  // sold at its last close from an earlier day
        sell(q, mark(q, k), 'end_of_test', 'close', k, i >= 0 ? i : q.r.m.asof[k]);
      } else if (i >= 0) q.peak = Math.max(q.peak, q.r.p.C[i]);
    }
    // 4. marks: a ticker without a bar today is marked at its last close
    let mv = 0;
    for (const q of held) {
      if (q.r.m.cal[k] < 0) { q.stale = true; gap(q.r.p.ticker, k) }
      mv += q.shares * mark(q, k);
    }
    equity[k] = cash + mv; exposure[k] = mv / equity[k];
    done++;
  }
  tick(true);

  trades.sort((a, b) => a.exit_bar - b.exit_bar || PHASE[a.exit_phase] - PHASE[b.exit_phase] || byTicker(a.ticker, b.ticker));
  skipped.sort((a, b) => byTicker(a.signal_date, b.signal_date) || byTicker(a.ticker, b.ticker));

  /* ---- benchmark and warnings ---- */
  const benchmark_close = Array.from(bm.asof, j => bench.bars.C[j] as number);   // asof[0] >= 0 (checked above), and it only rises
  if (gaps.size) {
    const count = gaps.size;
    warnings.push({ code: 'DATA_GAP', count, tickers: [...gapTickers].sort(byTicker),
      message: intraday
        ? `A held or signalled stock had no ${tf} bar at ${count === 1 ? '1 time of the run\'s calendar' : `${count} times of the run's calendar`} (counted per stock; a stock that does not trade in a span has no bar there): a position held through such a time was valued at its last close, and an entry signal on the bar before it was skipped instead of filled at a stale price.`
        : `A held or signalled stock had no bar on ${count === 1 ? '1 trading day' : `${count} trading days`} (counted per stock): a position held through such a day was valued at its last close, and an entry signal on the day before it was skipped instead of filled at a stale price.` });
  }
  // EXEC-BACKTEST-REVAMP P7 (user K4 a, 2026-11-15; ERRORS M449): a stock with a split, bonus share or rights issue after
  // the period's start whose published prices carry it has its prices inside the period restated with a factor the
  // market learned only on that day (look back); listed per stock, whatever the period's end. Stage C2 (lens 1 F10):
  // whether the prices carry an action is the publisher's reading of the close across it (basis `price`, P9: adjusted
  // or raw, the date being the ex date); where it has none (no basis block, or an action too small to tell) the
  // published history is adjusted up to the boundary
  const carried = (d: TickerData, a: CorporateAction) => {
    const b = d.basis?.find(x => x.ex === a.date && x.type === a.type);
    return b?.price === 'adjusted' || (b?.price !== 'raw' && a.date <= ADJUSTED_HISTORY_BOUNDARY);
  };
  const restated = signalled.filter(r => r.p.data.corporate_actions.some(a => a.date > from && carried(r.p.data, a))).map(r => r.p.ticker).sort(byTicker);
  if (restated.length)
    warnings.push({ code: 'PRICES_RESTATED', count: restated.length, tickers: restated,
      message: `${restated.length === 1 ? '1 stock' : `${restated.length} stocks`} had a split, bonus share or rights issue after the start of the period: the published prices before it are restated with a factor that was known only on that day, so absolute levels on those days (a price, an ATR or a volume threshold) differ from what was traded; ratios and percentages are not affected.` });
  // EXEC-PRICE-DISTORTION (user 2026-11-24, UD41 A, D-4; ERRORS M559-M562): the per-stock detection replaces the warning
  // that the period crosses ADJUSTED_HISTORY_BOUNDARY (the six stocks pulled again on 2026-10-31 read adjusted; the rule
  // finds the ones that do not, on any date): the trades whose signal window or holding period reads a price distortion
  const distorted = trades.filter(t => (t.flags.distortions ?? []).some(x => x.kind !== 'flow'));
  if (distorted.length) {
    const tickers = [...new Set(distorted.map(t => t.ticker))].sort(byTicker);
    warnings.push({ code: 'PRICE_DISTORTIONS', count: distorted.length, tickers,
      message: `${distorted.length === 1 ? '1 trade' : `${distorted.length} trades`} of ${tickers.length === 1 ? '1 stock' : `${tickers.length} stocks`} read a distorted price in their signal window or while held: a split, bonus share or rights issue whose jump is still in the published history, one too small to measure, or a one-day move beyond 35 % with no corporate action recorded. The prices are used as published; those trades are marked.` });
  }
  warnings.push({ code: 'ARB_NOT_MODELLED', message: 'Auto-rejection limits are not modelled: a stop fills at the lower of the open and the stop level, with no lower-limit lock; entries are only skipped when the open gaps up by the ARA gap fraction or more (when that option is on).' });
  warnings.push({ code: 'TICK_NOT_MODELLED', message: 'Fills are not rounded to the IDX tick size.' });
  if (!single) warnings.push({ code: 'SURVIVORSHIP', message: 'The stocks are picked from today\'s list of published tickers: stocks delisted before today cannot be picked, which can flatter past results.' });
  // EXEC-BACKTEST-REVAMP (ERRORS M457): a single stock is chosen from today's list too
  else warnings.push({ code: 'SURVIVORSHIP', message: 'The stock is chosen from today\'s list of published tickers: a strategy tried on stocks that are still listed today looks better than it would have on the stocks of its time, some of which were delisted since.' });

  return {
    dates: dates.slice(), equity, exposure, benchmark_close,
    benchmark: { kind: single ? req.single!.benchmark : 'ihsg', ticker: bench === ihsg ? ihsg.ticker : prep[0].ticker },
    trades, events: { conditions, entries, exits, skipped }, per_ticker_signals: perTicker, warnings,
    ...(intraday ? { bars_per_year: ctx.data.bars_per_year } : {}),
  };
}

/* ---- the sensitivity grid's setting columns (EXEC-SENSITIVITY-FLAGS; re-check of ERRORS M558 B-2, 2026-11-25) ----- */
/** Whether a column of the yes/no grid changes the run (robustness.ts GridMoves), measured on this run's own data:
    on each stock the run reads (single: its ticker; portfolio: the picked stocks that were loaded) the column's
    condition and the run's own are computed as the run computes them (conditions.ts conditionSeries up to the stock's
    last bar inside the period, `last`) and compared on the bars the entry reads from them: from the condition's window
    before the period's first bar (the entry on bar j reads the condition's bars j-W+1..j, W = entry.window_bars, 1 for a
    grammar condition, and switchOns reads the entry on the bar before the first) to the last bar inside the period.
    The column moves when one of those bars differs on one stock, or when one of the two is refused (a ValidationError)
    and the other is not or by another code. So a column that moves nothing gives the run's trades: same signals on
    every bar the entry reads, nothing else of the request changed (the stop rows vary the exit, the same in every
    column). A stock without a bar inside the period trades nothing either way. Each answer and each stock's own
    signal are kept per function (the plan is made twice, for the run's cells and in buildResult); the series stay in
    each stock's Calc memo, so the cells of the chosen setting reuse them. The field is 'sensitivity', not an entry's:
    the grammar notes no lookback or Flow flag for a trade from it (grammar.ts noteReach, noteEntryFlow). Call it after
    run(ctx, req): the stocks are prepared by then. Cost: a setting is kept at its first column that moves; one that is
    not reads its four other columns on every stock (FL27's net trigger: its four volume settings, 16 more FL27 series
    per stock before its N, about 56 ms each on 2,500 sessions of 120 brokers). `shouldStop` is read before each stock
    (Cancelled). */
export function columnMoves(ctx: Context, req: BacktestRequest, shouldStop?: () => boolean): (run: Condition, column: Condition) => boolean {
  const single = req.mode === 'single';
  let spans: { calc: Calc; first: number; last: number }[] | null = null;
  const stocks = () => spans ??= (single ? [req.single!.ticker] : pickedLoaded(ctx.data, req)).map(t => {
    const p = prepared(ctx, t, single ? 'single.ticker' : 'portfolio.tickers'), d = p.data.prices.dates;
    return { calc: p.calc, first: lowerBound(d, req.period.from), last: upperBound(d, periodEnd(req.period.to)) - 1 };
  }).filter(s => s.first <= s.last);
  const signal = (calc: Calc, c: Condition, last: number): Signal | string => {
    if (shouldStop?.()) throw new Cancelled();
    try { return conditionSeries(calc, c, 'sensitivity', last) }
    catch (e) { if (e instanceof ValidationError) return e.code; throw e }
  };
  const own = new Map<string, (Signal | string)[]>(), answers = new Map<string, boolean>();
  return (base, column) => {
    const key = JSON.stringify([base, column]);
    let a = answers.get(key);
    if (a !== undefined) return a;
    const bk = JSON.stringify(base), S = stocks();
    let ref = own.get(bk);
    if (!ref) { ref = S.map(s => signal(s.calc, base, s.last)); own.set(bk, ref) }
    const W = (base as { kind?: string }).kind === 'test' ? 1 : req.entry.window_bars;
    a = S.some((s, k) => {
      const x = ref![k], y = signal(s.calc, column, s.last);
      if (typeof x === 'string' || typeof y === 'string') return x !== y;
      for (let i = Math.max(0, s.first - W); i <= s.last; i++) if (x[i] !== y[i]) return true;
      return false;
    });
    answers.set(key, a);
    return a;
  };
}
