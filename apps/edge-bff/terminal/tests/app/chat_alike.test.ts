/* The periods like the one picked (shared/alike.ts, EXEC UD1034), on invented figures. */
import { describe, expect, it } from 'vitest';
import { BEFORE, MOST, alike, type Figure } from '../../../shared/alike';
/** a wave whose ups and downs grow, and one of its own length */
const wave = (N: number, len: number, up = (i: number) => 1): number[] => Array.from({ length: N }, (_, i) => 50 + 20 * up(i) * Math.sin(2 * Math.PI * i / len));
const f = (name: string, v: (number | null)[], more: Partial<Figure> = {}): Figure => ({ name, v, ...more });

describe('periods like the one picked', () => {
  it('a wave that comes back is found where it does, the closest first, as long as the picked one and over none of its candles', () => {
    const a = alike([f('A', wave(400, 40))], 200, 209, 400)!; expect(a.near.slice(0, 9).map(p => p.from % 40)).toEqual(Array(9).fill(0)); expect(a.near.every(p => p.to - p.from === 9 && Math.abs(p.from - 200) >= 10 && p.far <= 1)).toBe(true);
    expect(a.near.length).toBeLessThanOrEqual(MOST); const xs = a.near.map(p => p.from).sort((x, y) => x - y); expect(xs.every((x, k) => !k || x - xs[k - 1] >= 10)).toBe(true); expect(a.next).toBeNull(); expect(a.near.map(p => p.far)).toEqual([...a.near.map(p => p.far)].sort((x, y) => x - y));
  });
  it('every figure has to be near: with a second wave of another length only the times both come back', () => {
    const one = alike([f('A', wave(400, 40))], 200, 209, 400)!, two = alike([f('A', wave(400, 40)), f('B', wave(400, 56))], 200, 209, 400)!; expect(two.near.length).toBeLessThan(one.near.length); const at = (len: number, i: number) => 50 + 20 * Math.sin(2 * Math.PI * i / len), avg = (len: number, i: number) => Array.from({ length: 10 }, (_, k) => at(len, i + k)).reduce((s, x) => s + x, 0) / 10; for (const p of two.near) for (const len of [40, 56]) expect(Math.abs(avg(len, p.from) - avg(len, 200))).toBeLessThan(.7 * 15);
  });
  it('none is near: the closest is told with the figure that parts them, and none is called alike', () => {
    const v = [...wave(200, 40), ...Array.from({ length: 20 }, (_, i) => 200 + 9 * i)], a = alike([f('A', v)], 205, 214, 220)!; expect(a.near).toEqual([]); expect(a.next!.far).toBeGreaterThan(1); expect(a.next!.at[0]).toBe(0);
  });
  it('figures that begin later: looked through from there on, and which one it is', () => {
    const late = wave(400, 40).map((x, i) => i < 120 ? null : x), a = alike([f('A', wave(400, 40)), f('B', late)], 200, 209, 400)!; expect(a.since).toBeGreaterThanOrEqual(117); expect(a.since).toBeLessThanOrEqual(120); expect(a.late).toBe(1); expect(a.near.every(p => p.from >= a.since)).toBe(true);
    expect(alike([f('B', late)], 20, 29, 400)).toBeNull(); expect(alike([], 20, 29, 400)).toBeNull();
  });
  it('a running total is told by its way alone, the price by its change in the period, the volume beside the sixty candles before', () => {
    const total = Array.from({ length: 300 }, (_, i) => i * 100 + 40 * Math.sin(i / 5)), whole = alike([f('T', total)], 150, 159, 300)!, way = alike([f('T', total, { way: true })], 150, 159, 300)!; expect(way.near.length).toBeGreaterThan(whole.near.length);
    const price = wave(400, 40).map((x, i) => x * (i < 200 ? 1 : 10)), p = alike([f('Price', price, { own: 'price' })], 240, 249, 400)!; expect(p.near.some(x => x.from < 190)).toBe(true); expect(p.figs[0][0]).toBeCloseTo(price.slice(240, 250).reduce((s, x) => s + (x / price[239] - 1) * 100, 0) / 10, 9);
    const vol = alike([f('Volume', Array(200).fill(500), { own: 'volume' })], 100, 109, 200)!; expect(vol.figs[0]).toEqual([1, 0]); expect(vol.since).toBe(BEFORE); expect(vol.near.length).toBeGreaterThan(5);
  });
});
