/* A figure past the end of a bar (an output with `words`, its definition's `wordOf`; EXEC UD1184: how much of a large flow was held). Where two would lie on one another the heavier stays, so a chart drawn small keeps the few that matter.
   Like a dot (barDots.ts) it stands at the bar's end and is no value: no series, and the pane keeps room for it above and below its bars. */
import type * as LWC from 'lightweight-charts';
import { labelFont, measureLabel } from './labelText';

export interface Word { text: string; color: string; /** compared from the first number on: the larger one is written first */ weight: readonly number[]; /** also where the bars stand closer than CLOSE */ always?: boolean }
export interface Words { /** the bars as they are drawn, on the chart's candles */ v: (number | null)[]; of: (i: number) => Word | null; /** candles of one bar (a day on an hourly chart) have the same number here: one figure for them, in their middle */ run?: (number | null)[] }
const PX = 10, GAP = 3, HALO = 3, /** px a bar */ CLOSE = 5;
type Placed = Word & { i: number; /** candles of its bar */ n: number };
/** the figures there are, the heaviest first */
export function placed(d: Words): Placed[] {
  const out: Placed[] = []; for (let i = 0; i < d.v.length; i++) { let z = i; if (d.run && (d.run[i] ?? null) !== null) while (z + 1 < d.v.length && d.run[z + 1] === d.run[i]) z++; const w = d.v[z] ? d.of(z) : null; if (w) out.push({ ...w, i:(i + z) >> 1, n:z - i + 1 }); i = z }
  return out.sort((a, b) => { for (let k = 0; k < a.weight.length; k++) if (a.weight[k] !== b.weight[k]) return b.weight[k] - a.weight[k]; return b.i - a.i });
}
export class BarWords implements LWC.ISeriesPrimitive<LWC.Time> {
  private d: Words | null = null; private words: Placed[] | null = null; private paper = '#ffffff'; private at: LWC.SeriesAttachedParameter<LWC.Time> | null = null;
  private readonly views: LWC.IPrimitivePaneView[] = [{ zOrder:() => 'top', renderer:() => ({ draw:t => this.paint(t) }) }];
  attached(p: LWC.SeriesAttachedParameter<LWC.Time>) { this.at = p; this.paper = getComputedStyle(document.documentElement).getPropertyValue('--surface').trim() || this.paper }
  detached() { this.at = null }
  /** null: none */
  set(d: Words | null) { this.d = d; this.words = null; this.at?.requestUpdate() }
  paneViews() { return this.views }
  autoscaleInfo(): LWC.AutoscaleInfo | null { const room = PX + 2 * GAP; return this.d ? { priceRange:{ minValue:0, maxValue:0 }, margins:{ above:room, below:room } } : null }
  private paint(target: Parameters<LWC.IPrimitivePaneRenderer['draw']>[0]) {
    const { d, at } = this; if (!d || !at) return; const ts = at.chart.timeScale(), r = ts.getVisibleLogicalRange(); if (!r) return; const wide = ts.options().barSpacing, all = this.words ??= placed(d);
    target.useMediaCoordinateSpace(({ context:c, mediaSize }) => {
      const font = labelFont(PX), taken: [number, number, number, number][] = []; c.font = font; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineWidth = HALO; c.lineJoin = 'round'; c.strokeStyle = this.paper;
      for (const w of all) { if (w.i < r.from || w.i > r.to || wide * w.n < CLOSE && !w.always) continue; const v = d.v[w.i]!, x = ts.logicalToCoordinate(w.i as LWC.Logical), y = at.series.priceToCoordinate(v); if (x === null || y === null) continue;
        const m = measureLabel(c, font, w.text), a = x - m.w / 2 - 2, b = x + m.w / 2 + 2, base = v > 0 ? y - GAP : y + GAP + m.asc, top = base - m.asc - 1, foot = base + 1;
        if (a < 0 || b > mediaSize.width || taken.some(k => a < k[1] && b > k[0] && top < k[3] && foot > k[2])) continue; taken.push([a, b, top, foot]); c.strokeText(w.text, x, base); c.fillStyle = w.color; c.fillText(w.text, x, base) }
    });
  }
}
