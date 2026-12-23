// EXEC-TERMINAL-PANELS (user 2026-10-26): broker panel window, range calendar, chart range and panel order.
import { describe, expect, it } from 'vitest';
import { brokerData, rowsOfDays } from '../../src/data/worker';
import { monthGrid } from '../../src/ui/calendar';
import { sessionsBetween } from '../../src/app/rangeSelect';
import { orderedKeys } from '../../src/ui/reorder';
import { bandarBalance, bandarVerdict, BANDAR_LEVELS, BANDAR_TOP, niceTicks } from '../../src/app/broker';
import { brokerEnd } from '../../src/app/context';

const doc = (d: string[]) => ({ columns:['d', 'b', 'i', 'm', 'bv', 'sv', 'bl', 'sl'], d, b:d.map(() => 'YP'),
  i:d.map(() => 'Domestic'), m:d.map(() => 'RG'), bv:d.map(() => 10), sv:d.map(() => 4), bl:d.map(() => 1), sl:d.map(() => 1) });

describe('Broker activity reads the whole history (EXEC-BROKER-FULL, user 2026-11-01)', () => {
  it('keeps every broker date of every file, oldest first, not the last two years', () => {
    const old = ['2016-01-04', '2024-10-22', '2024-10-23'], recent = Array.from({ length:60 }, (_, k) => new Date(Date.UTC(2025, 0, 10 + k)).toISOString().slice(0, 10));
    const last = ['2026-10-23'];
    const b = brokerData([doc(recent), doc(last), doc(old)], []);
    expect(b.dates[0]).toBe('2016-01-04');
    expect(b.dates.includes('2024-10-23')).toBe(true);
    expect(b.dates.at(-1)).toBe('2026-10-23');
    expect(b.dates).toHaveLength(64);
    expect(b.rows[0][0]).toEqual(['YP', 'Domestic', 'Regular', 10, 4, 1, 1]);
  });
});

describe('range calendar month grid (D1)', () => {
  it('starts weeks on Monday and pads outside the month', () => {
    const g = monthGrid(2026, 9);                                     // October 2026 starts on a Thursday
    expect(g[0]).toEqual(['', '', '', '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04']);
    expect(g.flat().filter(Boolean)).toHaveLength(31);
    expect(g.every(w => w.length === 7)).toBe(true);
  });
  it('handles a leap February', () => {
    expect(monthGrid(2028, 1).flat().filter(Boolean).at(-1)).toBe('2028-02-29');
  });
});

describe('chart range to sessions (C1)', () => {
  const dates = ['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23'];
  it('rounds logical positions to sessions in either drag direction', () => {
    expect(sessionsBetween(dates, 3.4, 0.6)).toEqual(['2026-10-20', '2026-10-22']);
  });
  it('clamps to the chart and refuses a range outside it', () => {
    expect(sessionsBetween(dates, -5, 99)).toEqual(['2026-10-19', '2026-10-23']);
    expect(sessionsBetween(dates, 7, 9)).toBeNull();
    expect(sessionsBetween(dates, NaN, 2)).toBeNull();
  });
});

describe('panel order (A1)', () => {
  it('puts the saved order first and keeps sections the save does not name', () => {
    expect(orderedKeys(['bs', 'acc', 'inv', 'bd'], ['acc', 'bs'])).toEqual(['acc', 'bs', 'inv', 'bd']);
    expect(orderedKeys(['bs', 'acc'], ['gone', 'acc'])).toEqual(['acc', 'bs']);
    expect(orderedKeys(['bs', 'acc'], [])).toEqual(['bs', 'acc']);
  });
});

describe('Broker inventory y-axis ticks (C3)', () => {
  it('gives round steps that include zero and stay inside the range', () => {
    expect(niceTicks(-11500, 121000)).toEqual([0, 25000, 50000, 75000, 100000]);
    expect(niceTicks(-3, 9)).toEqual([-2, 0, 2, 4, 6, 8]);
    expect(niceTicks(-900000, 1700000)).toEqual([-500000, 0, 500000, 1000000, 1500000]);
    const t = niceTicks(0, 1);
    expect(t[0]).toBe(0); expect(t.at(-1)).toBeLessThanOrEqual(1);
  });
});

describe('broker data older than the prices (EXEC-TERMINAL-FRESH)', () => {
  const dates = ['2026-10-21', '2026-10-22', '2026-10-23', '2026-10-26', '2026-10-27'];
  it('ends on the last session on or before the broker date', () => {
    expect(brokerEnd(dates, '2026-10-23')).toBe(2);
    expect(brokerEnd(dates, '2026-10-24')).toBe(2);                    // a weekend date: the Friday before
    expect(brokerEnd(dates, '2026-10-27')).toBe(4);                    // current: nothing is masked
  });
  it('masks nothing when the date is unknown (the fixture) and everything when it is older than the chart', () => {
    expect(brokerEnd(dates, undefined)).toBe(4);
    expect(brokerEnd(dates, '2026-01-02')).toBe(-1);
  });
});

describe('Flow indicators raw rows (EXEC-TERMINAL-FLOW-IND, worker.ts flowRowsOf)', () => {
  it('keeps every row on its candle with the transaction counts, NaN where a file has none', () => {
    const dates = ['2026-10-20', '2026-10-21', '2026-10-22'];
    const withFreq = { ...doc(['2026-10-20', '2026-10-21']), columns:['d', 'b', 'i', 'm', 'bv', 'sv', 'bl', 'sl', 'bf', 'sf'], bf:[3, null], sf:[1, 2] };
    const b = brokerData([withFreq, doc(['2026-10-22', '2026-10-30'])], dates);
    const R = b.flow;
    expect(R.n).toBe(3); expect(R.N).toBe(3); expect([...R.t]).toEqual([0, 1, 2]);       // 10-30 is not a candle
    expect(R.brokers).toEqual(['YP']); expect([...R.has]).toEqual([1, 1, 1]);
    expect(R.bf[0]).toBe(3); expect(Number.isNaN(R.bf[1])).toBe(true); expect(Number.isNaN(R.bf[2])).toBe(true);
    expect(R.brd[0]).toBe(0);                                            // board 'RG' reads as Regular
  });
  it('puts the sessions of a weekly candle on that candle', () => {
    const dates = ['2026-10-19', '2026-10-20', '2026-10-27'];
    const b = brokerData([doc(dates)], dates, { starts:[0, 2], of:[0, 0, 1], ends:['2026-10-20', '2026-10-27'] } as any);
    expect(b.flow.N).toBe(2); expect([...b.flow.t]).toEqual([0, 0, 1]);
  });
  /* The check of 2026-12-23, D19: a period picked on the daily chart read whole weeks on the weekly one (BBRI 29 Jul - 12 Aug: ZP +1.7M
     by day, +1.4M by week). The rows of a weekly or monthly chart carry their own day, and a picked period reads its days only */
  it('counts a picked period by its own days on daily, weekly and monthly candles alike', () => {
    const days = ['2026-07-27', '2026-07-28', '2026-07-29', '2026-07-30', '2026-08-03', '2026-08-04', '2026-08-10', '2026-08-12', '2026-08-13'];
    const rows = { ...doc(days), bl:days.map((_, k) => 10 ** k), sl:days.map(() => 0) } as any;
    const week = { starts:[0, 4, 6], of:[0, 0, 0, 0, 1, 1, 2, 2, 2], ends:['2026-07-30', '2026-08-04', '2026-08-13'] } as any;
    const month = { starts:[0, 4], of:[0, 0, 0, 0, 1, 1, 1, 1, 1], ends:['2026-07-30', '2026-08-13'] } as any;
    const net = (R: any) => [...R.bl].reduce((a: number, b: number) => a + b, 0);
    for (const g of [week, month]) {
      const R = brokerData([rows], days, g).flow as any, cut = rowsOfDays(R, '2026-07-29', '2026-08-12');
      expect(R.day.length).toBe(9); expect(net(cut)).toBe(11111100); expect(cut.N).toBe(R.N);
      expect(net(rowsOfDays(R, '2026-08-12', null))).toBe(110000000);        // to the latest data
      expect([...rowsOfDays(R, '2026-08-12', null).has].reduce((a, b) => a + b, 0)).toBe(1);
    }
    const D = brokerData([rows], days).flow as any;
    expect(D.day).toBeUndefined(); expect(rowsOfDays(D, '2026-07-29', '2026-08-12')).toBe(D);   // a daily row's candle is its day
  });
});

describe('Bandar panel verdict (EXEC-TERMINAL-FLOW-IND, user 2026-10-30: 6/10%, Top 3)', () => {
  it('reads its levels and Top N from Top Brokers · % (FL24)', () => {
    expect(BANDAR_LEVELS).toEqual([6, 10]);
    expect(BANDAR_TOP).toBe(3);
  });
  it('Neutral below 6%, Acc / Dist from 6%, Big from 10%, a level itself included', () => {
    expect(bandarVerdict(0.0599)).toEqual(['Neutral', 'neu']);
    expect(bandarVerdict(0.06)).toEqual(['Acc', 'acc']);
    expect(bandarVerdict(-0.07)).toEqual(['Dist', 'dist']);
    expect(bandarVerdict(0.1)).toEqual(['Big Acc', 'acc']);
    expect(bandarVerdict(-0.25)).toEqual(['Big Dist', 'dist']);
  });
});

// EXEC-BANDAR-MERGE (user 2026-11-01: "Pakai opsi 10 ya Tarik tambang"): the Bandar detector's sums and verdict in Top brokers
describe('bandarBalance: the Top N balance of Top brokers', () => {
  const list = [
    { b:'AA', bv:500, sv:100 },   // +400
    { b:'BB', bv:300, sv:100 },   // +200
    { b:'CC', bv:300, sv:100 },   // +200 (tie with BB: code order)
    { b:'DD', bv:100, sv:400 },   // -300
    { b:'EE', bv:0, sv:100 },     // -100
    { b:'FF', bv:800, sv:800 },   // 0: neither side
  ];
  it('the N largest net buyers and sellers, their sums, the net and the ratio to the total buy value', () => {
    const r = bandarBalance(list, 2);
    expect([r.buyers, r.sellers]).toEqual([['AA', 'BB'], ['DD', 'EE']]);
    expect([r.buy, r.sell, r.net, r.total]).toEqual([600, 400, 200, 2000]);
    expect(r.ratio).toBeCloseTo(0.1);
    expect(r.verdict).toEqual(['Big Acc', 'acc']);
  });
  it('N larger than the brokers on a side takes them all; the verdict follows FL24 levels', () => {
    const r = bandarBalance(list, 10);
    expect([r.buy, r.sell]).toEqual([800, 400]);
    expect(r.verdict).toEqual(bandarVerdict(400 / 2000));
    expect(bandarBalance([{ b:'AA', bv:100, sv:1000 }, { b:'BB', bv:1000, sv:100 }, { b:'CC', bv:5000, sv:5000 }], 1).verdict).toEqual(['Neutral', 'neu']);
  });
  it('a period with no buying is Neutral at 0, never a division by zero', () => {
    const r = bandarBalance([{ b:'AA', bv:0, sv:50 }], 3);
    expect([r.ratio, r.verdict[0], r.sell]).toEqual([0, 'Neutral', 50]);
  });
});
