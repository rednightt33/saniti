/* EXEC-BREAKOUT-ABSORB (the user 2026-12-31: "Yes, selain breakout tadi ada absorption untuk saham juga kan. Itu juga dibangun"): Breakout Quality and Absorption of a share, beside Exhaustion (index.ts) and
   with the filters of the Flow indicators. What they count stands in breakout.ts and absorption.ts, here is how they are drawn and what they say. */
import { computeFlow, registerFlow } from '../../../calc/flow';
import { flowLab } from '../../flowLab';
import { BREAK_OUTS, byStructure } from '../deriv/breakout';
import { asked, SIGNS } from '../deriv/exhaustion';
import { drawsOnPrice, levels, priceText } from '../deriv/levels';
import { breakoutKeys, breakoutSays, heldSays, heldWord, HELD_KEYS, inFull, judged, type Key, narrow, sizeSays, sizeWord, BARS_NEED, ROWS_NEED, WORDS_NEED } from '../deriv/look';
import { BANDS, flowView, lineOver, seenParams } from '../deriv/formulas';
import ROWS from './registry.json';
import { ABSORB_OUTS, shareAbsorption } from './absorption';
import { BREAK_SHARE_ON as ON, shareBreakout, stillRuns } from './breakout';
import { outsLike, pct, rp, state } from './index';

const BREAK = 'FL902', ABSORB = 'FL903', row = (id: string) => (ROWS as any[]).find(r => r.id === id), firsts = (id: string) => Object.fromEntries(row(id).params.filter((q: any) => q.default !== undefined).map((q: any) => [q.key, q.default])), ITS: Record<string, any> = { [BREAK]:firsts(BREAK), [ABSORB]:firsts(ABSORB) };
registerFlow(BREAK, (c, p) => shareBreakout(c as any, { ...ITS[BREAK], ...p, running:stillRuns(c.dates ?? []) }) as any); registerFlow(ABSORB, (c, p) => shareAbsorption(c as any, { ...ITS[ABSORB], ...p }) as any);
row(BREAK).outputs = BREAK_OUTS; row(ABSORB).outputs = ABSORB_OUTS;
export const compute = (id: string, c: any, p: any = {}): any => computeFlow(id, c, p);

/* Breakout Quality: the coin's outputs with the share's own supports; a share has no funding, so no row of it */
const NAMES = ['HAKA/HAKI', 'High volume', 'Clear break', 'Brokers join', 'Foreign joins'], FUNDING = new Set(['r6', 'c6', 'hot', 'rate']), signs = (p: any) => p.show === 'signs';
export const BREAK_DRAWN: any[] = outsLike('dv_breakout', NAMES, NAMES).filter(o => !FUNDING.has(o.k)).map(({ warnFrom, ...o }: any) => o);
export const breakSays = breakoutSays(ON, [['HAKA large', 'volume high', 'clear break', 'top brokers buying', 'foreigners buying'], ['HAKI large', 'volume high', 'clear break', 'top brokers selling', 'foreigners selling']], ['HAKA/HAKI', 'volume', 'a clear break', 'brokers', 'foreigners'], priceText);
const breakDrawn = (p: any) => BREAK_DRAWN.filter(o => o.r === 'state' || (o.mute ? !signs(p) : o.r === 'bubble' ? drawsOnPrice(p) : o.k === 'r5' ? signs(p) && p.retest !== false : signs(p) === (o.base !== undefined)));
/** a day's figures on an intraday chart: each candle of a day repeats them */
const repeats = (raw: any) => !!raw.day?.some((d: number | null, i: number) => i && d !== null && d === raw.day[i - 1]);

/* Absorption: bars of what was taken in, a flow bought above zero and one sold below it, full where it is large, and the broker that took the most on the price. With all of the flow (EXEC UD1184) they stand in full on its grey bars, as the coin's */
const bar = (k: string, label: string, pale: string, full: string) => ({ k, label, r:'histogram', role:'histogram_bars', vis:true, w:2, rule:'single_line', cond:'', colors:[pale, full], palette:[pale, full], paletteFrom:'big', paletteLabels:['Partly absorbed', 'Absorbed'], color:full, mirror:true });
const FLOW = { k:'flow', label:'All of the flow', r:'histogram', role:'histogram_bars', vis:true, w:2, rule:'single_line', cond:'', colors:['#d4d4d8', '#d4d4d8'] /* on either side of zero */, color:'#d4d4d8', noBadge:true, words:true };
const dot = { label:'Absorbed', r:'bubble', role:'bubble', vis:true, w:1, rule:'single_line', cond:'', colors:['#089981', '#f23645'], color:'#089981', color2:'#f23645', on:'dotted', paletteLabels:['Selling absorbed', 'Buying absorbed'] };
const LINES = [['up', 'Lower band', 'Dashed'], ['lo', 'Upper band', 'Dashed'], ['mid', 'Average line', 'Solid']].map(([k, label, lineStyle]) => ({ k, label, r:'line', role:'boundary_line', vis:true, w:1, rule:'single_line', cond:'', colors:['#000000'], color:'#000000', lineStyle, mute:true, opacity:70, noBadge:true, mirror:true }));
export const ABSORB_DRAWN: any[] = [FLOW, bar('took_l', 'Selling absorbed', '#a5d8cf', '#089981'), bar('took_s', 'Buying absorbed', '#f8b4ba', '#f23645'), { ...dot, k:'dot', count:true }, { ...dot, k:'held', label:'Absorbed, by size' }, ...LINES, ...['dotted', 'big', 'took', 'net', 'ret', 'usual', 'part', 'effort', 'day'].map(state)];
const absorbDrawn = (p: any) => { const all = flowView(p); return ABSORB_DRAWN.filter(o => o === FLOW ? all : o.mute ? !all && p.band === BANDS : o.r !== 'bubble' || p.marks !== false && (p.mark_style === 'Bubble') === (o.k === 'held')).map(o => all && /^took_/.test(o.k) ? inFull(o) : o) };
/** with the flow in the pane its two limits are asked as well, and the second one only for the marks on the price */
const LIMITS: Record<string, (p: any) => boolean> = { big_pct:p => flowView(p) || p.band !== BANDS, moved:p => flowView(p) ? p.marks !== false : p.band !== BANDS };
const ABSORB_KEYS: Key[] = [['took_s', 1, 'Beli besar ditahan penjual'], ['took_s', 0, 'Beli, sebagian ditahan'], ['took_l', 1, 'Jual besar ditahan pembeli'], ['took_l', 0, 'Jual, sebagian ditahan']], BAND_KEYS: Key[] = [['took_s', 1, 'Beli ditahan, di luar band'], ['took_s', 0, 'di dalam band'], ['took_l', 1, 'Jual ditahan, di luar band'], ['took_l', 0, 'di dalam band']];
/** of all the flow, in a few words: a narrow screen has room for the part */
const shortly = (raw: any, i: number, p: any): string => { const v = raw.part[i], up = raw.net[i] > 0, n = Math.min(100, Math.round(v)); return !judged(raw, i, p) ? sizeWord(raw.effort[i]) : v < 10 ? 'Followed' : `<b style="color:var(--${up ? 'red' : 'green'})">${up ? 'Buy' : 'Sell'} ${n === 100 ? 'all' : `${n}%`} held</b>` };
/** what was bought or sold, what the price did and usually does, and of a flow that was taken in, who stood on the other side */
export function absorbSays(i: number, raw: any, p: any, word = 'days'): string {
  const net = raw?.net?.[i] ?? null, ret = raw?.ret?.[i] ?? null, all = flowView(p), band = !all && p.band === BANDS; if (net === null || ret === null) return '';
  if (narrow()) return raw.usual[i] === null ? raw.few?.[i] === 0 ? 'No usual move' : 'Too few yet' : all ? shortly(raw, i, p) : raw.big[i] === 1 ? `<b style="color:var(--${net > 0 ? 'red' : 'green'})">${net > 0 ? 'Buy' : 'Sell'} absorbed</b>` : Math.abs(raw.took[i]) > .5 * Math.abs(net) ? 'Partly taken' : 'Followed';
  const up = net > 0, flow = `net ${up ? 'HAKA' : 'HAKI'} ${rp(net)}, price ${pct(ret)}`; if (raw.usual[i] === null) return `${flow} · ${raw.few?.[i] === 0 ? 'the price did not follow the flow in the days before: no usual move to compare with' : 'no usual move to compare with yet'}`;
  const big = raw.big[i] === 1, large = all && judged(raw, i, p), partly = all ? large && raw.part[i] >= 10 : Math.abs(raw.took[i]) > .5 * Math.abs(net), t = raw._taken(raw.day[i]), who = t.names.map(([b, v]: [string, number]) => `${b} ${rp(v)}`).join(', ');
  return [all ? heldSays(raw, i, p) : big ? `<b style="color:var(--${up ? 'red' : 'green'})">${up ? 'Buying' : 'Selling'} absorbed${band ? ', beyond the band' : ''}</b>` : `<b>${partly ? 'Partly absorbed' : 'Price followed'}</b>`, `${flow}, usually ${pct(raw.usual[i])}`,
    who && (big && !all || partly) ? `${up ? 'sold' : 'bought'} by ${who} (${Math.round(100 * t.part)}% of all net ${up ? 'selling' : 'buying'})` : big && p.scope === 'selected' ? 'none of your brokers took it in' : '', large ? sizeSays(raw.effort[i], Math.max(5, Math.floor(+p.usual_len || 120)), word) : '', band && raw.up[i] === null ? `no band yet: it needs ${lineOver({ ref:BANDS, ref_avg:p.band_len })} ${word}` : ''].filter(Boolean).join(' · ');
}

const LINE: Record<string, string> = { [BREAK]:'Berapa kuat dukungan sebuah breakout, dan apakah bertahan.', [ABSORB]:'Berapa banyak beli atau jual yang ditahan, dan broker yang menampungnya.' }, was = { line:flowLab.line!, def:flowLab.def! };
flowLab.line = id => LINE[id] ?? was.line(id);
flowLab.def = (r, base, word = 'days') => {
  if (!LINE[r.id]) return was.def(r, base, word); const reason = base.note, { meaning, ...rest } = base, drawn = r.id === BREAK ? BREAK_DRAWN : ABSORB_DRAWN; void meaning; Object.assign(rest.reg, { outs:drawn, guides:[0], /* what a setting saved before means now (data/typeChoice.ts) */ params:r.params.map((q: any) => ({ k:q.key, type:q.kind, ...(q.was ? { was:q.was } : {}) })) });
  const both = { ...rest, inputs:[...base.inputs, { key:'legendShut', label:'Colour legend shut', kind:'bool', def:false, when:() => false }], /* what an alert can read of them stands in lab/deriv/alertOutputs.ts */ noteOnly:true, noteClass:'dv-note', noteOuts:drawn.map(o => o.k) };
  if (r.id === BREAK) return { ...both, followsPrice:true, outsOf:breakDrawn, markOf:(p: any) => asked(p, ON), levelsOf:(raw: any, p: any) => levels(raw, p, repeats(raw)), minPane:(p: any) => signs(p) ? ROWS_NEED + 62 + (p.retest !== false ? 17 : 0) : BARS_NEED + 32, minMove:1, format:(v: number) => String(Math.round(Math.abs(v))),
    axisFmt:(p: any, v: number) => signs(p) || Math.abs(v - Math.round(v)) > .01 || Math.abs(v) > SIGNS + .01 ? '' : String(Math.abs(Math.round(v))), scaleOf:(pt: any) => pt.o.mute ? null : pt.o.base === undefined ? { minValue:-SIGNS, maxValue:SIGNS } : { minValue:Math.min(0, pt.o.base - .2), maxValue:SIGNS + .6 },
    keys:(p: any) => breakoutKeys(p, signs(p)), title:(p: any) => `Breakout ${byStructure(p) ? 'V2' : 'V1'} (${signs(p) ? 'which supports' : 'number of supports'})`, note:(i: number, raw: any, p: any) => (raw?.bar?.[i] ?? null) === null ? reason(i, raw, p) : breakSays(raw, i, p) };
  return { ...both, minPane:(p: any) => BARS_NEED + 32 + (flowView(p) ? WORDS_NEED + 19 /* and who took it, on a line of its own */ : 0), outsOf:absorbDrawn, wordOf:heldWord, seen:seenParams, words:(p: any, v: number) => `${flowView(p) && v < 0 ? '−' : ''}${rp(v)}`, inputs:both.inputs.map(q => LIMITS[q.key] ? { ...q, when:LIMITS[q.key] } : q), markText:(i: number, raw: any) => raw._taken(raw.day[i]).names[0]?.[0] ?? '–', minMove:1e6,
    format:(v: number) => rp(v), axisFmt:(_p: any, v: number) => v ? rp(v).replace(/\.\d+(?=[TBM])/, '') : '0', scaleOf:(_pt: any, whole: any) => ({ minValue:Math.min(0, whole.minValue), maxValue:Math.max(0, whole.maxValue) }), title:(p: any) => { const days = +p.roll > 1 ? `${Math.round(+p.roll)} ${word}` : ''; return `Absorption (${flowView(p) ? `net HAKA/HAKI${days && ` of ${days}`} in Rupiah, % absorbed` : `${days && `${days}, `}Rupiah`})` },
    keys:(p: any) => flowView(p) ? HELD_KEYS : p.band === BANDS ? BAND_KEYS : ABSORB_KEYS, note:(i: number, raw: any, p: any) => absorbSays(i, raw, p, word) || reason(i, raw, p) };
};
