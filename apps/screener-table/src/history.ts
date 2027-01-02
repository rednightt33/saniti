/* Price figures of another time than the table's: as they were on a past day, and on weekly and monthly candles (UD989 C, the user 2026-12-28: "Kita kerjakan A sampai C"). None of them is kept. A stock's bars since 2018 are on the disk (prices.ts)
   and one figure over the whole market takes a third of a second, by the table's own code (calc.ts): on the newest day they are the table's own, to the last digit (tests/history.test.ts).

   A Screener asks its table for a series; one that is made when it is asked for is not there the first time, so the question stops (`Later`), the series is made, a few stocks at a time so that others are answered in between, and the
   question is asked again (`ready`). The Screener of a past day (`onDay`) is the same Screener over a table that has nothing but such series: every way to ask works on it unchanged. Its bars end on that day, so nothing of a later one is read.

   Of a past day there are prices, what is worked out from them, and net buying since the broker sums begin (flows.ts). Which stocks are listed, their sector, their indices and the types of brokers are those of today. */
import { createHash } from 'node:crypto';
import { BY_ID, resolveParams } from '../../edge-bff/backtest/src/core/registry.ts';
import { universeAttributes, tickerCalc, type TickerBars } from '../../edge-bff/screener/src/core/metrics.ts';
import { readPast } from './build.ts';
import { allSeries } from './series-at.ts';
import { bindAll } from '../../edge-bff/shared/own-bar.ts';
import { KEEP, bindAll as bindFlows, compute, everyBar, onFrame, reader, widthOf, type Bound, type SeriesDef } from './calc.ts';
import { USUAL_PAST, exactly } from './exact.ts';
import { flowDefaults } from '../../edge-bff/terminal/src/calc/flow.ts';
import { periodOf } from './flows.ts';
import { PAST_WHEN, WITHIN, type Ind, type PastKind } from './keys.ts';
import { A_SERIES, charge } from './charge.ts';
import { flowRef, matters, needOf, netFigure, type FlowRef, type NetFrom, type NetNeed } from './net.ts';
import { paidFigure, type Lines, type Paid, type PaidFrom } from './paid.ts';
import { MOST_TOP } from './payers.ts';
import { INDEX, type Bars } from './prices.ts';
import { ON, Screener, type Cond } from './screen.ts';
import { drawnAs } from './states.ts';
import { LONG, codesOf, sumsOf } from './sums.ts';
import { Wait, waiting } from './wait.ts';
import type { Table } from './table.ts';

export interface Block { t: Uint16Array; v: Float32Array; n: number; days: number }
/** a series that has to be made before the question can be answered */
export class Later extends Error { readonly key: string; constructor(key: string) { super(`${key} is not made yet`); this.key = key } }
const MOST = 80, SLICE_MS = 12, DAYS = 260;
/** too much is asked for at once: the caller may ask again in a moment */
export class Busy extends Error { readonly retryS = 10; constructor() { super('Several tests of the past are being worked out here. Ask again in 10 seconds.') } }
const queue: { go: () => Promise<void>; long: boolean }[] = []; let busy = false; /** tests that may wait for their turn; more are told to ask again (ERRORS M1631: 30 of them, their callers gone, held a weekly figure up for 18 seconds) */ const MOST_WAITING = 6;
const next1 = async (): Promise<void> => { if (busy) return; busy = true; for (let x; (x = queue.shift());) await x.go(); busy = false };
/** one at a time, whoever asks: a series is work for one core. A `long` one, a test of the past, waits behind the series asked for after it: those take a moment and a page stands waiting for them */
export const alone = <T,>(work: () => Promise<T>, long = false): Promise<T> => { if (long && queue.filter(x => x.long).length >= MOST_WAITING) return Promise.reject(new Busy()); return new Promise<T>((ok, no) => { const x = { long, go: () => work().then(ok, no) }, at = long ? -1 : queue.findIndex(y => y.long); if (at < 0) queue.push(x); else queue.splice(at, 0, x); void next1() }) };
/** gives others their turn when a slice of work is over */
export const pause = () => { let t = performance.now(); return async (): Promise<void> => { if (performance.now() - t > SLICE_MS) { await new Promise(next => setImmediate(next)); t = performance.now() } } };

let known: Map<string, SeriesDef> | null = null; const tech = (): Map<string, SeriesDef> => known ??= new Map(allSeries().series.filter(s => s.group === 'tech').map(s => [s.key, s]));
/** the figures of brokers' trades by their names: those made of net buying and the value traded are worked out from the broker sums with any setting, and of any day (net.ts) */
let pasts: Map<string, readonly [PastKind, number]> | null = null, flown: Map<string, SeriesDef> | null = null; const flowing = (): Map<string, SeriesDef> => flown ??= new Map(allSeries().series.filter(s => flowRef(s)).map(s => [s.key, s]));
/** of each figure of brokers' trades one series, for what there is of a past day */
const firsts = (): string[] => { const seen = new Set<string>(); return [...flowing()].flatMap(([k, d]) => { const i = k.split('.')[0]; if (d.broker || seen.has(i)) return []; seen.add(i); return [k] }) };
/** whether a series is one of the day's prices */
export const isPrice = (key: string): boolean => tech().has(key) || mine.get(key)?.group === 'tech';
/* ---- settings no choice of the catalog has (EXEC UD1052 step 2; the user 2026-12-30: "bagaimana kalau menggunakan settingan yang diatur oleh user, dia minta untuk screen saham"): the RSI of 10 candles of the highs, as it stands on a chart. Its
   series is that of its nearest choices with those settings in their place, and it is worked out for every stock when it is asked for. The program decides, never the model: where one of the table's own series is the same, the table is read ---- */
const mine = new Map<string, SeriesDef>(), MOST_MINE = 400; 
const seriesOf = (k: string): SeriesDef | undefined => tech().get(k) ?? mine.get(k) ?? flowing().get(k), partsOf = (key: string): { k: string; tf?: string; past?: PastKind } => { const [, k, tf, past] = /^(.*?)(?:\^([^!]+))?(?:!(\w+))?$/.exec(key)!; return { k, ...(tf ? { tf } : {}), ...(past ? { past: past as PastKind } : {}) } };
/** a series of a stock's prices by its name: one of the table's list or one of these, also held against its own past */
const defAt = (k: string, past?: PastKind): SeriesDef | undefined => { const d = seriesOf(k); return !d || !past ? d : (past as string) === ON ? d.kind === 'line' || d.kind === 'sig' ? { ...d, key: `${k}!${ON}` } : undefined : past === 'sd' && d.kind === 'num' ? { ...d, key: `${k}!sd`, kind: 'past', past: ['sd', USUAL_PAST.sd[1]] } : undefined };
/** what a series reads, whatever it is called: its indicators with every setting they have */
function readsOf(d: SeriesDef): string { const walk = (x0: any): any => { if (Array.isArray(x0)) return x0.map(walk); if (!x0 || typeof x0 !== 'object') return x0; const r = x0.kind === 'indicator' && (BY_ID as any)[x0.indicator], x = r ? { ...x0, params: resolveParams(r, x0.params ?? {}) } : x0.kind === 'flow' ? { ...x0, params: { ...flowDefaults(x0.metric), ...x0.params } } : x0; return Object.fromEntries(Object.keys(x).sort().map(k => [k, walk(x[k])])) }, { key: _, ...x } = d; return JSON.stringify(walk(x)) }
let reads: Map<string, string> | null = null; const sameAs = (r: string): string | undefined => (reads ??= new Map([...tech().values(), ...flowing().values()].reverse().map(d => [readsOf(d), d.key]))).get(r);
/** The name of a condition's series with settings of its own; null where it is no figure of prices or of brokers' trades, or none its formula takes. `key`: that of its nearest choices, `of` that of others */
export function ownSeries(i: Ind, c: Pick<Cond, 'p' | 'x' | 'as' | 'br'>, key: string, of: (p: Record<string, number>) => string): string | null {
  const known = (k: string) => tech().get(k) ?? flowing().get(k), base = known(key); if (!base) return null; const x = c.x ? exactly(i, c.p, c.x, p => known(of(p))) : base; if (!x) return null; let d = c.as ? drawnAs(x, i.id, c.as) : x; const f = flowRef(d);
  // the brokers it is of stand in a condition by themselves
  if (f && base.broker) { if (!c.br) return null; d = { ...d, ref: { ...f, params: { ...f.params, brokers: codesOf(c.br) } } } as unknown as SeriesDef } const r = readsOf(d), had = sameAs(r); if (had) return had;
  const k = `${key}*${createHash('sha256').update(r).digest('hex').slice(0, 10)}`; if (!mine.has(k)) { if (mine.size >= MOST_MINE) mine.delete(mine.keys().next().value!); mine.set(k, { ...d, key: k }) } return k;
}

let dayOnly: Record<string, string> | null = null;
/** the figures of a stock's prices, as the formulas are given them */
export const priceInput = (bars: TickerBars) => ({ bars, rows: () => undefined, flow: { first: null, last: null, classification: {} } }) as any;
/** a stock's bars as candles of a week or a month */
export function longer(b: TickerBars, every: 'week' | 'month'): TickerBars {
  const { O, H, L, C, V } = b.bars as any, T: string[] = [], out: Record<string, (number | null)[]> = { O: [], H: [], L: [], C: [], V: [] }; let was = '';
  b.dates.forEach((d, i) => { const k = periodOf(d, every), j = T.length - 1; if (k !== was) { was = k; T.push(d); out.O.push(O[i]); out.H.push(H[i]); out.L.push(L[i]); out.C.push(C[i]); out.V.push(V[i]); return } T[j] = d; out.H[j] = Math.max(out.H[j]!, H[i]); out.L[j] = Math.min(out.L[j]!, L[i]); out.C[j] = C[i]; if (V[i] !== null) out.V[j] = (out.V[j] ?? 0) + V[i] });
  return { ticker: b.ticker, dates: T, bars: { T, ...out } } as unknown as TickerBars;
}
/** series bound to the bars up to a market day, of a day or of a longer candle */
export function boundTo(keys: readonly string[], bars: Bars, to: number, tf?: string): Bound[] {
  const defs = keys.flatMap(k => { const y = partsOf(k); return defAt(y.k, y.past) ?? [] }), idx = bars.bars(INDEX, to), long = tf ? LONG[tf] : null; return bindAll(long ? onFrame(defs, allSeries().day, tf!, { through: '', per_year: long.per_year, window: Infinity }) : defs, { capBudgetMs: 1e9, index: long ? longer(idx, long.every) : idx, withinMax: 130 } as any).bound;
}

/** the series of a line of what brokers paid, by its name in the table, bound as the nightly round binds it */
function payLine(key: string, W: { first: string; last: string; sessions: number }, index: TickerBars): Bound | null { const d = allSeries().series.find(s => s.key === key); return d ? bindFlows([d], { capBudgetMs: 1e9, index, withinMax: 130, flow: { sessions: W.sessions, first: W.first, last: W.last, complete: true, classification: true } } as never).bound[0] ?? null : null }
/** what `ON` holds of a line: crossed above, crossed below, stood above, stood below; of a signal the first alone */
const SIDES = 4;
/** On which of its newest days a line crossed or stood on a side, or a signal was on: a bit for each day, the newest first. Twenty of them are a whole number that a Float32 holds exactly */
function eachDay(b: Bound, r: ReturnType<typeof reader>, at: number): Float32Array {
  const e = everyBar(b, r.t, r.full), out = new Float32Array(SIDES).fill(NaN), bits = (is: (i: number) => unknown) => { let m = 0; for (let d = 0; d < WITHIN && at - d >= 0; d++) if (is(at - d)) m |= 1 << d; return m };
  if (e.side) [e.up!, e.down!, (i: number) => e.side!(i) & 1, (i: number) => e.side!(i) & 2].forEach((is, k) => { out[k] = bits(is) }); else if (e.on?.length) out[0] = bits(i => e.on!.some(s => s[i])); return out;
}
/** The series that are made when they are asked for, of one Screener */
export class Made {
  private has = new Map<string, Block | null>(); private bars: Bars; private to: number; private names: readonly string[]; /** the day's own figures too, not the longer candles' alone */ private all: boolean; private own: ReadonlyMap<string, Float32Array>;
  /** the broker sums as they stand, with whose class is whose; null while there are none. The Screener these are of puts it here */ net: (() => NetFrom | null) | null = null;
  constructor(bars: Bars, to: number, names: readonly string[], own?: ReadonlyMap<string, Float32Array>) { this.bars = bars; this.to = to; this.names = names; this.all = !!own; this.own = own ?? new Map() }
  /** each broker's trades of every day, for what was paid (paid.ts); null while there are none */ paid: (() => Omit<PaidFrom, 'bars' | 'to' | 'names'> | null) | null = null; private pays = new Map<string, { paid: Paid; line: string }>(); private lines = new Map<string, Lines>();
  /** the name of a figure of what was paid, by all there is to it; `line`: a series of the same kind with settings the catalog has, by which a line's crossings are told */
  pay(of: string, paid: Paid, line: string): string { const k = `${of}$${createHash('sha256').update(JSON.stringify(paid)).digest('hex').slice(0, 12)}`; if (!this.pays.has(k)) { if (this.pays.size >= MOST_MINE) this.pays.delete(this.pays.keys().next().value!); this.pays.set(k, { paid, line }) } return k }
  /** a figure the broker sums give (net.ts): what it reads, and against which past of its own. Null where it is another, or the days there are too few for it */
  private summed(key: string): { ref: FlowRef; need: NetNeed; from: NetFrom; past?: readonly [PastKind, number] } | null {
    const { k, tf, past } = partsOf(key), ref = tf ? null : flowRef(seriesOf(k)), from = ref && this.net?.(); if (!ref || !from) return null; const need = needOf(ref, from.classes), its = past && (pasts ??= new Map(readPast().map(s => [s.key, s.past!]))).get(`${k.split('*')[0]}!${past}`); if (!need || need.days !== Infinity && need.days > from.flows.sessions || past && !its) return null; return { ref, need, from, ...(its ? { past: its } : {}) };
  }
  /** whether the broker sums give a figure on every day, whatever the table keeps of it */
  sums(key: string): boolean { return !!this.summed(key) }
  /** the indicators the broker sums give a figure of */
  summing(): string[] { return firsts().filter(k => this.sums(k)).map(k => k.split('.')[0]) }
  /** of settings of a chart those a series differs by */
  matters(key: string, as: Record<string, unknown>): Record<string, unknown> | null { const r = flowRef(seriesOf(key)), from = this.net?.(); return r && from ? matters(r, as, from.classes) : null }
  /** the name a series that was made is kept under: one of the broker sums belongs to the days they had */
  private at(key: string): string { if (this.pays.has(key)) return `${key} ${this.paid?.()?.deals.id}`; return flowRef(seriesOf(partsOf(key).k)) ? `${key} ${this.net?.()?.flows.id}` : key }
  /** over how many days a series is made here; 0: it is not */
  width(key: string): number { const y = this.pays.get(key); if (y) return this.paid?.() ? y.paid.as === 'line' ? 6 : y.paid.as === 'names' ? MOST_TOP : y.paid.days : 0; const { k, tf, past } = partsOf(key); if (flowRef(seriesOf(k))) return (this.all || k.includes('*')) && this.sums(key) ? past ? PAST_WHEN : KEEP : 0; if (tf ? !(tf in LONG) || k in (dayOnly ??= allSeries().day) : !this.all && !past && !mine.has(k)) return 0; const d = defAt(k, past); return d ? (past as string) === ON ? SIDES : widthOf(d) : !tf && this.own.has(k) ? 1 : 0 }
  /** the name of a condition's series with settings of its own */
  named(...x: Parameters<typeof ownSeries>): string | null { const k = ownSeries(...x); return k?.includes('*') && !this.width(k) ? null : k }
  keys(): string[] { return this.all ? [...tech().keys(), ...this.own.keys(), ...firsts().filter(k => this.sums(k))] : [] }
  read(key: string, days: number): Block | null {
    const o = this.own.get(key); if (o) return { t: Uint16Array.from(o.keys()), v: o, n: o.length, days: 1 }; const b = this.has.get(this.at(key)); if (b === undefined) throw new Later(key); return b && { ...b, days: Math.min(days, b.days), v: b.v.subarray(0, Math.min(days, b.days) * b.n) };
  }
  /** the newest value of one stock alone: a card of one stock waits for no other's (seven series on weekly candles: 7 seconds for all of them, some milliseconds for one) */
  lone(key: string, name: string): number {
    if (this.pays.has(key) || flowRef(seriesOf(partsOf(key).k))) { const b = this.read(key, 1), at = b ? b.t.indexOf(this.names.indexOf(name)) : -1; return at < 0 ? NaN : b!.v[at] }
    const had = this.has.get(key), j = this.names.indexOf(name); if (had) { const at = had.t.indexOf(j); return at < 0 ? NaN : had.v[at] } const { k, tf, past } = partsOf(key), b = boundTo([past ? `${k}!${past}` : k], this.bars, this.to, tf)[0], day = this.bars.bars(name, this.to, true), x = tf ? longer(day, LONG[tf].every) : day; if (!b || !x.dates.length) return NaN;
    const r = reader(priceInput(x), () => undefined), out = new Float32Array(b.width); compute(b, r.t, r.full, x.dates.length - 1, out, 0); return out[0];
  }
  make(key: string): Promise<void> { return alone(async () => {
    const kept = this.at(key); if (this.has.has(kept)) return; const keep = (x: Block | null) => { if (this.has.size >= MOST) this.has.delete(this.has.keys().next().value!); this.has.set(kept, x) }, z = this.pays.get(key), from = z && this.paid?.(); if (z) return keep(from ? await paidFigure(z.paid, { ...from, bars: this.bars, to: this.to, names: this.names, lines: this.lines }, z.paid.as === 'line' ? payLine(z.line, from.deals, this.bars.bars(INDEX, this.to)) : null, pause()) : null); const y = this.summed(key); if (y) return keep(await netFigure(y.ref, y.need, y.from, KEEP, y.past, pause()));
    const { k, tf, past } = partsOf(key), b = boundTo([past ? `${k}!${past}` : k], this.bars, this.to, tf)[0], n = this.names.length, rest = pause(), all: [number, Float32Array][] = [];
    if (b) for (let j = 0; j < n; j++) { const day = this.bars.bars(this.names[j], this.to, true), x = tf ? longer(day, LONG[tf].every) : day; if (x.dates.length) { const r = reader(priceInput(x), () => undefined), out = (past as string) === ON ? eachDay(b, r, x.dates.length - 1) : new Float32Array(b.width); if ((past as string) !== ON) compute(b, r.t, r.full, x.dates.length - 1, out, 0); if (out.some(y => !Number.isNaN(y))) all.push([j, out]) } await rest() }
    const m = all.length, width = (past as string) === ON ? SIDES : b?.width ?? 0, v = new Float32Array(m * width); all.forEach(([, x], q) => x.forEach((y, d) => { v[d * m + q] = y })); keep(m ? { t: Uint16Array.from(all, x => x[0]), v, n: m, days: width } : null) }) }
}
/** answers a question, making what it lacks: it is asked again for each series that was not there */
export async function ready<T>(S: Screener, work: () => T | Promise<T>): Promise<T> {
  /* pieces of the disk that are fetched and asked for again: a question needs a few rounds, and one that came to this many is worked out as it is, without waiting */ let rounds = 0;
  for (let n = 0; ; n++) try { return await (rounds < 100 ? waiting(work) : work()) } catch (e) { if (e instanceof Wait) { rounds++; n--; await e.load(); continue } if (!(e instanceof Later) || !S.made || n > 60) throw e; charge(A_SERIES); await S.ownAhead(); await S.made.make(e.key) }
}

/** the indicators whose figures are sums of net buying: what else than prices is known of a past day */
const summedUp = (cat: { indicators: Ind[] }): string[] => cat.indicators.filter(i => { const start = Object.fromEntries(i.p.map(q => [q.k, q.d])), who = i.p.find(q => q.k === 'who' || q.k === 'group'); return i.f.some(f => (who?.o ?? [null]).some((_, k) => sumsOf(i.id, f.k, Object.assign({}, ...i.p.map(q => q.o[q === who ? k : start[q.k]].s))))) }).map(i => i.id);
/** The Screener as it stood on a market day (`to`, its place among the days of the bars) */
export async function onDay(now: Screener, bars: Bars, to: number, cat: any): Promise<Screener> {
  const M = now.table.file.meta, day = bars.days[to], days = bars.days.slice(Math.max(0, to + 1 - DAYS), to + 1).reverse(), place = new Map(days.map((d, k) => [d, k])), rest = pause(), flows = now.flows?.until(day) ?? null, own = KEEP + 25;
  // a stock that had not traded by then was no stock of that day: it is in no count and no share of one
  const rows: any[] = [], later: string[] = []; for (const r of M.rows as any[]) { const b = bars.bars(r.ticker, to), at = b.dates.length - 1; if (at < 0) { later.push(r.ticker); await rest(); continue } const u = universeAttributes(tickerCalc(b), day), pos = b.dates.slice(-own).reverse().map(d => place.get(d) ?? -1);
    rows.push({ ticker: r.ticker, name: r.name, sector: r.sector, industry: r.industry, indices: r.indices, groups: r.groups, remarks: r.remarks.filter((x: any) => x.code === 'PRICE_BREAK' && x.ex_date <= day), last: u?.last ?? null, chg_1d_pct: u?.chg_1d_pct ?? null, adv20_idr: u?.adv20_idr ?? null, /* the shares of today at the price of that day */ cap: u?.last && r.cap && r.last ? r.cap / r.last * u.last : null, first_bar: u?.first_bar ?? null, last_bar: u?.last_bar ?? null, bars: u?.bars ?? 0, stale: !!u?.stale, line: '', d30: null, cal: pos.length === own && pos.every((p, k) => p === k) ? {} : { pos }, now: r.last }); await rest() }
  const figures = new Map(['last', 'chg_1d_pct', 'adv20_idr', 'bars', 'cap'].map(k => [`${k}.n1`, Float32Array.from(rows, r => r[k] ?? NaN)])), made = new Made(bars, to, rows.map(r => r.ticker), figures), flow = summedUp(cat), last = flows ? days.findIndex(d => d <= flows.last) : 0;
  const meta = { ...M, price: day, broker: flows?.last ?? null, broker_first: flows?.first ?? null, broker_days: 0, past_days: 0, trade: null, evaluation_date: day, days, last: { flow: Math.max(0, last), trade: 0 }, rows, frames: {}, basis: {}, radar: null, waiting: {}, empty: [], later, flows_from: now.flows?.first ?? null };
  const table = { file: { id: `${now.table.file.id} on ${day}`, made_at: '', tickers: rows.map(r => r.ticker), index: {}, meta }, at: new Map(rows.map((r, k) => [r.ticker, k])), stocks: rows.length, has: () => false, width: () => 0, read: () => null, keys: () => [...made.keys(), ...(flows ? flow.map(i => `${i}.`) : [])], close: () => undefined } as unknown as Table;
  const S = new Screener(table, cat); S.made = made; S.flows = flows; S.bars = bars; S.deals = now.deals?.until(day) ?? null; S.on = day;
  // which figures of brokers' trades the sums give is found out once, a little at a time
  for (const k of firsts()) { made.sums(k); await rest() } return S;
}
