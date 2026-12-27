// EXEC-ALPHA-STOCHASTIC (the user 2026-12-14): the lab formula EDGE Stochastic (I63; the user's Pine v6 "Nic- Oscilator
// WT1 V5") against the Pine itself, run on TradingView (UD253 A: tradingview/antm_alpha_2026-12-14.json, IDX:ANTM 1D):
// WT1, WT2, the WT1 and WT2 colours and the eleven alerts with the user's per-direction additions ("3 B"), at the
// defaults and with Overbought 30 / Oversold -35 (so every alert fires in the window); plus the first valid bar, flat
// prices, the no-op PullBack switch, the middle level and causality. INDICATOR_BETA_TO_LIVE.md Part A step 7: the page
// tests run the public build and never see a lab formula.
import { describe, expect, it } from 'vitest';
import { F } from '../../src/calc/indicators';
import '../../src/calc/edgeIndicators';      // I61-I68 in the same tables
import { closedBars, mask, tv, tvBars } from './tradingview/parity';

type N = number | null;
type Out = Record<string, N[]>;
const run = (B: any, p: Record<string, unknown> = {}) => F.alpha_stochastic(B, p) as unknown as Out;
const BITS = tv.flag_bits.alpha_stochastic;
const bars = (C: number[]) => ({ O: C, H: C, L: C, C, V: C.map(() => 1), T: C.map((_, i) => String(i)) });
function path(n: number, seed = 99): number[] {
  let s = seed; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  return Array.from({ length: n }, (_, i) => Math.round(3000 + 600 * Math.sin(i / 23) + 200 * Math.sin(i / 7) + (rnd() - 0.5) * 80));
}

describe('EDGE Stochastic (I63) against the Pine on TradingView', () => {
  it('defaults: WT1 and WT2 within 1e-5 (the 650-bar start against TradingView whole history), colour and alerts exact', () => {
    const r = tv.runs.alpha_stochastic, o = run(tvBars());
    for (const [j, i] of closedBars(r)) {
      expect(Math.abs((o.wt1[i] as number) - (r.wt1 as number[])[j])).toBeLessThan(1e-5);
      expect(Math.abs((o.wt2[i] as number) - (r.wt2 as number[])[j])).toBeLessThan(1e-5);
      expect(o.wt1_color[i]).toBe((r.wt1_color as number[])[j]);
      expect(mask(o, BITS, i)).toBe(r.flags[j]);
    }
  });
  it('Overbought 30 / Oversold -35: colours and every alert exact, each alert seen at least once', () => {
    const r = tv.runs.alpha_stochastic_ob30_os35, o = run(tvBars(), r.params), seen = new Set<string>();
    for (const [j, i] of closedBars(r)) {
      expect(o.wt1_color[i]).toBe((r.wt1_color as number[])[j]);
      expect(o.wt2_color[i]).toBe((r.wt2_color as number[])[j]);
      expect(mask(o, BITS, i)).toBe(r.flags[j]);
      BITS.forEach((k, b) => { if (r.flags[j] & (1 << b)) seen.add(k) });
    }
    expect([...seen].sort()).toEqual([...BITS].sort());
  });
});

describe('EDGE Stochastic (I63) edges', () => {
  it('first valid bar: 5 x tuner EMA, its deviation EMA, then 10 x tuner EMA (tuner 5: 97; tuner 2: 37), WT2 two bars later', () => {
    const C = path(400);
    for (const [tuner, first] of [[5, 97], [2, 37]] as const) {
      const o = run(bars(C), { pullback_tuner: tuner });
      expect(o.wt1.findIndex(v => v !== null)).toBe(first);
      expect(o.wt2.findIndex(v => v !== null)).toBe(first + 2);
      expect(o.cross_ob.findIndex(v => v !== null)).toBe(first);
      expect(o.x_above_ob.findIndex(v => v !== null)).toBe(first + 2);
    }
  });
  it('flat prices: the deviation is 0, so no WT1 and no alert (the accepted assumption)', () => {
    const o = run(bars(Array(300).fill(1500)));
    for (const k of Object.keys(o)) expect(o[k].every(v => v === null)).toBe(true);
  });
  it('Show PullBack Signals changes no value, as in the Pine', () => {
    const C = path(300);
    expect(run(bars(C), { show_pullback: false })).toEqual(run(bars(C), { show_pullback: true }));
  });
  it('the middle level is (OB + OS) / 2 with its fraction, and the level lines follow the parameters', () => {
    const o = run(bars(path(300)), { ob_level: 31, os_level: -60 }), i = o.wt1.findIndex(v => v !== null);
    expect([o.ob[i], o.os[i], o.middle[i]]).toEqual([31, -60, -14.5]);
  });
  it('causal: the value on bar t is the same when the bars after t are cut off', () => {
    const C = path(420), full = run(bars(C));
    for (const t of [150, 233, 301, 419]) {
      const cut = run(bars(C.slice(0, t + 1)));
      for (const k of Object.keys(full)) expect(cut[k][t]).toBe(full[k][t]);
    }
  });
});
