/* What a sheet holds: every indicator but the chart patterns (LEFT_OUT) of the two registries the Terminal draws from (data/indRegistry.json I01-I67 and the contract's
   app/lab/deriv/registry.json DV01-DV17), with the Terminal's own defaults. Nothing is listed here by hand but what the registries do not say:
   which outputs of a contract's indicator are figures and which only drive its drawing. A new indicator in a registry is in the next
   sheet; tests/catalog.test.ts fails when one of its outputs has no kind.

   An output is read in one of six ways (read.ts):
     figure   a number, compared with its own last 30 days
     line     a price level, compared by how far the price stands from it
     running  a sum since the data began (OBV, CVD): its level means nothing, so its change over 20 candles is read
     compound an index multiplied up since the data began (NVI, PVI): the same, in percent
     state    a number that names a state (a direction, a structure), read with how long it has stood
     flag     1 on the candles something holds or happens, read with how long ago */
import { DEFAULTS, F } from '../../edge-bff/terminal/src/calc/indicators.ts';
import '../../edge-bff/terminal/src/calc/edgeIndicators.ts';
import { FORMS } from '../../edge-bff/terminal/src/app/lab/deriv/formulas.ts';
import { readParams } from '../../edge-bff/terminal/src/data/unreadParams.ts';
import IND from '../../edge-bff/terminal/src/data/indRegistry.json' with { type: 'json' };
import DERIV from '../../edge-bff/terminal/src/app/lab/deriv/registry.json' with { type: 'json' };
import { TF_S } from './bars.ts';
import { MEANS } from './means.ts';
import type { Means } from './means.ts';
import type { Window } from './relative.ts';

export type Kind = 'figure' | 'line' | 'running' | 'compound' | 'state' | 'flag';
/** late: known a day after its candle, so nobody can wait for it */
/** aside: drawn beside the indicator's own figure (a band, an average, a second line of it): it stands in the sheet and can carry an alarm, but its own rank among the unusual ones says nothing new. Bands and slow averages
    stood there on up to 60 % of all candles (measured 2026-12-28) */
export interface Out { k: string; label: string; kind: Kind; note: string; late?: true; aside?: true }
export interface Item { id: string; key: string; name: string; group: string; source: 'price' | 'contract'; unit: string; about: string; guides: number[]; params: Record<string, unknown>; settings: any[]; req: string; mtf: string[]; dailyOnly: boolean; /** settings that follow the timeframe (paramsFor): their default is not what is used everywhere */ follows: string[]; outs: Out[]; /** what its numbers are compared with */ window: Window; /** the reference line its chart draws by default, and the output it is drawn on; null: none */ line: Line | null; means: Means | null }
export interface Line { k: string; by: 'sd' | 'percentile'; at: number }

const FLAG = /^1 (on|when|while|where) /;
/** units whose level depends on the day the data begins */
const RUNNING = /cumulative/, COMPOUND = /^index_cumulative$/;
/** outputs that only colour a drawing, and the average and band around an indicator's own line that the chart keeps hidden until asked for */
const DRAWN = /_color$|^color_index$|^smooth_/;

function priceOut(r: any, o: any): Out | null {
  const state = o.r === 'state' || o.r === 'marker';
  if (DRAWN.test(o.k)) return null;
  const note = NOTES[`${r.key}.${o.k}`] ?? String(o.cond ?? '');
  const kind: Kind = state && FLAG.test(note) ? 'flag' : state ? 'state' : r.zone === 'overlay' && r.unit === 'price' ? 'line' : COMPOUND.test(r.unit) ? 'compound' : RUNNING.test(r.unit) ? 'running' : 'figure';
  return { k: o.k, label: o.label, kind: FIGURES.has(`${r.key}.${o.k}`) ? 'figure' : LINES.has(`${r.key}.${o.k}`) ? 'line' : kind, note };
}
/** registry states that are a measured number, not the name of a state (tests/catalog.test.ts holds every other state to whole numbers) */
const FIGURES = new Set(['alpha_block_money.vol_z', 'alpha_block_money.fa_ratio', 'alpha_sma_band.distance_pct', 'alpha_atr_score.atr_ratio_pct']);
/** a state whose note in the registry says how it is drawn, not what it means */
const NOTES: Record<string, string> = { 'supertrend.direction': '1 up trend, -1 down trend', 'psar.direction': '1 up trend, -1 down trend', 'alpha_volatile.direction': '1 inside the Z band, -1 outside' };
const LINES = new Set(['alpha_price_structure_v2.developing_price']);

/** a contract's outputs in words; null: it only drives the drawing, or repeats another output */
type Said = Record<string, [string, Kind] | null>;
const DRAWING: Said = { up: null, lo: null, bar: null, hit: null, tone: null, st: null, px: null };
const CONTRACT: Record<string, Said> = {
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
  dv_entry: {},                                              // counted over a period, not per candle: sheet.ts `entries`
  dv_taker_futures: { pct: ['Buyers\' part of the taker volume, futures (%)', 'figure'], big_b: ['Buyers unusually strong, futures', 'flag'], big_s: ['Sellers unusually strong, futures', 'flag'], share: null, buy: null, sell: null },
  dv_taker_spot: { pct: ['Buyers\' part of the taker volume, spot (%)', 'figure'], big_b: ['Buyers unusually strong, spot', 'flag'], big_s: ['Sellers unusually strong, spot', 'flag'], share: null, buy: null, sell: null },
  dv_strength: { fut: ['How lopsided the takers are, futures (times the usual, above zero: buyers)', 'figure'], spot: ['How lopsided the takers are, spot (times the usual, above zero: buyers)', 'figure'], up_s: null, up_f: null, dn_s: null, dn_f: null, pf: null, ps: null },
  dv_absorption: { took_l: ['Selling absorbed (USDT)', 'figure'], took_s: ['Buying absorbed (USDT, written below zero)', 'figure'], big: ['A large flow the price did not follow', 'flag'], net: ['Net taker flow, futures (USDT)', 'figure'], ret: null, usual: null },
  dv_bubbles: {},                                            // the large ones of dv_absorption, drawn on the price
};
/** outputs of a file that comes a day later (terminal/src/data/derivativeRows.ts FROM_FILE: what the live candles do not give either) */
const LATE = new Set(['dv_ls_top.top']);
export const said = (key: string, k: string): [string, Kind] | null | undefined => k in FORMS || k in DRAWING ? null : CONTRACT[key] ? CONTRACT[key][k] : undefined;
/** the windows and the line of an indicator come from its own settings in the registry (ref, ref_avg, ref_len, ref_sd, ref_pct); one without them is read like the Taker's (20 and 100). */
const USUAL: Window = { avg: 20, len: 100 };
/** the output the line of the registry stands on; null: the indicator says it itself, with a flag. tests/relative.test.ts holds these to the formula's own `st` */
export const MEASURED: Readonly<Record<string, string | null>> = { dv_cvd_futures: 'delta', dv_cvd_spot: 'delta', dv_open_interest: 'oi', dv_funding: 'rate', dv_liquidations: null, dv_trap: null, dv_taker_futures: null, dv_taker_spot: null };
const windowFor = (key: string, p: any): Window => p.ref === undefined ? USUAL : { avg: +p.ref_avg || USUAL.avg, len: +p.ref_len || USUAL.len };
function lineOf(key: string, p: any): Line | null { const k = MEASURED[key]; return !k ? null : p.ref === 'Standard deviation' ? { k, by: 'sd', at: +p.ref_sd } : p.ref === 'Percentile' ? { k, by: 'percentile', at: +p.ref_pct } : null }
const PERIOD_DAYS: Record<string, number> = { Session: 1, Week: 7, Month: 30.4, Quarter: 91.3, Year: 365.25, Decade: 3652.5, Century: 36525 };
const NOT_PER_CANDLE = new Set(['dv_entry', 'dv_bubbles', 'dv_inventory', 'dv_inventory_price']);

/** the output that is the indicator's own figure: the first that is no band, signal or middle line by the registry's own word for it, else the middle line */
const BESIDE = new Set(['boundary_line', 'signal_line', 'center_line']);
function ownOf(r: any, outs: readonly Out[]): string | undefined {
  const measured = outs.filter(o => o.kind !== 'state' && o.kind !== 'flag'), role = (k: string) => r.outs.find((o: any) => o.k === k)?.role;
  return (measured.find(o => !BESIDE.has(role(o.k))) ?? measured.find(o => role(o.k) === 'center_line') ?? measured[0])?.k;
}
const defaults = (r: any): Record<string, unknown> => ({ ...(DEFAULTS[r.key] ?? {}), ...Object.fromEntries((r.params ?? []).filter((q: any) => q.type !== 'fixed' && q.def !== undefined).map((q: any) => [q.k, q.def])) });
function item(r: any, source: Item['source']): Item {
  const settings = source === 'price' ? readParams(r.key, r.params ?? []) : r.params ?? [], one = settings.find((q: any) => q.k === 'timeframe');
  const outs: Out[] = [];
  for (const o of r.outs) {
    if (source === 'price') { const x = priceOut(r, o); if (x) outs.push(x); continue }
    if (NOT_PER_CANDLE.has(r.key)) continue;
    const x = said(r.key, o.k); if (x === null) continue;
    outs.push({ k: o.k, label: x ? x[0] : o.label, kind: x ? x[1] : 'figure', note: '', ...(LATE.has(`${r.key}.${o.k}`) ? { late: true as const } : {}) });      // an output nobody described yet is read as a figure, never left out
  }
  const params = defaults(r), own = source === 'price' ? ownOf(r, outs) : undefined;
  if (own) for (const o of outs) if (o.kind !== 'state' && o.kind !== 'flag' && o.k !== own) o.aside = true;
  return { id: r.id, key: r.key, name: r.name, group: source === 'price' ? r.cat : 'Contract', source, unit: r.unit, about: String(r.tip ?? ''), guides: r.guides ?? [], params, settings, req: r.req ?? 'OHLC',
    mtf: settings.filter((q: any) => q.reads_timeframe).map((q: any) => String(q.def)), follows: settings.filter(follows).map((q: any) => q.k), dailyOnly: !!one && Array.isArray(one.opts) && one.opts.length === 1 && one.opts[0] === '1D', outs, window: windowFor(r.key, params), line: lineOf(r.key, params), means: MEANS[r.key] ?? null };
}
/** families of the registry that are not in a sheet. Pattern: the chart-pattern scan, taken out by the user (2026-12-28: "pattern scan kita takeout dulu entirely"); it was 40 % of the work */
export const LEFT_OUT: ReadonlySet<string> = new Set(['Pattern']);
export const ITEMS: readonly Item[] = [...(IND as any[]).filter(r => !LEFT_OUT.has(r.cat)).map(r => item(r, 'price')), ...((DERIV as any).indicators ?? DERIV as any[]).map((r: any) => item(r, 'contract'))];
export const itemOf = (key: string): Item | undefined => ITEMS.find(x => x.key === key);
for (const x of ITEMS) if (!F[x.key]) throw new Error(`The registry names ${x.key} and there is no formula for it.`);

/* The two defaults that follow the candles, by the Terminal's own rules (app/indicators.ts fitAnchor and tfDefault): an anchored average
   takes the first period that holds at least 10 candles, an annualised figure the candles of a year of this market. */
function periods(q: any): boolean { return Array.isArray(q.opts) && q.opts.length > 0 && q.opts.every((o: string) => o in PERIOD_DAYS) }
function follows(q: any): boolean { return q.k === 'annualization_periods' || periods(q) }
export function paramsFor(x: Item, tf: string, yearBars: number): Record<string, unknown> {
  const p = { ...x.params }, barsIn = (o: string) => PERIOD_DAYS[o] / (TF_S[tf] / 86400) * (5 / 7);
  for (const q of x.settings) {
    if (q.k === 'annualization_periods') p[q.k] = yearBars;
    else if (periods(q) && barsIn(q.def) < 10) p[q.k] = q.opts.find((o: string) => barsIn(o) >= 10) ?? q.def;
  }
  return p;
}

/* What can stand outside its own habit, as a condition of an alarm: where an AI trader may begin (the user 2026-12-29: "kita lebih suka kalau AI itu memantau anomali-anomali"). Taken from the catalog, so an indicator that joins is
   among them: every flag and reference line of the contract's, a level above and below of an oscillator with two guides. A contract's figure that has neither stands at the ends of its own past. Of the price's flags most say that
   something happened, not that it is far out: those that do are named here, and so are the figures of the price worth setting beside their own past. */
export interface Mark { indicator: string; output: string; compare: 'value' | 'sd' | 'percentile'; op: 'above' | 'below'; level: number }
const FAR: Readonly<Record<string, readonly string[]>> = {
  alpha_volatile: ['outside_up', 'outside_down', 'back_in_up', 'back_in_down'], alpha_block_money: ['spike'], alpha_atr_score: ['above_upper', 'below_lower'], alpha_stochastic: ['cross_ob_up', 'cross_ob_down', 'cross_os_up', 'cross_os_down'],
  alpha_smi_mtf: ['smi1_ob', 'smi1_os', 'smi2_ob', 'smi2_os', 'smi3_ob', 'smi3_os'], alpha_extract: ['bull', 'bear'], alpha_divergence: ['bull_div', 'bear_div'],
};
/** a figure at the ends of its own past: both, or the one that says something (far above a support; much opened, for nothing opened is no news) */
const ENDS: Readonly<Record<string, 'above' | 'below' | 'both'>> = {
  'alpha_price_structure_v2.swing_low': 'above', 'alpha_price_structure_v2.swing_high': 'below', 'alpha_sma_band.distance_pct': 'both', 'vwap.vwap': 'both', 'rvol.rvol': 'above', 'bollinger_width.bandwidth': 'both', 'natr.natr': 'both',
  'dv_oi_flow.xl': 'above', 'dv_oi_flow.xs': 'above',
};
/** settings of a figure that is counted in standard deviations already */
const BY_SD: Readonly<Record<string, string>> = { dv_ls_zscore: 'z' };
const PCT = 95, SD = 2;
export const MARKS: readonly Mark[] = ITEMS.flatMap((x): Mark[] => {
  const outs = x.outs.filter(o => !o.late), at = (o: string, compare: Mark['compare'], op: Mark['op'], level: number): Mark => ({ indicator: x.key, output: o, compare, op, level });
  const both = (o: string, by: 'sd' | 'percentile', n: number, side: 'above' | 'below' | 'both' = 'both') => [...(side === 'below' ? [] : [at(o, by, 'above', n)]), ...(side === 'above' ? [] : [at(o, by, 'below', by === 'sd' ? -n : 100 - n)])];
  if (x.source === 'contract') {
    const flags = outs.filter(o => o.kind === 'flag'); if (flags.length) return flags.map(o => at(o.k, 'value', 'above', .5));
    if (x.line) return both(x.line.k, x.line.by, x.line.at);
    if (BY_SD[x.key]) return [at(BY_SD[x.key], 'value', 'above', +(x.params.sd as number) || SD), at(BY_SD[x.key], 'value', 'below', -(+(x.params.sd as number) || SD))];
    if (x.key === 'dv_strength') return outs.flatMap(o => both(o.k, 'sd', SD));
    return outs.filter(o => o.kind === 'figure').flatMap(o => both(o.k, 'percentile', PCT, ENDS[`${x.key}.${o.k}`] ?? (o.label.includes('written below zero') ? 'below' : 'both')));
  }
  if (FAR[x.key]) return FAR[x.key].map(o => at(o, 'value', 'above', .5));
  const own = outs.find(o => o.kind === 'figure' && !o.aside); if (x.guides.length === 2 && own) return [at(own.k, 'value', 'above', Math.max(...x.guides)), at(own.k, 'value', 'below', Math.min(...x.guides))];
  return outs.flatMap(o => { const side = ENDS[`${x.key}.${o.k}`]; return side ? both(o.k, 'percentile', PCT, side) : [] });
});
