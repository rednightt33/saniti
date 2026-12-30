/* The days, or the candles, of a chart on which the conditions of an answer held (EXEC UD1034 13; the user 2026-12-29: "Atau bisa berjalan di belakang, which is pakai browser user … Yang cepat dan efisien"): read over all the chart has, in the
   reader's browser, from the candles and the broker rows it already holds. The reading is the service's own (shared/every-bar.ts, which its table is made with), so a day told here is the day the Screener would have told. A file of its own
   (cards-load.ts): it brings the formulas, and comes with the first answer that needs it. */
import '@edge-lab';
import { bindAll, everyBar, holdsOn, oneBroker, reader, type Bound, type OnDays, type SeriesDef } from '../../shared/every-bar.ts';
import { holds } from '../../shared/screen-parts.ts';
import { BOARDS, INVESTORS, type FlowRows } from '../../terminal/src/calc/flow.ts';
import type { BrokerRowsLike } from '../../screener/src/core/flowmetrics.ts';

/** the same of a coin's chart, in one file with the formulas (over-coin.ts) */
export { bigCoin, levelsOf, nowOf, overCoin } from './over-coin.ts';

export interface ReadCond { id: string; def: SeriesDef; br: string; how: OnDays; /** on so many of its newest candles alone */ back?: number; with?: { def: SeriesDef; br: string } }
/** what the service gives to read them by (apps/screener-table src/on-chart.ts) */
export interface DaysRead { tf: string; conds: ReadCond[]; logic: 'all' | 'any' | 'some'; need: number; parts: number[][]; classes: Record<string, string>; /** of a test: the days of a split the prices are not adjusted for, and how far back the conditions look */ torn?: string[]; look?: number }
/** the candles of the chart, its own broker rows on them (the Terminal's), and its trades of the day */
export interface Candles { dates: readonly string[]; o: ArrayLike<number>; h: ArrayLike<number>; l: ArrayLike<number>; c: ArrayLike<number>; v: ArrayLike<number | null> }
export interface ChartData extends Candles { /** IHSG's, for a gain beside it */ index?: Candles; rows?: FlowRows; trade?: readonly { d: string; bv: number; sv: number; bl: number; sl: number; bf: number | null; sf: number | null }[] }
export interface OverChart { /** the candles on which they held, the oldest first, with each figure on them */ on: { k: number; v: Record<string, number | null> }[]; /** the first and the last candle on which it is known */ from: number; to: number }

/** the Terminal's rows as the formulas' store has them: the same columns, none copied */
const like = (R: FlowRows, dates: readonly string[]): BrokerRowsLike => ({ rows: R.n, dates, brokers: R.brokers, investor_types: [...INVESTORS], boards: BOARDS.map(b => b === 'Cash' ? 'Tunai' : b), D: R.t, B: R.b, I: R.inv, M: R.brd, BV: R.bv, SV: R.sv, BL: R.bl, SL: R.sl, BF: R.bf, SF: R.sf }) as unknown as BrokerRowsLike;
/** whether a series is read beside IHSG */
const beside = (x: unknown): boolean => !!x && typeof x === 'object' && ((x as any).fn === 'vs_index' || Object.values(x).some(beside)), store = (x: Candles) => ({ ticker: '', dates: x.dates as string[], bars: { T: x.dates, O: x.o, H: x.h, L: x.l, C: x.c, V: x.v } }) as any;
/** null where the chart has not what one of them is read from (no broker data, an index beside it) */
export function overChart(read: DaysRead, x: ChartData): OverChart | null {
  const N = x.dates.length; if (!N) return null; if (!x.index && read.conds.some(beside)) return null; const bars = store(x), R = x.rows?.n ? x.rows : undefined, T = x.trade?.length ? x.trade : undefined, whole = R && like(R, x.dates), firstRow = R ? R.has.indexOf(1) : -1, lastRow = R ? R.has.lastIndexOf(1) : -1;
  const kept = T?.filter(d => x.dates.includes(d.d)), trade = kept?.length ? { dates: kept.map(d => d.d), bv: kept.map(d => d.bv), sv: kept.map(d => d.sv), bl: kept.map(d => d.bl), sl: kept.map(d => d.sl), bf: kept.map(d => d.bf ?? NaN), sf: kept.map(d => d.sf ?? NaN) } : undefined;
  const flow = R && { first: x.dates[firstRow], last: x.dates[lastRow], classification: read.classes, ...(trade ? { trade: () => trade, tradeWindow: { first: trade.dates[0], last: trade.dates.at(-1)! } } : {}) };
  const ctx = { capBudgetMs: 1e9, withinMax: 130, brokerClasses: read.classes, ...(x.index ? { index: store(x.index) } : {}), ...(flow ? { flow: { sessions: lastRow - firstRow + 1, first: flow.first, last: flow.last, complete: true, classification: true, tradeFlow: !!trade, ...(trade ? { trade: { sessions: trade.dates.length, first: trade.dates[0], last: trade.dates.at(-1) } } : {}) } } : {}) } as any;
  // one reader for all brokers together, and one for each broker by name
  const readers = new Map<string, ReturnType<typeof reader>>(), readerOf = (br: string) => { let r = readers.get(br); if (!r) { const rows = whole && (br ? oneBroker(whole, br) : whole); readers.set(br, r = reader({ bars, rows: () => rows, flow: (flow ?? { first: null, last: null, classification: {} }) as any }, () => rows, false)) } return r };
  const bound = (d: SeriesDef): Bound | null => (d.group === 'tech' || d.group.startsWith('tech-') || (d.group === 'trade' ? !!trade && !!R : !!R)) ? bindAll([d], ctx).bound[0] ?? null : null, num = (def: SeriesDef, br: string) => { const b = bound(def), r = readerOf(br), e = b && everyBar(b, r.t, r.full).num; return e ? (i: number) => { const y = e[i]; return typeof y === 'number' ? Math.fround(y) : NaN } : null };
  const met: Uint8Array[] = [], figs: (((i: number) => number) | null)[] = [], known: number[] = []; let last = N - 1;
  for (const c of read.conds) {
    const b = bound(c.def); if (!b) return null; const r = readerOf(c.br), all = everyBar(b, r.t, r.full), own = c.how.kind === 'number' ? num(c.def, c.br) : null, other = c.with ? num(c.with.def, c.with.br) : null; if (c.how.kind === 'number' && !own || c.with && !other) return null;
    const on = holdsOn(c.how, N, own ?? (() => NaN), other, () => all); met.push(on); figs.push(own && !c.with ? own : null);
    // the first candle on which it can be told at all: a figure's own first, the first on which a line has two sides; a signal's is the first there is
    let until = N - 1; let k = 0; if (own) while (k < N && (Number.isNaN(own(k)) || other && Number.isNaN(other(k)))) k++; else if (all.side) while (k < N && !all.side(k)) k++; known.push(k); for (const g of [c.def.group, c.with?.def.group]) if (g === 'flow') { known.push(firstRow); until = Math.min(until, lastRow) } else if (g === 'trade') { known.push(x.dates.indexOf(trade!.dates[0])); until = Math.min(until, x.dates.indexOf(trade!.dates.at(-1)!)) }
    last = Math.min(last, until); if (c.back) { on.fill(0, 0, Math.max(0, until + 1 - c.back)); if (read.logic === 'all') known.push(until + 1 - c.back) }
  }
  const from = Math.max(0, ...known), to = last, need = read.logic === 'all' ? read.parts.length : read.logic === 'any' ? 1 : read.need, on: OverChart['on'] = [];
  for (let k = from; k <= to; k++) if (read.parts.filter(p => holds(read.logic, p.map(j => !!met[j][k]))).length >= need) on.push({ k, v: Object.fromEntries(read.conds.map((c, j) => { const y = figs[j]?.(k); return [c.id, y === undefined || Number.isNaN(y) ? null : y / c.how.scale] })) });
  return { on, from: Math.min(from, N), to };
}
