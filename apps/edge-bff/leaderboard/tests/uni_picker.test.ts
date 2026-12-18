/* round4-u (the user 2026-12-18 on the Universe dialog: "kamu liat scrollbar sampingnya ada 3", "terlalu dempet"): the
   Universe picker of the Leaderboard and of Broker P&L is one design, shared/uni-picker.ts and .css (KNOWN SLOP KS-23,
   KS-24): its whole-row arithmetic for rows of any height, and both pages drawing it with the shared module (the style
   rules: uni_picker_styles.test.mjs; vitest reads a .css as empty). Measured in the browser by tests/look/check.mjs "UNI"
   (and Broker P&L's). */
import { describe, expect, it } from 'vitest';
import { UNI_ROOM, UNI_ROOM_MIN, UNI_ROOM_STACKED, wholeRows } from '../../shared/uni-picker.ts';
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
    for (const ts of [lbTs, bpTs]) { expect(ts).toMatch(/import \{ [^}]*drawUni[^}]*\} from '\.\.\/\.\.\/shared\/uni-picker\.ts'/); expect(ts).toMatch(/ugp-dlg/) }
    for (const entry of [lbMain, bpMain, bpFixture]) expect(entry).toMatch(/shared\/uni-picker\.css'/);
  });
});
