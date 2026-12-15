// Check round rc1215 (A2-01, A2-02, A2-03, A2-04, A4-02; ERRORS M721, M722, M723): the Alpha ports compare as Pine does,
// against TradingView on bars both sides build the same way. The bars are checker A2's synthetic series (an integer LCG,
// so the Pine and this test build identical OHLC: flat from the start, short walks at 30-80, 200-260 and 1400-1470, flat
// otherwise); the TradingView digests are the user's scripts (I66, from the user's TradingView account) and A2's
// reconstruction calibrated on the user's ANTM fixture (I64, I67) run on TradingView by A2 on 2026-12-15, read over
// bars 0-1468 (the 1470th bar was forming there). Plus: a flat fractional price gives no WT1 (TradingView's EMA of a
// constant is exact), and a bar whose K-bar window lost its high or low has no SMI.
import { describe, expect, it } from 'vitest';
import { F } from '../../src/calc/indicators';
import { PINE_EPS, pineLt, pineNe, smiOfBars, smiV2 } from '../../src/lab/index';

const N = 1470, UPTO = 1469;
function synthetic() {
  let s = 12345; const nx = () => (s = (75 * s + 74) % 65537);
  const H: number[] = [], L: number[] = [], C: number[] = []; let pc = 1000;
  for (let i = 0; i < N; i++) {
    const r1 = nx(), r2 = nx(), r3 = nx(), walk = (i >= 30 && i < 80) || (i >= 200 && i < 260) || (i >= 1400 && i < 1470);
    let c = pc, h = pc, l = pc;
    if (walk) { c = Math.max(5, pc + (r1 % 7) - 3); h = Math.max(c, pc) + (r2 % 3); l = Math.max(1, Math.min(c, pc) - (r3 % 3)) }
    H.push(h); L.push(l); C.push(c); pc = c;
  }
  return { H, L, C };
}
type V = number | null | undefined;
const dig = (x: readonly V[], from = 0, to = x.length) => { let n = 0, s = 0, w = 0, z = 0;
  for (let k = from; k < to; k++) { const v = x[k]; if (v !== null && v !== undefined && Number.isFinite(v)) { n++; s += v; w += k * v; if (v === 0) z++ } }
  return { n, s, w, z } };
const near = (got: number, want: number) => expect(Math.abs(got - want)).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(want)));
const { H, L, C } = synthetic(), B = { O: C, H, L, C, V: C.map(() => 1), T: C.map((_, i) => String(i)) };

describe("Pine's float comparison (PINE_EPS)", () => {
  it('equals what TradingView answered on IDX:BBCA', () => {
    expect(PINE_EPS).toBe(1e-10);
    expect(pineNe(1e-9, 0)).toBe(true); expect(pineNe(1e-10, 0)).toBe(false); expect(pineNe(1e-30, 0)).toBe(false);
    expect(pineLt(1, 1 + 5e-11)).toBe(false); expect(pineLt(1, 1 + 1e-9)).toBe(true);
  });
});

describe('the SMI of a flat-then-moving series against TradingView (I67, I64; ERRORS M722)', () => {
  it('reads 0 once the range EMA is under PINE_EPS, as the Pine does: 1,193 zeros, sum -1840.27', () => {
    const { smi, sig } = smiOfBars(H, L, C, 10, 3, 3), a = dig(smi, 0, UPTO), e = dig(sig, 0, UPTO);
    expect(a.n).toBe(1465); expect(a.z).toBe(1193); near(a.s, -1840.2732973166223); near(a.w, -1487808.446184868);
    expect(e.n).toBe(1463); near(e.s, -1899.7272916438435); near(e.w, -1577046.0911432016);
  });
  it("I64's swing structure follows the same SMI: two parameter sets equal TradingView's digests", () => {
    const TV = { a: [1408, 1382372, 1053108109, 1416, 1366263, 1035468211, 1426, 1388630, 1045246635, -928, -939511],
                 b: [1410, 1382906, 1052709357, 1418, 1367880, 1035353588, 1427, 1389220, 1045219505, -1061, -970495] };
    for (const [tag, K, D, E, th, once] of [['a', 14, 5, 5, 20, true], ['b', 10, 3, 3, 30, false]] as const) {
      const o = F.alpha_price_structure_v2(B, { smi_k_length: K, smi_d_length: D, smi_ema_length: E, smi_threshold: th, one_signal_per_level: once });
      const sh = dig(o.swing_high, 0, UPTO), sl = dig(o.swing_low, 0, UPTO), dv = dig(o.developing_price, 0, UPTO), st = dig(o.swing_state, 0, UPTO);
      const got = [sh.n, sh.s, sh.w, sl.n, sl.s, sl.w, dv.n, dv.s, dv.w, st.s, st.w];
      got.forEach((v, i) => near(v, TV[tag][i]));
    }
  });
  it('smiV2 calls the numerator only where the denominator is not 0 in Pine terms', () => {
    const rng = [null, 2, 1e-11, 0, 3], rel = [null, 1, 1, 1, 1];
    const { smi } = smiV2(rel, rng, 1, 1);
    expect(smi[2]).toBe(0);                     // 1e-11 != 0 is false in Pine
  });
});

describe('the ATR Score of a long flat stretch against TradingView (I66; ERRORS M722)', () => {
  it('counts ratios as the Pine compares them: score 0 ("Noisy") once the ratios are under PINE_EPS', () => {
    const o = F.alpha_atr_score(B, {});
    let n = 0, s = 0, w = 0, hi = 0, lo = 0;
    for (let k = 113; k < UPTO; k++) { const v = o.score[k]; if (v === null) continue; n++; s += v; w += k * v; if (v > 70) hi++; if (v < 30) lo++ }
    expect([n, s, w, hi, lo]).toEqual([1356, 35807, 12691326, 333, 964]);
    expect([o.score[255], o.score[400], o.score[700], o.score[1000], o.score[1399]]).toEqual([11, 99, 0, 0, 0]);
  });
});

describe('a flat price at any value gives no WT1 (I63; ERRORS M721)', () => {
  it('fractional and integer constants alike', () => {
    for (const p of [1500, 1000.47, 333.33, 4.2, 0.37, 2150.7, 4999.99]) {
      const c = Array(300).fill(p), o = F.alpha_stochastic({ O: c, H: c, L: c, C: c, V: c.map(() => 1), T: c.map((_, i) => String(i)) }, {});
      expect(o.wt1.filter((v: V) => v !== null).length, String(p)).toBe(0);
      expect(o.in_os.filter((v: V) => v === 1).length, String(p)).toBe(0);
    }
  });
});

describe('a bar whose K-bar window lost its high or low has no SMI (ERRORS M723)', () => {
  it('the K-1 bars after a lost high are empty, not 0; a lost close empties its own bar only', () => {
    const K = 10, h = H.slice(0, 300), l = L.slice(0, 300), c = C.slice(0, 300);
    h[250] = NaN;
    const { smi } = smiOfBars(h, l, c, K, 3, 3);
    for (let i = 250; i < 250 + K; i++) expect(smi[i], `bar ${i}`).toBeNull();
    const c2 = C.slice(0, 300); c2[240] = NaN;
    const r = smiOfBars(H.slice(0, 300), L.slice(0, 300), c2, K, 3, 3).smi;
    expect(r[240]).toBeNull(); expect(r[241]).not.toBeNull();
  });
});
