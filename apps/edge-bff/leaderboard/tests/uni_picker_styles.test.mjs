/* round4-u (the user 2026-12-18 on the Universe dialog: "kamu liat scrollbar sampingnya ada 3", "terlalu dempet"): the style
   rules of the one Universe picker of the Leaderboard and Broker P&L (shared/uni-picker.css; KNOWN SLOP KS-23, KS-24): one
   width and one column rule for both pages, no page rule of its own for the groups, names whole, the scrollbar inside its
   column. Read from the files (vitest reads a .css import as empty). Measured in the browser by tests/look/check.mjs "UNI". */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const css = read('../../shared/uni-picker.css'), pages = { 'leaderboard.css': read('../src/styles/leaderboard.css'), 'broker_pnl.css': read('../../broker_pnl/src/styles/broker_pnl.css') };

describe('one Universe picker on two pages', () => {
  it('the files are read (no empty text passes)', () => {
    expect(css.length).toBeGreaterThan(1000); for (const c of Object.values(pages)) expect(c.length).toBeGreaterThan(10000);
  });
  it('no page keeps its own width, grid, list or row rule for the groups (the old .uni-g/.ug/.ur and .un-g/.un-s/.un-l/.pk.pku), nor a rule for the frame (UD497 B: the old .pk.ugp-dlg edges, .un-n, .un-clr, .pku .pk-f)', () => {
    for (const [name, c] of Object.entries(pages))
      for (const sel of ['.uni-g', '.ug{', '.ur{', '.ur ', '.un-g', '.un-s', '.un-l', '.un-r', '.un-as', '.pk.pku{width', '.ugp{', '.ugp-s', '.ugp-list', '.ugp-r', '.ugp-l', '.ugp-dlg', '.ugf', '.un-n', '.un-clr', '.pku .pk-f']) expect(c.includes(sel), `${name} styles ${sel}`).toBe(false);
  });
  it('UD497 B, one frame: outranks a page\'s .pk (class and attribute), fixed, 12 px corners; its head 40 px moves it; the search at the input height', () => {
    const rule = sel => css.match(new RegExp(sel.replace(/[.[\]"()*]/g, m => '\\' + m) + '\\{([^}]*)\\}'))?.[1] ?? '';
    const root = rule('.ugf[role="dialog"]');
    expect(root).toMatch(/position:fixed/); expect(root).toMatch(/z-index:1300/); expect(root).toMatch(/border-radius:12px/); expect(root).toMatch(/overflow:auto/);
    expect(root).toMatch(/max-height:calc\(100vh - 16px\)/);
    const hd = rule('.ugf-hd'); expect(hd).toMatch(/height:40px/); expect(hd).toMatch(/cursor:move/);
    expect(rule('.ugf-q')).toMatch(/height:var\(--h-md\)/);                       // the design system's input height, 32 px
    expect(rule('.ugf-q:focus-within')).toMatch(/box-shadow:var\(--focus-shadow/);  // rule 8: the soft shadow, no ring
    expect(rule('.ugf .ugf-q input:focus-visible')).toMatch(/outline:none/);
    // the buttons one set: they never wrap apart (the foot wraps between the match line and the set)
    expect(rule('.ugf-f')).toMatch(/flex-wrap:wrap/); expect(rule('.ugf-b')).toMatch(/flex:none/); expect(rule('.ugf-b')).toMatch(/margin-left:auto/);
    expect(css).toMatch(/@media \(max-width:640px\)\{\.ugf-hint\{display:none\}\}/);
    // a phone: the match line on its own line, the three buttons edge to edge on the next (KS-36: both lines on one edge)
    expect(css).toMatch(/@media \(max-width:600px\)\{\.ugf-m\{flex-basis:100%\}\.ugf-b\{flex:1 1 100%;margin-left:0\}\.ugf-b \.btn\{flex:1 1 0;min-width:0\}\}/);
  });
  it('760 px wide, three equal columns with a divider, one on a phone', () => {
    expect(css).toMatch(/\.ugp-dlg\[role="dialog"\]\{width:min\(760px,calc\(100vw - 16px\)\)\}/);
    expect(css).toMatch(/\.ugp\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
    expect(css).toMatch(/\.ugp-s\{[^}]*border-right:1px solid var\(--border\)/);
    expect(css).toMatch(/@media \(max-width:600px\)\{\s*\.ugp\{grid-template-columns:minmax\(0,1fr\)\}/);
  });
  it('every name whole (it wraps, never "…"), the count beside it on one line', () => {
    const name = css.match(/\.ugp-l\{([^}]*)\}/)?.[1] ?? '';
    expect(name).toMatch(/overflow-wrap:anywhere/); expect(name).not.toMatch(/ellipsis|nowrap|overflow:hidden/);
    expect(css).not.toMatch(/text-overflow:ellipsis/);
    expect(css.match(/\.ugp-c\{([^}]*)\}/)?.[1]).toMatch(/white-space:nowrap/);
  });
  it('each list scrolls inside its own column: the bar\'s room kept, 4 px from the divider, the counts 8 px from it', () => {
    const list = css.match(/\.ugp-list\{([^}]*)\}/)?.[1] ?? '';
    expect(list).toMatch(/scrollbar-gutter:stable/); expect(list).toMatch(/margin-right:4px/); expect(list).toMatch(/overflow-y:auto/);
    expect(css.match(/\.ugp-r\{([^}]*)\}/)?.[1]).toMatch(/padding:6px 8px 6px 12px/);
  });
  it('the ticks are ink (design system rule: accent-color var(--text)), no literal colour', () => {
    expect(css).toMatch(/\.ugp-r input\{[^}]*accent-color:var\(--text\)/);
    expect(css.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });
});
