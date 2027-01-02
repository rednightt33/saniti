/* EXEC-TERMINAL-ALERTS A5: the bars an alert reads, per (ticker, timeframe): the published bars (terminal-api, the
   backtest worker's client and decoders: one way to read a file) joined with the live bars from Redis (live.ts), as a
   Calc of the shared core with IHSG's bars of the same timeframe (a vs-index transform) and, for a Flow alert, the
   stock's broker rows as columns, their basis and today's broker classification (the Backtest's reading, grammar.ts).
   - 5m, 15m, 1h, 4h: the published intraday bars of the timeframe and Redis's bars of it;
   - 1D: the published daily bars and Redis's D bar of the session;
   - 1W, 1M: built from those daily bars by the Terminal's own rule (terminal/src/data/timeframe.ts aggregateRows: a week
     Monday to Friday keyed by its first session, a calendar month); the running week or month is one bar that is still
     forming until its period has ended and its last session closed.
   When a bar's close is known: a published daily bar at its session's end (16:30 WIB, idx-redis-worker's D end), a
   published intraday bar at its open plus its length, a live bar from Redis as live.ts reads it.
   The published files are read again at most every `refreshMs` (terminal.ts caches a file by its hash, so a reread costs
   one manifest unless a file changed). */
import { Calc } from '../../edge-bff/backtest/src/core/conditions.ts';
import { DataError, INDEX_TICKER } from '../../edge-bff/backtest/src/core/datafile.ts';
import type { BrokerColumns, BasisAction, TradeDays } from '../../edge-bff/backtest/src/core/datafile.ts';
import { tfMinutes } from '../../edge-bff/backtest/src/core/timekey.ts';
import type { Bars } from '../../edge-bff/terminal/src/calc/indicators.ts';
import { aggregateRows, bucketKey } from '../../edge-bff/terminal/src/data/timeframe.ts';
import type { TerminalClient, Dataset } from '../../backtest-worker/src/terminal.ts';
import { REDIS_TF, WIB_OFFSET_S, joinLive, openOfKey } from './live.ts';
import type { LiveBar } from './live.ts';
import { SourceGate } from './gate.ts';
import { FEED_STALE_MS } from './feed.ts';

export const ALERT_TIMEFRAMES = ['5m', '15m', '1h', '4h', '1D', '1W', '1M'] as const;
export const isIntradayAlertTf = (tf: string) => tf === '5m' || tf === '15m' || tf === '1h' || tf === '4h';
const DAY_END = 'T16:30:00+07:00';

/** A ticker's published bars of one timeframe (daily: 'D'), with what a Flow alert reads. */
export interface History {
  dates: string[]; bars: Bars; generated: string | null;
  broker?: { columns: BrokerColumns; basis?: readonly BasisAction[] } | null;
  /** the stock's HAKA/HAKI by session, for an alert that reads it (contract.ts readsBoth) */
  trade?: TradeDays | null;
  /** its broker data and HAKA/HAKI were let go after they were read (TerminalHistory.release): the bars and the stamp alone */
  light?: true;
}
export interface HistorySource {
  /** null when terminal-api does not publish the ticker's bars of that timeframe; `whole`: with its broker data, loaded again where it was let go */
  history(ticker: string, timeframe: 'D' | string, flow: boolean, trade?: boolean, whole?: boolean): Promise<History | null>;
  /** the broker data of a ticker whose alerts read it once a day, and have read it, is let go until one needs it again (ERRORS M2070) */
  release?(ticker: string, timeframe: 'D' | string, trade?: boolean): void;
  classification(): Promise<Record<string, string>>;
  /** after a reading: what no alert has read for a while is let go (ERRORS M1764) */
  sweep?(now: number): void;
}
/** The live bars' source; `gate` (check round r2 L-01, gate.ts) and `newest` (r2 L-04: the open of the newest live bar read,
    ms) are its state when the worker keeps one (server.ts main); a source without them is read at every reading. */
export interface LiveSource { read(tf: string, ticker: string, sinceS: number): Promise<LiveBar[]>; gate?: SourceGate; newest?: { at: number };
  /** when the worker that writes the live bars last heard from its feed (ms), null: it is gone (feed.ts). Without it the bars are taken as they are */
  heard?(): Promise<number | null> }

export interface Frame {
  keys: string[];
  closeMs: (number | null)[];
  calc: Calc;
  /** changes when the bars change (the evaluation is kept while it does not) */
  stamp: string;
  /** the live bars were read (false: Redis not configured or not reachable; the published bars alone) */
  live: boolean;
  /** the same candles with one close replaced: what an alert would read had candle `i` its last price at `price` (touch.ts); made once for a price, let go with `calc` */
  what(i: number, price: number): Calc;
  /** the Calcs that were built (an alert of the frame was read): for the loop to let go of what they computed */
  built(): Calc[];
  /** the stamp alone, without the broker data (HistorySource.release): enough while no alert of the frame has to be read */
  light?: true;
  /** a coin's pair (coins.ts), the name its chart has */
  pair?: string;
  /** null: the newest candle is the price now; else why it is not, in the words of WHY (engine.ts step `current`; told to edge-bff for the alert's owner) */
  why: Blind | null;
}
/** why alerts of a (ticker, timeframe) are not read as they should be now (sites.ts, /health `blind`) */
export type Blind = 'live_down' | 'live_stopped' | 'live_gap' | 'no_data' | 'no_contract' | 'contract_stopped' | 'files_down' | 'no_figure' | 'failed' | 'unreadable';

interface Rows { dates: string[]; O: number[]; H: number[]; L: number[]; C: number[]; V: (number | null)[]; closeMs: (number | null)[]; stamp: string; live: boolean }

const arr = (x: ArrayLike<unknown>) => Array.from(x, v => (typeof v === 'number' && Number.isFinite(v) ? v : null)) as (number | null)[];
/** A published column as the frames read it: an array of finite numbers and nulls. A column that already is one (the
    decoder's own arrays, datafile.ts priceSeries) is taken as it is, not copied: nothing here writes to it. */
function column(x: ArrayLike<unknown>): (number | null)[] {
  if (!Array.isArray(x)) return arr(x);
  for (let i = 0; i < x.length; i++) { const v = x[i]; if (v !== null && !(typeof v === 'number' && Number.isFinite(v))) return arr(x) }
  return x as (number | null)[];
}

/* EXEC-ALERT-LINE-GAP L2 (the load test of 2026-12-18, scripts/loadtest.ts: 10,000 alerts took 26-28 s a live reading, the
   budget is 5 s of the 15 s cycle): the published bars are converted once per published file (a History object, which
   TerminalHistory keeps while the file does not change), not at every reading; a reading copies them only to add the live
   bars, and only when an alert of the frame is read (a stamp it has not read: `join` below). */
const PUBLISHED = new WeakMap<History, Rows>();
function publishedOf(h: History, base: string): Rows {
  let p = PUBLISHED.get(h);
  if (!p) {
    const n = h.dates.length, closeOf = base === 'D' ? (d: string) => Date.parse(d + DAY_END) : (k: string) => openOfKey(k) * 1000 + tfMinutes(base) * 60_000;
    p = { dates: h.dates, O: column(h.bars.O) as number[], H: column(h.bars.H) as number[], L: column(h.bars.L) as number[], C: column(h.bars.C) as number[],
      V: column(h.bars.V), closeMs: h.dates.map(closeOf), stamp: `${h.generated ?? ''}:${n}`, live: false };
    PUBLISHED.set(h, p);
  }
  return p;
}

/** The published bars of (ticker, timeframe's base) and the live ones read with them: the stamp of the two, and `join`,
    the bars as one (`live` null, or no live bar: the published bars themselves, the same object while the file does not
    change; never mutated). */
interface Read { stamp: string; live: boolean; why: Blind | null; history: History; join(): Rows }
async function rows(ticker: string, base: string, flow: boolean, src: HistorySource, live: LiveSource | null, trade = false, whole = false): Promise<Read | null> {
  const h = await src.history(ticker, base, flow, trade, whole);
  if (!h) return null;
  const p = publishedOf(h, base), n = p.dates.length;
  if (!live) return { stamp: p.stamp, live: false, why: null, history: h, join: () => p };
  const last = n ? h.dates[n - 1] : null, since = last ? openOfKey(last) : 0;
  let got: ReturnType<typeof joinLive> = [], stamp = p.stamp, read = false;
  // check round r2 L-01 (gate.ts): while the live source is down no call is made to it; the alert reads the published bars
  const gate = live.gate;
  if (gate && !gate.open()) stamp += ':nolive';
  else try {
    // ERRORS D2-01: a live read is bounded, so no hang of the source can stop the worker's cycle
    const bars = await within(live.read(base, ticker, since), LIVE_READ_MS);
    got = joinLive(last, bars, base);
    stamp += `:${got.length}:${got.length ? got[got.length - 1].seq : 0}`;
    read = true;
    gate?.ok();
    // check round r2 L-04: the newest live bar the source holds, so a feed that stopped writing while Redis still answers is
    // seen (/health live_source.newest_bar_at)
    const newest = bars.length ? bars[bars.length - 1].b * 1000 : 0;
    if (live.newest && newest > live.newest.at) live.newest.at = newest;
  } catch (e) {
    // ERRORS D-11: a live price source that cannot be read is no longer silent: /health says when it last answered and
    // when it failed, and the log says so (at most once a minute); the alert reads the published bars meanwhile; r2 L-01:
    // the source is then down for its backoff, so a hang costs one wait per reading, not one per pair
    stamp += ':nolive';
    if (gate) gate.fail(e);
    else LIVE_HEALTH_LOG(e);
  }
  let joined: Rows | undefined;
  const join = (): Rows => {
    if (joined) return joined;
    if (!got.length) return joined = p;
    const r: Rows = { dates: [...p.dates], O: [...p.O], H: [...p.H], L: [...p.L], C: [...p.C], V: [...p.V], closeMs: [...p.closeMs], stamp, live: read };
    for (const x of got) { r.dates.push(x.key); r.O.push(x.o); r.H.push(x.h); r.L.push(x.l); r.C.push(x.c); r.V.push(x.v); r.closeMs.push(x.closedMs) }
    return joined = r;
  };
  let why: Blind | null = read ? null : 'live_down';
  if (read && live.heard) { const at = await live.heard().catch(() => null); if (at === null || Date.now() - at > FEED_STALE_MS) why = 'live_stopped' }
  return { stamp, live: read, why, history: h, join };
}

const LIVE_READ_MS = 8000;
const within = <T,>(p: Promise<T>, ms: number): Promise<T> => new Promise<T>((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('The live price source did not answer in time.')), ms);
  p.then(v => { clearTimeout(t); resolve(v) }, e => { clearTimeout(t); reject(e) });
});

/** a live source without a gate (a test's) still says when it fails (ERRORS D-11), at most once a minute */
let liveLoggedAt = 0;
function LIVE_HEALTH_LOG(e: unknown): void {
  const t = Date.now();
  if (t - liveLoggedAt > 60_000) { liveLoggedAt = t; console.warn(JSON.stringify({ event: 'alert_live_unreadable', error: (e as Error)?.name || 'Error' })) }
}

/** Weekly or monthly bars from daily rows (aggregateRows), each keyed by its first session; the running one closes at its
    last weekday's close (ERRORS T-02), else when its period has ended. */
/** The end of the week or month a date falls in (WIB): the next Monday 00:00, the next month's first day 00:00. */
export function periodEnd(date: string, t: 'W' | 'M'): number {
  const k = bucketKey(date, t);
  if (t === 'M') { const [y, m] = k.split('-').map(Number); return Date.parse(`${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01T00:00:00+07:00`) }
  return Date.parse(k + 'T00:00:00+07:00') + 7 * 86400_000;
}

export function periodRows(d: Rows, tf: '1W' | '1M', now: number): Rows {
  const t = tf === '1W' ? 'W' : 'M';
  const agg = aggregateRows(d.dates.map((x, i) => ({ d: x, o: d.O[i], h: d.H[i], l: d.L[i], c: d.C[i], v: d.V[i] })), t);
  const last = new Map<string, number>();
  d.dates.forEach((x, i) => last.set(bucketKey(x, t), i));
  const end = (first: string): number => periodEnd(first, t);
  /* ERRORS T-02: the newest week or month closes at the close of its last weekday's session (Friday; a month's last
     weekday), so a bar-close alert reads it then, within the catch-up window; when that weekday has no session (a holiday)
     the period closes when it ends, dated then (a close 55 hours before would be passed over as too old) */
  const lastWeekday = (first: string): string => {
    for (let ms = end(first) - 86400_000; ; ms -= 86400_000) {
      const wib = new Date(ms + 7 * 3600_000), w = wib.getUTCDay();
      if (w !== 0 && w !== 6) return wib.toISOString().slice(0, 10);
    }
  };
  const closeMs = agg.map((b, j) => {
    const i = last.get(bucketKey(b.d, t)) as number, lastClose = d.closeMs[i];
    // check round r2 E-01: an earlier period whose last weekday had no session is dated at its end too, as the newest one is
    // (a close dated at its last session, days before, was passed over as too old once the next period's bar arrived)
    if (j < agg.length - 1) { const c = lastClose ?? Date.parse(d.dates[i] + DAY_END); return d.dates[i].slice(0, 10) === lastWeekday(b.d) ? c : Math.max(c, end(b.d)) }
    if (lastClose === null) return null;
    if (d.dates[i].slice(0, 10) === lastWeekday(b.d)) return lastClose;
    return now >= end(b.d) ? Math.max(lastClose, end(b.d)) : null;
  });
  return { dates: agg.map(b => b.d), O: agg.map(b => b.o), H: agg.map(b => b.h), L: agg.map(b => b.l), C: agg.map(b => b.c), V: agg.map(b => b.v),
    closeMs, stamp: d.stamp, live: d.live };
}

const barsOf = (r: Rows): Bars => ({ O: r.O, H: r.H, L: r.L, C: r.C, V: r.V as number[] });

/** `what` of a frame, and the Calcs it made (`others`) */
export function whats(closes: () => readonly number[], make: (C: number[]) => Calc): { others: Map<string, Calc>; what(i: number, price: number): Calc } {
  const others = new Map<string, Calc>();
  return { others, what: (i, price) => { const k = `${i}|${price}`; let c = others.get(k); if (!c) { const C = [...closes()]; C[i] = price; others.set(k, c = make(C)) } return c } };
}

/** The frame of (ticker, alert timeframe), or null when the ticker has no published bars of it. `once`: the readings of one
    cycle (IHSG's bars, read once for every pair of the cycle rather than once per pair). The Calc is built only when an
    alert of the frame is read again (a stamp it has not read), so a reading where nothing changed costs no Calc.
    A Flow alert (reads_flow) is read at its broker data dates only (engine.ts), so its frame takes no live bar: its stamp,
    and the reading kept with it, hold through the session until the published files change (EXEC-ALERT-LINE-GAP L2).
    `mixed` (an alert that reads the bars and the broker data, EXEC-ALERT-LINE-GAP decision 6): the frame takes the live bar.
    Every frame that reads broker data carries, at each Flow series, the latest published value onto an empty bar (the
    bars after the broker data, a candle inside it without a value: CalcMeta.carryFlow, ERRORS T-07; check round r2 P-01:
    a transform over a Flow line, such as gap, reads it so, and its result is never carried as a whole). */
export async function buildFrame(ticker: string, timeframe: string, flow: boolean, src: HistorySource, live: LiveSource | null, now: number,
  once: Map<string, Promise<unknown>> = new Map(), mixed = false, trade = false, whole = true): Promise<Frame | null> {
  const base = isIntradayAlertTf(timeframe) ? timeframe : 'D', liveOf = flow && !mixed ? null : live, period = timeframe === '1W' || timeframe === '1M';
  const own = await rows(ticker, base, flow, src, liveOf, trade, flow && whole);
  if (!own) return null;
  let ix: Read | null = null;
  if (ticker !== INDEX_TICKER) {
    const k = `ix|${base}|${!!liveOf}`;
    if (!once.has(k)) once.set(k, rows(INDEX_TICKER, base, false, src, liveOf).catch(() => null));
    ix = await once.get(k) as Read | null;
  }
  const broker = flow && own.history.broker ? { broker: { columns: own.history.broker.columns, classification: await src.classification(), ...(own.history.broker.basis ? { basis: own.history.broker.basis } : {}), ...(own.history.trade ? { trade: own.history.trade } : {}) } } : {};
  // the bars themselves (the copy that takes the live bars, the weekly or monthly bars) and the Calc are made when an alert
  // of the frame is read: a reading where the stamp did not change makes neither
  let r: Rows | undefined, calc: Calc | undefined;
  const bars = (): Rows => r ??= period ? periodRows(own.join(), timeframe as '1W' | '1M', now) : own.join();
  const make = (C?: number[]): Calc => {
    const b = C ? { ...bars(), C } : bars();
    let index: { dates: string[]; bars: Bars } | undefined;
    if (ix) { const ir = period ? periodRows(ix.join(), timeframe as '1W' | '1M', now) : ix.join(); index = { dates: ir.dates, bars: barsOf(ir) } }
    return new Calc(barsOf(b), undefined, { ticker, dates: b.dates, ...(index ? { index } : {}), ...broker, ...(flow ? { carryFlow: true } : {}), ...(flow && own.history.broker ? { flowShare: own.history.broker.columns } : {}) });
  };
  /* check round r2 E-01: a week or month whose last weekday had no session (a holiday) closes by the clock, when it ends
     (periodRows, ERRORS T-02), with no new bar; the stamp says whether the newest period has ended, so the reading kept
     for the running period is read again then and a bar-close alert fires (before, it waited for the next period's first
     live bar, by then past the catch-up window, and the week was lost) */
  const lastDate = own.history.dates[own.history.dates.length - 1];
  const ended = period && lastDate ? (now >= periodEnd(lastDate, timeframe === '1W' ? 'W' : 'M') ? ':ended' : ':open') : '';
  const w = whats(() => bars().C, make);
  return { get keys() { return bars().dates }, get closeMs() { return bars().closeMs }, get calc() { return calc ??= make() },
    stamp: `${timeframe}:${own.stamp}${ended}`, live: own.live, why: own.why, what: w.what, built: () => [...(calc ? [calc] : []), ...w.others.values()], ...(own.history.light ? { light: true as const } : {}) };
}

/* ---- terminal-api ------------------------------------------------------------------------------------------------- */

/** terminal-api through the backtest worker's client: a ticker's published bars, kept `refreshMs`, then asked again.
    When terminal-api names the same files as the kept ones (their sha256 and the manifest's time), the kept History is
    answered as it is: no file is read or decoded again, and what is kept per History object stays (the converted bars
    above; the Flow computations of its broker data, CalcMeta.flowShare). Before, every refresh decoded every ticker again
    and handed new objects, so each ticker's Flow lines were computed again at the next live bar, every `refreshMs`.
    When only some files changed, the History is read again and keeps the broker data object of unchanged broker files. */
export class TerminalHistory implements HistorySource {
  private kept = new Map<string, { at: number; used: number; h: History | null; files: string | null; broker: string | null }>();
  sweep(now: number): void { for (const [k, x] of this.kept) if (now - x.used > 600_000) this.kept.delete(k) }
  private refs: { at: number; c: Record<string, string> } | null = null;
  private client: Pick<TerminalClient, 'bundle' | 'loadTicker' | 'reference'>; private refreshMs: number; private now: () => number;
  /** check round r2 L-05: the published files' source, down for a backoff after a failure (gate.ts; /health files_source) */
  readonly gate = new SourceGate('files');
  /** files decoded and refreshes answered by the kept History (for the tests and the log) */
  stats = { loads: 0, same: 0 };
  constructor(client: Pick<TerminalClient, 'bundle' | 'loadTicker' | 'reference'>, refreshMs: number, now: () => number = Date.now) { this.client = client; this.refreshMs = refreshMs; this.now = now }
  /** ERRORS M2070: what an alert that reads the broker data once a day computed is kept by the loop; the rows themselves (4-25 MB a stock) stayed for as long as such an alert lived, since every reading asks for the stock */
  release(ticker: string, timeframe: string, trade = false): void {
    const got = this.kept.get(`${ticker}|${timeframe}|true|${trade}`), h = got?.h;
    if (h && !h.light) got!.h = { dates: h.dates, bars: h.bars, generated: h.generated, broker: null, ...(trade ? { trade: null } : {}), light: true };
  }
  async history(ticker: string, timeframe: string, flow: boolean, trade = false, whole = false): Promise<History | null> {
    const k = `${ticker}|${timeframe}|${flow}|${trade}`, held = this.kept.get(k); if (held) held.used = this.now();
    // its broker data was let go and an alert has to read it: as a stock never read before, it is loaded or, with the source away, waited for
    const got = whole && held?.h?.light ? undefined : held;
    if (got && this.now() - got.at < this.refreshMs) return got.h;
    // check round r2 L-05: while terminal-api is down (gate.ts) no file is asked for: the kept bars are read (a ticker never
    // read yet waits); asked again after the backoff
    if (!this.gate.open(this.now())) {
      if (got) return got.h;
      throw new Error('The published files are not readable now (terminal-api down); asked again shortly.');
    }
    const datasets: Dataset[] = flow ? ['price', 'broker', 'events', ...(trade ? ['trade_flow'] as Dataset[] : [])] : ['price'], tf = timeframe !== 'D' ? timeframe : undefined;
    const filesOf = (generated: string | null, files: readonly { dataset: string; sha256: string }[]) => `${generated ?? ''}|${files.map(f => `${f.dataset}:${f.sha256}`).sort().join(',')}`;
    let h: History | null = null, files: string | null = null, brokerFiles: string | null = null;
    try {
      if (got?.h && got.files !== null) {
        const b = await this.client.bundle(ticker, datasets, tf);
        this.gate.ok(this.now());                 // r2 L-05: the source answered
        const named = Object.entries(b.datasets).flatMap(([dataset, d]) => (d?.files ?? []).map(f => ({ dataset, sha256: f.sha256 })));
        if (filesOf(b.generated_at, named) === got.files) { got.at = this.now(); this.stats.same++; return got.h }
      }
      const t = await this.client.loadTicker(ticker, datasets, { keepBrokerRows: false, keepBrokerColumns: flow, ...(tf !== undefined ? { timeframe: tf } : {}) });
      this.stats.loads++;
      const s = timeframe === 'D' ? t.prices : t.intraday?.series ?? null;
      if (s) {
        // the broker data and its basis come from the broker and events files alone: while those are the same files, the
        // new History holds the broker data object it held before, so a new price file (the day's bar, in the evening
        // before the broker data) does not make the ticker's Flow lines be computed again (flowShare goes by the object)
        brokerFiles = flow ? filesOf(null, t.files.filter(f => f.dataset !== 'price' && f.dataset !== 'intraday' && f.dataset !== 'trade_flow')) : null;
        const before = flow && got?.h?.broker && got.broker !== null && got.broker === brokerFiles ? got.h.broker : null;
        h = { dates: s.dates, bars: s.bars, generated: t.generated_at,
          broker: before ?? (flow && t.broker_columns ? { columns: t.broker_columns, ...(t.broker_basis ? { basis: t.broker_basis } : {}) } : null), ...(trade ? { trade: t.trade_flow ?? null } : {}) };
        files = filesOf(t.generated_at, t.files);
      }
      this.gate.ok(this.now());
    } catch (e) {
      // r2 L-05: a failure other than a missing file puts the source down for its backoff (logged, in /health); the kept
      // bars are read meanwhile
      const code = e instanceof DataError ? e.code : null;
      if (code !== 'DATA_MISSING' && code !== 'DATA_INTEGRITY') { this.gate.fail(e, this.now()); if (got) return got.h; throw e }
      this.gate.ok(this.now());
      // a file that is not as announced is that ticker's own: the others are read on (ERRORS M1764); it keeps what it had and is asked again with the next refresh
      if (code === 'DATA_INTEGRITY') { if (got) { got.at = this.now(); return got.h } throw e }
    }
    // a ticker's first reading is dated up to half a `refreshMs` back, by its key: the tickers first read in one reading
    // (a start, a new feed) are then asked again over many readings, not all in the same one every `refreshMs`
    let back = 0;
    if (!got) { let x = 0; for (let i = 0; i < k.length; i++) x = (Math.imul(x, 31) + k.charCodeAt(i)) >>> 0; back = x % Math.max(1, Math.floor(this.refreshMs / 2)) }
    this.kept.set(k, { at: this.now() - back, used: this.now(), h, files, broker: brokerFiles });
    if (this.kept.size > 5000) this.kept.delete(this.kept.keys().next().value as string);
    return h;
  }
  async classification(): Promise<Record<string, string>> {
    if (this.refs && this.now() - this.refs.at < this.refreshMs * 12) return this.refs.c;
    const brokers = await this.client.reference('brokers');
    const c = Object.fromEntries(brokers.filter(b => typeof b.classification === 'string' && b.classification).map(b => [b.code, b.classification as string]));
    this.refs = { at: this.now(), c };
    return c;
  }
}

export { REDIS_TF, WIB_OFFSET_S };
