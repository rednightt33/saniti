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

/* ERRORS M1190: an overlay scale ends with its last series; the one a series comes back to is told what the first had been */
describe('a hidden series comes back to its overlay scale as it was told to be', () => {
  // as the library: an overlay scale is made for the first series on it, with margins of its own, and ends with the last
  const DEF = { top:.2, bottom:.1 };
  const chartWith = () => {
    const scales = new Map<string, any>([['0|left', { scaleMargins:DEF }], ['0|right', { scaleMargins:DEF }]]), series: any[] = [];
    const sync = () => { const live = new Set(series.map(s => s.k())); for (const k of live) if (!scales.has(k)) scales.set(k, { scaleMargins:DEF }); for (const k of [...scales.keys()]) if (!live.has(k) && !/left|right/.test(k)) scales.delete(k) };
    const api = (k: () => string) => ({ options:() => scales.get(k()), applyOptions:(o: any) => { const s = scales.get(k()); if (s) Object.assign(s, o) } });
    return parkHiddenSeries({ addSeries:(_t: any, o: any, pane = 0) => { const s: any = { o:{ priceScaleId:'right', ...o }, k:() => `${pane}|${s.o.priceScaleId}`, getPane:() => ({ paneIndex:() => pane }), applyOptions:(x: any) => { Object.assign(s.o, x); sync() }, priceScale:() => api(s.k) }; series.push(s); sync(); return s },
      priceScale:(id: string, pane = 0) => api(() => `${pane}|${id}`) } as any) as any;
  };
  const m = (s: any) => s.priceScale().options().scaleMargins, BAND = { top:.82, bottom:0 };
  it('the volume keeps its band, however often it is hidden, and when it was born hidden', () => {
    const c = chartWith(), v = c.addSeries('h', { priceScaleId:'volume' }); c.priceScale('volume').applyOptions({ scaleMargins:BAND }); expect(m(v)).toEqual(BAND);
    for (let i = 0; i < 2; i++) { v.applyOptions({ visible:false }); v.applyOptions({ visible:true }); expect(m(v)).toEqual(BAND) }
    const d = chartWith(), h = d.addSeries('h', { priceScaleId:'volume', visible:false }); d.priceScale('volume').applyOptions({ scaleMargins:BAND }); h.applyOptions({ visible:true }); expect(m(h)).toEqual(BAND);
  });
  it('any overlay scale, told by its series or while hidden, each pane its own; the axes are left alone', () => {
    const c = chartWith(), a = c.addSeries('a', { priceScaleId:'own' }), b = c.addSeries('b', { priceScaleId:'own' }, 1), r = c.addSeries('r', { priceScaleId:'right' });
    a.priceScale().applyOptions({ scaleMargins:{ top:0, bottom:0 } }); b.priceScale().applyOptions({ scaleMargins:{ top:.5, bottom:0 } });
    a.applyOptions({ visible:false }); b.applyOptions({ visible:false }); c.priceScale('own', 1).applyOptions({ scaleMargins:{ top:.6, bottom:0 } });
    a.applyOptions({ visible:true }); b.applyOptions({ visible:true }); expect([m(a), m(b)]).toEqual([{ top:0, bottom:0 }, { top:.6, bottom:0 }]);
    r.applyOptions({ visible:false }); r.applyOptions({ visible:true }); expect(m(r)).toEqual(DEF);
  });
  it('a scale another series still holds is not told again', () => {
    const c = chartWith(), v = c.addSeries('h', { priceScaleId:'volume' }), sma = c.addSeries('l', { priceScaleId:'volume' }); c.priceScale('volume').applyOptions({ scaleMargins:BAND });
    v.applyOptions({ visible:false }); expect(m(sma)).toEqual(BAND); v.applyOptions({ visible:true }); expect([m(v), m(sma)]).toEqual([BAND, BAND]);
  });
});

/* ERRORS M1500 (the user 2026-12-27, Net Flow Streak as Strip on a 4H chart): the library is given candle keys as numbers by every way a
   series is made; a key left as it is reads as a day, a slot of its own that pushes the candles apart */
import { keyedChart, toChart } from '../../src/data/chartTime';
describe('an intraday chart takes candle keys on every kind of series', () => {
  const KEYS = ['2026-12-23T09:00', '2026-12-23T13:00'];
  const made = () => { const got: any[] = [], one = () => ({ setData: (d: any[]) => got.push(...d.map(p => p.time)), update: (p: any) => got.push(p.time) });
    const chart: any = { addSeries:one, addCustomSeries:one, setCrosshairPosition: () => {}, timeScale: () => ts }, ts = { timeToCoordinate: (t: any) => t }; return { chart:keyedChart(chart) as any, got } };
  it.each(['addSeries', 'addCustomSeries'])('%s: data, a whitespace and an update', way => {
    const { chart, got } = made(), s = chart[way]({}, {});
    s.setData([{ time:KEYS[0], value:1 }, { time:KEYS[1] }]); s.update({ time:KEYS[1], value:2 });
    expect(got).toEqual([...KEYS, KEYS[1]].map(toChart)); expect(got.every(t => typeof t === 'number')).toBe(true);
    s.setData([{ time:'2026-12-23', value:1 }]); expect(got.at(-1)).toBe('2026-12-23');      // a daily chart's key passes unchanged
  });
  it('the library has no other way to make a series', async () => {
    const types = Object.values(import.meta.glob('../../node_modules/lightweight-charts/dist/typings.d.ts', { query:'?raw', import:'default', eager:true }))[0] as string;
    const api = types.slice(types.indexOf('export interface IChartApiBase'), types.indexOf('\n}', types.indexOf('export interface IChartApiBase')));
    expect([...new Set([...api.matchAll(/^\s+(add\w*Series)</gm)].map(m => m[1]))].sort()).toEqual(['addCustomSeries', 'addSeries']);
  });
});
