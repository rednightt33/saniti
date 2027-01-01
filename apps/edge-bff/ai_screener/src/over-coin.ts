/* What the candles of a coin's chart say (EXEC UD1045, stage 3a; the user 2026-12-30: "pakai saja yang uda ada di DB kita", "ai jangan sampai menunggi candle close dulu baru jawab, pakai yg ada", of the futures' figures "pake prev data yg sudah close aman
   juga"): the candles on which conditions held, its support and resistance, its big candles with the liquidations and the aggressive side beside them, and what a figure is now. Worked out in the reader's browser from what the chart holds: prices as they
   stand, the running candle included, and the contract's figures of its last closed candle there is. The formulas are the Terminal's own and the service's one reading (shared/every-bar.ts); in the file of over-days.ts, which brings them. */
import { bindAll, everyBar, holdsOn, reader, type OnDays, type SeriesDef } from '../../shared/every-bar.ts';
import { keepOrder, onTheDay, type Turn } from '../../shared/in-order.ts';
import { holds } from '../../shared/screen-parts.ts';
import { DEFAULTS, F } from '../../terminal/src/calc/indicators.ts';
import { measure } from '../../terminal/src/app/lab/deriv/formulas.ts';
import type { ContractOn } from '../../shared/chart-chat.ts';
import { bigDays, type Big, type Series } from './past.ts';
import { met1, sidesOf, toldOver, toneOn, type Marked, type OverChart } from './over-days.ts';

type Col = (number | null)[];
export interface CoinData extends Series { contract?: ContractOn | null; running?: boolean }
export interface CoinCond { id: string; def: SeriesDef; how: OnDays; back?: number; /** another one came before it (shared/in-order.ts) */ turn?: Turn; past?: { k: 'sd' | 'pct' | 'avg'; n: number }; /** a state in place of a number */ st?: Marked }
export interface CoinRead { tf: string; conds: CoinCond[]; logic: 'all' | 'any' | 'some'; need: number; parts: number[][] }

const ref = (d: SeriesDef) => (d as any).ref as { key: string; out: string; neg: boolean; params: Record<string, unknown> }, ofContract = (d: SeriesDef) => (d.group as string) === 'contract' && ref(d).key !== 'price';
const store = (x: CoinData) => ({ ticker: '', dates: x.dates as string[], bars: { T: x.dates, O: x.o, H: x.h, L: x.l, C: x.c, V: x.v } }) as any;
/** the newest candle whose figures are whole: the futures' are read up to it */
const closed = (x: CoinData): number => x.dates.length - 1 - (x.running ? 1 : 0);
/** a figure of the contract on every candle; a size that its indicator writes below zero (longs liquidated) as the size it is. Nothing where the chart has no contract */
function column(d: SeriesDef, x: CoinData): Col | null {
  const r = ref(d); if (r.key === 'price') return Array.from(x.c); if (!x.contract) return null; const v = ((F as any)[r.key]({ T: x.dates, O: x.o, H: x.h, L: x.l, C: x.c, V: x.v, D: x.contract }, r.params) as Record<string, Col>)[r.out]; return !v ? null : r.neg ? v.map(y => y === null ? null : Math.abs(y)) : v;
}
/** a figure, a line or a signal on every candle, by the service's formulas or the contract's */
interface Told { num: Col | null; all: ReturnType<typeof everyBar> }
function told(d: SeriesDef, x: CoinData): Told | null {
  if ((d.group as string) === 'contract') { const v = column(d, x); return v && (d.kind === 'sig' ? { num: null, all: { on: [v.map(y => y === 1)] as any } } : { num: v, all: {} }) }
  const b = bindAll([d], { capBudgetMs: 1e9, withinMax: 130 } as any).bound[0]; if (!b) return null; const r = reader({ bars: store(x), rows: () => undefined, flow: { first: null, last: null, classification: {} } as any }, () => undefined, false), all = everyBar(b, r.t, r.full), n = all.num; return { num: n ? Array.from({ length: x.dates.length }, (_, k) => { const y = n[k]; return typeof y === 'number' && Number.isFinite(y) ? y : null }) : null, all };
}
/** a figure against its own last candles, by the rule of the chart's Reference line: how many standard deviations from their mean, its percentile among them, or how many times their average */
function against(v: Col, p: NonNullable<CoinCond['past']>): Col { if (p.k !== 'avg') return measure(v, { ref: p.k === 'sd' ? 'Standard deviation' : 'Percentile', ref_len: p.n, ref_sd: 2, ref_pct: 95 }).score; const a = measure(v, { ref: 'Average', ref_avg: p.n }).up; return v.map((y, k) => y === null || !a[k] ? null : y / a[k]!) }

/** The candles on which the conditions held, all the chart has of them; `v` holds each figure as it was. Null where one of them cannot be read here (no contract, too few candles) */
export function overCoin(read: CoinRead, x: CoinData): OverChart | null {
  const N = x.dates.length, met: Uint8Array[] = [], figs: (Col | null)[] = [], sides: (Col | null)[] = [], lo: number[] = [], hi: number[] = []; let signed: boolean | undefined; if (!N) return null;
  for (const c of read.conds) {
    if (c.st) { const y = sidesOf(c.st, c.def, N, d => { const t = told(d, x); return t && (t.num ? { num: t.num } : t.all) }, c.st.meas ? v => measure(v, c.st!.meas as never).st : undefined); if (!y) return null; const own = ofContract(c.def), a = y.side.findIndex(z => z !== null); let z = own ? closed(x) : N - 1; while (own && z >= 0 && y.side[z] === null) z--; if (a < 0 || z < a) return null; const m = met1(c, y, N); if (c.back) m.on.fill(0, 0, Math.max(0, z + 1 - c.back)); met.push(m.on); sides.push(m.side); signed = m.signed; figs.push(y.v); lo.push(c.back && read.logic === 'all' ? Math.max(a, z + 1 - c.back) : a); hi.push(z); continue }
    sides.push(null); const t = told(c.def, x); if (!t || c.how.kind === 'number' && !t.num) return null; const own = t.num && (c.past ? against(t.num, c.past) : t.num); let until = N - 1; if (ofContract(c.def)) { until = closed(x); const v = column(c.def, x)!; while (until >= 0 && v[until] === null) until-- }
    const on = holdsOn(c.how, N, k => own?.[k] ?? NaN, null, () => t.all); let k = 0; if (own) while (k < N && own[k] === null) k++; else if (t.all.side) while (k < N && !t.all.side(k)) k++; else if (ofContract(c.def)) { const v = column(c.def, x)!; while (k < N && v[k] === null) k++ }
    if (k >= N || until < 0) return null; if (c.back) { on.fill(0, 0, Math.max(0, until + 1 - c.back)); if (read.logic === 'all') k = Math.max(k, until + 1 - c.back) } met.push(on); figs.push(t.num); lo.push(k); hi.push(until);
  }
  const parts = onTheDay(read.parts, keepOrder(met, lo, hi, read.conds.map(c => c.turn))), { need, from, to, each } = toldOver({ ...read, parts }, met, lo, hi, N), on: OverChart['on'] = [];
  for (let k = from; k <= to; k++) if (parts.filter(p => holds(read.logic, p.map(j => !!met[j][k]))).length >= need) on.push({ k, ...toneOn(sides, met, k), v: Object.fromEntries(read.conds.map((c, j) => [c.id, figs[j]?.[k] ?? null])) }); return { on, from: Math.min(from, N - 1), to, ...(signed === undefined ? {} : { signed }), ...(each ? { each } : {}) };
}

/* ---- now ---- */
export interface Now { id: string; /** the candle it is of: the newest, or the last closed one of a futures' figure */ k: number; v: number | null; /** the average of the 20 up to it, and how many of its last 100 are lower, of how many beside it */ avg: number | null; under: number; of: number; /** a signal, or a line: whether it is on */ on?: boolean; held: boolean }
export function nowOf(read: CoinRead, x: CoinData): Now[] {
  return read.conds.map((c): Now => {
    const t = told(c.def, x), none = { id: c.id, k: x.dates.length - 1, v: null, avg: null, under: 0, of: 0, held: false }; if (!t) return none; let k = ofContract(c.def) ? closed(x) : x.dates.length - 1; if (t.num) while (k > 0 && t.num[k] === null) k--; if (k < 0) return none;
    const held = !!holdsOn(c.how, x.dates.length, j => (c.past && t.num ? against(t.num, c.past) : t.num)?.[j] ?? NaN, null, () => t.all)[k]; if (!t.num) return { ...none, k, held, on: held };
    const w = t.num.slice(Math.max(0, k - 99), k + 1).filter((y): y is number => y !== null), a = t.num.slice(Math.max(0, k - 19), k + 1).filter((y): y is number => y !== null), v = t.num[k]; return { id: c.id, k, v, avg: a.length >= 10 ? a.reduce((s, y) => s + y, 0) / a.length : null, under: v === null ? 0 : w.filter(y => y < v).length, of: v !== null && w.length >= 50 ? w.length - 1 : 0, held };
  });
}

/* ---- the levels ---- */
export interface Levels { last: number; res: number | null; sup: number | null; more: { n: string; v: number }[]; /** how far a usual candle goes from its lowest to its highest */ usual: number | null }
const YEAR = 365 * 864e5, end = (v: Col | undefined): number | null => { const y = v?.[v.length - 1]; return typeof y === 'number' && Number.isFinite(y) ? y : null };
/** its last peak and bottom by EDGE Price Structure V2, and the averages; the highest and the lowest of a year where the chart goes back that far */
export function levelsOf(x: CoinData): Levels {
  const B = { T: x.dates, O: x.o, H: x.h, L: x.l, C: x.c, V: x.v } as any, G = (k: string, p: object = {}) => (F as any)[k](B, { ...DEFAULTS[k], ...p }), s = G('alpha_price_structure_v2'), last = x.c[x.c.length - 1], t = (k: string) => Date.parse(k.length > 10 ? `${k}:00Z` : `${k}T00:00:00Z`), more: Levels['more'] = [20, 50, 200].flatMap(n => { const v = end(G('sma', { length: n }).sma); return v === null ? [] : [{ n: `${n}-candle average`, v }] });
  const now = t(x.dates[x.dates.length - 1]), a = x.dates.findIndex(k => now - t(k) <= YEAR); if (a > 0 || now - t(x.dates[0]) >= YEAR) { let hi = -Infinity, lo = Infinity; for (let k = Math.max(0, a); k < x.dates.length; k++) { hi = Math.max(hi, x.h[k]); lo = Math.min(lo, x.l[k]) } more.push({ n: '1-year high', v: hi }, { n: '1-year low', v: lo }) }
  return { last, res: end(s.swing_high), sup: end(s.swing_low), more, usual: end(G('atr').atr) };
}

/* ---- the big candles ---- */
/** as many as a chart and a table show at once */
export const MOST_BIG = 12;
export interface BigCoin extends Big { /** closed by force in it, in US$: the side of which there was more */ side: 'Longs' | 'Shorts' | null; forced: number | null; /** aggressive buying less aggressive selling on futures, in US$ */ net1: number | null }
/** The candles that moved so many times a usual one. Short candles have many of 4 times: where the question names no number it is raised until no more than a dozen are left, and the answer says which it is */
export function bigCoin(x: CoinData, times: number, named: boolean, a: number, z: number): { times: number; xs: BigCoin[] } {
  let n = times, xs = bigDays({ ...x, rows: undefined }, n, a, z); if (!named) while (xs.length > MOST_BIG && n < 50) xs = bigDays({ ...x, rows: undefined }, ++n, a, z);
  const D = x.contract as Record<string, Col> | null | undefined, last = closed(x), at = (c: string, k: number) => { const v = D?.[c]?.[k]; return k <= last && typeof v === 'number' ? v : null };
  return { times: n, xs: xs.map((b): BigCoin => { const p = x.c[b.k], l = at('lo', b.k), s = at('sh', b.k), side = l === null && s === null ? null : (l ?? 0) >= (s ?? 0) ? 'Longs' : 'Shorts'; return { ...b, side: side && Math.max(l ?? 0, s ?? 0) > 0 ? side : null, forced: side ? Math.max(l ?? 0, s ?? 0) * p : null, net1: at('fu', b.k) } }) };
}
