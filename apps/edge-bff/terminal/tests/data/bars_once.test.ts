/* ERRORS M1109 (the check of 2026-12-24, A1-F1): the drawing library's candles are copied once per change of the series. */
import { describe, expect, it } from 'vitest';
import { barsOnce, drawBars } from '../../src/data/barsOnce';

describe('the candles of the drawing layer', () => {
  it('are one copy until the series changes', () => {
    let data = [{ time:'2026-12-22', open:1, high:3, low:1, close:2, volume:5 }], reads = 0, told = () => {};
    const bars = barsOnce({ data:() => { reads++; return data }, subscribeDataChanged:fn => { told = fn } });
    const a = bars(); for (let i = 0; i < 40; i++) bars();
    expect(reads).toBe(1); expect(bars()).toBe(a);
    data = [...data, { time:'2026-12-23', open:2, high:4, low:2, close:4, volume:6 }]; told();
    expect(bars().length).toBe(2); expect(reads).toBe(2);
  });
  it('read a line as the library does: its value for all four prices', () => {
    expect(drawBars([{ time:1, value:7 }, { time:2 }])).toEqual([{ time:1, open:7, high:7, low:7, close:7, volume:undefined }, { time:2, open:0, high:0, low:0, close:0, volume:undefined }]);
  });
});
