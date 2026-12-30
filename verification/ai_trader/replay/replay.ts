/* What it would take EDGE to replay every entry rule of the AI traders on all stored candles, and what kinds of condition they hold. Reads published files and strategies.json beside it; writes nothing.
   Run beside asset-indicator-worker's package.json (replay_job.py): node … replay.ts <coin,coin> */
import '@edge-lab';
import fs from 'node:fs';
import { Rows } from '../edge-bff/terminal/src/data/derivativeRows.ts';
import { all, alarmOf, others, placeOf, PRICE, rings } from './src/alarm.ts';
import type { Past } from './src/alarm.ts';
import { DAY, TF_S, WINDOW_DAYS, windowOf } from './src/bars.ts';
import { itemOf } from './src/catalog.ts';
import { compute, yearBarsOf } from './src/compute.ts';
import { AssetFiles } from './src/files.ts';
import { framesFor } from './src/past.ts';
import { pastOf, reachOf, SETTLE } from './src/room.ts';

const S: any[] = JSON.parse(fs.readFileSync('strategies.json', 'utf8')), coins = process.argv[2].split(','), only = (process.argv[3] ?? '').split(',').filter(Boolean); let bytes = 0;
const files = new AssetFiles({ url: process.env.TERMINAL_URL!.replace(/\/+$/, ''), proxyKey: process.env.TERMINAL_PROXY_KEY!, fileOrigin: process.env.INDICATOR_FILE_ORIGIN!, fetch: (async (u: any, i: any) => { let r!: Response; for (let n = 0; ; n++) try { r = await fetch(u, i); break } catch (e) { if (n === 3) throw e; console.log('AGAIN', (e as any).cause?.message); await new Promise(ok => setTimeout(ok, 1000 * (n + 1))) } bytes += Number(r.headers.get('content-length') ?? 0); return r }) as any });
const cpu = () => { const c = process.cpuUsage(); return (c.user + c.system) / 1e6 }, mb = () => Math.round(process.memoryUsage().rss / 1048576), START = Date.UTC(2019, 11, 1) / 1000;
const rules = S.map(s => ({ ...s, a: alarmOf({ id: String(s.strategy_id), tickers: s.entry.coins ?? null, timeframe: s.entry.timeframe, match: s.entry.match ?? 'all', conditions: s.entry.conditions, ...(s.entry.setup ? { setup: s.entry.setup } : {}) }) }));
for (const r of rules) if (typeof r.a === 'string') console.log('UNREADABLE', r.trader, r.name, r.a);
const good = rules.filter(r => typeof r.a !== 'string');
async function load(ticker: string, tf: string, keys: string[]): Promise<{ past: Past; bars: any; from: number } | null> {
  const lead = (f: string) => Math.max(SETTLE * TF_S[f], WINDOW_DAYS * DAY), day = (t: number) => new Date(t * 1000).toISOString().slice(0, 10), usual = await files.read(ticker, '', framesFor(tf, keys)); if (!usual) return null;
  const reach = reachOf(usual, tf)?.from ?? START, start = Math.max(START, reach), p = tf === '1h' || tf === '4h' ? (await files.read(ticker, '', framesFor(tf, keys), f => ({ since: day(start - lead(f)) })))! : usual;
  const bars = p.bars[tf], docs = p.contract?.docs[tf] ?? [], s = TF_S[tf]; let contract: any = null; const items = keys.map(k => itemOf(k)!);
  if (docs.length && items.some(x => x.source === 'contract')) { const rows = new Rows(s), end = Math.max(...docs.map((d: any) => (d.t.at(-1) ?? -Infinity) + s)); for (const d of docs) rows.addFile(d); const whole = bars.t.filter(t => t + s <= end), pad = new Array(bars.t.length - whole.length).fill(null); contract = { ...Object.fromEntries(Object.entries(rows.on(whole, false)).map(([k, v]) => [k, [...v as any[], ...pad]])), step: s, lsBefore: [] } }
  const values = new Map<string, any>(); compute({ tf, bars, contract, frames: p.bars, yearBars: p.yearBars[tf] ?? yearBarsOf(s) }, items, (x, v) => { values.set(x.key, v) }); let from = bars.t.length - pastOf(p, tf); while (from < bars.t.length && bars.t[from] < start) from++; return { past: { tf, bars, values, from, n: windowOf(tf) }, bars, from };
}
const WHEN: number[] = [];                                    // when the last trades went in
function trades(s: any, b: any, at: number[]): number[] {
  const e = s.entry, sec = TF_S[e.timeframe], idx = new Map<number, number>(b.t.map((t: number, i: number) => [t, i])), hold = Math.max(1, Math.round((s.hold_hours ?? 48) * 3600 / sec)), up = e.side === 'long' ? 1 : -1, out: number[] = []; let free = 0; WHEN.length = 0;
  const atr: number[] = []; b.c.forEach((_: number, i: number) => { const tr = i ? Math.max(b.h[i] - b.l[i], Math.abs(b.h[i] - b.c[i - 1]), Math.abs(b.l[i] - b.c[i - 1])) : b.h[i] - b.l[i]; atr.push(i ? (atr[i - 1] * 13 + tr) / 14 : tr) });
  for (const close of at) { const i = idx.get(close); if (i === undefined || i < free && e.one_at_a_time) continue; const p = b.o[i], stop = p - up * (e.stop_atr ?? 2.5) * atr[i - 1], goal = p + up * (e.target_atr ?? 3) * atr[i - 1]; let x: number | null = null, j = i;
    for (; j < Math.min(b.t.length, i + hold); j++) { if (up > 0 ? b.l[j] <= stop : b.h[j] >= stop) { x = up > 0 ? Math.min(stop, b.o[j]) : Math.max(stop, b.o[j]); break } if (up > 0 ? b.h[j] >= goal : b.l[j] <= goal) { x = goal; break } } if (x === null) { if (i + hold > b.t.length) continue; x = b.c[i + hold - 1]; j = i + hold - 1 } out.push(up * 100 * (x! - p) / p - .2); WHEN.push(close); free = j }
  return out;
}
const t0 = Date.now(), c0 = cpu(); let runs = 0, peak = 0, signals = 0;
for (const coin of coins) for (const tf of ['15m', '1h', '4h']) {
  if (only.length && !only.includes(tf)) continue; const mine = good.filter(r => (r.a as any).timeframe === tf && (!(r.a as any).tickers || (r.a as any).tickers.includes(coin))); if (!mine.length) continue;
  const need = new Map<string, Set<string>>(); for (const r of mine) for (const c of all(r.a as any)) { const p = placeOf(r.a as any, c, coin), put = (t: string, k: string) => { const q = `${t}|${p.tf}`; if (!need.has(q)) need.set(q, new Set()); if (k !== PRICE) need.get(q)!.add(k) }; put(p.ticker, c.indicator); if (c.than) put(c.than.ticker ?? p.ticker, c.than.indicator) } if (!need.has(`${coin}|${tf}`)) need.set(`${coin}|${tf}`, new Set());
  const w = Date.now(), c1 = cpu(), b1 = bytes, held = new Map<string, any>(); for (const [k, set] of need) { const [t, f] = k.split('|'); held.set(k, await load(t, f, [...set])); peak = Math.max(peak, mb()) } const c2 = cpu(), own = held.get(`${coin}|${tf}`); let n = 0;
  for (const r of mine) { const a = r.a as any, of = all(a).map(c => { const p = placeOf(a, c, coin), q = held.get(`${p.ticker}|${p.tf}`)?.past; if (!q) return null; return c.than?.ticker ? { ...q, than: held.get(`${c.than.ticker}|${p.tf}`)?.past } : q }); if (of.some(q => !q)) { console.log('NO PAST', r.trader, r.name, coin); continue }
    const c3 = cpu(), got = rings(a, own.bars, of as Past[], own.from, 0), T = trades(r, own.bars, got.at), W = T.filter(v => v > 0), L = T.filter(v => v <= 0), sum = (v: number[]) => v.reduce((x, y) => x + y, 0); if (process.env.TRADES) console.log('TRADES', JSON.stringify([r.trader, r.name, r.version, coin.slice(7), got.since, T.map((v, i) => [WHEN[i] / 3600, +v.toFixed(3)])])); runs++; n++; signals += got.at.length; const took = cpu() - c3;
    console.log('RULE', r.trader, r.name, coin.slice(7), tf, `signals ${got.at.length} trades ${T.length} won ${T.length ? (100 * W.length / T.length).toFixed(1) : '-'} avg ${T.length ? (sum(T) / T.length).toFixed(2) : '-'} pf ${L.length ? (sum(W) / -sum(L)).toFixed(2) : '-'} cpu ${took.toFixed(2)} s`, 'since', got.since ? new Date(got.since * 1000).toISOString().slice(0, 10) : 'never') }
  peak = Math.max(peak, mb()); console.log('GROUP', coin, tf, `${n} rules, ${own.bars.t.length} candles, ${[...need.values()].reduce((a, s) => a + s.size, 0)} indicators, read and computed ${(c2 - c1).toFixed(1)} s cpu, rules ${(cpu() - c2).toFixed(1)} s cpu, ${((Date.now() - w) / 1000).toFixed(1)} s, ${((bytes - b1) / 1e6).toFixed(1)} MB, rss ${mb()} MB`);
}
console.log('TOTAL', JSON.stringify({ runs, signals, cpu_s: +(cpu() - c0).toFixed(1), wall_s: +((Date.now() - t0) / 1000).toFixed(1), mb: +(bytes / 1e6).toFixed(1), peak_rss: peak }));
