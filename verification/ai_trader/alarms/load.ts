/* What ten AI traders with ten full alarms each cost the service, and one rehearsal (11 made-up coins). Run as service.ts. 2026-12-28, a sandbox: 5.4 ms a question of 100 alarms, 2.0 s of processor a rehearsal of five conditions on 5m, 0.25 s on 1h */
import '@edge-lab';
import * as F from '../../../apps/asset-indicator-worker/tests/fakes.ts';
import { Redis } from '../../../apps/alert-worker/src/redis.ts';
import { AssetFiles } from '../../../apps/asset-indicator-worker/src/files.ts';
import { glance, readLive, withContract } from '../../../apps/asset-indicator-worker/src/live.ts';
import { Room } from '../../../apps/asset-indicator-worker/src/room.ts';
import { alarmOf } from '../../../apps/asset-indicator-worker/src/alarm.ts';
const DAY = 86400, days = 45, end = F.START + (days - 2) * DAY, T = end + 14 * 3600, five = F.walk(11, days * 288), made = F.contractOf(five, 12);
const markets: any[] = Array.from({ length: 11 }, (_, k) => ({ ticker: 'CRYPTO:C' + k, five, contract: made, published: end })), r = { h: Object.assign({}, ...markets.map(m => F.hashes(m, T + 90, {}))), mode: 'ok' as const };
const up = await F.upstream(markets, { stamp: 'g1' }), rd = await F.fakeRedis(r as any), redis = new Redis(rd.url, 60000), files = new AssetFiles({ url: up.url, proxyKey: F.KEY, fileOrigin: up.url }), room = new Room({ tickers: async () => withContract(redis, await files.tickers()), files: (t, h) => files.read(t, h), live: t => readLive(redis, t, T + 90), glance: ts => glance(redis, ts, T + 90) }, 300_000);
let c = process.cpuUsage(), t = Date.now(); await room.tick((T + 90) * 1000); const ms = (u: any) => ((u.user + u.system) / 1000).toFixed(0); console.log('11 coins, all timeframes', ms(process.cpuUsage(c)), 'ms cpu', Date.now() - t, 'ms;', [...room.coins.values()].filter(x => x.frames.size === 5).length, 'coins');
const cd = (indicator: string, output: string, compare: string, op: string, level: number | null) => ({ indicator, output, compare, op, level });
const five5 = [cd('dv_cvd_futures', 'delta', 'sd', 'below', -2), cd('dv_open_interest', 'oi', 'average', 'below', null), cd('dv_liquidations', 'long', 'percentile', 'below', 3), cd('rsi', 'rsi', 'value', 'below', 40), cd('macd', 'macd', 'average', 'above', null)];
const alarms = Array.from({ length: 100 }, (_, i) => alarmOf({ id: String(i), tickers: null, timeframe: '5m', match: 'all', conditions: five5 }) as any);
room.check(alarms); c = process.cpuUsage(); for (let i = 0; i < 20; i++) room.check(alarms); const one = Number(ms(process.cpuUsage(c))) / 20; console.log('100 alarms of 5 conditions on 11 coins:', one.toFixed(1), 'ms a question, every 10 s =', (100 * one / 10_000).toFixed(3), '% of a processor');
for (const tf of ['5m', '1h']) { c = process.cpuUsage(); t = Date.now(); const p = await room.rehearse({ ...alarms[0], timeframe: tf }, 14400); console.log('a rehearsal,', tf, ms(process.cpuUsage(c)), 'ms cpu,', Date.now() - t, 'ms;', p.days, 'days', p.calls, 'calls') }
global.gc?.(); console.log('rss', Math.round(process.memoryUsage().rss / 1048576), 'MB'); process.exit(0);
