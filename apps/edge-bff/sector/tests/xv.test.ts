/* EXEC-SECTOR-WINDOWS: the arithmetic the expand windows share (DOM-free): a sector basket and each stock's contribution
   (SECTOR_FORMULAS.md section 3), labels that never overlap a chart's own names, and the equal gaps of a table whose text
   columns read from the left and whose figures read from the right (UI_TABLES_LAYOUT T1). */
import { describe, expect, it } from 'vitest';
import * as M from '../src/model.ts';
import { gapExtrasLR } from '../src/xv.ts';
import type { StocksFile } from '../src/types.ts';

const dates = ['2026-11-10', '2026-11-11', '2026-11-12'];
const file = (weight?: (number | null)[][]): StocksFile => ({ schema: 1, sector: 'X', dates, ticker: ['AAA', 'BBB', 'CCC'],
  close: [[100, 102, 104], [50, 50, 49], [10, 10.5, 10.1]], ...(weight ? { weight } : {}) } as unknown as StocksFile);

describe('the basket of a window (SW1 A)', () => {
  it('weights each stock by its share at the start of the view, renormalised, and the contributions add up to the basket', () => {
    const b = M.basket(file([[50, 50, 50], [30, 30, 30], [20, 20, 20]]), dates, 0, 2);
    expect(b.from).toBe('history');
    expect(b.rows.get('AAA')!.c).toBeCloseTo(0.5 * 4, 9);            // 50 % x +4 %
    expect(b.rows.get('BBB')!.c).toBeCloseTo(0.3 * -2, 9);           // 30 % x -2 %
    expect(b.rows.get('CCC')!.c).toBeCloseTo(0.2 * 1, 9);            // 20 % x +1 %
    expect(b.ret).toBeCloseTo(1.6, 9);
    expect([...b.rows.values()].reduce((s, r) => s + r.c, 0)).toBeCloseTo(b.ret as number, 9);
  });
  it('leaves out a stock without a weight or a close at either end and shares the rest out again', () => {
    const b = M.basket(file([[50, 50, 50], [null, 30, 30], [20, 20, 20]]), dates, 0, 2);
    expect(b.rows.has('BBB')).toBe(false);
    expect(b.rows.get('AAA')!.s).toBeCloseTo((50 / 70) * 100, 9);
  });
  it('takes the day file\'s weights when the file has no history, and says so', () => {
    const b = M.basket(file(), dates, 0, 2, t => ({ AAA: 1, BBB: 1, CCC: 2 } as Record<string, number>)[t]);
    expect(b.from).toBe('day');
    expect(b.rows.get('CCC')!.s).toBeCloseTo(50, 9);
  });
});

describe('labels never overlap a chart\'s own names (C10)', () => {
  it('a label that would sit on a quadrant name moves to a free place, a chosen one still shows', () => {
    const fixed = [{ x0: 80, y0: 0, x1: 200, y1: 20 }];
    const out = M.placeLabels([{ x: 100, y: 10, r: 4, text: 'AAAA', strong: false, w: 30 }], { x0: 0, y0: 0, x1: 200, y1: 200 }, fixed);
    for (const l of out) expect(l.y - 10 >= 20 || l.x + 30 <= 80).toBe(true);
  });
});

describe('equal gaps (UI_TABLES_LAYOUT T1) with text columns on the left and figures on the right', () => {
  const gaps = (w: number[], med: number[], left: boolean[], ex: number[]) => w.slice(0, -1).map((_, g) => (left[g] ? w[g] + ex[g] - med[g] : 0) + (!left[g + 1] ? w[g + 1] + ex[g + 1] - med[g + 1] : 0));
  it('spreads the free width so that every gap a column can widen ends equal', () => {
    const w = [150, 90, 70, 70, 70], med = [120, 80, 40, 50, 30], left = [true, true, false, false, false];
    const ex = gapExtrasLR(w, med, left, 120), g = gaps(w, med, left, ex);
    expect(ex.reduce((a, b) => a + b, 0)).toBeCloseTo(120, 6);
    expect(Math.max(...g) - Math.min(...g)).toBeLessThanOrEqual(1);
  });
  it('a gap no column can widen (a figure, then a text) keeps its padding; the others still even out', () => {
    const w = [150, 70, 110, 70], med = [100, 40, 90, 30], left = [true, false, true, false];
    const ex = gapExtrasLR(w, med, left, 90), g = gaps(w, med, left, ex);
    expect(ex.reduce((a, b) => a + b, 0)).toBeCloseTo(90, 6);
    expect(Math.abs(g[0] - g[2])).toBeLessThanOrEqual(1);              // gap 1 (figure | text) is not one a column owns
  });
  it('gives nothing when there is no free width, everything to the last column for two columns', () => {
    expect(gapExtrasLR([100, 60], [80, 40], [true, false], 0)).toEqual([0, 0]);
    expect(gapExtrasLR([100, 60], [80, 40], [true, false], 30)[1]).toBeCloseTo(30, 9);
  });
});

describe('EXEC-MCAP M5-3: a rail choice can be disabled with its reason', () => {
  it('renders disabled and the tip, the others as before', async () => {
    const { seg } = await import('../src/xv.ts');
    const html = seg('size', 'Tile size', [['w', 'Weight'], ['val', 'Value traded', 'not in this publication', true]], 'w');
    expect(html).toContain('data-v="val" disabled aria-describedby="segwhy-size"');
    expect(html).not.toMatch(/data-v="w"[^>]*disabled/);
  });
  it('MC22 a: the reason of a disabled choice is visible text, not a tip; an enabled choice keeps its tip', async () => {
    const { seg } = await import('../src/xv.ts');
    const html = seg('h', 'Colour', [['1D', '1D', 'one day'], ['5D', '5D', 'not yet', true], ['1M', '1M', 'no data', true]], '1D');
    expect(html).toContain('<span class="seg-why" id="segwhy-h">not yet · no data</span>');
    expect(html).toContain('data-v="1D" title="one day"');
    expect(html).not.toMatch(/data-v="5D"[^>]*title=/);
    expect(seg('k', 'K', [['a', 'A'], ['b', 'B']], 'a')).not.toContain('seg-why');
  });
});
