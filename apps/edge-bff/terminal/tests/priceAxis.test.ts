/* The user 2026-12-18 ("ok dengan saranmu"): every chart the Terminal makes labels its price axes PRICE_TICK_DENSITY apart,
   set where the module creates a chart, so a new chart or pane needs no line of its own (src/ui/priceAxis.ts). */
import { describe, expect, it } from 'vitest';
import { dayTick } from '../src/data/chartTime';
import MAIN from '../src/main.ts?raw';
import { densePriceAxes, PRICE_TICK_DENSITY } from '../src/ui/priceAxis';

describe('densePriceAxes', () => {
  it('sets the density on both price axes and the overlay scales of every chart it creates, after the caller\'s options', () => {
    const calls: any[] = [];
    const L = { createChart: (_el: unknown, opts: unknown) => ({ opts, applyOptions: (o: any) => calls.push(o) }), other: 1 };
    const W = densePriceAxes(L);
    const c = W.createChart('host', { rightPriceScale: { visible: true } }) as any;
    expect(c.opts).toEqual({ rightPriceScale: { visible: true } });
    // RF39 (ERRORS M998): and whole labels only, the shared rule of every EDGE chart (shared/lw-axis.ts)
    const axis = { tickMarkDensity: PRICE_TICK_DENSITY, entireTextOnly: true };
    expect(calls).toEqual([{ hoveredSeriesOnTop: false, rightPriceScale: axis, leftPriceScale: axis, overlayPriceScales: axis, timeScale: { tickMarkFormatter: dayTick } }]);   // a day's label names its month (ERRORS M1411)
    expect((W as any).other).toBe(1);
  });
  it('keeps TradingView\'s least gap between two price labels (RF46, UD509): 2.5 x the font, 30 px', () => {
    // RF46 (UD509): TradingView's least gap, read from the user's pictures (a 10 step kept at 31 px, merged at 29.9 px): 30 px at 12 px
    expect(PRICE_TICK_DENSITY).toBe(2.5);
    expect(Math.ceil(12 * PRICE_TICK_DENSITY)).toBe(30);
  });
  it('every chart of the Terminal is made through it (main.ts wraps the module every part creates its charts from)', () => {
    expect(MAIN).toMatch(/L:ownCharts\(safeCharts\(densePriceAxes\(/);
  });
});
