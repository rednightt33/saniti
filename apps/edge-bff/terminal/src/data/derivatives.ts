/* EXEC-ASSET-DERIVATIVES: a coin's perpetual contract on the chart's candles, for the indicators that read it.

   Two sources, one row form (apps/asset-publisher/derivatives.py COLUMNS):
   - the published file of the chart's timeframe, whole UTC days (/bundle `derivatives`), read once when the first such indicator is drawn;
   - the live 5-minute candles of today and the five days before (/api/v1/live/derivatives), asked again every few seconds while the page is
     seen, summed into the timeframe and laid over the file: a candle that lies whole in them is theirs, corrections included.
   A weekly or monthly candle is summed from the daily rows. Kept while the page is open, so a chart built again asks nothing. */
import { everySeen, seen } from '../../../shared/seen';
import { edge } from '../../../shared/edge-session';
import { derivativeDocs } from './live';

export const COLUMNS = ['c', 'f', 'fu', 's', 'su', 'oi', 'ls', 'fr', 'lo', 'sh', 'tp', 'fv', 'sv', 'xl', 'xs', 'yl', 'ys', 'tl', 'ts', 'el', 'es'] as const;
type Name = typeof COLUMNS[number];
export type Row = (number | null)[];
type Col = (number | null)[];
/** a reading at the candle's end keeps the last one known; every other figure is summed */
const READING = new Set<Name>(['c', 'oi', 'ls', 'fr', 'tp', 'tl', 'ts', 'el', 'es']), IS_READING = COLUMNS.map(n => READING.has(n)), TOP = COLUMNS.indexOf('tp'), OI = COLUMNS.indexOf('oi'), NET = COLUMNS.indexOf('f'), FLOW = COLUMNS.indexOf('xl'), HELD = COLUMNS.indexOf('tl'), FROM_FILE = [TOP, HELD, HELD + 1, HELD + 2, HELD + 3];
export const DAY = 86400, STEP = 300;
const SECONDS: Record<string, number> = { '5m':300, '15m':900, '30m':1800, '1h':3600, '4h':14400 };
/** the length of the rows a timeframe is read in: its own, a day for D, W and M */
export const rowSeconds = (tf: string) => SECONDS[tf] ?? DAY;

/** who bought and who sold is not known of a candle filled from another source (TradingView gives a contract's price and volume alone, until Binance's file of the day comes): the
    candle has a price and no taker figure. What is summed from one like it is not known either: never the sum of the others under the whole candle's name (ERRORS M1521) */
const BY_TAKER = new Set<Name>(['f', 'fu', 'fv', 'xl', 'xs', 'yl', 'ys']), IS_BY_TAKER = COLUMNS.map(n => BY_TAKER.has(n));
const SPOT = COLUMNS.indexOf('s'), SPOTS = [SPOT, COLUMNS.indexOf('su'), COLUMNS.indexOf('sv')], IS_SUM = COLUMNS.map(n => !READING.has(n));
const unknown = (r: Row) => r[0] !== null && r[NET] === null, LO = COLUMNS.indexOf('lo'), SH = COLUMNS.indexOf('sh');
/** rows of one candle, oldest first, as one row */
export function sumRows(rows: readonly Row[]): Row {
  const part = rows.some(unknown), forced = rows.some(r => r[0] !== null && r[LO] === null);     // the same of the liquidations: none is 0, not written down is empty
  return COLUMNS.map((_, k) => {
    if (part && IS_BY_TAKER[k] || forced && (k === LO || k === SH)) return null;
    let out: number | null = null;
    for (const r of rows) { const v = r[k]; if (v !== null) out = IS_READING[k] ? v : (out ?? 0) + v }
    return out;
  });
}
/** who opened and who closed in 5 minutes, [longs opened, shorts opened, longs closed, shorts closed] in coins: the rule of apps/asset-publisher/derivatives.py (xl, xs, yl,
    ys), for the candles that are not in the files yet */
export function positions(moved: number | null, net: number | null): Row {
  if (moved === null || (net === null && moved !== 0)) return [null, null, null, null];
  const n = net ?? 0, side = moved > 0 ? (n > 0 ? 0 : n < 0 ? 1 : -1) : moved < 0 ? (n < 0 ? 2 : n > 0 ? 3 : -1) : -1;
  return [0, 1, 2, 3].map(k => k === side ? Math.abs(moved) : 0);
}
/** what is left of the longs and shorts opened in 3 days, at the end of each 5 minutes of `rows` (oldest first; `moved`: the change of open interest, `net`: taker buy minus taker
    sell) -> [longs at a loss, shorts at a loss, the longs' mean price, the shorts'], the rule of apps/asset-publisher/derivatives.py `trapped`; null until 3 days are known, and
    while more than UNKNOWN_MOST of what open interest moved in them is of candles whose buyers and sellers are not known */
export const HELD_BARS = 864, UNKNOWN_MOST = .02;
export function trapped(rows: { t: number; c: number | null; moved: number | null; before: number | null; net: number | null }[]): (Row | null)[] {
  const lots: [number, number, number, number][][] = [[], []], kept = [0, 0], first = rows[0]?.t ?? 0, all: [number, number, number][] = [], sum = [0, 0]; let old = 0;
  return rows.map(({ t, c, moved, before, net }) => {
    if (moved) { const a = Math.abs(moved), u = net === null ? a : 0; all.push([t, a, u]); sum[0] += a; sum[1] += u }
    while (old < all.length && all[old][0] <= t - HELD_BARS * STEP) { sum[0] -= all[old][1]; sum[1] -= all[old++][2] }
    if (moved && net && before && c !== null) {
      const side = (moved > 0) === (net > 0) ? 0 : 1;        // opened: buyers are longs; closed: sellers were longs
      if (moved > 0) lots[side].push([t, c, moved, kept[side]]); else kept[side] += Math.log1p(-Math.min(-moved / before, .999));
    }
    if (c === null || t - first < (HELD_BARS - 1) * STEP || sum[1] > UNKNOWN_MOST * sum[0]) return null;
    const [l, s] = [1, -1].map((sign, side) => {
      const held = lots[side]; while (held.length && held[0][0] <= t - HELD_BARS * STEP) held.shift();
      let loss = 0, value = 0, coins = 0;
      for (const [, p, n, k] of held) { const left = n * Math.exp(kept[side] - k); coins += left; value += left * p; if ((p - c) * sign > 0) loss += left * p }
      return [loss, coins ? value / coins : null];
    });
    return [l[0], s[0], l[1], s[1]];
  });
}
/** a candle's start from its key ('2026-12-27' or '2026-12-27 08:05', the coin's clock: UTC) */
export const startOf = (key: string) => Date.parse(key.length > 10 ? `${key.slice(0, 10)}T${key.slice(11, 16)}:00Z` : `${key}T00:00:00Z`) / 1000;

/** the rows of a contract in one length, the live ones laid over the published */
export class Rows {
  readonly rows = new Map<number, Row>();
  readonly paid = new Map<number, number>();
  private covers = new Map<number, number>();                // the hours a settled rate is for, where the source says it (the files do)
  private live = new Map<number, Row>();
  private published = new Map<number, Row>();                // the files' own rows, under the live ones
  private every = { futures: false, spot: false };           // the files say it: traded in every 5 minutes, so one that is missing is a hole
  private from = Infinity;                                   // the first live candle: a longer candle that began before it is the file's
  constructor(readonly step: number) {}
  addFile(doc: any): void {
    if (doc.every) this.every = doc.every;
    const cols = COLUMNS.map(n => (doc[n] ?? []) as Col);
    (doc.t as number[]).forEach((t, i) => { const row = cols.map(c => c[i] ?? null); this.rows.set(t, row); this.published.set(t, row) });
    this.settled(doc.paid);
    this.lay([...this.live.keys()]);
  }
  /** -> whether anything changed */
  addLive(rows: (number | null)[][], paid: any): boolean {
    const moved: number[] = [];
    for (const [t, ...given] of rows as [number, ...Row][]) {
      const row = COLUMNS.map((_, k) => given[k] ?? null);     // no top traders: Binance gives them a day later
      this.from = Math.min(this.from, t);
      if (String(this.live.get(t)) !== String(row)) { this.live.set(t, row); moved.push(t) }
    }
    this.lay(moved);
    return this.settled(paid) || moved.length > 0;
  }
  private settled(paid: any): boolean {
    let news = false;
    (paid?.t as number[] ?? []).forEach((t, i) => { if (paid.h?.[i] > 0) this.covers.set(t, paid.h[i]); if (this.paid.get(t) !== paid.rate[i]) { this.paid.set(t, paid.rate[i]); news = true } });
    return news;
  }
  private lay(moved: number[]): void {
    if (!moved.length) return;
    /* what is open is carried from candle to candle, so every live one from the first that moved on is made again */
    const since = Math.min(...moved), all = [...this.live].sort((a, b) => a[0] - b[0]), lots = trapped(all.map(([t, r]) => ({ t, c:r[0], moved:this.moved(t, r), before:this.before(t), net:r[NET] })));
    const held = new Map(all.map(([t], i) => [t, lots[i]]));
    /* a contract that trades every 5 minutes and lacks some in a candle has a hole there, not a quiet moment: the file's row where there is one, else no sum (audit-3 A3-2; the
       files' rule is apps/asset-publisher/derivatives.py wants_all). The same of spot, whose figures can be missing beside the futures'; not in the 5 minutes just begun, where
       the first spot trade comes after the first futures one */
    const newest = all.length ? all[all.length - 1][0] : 0;
    for (const t of new Set(all.filter(([x]) => x >= since).map(([x]) => x - x % this.step))) {
      if (t < this.from) continue;
      const parts: Row[] = []; let noSpot = false;
      for (let x = t; x < t + this.step; x += STEP) { const r = this.live.get(x); if (!r) continue; noSpot ||= r[SPOT] === null && x < newest; parts.push([...r.slice(0, FLOW), ...positions(this.moved(x, r), r[NET]), ...(held.get(x) ?? [null, null, null, null])]) }
      const row = this.step === STEP ? parts[0] : sumRows(parts), due = (Math.min(newest, t + this.step - STEP) - t) / STEP + 1;
      if (this.step > STEP && this.every.futures && parts.length < due) { const file = this.published.get(t); if (file) { this.rows.set(t, file); continue } IS_SUM.forEach((sum, k) => { if (sum) row[k] = null }) }
      else if (this.step > STEP && this.every.spot && noSpot) for (const k of SPOTS) row[k] = null;
      for (const k of FROM_FILE) row[k] ??= this.rows.get(t)?.[k] ?? null;            // the file's own: never live, or not yet known from the live candles
      this.rows.set(t, row);
    }
  }
  /** open interest at the start of one live candle; before the first of them stands the file's candle that ends there */
  private before(t: number): number | null { return (t === this.from ? this.rows.get(t - this.step) : this.live.get(t - STEP))?.[OI] ?? null }
  private moved(t: number, row: Row): number | null { const now = row[OI], was = this.before(t); return now === null || was === null ? null : now - was }
  /** the figures on the candles that open at `starts` (ascending): a candle's own row, or on a weekly or monthly chart (`fold`) the sum of
      the days from it to the next one. `paid`: the last rate settled before the candle's end, while it is at most a day old */
  on(starts: readonly number[], fold: boolean): Record<Name | 'paid' | 'gap', Col> {
    const n = starts.length, on: (Row | undefined)[] = new Array(n);
    if (!fold) starts.forEach((t, i) => { on[i] = this.rows.get(t) });
    else {
      const parts: Row[][] = starts.map(() => []); let i = 0;
      for (const t of [...this.rows.keys()].sort((a, b) => a - b)) { while (i + 1 < n && starts[i + 1] <= t) i++; if (n && t >= starts[i]) parts[i].push(this.rows.get(t)!) }
      parts.forEach((p, k) => { if (p.length) on[k] = sumRows(p) });
    }
    const out = Object.fromEntries(COLUMNS.map((name, k) => [name, on.map(r => r ? r[k] : null)])) as Record<Name | 'paid' | 'gap', Col>;
    const at = [...this.paid.keys()].sort((a, b) => a - b); let k = -1;
    /* `gap`: the hours the last settled rate is for; where only its time is known (a live one), the hours since the settlement before it, 8 at most. Read from the times alone,
       a settlement missing in Binance's file halved the yearly rate after it (audit-5, F14) */
    out.gap = new Array(n).fill(null);
    out.paid = starts.map((t, i) => {
      const end = fold ? starts[i + 1] ?? Infinity : t + this.step;
      while (k + 1 < at.length && at[k + 1] < end) k++;
      if (k >= 0) out.gap[i] = this.covers.get(at[k]) ?? (k > 0 ? Math.min(8, (at[k] - at[k - 1]) / 3600) : null);
      return k < 0 || t - at[k] > DAY || !on[i] ? null : this.paid.get(at[k])!;
    });
    return out;
  }
  /** the account ratio of the rows before `start`, oldest first: what an average needs before the chart's first candle */
  ratiosBefore(start: number): Col { const k = COLUMNS.indexOf('ls'); return [...this.rows.keys()].filter(t => t < start).sort((a, b) => a - b).map(t => this.rows.get(t)![k]) }
  /** the rows that open in [from, to), oldest first, by the names of their columns */
  between(from: number, to: number): (Record<Name, number | null> & { t: number })[] {
    return [...this.rows.keys()].filter(t => t >= from && t < to).sort((a, b) => a - b).map(t => { const r = this.rows.get(t)!; return Object.assign(Object.fromEntries(COLUMNS.map((name, k) => [name, r[k]])), { t }) as Record<Name, number | null> & { t: number } });
  }
  /** the first row there is */
  begins(): number { let a = Infinity; for (const t of this.rows.keys()) if (t < a) a = t; return a }
  newest(): number { return Math.max(0, ...this.live.keys()) }
}

/** the columns on the chart's candles, the length of a candle in seconds, and the account ratio before the first one */
export type Figures = Record<Name | 'paid' | 'gap', Col> & { step: number; lsBefore: Col };
export type State = 'loading' | 'ready' | 'none' | 'failed';
const AGAIN_MS = [4_000, 15_000, 60_000];                    // as the trade flow (ERRORS M1406): a failed read is asked again, then only a later opening asks
const POLL_MS = 10_000, WHOLE_MS = 600_000, LATE_MS = 180_000, KEPT = 6, OLD_MS = 12 * 3600_000, GIVEN_UP_MS = 300_000;

/** one contract in one timeframe while the page is open */
export class Contract {
  state: State = 'loading';
  version = 0;
  first: Promise<void>;                                      // the first answer of both sources, or their failure
  private rows: Rows;
  private listeners = new Set<() => void>();
  private stop: (() => void) | null = null;
  private asking = false;
  private heard = 0;                                         // when the live service last heard the exchange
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
  /** the live service has said nothing for a while: the newest candles stand still */
  get late(): boolean { return this.state === 'ready' && seen() && Date.now() - Math.max(this.heard, this.made) > LATE_MS }
  on(keys: readonly string[]): Figures {
    const key = `${this.version}|${keys.length}|${keys[0]}|${keys[keys.length - 1]}`;
    if (this.memo?.key !== key) {
      const starts = keys.map(startOf), fold = this.tf === 'W' ? 7 : this.tf === 'M' ? 30 : 0;
      this.memo = { key, out:{ ...this.rows.on(starts, fold > 0), step:fold ? fold * DAY : this.rows.step, lsBefore:fold || !starts.length ? [] : this.rows.ratiosBefore(starts[0]) } };
    }
    return this.memo.out;
  }
  /** the rows themselves, for what is counted over a period and not per candle (app/lab/deriv/entryDef.ts) */
  between(from: number, to: number) { return this.rows.between(from, to) }
  begins(): number { return this.rows.begins() }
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
      /* a closed candle's readings follow within minutes; what an outage left out is filled an hour later and Binance's file corrects a day the next morning, so every live candle is
         asked for again now and then (a page open since before kept half an hour under the hour's name, ERRORS M1523) */
      const newest = this.rows.newest(), whole = !newest || Date.now() - this.wholeAt > WHOLE_MS, a = await this.ask(this.ticker, whole ? 0 : newest - 6 * STEP);
      if (whole) this.wholeAt = Date.now();
      if (a.at) this.heard = a.at * 1000;
      if (this.rows.addLive(a.rows, a.paid)) this.tell();
    } catch { /* the next turn asks again; `late` says so meanwhile */ }
    finally { this.asking = false }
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
