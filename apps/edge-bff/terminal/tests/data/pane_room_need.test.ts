/* The panes that need more than their share of the chart (app/paneRoom.ts giveRoom): rows named on the axis are cut or stand off their names in a low pane */
import { describe, expect, it } from 'vitest';
import { giveRoom, PRICE_KEEPS } from '../../src/app/paneRoom';
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
describe('room for the panes that need it', () => {
  it('comes from the price pane, no more than is short, and the chart stays as high', () => { const px = [500, 140, 140, 220], out = giveRoom(px, new Map([[2, 180], [3, 200]])); expect(out).toEqual([460, 140, 180, 220]); expect(sum(out)).toBe(sum(px)); expect(px).toEqual([500, 140, 140, 220]) });
  it('leaves the price its part: where that is not enough each gets the same part of what it asked', () => { const px = [450, 275, 275], out = giveRoom(px, new Map([[1, 375], [2, 325]])); expect(out[0]).toBeCloseTo(1000 * PRICE_KEEPS, 9); expect([out[1] - 275, out[2] - 275]).toEqual([expect.closeTo(100 / 3, 9), expect.closeTo(50 / 3, 9)]); expect(sum(out)).toBeCloseTo(1000, 9) });
  it('changes nothing where nothing is asked, or the price has no more than its part', () => { expect(giveRoom([500, 100], new Map())).toEqual([500, 100]); expect(giveRoom([300, 700], new Map([[1, 900]]))).toEqual([300, 700]) });
});
