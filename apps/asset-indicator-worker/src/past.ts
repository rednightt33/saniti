/* The whole published past of one coin in one timeframe as CSV, for a test of an idea on years instead of the weeks a sheet keeps. Run as a process of its own (server.ts `past`): what it
   takes is given back when it ends, and the sheets and the alarms never wait for it. The files are those of a chart: 5m and 15m of months, 1h of up to two years, 4h and 1D of all there is.
   They end with the last published day; what came since is in /v1/history.   node … src/past.ts CRYPTO:BTC 1h rsi,dv_trap */
import '@edge-lab';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';
import zlib from 'node:zlib';
import { Rows } from '../../edge-bff/terminal/src/data/derivativeRows.ts';
import { TF_S } from './bars.ts';
import { itemOf } from './catalog.ts';
import { compute, yearBarsOf } from './compute.ts';
import { loadConfig } from './config.ts';
import { AssetFiles } from './files.ts';
import type { Published } from './files.ts';
import { sig } from './read.ts';
import { pastOf } from './room.ts';

const PART = 500;
/** the lines of the CSV, in parts: the time of a candle's open (UTC), its prices and the values at its close. An output known only a day later is not in it, and where the coin is older than its files the first
    SETTLE candles are left out (room.ts `history`) */
export function* pastCsv(p: Published, tf: string, keys: readonly string[]): Generator<string> {
  const items = keys.map(k => itemOf(k)!), bars = p.bars[tf], docs = p.contract?.docs[tf] ?? [], s = TF_S[tf]; let contract: any = null;
  if (docs.length && items.some(x => x.source === 'contract')) {
    const rows = new Rows(s), end = Math.max(...docs.map(d => (d.t.at(-1) ?? -Infinity) + s)); for (const d of docs) rows.addFile(d);
    const whole = bars.t.filter(t => t + s <= end), pad = new Array(bars.t.length - whole.length).fill(null); contract = { ...Object.fromEntries(Object.entries(rows.on(whole, false)).map(([k, v]) => [k, [...v as any[], ...pad]])), step: s, lsBefore: [] };
  }
  const got = compute({ tf, bars, contract, frames: p.bars, yearBars: p.yearBars[tf] ?? yearBarsOf(s) }, items); if (got.failed.length) throw new Error(got.failed.map(f => `${f.key}: ${f.error}`).join('; '));
  const outs = items.flatMap(x => x.outs.filter(o => !o.late && got.values.get(x.key)?.[o.k]).map(o => ({ name: `${x.key}.${o.k}`, v: got.values.get(x.key)![o.k] })))
  yield ['time', 'open', 'high', 'low', 'close', 'volume', ...outs.map(o => o.name)].join() + '\n'; let part = '';
  for (let i = bars.t.length - pastOf(p, tf); i < bars.t.length; i++) {
    part += [new Date(bars.t[i] * 1000).toISOString().slice(0, 19) + 'Z', bars.o[i], bars.h[i], bars.l[i], bars.c[i], sig(bars.v[i]), ...outs.map(({ v }) => typeof v[i] === 'number' && Number.isFinite(v[i]) ? sig(v[i]!) : '')].join() + '\n';
    if (i % PART === PART - 1) { yield part; part = '' }
  }
  if (part) yield part;
}
/** the timeframes to read for it: its own, those an indicator of it reads beside it, and the day, which says how old the coin is */
export const framesFor = (tf: string, keys: readonly string[]) => [...new Set([tf, ...keys.flatMap(k => itemOf(k)!.mtf).map(x => x === 'daily' ? '1D' : x), '1D'])].filter(x => x in TF_S);

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [ticker, tf, names = ''] = process.argv.slice(2), keys = names.split(',').filter(Boolean), cfg = loadConfig();
  try {
    const p = (await new AssetFiles({ url: cfg.terminalUrl, proxyKey: cfg.proxyKey, fileOrigin: cfg.fileOrigin }).read(ticker, '', framesFor(tf, keys)))!;
    await pipeline(pastCsv(p, tf, keys), zlib.createGzip(), process.stdout);        // a third of the size: every byte that leaves Railway is paid
  } catch (e) { process.stderr.write((e as Error).message); process.exitCode = 1 }
}
