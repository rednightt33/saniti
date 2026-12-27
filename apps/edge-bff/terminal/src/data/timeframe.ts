/* EXEC-TERMINAL-WM (user 2026-10-27: "time frame ditambah weekly dan monthly"; "G1", "K1"): the database keeps daily
   prices only, so a weekly or monthly candle is built here from the daily sessions already loaded: open of the first
   session, highest high, lowest low, close of the last session, summed volume. A week runs Monday–Friday (its key is
   the Monday), a month is a calendar month. The candle carries the date of its first session (`starts`) and of its last
   one (`ends`); the running week or month is shown as it stands (K1). */
import type { PriceRow } from '../../../shared/price-rows';
import type { AssetBar, Bar } from './types';

/* EXEC-INTRADAY-FEATURES C3 (user 2026-11-01): intraday timeframes are the manifest's ('5m', '15m', '1h', '4h' today),
   never a list here: any `<number><m|h>` is one, and the page offers those the ticker's /bundle answer lists. */
export type IntradayTf = `${number}${'m' | 'h'}`;
export type Timeframe = 'D' | 'W' | 'M' | IntradayTf;
export const TIMEFRAMES: Timeframe[] = ['D', 'W', 'M'];
const INTRADAY = /^[0-9]{1,3}[mh]$/;
export const isIntraday = (tf: unknown): tf is IntradayTf => typeof tf === 'string' && INTRADAY.test(tf);
/** periods per year for annualising (Statistics' realized volatility); an intraday timeframe's comes from its manifest
    (`bars_per_year`, the same definition Feature 01 uses) */
export const PERIODS_PER_YEAR: Record<string, number> = { D:252, W:52, M:12 };
/** `daysPerYear` (EXEC-CRYPTO-PAGES T2): the trading days of the instrument's market in a year, from its data (365 for a
    market that never closes); without it the exchange's 252 */
export const periodsPerYear = (tf: Timeframe, barsPerYear?: number, daysPerYear = PERIODS_PER_YEAR.D) =>
  isIntraday(tf) ? (barsPerYear || daysPerYear) : tf === 'D' ? daysPerYear : PERIODS_PER_YEAR[tf];
/** whether `v` is the periods of a year of some timeframe: D, W, M, or one of the ticker's intraday timeframes (`intraday`: their
    manifest's bars per year, which moves a little as the history grows, hence 5 %); `daysPerYear`: the trading days of the
    instrument's own market, the daily chart's default there (365 where it never closes) */
export const isYearDefault = (v: unknown, intraday: readonly number[] = [], daysPerYear?: number): boolean => typeof v === 'number'
  && (Object.values(PERIODS_PER_YEAR).includes(v) || v === daysPerYear || intraday.some(n => Math.abs(v / n - 1) <= .05));
/** the word for one candle in panel labels */
const UNITS: Record<string, { one: string; many: string; adj: string }> = {
  D:{ one:'day', many:'sessions', adj:'daily' }, W:{ one:'week', many:'weeks', adj:'weekly' }, M:{ one:'month', many:'months', adj:'monthly' }
};
export const UNIT = new Proxy(UNITS, { get:(t, k: string) => t[k] || { one:'bar', many:'bars', adj:'per-bar' } });
/** the words for one daily candle by the market's own week: an exchange that closes has sessions; one that trades all seven days
    (a coin, `market.days_per_week` from its data) has days (check round agents_20261226-all-r1 B5-F1: "20-session annualized") */
export const dayWords = (tf: string, daysPerWeek = 5): { one: string; many: string; adj: string } =>
  tf !== 'D' ? UNIT[tf] : daysPerWeek >= 7 ? { one:'day', many:'days', adj:'daily' } : { one:'session', many:'sessions', adj:'daily' };
/** '5m' -> '5M', '1h' -> '1H' (the button), 'D' as is */
export const tfLabel = (tf: Timeframe) => tf.toUpperCase();
export const tfTitle = (tf: Timeframe) => isIntraday(tf)
  ? `${parseInt(tf)} ${tf.endsWith('h') ? (parseInt(tf) === 1 ? 'hour' : 'hours') : 'minutes'}` : ({ D:'Daily', W:'Weekly', M:'Monthly' } as Record<string, string>)[tf];

export const asTimeframe = (v: unknown): Timeframe => v === 'W' || v === 'M' || isIntraday(v) ? v as Timeframe : 'D';
/** EXEC-CRYPTO-PAGES T2: a timeframe, whichever an instrument has: D, W, M or an intraday one (`<number><m|h>`). The parts that
    kept a list of their own ('5m', '15m', '1h', '4h': the multi-chart grid, the interval box, a layout's summary) read this
    and tfLabel, so an instrument's 30M is one of them without a change there */
export const isTimeframe = (v: unknown): v is Timeframe => v === 'D' || v === 'W' || v === 'M' || isIntraday(v);
/** a candle's length in seconds (a month as its longest): where two charts of different timeframes are held to one time */
export const tfSeconds = (tf: string): number => isIntraday(tf) ? parseInt(tf) * (tf.endsWith('h') ? 3600 : 60) : tf === 'W' ? 7 * 86400 : tf === 'M' ? 31 * 86400 : tf === 'D' ? 86400 : 0;
/** a timeframe's button text, or '' for what is none */
export const tfText = (tf: unknown): string => isTimeframe(tf) ? tfLabel(tf) : '';
/** the timeframe of a count of minutes as the data names it: 15 -> '15m', 60 -> '1h', 240 -> '4h' */
export const minutesTf = (n: number): string => n >= 60 && n % 60 === 0 ? `${n / 60}h` : `${n}m`;

/* An intraday candle's key is its open time on the exchange's clock, 'YYYY-MM-DDTHH:MM': it sorts like the time, and its
   first ten characters are its session date, so every comparison with a session date keeps working (dayOfKey). */
export const dayOfKey = (key: string) => key.slice(0, 10);
/* its reading is shared with the other pages that draw candles (shared/price-rows.ts, CP70 B) */
export { barKey } from '../../../shared/price-rows';

/** the key of the candle that holds a session date: the date itself (D), the Monday of its week (W), its month (M) */
export function bucketKey(date: string, tf: Timeframe): string {
  if (tf === 'D' || isIntraday(tf)) return date;
  if (tf === 'M') return date.slice(0, 7);
  const t = new Date(date + 'T00:00:00Z'), back = (t.getUTCDay() + 6) % 7;      // days since Monday
  return new Date(t.getTime() - back * 86400000).toISOString().slice(0, 10);
}

export interface Buckets { starts: string[]; ends: string[]; of: number[] }

/** sessions (ascending dates) grouped into candles: each candle's first and last session, and each session's candle */
export function buckets(dates: string[], tf: Timeframe): Buckets {
  const starts: string[] = [], ends: string[] = [], of: number[] = [];
  let last = '';
  for (const d of dates) {
    const k = bucketKey(d, tf);
    if (k !== last) { starts.push(d); ends.push(d); last = k } else ends[ends.length - 1] = d;
    of.push(starts.length - 1);
  }
  return { starts, ends, of };
}

/** daily price rows (ascending) as candles of the timeframe */
export function aggregateRows(rows: PriceRow[], tf: Timeframe): PriceRow[] {
  if (tf === 'D' || isIntraday(tf)) return rows;
  const out: PriceRow[] = [];
  let last = '';
  for (const r of rows) {
    const k = bucketKey(r.d, tf), c = out[out.length - 1];
    if (k !== last || !c) { out.push({ ...r }); last = k; continue }
    c.h = Math.max(c.h, r.h); c.l = Math.min(c.l, r.l); c.c = r.c;
    c.v = c.v === null && r.v === null ? null : (c.v ?? 0) + (r.v ?? 0);
  }
  return out;
}

/** the candle start (a date in `starts`) for any date: the candle that holds the first session on or after it; the
    last candle for a date after every session; null before the first session's candle */
export function candleOf(date: string, b: Buckets, sessions: string[]): string | null {
  if (!sessions.length) return null;
  let lo = 0, hi = sessions.length;                       // first session on or after `date`
  while (lo < hi) { const m = (lo + hi) >> 1; if (sessions[m] < date) lo = m + 1; else hi = m }
  return lo >= sessions.length ? b.starts[b.starts.length - 1] : b.starts[b.of[lo]];
}

/** the candles after the last one that a later date is away (1 = the next candle): weekdays on a daily chart (a holiday counts
    as a day: the calendar ahead is not known), weeks and months on theirs, `perDay` bars a day on an intraday one; 0 for a
    date the last candle's session already reached (ERRORS M1098) */
export function slotsAhead(date: string, lastSession: string, tf: Timeframe, perDay = 1): number {
  if (date <= lastSession) return 0;
  const day = 86400000, t = (d: string) => Date.parse(`${d.slice(0, 10)}T00:00:00Z`), monday = (d: string) => t(d) - ((new Date(t(d)).getUTCDay() + 6) % 7) * day;
  if (tf === 'W') return Math.round((monday(date) - monday(lastSession)) / (7 * day));
  if (tf === 'M') return (+date.slice(0, 4) - +lastSession.slice(0, 4)) * 12 + (+date.slice(5, 7) - +lastSession.slice(5, 7));
  let n = 0;
  for (let x = t(lastSession) + day; x <= t(date); x += day) { const w = new Date(x).getUTCDay(); if (w !== 0 && w !== 6) n++ }
  return Math.max(1, n) * perDay;
}

/** the calendar months from date `a` to date `b` (0: the same month) */
export const monthsApart = (a: string, b: string): number => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));

/** a series' calendar months from its daily closes: each month's return is its last close against the last close of the month
    before (none for the first, nor for a month after one or more without a close: a suspended stock's first month back is no
    return of that month, ERRORS M1474), with the date of that last close. A weekly candle spans two months, so its closes cannot tell
    them apart (ERRORS M1098: September read -9.02% on 1W and -3.54% on 1D) */
export function monthReturns(d: readonly string[], c: readonly number[]): { month: number; end: string; from: number; to: number }[] {
  const out: { month: number; end: string; from: number; to: number }[] = [];
  let before: number | null = null, at = '';
  for (let i = 0; i < d.length; i++) {
    if (i + 1 < d.length && d[i + 1].slice(0, 7) === d[i].slice(0, 7)) continue;
    if (before !== null && monthsApart(at, d[i]) === 1) out.push({ month:+d[i].slice(5, 7) - 1, end:d[i], from:before, to:c[i] });
    before = c[i]; at = d[i];
  }
  return out;
}

/** EXEC-TERMINAL-ASSETS: another ticker's daily rows as candles of the chart (`starts`: each candle's date, `of`: the
    candle of each chart session). A session the ticker did not trade repeats its last close; candles before its first
    row are left out. */
export function alignCandles(sessions: string[], groups: { starts: string[]; of: number[] }, rows: PriceRow[]): Bar[] {
  const byDate = new Map(rows.map(r => [r.d, r]));
  const out: Bar[] = [];
  let last: number | null = null, k = 0;
  while (k < rows.length && rows[k].d < sessions[0]) last = rows[k++].c;       // a close before the chart's first session
  sessions.forEach((d, i) => {
    const r = byDate.get(d);
    const bar = r ? { o:r.o, h:r.h, l:r.l, c:r.c } : last !== null ? { o:last, h:last, l:last, c:last } : null;
    if (!bar) return;
    last = bar.c;
    const time = groups.starts[groups.of[i]], cur = out[out.length - 1];
    if (cur && cur.time === time) { cur.high = Math.max(cur.high, bar.h); cur.low = Math.min(cur.low, bar.l); cur.close = bar.c }
    else out.push({ time, open:bar.o, high:bar.h, low:bar.l, close:bar.c });
  });
  return out;
}

/* EXEC-FI-TERMINAL (user 2026-11-01, "nomor 3 juga pakai your advice"): another market's series on the chart's candles (a
   bond added to a stock chart). A session the series has a row for takes it; a session it has none for (its market was
   closed) carries its last close for at most `maxCarry` sessions in a row, marked with the date it comes from; a longer
   run has no value (a gap candle: the line breaks, nothing is filled). A row on a date the chart has no session for (the
   bourse was closed) becomes the last close. A weekly or monthly candle with any own session is the series' own (open,
   high, low and close of those sessions only: a carried value is no trade of that week); with carried sessions only it
   is carried; with neither it is a gap. Before the first row: nothing. */
export const CARRY_SESSIONS = 3;
export function alignCandlesCarry(sessions: string[], groups: { starts: string[]; of: number[] }, rows: PriceRow[],
                                  maxCarry = CARRY_SESSIONS): AssetBar[] {
  // per candle: the series' own rows of its sessions, and the last value carried onto one of them
  const candles: { time: string; own: PriceRow[]; carried: { c: number; from: string } | null }[] = [];
  let k = 0, last: PriceRow | null = null, run = 0;
  sessions.forEach((d, i) => {
    let own: PriceRow | null = null;
    while (k < rows.length && rows[k].d <= d) { last = rows[k]; if (rows[k].d === d) own = rows[k]; k++ }
    if (!last) return;
    run = own ? 0 : run + 1;
    const time = groups.starts[groups.of[i]];
    let cur = candles[candles.length - 1];
    if (!cur || cur.time !== time) { cur = { time, own:[], carried:null }; candles.push(cur) }
    if (own) cur.own.push(own);
    else if (run <= maxCarry) cur.carried = { c:last.c, from:last.d };
  });
  return candles.map(({ time, own, carried }) => own.length
    ? { time, open:own[0].o, high:Math.max(...own.map(r => r.h)), low:Math.min(...own.map(r => r.l)), close:own[own.length - 1].c }
    : carried ? { time, open:carried.c, high:carried.c, low:carried.c, close:carried.c, carriedFrom:carried.from }
    : { time, open:NaN, high:NaN, low:NaN, close:NaN, gap:true });
}

/* EXEC-INTRADAY-FEATURES C4 (user 2026-11-01: "Sabtu kita pakai A, namun ini hanya berlaku intraday literally di hari
   terbaru. Kalau di hari sebelumnya, maka flow dan bandar harus di-show, tapi menggunakan time frame daily"; "Opsi 1"):
   which daily session each intraday candle shows for the daily figures (Flow, Bandar, Broker, a daily-only indicator).
   An earlier day shows its own session on every one of its candles; the chart's latest day shows its own figure only on
   its last candle (a daily figure exists only after the close) and the day before's on the candles before it. -1: no
   session (a candle before the first daily session). */
export function dayOfCandles(keys: string[], days: string[]): Int32Array {
  const out = new Int32Array(keys.length).fill(-1), at = new Map(days.map((d, i) => [d, i]));
  if (!keys.length) return out;
  const latest = dayOfKey(keys[keys.length - 1]);
  let j = 0;                                                   // the last day on or before the candle's day
  keys.forEach((k, i) => {
    const d = dayOfKey(k);
    while (j + 1 < days.length && days[j + 1] <= d) j++;
    const own = at.get(d) ?? (days[j] <= d ? j : -1);
    out[i] = d === latest && i < keys.length - 1 ? (at.has(d) ? own - 1 : own) : own;
  });
  return out;
}

/** a daily series on the candles (dayOfCandles); null where a candle shows no session */
export function onCandles<T>(daily: ArrayLike<T | null>, dayOf: Int32Array): (T | null)[] {
  return Array.from(dayOf, d => d >= 0 && d < daily.length ? daily[d] ?? null : null);
}

/** a daily marker on the candles: only on the first candle that shows its session, so a day is marked once */
export function markerOnCandles<T>(daily: ArrayLike<T | null>, dayOf: Int32Array): (T | null)[] {
  return Array.from(dayOf, (d, i) => d >= 0 && d < daily.length && (i === 0 || dayOf[i - 1] !== d) ? daily[d] ?? null : null);
}

/** true at the first candle of each run of candles that show the same session: sums over candles count a day once */
export function firstOfDay(dayOf: Int32Array): Uint8Array {
  return Uint8Array.from(dayOf, (d, i) => d >= 0 && (i === 0 || dayOf[i - 1] !== d) ? 1 : 0);
}
