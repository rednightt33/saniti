/* The real asset-indicator-worker on a made-up market of 3 coins, for ask.py. From apps/asset-indicator-worker: node --experimental-strip-types --no-warnings --import ../backtest-worker/loader/register.mjs ../../verification/ai_trader/alarms/service.ts */
import '@edge-lab';
import * as F from '../../../apps/asset-indicator-worker/tests/fakes.ts';
import { Redis } from '../../../apps/alert-worker/src/redis.ts';
import { AssetFiles } from '../../../apps/asset-indicator-worker/src/files.ts';
import { glance, readLive, withContract } from '../../../apps/asset-indicator-worker/src/live.ts';
import { Room } from '../../../apps/asset-indicator-worker/src/room.ts';
import { alarmOf } from '../../../apps/asset-indicator-worker/src/alarm.ts';
const DAY = 86400, days = 45, end = F.START + (days - 2) * DAY, T = end + 14 * 3600, five = F.walk(11, days * 288), made = F.contractOf(five, 12);
const markets: any[] = Array.from({ length: 3 }, (_, k) => ({ ticker: 'CRYPTO:C' + k, five, contract: made, published: end })), r = { h: Object.assign({}, ...markets.map(m => F.hashes(m, T + 90, {}))), mode: 'ok' as const };
const up = await F.upstream(markets, { stamp: 'g1' }), rd = await F.fakeRedis(r as any), redis = new Redis(rd.url, 60000), files = new AssetFiles({ url: up.url, proxyKey: F.KEY, fileOrigin: up.url }), room = new Room({ tickers: async () => withContract(redis, await files.tickers()), files: (t, h) => files.read(t, h), live: t => readLive(redis, t, T + 90), glance: ts => glance(redis, ts, T + 90) }, 300_000);
import { makeServer } from '../../../apps/asset-indicator-worker/src/server.ts';
await room.tick((T + 90) * 1000); makeServer('w'.repeat(32), room).listen(8655, '127.0.0.1', () => console.log('up'));
