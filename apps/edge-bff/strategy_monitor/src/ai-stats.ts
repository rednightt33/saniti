/* What the tests on past candles gave, for the list of strategies and ideas: a test is several rules on several coins, so its label says of how many it passed, and the filter on statistics (the user
   2026-12-30: "filter win rate, samples, dan lain-lain statistik") asks a strategy by its rule on the coins it runs on, an idea by one rule on one coin that meets all that is asked. */
import type { AiStrategy, AiTest } from './ai-types.ts';

/** trades, % won, % a trade after costs, whether it met the owner's four figures, % a trade without the signal, the lower end of the 90% interval of its average (none: a test from before 31 Dec 2026) */
export type Cell = [number, number | null, number | null, 0 | 1, number | null, number | null];
type Figures = Record<string, number | null>;
export const cellsOf = (e: AiTest) => (e.grid ?? []).flatMap(([rule, on]) => on.flatMap((c, i) => c ? [{ rule, ticker: e.tickers[i]!, c }] : []));
export const tradesOf = (e: AiTest) => cellsOf(e).reduce((a, { c }) => a + c[0], 0);
/** the coins some rule of it passed on */
export const passedOn = (e: AiTest) => [...new Set(cellsOf(e).filter(({ c }) => c[3]).map(q => q.ticker))];
/** a rule over all its coins together */
export const wholeOf = (on: readonly (Cell | 0)[]) => { const C = on.filter((c): c is Cell => !!c && c[0] > 0), n = C.reduce((a, c) => a + c[0], 0), mean = (k: 1 | 2) => n ? C.reduce((a, c) => a + c[0] * (c[k] ?? 0), 0) / n : null; return { trades: n, won: mean(1), net: mean(2) } };
/** the newest test of the rule a strategy uses, on its coins; none: it stands on no test, or its rule was not tried on them */
export const statsOf = (s: AiStrategy) => { const x = s.own?.[0]; return x && x.trades > 0 ? x : null };

export interface Stat { key: string; word: string; short: string; unit: '' | '%' | 'coins'; example: string; step: string }
export const STATS: Stat[] = [
  { key: 'trades', word: 'Trades tested', short: 'Trades tested', unit: '', example: '30', step: '10' }, { key: 'won', word: 'Win rate', short: 'Win rate', unit: '%', example: '50', step: '1' },
  { key: 'net', word: 'Average a trade', short: 'Average', unit: '%', example: '0.5', step: '0.1' }, { key: 'edge', word: 'Beats no signal by', short: 'Beats no signal', unit: '%', example: '0.3', step: '0.1' },
  { key: 'low', word: 'Lower end of the average', short: 'Lower end', unit: '%', example: '0', step: '0.1' }, { key: 'passed', word: 'Passed on', short: 'Passed on', unit: 'coins', example: '1', step: '1' }];
export interface Asked extends Stat { least: number }
/** what is filled in, as numbers; a field that holds none is not asked */
export const askedOf = (f: Record<string, string>): Asked[] => STATS.flatMap(q => { const v = f[q.key]?.trim(); return v && Number.isFinite(+v) ? [{ ...q, least: +v }] : [] });
const edge = (net: number | null | undefined, none: number | null | undefined) => net == null || none == null ? null : net - none;
// a figure that is not known meets nothing that is asked of it
const meets = (x: Figures, A: readonly Asked[]) => A.every(q => x[q.key] != null && x[q.key]! >= q.least);
export const strategyFits = (s: AiStrategy, A: readonly Asked[]): boolean => { if (!A.length) return true; const x = statsOf(s); return !!x && meets({ trades: x.trades, won: x.win_rate_pct, net: x.average_net_pct, edge: edge(x.average_net_pct, x.without_signal_pct), low: x.ci_low_pct ?? null, passed: x.passed ?? null }, A) };
export const testFits = (e: AiTest, A: readonly Asked[]): boolean => { const of = A.filter(q => q.key !== 'passed'), P = A.find(q => q.key === 'passed');
  return (!P || passedOn(e).length >= P.least) && (!of.length || cellsOf(e).some(({ c }) => meets({ trades: c[0], won: c[1], net: c[2], edge: edge(c[2], c[4]), low: c[5] }, of))) };
