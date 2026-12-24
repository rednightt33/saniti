/* EXEC-REFINE-17DEC RF48 (UD512 A, the user 2026-12-19: "Go with 70%"; RF28, UD485 B, had made it 30 % on 2026-12-18): the price
   pane's auto-fit makes the visible candles fill 70 % of the pane, 8 % above and 22 % below them, the pictures the user chose from
   made with ROOM = { top:(1-F)*8/30, bottom:(1-F)*22/30 }, F = .7; a price axis stops at 0 (src/data/priceRoom.ts). The pages that
   use it: the main chart (and a multi-chart cell, the same page) and a compared asset on its own scale; the label spacing of
   ui/priceAxis.ts is not touched (its own test). Browser check: look_check11 "RF28" (the fit's check, its name kept). */
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PRICE_FILL, ROOM, roomed, withRoom } from '../../src/data/priceRoom';

const fill = (lo: number, hi: number, r: { minValue: number; maxValue: number }) => (hi - lo) / (r.maxValue - r.minValue);
const read = (p: string) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

describe('RF48 (RF28): the price pane fit (data/priceRoom.ts)', () => {
  it('the visible candles fill 70 % of the pane, 8 % above and 22 % below them, as the picture the user chose', () => {
    expect(PRICE_FILL).toBe(.7);
    expect(ROOM.top).toBeCloseTo(.08, 12);
    expect(ROOM.bottom).toBeCloseTo(.22, 12);
    expect(ROOM.top + ROOM.bottom + PRICE_FILL).toBeCloseTo(1, 12);
    for (const [lo, hi] of [[8700, 9150], [2500, 4000], [101.5, 103.25], [-12.5, 8.75]]) {
      const r = roomed(lo, hi);
      expect(fill(lo, hi, r)).toBeCloseTo(.7, 9);
      expect((r.maxValue - hi) / (lo - r.minValue)).toBeCloseTo(8 / 22, 9);
    }
  });
  it('the split is the one RF28 kept (8 : 22): at 30 % the same rule gave its pictures\' room', () => {
    expect((1 - .3) * 8 / 30).toBeCloseTo((1 - .3) * .08 / .3, 12); expect((1 - .3) * 22 / 30).toBeCloseTo((1 - .3) * .22 / .3, 12);
    expect(ROOM.top / ROOM.bottom).toBeCloseTo(.08 / .22, 12);
  });
  it('a price axis stops at 0: a stock that more than doubled in view does not read negative prices; returns may go below 0', () => {
    const r = roomed(100, 4800, 0);                         // the room below (0.31 × 4,700) would reach −1,377
    expect(r.minValue).toBe(0);
    expect(r.maxValue).toBeCloseTo(4800 + 4700 / .7 * ROOM.top, 9);
    expect(roomed(100, 4800, null).minValue).toBeLessThan(-1300);
    expect(roomed(1500, 4800, 0).minValue).toBeGreaterThan(0);   // at 70 % a stock that tripled in view keeps its room below
    expect(roomed(-20, 35, 0).minValue).toBeLessThan(-20);  // a series already below 0 (a return) is not held
    expect(roomed(8700, 9150, 0)).toEqual(roomed(8700, 9150));   // far from 0: nothing changes
  });
  it('a flat series and a single value keep a room (no zero range)', () => {
    const r = roomed(3010, 3010, 0);
    expect(r.maxValue).toBeGreaterThan(3010); expect(r.minValue).toBeLessThan(3010);
    expect(roomed(0, 0).maxValue - roomed(0, 0).minValue).toBeCloseTo((1 - .7) / .7, 9);   // a span of 1 widened, the value's own room
  });
  it('the provider widens the library\'s own range and passes an empty one through; the floor is read at each fit', () => {
    let mode: number | null = 0;
    const p = withRoom(() => mode);
    expect(p(() => null)).toBe(null);
    expect(p(() => ({ priceRange:null }))).toEqual({ priceRange:null });
    const r = p(() => ({ priceRange:{ minValue:100, maxValue:4800 }, margins:{ above:2, below:3 } }));
    expect(r.margins).toEqual({ above:2, below:3 }); expect(r.priceRange.minValue).toBe(0);
    mode = null; expect(p(() => ({ priceRange:{ minValue:100, maxValue:4800 } })).priceRange.minValue).toBeLessThan(0);
  });
  it('every price fit of the candle pane goes through it: the candles and the main line, a compared asset on its own scale', () => {
    const chart = read('src/app/chart.ts'), assets = read('src/app/assets.ts');
    expect(chart).not.toMatch(/const ROOM\b|\.08, *bottom:\.22 \}\s*;/);
    expect((chart.match(/autoscaleInfoProvider:withRoom/g) || []).length).toBe(2);     // the candles and the main line
    expect(assets).toMatch(/o\.scale === 'own' \? \{ autoscaleInfoProvider:ownRoom \}/);
    expect(assets).toMatch(/if \(o\.scale === 'own'\) chart\.priceScale\(scaleId\(a\)\)\.applyOptions\(\{ scaleMargins:\{ top:0, bottom:0 \} \}\)/);
  });
});
