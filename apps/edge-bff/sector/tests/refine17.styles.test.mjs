/* EXEC-REFINE-17DEC RF8 (UD419): each sector's token in the page's copy of the canonical layer holds the colour of the swatch the
   user approved; UD421 "B" (the user 2026-12-17): three of them take a lighter variant in the dark theme only, UD434 "B" (the
   user 2026-12-18) a fourth, Technology. Plain JS (node types are not in the page tsconfig) */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const UD419 = { financials: '#0070f3', infrastructures: '#17348c', 'properties-real-estate': '#7928ca', energy: '#f5a623', 'consumer-cyclicals': '#d6409f',
  'basic-materials': '#a16207', 'consumer-non-cyclicals': '#65a30d', healthcare: '#0891b2', industrials: '#475569', technology: '#4f46e5', 'transportation-logistic': '#e8590c' };
const UD421 = { infrastructures: '#7d9bff', 'properties-real-estate': '#bf7af0', industrials: '#94a3b8' };
const UD434 = { technology: '#818cf8' };
const css = readFileSync(new URL('../src/styles/edge-canonical.css', import.meta.url), 'utf8');
/** the tokens of the block that starts with `head` (up to its closing brace) */
const toks = head => { const i = css.indexOf(head); expect(i).toBeGreaterThan(-1); return Object.fromEntries([...css.slice(i, css.indexOf('}', i)).matchAll(/--sec-([a-z-]+):(#[0-9a-f]{6})/g)].map(m => [m[1], m[2]])) };
describe('RF8 sector tokens', () => {
  it('the copy of the canonical layer holds the eleven approved colours', () => {
    expect(toks(':root{--sec-financials:')).toEqual(UD419);
  });
  it('UD421 B, UD434 B, UD507 C: the dark theme overrides Infrastructures, Properties, Industrials, Technology, Financials, Consumer Cyclicals and Basic Materials only, after the light block', () => {
    // UD507 C (the user 2026-12-19, the lighter dark surfaces): three more read under 3:1 on a hovered or selected row
    const UD507 = { financials: '#4c95ff', 'consumer-cyclicals': '#e46ab5', 'basic-materials': '#ca8a04' };
    expect(toks(':root.dark,:root[data-theme="dark"]{--sec-')).toEqual({ ...UD421, ...UD434, ...UD507 });
    expect(css.indexOf(':root.dark,:root[data-theme="dark"]{--sec-')).toBeGreaterThan(css.indexOf(':root{--sec-financials:'));
    expect([...css.matchAll(/--sec-[a-z-]+:#/g)].length).toBe(11 + 7);
  });
});
