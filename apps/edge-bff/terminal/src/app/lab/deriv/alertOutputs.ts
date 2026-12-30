/* EXEC-COIN-ALERTS (the user 2026-12-30: "supaya alert worker juga bisa mendeteksi kripto dan indikator-indikator futures"): what an alert can read of a coin's futures indicators, one list for the
   Terminal's alert window and the alert worker, so that neither offers what the other refuses. An output is made from the figures the pane draws (formulas.ts): a size that is drawn below zero is told as the
   size it is, a share drawn around zero as the percent it is. Lab items: only the lab build of the Terminal and the worker import this file. */
import { trapDays, PUBLISHED_DAYS } from './formulas';
import { asked, markOf } from './exhaustion';

type Col = (number | null)[]; type P = Record<string, any>; type O = Record<string, Col>;
/** value: a figure; state: 1 while it holds; event: 1 on the candle it happens */
export interface AlertOut { /** always above zero: a percent move of it has a meaning. A size that is often nothing at all has none: from zero no percent is a number, and 196 of 832 jumps of the liquidations were passed over (the audit of 2026-12-30, ERRORS M1769) */ pos?: true;
  /** a sum since the first candle that is loaded: its height is that of the files read and changes when an old one goes, so no number and no drawing stands beside it, only its own line and how far it moves (ERRORS M1769) */ running?: true;
  /** why it could never ring with these settings; null: it could */ refusal?: (p: P) => string | null;
  k: string; label: string; unit: string; kind: 'value' | 'state' | 'event'; /** offered with these settings only */ when?: (p: P) => boolean; from: (o: O, p: P) => Col }

const size = (c: Col): Col => c.map(v => v === null ? null : Math.abs(v)), plus = (c: Col, n: number): Col => c.map(v => v === null ? null : v + n), flag = (c: Col, f: (v: number) => boolean): Col => c.map(v => v === null ? null : +f(v));
/** 1 where `of` has a figure and `mark` says so. Without a line yet (too few candles before it) nothing is known, which is not "no": an alert on a line that never comes is refused when it is made, not left silent (ERRORS M1769) */
const marked = (of: Col, mark: Col | undefined, on: (v: number | null) => boolean, line: Col | undefined = mark): Col => of.map((v, i) => v === null || (line?.[i] ?? null) === null ? null : +on(mark?.[i] ?? null));
const lined = (p: P) => !!p.ref && p.ref !== 'Off', unitOf = (p: P) => p.unit === 'USDT' ? 'USDT' : 'coins';
/** a figure with one measure: above its line and, where it has one on either side, below it */
const sides = (of: (p: P) => string): AlertOut[] => [
  { k:'above', label:'Above its reference line', unit:'flag', kind:'state', when:lined, from:(o, p) => marked(o[of(p)], o.st, v => v === 1) },
  { k:'below', label:'Below its reference line', unit:'flag', kind:'state', when:lined, from:(o, p) => marked(o[of(p)], o.st, v => v === -1) }];
/** `line`: which of the pane's two lines the figure is read against, the upper one or the one below zero */
const beyond = (k: string, label: string, of: string, mark: string, line: 'up' | 'lo', when: (p: P) => boolean = () => true): AlertOut => ({ k, label:`${label} beyond its reference line`, unit:'flag', kind:'state', when:p => lined(p) && when(p), from:(o, p) => { /* no line although there were candles enough: hardly one had any of it, and nothing lies beyond a line that is not there. Before that it is not known */
    const need = p.ref === 'Average' ? Math.max(2, Math.floor(+p.ref_avg || 20)) : Math.max(5, Math.floor(+p.ref_len || 100)); let have = 0; return o[of].map((v, i) => v === null || ++have < need && (o[line]?.[i] ?? null) === null ? null : +(o[mark]?.[i] === 1)) } });
/** the figures that are always above zero, by their output's key */
const ABOVE_ZERO = new Set(['oi', 'buyers', 'ls', 'pct', 'buy', 'sell', 'share', 'accounts']);
const value = (k: string, label: string, unit: string, from: (o: O, p: P) => Col, when?: (p: P) => boolean): AlertOut => ({ k, label, unit, kind:'value', from, ...(when ? { when } : {}), ...(ABOVE_ZERO.has(k) ? { pos:true as const } : {}) });

const cvd: AlertOut[] = [value('delta', 'Taker buy minus sell', 'amount', o => o.delta, p => p.show !== 'Cumulative'), { ...value('cvd', 'CVD', 'amount', o => o.cvd, p => p.show === 'Cumulative'), running:true }, value('buyers', 'Buyers, % of volume', '%', o => o.buyers, p => p.show !== 'Cumulative'), ...sides(p => p.show === 'Cumulative' ? 'cvd' : 'delta')];
const inValue = (p: P) => p.show === 'Value (USDT)', inShare = (p: P) => !inValue(p);
const taker: AlertOut[] = [value('pct', 'Buyers, % of volume', '%', o => o.pct), value('buy', 'Taker buy', 'USDT', o => o.buy), value('sell', 'Taker sell', 'USDT', o => size(o.sell)),
  ...sides(() => 'pct').map(x => ({ ...x, when:(p: P) => lined(p) && inShare(p) })), beyond('buy_beyond', 'Taker buy', 'buy', 'big_b', 'up', inValue), beyond('sell_beyond', 'Taker sell', 'sell', 'big_s', 'lo', inValue)];
const trapSizes = (p: P) => p.show !== 'Long %' && p.show !== 'Long ÷ short';
/** a large flow the price did not follow, by its side */
const large = (k: string, label: string, side: number): AlertOut => ({ k, label, unit:'flag', kind:'event', from:(o, p) => (o.took ?? o.took_l).map((v, i) => { const t = o.took ? v : (o.took_l[i] ?? 0) + (o.took_s[i] ?? 0); return v === null || (o.usual?.[i] ?? null) === null || (o.up?.[i] ?? null) === null && p.ref && p.ref !== 'Off' && o.up ? null : +(o.big[i] === 1 && (t ?? 0) * side > 0) }) });
const STATE = (k: string, label: string, of: string): AlertOut => ({ k, label, unit:'flag', kind:'state', from:o => flag(o[of], v => v !== 0) });

/** Exhaustion: whether the marked number of signs stands on a side (`state`), or comes to it (`event`: the dot on the price). An alert reads what the pane draws: a sign that cannot be told is not
    counted there either. Read as "nothing is known", such a candle just before the mark kept a "starts" silent (none, not known, reached: no crossing; ERRORS M1822) */
const reaches = (p: P) => asked(p) >= markOf(p);
const ran = (k: string, label: string, kind: 'state' | 'event', side: number): AlertOut => ({ k, label, unit:'flag', kind, refusal:p => reaches(p) ? null : `has ${asked(p)} of its signs switched on and its mark is ${markOf(p)}, so this could never ring: switch more signs on, or lower the mark`,
  from:o => (side > 0 ? o.big_b : o.big_s).map((v, i) => v === null ? null : kind === 'state' ? v : +((o.dot[i] ?? 0) * side < 0)) });
const signs = (k: string, label: string, side: number): AlertOut => value(k, label, 'signs', o => side > 0 ? o.buy : size(o.sell));

/** by the indicator's key. Not here: All vs Top Traders (its figures come a day late), and what counts a period and not a candle (Loaders, the two Inventories) */
export const ALERT_OUTPUTS: Readonly<Record<string, readonly AlertOut[]>> = {
  dv_cvd_futures:cvd, dv_cvd_spot:cvd,
  dv_open_interest:[value('oi', 'Open interest', 'amount', o => o.oi, p => p.show !== 'Change %'), value('change', 'Change', '%', o => o.change), ...sides(p => p.show === 'Change %' ? 'change' : 'oi')],
  dv_funding:[value('rate', 'Running rate', 'rate', o => o.rate, p => p.show !== 'Paid rate'), value('paid', 'Paid rate', 'rate', o => o.paid, p => p.show === 'Paid rate'), ...sides(p => p.show === 'Paid rate' ? 'paid' : 'rate')],
  dv_liquidations:[value('long', 'Longs liquidated', 'amount', o => size(o.long)), value('short', 'Shorts liquidated', 'amount', o => o.short), beyond('long_beyond', 'Longs liquidated', 'long', 'bar_l', 'lo'), beyond('short_beyond', 'Shorts liquidated', 'short', 'bar_s', 'up')],
  dv_long_short:[value('ls', 'Accounts', 'accounts', o => o.ls), ...sides(() => 'ls')],
  dv_short_interest:[{ ...value('short', 'Accounts short', '%', o => o.short), pos:true }, ...sides(() => 'short')],
  dv_ls_zscore:[value('z', 'Distance from the usual', 'sd', o => o.z), value('ls', 'Long accounts per short account', 'ratio', o => o.ls)],
  dv_oi_flow:[STATE('is_xl', 'Long buildup', 'xl'), STATE('is_xs', 'Short buildup', 'xs'), STATE('is_yl', 'Long unwinding', 'yl'), STATE('is_ys', 'Short covering', 'ys'),
    value('xl', 'Long buildup, size', 'amount', o => o.xl), value('xs', 'Short buildup, size', 'amount', o => o.xs), value('yl', 'Long unwinding, size', 'amount', o => size(o.yl)), value('ys', 'Short covering, size', 'amount', o => size(o.ys)),
    beyond('up_beyond', 'Buildup', 'xl', 'far_a', 'up'), beyond('dn_beyond', 'Closing', 'yl', 'far_b', 'lo')],
  dv_trap:[value('trap_l', 'Longs at a loss', 'USDT', o => size(o.trap_l)), value('trap_s', 'Shorts at a loss', 'USDT', o => o.trap_s), value('share', 'Longs, % of both', '%', o => plus(o.share, 50)),
    beyond('long_beyond', 'Longs at a loss', 'trap_l', 'big_l', 'lo', trapSizes), beyond('short_beyond', 'Shorts at a loss', 'trap_s', 'big_s', 'up', trapSizes)],
  dv_taker_futures:taker, dv_taker_spot:taker,
  dv_strength:[value('fut', 'Futures', '×', o => o.fut), value('spot', 'Spot', '×', o => o.spot), beyond('up_beyond', 'HAKA', 'up_s', 'far_a', 'up'), beyond('dn_beyond', 'HAKI', 'dn_s', 'far_b', 'lo')],
  dv_absorption:[value('took_l', 'Selling absorbed', 'USDT', o => o.took_l), value('took_s', 'Buying absorbed', 'USDT', o => size(o.took_s)), large('large_l', 'Large selling absorbed', 1), large('large_s', 'Large buying absorbed', -1)],
  /* a mark on the price is one event for each time it comes; the state holds as long as the signs do */
  dv_exhaustion:[ran('mark_b', 'New buyer exhaustion', 'event', 1), ran('mark_s', 'New seller exhaustion', 'event', -1), ran('is_buy', 'Buyer exhaustion', 'state', 1), ran('is_sell', 'Seller exhaustion', 'state', -1), signs('buy', 'Buyer exhaustion, signs', 1), signs('sell', 'Seller exhaustion, signs', -1)],
  dv_bubbles:[large('large_l', 'Large selling absorbed', 1), large('large_s', 'Large buying absorbed', -1)],
};
/** the unit of an output with these settings, in words. Every setting that changes what a number of it means changes this: an alert that holds a number keeps the settings its number was given in (alertModel.ts followed,
    ERRORS M1782: "above 8", a year, read the rate of one payment after the chart was set to it, and never rang again) */
export const alertUnit = (key: string, x: AlertOut, p: P): string => x.unit === 'rate' ? p.per === 'A payment' ? '% a payment' : '% a year' : x.unit === 'accounts' ? p.show === 'Ratio' ? 'ratio' : p.show === 'Short %' ? '% short' : '% long'
  : x.unit !== 'amount' ? x.unit : key === 'dv_oi_flow' ? p.unit === 'USDT' ? 'USDT' : '% of OI' : unitOf(p);
/** why an alert cannot read the indicator with these settings, or this output of it; null: it can */
export const alertRefusal = (key: string, p: P, k?: string): string | null => k ? ALERT_OUTPUTS[key]?.find(o => o.k === k)?.refusal?.(p) ?? null : !ALERT_OUTPUTS[key] ? 'has no figure per candle an alert can read in time' : key === 'dv_trap' && trapDays(p) !== PUBLISHED_DAYS ? `is read over ${PUBLISHED_DAYS} rolling days in an alert (Rolling days ${PUBLISHED_DAYS})` : null;
