// Check round rc1215 (A2-01, A2-02, A2-03, A2-04, A4-02; ERRORS M733, M734, M735): the Alpha ports compare as Pine does,
// against TradingView on bars both sides build the same way. The bars are checker A2's synthetic series (an integer LCG,
// so the Pine and this test build identical OHLC: flat from the start, short walks at 30-80, 200-260 and 1400-1470, flat
// otherwise); the TradingView digests are the user's scripts (I66, from the user's TradingView account) and A2's
// reconstruction calibrated on the user's ANTM fixture (I64, I67) run on TradingView by A2 on 2026-12-15, read over
// bars 0-1468 (the 1470th bar was forming there). Plus: a flat fractional price gives no WT1 (TradingView's EMA of a
// constant is exact), and a bar whose K-bar window lost its high or low has no SMI.
import { describe, expect, it } from 'vitest';
import { DEFAULTS, F, pineSma } from '../../src/calc/indicators';
import { probeMtf } from '../../src/calc/mtf';
import { PINE_EPS, pineLt, pineNe } from '../../src/calc/indicators';
import { smiOfBars, smiV2 } from '../../src/calc/edgeIndicators';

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

describe('the SMI of a flat-then-moving series against TradingView (I67, I64; ERRORS M734)', () => {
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

describe('the ATR Score of a long flat stretch against TradingView (I66; ERRORS M734)', () => {
  it('counts ratios as the Pine compares them: score 0 ("Noisy") once the ratios are under PINE_EPS', () => {
    const o = F.alpha_atr_score(B, {});
    let n = 0, s = 0, w = 0, hi = 0, lo = 0;
    for (let k = 113; k < UPTO; k++) { const v = o.score[k]; if (v === null) continue; n++; s += v; w += k * v; if (v > 70) hi++; if (v < 30) lo++ }
    expect([n, s, w, hi, lo]).toEqual([1356, 35807, 12691326, 333, 964]);
    expect([o.score[255], o.score[400], o.score[700], o.score[1000], o.score[1399]]).toEqual([11, 99, 0, 0, 0]);
  });
});

describe('a flat price at any value gives no WT1 (I63; ERRORS M733)', () => {
  it('fractional and integer constants alike', () => {
    for (const p of [1500, 1000.47, 333.33, 4.2, 0.37, 2150.7, 4999.99]) {
      const c = Array(300).fill(p), o = F.alpha_stochastic({ O: c, H: c, L: c, C: c, V: c.map(() => 1), T: c.map((_, i) => String(i)) }, {});
      expect(o.wt1.filter((v: V) => v !== null).length, String(p)).toBe(0);
      expect(o.in_os.filter((v: V) => v === 1).length, String(p)).toBe(0);
    }
  });
});

describe('a bar whose K-bar window lost its high or low has no SMI (ERRORS M735)', () => {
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

/* UD261 (the user 2026-12-15, "Perbaiki 261"): the released ports of the user's Pine scripts against TradingView on the
   same synthetic bars, as integers and divided by 3 (flat stretches at a price with decimals), digests over bars 0-1468
   of the user's scripts run on TradingView (IDX:BBCA 1D, calc_bars_count 1470) on 2026-12-15 with the bars built in
   Pine: EDGE Volatile, Inside Bar, EDGE Price Action BUY and SELL, EDGE Extract, EDGE Divergence (one script,
   digests by name) and EDGE KAMA (simwai's script, its source the bars). They hold with Pine's float comparison
   (PINE_EPS), TradingView's EMA step (ERRORS M739), EDGE KAMA's two math.sum call sites (M738) and EDGE Extract's
   median window and lazy `or` (M740); without the comparison EDGE KAMA's digests differ. */
const TV_PORTS: Record<number, Record<string, number>> = {
  1: { vn: 1444, vs: -459.3333434365768, vw: -230277.34830100628, us: 1107.328445316439, uw: 509010.50161213626, ao: 9, aw: 12851, bo: 53, bw: 35810, ibn: 1344, ibw: 1001374, bun: 9, buw: 7723, bdn: 16, bdw: 11638, pa1s: 1402890, pa1w: 1047554968, paAn: 192, paAs: 188442, paBn: 171, paBs: 168171, brAn: 11, brAw: 7977, brBn: 9, brBw: 3496, ps1s: 1404002, psAn: 157, psAs: 154287, bsAn: 6, bsAw: 1720, bsBn: 3, bsBw: 1551, on: 1441, os: -219.61659981304817, ow: -107636.72061045584, ss: -217.20501724973573, sw: -112067.22405553919, ups: 216.5233861787538, bln: 13, blw: 4326, ben: 14, bew: 5400, psn: 189, psw: 55065, dbn: 2, dbw: 2885, dsn: 1, dsw: 54, dyn: 0, dyw: 0, shs: 1407957, sls: 1380539 },
  3: { vn: 1444, vs: -153.11111447894518, vw: -76759.11610042753, us: 369.1094817720592, uw: 169670.16720394653, ao: 9, aw: 12851, bo: 53, bw: 35810, ibn: 1344, ibw: 1001374, bun: 9, buw: 7723, bdn: 16, bdw: 11638, pa1s: 467629.99999999907, pa1w: 349184989.3333333, paAn: 192, paAs: 62814.00000000001, paBn: 171, paBs: 56057, brAn: 11, brAw: 7977, brBn: 9, brBw: 3496, ps1s: 468000.6666666665, psAn: 157, psAs: 51428.99999999991, bsAn: 6, bsAw: 1720, bsBn: 3, bsBw: 1551, on: 1441, os: -216.85124396775512, ow: -104881.83163465059, ss: -214.43966140526257, sw: -109302.65633548312, ups: 216.54403361062867, bln: 13, blw: 4310, ben: 14, bew: 5400, psn: 189, psw: 55065, dbn: 2, dbw: 2885, dsn: 1, dsw: 54, dyn: 0, dyw: 0, shs: 469318.99999999173, sls: 460179.66666665924 },
};
const TV_KAMA: Record<number, number[]> = {
  1: [285, 172787.97990158017, 130706311.07791576, 0, 0, 1, 1464],
  3: [1281, 378960.69279698236, 334117538.58930707, 1, 1413, 1, 1464],
};
function syntheticBy(div: number) {
  const { H: h, L: l, C: c } = synthetic(), C3 = c.map(v => v / div);
  return { O: C3, H: h.map(v => v / div), L: l.map(v => v / div), C: C3, V: c.map(() => 1), T: c.map((_, i) => String(i)) };
}
const fl = (x: readonly V[]) => { let n = 0, w = 0; for (let k = 0; k < UPTO; k++) if (x[k] === 1) { n++; w += k } return { n, w } };
describe('the released Pine ports equal TradingView on flat and moving bars (UD261; ERRORS M738, M739, M740)', () => {
  for (const div of [1, 3]) it(`bars divided by ${div}: 52 digests of six ports and EDGE KAMA`, () => {
    const S = syntheticBy(div), d = (x: readonly V[]) => dig(x, 0, UPTO);
    const v = F.alpha_volatile(S, DEFAULTS.alpha_volatile), ib = F.inside_bar(S, {}), pb = F.price_action_buy(S, DEFAULTS.price_action_buy);
    const ps = F.price_action_sell(S, DEFAULTS.price_action_sell), ae = F.alpha_extract(S, DEFAULTS.alpha_extract), dv = F.alpha_divergence(S, DEFAULTS.alpha_divergence);
    const got: Record<string, number> = {
      vn: d(v.distance).n, vs: d(v.distance).s, vw: d(v.distance).w, us: d(v.upper_z).s, uw: d(v.upper_z).w,
      ao: fl(v.outside_up).n, aw: fl(v.outside_up).w, bo: fl(v.outside_down).n, bw: fl(v.outside_down).w,
      ibn: fl(ib.ib).n, ibw: fl(ib.ib).w, bun: fl(ib.break_up).n, buw: fl(ib.break_up).w, bdn: fl(ib.break_down).n, bdw: fl(ib.break_down).w,
      pa1s: d(pb.level_1).s, pa1w: d(pb.level_1).w, paAn: d(pb.level_a).n, paAs: d(pb.level_a).s, paBn: d(pb.level_b).n, paBs: d(pb.level_b).s,
      brAn: fl(pb.break_a).n, brAw: fl(pb.break_a).w, brBn: fl(pb.break_b).n, brBw: fl(pb.break_b).w,
      ps1s: d(ps.level_1).s, psAn: d(ps.level_a).n, psAs: d(ps.level_a).s, bsAn: fl(ps.break_a).n, bsAw: fl(ps.break_a).w, bsBn: fl(ps.break_b).n, bsBw: fl(ps.break_b).w,
      on: d(ae.bdo).n, os: d(ae.bdo).s, ow: d(ae.bdo).w, ss: d(ae.signal).s, sw: d(ae.signal).w, ups: d(ae.upper).s,
      bln: fl(ae.bull).n, blw: fl(ae.bull).w, ben: fl(ae.bear).n, bew: fl(ae.bear).w, psn: fl(ae.positive).n, psw: fl(ae.positive).w,
      dbn: fl(dv.bull_div).n, dbw: fl(dv.bull_div).w, dsn: fl(dv.bear_div).n, dsw: fl(dv.bear_div).w, dyn: fl(dv.buy_a).n, dyw: fl(dv.buy_a).w,
      shs: d(dv.swing_high).s, sls: d(dv.swing_low).s,
    };
    for (const [k, want] of Object.entries(TV_PORTS[div])) { expect(k in got, k).toBe(true); near(got[k], want) }
    const kama = F.alpha_kama(S, DEFAULTS.alpha_kama), kd = d(kama.kama), lf = fl(kama.long), sf = fl(kama.short);
    [kd.n, kd.s, kd.w, lf.n, lf.w, sf.n, sf.w].forEach((x, i) => near(x, TV_KAMA[div][i]));
  });
});

/* UD263 (EXEC-LIVE-PARITY stage 3): I61, I63, I65 and I66 against the user's scripts "Nic - HH LL", "Nic- Oscilator WT1 V5", "Nic - SMA Percent Band
   (Adjustable)" and "Nic - ATR Score (All Alert States)" read from the user's account, and I62's rules written in Pine, run on TradingView on 2026-12-27
   (IDX:BBCA 1D, calc_bars_count 1470) on the same bars, as integers and divided by 3, over bars 0-1468: [how many, the sum of the values, the sum of
   bar x value], or [how many, the sum of the bars] of a yes/no output. The volume of these bars is 100 to 9,700 on a walk and 5,000 on a flat bar. */
const TV_2712: Record<number, Record<string, number[]>> = {
  1: { swing_high: [1269, 1241146, 1034373691], swing_low: [1433, 1382320, 1035712587], break_high: [0, 0],
       wt1: [1372, -59567.63153217578, -58511419.252662964], wt2: [1370, -59550.487603854206, -58537920.98507612], wt1_color: [1372, 3054, 3137127], cross_os: [10, 11179], x_below_os: [7, 3966], wt2_color: [780, 792474], in_os: [781, 793149], in_ob: [0, 0],
       below_lower: [37, 15815], above_upper: [0, 0], score: [1357, 35887, 12700286], score_above: [334, 111961], score_below: [964, 932381], cross_up_upper: [1, 277], cross_down_lower: [2, 766],
       fa_average: [1415, 760689.1886657717, 585101148.0188757], z_spike: [13, 9958], fa_spike: [0, 0] },
  3: { swing_high: [1269, 413715.3333333381, 344791230.3333334], swing_low: [1433, 460773.333333334, 345237529], break_high: [0, 0],
       wt1: [1372, -59905.08041956031, -58733334.09542712], wt1_color: [1372, 3074, 3151101], cross_os: [10, 11174], x_below_os: [7, 3966], in_os: [786, 796644],
       below_lower: [37, 15815], above_upper: [0, 0], score: [1357, 35887, 12700286], score_below: [964, 932381], z_spike: [13, 9958], fa_spike: [0, 0] },
};
describe('I61, I62, I63, I65 and I66 equal TradingView on flat and moving bars (UD263)', () => {
  for (const div of [1, 3]) it(`bars divided by ${div}`, () => {
    let s = 12345; const nx = () => (s = (75 * s + 74) % 65537), V: number[] = [];
    for (let i = 0; i < N; i++) { nx(); const r2 = nx(); nx(); V.push((i >= 30 && i < 80) || (i >= 200 && i < 260) || i >= 1400 ? (r2 % 97 + 1) * 100 : 5000) }
    const S = { ...syntheticBy(div), V }, run = (k: string) => F[k](S, DEFAULTS[k]), score = run('alpha_atr_score');
    const got: Record<string, readonly V[]> = { ...run('alpha_block_money'), ...run('alpha_price_structure'), ...run('alpha_stochastic'), below_lower: run('alpha_sma_band').below_lower, above_upper: run('alpha_sma_band').above_upper,
      score: score.score, score_above: score.above_upper, score_below: score.below_lower, cross_up_upper: score.cross_up_upper, cross_down_lower: score.cross_down_lower };
    for (const [k, want] of Object.entries(TV_2712[div])) {
      const x = want.length === 3 ? dig(got[k], 0, UPTO) : fl(got[k]);
      ('s' in x ? [x.n, x.s, x.w] : [x.n, x.w]).forEach((v, i) => { expect(Math.abs((v as number) - want[i]), `${k}[${i}]: ${v} against ${want[i]}`).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(want[i]))) });
    }
  });
});

/* UD261 (rc1215 A4-02): a window of equal values gives the exact average and a deviation of 0, so every formula reads a
   flat price with decimals as it reads a whole one: the same bars with a value, the same bars at 0 (CCI 0, no %B or Band
   Width residue, MACD 0, no EDGE Extract event); before, a flat 1000.47 left rounding residue (CCI -66.67, %B 0.4999,
   MACD +-1e-13). Every formula of the calc registry, at its defaults. */
describe('a flat price with decimals reads as a whole one in every formula (UD261)', () => {
  it('the same values and zeros as a flat whole price', () => {
    const flat = (p: number) => { const c = Array(400).fill(p); return { O: c, H: c, L: c, C: c, V: c.map(() => 12345), T: c.map((_, i) => new Date(Date.UTC(2019, 0, 1 + i)).toISOString().slice(0, 10)) } };
    const run = (k: string, b: ReturnType<typeof flat>) => { try { return F[k]({ ...b, mtf: probeMtf(b) } as never, DEFAULTS[k]) as Record<string, unknown> } catch { return null } };
    const bad: string[] = [];
    for (const k of Object.keys(F)) {
      const a = run(k, flat(1500));
      if (!a) continue;
      for (const p of [1000.47, 4.2, 333.33, 77.7]) {
        const b = run(k, flat(p));
        for (const [o, x] of Object.entries(a)) {
          const y = b?.[o]; if (!Array.isArray(x) || !Array.isArray(y)) continue;
          const vals = (z: unknown[]) => z.filter(v => typeof v === 'number' && Number.isFinite(v)) as number[];
          const fx = vals(x), fy = vals(y), nzx = fx.filter(v => v !== 0).length, nzy = fy.filter(v => v !== 0).length;
          if ((fx.length === 0 && fy.length > 0) || (nzx === 0 && nzy > 0)) bad.push(`${k}.${o} @${p}: ${fy.length} values, ${nzy} not 0`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});

/* Check round rc1215b (B2-01, B2-02; ERRORS M744, M745): measured on TradingView on 2026-12-15 by the main agent, after
   checker B2 found them. EDGE KAMA's ta.sma of the KAMA skips the KAMA's missing bars and holds its last mean there
   (on checker B2's bars, a Park-Miller generator: flat stretches and walks of three sizes, 5,000 bars, read over bars
   0-4998); EDGE Volatile's rolling decile is the value at its place of the last lookback bars sorted with na last (on
   the bars above, closes only). */
function parkMiller(N: number) {
  let s = 987654321, pc = 2150; const H: number[] = [], L: number[] = [], C: number[] = [];
  for (let i = 0; i < N; i++) {
    s = (s * 48271) % 2147483647; const r1 = s % 1000; s = (s * 48271) % 2147483647; const r2 = s % 1000; s = (s * 48271) % 2147483647; const r3 = s % 1000;
    const k = i % 1200, walk = (k >= 40 && k < 121) || (k >= 201 && k < 231) || (k >= 301 && k < 501) || (k >= 701 && k < 721) || (k >= 901);
    const amp = k >= 901 ? 9 : (k >= 301 && k < 501) ? 1 : 4, amp2 = amp === 9 ? 4 : amp === 4 ? 2 : 0;
    let c = pc, h = pc, l = pc;
    if (walk) { c = Math.max(50, pc + (r1 % (2 * amp + 1)) - amp); h = Math.max(c, pc) + (r2 % (amp2 + 1)); l = Math.max(1, Math.min(c, pc) - (r3 % (amp2 + 1))) }
    pc = c; H.push(h); L.push(l); C.push(c);
  }
  return { O: C, H, L, C, V: C.map(() => 1), T: C.map((_, i) => String(i)) };
}
describe('EDGE KAMA reads ta.sma over its missing bars and EDGE Volatile its decile as TradingView (ERRORS M744, M745)', () => {
  it('KAMA, its SMA and ENTER LONG / SHORT on 5,000 bars equal TradingView to the bit', () => {
    const S = parkMiller(5000), o = F.alpha_kama(S, DEFAULTS.alpha_kama), ma = pineSma(o.kama, 14), d = (x: readonly V[]) => dig(x, 0, 4999);
    const k = d(o.kama), m = d(ma), lf = fl5(o.long), sf = fl5(o.short);
    expect([k.n, k.s, k.w, lf.n, lf.w, sf.n, sf.w, m.n, m.s]).toEqual([4425, 8632618.245616471, 22612913261.241394, 16, 37442, 31, 99521, 4892, 9435149.154495776]);
  });
  it('the decile starts where its place holds a value (bar 114 at the defaults) and equals TradingView', () => {
    const { C: c } = synthetic(), S = { O: c, H: c, L: c, C: c, V: c.map(() => 1), T: c.map((_, i) => String(i)) };
    const a = dig(F.alpha_volatile(S, { ma_type: 'EMA', ma_length: 26, lookback_length: 100, decile: 9, z_multiplier: 2 }).decile, 0, UPTO);
    const b = dig(F.alpha_volatile(S, { ma_type: 'EMA', ma_length: 26, lookback_length: 30, decile: 1, z_multiplier: 2 }).decile, 0, UPTO);
    expect([a.n, a.s, a.w, b.n, b.s, b.w]).toEqual([1355, 180.2430017210488, 65342.70040766089, 1443, -1273.684678727228, -648098.7957013715]);
    expect(F.alpha_volatile(S, DEFAULTS.alpha_volatile).decile.findIndex((v: V) => v !== null && v !== undefined)).toBe(114);
  });
});
const fl5 = (x: readonly V[]) => { let n = 0, w = 0; for (let k = 0; k < 4999; k++) if (x[k] === 1) { n++; w += k } return { n, w } };
