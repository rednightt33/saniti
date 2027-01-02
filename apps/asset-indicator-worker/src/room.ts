/* Every coin with a perpetual contract, kept up to date. Each tick asks Redis for the newest closed 5 minutes of all of them in one round trip; a coin whose candle
   or contract moved is read whole and the timeframes that changed are computed again. Nothing is kept that a restart loses.

   The candles and the contract are computed apart: a candle is there seconds after its close, its open interest and long/short ratio up to a minute later. */
import { SourceGate } from '../../alert-worker/src/gate.ts';
import { COLUMNS, Rows } from '../../edge-bff/terminal/src/data/derivativeRows.ts';
import type { Figures } from '../../edge-bff/terminal/src/data/derivativeRows.ts';
import { DAY, HOUR, slice, STEP, TF_S, TIMEFRAMES, WINDOW_DAYS, windowOf } from './bars.ts';
import type { Bars } from './bars.ts';
import { itemOf, ITEMS, MARKS } from './catalog.ts';
import type { Item, Mark } from './catalog.ts';
import { all, alongside, judge, ofContract, others, placeOf, PRICE as CLOSE, priceOf, reach, rings, windowOfIts } from './alarm.ts';
import type { Alarm, Past, Seen, Track } from './alarm.ts';
import { compute, computing, yearBarsOf } from './compute.ts';
import type { Input, Values } from './compute.ts';
import { NotSupported } from './files.ts';
import type { Instrument, Published, Reach } from './files.ts';
import { join, running } from './live.ts';
import { pack, unpack } from './packed.ts';
import type { Packed } from './packed.ts';
import type { Contract5m, Glance, Live, LiveRow, Running } from './live.ts';
import { sig } from './read.ts';
import type { Col } from './read.ts';
import { comparedOf, ownPointAt } from './relative.ts';
import type { Point } from './relative.ts';
import { became, beyond, change, CLOSES, trend, just, loaders, odd, readOne } from './sheet.ts';
import type { Became, Loaders, Readings } from './sheet.ts';

export interface Sources { tickers: () => Promise<string[]>; files: (ticker: string, have: string) => Promise<Published | null>; live: (ticker: string) => Promise<Live>; glance: (tickers: readonly string[]) => Promise<Glance[]> }
type Log = (level: 'info' | 'warn' | 'error', event: string, fields?: Record<string, unknown>) => void;

/** candles before the window, so that a formula's own start is long past: with 1,500 every value of BTC, HYPE and PEPE was that of the whole history (README "How much history") */
export const WARM = 3000;
export const keepOf = (tf: string) => windowOf(tf) + WARM;
export const SETTLE = 1500;
/** the most coins under the heap of the Dockerfile: with sixty rows of the Setups table on them it holds 200 of its 256 MB at 16 coins, 214 at 18 and 221 at 20, before an alarm is judged or a rule rehearsed (on the real files 2026-12-31,
    verification/strategy_monitor/check_20261231/coins_memory.ts; ERRORS M1924). More of them: measure again, and a larger heap first */
export const MOST_COINS = 16;
/** a candle is fresh until the next one is this many seconds overdue */
const LATE_S = 180;
/** a live row of the contract (live.ts contractRows): where its two late values stand, and how long they are waited for; SPOT_TRADED: what was traded on spot by the contract's own feed, null where that has no spot of the coin */
const OI = 6, ACCOUNTS = 7, SPOT = 4, SPOT_TRADED = 13, /** the feed asks once more, 130 s after a candle, for a reading that did not come (asset-derivative-feed FILL_AT): judged before that, a close was read on a figure that then changed (ERRORS M1896) */ READINGS_WAIT_S = 150;
/** which figures of a row the feed gives with every 5 minutes, and what the others are counted from (terminal/src/data/derivativeRows.ts positions, trapped). No spot: a coin may stand without a spot trade for a while, and that is no feed that stopped; nor the
    top traders' positions, which come a day later */
const FED = new Set(['c', 'f', 'fu', 'oi', 'ls', 'fr', 'lo', 'sh', 'fv']), COUNTED = new Set(['xl', 'xs', 'yl', 'ys', 'tl', 'ts', 'el', 'es']);
/** the open of the newest 5 minutes of the coin's contract that have all of `figures` (compute.ts looksAt), in Redis-Assets, else in the published files: a feed that is gone altogether is as old as its last candle, never "none" (ERRORS M1936). null: the
    contract never had them */
export function contractRead(c: Coin | undefined, figures: readonly string[]): number | null {
  const need = [...new Set(figures.flatMap(k => COUNTED.has(k) ? ['f', 'oi'] : FED.has(k) ? [k] : []))], at = need.map(k => (COLUMNS as readonly string[]).indexOf(k) + 1), l = c?.live?.rows ?? [];
  for (let i = l.length - 1; i >= 0; i--) if (at.every(k => typeof l[i][k] === 'number')) return l[i][0];
  let last: number | null = null; for (const f of c?.rows.get('5m')?.files ?? []) { const of = new Map(f.cols), t = of.get('t'), v = need.map(k => of.get(k)); if (t && v.every(x => x)) for (let i = t.length - 1; i >= 0; i--) if (v.every(x => !Number.isNaN(x![i]))) { last = Math.max(last ?? 0, t[i]); break } }
  return last;
}
/** of the 5 minutes from `from` to `to` the first that lacks one of `figures`, which the candle of the contract made of them then lacks too; null: none does, or they are not held one by one any more */
export function contractHole(c: Coin | undefined, figures: readonly string[], from: number, to: number): number | null {
  const at = [...new Set(figures.flatMap(k => COUNTED.has(k) ? ['f', 'oi'] : FED.has(k) ? [k] : []))].map(k => (COLUMNS as readonly string[]).indexOf(k) + 1), l = c?.live?.rows ?? []; if (!at.length || !l.length || l[0][0] > from) return null;
  const rows = new Map(l.map(r => [r[0], r])); for (let t = from; t < to; t += STEP) { const r = rows.get(t); if (!r || at.some(k => typeof r[k] !== 'number')) return t } return null;
}
/** how long a candle is waited for that closes with another: a coin nobody traded has none */
export const WAIT_S = 120;
/** the 5 minutes that run, as they stand at this look: a coin is read whole when a candle of it closed, and until the next one its price stood still, the open a paper trade goes in at was not known and a touched stop not seen (ERRORS M1928, M1918) */
function runs(c: Coin, x: LiveRow | null | undefined): void { const f = c.frames.get('5m'); if (x && !x.closed && f && !f.gap && x.p === f.bars.t.at(-1)) { f.forming = x.row[3]; f.next = running(x) } }
/** a computation lets the others be answered after this long */
const HOLD_MS = 25, pause = () => new Promise(ok => setImmediate(ok));

/** calls: the candle closes it rang at; two coins at one close are one call. without: coins that have no past to judge it on. now: the coins it is true for at this moment */
export interface Rehearsal { days: number; calls: number; per_day: number | null; coins: { ticker: string; rings: number }[]; without: string[]; now: string[] }
const LEAST_DAYS = 10;
/** tails: the last values of the outputs an alarm reads as they stand or on earlier candles, the newest candle of the source last */
interface Side { mark: string; readings: Readings; failed: { key: string; error: string }[]; ms: number; tails: Map<string, Col> }
export interface Frame { tf: string; bars: Bars; gap: boolean; forming: number | null; next: Running | null; lost: Running[]; price: Side; contract: Side | null; /** the end of the contract's newest whole candle */ contractAt: number | null }
export interface Coin { ticker: string; published: Published | null; past: Record<string, number>; first: Record<string, number | undefined>; reach: Record<string, Reach | undefined>; askedAt: number; seen: string; readAt: number; frames: Map<string, Frame>; loaders: Loaders[]; live?: Contract5m; /** when the contract's newest 5 minutes are taken as they are, though a value of them has not come (ms); 0: nothing is waited for */ due: number; /** the contract's rows per timeframe, the long/short ratios of the 30 days before them, and where the files end */ rows: Map<string, { files: Packed[]; before: (number | null)[]; end: number }>; error: string | null; refused: boolean }
const PRICE = ITEMS.filter(x => x.source === 'price'), CONTRACT = ITEMS.filter(x => x.source === 'contract');
/** the timeframes some indicator reads beside its own */
const READ = new Set(PRICE.flatMap(x => x.mtf).map(tf => tf === 'daily' ? '1D' : tf));
const cut = (b: Bars, n: number): Bars => ({ t: b.t.slice(-n), o: b.o.slice(-n), h: b.h.slice(-n), l: b.l.slice(-n), c: b.c.slice(-n), v: b.v.slice(-n) });

export class Room {
  readonly coins = new Map<string, Coin>(); readonly gates = { list: new SourceGate('list'), files: new SourceGate('files'), live: new SourceGate('live') };
  /** 'rsi.rsi': the outputs whose tails are kept, for an alarm asked for them, and how many candles of them; it asks at every close */
  private readonly wanted = new Map<string, number>();
  /** what every alarm gave at a candle, until a figure of any coin is computed anew: it is asked every few seconds, and a candle closes every five minutes */
  private readonly judged = new Map<string, Map<number, Seen>>(); private figures: object = {}; private judgedOn: object | null = null;
  lastTickAt: number | null = null; /** coins there is no room for */ leftOut: string[] = [];
  private readonly src: Sources; private readonly refreshMs: number; private readonly log: Log; private busy: Promise<void> | null = null; private listedAt = 0;
  constructor(src: Sources, refreshMs: number, log: Log = () => {}) { this.src = src; this.refreshMs = refreshMs; this.log = log }

  tick(now = Date.now()): Promise<void> { return this.busy ??= this.look(now).finally(() => { this.busy = null; this.lastTickAt = Date.now() }) }
  private down(source: 'list' | 'files' | 'live', e: unknown, now: number) { this.gates[source].fail(e, now, l => { const { error, retry_in_ms } = JSON.parse(l); this.log('warn', 'source_unreadable', { source, error, message: (e as Error).message, retry_in_ms }) }) }
  private async look(now: number) {
    if ((!this.coins.size || now - this.listedAt >= HOUR * 1000) && this.gates.list.open(now)) try {
      // those held stay, new ones join while there is room: past it the memory of the process ends and with it every sheet (measured 2026-12-28: dead at 30 coins)
      const all = await this.src.tickers(), list = [...all.filter(t => this.coins.has(t)), ...all.filter(t => !this.coins.has(t))].slice(0, MOST_COINS), out = all.filter(t => !list.includes(t)); this.gates.list.ok(); this.listedAt = now;
      if (out.join() !== this.leftOut.join()) this.log(out.length ? 'error' : 'info', 'coins_left_out', { most: MOST_COINS, tickers: out }); this.leftOut = out;
      for (const t of list) if (!this.coins.has(t)) { this.coins.set(t, { ticker: t, published: null, past: {}, first: {}, reach: {}, askedAt: 0, seen: '', readAt: 0, frames: new Map(), loaders: [], due: 0, rows: new Map(), error: 'starting', refused: false }); this.log('info', 'coin_added', { ticker: t }) }
      for (const t of [...this.coins.keys()]) if (!list.includes(t)) { this.coins.delete(t); this.log('info', 'coin_removed', { ticker: t }) }
    } catch (e) { this.down('list', e, now) }
    const coins = [...this.coins.values()].filter(c => !c.refused); if (!coins.length) return;
    for (const c of coins) if (now - c.askedAt >= this.refreshMs && this.gates.files.open(now)) try { const p = await this.src.files(c.ticker, c.published?.stamp ?? ''); if (p) this.take(c, p); c.askedAt = now; this.gates.files.ok(); c.error = null }
      catch (e) { if (e instanceof NotSupported) { c.refused = true; c.error = e.message; this.log('error', 'coin_refused', { ticker: c.ticker, why: e.message }); continue } this.down('files', e, now); if (!c.published) c.error = 'its published files cannot be read' }
    if (!this.gates.live.open(now)) return;
    let seen: Glance[]; try { seen = await this.src.glance(coins.map(c => c.ticker)); this.gates.live.ok() } catch (e) { this.down('live', e, now); return }
    for (const [i, c] of coins.entries()) {
      const mark = `${c.published?.stamp}|${seen[i]?.mark}`; runs(c, seen[i]?.run); if (!c.published || mark === c.seen && now - c.readAt < this.refreshMs && !(c.due && now >= c.due)) continue;
      let live: Live; try { live = await this.src.live(c.ticker) } catch (e) { this.down('live', e, now); return }
      try { c.seen = mark; c.readAt = now; await this.lay(c, live, now); c.error = null }
      // it is tried again when a candle closes or the files are asked again, not at every look: the same data fails the same way
      catch (e) { c.error = (e as Error).message; this.log('error', 'coin_failed', { ticker: c.ticker, message: c.error }) }
    }
  }
  /** a new publication: what a sheet needs of it is kept, the rest let go */
  private take(c: Coin, p: Published) {
    c.past = Object.fromEntries(TIMEFRAMES.map(tf => [tf, pastOf(p, tf)])); c.first = Object.fromEntries(TIMEFRAMES.map(tf => [tf, p.bars[tf].t[p.bars[tf].t.length - c.past[tf]]])); c.reach = Object.fromEntries(TIMEFRAMES.map(tf => [tf, reachOf(p, tf)])); for (const tf of TIMEFRAMES) p.bars[tf] = cut(p.bars[tf], keepOf(tf));
    c.rows = new Map(); c.published = p;
    if (!p.contract) return;
    for (const tf of TIMEFRAMES) {
      const docs = p.contract.docs[tf] ?? [], from = p.bars[tf].t[0] ?? 0, files = docs.map(d => pack(span(d, from, Infinity)));
      const before = docs.map(d => span(d, from - WINDOW_DAYS * DAY, from)).sort((a, b) => (a.t[0] ?? 0) - (b.t[0] ?? 0)).flatMap(d => d.ls ?? []);
      c.rows.set(tf, { files, before, end: Math.max(0, ...docs.map(d => (d.t.at(-1) ?? -Infinity) + TF_S[tf])) });
    }
    p.contract.docs = {};
  }
  /** the candles and the contract of one coin, laid over the published ones; what changed is computed. The contract once a candle: its open interest and its accounts follow its price by up to a minute
      (apps/asset-derivative-feed WRITE_AT), so its newest 5 minutes count when they are whole, or after READINGS_WAIT_S. Until then its readings are those of the candle before, and say so */
  private async lay(c: Coin, live: Live, now: number) {
    const newest = live.contract.rows.at(-1), late = newest && (newest[OI] === null || newest[ACCOUNTS] === null) ? (newest[0] + STEP + READINGS_WAIT_S) * 1000 : 0, contract5m: Contract5m = late > now ? { ...live.contract, through: newest![0] } : live.contract;
    c.due = late > now ? late : 0; c.live = contract5m;
    const p = c.published!, joined = new Map(TIMEFRAMES.map(tf => [tf, join(p.bars[tf], live.bars[tf] ?? [], keepOf(tf))])), frames = Object.fromEntries([...joined].map(([tf, j]) => [tf, j.bars]));
    for (const [tf, j] of joined) {
      const was = c.frames.get(tf), bars = j.bars; if (!bars.t.length) continue;
      if (j.gap !== (was?.gap ?? false)) this.log(j.gap ? 'warn' : 'info', j.gap ? 'live_gap' : 'live_joined', { ticker: c.ticker, tf });
      const yearBars = p.yearBars[tf] ?? yearBarsOf(TF_S[tf]), mark = markOf(p.stamp, bars, j.live);
      const q = { tf, bars, contract: null, frames, yearBars };
      // an indicator that reads a longer timeframe (EDGE SMI Multitimeframe) is computed again when a candle of that one closes
      const others = [...joined].filter(([k]) => TF_S[k] > TF_S[tf] && READ.has(k)).map(([, x]) => x.bars.t.at(-1)).join(), price = was?.price.mark === mark + others ? was.price : await side(mark + others, PRICE, q, undefined, this.wanted);
      let contract = was?.contract ?? null, contractAt = was?.contractAt ?? null;
      if (p.contract) {
        // a candle whose last 5 minutes are not closed yet is not summed from the ones before: it is not known, and read a moment later
        const whole = wholeOf(c, tf, bars, contract5m), mark = contractMark(p.stamp, whole, TF_S[tf], contract5m);
        if (contract?.mark !== mark) {
          const f = this.contractOn(c, tf, bars, whole, contract5m); contract = await side(mark, CONTRACT, { ...q, contract: f.figures }, f.at === null ? undefined : bars.t.lastIndexOf(f.at - TF_S[tf]), this.wanted); contractAt = f.at;
          if (tf === '1h') c.loaders = f.at ? [7, 30].map(d => loaders(f.rows, f.at!, d)).filter((x): x is Loaders => !!x) : [];
        }
      }
      if (price !== was?.price || contract !== was?.contract || j.gap !== was?.gap) this.figures = {};
      c.frames.set(tf, { tf, bars, gap: j.gap, forming: j.forming, next: j.next, lost: j.lost, price, contract, contractAt });
    }
  }
  private contractOn(c: Coin, tf: string, bars: Bars, whole: number[], live: Contract5m): { rows: Rows; figures: Figures; at: number | null } {
    const s = TF_S[tf], rows = rowsOf(c, tf, live), f = rows.on(whole, false) as any, pad = bars.t.length - whole.length;
    const figures = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, [...v as any[], ...new Array(pad).fill(null)]])) as any; figures.step = s; figures.lsBefore = c.rows.get(tf)!.before;
    let known = whole.length - 1; while (known >= 0 && f.c[known] === null) known--;
    return { rows, figures, at: known < 0 ? null : whole[known] + s };
  }

  /** the values of `items` on every candle held, computed for the question */
  private values(c: Coin, f: Frame, items: readonly Item[], read?: (x: Item, v: Values) => void) {
    const tf = f.tf, contract = items.some(x => x.source === 'contract') && c.rows.get(tf) ? this.contractOn(c, tf, f.bars, wholeOf(c, tf, f.bars, c.live!), c.live!).figures : null;
    return compute({ tf, bars: f.bars, contract, frames: Object.fromEntries([...c.frames].map(([k, v]) => [k, v.bars])), yearBars: c.published!.yearBars[tf] ?? yearBarsOf(TF_S[tf]) }, items, read);
  }
  /** every candle held (or the `newest` alone) with the values of `keys` at its close, as columns, for a test of an idea on the past. Where older candles than those held exist, the first SETTLE are left out: a formula that
      began there does not have the value yet that the chart shows (README "How much history"). An output that is known a day after its candle is not in it: on its candle it would be the future */
  history(ticker: string, tf: string, keys: readonly string[], newest = Infinity) {
    const c = this.coins.get(ticker), f = c?.frames.get(tf), items = keys.map(itemOf).filter((x): x is Item => !!x); if (!c || !f || !c.published) return null;
    const got = this.values(c, f, items), b = f.bars, a = Math.max(settled(f), b.t.length - newest), round = (y: unknown) => typeof y === 'number' && Number.isFinite(y) ? sig(y) : null;
    return { ticker, tf, seconds: TF_S[tf], t: b.t.slice(a), open: b.o.slice(a), high: b.h.slice(a), low: b.l.slice(a), close: b.c.slice(a), volume: b.v.slice(a).map(v => sig(v)), failed: got.failed.map(x => x.key),
      columns: Object.fromEntries(items.flatMap(x => x.outs.filter(o => !o.late && got.values.get(x.key)?.[o.k]).map(o => [`${x.key}.${o.k}`, got.values.get(x.key)![o.k].slice(a).map(round)]))) };
  }
  /** the price of this moment, asked for anew: that of a sheet is as old as the candle or the contract's figure that came last. candle: the open of the 5 minutes it is of */
  async price(ticker: string): Promise<{ ticker: string; price: number; candle: number } | null> {
    if (!this.coins.get(ticker)?.published) return null; const x = (await this.src.live(ticker)).bars['5m']?.at(-1);
    return x ? { ticker, price: x.row[3], candle: x.b } : null;
  }
  /** the readings of a coin as they stood at a moment of the past, per timeframe: at the last candle that had closed by then, from the candles before it alone. A timeframe whose candles do not reach that far back is left out */
  async then(ticker: string, at: number, tfs: readonly string[]) {
    const c = this.coins.get(ticker); if (!c?.published) return null;
    const frames = Object.fromEntries([...c.frames].map(([tf, f]) => { const n = f.bars.t.findIndex(t => t + TF_S[tf] > at); return [tf, n < 0 ? f.bars : slice(f.bars, 0, n)] })), out: { tf: string; closed_at: number; readings: Readings }[] = [];
    for (const tf of tfs) {
      const bars = frames[tf]; if (!bars || bars.t.length < windowOf(tf)) continue;
      const q = { tf, bars, contract: null, frames, yearBars: c.published.yearBars[tf] ?? yearBarsOf(TF_S[tf]) }, { readings } = await side('', PRICE, q);
      if (c.published.contract && c.live) { const f = this.contractOn(c, tf, bars, wholeOf(c, tf, bars, c.live), c.live); for (const [k, v] of (await side('', CONTRACT, { ...q, contract: f.figures }, f.at === null ? undefined : bars.t.lastIndexOf(f.at - TF_S[tf]))).readings) readings.set(k, v) }
      out.push({ tf, closed_at: bars.t.at(-1)! + TF_S[tf], readings });
    }
    return { ticker, at, frames: out };
  }
  /** every alarm at the closes of each of its coins since `after` (the newest alone without it, and always), oldest first. A coin whose candles have a hole is left out until it is filled. `waits`: a close has passed that cannot be
      judged yet, for a candle or the contract of one of its conditions is not there. Per close: at; met, was: whether it is true, and was a candle before; known, each, now, beside: every condition (alarm.ts Seen). One that cannot be judged says so and costs no other */
  check(alarms: readonly (Alarm & { after?: number | null })[], now = Date.now() / 1000) {
    if (this.judgedOn !== this.figures) { this.judged.clear(); this.judgedOn = this.figures }
    return alarms.map(a => { try { return this.checked(a, now) } catch (e) { return { id: a.id, coins: [], error: `It could not be judged: ${(e as Error).message}` } } });
  }
  private checked(a: Alarm & { after?: number | null }, now: number): { id: string; coins: { ticker: string; waits: boolean; closes: (Seen & { at: number; was: boolean })[] }[]; error?: string } {
      const rule = JSON.stringify([a.timeframe, a.match, a.conditions, a.setup]), far = reach(a) + CLOSES, gone = this.coins.size ? others(a).find(t => !this.coins.has(t)) : undefined; if (gone) return { id: a.id, coins: [], error: `${gone} is not read any more.` };
      return { id: a.id, coins: (a.tickers ?? [...this.coins.keys()]).flatMap(ticker => {
        const f = this.coins.get(ticker)?.frames.get(a.timeframe); if (!f?.bars.t.length || f.gap) return []; const s = TF_S[a.timeframe], b = f.bars, n = b.t.length - 1, of = all(a).map(c => this.source(a, c, ticker, b, far)); if (of.some(q => q === null)) return [];
        let held = this.judged.get(rule + ticker); if (!held) this.judged.set(rule + ticker, held = new Map()); const { at: now_, opened } = judge(a, of as Track[]), at = (j: number): Seen => { let x = held!.get(j); if (!x) held!.set(j, x = now_(j)); return x }, close = (j: number) => b.t[j] + s;
        const some = Array.from({ length: Math.min(CLOSES, n + 1) }, (_, k) => n - k).reverse().filter(j => of.every(q => q!.there(close(j), now))), top = some.at(-1) ?? -1;
        return [{ ticker, waits: top < n, closes: some.filter(j => j === top || a.after != null && close(j) > a.after).map(j => ({ at: close(j), ...at(j), was: opened ? opened(j - 1) !== false : at(j - 1).met })) }].filter(x => x.closes.length);
      }) };
  }
  /** what a condition reads for a coin now; `there`: whether its candle closed by a moment has come. A coin that did not trade has none: after WAIT_S the one before it stands, but never an older one, nor where five minutes of it were traded
      in that candle, so that it has to come (ERRORS M2060), nor for a contract, whose every candle comes. null: the candles are not there, or have a hole */
  private source(a: Alarm, c: Alarm['conditions'][number], coin: string, b: Bars, far: number): Track & { there: (T: number, now: number) => boolean } | null {
    const { ticker, tf } = placeOf(a, c, coin), q = this.coins.get(ticker), f = q?.frames.get(tf); if (!q || !f?.bars.t.length || f.gap) return null;
    const s = TF_S[tf], t = f.bars.t, step = TF_S[a.timeframe], own = ofContract(c) || !!c.than && !c.than.ticker && ofContract(c.than), end = own ? f.contractAt === null ? -1 : t.lastIndexOf(f.contractAt - s) : t.length - 1; if (end < 0) return null;
    const it = c.indicator === CLOSE ? null : itemOf(c.indicator)!, list = it && (it.source === 'contract' ? f.contract?.readings : f.price.readings)?.get(it.key)?.find(x => x.k === c.output)?.last, bars = f.bars;
    // the newest candle the values of an indicator reach: a price's indicator has the candle a contract still waits for
    const last = (x: Item) => x.source === 'contract' ? f.contractAt === null ? -1 : t.lastIndexOf(f.contractAt - s) : t.length - 1;
    const raw = (indicator: string, output: string | null, k: number): number | null => { if (k < 0 || k > end) return null; if (indicator === CLOSE) return priceOf(bars, output, k); const x = itemOf(indicator)!, v = this.tail(q, f, x, output!, far), y = v[v.length - 1 - (last(x) - k)]; return typeof y === 'number' && Number.isFinite(y) ? y : null };
    const point = (k: number): Point | null => {
      if (k < 0 || k > end || !it) return null; const back = last(it) - k; if (back <= CLOSES && c.window === undefined) return list?.[CLOSES - back] ?? null;
      const v = this.tail(q, f, it, c.output!, far), off = last(it) - (v.length - 1); return ownPointAt(comparedOf(it.outs.find(o => o.k === c.output)!.kind, v, bars.c.slice(off, off + v.length)), k - off, windowOfIts(c));
    };
    const spot = (i: number): number => { if (i < 0) return -1; if (bars === b) return Math.min(i, end); const T = b.t[i] + step; let k = end; while (k >= 0 && t[k] + s > T) k--; return k };
    const traded = (a: number, z: number) => { const m = q.frames.get('5m')?.bars.t ?? []; let k = m.length - 1; while (k >= 0 && m[k] >= z) k--; return k >= 0 && m[k] >= a };
    // the other coin that a figure beside it is of: read like a condition of its own, and waited for like one
    const o = c.than?.ticker, other = o === undefined ? undefined : this.source(a, { ...c, indicator: c.than!.indicator, output: c.than!.output, ticker: o, over: undefined, than: undefined }, coin, b, far); if (other === null) return null;
    const theirs = o === undefined ? [] : this.coins.get(o)!.frames.get(tf)!.bars.t, than = other && alongside(k => k < 0 ? -1 : theirs.lastIndexOf(t[k]), other.raw);
    return { spot, raw, than, point, there: (T, now) => { const got = t[end] + s, due = Math.floor(T / s) * s; return (got >= due || !own && now >= T + WAIT_S && got >= due - s && !traded(due - s, due)) && (!other || other.there(T, now)) } };
  }
  /** the last values of an output, kept with the sheet it is from: computed for the question the first time, and from then on beside every new sheet */
  private tail(c: Coin, f: Frame, x: Item, output: string, far: number): Col {
    const side = x.source === 'contract' ? f.contract! : f.price, key = `${x.key}.${output}`, end = x.source === 'contract' ? f.bars.t.lastIndexOf(f.contractAt! - TF_S[f.tf]) : f.bars.t.length - 1;
    if ((this.wanted.get(key) ?? 0) < far) this.wanted.set(key, far); const held = side.tails.get(key); if (held && held.length >= Math.min(far, end + 1)) return held;
    const got = this.values(c, f, [x]).values.get(x.key);
    for (const o of x.outs) { const n = this.wanted.get(`${x.key}.${o.k}`); if (n) side.tails.set(`${x.key}.${o.k}`, tailOf(got?.[o.k], end, n)) } return side.tails.get(key)!;
  }
  /** every candle held of a coin and timeframe with the values of `items`, as a past is judged on; null: it is not read. `only`: of each item the outputs that are read, held as bare numbers: an indicator has up to thirty, and what
      is held for as long as a rule is watched counts against the heap of every coin (ERRORS M1872) */
  pastFor(ticker: string, tf: string, items: readonly Item[], only?: ReadonlyMap<string, ReadonlySet<string>>): Past | null {
    const q = this.coins.get(ticker), f = q?.frames.get(tf); if (!q || !f || !q.published) return null; const kept = new Map<string, Values>();
    const all = this.values(q, f, items, only && ((x, v) => { kept.set(x.key, Object.fromEntries([...only.get(x.key)!].filter(k => v[k]).map(k => [k, tailOf(v[k], v[k].length - 1, v[k].length)]))) })).values; return { tf, bars: f.bars, values: only ? kept : all, from: settled(f), n: windowOf(tf) };
  }
  /** what those values depend on, the same two things as long as they are the same: the sheet of the candles and that of the contract. null: it is not read, or its candles have a hole */
  sides(ticker: string, tf: string): readonly [object, object | null] | null { const f = this.coins.get(ticker)?.frames.get(tf); return !f?.bars.t.length || f.gap ? null : [f.price, f.contract] }
  private rehearsing: Promise<unknown> = Promise.resolve();
  /** how often an alarm would have rung in the candles held: over the days every coin of it can be judged for. One at a time, a coin at a time: the sheets go on being answered */
  rehearse(a: Alarm, quiet: number): Promise<Rehearsal> { const run = this.rehearsing.then(() => this.past(a, quiet)); this.rehearsing = run.catch(() => {}); return run }
  /** where it would have rung for one coin. `shared`: the past of a coin and timeframe, computed once for all conditions that read it; null: there is none */
  private ringsOf(a: Alarm, coin: string, quiet: number, shared: Map<string, Past | null>): ReturnType<typeof rings> | null {
    /** what the alarm reads, and of whom: the figure beside another may be another coin's */
    const reads = all(a).flatMap(c => { const p = placeOf(a, c, coin); return [{ ...p, of: c.indicator }, ...(c.than ? [{ tf: p.tf, ticker: c.than.ticker ?? p.ticker, of: c.than.indicator }] : [])] });
    const readFrom = (ticker: string, tf: string): Past | null => {
      const key = `${ticker}|${tf}`, held = shared.get(key); if (held !== undefined) return held;
      const past = this.pastFor(ticker, tf, [...new Set(reads.filter(r => r.ticker === ticker && r.tf === tf && r.of !== CLOSE).map(r => itemOf(r.of)!))]); shared.set(key, past); return past;
    };
    const of = all(a).map(c => { const { ticker, tf } = placeOf(a, c, coin), past = readFrom(ticker, tf); if (!past || !c.than?.ticker) return past; const than = readFrom(c.than.ticker, tf); return than && { ...past, than } }), f = this.coins.get(coin)?.frames.get(a.timeframe);
    return !f || of.some(q => q === null) ? null : rings(a, f.bars, of as Past[], settled(f), quiet);
  }
  private async past(a: Alarm, quiet: number): Promise<Rehearsal> {
    const got: { ticker: string; at: number[]; days: number }[] = [], without: string[] = [], now: string[] = [], shared = new Map<string, Past | null>(); let end = 0;
    for (const ticker of a.tickers ?? [...this.coins.keys()]) {
      const b = this.coins.get(ticker)?.frames.get(a.timeframe)?.bars, r = b && this.ringsOf(a, ticker, quiet, shared); if (!b || !r) { without.push(ticker); continue }
      const last = b.t.at(-1)! + TF_S[a.timeframe], days = r.since === null ? 0 : (last - r.since) / DAY;
      if (days < LEAST_DAYS) without.push(ticker); else { got.push({ ticker, at: r.at, days }); if (r.now) now.push(ticker) } end = Math.max(end, last);
      for (const key of shared.keys()) if (!others(a).some(t => key.startsWith(`${t}|`))) shared.delete(key);        // another coin than the alarm's is the same for all
      await pause();
    }
    const days = got.length ? Math.floor(Math.min(...got.map(x => x.days))) : 0, from = end - days * DAY, inside = got.map(x => ({ ticker: x.ticker, rings: x.at.filter(t => t > from).length })), calls = new Set(got.flatMap(x => x.at.filter(t => t > from))).size;
    return { days, calls, per_day: days ? sig(calls / days, 3) : null, coins: inside.sort((x, y) => y.rings - x.rings), without, now };
  }
  /** {timeframe: how often a day each of MARKS begins, over the candles held} and when that was last begun to be counted */
  private readonly begins = new Map<string, { days: number; per_day: number[] }>(); private readonly begunAt = new Map<string, number>(); private counting = false;
  /** counts a timeframe whose turn it is: each once a day, the first time as soon as every coin is there and not when somebody asks (an AI that asked first after a start got no numbers, twice on 2026-12-29). Behind the rehearsals, and
      one timeframe at a time, so that a rehearsal waits for one at most */
  recount(now = Date.now()): void {
    const read = [...this.coins.values()].filter(c => !c.refused), tf = TIMEFRAMES.find(x => now - (this.begunAt.get(x) ?? -Infinity) > DAY * 1000); if (!tf || this.counting || !read.length || read.some(c => c.error === 'starting' || !c.error && !c.frames.size)) return;
    this.counting = true; this.begunAt.set(tf, now); const run = this.rehearsing.then(() => this.begun(tf)); this.rehearsing = run.catch(() => {});
    void run.then(x => { this.begins.set(tf, x) }, e => { this.log('warn', 'unusual_not_counted', { tf, message: (e as Error).message }) }).finally(() => { this.counting = false });
  }
  private async begun(tf: string) {
    const n = MARKS.map(() => 0); let days = 0;
    for (const c of [...this.coins.values()]) {
      const f = c.frames.get(tf); if (!f?.bars.t.length || !c.published) continue; const from = settled(f), b = f.bars; days = Math.max(days, (b.t.at(-1)! - b.t[from]) / DAY);
      for (const it of new Set(MARKS.map(m => itemOf(m.indicator)!))) {                     // one indicator at a time: all of them at once are more than is held otherwise
        const past: Past = { tf, bars: b, values: this.values(c, f, [it]).values, from, n: windowOf(tf) };
        MARKS.forEach((m, i) => { if (m.indicator === it.key) n[i] += rings({ id: '', tickers: null, timeframe: tf, match: 'all', conditions: [m] }, b, [past], from, 0).at.length }); await pause();
      }
    }
    return { days: Math.floor(days), per_day: n.map(x => days ? sig(x / days, 3) : 0) };
  }
  /** what stands outside its own habit now, coin by coin, and how often each of it begins on a day over all coins (null: not counted yet) */
  unusual(tf: string): { timeframe: string; days: number | null; /** the newest close any coin was judged at; one that is behind it is told of nothing "now" */ at: number | null; marks: (Mark & { per_day: number | null; now: string[] })[] } {
    const held = this.begins.get(tf);
    const seen = this.check(MARKS.map((m, i) => ({ id: String(i), tickers: null, timeframe: tf, match: 'all' as const, conditions: [m] })));
    const ends = seen.flatMap(x => x.coins.map(k => k.closes.at(-1)!.at)), at = ends.length ? Math.max(...ends) : null;
    return { timeframe: tf, days: held?.days ?? null, at, marks: MARKS.map((m, i) => ({ ...m, per_day: held?.per_day[i] ?? null, now: seen[i].coins.filter(x => x.closes.at(-1)!.met && (x.waits || x.closes.at(-1)!.at === at)).map(x => x.ticker) })) };
  }
  /** what became very unusual (sheet.ts `became`) at the newest close of some coins. waits: the contract of that close is not there yet, so ask again. A coin that is not read, or whose candles have a hole, is left out */
  became(tickers: readonly string[], tf: string): { ticker: string; at: number; waits: boolean; became: Became[] }[] {
    return tickers.flatMap(ticker => {
      const f = this.coins.get(ticker)?.frames.get(tf); if (!f?.bars.t.length || f.gap) return []; const at = f.bars.t.at(-1)! + TF_S[tf], waits = f.contract !== null && f.contractAt !== at;
      return [{ ticker, at, waits, became: waits ? [] : [...(f.contract ? became(f.contract.readings) : []), ...became(f.price.readings)] }];
    });
  }
  /** whether the 5-minute candles of a coin come: they do too where nobody trades its spot pair for a while, for then there is no candle (CVX on Binance: one in five, 26 to 28 Dec 2026, the same ones its exchange has without a trade, while
      its futures went on). Told from a feed that stands still by what comes beside it: a newer candle of another coin, the coin's own contract, and no trade of the pair that the contract's feed knows of */
  private heard(c: Coin, now: number): boolean {
    const f = c.frames.get('5m'), end = f && f.bars.t.at(-1)! + STEP, s = now / 1000, comes = (t: number) => s - t < STEP + LATE_S; if (!f || f.gap || end === undefined) return false; if (comes(end)) return true;
    const others = Math.max(...[...this.coins.values()].map(x => (x.frames.get('5m')?.bars.t.at(-1) ?? -Infinity) + STEP));
    return others > end && comes(others) && !!c.live && c.live.through > end && comes(c.live.through) && !c.live.rows.some(r => r[0] >= end && typeof r[SPOT_TRADED] === 'number' && r[SPOT_TRADED]! > 0);
  }
  /** the state of one frame's sources: when its candle closed and how old that is. quiet: a candle is due and there is none, since nobody traded the pair in it; the price still stands, and that is no candle that is late */
  clock(c: Coin, f: Frame, now: number) {
    const s = TF_S[f.tf], closed = f.bars.t.at(-1)! + s, age = Math.round(now / 1000 - closed), timely = age < s + LATE_S;
    const quiet = !timely && !f.gap && this.heard(c, now) && !c.frames.get('5m')!.bars.t.some(t => t >= closed && t - (t - closed) % s + s + LATE_S <= now / 1000);
    return { closed_at: closed, age_s: age, fresh: !f.gap && (timely || quiet), quiet, contract_at: f.contractAt, contract_fresh: f.contractAt !== null && (now / 1000 - f.contractAt < s + LATE_S || quiet && f.contractAt === closed) };
  }
  sheet(ticker: string, tfs: readonly string[] = TIMEFRAMES, now = Date.now()) {
    const c = this.coins.get(ticker); if (!c?.published || !c.frames.size) return null;
    const five = c.frames.get('5m') ?? [...c.frames.values()][0], i: Instrument = c.published.instrument;
    return { ticker, symbol: i.symbol, name: i.name, pair: i.pair, venue: i.venue, contract: c.published.contract?.name ?? null, price: five.forming ?? five.bars.c.at(-1)!, loaders: c.loaders,
      frames: tfs.map(tf => c.frames.get(tf)).filter((f): f is Frame => !!f).map(f => { const b = f.bars, n = b.t.length - 1, all: Readings = new Map([...f.price.readings, ...(f.contract?.readings ?? [])]);
        return { tf: f.tf, ...this.clock(c, f, now), candle: { open: b.o[n], high: b.h[n], low: b.l[n], close: b.c[n], volume: sig(b.v[n]), change: change(b, TF_S[f.tf]) }, window: Math.min(windowOf(f.tf), n + 1), readings: all, odd: odd(all), beyond: beyond(all), just: just(all), failed: [...f.price.failed, ...(f.contract?.failed ?? [])] } }) };
  }
  /** all coins at a glance. heard_at: the end of the newest 5 minutes anything of the coin came for: nobody traded it where that is later than its newest candle, and its feed stands still where it is not */
  map(now = Date.now()) {
    return [...this.coins.values()].map(c => { const s = this.sheet(c.ticker, TIMEFRAMES, now), d = c.frames.get('5m')?.bars; return s && d ? { ...s, change: { '1h': change(d, HOUR), '4h': change(d, 4 * HOUR), '24h': change(d, DAY) }, trend: trend(d), heard_at: Math.max(d.t.at(-1)! + STEP, c.live?.through ?? 0) } : { ticker: c.ticker, error: c.error } });
  }
  health(now = Date.now()) {
    return { ok: true, left_out: this.leftOut, last_tick_at: this.lastTickAt ? new Date(this.lastTickAt).toISOString() : null, list: this.gates.list.health(), files: this.gates.files.health(), live: this.gates.live.health(),
      coins: [...this.coins.values()].map(c => ({ ticker: c.ticker, error: c.error, frames: [...c.frames.values()].map(f => ({ tf: f.tf, candles: f.bars.t.length, /** those the published past gives (past.ts) */ past: c.past[f.tf], /** when the first of them opened */ first: c.first[f.tf], /** and with the older files */ reach: c.reach[f.tf], ...this.clock(c, f, now), gap: f.gap, ms: Math.round(f.price.ms + (f.contract?.ms ?? 0)), failed: [...f.price.failed, ...(f.contract?.failed ?? [])].map(x => x.key) })) })), rss_mb: Math.round(process.memoryUsage().rss / 1048576) };
  }
}
/** how many candles of a publication a past gives (past.ts): all, or where the coin is older than its files those after the first SETTLE */
export const pastOf = (p: Published, tf: string): number => Math.max(0, p.bars[tf].t.length - ((p.bars['1D'].t[0] ?? Infinity) + DAY < p.bars[tf].t[0] ? SETTLE : 0));
/** where a past with the older files begins, as it is given and as it is said: at the first candle price and contract both have, after the SETTLE first ones where the coin is older than its files, and never later than
    the past without them, which a contract that began late would make shorter */
export const reachOf = (p: Published, tf: string): Reach | undefined => {
  const r = p.reach?.[tf], t = p.bars[tf].t; if (!r) return undefined; const price = r.price ?? r.from, settled = price + ((p.bars['1D'].t[0] ?? Infinity) + DAY < price ? SETTLE * TF_S[tf] : 0);
  return { from: Math.min(t[t.length - pastOf(p, tf)] ?? Infinity, Math.max(r.from, settled)), begins: r.begins };
};
/** the first candles of a longer past, where a formula has not its value yet */
export const settled = (f: Frame): number => f.bars.t.length >= keepOf(f.tf) ? SETTLE : 0;
async function side(mark: string, items: readonly Item[], q: Input, end = q.bars.t.length - 1, wanted: ReadonlyMap<string, number> = new Map()): Promise<Side> {
  const readings: Readings = new Map(), tails = new Map<string, Col>(), steps = computing(q, items, (x, v) => { const got = readOne(x, v, q.bars, q.tf, end); if (got.length) readings.set(x.key, got); for (const o of x.outs) { const n = wanted.get(`${x.key}.${o.k}`); if (n) tails.set(`${x.key}.${o.k}`, tailOf(v[o.k], end, n)) } });
  for (let t = performance.now(); ;) { const x = steps.next(); if (x.done) return { mark, tails, readings, failed: x.value.failed, ms: Object.values(x.value.ms).reduce((a, b) => a + b, 0) }; if (performance.now() - t > HOLD_MS) { await pause(); t = performance.now() } }
}
/** the last `n` values up to candle `end`, as bare numbers (NaN: none): a third of the memory of a list with holes */
const tailOf = (v: Col | undefined, end: number, n: number): Col => Float64Array.from((v ?? []).slice(Math.max(0, end + 1 - n), end + 1), x => x ?? NaN) as unknown as Col;
/** what a reading of the candles depends on: the publication and every live candle */
function markOf(stamp: string, b: Bars, live: number): string { const n = b.t.length; let s = `${stamp}|${n}|${b.t[n - 1]}`; for (let i = n - live; i < n; i++) s += `|${b.o[i]},${b.h[i]},${b.l[i]},${b.c[i]},${b.v[i]}`; return s }
/** the candles whose last 5 minutes of the contract are there */
const wholeOf = (c: Coin, tf: string, bars: Bars, live: Contract5m) => { const end = Math.max(live.through, c.rows.get(tf)!.end); return bars.t.filter(t => t + TF_S[tf] <= end) };
/** what a contract's readings depend on: the publication, the whole candles, every live row in them, the settled rates, and where the newest of them has no spot whether a later row has come (one that did not trade is
    told by it from one not heard yet). Not the price's own newest candle: the contract has none there yet. The rows are laid out only when this has changed */
const contractMark = (stamp: string, whole: number[], s: number, live: Contract5m) => { const n = whole.length, end = n ? whole[n - 1] + s : 0, last = live.rows.find(r => r[0] === end - STEP); return `${stamp}|${n}|${whole[n - 1]}|${hashOfRows(live.rows, 0, end)}|${hashOfRows([live.paid.t, live.paid.rate], -Infinity, Infinity)}|${last?.[SPOT] != null || (live.rows.at(-1)?.[0] ?? 0) >= end}` };
/** a short print of the rows that open in [from, to) */
function hashOfRows(rows: readonly (number | null)[][], from: number, to: number): string { let h = 2166136261; for (const r of rows) if (r[0]! >= from && r[0]! < to) for (const ch of r.join()) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0).toString(36) }
function rowsOf(c: Coin, tf: string, live: Contract5m): Rows { const r = new Rows(TF_S[tf]); for (const f of c.rows.get(tf)!.files) r.addFile(unpack(f)); r.addLive(live.rows, live.paid); return r }
/** the rows of a published document that open in [from, to) */
function span(doc: any, from: number, to: number): any { const t = doc.t as number[], at = (x: number) => { const i = t.findIndex(y => y >= x); return i < 0 ? t.length : i }, a = at(from), z = at(to); return { ...doc, ...Object.fromEntries(doc.columns.map((k: string) => [k, doc[k].slice(a, z)])) } }
