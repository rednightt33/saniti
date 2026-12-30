/* EXEC-ASSET-DERIVATIVES (the user 2026-12-27; mockup v1, "Ok boleh"): what the registry form does not say of DV01-DV17: which lines a choice
   shows, how a figure is written, the words beside it, and where the figures come from (data/derivatives.ts). The formulas are
   formulas.ts. This module is the alias '@edge-lab-deriv' of the lab build only (vite.config.ts). */
import './deriv.css';
import { FORMS, PUBLISHED_DAYS, RATIO_TOP, byPrice, isLit, rolling, trapDays } from './formulas';
import { heldOn, type HeldRow } from './held';
import ROWS from './registry.json';
import { contractOf, DAY, rowSeconds, startOf, type Contract } from '../../../data/derivatives';
import { numberFormat } from '../../../data/intlCache';
import { CONTRAST, CONTRAST_GREY } from '../../../data/refLine';
import { codeText } from '../../../../../shared/instrument-code';
import { derivHooks, type DerivApi } from '../../derivHooks';
import { entryDef } from './entryDef';
import { inventoryDef } from './inventoryDef';
import { ALERT_OUTPUTS, alertRefusal, alertUnit } from './alertOutputs';

const whole = numberFormat('en-US');
const units: [number, string][] = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
const scaled = (a: number): [number, string] => { let k = units.findIndex(([n]) => a >= (n === 1e3 ? 1e4 : n)); if (k > 0 && +(a / units[k][0]).toFixed(2) >= 1000) k--; return k >= 0 ? [a / units[k][0], units[k][1]] : [a, ''] };       // 999,999 is 1.00M, never "1000.00K" (A3-17)
const minus = (v: number) => v < 0 ? '−' : '', sign = (v: number) => v < 0 ? '−' : v > 0 ? '+' : '';
/** under a hundredth of a coin (one of BTC's quiet candles) two figures, never "0.00" */
const small = (n: number) => n < .01 ? String(+n.toPrecision(2)) : n.toFixed(2);
const amount = (v: number) => { const [n, u] = scaled(Math.abs(v)); return !v ? '0' : minus(v) + (u || n < 100 ? small(n) : whole.format(Math.round(n))) + u };
/** the axis keeps four figures: its column stays as narrow as every other indicator's */
const axis = (v: number) => { const [n, u] = scaled(Math.abs(v)); return !v ? '0' : minus(v) + (n >= 1000 ? whole.format(Math.round(n)) : n >= 10 ? n.toFixed(n >= 100 ? (u ? 1 : 0) : u ? 2 : 1) : small(n)) + u };

/** the lines each choice of Show draws (the first one: no such choice), the band beside them */
const LINES: Record<string, Record<string, string[]>> = {
  dv_cvd_futures:{ Cumulative:['cvd'], 'Per candle':['delta'] }, dv_cvd_spot:{ Cumulative:['cvd'], 'Per candle':['delta'] },
  dv_open_interest:{ Level:['oi'], 'Change %':['change'] }, dv_funding:{ 'Running rate':['rate'], 'Paid rate':['paid'] },
  dv_long_short:{ Ratio:['ls'], 'Long %':['ls'], 'Short %':['ls'] }, dv_liquidations:{ '':['short', 'long'] }, dv_short_interest:{ '':['short'] }, dv_ls_zscore:{ '':['z'] }, dv_ls_top:{ '':['all', 'top'] }, dv_oi_flow:{ '':['open_l', 'open_s', 'close_l', 'close_s', 'xl', 'xs', 'yl', 'ys'] },
  dv_trap:{ USDT:['trap_l', 'trap_s'], 'Long %':['share'], 'Long ÷ short':['ratio'] }, dv_entry:{ '':['in_l', 'in_s', 'in_b'] }, dv_inventory:{ '':['inv_oi', 'inv_l', 'inv_s', 'inv_b'] }, dv_inventory_price:{ '':['inv_oi', 'inv_l', 'inv_s', 'inv_b'] }, dv_taker_futures:{ 'Buyers %':['share'], 'Value (USDT)':['buy', 'sell'] }, dv_taker_spot:{ 'Buyers %':['share'], 'Value (USDT)':['buy', 'sell'] },
  dv_strength:{ '':['up_s', 'up_f', 'dn_s', 'dn_f', 'fut', 'spot'] }, dv_absorption:{ '':['took_l', 'took_s'] }, dv_bubbles:{ '':['held', 'net'] },
};
interface Range { minValue: number; maxValue: number }
/** the figures of one candle alone: their bars stand on zero and take their colour from the sign. The others are levels */
const FLOW = new Set(['delta', 'change', 'rate', 'paid', 'long', 'z']), figureOf = (o: any): string => FORMS[o.k] ?? o.k;
const STACKS = new Set(['dv_liquidations', 'dv_oi_flow', 'dv_trap', 'dv_taker_futures', 'dv_taker_spot', 'dv_strength', 'dv_absorption']);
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
const linesOf = (key: string, p: any) => LINES[key][p?.show ?? ''] ?? Object.values(LINES[key])[0];
/** two decimals under one percent, and no sign on what reads zero: "price 0.0%, usually −0.0%" compared nothing (A3-15) */
const pct1 = (v: number) => { const a = Math.abs(v), t = a.toFixed(a < .995 ? 2 : 1); return +t ? `${sign(v)}${t}%` : '0%' }, share = (v: number) => `${v.toFixed(1)}%`, times = (v: number) => `${Math.abs(v).toFixed(1)}×`;
/** the stretch the Z-Score's usual is measured over, as it is: 20 candles at least, so 20 weeks or months where the days asked for are fewer */
const usualOf = (days: number, tf: string) => { const c = tf === 'W' ? 7 : tf === 'M' ? 30 : rowSeconds(tf) / 86400, n = Math.max(20, Math.round(Math.max(1, +days || 30) / c)); return tf === 'W' ? `${n} weeks` : tf === 'M' ? `${n} months` : c === 1 || n > 20 ? `${Math.round(n * c)} days` : `${n} candles` };
/** the trap's view: its sides in USDT, the longs' part, or how many times one side is the other */
const trapView = (p: any): 'share' | 'ratio' | null => p.show === 'Long %' ? 'share' : p.show === 'Long ÷ short' ? 'ratio' : null;
/** how many times one side is the other, from the logarithm drawn; where the bars stop: more than that */
const fold = (v: number) => { const n = 10 ** Math.abs(v); return n > RATIO_TOP * .999 ? `>${RATIO_TOP}×` : `${n.toFixed(1)}×` };
const daysOf = (p: any) => `${trapDays(p)} ${trapDays(p) === 1 ? 'day' : 'days'}`;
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
    dv_bubbles:{ format:(v: number) => amount(Math.abs(v)), title:(p: any) => `Absorption Bubbles (${['USDT', total(p), 'futures', 'Binance'].filter(Boolean).join(', ')})` },
  };
};
/** the rate a contract pays when nobody is in a hurry: 0.01 % each 8 hours, 0.005 % each 4, a year of it */
const NORMAL = 10.95;
/** the settings only the chosen measure reads */
const WHEN: Record<string, (p: any) => boolean> = { ref_sd:p => p.ref === 'Standard deviation', ref_pct:p => p.ref === 'Percentile', ref_len:p => p.ref !== 'Off' && p.ref !== 'Average', ref_avg:p => p.ref === 'Average', roll:p => p.show !== 'Cumulative', ref_of:p => p.ref !== 'Off', ref_color:p => (p.ref ?? 'Off') !== 'Off',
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
const NEEDS: Record<string, (p: any) => number> = { dv_cvd_futures:p => p.show === 'Per candle' ? rolling(p) : 0, dv_cvd_spot:p => p.show === 'Per candle' ? rolling(p) : 0, dv_liquidations:rolling, dv_oi_flow:p => rolling(p) + +byPrice(p), dv_taker_futures:rolling, dv_taker_spot:rolling,
  dv_strength:p => window(p, 100) + rolling(p), dv_absorption:absorbing, dv_bubbles:absorbing, dv_open_interest:p => p.show === 'Change %' ? +p.change_len + 1 : 0 };
/** by the price a candle is one of the four, and what made it so is said beside it (the contract's own price, from close to close: the candle drawn is the spot's, and can have the other colour, A3-1-F3); the total of several candles can hold all four */
const oneState = (p: any) => byPrice(p) && rolling(p) === 1, WAYS: [string, string][] = [['xl', 'futures price up, open interest up'], ['xs', 'futures price down, open interest up'], ['yl', 'futures price down, open interest down'], ['ys', 'futures price up, open interest down']];
/** a candle with its data and yet no figure: another one of the rolling ones is not known, or the price went against the flow over all the candles it is compared with */
export const lacking = (key: string, i: number, raw: any, p: any, last = false): string => key === 'dv_trap' && raw?.trap_l?.[i] === 0 && raw.trap_s[i] === 0 ? 'Nobody' : key === 'dv_absorption' && (raw?.net?.[i] ?? null) !== null && (raw.ret[i] ?? null) !== null ? 'Price did not follow the flow in the candles before: no usual move to compare with'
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
  dv_absorption:p => p.plot === 'Line' ? LINE(['took_l_l', 'Jual ditahan pembeli'], ['took_s_l', 'Beli ditahan penjual']) : p.ref && p.ref !== 'Off' ? sides(p, ['took_l', 'Jual ditahan pembeli', 'Jual ditahan'], ['took_s', 'Beli ditahan penjual', 'Beli ditahan']) : [['took_l', 1, 'Jual besar ditahan pembeli'], ['took_l', 0, 'Jual, sebagian ditahan'], ['took_s', 1, 'Beli besar ditahan penjual'], ['took_s', 0, 'Beli, sebagian ditahan']],
};
/** what the pale colour says: within the line, and also a candle that has none yet, for the line needs its candles first (check round 2026-12-30, A3-1-F1: the largest liquidation of HYPE's
    life, in the first 300 days, read "wajar"). `gauge`: how many of the candles in view are measured (`gaugeOf`) */
type Gauge = 'every' | 'some' | 'none';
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
const zNeeds = (p: any, step: number) => Math.max(20, Math.round(Math.max(1, +p.days || 30) * DAY / step));
/** whether candle i has a figure and no line to be read against yet */
export const unread = (key: string, raw: any, p: any, i: number): boolean => (p.ref ?? 'Off') !== 'Off' && !lineless(key, p) && linesOf(key, p).some(k => (raw[k]?.[i] ?? null) !== null) && (raw.st ? raw.st[i] ?? null : raw.up?.[i] ?? raw.lo?.[i] ?? null) === null;
export const gaugeOf = (key: string, raw: any, p: any, [from, to]: [number, number]): Gauge => { if (!raw || (p.ref ?? 'Off') === 'Off') return 'every'; let not = 0, all = 0;
  for (let i = Math.max(0, from); i <= to; i++) if (linesOf(key, p).some(k => (raw[k]?.[i] ?? null) !== null)) { all++; if (unread(key, raw, p, i)) not++ } return !not ? 'every' : not < all ? 'some' : 'none' };
/** the figures of candle i there are up to it, of those its line needs */
export const unreadWhy = (key: string, raw: any, p: any, i: number): string => { if (!unread(key, raw, p, i)) return ''; const k = linesOf(key, p).find(x => (raw[x]?.[i] ?? null) !== null)!, need = p.ref === 'Average' ? Math.max(2, Math.floor(+p.ref_avg || 20)) : Math.max(5, Math.floor(+p.ref_len || 100));
  let have = 0; for (let j = i; j >= 0 && have < need; j--) if ((raw[k][j] ?? null) !== null) have++; return have < need ? `not measured yet: the reference line needs ${need} candles (${have} so far)` : 'not measured: no reference line on this candle' };
/** the figures whose candle is the sum of what was traded in it */
const SUMMED = new Set(['dv_cvd_futures', 'dv_cvd_spot', 'dv_liquidations', 'dv_oi_flow', 'dv_taker_futures', 'dv_taker_spot', 'dv_strength', 'dv_absorption', 'dv_bubbles']);
/** the reading each of them needs, which follows its candle and can stop coming by itself (B3-1) */
const READS: Record<string, 'oi' | 'ls'> = { dv_open_interest:'oi', dv_oi_flow:'oi', dv_trap:'oi', dv_long_short:'ls', dv_short_interest:'ls', dv_ls_zscore:'ls', dv_ls_top:'ls' }, READ_NAMES = { oi:'Open interest', ls:'The account ratio' };
const clock = (t: number) => `${new Date(t * 1000).toISOString().slice(11, 16)} UTC`;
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

/* a list of their own beside data/indRegistry.json (the user's plan, 2026-12-27): the Screener, the Backtest and the alerts read that one,
   and none of them has a coin's contract; an id no list of theirs holds is lab (catalog/releases.json) */
derivHooks.rows = ROWS;
/* EXEC-COIN-ALERTS: an alert reads them by the same list as the worker (alertOutputs.ts) */
const rowOf = (id: string) => (ROWS as any[]).find(r => r.id === id), outsOfId = (id: string) => ALERT_OUTPUTS[rowOf(id)?.key] ?? [];
derivHooks.alerts = { has:id => outsOfId(id).length > 0, name:id => rowOf(id)?.name ?? null,
  outputs:(id, p) => { const key = rowOf(id)?.key; return !key || alertRefusal(key, p) ? [] : outsOfId(id).filter(o => !o.when || o.when(p)).map(o => ({ k:o.k, label:o.label, kind:o.kind, unit:alertUnit(key, o, p), positive:!!o.pos })) },
  output:(id, k) => { const o = outsOfId(id).find(x => x.k === k); return o ? { label:o.label, kind:o.kind, positive:!!o.pos } : null } };
const heard = new Map<string, { c: Contract; end: () => void }>();     // the chart built last listens, by timeframe; the one before it no more
derivHooks.def = (r, base, api: DerivApi) => {
  if (!LINES[r.key]) return null;
  for (const { end } of heard.values()) end(); heard.clear();
  /* asked with the first value one of the indicators needs, never with the chart: a chart without them reads nothing */
  const contract = (tf: string) => {
    const c = contractOf(api.symbol, tf), was = heard.get(tf);
    if (was?.c !== c) { was?.end(); const end = c.listen(() => { if (!api.again()) { end(); if (heard.get(tf)?.c === c) heard.delete(tf) } }); heard.set(tf, { c, end }); api.hold(c.first) }
    return c;
  };
  const figures = () => contract(api.tf);
  if (r.key === 'dv_entry') return entryDef(r, base, api, contract, codeText(api.symbol), amount, pct1);
  if (/^dv_inventory/.test(r.key)) return inventoryDef(r, base, api, contract, codeText(api.symbol), amount, axis);
  const last = api.keys.length - 1;
  /* the trap over another number of days than the published 3 is counted here, from the hours on a chart of an hour or longer: nearer than from its own candles, whose positions
     would all stand at one price; the chart's own candles before the hours begin. On a shorter chart its own, and the hours before its file begins */
  const step = rowSeconds(api.tf), starts = api.keys.map(startOf), DAYS = { W:7, M:31 } as Record<string, number>, ends = starts.map((t, i) => starts[i + 1] && DAYS[api.tf] ? starts[i + 1] : t + (DAYS[api.tf] ? DAYS[api.tf] * DAY : step));
  const fine = () => step > 3600 ? contract('1h') : figures(), far = () => step < 3600 ? contract('1h') : figures(); let memo: { key: string; out: any } | null = null;
  const waits = () => far().state === 'loading' || fine().state === 'loading';
  const held = (days: number) => { const a = far(), b = fine(); if (waits()) return null;
    const key = [days, a.version, b.version].join(); if (memo?.key === key) return memo.out;
    const rows = (c: Contract, to: number): HeldRow[] => c.between(-Infinity, to).map(r => ({ ...r, end:r.t + rowSeconds(c.tf) })), from = a === b || b.state !== 'ready' ? Infinity : b.begins();
    memo = { key, out:heldOn([...rows(a, from), ...(from < Infinity ? rows(b, Infinity) : [])], days, starts, ends) }; return memo.out };
  const other = (p: any) => r.key === 'dv_trap' && trapDays(p) !== PUBLISHED_DAYS;
  return {
    ...base, ...words(codeText(api.symbol), api.tf)[r.key], job:undefined,
    /* the value's own colour in the legend: open interest's against its line, a bar's by its sign; null: the colour it is drawn in */
    inkOf:(pt: any, i: number, v: number, raw: any) => r.key === 'dv_oi_flow' ? INKS[OWN[pt.o.k] ?? pt.o.k] : FIXED[pt.o.k] ? FIXED[pt.o.k] : pt.o.lit ? (onZero(r.key, pt.o) && v ? (v > 0 ? 'var(--green)' : 'var(--red)') : 'var(--text)') : pt.o.contrast ? (raw.hit[i] === 1 ? 'var(--green)' : 'var(--text-2)') : pt.kind === 'hist' && onZero(r.key, pt.o) ? (v > 0 ? 'var(--green)' : v < 0 ? 'var(--red)' : 'var(--text-3)') : null, noteClass:'dv-note', noteOuts:r.outs.map((o: any) => o.k),
    /* the eye of the legend on the pane itself: kept with the settings, never a row among them */
    inputs:[...withSwitch(r.key, base.inputs).map((q: any) => TOGETHER.has(r.key) && /^ref/.test(q.key) ? { ...q, when:(p: any) => !lineless(r.key, p) && (WHEN[q.key]?.(p) ?? true) } : WHEN[q.key] ? { ...q, when:WHEN[q.key] } : q), ...(KEYS[r.key] ? [{ key:'legendShut', label:'Colour legend shut', kind:'bool', def:false, when:() => false }] : [])],
    /* the figure of Show in the form of Plot; an average is one line, under its own name */
    outsOf:(p: any) => r.outs.filter((o: any) => o.r === 'state' || (o.mute ? (p.ref ?? 'Off') !== 'Off' && !lineless(r.key, p) && (o.k === 'up' || p.ref !== 'Average' || STACKS.has(r.key) && !oneSided(r.key, p)) : linesOf(r.key, p).includes(figureOf(o)) && (o.k === 'top' || o.r === 'bubble' || (o.r === 'histogram') === (p.plot !== 'Line'))))
      .map((o: any) => o.mute && p.ref === 'Average' ? { ...o, label:o.k === 'up' ? 'Average line' : 'Average line below zero' } : litOn(r.key, p) && hitOf(r.key, p, o) ? { ...o, lit:true, contrast:true, ...(paler(r.key, o.k) ? { alpha:.42 } : {}), paletteFrom:hitOf(r.key, p, o), palette:[CONTRAST_GREY, CONTRAST], paletteLabels:banded(r.key, p) ? ['Inside the band', 'Outside the band'] : ['Below the line', 'Above the line'] }
        : r.key === 'dv_ls_top' && o.k === 'top' && litOn(r.key, p) && p.ref_of === 'All accounts' ? { ...o, palette:[OTHER], paletteFrom:'other', paletteFixed:true }      // the line not measured: no second orange beside the contrast's (A3-9)
        : against(r.key, p, o) ? { ...o, contrast:true, paletteFrom:'hit', palette:[CONTRAST_GREY, '#089981'], paletteLabels:['Below the line', 'Above the line'] } : o)
      .concat(litOn(r.key, p) ? [...new Set(['lit', ...(r.key === 'dv_ls_top' ? ['other'] : []), ...Object.values(HITS[r.key] ?? {})])].filter(k => !r.outs.some((o: any) => o.k === k)).map(k => ({ k, label:k, r:'state', role:'internal_state_not_plot', vis:false, w:1, rule:'', cond:'' })) : []),
    ...(KEYS[r.key] ? { keys:(p: any, raw?: any) => { const gauge = gaugeOf(r.key, raw, p, api.view()), q = { ...p, gauge }, now = litOn(r.key, p) ? litKeys(r.key, q) : KEYS[r.key](q);
      return gauge === 'none' ? now.filter(([k, i]) => !(i === 1 || i === 3) || !now.some(([x, j]) => x === k && j === i - 1)) : now } } : {}),      // nothing in view has a line: nothing is beyond one
    compute:(p: any) => api.live ? api.run(r.key, p, other(p) ? { ...figures().on(api.keys), held } as any : figures().on(api.keys)) : api.run(r.key, p, undefined as any),
    note:(i: number, raw: any, p: any, shift = 0) => { if (!api.live) return 'Needs live data'; if (i - shift > last) return ''; const c = contractOf(api.symbol, api.tf), k = i - shift, D: any = c.state === 'ready' ? c.on(api.keys) : null;
      const quiet = D && k === last && READS[r.key] ? c.quietSince()[READS[r.key]] : null, stopped = quiet === null ? '' : `${READ_NAMES[READS[r.key]]} stopped coming at ${clock(quiet)}`, before = r.key === 'dv_ls_zscore' && D ? D.lsBefore.filter((x: any) => x !== null).length : 0, have = D ? before + k + 1 - firstOf(D, r.key) : 0, need = r.key === 'dv_ls_zscore' ? zNeeds(p, D?.step ?? DAY) : NEEDS[r.key]?.(p) ?? 0;
      const more = !D || !raw ? [] : [unreadWhy(r.key, raw, p, k), r.key === 'dv_trap' && trapView(p) === 'ratio' && raw.st?.[k] && raw.up?.[k] === null ? `its reference line lies beyond ${RATIO_TOP}×` : '', r.key === 'dv_oi_flow' && !byPrice(p) && (raw.xl?.[k] ?? null) !== null && partly(D, k, rolling(p)) ? 'a part of the change in open interest is not known' : '',
        r.key === 'dv_strength' && raw.spot?.[k] === null && raw.fut[k] !== null && D.s[k] !== null && k + 1 - firstOf(D, 'x_spot') < need ? `spot needs ${need} candles (${k + 1 - firstOf(D, 'x_spot')} so far)` : '',
        SUMMED.has(r.key) && D.with[k] ? `with the ${D.with[k] * D.step / 60} minutes before it, which have no price candle` : ''].filter(Boolean), told = (t: string) => linesOf(r.key, p).every(x => (raw?.[x]?.[k] ?? null) === null) ? t : [t, ...more].filter(Boolean).join(' · ');
      /* a candle with a price and no buyers and sellers: a part of it came from another source; and the open interest of a 5-minute candle that has just closed */
      const wait = !D || r.key !== 'dv_trap' ? 0 : trapDays(p) - Math.floor((ends[k] - (other(p) ? far() : c).begins()) / DAY);
      return told(said(r.key, k, raw, p, last, other(p) && waits() ? 'loading' : c.state, c.late, stopped ? stopped : !D || D.c[k] === null || D.c[k] === undefined ? '' : D.f[k] === null ? 'A part of this candle is not known yet: Binance’s file of the day comes the next day' : wait > 0 ? `Needs ${daysOf(p)} of futures data (${trapDays(p) - wait} so far)` : have > 0 && have < need ? `Needs ${need} candles of ${firstOf(D, r.key) ? 'futures data' : 'history'} (${have} so far)` : D.step === 300 && k === last - 1 && D.oi[k] === null && !c.late ? 'Being read' : lacking(r.key, k, raw, p, k === last)))
        .replace('Top traders follow a day later', ends[k] <= starts[last] - 2 * DAY ? 'Binance has not given the top traders of this day yet' : 'Top traders follow a day later') },
    /* the band never flattens the figure: the pane follows the figure, with a little room to see the band's edge; a level's bars start at
       the lowest in view (117,000 and 116,000 coins from zero are the same bar), the others stand on zero */
    scaleOf:(pt: any, whole: Range, seen?: () => Range | null) => { if (pt.o.mute) return r.key === 'dv_ls_zscore' ? whole : null;      // its two lines are what it is read against
      const at = pt.kind === 'hist' && !onZero(r.key, pt.o) ? seen?.() ?? whole : whole;
      if (pt.kind === 'hist' && onZero(r.key, pt.o)) return { minValue:Math.min(0, at.minValue), maxValue:Math.max(0, at.maxValue) };
      const pad = (at.maxValue - at.minValue) * (pt.kind === 'hist' ? .18 : .06); return { minValue:at.minValue - pad, maxValue:at.maxValue + pad } },
  };
};
