/* Every coin with a perpetual contract, kept up to date. Each tick asks Redis for the newest closed 5 minutes of all of them in one round trip; a coin whose candle
   or contract moved is read whole and the timeframes that changed are computed again. Nothing is kept that a restart loses.

   The candles and the contract are computed apart: a candle is there seconds after its close, its open interest and long/short ratio up to a minute later. */
import { SourceGate } from '../../alert-worker/src/gate.ts';
import { Rows } from '../../edge-bff/terminal/src/data/derivativeRows.ts';
import type { Figures } from '../../edge-bff/terminal/src/data/derivativeRows.ts';
import { DAY, HOUR, STEP, TF_S, TIMEFRAMES, WINDOW_DAYS, windowOf } from './bars.ts';
import type { Bars } from './bars.ts';
import { itemOf, ITEMS } from './catalog.ts';
import type { Item } from './catalog.ts';
import { itemsOf, met, needsContract, PRICE as CLOSE, rings, shown, truth } from './alarm.ts';
import type { Alarm } from './alarm.ts';
import { compute, yearBarsOf } from './compute.ts';
import type { Input } from './compute.ts';
import { NotSupported } from './files.ts';
import type { Instrument, Published } from './files.ts';
import { join } from './live.ts';
import type { Contract5m, Live } from './live.ts';
import { sig } from './read.ts';
import type { Point } from './relative.ts';
import { beyond, change, CLOSES, trend, just, loaders, odd, readOne } from './sheet.ts';
import type { Loaders, Readings } from './sheet.ts';

export interface Sources { tickers: () => Promise<string[]>; files: (ticker: string, have: string) => Promise<Published | null>; live: (ticker: string) => Promise<Live>; glance: (tickers: readonly string[]) => Promise<string[]> }
type Log = (level: 'info' | 'warn' | 'error', event: string, fields?: Record<string, unknown>) => void;

/** candles before the window, so that a formula's own start is long past: with 1,500 every value of BTC, HYPE and PEPE was that of the whole history (README "How much history") */
export const WARM = 3000;
export const keepOf = (tf: string) => windowOf(tf) + WARM;
export const SETTLE = 1500;
/** the most coins under the heap of the Dockerfile */
export const MOST_COINS = 20;
/** a candle is fresh until the next one is this many seconds overdue */
const LATE_S = 180;
/** a live row of the contract (live.ts contractRows): where its two late values stand, and how long they are waited for */
const OI = 6, ACCOUNTS = 7, WAIT_S = 120;

/** calls: the candle closes it rang at; two coins at one close are one call. without: coins that have no past to judge it on. now: the coins it is true for at this moment */
export interface Rehearsal { days: number; calls: number; per_day: number | null; coins: { ticker: string; rings: number }[]; without: string[]; now: string[] }
const LEAST_DAYS = 10;
interface Side { mark: string; readings: Readings; failed: { key: string; error: string }[]; ms: number }
interface Frame { tf: string; bars: Bars; gap: boolean; /** the open interest and the accounts of the contract's newest candle have come: they follow its price by up to a minute (apps/asset-derivative-feed WRITE_AT) */ whole: boolean; forming: number | null; price: Side; contract: Side | null; /** the end of the contract's newest whole candle */ contractAt: number | null }
export interface Coin { ticker: string; published: Published | null; askedAt: number; seen: string; readAt: number; frames: Map<string, Frame>; loaders: Loaders[]; live?: Contract5m; /** the contract's rows per timeframe, the long/short ratios of the 30 days before them, and where the files end */ rows: Map<string, { files: Packed[]; before: (number | null)[]; end: number }>; error: string | null; refused: boolean }
const PRICE = ITEMS.filter(x => x.source === 'price'), CONTRACT = ITEMS.filter(x => x.source === 'contract');
/** the timeframes some indicator reads beside its own */
const READ = new Set(PRICE.flatMap(x => x.mtf).map(tf => tf === 'daily' ? '1D' : tf));
const cut = (b: Bars, n: number): Bars => ({ t: b.t.slice(-n), o: b.o.slice(-n), h: b.h.slice(-n), l: b.l.slice(-n), c: b.c.slice(-n), v: b.v.slice(-n) });

export class Room {
  readonly coins = new Map<string, Coin>(); readonly gates = { list: new SourceGate('list'), files: new SourceGate('files'), live: new SourceGate('live') };
  lastTickAt: number | null = null; /** coins there is no room for */ leftOut: string[] = [];
  private readonly src: Sources; private readonly refreshMs: number; private readonly log: Log; private busy: Promise<void> | null = null; private listedAt = 0;
  constructor(src: Sources, refreshMs: number, log: Log = () => {}) { this.src = src; this.refreshMs = refreshMs; this.log = log }

  tick(now = Date.now()): Promise<void> { return this.busy ??= this.look(now).finally(() => { this.busy = null; this.lastTickAt = Date.now() }) }
  private down(source: 'list' | 'files' | 'live', e: unknown, now: number) { this.gates[source].fail(e, now, l => { const { error, retry_in_ms } = JSON.parse(l); this.log('warn', 'source_unreadable', { source, error, message: (e as Error).message, retry_in_ms }) }) }
  private async look(now: number) {
    if ((!this.coins.size || now - this.listedAt >= HOUR * 1000) && this.gates.list.open(now)) try {
      // those held stay, new ones join while there is room: past it the memory of the process ends and with it every sheet (measured 2026-12-28: well at 20 coins, dead at 30)
      const all = await this.src.tickers(), list = [...all.filter(t => this.coins.has(t)), ...all.filter(t => !this.coins.has(t))].slice(0, MOST_COINS), out = all.filter(t => !list.includes(t)); this.gates.list.ok(); this.listedAt = now;
      if (out.join() !== this.leftOut.join()) this.log(out.length ? 'error' : 'info', 'coins_left_out', { most: MOST_COINS, tickers: out }); this.leftOut = out;
      for (const t of list) if (!this.coins.has(t)) { this.coins.set(t, { ticker: t, published: null, askedAt: 0, seen: '', readAt: 0, frames: new Map(), loaders: [], rows: new Map(), error: 'starting', refused: false }); this.log('info', 'coin_added', { ticker: t }) }
      for (const t of [...this.coins.keys()]) if (!list.includes(t)) { this.coins.delete(t); this.log('info', 'coin_removed', { ticker: t }) }
    } catch (e) { this.down('list', e, now) }
    const coins = [...this.coins.values()].filter(c => !c.refused); if (!coins.length) return;
    for (const c of coins) if (now - c.askedAt >= this.refreshMs && this.gates.files.open(now)) try { const p = await this.src.files(c.ticker, c.published?.stamp ?? ''); if (p) this.take(c, p); c.askedAt = now; this.gates.files.ok(); c.error = null }
      catch (e) { if (e instanceof NotSupported) { c.refused = true; c.error = e.message; this.log('error', 'coin_refused', { ticker: c.ticker, why: e.message }); continue } this.down('files', e, now); if (!c.published) c.error = 'its published files cannot be read' }
    if (!this.gates.live.open(now)) return;
    let seen: string[]; try { seen = await this.src.glance(coins.map(c => c.ticker)); this.gates.live.ok() } catch (e) { this.down('live', e, now); return }
    for (const [i, c] of coins.entries()) {
      const mark = `${c.published?.stamp}|${seen[i]}`; if (!c.published || mark === c.seen && now - c.readAt < this.refreshMs) continue;
      let live: Live; try { live = await this.src.live(c.ticker) } catch (e) { this.down('live', e, now); return }
      try { c.seen = mark; c.readAt = now; this.lay(c, live); c.live = live.contract; c.error = null }
      // it is tried again when a candle closes or the files are asked again, not at every look: the same data fails the same way
      catch (e) { c.error = (e as Error).message; this.log('error', 'coin_failed', { ticker: c.ticker, message: c.error }) }
      await new Promise(ok => setImmediate(ok));               // the server answers between two coins
    }
  }
  /** a new publication: what a sheet needs of it is kept, the rest let go */
  private take(c: Coin, p: Published) {
    for (const tf of TIMEFRAMES) p.bars[tf] = cut(p.bars[tf], keepOf(tf));
    c.rows = new Map(); c.published = p;
    if (!p.contract) return;
    for (const tf of TIMEFRAMES) {
      const docs = p.contract.docs[tf] ?? [], from = p.bars[tf].t[0] ?? 0, files = docs.map(d => pack(span(d, from, Infinity)));
      const before = docs.map(d => span(d, from - WINDOW_DAYS * DAY, from)).sort((a, b) => (a.t[0] ?? 0) - (b.t[0] ?? 0)).flatMap(d => d.ls ?? []);
      c.rows.set(tf, { files, before, end: Math.max(0, ...docs.map(d => (d.t.at(-1) ?? -Infinity) + TF_S[tf])) });
    }
    p.contract.docs = {};
  }
  /** the candles and the contract of one coin, laid over the published ones; what changed is computed */
  private lay(c: Coin, live: Live) {
    const p = c.published!, joined = new Map(TIMEFRAMES.map(tf => [tf, join(p.bars[tf], live.bars[tf] ?? [], keepOf(tf))])), frames = Object.fromEntries([...joined].map(([tf, j]) => [tf, j.bars]));
    for (const [tf, j] of joined) {
      const was = c.frames.get(tf), bars = j.bars; if (!bars.t.length) continue;
      if (j.gap !== (was?.gap ?? false)) this.log(j.gap ? 'warn' : 'info', j.gap ? 'live_gap' : 'live_joined', { ticker: c.ticker, tf });
      const yearBars = p.yearBars[tf] ?? yearBarsOf(TF_S[tf]), mark = markOf(p.stamp, bars, j.live);
      const q = { tf, bars, contract: null, frames, yearBars };
      // an indicator that reads a longer timeframe (EDGE SMI Multitimeframe) is computed again when a candle of that one closes
      const others = [...joined].filter(([k]) => TF_S[k] > TF_S[tf] && READ.has(k)).map(([, x]) => x.bars.t.at(-1)).join(), price = was?.price.mark === mark + others ? was.price : side(mark + others, PRICE, q);
      let contract = was?.contract ?? null, contractAt = was?.contractAt ?? null;
      if (p.contract) {
        // a candle whose last 5 minutes are not closed yet is not summed from the ones before: it is not known, and read a moment later
        const whole = wholeOf(c, tf, bars, live.contract), mark = contractMark(p.stamp, bars, whole, TF_S[tf], live.contract);
        if (contract?.mark !== mark) {
          const f = this.contractOn(c, tf, bars, whole, live.contract); contract = side(mark, CONTRACT, { ...q, contract: f.figures }, f.at === null ? undefined : bars.t.lastIndexOf(f.at - TF_S[tf])); contractAt = f.at;
          if (tf === '1h') c.loaders = f.at ? [7, 30].map(d => loaders(f.rows, f.at!, d)).filter((x): x is Loaders => !!x) : [];
        }
      }
      const five = contractAt === null ? undefined : live.contract.rows.find(r => r[0] === contractAt! - STEP);
      c.frames.set(tf, { tf, bars, gap: j.gap, whole: !five || five[OI] !== null && five[ACCOUNTS] !== null, forming: j.forming, price, contract, contractAt });
    }
  }
  private contractOn(c: Coin, tf: string, bars: Bars, whole: number[], live: Contract5m): { rows: Rows; figures: Figures; at: number | null } {
    const s = TF_S[tf], rows = rowsOf(c, tf, live), f = rows.on(whole, false) as any, pad = bars.t.length - whole.length;
    const figures = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, [...v as any[], ...new Array(pad).fill(null)]])) as any; figures.step = s; figures.lsBefore = c.rows.get(tf)!.before;
    let known = whole.length - 1; while (known >= 0 && f.c[known] === null) known--;
    return { rows, figures, at: known < 0 ? null : whole[known] + s };
  }

  /** the values of `items` on every candle held, computed for the question */
  private values(c: Coin, f: Frame, items: readonly Item[]) {
    const tf = f.tf, contract = items.some(x => x.source === 'contract') && c.rows.get(tf) ? this.contractOn(c, tf, f.bars, wholeOf(c, tf, f.bars, c.live!), c.live!).figures : null;
    return compute({ tf, bars: f.bars, contract, frames: Object.fromEntries([...c.frames].map(([k, v]) => [k, v.bars])), yearBars: c.published!.yearBars[tf] ?? yearBarsOf(TF_S[tf]) }, items);
  }
  /** every candle held (or the `newest` alone) with the values of `keys` at its close, as columns, for a test of an idea on the past. Where older candles than those held exist, the first SETTLE are left out: a formula that
      began there does not have the value yet that the chart shows (README "How much history"). An output that is known a day after its candle is not in it: on its candle it would be the future */
  history(ticker: string, tf: string, keys: readonly string[], newest = Infinity) {
    const c = this.coins.get(ticker), f = c?.frames.get(tf), items = keys.map(itemOf).filter((x): x is Item => !!x); if (!c || !f || !c.published) return null;
    const got = this.values(c, f, items), b = f.bars, a = Math.max(settled(f), b.t.length - newest), round = (y: unknown) => typeof y === 'number' && Number.isFinite(y) ? sig(y) : null;
    return { ticker, tf, seconds: TF_S[tf], t: b.t.slice(a), open: b.o.slice(a), high: b.h.slice(a), low: b.l.slice(a), close: b.c.slice(a), volume: b.v.slice(a).map(v => sig(v)), failed: got.failed.map(x => x.key),
      columns: Object.fromEntries(items.flatMap(x => x.outs.filter(o => !o.late && got.values.get(x.key)?.[o.k]).map(o => [`${x.key}.${o.k}`, got.values.get(x.key)![o.k].slice(a).map(round)]))) };
  }
  /** every alarm at the closes of each of its coins since `after` (the newest alone without it, and always), oldest first. A coin whose candles have a hole is left out until it is filled. `waits`: a close has passed that cannot be
      judged yet, for the contract is not there or not whole. Per close: at; met, was: whether it is true, and was a candle before; each: every condition; now: the number each compares */
  check(alarms: readonly (Alarm & { after?: number | null })[], now = Date.now() / 1000) {
    return alarms.map(a => ({ id: a.id, coins: (a.tickers ?? [...this.coins.keys()]).flatMap(ticker => {
      const f = this.coins.get(ticker)?.frames.get(a.timeframe); if (!f?.bars.t.length || f.gap) return [];
      const s = TF_S[a.timeframe], b = f.bars, n = b.t.length - 1, own = needsContract(a), end = own ? f.contractAt === null ? -1 : b.t.lastIndexOf(f.contractAt - s) : n; if (end < 0) return [];
      const settled = !own || f.whole || now >= b.t[end] + s + WAIT_S, top = settled ? end : end - 1, close = (i: number): Point | null => i < 0 ? null : { x: b.c[i], avg: null, sd: null, lo: null, hi: null }; if (top < 0) return [];
      const last = a.conditions.map(c => { if (c.indicator === CLOSE) return close; const src = itemOf(c.indicator)!.source === 'contract' ? { r: f.contract?.readings, end } : { r: f.price.readings, end: n }, p = src.r?.get(c.indicator)?.find(x => x.k === c.output)?.last; return (i: number) => p?.[CLOSES - (src.end - i)] ?? null });
      const at = (j: number) => { const each = a.conditions.map((c, k) => truth(c, last[k](j), last[k](j - 1))); return { at: b.t[j] + s, met: met(a, each), was: met(a, a.conditions.map((c, k) => truth(c, last[k](j - 1), last[k](j - 2)))), each, now: a.conditions.map((c, k) => shown(c, last[k](j))) } };
      const from = Math.max(0, n - CLOSES + 1); return [{ ticker, waits: top < n, closes: Array.from({ length: Math.max(0, top - from + 1) }, (_, k) => from + k).filter(j => j === top || a.after != null && b.t[j] + s > a.after).map(at) }].filter(x => x.closes.length);
    }) }));
  }
  private rehearsing: Promise<unknown> = Promise.resolve();
  /** how often an alarm would have rung in the candles held: over the days every coin of it can be judged for. One at a time, a coin at a time: the sheets go on being answered */
  rehearse(a: Alarm, quiet: number): Promise<Rehearsal> { const run = this.rehearsing.then(() => this.past(a, quiet)); this.rehearsing = run.catch(() => {}); return run }
  private async past(a: Alarm, quiet: number): Promise<Rehearsal> {
    const items = itemsOf(a), got: { ticker: string; at: number[]; days: number }[] = [], without: string[] = [], now: string[] = []; let end = 0;
    for (const ticker of a.tickers ?? [...this.coins.keys()]) {
      const c = this.coins.get(ticker), f = c?.frames.get(a.timeframe); if (!c || !f || !c.published) { without.push(ticker); continue }
      const b = f.bars, r = rings(a, b, this.values(c, f, items).values, windowOf(a.timeframe), b.t.length >= keepOf(a.timeframe) ? SETTLE : 0, quiet), last = b.t.at(-1)! + TF_S[a.timeframe], days = r.since === null ? 0 : (last - r.since) / DAY;
      if (days < LEAST_DAYS) without.push(ticker); else { got.push({ ticker, at: r.at, days }); if (r.now) now.push(ticker) } end = Math.max(end, last);
      await new Promise(ok => setImmediate(ok));
    }
    const days = got.length ? Math.floor(Math.min(...got.map(x => x.days))) : 0, from = end - days * DAY, inside = got.map(x => ({ ticker: x.ticker, rings: x.at.filter(t => t > from).length })), calls = new Set(got.flatMap(x => x.at.filter(t => t > from))).size;
    return { days, calls, per_day: days ? sig(calls / days, 3) : null, coins: inside.sort((x, y) => y.rings - x.rings), without, now };
  }
  /** the state of one frame's sources: when its candle closed and how old that is */
  clock(f: Frame, now: number) { const s = TF_S[f.tf], closed = f.bars.t.at(-1)! + s, age = Math.round(now / 1000 - closed); return { closed_at: closed, age_s: age, fresh: !f.gap && age < s + LATE_S, contract_at: f.contractAt, contract_fresh: f.contractAt !== null && now / 1000 - f.contractAt < s + LATE_S } }
  sheet(ticker: string, tfs: readonly string[] = TIMEFRAMES, now = Date.now()) {
    const c = this.coins.get(ticker); if (!c?.published || !c.frames.size) return null;
    const five = c.frames.get('5m') ?? [...c.frames.values()][0], i: Instrument = c.published.instrument;
    return { ticker, symbol: i.symbol, name: i.name, pair: i.pair, venue: i.venue, contract: c.published.contract?.name ?? null, price: five.forming ?? five.bars.c.at(-1)!, loaders: c.loaders,
      frames: tfs.map(tf => c.frames.get(tf)).filter((f): f is Frame => !!f).map(f => { const b = f.bars, n = b.t.length - 1, all: Readings = new Map([...f.price.readings, ...(f.contract?.readings ?? [])]);
        return { tf: f.tf, ...this.clock(f, now), candle: { open: b.o[n], high: b.h[n], low: b.l[n], close: b.c[n], volume: sig(b.v[n]), change: change(b, TF_S[f.tf]) }, window: Math.min(windowOf(f.tf), n + 1), readings: all, odd: odd(all), beyond: beyond(all), just: just(all), failed: [...f.price.failed, ...(f.contract?.failed ?? [])] } }) };
  }
  /** all coins at a glance */
  map(now = Date.now()) {
    return [...this.coins.values()].map(c => { const s = this.sheet(c.ticker, TIMEFRAMES, now), d = c.frames.get('5m')?.bars; return s && d ? { ...s, change: { '1h': change(d, HOUR), '4h': change(d, 4 * HOUR), '24h': change(d, DAY) }, trend: trend(d) } : { ticker: c.ticker, error: c.error } });
  }
  health(now = Date.now()) {
    return { ok: true, left_out: this.leftOut, last_tick_at: this.lastTickAt ? new Date(this.lastTickAt).toISOString() : null, list: this.gates.list.health(), files: this.gates.files.health(), live: this.gates.live.health(),
      coins: [...this.coins.values()].map(c => ({ ticker: c.ticker, error: c.error, frames: [...c.frames.values()].map(f => ({ tf: f.tf, candles: f.bars.t.length, /** those a history gives */ past: f.bars.t.length - settled(f), ...this.clock(f, now), gap: f.gap, ms: Math.round(f.price.ms + (f.contract?.ms ?? 0)), failed: [...f.price.failed, ...(f.contract?.failed ?? [])].map(x => x.key) })) })), rss_mb: Math.round(process.memoryUsage().rss / 1048576) };
  }
}
/** the first candles of a longer past, where a formula has not its value yet */
const settled = (f: Frame): number => f.bars.t.length >= keepOf(f.tf) ? SETTLE : 0;
function side(mark: string, items: readonly Item[], q: Input, end = q.bars.t.length - 1): Side {
  const readings: Readings = new Map(), c = compute(q, items, (x, v) => { const got = readOne(x, v, q.bars, q.tf, end); if (got.length) readings.set(x.key, got) });
  return { mark, readings, failed: c.failed, ms: Object.values(c.ms).reduce((a, b) => a + b, 0) };
}
/** what a reading of the candles depends on: the publication and every live candle */
function markOf(stamp: string, b: Bars, live: number): string { const n = b.t.length; let s = `${stamp}|${n}|${b.t[n - 1]}`; for (let i = n - live; i < n; i++) s += `|${b.o[i]},${b.h[i]},${b.l[i]},${b.c[i]},${b.v[i]}`; return s }
/** the candles whose last 5 minutes of the contract are there */
const wholeOf = (c: Coin, tf: string, bars: Bars, live: Contract5m) => { const end = Math.max(live.through, c.rows.get(tf)!.end); return bars.t.filter(t => t + TF_S[tf] <= end) };
/** what a contract's readings depend on: the publication, the whole candles, every live row in them, the settled rates, and whether a later row has come (a spot that did not trade is
    told from one not heard yet by it). The rows are laid out only when this has changed */
const contractMark = (stamp: string, b: Bars, whole: number[], s: number, live: Contract5m) => { const n = whole.length, end = n ? whole[n - 1] + s : 0; return `${stamp}|${b.t.length}|${b.t.at(-1)}|${n}|${hashOfRows(live.rows, 0, end)}|${hashOfRows([live.paid.t, live.paid.rate], -Infinity, Infinity)}|${(live.rows.at(-1)?.[0] ?? 0) >= end}` };
/** a short print of the rows that open in [from, to) */
function hashOfRows(rows: readonly (number | null)[][], from: number, to: number): string { let h = 2166136261; for (const r of rows) if (r[0]! >= from && r[0]! < to) for (const ch of r.join()) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0).toString(36) }
/** the contract's rows are kept as columns of numbers (NaN: none) and laid out as rows only while they are read: as rows they took two thirds of all that is kept */
interface Packed { doc: any; cols: [string, Float64Array][] }
const pack = (d: any): Packed => { const names = (d.columns as string[]).filter(k => k === 't' || d[k].some((v: unknown) => typeof v === 'number')); return { doc: { ...Object.fromEntries(Object.entries(d).filter(([k]) => !d.columns.includes(k))) }, cols: names.map(k => [k, Float64Array.from(d[k], (v: any) => typeof v === 'number' ? v : NaN)]) } };
const unpack = (p: Packed): any => ({ ...p.doc, ...Object.fromEntries(p.cols.map(([k, v]) => [k, Array.from(v, x => Number.isNaN(x) ? null : x)])) });
function rowsOf(c: Coin, tf: string, live: Contract5m): Rows { const r = new Rows(TF_S[tf]); for (const f of c.rows.get(tf)!.files) r.addFile(unpack(f)); r.addLive(live.rows, live.paid); return r }
/** the rows of a published document that open in [from, to) */
function span(doc: any, from: number, to: number): any { const t = doc.t as number[], at = (x: number) => { const i = t.findIndex(y => y >= x); return i < 0 ? t.length : i }, a = at(from), z = at(to); return { ...doc, ...Object.fromEntries(doc.columns.map((k: string) => [k, doc[k].slice(a, z)])) } }
