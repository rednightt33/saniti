// EXEC-TERMINAL-ALERTS A2 (the user 2026-12-17: "4. Tambahkan juga", decision 4B; "6A" off by default; "1A"): the
// smoothing outputs of SMA, EMA, RSI, CCI and OBV against a second computation written here (a moving average of the
// indicator's own line over Smoothing Length, and TradingView's "SMA + Bollinger Bands": the average plus and minus
// StdDev times the population standard deviation of the line), each type of average, off by default in the registry,
// causal; and I61's confirmed_high / confirmed_low (1 on the bar a swing is confirmed).
import { describe, expect, it } from 'vitest';
import '../../src/lab/index.ts';                       // a lab indicator's formula, when there is one
import { F, SMOOTH_OUTS, ema, rma, wma } from '../../src/calc/indicators';
import REG from '../../src/data/indRegistry.json';

type N = number | null;
function bars(n: number, seed = 7) {
  let s = seed; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const O: number[] = [], H: number[] = [], L: number[] = [], C: number[] = [], V: number[] = [];
  let c = 2500;
  for (let i = 0; i < n; i++) {
    const o = c; c = Math.max(50, Math.round(o + 40 * Math.sin(i / 9) + (rnd() - 0.5) * 70));
    O.push(o); H.push(Math.max(o, c) + Math.round(rnd() * 20)); L.push(Math.min(o, c) - Math.round(rnd() * 20)); C.push(c); V.push(Math.round(1e5 + rnd() * 9e5));
  }
  return { O, H, L, C, V, T: C.map((_, i) => String(i)) };
}
const B = bars(400);
const finite = (v: N | undefined): v is number => typeof v === 'number' && Number.isFinite(v);
/** the plain average and population standard deviation of the n values ending at i, when all n are numbers */
function window(x: N[], i: number, n: number) {
  if (i < n - 1) return null;
  const w = x.slice(i - n + 1, i + 1);
  if (!w.every(finite)) return null;
  const m = (w as number[]).reduce((a, b) => a + b, 0) / n;
  return { m, sd: Math.sqrt((w as number[]).reduce((a, b) => a + (b - m) ** 2, 0) / n) };
}
const CASES: [string, string][] = [['sma', 'sma'], ['ema', 'ema'], ['rsi', 'rsi'], ['cci', 'cci'], ['obv', 'obv']];

describe('smoothing: the average of the line and its bands', () => {
  for (const [key, out] of CASES) {
    it(`${key}: SMA smoothing and its bands equal the second computation; the line itself unchanged by the parameters`, () => {
      const r = F[key](B, { ma_length: 10, bb_mult: 2.5 }) as Record<string, N[]>, line = r[out];
      let seen = 0;
      for (let i = 0; i < B.C.length; i++) {
        const w = window(line, i, 10);
        if (!w) continue;
        seen++;
        expect(r.smooth_ma[i]).toBeCloseTo(w.m, 6);
        expect(r.smooth_upper[i]).toBeCloseTo(w.m + 2.5 * w.sd, 6);
        expect(r.smooth_lower[i]).toBeCloseTo(w.m - 2.5 * w.sd, 6);
      }
      expect(seen).toBeGreaterThan(300);
      expect(F[key](B, { ma_type: 'EMA', ma_length: 30 })[out]).toEqual(line);
    });
  }
  it('the other averages: EMA, WMA, RMA of the line, VWMA with the volume', () => {
    const r = (t: string) => F.rsi(B, { ma_type: t, ma_length: 9 }) as Record<string, N[]>;
    const line = r('SMA').rsi, first = line.findIndex(finite), tail = (x: N[]) => x.slice(first);
    const close = (a: N[], b: N[]) => a.forEach((v, i) => { if (finite(b[i])) expect(v).toBeCloseTo(b[i] as number, 6); else expect(v).toBeNull() });
    close(tail(r('EMA').smooth_ma), ema(tail(line), 9));
    close(tail(r('WMA').smooth_ma), wma(tail(line), 9));
    close(tail(r('RMA').smooth_ma), rma(tail(line), 9));
    const vw = r('VWMA').smooth_ma;
    for (let i = first + 8; i < B.C.length; i++) {
      let a = 0, b = 0; for (let j = i - 8; j <= i; j++) { a += (line[j] as number) * B.V[j]; b += B.V[j] }
      expect(vw[i]).toBeCloseTo(a / b, 6);
    }
  });
  it('off by default: the registry draws none of the three until switched on; their parameters have their defaults', () => {
    for (const id of ['I01', 'I02', 'I13', 'I19', 'I40']) {
      const row = (REG as { id: string; outs: { k: string; vis: boolean }[]; params: { k: string; def: unknown }[] }[]).find(r => r.id === id)!;
      expect(row.outs.filter(o => SMOOTH_OUTS.includes(o.k)).map(o => [o.k, o.vis])).toEqual(SMOOTH_OUTS.map(k => [k, false]));
      expect(Object.fromEntries(row.params.filter(p => ['ma_type', 'ma_length', 'bb_mult'].includes(p.k)).map(p => [p.k, p.def]))).toEqual({ ma_type: 'SMA', ma_length: 14, bb_mult: 2 });
    }
  });
  it('causal: each bar\'s value is the same on the bars cut at it', () => {
    for (const [key] of CASES) {
      const whole = F[key](B, { ma_type: 'EMA', ma_length: 12 }) as Record<string, N[]>;
      for (const cut of [40, 177, 399]) {
        const part = F[key]({ O: B.O.slice(0, cut + 1), H: B.H.slice(0, cut + 1), L: B.L.slice(0, cut + 1), C: B.C.slice(0, cut + 1), V: B.V.slice(0, cut + 1), T: B.T.slice(0, cut + 1) }, { ma_type: 'EMA', ma_length: 12 }) as Record<string, N[]>;
        for (const k of SMOOTH_OUTS) expect([key, k, cut, part[k][cut]]).toEqual([key, k, cut, whole[k][cut]]);
      }
    }
  });
});

describe('I61 confirmed swings (1A)', () => {
  it('1 exactly on the bars where a swing is confirmed (the last swing level is set there), 0 elsewhere once SMI exists', () => {
    const r = F.alpha_price_structure(bars(600, 1618)) as Record<string, N[]>;
    let highs = 0, lows = 0;
    for (let i = 1; i < r.swing_high.length; i++) {
      if (r.confirmed_high[i] === 1) highs++;
      if (r.confirmed_low[i] === 1) lows++;
      // a new level can only appear on a confirmation bar (a repeat of the same price is a confirmation too)
      if (r.swing_high[i] !== r.swing_high[i - 1]) expect([i, r.confirmed_high[i]]).toEqual([i, 1]);
      if (r.swing_low[i] !== r.swing_low[i - 1]) expect([i, r.confirmed_low[i]]).toEqual([i, 1]);
      if (r.break_high[i] !== null) { expect([0, 1]).toContain(r.confirmed_high[i]); expect([0, 1]).toContain(r.confirmed_low[i]) }
    }
    expect(highs).toBeGreaterThan(3);
    expect(lows).toBeGreaterThan(3);
  });
  it('causal', () => {
    const b = bars(600, 1618), whole = F.alpha_price_structure(b) as Record<string, N[]>;
    for (const cut of [100, 333, 599]) {
      const part = F.alpha_price_structure({ O: b.O.slice(0, cut + 1), H: b.H.slice(0, cut + 1), L: b.L.slice(0, cut + 1), C: b.C.slice(0, cut + 1), V: b.V.slice(0, cut + 1), T: b.T.slice(0, cut + 1) }) as Record<string, N[]>;
      expect([part.confirmed_high[cut], part.confirmed_low[cut]]).toEqual([whole.confirmed_high[cut], whole.confirmed_low[cut]]);
    }
  });
});
