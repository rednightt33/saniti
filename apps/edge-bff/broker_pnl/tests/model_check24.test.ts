/* The check of 2026-12-24 (agents_20261224-all-r1, area 6; ERRORS M1100). */
import { afterEach, describe, expect, it } from 'vitest';
import * as M from '../src/model.ts';

describe('the inventory stack', () => {
  const pos = (key: string, inv: number, s: number[]) => ({ key, inv, invS: Float64Array.from(s) }) as unknown as M.Pos;
  it('counts who sold out before the end: the height is what was held at each session', () => {
    const ps = [pos('CC-F', 0, [239, 120, 0]), pos('AK-D', 10, [10, 10, 10]), pos('YP-D', 0, [0, 0, 0]), pos('XL-D', 0, [0, 5, 0])];
    expect(M.invGone(ps).map(p => p.key)).toEqual(['CC-F', 'XL-D']);
    const { hold, rest } = M.invLayers(ps, { n: 1 }); expect([hold.length, rest.length]).toEqual([1, 0]);
  });
});
describe('a date of another year', () => {
  afterEach(() => M.dataYear(null));
  it('is written with its year; the data\'s own year is not', () => {
    M.dataYear('2026-12-23');
    expect([M.fD('2025-10-01'), M.fD('2026-11-28'), M.fDY('2025-10-01'), M.fDY('2026-11-28')]).toEqual(['1 Oct 2025', '28 Nov', '1 Oct 2025', '28 Nov 2026']);
    M.dataYear(null); expect(M.fD('2025-10-01')).toBe('1 Oct');
  });
});
