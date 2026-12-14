/* EXEC-TERMINAL-MULTICHART (lab): the arrangements as data (UD237, UD240: at most 4 charts, chart 1 top left) and the
   "Change interval" box's reading of what is typed (the user 2026-12-14: "kalau saya type 15 ... timeframe langsung
   switch ke 15 mins"). The browser check is verification/terminal_api/terminal_look/multichart_check.mjs. */
import { describe, expect, it } from 'vitest';
import { ARRANGEMENTS, MAX_CHARTS, cellsOf, count, icon } from '../../src/app/grid/arrange';
import { parseInterval, TF_LIST } from '../../src/app/grid/interval';

describe('arrangements', () => {
  it('13 of them, 1 to 4 charts, chart 1 at the top left of each', () => {
    expect(ARRANGEMENTS.length).toBe(13);
    expect(ARRANGEMENTS.map(count).sort()).toEqual([1, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4]);
    expect(Math.max(...ARRANGEMENTS.map(count))).toBe(MAX_CHARTS);
    expect(ARRANGEMENTS.every(a => a.m[0][0] === 0)).toBe(true);
  });
  for (const [W, H] of [[1039, 554], [520, 300], [1755, 781]]) it(`their charts tile ${W} × ${H}: no overlap, only the 1 px dividers left`, () => {
    for (const a of ARRANGEMENTS) {
      const cs = cellsOf(a, W, H), R = a.m.length, C = a.m[0].length, owner = new Int8Array(W * H).fill(-1);
      let overlap = 0;
      for (const c of cs) for (let y = c.y; y < c.y + c.h; y++) for (let x = c.x; x < c.x + c.w; x++) { if (owner[y * W + x] >= 0) overlap++; owner[y * W + x] = c.k }
      let free = 0; for (let i = 0; i < owner.length; i++) if (owner[i] < 0) free++;
      const inside = cs.every(c => c.x >= 0 && c.y >= 0 && c.x + c.w <= W && c.y + c.h <= H && Number.isInteger(c.w) && Number.isInteger(c.h));
      expect({ id:a.id, ks:cs.map(c => c.k), overlap, inside, dividersOnly:free <= (C - 1) * H + (R - 1) * W }).toEqual({ id:a.id, ks:[...Array(count(a)).keys()], overlap:0, inside:true, dividersOnly:true });
    }
  });
  it('the icon is 22 × 16, one frame, one line between two charts (UD238 option 1)', () => {
    for (const a of ARRANGEMENTS) { const s = icon(a); expect(s).toContain('width="22" height="16"'); expect(s.match(/<rect/g)!.length).toBe(1) }
    expect(icon(ARRANGEMENTS[0])).not.toContain('<path');
    expect((icon(ARRANGEMENTS.find(a => a.id === '4q')!).match(/[VH]/g) || []).length).toBe(4);
  });
});
describe('Change interval', () => {
  it('reads minutes, hours, days, weeks and months as the Terminal\'s timeframes', () => {
    expect(parseInterval('15')).toEqual({ tf:'15m', hint:'15 minutes' });
    expect(parseInterval('5')).toEqual({ tf:'5m', hint:'5 minutes' });
    expect(parseInterval('60')).toEqual({ tf:'1h', hint:'1 hour' });
    expect(parseInterval('240')).toEqual({ tf:'4h', hint:'4 hours' });
    expect(parseInterval('4h')).toEqual({ tf:'4h', hint:'4 hours' });
    expect(parseInterval('1d')).toEqual({ tf:'D', hint:'1 day' });
    expect(parseInterval('W')).toEqual({ tf:'W', hint:'1 week' });
    expect(parseInterval('1M')).toEqual({ tf:'M', hint:'1 month' });
    expect(Object.values({ a:'15', b:'60', c:'1d' }).every(v => TF_LIST.includes(parseInterval(v).tf!))).toBe(true);
  });
  it('says what it has no timeframe for', () => {
    expect(parseInterval('30')).toEqual({ hint:'30 minutes · not available' });
    expect(parseInterval('2h')).toEqual({ hint:'2 hours · not available' });
    expect(parseInterval('3d').tf).toBeUndefined();
    expect(parseInterval('x').tf).toBeUndefined();
    expect(parseInterval('')).toEqual({ hint:'' });
  });
});
