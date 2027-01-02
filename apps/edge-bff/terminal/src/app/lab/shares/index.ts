/* EXEC-EXHAUSTION, shares: the indicators of a share's flow that are on the beta alone, beside the Flow indicators and with their filters (app/flowLab.ts). Loaded by lab/deriv/index.ts, so by the lab
   build only. An id of 900 and more is of this list: data/flowRegistry.json counts on without it. */
import './shares.css';
import { computeFlow, registerFlow } from '../../../calc/flow';
import { flowLab } from '../../flowLab';
import { asked, EXHAUSTION_OUTS, SIGNS } from '../deriv/exhaustion';
import { exhaustionKeys, exhaustionSays, narrow, BARS_NEED, ROWS_NEED } from '../deriv/look';
import COIN from '../deriv/registry.json';
import ROWS from './registry.json';
import { ON, shareExhaustion } from './exhaustion';

const ROW = (ROWS as any[])[0], ID: string = ROW.id, ITS = Object.fromEntries((ROW.params as any[]).filter(q => q.default !== undefined).map(q => [q.key, q.default]));
/** its outputs are the coin's, drawn and coloured the same, with the names of its own signs */
const NAMES = ['HAKA/HAKI fading', 'Buying/selling absorbed', 'Unusual volume', 'Brokers fading', 'Foreign fading'], AXIS = ['Fading', 'Absorbed', 'Volume', 'Brokers', 'Foreign'];
export const state = (k: string) => ({ k, label:k, r:'state', role:'internal_state_not_plot', vis:false, w:1, rule:'single_line', cond:'' });
/** the outputs of a coin's indicator for a share's: `names` of the five rows, `axis` beside them */
export const outsLike = (key: string, names: readonly string[], axis: readonly string[]): any[] => (COIN as any[]).find(r => r.key === key).outs.map((o: any) => { const k = /^r([0-4])$/.exec(o.k), own = { ...o, ...(k ? { label:names[+k[1]] } : {}), ...(o.axisNames && k ? { axisNames:axis } : {}), color:o.colors?.[o.r === 'bubble' ? 0 : o.colors.length - 1], ...(o.r === 'bubble' ? { color2:o.colors[1] } : {}) };
  delete own.every; return own });
export const OUTS: any[] = outsLike('dv_exhaustion', NAMES, AXIS).concat(['net', 'ret', 'usual'].map(state));
ROW.outputs = [...EXHAUSTION_OUTS, 'net', 'ret', 'usual'];
export const outsFor = (p: any) => OUTS.filter(o => o.r === 'state' || (o.mute ? p.show !== 'signs' : o.r === 'bubble' ? p.marks !== false : (p.show === 'signs') === (o.base !== undefined)));
registerFlow(ID, (c, p) => shareExhaustion(c as any, { ...ITS, ...p }) as any);
export const compute = (c: any, p: any = {}): any => computeFlow(ID, c, p);

/** an absorption of this very candle has a sentence of its own */
const absorbedNow = (raw: any, i: number): boolean => { const x = raw.net?.[i]; return x !== null && x !== undefined && !!(x > 0 ? raw.signs_b[i] & 2 && !(raw.past_b[i] & 2) : raw.signs_s[i] & 2 && !(raw.past_s[i] & 2)) };
const says = exhaustionSays(ON, [['HAKA fading', 'buying absorbed', 'unusual volume', 'brokers buying less', 'foreigners buying less'], ['HAKI fading', 'selling absorbed', 'unusual volume', 'brokers selling less', 'foreigners selling less']],
  ['HAKA/HAKI', 'absorption', 'volume', 'broker flow', 'foreign flow'], (raw, i) => absorbedNow(raw, i) ? 2 : 0);
export const rp = (v: number) => { const a = Math.abs(v); return `Rp ${a >= 1e12 ? `${(a / 1e12).toFixed(2)}T` : a >= 1e9 ? `${(a / 1e9).toFixed(1)}B` : `${(a / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M`}` };
export const pct = (v: number) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(2)}%`;
/** what the pane says on a day: the count, and of an absorption what was bought or sold, what the price did and usually does, and who took it among the brokers of the filters */
export function said(i: number, raw: any, p: any): string {
  if ((raw?.far?.[i] ?? null) === null) return ''; const head = says(raw, i, p); if (!absorbedNow(raw, i) || narrow()) return head; const up = raw.net[i] > 0, who = (raw._took?.(raw.day[i], up ? 1 : -1) ?? []).map(([b, v]: [string, number]) => `${b} ${rp(v)}`).join(', ');
  return `${head} · <b style="color:var(--${up ? 'red' : 'green'})">${up ? 'Buying' : 'Selling'} absorbed</b>: net ${up ? 'HAKA' : 'HAKI'} ${rp(raw.net[i])}, price ${pct(raw.ret[i])}, usually ${pct(raw.usual[i])}${who ? ` · ${up ? 'sold' : 'bought'} by ${who}` : ''}`;
}

flowLab.entries = (ROWS as any[]).filter(r => !r.of);      // `of`: a reading of another indicator, for the Screener alone (net.ts: a view of FL58 here)
flowLab.line = id => id === ID ? 'Tanda bahwa pembeli atau penjual mulai habis sesudah harga bergerak jauh.' : '';
flowLab.def = (r, base) => {
  if (r.id !== ID) return null; const reason = base.note, signs = (p: any) => p.show === 'signs', { meaning, ...rest } = base; void meaning;
  Object.assign(rest.reg, { outs:OUTS, guides:[0] });
  return { ...rest, followsPrice:true /* how far the price is from its average */, inputs:[...base.inputs, { key:'legendShut', label:'Colour legend shut', kind:'bool', def:false, when:() => false }], outsOf:outsFor, noteOnly:true, noteClass:'dv-note', noteOuts:OUTS.map(o => o.k), markOf:(p: any) => asked(p, ON), minPane:(p: any) => signs(p) ? ROWS_NEED + 62 : BARS_NEED + 32, minMove:1, format:(v: number) => String(Math.abs(v)),
    axisFmt:(p: any, v: number) => signs(p) || Math.abs(v - Math.round(v)) > .01 || Math.abs(v) > SIGNS + .01 ? '' : String(Math.abs(Math.round(v))), scaleOf:(pt: any) => pt.o.mute ? null : pt.o.base === undefined ? { minValue:-SIGNS, maxValue:SIGNS } : { minValue:0, maxValue:SIGNS + .6 },
    keys:(p: any) => exhaustionKeys(p, signs(p)), title:(p: any) => `Exhaustion (${signs(p) ? 'signs' : 'number of signs'})`, note:(i: number, raw: any, p: any) => said(i, raw, p) || reason(i, raw, p) };
};
