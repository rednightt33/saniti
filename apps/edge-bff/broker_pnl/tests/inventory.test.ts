/* Who holds the inventory (UD142, the user 2026-12-06) and a window's working set of brokers: a broker-side's Corr. is the
   page's Corr. (model.ts daily) of a group of that one side, "—" under 20 sessions; the layers (ten, the selected and the
   added brokers kept, a least share); the working set (none means no row, one added means that one). The views are
   checked in the browser (tests/look/check.mjs, steps IV and WS). */
import { describe, expect, it } from 'vitest';
import * as M from '../src/model.ts';
import { build } from './fixture/files.ts';

const B = build({ extra: 0 });
const at = (t: string, key = '3M', F: Partial<M.Filters> = {}) => {
  const prep = M.prepareStock(B.bundles[t], B.meta.as_of), p = B.meta.periods.find(x => x.key === key) as { from: string };
  const rg = M.rangeOf(prep.dates, p.from, B.meta.as_of) as { s0: number; E: number };
  return { prep, rg, R: M.computeStock(prep, B.u.info.get(t) as M.StockInfo, rg.s0, rg.E, { ...M.fresh(), ...F } as M.Filters) };
};

describe('a broker-side\'s Corr. (definition A)', () => {
  it('is the page\'s Corr. of a group of that one side, for every side of every stock', () => {
    let n = 0;
    for (const t of Object.keys(B.bundles)) {
      const { prep, rg, R } = at(t);
      for (const p of R.positions) {
        // the page's own figure for a group of one: the Broker filter set to this side alone
        const one = M.computeStock(prep, B.u.info.get(t) as M.StockInfo, rg.s0, rg.E, { ...M.fresh(), brk: [p.key] });
        const c = M.sideCorr(p, prep, rg.s0, rg.E);
        if (M.fin(one.row.corr)) { expect(c).toBeCloseTo(one.row.corr, 12); n++ } else expect(Number.isNaN(c)).toBe(true);
      }
    }
    expect(n).toBeGreaterThan(50);
  });
  it('is unknown under 20 sessions (20D holds 20; a custom period of 19 does not)', () => {
    const prep = M.prepareStock(B.bundles.AAAA, B.meta.as_of), E = prep.dates.indexOf(B.meta.as_of) + 1;
    const short = M.computeStock(prep, B.u.info.get('AAAA') as M.StockInfo, E - 19, E, M.fresh());
    expect(short.positions.length).toBeGreaterThan(0);
    for (const p of short.positions) expect(Number.isNaN(M.sideCorr(p, prep, E - 19, E))).toBe(true);
    const ok = M.computeStock(prep, B.u.info.get('AAAA') as M.StockInfo, E - 20, E, M.fresh());
    expect(ok.positions.some(p => M.fin(M.sideCorr(p, prep, E - 20, E)))).toBe(true);
  });
});

describe('the layers', () => {
  const { R } = at('AAAA');
  const hold = R.positions.filter(p => p.inv > 0).sort((a, b) => b.inv - a.inv);
  it('draws the ten largest holders, the rest as Other', () => {
    const L = M.invLayers(R.positions, { n: 10 });
    expect(L.top.map(p => p.key)).toEqual(hold.slice(0, 10).map(p => p.key));
    expect(L.rest.map(p => p.key).sort()).toEqual(hold.slice(10).map(p => p.key).sort());
    expect(M.invLayers(R.positions, { n: 4 }).top).toHaveLength(4);
    expect(M.invLayers(R.positions, { n: Infinity }).top).toHaveLength(hold.length);
  });
  it('keeps the selected and the added brokers as layers in place of the last ones', () => {
    const a = hold[hold.length - 1].key, b = hold[hold.length - 2].key;
    const L = M.invLayers(R.positions, { n: 10, keep: [a, b] });
    expect(L.top).toHaveLength(10);
    expect(L.top.map(p => p.key)).toEqual([...hold.slice(0, 8).map(p => p.key), b, a]);
    expect(M.invLayers(R.positions, { n: 10, keep: ['NOPE-D'] }).top.map(p => p.key)).toEqual(hold.slice(0, 10).map(p => p.key));
  });
  it('sends the holders below the least share to Other, unless they are kept', () => {
    const tot = hold.reduce((s, p) => s + p.inv, 0), small = hold.filter(p => p.inv / tot < 0.05);
    expect(small.length).toBeGreaterThan(0);
    const L = M.invLayers(R.positions, { n: Infinity, minShare: 0.05 });
    expect(L.top.every(p => p.inv / tot >= 0.05)).toBe(true);
    expect(L.rest.map(p => p.key).sort()).toEqual(small.map(p => p.key).sort());
    expect(M.invLayers(R.positions, { n: Infinity, minShare: 0.05, keep: [small[0].key] }).top.some(p => p.key === small[0].key)).toBe(true);
  });
  it('ranks by Corr., Avg or vs cost when asked', () => {
    const { prep, rg } = at('AAAA'), c = (p: M.Pos) => M.sideCorr(p, prep, rg.s0, rg.E);
    const L = M.invLayers(R.positions, { n: 3, rank: 'corr', corr: c });
    const want = hold.slice().sort((x, y) => (M.fin(c(y)) ? c(y) : -9) - (M.fin(c(x)) ? c(x) : -9)).slice(0, 3).map(p => p.key);
    expect(L.top.map(p => p.key)).toEqual(want);
    expect(M.invLayers(R.positions, { n: 1, rank: 'dist' }).top[0].pct).toBe(Math.min(...hold.map(p => (M.fin(p.pct) ? p.pct : 0))));
  });
});

describe('a window\'s working set of brokers (the user 2026-12-06: "remove all broker ... start from scratch")', () => {
  const { R } = at('AAAA');
  it('All brokers: every side; Remove all: none; one added: exactly that one; two: those two', () => {
    expect(M.workingSet(R.positions, null)).toEqual(R.positions);
    expect(M.workingSet(R.positions, [])).toEqual([]);
    const k = R.positions[3].key;
    expect(M.workingSet(R.positions, [k]).map(p => p.key)).toEqual([k]);
    const two = [R.positions[5].key, R.positions[1].key];
    expect(M.workingSet(R.positions, two).map(p => p.key)).toEqual([R.positions[1].key, R.positions[5].key]);
    // its layers are its sides
    expect(M.invLayers(M.workingSet(R.positions, two), { n: Infinity }).hold.every(p => two.includes(p.key))).toBe(true);
  });
});
