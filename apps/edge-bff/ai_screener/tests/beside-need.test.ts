/* What only the chart has of the days looked for (src/beside-need.ts, ERRORS M1722): the series the service sends, read on the chart's own candles, and the four numbers a figure is compared by. */
import { describe, expect, it } from 'vitest';
import { chartHas, type Need } from '../src/beside-need.ts';
import type { ChartData, DaysRead } from '../src/over-days.ts';

const N = 60, dates = Array.from({ length: N }, (_, k) => new Date(Date.UTC(2026, 0, 1) + k * 864e5).toISOString().slice(0, 10)), c = dates.map((_, k) => 100 + 10 * Math.sin(k / 4) + k / 10), x = { dates, o: c, h: c, l: c, c, v: c.map(() => 1000) } as unknown as ChartData, O = { overChart: (r: DaysRead) => ({ on: c.map((v, k) => ({ k, v: { [r.conds[0].id]: v } })), from: 0, to: N - 1 }) } as never /* every candle's figure: the reading itself is apps/screener-table/tests/listed.test.ts's */;
const need = (from: string, to: string, n: number): Need => ({ ask: {}, from, to, n, read: { tf: 'daily', logic: 'all', need: 1, parts: [[0]], classes: {}, conds: [{ id: 'f2', br: '', def: { key: 'p', group: 'tech', kind: 'num', ref: { kind: 'price', field: 'close' } }, how: { kind: 'number', op: 'gt', v: 0, v2: null, n: 1, sh: 0, scale: 1 } }] } as unknown as DaysRead });
const mean = (v: number[]) => v.reduce((s, y) => s + y, 0) / v.length, two = (v: number[]) => { const q = Math.max(1, Math.floor(v.length / 4)); return [mean(v), mean(v.slice(-q)) - mean(v.slice(0, q))] }, sd = (v: number[]) => { const m = mean(v); return Math.sqrt(mean(v.map(y => (y - m) ** 2))) };
describe('the figures of days only the chart has', () => {
  it('their average, where they went and what is usual of both, counted by hand; the newest candles of the days where fewer are compared', () => {
    const all = (n: number) => Array.from({ length: N - n + 1 }, (_, k) => two(c.slice(k, k + n))), by = (z: number, n: number) => [...two(c.slice(z - n + 1, z + 1)), sd(all(n).map(t => t[0])), sd(all(n).map(t => t[1]))];
    for (const [a, z, n] of [[20, 27, 8], [20, 27, 4], [30, 30, 1]]) { const got = chartHas(need(dates[a], dates[z], n), x, O).f2, want = by(z, n); expect(got).toHaveLength(4); got.forEach((y, k) => expect(y).toBeCloseTo(want[k], 3)) }
  });
  it('days before the chart begins, or none of its candles: nothing is sent', () => { expect(chartHas(need('2025-01-01', '2025-01-03', 1), x, O)).toEqual({}); expect(chartHas(need(dates[0], dates[1], 8), x, O)).toEqual({}) });
});
