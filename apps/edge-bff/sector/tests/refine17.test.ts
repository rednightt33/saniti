/* EXEC-REFINE-17DEC (the user 2026-12-17), the Sector page's items: RF8/RF13 the fixed sector colours (UD401 "2A", UD419) and
   the windows' click model (UD402 "3A - benar, tapi garis 4 warna maksimal tidak dipakai"); RF7/RF12 the trees sort by their
   headers (T9). The browser steps: tests/look/refine17.mjs. */
import { describe, expect, it } from 'vitest';
import { secC, secSlug } from '../src/sector-colors.ts';
import { addTo, choose, chosenOf, dropLine, lineKind, colOf, treeOrder, type Pick } from '../src/xv.ts';
import { rotFill } from '../src/cards/rot.ts';
// the sources as text (Vite's ?raw): the Rotation map's colour rule is written once (UD433 B)
import rotSrc from '../src/cards/rot.ts?raw';
import xvRotSrc from '../src/xv-rot.ts?raw';

const SECTORS = ['Financials', 'Infrastructures', 'Properties & Real Estate', 'Energy', 'Consumer Cyclicals', 'Basic Materials', 'Consumer Non-Cyclicals', 'Healthcare', 'Industrials', 'Technology', 'Transportation & Logistic'];
// the swatch the user approved (UD419): the colour of each sector
export const UD419: Record<string, string> = { Financials: '#0070f3', Infrastructures: '#17348c', 'Properties & Real Estate': '#7928ca', Energy: '#f5a623', 'Consumer Cyclicals': '#d6409f',
  'Basic Materials': '#a16207', 'Consumer Non-Cyclicals': '#65a30d', Healthcare: '#0891b2', Industrials: '#475569', Technology: '#4f46e5', 'Transportation & Logistic': '#e8590c' };

describe('RF8: one fixed colour per sector, a design-system token', () => {
  it('the eleven sectors take eleven tokens (their values: tests/refine17.styles.test.mjs)', () => {
    expect(new Set(SECTORS.map(secSlug)).size).toBe(11);
    for (const n of SECTORS) expect(secC(n)).toBe(`var(--sec-${secSlug(n)},var(--text-3))`);
    expect(Object.keys(UD419).sort()).toEqual([...SECTORS].sort());
  });
  it('a name is turned into its token by one rule (no list in the page); an unknown sector falls back to grey', () => {
    expect(secSlug('Properties & Real Estate')).toBe('properties-real-estate');
    expect(secSlug('Consumer Non-Cyclicals')).toBe('consumer-non-cyclicals');
    expect(secC('Some New Sector')).toBe('var(--sec-some-new-sector,var(--text-3))');
  });
});

describe('RF13: the windows\' click model', () => {
  const pk = (): Pick => ({ sel: 'Energy', extra: [], hl: ['Energy'] });
  it('a click highlights a sector, adds its line, keeps the others drawn and makes it the stock table\'s', () => {
    const st = pk();
    expect(choose(st, 'Financials')).toBe(true);
    expect(st).toEqual({ sel: 'Financials', extra: ['Energy'], hl: ['Financials'] });
    expect(lineKind(st, 'Financials')).toBe('hi'); expect(lineKind(st, 'Energy')).toBe('col');
    expect(colOf(st, 'Energy')).toBe(secC('Energy')); expect(colOf(st, 'Healthcare')).toBeNull();
    expect(chosenOf(st)).toEqual(['Financials']);
  });
  it('a second click on a highlighted sector clears the highlight; the lines and the table\'s sector stay', () => {
    const st = pk(); choose(st, 'Financials');
    expect(choose(st, 'Financials')).toBe(false);
    expect(st.hl).toEqual([]); expect(st.sel).toBe('Financials'); expect(st.extra).toEqual(['Energy']);
    expect(chosenOf(st)).toEqual(['Financials']);
  });
  it('Ctrl/Cmd+click adds or removes another highlighted sector, with no limit on the coloured lines', () => {
    const st = pk();
    for (const n of SECTORS.filter(n => n !== 'Energy')) addTo(st, n);
    expect(st.extra.length).toBe(10); expect(st.hl.length).toBe(11);
    expect(chosenOf(st)[0]).toBe('Energy');
    addTo(st, 'Healthcare');
    expect(st.hl).not.toContain('Healthcare'); expect(st.extra).toContain('Healthcare');
  });
  it('the × of a legend chip takes the line away with its highlight', () => {
    const st = pk(); addTo(st, 'Technology'); dropLine(st, 'Technology');
    expect(st.extra).toEqual([]); expect(st.hl).toEqual(['Energy']);
  });
});

describe('RF7/RF12: a tree sorts by its keys, each child under its parent', () => {
  it('parents and children both follow the keys (T9)', () => {
    const P = [{ id: 'A', v: 1 }, { id: 'B', v: 3 }, { id: 'C', v: 2 }], K: Record<string, { id: string; v: number }[]> = { B: [{ id: 'B|x', v: 1 }, { id: 'B|y', v: 9 }] };
    expect(treeOrder(P, p => K[p.id] || [], [{ k: 'v', dir: -1 }], null).map(r => r.id)).toEqual(['B', 'B|y', 'B|x', 'C', 'A']);
    expect(treeOrder(P, p => K[p.id] || [], [{ k: 'v', dir: 1 }], null).map(r => r.id)).toEqual(['A', 'C', 'B', 'B|x', 'B|y']);
  });
});

describe('UD433 B: the Rotation map card and its window colour a sector by one rule', () => {
  it('a chosen sector takes its sector colour, any other its quadrant\'s colour (the map\'s own hue, passed in)', () => {
    for (const n of SECTORS) {
      expect(rotFill(n, true, 'var(--up)')).toBe(secC(n));
      expect(rotFill(n, false, 'var(--up)')).toBe('var(--up)');
      expect(rotFill(n, false, 'var(--amber-500,#d97706)')).toBe('var(--amber-500,#d97706)');
    }
    expect(rotFill('Some New Sector', true, 'var(--blue)')).toBe('var(--sec-some-new-sector,var(--text-3))');
  });
  it('the card\'s heads and tails and the window\'s dots, tails and chips go through rotFill; neither writes the choice itself', () => {
    const card = rotSrc.split('export const rotA: Card')[1].split('detail(c): Detail')[0];
    expect(card.match(/rotFill\(/g)?.length).toBe(2);                         // the tails (and their weekly points), the heads
    expect(card).not.toMatch(/fill: QC\[q\]/);
    const win = xvRotSrc.split('export const rmWin')[1].split('export const dsWin')[0];
    expect(win).toMatch(/const cOf = \(n: string, on: boolean\) => rotFill\(n, on, qc\(n\)\)/);
    expect(win).not.toMatch(/on \? secC\(/);
    expect(win).not.toMatch(/c: secC\(n\)/);                                    // the legend's chips by the rule too
  });
});
