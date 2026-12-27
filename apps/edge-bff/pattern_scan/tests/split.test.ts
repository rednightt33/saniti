/* CP239: the borders between the panels (src/split.ts): a size is a share of the room, held to each panel's least size, and what is
   kept is read back only when it is a share; the list's columns by its width (model.ts listCols). */
import { describe, expect, it } from 'vitest';
import { LEAST, readSizes, sizeOf } from '../src/split.ts';
import { COLS, listCols } from '../src/model.ts';

describe('sizeOf', () => {
  it('a share of the room between the panel\'s least size and what leaves the other its own', () => {
    expect(sizeOf(0.5, 1300, LEAST.chart, LEAST.table)).toBe(650);
    expect(sizeOf(0.1, 1300, LEAST.chart, LEAST.table)).toBe(LEAST.chart);
    expect(sizeOf(0.95, 1300, LEAST.chart, LEAST.table)).toBe(1300 - LEAST.table);
  });
  it('the default (null) for no share, and in a room that cannot hold both', () => {
    expect(sizeOf(null, 1300, 440, 540)).toBe(null); expect(sizeOf(0.5, 979, 440, 540)).toBe(null); expect(sizeOf(0.5, NaN, 440, 540)).toBe(null); expect(sizeOf(0.5, 980, 440, 540)).toBe(440);
  });
});
describe('readSizes', () => {
  it('reads the two shares and nothing else', () => {
    expect(readSizes('{"v":0.4,"h":0.3}')).toEqual({ v: 0.4, h: 0.3 });
    for (const x of [null, '', 'no json', '[]', 'null', '{"v":"0.4","h":-1}', '{"v":0,"h":1}', '{"v":420}']) expect(readSizes(x)).toEqual({ v: null, h: null });
  });
});
describe('listCols', () => {
  it('six columns at least, one more at a time as the list grows, every one in the end, always in the table\'s order', () => {
    const at = (w: number) => listCols(w).map(c => c.k), order = COLS.map(c => c.k); let last = at(LEAST.table);
    expect(last).toEqual(['tk', 'tf', 'pat', 'stage', 'tob', 'tot']);
    for (let w = LEAST.table; w <= 1600; w += 10) { const now = at(w); expect(last.every(k => now.includes(k))).toBe(true); expect(now).toEqual(order.filter(k => now.includes(k))); last = now }
    expect(last).toEqual(order);
  });
  it('the two distances read apart in the short heads', () => { const s = listCols(540).map(c => c.s || c.h); expect(new Set(s).size).toBe(s.length) });
});
