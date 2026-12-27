/* The live 5-minute candles of an asset from Redis-Assets (apps/asset-redis-worker/worker.py: hash asset:bars:5m:{ticker}, the open
   in seconds -> [open, high, low, close, volume, closed 0/1, seq, the open before it]; today and two UTC days), read only, joined to
   the published ones by the Terminal's rule: the published candles win, and a live candle is taken only when the links lead from it
   back to the newest published one. A broken link takes nothing after it. */
import { hashOf, RedisReplyError } from '../../alert-worker/src/redis.ts';
import type { Redis } from '../../alert-worker/src/redis.ts';
import { STEP } from './bars.ts';
import type { Bars } from './bars.ts';

export interface LiveRow { b: number; o: number; h: number; l: number; c: number; closed: boolean; p: number | null }
export const rowOf = (open: string, text: string): LiveRow | null => {
  try { const [o, h, l, c, , closed, , p] = JSON.parse(text), b = Number(open); return Number.isSafeInteger(b) && b % STEP === 0 && [o, h, l, c].every(Number.isFinite) ? { b, o, h, l, c, closed: !!closed, p: Number.isSafeInteger(p) ? p : null } : null } catch { return null }
};
export async function readLive(redis: Redis, ticker: string): Promise<LiveRow[]> {
  const [r] = await redis.pipeline([['HGETALL', `asset:bars:5m:${ticker}`]]);
  if (r instanceof RedisReplyError) throw r;             // a refusal is a failure of the source, not "no candles"
  return Object.entries(hashOf(r)).map(([b, x]) => rowOf(b, x)).filter((x): x is LiveRow => !!x).sort((a, z) => a.b - z.b);
}
/** published and live candles as one series of closed candles, the one still running apart; `gap`: live candles are there but
    their links do not lead back to the published ones */
export interface Joined { bars: Bars; forming: Forming | null; live: number; gap: boolean }
export interface Forming { t: number; o: number; h: number; l: number; c: number }
export function join(stored: Bars, rows: readonly LiveRow[]): Joined {
  let last = stored.t.length ? stored.t[stored.t.length - 1] : null, live = 0, forming: Joined['forming'] = null, gap = false;
  const bars: Bars = { t: [...stored.t], o: [...stored.o], h: [...stored.h], l: [...stored.l], c: [...stored.c] };
  for (const x of rows) {
    if (last !== null && x.b <= last) continue;
    if (last === null || x.p !== last) { gap = true; break }
    if (!x.closed) { forming = { t: x.b, o: x.o, h: x.h, l: x.l, c: x.c }; break }
    bars.t.push(x.b); bars.o.push(x.o); bars.h.push(x.h); bars.l.push(x.l); bars.c.push(x.c); last = x.b; live++;
  }
  return { bars, forming, live, gap };
}
