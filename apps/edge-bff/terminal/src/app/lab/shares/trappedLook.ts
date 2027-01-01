/* how Trapped Buyers (EXEC UD1157) is drawn and what it says; what it counts stands in trapped.ts. The middle is 50 %: more at a loss is red and up, more in profit green and down */
import { numberFormat } from '../../../data/intlCache';
import { registerFlow } from '../../../calc/flow';
import { flowLab } from '../../flowLab';
import { narrow, BARS_NEED } from '../deriv/look';
import ROWS from './registry.json';
import { rp, state } from './index';
import { TRAP_OUTS, trappedBuyers } from './trapped';

const ID = 'FL904', ROW = (ROWS as any[]).find(r => r.id === ID), ITS = Object.fromEntries((ROW.params as any[]).filter(q => q.default !== undefined).map(q => [q.key, q.default]));
registerFlow(ID, (c, p) => trappedBuyers(c as any, { ...ITS, ...p }) as any); ROW.outputs = TRAP_OUTS;
const PALETTE = ['#a5d8cf', '#089981', '#f8b4ba', '#f23645'], one = { role:'numeric_line', vis:true, rule:'single_line', cond:'' };
const OUTS: any[] = [{ ...one, k:'trap', label:'Trapped', r:'histogram', role:'histogram_bars', w:2, colors:PALETTE, palette:PALETTE, paletteFrom:'tone', paletteLabels:['More in profit', 'Nearly all in profit', 'More at a loss', 'Nearly all at a loss'], color:'#f23645' },
  { ...one, k:'foreign', label:'Foreign', r:'line', w:2, colors:['#0070f3'], color:'#0070f3' }, { ...one, k:'domestic', label:'Domestic', r:'line', w:2, colors:['#f5a623'], color:'#f5a623' },
  ...['up', 'lo'].map(k => ({ ...one, k, label:k === 'up' ? 'Upper limit' : 'Lower limit', r:'line', role:'boundary_line', w:1, colors:['#000000'], color:'#000000', lineStyle:'Dashed', mute:true, opacity:55, noBadge:true })), ...['tone', 'pct', 'pct_f', 'pct_d', 'held', 'lost', 'cost'].map(state)];
const WHOLE = numberFormat('en-US', { maximumFractionDigits:0 }), price = (v: number) => WHOLE.format(v), share = (v: number) => `${Math.round(v)}%`, split = (p: any) => p.show === 'split';
function says(i: number, raw: any, p: any, word: string): string {
  const v = raw?.pct?.[i] ?? null; if (v === null) return raw?.held?.[i] === 0 ? narrow() ? 'Nothing held' : `Nothing left of what they bought in ${Math.round(+p.days)} ${word}` : ''; const red = v > 50, small = narrow(), part = (x: number | null) => x === null ? '–' : small ? String(Math.round(50 + x)) : share(50 + x), color = `var(--${red ? 'red' : 'green'})`;
  const head = split(p) ? `<b style="color:#0070f3">${small ? 'F' : 'Foreign'} ${part(raw.foreign[i])}</b> · <b style="color:#c77f0a">${small ? 'D' : 'Domestic'} ${part(raw.domestic[i])}</b>` : `<b style="color:${color}">${share(v)} ${small ? 'losing' : 'at a loss'}</b>`; if (small) return head;
  const who = raw._who(raw.day[i]).map(([b, x]: [string, number]) => `${b} ${rp(x)}`).join(', ');
  return [head, `${rp(raw.lost[i])} of the ${rp(raw.held[i])} still held`, `average paid ${price(raw.cost[i])}`, who && `most: ${who}`].filter(Boolean).join(' · ');
}
const was = { line:flowLab.line!, def:flowLab.def! };
flowLab.line = id => id === ID ? 'Berapa persen pembelian baru yang sekarang rugi (nyangkut).' : was.line(id);
flowLab.def = (r, base, word = 'days') => {
  if (r.id !== ID) return was.def(r, base, word); const reason = base.note, { meaning, ...rest } = base; void meaning; Object.assign(rest.reg, { outs:OUTS, guides:[0] });
  return { ...rest, inputs:[...base.inputs, { key:'legendShut', label:'Colour legend shut', kind:'bool', def:false, when:() => false }], noteOnly:true, noteClass:'dv-note', noteOuts:OUTS.map(o => o.k), minPane:() => BARS_NEED + 32, minMove:.1,
    /* the running day has no broker rows before its evening, and no earlier day changes with its price: nothing to count again until the newest candle has some (a running week has its first days') */
    followsPrice:(raw: any) => raw?.held?.at(-1) != null,
    outsOf:(p: any) => OUTS.filter(o => o.r === 'state' || o.mute && !split(p) || (o.k === 'trap') === !split(p) && !o.mute), format:(v: number) => share(50 + v), words:(_p: any, v: number) => share(50 + v) /* the line stands from its middle: whoever reads it says the percent it is */, axisFmt:(_p: any, v: number) => Math.abs(v) > 50.01 ? '' : share(50 + v), scaleOf:(pt: any) => pt.o.mute ? null : { minValue:-52, maxValue:52 },
    keys:(p: any) => split(p) ? [['foreign', null, 'Pembeli asing'], ['domestic', null, 'Pembeli domestik']] : [['trap', 3, `Hampir semua rugi (≥ ${p.limit}%)`], ['trap', 2, 'Lebih banyak yang rugi'], ['trap', 0, 'Lebih banyak yang untung'], ['trap', 1, 'Hampir semua untung']],
    title:(p: any) => `Trapped Buyers (% of ${Math.round(+p.days)} ${word} of buying at a loss)`, note:(i: number, raw: any, p: any) => says(i, raw, p, word) || reason(i, raw, p) };
};
