/* ERRORS M1401, M1402: the lots on one share basis (shared/price-basis.ts). Made-up figures in the shape of a real case: a 1:5
   split whose broker files change basis two sessions before the ex date and whose trade flow changes on the ex date. */
import { describe, expect, it } from 'vitest';
import { basisRows, brokerSteps, lotFactor, scaledLots, tradedSteps } from '../../../shared/price-basis';
import { onPriceBasis } from '../../src/data/worker';

const block = (o: Partial<Record<string, unknown[]>>) => ({ basis:{ ex:['2026-12-18'], type:['STOCK_SPLIT'], factor:[1], status:['pending'], price:['adjusted'], terms:[5], step_of:[null], decided:['2027-01-08'], ...o } });
const day = (n: number) => new Date(Date.UTC(2026, 10, 2 + n)).toISOString().slice(0, 10);      // 2 Nov 2026 on
const days = Array.from({ length:50 }, (_, k) => day(k)).filter(d => ![0, 6].includes(new Date(d).getUTCDay()));

describe('the basis block', () => {
  it('reads the published columns, the oldest first, and leaves an unreadable row out', () => {
    const r = basisRows([block({ ex:['2026-12-18', 'x', '2024-01-02'], type:['STOCK_SPLIT', 'STOCK_SPLIT', 'BONUS_SHARE'], factor:[1, 2, 1.1], status:['pending', 'terms', 'terms'], price:[], terms:[5, 2, 1.1], step_of:[], decided:[] })]);
    expect(r.map(x => [x.ex, x.type, x.factor, x.terms])).toEqual([['2024-01-02', 'BONUS_SHARE', 1.1, 1.1], ['2026-12-18', 'STOCK_SPLIT', 1, 5]]);
    expect(basisRows([{ rows:[] }, null])).toEqual([]);
  });
});
describe('lots kept as traded (the trade flow)', () => {
  it('every date before the ex date times the terms, the ex date itself not', () => {
    const f = lotFactor(tradedSteps(basisRows([block({})])));
    expect([f('2026-12-16'), f('2026-12-17'), f('2026-12-18'), f('2026-12-23')]).toEqual([5, 5, 1, 1]);
  });
  it('two actions multiply; a rights issue counts only where the prices carry it', () => {
    const b = (price: string) => basisRows([block({ ex:['2024-05-02', '2025-05-02'], type:['STOCK_SPLIT', 'RIGHTS_ISSUE'], factor:[1, 1], status:['', ''], price:['adjusted', price], terms:[2, 1.25], step_of:[null, null] })]);
    expect(lotFactor(tradedSteps(b('adjusted')))('2024-01-01')).toBeCloseTo(2.5, 12);
    expect(lotFactor(tradedSteps(b('raw')))('2024-01-01')).toBe(2);
  });
  it('a weekly candle across the split reads the price gap of one basis', () => {
    /* two sessions on each side, the same prices bought and sold: the gap is 0 on one basis, far from it as traded */
    const f = lotFactor(tradedSteps(basisRows([block({})])));
    const S = [['2026-12-15', 100, 50, 2700], ['2026-12-16', 80, 90, 2700], ['2026-12-18', 100, 500, 540], ['2026-12-21', 90, 700, 540]] as const;
    const gap = (g: (d: string) => number) => { let bv = 0, sv = 0, bl = 0, sl = 0; for (const [d, b, s, p] of S) { bv += b * 100 * p; sv += s * 100 * p; bl += b * g(d); sl += s * g(d) } return (bv / bl) / (sv / sl) - 1 };
    expect(Math.abs(gap(() => 1))).toBeGreaterThan(.2); expect(gap(f)).toBeCloseTo(0, 12);
  });
});
describe('the broker lots', () => {
  const split = days.indexOf('2026-12-18'), step = days.indexOf('2026-12-16');
  const sessions = days.map((d, k) => [d, k < step ? 2700 * (1 + k % 3 / 100) : 540 * (1 + k % 3 / 100), 540] as [string, number, number]);
  it('an undecided split is measured from the sessions: the step is where the files changed basis, not the ex date', () => {
    expect(split).toBeGreaterThan(step);
    expect(brokerSteps(basisRows([block({})]), sessions)).toEqual([{ ex:'2026-12-16', factor:5 }]);
  });
  it('no step where every session is already on the new basis, nor on fewer than three old ones', () => {
    expect(brokerSteps(basisRows([block({})]), sessions.map(([d, , c]) => [d, c, c]))).toEqual([]);
    expect(brokerSteps(basisRows([block({})]), sessions.slice(step - 2))).toEqual([]);
  });
  it('the publisher\'s decision is taken as written, one that says nothing changes nothing', () => {
    expect(brokerSteps(basisRows([block({ status:['terms'], factor:[5] })]), [])).toEqual([{ ex:'2026-12-18', factor:5 }]);
    expect(brokerSteps(basisRows([block({ status:['none'] })]), sessions)).toEqual([]);
  });
  it('onPriceBasis multiplies the lots alone, every board, and keeps documents that need nothing as they are', () => {
    const doc: any = { d:[], b:[], i:[], m:[], bl:[], sl:[], bv:[], sv:[], bf:[], sf:[] };
    sessions.forEach(([d, p]) => { for (const m of ['Regular', 'Nego']) { doc.d.push(d); doc.b.push('AA'); doc.i.push('Domestic'); doc.m.push(m); doc.bl.push(10); doc.sl.push(4); doc.bv.push(1000 * p); doc.sv.push(400 * p); doc.bf.push(1); doc.sf.push(1) } });
    const px = days.map(d => ({ d, c:540 })), [out] = onPriceBasis([doc], basisRows([block({})]), px) as any[];
    const at = (k: number) => [out.bl[2 * k], out.sl[2 * k], out.bl[2 * k + 1], out.bv[2 * k]];
    expect(at(0)).toEqual([50, 20, 50, doc.bv[0]]); expect(at(step)).toEqual([10, 4, 10, doc.bv[2 * step]]);
    expect(doc.bl[0]).toBe(10);
    expect(onPriceBasis([doc], [], px)[0]).toBe(doc);
  });
  it('scaledLots gives the same array when nothing is scaled', () => { const x = [1, 2]; expect(scaledLots(x, ['2026-12-21', '2026-12-22'], lotFactor([{ ex:'2026-12-18', factor:5 }]))).toBe(x) });
});
