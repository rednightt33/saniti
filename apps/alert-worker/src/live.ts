/* EXEC-TERMINAL-ALERTS A5: the live bars of a ticker from the Redis idx-redis-worker writes (README "Redis": the hash
   idx:ohlcv:{tf}:{ticker}:{bar_open_s}, the sorted set idx:bars:{tf}:{ticker}), joined to the published bars by the
   Terminal's rule (terminal/src/data/liveFeed.ts joinCheck, ERRORS M667 solution B): the stored bars win; a live bar is
   taken only when it is newer than the newest stored bar and the links (`prev_s`) lead from it back to that bar without a
   gap. A broken link takes nothing after it (the alert reads the published bars only, never a series with a hole).
   - Keys: an intraday bar's key is its open on the exchange's clock ('YYYY-MM-DDTHH:MM', timekey.ts barKey with the
     exchange's offset), a daily bar's its session date.
   - When the close is known: a bar marked closed carries closed_at_ms (or, without it, its end end_s); a live bar none.
   The alert timeframes read Redis's: 5m, 15m, 1h and 4h their own, 1D (and 1W, 1M, built from the daily bars) its D. */
import { barKey, dayOf } from '../../edge-bff/backtest/src/core/timekey.ts';
import { hashOf, RedisReplyError } from './redis.ts';
import type { Redis } from './redis.ts';

export const REDIS_TF: Readonly<Record<string, string>> = { '5m': '5m', '15m': '15m', '1h': '1h', '4h': '4h', '1D': 'D', '1W': 'D', '1M': 'D' };
/** IDX's clock (WIB, UTC+7): the publisher's utc_offset_seconds for every intraday file */
export const WIB_OFFSET_S = 7 * 3600;
/** the newest bars read for a ticker (two sessions of 5m bars are about 200; Redis keeps two days) */
export const LIVE_BARS = 400;

export interface LiveBar {
  b: number; key: string; o: number; h: number; l: number; c: number; v: number | null;
  closedMs: number | null; p: number | null; seq: number;
}

const num = (x: string | undefined): number => x === undefined || x === 'null' || x === '' ? NaN : Number(x);
/** The key of a bar open in Unix seconds, for a Redis timeframe. */
export const keyOfOpen = (tf: string, b: number, offsetS = WIB_OFFSET_S): string => tf === 'D' ? dayOf(barKey(b, offsetS)) : barKey(b, offsetS);

/** A bar from its Redis hash (edge-bff live_prices.bar_of_hash's rule: four finite prices, else none). */
export function barOfHash(tf: string, b: number, f: Record<string, string>, offsetS = WIB_OFFSET_S): LiveBar | null {
  const [o, h, l, c] = ['open', 'high', 'low', 'close'].map(k => num(f[k]));
  if (![o, h, l, c].every(Number.isFinite)) return null;
  const v = num(f.volume), closedAt = num(f.closed_at_ms), end = num(f.end_s), p = num(f.prev_s);
  const closed = f.status === 'closed';
  return { b, key: keyOfOpen(tf, b, offsetS), o, h, l, c, v: Number.isFinite(v) ? v : null,
    closedMs: closed ? (Number.isFinite(closedAt) ? closedAt : Number.isFinite(end) ? end * 1000 : Date.now()) : null,
    p: Number.isFinite(p) ? p : null, seq: Number(f.seq) || 0 };
}

/** The bars Redis holds for (tf, ticker) whose open is at or after `sinceS`, oldest first. */
export async function readLive(redis: Redis, tf: string, ticker: string, sinceS: number, offsetS = WIB_OFFSET_S): Promise<LiveBar[]> {
  const [opens] = await redis.pipeline([['ZREVRANGEBYSCORE', `idx:bars:${tf}:${ticker}`, '+inf', String(sinceS), 'LIMIT', '0', String(LIVE_BARS)]]);
  // ERRORS D2-02 (the re-check of 2026-12-18): a refusal (LOADING, NOPERM, ...) is a failure of the live source, not "no bars"
  if (opens instanceof RedisReplyError) throw opens;
  if (!Array.isArray(opens) || !opens.length) return [];
  const bs = opens.map(x => Number(x)).filter(Number.isSafeInteger);
  const hashes = await redis.pipeline(bs.map(b => ['HGETALL', `idx:ohlcv:${tf}:${ticker}:${b}`]));
  const refused = hashes.find(h => h instanceof RedisReplyError); if (refused) throw refused;
  const out: LiveBar[] = [];
  bs.forEach((b, k) => { const bar = barOfHash(tf, b, hashOf(hashes[k]), offsetS); if (bar) out.push(bar) });
  return out.sort((x, y) => x.b - y.b);
}

/** The Unix seconds of a key's open (an intraday key on the exchange's clock; a date at its midnight there). */
export const openOfKey = (key: string, offsetS = WIB_OFFSET_S): number => Date.parse(`${key.length > 10 ? key : key + 'T00:00'}:00Z`) / 1000 - offsetS;

/** The live bars after the newest stored bar `last` that the links join to it (all of them when nothing is stored). */
export function joinLive(last: string | null, live: readonly LiveBar[], tf: string, offsetS = WIB_OFFSET_S): LiveBar[] {
  const newer = live.filter(x => last === null || x.key > last);
  if (last === null || !newer.length) return newer;
  const out: LiveBar[] = [];
  let prev: { b: number | null; key: string } = { b: null, key: last };
  for (const x of newer) {
    const linked = x.p !== null && (prev.b === null ? keyOfOpen(tf, x.p, offsetS) === prev.key : x.p === prev.b);
    if (!linked) break;
    out.push(x);
    prev = { b: x.b, key: x.key };
  }
  return out;
}
