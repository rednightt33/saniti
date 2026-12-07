// Check C1207 (2026-12-07), J02: the toolbar takes its narrowing steps by measure (src/app/toolbarFit.ts), so an intraday
// chart's timeframes and Session lines pill never push Search and Full screen past the bar's edge, and the search box gives
// way to its icon only after the labels did.
import { describe, expect, it } from 'vitest';
import { FIT_LEVELS, SEARCH_MIN, fitLevel, type BarState } from '../../src/app/toolbarFit';

/** a bar of `room` px whose controls need `need[k]` px at step k; the search box takes what is left, from 40 to 210 px */
const bar = (room: number, need: number[]) => (k: number): BarState => {
  const left = room - need[Math.min(k, need.length - 1)];
  return { over:left < 40, search:Math.max(40, Math.min(210, left)) };
};
describe('fitLevel', () => {
  it('a bar with room takes no step', () => expect(fitLevel(bar(1350, [900, 783, 750, 662, 620]))).toBe(0));
  it('the search box squeezed (D, the right panel open: 57 px at 1440) takes the first step, not an overflow', () => {
    const b = bar(1080, [1023, 906, 873, 785, 743]);                        // 57 px left: the icons-only step gives 174
    expect(b(0).over).toBe(false); expect(b(0).search).toBeLessThan(SEARCH_MIN);
    expect(fitLevel(b)).toBe(1);
  });
  it('an intraday bar (Session lines, seven timeframes) past the edge takes as many steps as it needs', () => {
    expect(fitLevel(bar(1080, [1212, 1095, 1041, 953, 911]))).toBe(3);      // 132 px over at step 0 (the checker's 1440 1H)
    expect(fitLevel(bar(956, [1212, 1095, 1041, 953, 911]))).toBe(FIT_LEVELS.length);
  });
  it('no search box shown: only the overflow counts', () => expect(fitLevel(() => ({ over:false, search:null }))).toBe(0));
});
