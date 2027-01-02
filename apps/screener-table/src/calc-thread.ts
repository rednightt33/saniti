/* One thread of the calculation (build.ts starts several on the same shared arrays): takes the next stock until none is
   left, computes the groups whose signature has no file yet, writes them. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import { parentPort, workerData } from 'node:worker_threads';
import '@edge-lab';
import { materialize, tradeDaysOf, type SnapshotDesc } from '../../screener-worker/src/snapshot.ts';
import { FrameView, type FrameDesc } from '../../screener-worker/src/intraday.ts';
import { brokerRowsOf } from '../../screener-worker/src/broker.ts';
import { Calc } from '../../edge-bff/backtest/src/core/conditions.ts';
import { frameSet } from '../../edge-bff/backtest/src/core/frames.ts';
import { DAILY } from '../../edge-bff/backtest/src/core/timekey.ts';
import type { BrokerRowsLike } from '../../edge-bff/screener/src/core/flowmetrics.ts';
import { BASE_DAYS, bindFrames, contextOf, newest } from './build.ts';
import { bindAll, brokerBlock, brokersOf, barOf, lendable, reader, stockBlock, type Lent, type SeriesDef, type StockInput } from './calc.ts';
import type { LotStep } from '../../edge-bff/shared/price-basis.ts';
import { NOBODY } from './keys.ts';
import { onBasis } from './lots.ts';
import { stockPath, stockWhole, writeStock, type GroupName } from './table.ts';

export interface ThreadInput { desc: SnapshotDesc; stocks: number[]; next: Int32Array; dir: string; series: SeriesDef[]; past: SeriesDef[]; base: string; frames: FrameDesc[]; /** where the lots of a stock's broker rows change their basis */ steps: Record<string, LotStep[]> }
export interface StockDone { ticker: string; group: GroupName; sig: string; ms: number; reused: boolean; /** the last day of the stock's own data in the group, where it may differ from the prices' */ last?: string }
const { desc, stocks, next, dir, series, past, base, frames, steps } = workerData as ThreadInput, E = desc.data.evaluation_date, short0 = newest(desc, BASE_DAYS), w = short0.data.broker_window, all = desc.data.broker_window;
const bound = [...bindAll(series, contextOf(short0)).bound, ...bindAll(past, contextOf(desc)).bound];
const of = (g: string, broker: boolean) => bound.filter(b => b.def.group === g && !!b.def.broker === broker), T = of('tech', false), F = of('flow', false), B = of('flow', true), M = of('mtf', false), X = of('trade', false), P = of('past', false), BOTH = lendable(P);
const views = new Map(frames.map(f => [f.timeframe, new FrameView(f, base)])), market = materialize(desc, desc.index).dates;
const put = (h: crypto.Hash, a: ArrayBufferView) => h.update(new Uint8Array(a.buffer as ArrayBuffer, a.byteOffset, a.byteLength)), hash = () => crypto.createHash('sha256').update(base), sig = (h: crypto.Hash) => h.digest('hex').slice(0, 16);
/** the bars of ticker j up to the last on or before `to`, as a hash reads them */
function bars(h: crypto.Hash, j: number, to: string | null): void { const a = desc.offsets[j], b = desc.offsets[j + 1]; let e = b; if (to !== null) while (e > a && desc.dates[desc.T[e - 1]] > to) e--; for (const c of [desc.O, desc.H, desc.L, desc.C, desc.V]) put(h, c.subarray(a, e)); for (let i = a; i < e; i++) h.update(desc.dates[desc.T[i]]) }
/** a stock's candles of a shorter timeframe, as a hash reads them */
function candles(h: crypto.Hash, f: FrameDesc, q: number): void { if (q < 0) return; const [a, e] = [f.offsets[q], f.offsets[q + 1]]; for (const c of [f.O, f.H, f.L, f.C, f.V]) put(h, c.subarray(a, e)); for (let i = a; i < e; i++) h.update(f.dates[f.T[i]]) }
const ihsg = (() => { const h = crypto.createHash('sha256'); bars(h, desc.index, null); return h.digest('hex') })(), classes = JSON.stringify(Object.entries(desc.brokerClasses ?? {}).sort());
const short = bindFrames(desc, frames, base).map(x => { const h = crypto.createHash('sha256'); candles(h, x.view.desc, x.view.desc.index); return { ...x, ihsg: h.digest('hex') } });

const wide = (xs: readonly { width: number }[]) => xs.reduce((a, b) => a + b.width, 0), plainOf: Record<string, number> = { tech: wide(T), flow: wide(F), mtf: wide(M), trade: wide(X), past: wide(P), ...Object.fromEntries(short.map(x => [`tech-${x.tf}`, wide(x.bound)])) }, floats = (g: GroupName): [number, number] => [plainOf[g], g === 'flow' ? wide(B) : 0];
for (;;) {
  const k = Atomics.add(next, 0, 1); if (k >= stocks.length) break; const j = stocks[k], ticker = desc.tickers[j], b = materialize(desc, j), t0 = performance.now(), done: StockDone[] = [];
  const rowsNow = onBasis(brokerRowsOf(desc.broker, j, w?.first ?? null, w?.last ?? null) as unknown as BrokerRowsLike, steps[ticker]), trade = desc.trade?.dates.length ? desc.trade : null;
  const input: StockInput = { bars: b, rows: () => rowsNow, flow: { first: w?.first ?? null, last: w?.last ?? null, classification: desc.brokerClasses ?? {}, ...(trade ? { trade: () => tradeDaysOf(trade, j), tradeWindow: { first: trade.dates[0], last: trade.dates[trade.dates.length - 1] } } : {}) } as any };
  const make = (group: GroupName, s: string, work: () => [Float32Array, string[], Float32Array[]], last?: string) => { const f = stockPath(dir, group, ticker, s), t1 = performance.now(), reused = stockWhole(f, ...floats(group)); if (!reused) writeStock(f, ...work()); done.push({ ticker, group, sig: s, ms: performance.now() - t1, reused, ...(last ? { last } : {}) }) };
  { const h = hash().update('tech').update(ihsg).update(E); bars(h, j, null); make('tech', sig(h), () => [stockBlock(T, input, barOf(b.dates, E)), [], []]) }
  // the price figures of each shorter timeframe; a stock without a candle of it has none
  for (const x of short) { const v = x.view.view(ticker); if (!v?.dates.length) continue; const g = `tech-${x.tf}` as GroupName, h = hash().update(g).update(E).update(x.ihsg); candles(h, x.view.desc, x.view.desc.tickers.indexOf(ticker)); make(g, sig(h), () => [stockBlock(x.bound, { ...input, bars: v }, barOf(v.dates, E)), [], []], v.dates[barOf(v.dates, E)]?.slice(0, 10)) }
  if (frames.length) {
    const h = hash().update('mtf').update(E); bars(h, j, null); for (const f of frames) { h.update(`${f.timeframe} ${f.index < 0 ? '' : f.dates[f.dates.length - 1]}`); candles(h, f, f.tickers.indexOf(ticker)) }
    make('mtf', sig(h), () => { const read = frameSet(DAILY, b.dates, market, tf => { const v = views.get(tf)?.view(ticker); return v && v.dates.length ? { keys: v.dates, calc: new Calc(v.bars, undefined, { dates: v.dates as string[] }) } : null }); return [stockBlock(M, { ...input, frames: read }, barOf(b.dates, E)), [], []] });
  }
  // the days the comparisons with a stock's own past read; what the two groups both need is worked out over them, once
  const wideRows = all?.first && P.length ? onBasis(brokerRowsOf(desc.broker, j, all.first, all.last) as unknown as BrokerRowsLike, steps[ticker]) : null, wideIn = wideRows && { ...input, rows: () => wideRows, flow: { ...input.flow, first: all!.first, last: all!.last } } as StockInput;
  let long: ReturnType<typeof reader> | null = null; const lent: Lent | undefined = wideIn ? { keys: BOTH, full: r => (long ??= reader(wideIn, wideIn.rows)).full(r) } : undefined;
  if (w?.first) {
    const h = hash().update('flow').update(`${w.first} ${w.last} ${w.sessions}`).update(classes); bars(h, j, w.last); h.update(rowsNow.brokers.join()).update(rowsNow.dates.join()); for (const c of ['D', 'B', 'I', 'M', 'BV', 'SV', 'BL', 'SL', 'BF', 'SF'] as const) put(h, rowsNow[c] as any);
    make('flow', sig(h), () => { const days = new Set<string>(); for (let i = 0; i < rowsNow.rows; i++) days.add(rowsNow.dates[rowsNow.D[i]]); const at = barOf(b.dates, E, days), who = [NOBODY, ...brokersOf(rowsNow)]; return [stockBlock(F, input, at, true, lent), who, who.map(c => brokerBlock(B, input, rowsNow, c, at))] }, rowsNow.rows ? rowsNow.dates[Array.from(rowsNow.D).reduce((a: number, d: number) => Math.max(a, d), 0)] : undefined);
  }
  // against its own past: broker figures alone, on more days than the others read, so a file of its own
  if (wideRows && wideIn) { const rows = wideRows, h = hash().update('past').update(`${all!.first} ${all!.last} ${all!.sessions}`).update(classes); bars(h, j, all!.last); h.update(rows.brokers.join()).update(rows.dates.join()); for (const c of ['D', 'B', 'I', 'M', 'BV', 'SV', 'BL', 'SL', 'BF', 'SF'] as const) put(h, rows[c] as any);
    make('past', sig(h), () => { const days = new Set<string>(); for (let i = 0; i < rows.rows; i++) days.add(rows.dates[rows.D[i]]); return [stockBlock(P, wideIn, barOf(b.dates, E, days), true, lent), [], []] }) }
  if (trade) { const d = tradeDaysOf(trade, j), h = hash().update('trade').update(trade.dates.join()); bars(h, j, trade.dates[trade.dates.length - 1]); if (d) for (const c of ['bv', 'sv', 'bl', 'sl', 'bf', 'sf'] as const) put(h, Float64Array.from(d[c])); if (d) h.update(d.dates.join()); make('trade', sig(h), () => [stockBlock(X, input, barOf(b.dates, E, d?.dates ?? [])), [], []]) }
  parentPort!.postMessage({ type: 'stock', done, ms: performance.now() - t0 });
}
parentPort!.postMessage({ type: 'end', rss: process.memoryUsage().rss });
