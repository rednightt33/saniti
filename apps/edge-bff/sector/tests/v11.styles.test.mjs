/* EXEC-SECTOR-ANALYSIS V13 (the user 2026-11-28, register UD85 "3B": "yang saya buletin tidak perlu di kasih background
   IHSG aka samakan dengan unhovered state"): the page's sheet draws every IHSG / market row as an unhovered row, its bold
   weight and its separator line kept, the grey fill gone (the arithmetic of V11-V12: v11.test.ts; the pixels in both
   themes: tests/look/v11.mjs). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../src/styles/sector.css', import.meta.url), 'utf8');

describe('V13 the market rows without a grey band (UD85 "3B")', () => {
  it('the Breadth table\'s IHSG (all), the Advancers line and the windows\' market rows keep their weight, not a fill', () => {
    expect(css).toMatch(/\.br-t \.tbl tr\.all td\{font-weight:var\(--fw-semibold\)\}/);
    expect(css).not.toMatch(/tr\.all[^{]*\{[^}]*background/);
    expect(css).toMatch(/\.fw-tb tr\.ih td\{font-weight:var\(--fw-semibold\)\}/);
    expect(css).not.toMatch(/tr\.ih[^{]*\{[^}]*background/);
    // the Advancers line of the market is "cur" while the market is the tab's selection (the default): no band either
    expect(css).toMatch(/\.adr>div\.cur:not\(\.all\)\{background:var\(--sel\)\}/);
    expect(css).not.toMatch(/\.adr>div\.cur\{/);
    expect(css).toMatch(/\.adr>div\.all\{border-bottom:1px solid var\(--border\)/);     // its line under it stays
    expect(css).not.toMatch(/\.ovx-hm \.ih[^{]*\{[^}]*background/);
  });
});
