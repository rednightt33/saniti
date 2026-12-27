// EXEC-ALPHA-STOCHASTIC (the user 2026-12-14): the lab formula EDGE SMA Band (I65; the user's Pine v6 "Nic - SMA Percent
// Band (Adjustable)") against the Pine itself, run on TradingView (UD253 A: tradingview/antm_alpha_2026-12-14.json,
// IDX:ANTM 1D, SMA 20 and a 2.5 % band): the SMA and the Pine's three alerts. Plus the flags the user accepted after
// EDGE Volatile ("Sudah OK": inside, leaving, back inside) on a path written by hand, a band of 0 and causality.
import { describe, expect, it } from 'vitest';
import { F } from '../../src/calc/indicators';
import '../../src/calc/edgeIndicators';      // I61-I68 in the same tables
import { closedBars, mask, tv, tvBars } from './tradingview/parity';

type N = number | null;
type Out = Record<string, N[]>;
const run = (C: number[], p: Record<string, unknown> = {}) => F.alpha_sma_band({ O: C, H: C, L: C, C, V: C.map(() => 1) } as any, p) as unknown as Out;

describe('EDGE SMA Band (I65) against the Pine on TradingView', () => {
  it('SMA 20 / 2.5 %: the SMA within 1e-12 and the three alerts exact', () => {
    const r = tv.runs.alpha_sma_band_20_2_5, o = run(tvBars().C, r.params);
    for (const [j, i] of closedBars(r)) {
      expect(Math.abs((o.sma[i] as number) - (r.sma as number[])[j]) / (r.sma as number[])[j]).toBeLessThan(1e-12);
      expect(mask(o, tv.flag_bits.alpha_sma_band, i)).toBe(r.flags[j]);
      expect(o.upper[i]).toBeCloseTo((o.sma[i] as number) * 1.025, 9);
    }
  });
});

describe('EDGE SMA Band (I65) by hand', () => {
  // SMA 3 and a 10 % band. Closes and their SMA from bar 2: 100 100 100 | 120 (SMA 106.67, upper 117.33: above) |
  // 100 (SMA 106.67: inside, back from above) | 100 (SMA 106.67, lower 96: inside) | 80 (SMA 93.33, lower 84: below) |
  // 80 (SMA 86.67, lower 78: inside, back from below) | 100 (SMA 86.67, upper 95.33: above)
  const C = [100, 100, 100, 120, 100, 100, 80, 80, 100], o = run(C, { sma_length: 3, band_pct: 10 });
  const col = (k: string) => o[k].slice(2);
  it('the bands and the distance', () => {
    expect(o.sma.slice(0, 2)).toEqual([null, null]);
    expect(o.upper[3]).toBeCloseTo(320 / 3 * 1.1, 9);
    expect(o.distance_pct[3]).toBeCloseTo((120 - 320 / 3) / (320 / 3) * 100, 9);
  });
  it('above, below, outside, inside', () => {
    expect(col('above_upper')).toEqual([0, 1, 0, 0, 0, 0, 1]);
    expect(col('below_lower')).toEqual([0, 0, 0, 0, 1, 0, 0]);
    expect(col('outside')).toEqual([0, 1, 0, 0, 1, 0, 1]);
    expect(col('inside')).toEqual([1, 0, 1, 1, 0, 1, 0]);
  });
  it('leaving the band and coming back inside', () => {
    expect(col('leave_up')).toEqual([0, 1, 0, 0, 0, 0, 1]);
    expect(col('leave_down')).toEqual([0, 0, 0, 0, 1, 0, 0]);
    expect(col('leave_any')).toEqual([0, 1, 0, 0, 1, 0, 1]);
    expect(col('back_in_from_above')).toEqual([0, 0, 1, 0, 0, 0, 0]);
    expect(col('back_in_from_below')).toEqual([0, 0, 0, 0, 0, 1, 0]);
    expect(col('back_in_any')).toEqual([0, 0, 1, 0, 0, 1, 0]);
  });
  it('a band of 0: inside only where the close is the SMA; a negative width gives no value', () => {
    const z = run([10, 10, 10, 11, 10], { sma_length: 3, band_pct: 0 });
    expect(z.inside.slice(2)).toEqual([1, 0, 0]);
    expect(run([10, 10, 10, 11], { sma_length: 3, band_pct: -1 }).sma.every(v => v === null)).toBe(true);
  });
  it('causal: the value on bar t is the same when the bars after t are cut off', () => {
    const P = tvBars().C, full = run(P, { sma_length: 20, band_pct: 2.5 });
    for (const t of [30, 222, 649]) {
      const cut = run(P.slice(0, t + 1), { sma_length: 20, band_pct: 2.5 });
      for (const k of Object.keys(full)) expect(cut[k][t]).toBe(full[k][t]);
    }
  });
});
