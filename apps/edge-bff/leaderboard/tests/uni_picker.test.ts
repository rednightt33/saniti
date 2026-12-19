/* round4-u (the user 2026-12-18 on the Universe dialog: "kamu liat scrollbar sampingnya ada 3", "terlalu dempet"): the
   Universe picker of the Leaderboard and of Broker P&L is one design, shared/uni-picker.ts and .css (KNOWN SLOP KS-23,
   KS-24): its whole-row arithmetic for rows of any height, and both pages drawing it with the shared module (the style
   rules: uni_picker_styles.test.mjs; vitest reads a .css as empty). Measured in the browser by tests/look/check.mjs "UNI"
   (and Broker P&L's). */
import { describe, expect, it } from 'vitest';
import { UNI_ROOM, UNI_ROOM_MIN, UNI_ROOM_STACKED, wholeRows } from '../../shared/uni-picker.ts';
import { UNI_FRAME_MARGIN, UNI_FRAME_WORDS, uniClamp } from '../../shared/uni-frame.ts';
import frameTs from '../../shared/uni-frame.ts?raw';
import { W } from '../src/words.ts';
// the sources as text (vite's ?raw)
import lbTs from '../src/dialogs.ts?raw';
import bpTs from '../../broker_pnl/src/controls.ts?raw';
import lbMain from '../src/main.ts?raw';
import bpMain from '../../broker_pnl/src/main.ts?raw';
import bpFixture from '../../broker_pnl/tests/fixture/main.ts?raw';

describe('wholeRows: a list of rows of any height ends on a whole row', () => {
  it('rows of one height: the rows that fit, grown to fill the room', () => {
    // 4 px padding, 28 px rows, a room of 256: 9 rows exactly, no growth
    expect(wholeRows(Array(12).fill(28), 256, 4)).toEqual({ k: 9, extra: 0, height: 256 });
    // a room of 270: still 9 rows, each 10/9 px taller, filling it
    const f = wholeRows(Array(12).fill(28), 270, 4);
    expect(f.k).toBe(9); expect(f.extra).toBeCloseTo(14 / 9, 6); expect(f.height).toBeCloseTo(270, 6);
  });
  it('rows of one or two lines (the names that wrap): cut after the last row that fits, never inside one', () => {
    const hs = [28, 44, 28, 44, 44, 28, 28, 44, 28, 28];          // 4 + 28 + 44 + 28 + 44 + 44 + 28 = 220; + 28 = 248; + 44 = 292
    const f = wholeRows(hs, 256, 4);
    expect(f.k).toBe(7);
    expect(f.height).toBeCloseTo(256, 6);                          // 8 px of room left, 8/7 px a row
    expect(f.extra).toBeCloseTo(8 / 7, 6);
    // the k rows with their growth and the padding are the height; the next row would not fit whole
    expect(4 + hs.slice(0, f.k).reduce((a, b) => a + b, 0) + f.k * f.extra).toBeCloseTo(f.height, 6);
    expect(4 + hs.slice(0, f.k + 1).reduce((a, b) => a + b, 0)).toBeGreaterThan(256);
  });
  it('a row grows at most half its height (1.5 times), so a tall row that does not fit leaves the rest of the room', () => {
    const f = wholeRows([28, 28, 120], 140, 4);                    // 60 used, 80 left, 2 rows: at most 14 each
    expect(f.k).toBe(2); expect(f.extra).toBe(14); expect(f.height).toBe(88);
  });
  it('every row fits: all of them, no growth (the list keeps its room and does not scroll)', () => {
    expect(wholeRows([28, 44, 28], 256, 4)).toEqual({ k: 3, extra: 0, height: 104 });
    expect(wholeRows([], 256, 4)).toEqual({ k: 0, extra: 0, height: 4 });
  });
  it('a first row taller than the room: that one row (the list scrolls)', () => {
    expect(wholeRows([300, 28], 256, 4)).toEqual({ k: 1, extra: 0, height: 304 });
  });
  it('the rooms: 256 px beside the other groups, 144 stacked, never under two one-line rows', () => {
    expect([UNI_ROOM, UNI_ROOM_STACKED, UNI_ROOM_MIN]).toEqual([256, 144, 60]);
  });
});

describe('one picker on two pages (KS-23, KS-24)', () => {
  it('both pages draw the three groups with the shared body and take its look', () => {
    for (const ts of [lbTs, bpTs]) expect(ts).toMatch(/import \{ [^}]*drawUni[^}]*\} from '\.\.\/\.\.\/shared\/uni-picker\.ts'/);
    expect(frameTs).toMatch(/root\.className = `ugf ugp-dlg/);       // the shared width, set by the shared frame (UD497 B)
    for (const entry of [lbMain, bpMain, bpFixture]) expect(entry).toMatch(/shared\/uni-picker\.css'/);
  });
});

/* UD497 B (the user 2026-12-19: "B satu bingkai untuk keduanya"): one frame around the groups for both pages
   (shared/uni-frame.ts; its look in shared/uni-picker.css, uni_picker_styles.test.mjs). Measured by each page's look check
   "UNI3" (the frame's parts, the same on both pages, light and dark, 1440 and 1152, a phone). */
describe('one Universe frame on two pages (UD497 B)', () => {
  const lbFn = lbTs.slice(lbTs.indexOf('export function universePicker'), lbTs.indexOf('type Choice ='));
  const bpFn = bpTs.slice(bpTs.indexOf('export function openUniPicker'), bpTs.indexOf('/** a radio group of the filter bar'));
  it('both pages open the shared frame, with their own picker class; neither writes a title, search, rule or foot of its own', () => {
    for (const [name, ts, fn] of [['leaderboard', lbTs, lbFn], ['broker_pnl', bpTs, bpFn]] as const) {
      expect(ts, name).toMatch(/import \{ [^}]*openUniFrame[^}]*\} from '\.\.\/\.\.\/shared\/uni-frame\.ts'/);
      expect(fn, name).toMatch(/openUniFrame\(\{\s*cls: 'pk/);
      expect(fn, name).toMatch(/fr\.place\(\)/);
      expect(fn, name).toMatch(/UNI_FRAME_WORDS\.match\(/);
      for (const own of ['frame(', 'class="q"', 'pk-hd', 'pk-q', 'pk-f', 'data-apply', 'data-uclear', 'uniTitle', 'W.pick.rule', 'W.uni.panel', '<p ']) expect(fn, `${name}: ${own}`).not.toContain(own);
    }
  });
  it('the frame\'s parts: the title Universe with a grip, "Drag to move" and a close button; the search; the groups; the rule under them; the match line, then Clear, Cancel and Apply as one set', () => {
    const html = frameTs.slice(frameTs.indexOf('root.innerHTML'), frameTs.indexOf('document.body.appendChild(root)'));
    const at = (k: string) => html.indexOf(k);
    for (const k of ['ugf-hd', 'ugf-grip', 'W.title', 'ugf-hint', 'data-ugf="close"', 'ugf-q', 'class="ugp"', 'ugf-rule', 'ugf-m', 'ugf-b', 'data-ugf="clear"', 'data-ugf="cancel"', 'data-ugf="apply"']) expect(at(k), k).toBeGreaterThan(-1);
    // in that order: head, search, groups, rule, foot; the three buttons inside one set
    expect([at('ugf-hd'), at('ugf-q'), at('class="ugp"'), at('ugf-rule'), at('ugf-m'), at('ugf-b')]).toEqual([...[at('ugf-hd'), at('ugf-q'), at('class="ugp"'), at('ugf-rule'), at('ugf-m'), at('ugf-b')]].sort((a, b) => a - b));
    expect(html.slice(at('ugf-b'))).toMatch(/data-ugf="clear"[^]*data-ugf="cancel"[^]*data-ugf="apply"/);
    // Clear is a button of the set (no blue link), the dialog is labelled by its title
    expect(html).toMatch(/class="btn sm ghost" data-ugf="clear"/);
    expect(frameTs).toMatch(/root\.setAttribute\('aria-label', W\.title\)/);
  });
  it('the frame\'s words: one home (the title the openers say, the rule, Apply counting the picks)', () => {
    expect(UNI_FRAME_WORDS.title).toBe('Universe');
    expect(W.bar.universe).toBe('Universe');                         // the Leaderboard's opener; Broker P&L's: its own test
    expect(UNI_FRAME_WORDS.rule).toBe('Picks in one group: any of them. Picks in two groups: both.');
    expect([UNI_FRAME_WORDS.apply(0), UNI_FRAME_WORDS.apply(3)]).toEqual(['Apply · all', 'Apply · 3']);
    expect(UNI_FRAME_WORDS.match(12, 860)).toBe('12 of 860 stocks match');
    expect('uniTitle' in W.pick || 'rule' in W.pick || 'match' in W.pick).toBe(false);
  });
  it('kept 8 px inside the window; a dialog taller than the window keeps its head in view', () => {
    expect(UNI_FRAME_MARGIN).toBe(8);
    expect(uniClamp((1384 - 760) / 2, (900 - 520) / 2, 760, 520, 1384, 900)).toEqual({ x: 312, y: 190 });
    expect(uniClamp(-300, 5000, 760, 520, 1384, 900)).toEqual({ x: 8, y: 372 });
    expect(uniClamp(9000, -40, 760, 520, 1384, 900)).toEqual({ x: 616, y: 8 });
    expect(uniClamp(100, 100, 760, 1200, 1384, 900)).toEqual({ x: 100, y: 8 });
  });
  it('the head is the only handle (its close button excepted); Escape closes; Tab goes round; the search takes the focus on a desktop only', () => {
    expect(frameTs).toMatch(/const hd = \$\('\.ugf-hd'\);\s*hd\.addEventListener\('pointerdown'/);
    expect(frameTs).toMatch(/closest\('button'\)\) return;/);
    expect(frameTs).not.toMatch(/root\.addEventListener\('pointerdown'/);
    expect(frameTs).toMatch(/e\.key === 'Escape'\) \{ e\.preventDefault\(\); e\.stopPropagation\(\); o\.close\(\)/);
    expect(frameTs).toMatch(/matchMedia\('\(pointer: fine\)'\)\.matches\) input\.focus/);
  });
});
