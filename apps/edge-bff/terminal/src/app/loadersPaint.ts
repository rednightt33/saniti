/* ==========================================================================
   Loaders' views on the price chart (UD658): the profile (lots per price, the loaders from the period's first day, the
   sellers from its last), the cost zones, what each day bought and sold at the chart's foot, and the groups the
   user made. One pane primitive per Loaders, drawn from raw._lv (app/flowIndicators.ts lvOf), under the candles; its names
   and averages stand over them. The first view, Lines, keeps the indicator's own cost lines; here only a group's line.
   ========================================================================== */
import type { Ctx } from './context';
import { labelFont, measureLabel } from './labelText';
import { stackLabels } from '../data/labelStack';
import { badgeInk } from '../data/brokerAgg';
import { clearColors, dayCap, niceStep, perPrice, type NetDay, type Shape } from '../data/loadersView';
import { BAND_PALETTE } from './flowIndicators';
import { onEveryDispose } from './life';

onEveryDispose(clearColors);                            // the lists went with the page; a broker that comes back finds its colour

export interface LvEnt { id: string; name: string; codes: string[]; side: 'l' | 's' | 'x' | 'g'; /** false: a group's broker the box does not list, in the group's colour */ listed?: boolean; c: string; on: boolean; net: number; cost: number | null; dist: number | null; line: (number | null)[]; days: NetDay[] }
export interface LvZone { id: string; name: string; c: string; ink: string; lo: number; hi: number; cost: number; dist: number | null; codes: string[] }
export interface Lv { shape: Shape; s: number; e: number; ents: LvEnt[]; zones: LvZone[]; names: boolean; show: boolean; candles: (t: number) => [number, number] | null; day: (t: number) => string; /** "Days", "Weeks", "Months" */ unit: string; /** "Avg buy", or "Cost held" */ costWord: string }
/** a card under the pointer. `mark`: the broker's colour; `up`: green, or red. A bar's: whose it is (`head`, `note`), its lots first
    (`big`), at which price; a day's and a zone's: their brokers. `line`: a thin rule above the row */
export interface LvRow { k: string; v: string; mark?: string; up?: boolean; line?: boolean }
export interface LvTip { head: string; mark?: string; note?: string; big?: { v: string; up: boolean; at: string; /** 'lot' when not said */ unit?: string }; rows: LvRow[] }
/** the card's elements, in the order they are read; every word is set as text */
export function lvCard(t: LvTip): HTMLElement[] {
  const el = (tag: string, cls = '', text = '') => { const d = document.createElement(tag); if (cls) d.className = cls; if (text) d.textContent = text; return d }, mark = (c?: string) => { const m = el('em'); if (c) m.style.background = c; return c ? [m] : [] };
  const head = el('div', 'lt-h'); head.append(...mark(t.mark), el('b', '', t.head), ...(t.note ? [el('small', '', t.note)] : []));
  const big = t.big ? [el('div', `lt-v ${t.big.up ? 'up' : 'down'}`, t.big.v), el('div', 'lt-at', t.big.at)] : []; big[0]?.append(el('small', '', t.big!.unit ?? 'lot'));
  return [head, ...big, ...t.rows.map(r => { const d = el('div', `${r.mark ? 'lt-b' : ''}${r.line ? ' lt-line' : ''}`); d.append(...mark(r.mark), el('span', '', r.k), el('i', r.up === undefined ? '' : r.up ? 'up' : 'down', r.v)); return d })];
}
export interface Hit { x: number; y: number; w: number; h: number; code: string | null; tip: () => LvTip }

export const FOOT = .13;
const STEP_PX = 11, TAG_H = 16;                 // the days' share of the pane; a price step's least height; a tag's
const rgba = (hex: string, a: number) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})` };

export class LoadersPaint {
  inst: any; ctx: Ctx; drawn: (i: any) => boolean; fmt: { lots: (v: number) => string; price: (v: number) => string; pct: (v: number) => string };
  chart: any = null; req: (() => void) | null = null; hits: Hit[] = []; views: any[]; cache: { of: unknown; step: number; bins: Map<LvEnt, Map<number, { lots: number; t: number[] }>> } | null = null;
  daysOf: { of: Lv; key: string; cap: number; parts: { t: number; a: [LvEnt, number][]; side: { top: number; rest: number }[] }[] } | null = null;
  constructor(inst: any, ctx: Ctx, drawn: (i: any) => boolean, fmt: LoadersPaint['fmt']) {
    this.inst = inst; this.ctx = ctx; this.drawn = drawn; this.fmt = fmt;
    this.views = [{ zOrder:() => 'bottom', renderer:() => ({ draw:(t: any) => t.useMediaCoordinateSpace((s: any) => this.under(s.context, s.mediaSize.width, s.mediaSize.height)) }) },
      { zOrder:() => 'top', renderer:() => ({ draw:(t: any) => t.useMediaCoordinateSpace((s: any) => this.over(s.context, s.mediaSize.width, s.mediaSize.height)) }) }];
  }
  attached(p: any) { this.chart = p.chart; this.req = p.requestUpdate }
  detached() { this.chart = null; this.req = null }
  paneViews() { return [this.views[0]] }
  /** the names, over the candles: drawn by the indicator's own label primitive (indicators.ts EndLabels), which stands on a series */
  get names() { return this.views[1] }
  update() { this.req?.() }
  get lv(): Lv | null { const v = this.inst.raw?._lv as Lv | undefined; return v && v.show && this.chart && this.drawn(this.inst) ? v : null }
  /** the days at the foot take the volume's place while they are shown */
  get overVolume() { return this.lv?.shape === 'days' }
  tipAt(x: number, y: number): LvTip | null { const h = this.at(x, y); return h ? h.tip() : null }
  codeAt(x: number, y: number): string | null { return this.at(x, y)?.code ?? null }
  private at(x: number, y: number) { if (!this.lv) return null; for (let i = this.hits.length - 1; i >= 0; i--) { const h = this.hits[i]; if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h } return null }

  protected y(price: number): number | null {
    const ret = this.ctx.displayMode === 'return', host = ret || this.ctx.chartStyle === 'line' ? this.ctx.mainLine : this.ctx.candle;
    return (host as any).priceToCoordinate(ret ? (price / this.ctx.closes[0] - 1) * 100 : price);
  }
  protected frame(v: Lv, W: number) {
    /* the period's first and last day the chart has candles of: a 15-minute chart begins later than its broker data */
    let s = v.s, e = v.e; while (s <= e && !v.candles(s)) s++; while (e >= s && !v.candles(e)) e--; if (s > e) return null;
    const ts = this.chart.timeScale(), half = ts.options().barSpacing / 2, a = ts.logicalToCoordinate(v.candles(s)![0]), b = ts.logicalToCoordinate(v.candles(e)![1]);
    if (a === null || b === null || b + half < 0 || a - half > W) return null;
    return { ts, half, x0:Math.max(0, a), x1:Math.min(W, b) };
  }
  /** a broker of this Loaders is highlighted (one of Broker Inventory's alone changes nothing here) */
  protected picked(v: Lv) { const H = this.ctx.invHL; return !!H?.size && v.ents.some(e => e.side !== 'g' && H.has(e.id)) }
  /** what is drawn: the shown groups first, then the shown brokers that are in none of them (a broker is drawn once) */
  protected shown(v: Lv) {
    const H = this.ctx.invHL, all = v.ents.filter(e => e.on); if (H?.size) { const one = v.ents.filter(e => e.side !== 'g' && H.has(e.id)); if (one.length) return one }
    const inGroup = new Set(all.filter(e => e.side === 'g').flatMap(e => e.codes));
    return [...all.filter(e => e.side === 'g'), ...all.filter(e => e.side !== 'g' && !inGroup.has(e.id))];
  }

  protected under(c: CanvasRenderingContext2D, W: number, H: number) {
    this.hits = []; const v = this.lv, f = v && this.frame(v, W); if (!v || !f) return;
    c.save();
    if (v.shape === 'combo' || v.shape === 'zone') this.zones(c, v, f.x0, f.x1);
    if (v.shape === 'days' || v.shape === 'combo') this.profile(c, v, f.x0, f.x1);
    if (v.shape === 'days') this.days(c, v, f, H);
    if (v.shape === 'lines') this.groupLines(c, v, f.ts);
    c.restore();
  }
  private zones(c: CanvasRenderingContext2D, v: Lv, x0: number, x1: number) {
    const picked = this.picked(v);
    for (const z of v.zones) { const a = this.y(z.hi), b = this.y(z.lo), m = this.y(z.cost); if (a === null || b === null || m === null) continue;
      const top = Math.min(a, m - 1.5), h = Math.max(3, b - top), dim = picked ? .3 : 1;
      c.fillStyle = rgba(z.c, .16 * dim); c.fillRect(x0, top, x1 - x0, h);
      if (!picked) { this.dash(c, z.ink, x0, x1, m);
        this.hits.push({ x:x0, y:top - 2, w:x1 - x0, h:h + 4, code:null, tip:() => ({ head:`${z.name} · ${v.costWord.toLowerCase()}`, rows:z.codes.map(b => { const e = v.ents.find(q => q.id === b); return { k:b, v:e?.cost == null ? '—' : this.fmt.price(e.cost), mark:e?.c } }) }) }) } }
    for (const e of picked ? this.shown(v) : v.ents.filter(e => e.side === 'x' && e.on)) { const y = e.cost === null ? null : this.y(e.cost); if (y !== null) this.dash(c, e.c, x0, x1, y) }
  }
  private dash(c: CanvasRenderingContext2D, col: string, x0: number, x1: number, y: number) { c.strokeStyle = col; c.lineWidth = 1.5; c.setLineDash([5, 3]); c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke(); c.setLineDash([]) }
  protected profile(c: CanvasRenderingContext2D, v: Lv, x0: number, x1: number) {
    const ents = this.shown(v).filter(e => e.days.length), pr = ents.flatMap(e => e.days.map(d => d.price)); if (!pr.length) return;
    /* the price step from the scale on screen: a bar is never lower than STEP_PX */
    const mid = (Math.max(...pr) + Math.min(...pr)) / 2, d = Math.max(mid * .01, 1), a = this.y(mid), b = this.y(mid + d); if (a === null || b === null || a === b) return;
    const step = niceStep(STEP_PX * d / Math.abs(a - b));
    if (this.cache?.of !== v || this.cache.step !== step) this.cache = { of:v, step, bins:new Map() };
    const bins = this.cache.bins, of = (e: LvEnt) => { let m = bins.get(e); if (!m) bins.set(e, m = perPrice(e.days, step, e.net >= 0)); return m };
    const sides = [ents.filter(e => e.net >= 0), ents.filter(e => e.net < 0)], total = (list: LvEnt[], k: number) => list.reduce((s, e) => s + (of(e).get(k)?.lots || 0), 0);
    const keys = sides.map(list => [...new Set(list.flatMap(e => [...of(e).keys()]))]), most = Math.max(1, ...sides.flatMap((list, i) => keys[i].map(k => total(list, k)))), full = Math.min(300, (x1 - x0) * .4);
    c.font = labelFont(10); c.textBaseline = 'alphabetic';
    sides.forEach((list, i) => keys[i].forEach(k => {
      const t = this.y((k + 1) * step), u = this.y(k * step); if (t === null || u === null || u < 0) return;
      const top = Math.round(t) + .5, h = Math.max(1, Math.round(u) - Math.round(t) - 1); let x = i ? x1 : x0;
      for (const e of list) { const q = of(e).get(k); if (!q) continue; const w = q.lots / most * full; if (i) x -= w;
        /* its colour in full, a thin line of the chart between two brokers */
        const cut = w > 3 ? 1 : 0; c.fillStyle = e.c; c.fillRect(i ? x + cut : x, top, w - cut, h);
        if (v.names && h >= 9) { const m = measureLabel(c, labelFont(10), e.name); if (m.w + 6 < w) { c.fillStyle = badgeInk(e.c); c.fillText(e.name, x + (w - m.w) / 2, top + h / 2 + (m.asc - m.desc) / 2) } }
        const bx = x; this.hits.push({ x:bx, y:top, w:Math.max(3, w), h, code:e.side === 'g' ? null : e.id, tip:() => this.barTip(v, e, q, `at ${this.fmt.price(k * step)} – ${this.fmt.price((k + 1) * step)}`, !!i) });
        if (!i) x += w }
    }));
  }
  /** the card of one bar of the profile: whose it is, what it holds, at which price, from which days */
  protected barTip(v: Lv, e: LvEnt, q: { lots: number; t: number[] }, at: string, sold: boolean): LvTip {
    const n = q.t.length, a = Math.min(...q.t), b = Math.max(...q.t), unit = v.unit.toLowerCase();
    return { head:e.name, mark:e.c, note:sold ? 'net sold' : 'net bought', big:{ v:(sold ? '−' : '+') + this.fmt.lots(q.lots), up:!sold, at },
      rows:[{ k:`${n} ${n === 1 ? unit.replace(/s$/, '') : unit}`, v:v.day(a) + (n > 1 ? ` – ${v.day(b)}` : '') }, { k:v.costWord, v:e.cost === null ? '—' : this.fmt.price(e.cost) }] };
  }
  /** the days' figures, read once for what is shown and picked: a drag of the chart only draws them */
  private dayParts(v: Lv) {
    const key = [...(this.ctx.invHL ?? [])].join(); if (this.daysOf?.of === v && this.daysOf.key === key) return this.daysOf;
    const byT = new Map<number, [LvEnt, number][]>();
    for (const e of this.shown(v)) for (const d of e.days) { const a = byT.get(d.t); if (a) a.push([e, d.net]); else byT.set(d.t, [[e, d.net]]) }
    const parts = [...byT].map(([t, a]) => ({ t, a, side:[1, -1].map(s => { const l = a.map(q => q[1] * s).filter(n => n > 0), top = Math.max(0, ...l); return { top, rest:l.reduce((m, n) => m + n, 0) - top } }) }));
    return this.daysOf = { of:v, key, parts, cap:dayCap(parts.flatMap(p => p.side.map(s => s.top + s.rest))) };
  }
  /** each day at the chart's foot: green and up what was net bought, red and down what was net sold, the candles' own two
      colours (UD660); the darker part is the day's largest of what is drawn, a group counting as one, the lighter the rest */
  protected days(c: CanvasRenderingContext2D, v: Lv, f: { ts: any; half: number; x0: number; x1: number }, H: number) {
    const { parts, cap } = this.dayParts(v); if (!parts.length) return;
    const up = H * FOOT * .6, dn = H * FOOT * .37, mid = Math.round(H - dn - 3) + .5, sc = Math.min(up, dn * 1.4) / cap;
    for (const p of parts) {
      const at = v.candles(p.t); if (!at) continue; const [i, j] = at, a = f.ts.logicalToCoordinate(i), b = f.ts.logicalToCoordinate(j); if (a === null || b === null) continue;
      const l = a - f.half, r = b + f.half; if (r < 0 || l > f.x1 + f.half) continue; const gap = r - l > 4 ? 1 : 0, x = l + gap / 2, w = Math.max(1, r - l - gap);
      p.side.forEach((s, n) => { const lim = n ? dn : up, all = (s.top + s.rest) * sc, k = all > lim ? lim / all : 1; let at = 0;
        for (const [col, lots] of [[BAND_PALETTE[n], s.top], [BAND_PALETTE[n + 2], s.rest]] as const) { const h = lots * sc * k; if (!h) continue; c.fillStyle = col; c.fillRect(x, n ? mid + at : mid - at - h, w, h); at += h }
        if (k < 1) { c.strokeStyle = '#ffffff'; c.lineWidth = 2; const y = n ? mid + lim * .84 : mid - lim * .84; c.beginPath(); c.moveTo(x - 1, y + 2); c.lineTo(x + w + 1, y - 2); c.stroke() } });
      this.hits.push({ x:l, y:mid - up, w:r - l, h:up + dn, code:null, tip:() => ({ head:v.day(p.t), rows:this.dayRows(p.a) }) });
    }
    c.strokeStyle = '#a3a3a3'; c.lineWidth = 1; c.beginPath(); c.moveTo(f.x0 - f.half, mid); c.lineTo(f.x1 + f.half, mid); c.stroke();
  }
  /** a day's brokers: what was bought from the most, a rule, what was sold from the most */
  private dayRows(a: [LvEnt, number][]): LvRow[] {
    const of = (s: 1 | -1) => a.filter(q => q[1] * s > 0).sort((m, n) => Math.abs(n[1]) - Math.abs(m[1])).map(([e, n]): LvRow => ({ k:e.name, v:(s < 0 ? '−' : '+') + this.fmt.lots(Math.abs(n)), mark:e.c, up:s > 0 })), up = of(1), dn = of(-1);
    if (up.length && dn.length) dn[0].line = true; return [...up, ...dn];
  }
  /** the Lines view: a group's own running average, as a broker's cost line */
  private groupLines(c: CanvasRenderingContext2D, v: Lv, ts: any) {
    for (const e of v.ents) if (e.side === 'g' && e.on) { c.strokeStyle = rgba(e.c, this.ctx.invHL?.size ? .25 : 1); c.lineWidth = 2; c.beginPath(); let pen = false;
      for (let t = v.s; t <= v.e; t++) { const q = e.line[t]; if (q == null) continue; const y = this.y(q); if (y === null) continue;
        const at = v.candles(t); if (!at) continue; const [i, j] = at; for (const k of i === j ? [i] : [i, j]) { const x = ts.logicalToCoordinate(k); if (x === null) continue; pen ? c.lineTo(x, y) : c.moveTo(x, y); pen = true } }
      c.stroke() }
  }

  /** the names and averages at the period's edges, each clear of the others */
  protected over(c: CanvasRenderingContext2D, W: number, H: number) {
    const v = this.lv, f = v && this.frame(v, W); if (!v || !f) return;
    const pct = (d: number | null) => d === null ? '' : ` · ${this.fmt.pct(d)}`, tag = (e: LvEnt, t: string) => ({ y:e.cost === null ? null : this.y(e.cost), rank:Math.abs(e.net), t, c:e.c, mark:true });
    const left: any[] = [], right: any[] = [], ents = this.shown(v), pick = this.picked(v);
    if (v.shape === 'lines') { if (!this.ctx.invHL?.size) right.push(...v.ents.filter(e => e.side === 'g' && e.on).map(e => ({ ...tag(e, e.name), mark:false }))) }
    else if (v.shape === 'days') for (const e of ents) { if (e.side === 'g') right.push({ ...tag(e, `${e.name} avg ${e.cost === null ? '—' : this.fmt.price(e.cost)}`), rank:Infinity, across:true }); else if (v.names || pick) (e.net >= 0 ? left : right).push(tag(e, `${e.name} ${e.cost === null ? '—' : this.fmt.price(e.cost)}`)) }
    else {
      if (pick) right.push(...ents.map(e => ({ ...tag(e, `${e.name} cost ${e.cost === null ? '—' : this.fmt.price(e.cost)}${pct(e.dist)}`), mark:false })));
      else { right.push(...v.zones.map(z => ({ y:this.y(z.cost), rank:Infinity, t:`${z.name} cost ${this.fmt.price(z.cost)}${pct(z.dist)}`, c:z.ink, mark:false })), ...v.ents.filter(e => e.side === 'x' && e.on).map(e => ({ ...tag(e, `${e.name} cost ${e.cost === null ? '—' : this.fmt.price(e.cost)}${pct(e.dist)}`), mark:false })));
        if (v.names) left.push(...ents.filter(e => e.side !== 'g').map(e => tag(e, `${e.name} ${e.cost === null ? '—' : this.fmt.price(e.cost)}`))) }
    }
    c.save();
    this.edges(c, f.ts, W, H);
    this.tags(c, left, f.x0, -1, W, H); this.tags(c, right, f.x1, 1, W, H); c.restore();
  }
  /** the picked period's two edges, over the chart's grid (a month's line stood on the first of them) */
  protected edges(c: CanvasRenderingContext2D, ts: any, W: number, H: number) {
    const span = this.inst.endPrim?.span as [number, number] | null, col = this.inst.def.spanColor; if (span && col) { c.strokeStyle = rgba(col, .75); c.lineWidth = 1; c.setLineDash([3, 3]); c.beginPath();
      for (const i of span) { const x = ts.logicalToCoordinate(i); if (x !== null && x >= 0 && x <= W) { c.moveTo(Math.round(x) + .5, 0); c.lineTo(Math.round(x) + .5, H) } } c.stroke(); c.setLineDash([]) }
  }
  protected tags(c: CanvasRenderingContext2D, all: any[], edge: number, dir: 1 | -1, W: number, H: number) {
    const list = all.filter(t => t.y !== null); if (!list.length) return; const font = labelFont(11); c.font = font; c.textBaseline = 'alphabetic';
    const m = list.map(t => measureLabel(c, font, t.t)), wide = Math.max(...m.map(q => q.w)) + 12, room = (dir > 0 ? W - edge : edge) > wide + 18, gap = list.every(t => t.mark && !t.across) ? 6 : 14, at = stackLabels(list, H, TAG_H + 2);
    list.forEach((t, k) => { const y = at[k]; if (y === null) return; const w = m[k].w + 10, x = room ? (dir > 0 ? edge + gap : edge - gap - w) : dir > 0 ? edge - w - 4 : edge + 4;
      if (t.across) { const v = this.lv, f = v && this.frame(v, W); if (f) this.dash(c, t.c, f.x0, f.x1, t.y) }
      /* a broker's average carries no line of its own (the user 2026-12-26: "tidak perlu ada garis ini"); a zone's and a group's does */
      if (room && (t.across || !t.mark)) { c.strokeStyle = t.c; c.lineWidth = 1.5; c.beginPath(); c.moveTo(edge, t.y); c.lineTo(x, y); c.stroke() }
      const top = Math.round(y - TAG_H / 2), left = Math.round(Math.max(2, Math.min(x, W - w - 2))); c.fillStyle = t.c; c.beginPath(); c.roundRect(left, top, Math.ceil(w), TAG_H, 3); c.fill();
      c.fillStyle = badgeInk(t.c); c.fillText(t.t, left + 5, top + TAG_H / 2 + (m[k].asc - m[k].desc) / 2) });
  }
}
