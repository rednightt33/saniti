/* EXEC-INDICATOR-BOARD stage 2: keeps the coins of the Indicators tab filled: the files of each once, then one stream of 5-minute candles for all of them and one question about their
   contracts every few seconds. Everything stops while nobody sees the page (shared/seen.ts) and catches up when it is seen again. What it asks through is `Door` (door.ts), so a test
   has none of the network. */
import { STEP } from '../../../data/derivativeRows';
import { Coin, type LiveBar, type Read } from './coin';
import { isContract } from './columns';
import type { Candles } from './fold';

/** tickers in one question: edge-bff's own limit (app/watchlist.py PER_LIST). A longer table asks twice */
export const AT_ONCE = 50;
const POLL_MS = 10_000, WHOLE_MS = 600_000, OLD_MS = 12 * 3600_000, AGAIN_MS = [4_000, 15_000, 60_000], SOON_MS = 250, FILES_MS = 5_000;
export interface Answer { at: number | null; coins: Record<string, { rows: (number | null)[][]; paid: { t: number[]; rate: number[] } }> }
/** the session has ended: nothing of EDGE is answered until the person signs in again */
export class SignedOut extends Error { constructor(what = 'EDGE') { super(`${what}: signed out`) } }
export interface Door {
  /** the coin's short file and what it is called; no `doc`: it has none (no contract, or not published yet) */
  short(ticker: string): Promise<{ doc: any | null; name: string; decimals: number | null }>;
  /** what a chart of the timeframe opens with; the contract's own files, by far the heaviest, only where asked */
  long(ticker: string, tf: string, contract: boolean): Promise<{ prices: Candles[]; contract: any[] }>;
  contracts(tickers: string[], since: number): Promise<Answer>;
  /** the live 5-minute candles from `since` on, until the returned function is called. `live`: the service says whether it hears the exchange; `down`: it ended, how long to wait before it
      is asked for again (0: at once, it is only renewed), and whether the session has ended */
  prices(tickers: string[], since: number, to: { take(bars: (LiveBar & { t: string })[]): void; live(on: boolean): void; down(wait: number, out: boolean): void }): () => void;
}
/** what a column needs of each of its tickers. `back`: how many candles before the newest are read too */
export interface Need extends Read { ticker: string }
export type State = 'loading' | 'ready' | 'failed';
/** how the live service stands, for the page to say. `prices`: asked and not answered yet, coming in, or not coming in; `heard`: when the service last heard the exchange about the contracts,
    `asked`: since when it is asked (both ms, 0: not yet); `out`: the session has ended */
export interface Link { prices: 'wait' | 'on' | 'off'; heard: number; asked: number; out: boolean }
export interface Clock { seen: () => boolean; every: (ms: number, fn: () => void) => () => void; onSeen: (fn: (on: boolean) => void) => () => void; now: () => number; after: (ms: number, fn: () => void) => void }

const inParts = <T>(all: T[]): T[][] => Array.from({ length:Math.ceil(all.length / AT_ONCE) }, (_, i) => all.slice(i * AT_ONCE, (i + 1) * AT_ONCE));

export class Feed {
  readonly coins = new Map<string, Coin>();
  private needs: Need[] = [];
  private asked = new Map<string, State>();                    // `ticker` its short file, `ticker|tf` a chart's
  private round = new Map<string, object>();                   // the newest reading of each of them: an older one has no more to say
  private deep = new Map<string, boolean>();                   // `ticker|tf` whose chart's files are asked for; true: the contract's too
  private since = new Map<string, number>();                   // when a coin's files were read
  private later: (() => void)[] = [];                          // what waits for the page to be seen
  private streams: (() => void)[] = [];
  private streamed = '';
  private links: Link['prices'][] = [];
  private turn = 0;
  private till = new WeakMap<Coin, number>();                  // the newest candle of any coin when the stream last gave it this one's: what came before is held
  private begun = new WeakMap<Coin, number>();                 // from when on its contract's live rows have been answered
  private heard = 0;
  private first = 0;
  private out = false;
  private wholeAt = 0;
  private asking = false;
  private again = false;
  private over = false;
  private due = new Set<number>();
  /** `changed`: these tickers have something new, or how the service stands. `signal`: its owner's end, and with it every stream, question and listener of this feed (ERRORS M1174) */
  constructor(private door: Door, private clock: Clock, private changed: (tickers: string[]) => void, signal: AbortSignal) {
    const turn = clock.every(POLL_MS, () => { this.old(); void this.poll() }), back = () => { for (const f of this.later.splice(0)) f(); this.old(); this.listen(); void this.poll() };
    const away = clock.onSeen(on => { if (on) back(); else this.quiet() }); signal.addEventListener('abort', () => { this.over = true; this.quiet(); turn(); away() }, { once:true });
  }
  get link(): Link { const L = this.links; return { prices:L.includes('off') ? 'off' : L.length && L.every(x => x === 'on') ? 'on' : 'wait', heard:this.heard, asked:this.first, out:this.out } }
  /** what the table shows now; a ticker no longer in it is forgotten */
  show(needs: Need[]): void {
    if (this.over) return; this.needs = needs; const names = new Set(needs.map(n => n.ticker));
    for (const t of [...this.coins.keys()]) if (!names.has(t)) { this.coins.delete(t); this.since.delete(t); for (const m of [this.asked, this.round, this.deep]) for (const k of [...m.keys()]) if (k.split('|')[0] === t) m.delete(k) }
    for (const t of names) if (!this.coins.has(t)) { this.coins.set(t, new Coin()); this.open(t) }
    this.further(); if (this.ready().join() !== this.streamed) this.soon();
  }
  /** of one timeframe of one ticker */
  state(ticker: string, tf: string): State { const own = this.asked.get(`${ticker}|${tf}`), short = this.asked.get(ticker) ?? 'loading'; return own ?? (short === 'ready' && !this.coins.get(ticker)?.holds(tf) ? 'loading' : short) }

  /** one file, asked again for as long as it fails and its coin is in the table: the page says that EDGE tries again (it gave up after 79 seconds: the audit of 2026-12-30, F4) */
  private async read(id: string, ticker: string, ask: (coin: Coin) => Promise<void>, tries = 0, mine: object = {}): Promise<void> {
    const coin = this.coins.get(ticker), late = () => this.over || this.coins.get(ticker) !== coin || this.round.get(id) !== mine; if (!coin || this.over) return; if (!tries) this.round.set(id, mine); else if (late()) return;
    if (this.asked.get(id) !== 'ready') this.asked.set(id, 'loading');
    try { await ask(coin); if (late()) return; this.asked.set(id, 'ready'); this.further() }
    catch (e) {
      if (late()) return; if (e instanceof SignedOut) this.out = true; if (this.asked.get(id) !== 'ready') this.asked.set(id, 'failed');
      const more = () => { if (!this.clock.seen()) { this.later.push(more); return } void this.read(id, ticker, ask, tries + 1, mine) }; this.clock.after(AGAIN_MS[Math.min(tries, AGAIN_MS.length - 1)], more);
    }
    this.soon(); this.changed([ticker]);
  }
  private open(ticker: string): void {
    this.since.set(ticker, this.clock.now());
    void this.read(ticker, ticker, async coin => {
      const a = await this.door.short(ticker); if (this.coins.get(ticker) !== coin) return; coin.name = a.name; coin.decimals = a.decimals; if (a.doc) coin.short(a.doc);
      for (const k of [...this.deep.keys()]) if (k.startsWith(`${ticker}|`)) { this.deep.delete(k); this.asked.delete(k); this.round.delete(k) }      // a chart's files are read anew after it
    });
  }
  /** a chart's files where the short one is missing or too short for a column's settings, and back to the short one once no column needs them */
  private further(): void {
    const by = new Map<string, Need[]>(); for (const n of this.needs) { const id = `${n.ticker}|${n.tf}`; (by.get(id) ?? by.set(id, []).get(id)!).push(n) }
    const back = (id: string, coin: Coin, tf: string) => { if (coin.seeded && this.deep.delete(id)) { this.asked.delete(id); this.round.delete(id); coin.release(tf) } };
    for (const id of [...this.deep.keys()]) if (!by.has(id)) { const [t, tf] = id.split('|'); back(id, this.coins.get(t)!, tf) }
    for (const [id, all] of by) {
      const { ticker, tf } = all[0], coin = this.coins.get(ticker)!; if (this.asked.get(ticker) !== 'ready') continue;
      const more = all.filter(n => !coin.enough(n)); if (!more.length) { back(id, coin, tf); continue }
      const contract = !coin.seeded || more.some(n => isContract(n.key)), had = this.deep.get(id); if (had !== undefined && (had || !contract) && (this.asked.get(id) !== 'ready' || more.every(n => coin.enough(n, true)))) continue;
      this.deep.set(id, contract); void this.read(id, ticker, async c => { const a = await this.door.long(ticker, tf, contract); if (this.coins.get(ticker) === c && this.deep.has(id)) c.long(tf, a.prices, a.contract, this.needs.filter(n => n.ticker === ticker)) });
    }
  }
  /** a page open for half a day reads the files again: Binance's own of yesterday have come */
  private old(): void { for (const [t, at] of this.since) if (this.clock.now() - at > OLD_MS) this.open(t) }

  /** the live service, once the files are here. They come one after the other, and each would open the stream anew with all of the day of every coin (8 streams and 2.8 MB at the first
      opening on the beta): one for the first of them, then none until all have settled, or a few seconds went by */
  private soon(): void {
    const ms = this.streamed && [...this.coins.keys()].some(t => this.asked.get(t) === 'loading') ? FILES_MS : SOON_MS; if (this.due.has(ms)) return;
    this.due.add(ms); this.clock.after(ms, () => { this.due.delete(ms); this.listen(); void this.poll() });
  }
  private ready(): string[] { return [...this.coins].filter(([, c]) => c.from > 0).map(([t]) => t) }
  private quiet(): void { this.turn++; for (const end of this.streams) end(); this.streams = []; this.links = []; this.streamed = '' }
  /** one stream for every ticker whose files are here; made again when they change */
  private listen(): void {
    const names = this.ready(), key = names.join(); if (this.over || !this.clock.seen() || key === this.streamed) return;
    const was = this.links; this.quiet(); this.streamed = key; const turn = this.turn; this.links = inParts(names).map((_, i) => was[i] === 'on' ? 'on' : 'wait');
    inParts(names).forEach((part, i) => {
      const stands = (now: Link['prices'], out = false) => { const news = this.links[i] !== now || this.out !== out; this.links[i] = now; this.out = out; if (news) this.changed([]) };
      const open = () => {
        if (this.turn !== turn) return; const coins = part.flatMap(t => this.coins.get(t) ?? []); if (!coins.length) return;
        this.streams[i] = this.door.prices(part, Math.min(...coins.map(c => Math.max(c.from, (this.till.get(c) ?? 0) - STEP))), {
          take:bars => {
            const by = new Map<string, LiveBar[]>(); let b = 0; for (const x of bars) { (by.get(x.t) ?? by.set(x.t, []).get(x.t)!).push(x); if (x.b > b) b = x.b }
            for (const [t, L] of by) this.coins.get(t)?.prices(L); if (b) for (const c of coins) if (b > (this.till.get(c) ?? 0)) this.till.set(c, b); if (by.size) this.changed([...by.keys()]);
          },
          live:on => { if (on) for (const c of coins) c.meet(); stands(on ? 'on' : 'off') },
          down:(wait, out) => { if (this.turn !== turn) return; if (wait) stands('off', out); this.clock.after(wait, open) },
        });
      };
      open();
    });
  }
  private async poll(): Promise<void> {
    const names = this.ready().filter(t => this.coins.get(t)!.contract); if (this.over || !names.length || !this.clock.seen()) return; if (this.asking) { this.again = true; return }
    this.asking = true; this.first ||= this.clock.now();
    try {
      /* a closed candle's readings follow within minutes and an outage is filled an hour later, so all of today is asked for again now and then (data/derivatives.ts, ERRORS M1523). A coin
         whose day was not asked for yet is asked about in a question of its own, and one whose rows stopped does not make the others' question longer (the audit of 2026-12-30, F6) */
      const now = this.clock.now(), whole = now - this.wholeAt > WHOLE_MS, coin = (t: string) => this.coins.get(t)!, fresh = names.filter(t => !((this.begun.get(coin(t)) ?? Infinity) <= coin(t).reach())), first = whole ? names : fresh, rest = whole ? [] : names.filter(t => !fresh.includes(t));
      const ask = async (part: string[], since: number, all: boolean) => {
        const L = part.map(t => [t, coin(t)] as const), a = await this.door.contracts(part, since); this.out = false; if (a.at) this.heard = a.at * 1000;
        const news = L.filter(([t, c]) => { const x = a.coins[t]; if (all) this.begun.set(c, since); if (this.coins.get(t) !== c || !x) return false; const v = c.version; c.figures(x.rows, x.paid); return c.version !== v }).map(([t]) => t);
        if (news.length) this.changed(news);
      };
      for (const part of inParts(first)) await ask(part, Math.min(...part.map(t => coin(t).reach())), true);
      for (const part of inParts(rest)) { const at = part.map(t => coin(t).newest()); await ask(part, Math.max(Math.min(...at), Math.max(...at) - WHOLE_MS / 1000) - 6 * STEP, false) }
      if (whole) this.wholeAt = now;
    } catch (e) { if (e instanceof SignedOut && !this.out) { this.out = true; this.changed([]) } /* the next turn asks again; `heard` says so meanwhile */ }
    finally { this.asking = false; if (this.again) { this.again = false; void this.poll() } }
  }
}
