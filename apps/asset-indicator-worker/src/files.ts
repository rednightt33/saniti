/* The published files of an asset (apps/asset-publisher, assets/v1) through terminal-api and its presigned bucket addresses, each checked against
   its size and sha256: the candles of every timeframe a sheet has and its perpetual contract's rows beside them. The parts are those a chart of the
   Terminal opens with, so a value here has the history a value there has.

   GET /manifest/{ticker} grants nothing and counts nothing: only when it names a new publication (once a day for a coin) are the files read again. Nothing
   is held here: the caller keeps the candles it needs and says which publication they are of. */
import { decodeColumnar, inflateVerified } from '../../edge-bff/backtest/src/core/datafile.ts';
import { API, fileOriginOf, PROXY_HEADER } from '../../backtest-worker/src/terminal.ts';
import { empty, TF_S, TIMEFRAMES } from './bars.ts';
import type { Bars } from './bars.ts';

export interface Instrument { symbol: string; name: string; pair: string; venue: string; quote: string; decimals: number | null }
/** where the past of a timeframe begins, the older files included: the first candle that both the price and the contract are published of, the first one of the price, and the first one each column of the contract is known of */
export interface Reach { from: number; price?: number; begins: Record<string, number> }
export interface Published { stamp: string; reach?: Record<string, Reach>; instrument: Instrument; bars: Record<string, Bars>; yearBars: Record<string, number | null>; contract: { name: string; docs: Record<string, any[]> } | null }
export interface FilesOptions { url: string; proxyKey: string; fileOrigin: string; fetch?: typeof fetch; timeoutMs?: number; maxBytes?: number }
/** an asset this service cannot read, for a reason that waiting does not change */
export class NotSupported extends Error {}
/** terminal-api or the bucket itself does not answer: every asset waits for it. Any other failure is the asset's own (it is not published, one of its files is not as announced), and no reason to leave the others unread:
    one alert on a coin that was gone kept the engine from reading every other coin (the audit of 2026-12-30, ERRORS M1764) */
export class Unreachable extends Error { override name = 'Unreachable' }
/** dropped on the way: worth one more question */
class Dropped extends Unreachable {}
const AGAIN_MS = 300;
const CALENDAR = '24/7 UTC';

/** the candles of published documents, oldest first; a day's row is keyed by its date */
export function barsOf(docs: readonly any[], what: string): Bars {
  const parts = docs.filter(d => (d.t ?? d.d)?.length).map(d => ({ d, t: (d.t ?? d.d.map((x: string) => Date.parse(`${x}T00:00:00Z`) / 1000)) as number[] })).sort((a, b) => a.t[0] - b.t[0]), out = empty();
  for (const { d, t } of parts) for (let i = 0; i < t.length; i++) {
    const row = [d.o[i], d.h[i], d.l[i], d.c[i]]; if (!row.every(Number.isFinite)) continue;
    if (out.t.length && t[i] <= out.t[out.t.length - 1]) throw new Error(`${what}: its candle files overlap.`);
    out.t.push(t[i]); out.o.push(row[0]); out.h.push(row[1]); out.l.push(row[2]); out.c.push(row[3]); out.v.push(Number.isFinite(d.v?.[i]) ? d.v[i] : 0);
  }
  return out;
}

export class AssetFiles {
  private readonly o: FilesOptions; private readonly onBucket: (url: string) => boolean; private readonly max: number;
  constructor(o: FilesOptions) { this.o = o; this.onBucket = fileOriginOf(o.fileOrigin)!; this.max = o.maxBytes ?? 64 * 1024 * 1024 }

  /** one question, asked once more where the other side dropped it: a connection that broke, an answer of 408 or 5xx. Three such in a day (2026-12-30) cost an AI its test data and EDGE a coin of its counts for an hour, and each was answered
      the next time. Not after our own time was up (it has waited long enough), nor what a second question does not change */
  private async ask(url: string, init: RequestInit, what: string): Promise<Uint8Array> {
    try { return await this.once(url, init, what) } catch (e) { if (!(e instanceof Dropped)) throw e; await new Promise(ok => setTimeout(ok, AGAIN_MS)); return this.once(url, init, what) }
  }
  private async once(url: string, init: RequestInit, what: string): Promise<Uint8Array> {
    const lost = (e: unknown) => new ((e as Error).name === 'TimeoutError' ? Unreachable : Dropped)(`${what}: ${(e as Error).name}`);
    let r: Response; try { r = await (this.o.fetch ?? fetch)(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(this.o.timeoutMs ?? 20000) }) } catch (e) { throw lost(e) }
    if (!r.ok) throw new (r.status >= 500 || r.status === 408 ? Dropped : [401, 403, 429].includes(r.status) ? Unreachable : Error)(`${what}: answered ${r.status}`);
    const size = Number(r.headers.get('content-length') ?? 0); if (size > this.max) throw new Error(`${what}: ${size} bytes is too large`);
    let b: Uint8Array; try { b = new Uint8Array(await r.arrayBuffer()) } catch (e) { throw lost(e) } if (b.byteLength > this.max) throw new Error(`${what}: ${b.byteLength} bytes is too large`);
    return b;
  }
  private async api(path: string, what: string, body?: unknown): Promise<any> {
    const b = await this.ask(this.o.url + API + path, { method: body ? 'POST' : 'GET', headers: { [PROXY_HEADER]: this.o.proxyKey, accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }, what);
    return JSON.parse(new TextDecoder().decode(b));
  }
  private async file(f: any, what: string): Promise<any> {
    if (!this.onBucket(f.url)) throw new Error(`${what}: a file's address is not on the bucket.`);
    return inflateVerified(await this.ask(f.url, {}, what), f, what, this.max);
  }
  /** every asset of the door that trades all day */
  async tickers(): Promise<string[]> {
    const f = await this.api('/reference/assets', 'The list of assets'); if (!this.onBucket(f.url)) throw new Error('The list of assets: its address is not on the bucket.');
    const raw = await this.ask(f.url, {}, 'The list of assets'), doc: any = f.sha256 ? await inflateVerified(raw, f, 'The list of assets', this.max) : await decodeColumnar(raw, 'The list of assets', this.max);
    return (doc.ticker as string[]).filter((_, i) => doc.calendar?.[i] === CALENDAR);
  }
  /** the files of `ticker`; null: the publication is still the one named `have`. `span`: the days to read of a timeframe, older files too; without it what a chart opens with */
  async read(ticker: string, have = '', timeframes: readonly string[] = TIMEFRAMES, span?: (tf: string) => { since: string; until?: string }): Promise<Published | null> {
    const m = await this.api(`/manifest/${ticker}`, `The manifest of ${ticker}`), stamp = String(m?.generated_at ?? '');
    if (stamp && have === stamp) return null;
    const out: Published = { stamp, reach: m?.past ?? {}, instrument: null as any, bars: {}, yearBars: {}, contract: null };
    for (const tf of timeframes) {
      const what = `The ${tf} files of ${ticker}`, b = await this.api('/bundle', what, { ticker, datasets: tf === '1D' ? ['price'] : [], ...(tf === '1D' ? {} : { timeframe: tf, ...span?.(tf) }), derivatives: tf }), i = b?.instrument;
      if (i?.calendar !== CALENDAR) throw new NotSupported(`${ticker}: its market is not open all day (calendar ${JSON.stringify(i?.calendar ?? null)}).`);
      out.instrument ??= { symbol: String(i.symbol ?? ticker.split(':')[1]), name: String(i.name ?? ''), pair: String(i.pair ?? ''), venue: String(i.venue ?? ''), quote: String(i.quote ?? ''), decimals: Number.isInteger(i.price_decimals) ? i.price_decimals : null };
      const d = tf === '1D' ? b.datasets?.price : b.datasets?.intraday, p = b.datasets?.derivatives;
      for (const x of [d, p]) if (x?.locked) throw new Error(`${ticker}: this service's account may not read it (${x.capability ?? 'locked'}).`);
      if (!d?.files?.length) throw new Error(`${ticker} has no published ${tf} candles.`);
      out.bars[tf] = barsOf(await Promise.all(d.files.map((f: any) => this.file(f, what))), what);
      const last = out.bars[tf].t.at(-1); if (last !== undefined && last % TF_S[tf]) throw new Error(`${what}: a candle opens at ${last}, not on its timeframe.`);
      out.yearBars[tf] = tf === '1D' ? 365 : Number.isFinite(d.bars_per_year) ? d.bars_per_year : null;
      if (p?.contract) { out.contract ??= { name: p.contract, docs: {} }; out.contract.docs[tf] = await Promise.all((p.files ?? []).map((f: any) => this.file(f, `${what}, the contract`))) }
    }
    return out;
  }
}
