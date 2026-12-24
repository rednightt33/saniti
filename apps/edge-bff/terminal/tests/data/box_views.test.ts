/* EXEC-REFINE-23DEC D12, D19, D21: the Broker Inventory and Loaders boxes ("Lines until", sortable columns) and the right panel
   chart's room past the last date */
import { describe, expect, it } from 'vitest';
import { boxOrder, pickedEnd, untilLatest } from '../../src/app/flowIndicators';
import { invRoom } from '../../src/app/broker';
import { sortClick } from '../../../shared/table-sort';

describe('a period picked on the chart (D19)', () => {
  it('has an end only when a start and an end are days: the view and a chart saved with a start alone have none', () => {
    expect(pickedEnd({ start:'2026-07-29', end:'2026-08-29' })).toBe('2026-08-29');
    expect(pickedEnd({ start:'2026-07-29T00:00', end:'2026-08-29T09:00' })).toBe('2026-08-29');
    for (const p of [{ start:'view', end:'view' }, { start:'2026-07-29' }, { start:'2026-07-29', end:'view' }, {}, null]) expect(pickedEnd(p)).toBeNull();
  });
  it('the lines stop at the end of the pick unless Latest data is chosen', () => {
    expect(untilLatest({})).toBe(false); expect(untilLatest({ until:'pick' })).toBe(false); expect(untilLatest({ until:'latest' })).toBe(true);
  });
});

describe('the boxes\' rows (D21)', () => {
  const R = [{ b:'XL', net:10, d5:null }, { b:'AK', net:-9, d5:3 }, { b:'BK', net:3, d5:-1 }];
  const at = (r: any, k: string) => r[k], order = (s: any) => boxOrder(R, s, at).map(r => r.b);
  it('a figure sorts high to low first, the name A to Z, a second click turns it round, a missing figure is last either way', () => {
    let s = sortClick([], 'net', false); expect(order(s)).toEqual(['XL', 'BK', 'AK']);
    s = sortClick(s, 'net', false); expect(order(s)).toEqual(['AK', 'BK', 'XL']);
    expect(order(sortClick([], 'b', true))).toEqual(['AK', 'BK', 'XL']);
    const d = sortClick([], 'd5', false); expect(order(d)).toEqual(['AK', 'BK', 'XL']); expect(order(sortClick(d, 'd5', false))).toEqual(['BK', 'AK', 'XL']);
  });
  it('no key: the rows as they come', () => { expect(order([])).toEqual(['XL', 'AK', 'BK']) });
});

describe('the right panel\'s Broker inventory chart (D12)', () => {
  it('keeps 12% of the plot empty past the last session, less when newer sessions stand out of view', () => {
    for (const n of [40, 189]) { const r = invRoom(n, 0); expect(r / (n + r)).toBeCloseTo(0.12, 6) }
    expect(invRoom(189, 5)).toBeCloseTo(invRoom(189, 0) - 5, 6); expect(invRoom(40, 300)).toBe(0);
  });
});
