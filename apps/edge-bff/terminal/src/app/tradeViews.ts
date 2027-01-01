/* EXEC UD1172: Trade Flow · Net Ratio (FL58) in the four views of data/flowViews.ts, as the coins' Taker Buy/Sell: the user 2027-01-01, of the document on HAKA/HAKI they sent, "Net Ratio diberi pilihan tampilan: Imbalance, HAKA share, atau Value (Rp)",
   "Haka share rubah jadi "Flow share""; 2027-01-02, "Kita akan tambahkan juga standard deviation band untuk mengukur apabila kombinasi balance dan besaran uang berada di batas normal atau tidak ... Ini nanti juga berlaku untuk saham", "ok" to the mock-ups.
   Choices of the Terminal, as INV_VIEW_INPUTS (app/flowIndicators.ts): not in flowRegistry.json, a source of the Screener's and the Backtest's engine version; those read the ratio (`value`, `slow`) as before. Which indicator has them is said by
   data/flowLook.json (`views`), with what the Terminal opens it with and its definition. */
import { MONEY, MONEY_INKS, NET_INKS, NET_LINE, SIZE_WORDS, moneySize, moneyTone, netTone, viewOf, type FlowView } from '../data/flowViews';
import { addRefLines, refOf, refOutputs } from '../data/refLine';
import { refRead } from '../calc/flow';

type Col = (number | null)[];
/** what the indicator of the registry gives: its definition in the Terminal, what was bought and sold over the window on its own days, those on the chart's candles, a Rupiah amount in words */
export interface ViewApi { def: any; look: { defaults?: Record<string, unknown>; tip?: string }; sides(p: any): { buy: Col; sell: Col } | null; onCandles(o: Record<string, any>): Record<string, any>; rupiah(v: number): string }
export const VIEW_NAMES: Record<FlowView, string> = { imb:'Imbalance', share:'Flow share', value:'Value (Rp)', net:'Net (Rp)' };
const RANGE = '#8a8f98', is = (...v: FlowView[]) => (p: any) => v.includes(viewOf(p?.show ?? 'imb')), UP = '#089981', DOWN = '#f23645';
export const TRADE_VIEW_INPUTS = {
  first:[{ key:'show', label:'Show', kind:'select', options:Object.keys(VIEW_NAMES), labels:VIEW_NAMES, def:'imb', segment:true, hint:'How lopsided it is, the buyers’ part, both sides in Rupiah, or what is left of them' }],
  last:[{ key:'money_pct', label:'Large money from the percentile', kind:'num', min:50, max:99.9, step:'any', def:MONEY.money_pct, when:is('imb'), hint:'80: larger than on 80 % of the days it is compared with' },
    { key:'money_len', label:'Money compared over (sessions)', kind:'int', min:10, max:1000, def:MONEY.money_len, when:is('imb'), hint:'Sessions up to this one, never later ones' },
    { key:'legend', label:'Colour legend', kind:'select', options:['Show', 'Hide'], labels:{ Show:'Show', Hide:'Hide' }, def:'Show', segment:true, hint:'What the colours mean, at the bottom left of the pane' },
    { key:'legendShut', label:'Colour legend shut', kind:'bool', def:false, when:() => false }],
};
const line = (k: string, label: string, color: string, more: any = {}) => ({ k, label, r:'line', role:'numeric_line', vis:true, w:2, rule:'', cond:'', color, colors:[color], ...more });
/** bars of a palette: its first two are the style's own two colours */
const inked = (palette: string[], paletteFrom: string, paletteLabels: string[], more: any = {}) => ({ palette, paletteFrom, paletteLabels, color:palette[0], colors:palette.slice(0, 2), ...more });
const state = (k: string) => ({ k, label:k, r:'state', role:'internal_state_not_plot', vis:false, w:1, rule:'', cond:'' });
const STATES = ['mtone', 'ntone', 'side', 'dot', 'size', 'money'].map(state), sharePct = (v: number) => `${v.toFixed(1)}%`;

export function withViews({ def, look, sides, onCandles, rupiah }: ViewApi): any {
  const money = { fmt:rupiah, fk:'idr', minMove:1 }, bar = (p: any) => p?.plot !== 'line' ? 'histogram' : 'line', plain = (p: any) => ({ ...p, ref:'off', ref_color:false });
  const figures = (p: any) => { const r = bar(p); return {
    imb:[...(r === 'histogram' ? [line('value', VIEW_NAMES.imb, UP, { r, ...inked(MONEY_INKS, 'mtone', ['Buyers ahead, small money', 'Buyers ahead', 'Buyers ahead, large money', 'Sellers ahead, small money', 'Sellers ahead', 'Sellers ahead, large money'], { dotFrom:'dot' }) })] : [line('imb_l', VIEW_NAMES.imb, UP)]),
      ...def.reg.outs.filter((o: any) => o.k === 'slow').map((o: any) => ({ ...o, hidden:!p?.slow }))],
    share:[line('share', VIEW_NAMES.share, UP, { r, fmt:sharePct, fk:'pct', minMove:.01, ...(r === 'histogram' ? inked([UP, DOWN], 'side', ['Buyers ahead', 'Sellers ahead'], { base:50 }) : {}) })],
    value:[line('buy', 'Buy', UP, { r, ...money }), line('sell', 'Sell', DOWN, { r, ...money, ...(r === 'histogram' ? { mirror:true } : {}) }), line('net_v', 'Net', NET_LINE, { w:1, ...money })],
    net:[line('net', 'Net', NET_LINE, { r, ...money, ...(r === 'histogram' ? inked(NET_INKS, 'ntone', ['Net bought', 'Net bought, outside the normal range', 'Net sold', 'Net sold, outside the normal range']) : {}) })],
  } as Record<FlowView, any[]> };
  /** the outputs of a view with its reference line: the net's own range is drawn in Net and told by a dot in Imbalance, whose bars its colours never follow; Value has the net's line and no other (the mock-up) */
  const KEYS: Record<FlowView, string[]> = { imb:[], share:['share'], value:[], net:['net'] };
  const outsOf = (p: any): any[] => { const view = viewOf(p?.show ?? 'imb'), own = view === 'net' ? { ...p, ref_color:false } : p; const fmt: any = view === 'value' || view === 'net' ? money : view === 'share' ? { fmt:sharePct, fk:'pct', minMove:.01 } : {};
    /* its lines are what a bar is read against: grey, without a figure in the title or on the axis, as the coins'. Net as a line has a colour of its own (`net_l`), for the bars' first colour is the pale one */
    return [...refOutputs(figures(p)[view], { refKeys:KEYS[view], p:own, ink:false, fmt:fmt.fmt ?? def.format, band:true }).map((o: any) => o.refOf && o.r === 'line' ? { ...o, ...fmt, color:RANGE, colors:[RANGE], mute:true, noBadge:true } : o.k === 'net' && o.r === 'line' ? { ...o, k:'net_l' } : o), ...STATES] };
  const every = ['hist', 'line'].flatMap(plot => (['imb', 'share', 'value', 'net'] as FlowView[]).flatMap(show => outsOf({ ...look.defaults, show, plot }))), outs = every.filter((o, i) => every.findIndex(x => x.k === o.k) === i);
  const WHEN: Record<string, (p: any) => boolean> = { slow:is('imb'), slow_window:is('imb'), ref_color:is('share'), ref:is('imb', 'share', 'net') }, both = (a?: (p: any) => boolean, b?: (p: any) => boolean) => a && b ? (p: any) => a(p) && b(p) : a ?? b;
  const given = (q: any) => ({ ...q, ...(look.defaults && q.key in look.defaults ? { def:look.defaults[q.key] } : {}), ...((w => w ? { when:both(w, q.when) } : {})(WHEN[q.key] ?? (q.key.startsWith('ref_') ? WHEN.ref : undefined))) });
  const fills = [{ a:'net_ref', b:'net_lo', color:'#78808c', opacity:.1, with:'net' }];
  return { ...def, reg:{ ...def.reg, outs, fills, was:undefined, ...(look.tip ? { tip:look.tip, info:look.tip } : {}) }, fills, inputs:[...TRADE_VIEW_INPUTS.first, ...def.inputs.map(given), ...TRADE_VIEW_INPUTS.last], outsOf,
    compute:(p: any) => { const o = def.compute(plain(p)); if (!Array.isArray(o.value)) return o; const s = sides(p); if (!s) return o;
      const view = viewOf(p?.show ?? 'imb'), c = refOf(p), net: Col = s.buy.map((b, i) => b === null ? null : b - s.sell[i]!), total: Col = s.buy.map((b, i) => b === null ? null : b + s.sell[i]!), imb: Col = net.map((x, i) => x === null ? null : 100 * x / total[i]!);
      const range = c ? refRead(net, c) : null, dot: Col = net.map((x, i) => x === null || !range ? null : (range.out ?? (x >= 0 ? range.above : range.below))[i]), size = moneySize(total, +p.money_pct, +p.money_len);
      const made: Record<string, any> = onCandles({ money:total, size, dot, mtone:moneyTone(imb, size), ntone:netTone(net, dot, !range), side:imb.map(x => x === null ? null : x >= 0 ? 0 : 1), net, net_l:net, net_v:net, buy:s.buy, sell:s.sell, share:imb.map(x => x === null ? null : 50 + x / 2),
        ...(range ? { net_ref:range.line, ...(range.lower ? { net_lo:range.lower } : {}) } : {}) });
      return addRefLines({ ...o, ...made, imb_l:o.value }, p, KEYS[view].filter(k => k !== 'net')) },
    guidesFor:(p: any, lv: number[]) => (def.guidesFor ? def.guidesFor(p, lv) : lv).map((v: number) => v === 0 && is('share')(p) ? 50 : v),
    title:(p: any, shown?: (k: string) => boolean) => { const view = viewOf(p?.show ?? 'imb'); return String(def.title({ ...plain(p), slow:view === 'imb' && p?.slow }, shown)).replace(/ \(|$/, m => m ? ` (${VIEW_NAMES[view]}, ` : ` (${VIEW_NAMES[view]})`) },
    /* beside the value, as the coins' sentence: who is ahead, the money, and whether the two together are within the net's normal range */
    quiet:(i: number, raw: any, p: any) => { const x = raw?.value?.[i]; if (x === null || x === undefined || !raw.money) return def.quiet?.(i, raw, p) ?? ''; const view = viewOf(p?.show ?? 'imb'), up = x >= 0, n = raw.size?.[i] ?? null, d = raw.dot?.[i] ?? null, c = refOf(p);
      const range = !c ? '' : d === null ? 'no normal range yet' : c.kind === 'sd' ? d ? '<b>outside the normal range</b>' : 'normal' : d ? `${up ? 'above' : 'below'} its reference line` : '', amount = `${rupiah(raw.money[i])} traded${n === null ? '' : ` (${SIZE_WORDS[n as 0]})`}`, pct = def.format(x);
      if (narrow()) return view === 'imb' ? [rupiah(raw.money[i]), d ? 'not normal' : ''].filter(Boolean).join(' · ') : view === 'net' ? [pct, d ? 'not normal' : ''].filter(Boolean).join(' · ') : up ? 'Buyers ahead' : 'Sellers ahead';
      return [`<b class="${up ? 'up' : 'down'}">${up ? 'Buyers ahead' : 'Sellers ahead'}</b>`, ...(view === 'imb' ? [amount, `net ${rupiah(raw.net[i])}${range && `, ${range}`}`] : view === 'net' ? [range, `imbalance ${pct}`, amount] : view === 'value' ? [`imbalance ${pct}`] : [amount])].filter(Boolean).join(' · ') },
    keys:(p: any): [string, number | null, string][] => { const view = viewOf(p?.show ?? 'imb'), c = refOf(p), wide = c?.kind === 'sd' ? 'di luar batas normal' : 'melewati garis acuan';
      if (bar(p) === 'line') return view === 'imb' ? [['imb_l', null, 'Imbalance']] : view === 'share' ? [['share', null, 'Porsi beli']] : view === 'net' ? [['net_l', null, 'Net (beli dikurangi jual)']] : [['buy', null, 'Beli agresif'], ['sell', null, 'Jual agresif'], ['net_v', null, 'Net']];
      return view === 'imb' ? [['value', 2, 'Pembeli unggul'], ['value', 5, 'Penjual unggul'], ['value', 0, 'Pucat: uang kecil'], ...(c ? [['dot', null, `Net ${wide}`] as [string, null, string]] : [])]
        : view === 'net' ? c ? [['net', 1, `Beli, ${wide}`], ['net', 3, `Jual, ${wide}`], ['net', 0, 'Pucat: normal']] : [['net', 1, 'Lebih banyak beli'], ['net', 3, 'Lebih banyak jual']]
        : view === 'share' ? [['share', 0, 'Pembeli unggul'], ['share', 1, 'Penjual unggul']] : [['buy', null, 'Beli agresif'], ['sell', null, 'Jual agresif'], ['net_v', null, 'Net (beli dikurangi jual)']] },
    words:(p: any, v: number) => { const view = viewOf(p?.show ?? 'imb'); return view === 'share' ? sharePct(v) : view === 'imb' ? def.format(v) : rupiah(v) },      // what is drawn, for who tells it (the chat beside the chart)
    /* "Arti angka ini" in the settings: the ratio's own sentence, then what the view adds to it */
    meaning:(p: any, raw: any, ...rest: any[]) => { const m = def.meaning(p, raw, ...rest); let i = (raw?.value?.length ?? 0) - 1; while (i >= 0 && (raw.value[i] ?? null) === null) i--; if (i < 0 || !raw.money || m.empty) return m;
      const view = viewOf(p?.show ?? 'imb'), c = refOf(p), n = raw.size?.[i] ?? null, d = raw.dot?.[i] ?? null, x = raw.net[i], net = `Selisihnya dalam Rupiah (Net) <b>${rupiah(x)}</b>`, range = c?.kind !== 'sd' || d === null ? '.' : `, ${d ? 'di luar' : 'masih dalam'} batas normal saham ini: rata-rata ${c.n} hari sebelumnya, ditambah dan dikurangi ${c.k ?? 1} simpangan baku.`;
      const more = view === 'share' ? `Dari setiap Rp 100 transaksi agresif, Rp ${raw.share[i].toFixed(1)} adalah beli dan Rp ${(100 - raw.share[i]).toFixed(1)} jual.` : view === 'value' ? `Beli agresif <b>${rupiah(raw.buy[i])}</b>, jual agresif <b>${rupiah(raw.sell[i])}</b>. ${net}.`
        : `${view === 'imb' ? `Uang yang lewat <b>${rupiah(raw.money[i])}</b>${n === null ? '' : `, tergolong ${['kecil', 'biasa', 'besar'][n]} dibanding ${+p.money_len || MONEY.money_len} hari terakhir saham ini`}. ` : ''}${net}${range}`;
      return { ...m, paras:[...m.paras, more] } },
    /* the figure in the title is read, whatever the strength of its bar */
    inkOf:(pt: any, _i: number, v: number) => pt.kind !== 'hist' ? null : /^(value|net|share)$/.test(pt.o.k) ? v >= (pt.o.k === 'share' ? 50 : 0) ? 'var(--green)' : 'var(--red)' : null, noteClass:'dv-note' };
}
const narrow = (): boolean => typeof document !== 'undefined' && document.documentElement.classList.contains('ind-narrow');
