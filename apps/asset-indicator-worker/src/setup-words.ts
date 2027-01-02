/* A condition of an entry rule as the owner reads it on the Setups table (EXEC-STRATEGY-ENGINE UD1120): which indicator, what it waits for, where it stands and what it needs. Everything comes from the rule and the catalog, so any rule an
   AI trader writes has its words; GLOSS says a few outputs in plainer ones where their meaning is a side of the market (funding, positions, the takers). A condition holds or not by alarm.ts alone: nothing here is judged. */
import IND from '../../edge-bff/terminal/src/data/indRegistry.json' with { type: 'json' };
import DERIV from '../../edge-bff/terminal/src/app/lab/deriv/registry.json' with { type: 'json' };
import { PRICE } from './alarm.ts';
import type { Condition, Over } from './alarm.ts';
import { DAY, TF_S } from './bars.ts';
import { itemOf } from './catalog.ts';
import type { Item, Out } from './catalog.ts';

type Nn = number | null;
const SHORT = new Map<string, string>([...(IND as any[]), ...((DERIV as any).indicators ?? DERIV as any[])].map((r: any) => [r.key, r.short ?? r.name]));
/** three letters of a name, for a step with no room: its own capitals, else its first letters */
const LETTERS: Readonly<Record<string, string>> = { 'Funding Rate': 'FND', Breakout: 'BRK', Breakdown: 'BRK', 'New low': 'LOW', 'New high': 'HGH', 'CVD Futures': 'CVD', 'CVD Spot': 'CVD', 'OI Flow': 'OI', 'L/S Trap': 'TRP', 'Open Interest': 'OI', NATR: 'ATR', RVOL: 'VOL', 'EDGE SMA Band': 'SMA', Candle: 'CDL', Price: 'PRC', Liquidations: 'LIQ', Absorption: 'ABS', 'Long/Short': 'LS', 'L/S Z-Score': 'LSZ' };
const letters = (n: string) => LETTERS[n] ?? (n.replace(/^EDGE /, '').match(/\b[A-Z]/g)?.join('') ?? '').padEnd(3, n.replace(/^EDGE |[^A-Za-z]/g, '').slice(1, 3).toUpperCase()).slice(0, 3);
/** a name with a word less, where the step has room for that much */
const less = (n: string) => n.replace(/^EDGE /, '').replace(/^New (low|high)$/, (_, x) => x === 'low' ? 'Low' : 'High').replace(/^L\/S (?=T)/, '').replace(/ (Rate|Futures|Spot)$/, '').replace(/^Break(out|down)$/, 'Break').replace(/^Open Interest$/, 'OI');

const MINUS = '−', thousands = (v: number, d: number) => (v < 0 ? MINUS : '') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
/** a figure in as many digits as one needs; `least`: decimals it always has */
export const figure = (v: number, least = 0): string => { const a = Math.abs(v), [n, z] = a >= 1e9 ? [v / 1e9, 'B'] : a >= 1e6 ? [v / 1e6, 'M'] : a >= 1e5 ? [v / 1e3, 'K'] : [v, ''], b = Math.abs(n), d = z ? 1 : b >= 100 || !b ? 0 : b >= 10 ? 1 : b >= .1 ? 2 : Math.min(8, 1 - Math.floor(Math.log10(b))); return thousands(n, Math.max(least, d)).replace(/(\.\d*?)0+$/, (m, x) => least ? m : x.replace(/\.$/, '')) + z };
export const priced = (v: number, decimals: number): string => thousands(v, decimals);
const percent = (v: number, d = 1) => thousands(v, Math.abs(v) >= 100 ? 0 : d) + '%', bare = (v: number) => figure(v) + '%';
/** how long `n` candles are: days from a week on, where they are whole */
export const span = (n: number, tf: string): string => { const d = n * TF_S[tf] / DAY; return d >= 7 && Number.isInteger(d) ? `${d} days` : `${n} candles` };

/** a flag of the contract is a figure at the end of its own past: which one, and on which side of zero it is written. Its place there says how near the flag is */
export const FLAG_OF: Readonly<Record<string, readonly [string, 'high' | 'low']>> = { 'dv_trap.big_l': ['trap_l', 'low'], 'dv_trap.big_s': ['trap_s', 'high'], 'dv_liquidations.bar_s': ['short', 'high'], 'dv_liquidations.bar_l': ['long', 'low'], 'dv_taker_futures.big_b': ['pct', 'high'], 'dv_taker_futures.big_s': ['pct', 'low'], 'dv_taker_spot.big_b': ['pct', 'high'], 'dv_taker_spot.big_s': ['pct', 'low'] };
/** the end of the past such a flag begins at, in percent from the edge */
export const flagEdge = (key: string): number => 100 - Number(itemOf(key)!.params.ref_pct ?? 95);
/** a distance from a line is seen best as the line itself, over the candles */
export const LINE_OF: Readonly<Record<string, string>> = { 'alpha_sma_band.distance_pct': 'sma' };

export const out = (c: Pick<Condition, 'indicator' | 'output'>): Out | null => c.indicator === PRICE ? null : itemOf(c.indicator)!.outs.find(o => o.k === c.output) ?? null;
const up = (c: Condition) => c.op === 'above' || c.op === 'crosses_above', cross = (c: Condition) => c.op.startsWith('crosses');
/** a length in a line's name: EMA 20 */
const lengthOf = (x: Item): string => { const n = x.params.length ?? x.params.sma_length ?? x.params.ma_length; return typeof n === 'number' ? ` ${n}` : '' };
const belowZero = (o: Out | null) => !!o && /written below zero/.test(o.label), unitOf = (x: Item | null, o: Out | null): string => !x || !o ? '' : x.key === 'rvol' ? 'x' : x.unit !== 'ratio' && /%/.test(o.label) || /percent/.test(x.unit) ? '%' : '';
/** a line by its name on the chart; one of several of an indicator, and those of the contract, by what it is */
const lineName = (x: Item, o: Out) => { const n = (SHORT.get(x.key) ?? x.name) + lengthOf(x); return x.source === 'contract' ? `the ${lower(label(o))}` : x.outs.filter(q => q.kind === 'line').length > 1 && o.label.toUpperCase() !== (SHORT.get(x.key) ?? x.name).toUpperCase() ? `the ${lower(label(o))} of ${n}` : n };
/** what an output measures, without what stands in brackets behind it */
const label = (o: Out) => o.label.replace(/ \([^)]*\)$/, '').replace(/^(Upper|Lower|Basis)$/, (_, x) => x === 'Basis' ? 'Middle line' : `${x} band`).replace(/\bOB or OS\b/, 'overbought or oversold').replace(/ (Currently|Overbought|Oversold)\b/g, m => m.toLowerCase()).replace(/\bSMI \+([123])/g, (_, n) => `SMI ${itemOf('alpha_smi_mtf')!.params[`tf${n}`]}`), lower = (s: string) => /^[A-Z][a-z ]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s, cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** the indicator of a condition as the table names it: its short name, what a condition on the price is about, and whose where it is another coin's */
export interface Named { ind: string; ind_s?: string; ind_a: string; ind_f?: string }
export function named(c: Condition, coin: string): Named {
  const other = c.ticker && c.ticker !== coin ? c.ticker.split(':').pop()! : '', is = (ind: string, full?: string): Named => { const s = less(ind), one: Named = { ind, ...(s !== ind ? { ind_s: s } : {}), ind_a: letters(ind), ...(full && full !== ind ? { ind_f: full } : {}) }; return other ? { ind: `${other} ${s}`, ind_s: other, ind_a: other.slice(0, 4), ind_f: `${full ?? ind} of ${other}` } : one };
  // one of several timeframes in one indicator: by its own
  const smi = c.indicator === 'alpha_smi_mtf' ? /^smi([123])/.exec(c.output ?? '') : null; if (smi) return is(`EDGE SMI ${itemOf(c.indicator)!.params[`tf${smi[1]}`]}`, itemOf(c.indicator)!.name);
  if (c.indicator !== PRICE) { const x = itemOf(c.indicator)!, o = out(c), s = SHORT.get(x.key) ?? x.name; return is(o?.kind === 'line' && s.length <= 6 ? s + lengthOf(x) : s, x.name) }
  const t = c.than, over = t?.over?.how, close = c.output === null || c.output === 'close'; if (t && t.indicator !== PRICE && !t.ticker) { const x = itemOf(t.indicator)!, s = SHORT.get(x.key) ?? x.name; return is(s.length <= 6 ? s + lengthOf(x) : s, x.name) }
  if (t?.indicator === PRICE && !t.ticker) {
    if (t.output === 'open' && !t.before && !over && close) return is('Candle', 'Candle of the price');
    if (t.output === 'high' && up(c) && (close || c.output === 'high')) return c.output === 'high' ? is('New high', 'Highest price') : is('Breakout', 'Price breakout');
    if (t.output === 'low' && !up(c) && (close || c.output === 'low')) return c.output === 'low' ? is('New low', 'Lowest price') : is('Breakdown', 'Price breakdown');
  }
  return is(c.output === 'volume' ? 'Volume' : 'Price');
}
const FIELD: Readonly<Record<string, string>> = { close: 'close', open: 'open', high: 'high', low: 'low', volume: 'volume' }, field = (k: string | null) => FIELD[k ?? 'close'];
/** a figure over candles in words: "its lowest of 18 candles" */
const overWords = (o: Over, tf: string, name: string): string => { const n = span(o.n, tf); return o.how === 'max' ? `the highest ${name} of ${n}` : o.how === 'min' ? `the lowest ${name} of ${n}` : o.how === 'mean' ? `the average ${name} of ${n}` : o.how === 'sum' ? `the sum of ${name} over ${n}` : o.how === 'place' ? `the place of ${name} in its range of ${n}` : `the change of ${name} over ${n}` };
/** the figure a price stands beside */
function besideWords(c: Condition, tf: string): string {
  const t = c.than!, whose = t.ticker && t.ticker !== c.ticker ? ` of ${t.ticker.split(':').pop()}` : '', at = t.setup ? t.over && t.before === 1 ? ' before that candle' : t.before ? ` ${t.before} candle${t.before > 1 ? 's' : ''} before that candle` : ' of that candle' : t.before && !t.over ? ` ${t.before} candle${t.before > 1 ? 's' : ''} before` : '', add = c.level ? ` ${c.level > 0 ? 'plus' : 'less'} ${figure(Math.abs(c.level))}` : '';
  if (t.indicator === PRICE) return (t.over ? t.over.how === 'max' && t.output === 'high' ? `the highest of the last ${span(t.over.n, tf)}` : t.over.how === 'min' && t.output === 'low' ? `the lowest of the last ${span(t.over.n, tf)}` : `${overWords(t.over, tf, field(t.output))}` : `the ${field(t.output)}`) + (t.setup ? at || ' of that candle' : at) + whose + add;
  const x = itemOf(t.indicator)!, o = out(t as any)!, n = o.kind === 'line' ? lineName(x, o) : lower(label(o)); return (t.over ? overWords(t.over, tf, n) : n) + at + whose + add;
}
/** the plainer words of some outputs; null: this condition is said the usual way */
const GLOSS: Readonly<Record<string, (c: Condition, tf: string, coin: string) => string | null>> = {
  'dv_funding.paid': c => plainLevel(c) && !up(c) && c.level! <= 0 ? `Shorts pay: funding under ${bare(c.level!)}${c.level ? ' a year' : ''}` : plainLevel(c) && up(c) && c.level! >= 0 ? `Longs pay: funding over ${bare(c.level!)}${c.level ? ' a year' : ''}` : null,
  'dv_open_interest.change': c => plainLevel(c) && c.level === 0 ? `Open interest ${up(c) ? 'higher' : 'lower'} than 12 candles ago` : null,
  'dv_cvd_futures.delta': (c, tf) => taker(c, tf, 'futures'), 'dv_cvd_spot.delta': (c, tf) => taker(c, tf, 'spot'),
  'dv_oi_flow.ys': c => many(c, 'Shorts close'), 'dv_oi_flow.yl': c => many(c, 'Longs close'), 'dv_oi_flow.xs': c => many(c, 'Shorts open'), 'dv_oi_flow.xl': c => many(c, 'Longs open'),
  'dv_liquidations.short': c => liquidated(c, 'Short'), 'dv_liquidations.long': c => liquidated(c, 'Long'),
  'bollinger_pctb.percent_b': c => plainLevel(c) && !cross(c) && (c.level === 0 || c.level === 1) ? `A close ${up(c) ? 'above' : 'under'} the ${c.level ? 'upper' : 'lower'} Bollinger band` : null,
  'alpha_volatile.outside_up': c => up(c) && !cross(c) ? 'The price unusually far above its average (EDGE Volatile)' : null, 'alpha_volatile.outside_down': c => up(c) && !cross(c) ? 'The price unusually far under its average (EDGE Volatile)' : null,
  'alpha_sma_band.above_upper': (c, _tf, coin) => beyond(c, coin, 'above'), 'alpha_sma_band.below_lower': (c, _tf, coin) => beyond(c, coin, 'under'), 'alpha_sma_band.sma': (c, tf, coin) => GLOSS['alpha_sma_band.distance_pct'](c, tf, coin),
  'alpha_sma_band.distance_pct': (c, _tf, coin) => { const n = `its average of ${itemOf(c.indicator)!.params.sma_length} candles`, L = c.level ?? 0; return !plainLevel(c) || cross(c) ? null : !L ? `${coin} ${up(c) ? 'above' : 'under'} ${n}` : L > 0 === up(c) ? `${coin} more than ${bare(Math.abs(L))} ${up(c) ? 'above' : 'under'} ${n}` : `${coin} no farther than ${bare(Math.abs(L))} ${up(c) ? 'under' : 'above'} ${n}` },
};
const plainLevel = (c: Condition) => c.compare === 'value' && !c.over && !c.than && c.level !== null;
const taker = (c: Condition, tf: string, where: string) => c.compare === 'value' && !c.than && c.level === 0 && (!c.over || c.over.how === 'sum') ? `More ${up(c) ? 'bought than sold' : 'sold than bought'} on ${where}${c.over ? ` over ${span(c.over.n, tf)}` : ''}` : null;
/** a figure near the end of its own past, by the side it is written on */
const farEnd = (c: Condition) => c.compare === 'percentile' && !c.over && (belowZero(out(c)) ? !up(c) && c.level! <= 10 : up(c) && c.level! >= 90);
/** outside the band round its average: how far that is stands in the band's own setting */
const beyond = (c: Condition, coin: string, side: string) => { const p = itemOf(c.indicator)!.params; return up(c) && !cross(c) ? `${coin} more than ${bare(p.band_pct as number)} ${side} its average of ${p.sma_length} candles` : null };
/** what was liquidated on one side; longs are written below zero, so their lowest are their largest */
const liquidated = (c: Condition, side: string) => c.compare === 'percentile' && !c.over ? `${side} liquidations in their ${placeWords(c, c.level!)}${pastWords(c)}` : null;
/** the past a figure stands in, where the rule names one of its own */
const pastWords = (c: Condition) => c.window ? ` of the last ${c.window} candles` : '';
/** the same of where a figure stands now, for a condition that does not hold: never written as the edge it is beyond (ERRORS M2054) */
const outside = (c: Condition, p: number): string => { const needs = placeWords(c, c.level!), now = placeWords(c, p); if (now !== needs) return now; const from = Math.round(10 * (up(c) ? 100 - p : p)) / 10; return from === Math.round(from) ? 'just outside' : now.replace(/[\d.]+%$/, `${from}%`) };
const many = (c: Condition, what: string) => farEnd(c) ? `${what} unusually fast` : null;

/** where a percentile stands, from the end the condition asks for: "top 5%"; of a figure written below zero its lowest are its largest */
const placeWords = (c: Condition, p: number) => { const flip = belowZero(out(c)), top = up(c) !== flip, from = Math.max(0, Math.min(100, up(c) ? 100 - p : p)); return `${top ? 'top' : 'lowest'} ${figure(Math.round(from))}%` };
/** a change since so many candles ago: "The price higher than 24 candles ago", "The price more than 3% lower than 12 candles ago" */
const since = (c: Condition, tf: string, what: string, unit: string): string | null => { if (!c.over?.how.startsWith('change') || c.compare !== 'value' || c.than || cross(c)) return null; const L = c.level!, n = `${span(c.over.n, tf)} ago`, by = `${figure(Math.abs(L))}${unit}`; return !L ? `${what} ${up(c) ? 'higher' : 'lower'} than ${n}` : L > 0 === up(c) ? `${what} more than ${by} ${up(c) ? 'higher' : 'lower'} than ${n}` : `${what} no more than ${by} ${up(c) ? 'lower' : 'higher'} than ${n}` };
/** the condition as a sentence. `tf`: the candles it is read on; `rule`: those of the rule */
export function sentence(c: Condition, tf: string, coin: string): string {
  const sym = coin.split(':').pop()!, whose = c.ticker && c.ticker !== coin ? c.ticker.split(':').pop()! : sym, o = out(c), when = c.within ? c.times && c.times > 1 ? `, at ${c.times} of the last ${c.within} candles` : `, in the last ${c.within} candles` : '';
  const say = (): string => {
    const w = up(c) ? 'above' : 'under', mine = whose !== sym ? `${whose}: ` : '', g = GLOSS[`${c.indicator}.${c.output}`]?.(c, tf, whose); if (g) return g.startsWith(whose) ? g : mine + g;
    if (c.indicator === PRICE) {
      const f = field(c.output), t = c.than, a = `${f === 'open' ? 'An' : 'A'} ${f}`;
      if (t && t.indicator === PRICE && t.output === 'open' && !t.before && !t.over && !t.ticker && !t.setup && f === 'close' && !c.over && !c.level) return `${mine}A ${up(c) ? 'green' : 'red'} candle`;
      if (c.over?.how === 'place') return `${mine}A close in the ${up(c) ? `upper ${bare(100 - c.level!)}` : `lower ${bare(c.level!)}`} of the range of ${span(c.over.n, tf)}`;
      if (c.over && !t) return mine + (since(c, tf, 'The price', c.over.how === 'change_pct' ? '%' : '') ?? cap(`${overWords(c.over, tf, 'price')} ${w} ${figure(c.level!)}`));
      return `${mine}${c.over ? cap(overWords(c.over, tf, f)) : a} ${cross(c) ? up(c) ? 'up through' : 'down through' : w} ${t ? besideWords(c, tf) : figure(c.level!)}`.replace('up through', 'above').replace('down through', 'under');
    }
    const x = itemOf(c.indicator)!, name = SHORT.get(x.key) ?? x.name, one = x.outs.filter(q => q.kind === 'figure').length < 2 || o!.label.toUpperCase() === name.toUpperCase();
    if (o!.kind === 'flag' && /^SMI \S+ (?=overbought|oversold)/.test(label(o!)) && !cross(c)) return mine + (up(c) ? label(o!) : label(o!).replace(/ (?=overbought|oversold)/, ' not '));
    if (o!.kind === 'flag') return `${mine}${x.source === 'price' ? `${name}: ` : ''}${up(c) ? x.source === 'price' ? lower(label(o!)) : label(o!) : `${x.source === 'price' ? 'not' : 'Not'}: ${lower(label(o!))}`}${cross(c) ? up(c) ? ', from this candle on' : ', no longer' : ''}`;
    if (o!.kind === 'line' && c.compare === 'value' && !c.over && !c.than) return `${mine}${cross(c) ? `A close ${up(c) ? 'up' : 'down'} through ${lineName(x, o!)}${c.level ? ` by ${percent(Math.abs(c.level))}` : ''}` : `The price ${c.level ? `more than ${percent(Math.abs(c.level))} ` : ''}${(c.level || (up(c) ? 1 : -1)) > 0 ? 'above' : 'under'} ${lineName(x, o!)}`}`;
    const what = o!.kind === 'line' ? `the distance from ${lineName(x, o!)}` : one ? name : lower(label(o!)), moved = since(c, tf, cap(what), ''); if (moved) return mine + moved; if (c.over?.how === 'place' && c.compare === 'value' && !c.than) return `${mine}${cap(what)} in the ${up(c) ? `upper ${bare(100 - c.level!)}` : `lower ${bare(c.level!)}`} of its range of ${span(c.over.n, tf)}`;
    const of = cap(c.over ? overWords(c.over, tf, what) : what), u = unitOf(x, o);
    const past = pastWords(c); if (c.compare === 'percentile') return `${mine}${of} in its ${placeWords(c, c.level!)}${past}`;
    if (c.compare === 'sd') return `${mine}${of} ${figure(Math.abs(c.level!))} standard deviations ${(c.level || (up(c) ? 1 : -1)) > 0 ? 'above' : 'under'} its usual${past}${up(c) === c.level! >= 0 ? ' or farther' : ' or nearer'}`;
    if (c.compare === 'average') return `${mine}${of} ${w} its own average`;
    // "RSI at least 3 over its lowest of 18 candles"
    if (c.than && c.than.indicator === c.indicator && c.than.output === c.output && c.than.over && ['min', 'max', 'mean'].includes(c.than.over.how) && !c.than.setup && !c.than.ticker) { const e = { min: 'lowest', max: 'highest', mean: 'average' }[c.than.over.how as 'min'], L = c.level ?? 0; return `${mine}${of} ${!L ? w : `at least ${figure(Math.abs(L))} ${L > 0 === up(c) ? up(c) ? 'over' : 'under' : up(c) ? 'above, or under by less than that,' : 'under, or above by less than that,'}`} its ${e} of ${span(c.than.over.n, tf)}` }
    if (c.than) return `${mine}${of} ${w} ${besideWords(c, tf)}`;
    const L = u === '%' ? bare(c.level!) : figure(c.level!) + (u === 'x' ? ' times its average' : ''); return u === 'x' ? `${mine}Volume ${up(c) ? 'over' : 'under'} ${L}` : `${mine}${of}${cross(c) ? ` ${up(c) ? 'up' : 'down'} through` : up(c) ? ' over' : ' under'} ${L}`;
  };
  return say() + when + (c.or?.length ? `, or ${c.or.map(q => lower(sentence(q, q.timeframe ?? tf, coin)) + (q.timeframe && q.timeframe !== tf ? ` on ${q.timeframe}` : '')).join(', or ')}` : '');
}
/** what a condition reads and what it needs. x, y: the number compared and the one it is held against (alarm.ts said); `place`: of a flag, where its figure stands in its past; `ago`: of one that held at a candle before, how many candles before */
export function figures(c: Condition, x: Nn, y: Nn, o: { decimals: number; met: boolean; place: Nn; ago: number; /** the price of the moment, where the condition is read on the rule's own candles: a distance from a line is then said as the line itself */ price?: Nn }): { now: string; needs: string; val: string; ev: string } {
  // a crossing that stands on its far side already needs more than that side: RSI at 58 is under 60 and has not come down through it (ERRORS M2054)
  const w = cross(c) && !o.met && x !== null && y !== null && (up(c) ? x > y : x < y) ? up(c) ? 'up through' : 'down through' : up(c) ? 'over' : 'under', q = out(c), u = unitOf(c.indicator === PRICE ? null : itemOf(c.indicator)!, q), none = 'no reading', since = c.within && o.met ? o.ago ? `${o.ago} candle${o.ago > 1 ? 's' : ''} ago` : 'this candle' : null, done = (now: string, needs: string, val = `${now} → ${needs}`, ev = needs) => ({ now: since ?? now, needs, val: o.met ? since ?? now : val, ev });
  if (q?.kind === 'flag') {
    const f = FLAG_OF[`${c.indicator}.${c.output}`], edge = f && flagEdge(c.indicator); if (f && up(c)) { const from = o.place === null ? null : f[1] === 'high' ? 100 - o.place : o.place; return done(from === null ? none : `top ${figure(Math.round(from))}%`, `top ${edge}%`) }
    return done(x === null ? none : x > .5 ? 'yes' : 'no', up(c) ? 'yes' : 'no');
  }
  if (c.indicator === PRICE && c.over?.how !== 'place' && c.over?.how !== 'change_pct' && c.over?.how !== 'change' && field(c.output) !== 'volume') { const far = x === null || y === null || !x ? null : Math.abs(y / x - 1) * 100; if (y === null && c.than?.setup) return done(x === null ? none : priced(x, o.decimals), `its ${field(c.than.output)}`, 'not yet', up(c) ? 'Close above' : 'Close under'); return done(x === null ? none : priced(x, o.decimals), y === null ? 'its price' : `${w} ${priced(y, o.decimals)}`, far === null ? none : `${percent(far)} away`, field(c.output) === 'close' ? up(c) ? 'Close above' : 'Close under' : `${cap(field(c.output))} ${up(c) ? 'above' : 'under'}`) }
  if (q?.kind === 'line' && c.compare === 'value' && !c.over && !c.than && o.price && x !== null) { const at = o.price / (1 + x / 100) * (1 + c.level! / 100); return done(priced(o.price, o.decimals), `${w} ${priced(at, o.decimals)}`, `${percent(Math.abs(at / o.price - 1) * 100)} away`, up(c) ? 'Close above' : 'Close under') }
  if (q?.kind === 'line' && c.compare === 'value' && !c.over && !c.than) return done(x === null ? none : `${x > 0 ? '+' : ''}${percent(x)}`, `${w} ${bare(c.level!)}`, x === null ? none : `${percent(Math.abs(c.level! - x))} away`, up(c) ? 'Close above' : 'Close under');
  if (c.compare === 'percentile') return done(x === null ? none : o.met ? placeWords(c, x) : outside(c, x), placeWords(c, c.level!));
  if (c.compare === 'sd') return done(x === null ? none : `${figure(x)} SD`, `${w} ${figure(c.level!)} SD`); if (c.compare === 'average') return done(x === null ? none : `${x > 0 ? '+' : ''}${figure(x)}`, `${w} its average`);
  const k = c.over?.how === 'place' || c.over?.how === 'change_pct' ? '%' : u, say = (v: number) => k === '%' ? percent(v, c.output === 'natr' ? 2 : 1) : figure(v) + k; return done(x === null ? none : say(x), y === null ? 'its figure' : `${w} ${k === '%' ? bare(y) : figure(y) + k}`);
}
