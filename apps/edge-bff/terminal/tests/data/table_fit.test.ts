// EXEC-UD188-PANELS, UI_TABLES_LAYOUT.md (the user 2026-12-10: equal column gaps, whole rows, no blank space): the arithmetic of
// shared/table-fit.ts. The rendered result is measured by the Terminal look check (look_check11.mjs, the UD188 steps).
import { describe, expect, it } from 'vitest';
import { evenCols, evenGaps, fillOf, gapExtras, LAYOUT_STEP, median, onGrid, rowFit, shareHeights } from '../../../shared/table-fit';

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
    expect(Number.isInteger(f.k)).toBe(true); expect(f.rh).toBeGreaterThanOrEqual(24); expect(f.rh).toBeLessThanOrEqual(36);
    // EXEC-TERMINAL-REFINE R28: the stretched row is on the layout's 1/64 px grid, so k of them add up to the height given
    // and never more (a list cut to k times an off-grid height showed a sliver of the next row); the room left is under a pixel
    expect(Number.isInteger(f.rh / LAYOUT_STEP)).toBe(true);
    expect(f.height).toBeCloseTo(26 + f.k * f.rh, 9); expect(f.height).toBeLessThanOrEqual(200); expect(200 - f.height).toBeLessThan(f.k * LAYOUT_STEP + 1e-9);
    // three rows in a tall box: 1.5x and no more (a short list does not stretch to absurd rows)
    const s = rowFit(400, 26, 24, 3); expect(s.k).toBe(3); expect(s.rh).toBe(36);
  });
  it('R28: a border-collapse table: the first row holds half the header border; a list fitted to its rows counts it', () => {
    // the header 21.5 px (half of its 1 px bottom border), the first row 26.5, the others 26 (Chromium, measured 2026-12-16):
    // a box exactly as tall as five rows shows five, natural, not four stretched (offsetHeight read 22 and 27: one row too few)
    const f = rowFit(21.5 + 0.5 + 26 * 5, 21.5, 26, 20, 0.5);
    expect(f.k).toBe(5); expect(f.rh).toBe(26); expect(f.height).toBe(152);
    // a taller box: the rows grow, the first one's half border inside its height
    const g = rowFit(300, 21.5, 26, 20, 0.5);
    expect(g.k).toBe(10); expect(g.rh).toBe(onGrid((300 - 21.5) / 10)); expect(g.height).toBeLessThanOrEqual(300);
    // a stretch smaller than the first row's own extra keeps the rows natural
    const h = rowFit(21.5 + 0.5 + 26 * 5 + 1, 21.5, 26, 20, 0.5); expect(h.rh).toBe(26); expect(h.height).toBe(152);
  });
  it('R28: 1.5x of a row on the grid stays on the grid', () => {
    const r = 37.109375, f = rowFit(1000, 30, r, 3);
    expect(f.rh).toBeLessThanOrEqual(r * 1.5); expect(Number.isInteger(f.rh / LAYOUT_STEP)).toBe(true);
  });
  it('two lists share a height: each its need when it is short, the long one the rest', () => {
    expect(shareHeights([100, 500], 400)).toEqual([100, 300]);
    expect(shareHeights([400, 500], 400)).toEqual([200, 200]);
    const h = shareHeights([100, 120], 400); expect(h[0] + h[1]).toBeCloseTo(400, 9);
  });
});

describe('the typical row (UD188)', () => {
  it('takes the true median: between the two middle widths when half the rows are one width and half another', () => {
    expect(median([46.1, 53.9, 46.1, 53.9])).toBe(50);
    expect(median([3, 1, 2])).toBe(2);
    expect(median([])).toBe(0);
  });
  it('then no row of a half-and-half column is off by a whole character: the gaps differ by half of it', () => {
    // the Foreign x Domestic window: Domestic half 6, half 7 characters (46.1 / 53.9 px), Verdict alike
    const med = [38.8, 53.9, median([46.1, 53.9]), median([46.1, 53.9])], max = [41.5, 53.9, 53.9, 53.9];
    const x = gapExtras(med, max, 122.8), w = [51.5, 69.9, 69.9, 69.9].map((b, c) => b + x[c]);
    // text to text: column 0 is left-aligned (2 px in, 8 px out), the others right-aligned (8 px each side), so a gap into a
    // right-aligned column c is its width less its text; the gap after column 0 adds column 0's own slack
    const typical = [(w[0] - 10 - med[0]) + 8 + (w[1] - 8 - med[1]) - 8 + 8, w[2] - med[2], w[3] - med[3]];
    expect(Math.max(...typical) - Math.min(...typical)).toBeLessThan(0.01);
    for (const tw of [46.1, 53.9]) expect(Math.abs((w[2] - tw) - typical[1])).toBeCloseTo(3.9, 6);   // half a character, not 7.8
  });
});

/* EXEC-REFINE-23DEC UD540 A (the user 2026-12-24: "3A", the picture "Jarak rata"): one rule for columns that read from the left,
   the middle and the right in any order (Corporate Actions, the Watchlist, the Pattern Scan, the Terminal's broker tables) */
describe('equal gaps for any mix of left, centred and right columns (UD540 A)', () => {
  const sides = ['l', 'l', 'l', 'r', 'r', 'l', 'c', 'c', 'l'] as const;
  const max = [124, 140, 70, 82, 107, 71, 42, 42, 159], med = [124, 96, 57, 47, 107, 58, 41, 41, 109];
  const cols = sides.map((side, i) => ({ side, max: max[i], med: med[i] }));
  /** the empty room between two neighbours of a typical row, from the widths and the paddings the cells are given */
  const seen = (g: ReturnType<typeof evenGaps>) => { const at = g.w.map((_, i) => g.w.slice(0, i).reduce((a, b) => a + b, 0));
    const box = cols.map((c, i) => { const l = at[i] + g.pl[i], r = at[i] + g.w[i] - g.pr[i]; return c.side === 'l' ? [l, l + c.med] : c.side === 'r' ? [r - c.med, r] : [(l + r - c.med) / 2, (l + r + c.med) / 2] });
    return box.slice(1).map((b, i) => b[0] - box[i][1]) };
  it('at the width it asks for, every gap is the same, and the widths fill the table', () => {
    const { need } = evenGaps(cols, 0), g = evenGaps(cols, need), x = seen(g);
    expect(Math.max(...x) - Math.min(...x)).toBeLessThan(1e-6);
    expect(g.w.reduce((a, b) => a + b, 0)).toBeCloseTo(need, 6);
    // wider: still the same
    const y = seen(evenGaps(cols, need + 300)); expect(Math.max(...y) - Math.min(...y)).toBeLessThan(1e-6); expect(y[0]).toBeGreaterThan(x[0]);
  });
  it('narrower, the narrowest gaps take the room first; no text is ever cut and the table is never under its least width', () => {
    const { least, need } = evenGaps(cols, 0), g = evenGaps(cols, (least + need) / 2), x = seen(g), b = seen(evenGaps(cols, 0)), low = Math.min(...x);
    x.forEach((v, i) => expect(v > low + 1e-6 ? Math.abs(v - b[i]) < 1e-6 : true).toBe(true));   // a wider one took nothing
    for (const W of [0, 300, least]) { const z = evenGaps(cols, W); expect(z.w.reduce((a, q) => a + q, 0)).toBeCloseTo(least, 6); z.w.forEach((w, i) => expect(w - z.pl[i] - z.pr[i]).toBeCloseTo(max[i], 6)) }
  });
  it('the room between two columns is what one row needs, not the widest texts of two different rows', () => {
    // the widest figure stands beside a short date, the longest date beside a short figure
    const q = evenCols([[70, 47], [57, 82], [57, 47]], [55, 40], ['l', 'r']);
    expect(q.cols.map(c => c.max)).toEqual([70, 82]);
    expect(q.room).toEqual([0]);                                           // 13 px of the date's own slack are already there
    expect(evenCols([[70, 82]], [55, 40], ['l', 'r']).room).toEqual([8]);  // in one row: 8 px between them
  });
  it('a column that takes what the others leave (UD988): the gaps stand at the width asked for, one with a long text keeps what it needs, and the table is as wide as its box', () => {
    for (const col of [2, 5]) { const W = 1500, F = fillOf(cols, col, 20, W), full = cols.map((c, i) => (i === col ? { ...c, max: F, med: F } : c)), g = evenGaps(full, W), base = evenGaps(full, 0).gap; expect(F).toBeGreaterThan(100);
      expect(Math.abs(g.w.reduce((a, b) => a + b, 0) - W)).toBeLessThan(1); g.gap.forEach((v, i) => expect(Math.abs(v - Math.max(20, base[i]))).toBeLessThan(1)) }
  });
  it('a sort mark keeps its room after a head (T9): never less before the border', () => {
    const g = evenGaps(cols, 0, { room: Array(8).fill(20), after: 17 });
    g.pr.slice(0, -1).forEach(v => expect(v).toBeGreaterThanOrEqual(17));
  });
  it('a name that gives way counts as shown', () => {
    expect(evenCols([[300, 10], [90, 10]], [40, 20], ['l', 'r'], [160]).cols[0]).toEqual({ side: 'l', med: 125, max: 160 });
  });
});
