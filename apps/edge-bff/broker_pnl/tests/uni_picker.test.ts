/* round4-u (the user 2026-12-18 on the Leaderboard's Universe dialog, "terlalu dempet"; this page drew the same picker its
   own way, KNOWN SLOP KS-23, KS-24): the Universe picker's three groups are the shared body (shared/uni-picker.ts and .css),
   the same as the Leaderboard's (leaderboard/tests/uni_picker.test.ts holds the arithmetic and both pages' rules). Here:
   this page's side (its style rules: leaderboard/tests/uni_picker_styles.test.mjs). Measured in the browser by
   tests/look/check.mjs "UNI". */
import { describe, expect, it } from 'vitest';
import { wholeRows } from '../../shared/uni-picker.ts';
import { PK_NO_DRAG } from '../src/view.ts';
// the sources as text (vite's ?raw)
import ts from '../src/controls.ts?raw';
import main from '../src/main.ts?raw';
import fixture from './fixture/main.ts?raw';

describe('the Universe picker on Broker P&L', () => {
  it('draws its groups with the shared body, in the shared dialog width, and loads the shared look (page and fixture)', () => {
    expect(ts).toMatch(/import \{ [^}]*drawUni[^}]*\} from '\.\.\/\.\.\/shared\/uni-picker\.ts'/);
    expect(ts).toMatch(/pop\.className = 'pk pkf pku ugp-dlg'/);
    expect(ts).not.toMatch(/class="un-[gsrl]/);                  // no markup of its own for the groups
    for (const entry of [main, fixture]) expect(entry).toMatch(/shared\/uni-picker\.css'/);
  });
  it('a press on a list (its scrollbar) does not drag the picker', () => {
    expect(PK_NO_DRAG.split(',')).toContain('.ugp-list');
  });
  it('a list of two-line names (a narrow column) ends on a whole row', () => {
    // 4 px padding; the first names on two lines (44 px), then one line (28 px): 4 + 44 * 4 + 28 * 2 = 236, one more 28 = 264
    const f = wholeRows([44, 44, 44, 44, 28, 28, 28, 44], 256, 4);
    expect(f.k).toBe(6); expect(f.height).toBeCloseTo(256, 6); expect(f.extra).toBeCloseTo(20 / 6, 6);
  });
});
