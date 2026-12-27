/* The check of 2026-12-24 (agents_20261224-all-r1, area 9; ERRORS M1107). */
import { describe, expect, it } from 'vitest';
import { strictest } from '../src/api/adapt.ts';
import { histogram } from '../src/results/svg.ts';

describe('the deflated Sharpe the page shows (the user\'s K6 a: the stricter)', () => {
  const res = (line: number | null, own: number | null, days: number | null = 90) => ({ meta:{ trials:{ prior:0, this_run:1, total:1, variants:1, owner:days === null ? null : { total:1213, days } } },
    robustness:{ deflated:{ sr0:.1, dsr:line, trials:1, sharpe_variance_from:'sample' }, deflated_owner:own === null && days === null ? null : { sr0:.9, dsr:own, trials:1213, sharpe_variance_from:'trials' } } }) as any;
  it('is the owner\'s when that is lower, else the strategy\'s own', () => {
    expect(strictest(res(.42, .00001))).toEqual({ sr0:.9, dsr:.00001, trials:1213, owner:90 });
    expect(strictest(res(.42, .6))).toEqual({ sr0:.1, dsr:.42, trials:1, owner:null });
    expect(strictest(res(.42, null, null))).toEqual({ sr0:.1, dsr:.42, trials:1, owner:null });
    expect(strictest(res(null, .3))).toMatchObject({ dsr:.3, owner:90 });
  });
});
describe('a histogram\'s count axis', () => {
  const ticks = (vals: number[]) => [...histogram(vals, { bins:4 }).matchAll(/data-ax="yl?"[^>]*>(\d+)</g)].map(m => +m[1]);
  it('has whole steps, none twice', () => {
    for (const n of [1, 2, 3, 5, 9, 41]) { const t = ticks([...Array(n).fill(0), 1]); expect(new Set(t).size, String(n)).toBe(t.length); expect(t.length).toBeGreaterThan(1); expect(Math.max(...t)).toBeGreaterThanOrEqual(n) }
  });
});
