/* The check of 2026-12-24 (agents_20261224-all-r1, area 5; ERRORS M1097). */
import { beforeAll, describe, expect, it } from 'vitest';
import { orderInTurn, orderRows, type SortKey } from '../../shared/table-sort.ts';
import { SECTOR_SHORT, sectorShort } from '../../shared/sector-names.ts';
import * as M from '../src/model.ts';
import * as P from '../src/panels.ts';
import { listCol, type ListRow } from '../src/charts.ts';
import { p3Html, spBase } from '../src/cards.ts';
import { rpAxis } from '../src/fmt.ts';
import { S } from '../src/state.ts';
import { boot } from './boot.ts';

beforeAll(boot);

describe('a table opens in the order its words name', () => {
  const rows = [{ t: 'INKP', b20: 13, n20: 900 }, { t: 'DRMA', b20: 19, n20: 10 }, { t: 'ASII', b20: 16, n20: 800 }, { t: 'PWON', b20: 19, n20: 20 }, { t: 'INDF', b20: 15, n20: 860 }, { t: 'ICBP', b20: 14, n20: 850 }];
  const get = (r: typeof rows[number], k: string) => (r as Record<string, string | number>)[k], keys = spBase('spcons');
  it('most buy days first, then net buy: 19 of 20 never stands under 13 of 20; clicked columns still add their ranks (UD250)', () => {
    expect(M.multiSort(rows, keys, get, true).map(r => r.t)).toEqual(['PWON', 'DRMA', 'ASII', 'INDF', 'ICBP', 'INKP']);
    expect(M.multiSort(rows, keys, get).map(r => r.t)).not.toEqual(['PWON', 'DRMA', 'ASII', 'INDF', 'ICBP', 'INKP']);
  });
  it('orderInTurn is orderRows for one key and keeps the rows\' order between equals', () => {
    const cmp = (a: { x: number }, b: { x: number }, { dir }: SortKey) => (a.x - b.x) * dir, r = [{ x: 1, i: 0 }, { x: 2, i: 1 }, { x: 1, i: 2 }], k: SortKey[] = [{ k: 'x', dir: -1 }];
    expect(orderInTurn(r, k, cmp)).toEqual(orderRows(r, k, cmp)); expect(orderInTurn(r, k, cmp).map(x => x.i)).toEqual([1, 0, 2]);
  });
});
describe('a ratio of 0', () => {
  const row = (t: string, v: number): ListRow => ({ t, v, txt: `${v}`, tone: 'down', bar: Math.log10(v) });
  it('draws its own bar whole and leaves the other rows their scale', () => {
    const w = [...listCol('h', 's', [row('WMPP', 0), row('VICI', 0.01), row('PADI', 0.1)]).matchAll(/style="width:([^%]+)%/g)].map(m => m[1]);
    expect(w).toEqual(['100.0', '100.0', '50.0']);
  });
});
describe('Net flow by sector', () => {
  it('a stock that did not trade adds nothing: its sector keeps its value; two sectors never share a name', () => {
    S.tab = 'who'; S.w.p3 = '5';
    const before = P.sectorSums('5'); if (typeof before === 'string') throw new Error(before);
    const sec = before.rows.find(r => r.n > 1 && r.val !== null)!, all = (P as unknown as { regValue: typeof P.regValue }).regValue;
    expect(sec.val).toBeGreaterThan(0); expect(all).toBeTypeOf('function');
    const st = S.base && 'ok' in S.base ? S.base.ok.stocks.find(s => s.sector === sec.sec && s.v5 !== null)! : null; expect(st).toBeTruthy();
    const v = st!.v5; st!.v5 = null;
    try { const now = P.sectorSums('5'); if (typeof now === 'string') throw new Error(now); expect(now.rows.find(r => r.sec === sec.sec)!.val).toBeCloseTo((sec.val as number) - (v as number), 2) } finally { st!.v5 = v }
    const html = p3Html('p3', before.rows, null), short = [...html.matchAll(/class="ns">([^<]+)</g)].map(m => m[1]);
    expect(new Set(short).size).toBe(short.length);
    expect(new Set(Object.values(SECTOR_SHORT)).size).toBe(Object.keys(SECTOR_SHORT).length); expect(sectorShort('Energy')).toBe('Energy');
  });
});
describe('axes', () => {
  it('a value traded has no plus sign, a net has', () => { expect(rpAxis(6e13, false)).toBe('60T'); expect(rpAxis(6e13)).toBe('+60T'); expect(rpAxis(-6e13)).toBe('\u221260T') });
});
describe('a broker pick on Nego + Cash', () => {
  const side = (b: string, v: number, f: 'F' | 'D' = 'D') => ({ b, f, v });
  const row = { d: '2026-12-23', t: 'BBCA', board: 'nego' as const, v: 78_700_000_000, px: 100, close: 100, prem: 0, fb: 5e9, fs: 0, single: false,
    buyers: [side('AK', 78_699_706_000, 'F'), side('BB', 294_000)], sellers: [side('ZP', 78_699_706_000), side('BB', 294_000)] };
  const f = { board: 'all' as const, brokers: ['BB'], cls: 'all', clsOf: new Map([['BB', 'retail'], ['ZP', 'retail']]) };
  it('counts what the picked brokers traded, not the rows they were in; the share keeps the stock\'s whole value', () => {
    const o = M.nrPerStock([M.nrOwn(row, f)]).get('BBCA')!;
    expect([o.v, o.all, o.nego, M.nrFNet(o)]).toEqual([294_000, 78_700_000_000, 294_000, 0]);
    expect(M.nrPerSession([M.nrOwn(row, f)], ['2026-12-23']).nego).toEqual([294_000]);
  });
  it('a class: the larger side, one client crossing itself once, its foreign clients alone; no pick leaves the row', () => {
    expect(M.nrOwn(row, { ...f, brokers: [], cls: 'retail' }).own).toEqual({ v: 78_700_000_000, fb: 0, fs: 0 });
    expect(M.nrOwn(row, { ...f, brokers: ['AK'] }).own).toEqual({ v: 78_699_706_000, fb: 78_699_706_000, fs: 0 });
    expect(M.nrOwn(row, { ...f, brokers: [] })).toBe(row);
  });
});
describe('names', () => {
  it('a ranked window heads its measure by its name', () => {
    const name = (id: string) => P.PANELS[id].rank!.cols('5').find(c => c.k === 'v')!.label;
    expect(['f1', 'f2', 'f3', 'f5', 'f6', 'p4', 'b2'].map(name)).toEqual(['Net', 'Buy ÷ sell', 'Score', 'CR3 − 3/k', 'Score', 'Net', 'Value']);
  });
  it('a preset names both windows alike', () => { expect(P.prevLabel('5')).toBe('5D') });
});
