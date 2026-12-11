/* The price chart's lots pane (src/lw.ts, the stock window): the group's net lots per session. The user 2026-12-06
   ("net lotsnya kok kosong yah"): on the beta the pane drew a flat 0 for every stock. Its cause is the market's, not an
   index: on one board every lot one broker-side bought, another sold, so the group of every broker-side (Show All,
   Investor All, every broker, the page's default) sums to exactly 0 each session. These tests hold both halves: the
   pane's sum is the positions' own net lots, session by session, read straight from the stock's broker rows (an index
   or key mismatch fails here, with the pane all 0 while its sides traded), and a group that nets out is named so
   (M.netsOut: the pane says why instead of drawing a flat line). */
import { describe, expect, it } from 'vitest';
import * as M from '../src/model.ts';
import type { StockBundle } from '../src/types.ts';
import { build } from './fixture/files.ts';

const B = build();
/** the reference: each period session's net lots of the broker-sides `keys`, from the answer's rows by date (the basis
    factor of the rows after an ex date applied, CONTRACT.md 2.2), without the prepared arrays */
function fromRows(b: StockBundle, keys: Set<string>, dates: string[]): number[] {
  const basis = M.basisOf(b.basis), by = new Map(dates.map(d => [d, 0]));
  b.broker.d.forEach((d, k) => {
    const key = `${b.broker.b[k]}-${b.broker.i[k] === 'F' ? 'F' : 'D'}`;
    if (by.has(d) && keys.has(key)) by.set(d, (by.get(d) as number) + (+b.broker.bl[k] - +b.broker.sl[k]) * M.factorAt(basis, d));
  });
  return dates.map(d => by.get(d) as number);
}
/** every broker row of a stock answered by a counter-party: one more XJ-F row per date takes the rest (one board clears) */
function cleared(b: StockBundle): StockBundle {
  const x = JSON.parse(JSON.stringify(b)) as StockBundle, r = x.broker, rest = new Map<string, number>();
  r.d.forEach((d, k) => rest.set(d, (rest.get(d) ?? 0) + +r.bl[k] - +r.sl[k]));
  rest.forEach((v, d) => { if (!v) return; r.d.push(d); r.b.push('XJ'); r.i.push('F'); r.bl.push(Math.max(0, -v)); r.sl.push(Math.max(0, v)); r.bv.push(Math.max(0, -v) * 100 * 1000); r.sv.push(Math.max(0, v) * 100 * 1000) });
  return x;
}
const FILTERS: Partial<M.Filters>[] = [{}, { typ: 'F' }, { typ: 'D' }, { st: 'uw' }, { st: 'pf' }, { beh: 'dipadd' }, { brk: ['XA-D', 'XC-F', 'XE-D'] }];

describe('the lots pane: the group net lots per session', () => {
  it('is the positions\' own net lots, session by session, for every stock, period and filter', () => {
    let some = 0;
    for (const t of Object.keys(B.bundles)) {
      const prep = M.prepareStock(B.bundles[t], B.meta.as_of);
      for (const p of B.meta.periods) {
        const rg = M.rangeOf(prep.dates, p.from, B.meta.as_of); if (!rg) continue;
        for (const f of FILTERS) {
          const F = { ...M.fresh(), ...f } as M.Filters, R = M.computeStock(prep, B.u.info.get(t) as M.StockInfo, rg.s0, rg.E, F);
          const keys = new Set(R.positions.map(q => q.key)), g = M.groupNetLots(prep, keys, R.s0, R.W);
          const want = fromRows(B.bundles[t], keys, prep.dates.slice(R.s0, R.E));
          expect(g.length).toBe(R.W);
          want.forEach((v, i) => expect(g[i]).toBeCloseTo(v, 6));
          // the beta's defect as it looked: all 0 while the positions traded and their rows do not net out
          if (want.some(v => Math.abs(v) >= 0.5)) { some++; expect(M.netsOut(g, R.positions)).toBe(false) }
        }
      }
    }
    expect(some).toBeGreaterThan(100);
  });
  it('says the group nets out when it is every broker-side of a board that clears, and not once a filter narrows it', () => {
    const prep = M.prepareStock(cleared(B.bundles.AAAA), B.meta.as_of), p = B.meta.periods.find(x => x.key === '3M') as { from: string };
    const rg = M.rangeOf(prep.dates, p.from, B.meta.as_of) as { s0: number; E: number };
    const at = (f: Partial<M.Filters>) => { const R = M.computeStock(prep, B.u.info.get('AAAA') as M.StockInfo, rg.s0, rg.E, { ...M.fresh(), ...f } as M.Filters); return { R, g: M.groupNetLots(prep, new Set(R.positions.map(q => q.key)), R.s0, R.W) } };
    const all = at({});
    expect(all.R.positions.some(q => q.buyL || q.sellL)).toBe(true);
    expect(Array.from(all.g).every(v => v === 0)).toBe(true);
    expect(M.netsOut(all.g, all.R.positions)).toBe(true);
    expect(all.R.row.netL).toBe(0);                         // the table's Group net lots of that group: 0 for the same reason
    for (const f of [{ typ: 'F' }, { typ: 'D' }, { st: 'uw' }] as Partial<M.Filters>[]) { const x = at(f); expect(M.netsOut(x.g, x.R.positions)).toBe(false) }
    expect(M.netsOut(new Float64Array(5), [])).toBe(false);   // no side traded: an empty group, not one that nets out
  });
  // UD188, ERRORS M641 (the user 2026-12-10: "meskipun saya sudah mengklik sebuah broker, tapi tidak muncul big day
  // arrows"): the arrows were the group's alone; on a board that clears the group has none, while one broker-side has its own
  it('finds no big-day runs in a group that nets out, and a broker-side of that board has its own', () => {
    const prep = M.prepareStock(cleared(B.bundles.AAAA), B.meta.as_of), p = B.meta.periods.find(x => x.key === '3M') as { from: string };
    const rg = M.rangeOf(prep.dates, p.from, B.meta.as_of) as { s0: number; E: number }, n = rg.E - rg.s0;
    const R = M.computeStock(prep, B.u.info.get('AAAA') as M.StockInfo, rg.s0, rg.E, M.fresh());
    const mx = (g: Float64Array) => Math.max(...Array.from(g, Math.abs)) || 1;
    const all = M.groupNetLots(prep, new Set(R.positions.map(q => q.key)), rg.s0, n);
    expect(M.bigRuns(all, mx(all))).toEqual([]);
    const side = R.positions.find(q => q.buyL || q.sellL) as M.Pos, one = M.groupNetLots(prep, new Set([side.key]), rg.s0, n);
    expect(M.bigRuns(one, mx(one)).length).toBeGreaterThan(0);
  });
  it('puts one arrow per run of same-sign big days, on its biggest day, with the run\'s total and length', () => {
    // max 100: big from 25; days 1-2 a buy run (30 + 100), day 3 small, day 4 a sell, day 5 a buy again, day 6 zero
    expect(M.bigRuns([5, 30, 100, 10, -40, 25, 0], 100)).toEqual([{ at: 2, sum: 130, days: 2 }, { at: 4, sum: -40, days: 1 }, { at: 5, sum: 25, days: 1 }]);
    expect(M.bigRuns([0, 0, 0], 1)).toEqual([]);              // a flat series: no arrow, whatever its scale
    expect(M.bigRuns([-30, -50, 40], 50)).toEqual([{ at: 1, sum: -80, days: 2 }, { at: 2, sum: 40, days: 1 }]);
  });
});
