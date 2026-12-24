/* EXEC-REFINE-23DEC D27 (UD609 A, ERRORS M1094), D29: the kept view's rule (src/data/viewKeep.ts) and the line under a click
   (src/data/lineHit.ts), without a browser. */
import { describe, expect, it } from 'vitest';
import { VIEWS, axisOf, keptOf, readViews, spanOf, viewKey, withView } from '../../src/data/viewKeep';
import { LINE_NEAR, lineDistance } from '../../src/data/lineHit';

const days = (n: number, from = 0) => [...Array(n)].map((_, i) => new Date(Date.UTC(2026, 0, 1 + from + i)).toISOString().slice(0, 10));
const D = days(300), O = D.map(() => ({ high:110, low:100 }));

describe('the name of a view', () => {
  it('tells the layout, the chart, the ticker and the timeframe apart', () => {
    const of = [['lay_' + 'a'.repeat(32), 0, 'BUMI', '1h'], ['lay_' + 'b'.repeat(32), 0, 'BUMI', '1h'], [null, 0, 'BUMI', '1h'], [null, 2, 'BUMI', '1h'], [null, 0, 'ANTM', '1h'], [null, 0, 'BUMI', 'D']] as const;
    expect(new Set(of.map(a => viewKey(...(a as unknown as Parameters<typeof viewKey>)))).size).toBe(of.length);
  });
});
describe('a view kept and given back', () => {
  it('is the same span on the same candles', () => {
    for (const r of [{ from:200.5, to:302.25 }, { from:20, to:90 }, { from:-12, to:310 }]) {
      const b = spanOf(keptOf(r, D, null, ''), D)!; expect(b.from).toBeCloseTo(r.from, 1); expect(b.to).toBeCloseTo(r.to, 1);
    }
  });
  it('at the newest candle it follows new candles, in the past it stays on its dates', () => {
    const more = days(305), at = spanOf(keptOf({ from:200, to:302 }, D, null, ''), more)!, past = spanOf(keptOf({ from:20, to:90 }, D, null, ''), more)!;
    expect(at.to).toBeCloseTo(307, 1); expect(at.from).toBeCloseTo(205, 1);
    expect(past.to).toBeCloseTo(90, 1); expect(past.from).toBeCloseTo(20, 1);
  });
  it('in the past it stays on its dates when older candles are added in front', () => {
    const back = days(330, -30), v = spanOf(keptOf({ from:20, to:90 }, D, null, ''), back)!; expect(v.from).toBeCloseTo(50, 1); expect(v.to).toBeCloseTo(120, 1);
  });
  it('is none for an entry that is not one, or no candles', () => {
    for (const k of [null, undefined, {}, { n:'x' }, { n:0, e:1 }, { n:50, e:NaN }]) expect(spanOf(k as any, D)).toBeNull();
    expect(spanOf(keptOf({ from:200, to:302 }, D, null, ''), [])).toBeNull();
  });
  it('gives the axis back only in its unit and where a candle stands in it', () => {
    const r = { from:200, to:302 }, k = keptOf(r, D, { from:90, to:130 }, '');
    expect(axisOf(k, r, O as any, '')).toEqual({ from:90, to:130 });
    expect(axisOf(k, r, O as any, 'r')).toBeNull();
    expect(axisOf(keptOf(r, D, { from:1, to:5 }, ''), r, O as any, '')).toBeNull();
    expect(axisOf(keptOf(r, D, null, ''), r, O as any, '')).toBeNull();
  });
});
describe('the kept text', () => {
  const v = keptOf({ from:200, to:302 }, D, null, '');
  it('holds the views looked at last, and forgets one that is the default again', () => {
    let t: string | null = null; for (let i = 0; i < VIEWS + 20; i++) t = withView(t, `k${i}`, v);
    const all = readViews(t); expect(Object.keys(all).length).toBe(VIEWS); expect(all.k0).toBeUndefined(); expect(all[`k${VIEWS + 19}`]).toBeTruthy();
    t = withView(t, 'k30', v); t = withView(t, 'new', v); expect(readViews(t).k30).toBeTruthy(); expect(readViews(withView(t, 'k30', null)).k30).toBeUndefined();
  });
  it('fits the account\'s 64 KB a value', () => {
    let t: string | null = null; for (let i = 0; i < VIEWS; i++) t = withView(t, viewKey(`lay_${String(i).padStart(32, 'a')}`, 3, 'ABCDEFGH', '15m'), keptOf({ from:20.123, to:90.456 }, D, { from:123456.789, to:234567.891 }, 'r'));
    expect(t!.length).toBeLessThan(40_000);
  });
  it('reads as empty when it is not one', () => { for (const t of [null, '', '[]', '3', '{', 'null']) expect(readViews(t)).toEqual({}) });
});
describe('the line under a click', () => {
  const line = [{ x:0, y:0 }, { x:10, y:0 }, { x:20, y:40 }];
  it('is measured to the drawn line, between candles too', () => {
    expect(lineDistance({ x:5, y:3 }, line)).toBeCloseTo(3); expect(lineDistance({ x:15, y:20 }, line)).toBeCloseTo(0); expect(lineDistance({ x:15, y:0 }, line)).toBeGreaterThan(LINE_NEAR - 2);
  });
  it('follows a stepped line along, then up', () => { expect(lineDistance({ x:15, y:0 }, line, true)).toBeCloseTo(0); expect(lineDistance({ x:15, y:20 }, line, true)).toBeCloseTo(5) });
  it('has nothing across a gap', () => { expect(lineDistance({ x:10, y:0 }, [{ x:0, y:0 }, null, { x:20, y:0 }])).toBeCloseTo(10); expect(lineDistance({ x:1, y:1 }, [null])).toBe(Infinity) });
});
