/* ERRORS M419: a crosshair copied to a chart without a bar at that time must not throw (the throw stopped the broker load
   and left the right panel on "Loading" when the pointer rested on the price chart) */
import { describe, expect, it } from 'vitest';
import { safeCharts, safeCrosshair } from '../../src/data/chartTime';

const MAIN = import.meta.glob('../../src/main.ts', { query:'?raw', import:'default', eager:true }) as Record<string, string>;

const fake = (throws: boolean) => {
  const calls: string[] = [];
  const chart: any = {
    setCrosshairPosition: (p: number, t: any) => { calls.push(`set ${p} ${t}`); if (throws) throw new Error('Value is null') },
    clearCrosshairPosition: () => { calls.push('clear') },
  };
  return { chart, calls };
};

describe('safe crosshair', () => {
  it('clears instead of throwing when the chart has no bar at that time', () => {
    const { chart, calls } = fake(true);
    safeCrosshair(chart);
    expect(() => chart.setCrosshairPosition(1, '2026-11-09', {})).not.toThrow();
    expect(calls).toEqual(['set 1 2026-11-09', 'clear']);
  });
  it('passes a valid position through unchanged and wraps once', () => {
    const { chart, calls } = fake(false);
    safeCrosshair(safeCrosshair(chart));
    chart.setCrosshairPosition(2, '2026-11-06', {});
    expect(calls).toEqual(['set 2 2026-11-06']);
  });
  it('every chart the page creates is wrapped', () => {
    const { chart } = fake(true);
    const L = safeCharts({ createChart: () => chart });
    expect(() => L.createChart().setCrosshairPosition(0, 't', {})).not.toThrow();
    // the page's charts are safe-wrapped; EXEC-TERMINAL-SESSION-TOGGLE: and owned by the build (app/life.ts removes them)
    expect(Object.values(MAIN)[0]).toMatch(/L:ownCharts\(safeCharts\(/);
  });
});

/* ERRORS M423: a hidden series is parked off its axis (an overlay scale) and goes back when shown */
import { parkHiddenSeries } from '../../src/data/chartTime';
describe('hidden series leave their axis', () => {
  const chartWith = () => {
    const seen: any[] = [];
    const chart: any = { addSeries: (_t: any, o: any) => { const s: any = { o:{ ...o }, applyOptions: (x: any) => { s.o = { ...s.o, ...x }; seen.push(x) } }; return s } };
    return { chart: parkHiddenSeries(chart), seen };
  };
  it('parks on hide and comes back on show', () => {
    const { chart } = chartWith();
    const s = chart.addSeries('line', { priceScaleId:'right' });
    s.applyOptions({ visible:false });
    expect(s.o.priceScaleId).toMatch(/^__hidden/);
    s.applyOptions({ color:'#000' });                       // a change while hidden keeps it parked
    expect(s.o.priceScaleId).toMatch(/^__hidden/);
    s.applyOptions({ visible:true });
    expect(s.o.priceScaleId).toBe('right');
  });
  it('a series created hidden starts parked and shows on its own scale', () => {
    const { chart } = chartWith();
    const s = chart.addSeries('line', { priceScaleId:'left', visible:false });
    expect(s.o.priceScaleId).toMatch(/^__hidden/);
    s.applyOptions({ visible:true });
    expect(s.o.priceScaleId).toBe('left');
  });
});

/* ERRORS M1032: a parked series reads its home scale through the series shown there, not the scale it is parked on */
describe('a hidden series converts prices on the scale the eye reads', () => {
  // each scale turns a price into a height its own way: `left` 1 px a point, a parked scale 7 px a point
  const chartWith = () => {
    const series: any[] = [];
    const chart: any = {
      addSeries: (_t: any, o: any, pane = 0) => {
        const s: any = { o:{ ...o }, applyOptions: (x: any) => { s.o = { ...s.o, ...x } }, getPane: () => ({ paneIndex: () => pane }) };
        const k = () => String(s.o.priceScaleId).startsWith('__hidden') ? 7 : pane + 1;
        s.priceToCoordinate = (p: number) => 1000 - p * k(); s.coordinateToPrice = (y: number) => (1000 - y) / k(); s.priceScale = () => s.o.priceScaleId;
        series.push(s); return s;
      },
      removeSeries: (s: any) => { series.splice(series.indexOf(s), 1); s.getPane = () => { throw new Error('removed') } }
    };
    return parkHiddenSeries(chart);
  };
  it('the hidden candles read the main line, and their own scale again once shown', () => {
    const c = chartWith(), candle = c.addSeries('c', { priceScaleId:'left' }), line = c.addSeries('l', { priceScaleId:'left', visible:false });
    line.applyOptions({ visible:true }); candle.applyOptions({ visible:false });
    expect(candle.o.priceScaleId).toMatch(/^__hidden/);       // still parked (M423)
    expect([candle.priceToCoordinate(100), candle.coordinateToPrice(900), candle.priceScale()]).toEqual([900, 100, 'left']);
    line.applyOptions({ visible:false }); candle.applyOptions({ visible:true });
    expect([candle.priceToCoordinate(100), line.priceToCoordinate(100)]).toEqual([900, 900]);
  });
  it('only a series shown on the same scale and in the same pane is read; with none, its own', () => {
    const c = chartWith(), a = c.addSeries('a', { priceScaleId:'right' }, 1);
    c.addSeries('other pane', { priceScaleId:'right' }, 2); c.addSeries('other scale', { priceScaleId:'left' }, 1);
    a.applyOptions({ visible:false });
    expect(a.priceToCoordinate(100)).toBe(300);               // nothing to read: the parked scale
    const b = c.addSeries('b', { priceScaleId:'right' }, 1);
    expect(a.priceToCoordinate(100)).toBe(800);
    c.removeSeries(b);
    expect(a.priceToCoordinate(100)).toBe(300);               // a removed series is not read
  });
});
