/* The live prices of EDGE's tabs (UD715, the user 2026-12-26: "harga di tab static, which dia still despite harga sudah bergerak.
   ini pasti tentu akan kita buat sama"). Two sources, one price per ticker:
   - the Terminal in the tab that is shown says its price at the moment its chart's own label takes it (terminal/src/app/tab.ts
     tellPrice), so the two are always the same;
   - the tickers of the tabs behind it come over one stream of the strip's own (GET /api/v1/live/bars?tf=D&for=tabs): the daily bar of
     each. The pages behind stay at rest (ERRORS M1171): nothing here wakes one. No stream when no other tab has a price, for an
     account without the live prices (401, 403, 404: not asked again until the account changes) and while nobody sees EDGE.
   The rule of the chart holds here too: a stored close is final, so a bar counts only when its day is after the published prices
   (Quote.s). Pure but for StripLive's one request; shared/workspace-tabs.ts mounts it. */
import { retryAfterMs, sseEvents } from './sse.ts';
import type { Quote } from './workspace-tabs.ts';

/** a daily bar of the stream: its open (Unix seconds), its close, the bar before it */
export interface DayBar { t: string; b: number; c: number; p: number | null; seq: number }
const WIB_DAY = new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Jakarta', year:'numeric', month:'2-digit', day:'2-digit' });
/** a daily bar's session date, as the Terminal's (liveFeed.ts liveKey): a coin's day opens at 00:00 UTC, 07:00 WIB of the same date */
export const dayOfBar = (openS: number) => WIB_DAY.format(new Date(openS * 1000));

/** a tab's figures on the newest of `bars` (one ticker's, any order), or null when they stay: no bar after the published prices, or the
    close before it is not known (never a change across two sessions) */
export function quoteOnBars(q: Quote, bars: readonly DayBar[]): Quote | null {
  const by = [...bars].sort((a, b) => a.b - b.b), last = by[by.length - 1];
  if (!last || !(last.c > 0)) return null;
  const d = dayOfBar(last.b), stored = q.s ?? q.d;
  if (d <= stored || d < q.d) return null;
  if (d === q.d) return q.c === last.c ? q : { ...q, c:last.c };
  const before = last.p === null ? null : by.find(b => b.b === last.p) ?? null, pd = last.p === null ? '' : dayOfBar(last.p);
  const pc = pd === q.d && q.d <= stored ? q.c : before ? before.c : null;     // the published close of that day, else the feed's own
  return pc && pd < d ? { d, c:last.c, pd, pc, ...(q.s ? { s:q.s } : {}) } : null;
}

const asBar = (x: any): DayBar | null => x && x.tf === 'D' && typeof x.t === 'string' && Number.isFinite(x.b) && Number.isFinite(x.c) && Number.isFinite(x.seq)
  ? { t:x.t, b:x.b, c:x.c, p:Number.isInteger(x.p) ? x.p : null, seq:x.seq } : null;

export const TABS_URL = '/api/v1/live/bars?tf=D&for=tabs&tickers=';
const FIRST_MS = 2000, MOST_MS = 60_000;
type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** the strip's one stream: `want` names the tickers (the same ones keep the open stream), `on` gets a ticker's daily bars at every change */
export class StripLive {
  private names = '';
  private ctl: AbortController | null = null;
  private refused = false;
  private bars = new Map<string, Map<number, DayBar>>();
  constructor(private on: (ticker: string, bars: DayBar[]) => void, private ask: Fetch = (url, init) => fetch(url, init),
    private sleep: (ms: number, signal: AbortSignal) => Promise<void> = (ms, signal) => new Promise(done => { const t = setTimeout(done, ms); signal.addEventListener('abort', () => { clearTimeout(t); done() }, { once:true }) })) {}

  /** the tickers of the tabs behind the one shown, none for no stream. A stock's code goes first: the first name's source says whether there
      is a stream at all, and the exchange's is every account's */
  want(tickers: string[]) {
    const names = this.refused ? '' : [...new Set(tickers)].sort((a, b) => Number(a.includes(':')) - Number(b.includes(':')) || (a < b ? -1 : 1)).join(',');
    if (names === this.names) return;
    this.stop(); this.names = names;
    if (names) void this.run(names, this.ctl = new AbortController());
  }
  /** what the stream last gave of a ticker (a tab that is no longer the one shown takes it) */
  held(ticker: string): DayBar[] { return [...(this.bars.get(ticker)?.values() || [])] }
  stop() { this.ctl?.abort(); this.ctl = null; this.names = '' }
  /** the account changed: a refusal of the last one says nothing of this one */
  again() { this.refused = false }

  private async run(names: string, ctl: AbortController) {
    let wait = FIRST_MS;
    while (!ctl.signal.aborted) {
      let pause = wait;
      try {
        const res = await this.ask(TABS_URL + encodeURIComponent(names), { signal:ctl.signal, credentials:'same-origin', cache:'no-store', headers:{ Accept:'text/event-stream' } });
        if (ctl.signal.aborted) return;
        if (res.status === 401 || res.status === 403 || res.status === 404) { this.refused = true; this.stop(); return }
        if (res.ok && res.body) {
          const ended = await this.read(res.body, ctl.signal);
          if (ctl.signal.aborted) return;
          if (ended === 'signed_out') { this.refused = true; this.stop(); return }
          if (ended === 'renew') { wait = FIRST_MS; continue }
        } else if (res.status === 429) pause = retryAfterMs(res);
      } catch { if (ctl.signal.aborted) return }
      await this.sleep(pause + Math.random() * 500, ctl.signal);
      wait = Math.min(MOST_MS, wait * 2);
    }
  }
  private async read(body: ReadableStream<Uint8Array>, signal: AbortSignal): Promise<string> {
    const reader = body.getReader(), text = new TextDecoder();
    let buffer = '';
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done || signal.aborted) return '';
        const got = sseEvents(buffer + text.decode(value, { stream:true }));
        buffer = got.rest;
        for (const e of got.events) {
          let data: any; try { data = JSON.parse(e.data) } catch { continue }
          if (e.event === 'end') return typeof data?.reason === 'string' ? data.reason : 'renew';
          if (e.event === 'snapshot' || e.event === 'bars') this.take(e.event === 'snapshot' ? data?.bars : data, e.event === 'snapshot');
        }
      }
    } finally { reader.cancel().catch(() => {}) }
  }
  private take(raw: unknown, whole: boolean) {
    const changed = new Set<string>();
    if (whole) this.bars.clear();
    for (const x of Array.isArray(raw) ? raw : []) {
      const b = asBar(x); if (!b) continue;
      const held = this.bars.get(b.t) || this.bars.set(b.t, new Map()).get(b.t)!, old = held.get(b.b);
      if (old && old.seq >= b.seq) continue;
      held.set(b.b, b); if (!old || old.c !== b.c) changed.add(b.t);
    }
    for (const t of changed) this.on(t, this.held(t));
  }
}
