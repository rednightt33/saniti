/* EXEC-ALPHA-STOCHASTIC, UD253 A (asked as UD236): reads the TradingView parity fixture (tradingview/antm_alpha_2026-12-14.json: the
   user's Pine scripts run on TradingView, IDX:ANTM 1D) and lines a formula's outputs up with it, bar by bar. The bars are
   the last 650 TradingView served; each run holds its last 100 bars, the last of them still forming and left out. */
import fixture from './antm_alpha_2026-12-14.json';

export interface TvRun { pine: string; params: Record<string, unknown>; flags: number[]; [k: string]: unknown }
export interface TvFixture { symbol: string; bars: { c: number[]; h: number[]; l: number[] }; runs: Record<string, TvRun>; flag_bits: Record<string, string[]> }
export const tv = fixture as unknown as TvFixture;
export const tvBars = () => { const { c, h, l } = tv.bars; return { O: c, H: h, L: l, C: c, V: c.map(() => 1), T: c.map((_, i) => String(i)) } };
/** the closed bars of a run: [index in the run, index in the bars] */
export function closedBars(run: TvRun): [number, number][] {
  const m = run.flags.length, n = tv.bars.c.length;
  return Array.from({ length: m - 1 }, (_, j) => [j, n - m + j]);
}
/** a bit mask of 0/1 outputs at bar i, bits in the order given */
export const mask = (out: Record<string, (number | null)[]>, keys: string[], i: number) => keys.reduce((s, k, b) => s + (out[k][i] ? 1 << b : 0), 0);
