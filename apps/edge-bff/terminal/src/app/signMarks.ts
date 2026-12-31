/* A count on the price (EXEC-EXHAUSTION, UD1096; the user 2026-12-31, of ten ways to mark it: "2 dan 4 / option diatur di setting box"): a badge that holds the number, its pointer at the candle, or a
   column of small boxes, one for each that is counted, the ones that came filled. Over the candle for a count below zero, under it for one above. They keep clear of the candles beside theirs, a
   price scale leaves room for them, and where two on one side stand closer than a badge is wide they shrink, the number first left out, so none hides another. */
import type * as LWC from 'lightweight-charts';

export type MarkStyle = 'Badge' | 'Boxes';
export interface SignMark { i: number; /** how many; below zero: over the candle */ v: number; color: string }
export interface MarkLook { style: MarkStyle; /** of how many: the boxes of one mark */ of: number }

const R = 8, TIP = 5, GAP = 4, BOX_W = 8, BOX_H = 3.5, BOX_STEP = 5.5, READ = 6.5;
/** how tall a mark is from the candle on, px */
export const markHeight = (l: MarkLook) => GAP + (l.style === 'Boxes' ? l.of * BOX_STEP : TIP + 2 * R);
/** the half width of each mark: half the way to the nearest one on its own side, never less than a dot */
export function halfWidths(x: readonly number[], up: readonly boolean[]): number[] {
  const out = x.map(() => R); for (const side of [true, false]) { let last = -1; for (let k = 0; k < x.length; k++) { if (up[k] !== side) continue; if (last >= 0) { const h = Math.max(3, Math.min(R, (x[k] - x[last] - 1) / 2)); out[k] = h; out[last] = Math.min(out[last], h) } last = k } }
  return out;
}

export class SignMarks implements LWC.ISeriesPrimitive<LWC.Time> {
  private marks: SignMark[] = []; private look: MarkLook = { style:'Badge', of:5 }; private chart: LWC.IChartApiBase<LWC.Time> | null = null; private series: LWC.ISeriesApi<any> | null = null; private req: (() => void) | null = null;
  private readonly view: LWC.IPrimitivePaneView = { zOrder:() => 'top', renderer:() => ({ draw:t => this.paint(t) }) };
  attached(p: LWC.SeriesAttachedParameter<LWC.Time>) { this.chart = p.chart; this.series = p.series as any; this.req = p.requestUpdate }
  detached() { this.chart = this.series = this.req = null }
  set(marks: SignMark[], look: MarkLook) { this.marks = marks; this.look = look; this.req?.() }
  paneViews() { return [this.view] }
  /** the candle's edge on a mark's side: its low or high, a line's own value */
  private edge(i: number, up: boolean): number | null { const d = this.series?.dataByIndex(i) as any; return d ? (up ? d.high : d.low) ?? d.value ?? null : null }
  autoscaleInfo(from: LWC.Logical, to: LWC.Logical): LWC.AutoscaleInfo | null {
    let lo = Infinity, hi = -Infinity, above = 0, below = 0; const h = markHeight(this.look) + 2;
    for (const m of this.marks) { if (m.i < from || m.i > to) continue; const e = this.edge(m.i, m.v < 0); if (e === null) continue; lo = Math.min(lo, e); hi = Math.max(hi, e); if (m.v < 0) above = h; else below = h }
    return hi < lo ? null : { priceRange:{ minValue:lo, maxValue:hi }, margins:{ above, below } };
  }
  /** where each mark in view is drawn: its middle, the edge it stands off, its half width (also what a check reads) */
  placed(): { x: number; y: number; up: boolean; n: number; half: number; color: string }[] {
    const s = this.series, ts = this.chart?.timeScale(), seen = ts?.getVisibleLogicalRange(); if (!s || !ts || !seen) return [];
    const px = ts.options().barSpacing, list = this.marks.filter(m => m.i >= seen.from - 2 && m.i <= seen.to + 2).map(m => ({ m, x:ts.logicalToCoordinate(m.i as LWC.Logical) as number | null })).filter((q): q is { m: SignMark; x: number } => q.x !== null).sort((a, b) => a.x - b.x);
    const half = halfWidths(list.map(q => q.x), list.map(q => q.m.v < 0));
    return list.flatMap(({ m, x }, k) => { const up = m.v < 0, near = Math.ceil(half[k] / px); let y: number | null = null;
      for (let i = m.i - near; i <= m.i + near; i++) { const e = this.edge(i, up), c = e === null ? null : s.priceToCoordinate(e) as number | null; if (c !== null) y = y === null ? c : up ? Math.min(y, c) : Math.max(y, c) }
      return y === null ? [] : [{ x, y, up, n:Math.abs(m.v), half:half[k], color:m.color }] });
  }
  private paint(target: Parameters<LWC.IPrimitivePaneRenderer['draw']>[0]) {
    if (!this.marks.length) return; const { style, of } = this.look;
    target.useMediaCoordinateSpace(({ context:c }) => { c.save(); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      for (const q of this.placed()) { const s = q.up ? -1 : 1; c.fillStyle = c.strokeStyle = q.color;
        if (style === 'Boxes') { const w = Math.min(BOX_W, 2 * q.half - 1); c.lineWidth = .9;
          for (let k = 0; k < of; k++) { const mid = q.y + s * (GAP + BOX_H / 2 + k * BOX_STEP), x = q.x - w / 2, y = mid - BOX_H / 2; c.beginPath(); c.roundRect(x, y, w, BOX_H, 1); if (k < q.n) c.fill(); else { c.save(); c.fillStyle = '#fff'; c.fill(); c.globalAlpha *= .5; c.stroke(); c.restore() } }
        } else { const r = q.half, mid = q.y + s * (GAP + TIP + r), tip = q.y + s * GAP, w = Math.min(4, r - 1); c.beginPath(); c.moveTo(q.x, tip); c.lineTo(q.x - w, tip + s * (TIP + 2)); c.lineTo(q.x + w, tip + s * (TIP + 2)); c.closePath(); c.fill(); c.beginPath(); c.arc(q.x, mid, r, 0, 2 * Math.PI); c.fill();
          if (r >= READ) { c.fillStyle = '#fff'; c.font = `600 ${r >= R ? 11 : 10}px Inter, sans-serif`; c.fillText(String(q.n), q.x, mid + 4) } } }
      c.restore() });
  }
}
/** on a series, in the form the chart lets its marks go by */
export function putMarks(host: LWC.ISeriesApi<any>): { set: SignMarks['set']; placed: SignMarks['placed']; detach(): void } {
  const p = new SignMarks(); host.attachPrimitive(p as any); return { set:(m, l) => p.set(m, l), placed:() => p.placed(), detach:() => { try { host.detachPrimitive(p as any) } catch { /* the chart is gone */ } } };
}
