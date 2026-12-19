/* Round 5 of EXEC-REFINE-17DEC (the user's answers of 2026-12-19), the Sector page: UD462 B ("B samakan dengan kartu"): the
   Rotation map window's corner names and tints as the card's, from one place (src/quad-colors.ts), so they cannot drift again.
   The browser step: tests/look/refine17.mjs "UD462". */
import { describe, expect, it } from 'vitest';
import type { Ink } from '../../shared/smooth-scatter.ts';
import { QUAD_HUE, QUAD_NAME, QUAD_ORDER, QUAD_TEXT, QUAD_TINT_PCT, quadName, quadNameW, quadTint, quadTints } from '../src/quad-colors.ts';
import { qTag } from '../src/xv.ts';
import { quadTag } from '../src/cards/rs.ts';
// the sources as text (Vite's ?raw)
import rotSrc from '../src/cards/rot.ts?raw';
import xvSrc from '../src/xv.ts?raw';
import xvRotSrc from '../src/xv-rot.ts?raw';
import rsSrc from '../src/cards/rs.ts?raw';

/** an Ink that records what is drawn (the rects and texts) */
function rec() {
  const rects: { x: number; y: number; w: number; h: number; fill?: string; op?: number }[] = [], texts: { t: string; x: number; y: number; a?: string; font?: string; ls?: number; c?: string; tag?: string }[] = [];
  const k = { rect: (x: number, y: number, w: number, h: number, o: { fill?: string; op?: number }) => rects.push({ x, y, w, h, ...o }), text: (t: string, x: number, y: number, o: object = {}) => texts.push({ t, x, y, ...o }), textW: (t: string) => t.length * 7 } as unknown as Ink;
  return { k, rects, texts };
}

describe('UD462 B: one quadrant look for the Rotation card and the windows (quad-colors.ts)', () => {
  it('the card\'s values: names in the tag inks, tints 7/8/6/6 % of the hue, 700 10.5 px names', () => {
    expect(QUAD_TEXT).toEqual({ Leading: 'var(--green-tag)', Weakening: 'var(--amber-tag)', Lagging: 'var(--red-tag)', Improving: 'var(--blue-tag)' });
    expect(QUAD_TINT_PCT).toEqual({ Leading: 7, Weakening: 8, Lagging: 6, Improving: 6 });
    expect(quadTint('Weakening')).toBe('color-mix(in srgb,var(--amber-500) 8%,transparent)');
    expect(quadTint('Lagging')).toBe(`color-mix(in srgb,${QUAD_HUE.Lagging} 6%,transparent)`);
    expect(QUAD_NAME).toEqual({ font: '700 10.5px', ls: 0.63 });
    expect(QUAD_ORDER).toEqual(['Leading', 'Weakening', 'Lagging', 'Improving']);
  });
  it('quadTints fills the four quadrants of the plot split at the centre, Leading top right to Improving top left', () => {
    const { k, rects } = rec();
    quadTints(k, { L: 50, T: 10, R: 450, B: 310 }, 200, 110);
    expect(rects.map(r => [r.x, r.y, r.w, r.h, r.fill])).toEqual([
      [200, 10, 250, 100, quadTint('Leading')], [200, 110, 250, 200, quadTint('Weakening')], [50, 110, 150, 200, quadTint('Lagging')], [50, 10, 150, 100, quadTint('Improving')]]);
    // the tint is the colour's own mix: no separate opacity that could differ between surfaces
    expect(rects.every(r => r.op === undefined)).toBe(true);
  });
  it('a centre outside the plot (a zoomed view) keeps the split on the plot\'s edge: the quadrants not in view get no room', () => {
    const { k, rects } = rec();
    quadTints(k, { L: 50, T: 10, R: 450, B: 310 }, 900, -40);
    expect(rects.map(r => [r.x, r.y, r.w, r.h])).toEqual([[450, 10, 0, 0], [450, 10, 0, 300], [50, 10, 400, 300], [50, 10, 400, 0]]);
  });
  it('quadName writes the name upper case in its quadrant\'s tag ink and the one type, whatever surface calls it', () => {
    const { k, texts } = rec();
    quadName(k, 'Weakening', 'Weakening', 440, 300, 'end', 'xv-ql');
    quadName(k, 'Leading', 'Up on both', 60, 24, 'start', 'qn');             // a window's own corner word (the stock quadrant)
    expect(texts).toEqual([
      { t: 'WEAKENING', x: 440, y: 300, a: 'end', font: '700 10.5px', ls: 0.63, c: 'var(--amber-tag)', tag: 'xv-ql' },
      { t: 'UP ON BOTH', x: 60, y: 24, a: 'start', font: '700 10.5px', ls: 0.63, c: 'var(--green-tag)', tag: 'qn' }]);
    expect(quadNameW(k, 'Lagging')).toBeCloseTo(7 * 7 + 7 * 0.63, 6);
  });
  it('the windows\' Quadrant tag and the Relative strength tags write the word in the tag ink; the tag\'s dot keeps the hue', () => {
    expect(qTag('Weakening')).toContain('--qc:var(--amber-500)');
    expect(qTag('Weakening')).toContain('--qt:var(--amber-tag)');
    expect(qTag('Leading')).toContain('--qt:var(--green-tag)');
    expect(qTag(null)).toBe('—');
    expect(quadTag('Improving')).toContain('color:var(--blue-tag)');
  });
  it('the card and the windows\' scatter draw the corners only through quadTints and quadName: no tint, opacity or name colour of their own', () => {
    for (const [name, src] of [['cards/rot.ts', rotSrc], ['xv.ts', xvSrc]] as const) {
      expect(src, name).toMatch(/quadTints\(k, /);
      expect(src, name).toMatch(/quadName\(k, /);
      expect(src, name).not.toMatch(/color-mix\(in srgb,\$\{QC/);
      expect(src, name).not.toMatch(/'700 1[01](\.5)?px', ls: 0\.\d+/);
    }
    expect(xvSrc).not.toMatch(/QO = \[0\.06/);
    expect(xvSrc).not.toMatch(/QUAD_CORNERS/);
    // a quadrant's word never takes its hue as text: the window's compass angle and the tags read QUAD_TEXT
    expect(xvRotSrc).toMatch(/style="color:\$\{\(QUAD_TEXT as Record<string, string>\)\[q\.q as string\]/);
    expect(xvRotSrc).not.toMatch(/style="color:\$\{QC\[/);
    expect(rotSrc).toMatch(/const QT: Readonly<Record<M\.Quad, string>> = QUAD_TEXT;/);
    expect(rsSrc).toMatch(/const QFG: Readonly<Record<M\.Quad, string>> = QUAD_TEXT;/);
    for (const [name, src] of [['cards/rot.ts', rotSrc], ['xv.ts', xvSrc], ['xv-rot.ts', xvRotSrc], ['cards/rs.ts', rsSrc]] as const) expect(src, name).not.toMatch(/'var\(--(green|amber|red|blue)-tag\)'/);
  });
});
