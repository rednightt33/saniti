/* The Broker P&L page's files of an invented market, and what that page itself shows of them: every figure of pages.ts is compared with it. */
import zlib from 'node:zlib';
import { finishRow, fresh, sumSides, type SideLike } from '../../edge-bff/broker_pnl/src/model.ts';

const started = (day: string, at: string): string => at === 'ytd' ? `${day.slice(0, 4)}-01-02` : new Date(Date.parse(day) - ({ '1m': 30, '3m': 91, '6m': 182 } as Record<string, number>)[at] * 864e5).toISOString().slice(0, 10);
const PERIODS = ['1m', '3m', '6m', 'ytd'], SIDE = ['period_start', 'ticker', 'broker', 'investor_type', 'inv_lots', 'avg_cost', 'buy_lots', 'buy_value', 'sell_lots', 'sell_value', 'realized_value', 'dip_buy', 'dip_sell', 'rally_buy', 'rally_sell', 'net_value', 'last_close', 'status', 'behaviour', 'unrealized_value'];
const STOCK = ['ticker', 'investor_key', 'show_key', 'corr', 'up_share', 'net_value', 'traded_value', 'price_change', 'last_close', 'n_uw', 'n_pf', 'uw_loss', 'uw_cost', 'pf_gain', 'pf_cost', 'realized', 'nearest_cost', 'held_lots', 'held_cost', 'unrealized', 'sides'];
export type Shown = ReturnType<typeof finishRow>;
/** the page's own row of a stock: its sides under the Investor filter, or those of one broker */
export function shown(sides: readonly SideLike[], x: { t: string; last: number; tv: number; corr: number }, by: { typ?: 'D' | 'F'; broker?: string }): Shown {
  const F = { ...fresh(), typ: by.typ ?? 'all', brk: by.broker ? [`${by.broker}-D`, `${by.broker}-F`] : [] } as ReturnType<typeof fresh>; return finishRow({ t: x.t, name: '', sector: '', industry: null }, sumSides(sides, F).sums, { last: x.last, chg: NaN, tv: x.tv, corr: x.corr, upShare: NaN }, F);
}
/** the sides file's rows as the page reads them, by stock */
export function sidesOf(file: { columns: string[]; rows: any[][] }): Map<string, SideLike[]> {
  const at = Object.fromEntries(file.columns.map((c, k) => [c, k])), out = new Map<string, SideLike[]>(); for (const r of file.rows) { const v = (c: string) => r[at[c]], t = v('ticker'); let xs = out.get(t); if (!xs) out.set(t, xs = []); xs.push({ key: `${v('broker')}-${v('investor_type')}`, side: v('investor_type'), inv: v('inv_lots'), avg: v('avg_cost'), buyL: v('buy_lots'), sellL: v('sell_lots'), real: v('realized_value'), unreal: v('unrealized_value'), st: v('status'), beh: v('behaviour'), net: v('net_value') }) } return out;
}
export function pnlFiles(day: string, stocks: readonly string[], brokers: readonly string[], seed = 7, open?: string): Record<string, { as_of: string; columns: string[]; rows: any[][] }> {
  let s = seed; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 }, out: Record<string, { as_of: string; columns: string[]; rows: any[][] }> = {}, or = (x: number) => Number.isFinite(x) ? x : null;
  for (const at of PERIODS) {
    const rows: any[][] = [], sums: any[][] = []; stocks.forEach((t, k) => { const close = 200 + 50 * k; for (const b of brokers) for (const who of ['D', 'F']) { if (rnd() < .4) continue;
      // lots held or none, bought around the close or exactly at it (in profit by the page's rule)
      const lots = rnd() < .3 ? 0 : Math.round(rnd() * 9000), avg = lots ? rnd() < .1 ? close : Math.round(close * (.7 + rnd() * .6) * 1e4) / 1e4 : 0, un = Math.round(lots * 100 * (close - avg)), did = [0, 1, 2, 3].map(() => rnd() < .3 ? 0 : Math.round(rnd() * 5e9)), most = Math.max(...did), name = ['dipadd', 'dipsell', 'rallyadd', 'rallysell'][did.indexOf(most)];
      rows.push(['2026-01-01', t, b, who, lots, avg, did[0] + did[2], did[0] + did[2], did[1] + did[3], did[1] + did[3], Math.round((rnd() - .5) * 2e9), ...did, did[0] + did[2] - did[1] - did[3], close, !lots ? 'flat' : close < avg ? 'uw' : 'pf', name, un]) }
      const mine = sidesOf({ columns: SIDE, rows: rows.filter(r => r[1] === t) }).get(t) ?? [];
      for (const typ of [undefined, 'D', 'F'] as const) { const corr = typ ? Math.round((rnd() * 2 - 1) * 1e6) / 1e6 : 0, tv = 1e11 + k * 1e9, x = shown(mine, { t, last: close, tv, corr }, { typ }); for (const show of ['all', 'uw', 'pf']) sums.push([t, typ ?? 'all', show, corr, .5, x.netV, tv, 0, close, x.nUW, x.nPF, x.uwLoss, x.uwCost, x.pfGain, x.pfCost, show === 'all' ? x.realized : -1, or(x.nearest), show === 'all' ? x.hInv : 1, show === 'all' ? x.hCost : 1, show === 'all' ? x.unr : -1, mine.length]) } });
    out[`broker_pnl-stocks-${at}`] = { as_of: day, columns: STOCK, rows: sums }; out[`broker_pnl-sides-${at}`] = { as_of: day, columns: SIDE, rows, from: started(day, at) } as { as_of: string; columns: string[]; rows: any[][] };
  }
  // the page's own list of the corporate actions the broker data is not yet counted anew for: one decided, one open (`open`: the stock it is of)
  out['broker_pnl-meta'] = { as_of: day, columns: [], rows: [], basis: { columns: ['t', 'ex', 'type', 'factor', 'status', 'decided'], rows: [[stocks[0], day, 'BONUS_SHARE', 1, 'same', day], ...(open ? [[open, day, 'STOCK_SPLIT', null, 'pending', null]] : [])] } } as unknown as { as_of: string; columns: string[]; rows: any[][] };
  return out;
}
export const packed = (x: Record<string, unknown>): Record<string, Buffer> => Object.fromEntries(Object.entries(x).map(([n, d]) => [n, zlib.gzipSync(Buffer.from(JSON.stringify(d)))]));
