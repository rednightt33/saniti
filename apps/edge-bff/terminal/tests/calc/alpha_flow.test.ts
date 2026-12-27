// EXEC-ALPHA-INDICATORS (2026-12-06): the lab Flow indicators FL53 EDGE Frequency Analyzer, FL54 EDGE Block Frequency
// Anomaly, FL55 Foreign Strength and FL56 Broker Strength, in calc/flow.ts, against values
// computed by hand from a few broker rows (INDICATOR_BETA_TO_LIVE.md "A lab Flow indicator", step 3). The page tests run
// the public build, whose registry leaves the lab entries out, so their registry defaults are not merged here: every
// call names the parameters it reads (the lab build, the workers and the look-ahead gate run them with the defaults).
import { describe, expect, it } from 'vitest';
import { blockSpikes } from '../../src/calc/edgeIndicators';
import { percentileLine } from '../../src/calc/flow';
import { computeFlow, flowRows, type FlowContext } from '../../src/calc/flow';

type Row = { d: string; b: string; i: string; m: string; bv: number; sv: number; bl: number; sl: number; bf?: number | null; sf?: number | null };
const r = (d: string, b: string, i: string, m: string, bv: number, sv: number, bl: number, sl: number, bf: number | null, sf: number | null): Row => ({ d, b, i, m, bv, sv, bl, sl, bf, sf });
const D = ['2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08'];
function ctx(rows: Row[], classification: Record<string, string> = {}): FlowContext {
  const at = new Map(D.map((d, k) => [d, k]));
  return { rows:flowRows(rows, D.length, d => at.get(d) ?? -1), dates:D, close:D.map(() => 100), volume:D.map(() => 1000), insider:[], classification };
}

/* FA: every broker's lots bought x 100 shares / the buy transactions^3, summed over the candle first */
const FA_ROWS = ctx([
  r(D[0], 'AA', 'Domestic', 'Regular', 0, 0, 10, 0, 2, 0), r(D[0], 'BB', 'Foreign', 'Regular', 0, 0, 30, 0, 3, 0), r(D[0], 'AA', 'Foreign', 'Nego', 0, 0, 60, 0, 1, 0),
  r(D[1], 'AA', 'Domestic', 'Regular', 0, 0, 20, 0, 4, 0), r(D[1], 'BB', 'Domestic', 'Regular', 0, 0, 0, 5, 0, 1),
  r(D[2], 'AA', 'Domestic', 'Regular', 0, 0, 50, 0, null, null),
  r(D[3], 'AA', 'Domestic', 'Regular', 0, 0, 8, 0, 2, 0)]);
const fa0 = 10000 / 6 ** 3, fa1 = 2000 / 4 ** 3, fa3 = 800 / 2 ** 3;

describe('FL53 EDGE Frequency Analyzer', () => {
  it('FA per candle by hand: all boards, a board filter, a candle without counts, the multiplier', () => {
    const o = computeFlow('FL53', FA_ROWS, { multiplier:1, avg:2, pct_window:2, pct:50 });
    expect(o.fa).toEqual([fa0, fa1, null, fa3]);
    expect(computeFlow('FL53', FA_ROWS, { multiplier:1, boards:['Regular'] }).fa).toEqual([4000 / 5 ** 3, fa1, null, fa3]);
    expect(computeFlow('FL53', FA_ROWS, { multiplier:1, boards:['Cash'] }).fa).toEqual([null, null, null, null]);   // no trade: no FA, never 0
    expect(computeFlow('FL53', FA_ROWS, { multiplier:1e8 }).fa[3]).toBeCloseTo(fa3 * 1e8, 3);                       // the default 10^8
    expect(computeFlow('FL53', FA_ROWS, { multiplier:0 }).fa).toEqual([null, null, null, null]);
  });
  it('the average line, the rolling percentile line and the flags above them', () => {
    const o = computeFlow('FL53', FA_ROWS, { multiplier:1, avg:2, pct_window:2, pct:50 });
    expect(o.average).toEqual([null, (fa0 + fa1) / 2, null, null]);        // a candle without FA restarts the average
    expect(o.pctl[1]).toBeCloseTo((fa0 + fa1) / 2, 12);
    expect(o.above_avg).toEqual([null, 0, null, null]);
    const hi = computeFlow('FL53', FA_ROWS, { multiplier:1, avg:1, pct_window:2, pct:100 });
    expect(hi.pctl).toEqual([null, fa0, null, null]);
    expect(hi.above_pctl).toEqual([null, 0, null, null]);
    expect(hi.above_avg).toEqual([0, 0, null, 0]);                          // FA equals its 1-bar average: not above
  });
  it('the percentile line interpolates between the closest ranks (Excel PERCENTILE.INC)', () => {
    const x = [3, 1, 4, 1, 5, 9, 2, 6];
    expect(percentileLine(x, 4, 25)[3]).toBeCloseTo(1, 12);                 // 1 1 3 4: rank 0.75
    expect(percentileLine(x, 4, 90)[7]).toBeCloseTo(8.1, 12);               // 2 5 6 9: rank 2.7, 6 + 0.7 x 3
    expect(percentileLine(x, 4, 50)[2]).toBeNull();
    expect(percentileLine([1, null, 3, 4, 5], 3, 50)).toEqual([null, null, null, null, 4]);
  });
});

describe('FL54 EDGE Block Frequency Anomaly', () => {
  it("is FL53's FA with I62's rules on the same broker volume", () => {
    const p = { multiplier:1, average_length:2, accumulation_multiplier:1.1, z_length:2, z_threshold:0.5, spike_method:'FA Multiplier' };
    const o = computeFlow('FL54', FA_ROWS, p), vol = [10000, 2000, 5000, 800];
    expect(o.fa).toEqual(computeFlow('FL53', FA_ROWS, { multiplier:1 }).fa);
    const want = blockSpikes(o.fa, vol, p as any);
    expect(o.average).toEqual(want.fa_average);
    for (const k of ['spike', 'fa_spike', 'z_spike', 'vol_z', 'fa_ratio'] as const) expect(o[k]).toEqual(want[k]);
    expect(o.vol_z).toEqual([null, -1, 1, -1]);                             // two bars: always one deviation either side
    expect(o.z_spike).toEqual([null, 0, 1, 0]);
    expect(o.spike).toEqual(o.fa_spike);
  });
});

/* rupiah: AA and BB, foreign and domestic, Regular and Nego */
const NET = ctx([
  r(D[0], 'AA', 'Foreign', 'Regular', 100, 40, 1, 1, 1, 1), r(D[0], 'BB', 'Domestic', 'Regular', 50, 0, 1, 0, 1, 0), r(D[0], 'BB', 'Foreign', 'Nego', 0, 30, 0, 1, 0, 1),
  r(D[1], 'AA', 'Foreign', 'Regular', 10, 70, 1, 1, 1, 1),
  r(D[2], 'BB', 'Foreign', 'Regular', 25, 5, 1, 1, 1, 1)], { AA:'Institutional-heavy', BB:'Retail-heavy', CC:'Institutional-heavy' });

describe('FL55 Foreign Strength', () => {
  it('the foreign net buy in Rupiah over the rolling period, by hand', () => {
    // foreign net per day: 60 - 30 = 30, -60, 20; a window of 2
    expect(computeFlow('FL55', NET, { window:2 })).toEqual({ value:[null, -30, -40, null], zero:[null, 0, 0, null] });
    expect(computeFlow('FL55', NET, { window:2, boards:['Regular'] }).value).toEqual([null, 0, -40, null]);
    expect(computeFlow('FL55', NET, { window:1 }).value).toEqual([30, -60, 20, null]);
    expect(computeFlow('FL55', NET, { window:50 }).value.every(v => v === null)).toBe(true);   // the default 50 sessions not reached
  });
});

describe('FL56 Broker Strength', () => {
  it("one group's net buy in Rupiah, today's classification by default, by hand", () => {
    // AA (institutional): 60, -60, 0; BB (retail): 50 - 30 = 20, 0, 20
    expect(computeFlow('FL56', NET, { window:2 }).value).toEqual([null, 0, -60, null]);
    expect(computeFlow('FL56', NET, { window:2, group:'retail' }).value).toEqual([null, 20, 20, null]);
    expect(computeFlow('FL56', NET, { window:2, group:'retail', investors:['Domestic'] }).value).toEqual([null, 50, 0, null]);
    expect(computeFlow('FL56', NET, { window:2, group:'retail', boards:['Regular'] }).value).toEqual([null, 50, 20, null]);
  });
  it('a list the user changed is read, the other group list is not; an empty list draws nothing', () => {
    expect(computeFlow('FL56', NET, { window:2, inst:['BB'] }).value).toEqual([null, 20, 20, null]);
    expect(computeFlow('FL56', NET, { window:2, inst:['AA', 'BB'], retail:['AA'] }).value).toEqual([null, 20, -40, null]);
    expect(computeFlow('FL56', NET, { window:2, inst:[] })).toEqual({ value:[null, null, null, null], zero:[null, null, null, null] });
    expect(computeFlow('FL56', { ...NET, classification:{} }, { window:2 }).value).toEqual([null, null, null, null]);
    // a group whose brokers did not trade the stock: a real 0
    expect(computeFlow('FL56', NET, { window:2, inst:['CC'] }).value).toEqual([null, 0, 0, null]);
  });
});
