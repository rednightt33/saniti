/* EXEC-ALPHA-SMI-MTF F0 (UD252; the user 2026-12-14: "249 A / 250 A / 251 A"): the inputs of a technical indicator that
   reads other timeframes of its own ticker (Alpha SMI Multitimeframe, the Pine's request.security with lookahead off),
   and the one rule that puts a timeframe's values on the chart's bars. The rule is the Backtest's (backtest/src/core
   timekey.ts and frames.ts, EXEC-MULTI-TIMEFRAME F0): a value is known at its bar's close (an intraday bar at its open
   plus its length, held to its session's end; a daily bar at its session's end), and a chart bar reads the last bar of
   the timeframe known by its own close. So a higher timeframe's bar is read from its nominal close (UD183, UD256 A), and
   a lower timeframe gives the last of its bars inside the chart bar (on a daily bar, the day's last 1h bar; UD255 A).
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
/** Per chart bar, the index of the frame bar it reads (-1: nothing known yet). It depends only on the frame's times, the
    chart's close keys and the session ends, so it is kept per those arrays (by identity and length: an array that grows
    is another one) and a formula computed again on the same dates (a parameter changed, a probe of the prices) aligns
    once (ERRORS M714). Its users never change these arrays in place at the same length (the Terminal builds its keys
    once per page and its live feed moves prices only; the Backtest and the Screener build them per run): an array
    changed in place would be read as kept (rc1215 A4-03, a limit by design). */
const ALIGNED = new WeakMap<readonly string[], { tf: Tf; close: readonly string[]; n: number; m: number; ends: unknown; idx: Int32Array }[]>();
export function frameIndex(input: MtfInput, tf: Tf, frame: FrameBars): Int32Array {
  const list = ALIGNED.get(frame.T) ?? [], n = input.close.length, m = frame.T.length;
  const hit = list.find(x => x.tf === tf && x.close === input.close && x.n === n && x.m === m && x.ends === input.ends);
  if (hit) return hit.idx;
  const idx = alignIndex(knownKeys(frame.T, tf, input.ends ?? new Map()), input.close);
  if (list.length >= 8) list.shift();
  list.push({ tf, close: input.close, n, m, ends: input.ends, idx });
  ALIGNED.set(frame.T, list);
  return idx;
}

/** The bars per daily bar of each intraday timeframe in the probes' stand-in below (fewer than a real session's: the
    probes measure how a formula behaves, not a market). The probes' chart is daily, so every intraday bar of a day is
    known by its close: a timeframe needs a first and a last bar (a lower timeframe gives the last one, UD255 A) and a
    count of its own, or two timeframes' stand-ins are the same bars and a formula comparing them (SMI +1 crossing SMI
    +2) never fires (tried with two each: the Screener generator then read I67's cross flags as price changes). Each more
    bar costs every probe call (ERRORS M714: 8, 6, 4, 2 made a call 12.0 ms, 5, 4, 3, 2 make it 10.0 ms). */
export const PROBE_SPLIT: Readonly<Record<string, number>> = { '5m': 5, '15m': 4, '1h': 3, '4h': 2 };
/** The registry generators' and the look-ahead gate's stand-in for other timeframes (never market data): each daily bar
    of `B` split into PROBE_SPLIT bars of each intraday timeframe, opened from 09:00 one bar length apart, their prices on
    the line from the day's open to its close and inside the day's high and low (affine in the day's prices). The frames
    are derived from the bars given, so every probe of those bars (a scale, a shift, a cut at t, a lost field) moves them
    the same way and a frame bar never holds a later day. Bars without dates are dated one day apart from 2001-01-01.
    Each frame is built when it is first read (ERRORS M714: a formula reads only the timeframes its parameters name, and
    the generators call it thousands of times), from the bars as they are at that moment. */
export function probeMtf(B: { T?: ReadonlyArray<string>; O: ArrayLike<unknown>; H: ArrayLike<unknown>; L: ArrayLike<unknown>; C: ArrayLike<unknown> }): MtfInput {
  const n = B.C.length, num = (x: unknown) => typeof x === 'number' ? x : NaN, t = probeTimes(B.T, n);
  const build = (tf: Tf, k: number): FrameBars => {
    const T = t.frame(tf, k), O: number[] = [], H: number[] = [], L: number[] = [], C: number[] = [];
    for (let i = 0; i < n; i++) {
      const o = num(B.O[i]), h = num(B.H[i]), l = num(B.L[i]), c = num(B.C[i]), top = Math.max(o, c), bottom = Math.min(o, c);
      for (let s = 0; s < k; s++) {
        const a = o + (c - o) * s / k, b = o + (c - o) * (s + 1) / k;
        O.push(a); C.push(b); H.push(Math.max(a, b) + (h - top)); L.push(Math.min(a, b) - (bottom - l));
      }
    }
    return { T, O, H, L, C };
  };
  const frames: Record<Tf, FrameBars> = {};
  for (const [tf, k] of Object.entries(PROBE_SPLIT)) {
    let built: FrameBars | null = null;
    Object.defineProperty(frames, tf, { enumerable: true, get: () => built ??= build(tf, k) });
  }
  return { base: DAILY, close: t.close, frames };
}
/* The stand-in's times depend on the dates only: kept per dates array (the probes scale, shift and poison prices and keep
   the dates array; a cut is a new one) or, without dates, per length, so frameIndex aligns each once (ERRORS M714) */
type ProbeTimes = { n: number; close: string[]; frame(tf: Tf, k: number): string[] };
const TIMES = new WeakMap<ReadonlyArray<string>, ProbeTimes>(), UNDATED = new Map<number, ProbeTimes>();
function probeTimes(T: ReadonlyArray<string> | undefined, n: number): ProbeTimes {
  // kept for this dates array at this length only: an array that grew in place is made again (ERRORS M736, rc1215 A5-01:
  // the times made at the shorter length were returned for the longer one)
  const kept = T && T.length === n ? TIMES.get(T) : !T ? UNDATED.get(n) : undefined;
  if (kept && kept.n === n) return kept;
  const dates = Array.from({ length: n }, (_, i) => T?.[i] ?? new Date(Date.UTC(2001, 0, 1 + i)).toISOString().slice(0, 10));
  const frames = new Map<Tf, string[]>();
  const made: ProbeTimes = { n, close: dates.map(afterSession), frame(tf, k) {
    let f = frames.get(tf);
    if (!f) {
      const len = tfMinutes(tf), times = Array.from({ length: k }, (_, s) => { const m = 9 * 60 + s * len; return `T${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` });
      f = []; for (let i = 0; i < n; i++) for (let s = 0; s < k; s++) f.push(dates[i] + times[s]);
      frames.set(tf, f);
    }
    return f;
  } };
  if (T && T.length === n) TIMES.set(T, made); else if (!T) { if (UNDATED.size > 16) UNDATED.clear(); UNDATED.set(n, made) }
  return made;
}
