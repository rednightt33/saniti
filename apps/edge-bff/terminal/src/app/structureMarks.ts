/* A price structure on the price (EXEC UD1160, its mock-up verification/price_structure_v3_mockup): the swings by small names and a thin line from one to the next, the levels that were broken with how each ended and its retest (the Breakout's own signs, signMarks.ts), a small
   arrow at each breakout, and the next resistance and support with a chip at the right edge. What it draws comes whole from the indicator's drawing (calc/indicators.ts StructureDrawing). A word never lies on a candle, on another word or on the chart's own legend: it takes the nearest free
   place, a fine line back to its ring where that is further off. */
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
/** the free place nearest to where a word belongs, [its middle, its baseline]: on its own side of the level first, then beside the ring, then on the other side; where all is taken, its own place */
export function wordAt(x: number, y: number, w: number, under: boolean, taken: readonly Box[], candles: readonly Box[] = []): [number, number] {
  const home = under ? y + 18 : y - 10, s = under ? 1 : -1; let best: [number, number] = [x, home], least = Infinity;
  for (let n = 0; n <= 56; n += 4) for (const [ty, far] of [[home + s * n, 0], [(under ? y - 10 : y + 18) - s * n, 14]]) for (const dx of [0, w / 2 + 8, -w / 2 - 8]) {
    const cost = n + Math.abs(dx) * .5 + far; if (cost < least && ty > 12 && !taken.some(b => meets([x + dx - w / 2, ty - 9, x + dx + w / 2, ty + 2], b)) && !candles.some(b => meets([x + dx - w / 2, ty - 10, x + dx + w / 2, ty + 3], b, 1))) { best = [x + dx, ty]; least = cost } }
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
  /** `boxes`: what the page lays over the chart (its legend, its notes), in the page's own coordinates */
  constructor(private boxes: () => Box[]) {}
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
  /** the candles in view */
  private candles(width: number, px: number): Box[] { const out: Box[] = []; if (px < 1.5) return out; const first = Math.max(0, Math.floor(this.chart!.timeScale().coordinateToLogical(0) ?? 0)), half = px * .4, S = this.series!;
    for (let k = first; ; k++) { const a = this.chart!.timeScale().logicalToCoordinate(k as LWC.Logical) as number | null, bar = a === null || a > width ? null : S.dataByIndex(k) as any; if (!bar) return out; const t = S.priceToCoordinate(bar.high ?? bar.value), b = S.priceToCoordinate(bar.low ?? bar.value); if (t !== null && b !== null) out.push([a! - half, t, a! + half, b]) } }
  private paint(target: Draw) {
    const d = this.d; if (!d || !this.chart || !this.series) return;
    target.useMediaCoordinateSpace(({ context:c, mediaSize:{ width } }) => {
      c.save(); c.globalAlpha = this.look.op; c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.lineJoin = 'round';
      const px = this.chart!.timeScale().options().barSpacing, small = width < NARROW, legend = this.read(c.canvas), taken: Box[] = [...legend], seen = (a: number) => a >= 0 && a <= width;
      const say = (text: string, cx: number, by: number, ink: string, font: string) => { c.font = font; const w = c.measureText(text).width, l = Math.max(2, Math.min(cx - w / 2, width - w - 4)); c.strokeStyle = HALO; c.lineWidth = 3.5; c.setLineDash([]); c.strokeText(text, l, by); c.fillStyle = ink; c.fillText(text, l, by); taken.push([l - 1, by - 9, l + w + 1, by + 2]) };
      const ink = (l: StructureLevel) => l.end < 0 ? GREY : l.up ? UP : DOWN, flat = (p: number) => { const y = this.y(p); return y === null ? null : Math.round(y) + .5 };
      /* the broken levels: in their side's colour with a tick where the break held, grey with a cross where the price came back inside */
      for (const l of d.levels) { if (l.next) continue; const a = this.x(l.from), b = this.x(l.to), y = flat(l.price); if (a === null || b === null || y === null || b < 0 || a > width) continue;
        c.strokeStyle = ink(l); c.lineWidth = 1.25; c.beginPath(); c.moveTo(a, y); c.lineTo(b, y); c.stroke(); taken.push([a, y - 2, b + 12, y + 3]); if (!l.end || px < 2.5) continue;
        const ring = l.retest ? this.x(l.retest.at) : null, q = ring !== null && Math.abs(ring - b - 7) < 11 ? ring + 11 : b + 7; c.lineWidth = 1.6; c.lineCap = 'round'; c.beginPath();
        if (l.end < 0) { c.moveTo(q - 2.5, y - 2.5); c.lineTo(q + 2.5, y + 2.5); c.moveTo(q + 2.5, y - 2.5); c.lineTo(q - 2.5, y + 2.5) } else { c.moveTo(q - 3, y); c.lineTo(q - .5, y + 2.5); c.lineTo(q + 3.5, y - 3) } c.stroke(); c.lineCap = 'butt' }
      /* the breakouts: an arrow off the candle, hollow and grey where it failed */
      for (const q of d.breaks) { const a = this.x(q.i), bar = this.series!.dataByIndex(q.i + this.look.off) as any; if (a === null || !bar || !seen(a)) continue; const e = this.series!.priceToCoordinate((q.up ? bar.low : bar.high) ?? bar.value); if (e === null) continue;
        const s = q.up ? 1 : -1, tip = e + s * 5; c.fillStyle = q.failed ? '#fff' : q.up ? UP : DOWN; c.strokeStyle = q.failed ? GREY : q.up ? UP : DOWN; c.lineWidth = 1.3; c.beginPath(); c.moveTo(a, tip); c.lineTo(a - 4.5, tip + s * 7.5); c.lineTo(a + 4.5, tip + s * 7.5); c.closePath(); c.fill(); c.stroke(); taken.push([a - 5, Math.min(tip, tip + s * 8), a + 5, Math.max(tip, tip + s * 8)]) }
      /* the swings: a dot and its name, which are not written where the legend lies over the dot */
      if (d.words !== 'Off') for (const s of d.swings) { const a = this.x(s.i), b = this.y(s.price); if (a === null || b === null || !seen(a)) continue; const k = s.high ? -1 : 1, mid = b + k * 5, dot: Box = [a - 4, mid - 4, a + 4, mid + 4]; if (legend.some(q => meets(dot, q, 0))) continue;
        const tone = s.up === null ? GREY : s.up ? UP : DOWN, text = swingName(s, d.words), font = `600 ${small ? 9.5 : 10.5}px ${FONT}`; c.save(); if (s.open) c.globalAlpha *= .55; c.fillStyle = s.open ? '#fff' : tone; c.strokeStyle = tone; c.lineWidth = 1.3; c.beginPath(); c.arc(a, mid, 2.2, 0, 2 * Math.PI); c.fill(); c.stroke(); taken.push(dot);
        c.font = font; const w = c.measureText(text).width, free = (cx: number, by: number) => !taken.some(q => q !== dot && meets([cx - w / 2, by - 9, cx + w / 2, by + 2], q)); let cx = a, by = s.high ? b - 12 : b + 20;
        if (!free(cx, by)) { const beside = a + w / 2 + 8; if (free(beside, mid + 4)) { cx = beside; by = mid + 4 } else for (let n = 0; n < 8 && !free(a, by); n++) by += k * 4 } say(text, cx, by, tone, font); c.restore() }
      const bars = this.candles(width, px);
      /* the retests: a ring at the level and its word */
      for (const l of d.levels) { if (l.next || !l.retest) continue; const k = this.x(l.retest.at), b = this.x(l.to), y = flat(l.price); if (k === null || b === null || y === null || !seen(k)) continue; const tone = ink(l);
        if (k > b + 12) { c.strokeStyle = tone; c.lineWidth = 1; c.setLineDash([1.5, 2.5]); c.beginPath(); c.moveTo(b + 12, y); c.lineTo(k, y); c.stroke(); c.setLineDash([]) }
        c.fillStyle = '#fff'; c.strokeStyle = tone; c.lineWidth = 1.8; c.beginPath(); c.arc(k, y, 3.6, 0, 2 * Math.PI); c.fill(); c.stroke(); const font = `600 10px ${FONT}`, text = `${small ? 'R' : 'Retest'} ${l.retest.ok ? '✓' : '✕'}`; c.font = font; const w = c.measureText(text).width, [tx, ty] = wordAt(k, y, w, l.up, taken, bars);
        if (Math.abs(ty - y) > 22) { c.strokeStyle = tint(tone, .5); c.lineWidth = 1; c.beginPath(); c.moveTo(k, y + (ty > y ? 5 : -5)); c.lineTo(tx, ty > y ? ty - 10 : ty + 4); c.stroke() } say(text, tx, ty, tone, font) }
      /* the next ones: a fine dotted line to the right edge, its name and price on a chip there, beside the newest candle where there is room */
      for (const l of d.levels) { if (!l.next) continue; const a = this.x(l.from), z = this.x(l.to), y = flat(l.price); if (a === null || z === null || y === null || a > width) continue; const tone = l.up ? DOWN : UP, text = `${small ? l.next[0] : l.next} ${priceText(l.price)}`, R = width - 4; c.font = `600 10.5px ${FONT}`; const w = c.measureText(text).width + 12, X = R - w, room = R - z > w + 6, T = room ? y - 8.5 : chipAt(y, X, R, l.up, [...taken, ...bars]);
        c.strokeStyle = tint(tone, .85); c.lineWidth = 1; c.setLineDash([2, 3]); c.beginPath(); c.moveTo(a, y); c.lineTo(room ? X : R, y); c.stroke(); c.setLineDash([]); c.fillStyle = '#fff'; c.beginPath(); c.roundRect(X, T, w, 17, 4); c.fill(); c.fillStyle = tint(tone, .1); c.fill(); c.strokeStyle = tint(tone, .45); c.stroke(); c.fillStyle = l.up ? '#c42b3a' : '#087f5b'; c.fillText(text, X + 6, T + 12.2); taken.push([X, T, R, T + 17]) }
      c.restore();
    });
  }
}
