/* EXEC-CHART-PATTERNS F3 (the user 2026-12-17: the right edge open "pure kayak di bagian terminal"): the arithmetic of
   shared/chart-zoom.ts clampOpenRight, which dateZoom uses for its dates when a chart passes `openRight` (off by default:
   every other chart keeps its dates inside its full window, clampWin). The gestures are checked in the browser
   (tests/look/check.mjs Z steps). */
import { describe, expect, it } from 'vitest';
import { clampOpenRight, clampWin } from '../../shared/chart-zoom.ts';

describe('the open right edge', () => {
  it('moves right past the data into empty sessions, keeping its span', () => {
    expect(clampOpenRight(200, 260, -10, 400, 249)).toEqual([200, 260]);              // most of the view is the future
    const [a, b] = clampOpenRight(400, 460, -10, 400, 249); expect(b - a).toBe(60);
  });
  it('keeps at least three sessions of the data in view: its start is at most last - 3', () => {
    expect(clampOpenRight(500, 560, -10, 400, 249)).toEqual([246, 306]);
    expect(clampOpenRight(500, 560, -10, 400, 249, 5)).toEqual([244, 304]);
  });
  it('never starts before the left limit and is never wider than the widest span', () => {
    expect(clampOpenRight(-50, 10, -10, 400, 249)).toEqual([-10, 50]);
    expect(clampOpenRight(0, 900, -10, 400, 249)).toEqual([0, 400]);
  });
  it('a short series keeps its start at the left limit', () => {
    expect(clampOpenRight(3, 13, -1, 40, 2)).toEqual([-1, 9]);
  });
  it('the closed edge (every other chart) is unchanged', () => {
    expect(clampWin(8, 13, 0, 10)).toEqual([5, 10]);
  });
});
