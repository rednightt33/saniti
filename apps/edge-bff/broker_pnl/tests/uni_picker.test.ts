/* round4-u (the user 2026-12-18 on the Leaderboard's Universe dialog, "terlalu dempet"; this page drew the same picker its
   own way, KNOWN SLOP KS-23, KS-24): the Universe picker's three groups are the shared body (shared/uni-picker.ts and .css),
   the same as the Leaderboard's (leaderboard/tests/uni_picker.test.ts holds the arithmetic and both pages' rules). Here:
   this page's side (its style rules: leaderboard/tests/uni_picker_styles.test.mjs). Measured in the browser by
   tests/look/check.mjs "UNI". */
import { describe, expect, it } from 'vitest';
import { wholeRows } from '../../shared/uni-picker.ts';
import { PK_NO_DRAG } from '../src/view.ts';
import { W } from '../src/words.ts';
import { UNI_FRAME_WORDS } from '../../shared/uni-frame.ts';
// the sources as text (vite's ?raw)
import ts from '../src/controls.ts?raw';
import main from '../src/main.ts?raw';
import fixture from './fixture/main.ts?raw';

describe('the Universe picker on Broker P&L', () => {
  it('draws its groups with the shared body, in the shared dialog width, and loads the shared look (page and fixture)', () => {
    expect(ts).toMatch(/import \{ [^}]*drawUni[^}]*\} from '\.\.\/\.\.\/shared\/uni-picker\.ts'/);
    expect(ts).not.toMatch(/class="un-[gsrl]/);                  // no markup of its own for the groups
    for (const entry of [main, fixture]) expect(entry).toMatch(/shared\/uni-picker\.css'/);
  });
  it('UD497 B: its frame is the shared frame (shared/uni-frame.ts), with this page\'s picker class, outside press and focus back', () => {
    const fn = ts.slice(ts.indexOf('export function openUniPicker'), ts.indexOf('/** a radio group of the filter bar'));
    expect(ts).toMatch(/import \{ [^}]*openUniFrame[^}]*\} from '\.\.\/\.\.\/shared\/uni-frame\.ts'/);
    expect(fn).toMatch(/openUniFrame\(\{\s*cls: 'pk pku'/);         // closePicker and the button's toggle ($('.pk.pku')) find it
    expect(fn).toMatch(/document\.addEventListener\('pointerdown', pkGuard, true\)/);
    // no frame of its own: no title, grip, search, foot or Clear link written here, nor the floating pickers' drag
    for (const own of ['pk-hd', 'pk-grip', 'pk-q', 'pk-f', 'pk-clr', 'un-clr', 'un-n', 'floatPicker(', 'W.uni.panel']) expect(fn, own).not.toContain(own);
    // the filter's hover is the frame's rule sentence (one home for it)
    expect(W.uni.tip).toBe(UNI_FRAME_WORDS.rule);
    expect('panel' in W.uni || 'search' in W.uni || 'match' in W.uni).toBe(false);
  });
  it('the Universe dialog is no floating picker of this page: a press on its lists never drags it (its head moves it)', () => {
    expect(PK_NO_DRAG.split(',')).not.toContain('.ugp-list');
  });
  it('a list of two-line names (a narrow column) ends on a whole row', () => {
    // 4 px padding; the first names on two lines (44 px), then one line (28 px): 4 + 44 * 4 + 28 * 2 = 236, one more 28 = 264
    const f = wholeRows([44, 44, 44, 44, 28, 28, 28, 44], 256, 4);
    expect(f.k).toBe(6); expect(f.height).toBeCloseTo(256, 6); expect(f.extra).toBeCloseTo(20 / 6, 6);
  });
});
