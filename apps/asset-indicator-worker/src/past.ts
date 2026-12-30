/* The published past of one coin in one timeframe as CSV, for a test of an idea on years instead of the weeks a sheet keeps. Run as a process of its own (server.ts `past`): what it
   takes is given back when it ends, and the sheets and the alarms never wait for it. The files are those of a chart: 5m and 15m of months, 1h of up to two years, 4h of six, 1D of all there is.
   With a day it begins on, the older files too, as far back as price and contract are both there: every byte that leaves Railway is paid, so they are read when they are asked for.
   They end with the last published day; what came since is in /v1/history.   node … src/past.ts CRYPTO:BTC 1h rsi,dv_trap 1577836800 2023-12-31   (the first candle in seconds, server.ts) */
import '@edge-lab';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';
import zlib from 'node:zlib';
import { Rows } from '../../edge-bff/terminal/src/data/derivativeRows.ts';
import { DAY, TF_S, WINDOW_DAYS } from './bars.ts';
import { itemOf } from './catalog.ts';
import type { Item } from './catalog.ts';
import { compute, yearBarsOf } from './compute.ts';
import type { Input, Values } from './compute.ts';
import { loadConfig } from './config.ts';
import { AssetFiles } from './files.ts';
import type { Published } from './files.ts';
import { sig } from './read.ts';
import { pastOf, SETTLE } from './room.ts';

const PART = 500;
/** seconds read before the first candle that is given: what a formula takes to settle, and the 30 days a ratio is held against */
const leadOf = (tf: string) => Math.max(SETTLE * TF_S[tf], WINDOW_DAYS * DAY), dayOf = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);
/** what the formulas read of a publication: its candles, and the contract's rows beside them where one of `items` is of the contract */
export function pastInput(p: Published, tf: string, items: readonly Item[]): Input {
  const bars = p.bars[tf], docs = p.contract?.docs[tf] ?? [], s = TF_S[tf]; let contract: any = null;
  if (docs.length && items.some(x => x.source === 'contract')) {
    const rows = new Rows(s), end = Math.max(...docs.map(d => (d.t.at(-1) ?? -Infinity) + s)); for (const d of docs) rows.addFile(d);
    const whole = bars.t.filter(t => t + s <= end), pad = new Array(bars.t.length - whole.length).fill(null); contract = { ...Object.fromEntries(Object.entries(rows.on(whole, false)).map(([k, v]) => [k, [...v as any[], ...pad]])), step: s, lsBefore: [] };
  }
  return { tf, bars, contract, frames: p.bars, yearBars: p.yearBars[tf] ?? yearBarsOf(s) };
}
/** the days to read of each timeframe for a past that begins at `since` */
export const spanFrom = (since: number, until = '') => (tf: string) => ({ since: dayOf(since - leadOf(tf)), ...(until ? { until } : {}) });
/** the lines of the CSV, in parts: the time of a candle's open (UTC), its prices and the values at its close. An output known only a day later is not in it, and where the coin is older than its files the first
    SETTLE candles are left out (room.ts `history`) */
export function* pastCsv(p: Published, tf: string, keys: readonly string[], since: number | null = null, end = Infinity): Generator<string> {
  const items = keys.map(k => itemOf(k)!), bars = p.bars[tf], input = pastInput(p, tf, items);
  // the values of an indicator are let go when its columns are taken: as plain numbers (NaN: none) seven years of every indicator take a third of the memory they took as lists
  const outs: { name: string; v: Float64Array }[] = [], take = (x: Item, v: Values) => { for (const o of x.outs) if (!o.late && v[o.k]) outs.push({ name: `${x.key}.${o.k}`, v: Float64Array.from(v[o.k], y => y ?? NaN) }) };
  const { failed } = compute(input, items, take); if (failed.length) throw new Error(failed.map(f => `${f.key}: ${f.error}`).join('; '));
  yield ['time', 'open', 'high', 'low', 'close', 'volume', ...outs.map(o => o.name)].join() + '\n'; let part = '';
  let first = bars.t.length - pastOf(p, tf); while (since !== null && first < bars.t.length && bars.t[first] < since) first++;
  for (let i = first; i < bars.t.length && bars.t[i] < end; i++) {
    part += [new Date(bars.t[i] * 1000).toISOString().slice(0, 19) + 'Z', bars.o[i], bars.h[i], bars.l[i], bars.c[i], sig(bars.v[i]), ...outs.map(({ v }) => Number.isFinite(v[i]) ? sig(v[i]) : '')].join() + '\n';
    if (i % PART === PART - 1) { yield part; part = '' }
  }
  if (part) yield part;
}
/** the timeframes to read for it: its own, those an indicator of it reads beside it, and the day, which says how old the coin is */
export const framesFor = (tf: string, keys: readonly string[]) => [...new Set([tf, ...keys.flatMap(k => itemOf(k)!.mtf).map(x => x === 'daily' ? '1D' : x), '1D'])].filter(x => x in TF_S);

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [ticker, tf, names = '', from = '', to = ''] = process.argv.slice(2), keys = names.split(',').filter(Boolean), cfg = loadConfig(), since = from ? Number(from) : null, end = to ? Date.parse(`${to}T00:00:00Z`) / 1000 + DAY : Infinity;
  try {
    const p = (await new AssetFiles({ url: cfg.terminalUrl, proxyKey: cfg.proxyKey, fileOrigin: cfg.fileOrigin }).read(ticker, '', framesFor(tf, keys), since === null ? undefined : spanFrom(since, to)))!;
    await pipeline(pastCsv(p, tf, keys, since, end), zlib.createGzip(), process.stdout);        // a third of the size: every byte that leaves Railway is paid
  } catch (e) { process.stderr.write((e as Error).message); process.exitCode = 1 }
}
