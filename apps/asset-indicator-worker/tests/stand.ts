/* The service on made-up terminal-api, bucket and Redis, with a clock of its own: the real client and room. */
import { Redis } from '../../alert-worker/src/redis.ts';
import { AssetFiles } from '../src/files.ts';
import { glance, readLive, withContract } from '../src/live.ts';
import { Room } from '../src/room.ts';
import { contractOf, fakeRedis, hashes, KEY, START, upstream, walk } from './fakes.ts';
import type { Market } from './fakes.ts';

export const DAY = 86400, days = 45, five = walk(11, days * 288), made = contractOf(five, 12), end = START + (days - 2) * DAY;
export const mkt = (ticker: string, over: Partial<Market> = {}): Market => ({ ticker, five, contract: made, published: end, ...over });
export const closers: (() => unknown)[] = [];
export async function stand(markets: Market[], now: number, contractLate = 0) {
  const state = { stamp: 'g1' } as { stamp: string; down?: boolean; spoil?: boolean; past?: unknown }, r = { h: {} as Record<string, Record<string, string>>, mode: 'ok' as 'ok' | 'refuse' | 'gone' }, clock = { now }, logs: any[] = [];
  const set = (t: number, late = contractLate, o: { readingsLate?: number; hole?: number } = {}) => { clock.now = t; r.h = Object.assign({}, ...markets.map(m => hashes(m, t, { contractLate: late, ...o }))) }; set(now);
  const up = await upstream(markets, state), rd = await fakeRedis(r), redis = new Redis(rd.url, 3000), files = new AssetFiles({ url: up.url, proxyKey: KEY, fileOrigin: up.url }); closers.push(() => redis.close(), up.close, rd.close);
  const room = new Room({ tickers: async () => withContract(redis, await files.tickers()), files: (t, have) => files.read(t, have), live: t => readLive(redis, t, clock.now), glance: ts => glance(redis, ts, clock.now) }, 300_000, (level, event, f) => logs.push({ level, event, ...f }));
  return { room, up, r, rd, state, set, logs, look: (t = clock.now) => room.tick(t * 1000) };
}
export const T = end + 14 * 3600, A = 'CRYPTO:AAA', B = 'CRYPTO:BBB';
