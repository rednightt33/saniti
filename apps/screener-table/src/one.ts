/* What one stock has published of its own, asked for when a question needs what the table does not hold (UD1013, UD1014; the user 2026-12-29: "Ok sure"): its candles shorter than a day, and what each broker bought and sold of it with the
   lots, from which an average price is worked out. The road is the backtest-worker's (terminal.ts): the service's own key at terminal-api, each file on the bucket checked by its hash. Nothing is kept on the disk; of the stocks asked for last
   what was read is held until a publication brings a new table, so asking again costs nothing. Daily, weekly and monthly candles are on the disk already (prices.ts) and never come this way. */
import { TerminalClient, type TerminalOptions } from '../../backtest-worker/src/terminal.ts';
import { DataError, brokerBasis, brokerColumns, corporateActions, intradaySeries, onPriceBasis, tradeFlowDays, type BrokerColumns, type Columnar, type TradeDays } from '../../edge-bff/backtest/src/core/datafile.ts';
import type { TickerBars } from '../../edge-bff/screener/src/core/metrics.ts';

/** What brokers traded of a stock, the lots on the prices' basis, over whole years; `trade`: its aggressive buys and sells */
export interface Traded { rows: BrokerColumns; trade: TradeDays | null; /** corporate actions after which it is not decided yet whether the lots stand on the prices' shares (publisher.py broker_basis: pending, unresolved, or no row yet): no price is worked out of lots across one (ERRORS M1814) */ open?: { ex: string; type: string }[] }
/** stocks held of each kind, how long a person waits for one, and the broker days read at least: the next question of a stock is mostly of a few weeks as well */
const HELD = { bars: 24, rows: 8 }, WAIT_MS = 12_000, FEWEST = 60;
/** its files could not be had now: the answer goes on without them, and says so */
export class Away extends Error { constructor(what: string) { super(`${what} cannot be read here right now.`) } }

export class One {
  private client: TerminalClient; private held = { bars: new Map<string, Promise<TickerBars>>(), rows: new Map<string, Promise<Traded>>() }; private of = ''; /** how many of its broker days what is held of a stock reaches back: Infinity where every file there is was read */ private back = new Map<string, number>();
  constructor(t: TerminalOptions, fetcher?: typeof fetch) { this.client = new TerminalClient({ ...t, cacheBytes: 0, cacheDir: undefined, cacheDirBytes: undefined, concurrency: 16, retries: 1, timeoutMs: WAIT_MS, ...(fetcher ? { fetch: fetcher } : {}) }) }
  /** another table is in use: what was read belongs to the one before */
  renew(id: string): void { if (id === this.of) return; this.of = id; this.held.bars.clear(); this.held.rows.clear(); this.back.clear() }
  private hold<T>(m: Map<string, Promise<T>>, most: number, key: string, what: string, get: () => Promise<T>): Promise<T> {
    let x = m.get(key); if (x) { m.delete(key); m.set(key, x); return x } x = get().catch(e => { if (m.get(key) === x) m.delete(key); throw e instanceof DataError ? new Away(what) : e }); m.set(key, x); if (m.size > most) m.delete(m.keys().next().value!); return x;
  }
  /** its newest candles of a timeframe shorter than a day, as many as the table's own figures are read from */
  candles(t: string, tf: string, most: number): Promise<TickerBars> { return this.hold(this.held.bars, HELD.bars, `${t} ${tf}`, `The ${tf} candles of ${t}`, async () => {
    const b = await this.client.bundle(t, [], tf), fs = b.datasets.intraday?.files ?? [], off = b.intraday?.utc_offset_seconds; if (!fs.length || off == null) throw new Away(`The ${tf} candles of ${t}`);
    const docs: Columnar[] = await Promise.all(fs.map(async f => (await this.client.file(f, `${t} ${tf} ${f.part ?? 'all'}`)).doc)), { dates, bars } = intradaySeries(t, tf, docs, off), n = Math.max(0, dates.length - most), cut = (xs: ArrayLike<number | null>) => Array.from(xs as (number | null)[]).slice(n), B = bars as any, T = dates.slice(n);
    return { ticker: t, dates: T, bars: { T, O: cut(B.O), H: cut(B.H), L: cut(B.L), C: cut(B.C), V: cut(B.V) } } as unknown as TickerBars }) }
  /** What its brokers traded over at least so many of its broker days, by whole files of a year, the newest first. The pack of the oldest years is never read: it is large, and no question here goes back so far */
  brokers(t: string, asked: number, trade = false): Promise<Traded> { const days = Math.max(asked, FEWEST), deep = days > 230, key = `${t} ${trade}`;
    // what a shorter question read may hold too few days: in the first weeks of a year its file alone, and a price over 60 days was then one over 10 (ERRORS M1673)
    if (days > (this.back.get(key) ?? 0)) { this.held.rows.delete(key); this.back.set(key, days) } return this.hold(this.held.rows, HELD.rows, key, `The broker data of ${t}`, async () => {
    const b = await this.client.bundle(t, ['broker', 'events', ...(trade ? ['trade_flow' as const] : [])]), read = async (name: 'broker' | 'events' | 'trade_flow', f: any) => (await this.client.file(f, `${t} ${name} ${f.year ?? 'all'}`)).doc, years = (name: 'broker' | 'trade_flow') => (b.datasets[name]?.files ?? []).filter(f => !f.pack && f.year).sort((x, y) => y.year! - x.year!);
    let far = Infinity; const take = async (name: 'broker' | 'trade_flow'): Promise<Columnar[]> => { const out: Columnar[] = [], fs = years(name); for (const f of fs) { const doc = await read(name, f); out.unshift(doc); const n = out.reduce((s, x) => s + new Set((x as any).d as string[]).size, 0); if (n >= days || out.length === 2 && !deep || out.length === 3) { if (out.length < fs.length) far = Math.min(far, n); break } } return out };
    const [bs, es, ts] = await Promise.all([take('broker'), Promise.all((b.datasets.events?.files ?? []).map(f => read('events', f))), trade ? take('trade_flow') : null]); if (!bs.length) throw new Away(`The broker data of ${t}`); if ((this.back.get(key) ?? 0) <= Math.max(days, far)) this.back.set(key, Math.max(days, far));
    const acts = corporateActions(es), basis = brokerBasis(es, acts), open = [...basis.filter(a => a.status === 'pending' || a.status === 'unresolved'), ...acts.filter(a => !basis.some(b => b.ex === a.date && b.type === a.type)).map(a => ({ ex: a.date, type: a.type }))].map(({ ex, type }) => ({ ex, type })).sort((a, b) => a.ex < b.ex ? -1 : 1);
    return { rows: onPriceBasis(brokerColumns(bs), basis), trade: ts && tradeFlowDays(t, ts), ...(open.length ? { open } : {}) } }) }
}
