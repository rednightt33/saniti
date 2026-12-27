/* EXEC-ASSET-DERIVATIVES: a coin's perpetual contract on the chart's candles, for the indicators that read it.

   Two sources, one row form (apps/asset-publisher/derivatives.py COLUMNS):
   - the published file of the chart's timeframe, whole UTC days (/bundle `derivatives`), read once when the first such indicator is drawn;
   - the live 5-minute candles of today and the two days before (/api/v1/live/derivatives), asked again every few seconds while the page is
     seen, summed into the timeframe and laid over the file: a candle that lies whole in them is theirs, corrections included.
   A weekly or monthly candle is summed from the daily rows. Kept while the page is open, so a chart built again asks nothing. */
import { everySeen, seen } from '../../../shared/seen';
import { edge } from '../../../shared/edge-session';
import { derivativeDocs } from './live';

export const COLUMNS = ['c', 'f', 'fu', 's', 'su', 'oi', 'ls', 'fr', 'lo', 'sh'] as const;
type Name = typeof COLUMNS[number];
export type Row = (number | null)[];
type Col = (number | null)[];
/** a reading at the candle's end keeps the last one known; every other figure is summed */
const READING = new Set<Name>(['c', 'oi', 'ls', 'fr']), IS_READING = COLUMNS.map(n => READING.has(n));
export const DAY = 86400, STEP = 300;
const SECONDS: Record<string, number> = { '5m':300, '15m':900, '30m':1800, '1h':3600, '4h':14400 };
/** the length of the rows a timeframe is read in: its own, a day for D, W and M */
export const rowSeconds = (tf: string) => SECONDS[tf] ?? DAY;

/** rows of one candle, oldest first, as one row */
export function sumRows(rows: readonly Row[]): Row {
  return COLUMNS.map((_, k) => {
    let out: number | null = null;
    for (const r of rows) { const v = r[k]; if (v !== null) out = IS_READING[k] ? v : (out ?? 0) + v }
    return out;
  });
}
/** a candle's start from its key ('2026-12-27' or '2026-12-27 08:05', the coin's clock: UTC) */
export const startOf = (key: string) => Date.parse(key.length > 10 ? `${key.slice(0, 10)}T${key.slice(11, 16)}:00Z` : `${key}T00:00:00Z`) / 1000;

/** the rows of a contract in one length, the live ones laid over the published */
export class Rows {
  readonly rows = new Map<number, Row>();
  readonly paid = new Map<number, number>();
  private live = new Map<number, Row>();
  private from = Infinity;                                   // the first live candle: a longer candle that began before it is the file's
  constructor(readonly step: number) {}
  addFile(doc: any): void {
    const cols = COLUMNS.map(n => doc[n] as Col);
    (doc.t as number[]).forEach((t, i) => this.rows.set(t, cols.map(c => c[i])));
    this.settled(doc.paid);
    this.lay([...this.live.keys()]);
  }
  /** -> whether anything changed */
  addLive(rows: (number | null)[][], paid: any): boolean {
    const moved: number[] = [];
    for (const [t, ...row] of rows as [number, ...Row][]) {
      this.from = Math.min(this.from, t);
      if (String(this.live.get(t)) !== String(row)) { this.live.set(t, row); moved.push(t) }
    }
    this.lay(moved);
    return this.settled(paid) || moved.length > 0;
  }
  private settled(paid: any): boolean {
    let news = false;
    (paid?.t as number[] ?? []).forEach((t, i) => { if (this.paid.get(t) !== paid.rate[i]) { this.paid.set(t, paid.rate[i]); news = true } });
    return news;
  }
  private lay(moved: number[]): void {
    for (const t of new Set(moved.map(x => x - x % this.step))) {
      if (t < this.from) continue;
      const parts: Row[] = [];
      for (let x = t; x < t + this.step; x += STEP) { const r = this.live.get(x); if (r) parts.push(r) }
      this.rows.set(t, this.step === STEP ? parts[0] : sumRows(parts));
    }
  }
  /** the figures on the candles that open at `starts` (ascending): a candle's own row, or on a weekly or monthly chart (`fold`) the sum of
      the days from it to the next one. `paid`: the last rate settled before the candle's end, while it is at most a day old */
  on(starts: readonly number[], fold: boolean): Record<Name | 'paid', Col> {
    const n = starts.length, on: (Row | undefined)[] = new Array(n);
    if (!fold) starts.forEach((t, i) => { on[i] = this.rows.get(t) });
    else {
      const parts: Row[][] = starts.map(() => []); let i = 0;
      for (const t of [...this.rows.keys()].sort((a, b) => a - b)) { while (i + 1 < n && starts[i + 1] <= t) i++; if (n && t >= starts[i]) parts[i].push(this.rows.get(t)!) }
      parts.forEach((p, k) => { if (p.length) on[k] = sumRows(p) });
    }
    const out = Object.fromEntries(COLUMNS.map((name, k) => [name, on.map(r => r ? r[k] : null)])) as Record<Name | 'paid', Col>;
    const at = [...this.paid.keys()].sort((a, b) => a - b); let k = -1;
    out.paid = starts.map((t, i) => {
      const end = fold ? starts[i + 1] ?? Infinity : t + this.step;
      while (k + 1 < at.length && at[k + 1] < end) k++;
      return k < 0 || t - at[k] > DAY || !on[i] ? null : this.paid.get(at[k])!;
    });
    return out;
  }
  newest(): number { return Math.max(0, ...this.live.keys()) }
}

export type State = 'loading' | 'ready' | 'none' | 'failed';
const AGAIN_MS = [4_000, 15_000, 60_000];                    // as the trade flow (ERRORS M1406): a failed read is asked again, then only a later opening asks
const POLL_MS = 10_000, LATE_MS = 180_000, KEPT = 4, OLD_MS = 12 * 3600_000, GIVEN_UP_MS = 300_000;

/** one contract in one timeframe while the page is open */
export class Contract {
  state: State = 'loading';
  version = 0;
  first: Promise<void>;                                      // the first answer of both sources, or their failure
  private rows: Rows;
  private listeners = new Set<() => void>();
  private stop: (() => void) | null = null;
  private asking = false;
  private heard = 0;                                         // when the live service last said it is alive
  private memo: { key: string; out: Record<string, Col> } | null = null;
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
  /** the live service has said nothing for a while: the newest candles stand still */
  get late(): boolean { return this.state === 'ready' && seen() && Date.now() - Math.max(this.heard, this.made) > LATE_MS }
  on(keys: readonly string[]): Record<string, Col> {
    const key = `${this.version}|${keys.length}|${keys[0]}|${keys[keys.length - 1]}`;
    if (this.memo?.key !== key) this.memo = { key, out:this.rows.on(keys.map(startOf), this.tf === 'W' || this.tf === 'M') };
    return this.memo.out;
  }
  /** a reader that fails is not a read that failed */
  private tell(): void { this.version++; for (const fn of [...this.listeners]) try { fn() } catch (e) { console.error('Terminal: the figures of a contract could not be drawn', e) } }
  private async files(tries: number): Promise<void> {
    try {
      const { contract, docs } = await this.read(this.ticker, SECONDS[this.tf] ? this.tf : '1D');
      docs.forEach(d => this.rows.addFile(d));
      this.state = contract ? 'ready' : 'none';
    } catch {
      this.state = 'failed';
      if (AGAIN_MS[tries]) setTimeout(() => { void this.files(tries + 1) }, AGAIN_MS[tries]);
    }
    this.tell();
  }
  private async poll(): Promise<void> {
    if (this.asking) return;
    this.asking = true;
    try {
      const newest = this.rows.newest(), a = await this.ask(this.ticker, newest ? newest - 6 * STEP : 0);   // a closed candle's readings follow within minutes
      if (a.at) this.heard = a.at * 1000;
      if (this.rows.addLive(a.rows, a.settled)) this.tell();
    } catch { /* the next turn asks again; `late` says so meanwhile */ }
    finally { this.asking = false }
  }
}
interface LiveAnswer { rows: (number | null)[][]; settled: { t: number[]; rate: number[] }; at: number | null }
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
