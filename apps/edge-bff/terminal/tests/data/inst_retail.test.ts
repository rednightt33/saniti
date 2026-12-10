// UD185 (the user 2026-12-10): the sums the Institutional vs Retail window draws beside FL34 (app/instRetail.ts): a group's
// net per candle and each broker's net over a period, on an investor and a board choice, from the same broker rows FL34 reads.
import { describe, expect, it } from 'vitest';
import { flowRows } from '../../src/calc/flow';
import { brokerNets, groupNets } from '../../src/app/instRetail';

const D = ['2026-01-05', '2026-01-06', '2026-01-07'];
const r = (d: string, b: string, i: string, m: string, bv: number, sv: number) => ({ d, b, i, m, bv, sv, bl:1, sl:1, bf:1, sf:1 });
const at = new Map(D.map((d, k) => [d, k]));
const R = flowRows([r(D[0], 'II', 'Foreign', 'Regular', 100, 30), r(D[0], 'II', 'Domestic', 'Nego', 50, 0), r(D[0], 'RR', 'Domestic', 'Regular', 10, 40),
  r(D[2], 'II', 'Domestic', 'Regular', 0, 20), r(D[2], 'XX', 'Foreign', 'Regular', 70, 0)], D.length, d => at.get(d) ?? -1);

describe('Institutional vs Retail window sums', () => {
  it('a group net per candle, every row of its brokers, or one investor type and board', () => {
    expect(groupNets(R, new Set(['II']), null, null)).toEqual([120, 0, -20]);
    expect(groupNets(R, new Set(['II']), 'Foreign', null)).toEqual([70, 0, 0]);
    expect(groupNets(R, new Set(['II']), null, 'Regular')).toEqual([70, 0, -20]);
    expect(groupNets(R, new Set(['II', 'RR']), 'Domestic', 'Regular')).toEqual([-30, 0, -20]);
  });
  it("each broker's net over a period, both ends included", () => {
    expect([...brokerNets(R, 0, 2, null, null)].sort()).toEqual([['II', 100], ['RR', -30], ['XX', 70]]);
    expect([...brokerNets(R, 1, 2, 'Foreign', 'Regular')]).toEqual([['XX', 70]]);
  });
});
