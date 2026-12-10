// EXEC-TERMINAL-FLOW-IND (user go 2026-10-30): the Flow indicators against hand-computed values, the spreadsheet's own
// illustrations (FLOW_INDICATORS_SPEC.xlsx, column "Example Illustration") and the conventions of FORMULAS.md.
import { describe, expect, it } from 'vitest';
import { above, atLeast, atMost, autoInventoryBrokers, computeFlow, pastBand, defaultInventoryBrokers, flowDefaults, flowRows, percentile, transactionSize, zscore, type FlowContext } from '../../src/calc/flow';
import REG from '../../src/data/flowRegistry.json';
import { ratioRefusal } from '../../src/app/flowIndicators';

type Row = { d: string; b: string; i: string; m: string; bv: number; sv: number; bl: number; sl: number; bf?: number | null; sf?: number | null };
const r = (d: string, b: string, bv: number, sv: number, bl: number, sl: number, bf: number | null = 1, sf: number | null = 1, i = 'Domestic', m = 'Regular'): Row =>
  ({ d, b, i, m, bv, sv, bl, sl, bf, sf });
function ctx(rows: Row[], dates: string[], extra: Partial<FlowContext> = {}): FlowContext {
  const at = new Map(dates.map((d, k) => [d, k]));
  return { rows:flowRows(rows, dates.length, d => at.get(d) ?? -1), dates, close:dates.map(() => 100), volume:dates.map(() => 1000),
    insider:[], classification:{}, ...extra };
}
const D = ['2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08', '2026-01-09'];
const near = (a: number | null, b: number) => { expect(a).not.toBeNull(); expect(a!).toBeCloseTo(b, 9) };

describe('registry', () => {
  it('has one function per indicator of the agreed spreadsheet, with its outputs', () => {
    const ids = (REG as any).indicators.map((i: any) => i.id);
    // EXEC-TERMINAL-IND-EDIT: FL01-FL39 (2026-10-30) and FL40 on (2026-11-05). This import is the public build's view (the
    // release filter leaves a lab one out), so it holds unique FLnn ids in ascending order; the source file's ids are
    // numbered without gaps (tests/test_releases.py test_the_flow_registry_is_numbered_without_gaps; check of steps 2-3, P2)
    expect(ids.length).toBeGreaterThanOrEqual(48);
    expect(ids.every((i: string) => /^FL\d{2,}$/.test(i))).toBe(true);
    const nums: number[] = ids.map((i: string) => Number(i.slice(2)));
    expect(nums).toEqual([...new Set(nums)].sort((a, b) => a - b));
    const c = ctx([r(D[0], 'AA', 100, 0, 1, 0)], D);
    for (const ind of (REG as any).indicators) {
      const p = Object.fromEntries(ind.params.filter((q: any) => q.default !== undefined).map((q: any) => [q.key, q.default]));
      expect(Object.keys(computeFlow(ind.id, c, p)).length, ind.id).toBeGreaterThan(0);
    }
  });
});

describe('transaction size and shares', () => {
  // spreadsheet #1: "Buy 2,000,000 shares melalui 500 transaksi = 4,000 shares/trade" = 20,000 lots / 500 = 40 lots
  const rows = [r(D[0], 'AA', 2.4e9, 0, 20000, 0, 500, 0), r(D[0], 'BB', 0, 6e8, 0, 5000, 0, 500), r(D[0], 'CC', 1e8, 1e8, 1000, 1000, 100, 100)];
  const c = ctx(rows, D);
  it('FL01 lots per buy transaction of the Top-1 net buyer, and the sell side of a chosen broker', () => {
    near(computeFlow('FL01', c, { scope:'topn', top:1, rank:'net_buy', window:1, side:'buy' }).buy[0], 40);
    near(computeFlow('FL01', c, { scope:'selected', brokers:['BB'], window:1, side:'sell' }).sell[0], 10);
    expect(computeFlow('FL01', c, { scope:'topn', top:1, window:1, side:'both' })).toHaveProperty('sell');
  });
  it('FL02 rupiah per transaction (#3: Rp2.4bn / 500 = Rp4.8mn)', () => {
    near(computeFlow('FL02', c, { scope:'selected', brokers:['AA'], window:1, side:'buy' }).buy[0], 4.8e6);
  });
  it('FL03 / FL04 / FL05: share of lots, of transactions, and their ratio (#9: 20% / 5% = 4.0x)', () => {
    const b = [r(D[0], 'AA', 0, 0, 2000, 0, 50, 0), r(D[0], 'ZZ', 0, 0, 8000, 0, 950, 0)];
    const c2 = ctx(b, D), p = { scope:'selected', brokers:['AA'], window:1, side:'buy' };
    near(computeFlow('FL03', c2, p).buy[0], 20);
    near(computeFlow('FL04', c2, p).buy[0], 5);
    near(computeFlow('FL05', c2, p).buy[0], 4);
  });
  it('FL06 buy over sell lots per transaction (#11: 4,000 vs 1,000 = 4.0x) and FL10 the transaction imbalance', () => {
    const c2 = ctx([r(D[0], 'AA', 0, 0, 40, 10, 1, 1)], D), p = { scope:'selected', brokers:['AA'], window:1 };
    near(computeFlow('FL06', c2, p).ratio[0], 4);
    const c3 = ctx([r(D[0], 'AA', 0, 0, 1, 1, 30, 10)], D);
    near(computeFlow('FL10', c3, p).value[0], 0.5);
  });
  it('FL07 against the board volume of every investor by default, or of the filter', () => {
    const c2 = ctx([r(D[0], 'AA', 0, 0, 2000, 0, 1, 0, 'Foreign'), r(D[0], 'BB', 0, 0, 10000, 0, 1, 0, 'Domestic')], D);
    const p = { scope:'all', window:1, investors:['Foreign'] };
    near(computeFlow('FL07', c2, { ...p, denom:'board' }).value[0], 2000 / 12000 * 100);
    near(computeFlow('FL07', c2, { ...p, denom:'filter' }).value[0], 100);
  });
  it('a row without a transaction count makes the frequency figures null, never a guess', () => {
    const c2 = ctx([r(D[0], 'AA', 100, 0, 10, 0, null, null)], D);
    expect(computeFlow('FL01', c2, { scope:'all', window:1, side:'buy' }).buy[0]).toBeNull();
    near(computeFlow('FL03', c2, { scope:'all', window:1, side:'buy' }).buy[0], 100);
  });
});

describe('cohort, window and missing candles', () => {
  it('re-ranks Top-N on every candle over the window ending there', () => {
    const rows = [r(D[0], 'AA', 100, 0, 1, 0), r(D[0], 'BB', 50, 0, 1, 0), r(D[1], 'AA', 0, 10, 0, 1), r(D[1], 'BB', 80, 0, 1, 0)];
    const v = computeFlow('FL11', ctx(rows, D), { scope:'topn', top:1, rank:'net_buy', window:1 }).value;
    near(v[0], 100 / 150 * 100);                    // AA on day 1
    near(v[1], 80 / 80 * 100);                      // BB on day 2
  });
  it('gives null on a candle without broker data and before a full window, never 0', () => {
    const rows = [r(D[0], 'AA', 100, 0, 1, 0), r(D[2], 'AA', 100, 0, 1, 0), r(D[3], 'AA', 100, 0, 1, 0)];
    const v = computeFlow('FL11', ctx(rows, D), { scope:'all', window:2 }).value;
    expect(v).toEqual([null, null, 100, 100, null]);
  });
  it('the board and investor filter apply to the cohort and the sums', () => {
    const rows = [r(D[0], 'AA', 100, 0, 1, 0, 1, 1, 'Foreign', 'Nego'), r(D[0], 'AA', 300, 0, 3, 0, 1, 1, 'Foreign', 'Regular')];
    near(computeFlow('FL03', ctx(rows, D), { scope:'all', window:1, boards:['Nego'], side:'buy' }).buy[0], 100);
  });
});

describe('concentration and breadth', () => {
  const four = (vals: number[]) => vals.map((v, k) => r(D[0], 'B' + k, v, 0, v, 0));
  it('FL13 HHI of buy lots (#18: 40/30/20/10 = 0.30) and FL15 the Top-2 share (#21: 70%)', () => {
    const c = ctx(four([40, 30, 20, 10]), D);
    near(computeFlow('FL13', c, { window:1, side:'buy' }).buy[0], 0.30);
    near(computeFlow('FL15', c, { window:1, top:2 }).value[0], 70);
  });
  it('FL16 Top-2 of the positive net buys (#22: Rp7bn of Rp10bn = 70%) and FL38 their HHI', () => {
    const c = ctx([r(D[0], 'A', 4e9, 0, 1, 0), r(D[0], 'B', 3e9, 0, 1, 0), r(D[0], 'C', 3e9, 0, 1, 0), r(D[0], 'D', 0, 5e9, 0, 1)], D);
    near(computeFlow('FL16', c, { window:1, top:2 }).value[0], 70);
    near(computeFlow('FL38', c, { window:1 }).value[0], 0.16 + 0.09 + 0.09);
  });
  it('FL22 counts a broker with zero net as active (D10: XL +100, BK -50, CC 0, DR none = 33.3%)', () => {
    const c = ctx([r(D[0], 'XL', 100, 0, 1, 0), r(D[0], 'BK', 0, 50, 0, 1), r(D[0], 'CC', 30, 30, 1, 1)], D);
    near(computeFlow('FL22', c, { window:1 }).value[0], 100 / 3);
  });
});

describe('bandar balance', () => {
  // Top 3 buyers +30 (20, 6, 4), Top 3 sellers -20 (10, 6, 4); G bought and sold 10 (net 0); traded value = total buy 40
  const rows = [r(D[0], 'A', 20, 0, 1, 0), r(D[0], 'B', 6, 0, 1, 0), r(D[0], 'C', 4, 0, 1, 0), r(D[0], 'D', 0, 10, 0, 1),
    r(D[0], 'E', 0, 6, 0, 1), r(D[0], 'F', 0, 4, 0, 1), r(D[0], 'G', 10, 10, 1, 1)];
  const c = ctx(rows, D);
  it('FL25 is the buyers net plus the sellers net, FL24 that over the traded value', () => {
    expect(computeFlow('FL25', c, { top:3, window:1 }).value[0]).toBe(30 - 20);
    near(computeFlow('FL24', c, { top:3, window:1 }).value[0], 100 * 10 / 40);
  });
  it('FL29 counts the candles whose own balance is above the threshold', () => {
    const rows2 = [r(D[0], 'A', 10, 0, 1, 0), r(D[0], 'B', 0, 5, 0, 1), r(D[1], 'A', 0, 10, 0, 1), r(D[1], 'B', 5, 0, 1, 0)];
    near(computeFlow('FL29', ctx(rows2, D), { top:1, window:2, threshold:0 }).value[1], 50);
  });
});

describe('cost basis', () => {
  // #24/#26: 1mn shares @ Rp2,400 then 2mn @ Rp2,500 -> Rp2,466.7; then 1mn sold -> the cost stays Rp2,466.7
  const rows = [r(D[0], 'AA', 2.4e9, 0, 10000, 0), r(D[1], 'AA', 5e9, 0, 20000, 0), r(D[2], 'AA', 0, 2.6e9, 0, 10000)];
  const c = ctx(rows, D, { close:[2400, 2500, 2550, 2550, 2550] });
  const p = { scope:'selected', brokers:['AA'], anchor:D[0] };
  it('FL18 anchored buy VWAP and FL17 the rolling one', () => {
    near(computeFlow('FL18', c, p).value[1], 7.4e9 / 3e6);
    near(computeFlow('FL17', c, { ...p, window:2 }).value[1], 7.4e9 / 3e6);
  });
  it('FL19 keeps the average cost when inventory is sold, FL20 the distance of the close (#27: +3.38%)', () => {
    const v = computeFlow('FL19', c, p).value;
    near(v[1], 7.4e9 / 3e6); near(v[2], 7.4e9 / 3e6);
    near(computeFlow('FL20', c, p).value[2], 100 * (2550 / (7.4e9 / 3e6) - 1));
  });
  it('FL19 has no cost while the modelled inventory is 0 or less', () => {
    const c2 = ctx([r(D[0], 'AA', 0, 1e6, 0, 10)], D);
    expect(computeFlow('FL19', c2, p).value[0]).toBeNull();
  });
  it('EXEC-IC-NOPOS: FL19 and FL20 mark the candles with no net position since the anchor (the legend says why)', () => {
    const c2 = ctx([r(D[0], 'AA', 0, 1e6, 0, 10), r(D[1], 'AA', 1e6, 0, 20, 0)], D);
    for (const id of ['FL19', 'FL20']) {
      const o: any = computeFlow(id, c2, p);
      expect(o.value[0]).toBeNull(); expect(o._noPos[0]).toBe(1);        // sold 10 lots first: -10
      expect(o._noPos[1]).toBe(0);                                       // bought 20 back: +10 lots held, a cost again
      expect(o.value[1]).not.toBeNull();
    }
  });
  it('FL18 freezes the Top-N from the anchor to the last candle', () => {
    const rows2 = [r(D[0], 'AA', 100, 0, 1, 0), r(D[0], 'BB', 50, 0, 1, 0), r(D[1], 'BB', 200, 0, 1, 0)];
    near(computeFlow('FL18', ctx(rows2, D), { scope:'topn', top:1, rank:'net_buy', anchor:D[0] }).value[0], 50 / 100);
  });
});

describe('streaks, persistence, spikes and percentiles', () => {
  it('FL26 counts consecutive net buying (+) or selling (-) days, capped at the limit', () => {
    const rows = [r(D[0], 'A', 10, 0, 1, 0), r(D[1], 'A', 10, 0, 1, 0), r(D[2], 'A', 0, 5, 0, 1), r(D[3], 'A', 0, 5, 0, 1), r(D[4], 'A', 1, 1, 1, 1)];
    const all = ['Foreign', 'Domestic'];          // FL26's agreed default investor is Foreign; these rows are Domestic
    expect(computeFlow('FL26', ctx(rows, D), { scope:'all', window:60, investors:all }).value).toEqual([1, 2, -1, -2, 0]);
    expect(computeFlow('FL26', ctx(rows, D), { scope:'all', window:1, investors:all }).value.slice(0, 2)).toEqual([1, 1]);
    // a parameter left out takes the registry default (Reviewer A, A4: without `scope` FL26 ranked a Top-3 cohort)
    expect(computeFlow('FL26', ctx(rows, D), { window:60, investors:all }).value).toEqual([1, 2, -1, -2, 0]);
    // the default Foreign filter on Domestic rows: the candles have data but no net, so the streak is 0 (not null)
    expect(computeFlow('FL26', ctx(rows, D), { scope:'all', window:60 }).value).toEqual([0, 0, 0, 0, 0]);
  });
  it('FL12 the share of window days the cohort bought (#17: 4 of 5 = 80%)', () => {
    const rows = [0, 1, 2, 3].map(k => r(D[k], 'A', 10, 0, 1, 0)).concat([r(D[4], 'A', 0, 1, 0, 1), r(D[4], 'B', 0, 0, 1, 1)]);
    near(computeFlow('FL12', ctx(rows, D), { scope:'all', window:5 }).value[4], 80);
  });
  it('FL32 today\'s transactions over the mean of the baseline before it', () => {
    const rows = [r(D[0], 'A', 1, 0, 1, 0, 10, 0), r(D[1], 'A', 1, 0, 1, 0, 30, 0), r(D[2], 'A', 1, 0, 1, 0, 60, 0)];
    near(computeFlow('FL32', ctx(rows, D), { baseline:2 }).buy[2], 60 / 20);
  });
  it('Activity Spike (to-do 2): value or lots need no counts; sell is its own line; Both draws two', () => {
    const rows = [r(D[0], 'A', 100, 50, 1, 2, null, null), r(D[1], 'A', 300, 50, 3, 2, null, null), r(D[2], 'A', 800, 200, 8, 4, null, null)];
    expect(computeFlow('FL32', ctx(rows, D), { baseline:2 }).buy[2]).toBeNull();                 // transactions: no counts
    near(computeFlow('FL32', ctx(rows, D), { baseline:2, measure:'value' }).buy[2], 800 / 200);
    const both = computeFlow('FL32', ctx(rows, D), { baseline:2, measure:'lot', side:'both' });
    near(both.buy[2], 8 / 2); near(both.sell[2], 4 / 2);
  });
  it('the mid-rank percentile uses only earlier values', () => {
    expect(percentile([1, 2, 3, 2], 3)).toEqual([null, null, null, 100 * (1 + 0.5) / 3]);
  });
  it('FL31 adds insider buys and subtracts sells within the window', () => {
    const c = ctx([r(D[0], 'A', 1, 0, 1, 0)], D, { insider:[{ t:1, value:5e9 }, { t:2, value:-2e9 }] });
    expect(computeFlow('FL31', c, { window:2 }).value).toEqual([null, 5e9, 3e9, -2e9, 0]);
  });
});

describe('Broker Inventory and the classification lists', () => {
  const rows = [r(D[0], 'AA', 0, 0, 10, 0), r(D[1], 'AA', 0, 0, 0, 4), r(D[0], 'BB', 0, 0, 5, 0)];
  it('FL23 cumulative lots per broker from the start candle, and the cohort total', () => {
    const o = computeFlow('FL23', ctx(rows, D), { brokers:['AA', 'BB'], unit:'lot', view:'cum', total:true, start:D[0] });
    expect(o.AA.slice(0, 2)).toEqual([10, 6]); expect(o.total.slice(0, 2)).toEqual([15, 11]);
  });
  it('FL23 defaults to the three largest net buyers of the last 20 candles', () => {
    const c = ctx([r(D[0], 'A', 30, 0, 1, 0), r(D[0], 'B', 20, 0, 1, 0), r(D[0], 'C', 10, 0, 1, 0), r(D[0], 'D', 5, 0, 1, 0)], D);
    expect(defaultInventoryBrokers(c.rows)).toEqual(['A', 'B', 'C']);
  });
  /* EXEC-TERMINAL-INV-UI (user 2026-12-07, "Opsi B: FL23 juga diubah"; was option C, two net buyers and one net seller):
     the 3 + 2 rule (calc/invPick.ts) from the start candle, on the chosen boards and investors; earlier candles and other
     boards/investors do not count. Three sessions: no Corr. (under 20), so the largest net buyers fill the movers' four
     places, then the three largest net sellers (the rule's Corr. side: tests/data/inv_pick.test.ts) */
  it('FL23 auto_c: the 3 + 2 rule from the start candle, filters applied, at most 5 (the user 2026-12-07 "1A OK")', () => {
    const c = ctx([
      r(D[0], 'OLD', 999, 0, 1, 0),                                        // before the start: ignored
      r(D[1], 'A', 50, 0, 1, 0), r(D[2], 'A', 10, 30, 1, 1),               // A net +30
      r(D[1], 'B', 40, 0, 1, 0), r(D[1], 'C', 40, 0, 1, 0),                // B and C tie at +40: by code, B then C
      r(D[1], 'S', 0, 70, 0, 1), r(D[2], 'T', 0, 20, 0, 1),                // S the largest net seller
      r(D[1], 'F', 500, 0, 1, 0, 1, 1, 'Foreign'),                         // a foreign buy: out with investors Domestic
      r(D[1], 'N', 0, 900, 0, 1, 1, 1, 'Domestic', 'Nego'),                // a Nego sale: out with boards Regular
    ], D);
    expect(autoInventoryBrokers(c, { start:D[1], boards:['Regular'], investors:['Domestic'] })).toEqual(['B', 'C', 'A', 'S', 'T']);
    expect(autoInventoryBrokers(c, { start:D[1] })).toEqual(['F', 'B', 'C', 'N', 'S']);
    const o = computeFlow('FL23', c, { brokers:'auto_c', unit:'value', view:'cum', start:D[1], boards:['Regular'], investors:['Domestic'] });
    expect(Object.keys(o)).toEqual(['B', 'C', 'A', 'S', 'T']);
  });
  it('FL34 institutional minus retail net over the traded value; a broker in both lists gives nothing', () => {
    const c = ctx([r(D[0], 'II', 60, 0, 1, 0), r(D[0], 'RR', 0, 40, 0, 1), r(D[0], 'XX', 40, 60, 1, 1)], D,
      { classification:{ II:'Institutional-heavy', RR:'Retail-heavy', XX:'Mixed' } });
    near(computeFlow('FL34', c, { window:1, inst:'class:Institutional-heavy', retail:'class:Retail-heavy' }).value[0], 100 * (60 + 40) / 100);
    expect(computeFlow('FL34', c, { window:1, inst:['II'], retail:['II'] }).value[0]).toBeNull();
    // the classification has not arrived (no list at all): no value, not a 0
    const bare = ctx([r(D[0], 'II', 100, 40, 1, 1)], D);
    expect(computeFlow('FL34', bare, { window:1, inst:'class:Institutional-heavy', retail:'class:Retail-heavy' }).value[0]).toBeNull();
  });
  /* UD185 (the user 2026-12-10, R8 on FL34, answer "B"): the band is the mean ± 1 standard deviation of the n values before
     each day, never the day itself or a later one; the bar's colour index says where the value is */
  it('FL34 band: mean ± 1 sd of the n earlier values, the day itself excluded', () => {
    const x = [1, 3, 5, -7, 9, null, 2, 4, 6, 8];
    const b = pastBand(x, 3);
    // t = 3 reads 1, 3, 5: mean 3, sd sqrt(8/3); -7 is outside and negative
    near(b.upper[3], 3 + Math.sqrt(8 / 3)); near(b.lower[3], 3 - Math.sqrt(8 / 3)); expect(b.band[3]).toBe(1);
    // t = 4 reads 3, 5, -7: mean 1/3; 9 is outside and positive
    near(b.upper[4], 1 / 3 + Math.sqrt((9 + 25 + 49) / 3 - 1 / 9)); expect(b.band[4]).toBe(0);
    // fewer than 3 values before t (the start, and the days whose 3 earlier ones hold the gap at t = 5) give nothing
    expect([b.upper[0], b.upper[2], b.upper[6], b.upper[8]]).toEqual([null, null, null, null]);
    // the gap day itself has a band (its 3 earlier values are there) but no colour (no value)
    expect(b.upper[5]).not.toBeNull(); expect(b.band[5]).toBeNull();
    // t = 9 reads 2, 4, 6: mean 4, sd sqrt(8/3) = 1.63; 8 is outside, positive
    expect(b.band[9]).toBe(0);
    // a value inside its band: index 2 (positive) or 3 (negative)
    expect(pastBand([1, 2, 3, 2], 3).band[3]).toBe(2);
    expect(pastBand([-1, -2, -3, -2], 3).band[3]).toBe(3);
    // CHK1210-A2-7: a constant series sits inside its zero-width band (float sums of 0.1 are not exact)
    expect(pastBand(Array(4).fill(0.1), 3).band[3]).toBe(2);
    expect(pastBand(Array(121).fill(3.3), 120).band[120]).toBe(2);
    expect(pastBand(Array(121).fill(-0.3), 120).band[120]).toBe(3);
    // look-ahead: changing a later value never moves an earlier band
    const y = x.slice(); y[9] = 1000;
    expect(pastBand(y, 3).upper.slice(0, 10)).toEqual(b.upper.slice(0, 10));
  });
  it('FL34 carries its band outputs at its look-back', () => {
    const days = Array.from({ length:8 }, (_, k) => `2026-02-0${k + 1}`);
    const rows = days.flatMap((d, k) => [r(d, 'II', 60 + 10 * k, 0, 1, 0), r(d, 'RR', 0, 40, 0, 1), r(d, 'XX', 40, 60, 1, 1)]);
    const c = ctx(rows, days, { classification:{ II:'Institutional-heavy', RR:'Retail-heavy', XX:'Mixed' } });
    const o = computeFlow('FL34', c, { window:1, inst:'class:Institutional-heavy', retail:'class:Retail-heavy', sd_len:4 });
    expect(Object.keys(o)).toEqual(['value', 'change', 'upper', 'lower', 'band']);
    expect(o.upper.slice(0, 4)).toEqual([null, null, null, null]);
    expect(o.upper[4]).toEqual(pastBand(o.value, 4).upper[4]);
  });
});

// Found by the oracle comparison of 2026-10-30 (verification/terminal_api/flow_indicators/oracle_compare.ts): the class of
// each defect, on a case other than the one observed.
describe('exact sums and thresholds', () => {
  it('a one-candle sum stays exact after a large running total with fractions (lots: odd lots, adjusted lots)', () => {
    const dates = Array.from({ length:400 }, (_, k) => new Date(Date.UTC(2020, 0, 1 + k)).toISOString().slice(0, 10));
    const rows = dates.map((d, k) => r(d, 'AA', 1e12, 0, k < 399 ? 123456789.37 : 0.26, 0, 1, 0));
    const c = ctx(rows, dates);
    expect(computeFlow('FL01', c, { scope:'selected', brokers:['AA'], window:1, side:'buy' }).buy[399]).toBe(0.26);
    expect(computeFlow('FL17', c, { scope:'selected', brokers:['AA'], window:1 }).value[399]).toBe(1e12 / 26);
  });
  it('a value equal to the threshold in exact arithmetic passes >= and <=, and fails >', () => {
    const move = 100 * Math.abs(1030 / 1000 - 1);                     // 3.0000000000000027 in floating point
    expect(move > 3).toBe(true);
    expect(atMost(move, 3)).toBe(true);
    expect(atLeast(100 * (0.7 / 0.1 / 7), 100)).toBe(true);           // 99.99999999999999
    expect(above(100 + 1e-13, 100)).toBe(false);
    expect(above(100.001, 100)).toBe(true);
    expect(above(1e-20, 0)).toBe(true);                                // a threshold of 0 stays exact
    expect(atLeast(-1e-20, 0)).toBe(false);
  });
  it('FL27 counts a move of exactly the maximum as quiet (DAYA 2025-10-02: 1000 -> 1030, max 3%)', () => {
    const dates = D.concat(['2026-01-12', '2026-01-13']), close = [1000, 1000, 1000, 1000, 1000, 1000, 1030];
    const c = ctx([], dates, { close, volume:[100, 100, 100, 100, 100, 300, 300] });
    expect(computeFlow('FL27', c, { recent:2, baseline:2, volx:3, move:3 }).value[6]).toBe(1);
    expect(computeFlow('FL27', c, { recent:2, baseline:2, volx:3, move:2.9 }).value[6]).toBe(0);
  });
});

// EXEC-TERMINAL-IND-EDIT K1/K2/R1 (user 2026-11-05): with a Side, Rank says Net or Gross and the side says who: the Buy line's
// cohort is the top buyers, the Sell line's the top sellers (the review's illustration: before, the Sell line was the net
// buyers' own selling). A saved "net_sell" reads as Net.
describe('Side picks the cohort: top buyers for Buy, top sellers for Sell', () => {
  // one candle, lots = value / 100 (price 1): AA net +40, BB net +25, CC net -30, DD net -35; total buy 120 = total sell 120
  const c = ctx([r(D[0], 'AA', 5000, 1000, 50, 10), r(D[0], 'BB', 3000, 500, 30, 5), r(D[0], 'CC', 1000, 4000, 10, 40),
    r(D[0], 'DD', 3000, 6500, 30, 65)], D);
  it('FL03 Sell is the top sellers\' share of the sold lots, Buy the top buyers\' share of the bought lots', () => {
    const o = computeFlow('FL03', c, { scope:'topn', top:2, rank:'net_buy', side:'both', window:1 });
    near(o.buy[0], 100 * (50 + 30) / 120);                 // AA, BB: the two largest net buyers
    near(o.sell[0], 100 * (65 + 40) / 120);                // DD, CC: the two largest net sellers (before: AA, BB sold 15)
  });
  it('Gross ranks by gross buy for Buy and gross sell for Sell', () => {
    const o = computeFlow('FL03', c, { scope:'topn', top:1, rank:'gross_buy', side:'both', window:1 });
    near(o.buy[0], 100 * 50 / 120);                        // AA bought the most lots
    near(o.sell[0], 100 * 65 / 120);                       // DD sold the most
  });
  it('a saved net_sell reads as Net; selected brokers are the same on both sides', () => {
    expect(computeFlow('FL03', c, { scope:'topn', top:2, rank:'net_sell', side:'both', window:1 }))
      .toEqual(computeFlow('FL03', c, { scope:'topn', top:2, rank:'net_buy', side:'both', window:1 }));
    const o = computeFlow('FL03', c, { scope:'selected', brokers:['AA'], side:'both', window:1 });
    near(o.buy[0], 100 * 50 / 120); near(o.sell[0], 100 * 10 / 120);
  });
  // to-do 5, 6, U3, Q3 (2026-11-05): buy lots AA 50, BB 30, CC 10, DD 30 (120); sell lots AA 10, BB 5, CC 40, DD 65 (120)
  it('FL13/FL14 with no member in the cohort have no value, not 0 (verification 2026-11-05)', () => {
    expect(computeFlow('FL13', c, { scope:'selected', brokers:['QQ'], side:'buy', window:1 }).buy[0]).toBeNull();
    const buyersOnly = ctx([r(D[0], 'AA', 500, 100, 5, 1), r(D[0], 'BB', 300, 100, 3, 1)], D);
    expect(computeFlow('FL14', buyersOnly, { scope:'topn', top:2, window:1 }).asym[0]).toBeNull();     // no net seller
  });
  it('FL13 of a cohort: its members\' squared shares of every broker\'s total; FL14 = top buyers minus top sellers', () => {
    const b = (50 / 120) ** 2 + (30 / 120) ** 2, s = (65 / 120) ** 2 + (40 / 120) ** 2;
    near(computeFlow('FL13', c, { scope:'topn', top:2, side:'buy', window:1 }).buy[0], b);
    near(computeFlow('FL13', c, { scope:'topn', top:2, side:'sell', window:1 }).sell[0], s);
    near(computeFlow('FL14', c, { scope:'topn', top:2, window:1 }).asym[0], b - s);
    const all = [50, 30, 10, 30].reduce((x, v) => x + (v / 120) ** 2, 0);
    near(computeFlow('FL13', c, { side:'buy', window:1 }).buy[0], all);                // the default stays every broker
  });
  it('FL38 of a cohort; FL15, FL16 in another unit and minus the even share', () => {
    near(computeFlow('FL38', c, { scope:'topn', top:1, window:1 }).value[0], (4000 / 6500) ** 2);   // AA's net 4000 of 6500
    near(computeFlow('FL15', c, { top:2, window:1, even:true }).value[0], 100 * 80 / 120 - 100 * 2 / 4);  // AA + BB (tie BB/DD by code)
    near(computeFlow('FL16', c, { top:1, window:1, unit:'lot', even:true }).value[0], 100 * 40 / 65 - 100 * 1 / 2);
  });
  it('FL09 keeps its own rank (no side rule): the size it ranks is still the chosen cohort\'s, net sellers included', () => {
    const p = { ...flowDefaults('FL09'), scope:'topn', top:1, rank:'net_sell', window:1 };
    near(transactionSize(c, p, 'buy')[0], 30 / 1);          // DD, the largest net seller, bought 30 lots in 1 transaction
    near(transactionSize(c, { ...p, rank:'net_buy' }, 'buy')[0], 50 / 1);
  });
});

// EXEC-TERMINAL-IND-EDIT to-do 7, U2, to-do 17 (user 2026-11-04/05): FL11 has one denominator (every investor's gross buy on
// the chosen boards) and, like FL34, a change line: the value now minus the value `lag` candles back, in points
describe('FL11 one denominator and the change line', () => {
  // AA (Foreign) buys 30 sells 10 each day; BB (Domestic) buys 70 sells 90: every investor's gross buy = 100 a day
  const c = ctx(D.flatMap((d, k) => [r(d, 'AA', 30 + k, 10, 1, 1, 1, 1, 'Foreign'), r(d, 'BB', 70 - k, 90 - k, 1, 1, 1, 1, 'Domestic')]), D);
  const p = { scope:'all', investors:['Foreign'], window:1 };
  it('the denominator is every investor\'s gross buy, whatever a saved denom says', () => {
    const o = computeFlow('FL11', c, { ...p, lag:'1' });
    near(o.value[0], 100 * 20 / 100); near(o.value[4], 100 * 24 / 100);
    expect(computeFlow('FL11', c, { ...p, lag:'1', denom:'filter' })).toEqual(o);
  });
  it('change = value now minus value lag candles back; "window" = the rolling days', () => {
    const o = computeFlow('FL11', c, { ...p, lag:'1' });
    expect(o.change[0]).toBeNull(); near(o.change[1], 1); near(o.change[4], 1);
    const w = computeFlow('FL11', c, { ...p, window:2, lag:'window' });
    expect(w.change.slice(0, 3)).toEqual([null, null, null]); near(w.change[3], 100 * (22 + 23) / 200 - 100 * (20 + 21) / 200);   // 22.5% - 20.5% = 2 points
  });
});

// U1, U6, to-do 10, to-do 16 (user 2026-11-05)
describe('z-score, broker count, FL21 measure, FL39 defaults', () => {
  it('z-score: (x - mean) / sample sd of the baseline values before t', () => {
    const z = zscore([1, 2, 3, 10, null, 4], 3);
    expect(z[0]).toBeNull(); expect(z[2]).toBeNull();
    const h = [1, 2, 3], m = 2, sd = Math.sqrt(((1 - m) ** 2 + 0 + (3 - m) ** 2) / 2);
    near(z[3], (10 - m) / sd);
    expect(z[4]).toBeNull();                                   // no value at t
    const m5 = (3 + 10) / 2, sd5 = Math.sqrt(((3 - m5) ** 2 + (10 - m5) ** 2) / 1);   // t = 5: 3, 10 and a null before it
    near(z[5], (4 - m5) / sd5);
    expect(zscore([5, 5, 5, 5], 3)[3]).toBeNull();            // no spread
    expect(h.length).toBe(3);
  });
  it('FL22 as a count of net buyers', () => {
    const c = ctx([r(D[0], 'AA', 5000, 1000, 50, 10), r(D[0], 'BB', 3000, 500, 30, 5), r(D[0], 'CC', 1000, 4000, 10, 40)], D);
    expect(computeFlow('FL22', c, { window:1, measure:'count' }).value[0]).toBe(2);
    near(computeFlow('FL22', c, { window:1 }).value[0], 100 * 2 / 3);
  });
  it('FL21\'s x: the net, the gross buy or the gross sell over every investor\'s gross buy (its percentile ranks it)', () => {
    // AA alone, Foreign: buys 10k + d, sells 4k; BB Domestic buys 1k, sells 7k + d. With baseline 2 the third candle
    // ranks x against the two before it: each measure rises with d, so it is above both (100)
    const c = ctx(D.flatMap((d, k) => [r(d, 'AA', 10000 + 100 * k, 4000, 1, 1, 1, 1, 'Foreign'), r(d, 'BB', 1000, 7000 + 100 * k, 1, 1, 1, 1, 'Domestic')]), D);
    for (const measure of ['net', 'gross_buy']) expect(computeFlow('FL21', c, { scope:'selected', brokers:['AA'], window:1, baseline:2, measure }).value[2], measure).toBe(100);
    expect(computeFlow('FL21', c, { scope:'selected', brokers:['AA'], window:1, baseline:2, measure:'gross_sell' }).value[2]).toBe(0);   // AA's sell share falls: below both
  });
  it('FL39\'s defaults are FL17\'s', () => {
    const d39 = flowDefaults('FL39'), d17 = flowDefaults('FL17');
    for (const k of ['window', 'boards', 'investors', 'scope', 'top', 'rank']) expect(d39[k], k).toEqual(d17[k]);
  });
});

// EXEC-TERMINAL-IND-EDIT new indicators FL40-FL48 (user 2026-11-04/05), against hand-computed values
describe('new indicators', () => {
  // AA net +40, BB +25, CC -30, DD -35 (value, price 1 lot = 100); one candle
  const one = ctx([r(D[0], 'AA', 5000, 1000, 50, 10), r(D[0], 'BB', 3000, 500, 30, 5), r(D[0], 'CC', 1000, 4000, 10, 40), r(D[0], 'DD', 3000, 6500, 30, 65)], D);
  it('FL48: (B - S) / (B + S) of the N largest net buyers and sellers; B / S; null without N on a side', () => {
    near(computeFlow('FL48', one, { top:2, window:1 }).value[0], ((4000 + 2500) - (3500 + 3000)) / (6500 + 6500));
    near(computeFlow('FL48', one, { top:1, window:1, form:'ratio' }).value[0], 4000 / 3500);
    expect(computeFlow('FL48', one, { top:3, window:1 }).value[0]).toBeNull();          // only 2 net buyers
  });
  it('FL47: positive net over gross buy', () => {
    near(computeFlow('FL47', one, { window:1, stat:'value' }).value[0], 100 * (4000 + 2500) / 12000);
  });
  it('FL42: each candle\'s own top N net buyers; a candle with fewer than N leaves no value', () => {
    near(computeFlow('FL42', one, { top:2, window:1 }).value[0], (5000 + 3000) / (100 * (50 + 30)));
    expect(computeFlow('FL42', one, { top:3, window:1 }).value[0]).toBeNull();
  });
  it('FL43: the cohort\'s gross sell over its sold lots', () => {
    near(computeFlow('FL43', one, { scope:'selected', brokers:['CC', 'DD'], window:1 }).value[0], (4000 + 6500) / (100 * (40 + 65)));
  });
  it('FL46: 100 x numerator / denominator; null when the denominator is 0 or below; the gates', () => {
    const p = { ...flowDefaults('FL46'), window:1, num_scope:'selected', num_brokers:['AA'], num_measure:'net_buy', num_investors:['Foreign', 'Domestic'], den_scope:'all', den_measure:'gross_buy' };
    near(computeFlow('FL46', one, p).value[0], 100 * 4000 / 12000);
    expect(computeFlow('FL46', one, { ...p, den_scope:'selected', den_brokers:['CC'], den_measure:'net_buy' }).value[0]).toBeNull();   // CC's net is -3000
    expect(ratioRefusal(flowDefaults('FL46'))).toBe('');
    expect(ratioRefusal({ ...flowDefaults('FL46'), num_measure:'net_buy', num_scope:'all', num_investors:['Foreign', 'Domestic'] })).toMatch(/Numerator: a net measure of all brokers/);
    // verification 2026-11-05: a ratio that is always 100% is refused too; an empty filter names what to choose
    expect(ratioRefusal({ ...flowDefaults('FL46'), num_scope:'all', num_investors:['Foreign', 'Domestic'] })).toMatch(/same, so the ratio is always 100%/);
    expect(ratioRefusal({ ...flowDefaults('FL46'), num_scope:'all', num_investors:['Foreign', 'Domestic'], num_measure:'gross_sell' })).toMatch(/always 100%/);
    expect(ratioRefusal({ ...flowDefaults('FL46'), den_investors:[] })).toMatch(/Denominator: choose at least one investor type/);
    expect(ratioRefusal({ ...flowDefaults('FL46'), num_measure:'net_buy', num_scope:'all', num_investors:['Foreign'] })).toBe('');
    expect(ratioRefusal({ ...flowDefaults('FL46'), den_scope:'selected', den_brokers:[] })).toMatch(/Denominator: choose at least one broker/);
  });
  it('FL40: the buy spike over the sell spike; FL41: net over W x the mean turnover of the N candles before', () => {
    const rows = D.flatMap((d, k) => [r(d, 'AA', 100 * (k + 1), 100, 1, 1, 10 * (k + 1), 10)]);
    const c = ctx(rows, D);
    near(computeFlow('FL40', c, { baseline:2, measure:'tx', investors:['Foreign', 'Domestic'] }).value[2], (30 / ((10 + 20) / 2)) / (10 / 10));
    near(computeFlow('FL41', c, { scope:'all', window:1, baseline:2 }).value[2], 100 * (300 - 100) / ((100 + 200) / 2));
    expect(computeFlow('FL41', c, { scope:'all', window:1, baseline:2 }).value[1]).toBeNull();   // fewer than 2 candles before
  });
});
