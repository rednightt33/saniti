/* One thread of the calculation of a share's own indicators (own.ts): the figures of each stock that have no file yet, on all its daily bars and the broker days there are, by the Terminal's functions. Apart from calc-thread.ts, whose code gives every other
   figure its name (engine.ts): an indicator added here has nothing else worked out again. */
import crypto from 'node:crypto';
import { parentPort, workerData } from 'node:worker_threads';
import '@edge-lab';
import { materialize, tradeDaysOf, type SnapshotDesc } from '../../screener-worker/src/snapshot.ts';
import { brokerRowsOf } from '../../screener-worker/src/broker.ts';
import { tickerCalc, type ResolvedSeries, type TickerBars } from '../../edge-bff/screener/src/core/metrics.ts';
import type { BrokerRowsLike } from '../../edge-bff/screener/src/core/flowmetrics.ts';
import { lotFactor, type LotStep } from '../../edge-bff/shared/price-basis.ts';
import { bindOwn, knownFrom, ownRef } from '../../edge-bff/shared/own-bar.ts';
import type { StockDone } from './calc-thread.ts';
import { barOf, compute, NEVER, type SeriesDef } from './calc.ts';
import { WITHIN } from './keys.ts';
import { stockPath, stockWhole, writeStock } from './table.ts';

export interface OwnInput { desc: SnapshotDesc; stocks: number[]; next: Int32Array; dir: string; series: SeriesDef[]; base: string; /** where the lots of a stock's broker rows change their basis (page-pnl.ts `lotSteps`) */ steps: Record<string, LotStep[]> }
const { desc, stocks, next, dir, series, base, steps } = workerData as OwnInput, E = desc.data.evaluation_date, w = desc.data.broker_window, bound = series.map(bindOwn), wide = bound.reduce((n, b) => n + b.width, 0), classes = JSON.stringify(Object.entries(desc.brokerClasses ?? {}).sort());
/** the rows with their lots in the shares of the published prices, as the chart and the alerts read them (ERRORS M1964: a rights issue of 5 % read as everybody at a loss) */
function onBasis(r: BrokerRowsLike, at: readonly LotStep[] | undefined): BrokerRowsLike { if (!at?.length) return r; const f = lotFactor(at), F = r.dates.map(d => f(d)); return F.every(x => x === 1) ? r : { ...r, BL: Float64Array.from(r.BL as ArrayLike<number>, (x, k) => x * F[r.D[k]]), SL: Float64Array.from(r.SL as ArrayLike<number>, (x, k) => x * F[r.D[k]]) } as BrokerRowsLike }
const put = (h: crypto.Hash, a: ArrayBufferView) => h.update(new Uint8Array(a.buffer as ArrayBuffer, a.byteOffset, a.byteLength));
for (;;) {
  const k = Atomics.add(next, 0, 1); if (k >= stocks.length) break; const j = stocks[k], ticker = desc.tickers[j], t0 = performance.now(), b = materialize(desc, j), rows = w?.first ? onBasis(brokerRowsOf(desc.broker, j, w.first, w.last) as unknown as BrokerRowsLike, steps[ticker]) : undefined, trade = desc.trade?.dates.length ? tradeDaysOf(desc.trade, j) : undefined;
  const h = crypto.createHash('sha256').update(base).update(E).update(classes), at = [desc.offsets[j], desc.offsets[j + 1]] as const; for (const c of [desc.O, desc.H, desc.L, desc.C, desc.V]) put(h, c.subarray(...at)); for (let i = at[0]; i < at[1]; i++) h.update(desc.dates[desc.T[i]]);
  if (rows) { h.update(rows.brokers.join()).update(rows.dates.join()); for (const c of ['D', 'B', 'I', 'M', 'BV', 'SV', 'BL', 'SL'] as const) put(h, rows[c] as never) } if (trade) { h.update(trade.dates.join()); for (const c of ['bv', 'sv'] as const) put(h, Float64Array.from(trade[c] as ArrayLike<number>)) }
  // the last day that has both: what reads the brokers and HAKA/HAKI is told of a day whose two files are there, as its alerts are; what reads the brokers alone, of their last day
  const traded = new Set<string>(); if (rows) for (let i = 0; i < rows.rows; i++) traded.add(rows.dates[rows.D[i]]); const both = new Set(trade?.dates.filter((d: string) => traded.has(d)) ?? []), day = barOf(b.dates, E), full = both.size ? barOf(b.dates, E, both) : -1, told = traded.size ? barOf(b.dates, E, traded) : -1, sig = h.digest('hex').slice(0, 16), f = stockPath(dir, 'own', ticker, sig), reused = stockWhole(f, wide, 0);
  if (!reused) { const t = tickerCalc({ ...b, flow: { first: w?.first ?? null, last: w?.last ?? null, rows: () => rows, classification: desc.brokerClasses ?? {}, ...(trade ? { trade: () => trade } : {}) } } as unknown as TickerBars), out = new Float32Array(wide), read = (r: ResolvedSeries) => r.full(t); let o = 0; for (const x of bound) { const at = x.def.group === 'tech' ? day : x.def.group === 'flow' ? told : full; compute(x, t, read, at, out, o); /* an event is asked of any of the last days: one that is found is told, and that there was none only where all of them are known (EXEC UD1146: a band over an absorption is known on some twenty of the days there are) */ if (!x.num && knownFrom(ownRef(x.def)!, t) > at - WITHIN + 1) for (let q = o; q < o + x.width; q++) if (out[q] === NEVER) out[q] = NaN; o += x.width } writeStock(f, out, [], []) }
  parentPort!.postMessage({ type: 'stock', done: [{ ticker, group: 'own', sig, ms: performance.now() - t0, reused, ...(full >= 0 ? { last: b.dates[full] } : {}) }] as StockDone[] });
}
parentPort!.postMessage({ type: 'end', rss: process.memoryUsage().rss });
