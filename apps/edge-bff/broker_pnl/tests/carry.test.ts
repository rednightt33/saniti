/* EXEC-REFINE-17DEC RF3 (the user 2026-12-17: "Ketika saya alt B series lain, maka auto zoom ke series tersebut, yang saya
   butuhkan tidak auto zoom"; UD400 "1B"): a chart's view read by its dates before an Alt+B pick lands on the same dates in
   the chart of the new period (src/carry.ts; lw.ts lwCarry). The gesture is checked in the browser (tests/look/check.mjs
   W5, the stock window; F8, the page's Close and avg cost card, which frames the new period instead since UD423 "B"). */
import { describe, expect, it } from 'vitest';
import { carriedRange, viewDates } from '../src/carry.ts';

const D = Array.from({ length: 300 }, (_, i) => new Date(Date.UTC(2026, 0, 1) + i * 86400000).toISOString().slice(0, 10));

describe('a view carried over a new period', () => {
  it('a chart of the whole history (off 0): the same logical range, whatever the new period', () => {
    const v = { from: 180.5, to: 243.4 }, at = viewDates(D, v, 0)!;
    expect(at).toEqual({ a: D[180], fa: 0.5, b: D[243], fb: expect.closeTo(0.4, 9) });
    const r = carriedRange(D, at, 0)!;
    expect(r.from).toBeCloseTo(180.5, 9); expect(r.to).toBeCloseTo(243.4, 9);
  });
  it('a chart of its period alone: the same dates sit at the logical index of the new period (the new start moves them)', () => {
    // the old period starts at session 200; the view covers sessions 190.5 .. 262 (its logical -9.5 .. 62)
    const at = viewDates(D, { from: -9.5, to: 62 }, 200)!;
    expect(at.a).toBe(D[190]); expect(at.b).toBe(D[262]);
    // the Alt+B pick starts the new period at session 230: the same dates are its logical -39.5 .. 32
    const r = carriedRange(D, at, 230)!;
    expect(r.from).toBeCloseTo(-39.5, 9); expect(r.to).toBeCloseTo(32, 9);
  });
  it('a view past the last session keeps how far past it (the right offset), and before the first how far before', () => {
    const at = viewDates(D, { from: -3, to: 305.5 }, 0)!;
    expect(at).toEqual({ a: D[0], fa: -3, b: D[299], fb: 6.5 });
    expect(carriedRange(D, at, 0)).toEqual({ from: -3, to: 305.5 });
  });
  it('dates the new chart does not hold give no range (the chart opens on its default view); no dates, no view', () => {
    expect(carriedRange(D.slice(100), { a: D[10], fa: 0, b: D[200], fb: 0 }, 0)).toBeNull();
    expect(viewDates([], { from: 0, to: 1 }, 0)).toBeNull();
  });
});
