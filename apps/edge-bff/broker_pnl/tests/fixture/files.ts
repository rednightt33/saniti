/* EXEC-BROKER-PNL P6, tests only: the publisher's files (verification/broker_pnl/CONTRACT.md section 3) and terminal-api's
   aggregate and custom answers (section 5), built from the made-up stock answers of make.mjs with the page's own walk
   (src/model.ts, the walk of section 4). The unit tests check that walk against hand-computed numbers and the
   prototype's compute() (tests/proto.mjs); here it stands in for the server's SQL, so the fixture build shows what the
   real files would. */
import * as M from '../../src/model.ts';
import type { AggregateAsk, Columnar, CustomAnswer, Meta, ReturnsFile, StockBundle } from '../../src/types.ts';
// @ts-ignore: a plain module of the tests
import { AS_OF, BROKERS, STOCKS, makeBundles, stocksOf } from './make.mjs';

export const STOCK_COLS = ['ticker', 'investor_key', 'show_key', 'corr', 'up_share', 'net_value', 'traded_value', 'price_change', 'last_close', 'n_uw', 'n_pf', 'uw_loss', 'uw_cost', 'pf_gain', 'pf_cost', 'realized', 'nearest_cost', 'loss_d', 'loss_f', 'gain_d', 'gain_f', 'held_lots', 'held_cost', 'unrealized', 'group_net_lots'];
export const SIDE_COLS = ['period_start', 'ticker', 'broker', 'investor_type', 'inv_lots', 'avg_cost', 'buy_lots', 'buy_value', 'sell_lots', 'sell_value', 'realized_value', 'dip_buy', 'dip_sell', 'rally_buy', 'rally_sell', 'net_value', 'last_close', 'status', 'behaviour', 'unrealized_value'];
const LEN: Record<string, number> = { '20D': 20, '1M': 21, '3M': 63, '6M': 126 };

/** the meta as the publisher writes it since UD129: no price date (the returns file's) */
export function makeMeta(bundles: Record<string, StockBundle>, stocks: string[][] = STOCKS): Meta {
  const sessions = (bundles[STOCKS[0][0]] as StockBundle).price.d.filter(d => d <= AS_OF), n = sessions.length;
  const ytd = sessions.findIndex(d => d.slice(0, 4) === AS_OF.slice(0, 4));
  const periods = M.PRESETS.map(key => { const s0 = key === 'YTD' ? ytd : n - LEN[key]; return { key, from: sessions[s0], sessions: n - s0 } });
  return { schema_version: 1, as_of: AS_OF, periods, sessions, stocks: stocks.map(([t, name, sector, industry]) => ({ t, name, sector, industry })), brokers: [...BROKERS], notes: null,
    // UD162: names and classes by position (the last broker without a profile: its code, no class)
    // UD165 b: every broker-side has data in every period but XA Foreign and both sides of XJ
    period_sides: Object.fromEntries(periods.map(p => [p.key, BROKERS.flatMap(b => [`${b}-D`, `${b}-F`]).filter(k => k !== 'XA-F' && !k.startsWith('XJ-'))])),
    broker_profile: { name: BROKERS.map((b, i) => (i === BROKERS.length - 1 ? null : `${b} Sekuritas`)), cls: BROKERS.map((_, i) => (i === BROKERS.length - 1 ? null : ['inst', 'ret', 'mixed', 'niche'][i % 4])) },
    lists: makeLists(stocks.map(x => x[0])), basis: makeBasis(bundles, sessions) } as Meta;
}
/** broker_pnl-meta `basis` (the publisher's basis decisions): the stocks' own (their stock answers' blocks) and two made-up
    open ones (check C1207-G04): DDDD's bonus share pending, its ex date inside 3M and before 20D; HHHH's rights issue
    unresolved, before every period but YTD and 6M */
export function makeBasis(bundles: Record<string, StockBundle>, sessions: string[]) {
  const rows: unknown[][] = [], n = sessions.length;
  for (const t of Object.keys(bundles).sort()) { const b = bundles[t].basis as any; if (b) b.ex.forEach((ex: string, k: number) => rows.push([t, ex, b.type[k], b.factor[k], b.status[k], b.decided?.[k] ?? null])) }
  rows.push(['DDDD', sessions[n - 40], 'BONUS_SHARE', 1, 'pending', null], ['HHHH', sessions[n - 100], 'RIGHT_ISSUE', 1, 'unresolved', sessions[n - 80]]);
  return { columns: ['t', 'ex', 'type', 'factor', 'status', 'decided'], rows };
}
/** broker_pnl-meta `lists` (the publisher's index lists): three made-up memberships of the fixture's stocks (the names are
    the IDX lists' kind of name; the members are invented), one list as of an older round */
export function makeLists(tickers: string[]) {
  const pick = (f: (i: number) => boolean) => tickers.filter((_, i) => f(i));
  return { as_of: LISTS_AS_OF, columns: ['code', 'name', 'as_of', 'tickers'], rows: [
    ['LQ45', 'LQ45', LISTS_AS_OF, pick(i => i < 8 || (i >= 12 && i % 7 === 0))],
    ['IDX30', 'IDX30', LISTS_AS_OF, pick(i => i < 4)],
    ['KOMPAS100', 'Kompas 100', '2026-11-21', pick(i => i < 11 || (i >= 12 && i % 3 === 0))],
  ] };
}
export const LISTS_AS_OF = '2026-11-28';
/** the publisher's horizons (apps/terminal-publisher/broker_pnl.py RETURNS), here only to make the made-up file: the
    page reads them from the file and names none */
export const FIXTURE_RETURNS: [string, number | null][] = [['1W', 5], ['1M', 21], ['3M', 63], ['YTD', null]];
/** broker_pnl-returns as the publisher writes it (returns_read): per stock its last close on or before the newest price
    date over its last close on or before each horizon's start, minus 1 (null without one) */
export function makeReturns(bundles: Record<string, StockBundle>, broker: string, horizons = FIXTURE_RETURNS): ReturnsFile {
  const dates = (bundles[STOCKS[0][0]] as StockBundle).price.d, end = dates[dates.length - 1];
  const hz = horizons.map(([key, n]) => ({ key, sessions: n, column: `r_${key.toLowerCase()}`,
    from: n == null ? dates.filter(d => d < `${end.slice(0, 4)}-01-01`).at(-1) ?? null : dates[dates.length - 1 - n] ?? null }));
  const closeAt = (b: StockBundle, d: string | null) => { if (!d) return NaN; let c = NaN; b.price.d.forEach((x, k) => { if (x <= d) c = b.price.c[k] }); return c };
  const rows = Object.keys(bundles).sort().map(t => { const b = bundles[t], c = closeAt(b, end); return [t, c, ...hz.map(h => { const s = closeAt(b, h.from); return M.fin(s) && s ? r6(c / s - 1) : null })] });
  return { schema_version: 1, as_of: end, prices_through: end, broker_through: broker, horizons: hz, columns: ['ticker', 'close', ...hz.map(h => h.column)], rows,
    notes: [`Broker data to ${broker}, prices to ${end}: the price returns (${horizons.map(h => h[0]).join(', ')}) end on ${end}, every other figure on the broker date.`] };
}
const r6 = (v: number) => (M.fin(v) ? Math.round(v * 1e6) / 1e6 : null), r0 = (v: number) => (M.fin(v) ? Math.round(v) : null), r2 = (v: number) => (M.fin(v) ? Math.round(v * 100) / 100 : null);
function stockRow(t: string, inv: string, show: string, r: M.Row): unknown[] {
  return [t, inv, show, r6(r.corr), r6(r.upShare), r0(r.netV), r0(r.tv), r6(r.chg), r2(r.last), r.nUW, r.nPF, r0(r.uwLoss), r0(r.uwCost), r0(r.pfGain), r0(r.pfCost), r0(r.realized),
    M.fin(r.nearest) ? r2(r.nearest) : null, r0(r.lossD), r0(r.lossF), r0(r.gainD), r0(r.gainF), r.hInv, r2(r.hCost), r0(r.unr), r.netL];
}
const infoOf = (u: M.Universe, t: string) => u.info.get(t) as M.StockInfo;
export interface Built { meta: Meta; u: M.Universe; preps: Record<string, M.StockPrep>; bundles: Record<string, StockBundle>; files: Record<string, unknown> }
export function build(opts: { site?: 'beta' | 'live'; from?: string; extra?: number } = {}): Built {
  const bundles = makeBundles(opts) as Record<string, StockBundle>, all = makeBundles({ extra: opts.extra }) as Record<string, StockBundle>;
  const meta = makeMeta(all, stocksOf(opts.extra ?? 0)), u = M.universe(meta), preps: Record<string, M.StockPrep> = {};
  for (const t of Object.keys(all)) preps[t] = M.prepareStock(all[t], meta.as_of, meta.sessions);
  const files: Record<string, unknown> = { 'broker_pnl-meta': meta, 'broker_pnl-returns': makeReturns(all, meta.as_of) };
  for (const p of meta.periods) {
    const rows: unknown[][] = [], sides: unknown[][] = [];
    for (const t of Object.keys(preps)) {
      const prep = preps[t], rg = M.rangeOf(prep.dates, p.from, meta.as_of); if (!rg) continue;
      for (const inv of ['all', 'D', 'F']) for (const show of ['all', 'uw', 'pf']) {
        const F = { ...M.fresh(), typ: inv as any, st: show as any };
        rows.push(stockRow(t, inv, show, M.computeStock(prep, infoOf(u, t), rg.s0, rg.E, F).row));
      }
      for (const s of prep.sides) { const x = M.walk(t, s, prep.close, rg.s0, rg.E); if (x) sides.push(sideRow(p.from, x, prep.close[rg.E - 1])) }
    }
    files[`broker_pnl-stocks-${p.key.toLowerCase()}`] = { schema_version: 1, as_of: meta.as_of, period: p.key, from: p.from, columns: STOCK_COLS, rows };
    files[`broker_pnl-sides-${p.key.toLowerCase()}`] = { schema_version: 1, as_of: meta.as_of, period: p.key, from: p.from, columns: SIDE_COLS, rows: sides };
  }
  return { meta, u, preps, bundles, files };
}
function sideRow(from: string, x: M.Pos, last: number): unknown[] {
  return [from, x.t, x.code, x.side, x.inv, r6(x.avg), x.buyL, r0(x.buyV), x.sellL, r0(x.sellV), r0(x.real), r0(x.bv.dipadd), r0(x.bv.dipsell), r0(x.bv.rallyadd), r0(x.bv.rallysell), r0(x.net), last, x.st, x.beh, r0(x.unreal)];
}
/** terminal-api's aggregate of one filter (feature_09_aggregate), from the same walk */
export function aggregate(b: Built, ask: AggregateAsk): Columnar {
  const p = b.meta.periods.find(x => x.key === ask.period) as Meta['periods'][0], rows: unknown[][] = [];
  const F = { ...M.fresh(), typ: ask.investor as any, st: ask.show as any, beh: ask.behaviour as any, brk: ask.brokers };
  for (const t of Object.keys(b.preps)) {
    const prep = b.preps[t], rg = M.rangeOf(prep.dates, p.from, b.meta.as_of); if (!rg) continue;
    rows.push(stockRow(t, ask.investor, ask.show, M.computeStock(prep, infoOf(b.u, t), rg.s0, rg.E, F).row));
  }
  return { columns: STOCK_COLS, rows };
}
/** terminal-api's custom answer (feature_09_positions for every stock, with each stock's closes and traded values) */
export function custom(b: Built, from: string, to: string): CustomAnswer {
  const sessions = b.meta.sessions.filter(d => d >= from && d <= to), rows: unknown[][] = [], stocks: unknown[][] = [];
  for (const t of Object.keys(b.preps)) {
    const prep = b.preps[t], rg = M.rangeOf(prep.dates, from, to); if (!rg) continue;
    for (const s of prep.sides) { const x = M.walk(t, s, prep.close, rg.s0, rg.E, true); if (x) rows.push([...sideRow(from, x, prep.close[rg.E - 1]), Array.from(x.gnet as Float64Array, v => r0(v))]) }
    stocks.push([t, prep.close[rg.s0 - 1], prep.close[rg.E - 1], Array.from(prep.close.subarray(rg.s0, rg.E)), Array.from(prep.tv.subarray(rg.s0, rg.E), v => r0(v))]);
  }
  return { from, to, sessions, columns: [...SIDE_COLS, 'daily_net_value'], rows, stocks: { columns: ['ticker', 'prev_close', 'last_close', 'close', 'traded_value'], rows: stocks } };
}
