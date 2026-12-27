/* ERRORS M1411: labels on one edge, whole, inside the pane and clear of each other (src/data/labelStack.ts). */
import { describe, expect, it } from 'vitest';
import { stackLabels } from '../../src/data/labelStack';
const S = (ys: number[], h: number, gap = 18, rank = (i: number) => -i) => stackLabels(ys.map((y, i) => ({ y, rank:rank(i) })), h, gap);
const clear = (o: (number | null)[], h: number, gap = 18) => { const v = o.filter((x): x is number => x !== null).sort((a, b) => a - b);
  for (const x of v) { expect(x).toBeGreaterThanOrEqual(gap / 2 - 1e-9); expect(x).toBeLessThanOrEqual(h - gap / 2 + 1e-9) } for (let i = 1; i < v.length; i++) expect(v[i] - v[i - 1]).toBeGreaterThanOrEqual(gap - 1e-9) };

describe('labels on one edge', () => {
  it('labels with room stay where they are', () => expect(S([20, 60, 90], 120)).toEqual([20, 60, 90]));
  it('two that meet part evenly around their middle', () => expect(S([50, 54], 120)).toEqual([43, 61]));
  it('a stack at the bottom goes up, never out of the pane (Broker Inventory, five brokers near the low)', () => { const o = S([60, 88, 92, 96, 99], 105); clear(o, 105); expect(o.filter(x => x !== null).length).toBe(5) });
  it('more labels than room: the highest ranks stay', () => { const o = S([5, 10, 15, 20, 25, 30], 74); clear(o, 74); expect(o.map(x => x !== null)).toEqual([true, true, true, true, false, false]) });
  it('the order of the values is the order of the labels', () => { const o = S([40, 41, 39, 42], 200) as number[]; expect([2, 0, 1, 3].map(i => o[i])).toEqual([...o].sort((a, b) => a - b)) });
  it('any set of heights in any pane', () => { let x = 5; const r = () => (x = (x * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 400; k++) { const h = 20 + r() * 300, n = 1 + Math.floor(r() * 9), ys = Array.from({ length:n }, () => r() * h * 1.4 - h * .2), o = S(ys, h); clear(o, Math.max(h, 18)); expect(o.filter(v => v !== null).length).toBe(Math.min(n, Math.max(1, Math.floor(h / 18)))) } });
  it('no label, no answer', () => { expect(S([], 100)).toEqual([]); expect(S([NaN], 100)).toEqual([null]) });
});
