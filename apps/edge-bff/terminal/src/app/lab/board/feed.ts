/* EXEC-INDICATOR-BOARD stage 2: keeps the coins of the Indicators tab filled: the files of each once, then one stream of 5-minute candles for all of them and one question about their
   contracts every few seconds. Everything stops while nobody sees the page (shared/seen.ts) and catches up when it is seen again. What it asks through is `Door` (door.ts), so a test
   has none of the network. */
import { STEP } from '../../../data/derivativeRows';
import { Coin, enough, type LiveBar } from './coin';
import type { Params } from './columns';
import type { Candles } from './fold';

/** tickers in one question: edge-bff's own limit (app/watchlist.py PER_LIST). A longer table asks twice */
export const AT_ONCE = 50;
const POLL_MS = 10_000, WHOLE_MS = 600_000, OLD_MS = 12 * 3600_000, AGAIN_MS = [4_000, 15_000, 60_000], SOON_MS = 250;
export interface Answer { at: number | null; coins: Record<string, { rows: (number | null)[][]; paid: { t: number[]; rate: number[] } }> }
export interface Door {
  /** the coin's short file and what it is called; no `doc`: it has none (no contract, or not published yet) */
  short(ticker: string): Promise<{ doc: any | null; name: string; decimals: number | null }>;
  /** what a chart of the timeframe opens with */
  long(ticker: string, tf: string): Promise<{ prices: Candles[]; contract: any[] }>;
  contracts(tickers: string[], since: number): Promise<Answer>;
  /** the live 5-minute candles from `since` on, until the returned function is called; `down`: it ended, and how long to wait (0: ask again at once, null: never) */
  prices(tickers: string[], since: number, take: (bars: (LiveBar & { t: string })[]) => void, down: (wait: number | null) => void): () => void;
}
/** what a column needs of each of its tickers */
/** `back`: how many candles before the newest are read too */
export interface Need { ticker: string; key: string; tf: string; p: Params; back: number }
export type State = 'loading' | 'ready' | 'failed';
export interface Clock { seen: () => boolean; every: (ms: number, fn: () => void) => () => void; onSeen: (fn: (on: boolean) => void) => () => void; now: () => number; after: (ms: number, fn: () => void) => void }

const inParts = <T>(all: T[]): T[][] => Array.from({ length:Math.ceil(all.length / AT_ONCE) }, (_, i) => all.slice(i * AT_ONCE, (i + 1) * AT_ONCE));

export class Feed {
  readonly coins = new Map<string, Coin>();
  /** when the live service last heard the exchange (ms), 0 before the first answer */
  heard = 0;
  private needs: Need[] = [];
  private asked = new Map<string, State>();                    // `ticker` its short file, `ticker|tf` a chart's
  private since = new Map<string, number>();                   // when a coin's files were read
  private streams: (() => void)[] = [];
  private streamed = '';
  private wholeAt = 0;
  private asking = false;
  private over = false;
  private due = false;
  /** `changed`: these tickers have something new. `signal`: its owner's end, and with it every stream, question and listener of this feed (ERRORS M1174) */
  constructor(private door: Door, private clock: Clock, private changed: (tickers: string[]) => void, signal: AbortSignal) {
    const turn = clock.every(POLL_MS, () => { this.old(); void this.poll() }), back = () => { this.old(); this.listen(); void this.poll() };
    const away = clock.onSeen(on => { if (on) back(); else this.quiet() }); signal.addEventListener('abort', () => { this.over = true; this.quiet(); turn(); away() }, { once:true });
  }
  /** what the table shows now; a ticker no longer in it is forgotten */
  show(needs: Need[]): void {
    if (this.over) return; this.needs = needs; const names = new Set(needs.map(n => n.ticker));
    for (const t of [...this.coins.keys()]) if (!names.has(t)) { this.coins.delete(t); this.since.delete(t); for (const k of [...this.asked.keys()]) if (k.split('|')[0] === t) this.asked.delete(k) }
    for (const t of names) if (!this.coins.has(t)) { this.coins.set(t, new Coin()); this.open(t) }
    this.further(); this.listen();
  }
  /** of one timeframe of one ticker */
  state(ticker: string, tf: string): State { const own = this.asked.get(`${ticker}|${tf}`), short = this.asked.get(ticker) ?? 'loading'; return own ?? (short === 'ready' && !this.coins.get(ticker)?.holds(tf) ? 'loading' : short) }

  /** one file, asked again a few times where it failed; -> false when the coin has left the table meanwhile */
  private async read(id: string, ticker: string, ask: (coin: Coin) => Promise<void>, tries = 0): Promise<void> {
    const coin = this.coins.get(ticker); if (!coin || this.over) return; if (this.asked.get(id) !== 'ready') this.asked.set(id, 'loading');
    try { await ask(coin); if (this.coins.get(ticker) !== coin) return; this.asked.set(id, 'ready'); this.further(); this.soon() }
    catch { if (this.coins.get(ticker) !== coin) return; if (this.asked.get(id) !== 'ready') this.asked.set(id, 'failed'); if (AGAIN_MS[tries]) this.clock.after(AGAIN_MS[tries], () => { void this.read(id, ticker, ask, tries + 1) }) }
    this.changed([ticker]);
  }
  private open(ticker: string): void {
    this.since.set(ticker, this.clock.now());
    void this.read(ticker, ticker, async coin => { const a = await this.door.short(ticker); coin.name = a.name; coin.decimals = a.decimals; if (a.doc) coin.short(a.doc) });
  }
  /** a chart's files where the short one is missing or too short for a column's settings */
  private further(): void {
    for (const { ticker, key, tf, p, back } of this.needs) {
      const coin = this.coins.get(ticker)!, id = `${ticker}|${tf}`; if (this.asked.get(ticker) !== 'ready' || this.asked.has(id)) continue;
      if (coin.holds(tf) && enough(key, p, tf, coin.holds(tf), back)) continue;
      this.asked.set(id, 'loading'); void this.read(id, ticker, async c => { const a = await this.door.long(ticker, tf); c.long(tf, a.prices, a.contract) });
    }
  }
  /** a page open for half a day reads the files again: Binance's own of yesterday have come */
  private old(): void {
    for (const [t, at] of this.since) if (this.clock.now() - at > OLD_MS) { for (const k of [...this.asked.keys()]) if (k.startsWith(`${t}|`)) this.asked.delete(k); this.open(t) }
  }

  /** the live candles of the coins whose files came: the files of a table come one after the other, and each would open the stream anew */
  private soon(): void { if (this.due) return; this.due = true; this.clock.after(SOON_MS, () => { this.due = false; this.listen(); void this.poll() }) }
  private ready(): string[] { return [...this.coins].filter(([, c]) => c.from > 0).map(([t]) => t) }
  private quiet(): void { for (const end of this.streams) end(); this.streams = []; this.streamed = '' }
  /** one stream for every ticker whose files are here; made again when they change */
  private listen(): void {
    const names = this.ready(), key = names.join(); if (this.over || !this.clock.seen() || key === this.streamed) return;
    this.quiet(); this.streamed = key;
    inParts(names).forEach((part, i) => {
      const open = () => { if (this.streamed !== key) return;
        const from = Math.min(...part.map(t => { const c = this.coins.get(t)!; return Math.max(c.from, c.priced() - STEP) }));     // what came before is held
        this.streams[i] = this.door.prices(part, from, bars => { const by = new Map<string, LiveBar[]>(); for (const x of bars) (by.get(x.t) ?? by.set(x.t, []).get(x.t)!).push(x); for (const [t, L] of by) this.coins.get(t)?.prices(L); if (by.size) this.changed([...by.keys()]) },
          wait => { if (this.streamed === key && wait !== null) this.clock.after(wait, open) }) };
      open();
    });
  }
  private async poll(): Promise<void> {
    const names = this.ready().filter(t => this.coins.get(t)!.contract); if (this.over || this.asking || !names.length || !this.clock.seen()) return;
    this.asking = true;
    try {
      /* a closed candle's readings follow within minutes and an outage is filled an hour later, so all of today is asked for again now and then (data/derivatives.ts, ERRORS M1523) */
      const whole = this.clock.now() - this.wholeAt > WHOLE_MS || names.some(t => { const c = this.coins.get(t)!; return c.newest() < c.from });
      for (const part of inParts(names)) {
        const a = await this.door.contracts(part, Math.min(...part.map(t => { const c = this.coins.get(t)!; return whole ? c.reach() : c.newest() - 6 * STEP })));
        if (a.at) this.heard = a.at * 1000;
        const news = part.filter(t => { const c = this.coins.get(t), x = a.coins[t]; if (!c || !x) return false; const v = c.version; c.figures(x.rows, x.paid); return c.version !== v });
        if (news.length) this.changed(news);
      }
      if (whole) this.wholeAt = this.clock.now();
    } catch { /* the next turn asks again; `heard` says so meanwhile */ }
    finally { this.asking = false }
  }
}
