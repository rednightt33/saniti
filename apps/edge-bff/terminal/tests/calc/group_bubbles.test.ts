// UD172 (the user 2026-12-09/10): the lab Flow indicator FL57 Group Activity Bubbles, registered from src/lab/index.ts with
// the kit, against values computed by hand (INDICATOR_BETA_TO_LIVE.md "A lab Flow indicator", step 3). `net` is the group's
// net lots of the candle; `shown` the chosen rule: relative (|net| in the top X% of the N candles before it), a minimum of
// lots, or every candle with a net. The page tests run the public build, so every call names the parameters it reads.
import { describe, expect, it } from 'vitest';
import { bubbleShown } from '../../src/lab/index';
import { computeFlow, flowRows, type FlowContext } from '../../src/calc/flow';

type Row = { d: string; b: string; i: string; m: string; bv: number; sv: number; bl: number; sl: number; bf?: number | null; sf?: number | null };
const r = (d: string, b: string, i: string, m: string, bl: number, sl: number): Row => ({ d, b, i, m, bv:bl * 100, sv:sl * 100, bl, sl, bf:1, sf:1 });
const D = ['2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08'];
function ctx(rows: Row[], classification: Record<string, string> = {}): FlowContext {
  const at = new Map(D.map((d, k) => [d, k]));
  return { rows:flowRows(rows, D.length, d => at.get(d) ?? -1), dates:D, close:D.map(() => 100), volume:D.map(() => 1000), insider:[], classification };
}
const ROWS = ctx([
  r(D[0], 'AA', 'Foreign', 'Regular', 50, 10), r(D[0], 'BB', 'Domestic', 'Regular', 5, 0), r(D[0], 'CC', 'Foreign', 'Nego', 100, 0),
  r(D[1], 'AA', 'Foreign', 'Regular', 0, 30), r(D[1], 'BB', 'Foreign', 'Regular', 10, 0),
  r(D[3], 'BB', 'Domestic', 'Regular', 0, 7)], { AA:'Institutional-heavy', BB:'Retail-heavy' });
const BASE = { boards:['Regular'], investors:['Foreign'], group:'investor', inst:'class:Institutional-heavy', retail:'class:Retail-heavy', list:[], rule:'none', top_pct:20, lookback:120, min_lots:0 };

describe('FL57 Group Activity Bubbles', () => {
  it('net lots of the group per candle: investor type, a class list, chosen brokers, boards; no row is no value', () => {
    expect(computeFlow('FL57', ROWS, BASE).net).toEqual([40, -20, null, 0]);
    expect(computeFlow('FL57', ROWS, { ...BASE, investors:['Foreign', 'Domestic'] }).net).toEqual([45, -20, null, -7]);
    expect(computeFlow('FL57', ROWS, { ...BASE, boards:['Regular', 'Nego'] }).net[0]).toBe(140);
    expect(computeFlow('FL57', ROWS, { ...BASE, group:'inst' }).net).toEqual([40, -30, null, 0]);
    expect(computeFlow('FL57', ROWS, { ...BASE, group:'retail', investors:['Foreign', 'Domestic'] }).net).toEqual([5, 10, null, -7]);
    expect(computeFlow('FL57', ROWS, { ...BASE, group:'list', list:['BB'] }).net).toEqual([0, 10, null, 0]);
    // an empty chosen list draws nothing, never a 0
    expect(computeFlow('FL57', ROWS, { ...BASE, group:'list', list:[] }).net).toEqual([null, null, null, null]);
  });
  it('the rules: none, a minimum of lots, relative to the N candles before', () => {
    expect(computeFlow('FL57', ROWS, BASE).shown).toEqual([1, 1, null, 0]);
    expect(computeFlow('FL57', ROWS, { ...BASE, rule:'min', min_lots:30 }).shown).toEqual([1, 0, null, 0]);
    // relative, N = 2, top 50%: |net| at or above the median rank of the 2 earlier candles WITH a value (CHK1210-A3-7: the
    // candle without broker rows at t = 5 is skipped, not a restart: t = 6 reads 30 and 4)
    const x = [10, -20, 5, 30, -4, null, 1, 2, 9];
    expect(bubbleShown(x, 'relative', 50, 2, 0)).toEqual([null, null, 0, 1, 0, null, 0, 0, 1]);
    // CHK1210-A3-3: the rank in whole numbers: top 30% of 90 earlier values passes the 27 largest, not 28 (the float
    // product (1 - 0.3) * 90 = 62.99999 fell one rank short)
    const z = [...Array(90).keys()].map(k => k + 1).concat([63, 64]);
    expect(bubbleShown(z, 'relative', 30, 90, 0).slice(90)).toEqual([0, 1]);
    // top 100% shows every non-zero candle that has N before it; a 0 is never shown
    expect(bubbleShown([1, 2, 0, 3], 'relative', 100, 2, 0)).toEqual([null, null, 0, 1]);
    // look-ahead: a later value never changes an earlier decision
    const y = x.slice(); y[8] = -1e9;
    expect(bubbleShown(y, 'relative', 50, 2, 0).slice(0, 8)).toEqual(bubbleShown(x, 'relative', 50, 2, 0).slice(0, 8));
  });
});
