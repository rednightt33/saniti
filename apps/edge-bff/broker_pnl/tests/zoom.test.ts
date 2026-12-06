/* The box zoom of Depth vs size (the user 2026-12-06: "ctrl + klik kiri hold akan buat kotak semi transparan di scatter ...
   untuk zoom in di area tersebut"): the shared module's scatterBox (apps/edge-bff/shared/chart-zoom.ts), which turns the
   box into the chart's window. The gesture itself (Ctrl/⌘ + drag, the box drawn, Reset zoom) is checked in the browser
   (tests/look/check.mjs, step Z). */
import { describe, expect, it } from 'vitest';
import { scatterBox, type Win } from '../../shared/chart-zoom.ts';

const P = { L: 50, R: 450, T: 10, B: 310 };          // a plot 400 px wide, 300 px high
const F: Win = { x0: -50, x1: 0, y0: 6, y1: 12 };    // the full window: x in %, y in log10 Rp

describe('a box becomes the window it covers', () => {
  it('the box\'s corners, in either drag direction, map to the values under them', () => {
    const w = scatterBox(F, F, P, 150, 60, 350, 210) as Win;                    // x 25%..75%, y from the top 1/6..2/3
    expect(w.x0).toBeCloseTo(-37.5, 9); expect(w.x1).toBeCloseTo(-12.5, 9);
    expect(w.y1).toBeCloseTo(11, 9); expect(w.y0).toBeCloseTo(8, 9);
    expect(scatterBox(F, F, P, 350, 210, 150, 60)).toEqual(w);
  });
  it('a box inside a zoomed window maps through that window', () => {
    const z: Win = { x0: -40, x1: -20, y0: 8, y1: 10 };
    const w = scatterBox(z, F, P, 50, 10, 250, 160) as Win;                     // the window's left half, upper half
    expect(w.x0).toBeCloseTo(-40, 9); expect(w.x1).toBeCloseTo(-30, 9); expect(w.y0).toBeCloseTo(9, 9); expect(w.y1).toBeCloseTo(10, 9);
  });
  it('a box past the plot is cut to it; a box under 6 px on a side is a click, not a zoom', () => {
    const w = scatterBox(F, F, P, 0, 0, 250, 160) as Win;
    expect(w.x0).toBeCloseTo(-50, 9); expect(w.y1).toBeCloseTo(12, 9);
    expect(scatterBox(F, F, P, 100, 100, 104, 200)).toBeNull();
    expect(scatterBox(F, F, P, 100, 100, 200, 103)).toBeNull();
  });
  it('the window is at least 3 % of the full span on each axis (the wheel\'s floor) and stays inside the full window', () => {
    const w = scatterBox(F, F, P, 440, 300, 449, 309) as Win;                   // a 9 px box at the corner
    expect(w.x1 - w.x0).toBeCloseTo(1.5, 9); expect(w.y1 - w.y0).toBeCloseTo(0.18, 9);
    expect(w.x1).toBeLessThanOrEqual(0); expect(w.y0).toBeGreaterThanOrEqual(6);
  });
});
