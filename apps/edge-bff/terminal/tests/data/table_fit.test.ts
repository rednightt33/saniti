// EXEC-UD188-PANELS, UI_TABLES_LAYOUT.md (the user 2026-12-10: equal column gaps, whole rows, no blank space): the arithmetic of
// shared/table-fit.ts. The rendered result is measured by the Terminal look check (look_check11.mjs, the UD188 steps).
import { describe, expect, it } from 'vitest';
import { gapExtras, rowFit, shareHeights } from '../../../shared/table-fit';

describe('equal gaps between the columns of a typical row', () => {
  const gaps = (med: number[], max: number[], free: number) => {
    const e = gapExtras(med, max, free), d = max.map((m, c) => m - med[c]);
    return [...Array(med.length - 1)].map((_, c) => (c === 0 ? d[0] : 0) + d[c + 1] + e[c + 1]);
  };
  it('a name column and two figure columns: the free width evens the two gaps out', () => {
    // a short name (KZ) under a wider header, a short figure under a wide one: the gaps of the median row are equal
    const g = gaps([20, 50, 30], [45, 80, 40], 130);
    expect(Math.abs(g[0] - g[1])).toBeLessThan(1e-9);
  });
  it('every pixel of the free width is used, never more, never a negative extra', () => {
    for (const free of [0, 10, 57, 300]) { const e = gapExtras([10, 40, 20, 30], [30, 60, 25, 45], free);
      expect(e.every(x => x >= 0)).toBe(true); expect(e.reduce((a, b) => a + b, 0)).toBeCloseTo(Math.max(0, free), 9) }
  });
  it('slack larger than the free width: the gaps stay as even as the width allows, the rest to the last column', () => {
    const e = gapExtras([10, 10, 10], [80, 10, 10], 20);
    expect(e[0]).toBe(0); expect(e[1]).toBe(0); expect(e[2]).toBe(20);
  });
  it('two columns: all the free width between them', () => {
    expect(gapExtras([10, 20], [15, 30], 40)).toEqual([0, 40]);
  });
});

describe('whole rows and lists that fill a height', () => {
  it('a list shows whole rows only, stretched to fill its height, at most 1.5x', () => {
    const f = rowFit(200, 26, 24, 14);
    expect(Number.isInteger(f.k)).toBe(true); expect(f.height).toBeCloseTo(200, 9); expect(f.rh).toBeGreaterThanOrEqual(24); expect(f.rh).toBeLessThanOrEqual(36);
    // three rows in a tall box: 1.5x and no more (a short list does not stretch to absurd rows)
    const s = rowFit(400, 26, 24, 3); expect(s.k).toBe(3); expect(s.rh).toBe(36);
  });
  it('two lists share a height: each its need when it is short, the long one the rest', () => {
    expect(shareHeights([100, 500], 400)).toEqual([100, 300]);
    expect(shareHeights([400, 500], 400)).toEqual([200, 200]);
    const h = shareHeights([100, 120], 400); expect(h[0] + h[1]).toBeCloseTo(400, 9);
  });
});
