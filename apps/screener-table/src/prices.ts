/* Every daily bar of every stock since the first published one (2018), on the disk (UD989 B and C, the user 2026-12-28: "Kita kerjakan A sampai C"): what a price did between any two days, the months of a year, and any price
   figure as it was on a past day (history.ts). Nothing of it is worked out before it is asked for, and nothing is held in memory.

     prices/bars-<n>.bin   [stock][open, high, low, close, volume][day] in Float64, the prices as they are published (adjusted for splits); NaN where a stock has no bar
     prices/bars.json      written last, by a rename: which file, its days and stocks, and the sha256 of the price file it was made from

   Made again whole when the price file is another one (a new day, a split): two seconds. A file of its own beside the table, as the broker sums are: when it cannot be made the Screener answers as before. */
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { TickerBars } from '../../edge-bff/screener/src/core/metrics.ts';
import { periodsIn, type Range } from './flows.ts';
import { together } from './wait.ts';
import { RESTART_GAP, RESTART_HORIZON } from '../../edge-bff/screener/src/core/restart.ts';

const FORM = 1, FIELDS = ['o', 'h', 'l', 'c', 'v'] as const, HEAD = { o: 0, h: 1, l: 2, c: 3, v: 4 }; export type Field = (typeof FIELDS)[number]; export const INDEX = 'IHSG';
interface Kept { form: number; sha256: string; file: string; days: string[]; stocks: string[] }
/** the price file of a publication: a column each, the stocks one after the other */
export interface PriceDoc { t: string[]; d: string[]; o: (number | null)[]; h: (number | null)[]; l: (number | null)[]; c: (number | null)[]; v: (number | null)[]; tickers: { t: string; rows: number }[] }
const readKept = (dir: string): Kept | null => { try { const x = JSON.parse(fs.readFileSync(path.join(dir, 'bars.json'), 'utf8')) as Kept; return x.form === FORM && fs.statSync(path.join(dir, x.file)).size === x.stocks.length * FIELDS.length * x.days.length * 8 ? x : null } catch { return null } };
const readAt = promisify(fs.read) as (fd: number, into: Uint8Array, at: number, size: number, from: number) => Promise<{ bytesRead: number }>, bytes = (a: Float64Array) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);

/** Brings the kept bars to the price file that is published; null when they are of it already */
export async function updateBars(dir: string, sha256: string, read: () => Promise<PriceDoc>): Promise<{ days: number; stocks: number; from: string; to: string; mb: number } | null> {
  fs.mkdirSync(dir, { recursive: true }); const old = readKept(dir); if (old?.sha256 === sha256) return null;
  const x = await read(), days = [...new Set(x.d)].sort(), at = new Map(days.map((d, k) => [d, k])), D = days.length, stocks = x.tickers.map(r => r.t); if (!D || !stocks.length) throw new Error('the price file has no rows');
  let last = 0; try { last = Math.max(0, ...fs.readdirSync(dir).map(f => Number(/^bars-(\d+)\.bin$/.exec(f)?.[1] ?? 0))) } catch { /* none yet */ } const file = `bars-${last + 1}.bin`, fd = fs.openSync(path.join(dir, file), 'w'); let r = 0;
  try {
    for (const s of x.tickers) { const b = new Float64Array(FIELDS.length * D).fill(NaN);
      for (const e = r + s.rows; r < e; r++) { if (x.t[r] !== s.t) throw new Error(`the price file's rows of ${s.t} hold ${x.t[r]}`); const p = [x.o[r], x.h[r], x.l[r], x.c[r]]; if (!p.every(y => typeof y === 'number' && Number.isFinite(y))) continue; const k = at.get(x.d[r])!; p.forEach((y, f) => { b[f * D + k] = y! }); if (typeof x.v[r] === 'number') b[HEAD.v * D + k] = x.v[r]! }
      const u = bytes(b); let n = 0; while (n < u.length) n += fs.writeSync(fd, u, n, u.length - n) }
    fs.fsyncSync(fd);
  } catch (e) { fs.closeSync(fd); fs.rmSync(path.join(dir, file), { force: true }); throw e } fs.closeSync(fd);
  const tmp = path.join(dir, `bars.json.${process.pid}.tmp`); fs.writeFileSync(tmp, JSON.stringify({ form: FORM, sha256, file, days, stocks } satisfies Kept)); fs.renameSync(tmp, path.join(dir, 'bars.json'));
  for (const f of fs.readdirSync(dir)) if (f !== file && f !== 'bars.json') fs.rmSync(path.join(dir, f), { force: true });
  return { days: D, stocks: stocks.length, from: days[0], to: days[D - 1], mb: Math.round(stocks.length * FIELDS.length * D * 8 / 1e6) };
}

/** the places of a stock's candles cut to those after a long suspension, while that is not a year ago (restart.ts) */
const since = (at: number[]): void => { for (let i = at.length - 1; i > 0 && at.length - i < RESTART_HORIZON; i--) if (at[i] - at[i - 1] - 1 > RESTART_GAP) { at.splice(0, i); break } };
/** The kept bars as they are read. */
export class Bars {
  private k: Kept; private fd: number; private place: Map<string, number>;
  constructor(dir: string) { const k = readKept(dir); if (!k) throw new Error('there are no kept prices'); this.k = k; this.fd = fs.openSync(path.join(dir, k.file), 'r'); this.place = new Map(k.stocks.map((t, n) => [t, n])) }
  close(): void { fs.closeSync(this.fd) }
  get id(): string { return this.k.sha256 }
  get days(): readonly string[] { return this.k.days }
  get stocks(): readonly string[] { return this.k.stocks }
  has(t: string): boolean { return this.place.has(t) }
  /** the last market day on or before a day; -1 where there is none */
  dayAt(day: string): number { const D = this.k.days; let lo = 0, hi = D.length; while (lo < hi) { const m = lo + hi >> 1; if (D[m] <= day) lo = m + 1; else hi = m } return lo - 1 }
  /** one stock's column over all days */
  column(t: string, f: Field): Float64Array { const D = this.k.days.length, out = new Float64Array(D), s = this.place.get(t); if (s === undefined) return out.fill(NaN); this.read(bytes(out), (s * FIELDS.length + HEAD[f]) * D * 8); return out }
  private read(b: Uint8Array, at: number): void { let n = 0; while (n < b.length) { const k = fs.readSync(this.fd, b, n, b.length - n, at + n); if (!k) throw new Error('the kept prices end early'); n += k } }
  /** the same without anybody waiting for it: every piece costs a millisecond or more on the service's disk, however small it is (ERRORS M2077), so one of each stock is asked for together */
  private async later(b: Uint8Array, at: number): Promise<void> { let n = 0; while (n < b.length) { const { bytesRead } = await readAt(this.fd, b, n, b.length - n, at + n); if (!bytesRead) throw new Error('the kept prices end early'); n += bytesRead } }
  /** a stock's bars up to a day of the market (all without one). `fresh`: as the figures of the table read them, from its first day after a long suspension while that is not a year ago (restart.ts; ERRORS M1625: the weekly, monthly
      and past figures counted over it) */
  bars(t: string, to = this.k.days.length - 1, fresh = false): TickerBars {
    const D = this.k.days, all = new Float64Array(FIELDS.length * D.length).fill(NaN), s = this.place.get(t); if (s !== undefined) this.read(bytes(all), s * FIELDS.length * D.length * 8);
    const at: number[] = []; for (let k = 0; k <= to; k++) if (Number.isFinite(all[HEAD.c * D.length + k])) at.push(k); if (fresh) since(at); const col = (f: Field) => at.map(k => { const y = all[HEAD[f] * D.length + k]; return Number.isFinite(y) ? y : null }), T = at.map(k => D[k]);
    return { ticker: t, dates: T, bars: { T, O: col('o'), H: col('h'), L: col('l'), C: col('c'), V: col('v') } } as unknown as TickerBars;
  }
  /** the newest candles of a stock up to a market day, their days and closes alone: at least `least` of them where it has as many, or all since market day `from`; those its figures count (`bars` with `fresh`). A figure of some days for every stock reads 1 MB so, and 70 MB by `bars` */
  async newest(t: string, to: number, least: number, from = Math.max(0, to + 1 - Math.ceil(least * 1.3) - 5)): Promise<{ T: string[]; C: number[] }> {
    const D = this.k.days, s = this.place.get(t); if (s === undefined || to < 0) return { T: [], C: [] };
    for (;; from = Math.max(0, to + 1 - 3 * (to + 1 - from))) { const c = new Float64Array(to + 1 - from); await this.later(bytes(c), ((s * FIELDS.length + HEAD.c) * D.length + from) * 8); const at: number[] = []; for (let k = 0; k < c.length; k++) if (Number.isFinite(c[k])) at.push(k); const n = at.length; since(at); if (from && n < least && at.length === n) continue; return { T: at.map(k => D[from + k]), C: at.map(k => c[k]) } }
  }
  /** how many bars a stock has before the first one its figures count (`fresh`): its age is all of them, for one back from a suspension is no new listing (ERRORS M1625) */
  older(t: string): number { const c = this.column(t, 'c'); let after = 0, last = -1; for (let k = c.length - 1; k >= 0; k--) { if (!Number.isFinite(c[k])) continue; if (last >= 0 && last - k - 1 > RESTART_GAP && after < RESTART_HORIZON) { let n = 0; for (let j = 0; j <= k; j++) n += +Number.isFinite(c[j]); return n } after++; last = k } return 0 }
  /** each stock's last close on or before a market day, NaN where it had none yet; a stock that has not traded for `stale` market days by then has none */
  closes(k: number, names: readonly string[], stale = 20): Float64Array { const from = Math.max(0, k - stale), n = k - from + 1, b = new Float64Array(n), D = this.k.days.length; return Float64Array.from(names, t => { const s = this.place.get(t); if (s === undefined || k < 0) return NaN; this.read(bytes(b), ((s * FIELDS.length + HEAD.c) * D + from) * 8); for (let j = n - 1; j >= 0; j--) if (Number.isFinite(b[j])) return b[j]; return NaN }) }
  /** the same while others are answered: for every stock a piece of its own */
  async closesLater(k: number, names: readonly string[], stale = 20): Promise<Float64Array> { const from = Math.max(0, k - stale), n = k - from + 1, D = this.k.days.length, out = new Float64Array(names.length).fill(NaN); if (k < 0) return out; await together(names.length, async j => { const s = this.place.get(names[j]); if (s === undefined) return; const b = new Float64Array(n); await this.later(bytes(b), ((s * FIELDS.length + HEAD.c) * D + from) * 8); for (let i = n - 1; i >= 0; i--) if (Number.isFinite(b[i])) { out[j] = b[i]; return } }); return out }
  /** the closes of a stock from a market day to the newest, NaN on a day it has no candle of */
  async sinceLater(t: string, from: number): Promise<Float64Array> { const D = this.k.days.length, s = this.place.get(t), out = new Float64Array(Math.max(0, D - from)); if (s === undefined) return out.fill(NaN); await this.later(bytes(out), ((s * FIELDS.length + HEAD.c) * D + from) * 8); return out }
  since(t: string, from: number): Float64Array { const D = this.k.days.length, s = this.place.get(t), out = new Float64Array(Math.max(0, D - from)); if (s === undefined) return out.fill(NaN); this.read(bytes(out), ((s * FIELDS.length + HEAD.c) * D + from) * 8); return out }
  /** the market days of a stretch by their week or month, the newest first */
  periods(r: Pick<Range, 'from' | 'to'>, every: 'week' | 'month'): Range[] { return periodsIn(this.k.days, r, every) }
  /** the market days between two days, both in it; null where there is none */
  between(from: string, to: string): Range | null { const D = this.k.days, a = this.dayAt(from), i = a >= 0 && D[a] === from ? a : a + 1, j = this.dayAt(to); return j < i ? null : { from: D[i], to: D[j], sessions: j - i + 1 } }
}
