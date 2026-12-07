/* EXEC-LEADERBOARD, option B of the browser file size (the user 2026-12-07: "B, lanjut deploy ke beta"): the Nego + Cash
   tab opens on leaderboard-nonreg-recent (the rows of the newest 60 broker dates and the year's series, CONTRACT.md 3.1)
   and reads leaderboard-nonreg only for a Custom range before those rows or a broker filter. Every figure the recent file
   gives must equal the one the full file gives for the same window: b1's per-session totals, its tiles and percentiles,
   b3's own 1-year average, and the rows of every window that fits the recent rows. Checked on the made-up fixture (the
   recent file built by the publisher's rule, tests/fixture/make.mjs recentOf) and, when LB_FILES names the data agent's
   real samples (outside Git), on the publisher's own two files. */
import { describe, expect, it } from 'vitest';
import { readNonReg } from '../src/data.ts';
import { endIdx, nrMarket, nrPerStock, nrStockSeries, ownAvgRatio, pctlSeries, sumRange } from '../src/model.ts';
import type { NonReg } from '../src/types.ts';
// @ts-ignore: a plain module of the tests
import { build, recentOf } from './fixture/make.mjs';

function compare(full: NonReg, recent: NonReg) {
  expect(recent.sessions).toEqual(full.sessions);
  expect(recent.market).not.toBeNull(); expect(full.market).toBeNull();
  const S = full.sessions, E = S.length - 1;
  for (const board of ['all', 'nego', 'cash'] as const) {
    // b1: the per-session totals, the 1D/5D/1M tiles and their percentiles among the previous 252 sums, the 120 bars
    const a = nrMarket(full, board), b = nrMarket(recent, board);
    expect(b).toEqual(a);
    const tot = (m: { nego: number[]; cash: number[] }) => S.map((_, i) => m.nego[i] + m.cash[i]);
    for (const k of [1, 5, 20, 60, 120]) {
      expect(sumRange(tot(b), E - k + 1, E)).toBe(sumRange(tot(a), E - k + 1, E));
      expect(pctlSeries(tot(b), E, k)).toBe(pctlSeries(tot(a), E, k));
    }
    // b3: every stock's own 1-year average for the windows the card offers
    const tickers = [...new Set(full.rows.map(r => r.t))];
    const pa = nrStockSeries(full, tickers, board), pb = nrStockSeries(recent, tickers, board);
    for (const t of tickers) {
      expect(pb.get(t)).toEqual(pa.get(t));
      for (const n of [5, 20]) expect(ownAvgRatio(pb.get(t) as number[], E, n, 0)).toBe(ownAvgRatio(pa.get(t) as number[], E, n, 0));
    }
  }
  // b2, b4, b5, b6: the rows and per-stock figures of every window within the recent rows
  for (const n of [1, 5, 20, 60]) {
    const from = S[E - n + 1], pick = (x: NonReg) => x.rows.filter(r => r.d >= from && r.d <= S[E]);
    expect(pick(recent)).toEqual(pick(full));
    expect([...nrPerStock(pick(recent))]).toEqual([...nrPerStock(pick(full))]);
  }
  expect(recent.from).toBe(S[E - 59]);
  expect(recent.rows.every(r => r.d >= recent.from)).toBe(true);
  expect(full.rows.some(r => r.d < recent.from)).toBe(true);                 // the year holds rows the recent file does not
  expect(endIdx(S, S[E])).toBe(E);
}

describe('the recent Nego + Cash file gives the full file\'s figures (CONTRACT.md 3.1)', () => {
  it('on the made-up fixture, the recent file built by the publisher\'s rule', () => {
    const B = build({ stocks: 120 });
    compare(readNonReg(B.files['leaderboard-nonreg']), readNonReg(B.files['leaderboard-nonreg-recent']));
    expect(readNonReg(recentOf(B.files['leaderboard-nonreg'])).rows.length).toBeLessThan(B.files['leaderboard-nonreg'].rows.length);
  });
  const real: string | undefined = (globalThis as any).process?.env?.LB_FILES;
  it.skipIf(!real)('on the real samples, the publisher\'s two files', () => {
    const R = build({ real });                     // make.mjs reads the samples' leaderboard files when the folder holds them
    expect(R.files['leaderboard-nonreg-recent'].market).toBeDefined();
    compare(readNonReg(R.files['leaderboard-nonreg']), readNonReg(R.files['leaderboard-nonreg-recent']));
  });
});
