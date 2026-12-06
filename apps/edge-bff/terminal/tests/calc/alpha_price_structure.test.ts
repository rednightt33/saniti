// EXEC-ALPHA-INDICATORS (2026-12-06): the lab formula Alpha Bullish Price Structure (I61; the user's Pine v6 "Nic - HH
// LL" plus the user's "B": the HH/HL/LH/LL class of each confirmed swing and the structure state) against a second
// implementation written here with the Pine's own variable names, bar by bar; the classes and the structure by hand on a
// built path; the Terminal's drawing (labels on the swing candles, never an output); and causality of every output.
import { describe, expect, it } from 'vitest';
import '../../src/lab/index.ts';                       // registers the lab formula (the page tests never load it)
import { DRAWINGS, F } from '../../src/calc/indicators';

type N = number | null;
function bars(n: number, seed = 1618) {
  let s = seed; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const O: number[] = [], H: number[] = [], L: number[] = [], C: number[] = [];
  let c = 4000;
  for (let i = 0; i < n; i++) {
    const o = c; c = Math.max(100, Math.round(o + 80 * Math.sin(i / 8) + 30 * Math.sin(i / 41) + 6 * (i % 97 === 0 ? 1 : 0) + (rnd() - 0.5) * 90));
    O.push(o); H.push(Math.max(o, c) + Math.round(rnd() * 35)); L.push(Math.min(o, c) - Math.round(rnd() * 35)); C.push(c);
  }
  return { O, H, L, C, V: C.map(() => 1e6), T: C.map((_, i) => String(i)) };
}

/* ---- the Pine, bar by bar, with its variable names (ta.ema seeded by the SMA of its first `length` values) ---- */
function pine(B: ReturnType<typeof bars>, smiKLen = 14, smiDLen = 5, smiEmaLen = 5, smiThreshold = 40) {
  const n = B.C.length;
  const ema = (len: number) => { const buf: N[] = []; let prev: N = null; const a = 2 / (len + 1);
    return (x: N): N => { buf.push(x); if (prev === null) { const w = buf.slice(-len); if (w.length < len || w.some(v => v === null)) return null; prev = (w as number[]).reduce((p, q) => p + q, 0) / len; return prev } if (x === null) return null; prev = a * x + (1 - a) * prev; return prev } };
  const e1 = ema(smiDLen), e2 = ema(smiEmaLen), e3 = ema(smiDLen), e4 = ema(smiEmaLen);
  const smi: N[] = [];
  let trackingHigh = false, trackingLow = false, tempHigh = NaN, tempLow = NaN, tempHighBar = -1, tempLowBar = -1;
  let lastSwingHigh: N = null, lastSwingLow: N = null, highClass: N = null, lowClass: N = null;
  const out = { brk: [] as N[], sh: [] as N[], sl: [] as N[], hc: [] as N[], lc: [] as N[], st: [] as N[] };
  const highs: [number, number, N][] = [], lows: [number, number, N][] = [];
  for (let t = 0; t < n; t++) {
    let hh: N = null, ll: N = null;
    if (t >= smiKLen - 1) { hh = Math.max(...B.H.slice(t - smiKLen + 1, t + 1)); ll = Math.min(...B.L.slice(t - smiKLen + 1, t + 1)) }
    const num = e2(e1(hh === null ? null : B.C[t] - (hh + (ll as number)) / 2)), den = e4(e3(hh === null ? null : hh - (ll as number)));
    smi[t] = num === null || den === null || den === 0 ? null : 200 * num / den;
    const s = smi[t], s1 = t ? smi[t - 1] : null, ok = s !== null && s1 !== null;
    const crossover = (lv: number) => ok && s! > lv && s1! <= lv, crossunder = (lv: number) => ok && s! < lv && s1! >= lv;
    const lastBefore = lastSwingHigh;
    if (crossover(smiThreshold)) { trackingHigh = true; tempHigh = B.H[t]; tempHighBar = t }
    if (trackingHigh && s !== null && s > smiThreshold && B.H[t] > tempHigh) { tempHigh = B.H[t]; tempHighBar = t }
    if (trackingHigh && crossunder(smiThreshold)) {
      if (lastSwingHigh !== null) highClass = tempHigh > lastSwingHigh ? 1 : 0;
      highs.push([tempHighBar, tempHigh, lastSwingHigh === null ? null : highClass]);
      lastSwingHigh = tempHigh; trackingHigh = false;
    }
    if (crossunder(-smiThreshold)) { trackingLow = true; tempLow = B.L[t]; tempLowBar = t }
    if (trackingLow && s !== null && s < -smiThreshold && B.L[t] < tempLow) { tempLow = B.L[t]; tempLowBar = t }
    if (trackingLow && crossover(-smiThreshold)) {
      if (lastSwingLow !== null) lowClass = tempLow > lastSwingLow ? 1 : 0;
      lows.push([tempLowBar, tempLow, lastSwingLow === null ? null : lowClass]);
      lastSwingLow = tempLow; trackingLow = false;
    }
    // breakSwingHigh = not na(lastSwingHigh) and ta.crossover(close, lastSwingHigh): the series' value on the bar before
    const prev = t ? out.sh[t - 1] : null;
    const b = lastSwingHigh !== null && prev !== null && B.C[t] > lastSwingHigh && B.C[t - 1] <= prev ? 1 : 0;
    out.brk.push(s === null && !b ? null : b);
    out.sh.push(lastSwingHigh); out.sl.push(lastSwingLow); out.hc.push(highClass); out.lc.push(lowClass);
    out.st.push(highClass === null || lowClass === null ? null : highClass === 1 && lowClass === 1 ? 2 : highClass === 0 && lowClass === 0 ? 0 : 1);
    void lastBefore;
  }
  return { out, highs, lows, smi };
}

describe('I61 Alpha Bullish Price Structure', () => {
  const B = bars(900);
  const got = F.alpha_price_structure(B, {});
  const want = pine(B);
  it('matches the Pine bar by bar: break, levels, classes and structure', () => {
    expect(got.break_high).toEqual(want.out.brk);
    expect(got.swing_high).toEqual(want.out.sh);
    expect(got.swing_low).toEqual(want.out.sl);
    expect(got.high_class).toEqual(want.out.hc);
    expect(got.low_class).toEqual(want.out.lc);
    expect(got.structure).toEqual(want.out.st);
    // the path is long enough to hold every case the outputs name
    expect(want.highs.length).toBeGreaterThan(5);
    expect(want.lows.length).toBeGreaterThan(5);
    expect(got.break_high.filter(v => v === 1).length).toBeGreaterThan(0);
    expect(new Set(got.structure.filter(v => v !== null))).toEqual(new Set([0, 1, 2]));
  });
  it('the same with other parameters (threshold 25, lengths 10/3/3)', () => {
    const p = { smi_k_length: 10, smi_d_length: 3, smi_ema_length: 3, smi_threshold: 25 };
    const g = F.alpha_price_structure(B, p), w = pine(B, 10, 3, 3, 25);
    expect(g.break_high).toEqual(w.out.brk);
    expect(g.structure).toEqual(w.out.st);
    expect(g.swing_low).toEqual(w.out.sl);
  });
  it('a break is 1 only where the close crosses above the last swing high, the bar before at or below it', () => {
    for (let t = 1; t < B.C.length; t++) if (got.break_high[t] === 1) {
      expect(B.C[t]).toBeGreaterThan(got.swing_high[t] as number);
      expect(B.C[t - 1]).toBeLessThanOrEqual(got.swing_high[t - 1] as number);
    }
  });
  it('classes each swing against the one before it by hand: HH/HL only when strictly higher', () => {
    // the classes held at each confirmation equal the comparison of the two last levels
    for (let t = 1; t < B.C.length; t++) {
      const sh = got.swing_high, sl = got.swing_low;
      if (sh[t] !== sh[t - 1] && sh[t - 1] !== null) expect(got.high_class[t]).toBe((sh[t] as number) > (sh[t - 1] as number) ? 1 : 0);
      if (sl[t] !== sl[t - 1] && sl[t - 1] !== null) expect(got.low_class[t]).toBe((sl[t] as number) > (sl[t - 1] as number) ? 1 : 0);
    }
  });
  it('is causal: every output at t from the bars up to t equals the whole history at t', () => {
    for (const t of [120, 333, 501, 777, 899]) {
      const cut = { O: B.O.slice(0, t + 1), H: B.H.slice(0, t + 1), L: B.L.slice(0, t + 1), C: B.C.slice(0, t + 1), V: B.V.slice(0, t + 1), T: B.T.slice(0, t + 1) };
      const c = F.alpha_price_structure(cut, {});
      for (const k of Object.keys(got)) expect(c[k][t]).toEqual(got[k][t]);
    }
  });
  it('draws the Pine labels on the swing candles with the class beside the word (Terminal only)', () => {
    const d = DRAWINGS.alpha_price_structure(B, {});
    const highs = (d.marks || []).filter(m => m.text?.startsWith('Swing High')), lows = (d.marks || []).filter(m => m.text?.startsWith('Swing Low'));
    expect(highs.map(m => [m.i, m.price])).toEqual(want.highs.map(([i, p]) => [i, p]));
    expect(lows.map(m => [m.i, m.price])).toEqual(want.lows.map(([i, p]) => [i, p]));
    expect(highs[0].text).toBe('Swing High');
    expect(highs.slice(1).map(m => m.text)).toEqual(want.highs.slice(1).map(([, , c]) => `Swing High · ${c === 1 ? 'HH' : 'LH'}`));
    expect(lows.slice(1).map(m => m.text)).toEqual(want.lows.slice(1).map(([, , c]) => `Swing Low · ${c === 1 ? 'HL' : 'LL'}`));
    expect(highs.every(m => m.color === '#f23645' && m.position === 'aboveBar' && m.style === 'label' && m.layer === 'swings')).toBe(true);
    expect(lows.every(m => m.color === '#2962ff' && m.position === 'belowBar')).toBe(true);
  });
  it('a gap in the prices starts a new run, as every lab formula', () => {
    const G = { ...B, C: B.C.map((v, i) => i === 450 ? NaN : v) } as any;
    const g = F.alpha_price_structure(G, {});
    expect(g.swing_high[450]).toBeNull();
    const tail = F.alpha_price_structure({ O: B.O.slice(451), H: B.H.slice(451), L: B.L.slice(451), C: B.C.slice(451), V: B.V.slice(451), T: B.T.slice(451) }, {});
    expect(g.structure.slice(451)).toEqual(tail.structure);
  });
});
