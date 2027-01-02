/* Broker P&L's figures for the Screener (pages.ts; BROKER_PNL_FORMULAS.md sections 5 and 6): `broker_pnl-stocks-<period>` holds the brokers together (every one, the foreign or the domestic clients),
   `broker_pnl-sides-<period>` each broker's two kinds of clients apart; one broker is the two together, as the page shows a broker picked there. The files hold their newest day alone, so these have one day: nothing to
   cross, no change, no earlier day. */
import { BKEYS, fresh, openBasis, sideRows, storedRows, type Row, type Universe } from '../../edge-bff/broker_pnl/src/model.ts';
import type { LotStep } from '../../edge-bff/shared/price-basis.ts';
import { brokerKey, seriesKey } from './keys.ts';
import { choicesOf, columnsOf, type Page, type PageInd, type Series } from './page.ts';

const FAMILY = 'broker_pnl', META = `${FAMILY}-meta`, stocksOf = (at: string) => `${FAMILY}-stocks-${at}`, sidesOf = (at: string) => `${FAMILY}-sides-${at}`, periods = (i: PageInd) => choicesOf(i, 'period').map(o => o.s.period as string);
/** What is kept of each broker beside the indicators, for its foreign and then its domestic clients: the lots it still holds of those it bought in the period, at what average price, what that is worth above or below it, what it made on those it sold again, and
    bought minus sold. A block of the table a period and broker, its columns in the place of days */
export const HELD = ['inv_lots', 'avg_cost', 'unrealized_value', 'realized_value', 'net_value'] as const, heldKey = (period: string, broker: string): string => brokerKey(`held.${period}`, broker);
interface Table { columns: string[]; rows: unknown[][]; /** the first day it is counted from */ from?: string | null }
/** what a broker did most in the period, over its two kinds of clients: the page's own order where two are equal */
type Shown = Row & { style?: number };
const some = (n: number, x: number) => n > 0 ? x : NaN;   // only where somebody holds the stock
const FIGURES: Record<string, (r: Shown) => number> = {
  held_pct: r => r.gDist * 100, held: r => some(r.hInv, r.unr), cost: r => r.gCost, losing_pct: r => some(r.held, r.nUW / r.held * 100), losing: r => some(r.held, r.nUW), winning: r => some(r.held, r.nPF),
  loss_pct: r => r.depth * 100, loss: r => some(r.nUW, r.uwLoss), gain_pct: r => r.gainPct * 100, gain: r => some(r.nPF, r.pfGain), near_pct: r => r.near * 100, near: r => some(r.nUW, r.nearest), taken: r => r.realized, net_pct: r => r.netF * 100, net: r => r.netV, corr: r => r.corr };

/** what is read of a file; a file without one of these is refused, never read as "no figure" */
const STOCKS = ['ticker', 'investor_key', 'show_key', 'corr', 'net_value', 'traded_value', 'last_close', 'n_uw', 'n_pf', 'uw_loss', 'uw_cost', 'pf_gain', 'pf_cost', 'realized', 'nearest_cost', 'held_lots', 'held_cost', 'unrealized'];
const DID = ['dip_buy', 'dip_sell', 'rally_buy', 'rally_sell'], SIDES = ['ticker', 'broker', 'investor_type', 'inv_lots', 'avg_cost', 'realized_value', 'unrealized_value', 'net_value', 'status', 'behaviour', ...DID];

const NOBODY_NAMED = { info: new Map() } as unknown as Universe, NONE = { columns: STOCKS, rows: [] };
/** a period's two files as the page shows them: by investor ("all", "F", "D"), and by broker */
function shownOf(stocks: Table | undefined, sides: Table | undefined): { all: Map<string, Map<string, Shown>>; broker: Map<string, Map<string, Shown>> } {
  const all = new Map(['all', 'F', 'D'].map(who => [who, storedRows(stocks ?? NONE, who, 'all', NOBODY_NAMED, fresh())])), broker = new Map<string, Map<string, Shown>>(), rows = new Map<string, unknown[][]>(), did = DID.map(c => SIDES.indexOf(c));
  for (const r of sides?.rows ?? []) { const b = r[1] as string, xs = rows.get(b); if (xs) xs.push(r); else rows.set(b, [r]) }
  for (const [b, xs] of rows) { const m: Map<string, Shown> = sideRows({ columns: SIDES, rows: xs }, all.get('all')!, null, NOBODY_NAMED, fresh()), sums = new Map<string, number[]>(); broker.set(b, m);
    for (const r of xs) { const t = r[0] as string, s = sums.get(t) ?? [0, 0, 0, 0]; did.forEach((k, j) => { s[j] += Number(r[k]) || 0 }); sums.set(t, s) } for (const [t, s] of sums) { const x = m.get(t), most = Math.max(...s); if (x && most > 0) x.style = s.indexOf(most) } }
  return { all, broker };
}
/** where the lots of a stock's broker rows change their basis, as the publisher measured it: the ones before `ex` times `factor` stand in the shares of the published prices (shared/price-basis.ts; the same decisions as a stock's own file has, for all stocks in one) */
function stepsIn(b: { columns?: string[]; rows?: unknown[][] } | undefined): Record<string, LotStep[]> { const out: Record<string, LotStep[]> = {}, [t, ex, factor, status] = ['t', 'ex', 'factor', 'status'].map(c => b?.columns?.indexOf(c) ?? -1); if ([t, ex, factor, status].some(k => k < 0)) return out;
  for (const r of b!.rows ?? []) { const f = r[factor]; if (r[status] === 'terms' && typeof f === 'number' && f > 0 && f !== 1 && typeof r[ex] === 'string') (out[r[t] as string] ??= []).push({ ex: r[ex] as string, factor: f }) } return out }
/* read as the steps are: every row that waits for nothing */
function settledIn(b: { columns?: string[]; rows?: unknown[][] } | undefined): Record<string, string[]> { const out: Record<string, string[]> = {}, [t, ex, status] = ['t', 'ex', 'status'].map(c => b?.columns?.indexOf(c) ?? -1); if (t < 0 || ex < 0 || status < 0) return out; const waits = openBasis(b as never); for (const r of b!.rows ?? []) if (!waits.get(r[t] as string)?.some(x => x.ex === r[ex])) (out[r[t] as string] ??= []).push(String(r[ex])); return out }
/** the actions whose basis was decided, a change of the lots or none */
export const settled = (docs: Record<string, Record<string, unknown>> | undefined): Record<string, string[]> => (docs?.[FAMILY]?.[META] as { settled?: Record<string, string[]> } | undefined)?.settled ?? {};
export const openActions = (docs: Record<string, Record<string, unknown>> | undefined): Record<string, { ex: string }[]> => (docs?.[FAMILY]?.[META] as { open?: Record<string, { ex: string }[]> } | undefined)?.open ?? {};
export const lotSteps = (docs: Record<string, Record<string, unknown>> | undefined): Record<string, LotStep[]> => (docs?.[FAMILY]?.[META] as { steps?: Record<string, LotStep[]> } | undefined)?.steps ?? {};
export const brokerPnl: Page = {
  day: 'broker', kind: 'flow',
  files: inds => [META, ...[...new Set(inds.flatMap(periods))].flatMap(at => [stocksOf(at), sidesOf(at)])],
  read: (name, x) => name === META ? { open: Object.fromEntries([...openBasis(x?.basis)].map(([t, xs]) => [t, xs.map(({ ex, type }) => ({ ex, type }))])), steps: stepsIn(x?.basis), settled: settledIn(x?.basis) } : ({ ...columnsOf(name, x, name.includes('-sides-') ? SIDES : STOCKS), from: x.from ?? null }),
  series(inds, docs, tickers) {
    const out: Series[] = [], read = new Map<string, ReturnType<typeof shownOf>>();
    for (const i of inds) for (const [period, at] of periods(i).entries()) { if (!read.has(at)) read.set(at, shownOf(docs[stocksOf(at)] as Table, docs[sidesOf(at)] as Table)); const { all, broker } = read.get(at)!;
      for (const [who, o] of choicesOf(i, 'who').entries()) for (const f of i.f) for (const pick of f.pick ?? [undefined]) {
        const key = seriesKey(i, { f: f.k, p: { who, period }, ...(pick ? { pick: pick.v } : {}) }), style = BKEYS.indexOf(pick?.v as typeof BKEYS[number]), figure = pick ? (r: Shown) => r.style === style ? 0 : NaN : FIGURES[f.o!.fig!];
        // of a state: 0 days since it was on, and no day it last happened on
        for (const [b, m] of o.b ? broker : [['', all.get(o.s.who as string)!] as const]) out.push([b ? brokerKey(key, b) : key, pick ? 2 : 1, new Map(tickers.flatMap((t, k) => { const r = m.get(t), v = r ? figure(r) : NaN; return Number.isFinite(v) ? [[k, pick ? [v, NaN] : [v]] as [number, number[]]] : [] }))]) } }
    return out;
  },  /** Each broker's own rows of that file, its two kinds of clients apart: what it holds of a stock, at what price, and what it made (holders.ts). The indicators above keep a broker's name for one asked for by it; a table whose rows are the brokers needs all of them (ERRORS M1878) */
  beside(inds, docs, tickers) {
    const place = new Map(tickers.map((t, k) => [t, k])), col = HELD.map(h => SIDES.indexOf(h)), at = (c: string) => SIDES.indexOf(c), [T, B, W] = [at('ticker'), at('broker'), at('investor_type')], series: Series[] = [], from: Record<string, string | null> = {};
    for (const p of new Set(inds.flatMap(periods))) {
      const doc = docs[sidesOf(p)] as Table | undefined; if (!doc) continue; from[p] = doc.from ?? null; const by = new Map<string, Map<number, number[]>>();
      for (const r of doc.rows) { const k = place.get(r[T] as string); if (k === undefined) continue; const b = r[B] as string; let m = by.get(b); if (!m) by.set(b, m = new Map()); let v = m.get(k); if (!v) m.set(k, v = new Array(2 * HELD.length).fill(NaN)); const o = r[W] === 'F' ? 0 : HELD.length; col.forEach((c, j) => { const y = r[c]; v![o + j] = typeof y === 'number' && Number.isFinite(y) ? y : NaN }) }
      for (const [b, m] of by) series.push([heldKey(p, b), 2 * HELD.length, new Map([...m].sort((x, y) => x[0] - y[0]))]);
    }
    // a split the broker data is not yet counted anew for: across it the lots and their price are of different shares, and the page marks the stock (its check C1207-G04)
    const open = (docs[META] as { open?: unknown } | undefined)?.open; return { series, meta: { held: from, ...(open ? { held_open: open } : {}) } };
  },
};
