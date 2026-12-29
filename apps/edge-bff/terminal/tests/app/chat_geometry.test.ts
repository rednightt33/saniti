/* What the chat draws on the candles in front (src/app/lab/chat/geometry.ts, EXEC UD1034): turns, a level with where it comes from, a zone, a trend line. Invented candles. */
import { describe, expect, it } from 'vitest';
import { AFTER, BEFORE, level, range, trend, turns, type Bars } from '../../src/app/lab/chat/geometry';

/** candles of a path of closes, each a point high and low around it */
const path = (xs: number[], half = 1): Bars => ({ keys:xs.map((_, i) => String(i)), H:xs.map(x => x + half), L:xs.map(x => x - half), C:xs });
const legs = (...ps: [number, number][]) => { const out: number[] = [ps[0][1]]; for (let k = 1; k < ps.length; k++) { const [n, to] = ps[k], from = out[out.length - 1]; for (let i = 1; i <= n; i++) out.push(from + (to - from) * i / n) } return out };

describe('the turns of the candles', () => {
  it('a peak and a bottom are found once each, never within the last candles', () => {
    const b = path(legs([0, 100], [10, 120], [10, 90], [10, 110])); expect(turns(b).map(t => [t.i, t.v, t.high])).toEqual([[10, 121, true], [20, 89, false]]);
    const late = path(legs([0, 100], [10, 120], [AFTER - 1, 118])); expect(turns(late)).toEqual([]); expect(BEFORE).toBeGreaterThan(AFTER);
  });
  it('of two equal highs side by side the first is the turn', () => { const xs = legs([0, 100], [8, 116]); xs.push(116, 112, 108, 104, 100, 96); expect(turns(path(xs)).filter(t => t.high).map(t => t.i)).toEqual([8]) });
});
describe('a level', () => {
  const b = path(legs([0, 100], [10, 130], [10, 100], [10, 131], [10, 101], [10, 115]));
  it('says the newest candle that made it, and is a zone where other turns lie close', () => { const l = level(b, 132, true); expect([l.at, l.high]).toEqual([30, true]); expect([l.lo, l.hi, l.from, l.touches]).toEqual([131, 132, 10, 2]) });
  it('is a line where no other turn is near, and where the band is thinner than the eye sees', () => { const far = path(legs([0, 100], [10, 130], [10, 100], [10, 160], [10, 120])); expect(level(far, 161, true).lo).toBeUndefined(); const thin = path(legs([0, 1000], [10, 1300], [10, 1000], [10, 1302], [10, 1010])); const l = level(thin, 1303, true); expect(l.touches).toBe(2); expect(l.lo).toBeUndefined() });
  it('a price no candle has stands without a day', () => { expect(level(b, 500, true).at).toBe(-1) });
});
describe('the trend line', () => {
  const down = path(legs([0, 200], [10, 180], [6, 190], [12, 150], [6, 165], [12, 125], [6, 138], [12, 100])), up = path(legs([0, 100], [10, 130], [6, 118], [12, 150], [6, 137], [12, 170], [6, 158], [12, 200]));
  it('falls over the peaks while the price is under its average, and no close stands above it since', () => { const t = trend(down)!; expect(t.up).toBe(false); expect(t.a.high && t.b.high).toBe(true); expect(t.b.v).toBeLessThan(t.a.v); const m = (t.b.v - t.a.v) / (t.b.i - t.a.i); for (let i = t.a.i; i < down.C.length; i++) expect(down.C[i]).toBeLessThanOrEqual(t.a.v + m * (i - t.a.i) + 1e-9); expect(t.now).toBeCloseTo(t.a.v + m * (down.C.length - 1 - t.a.i), 9) });
  it('rises under the bottoms while it is over it', () => { const t = trend(up)!; expect(t.up).toBe(true); expect(t.a.high || t.b.high).toBe(false); expect(t.b.v).toBeGreaterThan(t.a.v); expect(t.now).toBeLessThan(up.C[up.C.length - 1]) });
  it('is none where the price has crossed it, and none of a few candles', () => { expect(trend(path(legs([0, 200], [10, 180], [6, 190], [12, 150], [6, 165], [4, 150], [10, 158])))).toBeNull(); expect(trend(path([1, 2, 3]))).toBeNull() });
  it('the average range is of the last fourteen candles', () => { expect(range(path(Array(30).fill(100)))).toBe(2) });
});
