/* app/smoothNav.ts (the user 2026-12-12, the smooth navigation guide): the arithmetic of the view's glide and limits. */
import { describe, expect, it } from 'vitest';
import { NAV, chase, clampRange, unMargin, zoomRange } from '../../src/app/smoothNav';

describe('smooth navigation', () => {
  it('chases its target the same way at 60 Hz and at 144 Hz (exp(-dt/tau), real time not frames)', () => {
    let a = 0, b = 0;                                               // 250 ms: 15 frames at 60 Hz, 36 at 144 Hz
    for (let k = 0; k < 15; k++) a = chase(a, 100, 250 / 15, NAV.ZOOM_TAU);
    for (let k = 0; k < 36; k++) b = chase(b, 100, 250 / 36, NAV.ZOOM_TAU);
    expect(a).toBeCloseTo(b, 9);
    expect(a).toBeGreaterThan(95);                                  // 250 ms is more than three times tau (70 ms)
    expect(chase(5, 5, 16, NAV.ZOOM_TAU)).toBe(5);
  });

  it('zooms around the pointer: the bar under it stays where it is', () => {
    const r = { from: 100, to: 300 };
    for (const frac of [0, .25, .5, .9, 1]) for (const f of [.5, 1.18, 2]) {
      const z = zoomRange(r, frac, f);
      expect(z.from + frac * (z.to - z.from)).toBeCloseTo(r.from + frac * 200, 9);
      expect(z.to - z.from).toBeCloseTo(200 * f, 9);
    }
  });

  it('keeps the span between the narrowest zoom and the widest the bar spacing allows', () => {
    expect(clampRange({ from: 50, to: 52 }, 1000, 5000).to - clampRange({ from: 50, to: 52 }, 1000, 5000).from).toBe(NAV.MIN_SPAN);
    const wide = clampRange({ from: -5000, to: 9000 }, 1000, 3000);
    expect(wide.to - wide.from).toBe(3000);
  });

  it('never lets the data leave the screen: a few bars stay at either end', () => {
    const right = clampRange({ from: 990, to: 1090 }, 1000, 5000);
    expect(right.from).toBeLessThanOrEqual(1000 - NAV.KEEP_BARS);
    const left = clampRange({ from: -300, to: -200 }, 1000, 5000);
    expect(left.to).toBeGreaterThanOrEqual(NAV.KEEP_BARS);
    const inside = clampRange({ from: 200, to: 300 }, 1000, 5000);
    expect(inside).toEqual({ from: 200, to: 300 });                  // a view inside the data is left alone
  });

  it('holds a short history (fewer bars than the edge rule) without inverting the range', () => {
    const r = clampRange({ from: -2, to: 20 }, 3, 5000);
    expect(r.to - r.from).toBeCloseTo(22, 9);
    expect(r.from).toBeLessThanOrEqual(0);
  });

  it('returns to the auto-fit from the visible range without a jump: the range inside the pane margins', () => {
    const v = { min: 100, max: 200 }, top = .08, bottom = .22, a = unMargin(v, top, bottom);
    expect(a.min).toBeCloseTo(122, 9); expect(a.max).toBeCloseTo(192, 9);
    expect(unMargin(v, 0, 0)).toEqual(v);
  });
});
