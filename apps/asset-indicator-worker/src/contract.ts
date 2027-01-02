/* What the outputs of a contract's indicators are, in words and by kind: data alone, no formula, so that a reader of the names (the AI chat beside a coin's chart, apps/screener-table/src/coin.ts) loads nothing else. catalog.ts reads them for the
   sheet; tests/catalog.test.ts fails when an output of the registry has no entry. */
import type { Kind } from './catalog.ts';

/** a contract's outputs in words; null: it only drives the drawing, or repeats another output */
export type Said = Record<string, [string, Kind] | null>;
export const DRAWING: Said = { up: null, lo: null, mid: null, bar: null, hit: null, tone: null, st: null, px: null };
/** the Terminal's other views of the same two amounts (EXEC UD1172): the imbalance is the buyers' part told from 0, the net is the delta of CVD Futures and CVD Spot, the rest colours the bars. Not told a second time */
const TAKER_VIEWS = { imb: null, net: null, net_v: null, money: null, size: null, mtone: null, ntone: null, dot: null, score: null };
export const CONTRACT: Record<string, Said> = {
  dv_cvd_futures: { cvd: ['CVD, futures (coins)', 'running'], delta: ['Taker buy minus sell, futures (coins)', 'figure'] },
  dv_cvd_spot: { cvd: ['CVD, spot (coins)', 'running'], delta: ['Taker buy minus sell, spot (coins)', 'figure'] },
  dv_open_interest: { oi: ['Open interest (coins)', 'figure'], change: ['Open interest, change over 12 candles (%)', 'figure'] },
  dv_funding: { rate: ['Running funding rate (% a year)', 'figure'], paid: ['Last paid funding rate (% a year)', 'figure'] },
  dv_liquidations: { short: ['Shorts liquidated (USDT)', 'figure'], long: ['Longs liquidated (USDT, written below zero)', 'figure'], bar_s: ['Unusually many shorts liquidated', 'flag'], bar_l: ['Unusually many longs liquidated', 'flag'] },
  dv_long_short: { ls: ['Accounts that are long (%)', 'figure'] },
  dv_short_interest: { short: ['Accounts that are short (%)', 'figure'] },
  dv_ls_zscore: { z: ['Long/short ratio, distance from its 30-day mean (standard deviations)', 'figure'], ls: ['Long accounts per short account', 'figure'], mean: null },
  dv_ls_top: { all: null, top: ['Top traders\' positions, long (%), a day late', 'figure'] },
  dv_oi_flow: { xl: ['Longs opened (% of open interest)', 'figure'], xs: ['Shorts opened (% of open interest)', 'figure'], yl: ['Longs closed (% of open interest, written below zero)', 'figure'], ys: ['Shorts closed (% of open interest, written below zero)', 'figure'], open_l: null, open_s: null, close_l: null, close_s: null },
  dv_trap: { trap_l: ['Longs of 3 days now at a loss (USDT, written below zero)', 'figure'], trap_s: ['Shorts of 3 days now at a loss (USDT)', 'figure'], big_l: ['Unusually many longs at a loss', 'flag'], big_s: ['Unusually many shorts at a loss', 'flag'], in_l: ['Average entry of the longs of 3 days', 'line'], in_s: ['Average entry of the shorts of 3 days', 'line'], share: ['Longs\' part of all that is at a loss, points from half', 'figure'], ratio: null },      // the two sides against each other: said by trap_l and trap_s already
  dv_inventory: {}, dv_inventory_price: {},                  // a running count from a candle the chart chooses
  dv_liq_levels: {},                                         // prices, not a figure per candle
  dv_entry: {},                                              // counted over a period, not per candle: sheet.ts `entries`
  dv_taker_futures: { pct: ['Buyers\' part of the taker volume, futures (%)', 'figure'], big_b: ['Buyers unusually strong, futures', 'flag'], big_s: ['Sellers unusually strong, futures', 'flag'], share: null, buy: null, sell: null, ...TAKER_VIEWS },
  dv_taker_spot: { pct: ['Buyers\' part of the taker volume, spot (%)', 'figure'], big_b: ['Buyers unusually strong, spot', 'flag'], big_s: ['Sellers unusually strong, spot', 'flag'], share: null, buy: null, sell: null, ...TAKER_VIEWS },
  dv_strength: { fut: ['How lopsided the takers are, futures (times the usual, above zero: buyers)', 'figure'], spot: ['How lopsided the takers are, spot (times the usual, above zero: buyers)', 'figure'], up_s: null, up_f: null, dn_s: null, dn_f: null, pf: null, ps: null },
  dv_absorption: { took_l: ['Selling absorbed (USDT)', 'figure'], took_s: ['Buying absorbed (USDT, written below zero)', 'figure'], big: ['A large flow the price did not follow', 'flag'], net: ['Net taker flow, futures (USDT)', 'figure'], ret: null, usual: null, flow: null, part: null, effort: null /* the Terminal's view of all the flow (EXEC UD1184): the net again, and how much of it was held */ },
  dv_exhaustion: {},                                         // a count of signs that stand here by themselves (flow, absorption, open interest, liquidations, funding): not told a second time, to the AI traders nor to the AI chat over a coin
  dv_breakout: {},                                           // the same: a count of figures that stand here by themselves, on the candle that closes beyond a level
  dv_bubbles: {},                                            // the large ones of dv_absorption, drawn on the price
};
/** where the line of a chart stands for the output a sheet gives, where that is counted otherwise than what is drawn: a part in percent is even at 50, not at the 0 of the points from half or the 1 of longs per short (audit 2026-12-30: "crossed above 0" of a part of 90%) */
export const EVEN: Record<string, number[]> = { dv_taker_futures: [50], dv_taker_spot: [50], dv_long_short: [50] };
/** outputs of a file that comes a day later (terminal/src/data/derivativeRows.ts FROM_FILE: what the live candles do not give either) */
export const LATE = new Set(['dv_ls_top.top']);
