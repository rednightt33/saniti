/* EXEC-SELECT-HOVER W4 (handoff v2 1B/1C): the pure maths of shared/chart-zoom.ts, the module every chart of the Sector and
   Market Overview pages zooms with (the gestures themselves are checked in a browser: tests/look/select_hover.mjs). */
import { describe, expect, it } from 'vitest';
import { clampWin, dateView, isFullDate, isFullWin, niceStep, scatterView, scatterWheel, stepDecimals, wheelFactor, winTicks, zoomAxis } from '../../shared/chart-zoom.ts';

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
