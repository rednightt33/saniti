/* EXEC-INDICATOR-BOARD stage 3 (the agreed mockup v17): what a column of the Indicators tab is, and its settings in words. A column's settings are every ticker's; `own` holds the tickers
   with settings of their own ("Setting for specific coin"). Which settings there are, their first values and what they mean is the Terminal's (terminal/src/app/lab/board). */
import { defaultsOf, DIRECTED, DISTANCES, type Figure, figuresOf, isContract, LEVELLED, type Params, rowOf, SIGNALS } from '../../../terminal/src/app/lab/board/columns.ts';
import { banded, middleOf, type Side } from '../../../terminal/src/app/lab/board/cell.ts';
import { BANDS } from '../../../terminal/src/app/lab/deriv/formulas.ts';

export type Ink = 'g' | 'r' | 'a' | 'v';
/** another indicator that has to be extreme at the same time: the highest or lowest of its last candles, `n` its percentile */
export interface Also { key: string; k: string; tf: string; side: 'high' | 'low'; n: number }
/** how a cell writes its figure (the user 2026-12-30: "display as a raw value. Display as current standard deviation berapa, ... percentile, display as ratio 1, sekian x if applicable") */
export type Form = 'value' | 'sd' | 'pct' | 'ratio';
export interface Rule { p: Params; side: Side; /** the colours of its two sides */ up: Ink; down: Ink; also: Also[]; /** how many candles back an extreme still counts */ keep: number; /** '': the first form (formOf) */ as: Form | '' }
export interface Column extends Rule { u: string; key: string; /** the figure (columns.ts figuresOf) */ k: string; tf: string; /** the tickers it is shown for; null: every one */ only: string[] | null; own: Record<string, Rule> }
export const TFS = ['5m', '15m', '1h', '4h', '1D'], KEEP = 3;
/** how many candles a chart opens with */
export const HOME = 80;

/** what a column shows, the same for every ticker; every other setting can be a ticker's own */
export const VIEW = new Set(['show', 'plot', 'unit', 'per', 'legend']);
export type Kind = 'percentile' | 'deviation' | 'average' | 'off' | 'flow' | 'usual' | 'levels' | 'signal' | 'count' | 'bands';
/** by what a column is extreme with these settings; `average` and `off` colour nothing */
export function kindOf(key: string, p: Params): Kind {
  if (SIGNALS.has(key)) return 'signal'; if (LEVELLED.has(key) || key === 'alpha_stochastic') return 'levels'; if (key === 'dv_ls_zscore') return 'usual'; if (key === 'dv_exhaustion') return 'count';
  return p.ref === 'Percentile' ? 'percentile' : p.ref === 'Standard deviation' ? 'deviation' : p.ref === 'Average' ? 'average' : p.ref === BANDS ? 'bands' : key === 'dv_absorption' ? 'flow' : 'off';
}
export const coloured = (c: Pick<Column, 'key' | 'p'>) => !['average', 'off'].includes(kindOf(c.key, c.p));
export const figureOf = (c: Pick<Column, 'key' | 'k' | 'p'>): Figure => { const L = figuresOf(c.key, c.p); return L.find(f => f.k === c.k) ?? L[0] };
/** extreme on two sides, not a size alone */
export const twoSided = (c: Pick<Column, 'key' | 'k' | 'p'>) => !figureOf(c).one;
export const signal = (c: Pick<Column, 'key'>) => SIGNALS.has(c.key), yesNo = (c: Pick<Column, 'key'>) => signal(c) && c.key !== 'alpha_extract';

/** the forms a column's figure can be written in; how many times its limit only where it has one. Y and N, BULL and BEAR are words */
export const formsOf = (c: Pick<Column, 'key' | 'k' | 'p'>): Form[] => signal(c) ? [] : ['value', 'sd', 'pct', ...(banded(c.key, figureOf(c).k, c.p) ? ['ratio' as const] : [])];
/** the form it is written in: the one chosen while the column has it, else how many times its limit, else the figure */
export const formOf = (c: Pick<Column, 'key' | 'k' | 'p' | 'as'>): Form => { const L = formsOf(c); return c.as && L.includes(c.as) ? c.as : L.includes('ratio') ? 'ratio' : 'value' };
export const FORMS: Record<Form, [string, string]> = { value: ['Value', 'The figure itself'], sd: ['SD', 'How many standard deviations it is from its average'], pct: ['Percentile', 'P97: higher than 97% of its last candles'], ratio: ['Ratio', '1× is on the reference line, 2× is twice as far out'] };
/** the candles a figure is held against: those of its Reference line, else 300 */
export const spanOf = (c: Pick<Column, 'p'>): number => Math.max(5, Math.floor(+c.p.ref_len || 300));

/** names where a choice changes what the figure is, and short ones */
const NAME: Record<string, string> = { 'dv_cvd_futures.Cumulative': 'CVD Futures, total', 'dv_cvd_spot.Cumulative': 'CVD Spot, total', 'dv_funding.Paid rate': 'Funding Paid', 'dv_long_short.Long %': 'Long Accounts', 'dv_long_short.Short %': 'Short Accounts, all', 'dv_long_short.Ratio': 'Long/Short Ratio', 'dv_trap.Long ÷ short': 'Long ÷ Short Trap', 'dv_taker_futures.Flow share': 'Futures Flow Share', 'dv_taker_spot.Flow share': 'Spot Flow Share' };
export const nameOf = (c: Pick<Column, 'key' | 'k' | 'p'>) => NAME[`${c.key}.${c.p.show}`] ?? figureOf(c).name;

const LONGS = new Set(['long', 'buy', 'open_l', 'trap_l', 'took_l']);
/** green for what is high, longs or oversold, red for the rest, as the Terminal: a technical figure stretched up is its Overbought. A break up and BULL are green */
export function inksOf(c: Pick<Column, 'key' | 'k' | 'p'>): { up: Ink; down: Ink } {
  if (['alpha_volatile', 'alpha_stochastic', 'rsi', 'stochastic', 'ema'].includes(c.key) || c.key === 'alpha_price_structure_v2' && c.p.show === 'Support') return { up: 'r', down: 'g' };
  if (c.key === 'dv_exhaustion') return { up: figureOf(c).k === 'sell' ? 'g' : 'r', down: 'r' };      // sellers who run out are green, as in its pane
  return { up: figureOf(c).one && !LONGS.has(figureOf(c).k) ? 'r' : 'g', down: 'r' };
}
/** a name of its own for a column, on every device a person has open (store.ts) */
const fresh = () => `c${Math.random().toString(36).slice(2, 10)}`;
export function column(key: string, k: string, tf: string, p: Params = {}, only: string[] | null = null): Column {
  const c = { key, k, tf, only, p: { ...defaultsOf(key), ...p }, side: 'both' as Side, also: [], keep: KEEP, as: '' as const, own: {}, u: fresh() }; c.k = figureOf(c).k; return { ...c, ...inksOf(c) };
}
/** changes a column's setting. What it shows decides its figure and its colours too, also those of a ticker with settings of its own, unless they were chosen by hand */
export function setParam(c: Column, k: string, v: unknown): void {
  const was = inksOf(c); c.p = { ...c.p, [k]: v }; if (!VIEW.has(k)) return; c.k = figureOf(c).k; const now = inksOf(c); for (const r of [c, ...Object.values(c.own)]) if (r.up === was.up && r.down === was.down) Object.assign(r, now);
}
const ownPart = (p: Params): Params => Object.fromEntries(Object.entries(p).filter(([k]) => !VIEW.has(k)));
/** a ticker's settings as they begin: the column's */
export const ownOf = (c: Column): Rule => structuredClone({ p: ownPart(c.p), side: c.side, up: c.up, down: c.down, also: c.also, keep: c.keep, as: c.as });
export const ruleOf = (c: Column, ticker: string): Column => { const o = c.own[ticker]; return o ? { ...c, ...o, p: { ...c.p, ...o.p } } : c };
/** the first columns of the table (the user 2026-12-29: the futures ones, then "Price Structure V2, edge volatility, edge price action, alpha extract, edge stochastic ... EMA, across time frame. Stochastic, RSI") */
export const FIRST = (): Column[] => ([['dv_absorption', 'took_l', '5m'], ['dv_liquidations', 'short', '15m'], ['dv_liquidations', 'long', '15m'], ['dv_trap', 'share', '15m', { show: 'Long %', days: 2 }], ['dv_short_interest', 'short', '1h'], ['dv_funding', 'rate', '1h'], ['dv_open_interest', 'change', '1h', { show: 'Change %' }],
  ['alpha_price_structure_v2', 'away', '1h'], ['alpha_volatile', 'signal', '1h'], ['price_action_buy', 'signal', '1h'], ['alpha_extract', 'signal', '1h'], ['alpha_stochastic', 'wt1', '1h'], ['stochastic', 'k', '1h'], ['rsi', 'rsi', '1h'], ['ema', 'away', '15m'], ['ema', 'away', '1h'], ['ema', 'away', '4h']] as [string, string, string, Params?][]).map((a, i) => ({ ...column(...a), u: `f${i + 1}` }));

/* ---- the settings in words: short under a title, whole in a sentence ---- */
const nth = (n: number) => { const a = Math.abs(n), t = a % 100, u = a % 10; return n + (Number.isInteger(a) ? t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][u] ?? 'th' : 'th') }, rest = (n: number) => +(100 - n).toFixed(2);
const levels = (c: Pick<Column, 'key' | 'p'>): [number, number] => LEVELLED.has(c.key) ? [+c.p.under, +c.p.over] : [+c.p.os_level, +c.p.ob_level], ARROW: Record<string, string> = { Up: '▲', Down: '▼', Both: '▲▼' };
/** the limit under a column's title; `narrow`: as short as it can be said */
export function limitText(c: Pick<Column, 'key' | 'p'>, narrow = false): string {
  const p = c.p, pct = narrow ? 'P' : 'Pct ', [a, b] = levels(c);
  switch (kindOf(c.key, p)) { case 'percentile': return pct + p.ref_pct; case 'deviation': return `${p.ref_sd} SD`; case 'average': return `Avg ${p.ref_avg}`; case 'bands': return narrow ? `BB ${p.ref_sd}` : `BB ${p.ref_avg}, ${p.ref_sd}`; case 'off': return 'Off'; case 'flow': return pct + p.big_pct; case 'usual': return `${p.sd} SD`; case 'count': return narrow ? `${p.mark}+` : `${p.mark}+ signs`; case 'levels': return a === -b ? `±${b}` : `${a}/${b}`;
    default: return c.key === 'alpha_volatile' ? `${p.z_multiplier} SD` : c.key === 'price_action_buy' ? `${ARROW[p.dir]} ${p.level === 'A or B' ? 'A, B' : p.level === 'Candle 1' ? '1' : p.level}` : c.key === 'price_structure_break' ? ({ 'Swing High': '▲', 'Swing Low': '▼' } as Record<string, string>)[p.dir] ?? '▲▼' : 'Signal' }
}
const SIDES: Record<string, [string, string]> = { alpha_price_structure_v2: ['Far', 'Near'], alpha_volatile: ['Above', 'Below'], alpha_extract: ['BULL', 'BEAR'] };
/** what its high and its low side are called */
export const sidesOf = (c: Pick<Column, 'key'>): [string, string] => SIDES[c.key] ?? ['High', 'Low'];
/** has a side to choose: a signal with a direction has that for it */
export const choosesSide = (c: Pick<Column, 'key' | 'k' | 'p'>) => coloured(c) && twoSided(c) && !DIRECTED.has(c.key);
export const ago = (n: number) => n ? `now or up to ${n} ${n > 1 ? 'candles' : 'candle'} ago` : 'now';

/** when a figure of the column is extreme, after "is" */
export function when(c: Pick<Column, 'key' | 'k' | 'p' | 'side'>): string {
  const p = c.p, s = twoSided(c) ? c.side : 'high', or = (a: string, b: string) => s === 'high' ? a : s === 'low' ? b : `${a} or ${b}`, [a, b] = levels(c), away = c.key === 'alpha_price_structure_v2';
  /* a figure of two sides is extreme on its own side alone: a low that is still positive is no extreme low, and the words have to say so (the audit of 2026-12-30, A5) */
  const mid = middleOf(c.key, figureOf(c).k), own = mid === null ? '' : s === 'both' ? `, each on its own side of ${mid}` : `, and ${or('above', 'below')} ${mid}`, net = figureOf(c).k === 'imb' ? 'backed by a net ' : '';      // an imbalance is judged by what it comes to in money (cell.ts)
  switch (kindOf(c.key, p)) {
    case 'percentile': return net + (away ? `${or('farther', 'nearer')} than usual: beyond the ${nth(s === 'low' ? rest(p.ref_pct) : p.ref_pct)} percentile of its last ${p.ref_len} candles` : `${or(`above the ${nth(p.ref_pct)}`, `below the ${nth(rest(p.ref_pct))}`)} percentile of its last ${p.ref_len} candles${own}`);
    case 'deviation': return net + (away ? `${or('farther', 'nearer')} than usual: more than ${p.ref_sd} standard deviations from the average of its last ${p.ref_len} candles` : `${or('above', 'below')} the average of its last ${p.ref_len} candles by more than ${p.ref_sd} standard deviations${own}`);
    case 'bands': return `far more than usual: outside its Bollinger Bands (${p.ref_avg} candles, ${p.ref_sd} standard deviations)`;
    case 'flow': return `more than the ${nth(p.big_pct)} percentile of its last ${p.big_len} candles, while the price moved less than ${p.moved}% of the usual`;
    case 'usual': return `${or('above', 'below')} its usual of ${p.days} days by more than ${p.sd} standard deviations`;
    case 'count': return `at ${p.mark} signs or more`;
    case 'levels': return or(`above ${b}`, `below ${a}`);
    default: return c.key === 'alpha_volatile' ? `outside its band of ${p.z_multiplier} standard deviations: ${s === 'high' ? 'above it' : s === 'low' ? 'below it' : 'above or below it'}`
      : c.key === 'price_structure_break' ? `closing ${{ 'Swing High': 'above its last confirmed swing high', 'Swing Low': 'below its last confirmed swing low' }[p.dir as string] ?? 'above its last confirmed swing high or below its last confirmed swing low'}` : c.key === 'price_action_buy' ? `breaking ${{ Up: 'above', Down: 'below', Both: 'above or below' }[p.dir as string]} ${p.level === 'Candle 1' ? 'the level of Candle 1' : `level ${p.level}`}` : `giving a ${s === 'high' ? 'BULL' : s === 'low' ? 'BEAR' : 'BULL or BEAR'} signal`;
  }
}
/** the condition's own side is asked of it, so a signal with a direction is read in both: its low side was never true while it looked up alone */
export const alsoColumn = (w: Also): Column => { const c = column(w.key, w.k, w.tf, hasLine(w.key) ? { ref: 'Percentile', ref_pct: w.n } : DIRECTED.has(w.key) ? { dir: 'Both' } : {}); return { ...c, k: w.k } };
export const hasLine = (key: string) => 'ref' in defaultsOf(key);
export const alsoText = (w: Also) => hasLine(w.key) ? `${w.side === 'low' ? 'lowest' : 'highest'} ${rest(w.n)}%` : w.side === 'low' ? 'extreme low' : 'extreme high';
/** a column's rule as a sentence, [text, strong] in turn. `who`: one ticker; `others`: some have settings of their own */
export function sentence(c: Column, who = '', others = false): [string, boolean][] {
  const every = others ? 'Every other ticker' : 'Every ticker', n = `${nameOf(c)} ${c.tf}`; if (!coloured(c)) return [['No colour', true], [kindOf(c.key, c.p) === 'off' ? ': the Reference line is off. Choose Percentile or Standard deviation to colour it.' : ': above an average is not an extreme. Choose Percentile or Standard deviation to colour it.', false]];
  const also = c.also.flatMap((w): [string, boolean][] => [[`, and ${nameOf(alsoColumn(w))} ${w.tf} in its `, false], [alsoText(w), true]]);
  return yesNo(c) ? [[who || every, !!who], [' shows ', false], ['Y', true], [` when ${n} was `, false], [when(c), true], [', ', false], [ago(c.keep), true], ...also, ['. Else N.', false]] : [[who || every, !!who], [` is coloured when ${n} is `, false], [when(c), true], ...also, ['.', false]];
}
export const needsContract = (c: Pick<Column, 'key'>) => isContract(c.key);
export const titleOf = (key: string) => rowOf(key).name;
/** the heading an indicator stands under in a list */
export const groupOf = (key: string): string => isContract(key) ? 'Futures and spot' : (rowOf(key) as unknown as { cat: string }).cat;
/** the chip on a cell with settings of its own: what is not as in the column, as short as it can be said */
export function chipOf(c: Column, r: Column): string { const q = limitText(r, true); return q !== limitText(c, true) ? q.replace(/^P(?=\d)/, '') : r.also.length !== c.also.length ? `+${r.also.length}` : r.keep !== c.keep ? `${r.keep}c` : 'own' }
/** the last place in ascending `t` that is not after `at`; -1: every one is */
export const placeOf = (t: readonly number[], at: number): number => { let a = 0, b = t.length; while (a < b) { const m = (a + b) >> 1; if (t[m] <= at) a = m + 1; else b = m } return a - 1 };
