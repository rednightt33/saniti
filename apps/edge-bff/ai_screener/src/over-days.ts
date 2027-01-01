/* The days, or the candles, of a chart on which the conditions of an answer held (EXEC UD1034 13; the user 2026-12-29: "Atau bisa berjalan di belakang, which is pakai browser user … Yang cepat dan efisien"): read over all the chart has, in the
   reader's browser, from the candles and the broker rows it already holds. The reading is the service's own (shared/every-bar.ts, which its table is made with), so a day told here is the day the Screener would have told. A file of its own
   (cards-load.ts): it brings the formulas, and comes with the first answer that needs it. */
import '@edge-lab';
import { everyBar, holdsOn, oneBroker, reader, type Bound, type OnDays, type SeriesDef } from '../../shared/every-bar.ts';
import { bindAll } from '../../shared/own-bar.ts';
import { keepOrder, onTheDay, type Turn } from '../../shared/in-order.ts';
import { holds } from '../../shared/screen-parts.ts';
import { stateOn, type Limits, type State } from '../../shared/states.ts';
import { BOARDS, INVESTORS, type FlowRows } from '../../terminal/src/calc/flow.ts';
import type { BrokerRowsLike } from '../../screener/src/core/flowmetrics.ts';

/** the same of a coin's chart, in one file with the formulas (over-coin.ts) */
export { bigCoin, levelsOf, nowOf, overCoin } from './over-coin.ts';

export interface ReadCond { /** its own candles, where the answer stands on others */ tf?: string; id: string; def: SeriesDef; br: string; how: OnDays; /** on so many of its newest candles alone */ back?: number; /** and on none newer than so many back */ ago?: number; /** another one came before it (shared/in-order.ts) */ turn?: Turn; with?: { def: SeriesDef; br: string; /** how large the two are is held together, whatever their signs (ERRORS M1821) */ size?: 1 }; /** a state of its indicator in place of a number (EXEC UD1052) */ st?: Marked }
/** what a state is read by, as the service writes it (apps/screener-table src/marks.ts) */
export interface Marked { s: State; l: Limits; gap?: SeriesDef; pct?: 1; lo?: SeriesDef; hi?: SeriesDef; up?: SeriesDef; dn?: SeriesDef; meas?: Record<string, unknown>; flow?: 1; plain?: 1 }
type Bar = ReturnType<typeof everyBar>;
/** On which side a state stands on every candle (1, -1, 2 inside, 0 not, null unknown) and its figure there. `bar`: what a series says on each of them, null where the chart has not what it is read from */
export function sidesOf(st: Marked, def: SeriesDef, N: number, bar: (d: SeriesDef) => Bar | null, side?: (v: (number | null)[]) => (number | null)[]): { side: (number | null)[]; v: (number | null)[] } | null {
  const num = (x: ArrayLike<any> | undefined) => Array.from({ length: N }, (_, k) => { const y = x?.[k]; return typeof y === 'number' && Number.isFinite(y) ? y : null }), own = bar(def); if (!own) return null; let v = num(own.num);
  if (st.up || st.dn) { const on = (d: SeriesDef | undefined) => { const b = d && bar(d); return !d ? undefined : b?.on ?? null }, U = on(st.up), D = on(st.dn); if (U === null || D === null) return null; const at = (x: ArrayLike<any>[] | undefined, k: number) => !!x?.some(s => !!s[k]), known = v.findIndex(y => y !== null); return { v, side: v.map((_, k) => known > 0 && k < known ? null : at(U, k) ? st.plain ? 2 : 1 : at(D, k) ? -1 : 0) } }
  if (st.gap) { const g = bar(st.gap)?.num; if (!g) return null; const w = num(g); v = v.map((y, k) => y === null || w[k] === null || st.pct && !w[k] ? null : st.pct ? (y / w[k]! - 1) * 100 : y - w[k]!) }
  const line = (d: SeriesDef | undefined) => { if (!d) return undefined; const b = bar(d); return !b ? null : b }, lo = line(st.lo), hi = line(st.hi); if (lo === null || hi === null) return null;
  const beside = lo?.side || hi?.side ? v.map((_, k) => { const a = lo?.side!(k) ?? 0, b = hi?.side!(k) ?? 0; return !a && !b ? null : b & 1 ? 1 : a & 2 ? -1 : 0 }) : undefined; return { v, side: stateOn({ v, ...(beside ? { side: beside } : side ? { side: side(v) } : lo || hi ? { lo: num(lo?.num), hi: num(hi?.num) } : {}) }, st.s, st.l) };
}
/** what the service gives to read them by (apps/screener-table src/on-chart.ts) */
export interface DaysRead { tf: string; conds: ReadCond[]; logic: 'all' | 'any' | 'some'; need: number; parts: number[][]; classes: Record<string, string>; /** a figure wanted on every candle, whether the conditions held on it or not (the calculator, beside-measure.ts) */ fig?: ReadCond; /** of a test: the days of a split the prices are not adjusted for, and how far back the conditions look */ torn?: string[]; look?: number }
/** the candles of the chart, its own broker rows on them (the Terminal's), and its trades of the day */
export interface Candles { dates: readonly string[]; o: ArrayLike<number>; h: ArrayLike<number>; l: ArrayLike<number>; c: ArrayLike<number>; v: ArrayLike<number | null> }
export interface ChartData extends Candles { /** IHSG's, for a gain beside it */ index?: Candles; rows?: FlowRows; trade?: readonly { d: string; bv: number; sv: number; bl: number; sl: number; bf: number | null; sf: number | null }[]; /** candles of other lengths, by their name, for the conditions that name them; and what the clock says, which tells whether the newest of them has closed */ more?: Record<string, Candles | null>; now?: string }
export interface OverChart { /** the candles on which they held, the oldest first, with each figure on them; `s`: of states, on which side: 1 up or buying, -1 down or selling, 0 neither */ on: { k: number; v: Record<string, number | null>; s?: -1 | 0 | 1 }[]; /** the figure wanted, on every candle; null where it has none */ fig?: (number | null)[]; /** a state's figure goes below nothing: above and below it are its sides */ signed?: boolean; /** the first and the last candle on which it can be told */ from: number; to: number; /** where the conditions are known over other candles than each other: the first and the last of each */ each?: [number, number][] }
/** The candles on which it can be told. Where all must hold every one of them is known there; where one is enough, a candle counts from the first of them on: "RSI di bawah 40 atau net ratio di bawah -10%" was read only where both had data, and the days before and after went without a word (ERRORS M1753) */
export function toldOver(read: { logic: DaysRead['logic']; need: number; parts: DaysRead['parts'] }, met: readonly Uint8Array[], lo: readonly number[], hi: readonly number[], N: number): { need: number; from: number; to: number; each?: [number, number][] } {
  const need = read.logic === 'all' ? read.parts.length : read.logic === 'any' ? 1 : read.need, at = (j: number, k: number) => k >= lo[j] && k <= hi[j], ok = (k: number) => read.parts.filter(p => read.logic === 'any' ? p.every(j => at(j, k)) : p.some(j => at(j, k))).length >= need; met.forEach((m, j) => { m.fill(0, 0, Math.max(0, Math.min(N, lo[j]))); m.fill(0, Math.max(0, hi[j] + 1)) });
  let from = 0, to = N - 1; while (from < N && !ok(from)) from++; while (to >= from && !ok(to)) to--; return { need, from, to, ...(lo.some((x, j) => x > from || hi[j] < to) ? { each: lo.map((x, j) => [x, hi[j]] as [number, number]) } : {}) };
}

/** the Terminal's rows as the formulas' store has them: the same columns, none copied */
const like = (R: FlowRows, dates: readonly string[]): BrokerRowsLike => ({ rows: R.n, dates, brokers: R.brokers, investor_types: [...INVESTORS], boards: BOARDS.map(b => b === 'Cash' ? 'Tunai' : b), D: R.t, B: R.b, I: R.inv, M: R.brd, BV: R.bv, SV: R.sv, BL: R.bl, SL: R.sl, BF: R.bf, SF: R.sf }) as unknown as BrokerRowsLike;
/** whether a series is read beside IHSG */
const beside = (x: unknown): boolean => !!x && typeof x === 'object' && ((x as any).fn === 'vs_index' || Object.values(x).some(beside)), store = (x: Candles) => ({ ticker: '', dates: x.dates as string[], bars: { T: x.dates, O: x.o, H: x.h, L: x.l, C: x.c, V: x.v } }) as any;
/** what one condition says on the candles it is read on: where it held, its figure and its side there, and the first and the last candle on which it can be told */
interface Got { on: Uint8Array; fig: ((k: number) => number) | null; side: (number | null)[] | null; signed?: boolean; lo: number; hi: number }
/** the candles of one length as the formulas read them, with the broker rows of a chart of days */
function frameOf(read: DaysRead, x: ChartData): { one: (c: ReadCond) => Got | null; figure: (c: ReadCond) => (number | null)[] | null } {
  const N = x.dates.length, bars = store(x), R = x.rows?.n ? x.rows : undefined, T = x.trade?.length ? x.trade : undefined, whole = R && like(R, x.dates), firstRow = R ? R.has.indexOf(1) : -1, lastRow = R ? R.has.lastIndexOf(1) : -1;
  const kept = T?.filter(d => x.dates.includes(d.d)), trade = kept?.length ? { dates: kept.map(d => d.d), bv: kept.map(d => d.bv), sv: kept.map(d => d.sv), bl: kept.map(d => d.bl), sl: kept.map(d => d.sl), bf: kept.map(d => d.bf ?? NaN), sf: kept.map(d => d.sf ?? NaN) } : undefined;
  const flow = R && { first: x.dates[firstRow], last: x.dates[lastRow], classification: read.classes, ...(trade ? { trade: () => trade, tradeWindow: { first: trade.dates[0], last: trade.dates.at(-1)! } } : {}) };
  const ctx = { capBudgetMs: 1e9, withinMax: 130, brokerClasses: read.classes, ...(x.index ? { index: store(x.index) } : {}), ...(flow ? { flow: { sessions: lastRow - firstRow + 1, first: flow.first, last: flow.last, complete: true, classification: true, tradeFlow: !!trade, ...(trade ? { trade: { sessions: trade.dates.length, first: trade.dates[0], last: trade.dates.at(-1) } } : {}) } } : {}) } as any;
  // one reader for all brokers together, and one for each broker by name
  const readers = new Map<string, ReturnType<typeof reader>>(), readerOf = (br: string) => { let r = readers.get(br); if (!r) { const rows = whole && (br ? oneBroker(whole, br) : whole); readers.set(br, r = reader({ bars, rows: () => rows, flow: (flow ?? { first: null, last: null, classification: {} }) as any }, () => rows, false)) } return r };
  const bound = (d: SeriesDef): Bound | null => (d.group === 'tech' || d.group.startsWith('tech-') || (d.group === 'trade' ? !!trade && !!R : !!R)) ? bindAll([d], ctx).bound[0] ?? null : null, num = (def: SeriesDef, br: string) => { const b = bound(def), r = readerOf(br), e = b && everyBar(b, r.t, r.full).num; return e ? (i: number) => { const y = e[i]; return typeof y === 'number' ? Math.fround(y) : NaN } : null };
  const one = (c: ReadCond): Got | null => {
    if (c.st) { const r = readerOf(c.br), x = sidesOf(c.st, c.def, N, d => { const b = bound(d); return b && everyBar(b, r.t, r.full) }); if (!x) return null; const m = met1(c, x, N), a = x.side.findIndex(y => y !== null); if (a < 0) return null; let z = N - 1; if (c.def.group === 'flow' || c.def.group === 'trade') { while (z >= 0 && x.side[z] === null) z--; z = Math.min(z, c.def.group === 'flow' ? lastRow : z) } if (c.back) m.on.fill(0, 0, Math.max(0, z + 1 - c.back)); return { on: m.on, side: m.side, signed: m.signed, fig: k => x.v[k] ?? NaN, lo: c.back && read.logic === 'all' ? Math.max(a, z + 1 - c.back) : a, hi: z } }
    const b = bound(c.def); if (!b) return null; const r = readerOf(c.br), all = everyBar(b, r.t, r.full), own = c.how.kind === 'number' ? num(c.def, c.br) : null, other = c.with ? num(c.with.def, c.with.br) : null; if (c.how.kind === 'number' && !own || c.with && !other) return null;
    const size = (f: ((i: number) => number) | null) => f && c.with?.size ? (i: number) => Math.abs(f(i)) : f, on = holdsOn(c.how, N, size(own) ?? (() => NaN), size(other), () => all);
    // the first candle on which it can be told at all: a figure's own first, the first on which a line has two sides; a signal's is the first there is
    let until = N - 1; let k = 0; if (own) while (k < N && (Number.isNaN(own(k)) || other && Number.isNaN(other(k)))) k++; else if (all.side) while (k < N && !all.side(k)) k++; for (const g of [c.def.group, c.with?.def.group]) if (g === 'flow') { k = Math.max(k, firstRow); until = Math.min(until, lastRow) } else if (g === 'trade') { k = Math.max(k, x.dates.indexOf(trade!.dates[0])); until = Math.min(until, x.dates.indexOf(trade!.dates.at(-1)!)) }
    if (c.ago) on.fill(0, Math.max(0, until + 1 - c.ago)); if (c.back) { on.fill(0, 0, Math.max(0, until + 1 - c.back)); if (read.logic === 'all') k = Math.max(k, until + 1 - c.back) } return { on, side: null, fig: own && !c.with ? own : null, lo: k, hi: until };
  };
  const figure = (c: ReadCond): (number | null)[] | null => { const r = readerOf(c.br); if (c.st) return sidesOf(c.st, c.def, N, d => { const b = bound(d); return b && everyBar(b, r.t, r.full) })?.v ?? null; const y = num(c.def, c.br); return y && Array.from({ length: N }, (_, k) => { const z = y(k); return Number.isNaN(z) ? null : z / c.how.scale }) };
  return { one, figure };
}

const LENGTH: Record<string, number> = { '5m': 5, '15m': 15, '30m': 30, '1h': 60, '4h': 240, daily: 1440, weekly: 10080, monthly: 43200 }, minutes = (tf: string): number => LENGTH[tf] ?? (([, n, u]) => Number(n) * (u === 'h' ? 60 : 1))(/^(\d+)([mh])$/.exec(tf) ?? ['', '1440', 'm']);
/** the market's day is over, and its candles have closed */
const DAY_ENDS = 'T16:15', plus = (d: string, days: number): string => new Date(Date.parse(`${d}T00:00:00Z`) + days * 864e5).toISOString().slice(0, 10);
/** whether the candle that begins with this key has closed, by the clock: a week with its Friday, a month with its last weekday, a day with the market's */
export function closedAt(key: string, tf: string, now = ''): boolean {
  if (!now) return false; const d = key.slice(0, 10); if (tf === 'daily') return now >= d + DAY_ENDS; if (tf === 'weekly') return now >= plus(d, 4 - (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7) + DAY_ENDS;
  if (tf === 'monthly') { let z = plus(new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)), 1)).toISOString().slice(0, 10), -1); while ([0, 6].includes(new Date(`${z}T00:00:00Z`).getUTCDay())) z = plus(z, -1); return now >= z + DAY_ENDS } return now >= new Date(Date.parse(`${key}:00Z`) + minutes(tf) * 6e4).toISOString().slice(0, 16);
}
/** What a condition says on other candles, put on those the answer stands on (EXEC UD1141; ERRORS M1879). A longer candle counts from its close, as it was known then: from the last candle of its week on, until the next one closes; what happens on it (a crossing, a signal) happened on that one.
    Of shorter ones it held where it held on at least one of them */
export function onto(g: Got, at: readonly string[], tf: string, of: readonly string[], ofTf: string, event: boolean, now?: string): Got {
  const N = at.length, on = new Uint8Array(N), from = new Int32Array(N).fill(-1), knows = (q: number) => q >= g.lo && q <= g.hi; let lo = N, hi = -1;
  const take = (k: number, q: number, held: boolean) => { if (!knows(q)) return; from[k] = q; on[k] = +held; if (lo > k) lo = k; hi = k };
  if (minutes(ofTf) > minutes(tf)) { let j = -1; for (let k = 0; k < N; k++) { while (j + 1 < of.length && of[j + 1] <= at[k]) j++; if (j < 0) continue; const closes = k + 1 < N ? j + 1 < of.length && of[j + 1] <= at[k + 1] : closedAt(of[j], ofTf, now), q = closes ? j : j - 1; if (q >= 0) take(k, q, !!g.on[q] && (!event || closes)) } }
  else { let j = 0; for (let k = 0; k < N; k++) { while (j < of.length && of[j] < at[k]) j++; let last = -1, met = -1; for (; j < of.length && (k + 1 >= N || of[j] < at[k + 1]); j++) if (knows(j)) { last = j; if (g.on[j]) met = j } if (last >= 0) take(k, met >= 0 ? met : last, met >= 0) } }
  return { on, lo, hi, signed: g.signed, side: g.side && Array.from(from, q => q < 0 ? null : g.side![q]), fig: g.fig && (k => from[k] < 0 ? NaN : g.fig!(from[k])) };
}
/** what happens on one candle, in place of what stands: a crossing, a signal */
const event = (how: OnDays): boolean => how.kind === 'signal' || how.op[0] === 'x';
/** the candles of other lengths that an answer is read with */
export const othersOf = (read: DaysRead): string[] => [...new Set([...read.conds, ...(read.fig ? [read.fig] : [])].flatMap(c => c.tf ? [c.tf] : []))];
/** null where the chart has not what one of them is read from (no broker data, an index beside it, candles of a length it cannot have) */
export function overChart(read: DaysRead, x: ChartData): OverChart | null {
  const N = x.dates.length; if (!N) return null; if (!x.index && read.conds.some(beside) || read.conds.some(c => c.tf && beside(c))) return null;
  const own = frameOf(read, x), frames = new Map<string, ReturnType<typeof frameOf>>(), frame = (tf: string) => { const y = x.more?.[tf]; if (!y?.dates.length) return null; let f = frames.get(tf); if (!f) frames.set(tf, f = frameOf(read, y)); return f }, here = (c: ReadCond): Got | null => { if (!c.tf) return own.one(c); const g = frame(c.tf)?.one(c); return g ? onto(g, x.dates, read.tf, x.more![c.tf]!.dates, c.tf, event(c.how), x.now) : null };
  const got: Got[] = []; for (const c of read.conds) { const g = here(c); if (!g) return null; got.push(g) } const met = got.map(g => g.on), figs = got.map(g => g.fig), sides = got.map(g => g.side), signed = got.findLast(g => g.side)?.signed;
  const lo = got.map(g => g.lo), hi = got.map(g => g.hi), parts = onTheDay(read.parts, keepOrder(met, lo, hi, read.conds.map(c => c.turn))), { need, from, to, each } = toldOver({ ...read, parts }, met, lo, hi, N), on: OverChart['on'] = [];
  for (let k = from; k <= to; k++) if (parts.filter(p => holds(read.logic, p.map(j => !!met[j][k]))).length >= need) on.push({ k, ...toneOn(sides, met, k), v: Object.fromEntries(read.conds.map((c, j) => { const y = figs[j]?.(k); return [c.id, y === undefined || Number.isNaN(y) ? null : y / c.how.scale] })) });
  let fig: (number | null)[] | undefined; if (read.fig) { const c = read.fig, f = c.tf ? frame(c.tf)?.figure(c) : own.figure(c); if (!f) return null; if (!c.tf) fig = f; else { const at = onto({ on: new Uint8Array(f.length), side: null, fig: k => f[k] ?? NaN, lo: 0, hi: f.length - 1 }, x.dates, read.tf, x.more![c.tf]!.dates, c.tf, false, x.now); fig = Array.from({ length: N }, (_, k) => { const v = at.fig!(k); return Number.isNaN(v) ? null : v }) } }
  return { on, from: Math.min(from, N), to, ...(fig ? { fig } : {}), ...(signed === undefined ? {} : { signed }), ...(each ? { each } : {}) };
}
/** the candles of a state, with the side each stands on. One of two sides has both its colours; of a state asked for on one side alone the colour says buying or selling, up or down, and an oscillator past its level has none: it is no direction */
export function met1(c: { how: OnDays; st?: Marked }, x: { side: (number | null)[]; v: (number | null)[] }, N: number): { on: Uint8Array; side: (number | null)[]; signed: boolean } {
  let under = false, over = false; for (const y of x.v) if (y !== null) { under ||= y < 0; over ||= y > 0 } const signed = under && over, one = c.st!.s === 'extreme_high' || c.st!.s === 'extreme_low'; return { on: holdsOn(c.how, N, k => x.side[k] === null ? NaN : x.side[k] ? 1 : 0, null, () => ({})), side: x.side.map(y => y === 2 || one && !signed ? 0 : y), signed };
}
/** the side a candle stands on: that of the states that hold there, none where they do not agree */
export const toneOn = (sides: readonly ((number | null)[] | null)[], met: readonly Uint8Array[], k: number): { s?: -1 | 0 | 1 } => { const xs = sides.flatMap((s, j) => s && met[j][k] ? [s[k] ?? 0] : []).filter(Boolean); return !sides.some(Boolean) ? {} : { s: (xs.length && xs.every(y => y === xs[0]) ? xs[0] : 0) as -1 | 0 | 1 } };
