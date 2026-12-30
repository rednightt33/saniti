/* Whether the live prices are still being written (the audit of 2026-12-30, ERRORS M1742): Redis answers with the last price it was given for hours after the worker that writes it has stopped or its feed has gone silent, and
   an alert then read a price that no longer was one. The worker says in its heartbeat when it last heard from its feed; a heartbeat that is gone (it ends by itself after 30 s) is a worker that is gone. */
import { hashOf, RedisReplyError } from './redis.ts';
import type { Reply } from './redis.ts';

/** longer than this without a word from the feed: its newest prices are not the prices now. TradingView speaks every 10 seconds on a socket with no trade, and of some 480 coins one always trades */
export const FEED_STALE_MS = 120_000;
/** one answer serves every pair of a reading */
const KEEP_MS = 5_000;

export interface Heartbeats { pipeline(commands: (string | number)[][]): Promise<Reply[]> }
/** `key` the heartbeat's hash, `field` its time of the last word from the feed, ms -> that time, null when the worker is gone. Throws when Redis cannot be read */
export function heardOf(redis: Heartbeats, key: string, field: string, now: () => number = Date.now): () => Promise<number | null> {
  let at = -Infinity, got: Promise<number | null> | null = null;
  return () => {
    if (!got || now() - at > KEEP_MS) {
      at = now();
      got = redis.pipeline([['HGETALL', key]]).then(([r]) => { if (r instanceof RedisReplyError) throw r; const v = Number(hashOf(r)[field]); return Number.isFinite(v) && v > 0 ? v : null });
      got.catch(() => { got = null });
    }
    return got;
  };
}
