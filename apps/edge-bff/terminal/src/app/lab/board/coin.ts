/* EXEC-INDICATOR-BOARD stage 2 (the user 2026-12-29: "Pakai cara B"): what the page holds of one coin: its published candles and contract rows, and the live 5 minutes since, as the
   candles of any timeframe a column asks for. The contract follows the Terminal's own rules for a live row over a file (data/derivativeRows.ts). Pure: no page and no network. */
import { barKey } from '../../../../../shared/price-rows';
import { COLUMNS, DAY, Rows, STEP } from '../../../data/derivativeRows';
import { heldOn, type HeldRow } from '../deriv/held';
import type { Bars } from './cell';
import { type Params, paramsOf } from './columns';
import { type Candles, foldCandles } from './fold';

export const TIMEFRAMES: Record<string, number> = { '5m':300, '15m':900, '1h':3600, '4h':14400, '1D':DAY };
/** days the live service keeps of a coin's 5-minute candles (apps/asset-redis-worker): files older than that leave a hole before the live ones */
export const LIVE_DAYS = 3;
const LIVE = COLUMNS.indexOf('sv') + 1, HOURS = 3600;            // a live row: its time and the columns up to `sv` (edge-bff DERIVATIVES_COLUMNS)
export interface LiveBar { b: number; o: number; h: number; l: number; c: number; v: number | null }
type LiveRow = (number | null)[];
interface Paid { t: number[]; rate: number[]; h?: number[] }

/** candles with their opens as moments beside the keys the formulas read */
export interface Timed extends Bars { t: number[] }

export class Coin {
  /** what the files say of it: its name and the decimals its price is written with */
  name = ''; decimals: number | null = null;
  /** grows with every change: what was computed of the coin is computed again */
  version = 0;
  contract = false;
  private seeded = false;
  /** the moment the live candles are taken from: the first day the files do not hold whole */
  from = 0;
  private candles: Record<string, Candles> = {};
  private docs: Record<string, any[]> = {};
  private five = new Map<number, LiveBar>();
  private live = new Map<number, LiveRow>();
  private paid: Paid = { t:[], rate:[] };
  private rows = new Map<string, Rows>();
  private made = new Map<string, { version: number; bars: Timed }>();

  /** the coin's short file (apps/asset-publisher/board.py) */
  short(doc: any): void {
    this.candles = { ...doc.candles }; this.contract = this.seeded = true;
    this.docs = Object.fromEntries(Object.entries(doc.contract).map(([tf, cols]) => [tf, [{ every:doc.every, ...cols as any, paid:doc.paid }]]));
    /* the last 3 days of it stand in as live rows, so what is still open of them is counted on into today without asking the live service for them again. One candle more: the first of them
       has no candle before it in a longer timeframe's rows, so what opened in it is not known, and that must fall outside the 3 days of every candle's end */
    const last = doc.contract['5m'], end = last.t.length ? last.t[last.t.length - 1] + STEP : 0, since = end - LIVE_DAYS * DAY - STEP; for (const t of [...this.live.keys()]) if (t < end) this.live.delete(t);
    (last.t as number[]).forEach((t, i) => { if (t >= since) this.live.set(t, [t, ...COLUMNS.slice(0, LIVE).map(k => last[k][i])]) });
    this.begin();
  }
  /** the files a chart of one timeframe opens with: for a coin without a short file, or a column that reads further back */
  long(tf: string, prices: Candles[], contract: any[]): void {
    const parts = prices.filter(d => d.t.length).sort((a, b) => a.t[0] - b.t[0]); if (!parts.length) return;
    this.candles[tf] = Object.fromEntries((['t', 'o', 'h', 'l', 'c', 'v'] as const).map(k => [k, parts.flatMap(d => d[k])])) as unknown as Candles;
    if (contract.length) { this.docs[tf] = contract; this.contract = true; this.rows.delete(tf) }
    this.begin();
  }
  private begin(): void {
    const ends = Object.entries(this.candles).filter(([, c]) => c.t.length).map(([tf, c]) => c.t[c.t.length - 1] + TIMEFRAMES[tf]);
    this.from = ends.length ? Math.floor(Math.min(...ends) / DAY) * DAY : 0; this.rows.clear(); this.version++;
  }
  /** how many candles of a timeframe its files hold; 0: none asked yet */
  holds(tf: string): number { return this.candles[tf]?.t.length ?? 0 }
  /** the files end before the live candles begin: what lies between is not known, and no cell of now can be trusted */
  hole(now: number): boolean { return this.from > 0 && now - this.from > LIVE_DAYS * DAY }

  prices(bars: readonly LiveBar[]): void {
    let news = false; for (const x of bars) if (x.b >= this.from) { this.five.set(x.b, x); news = true }
    if (news) this.version++;
  }
  /** the contract's live rows, as edge-bff gives them */
  figures(rows: readonly LiveRow[], paid: Paid): void {
    let news = false; const moved: LiveRow[] = [];
    for (const r of rows) if (String(this.live.get(r[0]!)) !== String(r)) { this.live.set(r[0]!, [...r]); moved.push([...r]) }
    if (moved.length || paid.t.length !== this.paid.t.length) { this.paid = paid; news = true }
    if (news) { for (const r of this.rows.values()) r.addLive(moved, paid); this.version++ }
  }
  /** the newest live price candle, 0 before the first one */
  priced(): number { let a = 0; for (const t of this.five.keys()) if (t > a) a = t; return a }
  /** the first live row of the contract there is a use for: without the short file, whose last days stand in, also the 3 days what is open is counted over */
  reach(): number { return this.seeded ? this.from : this.from - LIVE_DAYS * DAY }
  /** the newest live candle of the contract, 0 before the first one: what is asked next begins a little before it */
  newest(): number { let a = 0; for (const t of this.live.keys()) if (t > a) a = t; return a }

  private of(tf: string): Rows {
    let r = this.rows.get(tf); if (r) return r;
    this.rows.set(tf, r = new Rows(TIMEFRAMES[tf])); for (const d of this.docs[tf] ?? []) r.addFile(d);
    r.addLive([...this.live.values()].sort((a, b) => a[0]! - b[0]!), this.paid); return r;
  }
  /** the coin's candles of a timeframe, the running one last, with its contract on them; null: its files are not here yet */
  at(tf: string): Timed | null {
    const had = this.made.get(tf); if (had?.version === this.version) return had.bars;
    const file = this.candles[tf]; if (!file?.t.length) return null;
    const step = TIMEFRAMES[tf], five = [...this.five.values()].sort((a, b) => a.b - b.b), cut = file.t.findIndex(t => t >= this.from), n = cut < 0 ? file.t.length : cut;
    const live = foldCandles({ t:five.map(x => x.b), o:five.map(x => x.o), h:five.map(x => x.h), l:five.map(x => x.l), c:five.map(x => x.c), v:five.map(x => x.v ?? 0) }, step, this.from), all = (k: keyof Candles) => [...file[k].slice(0, n), ...live[k]];
    const t = all('t'), bars: Timed = { t, T:t.map(x => tf === '1D' ? barKey(x, 0).slice(0, 10) : barKey(x, 0)), O:all('o'), H:all('h'), L:all('l'), C:all('c'), V:all('v') };
    if (this.contract && this.docs[tf]) { const r = this.of(tf); bars.D = { ...r.on(t, false), step, lsBefore:r.ratiosBefore(t[0]), quiet:r.quiet(), held:(days: number) => this.held(tf, t, days) } }
    this.made.set(tf, { version:this.version, bars }); return bars;
  }
  /** what is open of the last days, for another number of them than the published 3: the Terminal's rule (app/lab/deriv/index.ts `held`): from the hours where the chart's own rows
      do not reach, and from the hours in place of longer candles */
  private held(tf: string, starts: number[], days: number) {
    const step = TIMEFRAMES[tf], fine = step > HOURS ? '1h' : tf, far = step < HOURS ? '1h' : tf, a = this.of(far), b = this.of(fine), from = a === b ? Infinity : b.begins();
    const rows = (r: Rows, to: number): HeldRow[] => r.between(-Infinity, to).map(x => ({ ...x, end:x.t + r.step }));
    return heldOn([...rows(a, from), ...(from < Infinity ? rows(b, Infinity) : [])], days, starts, starts.map(t => t + step));
  }
}

/** the candles any figure is given before it is trusted: an average that starts anywhere has settled by then (measured 2026-12-29, apps/asset-publisher/board.py CELL) */
const SETTLED = 300;
/** whether so many candles of a timeframe give this column the figure a chart gives it, `back` candles before the newest too. Windows stand on each other: HAKA/HAKI is measured in its usual
    size over 100 candles, and its line is of 300 of those, so the figure of 5 candles ago needs 406. The short file is long enough for every column as it is first set, over a day; a longer
    setting reads further back, and the Z-Score's usual is of as many days as asked, whatever the candles */
export function enough(key: string, p: Params, tf: string, candles: number, back = 0): boolean {
  const whole = paramsOf(key).filter(q => q.type === 'integer'), of = (q: { k: string; def: any }) => +(p[q.k] ?? q.def);
  if (key === 'dv_ls_zscore') return whole.every(q => (of(q) + 1) * DAY / TIMEFRAMES[tf] + back <= candles);
  const line = p.ref === 'Percentile' || p.ref === 'Standard deviation', used = whole.filter(q => q.k === 'ref_len' ? line : q.k === 'ref_avg' ? p.ref === 'Average' : true);
  return whole.every(q => of(q) <= q.def) && back + Math.max(SETTLED, used.reduce((n, q) => n + Math.max(0, of(q)), 0)) <= candles;
}
