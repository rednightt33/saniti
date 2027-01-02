/* EXEC-COIN-ALERTS (the user 2026-12-30: "supaya alert worker juga bisa mendeteksi kripto dan indikator-indikator futures"): what an alert can read of a coin's futures indicators, one list for the
   Terminal's alert window and the alert worker, so that neither offers what the other refuses. An output is made from the figures the pane draws (formulas.ts): a size that is drawn below zero is told as the
   size it is, a share drawn around zero as the percent it is. Lab items: only the lab build of the Terminal and the worker import this file. */
import { BANDS, lineOver, trapDays, PUBLISHED_DAYS } from './formulas';
import { viewOf } from '../../../data/flowViews';
import { asked, markOf } from './exhaustion';
import { BREAK_ON, endedAt, retestAt } from './breakout';
import { ON as SIGN_SHARE_ON } from '../shares/exhaustion';
import { BREAK_SHARE_ON } from '../shares/breakout';
import SHARES from '../shares/registry.json' with { type:'json' };
import FLOWS from '../../../data/flowRegistry.json' with { type:'json' };
import { typedInvestors } from '../../../../../shared/broker-entries';

type Col = (number | null)[]; type P = Record<string, any>; export type Height = readonly [number, number]; type O = Record<string, Col>;
/** value: a figure; state: 1 while it holds; event: 1 on the candle it happens */
export interface AlertOut { /** the settings it is read with beside its own: what these outputs do not read is not waited for */ light?: P; /** of a share: reads the day's broker files and HAKA/HAKI, published after the close */ day?: true; /** always above zero: a percent move of it has a meaning. A size that is often nothing at all has none: from zero no percent is a number, and 196 of 832 jumps of the liquidations were passed over (the audit of 2026-12-30, ERRORS M1769) */ pos?: true;
  /** a sum since the first candle that is loaded: its height is that of the files read and changes when an old one goes, so no number and no drawing stands beside it, only its own line and how far it moves (ERRORS M1769) */ running?: true;
  /** why it could never ring with these settings; null: it could */ refusal?: (p: P) => string | null;
  /** where the figure stands in the pane with these settings, [k, b]: at k x itself + b (sold below zero: [-1, 0]; a part of a hundred around its middle: [1, -50]); null: this view does not draw it, so no line drawn there is compared with it
      (ERRORS M2073); absent: at itself */ pane?: (p: P) => Height | null;
  k: string; label: string; /** its name with these settings, where they change what it is */ named?: (p: P) => string | undefined; unit: string; kind: 'value' | 'state' | 'event'; /** offered with these settings only */ when?: (p: P) => boolean; from: (o: O, p: P) => Col }

const size = (c: Col): Col => c.map(v => v === null ? null : Math.abs(v)), plus = (c: Col, n: number): Col => c.map(v => v === null ? null : v + n), flag = (c: Col, f: (v: number) => boolean): Col => c.map(v => v === null ? null : +f(v));
/** 1 where `of` has a figure and `mark` says so. Without a line yet (too few candles before it) nothing is known, which is not "no": an alert on a line that never comes is refused when it is made, not left silent (ERRORS M1769) */
const marked = (of: Col, mark: Col | undefined, on: (v: number | null) => boolean, line: Col | undefined = mark): Col => of.map((v, i) => v === null || (line?.[i] ?? null) === null ? null : +on(mark?.[i] ?? null));
const lined = (p: P) => !!p.ref && p.ref !== 'Off', unitOf = (p: P) => p.unit === 'USDT' ? 'USDT' : 'coins';
/** a line in standard deviations over a few candles that nothing passes: one figure lies at most the root of (candles - 1) deviations from the mean it is part of (5 candles: 2) */
const tooWide = (p: P): string | null => (p.ref === BANDS || p.ref === 'Standard deviation') && (+p.ref_sd || 2) >= Math.sqrt(lineOver(p) - 1) ? `is read against ${+p.ref_sd || 2} standard deviations of only ${lineOver(p)} candles, which no candle can pass, so this could never ring: take more candles, or fewer standard deviations` : null;
const pastBand = (side: number) => side > 0 ? 'Spike in selling absorbed' : 'Spike in buying absorbed';
/** a figure with one measure: above its line and, where it has one on either side, below it */
const sides = (of: (p: P) => string): AlertOut[] => [
  { k:'above', label:'Above its reference line', unit:'flag', kind:'state', when:lined, refusal:tooWide, from:(o, p) => marked(o[of(p)], o.st, v => v === 1) },
  { k:'below', label:'Below its reference line', unit:'flag', kind:'state', when:lined, refusal:tooWide, from:(o, p) => marked(o[of(p)], o.st, v => v === -1) }];
/** `line`: which of the pane's two lines the figure is read against, the upper one or the one below zero */
const beyond = (k: string, label: string, of: string, mark: string, line: 'up' | 'lo', when: (p: P) => boolean = () => true): AlertOut => ({ k, label:`${label} beyond its reference line`, unit:'flag', kind:'state', when:p => lined(p) && when(p), refusal:tooWide, from:(o, p) => { /* no line although there were candles enough: hardly one had any of it, and nothing lies beyond a line that is not there. Before that it is not known */
    const need = lineOver(p); let have = 0; return o[of].map((v, i) => v === null || ++have < need && (o[line]?.[i] ?? null) === null ? null : +(o[mark]?.[i] === 1)) } });
/** the figures that are always above zero, by their output's key */
const ABOVE_ZERO = new Set(['oi', 'buyers', 'ls', 'pct', 'buy', 'sell', 'share', 'accounts']);
const value = (k: string, label: string, unit: string, from: (o: O, p: P) => Col, when?: (p: P) => boolean): AlertOut => ({ k, label, unit, kind:'value', from, ...(when ? { when } : {}), ...(ABOVE_ZERO.has(k) ? { pos:true as const } : {}) });

const ITSELF: Height = [1, 0], BELOW: Height = [-1, 0], MIDDLE: Height = [1, -50], nowhere = () => null, shown = (at: (p: P) => Height | null) => (x: AlertOut): AlertOut => ({ ...x, pane:at }), under = shown(() => BELOW), inRows = (p: P) => /^signs$/i.test(String(p.show));
const cvd: AlertOut[] = [value('delta', 'Taker buy minus sell', 'amount', o => o.delta, p => p.show !== 'Cumulative'), { ...value('cvd', 'CVD', 'amount', o => o.cvd, p => p.show === 'Cumulative'), running:true }, shown(nowhere)(value('buyers', 'Buyers, % of volume', '%', o => o.buyers, p => p.show !== 'Cumulative')), ...sides(p => p.show === 'Cumulative' ? 'cvd' : 'delta')];
/* Taker Buy/Sell in its four views (EXEC UD1172): every figure in each of them; the line is the one the view reads, and in Imbalance and Net that is the net's own range */
const inValue = (p: P) => viewOf(p.show) === 'value', inShare = (p: P) => viewOf(p.show) === 'share', ofNet = (p: P) => !inValue(p) && !inShare(p), range = (p: P) => p.ref === 'Standard deviation' ? 'normal range' : 'reference line';
const netSide = (word: string) => (p: P) => ofNet(p) ? `Net ${word} its ${range(p)}` : undefined;
const inImb = (p: P) => ofNet(p) && viewOf(p.show) === 'imb', hereOnly = (on: (p: P) => boolean, at: Height = ITSELF) => shown(p => on(p) ? at : null), inNet = (p: P) => inValue(p) || ofNet(p) && !inImb(p);
const taker: AlertOut[] = [hereOnly(inImb)(value('imb', 'Imbalance', '%', o => o.imb)), hereOnly(inShare, MIDDLE)(value('pct', 'Flow share', '%', o => o.pct)), hereOnly(inNet)(value('net', 'Net, bought minus sold', 'USDT', o => o.net)), hereOnly(inValue)(value('buy', 'Taker buy', 'USDT', o => o.buy)), hereOnly(inValue, BELOW)(value('sell', 'Taker sell', 'USDT', o => size(o.sell))),
  ...sides(p => ofNet(p) ? 'net' : 'pct').map(x => ({ ...x, named:netSide(x.k), when:(p: P) => lined(p) && !inValue(p) })),
  { k:'outside', label:'Net outside its reference line', named:netSide('outside'), unit:'flag', kind:'state', when:p => lined(p) && p.ref !== 'Average' && ofNet(p), refusal:tooWide, from:o => marked(o.net, o.dot, v => v === 1) }, beyond('buy_beyond', 'Taker buy', 'buy', 'big_b', 'up', inValue), beyond('sell_beyond', 'Taker sell', 'sell', 'big_s', 'lo', inValue)];
const trapSizes = (p: P) => p.show !== 'Long %' && p.show !== 'Long ÷ short';
/** a large flow the price did not follow, by its side */
const large = (k: string, label: string, side: number): AlertOut => ({ k, label, named:p => p.ref === BANDS ? pastBand(side) : undefined, unit:'flag', kind:'event', refusal:tooWide, from:(o, p) => (o.took ?? o.took_l).map((v, i) => { const t = o.took ? v : (o.took_l[i] ?? 0) + (o.took_s[i] ?? 0); return v === null || (o.usual?.[i] ?? null) === null || (o.up?.[i] ?? null) === null && p.ref && p.ref !== 'Off' && o.up ? null : +(o.big[i] === 1 && (t ?? 0) * side > 0) }) });
const STATE = (k: string, label: string, of: string): AlertOut => ({ k, label, unit:'flag', kind:'state', from:o => flag(o[of], v => v !== 0) });

/** Exhaustion: whether the marked number of signs stands on a side (`state`), or comes to it (`event`: the dot on the price). An alert reads what the pane draws: a sign that cannot be told is not
    counted there either. Read as "nothing is known", such a candle just before the mark kept a "starts" silent (none, not known, reached: no crossing; ERRORS M1827) */
const ran = (k: string, label: string, kind: 'state' | 'event', side: number, can: (p: P) => number = asked): AlertOut => ({ k, label, unit:'flag', kind, refusal:p => can(p) >= markOf(p) ? null : `has ${can(p)} of its signs switched on and its mark is ${markOf(p)}, so this could never ring: switch more signs on, or lower the mark`,
  from:o => (side > 0 ? o.big_b : o.big_s).map((v, i) => v === null ? null : kind === 'state' ? v : +((o.dot[i] ?? 0) * side < 0)) });
const signs = (k: string, label: string, side: number): AlertOut => shown(p => inRows(p) ? null : side > 0 ? ITSELF : BELOW)(value(k, label, 'signs', o => side > 0 ? o.buy : size(o.sell)));
const tired = (can?: (p: P) => number): AlertOut[] => [ran('mark_b', 'New buyer exhaustion', 'event', 1, can), ran('mark_s', 'New seller exhaustion', 'event', -1, can), ran('is_buy', 'Buyer exhaustion', 'state', 1, can), ran('is_sell', 'Seller exhaustion', 'state', -1, can), signs('buy', 'Buyer exhaustion, signs', 1), signs('sell', 'Seller exhaustion, signs', -1)];

/** Breakout Quality: what happens to a breakout, each an event of the candle on which it is known (the pane says it on that very candle). A strong one is counted on the breakout's own candle; the others are
    told by the prices alone, so they are read without the supports (`light`) and wait for no figure of the contract. `can`: how many supports can be counted with these settings */
const ALONE: P = { ...Object.fromEntries(BREAK_ON.map(k => [k, false])), fund:false };
const breaks = (can: (p: P) => number): AlertOut[] => ([[1, 'up'], [-1, 'dn']] as [number, string][]).flatMap(([side, k]) => { const way = side === 1 ? 'up' : 'down', on = (label: string, name: string, at: (o: O, i: number, p: P) => boolean, more: Partial<AlertOut> = { light:ALONE }): AlertOut => ({ k:`${name}_${k}`, label, unit:'flag', kind:'event', from:(o, p) => o.bar.map((v, i) => v === null ? null : +at(o, i, p)), ...more });
  const mine = (o: O, i: number) => o.side[i] === side, ended = (o: O, i: number, how: number) => endedAt(o, i, side, how);
  return [on(`New breakout ${way}`, 'new', (o, i) => o.dot[i] !== null && mine(o, i)),
    on(`New strong breakout ${way}`, 'strong', (o, i, p) => o.dot[i] !== null && mine(o, i) && Math.abs(o.bar[i]!) >= markOf(p), { refusal:p => can(p) >= markOf(p) ? null : `can count ${can(p)} of its supports with these settings and is strong from ${markOf(p)}, so this could never ring: switch more supports on, or lower the number` }),
    on(`Breakout ${way} held`, 'held', (o, i) => ended(o, i, 1)), on(`Breakout ${way} failed`, 'failed', (o, i) => ended(o, i, -1)),
    on(`Retest held after a breakout ${way}`, 'retest', (o, i) => retestAt(o, i, side), { light:ALONE, when:p => p.retest !== false })] });
/* the indicators of a share's flow that are on the beta alone (lab/shares). What reads the day's broker files and HAKA/HAKI (`day`) is told once those are published, for their day; the rest at the close */
const nobody = (p: P): boolean => p.scope === 'selected' ? !p.brokers?.length : p.scope === 'all' && (p.investors ?? ['', '']).length > 1;
/** how many of a share's signs or supports can be counted: the brokers' own is never known of no broker, nor of all of them (every purchase is a sale) */
const counted = (on: readonly string[]) => (p: P): number => asked(p, on) - +(p.on_brok !== false && nobody(p));
/** nobody is chosen: whatever is read of them never comes */
const unchosen = (other: string) => (p: P): string | null => p.scope === 'selected' && nobody(p) ? `reads the chosen brokers and none is chosen, so this could never ring: choose one, or read ${other}` : null;
const ofDay = (list: AlertOut[]): AlertOut[] => list.map(o => ({ ...o, day:true }));
/** a marked day of Absorption, by the side that took it in; with brokers chosen, only what they took in is marked */
const took = (k: string, label: string, side: number): AlertOut => ({ k, label, named:p => p.band === BANDS ? pastBand(side) : undefined, unit:'flag', kind:'event', refusal:p => unchosen('the largest')(p) ?? tooWide({ ref:p.band, ref_avg:p.band_len, ref_sd:p.band_sd })?.replaceAll('candle', 'day') ?? null, from:o => o.dotted.map((v, i) => v === null ? null : +(v === 1 && o.took[i]! * side > 0)) });

/** both kinds of investors are read, so one of them says something of its own. Brokers chosen with their kind ("AK:F") bring it with them: the row "Investor type" is not read then (exhaustion.ts `chosen`) */
const reads = (who: string) => (p: P): boolean => { const L = (p.scope === 'selected' ? typedInvestors(p.brokers) : null) ?? p.investors as string[] | undefined; return !L || L.length > 1 && L.includes(who) };
/* the Trade Flow indicators (EXEC-TRADE-FLOW-IND UD641), made from their entries in flowRegistry.json: each drawn line a figure, its marked sides a state (Unexplained Move beyond its level), and where it stands against the Reference line
   while one is chosen. So a new one of that registry has its alerts without a line here. Net Ratio is shown in four ways (data/flowViews.ts), each a figure, as the coins' Taker Buy/Sell */
const TRADE = (FLOWS as any).indicators.filter((r: any) => r.needs === 'trade_flow') as any[], UNITS: Record<string, string> = { x:'×' };
export const TRADE_IDS: readonly string[] = TRADE.map(r => r.id), NET_RATIO = 'FL58';
const refOn = (p: P) => !!p.ref && p.ref !== 'off', banded = (p: P) => p.ref === 'sd';
const against = (of: (p: P) => string | undefined, when: (p: P) => boolean = () => true): AlertOut[] => ([['above', 'Above', refOn], ['below', 'Below', refOn], ['out', 'Outside', banded]] as [string, string, (p: P) => boolean][]).map(([t, word, on]) =>
  ({ k:`value_${t}`, label:`${word} its reference line`, named:p => { const name = of(p), line = banded(p) ? name === 'Net' ? 'normal range' : 'band' : 'reference line'; return name ? `${name} ${word.toLowerCase()} its ${line}` : `${word} its ${line}` }, unit:'flag', kind:'state', when:p => on(p) && when(p), from:o => o[`value_${t}`] }));
const tradeOuts = (r: any): AlertOut[] => r.id === NET_RATIO
  ? [hereOnly(inImb)(value('imb', 'Imbalance', '%', o => o.imb)), hereOnly(inShare)(value('share', 'Flow share', '%', o => o.share)), hereOnly(inNet)(value('net', 'Net, bought minus sold', 'Rp', o => o.net)), hereOnly(inValue)(value('buy', 'Buy', 'Rp', o => o.buy)), shown(p => !inValue(p) ? null : p.plot === 'line' ? ITSELF : BELOW)(value('sell', 'Sell', 'Rp', o => o.sell)),
    value('slow', 'Imbalance, slow line', '%', o => o.slow, p => p.slow !== false && viewOf(p.show) === 'imb'), ...against(p => inShare(p) ? 'Flow share' : 'Net', p => !inValue(p))]
  : [...r.outputs.filter((k: string) => !r.terminal_only_outputs?.includes(k)).flatMap((k: string): AlertOut[] => { const d = r.draw?.[k], unit = UNITS[r.unit] ?? r.unit, level = (p: P) => +p[r.guides_param] || 0;
    return [{ ...value(k, d?.label ?? r.name.split(' · ').pop(), unit, o => o[k]), ...(unit === '×' ? { pos:true as const } : {}) },
      // the sides its bars are coloured by: 0 inside, then each side by its name
      ...(d?.paletteFrom && r.guides_param ? (d.paletteLabels as string[]).slice(1).map((side, i): AlertOut => ({ k:`${d.paletteFrom}_${i + 1}`, label:`${side} its level`, named:p => `${side} ${i ? '−' : '+'}${level(p)} ${r.unit.toUpperCase()}`, unit:'flag', kind:'state', from:o => flag(o[d.paletteFrom], v => v === i + 1) })) : [])] }),
    ...against(() => r.outputs.length > 1 && r.draw?.value && !r.terminal_only_outputs ? r.draw.value.label : undefined)];
/** the six states of a share's money flow, and each side as a whole */
const MONEY_STATES: [string, string, (v: number) => boolean][] = [['strong_buying', 'Strong buying', v => v === 3], ['buying_fades', 'Buying fades', v => v === 2], ['normal_buying', 'Normal buying', v => v === 1], ['buying', 'Buying of any kind', v => v > 0], ['strong_selling', 'Strong selling', v => v === -3], ['selling_eases', 'Selling eases', v => v === -2], ['normal_selling', 'Normal selling', v => v === -1], ['selling', 'Selling of any kind', v => v < 0]];
/** by the indicator's key. Not here: All vs Top Traders (its figures come a day late), and what counts a period and not a candle (Loaders, the two Inventories) */
export const ALERT_OUTPUTS: Readonly<Record<string, readonly AlertOut[]>> = {
  dv_cvd_futures:cvd, dv_cvd_spot:cvd,
  dv_open_interest:[value('oi', 'Open interest', 'amount', o => o.oi, p => p.show !== 'Change %'), hereOnly(p => p.show === 'Change %')(value('change', 'Change', '%', o => o.change)), ...sides(p => p.show === 'Change %' ? 'change' : 'oi')],
  dv_funding:[value('rate', 'Running rate', 'rate', o => o.rate, p => p.show !== 'Paid rate'), value('paid', 'Paid rate', 'rate', o => o.paid, p => p.show === 'Paid rate'), ...sides(p => p.show === 'Paid rate' ? 'paid' : 'rate')],
  dv_liquidations:[under(value('long', 'Longs liquidated', 'amount', o => size(o.long))), value('short', 'Shorts liquidated', 'amount', o => o.short), beyond('long_beyond', 'Longs liquidated', 'long', 'bar_l', 'lo'), beyond('short_beyond', 'Shorts liquidated', 'short', 'bar_s', 'up')],
  dv_long_short:[value('ls', 'Accounts', 'accounts', o => o.ls), ...sides(() => 'ls')],
  dv_short_interest:[{ ...value('short', 'Accounts short', '%', o => o.short), pos:true }, ...sides(() => 'short')],
  dv_ls_zscore:[value('z', 'Distance from the usual', 'sd', o => o.z), shown(nowhere)(value('ls', 'Long accounts per short account', 'ratio', o => o.ls))],
  dv_oi_flow:[STATE('is_xl', 'Long buildup', 'xl'), STATE('is_xs', 'Short buildup', 'xs'), STATE('is_yl', 'Long unwinding', 'yl'), STATE('is_ys', 'Short covering', 'ys'),
    // as bars one part stands on the other: only the one on zero stands at its own height
    hereOnly(p => p.plot === 'Line')(value('xl', 'Long buildup, size', 'amount', o => o.xl)), value('xs', 'Short buildup, size', 'amount', o => o.xs), hereOnly(p => p.plot === 'Line', BELOW)(value('yl', 'Long unwinding, size', 'amount', o => size(o.yl))), under(value('ys', 'Short covering, size', 'amount', o => size(o.ys))),
    beyond('up_beyond', 'Buildup', 'xl', 'far_a', 'up'), beyond('dn_beyond', 'Closing', 'yl', 'far_b', 'lo')],
  dv_trap:[hereOnly(trapSizes, BELOW)(value('trap_l', 'Longs at a loss', 'USDT', o => size(o.trap_l))), hereOnly(trapSizes)(value('trap_s', 'Shorts at a loss', 'USDT', o => o.trap_s)), hereOnly(p => p.show === 'Long %', MIDDLE)(value('share', 'Longs, % of both', '%', o => plus(o.share, 50))),
    beyond('long_beyond', 'Longs at a loss', 'trap_l', 'big_l', 'lo', trapSizes), beyond('short_beyond', 'Shorts at a loss', 'trap_s', 'big_s', 'up', trapSizes)],
  dv_taker_futures:taker, dv_taker_spot:taker,
  dv_strength:[value('fut', 'Futures', '×', o => o.fut), value('spot', 'Spot', '×', o => o.spot), beyond('up_beyond', 'HAKA', 'up_s', 'far_a', 'up'), beyond('dn_beyond', 'HAKI', 'dn_s', 'far_b', 'lo')],
  dv_absorption:[value('took_l', 'Selling absorbed', 'USDT', o => o.took_l), under(value('took_s', 'Buying absorbed', 'USDT', o => size(o.took_s))), large('large_l', 'Large selling absorbed', 1), large('large_s', 'Large buying absorbed', -1)],
  /* a mark on the price is one event for each time it comes; the state holds as long as the signs do */
  dv_exhaustion:tired(),
  dv_bubbles:[large('large_l', 'Large selling absorbed', 1), large('large_s', 'Large buying absorbed', -1)],
  dv_breakout:breaks(p => asked(p, BREAK_ON)),
  FL901:ofDay(tired(counted(SIGN_SHARE_ON))),
  FL902:breaks(counted(BREAK_SHARE_ON)).map(o => o.light ? o : { ...o, day:true }),
  FL903:ofDay([took('large_l', 'Large selling absorbed', 1), took('large_s', 'Large buying absorbed', -1), value('took_l', 'Selling absorbed', 'Rp', o => o.took_l), under(value('took_s', 'Buying absorbed', 'Rp', o => size(o.took_s)))]),
  /* how much of what was bought lately is at a loss: nearly all of it, or the part itself, of foreign and domestic buyers too where both are read */
  /* the net of a share's Trade Flow (lab/shares/net.ts, EXEC UD1172): the Screener's reading of it; the alert window has the net of Net Ratio itself */
  FL905:ofDay([{ k:'far_up', label:'Net bought, outside its normal range', unit:'flag', kind:'event', from:o => o.far_up }, { k:'far_dn', label:'Net sold, outside its normal range', unit:'flag', kind:'event', from:o => o.far_dn }, value('net', 'Net, bought minus sold', 'amount', o => o.net),
    ...(['small', 'usual', 'large'] as const).map((w, n): AlertOut => ({ k:`money_${w}`, label:`${w[0].toUpperCase()}${w.slice(1)} money for this stock`, unit:'flag', kind:'state', from:o => flag(o.money, v => v === n) }))]),
  /* where the money flow of a share stands (lab/shares/state.ts, EXEC UD1184): `is_` it stands so, `to_` it went into it that day; `buying` and `selling` are of any kind */
  FL906:ofDay([...MONEY_STATES.flatMap(([k, label, of]): AlertOut[] => [{ k:`is_${k}`, label, unit:'flag', kind:'state', from:o => flag(o.state, of) }, { k:`to_${k}`, label:`Went into ${label.toLowerCase()}`, unit:'flag', kind:'event', from:o => o.state.map((v, i) => v === null ? null : +(o.was[i] !== null && of(v) && !of(o.was[i]!))) }]), value('days', 'Days in this state', 'count', o => o.days), value('flow', 'Institutions minus retail', '%', o => o.flow)]),
  FL904:ofDay(([{ k:'most_lost', label:'Nearly all buyers at a loss', unit:'flag', kind:'state', from:o => flag(o.tone, v => v === 3) }, { k:'most_won', label:'Nearly all buyers in profit', unit:'flag', kind:'state', from:o => flag(o.tone, v => v === 1) },
    hereOnly(p => p.show !== 'split', MIDDLE)(value('lost_pct', 'Buyers at a loss', '%', o => o.pct)), hereOnly(p => p.show === 'split', MIDDLE)(value('lost_f', 'Foreign buyers at a loss', '%', o => o.pct_f, reads('Foreign'))), hereOnly(p => p.show === 'split', MIDDLE)(value('lost_d', 'Domestic buyers at a loss', '%', o => o.pct_d, reads('Domestic')))] as AlertOut[]).map(o => ({ ...o, refusal:unchosen('all brokers') }))),
  ...Object.fromEntries(TRADE.map(r => [r.id, ofDay(tradeOuts(r))])),
};
/** whether a share's indicator reads HAKA/HAKI beside the brokers (its entry's `needs`): only then a day waits for that file */
export const needsTrade = (id: string): boolean => [...SHARES as any[], ...TRADE].find(r => r.id === id)?.needs === 'trade_flow';
/** the shares' indicators in the form of the futures indicators' registry; how one is drawn (`drawn`) is no part of an alert */
const TYPES: Record<string, string> = { select:'enum', int:'integer', num:'number', bool:'boolean', multi:'multi', brokers:'brokers' };
const VIEWS = { key:'show', label:'Show', kind:'select', options:['imb', 'share', 'value', 'net'], default:'imb' };
/** a setting of the chart alone (`terminal_only`) is no part of an alert, but for the level an indicator's sides are counted from */
const tradeRow = (r: any) => ({ ...r, params:[...(r.id === NET_RATIO ? [VIEWS] : []), ...r.params.map((q: any) => ({ ...q, drawn:!!q.terminal_only && q.key !== r.guides_param }))] });
export const SHARE_ROWS = [...(SHARES as any[]).filter(r => ALERT_OUTPUTS[r.id]), ...TRADE.map(tradeRow)].map(r => ({ id:r.id as string, key:r.id as string, name:r.name as string,
  params:(r.params as any[]).map(q => ({ k:q.key as string, label:q.label as string, type:TYPES[q.kind], def:q.default, ...(q.drawn ? { drawn:true } : {}), ...(q.options ? { opts:q.options.map((o: any) => String(Array.isArray(o) ? o[0] : o)) } : {}), ...(q.min !== undefined ? { min:q.min as number } : {}), ...(q.max !== undefined ? { max:q.max as number } : {}) })) }));
/** the settings of a share's indicator that an alert keeps */
export const shareParams = (id: string, p: P): P => { const row = SHARE_ROWS.find(r => r.id === id); return row ? Object.fromEntries(row.params.filter(q => !q.drawn).map(q => [q.k, p[q.k] ?? q.def])) : p };
/** the unit of an output with these settings, in words. Every setting that changes what a number of it means changes this: an alert that holds a number keeps the settings its number was given in (alertModel.ts followed,
    ERRORS M1782: "above 8", a year, read the rate of one payment after the chart was set to it, and never rang again) */
export const alertUnit = (key: string, x: AlertOut, p: P): string => x.unit === 'rate' ? p.per === 'A payment' ? '% a payment' : '% a year' : x.unit === 'accounts' ? p.show === 'Ratio' ? 'ratio' : p.show === 'Short %' ? '% short' : '% long'
  : x.unit !== 'amount' ? x.unit : key === 'dv_oi_flow' ? p.unit === 'USDT' ? 'USDT' : '% of OI' : unitOf(p);
/** why an alert cannot read the indicator with these settings, or this output of it; null: it can */
export const alertRefusal = (key: string, p: P, k?: string): string | null => k ? ALERT_OUTPUTS[key]?.find(o => o.k === k)?.refusal?.(p) ?? null : !ALERT_OUTPUTS[key] ? 'has no figure per candle an alert can read in time' : key === 'dv_trap' && trapDays(p) !== PUBLISHED_DAYS ? `is read over ${PUBLISHED_DAYS} rolling days in an alert (Rolling days ${PUBLISHED_DAYS})` : null;
