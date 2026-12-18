/* The third follow-up of EXEC-REFINE-17DEC (the user's answers of 2026-12-18): UD449 B (a window opens with every sector its
   card highlights chosen) and UD450 B (the Rotation tab's layout: whole rows, card heads, one quadrant palette). The browser
   steps: tests/look/refine17.mjs ("UD449", "UD450"). */
import { describe, expect, it } from 'vitest';
import { chosenOf, pickOf, type XV } from '../src/xv.ts';
import { rotA, rotB, rotC, rotD, rotHi } from '../src/cards/rot.ts';
import type { Ctx } from '../src/ctx.ts';
import windowsSrc from '../src/windows.ts?raw';

const NAMES = ['Financials', 'Energy', 'Healthcare', 'Technology', 'Industrials'];
/** the part of a window's context pickOf reads: the page's lock, the card's highlighted sectors and the sector names */
const fakeX = (pin: string | null, hi: string[]) => ({ c: { S: { pin } }, D: { names: NAMES }, hi, pk: null }) as unknown as XV;

describe('UD449 B: a window opens with every sector its card highlights chosen', () => {
  it('several highlighted sectors are all chosen and drawn, in the card\'s order; the table\'s sector first when it is one', () => {
    const x = fakeX('Energy', ['Energy', 'Technology', 'Healthcare']);
    const st = pickOf(x, { sel: 'Energy', extra: [] as string[] });
    expect(st.hl).toEqual(['Energy', 'Technology', 'Healthcare']);
    expect(st.extra).toEqual(['Technology', 'Healthcare']);                  // drawn in their own colour (colOf)
    expect(chosenOf(st)).toEqual(['Energy', 'Technology', 'Healthcare']);     // the stock table takes all three
    expect(x.pk).toBe(st);                                                    // Esc clears them before it closes the window
  });
  it('the table\'s sector (the lock) left out of the highlight stays drawn but not chosen, as on the card', () => {
    const st = pickOf(fakeX('Financials', ['Technology', 'Industrials']), { sel: 'Financials', extra: ['Energy'] as string[] });
    expect(st.hl).toEqual(['Technology', 'Industrials']);
    expect(st.extra).toEqual(['Energy', 'Technology', 'Industrials']);       // a compared sector the card drew stays, once
    expect(chosenOf(st)).toEqual(['Technology', 'Industrials']);
  });
  it('one highlighted sector, an unknown name or a repeat: only the known ones, once', () => {
    expect(pickOf(fakeX(null, ['Healthcare']), { sel: 'Energy', extra: [] as string[] }).hl).toEqual(['Healthcare']);
    expect(pickOf(fakeX(null, ['Gone', 'Energy', 'Energy']), { sel: 'Energy', extra: [] as string[] }).hl).toEqual(['Energy']);
  });
  it('without a highlight the lock\'s rule stands: the locked sector chosen, the default (strongest) sector not', () => {
    expect(pickOf(fakeX('Energy', []), { sel: 'Energy', extra: [] as string[] }).hl).toEqual(['Energy']);
    expect(pickOf(fakeX(null, []), { sel: 'Energy', extra: [] as string[] }).hl).toEqual([]);
    expect(pickOf(fakeX('Energy', []), { sel: 'Financials', extra: [] as string[] }).hl).toEqual([]);
  });
  it('a pick that has its highlight already (a redraw) keeps it', () => {
    const st = { sel: 'Energy', extra: [] as string[], hl: ['Energy'] };
    expect(pickOf(fakeX(null, ['Technology', 'Healthcare']), st).hl).toEqual(['Energy']);
  });
  it('the Rotation map, direction and detail cards declare what they highlight; the stock quadrant (one sector) does not', () => {
    const c = { S: { rotSel: ['Technology', 'Gone', 'Energy'] }, D: { names: NAMES } } as unknown as Ctx;
    expect(rotHi(c)).toEqual(['Technology', 'Energy']);
    for (const card of [rotA, rotD, rotB]) expect(card.hi).toBe(rotHi);
    expect(rotC.hi).toBeUndefined();
  });
  it('the page hands the card\'s highlight to the window it opens (windows.ts)', () => {
    expect(windowsSrc).toMatch(/openXv\(xd, page, host, from, card\.id, card\.hi\?\.\(page\) \?\? \[\]\)/);
  });
});

/* ---------- UD450 B f: one quadrant palette for the Rotation cards and their windows ---------- */
import { QUAD_CORNERS, QUAD_HUE, angHue } from '../src/quad-colors.ts';
import { QC as XV_QC } from '../src/xv.ts';
import rotSrc from '../src/cards/rot.ts?raw';
import xvSrc from '../src/xv.ts?raw';
import xvRotSrc from '../src/xv-rot.ts?raw';

describe('UD450 B f: one quadrant palette', () => {
  it('Weakening is --amber-500 (#d9890e) for the card and the window alike; the other three as before', () => {
    expect(QUAD_HUE).toEqual({ Leading: 'var(--up)', Weakening: 'var(--amber-500)', Lagging: 'var(--down)', Improving: 'var(--blue)' });
    expect(XV_QC).toBe(QUAD_HUE);                                              // the window's tags and map read the same object
    expect(QUAD_CORNERS).toEqual([QUAD_HUE.Leading, QUAD_HUE.Weakening, QUAD_HUE.Lagging, QUAD_HUE.Improving]);
  });
  it('the compass colours a move by its angle with the same hues', () => {
    expect([10, 95, 200, 300].map(angHue)).toEqual([QUAD_HUE.Leading, QUAD_HUE.Improving, QUAD_HUE.Lagging, QUAD_HUE.Weakening]);
  });
  it('no Rotation drawing writes a quadrant hue of its own: the card, the window and its scatter read the palette', () => {
    for (const [name, src] of [['cards/rot.ts', rotSrc], ['xv.ts', xvSrc], ['xv-rot.ts', xvRotSrc]] as const) {
      expect(src, name).not.toMatch(/var\(--amber-[0-9]/);
      expect(src, name).toMatch(/quad-colors\.ts/);
    }
    expect(rotSrc).toMatch(/const QC: Readonly<Record<M\.Quad, string>> = QUAD_HUE;/);
    expect(rotSrc).toMatch(/const CMPC = angHue;/);
    expect(xvRotSrc).toMatch(/const angC = angHue;/);
  });
});
