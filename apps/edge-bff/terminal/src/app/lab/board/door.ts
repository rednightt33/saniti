/* EXEC-INDICATOR-BOARD stage 2: what the board asks of EDGE, with this page's session: the published files (terminal-api through edge-bff, checked and kept in the browser's file cache as
   the Terminal's are, data/rack.ts) and the live routes (edge-bff app/live_prices.py). */
import { edge } from '../../../../../shared/edge-session';
import { onSeen, everySeen, seen } from '../../../../../shared/seen';
import { retryAfterMs, sseEvents } from '../../../../../shared/sse';
import { fileCache, readVerified } from '../../../data/rack';
import type { Clock, Door } from './feed';
import type { Candles } from './fold';

const API = '/api/terminal/v1', LIVE = '/api/v1/live', AWAY_MS = 30_000;
let cache: ReturnType<typeof fileCache> | null = null;
async function doc(f: any, name: string): Promise<any> {
  const { bytes } = await readVerified({ url:f.url, sha:f.sha256, bytes:f.bytes, name }, cache ??= fileCache());
  return new Response(new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}
async function bundle(body: unknown): Promise<any> {
  const r = await edge.send(`${API}/bundle`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body) });
  if (!r.ok) throw new Error(`the files answered ${r.status}`); return (await r.json()).datasets ?? {};
}
const daily = (d: any): Candles => ({ t:d.d.map((x: string) => Date.parse(`${x}T00:00:00Z`) / 1000), o:d.o, h:d.h, l:d.l, c:d.c, v:d.v });

export const door: Door = {
  async short(ticker) { const f = (await bundle({ ticker, datasets:[], derivatives:'board' })).derivatives?.files?.[0]; return f ? doc(f, `${ticker} board`) : null },
  async long(ticker, tf) {
    const day = tf === '1D', b = await bundle({ ticker, datasets:day ? ['price'] : [], packs:day, ...(day ? {} : { timeframe:tf }), derivatives:tf }), of = (x: any, what: string) => Promise.all((x?.files ?? []).map((f: any) => doc(f, `${ticker} ${tf} ${what}`)));
    const [prices, contract] = await Promise.all([of(day ? b.price : b.intraday, 'candles'), of(b.derivatives, 'contract')]); return { prices:day ? prices.map(daily) : prices, contract };
  },
  async contracts(tickers, since) {
    const r = await edge.send(`${LIVE}/derivatives?tickers=${encodeURIComponent(tickers.join())}&since=${since}`, {}); if (!r.ok) throw new Error(`the live contracts answered ${r.status}`); return r.json();
  },
  prices(tickers, since, take, down) {
    const ctl = new AbortController(); let over = false; const end = (wait: number | null) => { if (!over) { over = true; ctl.abort(); down(wait) } };
    void (async () => {
      try {
        const r = await fetch(`${LIVE}/bars?tf=5m&for=board&tickers=${encodeURIComponent(tickers.join())}&since=${since}`, { signal:ctl.signal, credentials:'same-origin', cache:'no-store', headers:{ Accept:'text/event-stream' } });
        if (!r.ok || !r.body) return end([401, 403, 404].includes(r.status) ? null : r.status === 429 ? retryAfterMs(r) : AWAY_MS);
        const reader = r.body.getReader(), text = new TextDecoder(); let rest = '';
        for (;;) {
          const { done, value } = await reader.read(); if (done) return end(AWAY_MS);
          const read = sseEvents(rest + text.decode(value, { stream:true })); rest = read.rest;
          for (const e of read.events) { const d = JSON.parse(e.data); if (e.event === 'snapshot') take(d.bars); else if (e.event === 'bars') take(d); else if (e.event === 'end') return end(d.reason === 'renew' ? 0 : d.reason === 'signed_out' ? null : AWAY_MS) }
        }
      } catch { end(AWAY_MS) }
    })();
    return () => { over = true; ctl.abort() };
  },
};
export const clock: Clock = { seen, every:everySeen, onSeen, now:() => Date.now(), after:(ms, fn) => { setTimeout(fn, ms) } };
