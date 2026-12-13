/* EXEC-SELECT-HOVER W4 (handoff v2 1B/1C): the pure maths of shared/chart-zoom.ts, the module every chart of the Sector and
   Market Overview pages zooms with (the gestures themselves are checked in a browser: tests/look/select_hover.mjs). */
import { describe, expect, it } from 'vitest';
import { chase, clampWin, dateView, SMOOTH, wheelPx, wheelZoom, isFullDate, isFullWin, niceStep, scatterBox, scatterView, scatterWheel, stepDecimals, STRETCH, wheelFactor, widen, widenWin, winTicks, zoomAxis } from '../../shared/chart-zoom.ts';

describe('niceStep and the tick labels a step needs', () => {
  it('steps of 1, 2, 2.5, 5 × 10^k', () => {
    expect(niceStep(10, 4)).toBe(2.5); expect(niceStep(100, 4)).toBe(25); expect(niceStep(7, 4)).toBe(2); expect(niceStep(0.9, 4)).toBe(0.25);
  });
  it('decimals follow the step: whole 0, a tenth 1, else 2 (2.5 -> one decimal)', () => {
    expect(stepDecimals(5)).toBe(0); expect(stepDecimals(2.5)).toBe(1); expect(stepDecimals(0.25)).toBe(2); expect(stepDecimals(0.5)).toBe(1);
  });
  it('a window\'s ticks stay inside it; at full view the chart\'s own step is kept', () => {
    const t = winTicks(-3.2, 7.9, 4);
    expect(t.out.every(v => v >= -3.2 && v <= 7.9)).toBe(true);
    expect(winTicks(0, 100, 4, 25).out).toEqual([0, 25, 50, 75, 100]);
    expect(winTicks(99.4, 100.9, 3).out.length).toBeGreaterThanOrEqual(2);     // a narrow window still reads two labels
  });
});

describe('the window: clamped inside the full one, never a filter', () => {
  it('a window past an edge is shifted back with its span; a wider one is the full window', () => {
    expect(clampWin(-2, 3, 0, 10)).toEqual([0, 5]); expect(clampWin(8, 13, 0, 10)).toEqual([5, 10]); expect(clampWin(-5, 20, 0, 10)).toEqual([0, 10]);
  });
  it('the wheel: up zooms in (x 0.84), down zooms out (x 1.18)', () => {
    expect(wheelFactor({ deltaY: -120, deltaX: 0 })).toBe(0.84); expect(wheelFactor({ deltaY: 120, deltaX: 0 })).toBe(1.18);
  });
  it('a scatter zooms both axes at the pointer: the value under the pointer stays where it is', () => {
    const F = { x0: -10, x1: 10, y0: -5, y1: 5 }, z = { ...F }, rx = 0.25, ry = 0.4;
    const before = { x: z.x0 + (z.x1 - z.x0) * rx, y: z.y1 - (z.y1 - z.y0) * ry }, w = scatterWheel(z, F, 0.84, rx, ry);
    expect(w.x1 - w.x0).toBeCloseTo(20 * 0.84); expect(w.y1 - w.y0).toBeCloseTo(10 * 0.84);
    expect(w.x0 + (w.x1 - w.x0) * rx).toBeCloseTo(before.x); expect(w.y1 - (w.y1 - w.y0) * ry).toBeCloseTo(before.y);
  });
  it('a scatter never zooms past 3 % of the full span, and stops at the full window on the way out', () => {
    const F = { x0: 0, x1: 100, y0: 0, y1: 10 }; let w = { ...F };
    for (let k = 0; k < 60; k++) w = scatterWheel(w, F, 0.84, 0.5, 0.5);
    expect(w.x1 - w.x0).toBeCloseTo(3); expect(w.y1 - w.y0).toBeCloseTo(0.3);
    for (let k = 0; k < 60; k++) w = scatterWheel(w, F, 1.18, 0.5, 0.5);
    expect(isFullWin(w, F)).toBe(true);
  });
  it('a date axis zooms at the pointer down to its minimum (4 sessions here) and back to full', () => {
    let [a, b] = zoomAxis(0, 249, 0, 249, 0.84, 0.5, 4);
    expect(b - a).toBeCloseTo(249 * 0.84);
    for (let k = 0; k < 80; k++) [a, b] = zoomAxis(a, b, 0, 249, 0.84, 0.5, 4);
    expect(b - a).toBeCloseTo(Math.max(249 * 0.03, 4));
  });
});

describe('a stored window lives per chart until the data behind it changes', () => {
  it('the same key keeps the window (a selection draws the card again), a new key resets it', () => {
    const F = { x0: 0, x1: 10, y0: 0, y1: 1 }, z = scatterView('t1', 'k1', F);
    z.x0 = 2; z.x1 = 5;
    expect(scatterView('t1', 'k1', F).x0).toBe(2);
    expect(scatterView('t1', 'k2', F).x0).toBe(0);
    expect(scatterView('t2', 'k1', F).x0).toBe(0);           // a card and its window keep their own windows
  });
  it('a date chart\'s window, its right axis included', () => {
    const F = { x0: 0, x1: 100, y0: 0, y1: 100, r0: 6500, r1: 8500 }, z = dateView('d1', 'a', F);
    expect(isFullDate(z, F)).toBe(true);
    z.r0 = 7000;
    expect(isFullDate(dateView('d1', 'a', F), F)).toBe(false);
    expect(isFullDate(dateView('d1', 'b', F), F)).toBe(true);
  });
});

/* UD188 (the user 2026-12-10: "kalau seandainya kita klik di y-axis kemudian kita klik hold kiri, kita naik turunin ... Kemana
   fitur ini?"; EXEC-UD188-PANELS C: "on every chart"; CHART_INTERACTIONS.md C4): the full window is a chart's default view,
   not the end of an axis drag; the limits are three spans beyond it either way, and the narrowest zoom stays 3 % of the
   default's span */
describe('the default view apart from the limits', () => {
  const F = { x0: -10, x1: 0, y0: 6, y1: 10 };
  it('widens each value axis three spans either way', () => {
    expect(STRETCH).toBe(3);
    expect(widen(6, 10)).toEqual([-6, 22]);
    expect(widenWin(F)).toEqual({ x0: -40, x1: 30, y0: -6, y1: 22 });
  });
  it('the wheel narrows to 3 % of the default, never of the wider limits, and widens back to the default only', () => {
    const L = widenWin(F);
    let z = { ...F };
    for (let i = 0; i < 60; i++) z = scatterWheel(z, L, 0.84, 0.5, 0.5, F);
    expect(z.x1 - z.x0).toBeCloseTo(0.3, 9); expect(z.y1 - z.y0).toBeCloseTo(0.12, 9);
    for (let i = 0; i < 60; i++) z = scatterWheel(z, L, 1.18, 0.5, 0.5, F);
    expect(z.x1 - z.x0).toBeCloseTo(10, 9); expect(z.y1 - z.y0).toBeCloseTo(4, 9);
    // an axis stretched wider than the default (an axis drag) is not narrowed by a wheel step out
    const wide = { x0: -10, x1: 0, y0: 0, y1: 16 };
    expect(scatterWheel(wide, L, 1.18, 0.5, 0.5, F).y1 - scatterWheel(wide, L, 1.18, 0.5, 0.5, F).y0).toBeCloseTo(16, 9);
  });
  it('a Ctrl box narrows to 3 % of the default too', () => {
    // zoomed to a 1-wide window, a 6 px box (0.06 wide) widens to the floor: 3 % of the default's 10, not of the limits' 70
    const P = { L: 0, R: 100, T: 0, B: 100 }, z = { x0: -1, x1: 0, y0: 7, y1: 8 }, w = scatterBox(z, widenWin(F), P, 50, 50, 56, 56, F) as { x0: number; x1: number; y0: number; y1: number };
    expect(w.x1 - w.x0).toBeCloseTo(0.3, 9); expect(w.y1 - w.y0).toBeCloseTo(0.12, 9);
  });
  it('without a default view (an older call) the full window is both, as before', () => {
    let z = { ...F };
    for (let i = 0; i < 60; i++) z = scatterWheel(z, F, 0.84, 0.5, 0.5);
    expect(z.x1 - z.x0).toBeCloseTo(0.3, 9);
    for (let i = 0; i < 60; i++) z = scatterWheel(z, F, 1.18, 0.5, 0.5);
    expect(z).toEqual(F);
  });
});

/* C15 smooth (the user 2026-12-12/13, "2A"): the wheel zooms by how far it turned, the view chases its target the same at any
   refresh rate (the glide itself is checked in a browser: tests/look/zoom_hover.mjs) */
describe('smooth: the wheel step and the chase', () => {
  it('a notch (100 px) is 18 %, a trackpad step in proportion, down zooms out, up zooms in', () => {
    expect(wheelZoom({ deltaY: 100, deltaX: 0 })).toBeCloseTo(1.18, 9);
    expect(wheelZoom({ deltaY: -100, deltaX: 0 })).toBeCloseTo(1 / 1.18, 9);
    expect(wheelZoom({ deltaY: 10, deltaX: 0 })).toBeCloseTo(Math.pow(1.18, 0.1), 9);
    expect(wheelZoom({ deltaY: 3, deltaX: 0, deltaMode: 1 })).toBeCloseTo(Math.pow(1.18, 0.48), 9);      // lines: 16 px each
    expect(wheelZoom({ deltaY: 5000, deltaX: 0 })).toBeCloseTo(Math.pow(1.18, 3), 9);                 // a burst is capped
  });
  it('a pinch (Ctrl + wheel) zooms at a capped speed', () => {
    expect(wheelZoom({ deltaY: 10, deltaX: 0, ctrlKey: true })).toBeCloseTo(Math.exp(0.1), 9);
    expect(wheelZoom({ deltaY: 400, deltaX: 0, ctrlKey: true })).toBeCloseTo(Math.exp(0.25), 9);
  });
  it('a sideways swipe or Shift + wheel moves by the pixels turned', () => {
    expect(wheelPx({ deltaY: 0, deltaX: 40 })).toBe(40);
    expect(wheelPx({ deltaY: 120, deltaX: 0, shiftKey: true })).toBe(120);
    expect(wheelPx({ deltaY: 2, deltaX: 0, deltaMode: 1, shiftKey: true })).toBe(32);
  });
  it('the chase reaches the same point after the same time at 60 Hz and at 144 Hz', () => {
    let a = 0, b = 0;
    for (let k = 0; k < 15; k++) a = chase(a, 1, 250 / 15);
    for (let k = 0; k < 36; k++) b = chase(b, 1, 250 / 36);
    expect(a).toBeCloseTo(b, 9); expect(a).toBeGreaterThan(0.95);
    expect(SMOOTH.TAU).toBe(70); expect(SMOOTH.FRICTION).toBe(4.5);
  });
});
