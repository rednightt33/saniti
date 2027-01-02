/* The indicators that the Terminal has of a share in a list of its own (terminal/src/app/lab/shares/registry.json: Exhaustion, Breakout Quality, Absorption, Trapped Buyers, the net of Trade Flow, a view of FL58 there, and where the money flow of FL34 stands; EXEC UD1105, UD1157, UD1184), read on every bar as every other figure is (every-bar.ts). No formula is written
   here: the figures are the Terminal's functions, and what is read off them are the readings its alerts have (lab/deriv/alertOutputs.ts), so a chart, an alert and a list of stocks say the same. The Screener's service, its calculator and the chat over a chart
   bind their series here.

   A module of its own, on purpose: every figure the Screener keeps bears the name of the code it was worked out with (apps/screener-table src/engine.ts), and a line of this in every-bar.ts would have all of them worked out again for nothing.

   A new indicator of that list: its function in `OF`; the rest comes from the list and the readings. tests/own.test.ts (apps/screener-table) fails for one without. */
import { bindAll as bindPlain, widthOf, type Bound, type SeriesDef } from './every-bar.ts';
import type { ResolvedSeries, TickerCalc } from '../screener/src/core/metrics.ts';
import type { BindContext } from '../screener/src/core/condition.ts';
import { brokerFlowRows, tradeOnCandles } from '../screener/src/core/flowmetrics.ts';
import { ALERT_OUTPUTS, needsTrade } from '../terminal/src/app/lab/deriv/alertOutputs.ts';
import { shareAbsorption } from '../terminal/src/app/lab/shares/absorption.ts';
import { FEWEST_MONEY } from '../terminal/src/data/flowViews.ts';
import { shareBreaks, shareBreakout } from '../terminal/src/app/lab/shares/breakout.ts';
import { shareExhaustion, type Days } from '../terminal/src/app/lab/shares/exhaustion.ts';
import { shareNet } from '../terminal/src/app/lab/shares/net.ts';
import { moneyState } from '../terminal/src/app/lab/shares/state.ts';
import { trappedBuyers } from '../terminal/src/app/lab/shares/trapped.ts';

type Outs = Record<string, (number | null)[]>; type Params = Record<string, unknown>;
/** what a series of that list reads: `reading`, by its name among the alerts' readings, or an output of the function where they have none of that name; `price`: from the prices alone, known at the close and as far back as they go; `fixed`: the settings that make a reading what it is (beyond the band), whatever those of a chart are */
export interface OwnRef { kind: 'own'; metric: string; reading: string; price?: 1; params: Params; fixed?: Params }
const settings = (r: OwnRef): Params => r.fixed ? { ...r.params, ...r.fixed } : r.params;
export const ownRef = (d: { ref?: unknown } | null | undefined): OwnRef | null => { const r = d?.ref as OwnRef | undefined; return r?.kind === 'own' ? r : null };
/** the function of each, and the one that needs its prices alone. `late`: settings that a reading applies and the function does not, so one run serves every choice of them. `groups`: it reads what
    groups of brokers did and no single one, so it takes the days before the rows too, where there are (`flow.older`). `need`: a reading that is known sooner than the others */
export const OF: Record<string, { all: (c: Days, p: never) => Outs; price?: (c: Pick<Days, 'close' | 'high' | 'low'>, p: never) => Outs; late?: string[]; groups?: 1; need?: (reading: string, p: Params) => number | undefined }> = {
  FL901: { all: shareExhaustion as never }, FL902: { all: shareBreakout as never, price: shareBreaks as never, late: ['mark'] }, FL903: { all: shareAbsorption as never }, FL904: { all: trappedBuyers as never }, FL905: { all: shareNet as never, need: (r, p) => r.startsWith('money_') ? Number(p.window) + FEWEST_MONEY - 1 : undefined }, FL906: { all: moneyState as never, groups: 1 } };

const nums = (x: ArrayLike<unknown>): (number | null)[] => Array.from(x, v => typeof v === 'number' && Number.isFinite(v) ? v : null), EMPTY = { rows: 0, dates: [], brokers: [], investor_types: ['Domestic', 'Foreign'], boards: ['Regular', 'Nego', 'Tunai'], D: [], B: [], I: [], M: [], BV: [], SV: [], BL: [], SL: [], BF: [], SF: [] };
const PRICES = new WeakMap<object, Pick<Days, 'close' | 'high' | 'low' | 'volume'>>(), DAYS = new WeakMap<object, Days>(), LONGER = new WeakMap<object, Days>(), RUNS = new WeakMap<object, Map<string, Outs>>();
const held = <T>(m: WeakMap<object, T>, t: object, make: () => T): T => { let x = m.get(t); if (x === undefined) m.set(t, x = make()); return x };
const pricesOf = (t: TickerCalc) => held(PRICES, t, () => { const B = t.bars as unknown as Record<'H' | 'L' | 'C' | 'V', ArrayLike<unknown>>; return { close: nums(B.C), high: nums(B.H), low: nums(B.L), volume: nums(B.V) } });
/** a share's days as the Terminal's page gives them to these functions: its candles, the broker rows and its aggressive buys and sells laid on them */
const daysOf = (t: TickerCalc, groups = false) => held(groups ? LONGER : DAYS, t, () => { const f = (t as { flow?: { rows(): unknown; /** those rows with the days before them, each day of these as one row for each group of brokers; nothing where they are published and could not be had: a state told without them may be a wrong one */ older?(): unknown; trade?(): unknown; classification: Record<string, string> } }).flow, dates = t.dates as string[], T = f?.trade?.(); return { rows: brokerFlowRows(((groups && f?.older ? f.older() : f?.rows()) ?? EMPTY) as never, dates), ...pricesOf(t), trade: T ? tradeOnCandles(T as never, dates) : null, classification: { ...f?.classification } } as Days });
/** how many days with the brokers' trades (and HAKA/HAKI, where it reads them) a reading looks back over. Before so many a support or a sign cannot be told, and the functions leave it out of their count: "no" where it is not known (tests/own.test.ts holds this against a longer history) */
export const ownNeed = (r: OwnRef): number => { const p = settings(r), n = (k: string) => Number(p[k]) || 0; return r.price ? 0 : OF[r.metric]?.need?.(r.reading, p) ?? n('usual_len') + Math.max(1, n('window'), n('roll'), n('held_days'), n('days')) };
/** how many days with broker data are read for one stock: what stands since a day is known by the days it has stood, so one of groups gets another half a year */
export const ownReach = (r: OwnRef): number => ownNeed(r) + (OF[r.metric]?.groups ? 120 : 0);
/** the outputs of the function for these settings, run once for every reading of them */
function outsOf(r: OwnRef, t: TickerCalc): Outs {
  const f = OF[r.metric], its = settings(r), x = ALERT_OUTPUTS[r.metric]?.find(o => o.k === r.reading), price = !!r.price && !!f.price, given = Object.fromEntries(Object.entries(its).filter(([k]) => !f.late?.includes(k))), with1 = price ? { ...given, ...x?.light } : given, runs = held(RUNS, t, () => new Map<string, Outs>()), key = `${r.metric} ${price} ${JSON.stringify(with1)}`;
  let o = runs.get(key); if (!o) runs.set(key, o = price ? f.price!(pricesOf(t), with1 as never) : f.all(daysOf(t, !!f.groups), with1 as never)); return o;
}
/** the first bar a reading is whole on; past the last one where the days there are do not reach. A band stands from its own first day: it needs as many absorptions as it is long, and a stock whose price did not go with its flow has none for weeks */
export function knownFrom(r: OwnRef, t: TickerCalc): number {
  const need = ownNeed(r); if (!need) return 0; const { rows, trade } = daysOf(t, !!OF[r.metric]?.groups), p = settings(r), both = needsTrade(r.metric); let n = 0, from = Infinity; for (let i = 0; i < rows.N && from === Infinity; i++) if (rows.has[i] && (!both || trade?.has[i]) && ++n >= need) from = i;
  if (from === Infinity || !p.band || p.band === 'Off') return from; const band = outsOf(r, t).up.findIndex(x => x !== null); return band < 0 ? Infinity : Math.max(from, band);
}
/** the reading of one series on every bar */
export function ownValues(r: OwnRef, t: TickerCalc): (number | null)[] {
  const o = outsOf(r, t), x = ALERT_OUTPUTS[r.metric]?.find(y => y.k === r.reading), v = x ? x.from(o, settings(r) as never) : o[r.reading], a = r.price && OF[r.metric].price ? 0 : knownFrom(r, t); return a ? v.map((y, i) => i < a ? null : y) : v;
}
/** The series of a share's own indicators bound as the others are: `full` gives their figures, so every reader of a bound series reads them without knowing where they come from */
export function bindOwn(d: SeriesDef): Bound {
  const series = (r: OwnRef): ResolvedSeries => ({ kind: 'own' as never, key: JSON.stringify(r), ref: r as never, label: `${r.metric}.${r.reading}`, unit: null, historyClass: null, full: (t: TickerCalc) => ownValues(r, t) }) as never, on = (r: OwnRef) => ({ id: d.key, test: { kind: 'value', op: 'gt', value: .5 }, series: [series(r)], xsection: null, universeAttr: null }) as never;
  return { def: d, width: widthOf(d), ...(d.kind === 'num' ? { num: series(ownRef(d)!) } : { ...(d.now ? { now: on(d.now as OwnRef) } : {}), ...(d.ev ? { ev: on(d.ev as OwnRef) } : {}) }) };
}
/** every-bar.ts `bindAll`, for series of either kind, in the order they were given */
export function bindAll(defs: readonly SeriesDef[], ctx: BindContext): { bound: Bound[]; refused: Record<string, string> } {
  if (!defs.some(ownRef)) return bindPlain(defs, ctx); const x = bindPlain(defs.filter(d => !ownRef(d)), ctx), at = new Map([...x.bound, ...defs.filter(ownRef).map(bindOwn)].map(b => [b.def.key, b])); return { bound: defs.flatMap(d => at.get(d.key) ?? []), refused: x.refused };
}
