/* A dot past the end of a bar, on the candles another output of the indicator marks (an output's `dotFrom`; EXEC UD1172: a candle whose net is outside its normal range, in the Imbalance view). Its place is the bar's end and not a value,
   so it is no series: the pane keeps room for it above and below its bars. */
import type * as LWC from 'lightweight-charts';

export const DOT_R = 2.6, DOT_GAP = 6, DOT_INK = '#171717';
/** its key in the colour legend: what stands after `background:` there */
export const DOT_KEY = `${DOT_INK};width:.5em;height:.5em;border-radius:50%`;
export interface Dots { /** the bars, on the chart's candles */ v: (number | null)[]; on: (number | null)[]; color: string; visible: boolean }
/** the candles of `from` to `to` with a dot */
export const dotted = (d: Dots, from: number, to: number): number[] => { const out: number[] = []; for (let i = Math.max(0, Math.floor(from)); i <= Math.min(d.v.length - 1, Math.ceil(to)); i++) if (d.on[i] === 1 && d.v[i] !== null && d.v[i] !== undefined) out.push(i); return out };
export class BarDots implements LWC.ISeriesPrimitive<LWC.Time> {
  private d: Dots | null = null; private at: LWC.SeriesAttachedParameter<LWC.Time> | null = null;
  private readonly views: LWC.IPrimitivePaneView[] = [{ zOrder:() => 'top', renderer:() => ({ draw:t => this.paint(t) }) }];
  attached(p: LWC.SeriesAttachedParameter<LWC.Time>) { this.at = p }
  detached() { this.at = null }
  set(d: Dots | null) { this.d = d; this.at?.requestUpdate() }
  paneViews() { return this.views }
  autoscaleInfo(from: LWC.Logical, to: LWC.Logical): LWC.AutoscaleInfo | null { const d = this.d; return d?.visible && dotted(d, from, to).length ? { priceRange:{ minValue:0, maxValue:0 }, margins:{ above:DOT_GAP + DOT_R + 2, below:DOT_GAP + DOT_R + 2 } } : null }
  private paint(target: Parameters<LWC.IPrimitivePaneRenderer['draw']>[0]) {
    const { d, at } = this; if (!d?.visible || !at) return; const ts = at.chart.timeScale(), r = ts.getVisibleLogicalRange(); if (!r) return;
    const R = Math.max(1.5, Math.min(DOT_R, ts.options().barSpacing * .7));      // close bars, small dots: one never lies on its neighbour's whole
    target.useMediaCoordinateSpace(({ context:c }) => { c.fillStyle = d.color;
      for (const i of dotted(d, r.from, r.to)) { const x = ts.logicalToCoordinate(i as LWC.Logical), y = at.series.priceToCoordinate(d.v[i]!); if (x === null || y === null) continue; c.beginPath(); c.arc(x, y + (d.v[i]! >= 0 ? -DOT_GAP : DOT_GAP), R, 0, 2 * Math.PI); c.fill() } });
  }
}
