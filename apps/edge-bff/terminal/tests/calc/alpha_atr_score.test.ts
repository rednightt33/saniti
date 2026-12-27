// EXEC-ALPHA-STOCHASTIC (the user 2026-12-14): the lab formula EDGE ATR Score (I66; the user's Pine v6 "Nic - ATR Score
// (All Alert States)") against the Pine itself, run on TradingView (UD253 A: tradingview/antm_alpha_2026-12-14.json,
// IDX:ANTM 1D): the score, ATR / close and the alerts with the user's per-direction additions. Plus the user's "2B"
// (no score until the lookback is full), a score worked by hand, flat prices and causality.
import { describe, expect, it } from 'vitest';
import { F } from '../../src/calc/indicators';
import '../../src/calc/edgeIndicators';      // I61-I68 in the same tables
import { closedBars, mask, tv, tvBars } from './tradingview/parity';

type N = number | null;
type Out = Record<string, N[]>;
const run = (B: any, p: Record<string, unknown> = {}) => F.alpha_atr_score(B, p) as unknown as Out;
const BITS = tv.flag_bits.alpha_atr_score;

describe('EDGE ATR Score (I66) against the Pine on TradingView', () => {
  it('the score bit for bit, ATR / close within 1e-12, every alert exact and seen', () => {
    const r = tv.runs.alpha_atr_score, o = run(tvBars()), seen = new Set<string>();
    for (const [j, i] of closedBars(r)) {
      expect(o.score[i]).toBe((r.score as number[])[j]);
      expect(Math.abs((o.atr_ratio_pct[i] as number) - (r.atr_ratio_pct as number[])[j]) / (r.atr_ratio_pct as number[])[j]).toBeLessThan(1e-12);
      expect(mask(o, BITS, i)).toBe(r.flags[j]);
      BITS.forEach((k, b) => { if (r.flags[j] & (1 << b)) seen.add(k) });
      expect(o.between[i]).toBe(o.outside[i] ? 0 : 1);
    }
    expect([...seen].sort()).toEqual([...BITS].sort());
  });
});

describe('EDGE ATR Score (I66) by hand', () => {
  // close 100, high 100 + x, low 100 - x: the true range is 2x, ATR 1 is the true range, ATR / close 2x %
  const xs = [1, 3, 2, 5, 4], C = xs.map(() => 100), B = { O: C, H: xs.map(x => 100 + x), L: xs.map(x => 100 - x), C, V: C };
  it('lookback 3: the share of the 3 bars (this one included) whose ratio is above this one, x 100', () => {
    const o = run(B, { atr_length: 1, lookback: 3 });
    expect(o.atr_ratio_pct).toEqual([2, 6, 4, 10, 8]);
    expect(o.score).toEqual([null, null, 1 / 3 * 100, 0, 1 / 3 * 100]);   // the Pine's order: count / lookback * 100
  });
  it('no score until the ratio has a value on every bar of the lookback (the user\'s 2B): first at ATR length - 1 + lookback - 1', () => {
    const o = run(tvBars());
    expect(o.atr_ratio_pct.findIndex(v => v !== null)).toBe(13);
    expect(o.score.findIndex(v => v !== null)).toBe(13 + 99);
    expect(o.below_lower.findIndex(v => v !== null)).toBe(112);
  });
  it('flat prices: the ratio is 0, no bar is above it, the score 0 sits below the lower bound', () => {
    const F0 = Array(200).fill(1000), o = run({ O: F0, H: F0, L: F0, C: F0, V: F0 });
    expect(o.score[150]).toBe(0);
    expect([o.below_lower[150], o.outside[150], o.between[150]]).toEqual([1, 1, 0]);
  });
  it('a lookback below 2 gives no value', () => {
    expect(run(B, { atr_length: 1, lookback: 1 }).score.every(v => v === null)).toBe(true);
  });
  it('causal: the value on bar t is the same when the bars after t are cut off', () => {
    const T = tvBars(), full = run(T);
    const cut = (t: number) => ({ O: T.O.slice(0, t + 1), H: T.H.slice(0, t + 1), L: T.L.slice(0, t + 1), C: T.C.slice(0, t + 1), V: T.V.slice(0, t + 1) });
    for (const t of [112, 400, 649]) {
      const c = run(cut(t));
      for (const k of Object.keys(full)) expect(c[k][t]).toBe(full[k][t]);
    }
  });
});
