/* ERRORS M1474: the dates a period is written with: its end is no later than the data, and a day of another year says its year */
import { describe, expect, it } from 'vitest';
import { trailDays } from '../../src/app/fdMap';
import { endWithin } from '../../src/app/flowIndicators';

describe('the words of a period', () => {
  it('a view that ends a day after the broker data is written with the last broker day', () => {
    expect(endWithin('2026-12-23', '2026-12-22')).toBe('2026-12-22');
    expect(endWithin('2026-12-23', '2026-12-23')).toBe('2026-12-23');
    expect(endWithin('2026-10-30', '2026-12-23')).toBe('2026-10-30');          // the person looks at October
    expect(endWithin('2026-12-23', '')).toBe('2026-12-23');                    // the broker data is still loading
  });
  it('the Foreign x Domestic trail writes the year when it crosses one', () => {
    const T = ['2023-04-28', '2023-05-05', '2026-12-23'].map(d => ({ d })), day = trailDays(T);
    expect(T.map(p => day(p.d))).toEqual(['28 Apr 23', '05 May 23', '23 Dec 26']);
    const one = [{ d:'2026-09-01' }, { d:'2026-12-23' }], same = trailDays(one);
    expect(one.map(p => same(p.d))).toEqual(['01 Sep', '23 Dec']);
    expect(trailDays([])('2026-01-02')).toBe('02 Jan');
  });
});
