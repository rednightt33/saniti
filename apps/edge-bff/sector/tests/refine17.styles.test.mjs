/* EXEC-REFINE-17DEC RF8 (UD419): each sector's token in the page's copy of the canonical layer holds the colour of the swatch the
   user approved; plain JS (node types are not in the page tsconfig) */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const UD419 = { financials: '#0070f3', infrastructures: '#17348c', 'properties-real-estate': '#7928ca', energy: '#f5a623', 'consumer-cyclicals': '#d6409f',
  'basic-materials': '#a16207', 'consumer-non-cyclicals': '#65a30d', healthcare: '#0891b2', industrials: '#475569', technology: '#4f46e5', 'transportation-logistic': '#e8590c' };
describe('RF8 sector tokens', () => {
  it('the copy of the canonical layer holds the eleven approved colours', () => {
    const css = readFileSync(new URL('../src/styles/edge-canonical.css', import.meta.url), 'utf8');
    expect(Object.fromEntries([...css.matchAll(/--sec-([a-z-]+):(#[0-9a-f]{6})/g)].map(m => [m[1], m[2]]))).toEqual(UD419);
  });
});
