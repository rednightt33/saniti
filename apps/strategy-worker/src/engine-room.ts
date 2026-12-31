/* The watched tickers, kept up to date: every tick reads the live candles, joins them to the published ones and, when a closed
   candle is new or changed (TradingView corrects a few, ERRORS M1044), reads every setup of the ticker again. What it holds is
   only the last reading: a start computes everything anew (EXEC-STRATEGY-ENGINE: no state to lose). */
import { SourceGate } from '../../alert-worker/src/gate.ts';
import { STEP } from './bars.ts';
import type { Bars } from './bars.ts';
import { compile, read } from './engine.ts';
import type { Compiled, Reading } from './engine.ts';
import { NotSupported } from './files.ts';
import type { Instrument, Published } from './files.ts';
import { KIND_SPECS, Series } from './kinds.ts';
import { join } from './live.ts';
import type { Forming, LiveRow } from './live.ts';
import { loadBook } from './setups.ts';
import type { Book } from './setups.ts';
import { end, endNow, held, plan } from './trades.ts';
import type { Held } from './trades.ts';
import { barsOut, chart, row, signalOut } from './view.ts';
import type { Row } from './view.ts';

export interface Sources { files: (ticker: string) => Promise<Published>; live: (ticker: string) => Promise<LiveRow[]> }
type Log = (level: 'info' | 'warn' | 'error', event: string, fields?: Record<string, unknown>) => void;
interface Watched { ticker: string; setups: string[]; published: Published | null; askedAt: number; triedAt: number; x: Series | null; read: Map<string, { c: Compiled; r: Reading }>; rows: Row[]; forming: Forming | null; mark: string; live: number; gap: boolean; error: string | null; refused: boolean; ms: number }
/** a trade edge-bff keeps: not entered yet (`held` null: the prices of its signal), or open */
export interface TradeAsk { id: string; ticker: string; setup: string; /** of the rules its signal came from; left out by an older edge-bff */ version?: number; signal_t: number; extreme: number; atr: number | null; held: Held | null }
/** the candles a chart holds: 28 days */
export const CHART_BARS = 28 * 86400 / STEP;

const last = (b: Bars) => b.t[b.t.length - 1] ?? 0;

export class Room {
  readonly book: Book; readonly tickers: Map<string, Watched>; readonly gates = { files: new SourceGate('files'), live: new SourceGate('live') };
  lastTickAt: number | null = null;
  private readonly src: Sources; private readonly refreshMs: number; private readonly log: Log; private busy: Promise<void> | null = null;
  constructor(src: Sources, refreshMs: number, log: Log = () => {}, book: Book = loadBook(KIND_SPECS)) {
    this.src = src; this.refreshMs = refreshMs; this.log = log; this.book = book;
    this.tickers = new Map(book.watch.map(w => [w.ticker, { ...w, published: null, askedAt: 0, triedAt: 0, x: null, read: new Map(), rows: [], forming: null, mark: '', live: 0, gap: false, error: 'starting', refused: false, ms: 0 }]));
  }
  /** one look at every ticker; a look still running is not doubled */
  tick(now = Date.now()): Promise<void> { return this.busy ??= this.look(now).finally(() => { this.busy = null; this.lastTickAt = Date.now() }) }
  /** the ticker asked longest ago comes first: one whose files fail shuts the source for a while, and must not take every opening */
  private async look(now: number) { for (const w of [...this.tickers.values()].sort((a, b) => a.triedAt - b.triedAt)) if (!w.refused) await this.one(w, now) }
  private async one(w: Watched, now: number) {
    if (now - w.askedAt >= this.refreshMs && this.gates.files.open(now)) {
      w.triedAt = now; try { w.published = await this.src.files(w.ticker); w.askedAt = now; this.gates.files.ok() }
      catch (e) {
        if (e instanceof NotSupported) { w.refused = true; w.error = e.message; this.log('error', 'ticker_refused', { ticker: w.ticker, why: e.message }); return }
        this.down('files', e, now); if (!w.published) w.error = 'its published candles cannot be read';
      }
    }
    if (!w.published) return;
    let rows: LiveRow[] | null = null;
    if (this.gates.live.open(now)) try { rows = await this.src.live(w.ticker); this.gates.live.ok() } catch (e) { this.down('live', e, now) }
    // Redis silent, emptied or with a hole: the candles never go back. What was read stands until it answers or a publication holds newer ones
    const j = join(w.published.bars, rows ?? []), back = w.x !== null && last(j.bars) < last(w.x.b);
    if (rows === null && w.x && last(j.bars) <= last(w.x.b)) return;
    if (j.gap !== w.gap) this.log(j.gap ? 'warn' : 'info', j.gap ? 'live_gap' : 'live_joined', { ticker: w.ticker });
    w.live = j.live; w.gap = j.gap; w.forming = back ? null : j.forming; if (back) return;
    const mark = markOf(w.published, j.bars, j.live); if (mark === w.mark || !j.bars.t.length) return;
    const t0 = performance.now(); w.mark = mark; this.compute(w, j.bars); w.ms = Math.round(performance.now() - t0);
  }
  private down(source: 'files' | 'live', e: unknown, now: number) { this.gates[source].fail(e, now, l => { const { error, retry_in_ms } = JSON.parse(l); this.log('warn', 'source_unreadable', { source, error, message: (e as Error).message, retry_in_ms }) }) }
  private compute(w: Watched, b: Bars) {
    const x = new Series(b, (w.published as Published).instrument.decimals), out = new Map<string, { c: Compiled; r: Reading }>(), rows: Row[] = [], failed: string[] = [];
    // a setup that cannot be computed takes no other one with it
    for (const id of w.setups) try { const c = compile(this.book.setups.find(s => s.id === id)!, x), r = read(c); rows.push(row(c, r, w.ticker)); out.set(id, { c, r }) }
      catch (e) { failed.push(id); this.log('error', 'setup_failed', { ticker: w.ticker, setup: id, message: (e as Error).message }) }
    w.error = failed.length ? `${failed.join(', ')} cannot be computed` : null; w.x = x; w.read = out; w.rows = rows;
  }

  /** everything edge-bff keeps: the rows, the signals whose candle opened at or after `since`, and what became of its trades */
  exchange(since: number, trades: readonly TradeAsk[]) {
    const signals: unknown[] = [], tickers: unknown[] = [], rows: Row[] = [];
    for (const w of this.tickers.values()) {
      const b = w.x?.b, last = b ? b.t.length - 1 : -1, i: Instrument | null = w.published?.instrument ?? null;
      tickers.push({ ticker: w.ticker, symbol: i?.symbol ?? w.ticker.split(':')[1], name: i?.name ?? '', pair: i?.pair ?? '', venue: i?.venue ?? '', quote: i?.quote ?? '', decimals: i?.decimals ?? 2, candle_t: last >= 0 ? b!.t[last] : null, first_t: last >= 0 ? b!.t[0] : null,
        price: w.forming?.c ?? (last >= 0 ? b!.c[last] : null), forming: w.forming, live: w.live > 0 && !w.gap, error: w.error });
      rows.push(...w.rows);
      for (const { c, r } of w.read.values()) for (const s of r.signals) if (s.t >= since) signals.push(signalOut(c, s, w.ticker));
    }
    return { at: Math.floor(Date.now() / 1000), tickers, rows, signals, trades: trades.map(t => this.follow(t)),
      setups: this.book.setups.map(s => ({ id: s.id, name: s.name, version: s.version, side: s.side, conditions: s.conditions.length, overshoot: s.stop.overshoot, max_pct: s.stop.max_pct, backtest: s.backtest, paper: s.paper, watched: this.book.watch.filter(w => w.setups.includes(s.id)).map(w => w.ticker) })) };
  }
  /** a trade's entry once the candle after its signal has opened, and its end once a closed candle ended it */
  private follow(t: TradeAsk) {
    const w = this.tickers.get(t.ticker), b = w?.x?.b; if (!w || !b) return { id: t.id, error: 'the ticker is not read' };
    let h = t.held, entry: Record<string, unknown> | undefined;
    if (!h) {
      const own = w.read.get(t.setup)?.c, c = own && (t.version === undefined || t.version === own.setup.version) ? own : undefined, i = after(b, t.signal_t), at = i < b.t.length ? { t: b.t[i], o: b.o[i] } : w.forming && w.forming.t > t.signal_t ? w.forming : null;
      if (!c) return { id: t.id, error: own ? 'the setup has other rules now' : 'the setup is not watched' }; if (!at) return { id: t.id };
      const p = plan(c, t.extreme, t.atr, at.o); h = held(c, p, at.t);
      entry = { t: at.t, price: p.price, stop: p.stop, target: p.target, emergency: p.emergency, dist_pct: p.dist_pct, too_far: p.too_far, until: h.until, close_tf: h.close_tf };
    }
    // the history must reach back to the entry: a hole before it would hide an end
    if (b.t[0] > h.entry_t) return { id: t.id, ...(entry ? { entry } : {}), error: 'its entry is older than the candles read' };
    const e = end(b, h) ?? (w.forming && !w.gap && w.forming.t > last(b) ? endNow(w.forming, h, Date.now() / 1000) : null); return { id: t.id, ...(entry ? { entry } : {}), ...(e ? { end: e } : {}) };
  }
  /** the candles of a chart, and one setup's panes over them; `to`: the moment they end (an old trade), else the newest */
  private window(ticker: string, to: number | null) {
    const w = this.tickers.get(ticker), b = w?.x?.b; if (!w || !b?.t.length) return null;
    const z = to === null ? b.t.length - 1 : after(b, to - STEP) - 1; if (z < 1) return null; return { w, b, a: Math.max(0, z - CHART_BARS + 1), z };
  }
  bars(ticker: string, to: number | null) { const q = this.window(ticker, to); return q ? { ticker, decimals: q.w.x!.dec, ...barsOut(q.b, q.a, q.z) } : null }
  /** `trade`: asked for a stored trade, whose setup may be watched no longer */
  chart(ticker: string, setup: string, to: number | null, trade = false) {
    const q = this.window(ticker, to), k = q?.w.read.get(setup); if (!q || (!k && !trade)) return null;
    // a trade of a setup that is watched no longer: its candles and its own prices still make a chart
    if (!k) return { ticker, setup, side: null, candle_t: q.b.t[q.z], from_t: q.b.t[q.a], panes: [], lines: [], levels: [], facts: { from: null, to: null, marks: [], segs: [], met: [] } };
    const r = q.z === q.b.t.length - 1 ? k.r : { ...k.r, group: null };
    return { ticker, setup, side: k.c.setup.side, candle_t: q.b.t[q.z], from_t: q.b.t[q.a], ...chart(k.c, r, q.a, q.z) };
  }
  health(now = Date.now()) {
    return { ok: true, last_tick_at: this.lastTickAt ? new Date(this.lastTickAt).toISOString() : null, files: this.gates.files.health(), live: this.gates.live.health(),
      tickers: [...this.tickers.values()].map(w => { const b = w.x?.b, t = b?.t.length ? b.t[b.t.length - 1] : null; return { ticker: w.ticker, candles: b?.t.length ?? 0, candle_t: t, age_s: t === null ? null : Math.round(now / 1000 - t - STEP), live_candles: w.live, gap: w.gap, error: w.error, compute_ms: w.ms } }), rss_mb: Math.round(process.memoryUsage().rss / 1048576) };
  }
}
/** the index of the first candle that opens after `t` */
function after(b: Bars, t: number): number { let a = 0, z = b.t.length; while (a < z) { const m = (a + z) >> 1; if (b.t[m] <= t) a = m + 1; else z = m } return a }
/** what a reading depends on: the publication and every live candle's prices */
function markOf(p: Published, b: Bars, live: number): string { const n = b.t.length; let s = `${p.generated_at}|${n}|${b.t[n - 1]}`; for (let i = n - live; i < n; i++) s += `|${b.o[i]},${b.h[i]},${b.l[i]},${b.c[i]}`; return s }
