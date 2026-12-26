/* EXEC-IDX-REDIS-PILOT tahap 1, 1.5 (the user 2026-12-10: "Setuju, D-1 A, D-2 sesuai saran, lanjut tahap 1"): the
   Terminal's live candles, read from edge-bff's stream GET /api/v1/live/bars (apps/edge-bff/app/live_prices.py), which
   reads the Redis idx-redis-worker writes from TradingView (10 minutes behind the exchange, as TradingView shows IDX).

   - The hand-off rule (the user 2026-12-10: "aturan serah terima saya juga setuju"): storage wins. The published files
     stay the chart's history; a live bar is taken only when its candle is newer than the newest stored candle of the
     ticker (handOff). Redis never writes to Postgres, and the page never mixes a live value into a stored candle.
   - A live bar is {tf, t, b, o, h, l, c, v, st, seq, p, e} (e: when the bar ends on the exchange's clock, Unix seconds): b its open (Unix seconds), st live or closed, seq growing with
     every change of the bar; the store keeps each bar's highest seq, so a late or repeated change never undoes a newer
     one (ERRORS M665). p is the bar's link: the open of the bar before it in TradingView's sequence, null when the
     worker cannot prove it received both (a reconnect after a gap, a restart).
   - The join (solution B, ERRORS M667; the user 2026-12-11: "Bangun solusi B"): the live bars after the newest stored
     candle are taken only when they are a chain from it (joinCheck): the first one's link is the newest stored candle or
     an older one, and each next one links to the one before. Otherwise the chart stays on the stored prices and the badge
     says why; a bar missed during a reconnect never makes a hole the chart hides.
   - Its candle key is the chart's: an intraday bar's open on the exchange's clock (timeframe.ts barKey, the offset
     /bundle gives), a daily bar's session date in Asia/Jakarta (a 24-hour market's day opens at 00:00 UTC, 07:00 there: the
     same date).
   - EXEC-CRYPTO-PAGES T3: an instrument of the asset door (CLASS:CODE) comes through the same stream, from its own Redis:
     nothing else differs here but the timeframes it has and what its chart is compared with (its market's benchmark, from
     its data, in the place of IHSG).
   - The stream sends a snapshot of the bars Redis holds (on every connection), then each change; `end` closes it
     (renew: connect again at once; signed_out: stop; unavailable: wait). A refused request (401, 403, 404) stops the
     feed: the account or this site does not have the live prices.
   - A page nobody sees (shared/seen.ts: the browser's tab behind another, or an EDGE tab that is not shown) draws nothing
     (ERRORS M1171): what comes is kept, the newest of each bar, and given in one piece when the page is seen again (hold).
     After HIDDEN_PAUSE_MS unseen the stream closes too, and opens again with a fresh snapshot. */
import { readAhead, readRefused } from '../../../shared/opening-ask';
import { isAssetCode } from '../../../shared/instrument-code';
import { onSeen, seen } from '../../../shared/seen';
import { barKey, isIntraday, type Timeframe } from './timeframe';
import type { PriceRow } from './worker';

export const LIVE_CAPABILITY = 'terminal.dataset:live';
export const LIVE_URL = '/api/v1/live/bars';
/* EXEC-SYNC-15DES SY1b (the user 2026-12-15: "Ok A saja."): today's daily candle once an hour, more than 10 minutes
   behind, for a principal without the live prices (a visitor): edge-bff's GET /api/v1/live/hourly (live_prices.py
   hourly_cutoff), asked again at its next_at; no stream. The daily chart only (D, W, M). */
export const HOURLY_CAPABILITY = 'terminal.dataset:live_hourly';
export const HOURLY_URL = '/api/v1/live/hourly';
const HOURLY_JITTER_MS = 60_000;           // visitors spread their next ask over a minute after next_at
/** the stream's timeframes (live_prices.TIMEFRAMES, ASSET_TIMEFRAMES); a weekly or monthly chart is built from the daily bars */
export const LIVE_TIMEFRAMES = ['5m', '15m', '1h', '4h', 'D'] as const;
export const ASSET_LIVE_TIMEFRAMES = ['5m', '15m', '30m', '1h', '4h', 'D'] as const;
export const LIVE_WAIT_MS = 1500;          // a load waits at most this long for the first snapshot
export const HIDDEN_PAUSE_MS = 60_000;
const SHOWN_FIRST_MS = 100;                // where no frame comes (the browser's tab went away again): what was missed is given after this
const BACKOFF_FIRST_MS = 2000, BACKOFF_MAX_MS = 30_000, LIMITED_MS = 30_000;
/** the wait a 429 names (Retry-After, in seconds: the gateway owns its limits), else LIMITED_MS; kept within 1 s and 10 minutes */
export function retryAfterMs(res: { headers: { get(name: string): string | null } }): number {
  const s = Number(res.headers.get('Retry-After'));
  return Number.isFinite(s) && s > 0 ? Math.min(600_000, Math.max(1000, s * 1000)) : LIMITED_MS;
}
/** the series (timeframe and ticker) whose bars the page keeps after it left them (UD719): the kept loads' and their benchmarks' */
export const SERIES_KEPT = 24;
const MAX_TICKERS = 8;                     // live_prices.MAX_TICKERS: the chart's ticker, IHSG and the added assets

export interface LiveBar { tf: string; t: string; b: number; o: number; h: number; l: number; c: number; v: number | null; st: string; seq: number; p: number | null; e: number | null }
export type LiveStatus = 'off' | 'connecting' | 'live' | 'paused' | 'retrying';
export interface LiveState {
  status: LiveStatus;
  /** the feed delay of each ticker's newest bar (seconds; 600 for IDX), null when the snapshot had none */
  delay: Record<string, number | null>;
  /** when each ticker's newest bar last changed (ms): the feed's own time in a snapshot (`at_ms`), then the page's clock */
  changedAt: Record<string, number>;
  /** the hourly candle (HOURLY_URL): the cut it stands at and when the next one comes (Unix seconds); absent when streamed */
  hourly?: { asOf: number; nextAt: number } | null;
}

/** the stream's timeframe for a chart's: its own for an intraday chart the stream carries (`ticker` decides which source it
    is), the daily bars for D, W, M */
export function feedTimeframe(tf: Timeframe, ticker = ''): string | null {
  if (tf === 'D' || tf === 'W' || tf === 'M') return 'D';
  return isIntraday(tf) && (isAssetCode(ticker) ? ASSET_LIVE_TIMEFRAMES : LIVE_TIMEFRAMES as readonly string[]).includes(tf) ? tf : null;
}

const WIB_DAY = new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Jakarta', year:'numeric', month:'2-digit', day:'2-digit' });
/** a live bar's candle key: the session date of a daily bar, the exchange-clock open of an intraday bar */
export function liveKey(bar: Pick<LiveBar, 'tf' | 'b'>, offsetSeconds: number): string {
  return bar.tf === 'D' ? WIB_DAY.format(new Date(bar.b * 1000)) : barKey(bar.b, offsetSeconds);
}

/** why the live bars after the newest stored candle `storedLast` may not join it, or null when they may (or there are
    none): `behind` the bar before the first of them is newer than the stored candles (bars between are not in the
    feed: the stored prices are behind), `gap` a bar of them has no link or links to a bar that is not the one before
    it (the feed missed bars) */
export type JoinRefusal = 'behind' | 'gap';
/** the live bars after the newest stored candle `storedLast` that join it, oldest first, and why the bars after them do
    not (null: all join). UD226 (a), the user 2026-12-11: "UD208 b": a hole in the feed stops the live at the hole; the
    bars before it stay drawn, also after a reload (handOff reads the same chain). `behind` and a first bar without a link
    join nothing: whether it follows the stored candles cannot be told. */
export function joinPart(storedLast: string, live: readonly LiveBar[], keyOf: (b: LiveBar) => string): { joined: LiveBar[]; refusal: JoinRefusal | null } {
  const after = live.filter(b => keyOf(b) > storedLast).sort((a, b) => a.b - b.b);
  if (!after.length) return { joined:[], refusal:null };
  const first = after[0];
  if (storedLast) {
    if (first.p == null) return { joined:[], refusal:'gap' };
    if (keyOf({ ...first, b:first.p }) > storedLast) return { joined:[], refusal:'behind' };
  }
  for (let i = 1; i < after.length; i++) if (after[i].p !== after[i - 1].b) return { joined:after.slice(0, i), refusal:'gap' };
  return { joined:after, refusal:null };
}

/** why the live bars after `storedLast` do not all join it (joinPart), or null when they do (or there are none) */
export function joinCheck(storedLast: string, live: readonly LiveBar[], keyOf: (b: LiveBar) => string): JoinRefusal | null {
  return joinPart(storedLast, live, keyOf).refusal;
}

/** the hand-off rule: the live bars whose candle is newer than the newest stored one and that join it (joinPart), as
    price rows, oldest first */
export function handOff(stored: readonly { d: string }[], live: readonly LiveBar[], keyOf: (b: LiveBar) => string): PriceRow[] {
  const last = stored.length ? stored[stored.length - 1].d : '';
  return joinPart(last, live, keyOf).joined.map(b => ({ d:keyOf(b), o:b.o, h:b.h, l:b.l, c:b.c, v:b.v }))
    .filter(r => [r.o, r.h, r.l, r.c].every(Number.isFinite));
}

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
/** a bar of the stream, or null when its shape is not the gateway's */
export function asBar(raw: any): LiveBar | null {
  if (!raw || typeof raw !== 'object' || typeof raw.tf !== 'string' || typeof raw.t !== 'string') return null;
  if (!num(raw.b) || !num(raw.seq) || ![raw.o, raw.h, raw.l, raw.c].every(num)) return null;
  if (raw.v !== null && !num(raw.v)) return null;
  return { tf:raw.tf, t:raw.t, b:raw.b, o:raw.o, h:raw.h, l:raw.l, c:raw.c, v:raw.v, st:raw.st === 'closed' ? 'closed' : 'live', seq:raw.seq,
    p:Number.isInteger(raw.p) ? raw.p : null, e:Number.isInteger(raw.e) ? raw.e : null };
}

/** the bars the page holds, per (timeframe, ticker) and bar open; a bar's highest seq wins */
export class LiveStore {
  private series = new Map<string, Map<number, LiveBar>>();
  /** true when the bar is new, changes a value the chart draws, or changes its link (whether the bars join: joinCheck) */
  offer(bar: LiveBar): boolean {
    const id = `${bar.tf}|${bar.t}`;
    const held = this.series.get(id) || this.series.set(id, new Map()).get(id)!;
    const old = held.get(bar.b);
    if (old && old.seq >= bar.seq) return false;
    held.set(bar.b, bar);
    return !old || old.o !== bar.o || old.h !== bar.h || old.l !== bar.l || old.c !== bar.c || old.v !== bar.v || old.st !== bar.st || old.p !== bar.p;
  }
  bars(tf: string, ticker: string): LiveBar[] {
    return [...(this.series.get(`${tf}|${ticker}`)?.values() || [])].sort((a, b) => a.b - b.b);
  }
  /** a snapshot holds every bar the feed keeps of its tickers: what is held from before its first one (a ticker or a timeframe
      that was open a while ago) goes, so no hole stands between the two */
  trim(snapshot: unknown[]) {
    const first = new Map<string, number>();
    for (const raw of snapshot) { const b = asBar(raw); if (b) { const id = `${b.tf}|${b.t}`; first.set(id, Math.min(first.get(id) ?? Infinity, b.b)) } }
    for (const [id, from] of first) { const held = this.series.get(id); if (held) for (const b of [...held.keys()]) if (b < from) held.delete(b) }
  }
  /** the series asked for now go last; the oldest beyond SERIES_KEPT are dropped (a long session opens many tickers) */
  keep(ids: string[]) {
    for (const id of ids) { const held = this.series.get(id); if (held) { this.series.delete(id); this.series.set(id, held) } }
    for (const id of [...this.series.keys()].slice(0, Math.max(0, this.series.size - SERIES_KEPT))) this.series.delete(id);
  }
}

export interface SseEvent { event: string; data: string; id?: string }
/** the complete events of a text/event-stream buffer and the unfinished rest (the HTML standard's parsing, trimmed to
    what the gateway sends: event, data, id, retry, comments) */
export function sseEvents(buffer: string): { events: SseEvent[]; rest: string } {
  const events: SseEvent[] = [];
  const text = buffer.replace(/\r\n?/g, '\n');
  let start = 0, end: number;
  while ((end = text.indexOf('\n\n', start)) >= 0) {
    let event = 'message', id: string | undefined;
    const data: string[] = [];
    for (const line of text.slice(start, end).split('\n')) {
      if (!line || line.startsWith(':')) continue;
      const at = line.indexOf(':'), name = at < 0 ? line : line.slice(0, at);
      const value = at < 0 ? '' : line.slice(at + 1).replace(/^ /, '');
      if (name === 'event') event = value; else if (name === 'data') data.push(value); else if (name === 'id') id = value;
    }
    if (data.length) events.push({ event, data:data.join('\n'), ...(id !== undefined ? { id } : {}) });
    start = end + 2;
  }
  return { events, rest:text.slice(start) };
}

/** the length of an intraday timeframe by its name ("5m", "4h"), or 0 */
export function timeframeMs(tf: string): number { const m = /^(\d+)([mh])$/.exec(tf); return m ? +m[1] * (m[2] === 'h' ? 3_600_000 : 60_000) : 0 }

type Fetch = (url: string, init: RequestInit) => Promise<Response>;
interface FeedOptions { fetch?: Fetch; now?: () => number; sleep?: (ms: number, signal: AbortSignal) => Promise<void> }
const pause = (ms: number, signal: AbortSignal) => new Promise<void>(done => {
  const t = setTimeout(done, ms); signal.addEventListener('abort', () => { clearTimeout(t); done() }, { once:true });
});

/** one stream for the chart's timeframe and tickers; the page's builds come and go, the feed stays */
export class LiveFeed {
  readonly store = new LiveStore();
  state: LiveState = { status:'off', delay:{}, changedAt:{} };
  private wanted: { tf: string; tickers: string[] } | null = null;
  private base: { tf: string; symbol: string; bench: string | null } | null = null;
  private extra: string[] = [];
  private refused = false;
  /** hourly mode (setMode): the hourly candle instead of the stream */
  private hourlyMode = false;
  /** the tickers this principal holds (setHolds; the session's terminal.tickers): a request names no other, so a plan
     limited to some tickers (a visitor's, Free's) is never refused for IHSG or an added asset it does not hold */
  private holds: (ticker: string) => boolean = () => true;
  private ctl: AbortController | null = null;
  private gen = 0;
  private hidden = false;
  /** while nobody sees the page: the bars that came, the newest of each, and whether the state changed; null: given at once */
  private held: { bars: Map<string, LiveBar>; state: boolean } | null = null;
  /** the stream whose snapshot came (its series), and until when each series was followed (UD719, upToDate) */
  private followed: string[] = [];
  private leftAt = new Map<string, number>();
  private firstSnapshot: Promise<void> = Promise.resolve();
  private settleFirst: () => void = () => {};
  private barListeners = new Set<(bars: LiveBar[]) => void>();
  private stateListeners = new Set<(s: LiveState) => void>();
  private fetchFn: Fetch; private now: () => number; private sleep: (ms: number, signal: AbortSignal) => Promise<void>;

  constructor(opts: FeedOptions = {}) {
    // UD601: the stream the EDGE shell opened already for this opening, when it is this very one (shared/opening-ask.ts)
    this.fetchFn = opts.fetch || (async (url, init) => await readAhead(url, init?.signal) || fetch(url, init));
    this.now = opts.now || (() => Date.now());
    this.sleep = opts.sleep || pause;
  }

  /** the chart's stream: its ticker and what Statistics compares it with (`bench`: IHSG, or its own market's; null: nothing),
      and the added assets while the ticker and timeframe stay */
  chart(tf: string, symbol: string, bench: string | null = 'IHSG') {
    if (!this.on(tf, symbol)) { this.base = { tf, symbol, bench }; this.extra = [] }
    this.base!.bench = bench;
    this.want(tf, this.names());
  }
  /** whether the stream is this chart's */
  on(tf: string, symbol: string) { return !!this.base && this.base.tf === tf && this.base.symbol === symbol }
  private names() { const b = this.base!; return [b.symbol, ...(b.bench ? [b.bench] : []), ...this.extra] }
  /** the added assets of the chart (assets.ts), streamed beside it */
  assets(tickers: string[]) {
    if (!this.base) return;
    this.extra = tickers.filter(t => t !== this.base!.symbol && t !== this.base!.bench);
    this.want(this.base.tf, this.names());
  }
  /** the stream for these tickers of the timeframe; the same request keeps the open stream */
  want(tf: string, tickers: string[]) {
    if (this.refused) return;
    if (this.hourlyMode && tf !== 'D') { this.stop(); return }          // the hourly candle is a daily one
    const names = [...new Set(tickers.filter(t => t && this.holds(t)))].slice(0, MAX_TICKERS);
    if (!names.length) { this.stop(); return }
    if (this.wanted && this.wanted.tf === tf && this.wanted.tickers.join(',') === names.join(',')) return;
    const sameTf = this.wanted?.tf === tf;
    this.wanted = { tf, tickers:names };
    if (!sameTf) this.state = { status:'off', delay:{}, changedAt:{} };      // the bars stay: a timeframe that comes back starts from them (UD719)
    this.store.keep(names.map(t => `${tf}|${t}`));
    this.open();
  }
  /** the hourly candle instead of the stream (a principal holding HOURLY_CAPABILITY and not LIVE_CAPABILITY) */
  setMode(hourly: boolean) { if (hourly !== this.hourlyMode) { this.hourlyMode = hourly; this.refused = false; this.stop() } }
  /** which tickers a request may name (the session's terminal.tickers; every one when it has no list) */
  setHolds(holds: (ticker: string) => boolean) { this.holds = holds }
  /** no stream (a bond, a chart the feed does not carry, an account without the live prices) */
  stop() { this.wanted = null; this.base = null; this.extra = []; this.close(); if (this.state.status !== 'off') this.setState({ status:'off' }) }
  /** the tickers streamed now */
  tickers(): string[] { return this.wanted?.tickers.slice() || [] }
  /** resolves at the first snapshot of the current stream, or after `ms` */
  ready(ms = LIVE_WAIT_MS): Promise<void> {
    if (!this.wanted || this.state.status === 'off' && !this.ctl) return Promise.resolve();
    return Promise.race([this.firstSnapshot, new Promise<void>(done => setTimeout(done, ms))]);
  }
  /** UD719: whether the bars held of a series that was left are those of now, but for the newest candle's own values: no candle can
      have opened since the stream last followed it (the same step of its timeframe). Else the chart waits for the snapshot */
  upToDate(tf: string, ticker: string): boolean {
    const at = this.leftAt.get(`${tf}|${ticker}`), step = tf === 'D' ? 86_400_000 : timeframeMs(tf);
    return at !== undefined && !!step && Math.floor(at / step) === Math.floor(this.now() / step);
  }
  /** the stream ended: its series were followed until now */
  private leave() { for (const id of this.followed) this.leftAt.set(id, this.now()); this.followed = [] }
  onBars(fn: (bars: LiveBar[]) => void) { this.barListeners.add(fn); return () => { this.barListeners.delete(fn) } }
  onState(fn: (s: LiveState) => void) { this.stateListeners.add(fn); return () => { this.stateListeners.delete(fn) } }
  /** nobody sees the page (`on`): what comes is kept, not given; else what was kept is given now, in one piece */
  hold(on: boolean) {
    if (on === !!this.held) return;
    if (on) { this.held = { bars:new Map(), state:false }; return }
    const { bars, state } = this.held!;
    this.held = null;
    if (state) this.setState({});
    this.emit([...bars.values()].sort((a, b) => a.b - b.b));
  }
  /** the page was hidden (a later stream would only queue up bars nobody sees) or shown again */
  setHidden(hidden: boolean) {
    if (hidden === this.hidden) return;
    this.hidden = hidden;
    if (hidden) this.close(); else if (this.wanted) this.open();
    if (hidden && this.wanted && this.state.status !== 'off') this.setState({ status:'paused' });
  }

  private setState(part: Partial<LiveState>) {
    this.state = { ...this.state, ...part };
    if (this.held) { this.held.state = true; return }
    this.stateListeners.forEach(fn => fn(this.state));
  }
  private close() { this.leave(); this.gen++; this.ctl?.abort(); this.ctl = null }
  private open() {
    this.close();
    if (!this.wanted || this.hidden) return;
    let settle!: () => void;
    this.firstSnapshot = new Promise<void>(done => { settle = done });
    this.settleFirst = settle;
    this.setState({ status:this.state.status === 'live' ? 'live' : 'connecting' });
    void this.run(this.gen, this.wanted);
  }

  private async run(gen: number, wanted: { tf: string; tickers: string[] }) {
    if (this.hourlyMode) return this.runHourly(gen, wanted);
    let backoff = BACKOFF_FIRST_MS;
    while (gen === this.gen) {
      const ctl = this.ctl = new AbortController();
      let wait = backoff;
      try {
        // without `since`: every bar Redis holds, two days of them (REDIS_CANDLE_TTL_S); the address is the same every time,
        // so the shell can open the stream ahead of the page (UD601)
        const url = `${LIVE_URL}?tf=${encodeURIComponent(wanted.tf)}&tickers=${encodeURIComponent(wanted.tickers.join(','))}`;
        const res = await this.fetchFn(url, { signal:ctl.signal, credentials:'same-origin', cache:'no-store', headers:{ Accept:'text/event-stream' } });
        if (gen !== this.gen) return;
        if (!res.ok) readRefused(url);
        if (res.status === 401 || res.status === 403 || res.status === 404) {   // not this account's or this site's
          this.refused = true; this.wanted = null; this.settleFirst(); this.setState({ status:'off' }); return;
        }
        if (!res.ok || !res.body) { wait = res.status === 429 ? retryAfterMs(res) : backoff; throw new Error(`live ${res.status}`) }
        const ended = await this.read(gen, res.body);
        if (gen !== this.gen) return;
        if (ended === 'signed_out') { this.wanted = null; this.setState({ status:'off' }); return }
        if (ended === 'renew') { backoff = BACKOFF_FIRST_MS; continue }       // the gateway's own renewal: at once
      } catch (_) {
        if (gen !== this.gen) return;
      }
      this.leave();
      this.settleFirst();
      if (this.state.status !== 'off') this.setState({ status:'retrying' });
      await this.sleep(wait + Math.random() * 500, ctl.signal);
      backoff = Math.min(BACKOFF_MAX_MS, backoff * 2);
    }
  }

  /** the hourly candle: one answer, then the next at its next_at (with a little jitter); a refusal stops for good */
  private async runHourly(gen: number, wanted: { tf: string; tickers: string[] }) {
    let backoff = BACKOFF_FIRST_MS;
    while (gen === this.gen) {
      const ctl = this.ctl = new AbortController();
      let wait = backoff;
      try {
        const url = `${HOURLY_URL}?tickers=${encodeURIComponent(wanted.tickers.join(','))}`;
        const res = await this.fetchFn(url, { signal:ctl.signal, credentials:'same-origin', headers:{ Accept:'application/json' } });
        if (gen !== this.gen) return;
        if (res.status === 401 || res.status === 403 || res.status === 404) {
          this.refused = true; this.wanted = null; this.settleFirst(); this.setState({ status:'off' }); return;
        }
        if (!res.ok) { wait = res.status === 429 ? retryAfterMs(res) : backoff; throw new Error(`hourly ${res.status}`) }
        const data: any = await res.json();
        if (gen !== this.gen) return;
        const changed = this.accept(Array.isArray(data?.bars) ? data.bars : []);
        const asOf = num(data?.as_of) ? data.as_of as number : 0, nextAt = num(data?.next_at) ? data.next_at as number : 0;
        const delay: Record<string, number | null> = {};
        for (const t of wanted.tickers) delay[t] = asOf ? Math.max(0, Math.round(this.now() / 1000) - asOf) : null;
        this.setState({ status:'live', delay, hourly:asOf ? { asOf, nextAt } : null });
        this.settleFirst();
        this.emit(changed);
        backoff = BACKOFF_FIRST_MS;
        wait = Math.max(60_000, nextAt * 1000 - this.now()) + Math.random() * HOURLY_JITTER_MS;
      } catch (_) {
        if (gen !== this.gen) return;
        this.settleFirst();
        if (this.state.status !== 'off') this.setState({ status:'retrying' });
        backoff = Math.min(BACKOFF_MAX_MS, backoff * 2);
      }
      await this.sleep(wait, ctl.signal);
    }
  }

  /** reads one stream to its end: the reason of its `end`, or '' when the connection broke */
  private async read(gen: number, body: ReadableStream<Uint8Array>): Promise<string> {
    const reader = body.getReader(), text = new TextDecoder();
    let buffer = '';
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done || gen !== this.gen) return '';
        buffer += text.decode(value, { stream:true });
        const { events, rest } = sseEvents(buffer);
        buffer = rest;
        for (const e of events) {
          const reason = this.take(e);
          if (reason) return reason;
        }
      }
    } finally {
      reader.cancel().catch(() => {});
    }
  }

  private take(e: SseEvent): string {
    let data: any;
    try { data = JSON.parse(e.data) } catch (_) { return '' }
    if (e.event === 'snapshot') {
      this.store.trim(Array.isArray(data?.bars) ? data.bars : []);
      const changed = this.accept(Array.isArray(data?.bars) ? data.bars : []);
      if (this.wanted) this.followed = this.wanted.tickers.map(t => `${this.wanted!.tf}|${t}`);
      const delay: Record<string, number | null> = {};
      // a snapshot repeats what the feed already gave: its time is the feed's, not the moment the page opened (ERRORS M1098)
      const changedAt = { ...this.state.changedAt };
      for (const [t, at] of Object.entries(data?.at_ms || {})) if (num(at)) changedAt[t] = at as number;
      this.state = { ...this.state, changedAt };
      for (const [t, s] of Object.entries(data?.delay_s || {})) delay[t] = num(s) ? s as number : null;
      this.setState({ status:data?.worker && data?.live !== false ? 'live' : 'paused', delay:{ ...this.state.delay, ...delay } });
      this.settleFirst();
      this.emit(changed);
    } else if (e.event === 'bars') {
      const changed = this.accept(Array.isArray(data) ? data : []);
      if (this.state.status !== 'live') this.setState({ status:'live' });
      this.emit(changed);
    } else if (e.event === 'ping') {
      const status: LiveStatus = data?.worker && data?.live !== false ? 'live' : 'paused';
      if (status !== this.state.status) this.setState({ status });
    } else if (e.event === 'end') {
      return typeof data?.reason === 'string' ? data.reason : 'renew';
    }
    return '';
  }
  private accept(raw: unknown[]): LiveBar[] {
    const wanted = this.wanted, changed: LiveBar[] = [];
    if (!wanted) return changed;
    const at = this.now(), touched = new Set<string>();
    for (const item of raw) {
      const bar = asBar(item);
      if (!bar || bar.tf !== wanted.tf || !wanted.tickers.includes(bar.t)) continue;
      if (this.store.offer(bar)) { changed.push(bar); touched.add(bar.t) }
    }
    if (touched.size) {
      const changedAt = { ...this.state.changedAt };
      touched.forEach(t => { changedAt[t] = at });
      this.state = { ...this.state, changedAt };
    }
    return changed;
  }
  private emit(bars: LiveBar[]) {
    if (!bars.length) return;
    if (this.held) { for (const b of bars) this.held.bars.set(`${b.tf}|${b.t}|${b.b}`, b); return }
    this.barListeners.forEach(fn => { try { fn(bars) } catch (err) { console.error('Terminal: a live update could not be drawn', err) } });
  }
}

/** the page's one feed */
export const liveFeed = new LiveFeed();
if (typeof document !== 'undefined') {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const follow = (on: boolean) => {
    if (timer) { clearTimeout(timer); timer = null }
    if (!on) { liveFeed.hold(true); timer = setTimeout(() => liveFeed.setHidden(true), HIDDEN_PAUSE_MS); return }
    liveFeed.setHidden(false);
    // the page comes back as it was, in the frame that shows it; what it missed is drawn right after that frame is on the screen
    const give = () => { if (timer !== mine) return; clearTimeout(mine); timer = null; liveFeed.hold(false) };
    const mine = timer = setTimeout(give, SHOWN_FIRST_MS);
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(give)));
  };
  onSeen(follow);
  if (!seen()) follow(false);                                // started behind another tab
}
