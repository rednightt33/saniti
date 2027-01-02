/* The drawing of Liquidation Levels (DV22): bands for the largest zones, bars at the right for every price, or what stood at every candle. Longs and shorts in the colours they have in Futures & Spot Loaders. Under the candles; the
   names over them, each beside its own zone: the largest first, one that has no room is left out (the card says it). */
import { LoadersPaint, type LvTip } from '../../loadersPaint';
import { labelFont, measureLabel } from '../../labelText';
import { niceStep } from '../../../data/loadersView';
import { WHO } from './entryDef';
import { Heat, type Level, type Levels, type Side, type Zone } from './liqLevels';

export const LIQ_VIEWS = { zones:'Zones', profile:'Profile', heatmap:'Heatmap' } as const;
export interface LiqView { view: keyof typeof LIQ_VIEWS; levels: Levels; now: (Level & { w: number })[]; zones: Zone[]; price: number; /** the largest zone's size */ most: number; write: (v: number) => string; day: (t: number) => string; /** a candle's beginning */ start: (i: number) => number }
export const SIDES = [WHO[0], WHO[1]] as const;
const ROW_PX = { profile:7, heatmap:5 }, NARROW = 420, NAME_H = 16, FAINT = .13, REST = 120;
const rgba = (hex: string, a: number) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})` };
export const sizeWord = (part: number) => part >= .6 ? 'large' : part >= .3 ? 'medium' : 'small';
export const away = (p: number, price: number) => { const d = 100 * (p / price - 1); return `${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(1)}%` };

export class LiqLevelsPaint extends LoadersPaint {
  private heat: { of: Levels; heat: Heat } | null = null;
  private sums: { of: unknown; step: number; by: Map<number, { w: number; lev: Map<number, number> }>[] } | null = null;
  private onSeries: any = null;
  private rest = 0;
  private still = false;
  private legend = { at:0, bottom:0 };
  attached(p: any) { super.attached(p); this.onSeries = { paneViews:() => [this.names] }; (this.ctx as any).candle.attachPrimitive(this.onSeries) }
  detached() { clearTimeout(this.rest); try { (this.ctx as any).candle.detachPrimitive(this.onSeries) } catch { /* the chart is being taken down */ } super.detached() }
  get liq(): LiqView | null { return this.lv ? this.inst.raw?._liq ?? null : null }
  get overVolume() { return false }
  /** a step of price at least `px` high on the scale on screen */
  private step(v: LiqView, px: number) { const d = v.price * .01, a = this.y(v.price), b = this.y(v.price + d); return a === null || b === null || a === b ? null : niceStep(px * d / Math.abs(a - b)) }
  /** the steps in sight, lowest and highest */
  private span(v: LiqView, step: number, H: number): [number, number] | null { const d = v.price * .01, a = this.y(v.price), b = this.y(v.price + d); if (a === null || b === null || a === b) return null; const per = d / (a - b), lo = v.price + (a - H) * per, hi = v.price + a * per; return [Math.floor(Math.min(lo, hi) / step) - 1, Math.ceil(Math.max(lo, hi) / step) + 1] }

  protected under(c: CanvasRenderingContext2D, W: number, H: number) {
    this.hits = []; const v = this.liq; if (!v) return; const ts = this.chart.timeScale(), half = ts.options().barSpacing / 2; c.save(); c.globalAlpha = Math.max(.05, Math.min(1, (Number(this.inst.style?.opacity ?? 100) || 100) / 100));
    if (v.view === 'zones') this.bands(c, v, W, ts, half); else if (v.view === 'profile') this.bars(c, v, W, H); else this.map(c, v, W, H, ts, half);
    c.restore();
  }
  private bands(c: CanvasRenderingContext2D, v: LiqView, W: number, ts: any, half: number) {
    for (const z of v.zones) { const a = this.y(z.hi), b = this.y(z.lo), x = ts.logicalToCoordinate(Math.min(z.a, v.levels.n - 1)); if (a === null || b === null || x === null) continue;
      const part = z.w / v.most, S = SIDES[z.side], x0 = Math.max(0, x - half), h = Math.max(3, b - a); c.fillStyle = rgba(S.c, .12 + .3 * part); c.fillRect(x0, a, W - x0, h);
      c.fillStyle = rgba(S.ink, .8); c.fillRect(x0, z.side ? a + h - 1 : a, W - x0, 1);          // the edge the price meets first
      this.hits.push({ x:x0, y:a - 2, w:W - x0, h:h + 4, code:null, tip:() => this.card(z.side, z.lo, z.hi, part, v, [{ k:'Mostly', v:`${z.lev}x` }, { k:'Came in', v:v.day(z.t[0]) + (v.day(z.t[1]) === v.day(z.t[0]) ? '' : ` – ${v.day(z.t[1])}`) }]) }) }
  }
  private card(side: Side, lo: number, hi: number, part: number, v: LiqView, more: LvTip['rows']): LvTip {
    return { head:SIDES[side].name, mark:SIDES[side].c, note:'would be liquidated here (estimate)', rows:[{ k:'Price', v:`${v.write(lo)} – ${v.write(hi)}` }, { k:'Size (the largest is 100)', v:part > 0 && part < .005 ? 'under 1' : String(Math.round(100 * Math.min(1, part))) }, ...more] };
  }
  private bars(c: CanvasRenderingContext2D, v: LiqView, W: number, H: number) {
    const step = this.step(v, ROW_PX.profile), seen = step && this.span(v, step, H); if (!step || !seen) return;
    if (this.sums?.of !== v.now || this.sums.step !== step) { const by = [new Map(), new Map()] as Map<number, { w: number; lev: Map<number, number> }>[];
      for (const x of v.now) { const k = Math.floor(x.price / step), m = by[x.side]; let r = m.get(k); if (!r) m.set(k, r = { w:0, lev:new Map() }); r.w += x.w; r.lev.set(x.lev, (r.lev.get(x.lev) ?? 0) + x.w) } this.sums = { of:v.now, step, by } }
    const inSight = this.sums.by.map(m => [...m].filter(([k]) => k >= seen[0] && k <= seen[1])), top = Math.max(1e-300, ...inSight.flatMap(m => m.map(x => x[1].w))), full = Math.min(280, W * .3);
    inSight.forEach((m, s) => { for (const [k, r] of m) { const t = this.y((k + 1) * step), u = this.y(k * step); if (t === null || u === null) continue; const part = r.w / top, wide = Math.max(1, part * full), h = Math.max(1, Math.round(u) - Math.round(t) - 1);
      c.fillStyle = rgba(SIDES[s].c, .45 + .45 * part); c.fillRect(W - wide, Math.round(t) + .5, wide, h);
      this.hits.push({ x:W - Math.max(40, wide), y:t, w:Math.max(40, wide), h:h + 1, code:null, tip:() => this.card(s as Side, k * step, (k + 1) * step, part, v, [{ k:'From the price now', v:away((k + .5) * step, v.price) }, { k:'Mostly', v:`${[...r.lev].sort((a, b) => b[1] - a[1])[0][0]}x` }]) }) } });
  }
  /** the steps of price the heatmap is drawn in. A zoom moves the price scale, and with it the step, several times over, and every step counts all levels again: while it moves the steps stay, and are chosen anew `REST` ms after
      the last change (PAGE_PERFORMANCE.md rule 3), unless they have grown or shrunk past reading */
  private steps(v: LiqView, step: number): Heat {
    const had = this.heat?.of === v.levels ? this.heat.heat : null; clearTimeout(this.rest);
    if (had && had.step !== step && !this.still && had.step < step * 4 && had.step > step / 4) { this.rest = window.setTimeout(() => { this.still = true; this.update() }, REST); return had }
    this.still = false; if (had?.step === step) return had; const heat = new Heat(v.levels, step); this.heat = { of:v.levels, heat }; return heat;
  }
  private map(c: CanvasRenderingContext2D, v: LiqView, W: number, H: number, ts: any, half: number) {
    const want = this.step(v, ROW_PX.heatmap), r = ts.getVisibleLogicalRange(); if (!want || !r) return; const heat = this.steps(v, want), step = heat.step, seen = this.span(v, step, H); if (!seen) return;
    const n = v.levels.n, a = Math.max(0, Math.floor(r.from)), b = Math.min(n - 1, Math.ceil(r.to)), full = heat.full;
    for (const side of [0, 1] as const) for (let k = seen[0]; k <= seen[1]; k++) { const row = heat.at(side, k), t = row && this.y((k + 1) * step), u = row && this.y(k * step); if (!row || t === null || u === null) continue; const y = Math.round(t), h = Math.max(1, Math.round(u) - y);
      for (let i = a; i <= b; i++) { const q = Math.min(1, row[i] / full); if (q < FAINT) continue; let j = i; while (j < b && Math.abs(Math.min(1, row[j + 1] / full) - q) < .03) j++; const x0 = ts.logicalToCoordinate(i) - half, x1 = j === n - 1 ? W : ts.logicalToCoordinate(j) + half; c.fillStyle = rgba(SIDES[side].c, .05 + .8 * q ** 1.5); c.fillRect(x0, y, x1 - x0, h); i = j } }
  }
  /** the heatmap's card is read where the pointer stands: its steps are far too many to be listed at every drawing */
  tipAt(x: number, y: number): LvTip | null {
    const v = this.liq; if (v?.view !== 'heatmap' || !this.heat) return super.tipAt(x, y); const { heat } = this.heat, d = v.price * .01, a = this.y(v.price), b = this.y(v.price + d), l = this.chart.timeScale().coordinateToLogical(x); if (a === null || b === null || a === b || l === null) return null;
    const k = Math.floor((v.price + (a - y) * d / (a - b)) / heat.step), i = Math.max(0, Math.min(v.levels.n - 1, Math.round(l)));
    for (const side of [0, 1] as const) { const q = (heat.at(side, k)?.[i] ?? 0) / heat.full; if (q >= FAINT) return this.card(side, k * heat.step, (k + 1) * heat.step, q, v, [{ k:'Stood there at', v:v.day(v.start(i)) }]) } return null;
  }
  /** on a phone the legend lies over the picture's upper part: a name under it is not written. Read now and then, never at every drawing */
  private clear() { const t = performance.now(); if (t - this.legend.at > 500) { const top = this.chart.chartElement().getBoundingClientRect().top; this.legend = { at:t, bottom:Math.max(0, ...[...document.querySelectorAll('.ind-row')].filter(r => r.getBoundingClientRect().height).slice(0, 12).map(r => r.getBoundingClientRect().bottom - top)) } } return this.legend.bottom }
  protected over(c: CanvasRenderingContext2D, W: number, H: number) {
    const v = this.liq; if (!v) return; const narrow = W < NARROW, top = narrow ? this.clear() + NAME_H : 34, low = H - 12;
    const names = (v.view === 'zones' ? v.zones : [0, 1].flatMap(s => v.zones.filter(z => z.side === s).slice(0, 1))).flatMap(z => { const mid = (z.lo + z.hi) / 2, y = this.y(mid); if (y === null || narrow && y < top) return []; const word = `${sizeWord(z.w / v.most)}${narrow ? ' ' : ' · '}${away(mid, v.price)}`;
      return [{ y:Math.max(top, Math.min(low, y)), w:z.w, c:SIDES[z.side].ink, t:`${y < top ? '↑ ' : y > low ? '↓ ' : ''}${narrow ? '' : `${SIDES[z.side].name} · `}${word}` }] }).sort((p, q) => q.w - p.w);
    const taken: number[] = [], font = labelFont(11); c.save(); c.font = font; c.textBaseline = 'alphabetic';
    for (const t of names) { if (taken.some(y => Math.abs(y - t.y) < NAME_H + 2)) continue; taken.push(t.y); const m = measureLabel(c, font, t.t), w = Math.ceil(m.w + 10), x = Math.round(W - w - 4), y = Math.round(t.y - NAME_H / 2);
      c.fillStyle = t.c; c.beginPath(); c.roundRect(x, y, w, NAME_H, 3); c.fill(); c.fillStyle = '#ffffff'; c.fillText(t.t, x + 5, y + NAME_H / 2 + (m.asc - m.desc) / 2) }
    c.restore();
  }
}
