/* What a strategy made, counted from its trades (src/report.ts; EXEC-STRATEGY-ENGINE UD1177). */
import { expect, test } from 'vitest';
import { fall, joined, line, long_, months, part, runs, spread, sums, type Done } from '../src/report.ts';

const H = 3600, D = 24 * H, T0 = Date.UTC(2026, 0, 10) / 1000, of = (pct: number[], gap = D): Done[] => pct.map((p, i) => ({ t: T0 + i * gap, end: T0 + i * gap + 5 * H, pct: p, why: p > 0 ? 'target' : 'stop', paper: false }));
test('the past and Paper are one line of trades, each knowing whose it is', () => {
  const T = joined({ since: T0, source: null, paper_from: T0 + D, past: [[T0, T0 + H, 2, 'target']], paper: [[T0 + 2 * D, T0 + 3 * D, -1, 'emergency']] });
  expect(T.map(x => [x.pct, x.why, x.paper])).toEqual([[2, 'target', false], [-1, 'emergency', true]]); expect([part(T, 'all').length, part(T, 'past')[0].pct, part(T, 'paper')[0].pct]).toEqual([2, 2, -1]);
  expect(joined({ since: null, source: null, paper_from: null, past: null, paper: [] })).toEqual([]);
});
test('the line carries the whole balance from trade to trade; one that went in while another was open had none', () => {
  expect(line(of([10, -10])).map(v => +v.toFixed(6))).toEqual([10, -1]); const over = of([10, 50, -10], 4 * H); expect(line(over).map(v => +v.toFixed(6))).toEqual([10, 10, -1]);       // the second went in an hour before the first was over
  expect(sums(over)).toMatchObject({ n: 3, good: 2, bad: 1 }); expect(+sums(over).made!.toFixed(6)).toBe(-1);
});
test('the deepest fall is from a high, the start among them', () => {
  expect(fall(of([10, -10, -10, 50]))).toBeCloseTo(-19, 6); expect(fall(of([-5, 20]))).toBeCloseTo(-5, 6); expect(fall(of([1, 2]))).toBe(0); expect(sums([]).fall).toBeNull();
});
test('a streak grows until the other side comes, and a trade that made nothing is a loss', () => {
  expect(runs(of([1, 2, -1, 0, 3]))).toEqual([1, 2, -1, -2, 1]); expect(sums(of([1, 2, -1, 0, 3]))).toMatchObject({ n: 5, won: 60, win: 2, loss: -.5, each: 1, factor: 6, good: 2, bad: 2 });
  expect(sums(of([1, 2]))).toMatchObject({ loss: null, factor: null, bad: 0 }); expect(sums([])).toMatchObject({ n: 0, won: null, win: null, each: null, made: null });
});
test('the spread holds every trade once, a loss never with a gain', () => {
  for (const v of [[-3.2, -1, 0, .5, 4.9, 12], [1, 2, 3], [-2, -2, -2], [.3], [-40, 55, 0, 0], [5, 10, 15]]) { const q = spread(of(v)); expect(q.bins.reduce((n, b) => n + b[1], 0)).toBe(v.length); for (const [a, n] of q.bins) expect(n).toBe(v.filter(x => x >= a - 1e-9 && x < a + q.st - 1e-9).length); expect(q.bins.some(b => b[0] < -1e-9 && b[0] + q.st > 1e-9)).toBe(false); expect(q.bins.length).toBeLessThanOrEqual(30) }
});
test('a month is that of Jakarta in which the trade was over, and one without a trade stands empty', () => {
  const at = (s: string, pct: number): Done => ({ t: Date.parse(s) / 1000 - H, end: Date.parse(s) / 1000, pct, why: 'time', paper: false }), M = months([at('2026-11-30T18:00:00Z', 2), at('2026-12-05T00:00:00Z', -1), at('2027-02-01T00:00:00Z', 3)]);
  expect(M).toEqual([{ m: 'Dec', y: 2026, pct: 1, n: 2 }, { m: 'Jan', y: 2027, pct: 0, n: 0 }, { m: 'Feb', y: 2027, pct: 3, n: 1 }]); expect(months([])).toEqual([]);
});
test('a length of time in the unit that reads best', () => { expect([long_(1500), long_(2 * H), long_(30 * H), long_(5.5 * D)]).toEqual(['25 min', '2.0 h', '30 h', '5.5 days']) });
