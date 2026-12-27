/* The published 5-minute candles of an asset (apps/asset-publisher: assets/v1, one or two calendar months in two parts), through
   terminal-api and its presigned bucket files, checked against their size and sha256. A client of its own: the backtest worker's
   reads IDX tickers, and engines locked to the live site share it (EXEC-STRATEGY-ENGINE C).

   GET /manifest/{ticker} grants nothing and counts nothing; only when it names a new publication is POST /bundle asked and are
   the parts it does not hold yet downloaded. An asset whose market is not open all day is refused: the setups' hours have no
   meaning there yet (ASSET_PRICE_ONBOARDING.md section 5). */
import { inflateVerified } from '../../edge-bff/backtest/src/core/datafile.ts';
import { API, fileOriginOf, PROXY_HEADER } from '../../backtest-worker/src/terminal.ts';
import { empty, STEP } from './bars.ts';
import type { Bars } from './bars.ts';

export interface Instrument { symbol: string; name: string; pair: string; venue: string; quote: string; decimals: number }
export interface Published { bars: Bars; instrument: Instrument; generated_at: string | null }
export interface FilesOptions { url: string; proxyKey: string; fileOrigin: string; fetch?: typeof fetch; timeoutMs?: number; maxBytes?: number }
/** an asset this engine cannot read, for a reason that waiting does not change */
export class NotSupported extends Error {}
const CALENDAR = '24/7 UTC';

export class AssetFiles {
  private readonly o: FilesOptions; private readonly onBucket: (url: string) => boolean; private readonly max: number;
  private readonly held = new Map<string, { stamp: string; parts: Map<string, Bars>; out: Published }>();
  constructor(o: FilesOptions) { this.o = o; this.onBucket = fileOriginOf(o.fileOrigin)!; this.max = o.maxBytes ?? 64 * 1024 * 1024 }

  private async ask(url: string, init: RequestInit, what: string): Promise<Uint8Array> {
    const r = await (this.o.fetch ?? fetch)(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(this.o.timeoutMs ?? 20000) });
    if (!r.ok) throw new Error(`${what}: answered ${r.status}`);
    const size = Number(r.headers.get('content-length') ?? 0); if (size > this.max) throw new Error(`${what}: ${size} bytes is too large`);
    const b = new Uint8Array(await r.arrayBuffer()); if (b.byteLength > this.max) throw new Error(`${what}: ${b.byteLength} bytes is too large`);
    return b;
  }
  private async api(path: string, what: string, body?: unknown): Promise<any> {
    const b = await this.ask(this.o.url + API + path, { method: body ? 'POST' : 'GET', headers: { [PROXY_HEADER]: this.o.proxyKey, accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }, what);
    return JSON.parse(new TextDecoder().decode(b));
  }
  /** the published candles of `ticker`, read again only when a new publication names other files */
  async read(ticker: string): Promise<Published> {
    const m = await this.api(`/manifest/${ticker}`, `The manifest of ${ticker}`), s = m?.intraday?.['5m'], stamp = JSON.stringify([m?.generated_at ?? null, s?.last ?? null, s?.rows ?? null]), was = this.held.get(ticker);
    if (was && was.stamp === stamp) return was.out;
    const b = await this.api('/bundle', `The candles of ${ticker}`, { ticker, datasets: [], timeframe: '5m' }), i = b?.instrument, d = b?.datasets?.intraday;
    if (i?.calendar !== CALENDAR) throw new NotSupported(`${ticker}: its market is not open all day (calendar ${JSON.stringify(i?.calendar ?? null)}); the setups count hours of a market that never closes.`);
    if (d?.locked) throw new Error(`${ticker}: this service's account may not read its candles (${d.capability ?? 'locked'}).`);
    if (!Array.isArray(d?.files) || !d.files.length) throw new Error(`${ticker} has no published 5-minute candles.`);
    const parts = new Map<string, Bars>();
    for (const f of d.files) {
      const have = was?.parts.get(f.sha256); if (have) { parts.set(f.sha256, have); continue }
      if (!this.onBucket(f.url)) throw new Error(`${ticker}: a candle file's address is not on the bucket.`);
      const doc = await inflateVerified(await this.ask(f.url, {}, `A candle file of ${ticker}`), f, `A candle file of ${ticker}`, this.max) as any, k = empty();
      for (let n = 0; n < doc.t.length; n++) { const v = [doc.o[n], doc.h[n], doc.l[n], doc.c[n]]; if (!v.every(Number.isFinite) || doc.t[n] % STEP) continue; k.t.push(doc.t[n]); k.o.push(v[0]); k.h.push(v[1]); k.l.push(v[2]); k.c.push(v[3]) }
      parts.set(f.sha256, k);
    }
    const all = [...parts.values()].filter(p => p.t.length).sort((p, q) => p.t[0] - q.t[0]), bars = empty();
    for (const p of all) { if (bars.t.length && p.t[0] <= bars.t[bars.t.length - 1]) throw new Error(`${ticker}: its candle files overlap.`); for (const c of ['t', 'o', 'h', 'l', 'c'] as const) bars[c] = bars[c].concat(p[c]) }
    const out: Published = { bars, generated_at: b.generated_at ?? null, instrument: { symbol: String(i.symbol ?? ticker.split(':')[1]), name: String(i.name ?? ''), pair: String(i.pair ?? ''), venue: String(i.venue ?? ''), quote: String(i.quote ?? ''), decimals: Number.isInteger(i.price_decimals) ? i.price_decimals : 4 } };
    this.held.set(ticker, { stamp, parts, out });
    return out;
  }
}
