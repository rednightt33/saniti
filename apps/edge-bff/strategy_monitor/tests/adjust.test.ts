/* Where the stop and the target of an open trade may be put, and what it makes there (src/adjust.ts; EXEC-STRATEGY-ENGINE UD1179). The server judges the same: apps/edge-bff/tests/test_strategy_moves.py. */
import { expect, test } from 'vitest';
import { at, wrong } from '../src/adjust.ts';
import { adjusted, joined, line } from '../src/report.ts';
import type { StatsAnswer, Trade } from '../src/types.ts';

const of = (x: Partial<Trade>): Trade => ({ side: 'long', entry: 100, stop: 98, target: 106, emergency: null, size_usd: 1000, price: 101, ...x }) as Trade, w = (v: number) => v.toFixed(2);
test('a level stands on its own side of the price, of a long and of a short', () => {
  const L = of({}), S = of({ side: 'short', stop: 102, target: 94, price: 99 });
  expect([wrong(L, { stop: 100.5, target: 103 }, w), wrong(S, { stop: 99.5, target: 97 }, w)]).toEqual([null, null]);
  expect(wrong(L, { stop: 101, target: 106 }, w)).toEqual({ k: 'stop', why: 'The price is 101.00. A stop of this trade stands under it.' }); expect(wrong(L, { stop: 98, target: 101 }, w)?.why).toBe('The price is 101.00. A target of this trade stands over it.');
  expect(wrong(S, { stop: 98.9, target: 94 }, w)?.why).toBe('The price is 99.00. A stop of this trade stands over it.'); expect(wrong(S, { stop: 102, target: 99.1 }, w)?.why).toBe('The price is 99.00. A target of this trade stands under it.');
  expect([wrong(L, { stop: 0, target: 106 }, w)?.k, wrong(L, { stop: 98, target: 0 }, w)?.k, wrong(of({ target: null }), { stop: 99, target: null }, w)]).toEqual(['stop', 'target', null]);
});
test('a level that is left where it is may be passed: a stop that waits for the close of its hour does not hold the target back', () => {
  const t = of({ price: 97.5, emergency: 96 }); expect(wrong(t, { stop: 98, target: 104 }, w)).toBeNull(); expect(wrong(t, { stop: 97.8, target: 104 }, w)?.k).toBe('stop');
});
test('the stop stays between the price and the emergency stop', () => {
  const t = of({ emergency: 96 }); expect(wrong(t, { stop: 96.1, target: 106 }, w)).toBeNull(); expect(wrong(t, { stop: 96, target: 106 }, w)?.why).toBe('The emergency stop at 96.00 stays where it is: the stop stands between it and the price.');
  expect(wrong(of({ side: 'short', stop: 102, target: 94, price: 99, emergency: 104 }), { stop: 105, target: 94 }, w)?.k).toBe('stop');
});
test('what it makes at a price, after the fee of both sides', () => { expect([at(of({}), 98, .2), at(of({}), 106, .2), at(of({ side: 'short' }), 102, .2)].map(v => +v.toFixed(6))).toEqual([-22, 58, -22]) });
test('two statistics: Paper as the rules ended it, and as it really ended', () => {
  const A: StatsAnswer = { since: 0, source: null, paper_from: 100, past: [[0, 50, 10, 'target']], paper: [[100, 200, -2, 'stop'], [300, 400, 5, 'target']], real: [[100, 250, 4, 'target']], moved: 1, of: 2, half: 0 };
  expect(joined(A).map(x => x.pct)).toEqual([10, -2, 5]); expect(joined(adjusted(A)).map(x => [x.pct, x.paper])).toEqual([[10, false], [4, true]]); expect(line(joined(adjusted(A))).at(-1)).toBeCloseTo(14.4, 6);
  const { real, ...same } = A; expect(adjusted(same)).toBe(same);
});
