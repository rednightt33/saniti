/* Figures another EDGE page shows, as indicators of the Screener (UD943, the user 27 December 2026: "Kalau belum bisa connect ke sektor analisis, leaderboard, dan broker P&L, sepertinya kita mesti buat jalur lagi yang
   mirip-mirip dengan currently how the screener works"). They are taken from the files that page itself reads, by the page's own functions, so no formula of it is written a second time. An indicator of catalog.json with
   `from` names the page; its settings name the file and whose figures, its filter's `o.fig` the figure below. A file holds its newest day alone, so these have one day: nothing to cross, no change, no earlier day.
   Broker P&L (BROKER_PNL_FORMULAS.md sections 5 and 6): `broker_pnl-stocks-<period>` holds the brokers together (every one, the foreign or the domestic clients), `broker_pnl-sides-<period>` each broker's two kinds of
   clients apart; one broker is the two together, as the page shows a broker picked there. */
import { DataError } from '../../edge-bff/backtest/src/core/datafile.ts';
import { BKEYS, fresh, sideRows, storedRows, type Row, type Universe } from '../../edge-bff/broker_pnl/src/model.ts';
import { brokerKey, seriesKey, type Ind } from './keys.ts';

export const BROKER_PNL = 'broker_pnl';
type PageInd = Ind & { from?: string; f: (Ind['f'][number] & { o?: { fig?: string } })[] };
/** one of these files: rows by the names of their columns */
interface PageFile { as_of: string; columns: string[]; rows: unknown[][] }
export type PageDocs = Record<string, PageFile>;
/** the indicators that read a page's files, and why they have no shorter candles */
export const pageInds = (cat: { indicators: Ind[] }): PageInd[] => (cat.indicators as PageInd[]).filter(i => i.from);
export const DAY_ONLY = 'a figure of whole trading days';
const periods = (i: Ind) => i.p.find(q => q.k === 'period')!.o.map(o => o.s.period as string), stocksOf = (at: string) => `${BROKER_PNL}-stocks-${at}`, sidesOf = (at: string) => `${BROKER_PNL}-sides-${at}`;
/** the files the catalog's settings name */
export const pageFiles = (cat: { indicators: Ind[] }): string[] => [...new Set(pageInds(cat).flatMap(periods))].flatMap(at => [stocksOf(at), sidesOf(at)]);

/** what a broker did most in the period, over its two kinds of clients: the page's own order where two are equal */
type Shown = Row & { style?: number };
const some = (n: number, x: number) => n > 0 ? x : NaN;   // only where somebody holds the stock
const FIGURES: Record<string, (r: Shown) => number> = {
  held_pct: r => r.gDist * 100, held: r => some(r.hInv, r.unr), cost: r => r.gCost, losing_pct: r => some(r.held, r.nUW / r.held * 100), losing: r => some(r.held, r.nUW), winning: r => some(r.held, r.nPF),
  loss_pct: r => r.depth * 100, loss: r => some(r.nUW, r.uwLoss), gain_pct: r => r.gainPct * 100, gain: r => some(r.nPF, r.pfGain), near_pct: r => r.near * 100, near: r => some(r.nUW, r.nearest), taken: r => r.realized, net_pct: r => r.netF * 100, net: r => r.netV, corr: r => r.corr };

/** what is read of a file; a file without one of these is refused, never read as "no figure" */
const STOCKS = ['ticker', 'investor_key', 'show_key', 'corr', 'net_value', 'traded_value', 'last_close', 'n_uw', 'n_pf', 'uw_loss', 'uw_cost', 'pf_gain', 'pf_cost', 'realized', 'nearest_cost', 'held_lots', 'held_cost', 'unrealized'];
const DID = ['dip_buy', 'dip_sell', 'rally_buy', 'rally_sell'], SIDES = ['ticker', 'broker', 'investor_type', 'inv_lots', 'avg_cost', 'realized_value', 'unrealized_value', 'net_value', 'status', 'behaviour', ...DID];
export function pageFile(name: string, x: any): PageFile {
  if (!Array.isArray(x?.columns) || !Array.isArray(x.rows) || typeof x.as_of !== 'string') throw new DataError('DATA_INTEGRITY', `${name} has no columns, rows or as_of.`, name);
  const want = name.includes('-sides-') ? SIDES : STOCKS, at = want.map(c => x.columns.indexOf(c)), none = want.filter((_, k) => at[k] < 0); if (none.length) throw new DataError('DATA_INTEGRITY', `${name} lacks the columns ${none.join(', ')}.`, name);
  return { as_of: x.as_of, columns: want, rows: x.rows.map((r: unknown[]) => at.map(k => r[k])) };
}

const NOBODY_NAMED = { info: new Map() } as unknown as Universe, NONE = { columns: STOCKS, rows: [] };
/** a period's two files as the page shows them: by investor ("all", "F", "D"), and by broker */
function shownOf(stocks: PageFile | undefined, sides: PageFile | undefined): { all: Map<string, Map<string, Shown>>; broker: Map<string, Map<string, Shown>> } {
  const all = new Map(['all', 'F', 'D'].map(who => [who, storedRows(stocks ?? NONE, who, 'all', NOBODY_NAMED, fresh())])), broker = new Map<string, Map<string, Shown>>(), rows = new Map<string, unknown[][]>(), did = DID.map(c => SIDES.indexOf(c));
  for (const r of sides?.rows ?? []) { const b = r[1] as string, xs = rows.get(b); if (xs) xs.push(r); else rows.set(b, [r]) }
  for (const [b, xs] of rows) { const m: Map<string, Shown> = sideRows({ columns: SIDES, rows: xs }, all.get('all')!, null, NOBODY_NAMED, fresh()), sums = new Map<string, number[]>(); broker.set(b, m);
    for (const r of xs) { const t = r[0] as string, s = sums.get(t) ?? [0, 0, 0, 0]; did.forEach((k, j) => { s[j] += Number(r[k]) || 0 }); sums.set(t, s) } for (const [t, s] of sums) { const x = m.get(t), most = Math.max(...s); if (x && most > 0) x.style = s.indexOf(most) } }
  return { all, broker };
}
/** a series of the table: its key, days a stock and the figure of each stock that has one, by the stock's place */
export type Series = [key: string, width: number, figures: Map<number, number[]>];
/** Every series of the pages' indicators. A file that is not there leaves its series empty, and the Screener tells that they wait for their data */
export function pageSeries(cat: { indicators: Ind[] }, docs: PageDocs, tickers: readonly string[]): Series[] {
  const out: Series[] = [], read = new Map<string, ReturnType<typeof shownOf>>();
  for (const i of pageInds(cat)) for (const [period, at] of periods(i).entries()) { if (!read.has(at)) read.set(at, shownOf(docs[stocksOf(at)], docs[sidesOf(at)])); const { all, broker } = read.get(at)!;
    for (const [who, o] of i.p.find(q => q.k === 'who')!.o.entries()) for (const f of i.f) for (const pick of f.pick ?? [undefined]) {
      const key = seriesKey(i, { f: f.k, p: { who, period }, ...(pick ? { pick: pick.v } : {}) }), style = BKEYS.indexOf(pick?.v as typeof BKEYS[number]), figure = pick ? (r: Shown) => r.style === style ? 0 : NaN : FIGURES[f.o!.fig!];
      // of a state: 0 days since it was on, and no day it last happened on
      for (const [b, m] of o.b ? broker : [['', all.get(o.s.who as string)!] as const]) out.push([b ? brokerKey(key, b) : key, pick ? 2 : 1, new Map(tickers.flatMap((t, k) => { const r = m.get(t), v = r ? figure(r) : NaN; return Number.isFinite(v) ? [[k, pick ? [v, NaN] : [v]] as [number, number[]]] : [] }))]) } }
  return out;
}
