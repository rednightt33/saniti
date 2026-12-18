/* EXEC-MULTI-TIMEFRAME F0 (user go 2026-12-07): the timeframes a run's conditions read besides its own, and the one
   rule that puts their values on the run's bars (the plan's principle 2):
   - every value is known at a key (timekey.ts): an intraday bar at its close (held to its session's end), a daily
     bar's price at its session's end, a value that reads broker data or events after its session (decision "2A":
     usable from the first bar of the next session);
   - on a bar of the run, a condition of another timeframe reads the last of its bars whose value is known by that bar's
     close (as of), never one that is known later. A condition reads its run's timeframe or a higher one (UD172 B).
   One rule for the higher intraday timeframes, the daily data (prices, broker, events) and, later, data known at other
   hours (macro, cross-asset, real-time bars): a new source states when its values are known, no new alignment code.
   Pure module: no DOM and no Node API. */
import type { Calc, Signal } from './conditions.ts';
import { DAILY, afterSession, closeKey, dayOf, sessionEnds } from './timekey.ts';
import type { Timeframe } from './timekey.ts';

/** For each key of `at` (ascending), the last index of `known` (ascending) whose key is at or before it; -1 when none. */
export function alignIndex(known: readonly string[], at: readonly string[]): Int32Array {
  const out = new Int32Array(at.length);
  let j = -1;
  for (let i = 0; i < at.length; i++) {
    while (j + 1 < known.length && known[j + 1] <= at[i]) j++;
    out[i] = j;
  }
  return out;
}
/** A 0/1 series of a frame on the run's bars (idx from alignIndex; false where nothing is known yet). */
export function projectSignal(s: Signal, idx: Int32Array): Signal {
  const out = new Uint8Array(idx.length);
  for (let i = 0; i < idx.length; i++) { const j = idx[i]; out[i] = j >= 0 ? s[j] : 0 }
  return out;
}
/** A numeric series of a frame on the run's bars (null where nothing is known yet). */
export function projectValues(s: ArrayLike<number | null | undefined>, idx: Int32Array): (number | null)[] {
  return Array.from(idx, j => j >= 0 ? (s[j] ?? null) : null);
}

/** When the values of a timeframe's bars are known: `broker` for a value that reads broker data or events. */
export function knownKeys(keys: readonly string[], tf: Timeframe, ends: ReadonlyMap<string, string>, broker = false): string[] {
  if (tf === DAILY) return keys.map(d => broker ? afterSession(d) : (ends.get(d) ?? afterSession(d)));
  return keys.map(k => broker ? afterSession(dayOf(k)) : closeKey(k, tf, ends.get(dayOf(k))));
}

/** The timeframes one ticker's conditions may read: its run's (`base`, the Calc that owns this set) and the loaded
    higher ones. `close` holds, per bar of the base, the key its close is known at. */
export interface Frames {
  base: Timeframe;
  close: readonly string[];
  /** per session date, the session's end on the base's calendar (timekey.ts sessionEnds; empty for a daily base) */
  ends: ReadonlyMap<string, string>;
  /** the Calc of a higher timeframe (null: not loaded for this run), made when first asked */
  calc(tf: Timeframe): Calc | null;
  /** the Calc of a timeframe if a condition has read it already (never makes one: the run's warnings read the notes) */
  peek(tf: Timeframe): Calc | null;
  /** per base bar, the frame bar whose value the base bar reads (alignIndex), memoised */
  index(tf: Timeframe, broker: boolean): Int32Array;
}

/** The set of one ticker in an intraday run: its base bars' keys, the market calendar of the base timeframe (IHSG's
    bars; with the ticker's own bars they give the sessions' ends, timekey.ts sessionEnds) and a maker of each higher
    timeframe's Calc with its bar keys (called once per timeframe, when a condition first reads it). */
export function frameSet(base: Timeframe, baseKeys: readonly string[], market: readonly string[],
  make: (tf: Timeframe) => { calc: Calc; keys: readonly string[] } | null): Frames {
  const ends = sessionEnds(base, market, baseKeys);
  const close = baseKeys.map(k => closeKey(k, base, ends.get(dayOf(k))));
  const made = new Map<Timeframe, { calc: Calc; keys: readonly string[] } | null>(), idx = new Map<string, Int32Array>();
  const get = (tf: Timeframe) => { if (!made.has(tf)) made.set(tf, make(tf)); return made.get(tf)! };
  return {
    base, close, ends,
    calc: tf => get(tf)?.calc ?? null,
    peek: tf => made.get(tf)?.calc ?? null,
    index(tf, broker) {
      const key = `${tf}|${broker ? 1 : 0}`;
      let x = idx.get(key);
      if (!x) {
        const f = get(tf);
        x = f ? alignIndex(knownKeys(f.keys, tf, ends, broker), close) : new Int32Array(close.length).fill(-1);
        idx.set(key, x);
      }
      return x;
    },
  };
}
