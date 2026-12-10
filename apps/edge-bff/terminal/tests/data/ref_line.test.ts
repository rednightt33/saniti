// UD173 (the user 2026-12-10): the reference line of the listed Flow indicators (data/refLine.ts), against values by hand:
// the Average of the last n values and the rolling Percentile, each reading the candle and the ones before it only.
import { describe, expect, it } from 'vitest';
import { addRefLines, aboveLine, percentileOfLast, refOf } from '../../src/data/refLine';

describe('reference line', () => {
  it('the choice: off, Average n, Percentile q over n; bad numbers take the defaults', () => {
    expect(refOf({ ref:'off' })).toBeNull();
    expect(refOf({})).toBeNull();
    expect(refOf({ ref:'avg', ref_avg:10 })).toEqual({ kind:'avg', n:10, q:0 });
    expect(refOf({ ref:'pctl', ref_window:40, ref_pct:90 })).toEqual({ kind:'pctl', n:40, q:90 });
    expect(refOf({ ref:'pctl', ref_window:'x', ref_pct:150 })).toEqual({ kind:'pctl', n:40, q:90 });
  });
  it('the percentile of the last n values, linear between ranks, only where all n exist', () => {
    const x = [1, 2, 3, 4, null, 5, 6, 7];
    // t = 2 reads 1, 2, 3: the 50th percentile 2, the 90th 2 + 0.8 * 1 = 2.8
    expect(percentileOfLast(x, 3, 50)[2]).toBe(2);
    expect(percentileOfLast(x, 3, 90)[2]).toBeCloseTo(2.8, 9);
    expect(percentileOfLast(x, 3, 50).slice(0, 2)).toEqual([null, null]);
    // the gap at t = 4 starts it again: t = 7 is the first with 3 values after it
    expect(percentileOfLast(x, 3, 50).slice(4, 8)).toEqual([null, null, null, 6]);
  });
  it('above the line, and the lines added to each drawn series; a later value never moves an earlier line', () => {
    expect(aboveLine([1, 5, null, 3], [2, 2, 2, null])).toEqual([0, 1, null, null]);
    const o: any = { buy:[1, 2, 3, 4, 10], sell:[4, 3, 2, 1, 1] };
    addRefLines(o, { ref:'avg', ref_avg:2 }, ['buy', 'sell']);
    expect(o.buy_ref).toEqual([null, 1.5, 2.5, 3.5, 7]);
    expect(o.buy_hit).toEqual([null, 1, 1, 1, 1]);
    expect(o.sell_hit).toEqual([null, 0, 0, 0, 0]);
    const p: any = { buy:[1, 2, 3, 4, 1000] }; addRefLines(p, { ref:'pctl', ref_window:3, ref_pct:90 }, ['buy']);
    const q: any = { buy:[1, 2, 3, 4, 10] }; addRefLines(q, { ref:'pctl', ref_window:3, ref_pct:90 }, ['buy']);
    expect(p.buy_ref.slice(0, 4)).toEqual(q.buy_ref.slice(0, 4));
    const none: any = { buy:[1, 2] }; addRefLines(none, { ref:'off' }, ['buy']); expect(Object.keys(none)).toEqual(['buy']);
  });
});
