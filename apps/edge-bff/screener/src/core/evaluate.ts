/* VALUE, STATE and EVENT at the evaluation bar, per ticker and per condition (EXEC-SCREENER; report TARGET
   ARCHITECTURE 6.9 "Tests", "NA reason codes", "Remarks"; as-of policy 6.5). The rules, exactly:
   - evaluation bar: each ticker is evaluated at its own last bar on or before E = price_through (evaluationBar); a
     stale ticker (last bar before E) is evaluated there too and carries the row remark STALE, never NA (P4);
   - VALUE: the metric at the evaluation bar; gt and lt strict; between inclusive (value <= x <= value2), one condition;
   - STATE: compare(lhs, op, rhs)[at] with the backtest core's rules: bar 0 never true, a missing side is false
     (compareAt reuses core compare itself); a pattern state is the pattern's 0/1 signal at `at`;
   - EVENT: a cross through core compare (both sides finite on the bar and the bar before) or a pattern signal, on the
     ticker's OWN bars, within the last `within` bars ending at `at`: j = the largest i in [at-within+1, at] where the
     signal is 1; event_date = dates[j], bars_ago = at - j (own bars), market_sessions_ago on the IHSG calendar
     (informational: the 2026-09-17/18 sessions are missing for every stock, ERRORS M238), last_event_date = the last
     event within within_max bars. within is per condition, never one shared window; an event is never reduced to a
     state, and core combineEntry is deliberately not used (its window turns states into "true on any of the last W
     bars", conditions.ts:269-292);
   - NA: a cell is NA only with a reason (I5): INSUFFICIENT_HISTORY when the series has no value on any bar up to
     `at`, NULL_AT_EVALUATION when it has values earlier but none at `at`, or when the ticker lacks a bar field the
     series needs (IHSG volume; naReason); the flow, applicability and integrity reasons come from their own modules.
     NA never fails the whole screen;
   - remarks: a cell on a PRICE_BREAK row whose lookback contains an ex-date keeps its value and its pass or fail and
     carries PRICE_BREAK_IN_LOOKBACK (P4.1 A; user 2026-10-28; where the TEST PLAN still says NA, P4.1 A wins); a
     recursive output's lookback ends at its effective window (EXEC-PRICE-DISTORTION UD55, seriesLookbackStart), so an
     ex-date older than it no longer marks the cell;
     EXEC-PRICE-DISTORTION D-5: a flow cell whose output reads the broker lots carries FLOW_BASIS_IN_LOOKBACK across an
     action whose lots are not on one basis (condition.ts decides which sessions a cell reads; crossedDates and
     cellRemarkOf here), and every marked cell names the dates crossed (remark_dates).
   Evaluating on a tail (metrics.ts Tail, within_max + 1 bars) equals evaluating on the full series at every tail bar:
   compare reads only bars i and i-1 (report 6.7 verification). A side read at the output's price_compare_lag 1
   (Donchian's prior band, report 6.8) is therefore its own series, transform lag(output, 1) resolved through
   metrics.ts (computed on the full series, then tailed), never a view shifted over the unlagged tail: a shifted read
   of a cross at the window's first bar (at - within_max + 1) would need bar at - within_max - 1, one bar before the
   tail, and would silently miss that event.
   Pure module (no DOM, no Node API). */
import { channel, compare } from '../../../backtest/src/core/conditions.ts';
import { dayOf } from '../../../backtest/src/core/timekey.ts';
import type { ChannelOp, Op } from '../../../backtest/src/core/conditions.ts';
import type { Bars, Num } from '../../../terminal/src/calc/indicators.ts';
import type { Cell, CellRemark, HistoryClass, NaReason, ValueTest } from './contract.ts';
import { effectiveStartAt, effectiveStarts, movingBars } from './effective.ts';
import type { ResolvedSeries, Tail } from './metrics.ts';
import { valuePasses } from './universe.ts';

/* ---- views of a series by bar index ------------------------------------------------------------------------------ */

/** A metric's values on one ticker's bars, read by the ticker's bar index: a full series or a tail. get(i) is NaN for a
    missing value and for a bar the view does not hold (i < from or i >= n). firstValid / lastValid: the first and last
    bar of the full series with a value (-1 when none). inputMissing: the ticker lacks a bar field the series needs
    (metrics.ts missingInput over ResolvedSeries.inputs: volume on IHSG for an I27 VWMA basis), so a missing value is
    NULL_AT_EVALUATION, never INSUFFICIENT_HISTORY (naReason; TEST PLAN 10b.3). */
export interface BarView { readonly n: number; readonly from: number; readonly firstValid: number; readonly lastValid: number; readonly inputMissing: boolean; get(i: number): number }
export function viewOfTail(t: Tail, inputMissing = false): BarView {
  return { n: t.n, from: t.from, firstValid: t.firstValid, lastValid: t.lastValid, inputMissing, get: i => (i >= t.from && i < t.n ? t.values[i - t.from] : NaN) };
}
export function viewOfSeries(s: ArrayLike<Num | undefined>, inputMissing = false): BarView {
  let firstValid = -1, lastValid = -1;
  for (let i = 0; i < s.length; i++) if (typeof s[i] === 'number' && Number.isFinite(s[i])) { if (firstValid < 0) firstValid = i; lastValid = i }
  return { n: s.length, from: 0, firstValid, lastValid, inputMissing, get: i => { const v = s[i]; return typeof v === 'number' && Number.isFinite(v) ? v : NaN } };
}
/** One side of a comparison: a series view, or a constant (contract.ts ValueSide). */
export type Operand = BarView | number;
export const valueAt = (x: Operand, i: number): number => typeof x === 'number' ? x : x.get(i);

/** compare(lhs, op, rhs)[i] of the backtest core at one bar, computed by core compare itself over the two bars i-1 and
    i, so the rule cannot drift from the Backtest's: bar 0 never true; NaN on either side false; a cross needs both
    sides finite on bar i-1 as well. */
export function compareAt(lhs: Operand, op: Op, rhs: Operand, i: number): boolean {
  if (!(i >= 1)) return false;
  const a = [valueAt(lhs, i - 1), valueAt(lhs, i)];
  const b = typeof rhs === 'number' ? null : [rhs.get(i - 1), rhs.get(i)];
  return compare(a, op, b, typeof rhs === 'number' ? rhs : 0, 2)[1] === 1;
}
/** The cross of EventCross as a signal by bar (compareAt with crosses_above / crosses_below / crosses). */
export const crossSignal = (lhs: Operand, op: 'crosses_above' | 'crosses_below' | 'crosses', rhs: Operand) => (i: number): boolean => compareAt(lhs, op, rhs, i);
/** EXEC-TERMINAL-ALERTS A1: channel(of, op, upper, lower)[i] of the backtest core at one bar, computed by core channel
    itself over the bars i-1 and i (compareAt's way), so the rule cannot drift from the core's. */
export function channelAt(of: Operand, op: ChannelOp, upper: Operand, lower: Operand, i: number): boolean {
  if (!(i >= 1)) return false;
  const two = (x: Operand) => typeof x === 'number' ? null : [x.get(i - 1), x.get(i)];
  const a = [valueAt(of, i - 1), valueAt(of, i)];
  return channel(a, op, two(upper), typeof upper === 'number' ? upper : 0, two(lower), typeof lower === 'number' ? lower : 0, 2)[1] === 1;
}

/** Why a series has no value at `at` (null when it has one), report 6.9 NA reason codes and TEST PLAN 10b.3:
    NULL_AT_EVALUATION when the ticker lacks a bar field the series needs (v.inputMissing: "an option that needs volume
    on an instrument without volume (IHSG)", whatever its history); else INSUFFICIENT_HISTORY when it has no value on
    any bar up to `at` (the core's INDICATOR_OUTPUT_EMPTY, per ticker: too few bars, RANS with 74); NULL_AT_EVALUATION
    when it had values before (zero band width, flat window, zero volume on the bar). */
export function naReason(v: BarView, at: number): NaReason | null {
  if (Number.isFinite(v.get(at))) return null;
  if (v.inputMissing) return 'NULL_AT_EVALUATION';
  return v.firstValid < 0 || v.firstValid > at ? 'INSUFFICIENT_HISTORY' : 'NULL_AT_EVALUATION';
}

/** The ticker's evaluation bar: its last bar on or before E (dates ascending). -1 when it has none (a ticker listed
    after E cannot be evaluated; the universe never holds one, since E = price_through covers every published bar).
    EXEC-MULTI-TIMEFRAME F3: an intraday key (YYYY-MM-DDTHH:MM, the backtest core's timekey.ts) is on or before E when
    its session (dayOf) is, so the bars of session E count: its last completed bar is the evaluation bar (a plain string
    comparison would put '2026-12-07T15:45' after '2026-12-07'). A daily date is its own session: unchanged. */
export function evaluationBar(dates: readonly string[], evaluationDate: string): number {
  const E = dayOf(evaluationDate);
  let lo = 0, hi = dates.length - 1, j = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (dayOf(dates[mid]) <= E) { j = mid; lo = mid + 1 } else hi = mid - 1 }
  return j;
}

/** A wire number (report 8.5): the raw double rounded to 12 significant digits; null for a missing or non-finite value
    (no NaN or Infinity on the wire, I5). */
export const round12 = (x: number | null | undefined): number | null => typeof x === 'number' && Number.isFinite(x) ? Number(x.toPrecision(12)) : null;

/* ---- one condition on one ticker ---------------------------------------------------------------------------------- */

/** One condition on one ticker by bar index, before dates and remarks are attached (toCell). status 'na' iff reason. */
export interface Evaluation {
  status: 'pass' | 'fail' | 'na';
  reason: NaReason | null;
  value?: number | null;             // VALUE: the metric at `at`
  lhs?: number | null; rhs?: number | null;   // STATE and EVENT: the current values at `at` (null when missing)
  eventBar?: number | null;          // EVENT: j, the latest bar in [at-within+1, at] with the signal (null: none)
  barsAgo?: number | null;           // EVENT: at - j
  lastEventBar?: number | null;      // EVENT: the latest bar in [at-withinMax+1, at] with the signal (null: none)
}

/** VALUE (report 6.9): NA with naReason(v, at) when the metric has no value at `at`; else pass iff x > value (gt),
    x < value (lt) or value <= x <= value2 (between, inclusive; value > value2 is refused by validate.ts with field
    value2, never reordered here; value = value2 is accepted). value: x. */
export function evaluateValue(v: BarView, test: Pick<ValueTest, 'op' | 'value' | 'value2'>, at: number): Evaluation {
  const x = v.get(at);
  if (!Number.isFinite(x)) return { status: 'na', reason: naReason(v, at) ?? 'NULL_AT_EVALUATION', value: null };
  return { status: valuePasses(x, test) ? 'pass' : 'fail', reason: null, value: x };
}
/** The VALUE rule on one number: universe.ts valuePasses, the one copy (QA3 D1), re-exported for the core's readers. */
export { valuePasses };

/** One session of a window test's inner comparison (OPERATORS.md 5, 9, 10): pass, fail, or n/a with its reason. */
export type SessionOutcome = { status: 'pass' | 'fail' } | { status: 'na'; reason: NaReason };
/** A window test (contract.ts WindowTest) on the `length` sessions ending at `at`, from the inner test's outcome per
    session: ever passes when one session passes, at_least when `count` do, streak when every one does. n/a sessions
    count as not passing; the result is n/a (with the reason at `at`, else the latest one) only when every session is
    n/a. value: the passing sessions in the window (streak: the run ending at `at`); eventBar / lastEventBar: the latest
    passing session (null when none). Reads sessions at-length+1 .. at only. */
export function evaluateWindow(outcome: (i: number) => SessionOutcome, mode: 'ever' | 'at_least' | 'streak', length: number, count: number, at: number): Evaluation {
  if (!(Number.isInteger(length) && length >= 1)) throw new RangeError(`evaluateWindow: length must be a whole number of at least 1, not ${length}`);
  let passes = 0, run = 0, runOpen = true, latest: number | null = null, na = 0, reason: NaReason | null = null;
  for (let i = at; i > at - length; i--) {
    const o = i >= 0 ? outcome(i) : { status: 'na' as const, reason: 'INSUFFICIENT_HISTORY' as NaReason };
    if (o.status === 'pass') { passes++; if (latest === null) latest = i; if (runOpen) run++ }
    else { runOpen = false; if (o.status === 'na') { na++; reason ??= o.reason } }
  }
  const value = mode === 'streak' ? run : passes;
  if (na === length) return { status: 'na', reason: reason ?? 'INSUFFICIENT_HISTORY', value: null, eventBar: null, barsAgo: null, lastEventBar: null };
  const pass = mode === 'ever' ? passes >= 1 : mode === 'at_least' ? passes >= count : run >= length;
  return { status: pass ? 'pass' : 'fail', reason: null, value, eventBar: latest, barsAgo: latest === null ? null : at - latest, lastEventBar: latest };
}

/** STATE compare (report 6.9): pass iff compareAt(lhs, op, rhs, at). lhs and rhs: the current values (null for a
    missing value; a constant side is its value). NA only when a series side has no value at `at`: the reason of the
    lhs first, then of the rhs (naReason); otherwise pass or fail. */
export function evaluateState(lhs: Operand, op: 'gt' | 'lt', rhs: Operand, at: number): Evaluation {
  const a = valueAt(lhs, at), b = valueAt(rhs, at);
  const reason = (typeof lhs === 'number' ? null : naReason(lhs, at)) ?? (typeof rhs === 'number' ? null : naReason(rhs, at));
  if (reason) return { status: 'na', reason, lhs: num(a), rhs: num(b) };
  return { status: compareAt(lhs, op, rhs, at) ? 'pass' : 'fail', reason: null, lhs: a, rhs: b };
}
const num = (x: number): number | null => Number.isFinite(x) ? x : null;

/** CHANNEL (EXEC-TERMINAL-ALERTS A1): pass iff channelAt(of, op, upper, lower, at). NA only when a series side has no
    value at `at` (naReason, `of` first, then upper, then lower), as evaluateState; lhs is the value of `of`. */
export function evaluateChannel(of: Operand, op: ChannelOp, upper: Operand, lower: Operand, at: number): Evaluation {
  const a = valueAt(of, at);
  const reason = [of, upper, lower].map(x => typeof x === 'number' ? null : naReason(x, at)).find(r => r) ?? null;
  if (reason) return { status: 'na', reason, lhs: num(a), rhs: null };
  return { status: channelAt(of, op, upper, lower, at) ? 'pass' : 'fail', reason: null, lhs: a, rhs: null };
}

/** STATE pattern (report 6.9): pass iff signal[at] === 1, else fail (a pattern signal is 0 where its inputs are missing,
    as the core's PRICE_ACTION conditions are; it is never NA). */
export function evaluateStatePattern(signal: ArrayLike<number> | BarView, at: number): Evaluation {
  return { status: signalAt(signal, at) ? 'pass' : 'fail', reason: null };
}
/** A 0/1 signal at bar i, from an array indexed by bar or a view (a cached tail of the pattern series); a bar it does
    not hold, or a missing value, is 0. */
export const signalAt = (signal: ArrayLike<number> | BarView, i: number): boolean =>
  i >= 0 && ('get' in signal && typeof (signal as BarView).get === 'function' ? (signal as BarView).get(i) === 1 : (signal as ArrayLike<number>)[i] === 1);

/** EVENT (report 6.9): signalAt(i) for i in [at-within+1, at]; j = the largest such i where it is true -> pass with
    eventBar j and barsAgo at - j; lastEventBar = the largest i in [at-withinMax+1, at] where it is true (null if none).
    current: the sides of a cross, whose values at `at` are returned as lhs and rhs. When no event is found: NA if a side
    of the cross could never have crossed (no value on any bar up to `at`: INSUFFICIENT_HISTORY, or NULL_AT_EVALUATION
    when its input is missing, naReason of that side, lhs first), else fail (a side without a value only at `at` cannot
    hide an earlier cross; a pattern event is never NA).
    within: 1..withinMax (validate.ts refuses others; RangeError here). Reads bars at-withinMax..at only, so a tail of
    withinMax + 1 bars suffices. */
export function evaluateEvent(signalAt: (i: number) => boolean, within: number, withinMax: number, at: number, current?: { lhs: Operand; rhs: Operand }): Evaluation {
  if (!(Number.isInteger(withinMax) && withinMax >= 1)) throw new RangeError(`evaluateEvent: withinMax must be a whole number of at least 1, not ${withinMax}`);
  if (!(Number.isInteger(within) && within >= 1 && within <= withinMax)) throw new RangeError(`evaluateEvent: within must be a whole number from 1 to ${withinMax}, not ${within}`);
  let eventBar: number | null = null, lastEventBar: number | null = null;
  for (let i = at; i > at - withinMax && i >= 0; i--) if (signalAt(i)) { lastEventBar = i; if (i > at - within) eventBar = i; break }
  const sides = current ? { lhs: num(valueAt(current.lhs, at)), rhs: num(valueAt(current.rhs, at)) } : {};
  if (eventBar !== null) return { status: 'pass', reason: null, ...sides, eventBar, barsAgo: at - eventBar, lastEventBar };
  if (current) for (const s of [current.lhs, current.rhs]) {
    if (typeof s === 'number') continue;
    const never = s.inputMissing || s.firstValid < 0 || s.firstValid > at;      // no value on any bar up to `at`
    if (never) return { status: 'na', reason: s.inputMissing ? 'NULL_AT_EVALUATION' : 'INSUFFICIENT_HISTORY', ...sides, eventBar: null, barsAgo: null, lastEventBar };
  }
  return { status: 'fail', reason: null, ...sides, eventBar: null, barsAgo: null, lastEventBar };
}

/* ---- remarks and the wire cell -------------------------------------------------------------------------------------- */

/** The first bar a series' value at `at` depends on (report 6.12 lookback): window class -> at - window + 1, where window
    = the series' firstValid + 1 on this ticker (its first full window), plus `extra` bars before (an EVENT searches
    `within` bars back, so its sides' lookback extends by within); recursive, cumulative and calendar -> null (they read
    the whole history, report 6.12; a recursive output with an effective window reads seriesLookbackStart instead); a
    bar field (historyClass null) -> at - extra. On a ticker whose early bars lack an
    input, firstValid comes later than the window needs and the lookback is overstated: the remark may then be set where
    the window is already clear of the ex-date, never left out where it is not (a remark never changes a result). */
export function lookbackStart(historyClass: HistoryClass | null, firstValid: number, at: number, extra = 0): number | null {
  if (historyClass === null) return at - extra;
  if (historyClass !== 'window' || firstValid < 0) return null;            // the whole history (or no value: no window to bound)
  return at - firstValid - extra;                                           // window = firstValid + 1 bars ending at `at`
}
/** lookbackStart with the window a reference states exactly (a pattern's, metrics.ts ResolvedSeries.window): the
    value at `at` reads bars [at - window + 1, at]; an infinite window (a recursive pattern) reads the whole history. */
export const lookbackStartOfWindow = (window: number, at: number, extra = 0): number | null => Number.isFinite(window) ? at - window + 1 - extra : null;

/** What the lookback rule reads of a series (metrics.ts ResolvedSeries). */
export type LookbackSeries = Pick<ResolvedSeries, 'historyClass' | 'window' | 'effectiveWindow' | 'inputs'>;
/** THE lookback rule of a series at bar `at` (the Screener's cell mark, condition.ts startOf; the row badge D-1 from the
    cells; the Backtest's trade flag, backtest-worker grammar.ts noteReach through seriesLookbackStarts), `firstValid` its
    first value on this ticker, `extra` the test's within or window length: a stated window (a pattern's) reads it
    (lookbackStartOfWindow); a recursive output with an effective window (UD55, registry.ts historyOf) reads back to the
    first of its window's moving bars ending at at - extra (effective.ts effectiveStartAt on its inputs), and at least
    its first full window on this ticker (at - extra - firstValid, the window class's start): a bar before that start
    moves its value by less than 0.1 % of its magnitude, so a price break there no longer marks it; -1 when the bars
    hold fewer moving bars than the window (the whole history); every other series lookbackStart. */
export function seriesLookbackStart(r: LookbackSeries, bars: Bars, firstValid: number, at: number, extra = 0): number | null {
  if (r.window !== undefined) return lookbackStartOfWindow(r.window, at, extra);
  if (r.historyClass === 'recursive' && r.effectiveWindow !== undefined && firstValid >= 0)
    return Math.min(effectiveStartAt(bars, r.inputs, r.effectiveWindow, at - extra), at - extra - firstValid);
  return lookbackStart(r.historyClass, firstValid, at, extra);
}
/** What the lookback rule reads of a series at `extra` (EXEC-ALERT-LINE-GAP open part a): the series itself, and each
    series a local operator reads (metrics.ts ResolvedSeries.lookbackOperands) at `extra` plus the sessions it reads it
    over, and theirs in turn. A caller takes the earliest start over them (seriesLookbackStart of each on its own first
    value; a bar field at at - extra): gap in standard deviations over N sessions of SMA(20) reads back N + 20 bars, not
    the 3 bars its own first value shows. The Screener's cell mark (condition.ts readStart) and the Backtest's trade flag
    (backtest-worker grammar.ts noteReach) both read it. */
export function lookbackSides(r: ResolvedSeries, extra = 0): { r: ResolvedSeries; extra: number }[] {
  const out = [{ r, extra }];
  for (const o of r.lookbackOperands ?? []) out.push(...lookbackSides(o.series, extra + o.sessions));
  return out;
}
/** seriesLookbackStart at every bar 0 .. n - 1, in one pass over the bars (the Backtest flags every trade). */
export function seriesLookbackStarts(r: LookbackSeries, bars: Bars, firstValid: number, n: number, extra = 0): (number | null)[] {
  if (r.window !== undefined || !(r.historyClass === 'recursive' && r.effectiveWindow !== undefined && firstValid >= 0))
    return Array.from({ length: n }, (_, i) => seriesLookbackStart(r, bars, firstValid, i, extra));
  const starts = effectiveStarts(movingBars(bars, r.inputs), r.effectiveWindow);
  return Array.from({ length: n }, (_, i) => { const t = i - extra; return Math.min(t >= 0 && t < starts.length ? starts[t] : -1, t - firstValid) });
}

/** PRICE_BREAK_IN_LOOKBACK (P4.1 A; report 6.9 Remarks, 6.12): for a ticker with PRICE_BREAK remarks, the cell remark
    when any side's lookback contains an ex-date: with d = the index of the ticker's first bar on or after the ex-date,
    the lookback [start, at] contains it iff start < d <= at (start null: d <= at), i.e. the values mix bars from both
    sides of the break. Never for ADV20 or universe attributes (their callers pass no start); a flow cell passes the
    start of the sessions it reads only when its output reads the close or the volume (condition.ts cellOf). The value,
    pass and fail are unchanged; this only marks them. */
export function priceBreakRemark(starts: readonly (number | null)[], dates: readonly string[], at: number, exDates: readonly string[]): CellRemark | null {
  return crossedDates(starts, dates, at, exDates).length ? 'PRICE_BREAK_IN_LOOKBACK' : null;
}
/** The dates of `exDates` a lookback crosses (priceBreakRemark's rule: d, the index of the ticker's first bar on or after
    the date, with start < d <= at for one of `starts`; start null: d <= at), in their order, each once. EXEC-PRICE-
    DISTORTION: the cell's remark_dates. */
export function crossedDates(starts: readonly (number | null)[], dates: readonly string[], at: number, exDates: readonly string[]): string[] {
  if (!starts.length || !exDates.length) return [];
  const out: string[] = [];
  for (const ex of exDates) {
    const d = firstOnOrAfter(dates, ex);
    if (d < 0 || d > at || out.includes(ex)) continue;                      // the ex-date is not in the ticker's bars up to `at`
    if (starts.some(s => s === null ? d <= at : s < d)) out.push(ex);
  }
  return out;
}
/** A cell's remark from the dates its lookbacks crossed (EXEC-PRICE-DISTORTION; contract.ts CELL_REMARKS):
    FLOW_BASIS_IN_LOOKBACK when a flow value's broker window crossed a corporate action whose broker lots are not on one
    basis with the lots after it (`lots`), else PRICE_BREAK_IN_LOOKBACK when a lookback crossed a price break (`price`);
    dates: every crossed date of both, ascending, each once (the page names them; screen.ts keeps a row's price-break
    badge by them, D-1). The value, pass and fail never change. */
export function cellRemarkOf(price: readonly string[], lots: readonly string[]): { remark: CellRemark | null; dates: string[] } {
  const dates = [...new Set([...price, ...lots])].sort();
  return { remark: lots.length ? 'FLOW_BASIS_IN_LOOKBACK' : price.length ? 'PRICE_BREAK_IN_LOOKBACK' : null, dates };
}
/** Index of the first date on or after `date` (dates ascending), -1 when none. */
function firstOnOrAfter(dates: readonly string[], date: string): number {
  let lo = 0, hi = dates.length - 1, j = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (dates[mid] >= date) { j = mid; hi = mid - 1 } else lo = mid + 1 }
  return j;
}
/** The number of calendar dates d with from < d <= to (the IHSG calendar, ascending): market_sessions_ago. An intraday
    key counts as its session (EXEC-MULTI-TIMEFRAME F3: an event earlier in the evaluation session is 0 sessions ago). */
export function sessionsBetween(calendar: readonly string[], from: string, to: string): number {
  const upper = (x: string) => { let lo = 0, hi = calendar.length; while (lo < hi) { const m = (lo + hi) >> 1; if (calendar[m] <= x) lo = m + 1; else hi = m } return lo };
  return Math.max(0, upper(dayOf(to)) - upper(dayOf(from)));
}

/** The wire cell of one evaluation (report 8.5): dates from the ticker's bars (eval_date = dates[at], event_date =
    dates[eventBar], last_event_date = dates[lastEventBar]), market_sessions_ago = the number of IHSG calendar dates d
    with event_date < d <= eval_date, numbers through round12, unit from the resolved metric, reason exactly when
    status is 'na', remark as cellRemarkOf gave it, with remark_dates (the dates its lookback crossed) beside a remark
    that has them. A condition the planner did not evaluate for a ticker is status 'not_evaluated' with reason null
    (never shown on a displayed row: S4 completes them, report 6.10). */
export function toCell(id: string, e: Evaluation, ctx: { dates: readonly string[]; at: number; ihsgCalendar: readonly string[]; unit: string | null; remark: CellRemark | null; remarkDates?: readonly string[] }): Cell {
  const evalDate = ctx.dates[ctx.at] ?? null;
  const cell: Cell = { id, status: e.status, eval_date: evalDate, unit: ctx.unit, reason: e.status === 'na' ? e.reason ?? 'NULL_AT_EVALUATION' : null, remark: ctx.remark };
  if (ctx.remark && ctx.remarkDates?.length) cell.remark_dates = [...ctx.remarkDates];
  if (e.value !== undefined) cell.value = e.status === 'na' ? null : round12(e.value);
  if (e.lhs !== undefined) cell.lhs = round12(e.lhs);
  if (e.rhs !== undefined) cell.rhs = round12(e.rhs);
  if (e.eventBar !== undefined) {
    const j = e.eventBar, k = e.lastEventBar ?? null;
    cell.event_date = j === null ? null : ctx.dates[j] ?? null;
    cell.bars_ago = j === null ? null : ctx.at - j;
    cell.market_sessions_ago = j === null || evalDate === null ? null : sessionsBetween(ctx.ihsgCalendar, ctx.dates[j], evalDate);
    cell.last_event_date = k === null ? null : ctx.dates[k] ?? null;
  }
  return cell;
}
/** The cell of a condition the planner did not evaluate for a ticker (report 8.5 status not_evaluated; never on a
    displayed row: S4 completes them, report 6.10). */
export const notEvaluatedCell = (id: string, evalDate: string | null): Cell => ({ id, status: 'not_evaluated', eval_date: evalDate, reason: null, remark: null });
