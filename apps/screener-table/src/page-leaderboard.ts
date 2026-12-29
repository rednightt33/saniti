/* The Leaderboard's figures for the Screener (page.ts; LEADERBOARD_FORMULAS.md sections 2.6, 3 and 5.6): how unusual five days of net buying are against the stock's own past year (`leaderboard-day`, its newest day alone),
   and its Nego and Cash deals (`leaderboard-nonreg-recent`: the deals of the last 60 broker days, so these figures have their last days). What the Screener had of that page already is not taken twice: the top brokers' score
   (FL24), institutions against retail (FL34), who holds the net buying (FL16, FL38), the days in a row (FL26), the share of Nego and Cash (FL30). */
import { DataError } from '../../edge-bff/backtest/src/core/datafile.ts';
import { nrFNet, nrPerStock, nrPrem, nrPx, nrStockSeries, ownAvgRatio } from '../../edge-bff/leaderboard/src/model.ts';
import type { NonReg, NRRow } from '../../edge-bff/leaderboard/src/types.ts';
import { KEEP } from './calc.ts';
import { seriesKey } from './keys.ts';
import { columnsOf, type Page, type Series } from './page.ts';

const DAY = 'leaderboard-day', DEALS = 'leaderboard-nonreg-recent', PAST = ['foreign_z5', 'foreign_pctl5', 'domestic_pctl5'], ROW = ['d', 't', 'board', 'value', 'price', 'close', 'prem_pct', 'fbuy', 'fsell'];
const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x) ? x : null, n0 = (x: number | null | undefined) => x ?? NaN;
interface Day { t: string[]; [k: string]: (number | string | null)[] }
/** the deals as the page's own functions take them */
function dealsOf(x: any): NonReg {
  const { rows } = columnsOf(DEALS, x, ROW), at = (b: 'nego' | 'cash') => new Map(Object.entries(x.daily[b] as Record<string, [number, number][]>).map(([t, xs]) => { const a = x.sessions.map(() => 0) as number[]; for (const [i, v] of xs) a[i] = v; return [t, a] }));
  return { sessions: x.sessions, from: x.from, notes: [], market: null, daily: { nego: at('nego'), cash: at('cash') }, rows: rows.map(([d, t, board, v, px, close, prem, fb, fs]): NRRow => ({ single: null, d: d as string, t: t as string, board: board as 'nego' | 'cash', v: num(v) ?? 0, px: num(px), close: num(close), prem: num(prem), fb: num(fb), fs: num(fs), buyers: [], sellers: [] })) };
}
export const leaderboard: Page = {
  day: 'broker', kind: 'broker',
  files: inds => inds.length ? [DAY, DEALS] : [],
  read(name, x) {
    const none = name === DAY ? ['t', ...PAST].filter(k => !Array.isArray(x?.stocks?.[k])) : [...['sessions'].filter(k => !Array.isArray(x?.[k])), ...['nego', 'cash'].filter(b => !x?.daily?.[b])]; if (none.length) throw new DataError('DATA_INTEGRITY', `${name} lacks ${none.join(', ')}.`, name);
    return name === DAY ? Object.fromEntries(['t', ...PAST].map(k => [k, x.stocks[k]])) : dealsOf(x);
  },
  series(inds, docs, tickers) {
    const day = docs[DAY] as Day | undefined, deals = docs[DEALS] as NonReg | undefined, row = new Map(day?.t.map((t, k) => [t, k])), out: Series[] = [], E = (deals?.sessions.length ?? 0) - 1, by = new Map<string, NRRow[]>(); for (const r of deals?.rows ?? []) { const xs = by.get(r.d); if (xs) xs.push(r); else by.set(r.d, [r]) }
    const all = <T>(f: (t: string) => number[]): Series[2] => new Map(tickers.flatMap((t, k) => { const v = f(t); return v.some(x => !Number.isNaN(x)) ? [[k, v] as [number, number[]]] : [] })), days = Array.from({ length: KEEP }, (_, d) => d), past = (k: string, t: string) => { const i = row.get(t); return i === undefined ? NaN : n0(num(day![k][i])) };
    // the days whose whole window lies in the deals there are
    const first = deals ? deals.sessions.findIndex(d => d >= deals.from) : 0, windows = new Map<string, ReturnType<typeof nrPerStock>[]>(), daily = new Map<string, Map<string, number[]>>();
    const summed = (board: 'nego' | 'cash', n: number) => { const k = `${board} ${n}`; let x = windows.get(k); if (!x) windows.set(k, x = days.filter(d => E - d - n + 1 >= first).map(d => nrPerStock(deals!.sessions.slice(E - d - n + 1, E - d + 1).flatMap(s => by.get(s) ?? []).filter(r => r.board === board)))); return x };
    const line = (board: 'nego' | 'cash') => { let x = daily.get(board); if (!x) daily.set(board, x = nrStockSeries(deals!, tickers, board)); return x };
    for (const i of inds) for (const p of i.p.reduce((xs: Record<string, number>[], q) => xs.flatMap(x => q.o.map((_, n) => ({ ...x, [q.k]: n }))), [{}])) for (const f of i.f) {
      const key = seriesKey(i, { f: f.k, p }), fig = f.o!.fig!, set = Object.assign({}, ...i.p.map(q => q.o[p[q.k]].s)) as { who?: 'F' | 'D'; board?: 'nego' | 'cash'; n?: number };
      // the page shows the domestic side's distance as the foreign one's turned round, its place among the past days as a figure of its own
      if (fig === 'z' || fig === 'place') { out.push([key, 1, !day ? new Map() : all(t => [fig === 'place' ? past(set.who === 'D' ? 'domestic_pctl5' : 'foreign_pctl5', t) : (set.who === 'D' ? -1 : 1) * past('foreign_z5', t)])]); continue }
      if (!deals || !day) { out.push([key, KEEP, new Map()]); continue } const xs = summed(set.board!, set.n!), usual = fig === 'usual' ? line(set.board!) : null;
      // a stock without a deal in the window traded nothing there: its value and what foreigners took are 0, its price is none
      out.push([key, KEEP, all(t => days.map(d => { if (!row.has(t) || !xs[d]) return NaN; const o = xs[d].get(t); return fig === 'usual' ? n0(ownAvgRatio(usual!.get(t)!, E - d, set.n!, 0)) : fig === 'value' ? o?.v ?? 0 : fig === 'foreign' ? o ? n0(nrFNet(o)) : 0 : !o ? NaN : n0(fig === 'premium' ? nrPrem(o) : nrPx(o)) }))]);
    }
    return out;
  },
};
