/* A count on the price (EXEC-EXHAUSTION, UD1096; the user 2026-12-31, of ten ways to mark it: "2 dan 4 / option diatur di setting box"): a badge that holds the number, its pointer at the candle, or a
   column of small boxes, one for each that is counted, the ones that came filled. Over the candle for a count below zero, under it for one above. They keep clear of the candles beside theirs, a
   price scale leaves room for them, and where two on one side stand closer than a badge is wide they shrink, the number first left out, so none hides another. */
import type * as LWC from 'lightweight-charts';

export type MarkStyle = 'Badge' | 'Boxes';
export interface SignMark { i: number; /** how many; below zero: over the candle */ v: number; color: string; /** fewer than the limit: an outline */ pale?: boolean; /** instead of the number */ text?: string; /** a small amber sign beside it: something to be careful of */ warn?: boolean }
/** a broken level: from the candle that made it to where it is known how it ended (1 held, -1 failed, 0 not yet) */
/** left, top, right, bottom */
export type Box = [number, number, number, number];
/** where the name of a level stands, [its left, its baseline]: over the beginning of its line (a support's under it), or as near to that as it covers nothing drawn: to the right or lifted off the line first, for its other side
    is where the candles are and before its beginning it names nothing (ERRORS M1834); where all of it is taken, over the beginning after all */
export function nameAt(x0: number, y: number, w: number, over: boolean, right: number, taken: readonly Box[]): [number, number] {
  const last = right - w, first = Math.min(x0, last), free = (x: number, ty: number) => !taken.some(([l, t, r, b]) => x < r + 2 && x + w > l - 2 && ty - 9 < b && ty + 3 > t);
  let best: [number, number] | null = null, least = Infinity; const s = over ? -1 : 1, home = over ? y - 5 : y + 12;
  for (const x of [first, last, ...taken.flatMap(b => [b[2] + 4, b[0] - 4 - w])]) { if (x < 4 && x !== first || x > last) continue;
    for (let k = 0; k <= 48; k += 4) for (const ty of [home + s * k, ...(k ? [] : [over ? y + 12 : y - 5])]) { const cost = (x < first ? 3 * (first - x) : x - first) + 1.5 * k + (k || ty === home ? 0 : 90); if (ty > 12 && cost < least && free(x, ty)) { best = [x, ty]; least = cost } } }
  return best ?? [first, home];
}
export interface LevelLine { from: number; to: number; price: number; color: string; strong: boolean; end: number; up?: boolean; /** a level not broken yet, by its name */ next?: string; /** the candle that came back to it, and whether it held there */ retest?: { at: number; ok: boolean } }
export interface MarkLook { style: MarkStyle; /** of how many: the boxes of one mark */ of: number }

const R = 8, TIP = 5, GAP = 4, BOX_W = 8, BOX_H = 3.5, BOX_STEP = 5.5, READ = 6.5;
/** how tall a mark is from the candle on, px */
export const markHeight = (l: MarkLook) => GAP + (l.style === 'Boxes' ? l.of * BOX_STEP : TIP + 2 * R);
/** the half width of each mark: half the way to the nearest one on its own side, never less than a dot */
export function halfWidths(x: readonly number[], up: readonly boolean[]): number[] {
  const out = x.map(() => R); for (const side of [true, false]) { let last = -1; for (let k = 0; k < x.length; k++) { if (up[k] !== side) continue; if (last >= 0) { const h = Math.max(3, Math.min(R, (x[k] - x[last] - 1) / 2)); out[k] = h; out[last] = Math.min(out[last], h) } last = k } }
  return out;
}

/** the marks of several indicators on one price, in the order they came: a later one stands beyond an earlier one it would lie on */
const ON = new WeakMap<object, SignMarks[]>();
export class SignMarks implements LWC.ISeriesPrimitive<LWC.Time> {
  private marks: SignMark[] = []; private levels: LevelLine[] = []; private look: MarkLook = { style:'Badge', of:5 }; private chart: LWC.IChartApiBase<LWC.Time> | null = null; private series: LWC.ISeriesApi<any> | null = null; private req: (() => void) | null = null;
  private readonly view: LWC.IPrimitivePaneView = { zOrder:() => 'top', renderer:() => ({ draw:t => this.paint(t) }) };
  attached(p: LWC.SeriesAttachedParameter<LWC.Time>) { this.chart = p.chart; this.series = p.series as any; this.req = p.requestUpdate; ON.set(p.series, [...(ON.get(p.series) ?? []), this]) }
  detached() { if (this.series) ON.set(this.series, (ON.get(this.series) ?? []).filter(x => x !== this)); this.chart = this.series = this.req = null }
  private before(): SignMarks[] { const all = this.series ? ON.get(this.series) ?? [] : []; return all.slice(0, Math.max(0, all.indexOf(this))) }
  set(marks: SignMark[], look: MarkLook, levels: LevelLine[] = []) { this.marks = marks; this.look = look; this.levels = levels; this.req?.() }
  paneViews() { return [this.view] }
  /** the candle's edge on a mark's side: its low or high, a line's own value */
  private edge(i: number, up: boolean): number | null { const d = this.series?.dataByIndex(i) as any; return d ? (up ? d.high : d.low) ?? d.value ?? null : null }
  autoscaleInfo(from: LWC.Logical, to: LWC.Logical): LWC.AutoscaleInfo | null {
    let lo = Infinity, hi = -Infinity, above = 0, below = 0; const h = markHeight(this.look) + 2, near = 2 * R / (this.chart?.timeScale().options().barSpacing || 2 * R), under = this.before();
    for (const m of this.marks) { if (m.i < from || m.i > to) continue; const e = this.edge(m.i, m.v < 0); if (e === null) continue; lo = Math.min(lo, e); hi = Math.max(hi, e); const all = under.reduce((a, o) => a + (o.marks.some(x => x.v < 0 === m.v < 0 && Math.abs(x.i - m.i) < near) ? markHeight(o.look) : 0), h); if (m.v < 0) above = Math.max(above, all); else below = Math.max(below, all) }
    return hi < lo ? null : { priceRange:{ minValue:lo, maxValue:hi }, margins:{ above, below } };
  }
  /** where each mark in view is drawn: its middle, the edge it stands off, its half width (also what a check reads) */
  placed(): { x: number; y: number; up: boolean; n: number; half: number; color: string; pale?: boolean; text?: string; warn?: boolean }[] {
    const s = this.series, ts = this.chart?.timeScale(), seen = ts?.getVisibleLogicalRange(); if (!s || !ts || !seen) return [];
    const px = ts.options().barSpacing, list = this.marks.filter(m => m.i >= seen.from - 2 && m.i <= seen.to + 2).map(m => ({ m, x:ts.logicalToCoordinate(m.i as LWC.Logical) as number | null })).filter((q): q is { m: SignMark; x: number } => q.x !== null).sort((a, b) => a.x - b.x);
    const half = halfWidths(list.map(q => q.x), list.map(q => q.m.v < 0)), taken = this.before().flatMap(o => o.placed().map(q => ({ ...q, h:o.look.style === 'Boxes' ? markHeight(o.look) : GAP + TIP + 2 * q.half })));
    return list.flatMap(({ m, x }, k) => { const up = m.v < 0, near = Math.ceil(half[k] / px); let y: number | null = null;
      for (let i = m.i - near; i <= m.i + near; i++) { const e = this.edge(i, up), c = e === null ? null : s.priceToCoordinate(e) as number | null; if (c !== null) y = y === null ? c : up ? Math.min(y, c) : Math.max(y, c) }
      if (y !== null) for (const q of taken) if (q.up === up && Math.abs(q.x - x) < q.half + half[k]) y = up ? Math.min(y, q.y - q.h) : Math.max(y, q.y + q.h);
      return y === null ? [] : [{ x, y, up, n:Math.round(Math.abs(m.v)), half:half[k], color:m.color, pale:m.pale, text:m.text, warn:m.warn }] });
  }
  private paint(target: Parameters<LWC.IPrimitivePaneRenderer['draw']>[0]) {
    if (!this.marks.length && !this.levels.length) return; const { style, of } = this.look, ts = this.chart?.timeScale(), s0 = this.series;
    target.useMediaCoordinateSpace(({ context:c, mediaSize:{ width } }) => { c.save(); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      /* what the broken levels and the badges take up: the name of a level not broken yet stands beside them (KS-08) */
      const placed = this.placed(), taken: Box[] = placed.map(q => { const far = q.y + (q.up ? -1 : 1) * (style === 'Boxes' ? markHeight(this.look) : GAP + TIP + 2 * q.half); return [q.x - q.half, Math.min(q.y, far), q.x + q.half, Math.max(q.y, far)] });
      if (ts && s0) for (const l of [...this.levels.filter(x => !x.next), ...this.levels.filter(x => x.next)]) { const a = ts.logicalToCoordinate(l.from as LWC.Logical) as number | null, b = ts.logicalToCoordinate(l.to as LWC.Logical) as number | null, y0 = s0.priceToCoordinate(l.price) as number | null; if (a === null || b === null || y0 === null || b < 0 || a > width) continue;
        const y = Math.round(y0) + .5, ink = l.end < 0 || l.next ? '#6f7773' : l.color; c.strokeStyle = ink; c.lineWidth = l.strong ? 1.5 : 1; c.setLineDash(l.next ? [1.5, 2.5] : l.strong ? [] : [3, 2]); c.beginPath(); c.moveTo(a, y); c.lineTo(b, y); c.stroke(); c.setLineDash([]);
        /* a level not broken yet carries its name over its beginning (a resistance over the line, a support under it) */
        if (l.next) { c.font = '500 10.5px Inter, sans-serif'; c.textAlign = 'left'; const w = c.measureText(l.next).width, [x, ty] = nameAt(Math.max(a, 4) + 2, y, w, !!l.up, width - 6, taken); c.fillStyle = 'rgba(255,255,255,.82)'; c.fillRect(x - 2, ty - 9, w + 4, 12); c.fillStyle = ink; c.fillText(l.next, x, ty); c.textAlign = 'center'; taken.push([x, ty - 9, x + w, ty + 3]); continue }
        taken.push([a, y - 2, b + (l.end ? 11 : 0), y + 3]);
        /* how it ended, at its end: a cross where the price closed back inside, a tick where it held */
        if (l.end && ts.options().barSpacing >= 2.5) { const x = b + 6; c.lineWidth = 1.5; c.beginPath(); if (l.end < 0) { c.moveTo(x - 2.5, y - 2.5); c.lineTo(x + 2.5, y + 2.5); c.moveTo(x + 2.5, y - 2.5); c.lineTo(x - 2.5, y + 2.5) } else { c.moveTo(x - 3, y); c.lineTo(x - .5, y + 2.5); c.lineTo(x + 3.5, y - 3) } c.stroke() }
        /* the retest: the level goes on to the candle that came back to it, a ring stands there, and its word on the side the price is not */
        if (l.retest) { const xk = ts.logicalToCoordinate(l.retest.at as LWC.Logical) as number | null; if (xk === null || xk < 0) continue; const tone = l.retest.ok ? l.color : '#6f7773', t = width < 480 ? (l.retest.ok ? 'R ✓' : 'R ✕') : l.retest.ok ? 'Retest ✓' : 'Retest ✕'; c.strokeStyle = tone; if (xk > b) { c.lineWidth = 1; c.setLineDash([1.5, 2.5]); c.beginPath(); c.moveTo(b + 11, y); c.lineTo(xk, y); c.stroke(); c.setLineDash([]) }
          c.fillStyle = '#fff'; c.lineWidth = 1.6; c.beginPath(); c.arc(xk, y, 3.2, 0, 2 * Math.PI); c.fill(); c.stroke(); if (xk > width) continue; c.font = '600 10px Inter, sans-serif'; const tw = c.measureText(t).width, tx = Math.min(xk, width - tw / 2 - 4), ty = l.up ? y + 16 : y - 8; c.fillStyle = 'rgba(255,255,255,.86)'; c.fillRect(tx - tw / 2 - 2, ty - 9, tw + 4, 12); taken.push([tx - tw / 2, ty - 9, tx + tw / 2, ty + 3]); c.fillStyle = tone; c.fillText(t, tx, ty) } }
      for (const q of placed) { const s = q.up ? -1 : 1; c.fillStyle = c.strokeStyle = q.color;
        if (style === 'Boxes') { const w = Math.min(BOX_W, 2 * q.half - 1); c.lineWidth = .9;
          for (let k = 0; k < of; k++) { const mid = q.y + s * (GAP + BOX_H / 2 + k * BOX_STEP), x = q.x - w / 2, y = mid - BOX_H / 2; c.beginPath(); c.roundRect(x, y, w, BOX_H, 1); if (k < q.n) c.fill(); else { c.save(); c.fillStyle = '#fff'; c.fill(); c.globalAlpha *= .5; c.stroke(); c.restore() } }
        } else { const r = q.half, mid = q.y + s * (GAP + TIP + r), tip = q.y + s * GAP, w = Math.min(4, r - 1); c.beginPath(); c.moveTo(q.x, tip); c.lineTo(q.x - w, tip + s * (TIP + 2)); c.lineTo(q.x + w, tip + s * (TIP + 2)); c.closePath(); c.fill(); c.beginPath(); c.arc(q.x, mid, r, 0, 2 * Math.PI); c.fill(); if (q.pale) { c.save(); c.fillStyle = '#fff'; c.beginPath(); c.arc(q.x, mid, Math.max(1, r - 1.3), 0, 2 * Math.PI); c.fill(); c.restore() }
          if (r >= READ) { const t = q.text ?? String(q.n); c.fillStyle = q.pale ? q.color : '#fff'; c.font = `600 ${t.length > 1 ? 9 : r >= R ? 11 : 10}px Inter, sans-serif`; c.fillText(t, q.x, mid + (t.length > 1 ? 3.2 : 4)) } }
        if (q.warn) { const x = q.x + Math.max(7, q.half), y = q.y + s * (style === 'Boxes' ? GAP + 4 : GAP + TIP + 2 * q.half); c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 6.4, 0, 2 * Math.PI); c.fill(); c.fillStyle = '#d9890e'; c.beginPath(); c.arc(x, y, 5.4, 0, 2 * Math.PI); c.fill(); c.fillStyle = '#fff'; c.font = '700 9px Inter, sans-serif'; c.fillText('!', x, y + 3.2) } }
      c.restore() });
  }
}
/** on a series, in the form the chart lets its marks go by */
export function putMarks(host: LWC.ISeriesApi<any>): { set: SignMarks['set']; placed: SignMarks['placed']; detach(): void } {
  const p = new SignMarks(); host.attachPrimitive(p as any); return { set:(m, l, v) => p.set(m, l, v), placed:() => p.placed(), detach:() => { try { host.detachPrimitive(p as any) } catch { /* the chart is gone */ } } };
}
