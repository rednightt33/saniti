/* EXEC-INDICATOR-BOARD stage 2: what the board asks of EDGE: the published files (terminal-api through edge-bff, checked and kept in the browser's file cache as the Terminal's are,
   data/rack.ts) and the live routes (edge-bff app/live_prices.py). It runs in the tab's worker, which has no session of its own: `send` is the page's (shared/edge-session.ts). */
import { heardWithin, retryAfterMs, SILENT_MS, sseEvents } from '../../../../../shared/sse';
import { fileCache, readVerified } from '../../../data/rack';
import { type Door, SignedOut } from './feed';
import type { Candles } from './fold';

export interface Said { ok: boolean; status: number; text: string }
export type Send = (path: string, body?: unknown) => Promise<Said>;
/** every coin EDGE has, the largest first; `contract`: its futures and spot figures are published */
export interface Asset { ticker: string; name: string; contract: string | null }
const API = '/api/terminal/v1', LIVE = '/api/v1/live', AWAY_MS = 30_000, REFUSED_MS = 60_000;
let cache: ReturnType<typeof fileCache> | null = null;
async function doc(f: any, name: string): Promise<any> {
  const { bytes } = await readVerified({ url:f.url, sha:f.sha256, bytes:f.bytes, name }, cache ??= fileCache());
  return new Response(new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}
interface About { name?: string; price_decimals?: number | null }
async function asked(send: Send, what: string, path: string, body?: unknown): Promise<any> { const r = await send(path, body); if (r.status === 401) throw new SignedOut(what); if (!r.ok) throw new Error(`${what} answered ${r.status}`); return JSON.parse(r.text) }
async function bundle(send: Send, body: unknown): Promise<any> {
  const a = await asked(send, 'the files', `${API}/bundle`, body); return { ...a.datasets, about:a.instrument as About | undefined };
}
const daily = (d: any): Candles => ({ t:d.d.map((x: string) => Date.parse(`${x}T00:00:00Z`) / 1000), o:d.o, h:d.h, l:d.l, c:d.c, v:d.v });

export const makeDoor = (send: Send): Door & { assets(): Promise<Asset[]> } => ({
  async short(ticker) { const b = await bundle(send, { ticker, datasets:[], derivatives:'board' }), f = b.derivatives?.files?.[0]; return { doc:f ? await doc(f, `${ticker} board`) : null, name:b.about?.name ?? '', decimals:b.about?.price_decimals ?? null } },
  async long(ticker, tf, contract) {
    const day = tf === '1D', b = await bundle(send, { ticker, datasets:day ? ['price'] : [], packs:day, ...(day ? {} : { timeframe:tf }), ...(contract ? { derivatives:tf } : {}) }), of = (x: any, what: string) => Promise.all((x?.files ?? []).map((f: any) => doc(f, `${ticker} ${tf} ${what}`)));
    const [prices, rows] = await Promise.all([of(day ? b.price : b.intraday, 'candles'), contract ? of(b.derivatives, 'contract') : []]); return { prices:day ? prices.map(daily) : prices, contract:rows };
  },
  contracts:(tickers, since) => asked(send, 'the live contracts', `${LIVE}/derivatives?tickers=${encodeURIComponent(tickers.join())}&since=${since}`),
  prices(tickers, since, to) {
    const ctl = new AbortController(); let over = false; const end = (wait: number, out = false) => { if (!over) { over = true; ctl.abort(); to.down(wait, out) } };
    void (async () => {
      try {
        /* a silent stream, or one that never answers, is given up as the Terminal gives it up (shared/sse.ts) */
        const r = await heardWithin(fetch(`${LIVE}/bars?tf=5m&for=board&tickers=${encodeURIComponent(tickers.join())}&since=${since}`, { signal:ctl.signal, credentials:'same-origin', cache:'no-store', headers:{ Accept:'text/event-stream' } }), SILENT_MS);
        if (!r.ok || !r.body) return end(r.status === 429 ? retryAfterMs(r) : [401, 403, 404].includes(r.status) ? REFUSED_MS : AWAY_MS, r.status === 401);
        const reader = r.body.getReader(), text = new TextDecoder(); let rest = '';
        for (;;) {
          const { done, value } = await heardWithin(reader.read(), SILENT_MS); if (done) return end(AWAY_MS); if (over) return;
          const read = sseEvents(rest + text.decode(value, { stream:true })); rest = read.rest;
          for (const e of read.events) {
            const d = JSON.parse(e.data); if (e.event === 'snapshot') to.take(d.bars); else if (e.event === 'bars') to.take(d); else if (e.event === 'end') return end(d.reason === 'renew' ? 0 : d.reason === 'signed_out' ? REFUSED_MS : AWAY_MS, d.reason === 'signed_out');
            if (e.event === 'snapshot' || e.event === 'ping') to.live(!!d.worker && d.live !== false);
          }
        }
      } catch { end(AWAY_MS) }
    })();
    return () => { over = true; ctl.abort() };
  },
  async assets() {
    const d = await doc(await asked(send, 'the list of coins', `${API}/reference/assets`), 'the list of coins'); return (d.ticker as string[]).map((ticker, i) => ({ ticker, name:d.name?.[i] ?? '', contract:d.contract?.[i] ?? null }));
  },
});
