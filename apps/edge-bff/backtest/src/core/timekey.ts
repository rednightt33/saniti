/* EXEC-MULTI-TIMEFRAME F0 (user go 2026-12-07, "A - jalankan"): the one place where a bar's time is read. A bar is named
   by its key:
   - daily: its session date 'YYYY-MM-DD' (as every published daily file writes it);
   - intraday ('5m', '15m', '1h', '4h', any `<number><m|h>` the publisher lists, never a list here): its open time on the
     exchange's clock 'YYYY-MM-DDTHH:MM' (the Terminal's barKey, terminal/src/data/timeframe.ts, one rule for the chart
     and the engines). Its first ten characters are its session date (dayOf).
   Keys sort as times. A period's dates compare with keys through periodEnd/inPeriod only: a bare `key <= to` drops every
   intraday bar of the day `to` ('2026-12-04T09:00' > '2026-12-04') without an error, the failure this module exists for
   (the plan's root cause 1). For daily keys every helper here gives what the bare comparison gave, so daily results do
   not move.
   When a value becomes known (`known_at`, the plan's principle 2) is also a key: a bar's value is known at its close
   (closeKey), a daily value at its session's end, and a value published after the session (broker data, corporate
   actions: user decision "2A") from the first bar of the next session (afterSession). Pure module. */

export const DAILY = 'daily';
/** 'daily' or an intraday timeframe `<number><m|h>` */
export type Timeframe = string;
const INTRADAY = /^([1-9][0-9]{0,2})([mh])$/;
export const isIntradayTf = (tf: unknown): tf is string => typeof tf === 'string' && INTRADAY.test(tf);
export const isTimeframe = (tf: unknown): tf is Timeframe => tf === DAILY || isIntradayTf(tf);
/** A timeframe's bar length in minutes; a daily bar ranks above every intraday one (one session). */
export function tfMinutes(tf: Timeframe): number {
  if (tf === DAILY) return 24 * 60;
  const m = INTRADAY.exec(tf);
  if (!m) throw new RangeError(`timekey: ${JSON.stringify(tf)} is not a timeframe.`);
  return Number(m[1]) * (m[2] === 'h' ? 60 : 1);
}
/** a timeframe at least as long as `base` (UD172 B: a condition may read its run's timeframe or a higher one) */
export const atLeast = (tf: Timeframe, base: Timeframe): boolean => tfMinutes(tf) >= tfMinutes(base);

/** An intraday bar's key from its open time in epoch seconds (UTC) and the exchange's UTC offset (the manifest's
    utc_offset_seconds): the Terminal's barKey. */
export function barKey(epochSeconds: number, offsetSeconds: number): string {
  return new Date((epochSeconds + offsetSeconds) * 1000).toISOString().slice(0, 16);
}
/** The session date of a key (daily keys are their own). */
export const dayOf = (key: string): string => key.slice(0, 10);
export const isIntradayKey = (key: string): boolean => key.length > 10;
/** The key `minutes` after an intraday key (same clock, no zone). */
export function plusMinutes(key: string, minutes: number): string {
  return new Date(Date.parse(`${key}:00Z`) + minutes * 60_000).toISOString().slice(0, 16);
}

/* The end of a session as a key bound: a character above 'T' and every digit, so `key <= periodEnd(d)` holds for the
   daily key d and every intraday key of session d, and for nothing of a later session. */
const END = '~';
/** The upper bound of a period whose last day is `to` (inclusive): keys of `to` itself, daily or intraday, are inside. */
export const periodEnd = (to: string): string => to + END;
/** Whether a bar key lies in the period [from, to] (dates, both inclusive). */
export const inPeriod = (key: string, from: string, to: string): boolean => key >= from && key <= periodEnd(to);
/** Known after the session of date d: usable from the first bar of the next session (decision "2A"). */
export const afterSession = (date: string): string => date + END;

/** The key at which a bar's close is known: its open plus the timeframe, held to its session's end when one is given
    (the last bar of a session may be cut short); a daily bar's close is known at its session's end (`sessionEnd`, else
    after the session). */
export function closeKey(key: string, tf: Timeframe, sessionEnd?: string): string {
  if (tf === DAILY) return sessionEnd ?? afterSession(dayOf(key));
  const c = plusMinutes(key, tfMinutes(tf));
  return sessionEnd !== undefined && sessionEnd < c ? sessionEnd : c;
}

/** Each session's end: per session date, the latest close (open plus the timeframe) of a bar of that date over the
    calendars given (the market's bars of the base timeframe and the ticker's own). A session no calendar holds has no
    entry; readers then use afterSession. The latest of them, not the market's alone: IHSG's last 5m bar of a session is
    16:00 while a stock's is 16:10 (its post-closing trades; dev, 2026-12-03 and -04), so the market's end alone would
    make a stock's last bars, and a higher bar that holds them, known before their data ends (look-ahead). */
export function sessionEnds(tf: Timeframe, ...calendars: readonly (readonly string[])[]): Map<string, string> {
  const out = new Map<string, string>();
  if (tf === DAILY) return out;
  const len = tfMinutes(tf);
  for (const keys of calendars) for (const k of keys) {
    const d = dayOf(k), c = plusMinutes(k, len), was = out.get(d);
    if (was === undefined || was < c) out.set(d, c);
  }
  return out;
}
