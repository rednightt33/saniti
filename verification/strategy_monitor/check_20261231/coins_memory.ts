/* How many coins the asset-indicator-worker holds under the heap of its Dockerfile, on the real published files and Redis-Assets (ERRORS M1924): the coins it reads, and more of them under other names. Sixty rows of the Setups table stand on
   them, the most the table holds. Reads only. node --max-old-space-size=256 --single-threaded-gc --expose-gc ... coins_memory.ts <coins>     (entry_open.py runs it on orc-test-runner)
   Says the heap kept after the collector ran, the most it held at any 50 ms, and dies as the service would. */
import '@edge-lab';
import fs from 'node:fs';
import { Redis } from '../../../apps/alert-worker/src/redis.ts';
import { loadConfig } from '../../../apps/asset-indicator-worker/src/config.ts';
import { AssetFiles } from '../../../apps/asset-indicator-worker/src/files.ts';
import { glance, readLive, withContract } from '../../../apps/asset-indicator-worker/src/live.ts';
import { Room } from '../../../apps/asset-indicator-worker/src/room.ts';
import { Setups } from '../../../apps/asset-indicator-worker/src/setups.ts';
const N = Number(process.argv[2]), cfg = loadConfig(), files = new AssetFiles({ url: cfg.terminalUrl, proxyKey: cfg.proxyKey, fileOrigin: cfg.fileOrigin }), redis = new Redis(cfg.redisUrl, 60_000), real = await withContract(redis, await files.tickers()), of = new Map<string, string>();
const names = Array.from({ length: N }, (_, i) => { const t = real[i % real.length], name = i < real.length ? t : `CRYPTO:X${i}`; of.set(name, t); return name });
const room = new Room({ tickers: async () => names, files: (t, have) => files.read(of.get(t)!, have), live: t => readLive(redis, of.get(t)!), glance: L => glance(redis, L.map(t => of.get(t)!)) }, 300_000), S = new Setups(room), heap = () => Math.round(process.memoryUsage().heapUsed / 1048576);
let most = 0; const watch = setInterval(() => { most = Math.max(most, heap()) }, 50), t0 = Date.now(); await room.tick(); (global as any).gc?.(); const alone = heap();
const R = JSON.parse(fs.readFileSync('/job/rules.json', 'utf8')), rules = Array.from({ length: 15 }, (_, i) => ({ ...R[i % R.length], id: `r${i}`, coins: [0, 1, 2, 3].map(k => names[(i * 4 + k) % N]) }));
const x = await S.exchange({ rules, trades: [], since: Math.floor(Date.now() / 1000) - 3 * 86400 }) as any; most = Math.max(most, heap()); (global as any).gc?.();
clearInterval(watch); console.log('MEMORY', JSON.stringify({ coins: room.coins.size, real: real.length, candles: [...room.coins.values()].slice(0, real.length).reduce((n, c) => n + [...c.frames.values()].reduce((m, f) => m + f.bars.t.length, 0), 0), kept_mb: alone, with_rows_mb: heap(), most_mb: most, rows: x.rows.length, errors: Object.keys(x.errors).length, s: Math.round((Date.now() - t0) / 1000), rss_mb: Math.round(process.memoryUsage().rss / 1048576) })); process.exit(0);
