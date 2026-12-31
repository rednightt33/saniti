/* The count on the price (app/signMarks.ts, UD1096): where a mark stands, that it covers no candle and no other mark, the room the scale leaves, and what is drawn in each style */
import { describe, expect, it } from 'vitest';
import { halfWidths, markHeight, nameAt, SignMarks, type SignMark } from '../../src/app/signMarks';

const bars = Array.from({ length:40 }, (_, i) => ({ high:100 + (i % 7) * 2 + 3, low:100 - (i % 5) * 2 - 3 })), y = (p: number) => 400 - 2 * p;
function on(marks: SignMark[], look: any, spacing = 10, data: any[] = bars) {
  const calls: any[] = [], c: any = new Proxy({ globalAlpha:1, measureText:(t: string) => ({ width:6 * t.length }) }, { get:(t: any, k: string) => k in t ? t[k] : (...a: any[]) => { calls.push([k, ...a, t.fillStyle]) }, set:(t: any, k: string, v) => (t[k] = v, true) });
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
  it('fewer than the limit is an outline, a word can stand for the number, and a warning is a small sign of its own beside the badge', () => {
    const pale = on([{ i:3, v:-2, color:'red', pale:true }], BADGE).paint(); expect(pale.filter(c => c[0] === 'arc')).toHaveLength(2); expect(pale.filter(c => c[0] === 'fillText').map(c => [c[1], c[4]])).toEqual([['2', 'red']]);
    expect(on([{ i:3, v:5e9, color:'green', text:'CC' }], BADGE).paint().filter(c => c[0] === 'fillText').map(c => c[1])).toEqual(['CC']); const warned = on([{ i:20, v:4, color:'green', warn:true }], BADGE).paint(); expect(warned.filter(c => c[0] === 'fillText').map(c => c[1])).toEqual(['4', '!']); expect(on([{ i:20, v:4, color:'green', warn:true }], BOXES).paint().filter(c => c[0] === 'fillText').map(c => c[1])).toEqual(['!']);
  });
  it('a level runs from the candle that made it to its end, a retest after it goes on to its candle and is named; the next one carries its name; nothing out of view is drawn', () => {
    const lines = (levels: any[], spacing = 10) => { const { p, paint } = on([], BADGE, spacing); p.set([], BADGE as any, levels); return paint() }, base = { from:2, to:9, price:100, color:'green', strong:true, end:1, up:true };
    expect(lines([base]).filter(c => c[0] === 'moveTo' || c[0] === 'lineTo').slice(0, 2).map(c => c.slice(0, 3))).toEqual([['moveTo', 25, 200.5], ['lineTo', 95, 200.5]]);
    const back = lines([{ ...base, retest:{ at:14, ok:true } }]); expect(back.filter(c => c[0] === 'fillText').map(c => c[1])).toEqual(['R ✓']); expect(back.some(c => c[0] === 'lineTo' && c[1] === 145)).toBe(true); expect(back.filter(c => c[0] === 'arc').map(c => c.slice(1, 3))).toEqual([[145, 200.5]]);
    expect(lines([{ ...base, end:-1, retest:{ at:5, ok:false } }]).filter(c => c[0] === 'fillText').map(c => c[1])).toEqual(['R ✕']); expect(lines([{ ...base, end:0, next:'Resistance 100' }]).filter(c => c[0] === 'fillText').map(c => c[1])).toEqual(['Resistance 100']);
    expect(lines([{ ...base, from:60, to:70 }]).filter(c => c[0] === 'lineTo')).toEqual([]);
  });
  it('the name of a level not broken yet stands beside the broken levels, their ends and the badges, not under them (KS-08, ERRORS M1834)', () => {
    expect(nameAt(50, 100, 80, true, 400, [])).toEqual([50, 95]); expect(nameAt(50, 100, 80, false, 400, [])).toEqual([50, 112]); expect(nameAt(390, 100, 80, true, 400, [])).toEqual([320, 95]);
    /* a dashed line and its tick through the first place: lifted over them, or behind them where that is nearer; a support's name goes down; everything taken: where it always stood */
    expect(nameAt(50, 100, 80, true, 400, [[20, 88, 90, 93]])).toEqual([50, 83]); expect(nameAt(50, 100, 80, true, 400, [[20, 40, 60, 93]])).toEqual([64, 95]); expect(nameAt(50, 100, 80, false, 400, [[20, 104, 200, 113]])).toEqual([50, 124]); expect(nameAt(50, 100, 80, true, 400, [[0, 0, 400, 300]])).toEqual([50, 95]);
    /* a badge at the chart's edge: over it, never far from its line's beginning */
    expect(nameAt(390, 100, 80, true, 400, [[330, 60, 350, 92]])).toEqual([320, 55]);
    /* drawn after the others, whatever their order */
    const { p, paint } = on([{ i:4, v:-2, color:'red' }], BADGE); p.set([{ i:4, v:-2, color:'red' }], BADGE as any, [{ from:4, to:39, price:100, color:'grey', strong:false, end:0, up:true, next:'Resistance 100' }, { from:2, to:10, price:103, color:'red', strong:false, end:1 }]); const calls = paint() as any[], word = calls.findIndex(x => x[0] === 'fillText' && x[1] === 'Resistance 100'), tick = calls.findIndex(x => x[0] === 'lineTo' && x[1] === 105 + 6 + 3.5);
    expect(tick).toBeGreaterThan(-1); expect(word).toBeGreaterThan(tick); expect(Math.abs(calls[word][3] - (y(103) + .5))).toBeGreaterThan(3);
  });
  it('the marks of a second indicator stand beyond those of the first where they would lie on them, and only there; the scale leaves room for both, and the first gone they come back', () => {
    const series: any = { dataByIndex:(i: number) => bars[i] ?? null, priceToCoordinate:y }, chart: any = { timeScale:() => ({ getVisibleLogicalRange:() => ({ from:0, to:40 }), options:() => ({ barSpacing:10 }), logicalToCoordinate:(i: number) => 5 + i * 10 }) }, put = (marks: SignMark[]) => { const p = new SignMarks(); p.attached({ chart, series, requestUpdate:() => {} } as any); p.set(marks, BADGE as any); return p };
    const one = put([{ i:3, v:-3, color:'red' }, { i:20, v:4, color:'green' }]), first = one.placed(), two = put([{ i:4, v:-2, color:'blue' }, { i:12, v:-1, color:'blue' }, { i:20, v:1, color:'blue' }]), q = two.placed(), h = markHeight(BADGE as any); expect(one.placed()).toEqual(first);
    expect(q[0].y).toBe(first[0].y - h); expect(q[1].y).toBe(Math.min(...[11, 12, 13].map(i => y(bars[i].high)))); expect(q[2].y).toBe(first[1].y + h); expect(two.autoscaleInfo(0 as any, 39 as any)!.margins).toEqual({ above:2 * h + 2, below:2 * h + 2 }); expect(two.autoscaleInfo(10 as any, 14 as any)!.margins).toEqual({ above:h + 2, below:0 });
    one.detached(); expect(two.placed()[2].y).toBe(first[1].y);
  });
});
