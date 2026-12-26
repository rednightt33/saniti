/* EXEC-SECTOR-WINDOWS: the arithmetic the expand windows share (DOM-free): a sector basket and each stock's contribution
   (SECTOR_FORMULAS.md section 3), labels that never overlap a chart's own names, and the equal gaps of a table whose text
   columns read from the left and whose figures read from the right (UI_TABLES_LAYOUT T1). */
import { describe, expect, it } from 'vitest';
import * as M from '../src/model.ts';
import { dotAt, TOUCH_REACH } from '../src/scat.ts';
import { gapExtrasLR } from '../src/xv.ts';
import { betaFigures } from '../src/xv-pm.ts';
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

/* ERRORS M1462: which dot the pointer is on, one rule for the cards and the windows (made-up places) */
describe('the dot under the pointer (dotAt)', () => {
  const reach = (d: { r: number }) => Math.max(8, d.r + 1), D = (x: number, y: number, r: number, id: string) => ({ x, y, r, id }), at = (dots: ReturnType<typeof D>[], x: number, y: number) => dotAt(dots, x, y, reach)?.id ?? null;
  it('the middle of a dot picks that dot, whatever is drawn after it and however large', () => {
    const dots = [D(0, 0, 5.9, 'big'), D(4.8, 0, 2.5, 'small after it'), D(20, 0, 3.6, 'a'), D(24, 0, 3.6, 'b'), D(40, 0, 3.6, 'stock'), D(49.7, 0, 6.5, 'sector after it')];
    for (const d of dots) expect(at(dots, d.x, d.y)).toBe(d.id);
  });
  it('a large dot is picked anywhere on its ink, a small one over it on its own', () => {
    const dots = [D(0, 0, 20, 'large'), D(10, 0, 4, 'small')];
    expect(at(dots, 5, 0)).toBe('large'); expect(at(dots, 15, 0)).toBe('large'); expect(at(dots, -19, 0)).toBe('large');
    expect(at(dots, 12, 0)).toBe('small'); expect(at([...dots].reverse(), 12, 0)).toBe('small');      // whichever is drawn first
  });
  it('off the ink: the dot whose edge is nearest, within its own reach; nothing further away', () => {
    const dots = [D(0, 0, 9, 'large'), D(20, 0, 3, 'small')];
    expect(at(dots, 9.8, 0)).toBe('large'); expect(at(dots, 13, 0)).toBe('small');
    expect(at(dots, 11, 0)).toBeNull();                                // 2 px off the large one's edge, 9 px from the small one
    expect(at([], 0, 0)).toBeNull();
  });
  it('two whose middles are a pixel apart: the one drawn on top, wherever the whole pixel falls', () => {
    const dots = [D(10.4, 10.4, 5.3, 'under'), D(10.9, 10.6, 3.6, 'over')];
    for (const [x, y] of [[10, 10], [11, 11], [10, 11], [11, 10]]) expect(at(dots, x, y)).toBe('over');
    expect(at(dots, 6, 9)).toBe('under');                              // on the larger one's rim
  });
  it('two on one spot: the later, drawn on top; a finger reaches 22 px, half way to the next dot', () => {
    expect(at([D(5, 5, 4, 'under'), D(5, 5, 4, 'over')], 5, 5)).toBe('over');
    const two = [D(0, 0, 5, 'left'), D(30, 0, 5, 'right')], tap = (x: number) => dotAt(two, x, 0, () => TOUCH_REACH)?.id ?? null;
    expect([tap(14), tap(16), tap(-21), tap(-23)]).toEqual(['left', 'right', 'left', null]);
  });
});

/* ERRORS M1461: the beta window's figures are spread over a row that names a sector (n) or a stock (t, n, sec, ind, w) */
describe('the figures of the Beta and correlation window', () => {
  const ix = Array.from({ length: 12 }, (_, i) => 100 * 1.01 ** i * (i % 2 ? 1.02 : 1)), s = ix.map((v, i) => (i === 7 ? null : v * v));
  const br = M.dailyRets(ix, 6, 11), f = betaFigures(s as M.N[], ix, 6, 11, br, M.retAt(ix, 6, 11));
  it('no figure takes the key a row names itself by', () => {
    for (const k of ['n', 't', 'sec', 'ind', 'w']) expect(Object.keys(f)).not.toContain(k);
    expect({ n: 'Energy', ...f }.n).toBe('Energy');
  });
  it('the counts of daily returns behind them: this window with a close missing, the one before whole', () => {
    expect(f.cov).toBe(3); expect(f.covp).toBe(5);
    expect(f.b).toBeGreaterThan(1.5); expect(f.c).toBeGreaterThan(0.99);
  });
});
