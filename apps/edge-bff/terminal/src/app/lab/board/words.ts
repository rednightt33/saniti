/* EXEC-INDICATOR-BOARD stage 3: how the Terminal names an indicator's settings, writes its figures and draws its pane, for the Indicators tab: its own definitions (app/lab/deriv/look.ts,
   the registries), so that a cell, a setting and a chart of the board read as they do there. */
import { abbreviationsOf, optionWords, paramLabel } from '../../../../../shared/param-words';
import * as spec from '../../../data/specFormat';
import { PCT_MOST } from '../deriv/formulas';
import { lookOf, said as saysOf } from '../deriv/look';
import INDICATORS from '../../../data/indRegistry.json';
import type { Series } from './cell';
import { DISTANCES, isContract, LEVELLED, type Param, type Params, paramsOf, rowOf } from './columns';

export interface Field { k: string; label: string; hint?: string; kind: 'number' | 'whole' | 'switch' | 'choice'; opts: [string, string][]; seg: boolean; min: number; max: number; step: number | 'any'; def: any; when?: (p: Params) => boolean }
const ABBR = abbreviationsOf((Array.isArray(INDICATORS) ? INDICATORS : Object.values(INDICATORS as any).find(Array.isArray)) as any);
const kindOf = (q: Param): Field['kind'] => q.type === 'boolean' ? 'switch' : q.type === 'enum' ? 'choice' : q.type === 'integer' ? 'whole' : 'number';
const field = (q: Param): Field => ({ k:q.k, label:paramLabel(q.label, ABBR), hint:q.hint, kind:kindOf(q), opts:(q.opts ?? []).map(o => [o, optionWords(String(o), ABBR)]), seg:q.control === 'segment', min:q.min ?? (q.type === 'integer' ? 1 : -1e12), max:q.max ?? (/_pct$/.test(q.k) ? PCT_MOST : q.type === 'integer' ? 5000 : 1e12), step:q.type === 'integer' ? 1 : q.step ?? 'any', def:q.def });

/** the Terminal's definition of a contract's indicator: its words, its lines and when a setting is asked */
const defs = new Map<string, any>();
function defOf(key: string, coin: string, tf: string): any {
  const id = `${key}|${coin}|${tf}`; let d = defs.get(id);
  if (!d) defs.set(id, d = lookOf(rowOf(key), { inputs:paramsOf(key).map(q => ({ ...field(q), key:q.k })) }, coin, tf === '1D' ? 'D' : tf));
  return d;
}
const made = new Map<string, Field[]>();
export function fieldsOf(key: string): Field[] {
  let L = made.get(key); if (L) return L; L = paramsOf(key).map(field);
  if (isContract(key)) { const when = new Map<string, any>(defOf(key, 'BTC', '1h').inputs.map((q: any) => [q.key, q.when])); L = L.map(f => when.get(f.k) ? { ...f, when:when.get(f.k) } : f) }
  else if (DISTANCES.has(key)) { const ref = fieldsOf('dv_short_interest'); L = L.map(f => /^ref/.test(f.k) ? { ...f, when:ref.find(q => q.k === f.k)?.when } : f) }
  made.set(key, L); return L;
}
/** a setting's value in words */
export const said = (f: Field, v: unknown): string => f.kind === 'switch' ? v ? 'On' : 'Off' : f.opts.find(([o]) => o === v)?.[1] ?? String(v);
/** the settings a choice leaves in use */
export const shownOf = (key: string, p: Params): Field[] => fieldsOf(key).filter(f => !f.when || f.when(p));

const signed = (v: number, plus: boolean) => `${v < 0 ? '−' : plus ? '+' : ''}${Math.abs(v).toFixed(2)}%`, dollars = (p: Params, k: string) => p.unit === 'USDT' || p.show === 'USDT' || p.show === 'Value (USDT)' || /^took/.test(k);
/** a figure as a cell writes it (a signal's word is cell.ts signalWord's) */
export function figureText(key: string, coin: string, tf: string, p: Params, k: string, v: number | null | undefined): string {
  if (v === null || v === undefined) return '–'; if (DISTANCES.has(key)) return signed(v, key === 'ema'); if (!isContract(key)) return spec.indicator(v);
  const d = defOf(key, coin, tf); return (dollars(p, k) ? '$' : '') + String(d.words ? d.words(p, v) : d.format(v));
}
export function axisText(key: string, coin: string, tf: string, p: Params, v: number): string {
  if (DISTANCES.has(key)) return signed(v, false); if (!isContract(key)) return spec.indicator(v); const d = defOf(key, coin, tf); return d.axisFmt ? d.axisFmt(p, v) : String(d.format(v));
}
/** `k`: the figure of the column, where the indicator has two */
export function titleOf(key: string, coin: string, tf: string, p: Params, k = ''): string {
  if (key === 'dv_strength') return defOf(key, coin, tf).title(p).replace('futures + spot', k === 'spot' ? 'spot' : 'futures');
  if (key === 'alpha_price_structure_v2') return `EDGE Price Structure V2 (distance to ${p.show === 'Support' ? 'support' : 'resistance'}, % of the price)`; if (key === 'ema') return `EMA ${p.length} (distance of the price, %)`;
  return isContract(key) ? defOf(key, coin, tf).title(p) : spec.titled(rowOf(key).short, spec.titleParams(rowOf(key).params).map(q => p[q.k]));
}
/** the Terminal's words beside a value of its legend (HTML, its own) */
export const noteOf = (key: string, i: number, s: Series, p: Params): string => isContract(key) ? saysOf(key, i, s.raw, p, s.v.length - 1, 'ready', false) : '';

export interface Line { k: string; bars: boolean; /** a dot on each candle, in the second colour where the column is extreme (EDGE Volatile) */ dots?: [string, string]; color: string; /** the bars' colours by what `from` holds of a candle */ palette?: string[]; from?: string; /** a limit, not a figure */ limit?: boolean; step?: boolean; /** drawn the other way round (Absorption: a flow sold below zero, one bought above it) */ mirror?: boolean }
export interface Pane { /** its lines below the price */ under: Line[]; /** and on it */ over: Line[]; guides: number[]; /** what the colours mean */ legend: { color: string; words: string }[] }
const BLUE = '#0070f3', INK = '#000000', OTHERS = [BLUE, '#f5a623', '#7928ca', '#0e7490', '#d6409f'];
const line = (o: any, i: number): Line => ({ k:o.k, bars:o.r === 'histogram', ...(o.r === 'dots' ? { dots:[o.colors[0], o.colors[1]] as [string, string] } : {}), color:o.colors?.[0] ?? OTHERS[i % 5], ...(o.palette ? { palette:o.palette, from:o.paletteFrom } : {}), limit:!!o.mute, step:!!o.step, ...(o.mirror ? { mirror:true } : {}) });
export function paneOf(key: string, coin: string, tf: string, p: Params, k = ''): Pane {
  const outs = ((isContract(key) ? defOf(key, coin, tf).outsOf(p) : rowOf(key as string) && (rowOf(key) as any).outs) as any[]).filter(o => !/^(state|marker|bubble)$/.test(o.r) && (isContract(key) || !/^smooth_/.test(o.k)));
  if (DISTANCES.has(key)) return { under:[{ k:'away', bars:false, color:BLUE }, ...(p.ref === 'Off' ? [] : [{ k:'up', bars:false, color:INK, limit:true }, { k:'lo', bars:false, color:INK, limit:true }])], over:outs.filter(o => o.k === (key === 'ema' ? 'ema' : p.show === 'Support' ? 'swing_low' : 'swing_high')).map(line), guides:[0], legend:[] };
  /* the bars of the one figure the column holds, against its own line (cell.ts) */
  if (key === 'dv_strength' && p.ref !== 'Off') { const T = ['#a5d8cf', '#089981', '#f8b4ba', '#f23645']; return { under:[{ k:k || 'fut', bars:true, color:T[1], palette:T, from:'own' }, { k:'up', bars:false, color:INK, limit:true }, { k:'lo', bars:false, color:INK, limit:true }], over:[], guides:[], legend:p.legend === 'Hide' ? [] : [['HAKA, luar biasa', 1], ['HAKA', 0], ['HAKI, luar biasa', 3], ['HAKI', 2]].map(([words, i]) => ({ words:words as string, color:T[i as number] })) } }
  const lines = outs.map(line); if (key === 'price_action_buy') return { under:[], over:lines, guides:[], legend:[] };
  if (key === 'price_structure_break') return { under:[], over:lines.filter(o => p.dir === 'Both' || o.k === (p.dir === 'Swing Low' ? 'swing_low' : 'swing_high')), guides:[], legend:[] };
  if (LEVELLED.has(key)) return { under:lines, over:[], guides:[+p.under, +p.over], legend:[] };
  if (!isContract(key)) return { under:lines, over:[], guides:(rowOf(key) as any).guides ?? [], legend:[] };
  const d = defOf(key, coin, tf), at = (rowOf(key) as any).guides ?? [];
  return { under:lines, over:[], guides:d.guidesFor ? d.guidesFor(p, at) : at, legend:p.legend === 'Hide' || !d.keys ? [] : (d.keys(p) as [string, number | null, string][]).map(([k, i, words]) => { const o = outs.find(x => x.k === k); return { words, color:!o ? BLUE : i === null ? o.colors?.[0] ?? BLUE : (o.palette ?? o.colors)?.[i] ?? o.colors?.[0] ?? BLUE } }) };
}
