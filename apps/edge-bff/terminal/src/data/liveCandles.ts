/* EXEC-IDX-REDIS-PILOT tahap 1, 1.5 (the user 2026-12-10: "Setuju, D-1 A, D-2 sesuai saran, lanjut tahap 1"): what a
   set of live bars (data/liveFeed.ts) does to the chart's candles, and the words of the live badge. Pure: app/liveBar.ts
   draws it, tests/data/live_candles.test.ts checks it.

   - Storage wins (the hand-off rule): a bar whose candle key is the newest stored one or older changes nothing.
   - A bar whose candle the chart has is a change of that candle (its open, high, low, close and volume as the bar has
     them now: the bar is the last state TradingView sent, decision X).
   - On a weekly or monthly chart a daily bar changes its session's row of the daily rows the candles were built from
     (in place), and the candle of its week or month is built again from those rows (timeframe.ts aggregateRows' rule:
     open of the first session, highest high, lowest low, close of the last session, summed volume).
   - A bar whose candle (or, on a weekly or monthly chart, whose session) the chart does not have asks for the page to be
     built again (a new 5-minute candle, a new session): the candles' arrays are sized when the page is built. */
import { dateFormat, timeFormat } from './intlCache';
import { liveKey, type JoinRefusal, type LiveBar, type LiveState } from './liveFeed';
import { bucketKey, type Timeframe } from './timeframe';
import type { PriceRowLike, VolumePoint } from './types';

/** a candle's volume point (its colour from its own close against its open; `none` when the source has no volume) */
export const volumePoint = (r: { d: string; o: number; c: number; v: number | null }): VolumePoint =>
  ({ time:r.d, value:r.v ?? 0, color:r.c >= r.o ? 'rgba(0,150,109,.48)' : 'rgba(235,57,69,.48)', ...(r.v == null ? { none:true } : {}) });

export interface CandleChange { i: number; o: number; h: number; l: number; c: number; v: number | null }
export interface CandlePlan { changes: CandleChange[]; rebuild: boolean }
export interface CandleFrame {
  keys: string[];                 // the chart's candle keys, ascending (a session date, a week's or month's first session, an intraday open)
  at: Map<string, number>;        // key -> candle index
  tf: Timeframe;                  // the chart's timeframe
  storedLast: string;             // the newest stored candle key of the ticker (data/live.ts)
  offset: number;                 // the exchange's offset from UTC, seconds (intraday keys)
  daily?: PriceRowLike[];         // a daily, weekly or monthly chart: the daily rows the candles were built from (changed in place)
}

/** the newest state of each bar (its highest seq), in the order of their opens */
function newest(bars: readonly LiveBar[]): LiveBar[] {
  const by = new Map<number, LiveBar>();
  for (const b of bars) { const o = by.get(b.b); if (!o || b.seq > o.seq) by.set(b.b, b) }
  return [...by.values()].sort((a, b) => a.b - b.b);
}
/** the index of the row with date `d` in ascending rows, or -1 (searched from the end: a live session is the newest) */
function rowOf(rows: readonly PriceRowLike[], d: string): number {
  let lo = 0, hi = rows.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (rows[m].d < d) lo = m + 1; else hi = m }
  return lo < rows.length && rows[lo].d === d ? lo : -1;
}
/** the candle of a weekly or monthly chart that holds bucket `bk` (its key is the first session of the bucket) */
function candleOfBucket(keys: readonly string[], bk: string, tf: Timeframe): number {
  for (let i = keys.length - 1; i >= 0; i--) { const k = bucketKey(keys[i], tf); if (k === bk) return i; if (k < bk) return -1 }
  return -1;
}
/** the candle of bucket `bk` built from the daily rows */
function bucketCandle(rows: readonly PriceRowLike[], bk: string, tf: Timeframe, i: number): CandleChange | null {
  let end = rows.length - 1;
  while (end >= 0 && bucketKey(rows[end].d, tf) > bk) end--;
  let start = end;
  while (start > 0 && bucketKey(rows[start - 1].d, tf) === bk) start--;
  if (end < 0 || bucketKey(rows[end].d, tf) !== bk) return null;
  const out: CandleChange = { i, o:rows[start].o, h:rows[start].h, l:rows[start].l, c:rows[end].c, v:rows[start].v };
  for (let k = start + 1; k <= end; k++) {
    const r = rows[k];
    out.h = Math.max(out.h, r.h); out.l = Math.min(out.l, r.l);
    out.v = out.v === null && r.v === null ? null : (out.v ?? 0) + (r.v ?? 0);
  }
  return out;
}

/** the candles a set of live bars of the chart's ticker changes, and whether one asks for the page to be built again */
export function planCandles(bars: readonly LiveBar[], f: CandleFrame): CandlePlan {
  const changes = new Map<number, CandleChange>(), buckets = new Map<string, number>();
  const wm = f.tf === 'W' || f.tf === 'M';
  let rebuild = false;
  for (const b of newest(bars)) {
    const key = liveKey(b, f.offset);
    if (key <= f.storedLast) continue;                                        // storage wins
    if (f.daily) {                                                           // a daily chart's rows, a weekly or monthly chart's sessions
      const k = rowOf(f.daily, key);
      if (k >= 0) Object.assign(f.daily[k], { o:b.o, h:b.h, l:b.l, c:b.c, v:b.v });
      else if (wm) { rebuild = true; continue }                              // a new session of the week or month
    }
    if (wm) {
      const bk = bucketKey(key, f.tf), i = candleOfBucket(f.keys, bk, f.tf);
      if (i < 0) { rebuild = true; continue }
      buckets.set(bk, i);
      continue;
    }
    const i = f.at.get(key);
    if (i === undefined) { rebuild = true; continue }                        // a candle the chart does not have yet
    changes.set(i, { i, o:b.o, h:b.h, l:b.l, c:b.c, v:b.v });
  }
  for (const [bk, i] of buckets) { const c = bucketCandle(f.daily || [], bk, f.tf, i); if (c) changes.set(i, c) }
  return { changes:[...changes.values()].sort((a, b) => a.i - b.i), rebuild };
}

/** the clock a chart's times are written in: its time zone and the word after them */
export interface Clock { zone: string; word: string }
export const WIB: Clock = { zone:'Asia/Jakarta', word:'WIB' };
const timeOn = (ms: number, c: Clock) => timeFormat('en-GB', { timeZone:c.zone, hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23' }).format(new Date(ms));
const dateOn = (ms: number, c: Clock) => dateFormat('en-GB', { timeZone:c.zone, day:'2-digit', month:'short' }).format(new Date(ms)).replace('Sept', 'Sep');
/** a page-clock time (ms) as the exchange's clock, HH:MM:SS */
export const wibTime = (ms: number) => timeOn(ms, WIB);
/** a page-clock time as the chart's clock, with its day in front when that is not today: "23 Dec 16:14:59" */
const moment = (ms: number, now: number, c: Clock) => (dateOn(ms, c) === dateOn(now, c) ? '' : `${dateOn(ms, c)} `) + timeOn(ms, c);

const DAY = new Intl.DateTimeFormat('en-GB', { timeZone:'UTC', weekday:'short', day:'2-digit', month:'short' });
/** a stored candle key as words: "Wed 10 Dec" (a date), "Wed 10 Dec 15:45" (an intraday open on the exchange clock) */
export function storedDay(key: string): string {
  const day = /^\d{4}-\d{2}-\d{2}/.exec(key)?.[0];
  if (!day) return key;
  const words = DAY.format(new Date(`${day}T00:00:00Z`)).replace(',', '');
  return key.length > 10 ? `${words} ${key.slice(11, 16)}` : words;
}

/** the live badge of the chart's ticker (the user 2026-12-10, plan 1.5: "Live · tertunda 10 menit · update terakhir
    HH:MM:SS", in the Terminal's English): null when the feed does not carry the ticker or has not answered yet. `clock`: the
    chart's own (EXEC-CRYPTO-PAGES T3: UTC for a coin, whose candles are on it) */
export function badgeText(s: LiveState, ticker: string, refusal: JoinRefusal | null = null, storedLast = '', joinedLast = '', now = Date.now(), clock = WIB): string | null {
  const delay = s.delay[ticker], at = s.changedAt[ticker];
  if (delay == null && at == null) return null;                              // the stream has nothing of this ticker
  const when = at != null ? moment(at, now, clock) : '';
  if (s.status === 'live' && refusal) return refusal === 'behind'           // solution B: the live bars do not join (joinPart)
    ? `Live off · stored prices end ${storedDay(storedLast)}; back after the next price update`
    : joinedLast                                                             // UD226 (a): drawn up to the hole
      ? `Live stopped at ${storedDay(joinedLast)} · live feed missed bars; back after the next price update`
      : 'Live off · live feed missed bars; back after the next price update';
  if (s.status === 'live' && s.hourly) return `Hourly · prices as of ${wibTime(s.hourly.asOf * 1000)} WIB`;   // SY1b
  if (s.status === 'live') {
    /* SY14 A (the user 2026-12-17: "SY14 A"; asked with "bukan live, data kita saat ini maks hanya delay 10 menit"): data
       held back by the feed's delay is not called live: "Delayed 10 min · updated HH:MM WIB"; without a delay, "Live" */
    if (delay != null && delay > 0) return `Delayed ${Math.round(delay / 60)} min${when ? ` · updated ${when.slice(0, -3)} ${clock.word}` : ''}`;
    return `Live${when ? ` · updated ${when} ${clock.word}` : ''}`;
  }
  if (s.status === 'paused' || s.status === 'retrying') return `Live data paused${when ? ` · last update ${when} ${clock.word}` : ''}`;
  return null;                                                               // off, or connecting before the first answer
}
