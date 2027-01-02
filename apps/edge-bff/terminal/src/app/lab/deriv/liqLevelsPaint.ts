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
const ROW_PX = { profile:7, heatmap:5 }, NARROW = 420, NAME_H = 16, FAINT = .13, REST = 120, TILE = 32, MAKE = 2, HOLD = 2.5;
const rgba = (hex: string, a: number) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})` };
export const sizeWord = (part: number) => part >= .6 ? 'large' : part >= .3 ? 'medium' : 'small';
export const away = (p: number, price: number) => { const d = 100 * (p / price - 1); return `${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(1)}%` };

/** the colours of `rows` steps from `k` up, the highest first, on the candles from the heat's first on: red, green, blue and strength. What hardly changes from one candle to the next keeps one strength. Null: nothing to see */
export function heatPoints(heat: Heat, k: number, rows: number): Uint8ClampedArray<ArrayBuffer> | null {
  const n = heat.n, w = n - heat.first, px = new Uint8ClampedArray(4 * w * rows), whole = new Uint32Array(px.buffer), one = new Uint8ClampedArray(4), word = new Uint32Array(one.buffer), row = new Float32Array(n), full = heat.full; let any = false;
  for (const side of [0, 1] as const) { const hex = parseInt(SIDES[side].c.slice(1), 16), ink = [hex >> 16, hex >> 8 & 255, hex & 255];
    for (let d = 0; d < rows; d++) { const on = heat.read(side, k + d, row), at = (rows - 1 - d) * w - heat.first; if (on) for (let i = on[0]; i < on[1]; i++) { if (row[i] < FAINT * full) continue; const q = Math.min(1, row[i] / full); let j = i; while (j < on[1] - 1 && Math.abs(Math.min(1, row[j + 1] / full) - q) < .03) j++; any = true;
      const a = .05 + .8 * q * Math.sqrt(q); one.set(ink); one[3] = 255 * a; if (!side) whole.fill(word[0], at + i, at + j + 1); else for (let x = at + i; x <= at + j; x++) if (!whole[x]) whole[x] = word[0]; else /* longs stand there too: the price is in this very step */ { const o = 4 * x, under = px[o + 3] / 255 * (1 - a), all = a + under; for (let e = 0; e < 3; e++) px[o + e] = (ink[e] * a + px[o + e] * under) / all; px[o + 3] = 255 * all }
      i = j } } }
  return any ? px : null;
}

/** the heatmap in one grain: what stood at each step, and its tiles that were asked for (null: nothing to see) */
interface Picture { of: Levels; heat: Heat; tiles: Map<number, HTMLCanvasElement | null> }

export class LiqLevelsPaint extends LoadersPaint {
  private pic: Picture | null = null;
  private next: Picture | null = null;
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
  /** `TILE` steps of price of the heatmap as a picture, a point for each candle and step: made once, and stretched under the chart at every drawing, which as thousands of pieces held a slow computer up. So few steps that the
      prices between two edges lie evenly on a logarithmic scale too */
  private tile({ heat }: Picture, m: number): HTMLCanvasElement | null {
    const w = heat.n - heat.first, px = w > 0 ? heatPoints(heat, m * TILE, TILE) : null; if (!px) return null; const made = document.createElement('canvas'); made.width = w; made.height = TILE; made.getContext('2d')!.putImageData(new ImageData(px, w, TILE), 0, 0); return made;
  }
  /** makes the tiles that are missing of those in sight, `most` of them at one drawing and the others at the next ones; whether all are there */
  private made(p: Picture, v: LiqView, H: number, most: number): boolean { const seen = this.span(v, p.heat.step * TILE, H); if (!seen) return true; for (let m = seen[0]; m <= seen[1]; m++) if (!p.tiles.has(m)) { if (most-- <= 0) { requestAnimationFrame(() => this.update()); return false } p.tiles.set(m, this.tile(p, m)) } return true }
  /** the picture to draw. A zoom moves the price scale, and with it the step, several times over: while it moves the grain stays, and it is chosen anew `REST` ms after the last change (PAGE_PERFORMANCE.md rule 3), unless it has
      grown or shrunk past reading. Another grain, or other levels, are made beside what is shown, a few tiles at a drawing, and shown once they are whole */
  private picture(v: LiqView, step: number, H: number): Picture {
    const fresh = (): Picture => ({ of:v.levels, heat:new Heat(v.levels, step), tiles:new Map() }); let p = this.pic; clearTimeout(this.rest); if (!p) { p = this.pic = fresh(); this.made(p, v, H, Infinity); return p }
    const same = p.of === v.levels; if (same && p.heat.step === step) { this.still = false; this.next = null; this.made(p, v, H, MAKE); return p }
    if (same && !this.still && p.heat.step <= step * HOLD && p.heat.step >= step / HOLD) { this.rest = window.setTimeout(() => { this.still = true; this.update() }, REST); this.made(p, v, H, MAKE); return p }
    if (this.next?.of !== v.levels || this.next.heat.step !== step) this.next = fresh(); if (this.made(this.next, v, H, MAKE)) { p = this.pic = this.next; this.next = null; this.still = false } return p;
  }
  private map(c: CanvasRenderingContext2D, v: LiqView, W: number, H: number, ts: any, half: number) {
    const want = this.step(v, ROW_PX.heatmap), r = ts.getVisibleLogicalRange(); if (!want || !r) return; const { heat, tiles } = this.picture(v, want, H), high = heat.step * TILE, seen = this.span(v, high, H); if (!seen) return;
    const n = heat.n, a = Math.max(heat.first, Math.floor(r.from)), b = Math.min(n - 1, Math.ceil(r.to)); if (a > b) return; const end = b === n - 1, x = ts.logicalToCoordinate(a) - half, right = ts.logicalToCoordinate(b) + half, to = end ? Math.round(right) : right; c.imageSmoothingEnabled = false;
    for (let m = seen[0]; m <= seen[1]; m++) { const t = tiles.get(m), top = t && this.y((m + 1) * high), low = t && this.y(m * high); if (!t || typeof top !== 'number' || typeof low !== 'number') continue; const y = Math.round(top), h = Math.round(low) - y; if (h <= 0 || y >= H || y + h <= 0) continue;
      c.drawImage(t, a - heat.first, 0, b - a + 1, TILE, x, y, to - x, h); if (end && W > to) c.drawImage(t, t.width - 1, 0, 1, TILE, to, y, W - to, h) /* what stands after the newest candle, on to the edge */ }
  }
  /** the heatmap's card is read where the pointer stands: its steps are far too many to be listed at every drawing */
  tipAt(x: number, y: number): LvTip | null {
    const v = this.liq; if (v?.view !== 'heatmap' || !this.pic) return super.tipAt(x, y); const { heat } = this.pic, d = v.price * .01, a = this.y(v.price), b = this.y(v.price + d), l = this.chart.timeScale().coordinateToLogical(x); if (a === null || b === null || a === b || l === null) return null;
    const k = Math.floor((v.price + (a - y) * d / (a - b)) / heat.step), i = Math.max(0, Math.min(heat.n - 1, Math.round(l)));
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
