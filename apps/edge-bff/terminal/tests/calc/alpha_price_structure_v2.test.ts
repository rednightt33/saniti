// EXEC-ALPHA-STOCHASTIC (the user 2026-12-14): the lab formula EDGE Price Structure V2 (I64; the user's Pine v6 "Nic -
// HH LL V4") against the Pine itself, run on TradingView (UD253 A: tradingview/antm_alpha_2026-12-14.json, IDX:ANTM 1D):
// the SMI (with the Pine's numerator EMA called only where the denominator is not 0), the last swing levels, the
// developing swing, its state and the events. Plus One Signal per Swing Level, the Terminal's labels (a drawing, never an
// output), the SMI's 0 where the denominator is 0 or missing, and causality.
import { describe, expect, it } from 'vitest';
import { smiV2 } from '../../src/calc/edgeIndicators';
import { DRAWINGS, F } from '../../src/calc/indicators';
import { closedBars, tv, tvBars } from './tradingview/parity';

type N = number | null;
type Out = Record<string, N[]>;
const run = (B: any, p: Record<string, unknown> = {}) => F.alpha_price_structure_v2(B, p) as unknown as Out;
function path(n: number, seed = 4242) {
  let s = seed; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const C: number[] = [], H: number[] = [], L: number[] = [];
  for (let i = 0; i < n; i++) { const c = Math.round(2000 + 500 * Math.sin(i / 19) + 160 * Math.sin(i / 5) + (rnd() - 0.5) * 60); C.push(c); H.push(c + Math.round(rnd() * 25)); L.push(c - Math.round(rnd() * 25)) }
  return { O: C, H, L, C, V: C.map(() => 1), T: C.map((_, i) => String(i)) };
}
function smiOf(B: { H: number[]; L: number[]; C: number[] }, K = 14, D = 5) {
  const hh = B.H.map((_, i) => i < K - 1 ? null : Math.max(...B.H.slice(i - K + 1, i + 1))), ll = B.L.map((_, i) => i < K - 1 ? null : Math.min(...B.L.slice(i - K + 1, i + 1)));
  return smiV2(hh.map((h, i) => h === null ? null : B.C[i] - (h + (ll[i] as number)) / 2), hh.map((h, i) => h === null ? null : h - (ll[i] as number)), D, 5);
}

describe('EDGE Price Structure V2 (I64) against the Pine on TradingView', () => {
  it('SMI within 1e-9; levels, developing swing, state and events exact', () => {
    const r = tv.runs.alpha_price_structure_v2, B = tvBars(), o = run(B), { smi } = smiOf(B);
    const seen = { bh: 0, bl: 0, ch: 0, cl: 0 };
    for (const [j, i] of closedBars(r)) {
      expect(Math.abs((smi[i] as number) - (r.smi as number[])[j])).toBeLessThan(1e-9);
      expect([o.swing_high[i], o.swing_low[i], o.developing_price[i], o.swing_state[i]])
        .toEqual([(r.swing_high as N[])[j], (r.swing_low as N[])[j], (r.developing_price as N[])[j], (r.swing_state as number[])[j]]);
      const f = (o.break_high[i] as number) + 2 * (o.break_low[i] as number) + 4 * (o.confirmed_high[i] as number) + 8 * (o.confirmed_low[i] as number) + (o.high_unbroken[i] === 0 ? 16 : 0);
      expect(f).toBe(r.flags[j]);
      seen.bh += o.break_high[i] as number; seen.bl += o.break_low[i] as number; seen.ch += o.confirmed_high[i] as number; seen.cl += o.confirmed_low[i] as number;
      expect(o.break_any[i]).toBe(o.break_high[i] || o.break_low[i] ? 1 : 0);
    }
    expect(Math.min(seen.bh, seen.bl, seen.ch, seen.cl)).toBeGreaterThan(0);
  });
});

describe('EDGE Price Structure V2 (I64) rules', () => {
  it('One Signal per Swing Level: at most one Break Swing High per confirmed level; off, at least as many', () => {
    const B = path(900), on = run(B), off = run(B, { one_signal_per_level: false });
    let since = 0;
    for (let i = 0; i < B.C.length; i++) {
      if (on.confirmed_high[i]) since = 0;
      since += on.break_high[i] as number;
      expect(since).toBeLessThanOrEqual(1);
    }
    const sum = (x: N[]) => x.reduce((a: number, v) => a + (v || 0), 0);
    expect(sum(off.break_high)).toBeGreaterThanOrEqual(sum(on.break_high));
    expect(sum(off.break_low)).toBeGreaterThanOrEqual(sum(on.break_low));
  });
  it('the labels: one per confirmed swing on its swing candle at its price, and one developing label where the data ends', () => {
    const B = path(900), o = run(B), d = DRAWINGS.alpha_price_structure_v2(B as any, {});
    const marks = d.marks || [], conf = marks.filter(m => m.layer === 'swings'), dev = marks.filter(m => m.layer === 'developing');
    expect(conf.filter(m => m.text === 'Swing High').length).toBe(o.confirmed_high.filter(v => v === 1).length);
    expect(conf.filter(m => m.text === 'Swing Low').length).toBe(o.confirmed_low.filter(v => v === 1).length);
    for (const m of conf) expect(m.price).toBe(m.text === 'Swing High' ? B.H[m.i] : B.L[m.i]);
    const last = B.C.length - 1;
    expect(dev.length).toBe(1);
    expect(dev[0].text).toBe(o.swing_state[last] === 1 ? 'Swing High*' : 'Swing Low*');
    expect(dev[0].price).toBe(o.developing_price[last]);
  });
  it('SMI is 0 while its denominator is missing or 0; the numerator EMAs start only on the bars the Pine calls them', () => {
    // 60 flat sessions (range 0, so the denominator is missing, then exactly 0), then a moving price: the Pine calls the
    // numerator's double EMA from bar 60 on, so it seeds at 60 + 4 (inner) + 4 (outer) = 68; before that SMI is na
    const C = [...Array(60).fill(1000), ...path(120).C], B = { H: C, L: C, C }, { smi } = smiOf(B);
    expect(smi.slice(0, 60).every(v => v === 0)).toBe(true);
    expect(smi.slice(60, 68).every(v => v === null)).toBe(true);
    expect(smi[68]).not.toBeNull();
  });
  it('causal: the value on bar t is the same when the bars after t are cut off', () => {
    const B = path(700), full = run(B);
    const cut = (t: number) => ({ O: B.O.slice(0, t + 1), H: B.H.slice(0, t + 1), L: B.L.slice(0, t + 1), C: B.C.slice(0, t + 1), V: B.V.slice(0, t + 1), T: B.T.slice(0, t + 1) });
    for (const t of [120, 333, 512, 699]) {
      const c = run(cut(t));
      for (const k of Object.keys(full)) expect(c[k][t]).toBe(full[k][t]);
    }
  });
});
