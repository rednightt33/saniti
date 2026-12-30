/* EXEC-ASSET-DERIVATIVES: a coin's perpetual contract on the chart's candles, for the indicators that read it.

   Two sources, one row form (apps/asset-publisher/derivatives.py COLUMNS):
   - the published file of the chart's timeframe, whole UTC days (/bundle `derivatives`), read once when the first such indicator is drawn;
   - the live 5-minute candles of today and the five days before (/api/v1/live/derivatives), asked again every few seconds while the page is
     seen, summed into the timeframe and laid over the file: a candle that lies whole in them is theirs, corrections included.
   A weekly or monthly candle is summed from the daily rows. Kept while the page is open, so a chart built again asks nothing. */
import { everySeen, seen } from '../../../shared/seen';
import { edge } from '../../../shared/edge-session';
import { derivativeDocs } from './live';

import { rowSeconds, Rows, startOf, STEP, DAY, SECONDS, type Figures } from './derivativeRows';
export * from './derivativeRows';

export type State = 'loading' | 'ready' | 'none' | 'failed';
const AGAIN_MS = [4_000, 15_000, 60_000];                    // as the trade flow (ERRORS M1406): a failed read is asked again, and after these once a minute while the page is seen (A3-11: it said "trying again" and had stopped)
const POLL_MS = 10_000, JUST_MS = 5_000, WHOLE_MS = 600_000, LATE_MS = 180_000, FILES_MS = 3600_000, KEPT = 6, OLD_MS = 12 * 3600_000, GIVEN_UP_MS = 300_000;

/** one contract in one timeframe while the page is open */
export class Contract {
  state: State = 'loading';
  version = 0;
  first: Promise<void>;                                      // the first answer of both sources, or their failure
  private rows: Rows;
  private listeners = new Set<() => void>();
  private stop: (() => void) | null = null;
  private asking: Promise<void> | null = null;
  private askedAt = 0;
  private wasLate = false;                                   // what the listeners were told last of `late`
  private spent = false;                                     // the files' own tries are over: asked again now and then while the page is seen
  private heard = 0;                                         // when the live service last heard the exchange
  private filesAt = Date.now();                              // when the files were read last
  private wholeAt = 0;                                       // when every live candle was asked for, not the newest alone
  private memo: { key: string; out: Figures } | null = null;
  readonly made = Date.now();
  constructor(readonly ticker: string, readonly tf: string, private read = derivativeDocs, private ask = liveRows) {
    this.rows = new Rows(rowSeconds(tf));
    this.first = Promise.allSettled([this.files(0), this.poll()]).then(() => {});
  }
  /** `fn` after every change, until the returned function is called; the live figures are asked while somebody listens */
  listen(fn: () => void): () => void {
    this.listeners.add(fn);
    this.stop ||= everySeen(POLL_MS, () => { void this.poll() });
    return () => { this.listeners.delete(fn); if (!this.listeners.size) { this.stop?.(); this.stop = null } };
  }
  /** the newest figures for a reader that comes now and then (the AI chat, EXEC UD1045): asked where nobody listens and they were not asked a moment ago, for they are read again only while somebody does */
  fresh(): Promise<void> { return this.stop || Date.now() - this.askedAt < JUST_MS ? this.asking ?? Promise.resolve() : this.poll() }
  /** the live service has said nothing for a while: the newest candles stand still */
  get late(): boolean { return this.state === 'ready' && seen() && Date.now() - Math.max(this.heard, this.made) > LATE_MS }
  on(keys: readonly string[]): Figures {
    const key = `${this.version}|${keys.length}|${keys[0]}|${keys[keys.length - 1]}`;
    if (this.memo?.key !== key) {
      const starts = keys.map(startOf), fold = this.tf === 'W' ? 7 : this.tf === 'M' ? 30 : 0;
      this.memo = { key, out:{ ...this.rows.on(starts, fold > 0), step:fold ? fold * DAY : this.rows.step, lsBefore:fold || !starts.length ? [] : this.rows.ratiosBefore(starts[0]), quiet:this.rows.quiet() } };
    }
    return this.memo.out;
  }
  /** the rows themselves, for what is counted over a period and not per candle (app/lab/deriv/entryDef.ts) */
  between(from: number, to: number) { return this.rows.between(from, to) }
  begins(): number { return this.rows.begins() }
  /** since when open interest, or the accounts, do not come any more though the candles do */
  quietSince() { return this.rows.quietSince() }
  /** a reader that fails is not a read that failed */
  private tell(): void { this.version++; for (const fn of [...this.listeners]) try { fn() } catch (e) { console.error('Terminal: the figures of a contract could not be drawn', e) } }
  private async files(tries: number): Promise<void> {
    this.filesAt = Date.now(); this.spent = false;
    try {
      const { contract, docs } = await this.read(this.ticker, SECONDS[this.tf] ? this.tf : '1D');
      docs.forEach(d => this.rows.addFile(d));
      this.state = contract ? 'ready' : 'none';
    } catch {
      this.state = 'failed';
      if (AGAIN_MS[tries]) setTimeout(() => { void this.files(tries + 1) }, AGAIN_MS[tries]); else this.spent = true;
    }
    this.tell();
  }
  /** yesterday's top traders come with the files of the day after, about 09:40 UTC: a page that stays open looks for them, once an hour while they are not there (B3-6: it showed them up to 12 hours late) */
  private async tops(): Promise<void> {
    if (this.state !== 'ready' || Date.now() - this.filesAt < FILES_MS || !this.rows.topsMissing(Math.floor(Date.now() / 1000 / DAY) * DAY - DAY)) return;
    this.filesAt = Date.now();
    try { const { docs } = await this.read(this.ticker, SECONDS[this.tf] ? this.tf : '1D'); docs.forEach(d => this.rows.addFile(d)); this.tell() } catch { /* the next hour */ }
  }
  /** a service that falls silent sends nothing, so nothing was told: "late" stood on a page only once something else had it written again (check round 2026-12-30, A3-2, A3-10). Told once as it begins and once as it ends */
  private poll(): Promise<void> {
    if (this.spent && Date.now() - this.filesAt >= AGAIN_MS[AGAIN_MS.length - 1]) void this.files(AGAIN_MS.length);
    return this.asking ??= this.live().finally(() => { this.asking = null; if (this.late !== this.wasLate) { this.wasLate = this.late; this.tell() } });
  }
  private async live(): Promise<void> {
    this.askedAt = Date.now();
    try {
      /* a closed candle's readings follow within minutes; what an outage left out is filled an hour later and Binance's file corrects a day the next morning, so every live candle is
         asked for again now and then (a page open since before kept half an hour under the hour's name, ERRORS M1523) */
      const newest = this.rows.newest(), whole = !newest || Date.now() - this.wholeAt > WHOLE_MS, a = await this.ask(this.ticker, whole ? 0 : newest - 6 * STEP);
      if (whole) { this.wholeAt = Date.now(); void this.tops() }
      if (a.at) this.heard = a.at * 1000;
      if (this.rows.addLive(a.rows, a.paid)) this.tell();
    } catch { /* the next turn asks again; `late` says so meanwhile */ }
  }
}
interface LiveAnswer { rows: (number | null)[][]; paid: { t: number[]; rate: number[] }; at: number | null }
async function liveRows(ticker: string, since: number): Promise<LiveAnswer> {
  const res = await edge.send(`/api/v1/live/derivatives?ticker=${encodeURIComponent(ticker)}&since=${since}`, {});
  if (!res.ok) throw new Error(`live derivatives answered ${res.status}`);
  return res.json();
}

const kept = new Map<string, Contract>();
export function contractOf(ticker: string, tf: string): Contract {
  const key = `${ticker}|${tf}`; let c = kept.get(key);
  if (!c || Date.now() - c.made > (c.state === 'failed' ? GIVEN_UP_MS : OLD_MS)) c = new Contract(ticker, tf);
  kept.delete(key); kept.set(key, c);
  while (kept.size > KEPT) kept.delete(kept.keys().next().value!);
  return c;
}
