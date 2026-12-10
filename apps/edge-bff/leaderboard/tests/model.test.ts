/* EXEC-LEADERBOARD: the page's pure computations (src/model.ts) against the calculation spec and the user's decisions of
   2026-12-07, and the AUDIT defects they close (D-01 dates matched by date, D-09 one Custom meaning, D-19 the Custom range,
   D-20 no zero history, D-30 a sum of what is shown). Made-up numbers only. */
import { describe, expect, it } from 'vitest';
import * as M from '../src/model.ts';
import type { NRRow } from '../src/types.ts';

describe('windows on a daily series', () => {
  const a = [1, -2, null, 4, 5, -1, 3];
  it('sums a window ending at an index; a session without a trade is 0; outside the series is null', () => {
    expect(M.winSum(a, 6, 3)).toBe(7);
    expect(M.winSum(a, 3, 2)).toBe(4);
    expect(M.winSum(a, 1, 3)).toBeNull();
  });
  it('a window with no value at all has no figure, as the publisher\'s value_* and fnet_* (C1207-A05)', () => {
    expect(M.sumRange([null, null], 0, 1)).toBeNull();
    expect(M.sumRange([5, null, null, null], 1, 3)).toBeNull();           // a 10D window of a stock that did not trade
    expect(M.sumRange([5, null, 2, null], 1, 3)).toBe(2);                 // one session with a value: its sum
    expect(M.winSum([null, null, null], 2, 2)).toBeNull();
  });
  it('a window is found on the dates of the series it reads, never by another list\'s indexes (C1207-E01)', () => {
    // the page's group (overview-stocks, 4 dates) and a worker group (6 dates, two earlier): the same window, other indexes
    const page = ['2026-11-04', '2026-11-05', '2026-11-06', '2026-11-09'], worker = ['2026-10-30', '2026-11-03', ...page];
    expect(M.winOn(page, { n: 3, end: '2026-11-09' })).toEqual([1, 3]);
    expect(M.winOn(worker, { n: 3, end: '2026-11-09' })).toEqual([3, 5]);
    expect(M.winOn(worker, { from: '2026-11-05', to: '2026-11-09' })).toEqual([3, 5]);
    expect(M.winOn(page, { from: '2026-11-05', to: '2026-11-06' })).toEqual([1, 2]);
    // a range that starts before the series cannot be answered (never cut to the part the series has: C1207-F03)
    expect(M.winOn(page, { from: '2026-11-03', to: '2026-11-09' })).toBeNull();
    expect(M.winOn(page, { n: 5, end: '2026-11-09' })).toBeNull();
    expect(M.winOn(page, { from: '2026-11-07', to: '2026-11-08' })).toBeNull();     // no session in it
  });
  it('counts buy and sell days and the streak up to the last session', () => {
    expect(M.buyDays(a, 0, 6)).toBe(4);
    expect(M.sellDays(a, 0, 6)).toBe(2);
    expect(M.streak(a, 6)).toBe(1);
    expect(M.streak([1, -1, -2, -3], 3)).toBe(-3);
    expect(M.streak([1, 2, null], 2)).toBe(0);
  });
  it('a percentile counts the comparators strictly below and needs at least 60 of the previous 252 (decision 9)', () => {
    const s = Array.from({ length: 80 }, (_, i) => i);            // rising: every earlier window is below the last
    expect(M.pctlOwn(s, 79, 5)).toBe(100);
    expect(M.pctlOwn(s, 79, 5, 60, 252)).toBe(100);
    expect(M.pctlOwn(s.slice(0, 50), 49, 5)).toBeNull();           // 45 comparators: no figure
    const flat = Array.from({ length: 80 }, () => 1);
    expect(M.pctlOwn(flat, 79, 5)).toBe(0);                        // ties are not below
  });
  it('the 5-session percentile is the publisher\'s and the worker\'s rule: a window over a missing session is skipped', () => {
    // the cases of apps/terminal-publisher/tests/test_leaderboard.py and apps/broker-pnl-worker/tests/leaderboard.test.ts
    // (leaderboard.py zscore printed 86.15 with 65 comparators, 86.67 with 60 after the gap)
    const s7 = Array.from({ length: 70 }, (_, k) => k % 7), r2 = (v: number | null) => (v === null ? null : Math.round(v * 100) / 100);
    expect(r2(M.pctlOwn(s7, 69, 5))).toBe(86.15);
    const gap: (number | null)[] = [...s7]; gap[30] = null;
    expect(r2(M.pctlOwn(gap, 69, 5))).toBe(86.67);
    expect(M.pctlOwn([...s7.slice(0, -1), null], 69, 5)).toBeNull();      // no window now
  });
  it('net ÷ value needs both figures', () => {
    expect(M.netPerValue(10, 100, 2)).toBe(5);
    expect(M.netPerValue(null, 100, 2)).toBeNull();
    expect(M.netPerValue(10, 0, 2)).toBeNull();
  });
});

describe('dates (D-01, D-09, D-19)', () => {
  const ds = ['2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-09'];
  it('finds the last date at or before a day', () => {
    expect(M.endIdx(ds, '2026-11-08')).toBe(3);
    expect(M.endIdx(ds, '2026-11-02')).toBe(-1);
    expect(M.startIdx(ds, '2026-11-07')).toBe(4);
  });
  it('snaps a Custom range to broker sessions and fixes a start after the end', () => {
    expect(M.snapRange(ds, '2026-11-04', '2026-11-08')).toEqual({ a: 1, b: 3, fixed: false });
    expect(M.snapRange(ds, '2026-11-09', '2026-11-05')).toEqual({ a: 1, b: 2, fixed: true });
  });
  it('matches another date list by date, never by position', () => {
    const src = { dates: ['2026-11-04', '2026-11-05', '2026-11-09'], byT: new Map([['AAAA', [1, 2, 3]]]) };
    expect(M.aligned(src, 'AAAA', ds)).toEqual([null, 1, 2, null, 3]);
    expect(M.aligned(src, 'AAAA', src.dates, -1)).toEqual([-1, -2, -3]);
    expect(M.aligned(src, 'ZZZZ', ds)).toBeUndefined();
  });
});

describe('ranks', () => {
  const rows = [5, -3, 0, 9, -7, 2].map((v, i) => ({ t: 'T' + i, v, x: null }));
  it('splits into the largest positives and the smallest negatives, zero in neither', () => {
    const [a, b] = M.sides(rows, 2);
    expect(a.map(r => r.v)).toEqual([9, 5]);
    expect(b.map(r => r.v)).toEqual([-7, -3]);
  });
  it('splits ratios around 1 (f2)', () => {
    const [a, b] = M.sides([{ t: 'A', v: 2, x: 0 }, { t: 'B', v: 0.5, x: 0 }, { t: 'C', v: 1, x: 0 }], 5, 1);
    expect(a.map(r => r.t)).toEqual(['A']); expect(b.map(r => r.t)).toEqual(['B']);
  });
  it('levels of the top-3 score (FL24)', () => {
    expect([12, 7, 0, -7, -12, null].map(M.tbLevel)).toEqual(['bigAcc', 'acc', 'neu', 'dist', 'bigDist', null]);
  });
  it('f5: CR3 − 3/k with k ≥ 10, a percentile within five buyer-count groups', () => {
    const items = Array.from({ length: 25 }, (_, i) => ({ t: 'S' + i, k: 10 + i, cr3: 0.3 + (i % 5) * 0.1 })).concat([{ t: 'LOW', k: 5, cr3: 0.9 }, { t: 'NUL', k: null as never, cr3: 0.5 }]);
    const m = M.f5Scores(items);
    expect(m.has('LOW')).toBe(false); expect(m.has('NUL')).toBe(false);
    expect(m.get('S0')!.e).toBeCloseTo(0.3 - 0.3, 9);
    const g0 = ['S0', 'S1', 'S2', 'S3', 'S4'].map(t => m.get(t)!.p);
    expect(Math.min(...g0)).toBe(0); expect(Math.max(...g0)).toBe(100);
  });
  it('the treemap covers its box with every positive value', () => {
    const r = M.squarify([4, 3, 2, 1], 0, 0, 100, 50);
    expect(r).toHaveLength(4);
    expect(r.reduce((s, q) => s + q.w * q.h, 0)).toBeCloseTo(5000, 3);
  });
});

describe('the non-regular rows (decision 3: one row per stock, day and board)', () => {
  const row = (d: string, t: string, board: 'nego' | 'cash', v: number, prem: number | null, b: string, s: string, fb = 0, fs = 0): NRRow =>
    ({ d, t, board, v, px: 100 * (1 + (prem ?? 0) / 100), close: 100, prem, fb, fs, buyers: [{ b, f: 'D', v }], sellers: [{ b: s, f: 'F', v }], single: true });
  const rows = [row('2026-11-06', 'AAAA', 'nego', 100, 2, 'YP', 'AK', 0, 100), row('2026-11-09', 'AAAA', 'cash', 300, -2, 'CC', 'YP', 300, 0), row('2026-11-09', 'BBBB', 'nego', 50, null, 'XL', 'BK')];
  it('a row counts for a broker pick or a class when its buyer or its seller is in it', () => {
    const f = { board: 'all' as const, brokers: ['AK'], cls: 'all', clsOf: new Map([['XL', 'inst']]) };
    expect(rows.filter(r => M.nrKeep(r, f)).length).toBe(1);
    expect(rows.filter(r => M.nrKeep(r, { ...f, brokers: [], cls: 'inst' })).map(r => r.t)).toEqual(['BBBB']);
    expect(rows.filter(r => M.nrKeep(r, { ...f, brokers: [], board: 'cash' })).length).toBe(1);
  });
  it('per stock: the value-weighted premium (null when a row has none), the price, the foreign net', () => {
    const m = M.nrPerStock(rows);
    expect(M.nrPrem(m.get('AAAA')!)).toBeCloseTo((2 * 100 - 2 * 300) / 400, 9);
    expect(M.nrPrem(m.get('BBBB')!)).toBeNull();
    expect(M.nrFNet(m.get('AAAA')!)).toBe(200);
    expect(m.get('AAAA')!.nego).toBe(100); expect(m.get('AAAA')!.cash).toBe(300);
  });
  it('per session: Nego and Cash on the sessions given', () => {
    expect(M.nrPerSession(rows, ['2026-11-06', '2026-11-09'])).toEqual({ nego: [100, 50], cash: [0, 300] });
  });
  it('× own average: no figure when the history is shorter than a year and the window (D-20)', () => {
    const per = Array.from({ length: 300 }, (_, i) => (i === 299 ? 50 : 10));
    expect(M.ownAvgRatio(per, 299, 5, 0)).toBeCloseTo(90 / 50, 9);
    expect(M.ownAvgRatio(per, 299, 5, 100)).toBeNull();
  });
});

describe('tables', () => {
  it('sorts by up to three keys, nulls last whatever the direction; a third click removes a key (LB-I56)', () => {
    const rows = [{ a: 1, b: 'x' }, { a: null, b: 'y' }, { a: 3, b: 'z' }, { a: 1, b: 'w' }];
    const get = (r: any, k: string) => r[k];
    expect(M.multiSort(rows, [{ k: 'a', dir: -1 }], get).map(r => r.a)).toEqual([3, 1, 1, null]);
    expect(M.multiSort(rows, [{ k: 'a', dir: 1 }, { k: 'b', dir: 1 }], get).map(r => r.b)).toEqual(['w', 'x', 'z', 'y']);
    let k = M.sortClick([], 'a', false); expect(k).toEqual([{ k: 'a', dir: -1 }]);
    k = M.sortClick(k, 'a', false); expect(k).toEqual([{ k: 'a', dir: 1 }]);
    k = M.sortClick(k, 'a', false); expect(k).toEqual([]);
    expect(M.sortClick([], 't', true)).toEqual([{ k: 't', dir: 1 }]);
  });
  it('windows the rows of a long table (PAGE_PERFORMANCE rule 4)', () => {
    expect(M.vRange(0, 400, 40, 1000, 5)).toEqual([0, 15]);
    expect(M.vRange(4000, 400, 40, 1000, 5)).toEqual([95, 115]);
  });
  it('searches the ticker and the name', () => {
    expect(M.matches('bca', 'BBCA', 'Bank Central Asia')).toBe(true);
    expect(M.matches('central', 'BBCA', 'Bank Central Asia')).toBe(true);
    expect(M.matches('zz', 'BBCA', null)).toBe(false);
  });
  it('the Universe: any pick within a group, every group across', () => {
    const s = { t: 'AAAA', sector: 'Energy', industry: 'Coal' } as any, m = new Map([['LQ45', new Set(['AAAA'])]]);
    expect(M.picked(s, { sec: ['Energy', 'Banks'], ind: [], idx: [] }, m)).toBe(true);
    expect(M.picked(s, { sec: ['Energy'], ind: ['Oil'], idx: [] }, m)).toBe(false);
    expect(M.picked(s, { sec: [], ind: [], idx: ['LQ45'] }, m)).toBe(true);
    expect(M.liquid({ size: 6e8 } as any, 5e8)).toBe(true);
    expect(M.liquid({ size: null } as any, 5e8)).toBe(false);
  });
});
