/* EXEC-ALPHA-SMI-MTF F0 (UD246; the user 2026-12-14: "249 A / 250 A / 251 A"): the inputs of a technical indicator that
   reads other timeframes of its own ticker (Alpha SMI Multitimeframe, the Pine's request.security with lookahead off),
   and the one rule that puts a timeframe's values on the chart's bars. The rule is the Backtest's (backtest/src/core
   timekey.ts and frames.ts, EXEC-MULTI-TIMEFRAME F0): a value is known at its bar's close (an intraday bar at its open
   plus its length, held to its session's end; a daily bar at its session's end), and a chart bar reads the last bar of
   the timeframe known by its own close. So a higher timeframe's bar is read from its nominal close (UD183, UD250 A), and
   a lower timeframe gives the last of its bars inside the chart bar (on a daily bar, the day's last 1h bar; UD249 A).
   Written here because the Terminal cannot import the Backtest core (one direction: the core imports this folder);
   backtest-worker tests/mtf_align.test.ts holds this module equal to frames.ts alignIndex and knownKeys. Pure module. */

/** 'daily' or an intraday timeframe `<number><m|h>` (the Backtest's names; the Terminal's 'D' is 'daily') */
export type Tf = string;
export const DAILY = 'daily';
const INTRADAY = /^([1-9][0-9]{0,2})([mh])$/;
export const isIntradayTf = (tf: unknown): tf is string => typeof tf === 'string' && INTRADAY.test(tf);
/** a bar's length in minutes; a daily bar ranks above every intraday one */
export function tfMinutes(tf: Tf): number {
  if (tf === DAILY) return 24 * 60;
  const m = INTRADAY.exec(tf);
  if (!m) throw new RangeError(`mtf: ${JSON.stringify(tf)} is not a timeframe.`);
  return Number(m[1]) * (m[2] === 'h' ? 60 : 1);
}
const END = '~';
const dayOf = (key: string) => key.slice(0, 10);
const plusMinutes = (key: string, minutes: number) => new Date(Date.parse(`${key}:00Z`) + minutes * 60_000).toISOString().slice(0, 16);
/** after the session of date d (a key above every key of d) */
export const afterSession = (date: string): string => date + END;
/** the key a bar's close is known at (timekey.ts closeKey) */
export function closeKey(key: string, tf: Tf, sessionEnd?: string): string {
  if (tf === DAILY) return sessionEnd ?? afterSession(dayOf(key));
  const c = plusMinutes(key, tfMinutes(tf));
  return sessionEnd !== undefined && sessionEnd < c ? sessionEnd : c;
}
/** per session date, the latest close of a bar of that date over the calendars (timekey.ts sessionEnds) */
export function sessionEnds(tf: Tf, ...calendars: readonly (readonly string[])[]): Map<string, string> {
  const out = new Map<string, string>();
  if (tf === DAILY) return out;
  const len = tfMinutes(tf);
  for (const keys of calendars) for (const k of keys) {
    const d = dayOf(k), c = plusMinutes(k, len), was = out.get(d);
    if (was === undefined || was < c) out.set(d, c);
  }
  return out;
}
/** for each key of `at` (ascending), the last index of `known` (ascending) at or before it; -1 when none (frames.ts) */
export function alignIndex(known: readonly string[], at: readonly string[]): Int32Array {
  const out = new Int32Array(at.length);
  let j = -1;
  for (let i = 0; i < at.length; i++) {
    while (j + 1 < known.length && known[j + 1] <= at[i]) j++;
    out[i] = j;
  }
  return out;
}
/** when a timeframe's bars are known (frames.ts knownKeys, prices only) */
export const knownKeys = (keys: readonly string[], tf: Tf, ends: ReadonlyMap<string, string>): string[] =>
  tf === DAILY ? keys.map(d => ends.get(d) ?? afterSession(d)) : keys.map(k => closeKey(k, tf, ends.get(dayOf(k))));

/** One timeframe's bars: keys (daily 'YYYY-MM-DD', intraday the open 'YYYY-MM-DDTHH:MM') and prices, ascending. */
export interface FrameBars { T: readonly string[]; O: ArrayLike<number>; H: ArrayLike<number>; L: ArrayLike<number>; C: ArrayLike<number>; V?: ArrayLike<number> }
/** What a multi-timeframe indicator reads besides the chart's bars: the chart's timeframe, the key each chart bar's
    close is known at (the caller's: a weekly or monthly candle's is the end of its last session), the session ends of
    the chart's calendar (an intraday chart; the Backtest gives the market's too), and the bars of every other
    timeframe its parameters name. A timeframe missing here (no file for the ticker, not loaded yet) gives no value. */
export interface MtfInput { base: Tf; close: readonly string[]; ends?: ReadonlyMap<string, string>; frames: Readonly<Record<Tf, FrameBars | undefined>> }
/** The input carried by the chart's bars (`bars.mtf`, a field the formula wrapper `def` does not copy). Without one the
    bars are read as daily bars and no other timeframe has a value (the registry probes, a page that loads none). */
export function mtfOf(bars: { T?: ReadonlyArray<string>; C: ArrayLike<unknown>; mtf?: MtfInput }): MtfInput {
  if (bars.mtf) return bars.mtf;
  const T = bars.T ?? [];
  return { base: DAILY, close: Array.from({ length: bars.C.length }, (_, i) => afterSession(T[i] ?? '')), frames: {} };
}
/** Per chart bar, the index of the frame bar it reads (-1: nothing known yet). */
export function frameIndex(input: MtfInput, tf: Tf, frame: FrameBars): Int32Array {
  return alignIndex(knownKeys(frame.T, tf, input.ends ?? new Map()), input.close);
}
