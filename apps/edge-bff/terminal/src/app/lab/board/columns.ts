/* EXEC-INDICATOR-BOARD stage 1 (the user 2026-12-29: "Mulai tahap 0 dan 1"): the columns the Strategy Monitor's Indicators tab can show, one indicator per column and one ticker
   per row. An indicator's settings, their names and their first values are the Terminal's registry rows, never a copy ("Saya tidak mau HTML kita dummy dalam hal ini"); said here is
   only what the registries do not say: which figure a cell holds, and the few settings and first values that are the board's own (OWN, FIRST).

   Lab only: it names the indicators of a coin's perpetual contract and reads EDGE Volatile's formula (UD666), so nothing outside the lab build may import this folder. */
import INDICATORS from '../../../data/indRegistry.json';
import { readParams } from '../../../data/unreadParams';
import { viewOf } from '../../../data/flowViews';
import CONTRACT from '../deriv/registry.json';

export interface Param { k: string; label: string; type: string; def: any; opts?: string[]; min?: number; max?: number; step?: number; hint?: string; control?: string; of?: string[] }
export type Params = Record<string, any>;
/** `k`: the figure (cell.ts); `name`: what the column is called where the indicator's own name does not say it; `one`: a size, extreme on its high side only */
export interface Figure { k: string; name: string; one?: boolean }
type Row = { id: string; key: string; name: string; short: string; params: Param[]; guides: number[] };

const all = (r: unknown) => (Array.isArray(r) ? r : Object.values(r as any).find(Array.isArray)) as Row[], contract = all(CONTRACT), priced = all(INDICATORS);
/** the technical indicators of the board ("indikator technical tidak perlu ditambahkan semua": Price Structure V2, EDGE Volatile, EDGE Price Action, EDGE Extract, EDGE Stochastic; "EMA juga
    tambahin ya, across time frame. Stochastic juga, RSI juga") */
export const TECHNICAL = ['alpha_price_structure_v2', 'price_structure_break', 'alpha_volatile', 'price_action_buy', 'alpha_extract', 'alpha_stochastic', 'stochastic', 'rsi', 'ema'] as const;
/** the contract's indicators without a figure per candle to put in a cell, and why */
export const NOT_A_COLUMN: Record<string, string> = { dv_liq_levels:'levels of price under and over the market, not one figure', dv_entry:'counted from a point the user picks on the chart', dv_inventory:'counted from a point the user picks on the chart', dv_inventory_price:'counted from a point the user picks on the chart',
  dv_bubbles:'the figures of Absorption, drawn on the price', dv_breakout:'something that happens on one candle in many, told on the chart by its level' };

const rowsByKey = new Map<string, Row>([...contract, ...priced].map(r => [r.key, r]));
/** a second column of an indicator that says two things: how far its levels are, and that one was broken (the user 2026-12-31: "Y kalau dia break swing high N candles back"). Its formula, its
    settings and their names are the indicator's own */
const structure = rowsByKey.get('alpha_price_structure_v2')!; rowsByKey.set('price_structure_break', { ...structure, key:'price_structure_break', name:`${structure.name} Break` });
export const isContract = (key: string) => key.startsWith('dv_');
export const rowOf = (key: string): Row => { const r = rowsByKey.get(key); if (!r) throw new Error(`The board has no indicator "${key}".`); return r };
/** every indicator a column can hold: a contract's indicator is one unless NOT_A_COLUMN says why not, so a new one is here by itself, or board/columns.test.ts fails for want of its figure */
export const COLUMNS: string[] = [...contract.map(r => r.key).filter(k => !NOT_A_COLUMN[k]), ...TECHNICAL];

/** says Y or N (Extract: BULL or BEAR): something that happened on a candle, not a size */
export const SIGNALS = new Set(['alpha_volatile', 'price_action_buy', 'price_structure_break', 'alpha_extract']);
/** a signal whose side is chosen by its Direction */
export const DIRECTED = new Set(['price_action_buy', 'price_structure_break']);
/** the price's distance from a line of the indicator, in %, read against its own last candles by the Reference line */
export const DISTANCES = new Set(['alpha_price_structure_v2', 'ema']);
/** the outer two of the levels the Terminal draws */
export const LEVELLED = new Set(['rsi', 'stochastic']);

const choice = (k: string, label: string, opts: string[], hint: string): Param => ({ k, label, type:'enum', def:opts[0], opts, control:'segment', hint });
/** the Reference line of the contract's indicators, the same fields: Off, Average, Percentile, Standard deviation, and what each needs */
const reference = () => rowOf('dv_short_interest').params.filter(q => /^ref/.test(q.k));
const OWN: Record<string, () => Param[]> = {
  alpha_price_structure_v2:() => [choice('show', 'Show', ['Resistance', 'Support'], 'Which level the distance is to: the last confirmed swing high, or the last confirmed swing low'), ...reference()],
  ema:reference,
  price_structure_break:() => [choice('dir', 'Break of', ['Swing High', 'Swing Low', 'Both'], 'A close beyond the last confirmed swing high or swing low, as the Terminal marks it: Break Swing High is its Bullish Entry, Break Swing Low its Bearish Entry')],
  price_action_buy:() => [choice('dir', 'Direction', ['Up', 'Down', 'Both'], 'Up: above the levels of EDGE Price Action BUY. Down: below those of EDGE Price Action SELL'), choice('level', 'Breakout of', ['A or B', 'A', 'B', 'Candle 1'], 'A and B are the breaks the Terminal marks with an arrow')],
};
for (const key of LEVELLED) OWN[key] = () => { const at = rowOf(key).guides; return [['over', 'Overbought above', Math.max(...at)], ['under', 'Oversold below', Math.min(...at)]].map(([k, label, def]) => ({ k, label, type:'number', def, min:0, max:100, step:1 }) as Param) };
/* first values of the board alone, where the Terminal's own is no extreme at all (Off, an average). The user 2026-12-29 ("Mulai tahap 0 dan 1", to "Percentile 95 untuk enam indikator
   futures"); the distances: "dengan STD deviation", "terhadap price 100 candle terakhir" */
const PCT = { ref:'Percentile', ref_pct:95, ref_len:300 }, SD = { ref:'Standard deviation', ref_sd:2, ref_len:100 }, SHARE = { show:'Flow share', ref:'Percentile', ref_pct:95, ref_len:100 };      // the taker's (EXEC UD1172): the figure its columns held before the other views came
const FIRST: Record<string, Params> = { dv_open_interest:PCT, dv_long_short:PCT, dv_short_interest:PCT, dv_ls_top:PCT, dv_oi_flow:PCT, dv_strength:PCT, dv_taker_futures:SHARE, dv_taker_spot:SHARE, alpha_price_structure_v2:SD, ema:SD };

const made = new Map<string, Param[]>();
/** the settings of a column, in the registry's form. Not those of lines a cell never shows (an average's smoothing: `of`), nor those of the chart's drawing alone (`drawn`), nor whether the legend is folded away */
export function paramsOf(key: string): Param[] {
  let list = made.get(key);
  if (!list) {
    const first = FIRST[key] ?? {}, own = readParams(key, rowOf(key).params).filter(q => q.type !== 'fixed' && !(q as any).drawn && (isContract(key) || !Array.isArray(q.of)));
    made.set(key, list = [...own, ...OWN[key]?.() ?? []].map(q => q.k in first ? { ...q, def:first[q.k] } : q));
  }
  return list;
}
export const defaultsOf = (key: string): Params => Object.fromEntries(paramsOf(key).map(q => [q.k, q.def]));

const taker = (market: string) => (p: Params): Figure[] => { const view = viewOf(p.show); return view === 'share' ? [{ k:'share', name:'' }] : view === 'value' ? [{ k:'buy', name:`${market} bought`, one:true }, { k:'sell', name:`${market} sold`, one:true }] : [{ k:view, name:`${market} ${view === 'net' ? 'Net' : 'Imbalance'}` }] };
const FIGURES: Record<string, (p: Params) => Figure[]> = {
  dv_cvd_futures:p => [{ k:p.show === 'Cumulative' ? 'cvd' : 'delta', name:'' }], dv_cvd_spot:p => [{ k:p.show === 'Cumulative' ? 'cvd' : 'delta', name:'' }],
  dv_open_interest:p => [{ k:p.show === 'Change %' ? 'change' : 'oi', name:p.show === 'Change %' ? 'OI change' : '' }], dv_funding:p => [{ k:p.show === 'Paid rate' ? 'paid' : 'rate', name:'' }],
  dv_liquidations:() => [{ k:'short', name:'Shorts liquidated', one:true }, { k:'long', name:'Longs liquidated', one:true }],
  dv_long_short:() => [{ k:'ls', name:'' }], dv_short_interest:() => [{ k:'short', name:'' }], dv_ls_zscore:() => [{ k:'z', name:'' }],
  dv_ls_top:() => [{ k:'top', name:'Top traders long' }, { k:'all', name:'All accounts long' }],
  dv_oi_flow:() => [{ k:'open_l', name:'Positions opened', one:true }, { k:'close_l', name:'Positions closed', one:true }],
  dv_trap:p => p.show === 'Long %' ? [{ k:'share', name:'' }] : p.show === 'Long ÷ short' ? [{ k:'ratio', name:'' }] : [{ k:'trap_l', name:'Longs at a loss', one:true }, { k:'trap_s', name:'Shorts at a loss', one:true }],
  dv_taker_futures:taker('Futures'), dv_taker_spot:taker('Spot'),
  dv_strength:() => [{ k:'fut', name:'HAKA/HAKI futures' }, { k:'spot', name:'HAKA/HAKI spot' }],
  dv_absorption:() => [{ k:'took_l', name:'Selling absorbed', one:true }, { k:'took_s', name:'Buying absorbed', one:true }],
  dv_exhaustion:() => [{ k:'buy', name:'Buyer exhaustion', one:true }, { k:'sell', name:'Seller exhaustion', one:true }],
  alpha_price_structure_v2:p => [{ k:'away', name:p.show === 'Support' ? 'Support distance' : 'Resistance distance' }], ema:p => [{ k:'away', name:`Price vs EMA ${p.length}` }],
  price_structure_break:p => [{ k:'signal', name:`Break ${p.dir === 'Both' ? 'Swing' : p.dir}` }], alpha_volatile:() => [{ k:'signal', name:'' }], price_action_buy:() => [{ k:'signal', name:'EDGE Price Action' }], alpha_extract:() => [{ k:'signal', name:'' }],
  alpha_stochastic:() => [{ k:'wt1', name:'' }], stochastic:() => [{ k:'k', name:'Stochastic' }], rsi:() => [{ k:'rsi', name:'RSI' }],
};
/** the figures a cell of this indicator can hold with these settings, the first one unless another is chosen */
export const figuresOf = (key: string, p: Params): Figure[] => (FIGURES[key]?.(p) ?? []).map(f => ({ ...f, name:f.name || rowOf(key).name }));
