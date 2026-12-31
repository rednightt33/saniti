/* EXEC-INDICATOR-BOARD stage 2 (the user 2026-12-29: "Pakai cara B"): what the page holds of one coin: its published candles and contract rows, and the live 5 minutes since, as the
   candles of any timeframe a column asks for. The contract follows the Terminal's own rules for a live row over a file (data/derivativeRows.ts). Pure: no page and no network. */
import { barKey } from '../../../../../shared/price-rows';
import { COLUMNS, DAY, type Row, Rows, STEP, sumRows } from '../../../data/derivativeRows';
import { BANDS } from '../deriv/formulas';
import { heldOn, type HeldRow } from '../deriv/held';
import { type Bars, seriesOf } from './cell';
import { figuresOf, isContract, type Params, paramsOf } from './columns';
import { type Candles, foldCandles } from './fold';

export const TIMEFRAMES: Record<string, number> = { '5m':300, '15m':900, '1h':3600, '4h':14400, '1D':DAY };
/** days the live service keeps of a coin's 5-minute candles (apps/asset-redis-worker): files older than that leave a hole before the live ones */
export const LIVE_DAYS = 3;
const LIVE = COLUMNS.indexOf('sv') + 1, RATIO = COLUMNS.indexOf('ls') + 1, OLD_STEPS = 3, HOURS = 3600;            // a live row: its time and the columns up to `sv` (edge-bff DERIVATIVES_COLUMNS)
export interface LiveBar { b: number; o: number; h: number; l: number; c: number; v: number | null }
type LiveRow = (number | null)[];
interface Paid { t: number[]; rate: number[]; h?: number[] }

/** candles with their opens as moments beside the keys the formulas read */
export interface Timed extends Bars { t: number[] }

/** what a column asks of a coin's candles: `back` before the newest are read too */
export interface Read { key: string; tf: string; p: Params; back: number }

export class Coin {
  /** what the files say of it: its name and the decimals its price is written with */
  name = ''; decimals: number | null = null;
  /** grows with every change: what was computed of the coin is computed again */
  version = 0;
  /** grows with every file: what was found of candles long closed stands until then */
  filed = 0;
  contract = false;
  /** the moment the live candles are taken from: the first day the files do not hold whole */
  from = 0;
  private candles: Record<string, Candles> = {};
  private docs: Record<string, any[]> = {};
  /** the short file as it came, for when nothing asks for more any longer; `through`: the end of its contract's rows */
  private seed: { candles: Record<string, Candles>; docs: Record<string, any[]>; through: number } | null = null;
  /** timeframes read from a chart's own files; `whole`: all they hold is kept */
  private longs = new Map<string, { whole: boolean }>();
  private five = new Map<number, LiveBar>();
  private live = new Map<number, LiveRow>();
  private paid: Paid = { t:[], rate:[] };
  private rows = new Map<string, Rows>();
  private made = new Map<string, { version: number; bars: Timed }>();
  private tried = new Map<string, boolean>();
  private met = false;

  /** the coin's short file (apps/asset-publisher/board.py) */
  short(doc: any): void {
    this.contract = true; this.longs.clear();
    /* the last 3 days of it stand in as live rows, so what is still open of them is counted on into today without asking the live service for them again. One candle more: the first of them
       has no candle before it in a longer timeframe's rows, so what opened in it is not known, and that must fall outside the 3 days of every candle's end */
    const last = doc.contract['5m'], end = last.t.length ? last.t[last.t.length - 1] + STEP : 0, since = end - LIVE_DAYS * DAY - STEP; for (const t of [...this.live.keys()]) if (t < end) this.live.delete(t);
    (last.t as number[]).forEach((t, i) => { if (t >= since) this.live.set(t, [t, ...COLUMNS.slice(0, LIVE).map(k => last[k][i])]) });
    this.seed = { candles:{ ...doc.candles }, docs:Object.fromEntries(Object.entries(doc.contract).map(([tf, cols]) => [tf, [{ every:doc.every, ...cols as any, paid:doc.paid }]])), through:doc.through ?? end };
    this.candles = { ...this.seed.candles }; this.docs = { ...this.seed.docs }; this.begin();
  }
  /** the files a chart of one timeframe opens with: for a coin without a short file, or columns that read further back. Of them stay as many candles as `reads` need, for every one that is
      kept is computed again with each new price (the audit of 2026-12-30, M-1: 8,700 candles of 11 coins for an RSI of 15) */
  long(tf: string, prices: Candles[], contract: any[], reads: readonly Read[] = []): void {
    const parts = prices.filter(d => d.t.length).sort((a, b) => a.t[0] - b.t[0]); if (!parts.length) { this.longs.set(tf, { whole:true }); return }
    const every = Object.fromEntries(KEYS.map(k => [k, parts.flatMap(d => d[k])])) as unknown as Candles, n = every.t.length, of = reads.filter(r => r.tf === tf); let keep = of.length ? Math.min(n, Math.max(2 * SETTLED, ...of.map(r => span(r) ?? 0))) : n;
    while (keep < n && of.some(r => span(r) === null && !settled(barsOf(every, n - keep), r))) keep = Math.min(n, keep * 2);
    this.candles[tf] = Object.fromEntries(KEYS.map(k => [k, every[k].slice(n - keep)])) as unknown as Candles; this.longs.set(tf, { whole:keep === n });
    if (contract.length) { const since = this.candles[tf].t[0]; this.docs[tf] = contract.map(d => after(d, since)).filter(d => d.t.length); this.contract = true }
    this.begin();
  }
  /** back to the short file's candles of a timeframe: no column asks for more now */
  release(tf: string): void { if (!this.seed?.candles[tf]?.t.length || !this.longs.delete(tf)) return; this.candles[tf] = this.seed.candles[tf]; this.docs[tf] = this.seed.docs[tf]; this.begin() }
  private begin(): void {
    /* a coin that nobody traded in the last minutes of the day has no candle there, and its file holds the day whole all the same: else a whole day of every coin beside it is asked for again */
    const through = this.seed?.through ?? 0, ends = Object.entries(this.candles).filter(([, c]) => c.t.length).map(([tf, c]) => { const end = c.t[c.t.length - 1] + TIMEFRAMES[tf]; return end < through && end > through - DAY ? through : end });
    this.from = ends.length ? Math.floor(Math.min(...ends) / DAY) * DAY : 0; this.rows.clear(); this.tried.clear(); this.version++; this.filed++;
  }
  /** how many candles of a timeframe its files hold; 0: none asked yet */
  holds(tf: string): number { return this.candles[tf]?.t.length ?? 0 }
  /** the files end before the live candles begin: what lies between is not known, and no cell of now can be trusted */
  hole(now: number): boolean { return this.from > 0 && now - Math.min(this.from, this.seed?.through ?? Infinity) > LIVE_DAYS * DAY }
  /** has a short file, whose last days stand in for live rows */
  get seeded(): boolean { return this.seed !== null }
  /** whether the short file, or with `held` what is held now, gives a column the figure a chart gives it */
  enough(r: Read, held = false): boolean {
    if (held && this.longs.get(r.tf)?.whole) return true; const from = held ? this.candles[r.tf] : this.seed?.candles[r.tf], n = from?.t.length ?? 0; if (!n) return false; const need = span(r); if (need !== null) return need <= n;
    const id = `${held}|${r.tf}|${r.key}|${r.back}|${JSON.stringify(r.p)}`; let ok = this.tried.get(id); if (ok === undefined) this.tried.set(id, ok = settled(barsOf(from!, 0), r)); return ok;
  }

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
  /** when its newest 5 minutes of prices opened, live or the last of its files; 0: not known */
  last(): number { return this.priced() || (this.candles['5m']?.t.at(-1) ?? 0) }
  /** the first live row of the contract there is a use for: where its rows in the short file end, whatever its candles hold; without that file, whose last days stand in, also the 3 days
      what is open is counted over */
  reach(): number { return this.seed ? Math.min(this.from, this.seed.through) : this.from - LIVE_DAYS * DAY }
  /** the newest live candle of the contract, 0 before the first one: what is asked next begins a little before it */
  newest(): number { let a = 0; for (const t of this.live.keys()) if (t > a) a = t; return a }
  /** the live service has said what there is of its candles: a coin that nobody traded today has none, and its last one stands all the same */
  meet(): void { if (!this.met) { this.met = true; this.version++ } }
  /** its figures are of now, not of the end of its files: the live candles have come and, for a contract's figure, its live rows (the audit of 2026-12-30, F1: a page opened after the
      service had died showed yesterday's in full colour) */
  current(contract: boolean): boolean { return (this.met || this.priced() > 0) && (!contract || this.newest() >= this.reach() && this.newest() > 0) }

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
    const t = all('t'), bars: Timed = { t, T:t.map(x => keyOf(x, tf)), O:all('o'), H:all('h'), L:all('l'), C:all('c'), V:all('v') };
    if (this.contract && this.docs[tf]) {
      const r = this.of(tf), D = r.on(t, false), end = t.length - 1; D.ls[end] ??= this.ratio(t[end]);
      bars.D = { ...D, step, lsBefore:r.ratiosBefore(t[0]), quiet:r.quiet(), held:(days: number) => this.held(tf, t, days) };
    }
    this.made.set(tf, { version:this.version, bars }); return bars;
  }
  /** the account ratio as the running candle has it: it follows a 5-minute candle by a minute, so the first minutes of every candle had none (the audit of 2026-12-30, A3). The last one
      known, while it is no older than the Terminal takes one for (derivativeRows.ts OLD_STEPS: coin.test.ts holds the two together) */
  private ratio(start: number): number | null {
    const now = this.newest(); if (now < start) return null; for (let t = now, i = 0; i <= OLD_STEPS; i++, t -= STEP) { const x = this.live.get(t)?.[RATIO]; if (x !== null && x !== undefined) return x } return null;
  }
  /** the candles of a timeframe as they stood at a moment (the end of some 5 minutes): the one that was running then is made of what it had by then, and none came after it. null: its first
      5 minutes are not held, or there was none */
  stood(tf: string, end: number): Timed | null {
    const b = this.at(tf), step = TIMEFRAMES[tf]; if (!b) return null; let j = b.t.length - 1; while (j >= 0 && b.t[j] >= end) j--; if (j < 0) return null;
    const whole = b.t[j] + step <= end, start = b.t[j], F = this.candles['5m'], bars: LiveBar[] = [];
    if (!whole) {
      if (!F?.t.length || F.t[0] > start) return null;
      for (let t = start; t < end; t += STEP) { const x = this.five.get(t), i = x || t >= this.from ? -1 : F.t.indexOf(t); if (x) bars.push(x); else if (i >= 0) bars.push({ b:t, o:F.o[i], h:F.h[i], l:F.l[i], c:F.c[i], v:F.v[i] }) }
    }
    const part = bars.length > 0, n = whole ? j + 1 : j, m = n + +part, t = b.t.slice(0, m), sum = (of: (x: LiveBar) => number, how: (L: number[]) => number) => part ? [how(bars.map(of))] : [], cut = (v: number[], now: number[]) => [...v.slice(0, n), ...now];
    const now: Timed = { t, T:b.T.slice(0, m), O:cut(b.O, sum(x => x.o, L => L[0])), H:cut(b.H, sum(x => x.h, L => Math.max(...L))), L:cut(b.L, sum(x => x.l, L => Math.min(...L))), C:cut(b.C, sum(x => x.c, L => L[L.length - 1])), V:cut(b.V, sum(x => x.v ?? 0, L => L.reduce((a, x) => a + x, 0))) };
    if (b.D) {
      const five = this.of('5m'), D = b.D as unknown as Record<string, (number | null)[]>, rows: Row[] = []; if (part) for (let t = start; t < end; t += STEP) { const r = five.rows.get(t); if (r) rows.push(r) }
      const own = rows.length ? sumRows(rows) : [], last = part ? five.on([end - STEP], false) as unknown as Record<string, (number | null)[]> : {}, of = (k: string, v: number | null) => [k, [...D[k].slice(0, n), ...(part ? [v] : [])]];
      now.D = { ...b.D, ...Object.fromEntries([...COLUMNS.map((k, i) => of(k, own[i] ?? null)), ...['paid', 'gap', 'due'].map(k => of(k, last[k]?.[0] ?? null)), of('with', 0)]), held:(days: number) => this.held(tf, t, days, end) } as Bars['D'];
    }
    return now;
  }
  /** what is open of the last days, for another number of them than the published 3, by the Terminal's rule (app/lab/deriv/held.ts): a position stands at the close of the row it opened in,
      so every part of the time is counted from the shortest rows held of it. From rows of 15 minutes and an hour alone the same moment read 66.7 % and 51.6 % (the audit of 2026-12-30, A1) */
  private held(tf: string, starts: number[], days: number, until = Infinity) {
    const step = TIMEFRAMES[tf], layers = [...new Set([step < HOURS ? '1h' : tf, step > HOURS ? '1h' : tf, '5m'])].map(q => this.of(q)), rows: HeldRow[] = []; let from = -Infinity;
    layers.forEach((r, i) => { const next = layers[i + 1], cut = next ? Math.ceil(Math.max(next.begins(), from) / r.step) * r.step : Infinity; if (cut <= from) return; for (const x of r.between(from, cut)) rows.push({ ...x, end:x.t + r.step }); from = cut });
    return heldOn(rows, days, starts, starts.map(t => Math.min(t + step, until)));
  }
}

const KEYS = ['t', 'o', 'h', 'l', 'c', 'v'] as const;
const keyOf = (t: number, tf: string) => tf === '1D' ? barKey(t, 0).slice(0, 10) : barKey(t, 0);
/** the candles of a file from its `i`-th on, for a figure of the price alone */
const barsOf = (c: Candles, i: number): Bars => { const t = c.t.slice(i), day = t.length > 1 && t[1] - t[0] >= DAY; return { T:t.map(x => keyOf(x, day ? '1D' : '1h')), O:c.o.slice(i), H:c.h.slice(i), L:c.l.slice(i), C:c.c.slice(i), V:c.v.slice(i) } };
/** the rows of a contract's file that open at `since` or later */
const after = (d: any, since: number): any => { const i = (d.t as number[]).findIndex(t => t >= since), n = d.t.length; return i <= 0 ? i < 0 ? { ...d, t:[] } : d : Object.fromEntries(Object.entries(d).map(([k, v]) => [k, Array.isArray(v) && v.length === n ? v.slice(i) : v])) };

/** the candles any figure is given before it is trusted: an average that starts anywhere has settled by then (measured 2026-12-29, apps/asset-publisher/board.py CELL) */
const SETTLED = 300;
/** how many candles a column needs for the figure a chart gives it, `back` candles before the newest too. Windows stand on each other: HAKA/HAKI is measured in its usual size over 100
    candles, and its line is of 300 of those, so the figure of 5 candles ago needs 406; the Z-Score's usual is of as many days as asked, whatever the candles. null: an average of the
    price that is longer than its first setting, which settles when it settles (`settled`) */
export function span({ key, tf, p, back }: Read): number | null {
  const whole = paramsOf(key).filter(q => q.type === 'integer'), of = (q: { k: string; def: any }) => +(p[q.k] ?? q.def);
  if (key === 'dv_ls_zscore') return Math.max(...whole.map(q => (of(q) + 1) * DAY / TIMEFRAMES[tf])) + back;
  const line = p.ref === 'Percentile' || p.ref === 'Standard deviation', used = whole.filter(q => q.k === 'ref_len' ? line : q.k === 'ref_avg' ? p.ref === 'Average' || p.ref === BANDS : true);
  if (!isContract(key) && whole.some(q => !/^ref_/.test(q.k) && of(q) > q.def)) return null;
  return back + Math.max(SETTLED, used.reduce((n, q) => n + Math.max(0, of(q)), 0));
}
/** whether a figure of the price has settled on these candles: it says the same where they begin an eighth later. So a longer setting asks for the files of a chart only where they would
    change something: an RSI of 15 or an EMA of 50 does not, an EMA of 200 does */
export function settled(b: Bars, { key, p, back }: Read): boolean {
  const n = b.C.length, cut = Math.floor(n / 8), less: Bars = { T:b.T.slice(cut), O:b.O.slice(cut), H:b.H.slice(cut), L:b.L.slice(cut), C:b.C.slice(cut), V:b.V.slice(cut) }; if (n < 2 * back || n < 16) return false;
  return figuresOf(key, p).every(f => { const x = seriesOf(key, p, f.k, b), y = seriesOf(key, p, f.k, less); for (let i = 1; i <= back + 1; i++) { const u = x.v[n - i], w = y.v[n - cut - i]; if (u === null || u === undefined || w === null || w === undefined || Math.abs(u - w) > 1e-3 * Math.max(1, Math.abs(u)) || x.side[n - i] !== y.side[n - cut - i]) return false } return true });
}
