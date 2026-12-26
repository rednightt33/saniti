/* The dates in view stay when a price axis takes another width (check round agents_20261226-all-r1 B3-F1, ERRORS M1198).

   The library keeps the candles' width and the distance to the right edge when its plot gets narrower, so the first candles leave the
   view. An axis gets wider with its labels: a filter of the Flow Timeline ("-Rp 20T" against "Rp 19.6T"), an indicator's value badge,
   a price with one digit more. Nobody moved the chart, and yet the figures read over the visible candles changed: BBRI's Period net
   total, Foreign, read -Rp 20T, and -Rp 19.6T after Domestic and back. With the labels near the limit the axis also went wider and
   back inside every drawing (the candles that left took the long label with them): 41 widths in 0.7 s after one filter.
   So a width that changes while the chart's own box does not, and while nobody is moving the dates, keeps the dates: the candles take
   the difference. A box that changes (a panel folded, the window) keeps the candles' width as before, and so another number of them.
   `turning()`: the range now told is that width's doing, not a move, so the chart that follows this one leaves it alone and takes the
   dates given back right after (app/flow.ts, app/assets.ts: the price chart moves the Flow charts, the one under the pointer moves it). */
import type { IChartApi, LogicalRange } from 'lightweight-charts';

/** how long the dates must have stood still before a new width counts as nobody's move */
export const STILL_MS = 200;
export interface AxisHold { turning(): boolean }

export function holdAtAxis(chart: Pick<IChartApi, 'timeScale'>, box: { readonly clientWidth: number }, now: () => number = () => performance.now()): AxisHold {
  const ts = chart.timeScale();
  let width = ts.width(), room = box.clientWidth, range: LogicalRange | null = ts.getVisibleLogicalRange(), moved = -Infinity;
  let drawing = false, turn = false, held: LogicalRange | null = null;   // the library is drawing a new width; an axis' one; the range given back, on its way
  ts.subscribeVisibleLogicalRangeChange(r => {
    if (!r || drawing) return;                                   // told inside that drawing: the new width's doing
    range = r;
    if (held && Math.abs(r.from - held.from) < .01 && Math.abs(r.to - held.to) < .01) held = null; else moved = now();
  });
  ts.subscribeSizeChange(w => {
    if (w === width || drawing) return;
    const axis = box.clientWidth === room && now() - moved > STILL_MS && !!range;
    drawing = true; turn = axis;
    /* once the drawing is over: the range it ends on is known then, and one set inside it is part of that drawing */
    queueMicrotask(() => { drawing = turn = false;
      try { width = ts.width(); room = box.clientWidth;
        if (axis) { held = range; ts.setVisibleLogicalRange(range!) } else range = ts.getVisibleLogicalRange()
      } catch { /* the chart went with its page */ } });
  });
  return { turning:() => turn };
}
