/* A price structure on the price (EXEC UD1160, its mock-up verification/price_structure_v3_mockup): the swings by small names and a thin line from one to the next, the levels that were broken, each with one word for how it ended, Held or Failed, and a ring where the price
   came back to it (the user 2027-01-01: "opsi A dengan keterangan held dan failed", "either held or failed"), a small arrow at each breakout, and the next resistance and support with a chip at the right edge. What it draws comes whole from the indicator's drawing (calc/indicators.ts
   StructureDrawing). A word never lies on a candle, on another word or on the chart's own legend: it takes the nearest free place, a fine line back to its level where that is further off, and is left out where there is none. */
import type * as LWC from 'lightweight-charts';
import type { StructureDrawing, StructureLevel } from '../calc/indicators';
import { priceText } from '../data/priceText';

/** left, top, right, bottom */
type Box = [number, number, number, number];
type Draw = Parameters<LWC.IPrimitivePaneRenderer['draw']>[0];
const UP = '#089981', DOWN = '#f23645', GREY = '#6f7773', HALO = 'rgba(255,255,255,.88)', FONT = 'Inter, sans-serif', NARROW = 480;
const tint = (c: string, a: number) => `rgba(${parseInt(c.slice(1, 3), 16)},${parseInt(c.slice(3, 5), 16)},${parseInt(c.slice(5, 7), 16)},${a})`;
const meets = (a: Box, b: Box, gap = 2) => a[0] < b[2] + gap && a[2] > b[0] - gap && a[1] < b[3] && a[3] > b[1];
/** the name of a swing: HH, HL, LH or LL against the one before it; the first of a side is H or L */
export const swingName = (s: StructureDrawing['swings'][number], words: StructureDrawing['words']): string => `${words === 'Swing High' ? s.high ? 'Swing High' : 'Swing Low' : `${s.up === null ? '' : s.up ? 'H' : 'L'}${s.high ? 'H' : 'L'}`}${s.open ? '?' : ''}`;
/** how a broken level ended, in the one word it is given, and the candle it stands at: that of its retest (a ring), else the one on which it was known (a dot). No word while the breakout still runs */
export const endOf = (l: StructureLevel): { at: number; ring: boolean; word: 'Held' | 'Failed' | null } => ({ at:l.retest?.at ?? l.to, ring:!!l.retest, word:l.end > 0 ? 'Held' : l.end < 0 ? 'Failed' : null });
/** the height of a label, and how far off its level it stands without a line back to it */
const LABEL = 15, NEAR = 7;
/** the free place nearest to where a label belongs, [its middle, its top]: at the mark on its own side of the level, beside it or on the other side; then along its own line, back to where that begins (`from`); then further off, with a fine line back to the mark. Inside the pane; null
    where all is taken */
export function labelAt(x: number, y: number, w: number, under: boolean, taken: readonly Box[], candles: readonly Box[] = [], width = Infinity, from = x): [number, number] | null {
  let best: [number, number] | null = null, least = Infinity; const at = (dx: number, n: number) => { for (const below of [under, !under]) {
    const mid = Math.max(w / 2 + 3, Math.min(x + dx, width - w / 2 - 3)), top = below ? y + 7 + n : y - 6 - LABEL - n, box: Box = [mid - w / 2, top, mid + w / 2, top + LABEL], cost = n + Math.abs(mid - x) * .5 + (below === under ? 0 : 14) + (n > NEAR ? 16 : 0);
    if (cost < least && top > 3 && !taken.some(b => meets(box, b)) && !candles.some(b => meets(box, b, 1))) { best = [mid, top]; least = cost } } };
  for (let n = 0; n <= 56; n += 4) for (const dx of [0, w / 2 + 8, -w / 2 - 8]) at(dx, n); for (let dx = -w / 2 - 16; x + dx - w / 2 >= from; dx -= 8) at(dx, 0);
  return best;
}
/** the top of a chip of 17 px at a level: clear of what stands at the right edge, over a resistance and under a support, else further off, and on the other side only where its own is full */
export function chipAt(y: number, left: number, right: number, over: boolean, taken: readonly Box[]): number {
  const hit = (t: number) => taken.some(b => meets([left, t, right, t + 17], b)); for (let n = 0; n <= 60; n += 3) { const own = over ? y - 20 - n : y + 3 + n, other = over ? y + 3 + n - 27 : y - 20 - n + 27; if (!hit(own)) return own; if (n >= 27 && !hit(other)) return other } return over ? y - 20 : y + 3;
}
export class StructurePrim implements LWC.ISeriesPrimitive<LWC.Time> {
  private d: StructureDrawing | null = null; private look = { off:0, op:1, conv:(v: number) => v }; private chart: LWC.IChartApiBase<LWC.Time> | null = null; private series: LWC.ISeriesApi<any> | null = null; private req: (() => void) | null = null;
  private legend: Box[] = []; private readAt = -Infinity; private again: ReturnType<typeof setTimeout> | null = null;
  private readonly all: LWC.IPrimitivePaneView[] = [{ zOrder:() => 'bottom', renderer:() => ({ draw:t => this.line(t) }) }, { zOrder:() => 'top', renderer:() => ({ draw:t => this.paint(t) }) }];
  /** `boxes`: what the page lays over the chart (its legend, its notes), in the page's own coordinates; `name`: the word on the price's tag, and the candle whose price it stands at (null: the last one in view) */
  constructor(private boxes: () => Box[], private name: () => { text: string; at: number | null }) {}
  attached(p: LWC.SeriesAttachedParameter<LWC.Time>) { this.chart = p.chart; this.series = p.series as any; this.req = p.requestUpdate }
  detached() { this.chart = this.series = this.req = null; if (this.again !== null) clearTimeout(this.again); this.again = null }
  set(d: StructureDrawing | null, look: { off: number; op: number; conv(v: number): number }) { this.d = d; this.look = look; this.readAt = -Infinity; this.req?.(); this.soon() }
  /** the legend gets its newest row and its button after the chart is drawn, and changes its words under the pointer: read once more when it has come to rest, and drawn by that */
  private soon() { this.again ??= setTimeout(() => { this.again = null; this.readAt = -Infinity; this.req?.() }, 450) }
  paneViews() { return this.all }
  /** room for the names over the highest swing and under the lowest in view, and the next levels inside the pane */
  autoscaleInfo(from: LWC.Logical, to: LWC.Logical): LWC.AutoscaleInfo | null {
    if (!this.d) return null; const { off, conv } = this.look; let lo = Infinity, hi = -Infinity; const take = (p: number) => { const v = conv(p); lo = Math.min(lo, v); hi = Math.max(hi, v) };
    for (const s of this.d.swings) if (s.i + off >= from && s.i + off <= to) take(s.price); for (const l of this.d.levels) if (l.next && l.to + off >= from && l.from + off <= to) take(l.price);
    return hi < lo ? null : { priceRange:{ minValue:lo, maxValue:hi }, margins:{ above:52, below:30 } };
  }
  private x(i: number): number | null { return this.chart!.timeScale().logicalToCoordinate(i + this.look.off as LWC.Logical) }
  private y(p: number): number | null { return this.series!.priceToCoordinate(this.look.conv(p)) }
  private line(t: Draw) {
    if (!this.d?.line || !this.chart || !this.series) return;
    t.useMediaCoordinateSpace(({ context:c, mediaSize:{ width } }) => { c.save(); c.lineWidth = 1; c.strokeStyle = tint(GREY, .42 * this.look.op); c.lineJoin = 'round'; let was: [number, number] | null = null;
      for (const s of this.d!.swings) { const a = this.x(s.i), b = this.y(s.price); if (a === null || b === null) { was = null; continue } if (was && a >= 0 && was[0] <= width) { c.setLineDash(s.open ? [3, 3] : []); c.beginPath(); c.moveTo(...was); c.lineTo(a, b); c.stroke() } was = [a, b] }
      c.restore() });
  }
  /** the legend's boxes in the pane's coordinates, read at most a few times a second */
  private read(canvas: HTMLCanvasElement): Box[] { const now = performance.now(); if (now - this.readAt > 400) { this.readAt = now; const r = canvas.getBoundingClientRect(); this.legend = this.boxes().filter(b => b[1] < r.bottom && b[3] > r.top).map(b => [b[0] - r.left, b[1] - r.top, b[2] - r.left, b[3] - r.top]) } else this.soon(); return this.legend }
  /** the candles in view, where they are not too many to keep clear of */
  private candles(width: number, px: number): Box[] { const out: Box[] = []; if (width > px * 1000) return out; const first = Math.max(0, Math.floor(this.chart!.timeScale().coordinateToLogical(0) ?? 0)), half = px * .4, S = this.series!;
    for (let k = first; ; k++) { const a = this.chart!.timeScale().logicalToCoordinate(k as LWC.Logical) as number | null, bar = a === null || a > width ? null : S.dataByIndex(k) as any; if (!bar) return out; const t = S.priceToCoordinate(bar.high ?? bar.value), b = S.priceToCoordinate(bar.low ?? bar.value); if (t !== null && b !== null) out.push([a! - half, t, a! + half, b]) } }
  /** the price's own name tag at the left edge of the pane, beside its value on the axis */
  private tag(c: CanvasRenderingContext2D, width: number): Box[] { const S = this.series!, { text, at } = this.name(), bar = text ? S.dataByIndex(at ?? Math.floor(this.chart!.timeScale().coordinateToLogical(width) ?? 0), -1) as any : null, v = bar?.close ?? bar?.value, y = v === undefined ? null : S.priceToCoordinate(v); if (y === null) return [];
    const fs = this.chart!.options().layout.fontSize; c.font = `${fs}px ${FONT}`; return [[0, y - fs, c.measureText(text).width + fs + 2, y + fs]] }
  private paint(target: Draw) {
    const d = this.d; if (!d || !this.chart || !this.series) return;
    target.useMediaCoordinateSpace(({ context:c, mediaSize:{ width } }) => {
      c.save(); c.globalAlpha = this.look.op; c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.lineJoin = 'round';
      const px = this.chart!.timeScale().options().barSpacing, small = width < NARROW, legend = this.read(c.canvas), taken: Box[] = [...legend, ...this.tag(c, width)], seen = (a: number) => a >= 0 && a <= width;
      const say = (text: string, cx: number, by: number, ink: string, font: string) => { c.font = font; const w = c.measureText(text).width, l = Math.max(2, Math.min(cx - w / 2, width - w - 4)); c.strokeStyle = HALO; c.lineWidth = 3.5; c.setLineDash([]); c.strokeText(text, l, by); c.fillStyle = ink; c.fillText(text, l, by); taken.push([l - 1, by - 9, l + w + 1, by + 2]) };
      /* one look for every chip: white under a tint of its tone, its words in that tone's darker ink */
      const chip = (text: string, X: number, T: number, w: number, h: number, tone: string) => { c.setLineDash([]); c.lineWidth = 1; c.beginPath(); c.roundRect(X, T, w, h, 4); c.fillStyle = '#fff'; c.fill(); c.fillStyle = tint(tone, .1); c.fill(); c.strokeStyle = tint(tone, .45); c.stroke(); c.fillStyle = tone === GREY ? '#4d5551' : tone === UP ? '#087f5b' : '#c42b3a'; c.fillText(text, X + (w - c.measureText(text).width) / 2, T + h * .72); taken.push([X, T, X + w, T + h]) };
      const ink = (l: StructureLevel) => l.end < 0 ? GREY : l.up ? UP : DOWN, flat = (p: number) => { const y = this.y(p); return y === null ? null : Math.round(y) + .5 };
      /* the broken levels: in their side's colour where the break held, grey where the price came back inside */
      for (const l of d.levels) { if (l.next) continue; const a = this.x(l.from), b = this.x(l.to), y = flat(l.price); if (a === null || b === null || y === null || b < 0 || a > width) continue;
        c.strokeStyle = ink(l); c.lineWidth = 1.25; c.beginPath(); c.moveTo(a, y); c.lineTo(b, y); c.stroke(); taken.push([a, y - 2, b + 4, y + 3]) }
      /* the breakouts: an arrow off the candle, hollow and grey where it failed */
      for (const q of d.breaks) { const a = this.x(q.i), bar = this.series!.dataByIndex(q.i + this.look.off) as any; if (a === null || !bar || !seen(a)) continue; const e = this.series!.priceToCoordinate((q.up ? bar.low : bar.high) ?? bar.value); if (e === null) continue;
        const s = q.up ? 1 : -1, tip = e + s * 5; c.fillStyle = q.failed ? '#fff' : q.up ? UP : DOWN; c.strokeStyle = q.failed ? GREY : q.up ? UP : DOWN; c.lineWidth = 1.3; c.beginPath(); c.moveTo(a, tip); c.lineTo(a - 4.5, tip + s * 7.5); c.lineTo(a + 4.5, tip + s * 7.5); c.closePath(); c.fill(); c.stroke(); taken.push([a - 5, Math.min(tip, tip + s * 8), a + 5, Math.max(tip, tip + s * 8)]) }
      /* the swings: a dot and its name, which are not written where the legend lies over the dot */
      if (d.words !== 'Off') for (const s of d.swings) { const a = this.x(s.i), b = this.y(s.price); if (a === null || b === null || !seen(a)) continue; const k = s.high ? -1 : 1, mid = b + k * 5, dot: Box = [a - 4, mid - 4, a + 4, mid + 4]; if (legend.some(q => meets(dot, q, 0))) continue;
        const tone = s.up === null ? GREY : s.up ? UP : DOWN, text = swingName(s, d.words), font = `600 ${small ? 9.5 : 10.5}px ${FONT}`; c.save(); if (s.open) c.globalAlpha *= .55; c.fillStyle = s.open ? '#fff' : tone; c.strokeStyle = tone; c.lineWidth = 1.3; c.beginPath(); c.arc(a, mid, 2.2, 0, 2 * Math.PI); c.fill(); c.stroke(); taken.push(dot);
        c.font = font; const w = c.measureText(text).width, free = (cx: number, by: number) => !taken.some(q => q !== dot && meets([cx - w / 2, by - 9, cx + w / 2, by + 2], q)); let cx = a, by = s.high ? b - 12 : b + 20;
        if (!free(cx, by)) { const beside = a + w / 2 + 8; if (free(beside, mid + 4)) { cx = beside; by = mid + 4 } else for (let n = 0; n < 8 && !free(a, by); n++) by += k * 4 } say(text, cx, by, tone, font); c.restore() }
      const bars = this.candles(width, px);
      /* how each ended: a ring at its retest or a dot where it was known, and its word. All the marks first, so that no word covers one; zoomed far out the rings alone */
      const close = px >= (small ? .5 : 2.5), ends = d.levels.flatMap(l => { if (l.next) return []; const e = endOf(l), k = this.x(e.at), b = this.x(l.to), y = flat(l.price); if (k === null || b === null || y === null || !seen(k) || !e.ring && !(e.word && close)) return [];
        const mark: Box = [k - 5, y - 5, k + 5, y + 5]; return legend.some(q => meets(mark, q, 0)) ? [] : [{ l, k, b, y, ring:e.ring, word:close ? e.word : null, mark }] });
      for (const { l, k, b, y, ring, mark } of ends) { const tone = ink(l); if (k > b + 4) { c.strokeStyle = tone; c.lineWidth = 1; c.setLineDash([1.5, 2.5]); c.beginPath(); c.moveTo(b, y); c.lineTo(k, y); c.stroke(); c.setLineDash([]) }
        c.fillStyle = ring ? '#fff' : tone; c.strokeStyle = tone; c.lineWidth = 1.8; c.beginPath(); c.arc(k, y, ring ? 3.6 : 2.6, 0, 2 * Math.PI); c.fill(); if (ring) c.stroke(); taken.push(mark) }
      const words = ends.flatMap(({ l, k, y, word }) => { if (!word) return []; c.font = `600 10px ${FONT}`; const w = c.measureText(word).width + 10, at = labelAt(k, y, w, l.up, taken, bars, width, Math.max(0, this.x(l.from) ?? 0)); if (!at) return []; taken.push([at[0] - w / 2, at[1], at[0] + w / 2, at[1] + LABEL]); return [{ word, w, mid:at[0], top:at[1], k, y, tone:ink(l) }] });
      for (const { mid, top, k, y, tone } of words) { const under = top > y, off = under ? top - y - 7 : y - 6 - LABEL - top; if (off <= NEAR) continue; c.strokeStyle = tint(tone, .5); c.lineWidth = 1; c.beginPath(); c.moveTo(k, y + (under ? 5 : -5)); c.lineTo(mid, under ? top : top + LABEL); c.stroke() }
      for (const { word, w, mid, top, tone } of words) chip(word, mid - w / 2, top, w, LABEL, tone);
      /* the next ones: a fine dotted line to the right edge, its name and price on a chip there, beside the newest candle where there is room */
      for (const l of d.levels) { if (!l.next) continue; const a = this.x(l.from), z = this.x(l.to), y = flat(l.price); if (a === null || z === null || y === null || a > width) continue; const tone = l.up ? DOWN : UP, text = `${small ? l.next[0] : l.next} ${priceText(l.price)}`, R = width - 4; c.font = `600 10.5px ${FONT}`; const w = c.measureText(text).width + 12, X = R - w, room = R - z > w + 6, T = room ? y - 8.5 : chipAt(y, X, R, l.up, [...taken, ...bars]);
        c.strokeStyle = tint(tone, .85); c.lineWidth = 1; c.setLineDash([2, 3]); c.beginPath(); c.moveTo(a, y); c.lineTo(room ? X : R, y); c.stroke(); chip(text, X, T, w, 17, tone) }
      c.restore();
    });
  }
}
