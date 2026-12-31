/* EXEC-ASSET-DERIVATIVES (the user 2026-12-27; mockup v1, "Ok boleh"): what the registry form does not say of DV01-DV17: which lines a choice shows, how a figure is written, the words beside
   it and what its colours mean. It asks nothing and draws nothing: index.ts gives it the contract's figures on a chart, and the Strategy Monitor's Indicators tab reads the same words
   without the Terminal around them (app/lab/board/words.ts). */
import { BREAK_ON, byStructure } from './breakout';
import { drawsOnPrice, levels, priceText } from './levels';
import { FORMS, RATIO_TOP, byPrice, isLit, rolling, trapDays } from './formulas';
import { asked, farBy, markOf, ON, SIGNS, toldOf } from './exhaustion';
import { DAY, rowSeconds } from '../../../data/derivativeRows';
import { numberFormat } from '../../../data/intlCache';
import { CONTRAST, CONTRAST_GREY } from '../../../data/refLine';

const whole = numberFormat('en-US');
const units: [number, string][] = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
const scaled = (a: number): [number, string] => { let k = units.findIndex(([n]) => a >= (n === 1e3 ? 1e4 : n)); if (k > 0 && +(a / units[k][0]).toFixed(2) >= 1000) k--; return k >= 0 ? [a / units[k][0], units[k][1]] : [a, ''] };       // 999,999 is 1.00M, never "1000.00K" (A3-17)
const minus = (v: number) => v < 0 ? '−' : '', sign = (v: number) => v < 0 ? '−' : v > 0 ? '+' : '';
/** under a hundredth of a coin (one of BTC's quiet candles) two figures, never "0.00" */
const small = (n: number) => n < .01 ? String(+n.toPrecision(2)) : n.toFixed(2);
export const amount = (v: number) => { const [n, u] = scaled(Math.abs(v)); return !v ? '0' : minus(v) + (u || n < 100 ? small(n) : whole.format(Math.round(n))) + u };
/** the axis keeps four figures: its column stays as narrow as every other indicator's */
export const axis = (v: number) => { const [n, u] = scaled(Math.abs(v)); return !v ? '0' : minus(v) + (n >= 1000 ? whole.format(Math.round(n)) : n >= 10 ? n.toFixed(n >= 100 ? (u ? 1 : 0) : u ? 2 : 1) : small(n)) + u };

/** the lines each choice of Show draws (the first one: no such choice), the band beside them */
export const LINES: Record<string, Record<string, string[]>> = {
  dv_cvd_futures:{ Cumulative:['cvd'], 'Per candle':['delta'] }, dv_cvd_spot:{ Cumulative:['cvd'], 'Per candle':['delta'] },
  dv_open_interest:{ Level:['oi'], 'Change %':['change'] }, dv_funding:{ 'Running rate':['rate'], 'Paid rate':['paid'] },
  dv_long_short:{ Ratio:['ls'], 'Long %':['ls'], 'Short %':['ls'] }, dv_liquidations:{ '':['short', 'long'] }, dv_short_interest:{ '':['short'] }, dv_ls_zscore:{ '':['z'] }, dv_ls_top:{ '':['all', 'top'] }, dv_oi_flow:{ '':['open_l', 'open_s', 'close_l', 'close_s', 'xl', 'xs', 'yl', 'ys'] },
  dv_trap:{ USDT:['trap_l', 'trap_s'], 'Long %':['share'], 'Long ÷ short':['ratio'] }, dv_entry:{ '':['in_l', 'in_s', 'in_b'] }, dv_inventory:{ '':['inv_oi', 'inv_l', 'inv_s', 'inv_b'] }, dv_inventory_price:{ '':['inv_oi', 'inv_l', 'inv_s', 'inv_b'] }, dv_taker_futures:{ 'Buyers %':['share'], 'Value (USDT)':['buy', 'sell'] }, dv_taker_spot:{ 'Buyers %':['share'], 'Value (USDT)':['buy', 'sell'] },
  dv_strength:{ '':['up_s', 'up_f', 'dn_s', 'dn_f', 'fut', 'spot'] }, dv_absorption:{ '':['took_l', 'took_s'] }, dv_bubbles:{ '':['held', 'net'] },
  dv_exhaustion:{ Score:['buy', 'sell'], Signs:['r0', 'r1', 'r2', 'r3', 'r4'] }, dv_breakout:{ Score:['bar'], Signs:['r0', 'r1', 'r2', 'r3', 'r4'] },
};
interface Range { minValue: number; maxValue: number }
/** the figures of one candle alone: their bars stand on zero and take their colour from the sign. The others are levels */
const FLOW = new Set(['delta', 'change', 'rate', 'paid', 'long', 'z']), figureOf = (o: any): string => FORMS[o.k] ?? o.k;
const STACKS = new Set(['dv_liquidations', 'dv_oi_flow', 'dv_trap', 'dv_taker_futures', 'dv_taker_spot', 'dv_strength', 'dv_absorption', 'dv_exhaustion', 'dv_breakout']);
/** these count, and say in a sentence what they counted */
const COUNTS = new Set(['dv_exhaustion', 'dv_breakout']);
const onZero = (key: string, o: any) => FLOW.has(figureOf(o)) || STACKS.has(key);
/** the four parts of Open Interest Flow in the legend: a bar that stands on the shorts is drawn to the end of both, its figure is its own; the pale ones are read in a darker ink */
const OWN:Record<string, string> = { open_l:'xl', open_s:'xs', close_l:'yl', close_s:'ys' }, INKS:Record<string, string> = { xl:'var(--green)', xs:'var(--red)', yl:'#4fa396', ys:'#d9717c' };
/** longs and buyers read green, shorts and sellers red, whichever side of zero they stand on */
const FIXED:Record<string, string> = Object.fromEntries([...['long', 'long_l', 'trap_l', 'trap_l_l', 'buy', 'buy_l', 'took_l', 'took_l_l'].map(k => [k, 'var(--green)']), ...['short', 'short_l', 'trap_s', 'trap_s_l', 'sell', 'sell_l', 'took_s', 'took_s_l'].map(k => [k, 'var(--red)'])]);
/** bars green above the chosen line and grey at or below it (FL34's contrast): a level against any line, a signed figure against its average. Against a band or a percentile a signed
    figure keeps the colour of its sign, full outside and faint inside. A line is one colour, as the Flow indicators' (the user 2026-12-27: "saya suka deh bagian line chart
    yang saya screenshot ini. Terlihat rapi dan bagus": the ratio in one ink, no piece of it green or red) */
const against = (key: string, p: any, o: any) => o.r === 'histogram' && !STACKS.has(key) && key !== 'dv_ls_top' && p.ref && p.ref !== 'Off' && (!FLOW.has(figureOf(o)) || p.ref === 'Average');
/** UD1050: the switch "Contrast colour above the line" paints what is beyond its line orange and all else grey, as on the stocks' indicators; which output marks each figure (`lit`: formulas.ts) */
const HITS: Record<string, Record<string, string>> = { dv_liquidations:{ short:'bar_s', long:'bar_l' }, dv_oi_flow:{ open_l:'far_a', open_s:'far_a', close_l:'far_b', close_s:'far_b' }, dv_strength:{ up_s:'far_a', up_f:'far_a', dn_s:'far_b', dn_f:'far_b' },
  dv_trap:{ trap_l:'big_l', trap_s:'big_s', share:'lit', ratio:'lit' }, dv_taker_futures:{ share:'lit', buy:'big_b', sell:'big_s' }, dv_taker_spot:{ share:'lit', buy:'big_b', sell:'big_s' }, dv_absorption:{ took_l:'lit_took_l', took_s:'lit_took_s' } };
const litOn = (key: string, p: any) => isLit(p) && !lineless(key, p) && key !== 'dv_bubbles';       // a bubble is drawn beyond its line only
const hitOf = (key: string, p: any, o: any): string | undefined => o.r === 'state' || o.mute ? undefined : key === 'dv_ls_top' ? (figureOf(o) === (p.ref_of === 'All accounts' ? 'all' : 'top') ? 'lit' : undefined) : HITS[key] ? HITS[key][figureOf(o)] : 'lit';
const OTHER = '#404040';
/** a line on either side of one figure, and not one for each of two sizes: "outside the band" */
const banded = (key: string, p: any) => p.ref === 'Standard deviation' || p.ref === 'Percentile' && (!HITS[key] || linesOf(key, p).some(k => HITS[key][k] === 'lit'));
/** the second one of two parts in one bar, paler: the spot beside the futures, the shorts beside the longs */
const PALE = new Set(['up_s', 'dn_s']), PALE_FLOW = new Set(['open_s', 'close_s']), paler = (key: string, k: string) => key === 'dv_strength' ? PALE.has(k) : key === 'dv_oi_flow' && PALE_FLOW.has(k);
/** a figure with one line per side has both for an average too: the average of each side; a comparison around its middle has one average */
const oneSided = (key: string, p: any) => /taker/.test(key) ? p.show !== 'Value (USDT)' : key === 'dv_trap' && !!trapView(p);
export const linesOf = (key: string, p: any) => key === 'dv_breakout' && signsOf(p) ? [...LINES[key].Signs, ...(p.retest !== false ? ['r5'] : []), ...(p.fund !== false ? ['r6'] : [])] : LINES[key][p?.show ?? ''] ?? Object.values(LINES[key])[0];
/** two decimals under one percent, and no sign on what reads zero: "price 0.0%, usually −0.0%" compared nothing (A3-15) */
export const pct1 = (v: number) => { const a = Math.abs(v), t = a.toFixed(a < .995 ? 2 : 1); return +t ? `${sign(v)}${t}%` : '0%' }, share = (v: number) => `${v.toFixed(1)}%`, times = (v: number) => `${Math.abs(v).toFixed(1)}×`;
/** the stretch the Z-Score's usual is measured over, as it is: 20 candles at least, so 20 weeks or months where the days asked for are fewer */
const usualOf = (days: number, tf: string) => { const c = tf === 'W' ? 7 : tf === 'M' ? 30 : rowSeconds(tf) / 86400, n = Math.max(20, Math.round(Math.max(1, +days || 30) / c)); return tf === 'W' ? `${n} weeks` : tf === 'M' ? `${n} months` : c === 1 || n > 20 ? `${Math.round(n * c)} days` : `${n} candles` };
/** the trap's view: its sides in USDT, the longs' part, or how many times one side is the other */
export const trapView = (p: any): 'share' | 'ratio' | null => p.show === 'Long %' ? 'share' : p.show === 'Long ÷ short' ? 'ratio' : null;
/** how many times one side is the other, from the logarithm drawn; where the bars stop: more than that */
const fold = (v: number) => { const n = 10 ** Math.abs(v); return n > RATIO_TOP * .999 ? `>${RATIO_TOP}×` : `${n.toFixed(1)}×` };
export const daysOf = (p: any) => `${trapDays(p)} ${trapDays(p) === 1 ? 'day' : 'days'}`;
const words = (coin: string, tf: string): Record<string, any> => {
  const unit = (p: any) => p.unit === 'USDT' ? 'USDT' : coin, titled = (name: string, by: Record<string, string>) => (p: any) => `${name} (${[by[p.show], p.unit && unit(p), 'Binance'].filter(Boolean).join(', ')})`;
  /** what a rolling figure is the total of; one candle: nothing */
  const total = (p: any) => rolling(p) > 1 ? `total of ${rolling(p)} candles` : '', inUsdt = (p: any) => total(p) ? `USDT, ${total(p)}` : 'USDT per candle';
  const taker = (market: string) => ({ format:(v: number) => amount(Math.abs(v)), words:(p: any, v: number) => p.show === 'Buyers %' ? share(50 + v) : amount(Math.abs(v)), minMove:.1,
    axisFmt:(p: any, v: number) => p.show === 'Buyers %' ? `${+(50 + v).toFixed(1)}%` : axis(Math.abs(v)), title:(p: any) => p.show === 'Buyers %' ? `Taker Buy/Sell ${market} (buyers, % of ${rolling(p) > 1 ? `the volume of ${rolling(p)} candles` : 'volume'}, Binance)` : `Taker Buy/Sell ${market} (${inUsdt(p)}, Binance)` });
  const figure = { format:amount, axisFmt:(_p: any, v: number) => axis(v) }, cvd = (name: string) => ({ ...figure, title:(p: any) => titled(name, { 'Per candle':total(p) || 'per candle' })(p) });
  return {
    dv_cvd_futures:cvd('CVD Futures'), dv_cvd_spot:cvd('CVD Spot'),
    dv_open_interest:{ format:amount, axisFmt:(p: any, v: number) => p.show === 'Change %' ? `${minus(v)}${Math.abs(v).toFixed(1)}%` : axis(v), words:(p: any, v: number) => p.show === 'Change %' ? `${sign(v)}${Math.abs(v).toFixed(2)}%` : amount(v),
      title:(p: any) => p.show === 'Change %' ? `Open Interest (change over ${p.change_len} candles, Binance)` : `Open Interest (${unit(p)}, Binance)` },
    dv_funding:{ format:(v: number) => `${sign(v)}${Math.abs(v).toFixed(4)}%`, words:(p: any, v: number) => p.per === 'A payment' ? `${sign(v)}${Math.abs(v).toFixed(4)}%` : pct1(v), minMove:.0001,
      axisFmt:(p: any, v: number) => p.per === 'A payment' ? minus(v) + Math.abs(v).toFixed(4) : `${minus(v)}${+Math.abs(v).toFixed(1)}%`, guidesFor:(p: any, at: number[]) => p.per === 'A payment' ? at.filter(v => v !== NORMAL) : at,
      title:(p: any) => `Funding Rate (${p.show === 'Paid rate' ? 'paid' : 'running'}, ${p.per === 'A payment' ? '% each payment' : '% a year'}, Binance)` },
    dv_liquidations:{ format:(v: number) => amount(Math.abs(v)), axisFmt:(_p: any, v: number) => axis(Math.abs(v)), title:(p: any) => `Liquidated (${[unit(p), total(p), 'Binance'].filter(Boolean).join(', ')})` },
    dv_short_interest:{ format:(v: number) => `${v.toFixed(1)}%`, axisFmt:(_p: any, v: number) => v.toFixed(1), minMove:.01, title:() => 'Accounts short (% of all accounts, Binance)' },
    dv_ls_zscore:{ format:(v: number) => sign(v) + Math.abs(v).toFixed(1), axisFmt:(_p: any, v: number) => `${sign(v)}${+Math.abs(v).toFixed(1)}`, minMove:.1, title:(p: any) => `Long/Short Z-Score (${usualOf(p.days, tf)}, Binance)` },
    dv_oi_flow:{ format:(v: number) => amount(Math.abs(v)), words:(p: any, v: number) => { const a = Math.abs(v); return p.unit === 'USDT' ? amount(a) : a && a < .01 ? '<0.01%' : `${a.toFixed(a && a < .1 ? 2 : 1)}%` }, minMove:.01,
      axisFmt:(p: any, v: number) => p.unit === 'USDT' ? axis(v) : !v ? '0%' : `${minus(v)}${Math.abs(v).toFixed(Math.abs(v) < 1 ? 2 : 1)}%`, title:(p: any) => `Open Interest Flow (${byPrice(p) ? 'by price' : 'by aggressor'}, ${p.unit === 'USDT' ? inUsdt(p) : total(p) || 'per candle'}, Binance)`,
      figure:(pt: any, i: number, raw: any) => raw[OWN[pt.o.k]]?.[i] ?? null, omit:(pt: any, i: number, raw: any, p: any) => oneState(p) && !raw[OWN[pt.o.k] ?? pt.o.k]?.[i] },
    dv_ls_top:{ format:(v: number) => `${v.toFixed(1)}%`, axisFmt:(_p: any, v: number) => v.toFixed(1), minMove:.01, title:() => 'Long/Short (% long, Binance)' },
    dv_long_short:{ format:(v: number) => v.toFixed(3), words:(p: any, v: number) => p.show === 'Ratio' ? v.toFixed(3) : `${v.toFixed(1)}%`, axisFmt:(p: any, v: number) => v.toFixed(p.show === 'Ratio' ? 2 : 1), minMove:.001,
      guidesFor:(p: any, at: number[]) => p.show === 'Ratio' ? at : at.map(v => v === 1 ? 50 : v),        // as many long as short
      title:(p: any) => p.show === 'Ratio' ? 'Long/Short (ratio of accounts, Binance)' : `Accounts ${p.show === 'Long %' ? 'long' : 'short'} (% of all accounts, Binance)` },
    dv_trap:{ format:(v: number) => amount(Math.abs(v)), minMove:.01, words:(p: any, v: number) => trapView(p) === 'share' ? share(50 + v) : trapView(p) ? fold(v) : amount(Math.abs(v)),
      axisFmt:(p: any, v: number) => trapView(p) === 'share' ? `${+(50 + v).toFixed(1)}%` : trapView(p) ? `${+(10 ** Math.abs(v)).toFixed(1)}×` : axis(Math.abs(v)), title:(p: any) => `Long/Short Trap (${trapView(p) ? `${trapView(p) === 'share' ? 'long, % of both' : 'long ÷ short'}, opened in ${daysOf(p)}` : `opened in ${daysOf(p)}, USDT`}, Binance)` },
    dv_taker_futures:taker('Futures'), dv_taker_spot:taker('Spot'),
    dv_strength:{ noteOnly:true, format:times, axisFmt:(_p: any, v: number) => `${+Math.abs(v).toFixed(1)}×`, minMove:.1, title:(p: any) => `HAKA/HAKI Strength (${['futures + spot', total(p), 'Binance'].filter(Boolean).join(', ')})` },
    dv_absorption:{ format:(v: number) => amount(Math.abs(v)), axisFmt:(_p: any, v: number) => axis(Math.abs(v)), title:(p: any) => `Absorption (${inUsdt(p)}, futures, Binance)` },
    /* its sentence says how many signs and which; the axis counts them, on either side of zero */
    dv_exhaustion:{ noteOnly:true, markOf:asked, minPane:(p: any) => signsOf(p) ? ROWS_NEED + 30 : BARS_NEED, format:(v: number) => String(Math.abs(v)), minMove:1, words:(_p: any, v: number) => v ? `${Math.abs(v)} sign${Math.abs(v) === 1 ? '' : 's'}` : '0', axisFmt:(p: any, v: number) => signsOf(p) || Math.abs(v - Math.round(v)) > .01 || Math.abs(v) > SIGNS + .01 ? '' : String(Math.abs(Math.round(v))), title:(p: any) => `Exhaustion (${signsOf(p) ? 'signs' : 'number of signs'}, Binance)` },
    dv_breakout:{ noteOnly:true, markOf:(p: any) => asked(p, BREAK_ON), levelsOf:levels, minPane:(p: any) => signsOf(p) ? ROWS_NEED + 30 + 17 * (+(p.retest !== false) + +(p.fund !== false)) : BARS_NEED, format:(v: number) => String(Math.round(Math.abs(v))), minMove:1, axisFmt:(p: any, v: number) => signsOf(p) || Math.abs(v - Math.round(v)) > .01 || Math.abs(v) > SIGNS + .01 ? '' : String(Math.abs(Math.round(v))), title:(p: any) => `Breakout ${byStructure(p) ? 'V2' : 'V1'} (${signsOf(p) ? 'which supports' : 'number of supports'}, Binance)` },
    dv_bubbles:{ format:(v: number) => amount(Math.abs(v)), title:(p: any) => `Absorption Bubbles (${['USDT', total(p), 'futures', 'Binance'].filter(Boolean).join(', ')})` },
  };
};
/** the rate a contract pays when nobody is in a hurry: 0.01 % each 8 hours, 0.005 % each 4, a year of it */
const NORMAL = 10.95;
/** the settings only the chosen measure reads */
const WHEN: Record<string, (p: any) => boolean> = { quiet:p => signsOf(p), retest_within:p => p.retest !== false, retest_atr:p => p.retest !== false, retest_away:p => p.retest !== false, fund_pct:p => p.fund !== false, len:p => !byStructure(p), smi_k_length:byStructure, smi_d_length:byStructure, smi_ema_length:byStructure, smi_threshold:byStructure, one_signal_per_level:byStructure, ref_sd:p => p.ref === 'Standard deviation', ref_pct:p => p.ref === 'Percentile', ref_len:p => p.ref !== 'Off' && p.ref !== 'Average', ref_avg:p => p.ref === 'Average', roll:p => p.show !== 'Cumulative' && p.on_fade !== false, trend:p => p.on_fade !== false || p.on_close !== false, mark_style:p => p.marks !== false, usual_len:p => ON.some(k => k !== 'on_fade' && p[k] !== false), ref_of:p => p.ref !== 'Off', ref_color:p => (p.ref ?? 'Off') !== 'Off',
  /* a limit of Exhaustion is asked while its sign is counted */ fade_left:p => p.on_fade !== false, held_pct:p => p.on_held !== false, held_moved:p => p.on_held !== false, close_pct:p => p.on_close !== false, liq_pct:p => p.on_liq !== false, crowd_pct:p => p.on_crowd !== false,
  /* the two limits mark a candle while no line does */ big_pct:p => (p.ref ?? 'Off') === 'Off', moved:p => (p.ref ?? 'Off') === 'Off' };
/** the line of these is of both parts together, which their line form does not draw: no reference line there */
const TOGETHER = new Set(['dv_oi_flow', 'dv_strength']), lineless = (key: string, p: any) => TOGETHER.has(key) && p.plot === 'Line';

const nth = (v: number) => { const n = Math.round(v), t = n % 100, u = n % 10; return n + (t > 10 && t < 14 ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th') };
const mark = (up: boolean, text: string) => `<b class="${up ? 'up' : 'down'}">${text}</b>`;
/** how unusual the value is, in the words of the chosen measure (Open Interest alone, which stays as it was: the user 2026-12-27, "Ya, kecuali Open Interest") */
export function unusual(p: any, score: number | null, st: number | null): string {
  if (score === null || score === undefined) return '';
  const pct = p.ref === 'Percentile';
  const out = st === 1 ? mark(true, pct ? 'unusually high' : 'above the band') : st === -1 ? mark(false, pct ? 'unusually low' : 'below the band') : '';
  return [pct ? `${nth(Math.max(1, score))} percentile` : `${Math.abs(score) < .05 ? '' : sign(score)}${Math.abs(score).toFixed(1)} SD`, out].filter(Boolean).join(' ');
}
/** what the figure of candle i says, in a sentence ("jadi meaningnya straightforward"): no standard deviation and no percentile, those stay in the settings */
const SAYS: Record<string, (raw: any, i: number, p: any) => string> = {
  dv_open_interest:(raw, i, p) => { const c = p.show !== 'Change %' ? raw.change[i] : null; return [c === null ? '' : `${sign(c)}${Math.abs(c).toFixed(2)}% in ${p.change_len} candles`, versus(raw, i, p, unusual(p, raw.score[i], raw.st[i]))].filter(Boolean).join(' · ') },
  dv_funding:(raw, i, p) => { const v = (p.show === 'Paid rate' ? raw.paid : raw.rate)[i], year = p.per === 'A payment' ? null : v;
    return `<b>${v > 0 ? 'Longs pay shorts' : v < 0 ? 'Shorts pay longs' : 'Nobody pays'}</b>` + [year === null || year < 0 ? '' : Math.abs(year - NORMAL) < .3 ? 'the normal rate' : year > NORMAL ? 'above the normal rate' : 'under the normal rate', odd(raw, i, p)].filter(Boolean).map(x => ` · ${x}`).join('') },
  dv_liquidations:(raw, i, p) => { const l = -raw.long[i], h = raw.short[i], big = far((l > h ? raw.bar_l : raw.bar_s)[i] === 1, p); return !l && !h ? 'None' : l > h ? ink(true, `Longs forced to sell${big}`) : ink(false, `Shorts forced to buy${big}`) },
  /* against the line that is drawn; without one, against the coin's own last 300 candles (A3-6: "As usual" stood beside a bar the chosen line had marked) */
  dv_long_short:(raw, i, p) => { const line = !!p.ref && p.ref !== 'Off', x = (line ? raw.st : raw.usual)?.[i] ?? null, side = p.show === 'Short %' ? 'short' : 'long', avg = line && p.ref === 'Average';
    return [x === null ? '' : `<b>${avg ? `${x === 1 ? 'Above' : x === -1 ? 'Below' : 'At'} its average of ${p.ref_avg}` : x === 1 ? `More ${side} than usual` : x === -1 ? `Fewer ${side} than usual` : 'As usual'}</b>`, 'accounts, not size'].filter(Boolean).join(' · ') },
  dv_ls_zscore:(raw, i, p) => `${Math.abs(raw.z[i]) > p.sd ? mark(raw.z[i] > 0, raw.z[i] > 0 ? 'More longs than usual' : 'Fewer longs than usual') : '<b>About as usual</b>'} · ratio ${raw.ls[i].toFixed(2)}, usually ${raw.mean[i].toFixed(2)}`,
  dv_ls_top:(raw, i, p) => raw.top[i] !== null || p.ref_of === 'All accounts' && raw.st?.[i] ? (x => x && `${p.ref_of === 'All accounts' ? 'All accounts' : 'Top traders'} ${x}`)(p.ref && p.ref !== 'Off' ? odd(raw, i, p) : '') : raw.top.slice(i).every((x: number | null) => x === null) ? 'Top traders follow a day later' : 'No top traders on this candle',
  dv_oi_flow:(raw, i, p) => [oneState(p) ? WAYS.find(([k]) => raw[k]?.[i])?.[1] ?? 'futures price or open interest did not move' : '', lineless('dv_oi_flow', p) ? '' : bothFar(raw, i, p, 'Buildup', 'Closing')].filter(Boolean).join(' · '),
  dv_trap:(raw, i, p) => { if (trapView(p)) { const more = raw.share[i] >= 0, odd = far(raw.tone[i] % 2 === 1, p, more) || (isLit(p) && p.ref !== 'Average' && raw.st?.[i] === (more ? -1 : 1) ? ', unusually few of them' : '');
      return `${ink(more, `More ${more ? 'longs' : 'shorts'} at a loss${odd}`)} · ${trapView(p) === 'share' ? fold(raw.ratio[i]) : `${share(50 + raw.share[i])} long`} · long ${amount(-raw.trap_l[i])}, short ${amount(raw.trap_s[i])}` }
    const l = -raw.trap_l[i], h = raw.trap_s[i], long = l > h, at = (long ? raw.in_l : raw.in_s)[i], big = (long ? raw.big_l : raw.big_s)[i] === 1; if (!Math.max(l, h) || at === null) return 'Nobody';
    const gone = 100 * (raw.px[i] / at - 1) * (long ? 1 : -1); const side = long ? 'longs' : 'shorts';
    /* the figure is of those at a loss alone, the price of all the recent ones (audit-5, F2) */
    return `${ink(long, `${long ? 'Longs' : 'Shorts'} at a loss${far(big, p) === ', unusual' ? ', unusually many' : far(big, p)}`)} · all ${side} of ${daysOf(p)} averaged ${at >= 1000 ? whole.format(Math.round(at)) : +at.toPrecision(5)}, now ${pct1(gone)}` },
  dv_taker_futures:(raw, i, p) => who(raw, i, p), dv_taker_spot:(raw, i, p) => who(raw, i, p),
  dv_strength:(raw, i, p) => [['Futures', raw.fut[i], raw.pf[i]], ['Spot', raw.spot[i], raw.ps[i]]].map(([name, v, b]) => v === null ? `${name} –` : `${name} ${ink(v >= 0, `${v >= 0 ? 'HAKA' : 'HAKI'} ${times(v)}`)} (${b.toFixed(0)}% buy)`).concat(lineless('dv_strength', p) ? [] : bothFar(raw, i, p, 'HAKA', 'HAKI') || []).join(' · '),
  dv_absorption:(raw, i, p) => took(raw, i, raw.big[i] === 1, p), dv_bubbles:(raw, i, p) => raw.shown[i] === 1 ? took(raw, i, true, p) : '',
};
/** five rows, each as high as its name on the axis (17 px: closer, the names are pushed off their rows), and the legend under them; the title's lines come on top */
/** a count drawn as bars: under its name and over its colours 60 px of drawing, so its steps can be told apart (ERRORS M1852); a share's has the row of its filters too */
export const BARS_NEED = 104;
export const ROWS_NEED = Math.ceil((SIGNS + .6) * 17) + 32;
/** Exhaustion: which of its two views, what each sign is called for a buyer and for a seller, and what it is counted from */
const signsOf = (p: any) => p.show === 'Signs';
/** what was read, not what it may mean: "shorts crowded" was said while most accounts were long, "short covering" while the longs closed as much (the check of 2026-12-31, ERRORS M1826) */
const SIGN_SAID = [['HAKA fading', 'buying held back', 'positions closing', 'shorts liquidated', 'more long than usual'], ['HAKI fading', 'selling held back', 'positions closing', 'longs liquidated', 'less long than usual']], SIGN_FROM = ['HAKA/HAKI', 'flow held back', 'open interest', 'liquidations', 'funding and accounts'];
const inBits = (bits: number, names: readonly string[]) => names.filter((_, k) => bits >> k & 1).join(', ');
/** the sentence of a candle. `keys`: the switches of the signs, `said`: what each is called for a buyer and for a seller, `from`: what it is counted from; `tell`: signs that a longer sentence of their own
    follows, left out of the list of this candle's. On a candle where too few signs can be told for the mark to be reached there is no number, and that is said */
/** a phone's pane: its sentence has some 85 px at 360 beside the button of the filters, so it says one thing, whole (KS-01, ERRORS M1835); the marks on the price say the rest */
export const narrow = (): boolean => typeof document !== 'undefined' && document.documentElement.classList.contains('ind-narrow');
export const exhaustionSays = (keys: readonly string[], said: readonly (readonly string[])[], from: readonly string[], tell: (raw: any, i: number) => number = () => 0) => (raw: any, i: number, p: any): string => {
  if (!asked(p, keys)) return 'No sign is switched on'; const side = raw.far[i], up = side > 0, count = (b: boolean) => (b ? raw.buy : raw.sell)[i], miss = raw.miss[i], of = toldOf(miss, p, keys), small = narrow();
  if (side ? count(up) === null : raw.buy[i] === null || raw.sell[i] === null) return small ? 'Too few signs' : `Only ${of} of ${asked(p, keys)} signs can be told on this candle, too few to count · not known: ${inBits(miss, from)}`;
  if (!side) return small ? 'Near average' : 'Price is near its average';
  if (small) { const two = count(up) && count(!up), short = (b: boolean) => ink(!b, `${two ? b ? 'B' : 'S' : b ? 'Buyers' : 'Sellers'} ${Math.abs(count(b))}/${of}`); return count(up) ? [short(up), two ? short(!up) : ''].filter(Boolean).join(' · ') : 'Far, no sign' }
  /** the count of one side: of the signs that can be told, those of this candle first and apart from them ("earlier") those of the candles before that still count */
  const one = (b: boolean, n: number): string => { const k = b ? 'b' : 's', bits = raw[`signs_${k}`][i], past = raw[`past_${k}`][i], names = said[b ? 0 : 1], now = inBits(bits & ~past & ~tell(raw, i), names), before = inBits(bits & past, names);
    return [ink(!b, `${b ? 'Buyer' : 'Seller'} exhaustion ${Math.abs(count(b))} of ${n}`), now, before && `earlier: ${before}`].filter(Boolean).join(' · ') };
  const now = farBy(side * raw.dist[i], p), where = `${up ? 'above' : 'below'} its average`;
  return [count(up) ? one(up, of) : now ? `Price is far ${where}, no sign yet` : `Price is no longer far ${where}, no sign`, count(up) && !now ? 'price is no longer far' : '',
    count(!up) ? one(!up, asked(p, keys)) : '', asked(p, keys) < markOf(p) ? `the mark of ${markOf(p)} cannot be reached with ${asked(p, keys)} switched on` : '', miss ? `not known here: ${inBits(miss, from)}` : ''].filter(Boolean).join(' · ') };
SAYS.dv_exhaustion = exhaustionSays(ON, SIGN_SAID, SIGN_FROM);
/** what its colours mean, for a coin and a share */
export const exhaustionKeys = (p: any, signs: boolean): Key[] => signs ? [['r0', 1, 'Tanda pembeli mulai habis'], ['r0', 3, 'Tanda penjual mulai habis'], ['r0', 0, 'Pucat, merah atau hijau: harga belum jauh, tidak dihitung'], ['r0', 4, 'Tidak ada tanda (kosong: belum bisa diketahui)']]
  : [['buy', 1, `Pembeli mulai habis, ${markOf(p)} tanda atau lebih`], ['buy', 0, 'Kurang dari itu'], ['sell', 1, `Penjual mulai habis, ${markOf(p)} tanda atau lebih`], ['sell', 0, 'Kurang dari itu']];
/** the sentence of a candle: the breakout in play, what supported it, what did not, where, and how it stands; without one, the levels a close would have to be beyond. Then what is no part of the score:
    whether the price came back to the level and held there, and whether funding is crowded to that side. A phone has room for how many and how it ended; the rows show which */
export const breakoutSays = (keys: readonly string[], said: readonly (readonly string[])[], from: readonly string[], price: (v: number) => string) => (raw: any, i: number, p: any): string => {
  if (raw.bar[i] === null) return '';
  const small = narrow(), side = raw.side[i], up = side > 0, state = raw.state[i], age = raw.age[i], back = raw.re?.[i] ?? null, crowded = raw.rate?.[i] === 1;
  const retest = back === null ? '' : back > 0 ? `<b>retest of ${price(raw.re_at[i])} held</b>` : back < 0 ? (side === null ? `<b>retest of ${price(raw.re_at[i])} failed</b>` : '') : raw.re_age[i] ? `retest of ${price(raw.re_at[i])}: not yet, ${raw.re_age[i]} of ${Math.max(1, Math.floor(+p.retest_within || 20))}` : '';
  if (side === null) { const h = raw.hi[i], l = raw.low[i], none = 'broken already, the next one is not formed yet';
    if (small) return back > 0 ? 'Retest held' : back < 0 ? 'Retest failed' : 'No breakout';      // the levels stand on the price by their names
    return [retest, 'No breakout', h === null && l === null ? `resistance and support ${none}` : `resistance ${h === null ? none : price(h)} · support ${l === null ? none : price(l)}`].filter(Boolean).join(' · ') }
  const of = toldOf(raw.miss[i], p, keys), many = Math.abs(raw.bar[i]);
  if (small) return `${ink(up, `${up ? 'Up' : 'Dn'} ${many}/${of}`)} ${state < 0 ? 'failed' : state > 0 ? 'held' : 'open'}`;
  const bits = raw.bits[i], on = keys.reduce((b, k, j) => p[k] !== false ? b | 1 << j : b, 0), left = on & ~bits & ~raw.miss[i], far = raw.dist[i];
  return [ink(up, `Breakout ${up ? 'up' : 'down'} ${many} of ${of}`), inBits(bits, said[up ? 0 : 1]), left ? `without: ${inBits(left, from)}` : '', `closed beyond ${up ? 'resistance' : 'support'} ${price(raw.level[i])}${far === null || Number.isNaN(far) ? '' : ` by ${far.toFixed(2)} ATR`}`,
    state < 0 ? `<b>failed: closed back ${up ? 'below' : 'above'} it after ${age}</b>` : state > 0 ? `<b>held for ${age}</b>` : age ? `${age} of ${Math.max(1, Math.floor(+p.hold || 5))} to hold` : 'this candle', raw.was?.[i] ? `the breakout ${raw.was_s[i] > 0 ? 'up' : 'down'} before it <b>${raw.was[i] > 0 ? 'held' : 'failed'}</b>` : '', raw.miss[i] ? `not known: ${inBits(raw.miss[i], from)}` : '', retest,
    crowded ? `<b style="color:var(--amber,#b45309)">funding crowded: ${up ? 'longs' : 'shorts'} pay</b>` : '', raw.rec_n[i] >= 10 ? `${many >= markOf(p) ? 'strong' : 'weak'} ones before it on this chart: ${raw.rec_k[i]} of ${raw.rec_n[i]} held` : ''].filter(Boolean).join(' · ') };
SAYS.dv_breakout = breakoutSays(BREAK_ON, [['HAKA large', 'volume high', 'clear break', 'new positions', 'spot buying'], ['HAKI large', 'volume high', 'clear break', 'new positions', 'spot selling']], ['HAKA/HAKI', 'volume', 'a clear break', 'new positions', 'spot'], priceText);
export const breakoutKeys = (p: any, signs: boolean): Key[] => signs ? [['r0', 3, 'Mendukung breakout naik'], ['r0', 1, 'Mendukung breakout turun'], ['r0', 4, 'Tidak ada, atau belum terjadi'], ['r0', 2, p.quiet === 'Thin bars' ? 'Pucat: gagal. Tipis: ada, tetapi tidak sedang breakout' : 'Pucat: harga kembali masuk (gagal)'], ...(p.fund !== undefined && p.fund !== false ? [['r6', 1, 'Funding terlalu ramai (di luar skor)'] as Key] : [])]
  : [['bar', 3, `Tembus ke atas, ${markOf(p)} dukungan atau lebih`], ['bar', 2, 'Kurang dari itu'], ['bar', 1, `Tembus ke bawah, ${markOf(p)} dukungan atau lebih`], ['bar', 0, 'Kurang dari itu'], ['bar', 4, 'Gagal: harga kembali masuk']];
SAYS.dv_short_interest = (raw, i, p) => SAYS.dv_long_short(raw, i, { ...p, show:'Short %' });
SAYS.dv_cvd_futures = SAYS.dv_cvd_spot = (raw, i, p) => { const b = raw.buyers[i], up = b >= 50, far = p.show === 'Per candle' ? (p.ref === 'Average' ? '' : raw.st[i] === (up ? 1 : -1) ? ', unusual' : isLit(p) && raw.st[i] === (up ? -1 : 1) ? ', unusually weak' : '') : '';
  return [b === null ? '' : ink(up, `${up ? 'Buyers' : 'Sellers'} ${(up ? b : 100 - b).toFixed(0)}% of volume${far}`), p.show === 'Per candle' && p.ref !== 'Average' ? '' : odd(raw, i, p)].filter(Boolean).join(' · ') };
/** beyond its reference line, in words; `up` false: the lower line of a comparison around its middle */
const far = (is: boolean, p: any, up = true) => !is || !p.ref || p.ref === 'Off' ? '' : p.ref === 'Average' ? `, ${up ? 'above' : 'below'} the average of ${p.ref_avg}` : ', unusual';
/** the same of the two totals on either side of zero, each by its name */
const bothFar = (raw: any, i: number, p: any, above: string, below: string) => !p.ref || p.ref === 'Off' ? '' : ([[raw.far_a, above], [raw.far_b, below]] as [any, string][]).filter(([f]) => f?.[i] === 1).map(([, name]) => `<b>${name} ${p.ref === 'Average' ? `above the average of ${p.ref_avg}` : 'unusually much'}</b>`).join(' · ');
/** green for longs and buyers, red for shorts and sellers, in every futures pane */
const ink = (long: boolean, text: string) => mark(long, text);
/** `weak`: outside the band on the other side of the middle, orange with the contrast on for being less than usual (A3-4) */
const weak = (is: boolean, p: any) => is && isLit(p) && p.ref !== 'Average' ? ', unusually weak' : '';
const who = (raw: any, i: number, p: any) => { const b = raw.pct[i], up = b >= 50; return ink(up, `${up ? 'Buyers' : 'Sellers'} ${p.show === 'Buyers %' ? 'ahead' : `${(up ? b : 100 - b).toFixed(1)}%`}${far((up ? raw.big_b : raw.big_s)[i] === 1, p, up || p.show !== 'Buyers %')}${weak(p.show === 'Buyers %' && raw.st?.[i] === (up ? -1 : 1), p)}`) };
const took = (raw: any, i: number, big: boolean, p: any) => { const x = raw.net[i], sold = x < 0; return `${big ? ink(sold, `${sold ? 'Selling' : 'Buying'} absorbed${far(true, p)}`) : `<b>${Math.abs((raw.took ?? raw.held)[i]) > .5 * Math.abs(x) ? 'Partly absorbed' : 'Price followed'}</b>`} · ${amount(Math.abs(x))} net ${sold ? 'sold' : 'bought'}, price ${pct1(raw.ret[i])}, usually ${pct1(raw.usual[i])}` };
const versus = (raw: any, i: number, p: any, other: string) => p.ref !== 'Average' ? other : raw.up[i] === null ? '' : raw.st[i] === 1 ? mark(true, `above its average of ${p.ref_avg}`) : raw.st[i] === -1 ? `below its average of ${p.ref_avg}` : `at its average of ${p.ref_avg}`;
const odd = (raw: any, i: number, p: any) => p.ref === 'Off' ? '' : versus(raw, i, p, raw.st[i] === 1 ? mark(true, 'unusually high') : raw.st[i] === -1 ? mark(false, 'unusually low') : '');
/** the candles a figure is measured against before it can say anything, by the formula (formulas.ts) */
const window = (p: any, n: number) => Math.max(5, Math.floor(+p.big_len || n)), absorbing = (p: any) => window(p, 300) + 2 * rolling(p);
export const NEEDS: Record<string, (p: any) => number> = { dv_cvd_futures:p => p.show === 'Per candle' ? rolling(p) : 0, dv_cvd_spot:p => p.show === 'Per candle' ? rolling(p) : 0, dv_liquidations:rolling, dv_oi_flow:p => rolling(p) + +byPrice(p), dv_taker_futures:rolling, dv_taker_spot:rolling,
  dv_strength:p => window(p, 100) + rolling(p), dv_absorption:absorbing, dv_bubbles:absorbing, dv_exhaustion:p => Math.max(2, Math.floor(+p.avg_len || 50)), dv_breakout:p => byStructure(p) ? [p.smi_k_length, p.smi_d_length, p.smi_ema_length].reduce((n: number, x) => n + Math.max(1, Math.floor(+x || 1)), 0) : Math.max(2, Math.floor(+p.len || 20)) + 1, dv_open_interest:p => p.show === 'Change %' ? +p.change_len + 1 : 0 };
/** by the price a candle is one of the four, and what made it so is said beside it (the contract's own price, from close to close: the candle drawn is the spot's, and can have the other colour, A3-1-F3); the total of several candles can hold all four */
const oneState = (p: any) => byPrice(p) && rolling(p) === 1, WAYS: [string, string][] = [['xl', 'futures price up, open interest up'], ['xs', 'futures price down, open interest up'], ['yl', 'futures price down, open interest down'], ['ys', 'futures price up, open interest down']];
/** a candle with its data and yet no figure: another one of the rolling ones is not known, or the price went against the flow over all the candles it is compared with */
export const lacking = (key: string, i: number, raw: any, p: any, last = false): string => key === 'dv_trap' && raw?.trap_l?.[i] === 0 && raw.trap_s[i] === 0 ? 'Nobody' : key === 'dv_absorption' && (raw?.net?.[i] ?? null) !== null && (raw.ret[i] ?? null) !== null ? 'Price did not follow the flow in the candles before: no usual move to compare with' : key === 'dv_exhaustion' && (raw?.far?.[i] ?? null) !== null ? SAYS.dv_exhaustion(raw, i, p) : key === 'dv_breakout' && raw?.bar ? raw.bar[i] !== null ? SAYS.dv_breakout(raw, i, p) : i + 1 >= NEEDS.dv_breakout(p) ? 'No resistance or support has formed yet' : ''
  : !last && NEEDS[key] && p.roll > 1 && p.show !== 'Cumulative' ? `Part of the last ${rolling(p)} candles is not known` : '';
/** the words after the value on candle i: what it says, or why there is none */
export function said(key: string, i: number, raw: any, p: any, last: number, state: string, late: boolean, why = ''): string {
  if (state !== 'ready') return state === 'loading' ? 'Loading' : state === 'failed' ? 'Could not be loaded: trying again' : 'No futures data for this coin';
  if (!raw) return '';
  if (linesOf(key, p).every(k => (raw[k]?.[i] ?? null) === null)) return why ? why : i < last ? 'No data on this candle' : late ? 'Live figures are late' : 'Read when the candle closes';
  return [SAYS[key](raw, i, p), late && i === last ? 'live figures are late' : ''].filter(Boolean).join(' · ');
}

/** the colours of a pane in words, at its bottom left, in the user's language ("Bahasa Indonesia", 2026-12-27): [output, palette index (null: its one colour), words] */
type Key = [string, number | null, string];
const FOUR = (k: string, up: string, down: string): Key[] => [[k, 1, `${up}, luar biasa`], [k, 0, up], [k, 3, `${down}, luar biasa`], [k, 2, down]], LINE = (...of: [string, string][]): Key[] => of.map(([k, t]) => [k, null, t]);
const KEYS: Record<string, (p: any) => Key[]> = {
  dv_cvd_futures:p => cvdKeys(p), dv_cvd_spot:p => cvdKeys(p),
  dv_open_interest:p => p.plot === 'Line' ? LINE([p.show === 'Change %' ? 'change_l' : 'oi_l', p.show === 'Change %' ? 'Perubahan open interest' : 'Open interest']) : p.ref === 'Off' && p.show !== 'Change %' ? LINE(['oi', 'Open interest']) : over(p, p.show === 'Change %' ? 'change' : 'oi', 'Naik', 'Turun'),
  dv_funding:p => { const k = p.show === 'Paid rate' ? 'paid' : 'rate'; return p.plot === 'Line' ? LINE([`${k}_l`, 'Funding']) : over(p, k, 'Long bayar short', 'Short bayar long') },
  dv_liquidations:p => p.plot === 'Line' ? LINE(['short_l', 'Short ditutup paksa'], ['long_l', 'Long ditutup paksa']) : sides(p, ['long', 'Long ditutup paksa', 'Long'], ['short', 'Short ditutup paksa', 'Short']),
  dv_long_short:p => p.plot === 'Line' ? LINE(['ls', p.show === 'Ratio' ? 'Akun long per akun short' : p.show === 'Long %' ? 'Akun yang long' : 'Akun yang short']) : p.ref === 'Off' ? LINE(['ls_b', 'Akun']) : over(p, 'ls_b', '', ''),
  dv_short_interest:p => p.plot === 'Line' ? LINE(['short', 'Akun yang short']) : p.ref === 'Off' ? LINE(['short_b', 'Akun yang short']) : over(p, 'short_b', '', ''),
  dv_ls_zscore:p => p.plot === 'Line' ? LINE(['z_l', 'Jarak dari kebiasaan']) : [['z', 1, 'Akun long jauh lebih banyak dari biasa'], ['z', 0, 'Sedikit lebih banyak'], ['z', 3, 'Akun long jauh lebih sedikit dari biasa'], ['z', 2, 'Sedikit lebih sedikit']],
  dv_ls_top:p => LINE([p.plot === 'Line' ? 'all' : 'all_b', 'Semua akun (jumlah akun)'], ['top', 'Top trader (besar posisi)']),
  dv_oi_flow:p => { const [a, b, c, d] = p.plot === 'Line' ? ['xl', 'xs', 'yl', 'ys'] : ['open_l', 'open_s', 'close_l', 'close_s']; return LINE([a, 'Long buildup'], [b, 'Short buildup'], [c, 'Long unwinding'], [d, 'Short covering']) },
  dv_trap:p => trapView(p) ? p.plot === 'Line' ? LINE([`${trapView(p)}_l`, trapView(p) === 'share' ? 'Porsi long yang terjebak' : 'Long dibagi short']) : middle(p, trapView(p)!, 'Lebih banyak long terjebak', 'Lebih banyak short terjebak') : p.plot === 'Line' ? LINE(['trap_l_l', 'Long terjebak'], ['trap_s_l', 'Short terjebak']) : sides(p, ['trap_l', 'Long terjebak'], ['trap_s', 'Short terjebak']),
  dv_taker_futures:p => takerKeys(p), dv_taker_spot:p => takerKeys(p),
  dv_strength:p => p.plot === 'Line' ? LINE(['fut', 'Futures'], ['spot', 'Spot']) : LINE(['up_f', 'Futures HAKA'], ['up_s', 'Spot HAKA'], ['dn_f', 'Futures HAKI'], ['dn_s', 'Spot HAKI']),
  dv_exhaustion:p => exhaustionKeys(p, signsOf(p)), dv_breakout:p => breakoutKeys(p, signsOf(p)),
  dv_absorption:p => p.plot === 'Line' ? LINE(['took_l_l', 'Jual ditahan pembeli'], ['took_s_l', 'Beli ditahan penjual']) : p.ref && p.ref !== 'Off' ? sides(p, ['took_l', 'Jual ditahan pembeli', 'Jual ditahan'], ['took_s', 'Beli ditahan penjual', 'Beli ditahan']) : [['took_l', 1, 'Jual besar ditahan pembeli'], ['took_l', 0, 'Jual, sebagian ditahan'], ['took_s', 1, 'Beli besar ditahan penjual'], ['took_s', 0, 'Beli, sebagian ditahan']],
};
/** what the pale colour says: within the line, and also a candle that has none yet, for the line needs its candles first (check round 2026-12-30, A3-1-F1: the largest liquidation of HYPE's
    life, in the first 300 days, read "wajar"). `gauge`: how many of the candles in view are measured (`gaugeOf`) */
export type Gauge = 'every' | 'some' | 'none';
const within = (p: any, t: string): string => p.gauge === 'none' ? 'belum terukur' : p.gauge === 'some' ? `${t} atau belum terukur` : t;
const NAMES: Record<string, string> = { Average:'rata-rata', Percentile:'batas persentil', 'Standard deviation':'pita' };
/** two sizes on either side of zero, each full beyond its own line and pale within it: [output, its words, the shorter ones of the pale] */
const sides = (p: any, ...of: [string, string, string?][]): Key[] => of.flatMap(([k, t, less = t]): Key[] => p.ref === 'Off' ? [[k, 1, t]] : p.ref === 'Average' ? [[k, 1, `${t}, di atas rata-rata`], [k, 0, `${less}, ${within(p, 'di bawahnya')}`]] : [[k, 1, `${t}, luar biasa`], [k, 0, `${less}, ${within(p, 'wajar')}`]]);
/** a comparison around its middle */
const middle = (p: any, k: string, up: string, down: string): Key[] => p.ref === 'Off' ? [[k, 1, up], [k, 3, down]] : p.ref === 'Average' ? [[k, 1, `${up}, di atas rata-rata`], [k, 0, up], [k, 3, `${down}, di bawah rata-rata`], [k, 2, down]] : FOUR(k, up, down);
/** bars read against a line are green above it and grey not; the others by their sign */
const over = (p: any, k: string, up: string, down: string): Key[] => against('', p, { k, r:'histogram' }) ? [[k, 1, `Di atas ${NAMES[p.ref]}`], [k, 0, p.gauge === 'none' ? 'Belum terukur' : within(p, `Tidak di atas ${NAMES[p.ref]}`)]] : p.ref === 'Off' ? [[k, 1, up], [k, 3, down]] : FOUR(k, up, down);
const cvdKeys = (p: any): Key[] => p.show === 'Cumulative' ? p.plot === 'Line' ? LINE(['cvd', 'CVD']) : p.ref === 'Off' ? LINE(['cvd_b', 'CVD']) : over(p, 'cvd_b', '', '') : p.plot === 'Line' ? LINE(['delta_l', 'Beli dikurangi jual']) : over(p, 'delta', 'Pembeli unggul', 'Penjual unggul');
const takerKeys = (p: any): Key[] => p.show === 'Buyers %' ? p.plot === 'Line' ? LINE(['share_l', 'Porsi pembeli']) : middle(p, 'share', 'Pembeli unggul', 'Penjual unggul') : p.plot === 'Line' ? LINE(['buy_l', 'Beli agresif'], ['sell_l', 'Jual agresif'])
  : sides(p, ['buy', 'Beli agresif'], ['sell', 'Jual agresif']);

/** the legend while the contrast is on: what is beyond the line and what is not; which side is which where the colour no longer says it */
const SIDES: Record<string, (p: any) => string> = { dv_cvd_futures:p => p.show === 'Cumulative' ? '' : 'atas beli, bawah jual', dv_cvd_spot:p => p.show === 'Cumulative' ? '' : 'atas beli, bawah jual', dv_funding:() => 'atas long bayar short, bawah sebaliknya',
  dv_liquidations:() => 'atas short, bawah long', dv_trap:p => trapView(p) ? 'atas lebih banyak long, bawah short' : 'atas short, bawah long', dv_taker_futures:() => 'atas beli, bawah jual', dv_taker_spot:() => 'atas beli, bawah jual', dv_absorption:() => 'atas jual ditahan, bawah beli ditahan' };
function litKeys(key: string, p: any): Key[] {
  /* a figure with one line on either side is marked beyond the upper and the lower one: a small positive rate too, which is unusual for being low (A3-1-F2) */
  const [out, inside] = p.ref === 'Average' ? ['di atas rata-rata', within(p, 'di bawahnya')] : [banded(key, p) ? 'luar biasa tinggi atau rendah' : 'luar biasa', within(p, 'wajar')], cap = (t: string) => t[0].toUpperCase() + t.slice(1);
  const two = (a: string, x: string, b: string, y: string, way: string): Key[] => [[a, 1, `${x}, ${out} (${way})`], [b, 1, `${y}, ${out}`], [a, 0, `${x}, ${inside}`], [b, 0, `${y}, ${inside}`]];
  if (key === 'dv_strength') return two('up_f', 'Futures', 'up_s', 'Spot', 'atas HAKA, bawah HAKI');
  if (key === 'dv_oi_flow') return two('open_l', 'Long', 'open_s', 'Short', 'atas buildup, bawah closing');
  const now = KEYS[key](p); if (key === 'dv_ls_top') { const all = p.ref_of === 'All accounts', [k, , t] = now[all ? 0 : 1]; return [[k, 1, `${t}, ${out}`], [k, 0, cap(inside)], all ? [now[1][0], 0, now[1][2]] : now[0]] as Key[] }
  const side = SIDES[key]?.(p); return [[now[0][0], 1, cap(out) + (side ? ` (${side})` : '')], [now[0][0], 0, cap(inside)]];
}
/** the candles the Z-Score's usual is made of (formulas.ts) */
export const zNeeds = (p: any, step: number) => Math.max(20, Math.round(Math.max(1, +p.days || 30) * DAY / step));
/** whether candle i has a figure and no line to be read against yet */
export const unread = (key: string, raw: any, p: any, i: number): boolean => (p.ref ?? 'Off') !== 'Off' && !lineless(key, p) && linesOf(key, p).some(k => (raw[k]?.[i] ?? null) !== null) && (raw.st ? raw.st[i] ?? null : raw.up?.[i] ?? raw.lo?.[i] ?? null) === null;
export const gaugeOf = (key: string, raw: any, p: any, [from, to]: [number, number]): Gauge => { if (!raw || (p.ref ?? 'Off') === 'Off') return 'every'; let not = 0, all = 0;
  for (let i = Math.max(0, from); i <= to; i++) if (linesOf(key, p).some(k => (raw[k]?.[i] ?? null) !== null)) { all++; if (unread(key, raw, p, i)) not++ } return !not ? 'every' : not < all ? 'some' : 'none' };
/** the figures of candle i there are up to it, of those its line needs */
export const unreadWhy = (key: string, raw: any, p: any, i: number): string => { if (!unread(key, raw, p, i)) return ''; const k = linesOf(key, p).find(x => (raw[x]?.[i] ?? null) !== null)!, need = p.ref === 'Average' ? Math.max(2, Math.floor(+p.ref_avg || 20)) : Math.max(5, Math.floor(+p.ref_len || 100));
  let have = 0; for (let j = i; j >= 0 && have < need; j--) if ((raw[k][j] ?? null) !== null) have++; return have < need ? `not measured yet: the reference line needs ${need} candles (${have} so far)` : 'not measured: too little in the candles before for a reference line' };
/** the figures whose candle is the sum of what was traded in it */
export const SUMMED = new Set(['dv_cvd_futures', 'dv_cvd_spot', 'dv_liquidations', 'dv_oi_flow', 'dv_taker_futures', 'dv_taker_spot', 'dv_strength', 'dv_absorption', 'dv_bubbles']);
/** the reading each of them needs, which follows its candle and can stop coming by itself (B3-1) */
export const READS: Record<string, 'oi' | 'ls'> = { dv_open_interest:'oi', dv_oi_flow:'oi', dv_trap:'oi', dv_long_short:'ls', dv_short_interest:'ls', dv_ls_zscore:'ls', dv_ls_top:'ls' }, READ_NAMES = { oi:'Open interest', ls:'The account ratio' };
export const clock = (t: number) => `${new Date(t * 1000).toISOString().slice(11, 16)} UTC`;
/** the first candle with the figure an indicator is counted from: the chart can be years older than the contract, whose candles alone are history (A3-1-F4) */
const begun = new WeakMap<object, Map<string, number>>();
export const firstOf = (D: any, key: string): number => { let m = begun.get(D); if (!m) begun.set(D, m = new Map()); const col = /_spot$/.test(key) ? 's' : READS[key] ?? 'f'; let k = m.get(col); if (k === undefined) { k = D[col].findIndex((x: any) => x !== null); m.set(col, k! < 0 ? D[col].length : k!) } return m.get(col)! };
/** by who was aggressive the parts are added up from the 5 minutes whose open interest is known: where the rest is large, that is said (B3-5) */
export const partly = (D: any, k: number, R: number): boolean => { let net = 0, all = 0; for (let i = k - R + 1; i <= k; i++) { if (i < 1 || D.xl[i] === null) return false; net += D.xl[i] + D.xs[i] - D.yl[i] - D.ys[i]; all += D.xl[i] + D.xs[i] + D.yl[i] + D.ys[i] }
  const a = D.oi[k - R] ?? null, b = D.oi[k] ?? null; return b === null || a !== null && Math.abs(net - (b - a)) > .1 * Math.max(all, Math.abs(b - a)) };
/** the switch stands under the settings of the line it reads */
function withSwitch(key: string, inputs: any[]): any[] {
  const at = inputs.findLastIndex((q: any) => /^ref/.test(q.key)); if (at < 0 || key === 'dv_bubbles') return inputs;
  return [...inputs.slice(0, at + 1), { key:'ref_color', label:'Contrast colour above the line', labelOf:(p: any) => banded(key, p) ? 'Contrast colour outside the band' : 'Contrast colour above the line', kind:'bool', def:false }, ...inputs.slice(at + 1)];
}

/** what an indicator's definition says without a chart: its words, when a setting is asked, the lines of a choice, its colours and its scale. `coin`: the unit of its figures; `view`: the candles
    a chart shows, for a legend that says how many of them are measured */
export function lookOf(r: any, base: any, coin: string, tf: string, view: () => [number, number] = () => [0, -1]) {
  return {
    ...base, ...words(coin, tf)[r.key],
    /* the value's own colour in the legend: open interest's against its line, a bar's by its sign; null: the colour it is drawn in */
    inkOf:(pt: any, i: number, v: number, raw: any) => r.key === 'dv_oi_flow' ? INKS[OWN[pt.o.k] ?? pt.o.k] : FIXED[pt.o.k] ? FIXED[pt.o.k] : pt.o.lit ? (onZero(r.key, pt.o) && v ? (v > 0 ? 'var(--green)' : 'var(--red)') : 'var(--text)') : pt.o.contrast ? (raw.hit[i] === 1 ? 'var(--green)' : 'var(--text-2)') : pt.kind === 'hist' && onZero(r.key, pt.o) ? (v > 0 ? 'var(--green)' : v < 0 ? 'var(--red)' : 'var(--text-3)') : null, noteClass:'dv-note', noteOuts:r.outs.map((o: any) => o.k),
    /* the eye of the legend on the pane itself: kept with the settings, never a row among them */
    inputs:[...withSwitch(r.key, base.inputs).map((q: any) => TOGETHER.has(r.key) && /^ref/.test(q.key) ? { ...q, when:(p: any) => !lineless(r.key, p) && (WHEN[q.key]?.(p) ?? true) } : WHEN[q.key] ? { ...q, when:WHEN[q.key] } : q), ...(KEYS[r.key] ? [{ key:'legendShut', label:'Colour legend shut', kind:'bool', def:false, when:() => false }] : [])],
    /* the figure of Show in the form of Plot; an average is one line, under its own name */
    outsOf:(p: any) => COUNTS.has(r.key) ? r.outs.filter((o: any) => o.r === 'state' || (o.mute ? !signsOf(p) : o.r === 'bubble' ? r.key === 'dv_breakout' ? drawsOnPrice(p) : p.marks !== false : linesOf(r.key, p).includes(o.k))) : r.outs.filter((o: any) => o.r === 'state' || (o.mute ? (p.ref ?? 'Off') !== 'Off' && !lineless(r.key, p) && (o.k === 'up' || p.ref !== 'Average' || STACKS.has(r.key) && !oneSided(r.key, p)) : linesOf(r.key, p).includes(figureOf(o)) && (o.k === 'top' || o.r === 'bubble' || (o.r === 'histogram') === (p.plot !== 'Line'))))
      .map((o: any) => o.mute && p.ref === 'Average' ? { ...o, label:o.k === 'up' ? 'Average line' : 'Average line below zero' } : litOn(r.key, p) && hitOf(r.key, p, o) ? { ...o, lit:true, contrast:true, ...(paler(r.key, o.k) ? { alpha:.42 } : {}), paletteFrom:hitOf(r.key, p, o), palette:[CONTRAST_GREY, CONTRAST], paletteLabels:banded(r.key, p) ? ['Inside the band', 'Outside the band'] : ['Below the line', 'Above the line'] }
        : r.key === 'dv_ls_top' && o.k === 'top' && litOn(r.key, p) && p.ref_of === 'All accounts' ? { ...o, palette:[OTHER], paletteFrom:'other', paletteFixed:true }      // the line not measured: no second orange beside the contrast's (A3-9)
        : against(r.key, p, o) ? { ...o, contrast:true, paletteFrom:'hit', palette:[CONTRAST_GREY, '#089981'], paletteLabels:['Below the line', 'Above the line'] } : o)
      .concat(litOn(r.key, p) ? [...new Set(['lit', ...(r.key === 'dv_ls_top' ? ['other'] : []), ...Object.values(HITS[r.key] ?? {})])].filter(k => !r.outs.some((o: any) => o.k === k)).map(k => ({ k, label:k, r:'state', role:'internal_state_not_plot', vis:false, w:1, rule:'', cond:'' })) : []),
    ...(KEYS[r.key] ? { keys:(p: any, raw?: any) => { const gauge = gaugeOf(r.key, raw, p, view()), q = { ...p, gauge }, now = litOn(r.key, p) ? litKeys(r.key, q) : KEYS[r.key](q);
      return gauge === 'none' ? now.filter(([k, i]) => !(i === 1 || i === 3) || !now.some(([x, j]) => x === k && j === i - 1)) : now } } : {}),      // nothing in view has a line: nothing is beyond one
    /* the band never flattens the figure: the pane follows the figure, with a little room to see the band's edge; a level's bars start at
       the lowest in view (117,000 and 116,000 coins from zero are the same bar), the others stand on zero */
    scaleOf:(pt: any, whole: Range, seen?: () => Range | null) => { if (COUNTS.has(r.key)) return pt.o.mute ? null : pt.o.base === undefined ? { minValue:-SIGNS, maxValue:SIGNS } : { minValue:Math.min(0, pt.o.base - .2), maxValue:SIGNS + .6 };      // always out of five: a pane of one sign is not as tall as one of four
      if (pt.o.mute) return r.key === 'dv_ls_zscore' ? whole : null;      // its two lines are what it is read against
      const at = pt.kind === 'hist' && !onZero(r.key, pt.o) ? seen?.() ?? whole : whole;
      if (pt.kind === 'hist' && onZero(r.key, pt.o)) return { minValue:Math.min(0, at.minValue), maxValue:Math.max(0, at.maxValue) };
      const pad = (at.maxValue - at.minValue) * (pt.kind === 'hist' ? .18 : .06); return { minValue:at.minValue - pad, maxValue:at.maxValue + pad } },
  };
}
