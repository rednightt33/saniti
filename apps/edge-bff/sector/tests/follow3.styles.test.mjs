/* The third follow-up of EXEC-REFINE-17DEC (the user 2026-12-18, UD450 B), the Sector page's styles: the windows' quadrant marks
   keep the Weakening value of the one palette (src/quad-colors.ts, tests/follow3.test.ts), and a card head's controls that take
   a second line start at the title's edge (b). Plain JS (node types are not in the page tsconfig) */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../src/styles/sector.css', import.meta.url), 'utf8');
const pal = readFileSync(new URL('../src/quad-colors.ts', import.meta.url), 'utf8');
const rule = sel => { const i = css.indexOf(sel + '{'); return i < 0 ? '' : css.slice(i + sel.length + 1, css.indexOf('}', i)) };

describe('UD450 B f: the windows\' CSS quadrant marks are the palette\'s', () => {
  it('Weakening is --amber-500 in the palette and in the windows\' quadrant names and tints; no --amber-400 left', () => {
    expect(pal).toMatch(/Weakening: 'var\(--amber-500\)'/);
    expect(css).toMatch(/\.xv-ql\.q2\{fill:var\(--amber-500[,)]/);
    expect(css).toMatch(/\.xv-qbg \.q2\{fill:var\(--amber-500[,)]/);
    expect(css).not.toMatch(/amber-400/);
  });
});

describe('UD450 B b: a card head that wraps keeps its lines on the title\'s edge (L9, KS-36)', () => {
  it('the controls are not pushed to the right of their own line', () => {
    const r = rule('.tc .card-h .pctl');
    expect(r).toMatch(/margin-left:0/);
    expect(r).toMatch(/justify-content:flex-start/);
    expect(r).not.toMatch(/flex-end/);
    // the title grows into a shared line, so a one-line head still ends its controls at the card's right edge
    expect(rule('.tc .card-h .ttl')).toMatch(/flex:1 1 220px/);
  });
});
