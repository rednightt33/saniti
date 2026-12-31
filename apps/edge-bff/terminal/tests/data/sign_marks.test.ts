/* The count on the price (app/signMarks.ts, UD1096): where a mark stands, that it covers no candle and no other mark, the room the scale leaves, and what is drawn in each style */
import { describe, expect, it } from 'vitest';
import { halfWidths, markHeight, SignMarks, type SignMark } from '../../src/app/signMarks';

const bars = Array.from({ length:40 }, (_, i) => ({ high:100 + (i % 7) * 2 + 3, low:100 - (i % 5) * 2 - 3 })), y = (p: number) => 400 - 2 * p;
function on(marks: SignMark[], look: any, spacing = 10, data: any[] = bars) {
  const calls: any[] = [], c: any = new Proxy({ globalAlpha:1 }, { get:(t: any, k: string) => k in t ? t[k] : (...a: any[]) => { calls.push([k, ...a, t.fillStyle]) }, set:(t: any, k: string, v) => (t[k] = v, true) });
  const p = new SignMarks(), chart: any = { timeScale:() => ({ getVisibleLogicalRange:() => ({ from:0, to:data.length }), options:() => ({ barSpacing:spacing }), logicalToCoordinate:(i: number) => 5 + i * spacing }) }; let asked = 0;
  p.attached({ chart, series:{ dataByIndex:(i: number) => data[i] ?? null, priceToCoordinate:y } as any, requestUpdate:() => { asked++ } } as any); p.set(marks, look); const paint = () => { calls.length = 0; (p.paneViews()[0].renderer() as any).draw({ useMediaCoordinateSpace:(f: any) => f({ context:c, mediaSize:{ width:400, height:400 } }) }); return calls }; return { p, paint, asked:() => asked };
}
const BADGE = { style:'Badge', of:5 }, BOXES = { style:'Boxes', of:5 };

describe('a count on the price', () => {
  it('stands over the candle for a count below zero and under it for one above, clear of the candles it is as wide as', () => {
    const { p, asked } = on([{ i:3, v:-3, color:'red' }, { i:20, v:4, color:'green' }], BADGE); expect(asked()).toBe(1); const [a, b] = p.placed(); expect([a.x, a.up, a.n, b.x, b.up, b.n]).toEqual([35, true, 3, 205, false, 4]);
    expect(a.y).toBe(Math.min(...[2, 3, 4].map(i => y(bars[i].high)))); expect(b.y).toBe(Math.max(...[19, 20, 21].map(i => y(bars[i].low))));
  });
  it('a line has one value, and a place without data has no mark', () => {
    expect(on([{ i:1, v:-3, color:'red' }, { i:3, v:3, color:'red' }], BADGE, 30, [{ value:50 }, { value:60 }, null, null, null]).p.placed().map(q => q.y)).toEqual([y(60)]);
  });
  it('shrinks where two of one side stand closer than a badge is wide, never two onto each other', () => {
    expect(halfWidths([0, 100, 110, 200], [true, true, true, true])).toEqual([8, 4.5, 4.5, 8]); expect(halfWidths([0, 4], [true, false])).toEqual([8, 8]); expect(halfWidths([0, 2], [true, true])).toEqual([3, 3]);
    const x = [0, 9, 30, 41, 57, 58], h = halfWidths(x, x.map(() => true)); for (let k = 1; k < x.length - 1; k++) expect(h[k - 1] + h[k]).toBeLessThan(x[k] - x[k - 1]);
  });
  it('the scale leaves room on the side a mark is drawn on, for those in view alone', () => {
    const { p } = on([{ i:3, v:-3, color:'red' }, { i:20, v:4, color:'green' }], BADGE), room = markHeight(BADGE as any) + 2; expect(p.autoscaleInfo(0 as any, 10 as any)).toEqual({ priceRange:{ minValue:bars[3].high, maxValue:bars[3].high }, margins:{ above:room, below:0 } });
    expect(p.autoscaleInfo(0 as any, 30 as any)!.margins).toEqual({ above:room, below:room }); expect(p.autoscaleInfo(30 as any, 39 as any)).toBeNull(); expect(markHeight(BOXES as any)).toBe(31.5);
  });
  it('a badge holds its number, left out where it is too small to read; the boxes are as many as are counted, the first ones filled', () => {
    const badge = on([{ i:3, v:-4, color:'red' }], BADGE).paint(); expect(badge.filter(c => c[0] === 'fillText').map(c => [c[1], c[4]])).toEqual([['4', '#fff']]); expect(badge.filter(c => c[0] === 'arc')).toHaveLength(1);
    expect(on([{ i:3, v:-4, color:'red' }, { i:4, v:-3, color:'red' }], BADGE).paint().some(c => c[0] === 'fillText')).toBe(false);
    const four = on([{ i:20, v:3, color:'green' }], { style:'Boxes', of:4 }).paint(), rects = four.filter(c => c[0] === 'roundRect'); expect(rects).toHaveLength(4); expect(four.filter(c => c[0] === 'fill').map(c => c.at(-1))).toEqual(['green', 'green', 'green', '#fff']); expect(rects.map(r => r[2])).toEqual([...rects.map(r => r[2])].sort((a, b) => a - b)); expect(rects[0][2]).toBeGreaterThan(y(bars[20].low));
  });
});
