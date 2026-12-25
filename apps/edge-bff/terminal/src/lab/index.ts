/* 3f (EXEC option A item 4; CONTRACT.md 8 "Lab code"; LIVE_PROMOTION.md section 3): the formulas of the items at the
   lab stage, registered into the shared formula maps before the page starts. Only the lab build reaches this module (the
   alias '@edge-lab'; the public build gets none.ts), and edge-bff serves the lab build only to the admin on the beta, so
   a lab formula is never in a file a visitor downloads (tests: shared/release-filter.mjs's proof builds, the bundle scan
   tests/test_3f_public_bundles.py). The workers, their compute threads and the registry generators register it too
   (apps/backtest-worker/loader/resolve.mjs and register.mjs).

   A lab technical indicator (INDICATOR_BETA_TO_LIVE.md, Part A; the user lifted the lab item guard on 2026-11-23):
   its defaults and its function go here, keyed as its registry entry's `key`, built with the same wrapper as the
   released ones (the first lab indicator exports `def`, `srcOf`, `SRC` and `Seg` from calc/indicators.ts):

     import { DEFAULTS, F, def, SRC, srcOf } from '../calc/indicators';
     DEFAULTS.my_key = { length: 20, source: 'close' };
     F.my_key = def('my_key', ['out'], SRC, (B, p) => ({ out: ... }));

   Its registry entry goes into data/indRegistry.json with the item at stage "lab" in catalog/releases.json; the public
   build leaves the entry out. Releasing it moves both lines into calc/indicators.ts (Part B).

   A lab Flow indicator (INDICATOR_BETA_TO_LIVE.md, "A lab Flow indicator"; built 2026-11-23, step 3 of the user's
   sequence): its registry entry comes from the spreadsheet (scripts/build_flow_registry.py) with the item at stage "lab";
   its formula goes here, registered under its id with the building blocks the released ones use:

     import { flowKit as K, registerFlow } from '../calc/flow';
     registerFlow('<its FL id>', (c, p) => ({ value: K.each(c.rows, K.W(p, 20), (a, t) => ...) }));

   registerFlow refuses an id that already has a formula. Releasing it (or putting it at preview) moves the formula into
   calc/flow.ts FLOW (terminal/tests/calc/public_formulas.test.ts and calc/flow.test.ts "registry" compute every entry
   of the public build). */

/* ==== EXEC-ALPHA-INDICATORS (the user 2026-12-06; INDICATOR_BETA_TO_LIVE.md Part A): lab since 2026-12-06 ==== */
import { DEFAULTS, DRAWINGS, F, SRC, def, ema, pineGe, pineGt, pineLe, pineLt, pineNe, rma, sma, srcOf, stdev, unitOf, type Bars, type Drawing, type Num, type Params, type Seg, type Series } from '../calc/indicators';
import { above, closeBefore, flowKit as K, registerFlow, type FlowContext, type FlowParams } from '../calc/flow';
import { frameIndex, mtfOf } from '../calc/mtf';

/* ---- I61 EDGE Bullish Price Structure: the user's Pine v6 "Nic - HH LL" (EXEC-ALPHA-INDICATORS; the user's "B": the
   port plus the HH/HL/LH/LL class of each confirmed swing and the structure state). As the Pine, bar by bar:
   - SMI = 200 x EMA(EMA(close - (highest(high, K) + lowest(low, K)) / 2, D), E) / EMA(EMA(highest - lowest, D), E)
     (K 14, D 5, E 5; missing where the range average is 0);
   - a swing high is tracked from the bar SMI crosses above +threshold (its high), the highest high while SMI stays above
     it, and confirmed on the bar SMI crosses below +threshold; a swing low mirrors it (-threshold, the lowest low);
   - Break Swing High (Pine breakSwingHigh): close crosses above the last confirmed swing high (ta.crossover: close above
     it on the bar, at or below the previous bar's last swing high on the bar before).
   The user's "B" (2026-12-06): on its confirmation each swing is classed against the swing of its side before it, a
   higher price HH (HL), any other LH (LL) (an equal price is not higher); the structure is Bullish when the last swing
   high is HH and the last swing low HL, Bearish when LH and LL, Mixed otherwise.
   Causal outputs (the Screener and the Backtest; dated on the confirmation, the one causal date): break_high (1 on the
   bar, else 0; missing before SMI exists), swing_high and swing_low (the last confirmed level), high_class (0 LH, 1 HH)
   and low_class (0 LL, 1 HL) of the last confirmed swing (missing until a side has two swings), structure (0 Bearish,
   1 Mixed, 2 Bullish), confirmed_high and confirmed_low (1 on the bar a swing high / low is confirmed, else 0; missing
   before SMI exists; EXEC-TERMINAL-ALERTS A2, "1A"). The Terminal's drawing (DRAWINGS, never an output) places the Pine's "Swing High" and "Swing Low"
   labels on the swing candles, with the class beside the word. */
DEFAULTS.alpha_price_structure = { smi_k_length: 14, smi_d_length: 5, smi_ema_length: 5, smi_threshold: 40 };
const PS_OUTS = ['break_high', 'swing_high', 'swing_low', 'high_class', 'low_class', 'structure', 'confirmed_high', 'confirmed_low'];
interface SwingEvent { bar: number; price: number; cls: number | null }
function structureRun(B: { H: ArrayLike<number>; L: ArrayLike<number>; C: ArrayLike<number> }, n: number, p: Params) {
  const K = p.smi_k_length, D = p.smi_d_length, E = p.smi_ema_length, th = Number(p.smi_threshold);
  const ext = (x: ArrayLike<number>, i: number, hi: boolean): Num => {
    if (i < K - 1) return null;
    let m = x[i]; for (let j = i - K + 1; j <= i; j++) m = hi ? Math.max(m, x[j]) : Math.min(m, x[j]);
    return m;
  };
  const hh = Array.from({ length: n }, (_, i) => ext(B.H, i, true)), ll = Array.from({ length: n }, (_, i) => ext(B.L, i, false));
  const rel = hh.map((h, i) => h === null || ll[i] === null ? null : B.C[i] - (h + (ll[i] as number)) / 2);
  const rng = hh.map((h, i) => h === null || ll[i] === null ? null : h - (ll[i] as number));
  const a = ema(ema(rel, D), E), b = ema(ema(rng, D), E);
  const smi: Series = a.map((v, i) => v === null || b[i] === null || b[i] === 0 ? null : 200 * (v / (b[i] as number)));
  const out: Record<string, Series> = Object.fromEntries(PS_OUTS.map(k => [k, new Array<Num>(n).fill(null)]));
  const ev = { highs: [] as SwingEvent[], lows: [] as SwingEvent[] };
  let trackH = false, tH = NaN, tHB = -1, trackL = false, tL = NaN, tLB = -1;
  let lastSH: Num = null, lastSL: Num = null, prevSH: Num = null, hc: Num = null, lc: Num = null;
  for (let t = 0; t < n; t++) {
    const s = smi[t], s1 = t > 0 ? smi[t - 1] : null, both = s !== null && s1 !== null;
    const upHi = both && s! > th && s1! <= th, dnHi = both && s! < th && s1! >= th;
    const dnLo = both && s! < -th && s1! >= -th, upLo = both && s! > -th && s1! <= -th;
    let cH = 0, cL = 0;
    if (upHi) { trackH = true; tH = B.H[t]; tHB = t }
    if (trackH && s !== null && s > th && B.H[t] > tH) { tH = B.H[t]; tHB = t }
    if (trackH && dnHi) {
      cH = 1;
      hc = lastSH === null ? hc : tH > lastSH ? 1 : 0;
      ev.highs.push({ bar: tHB, price: tH, cls: lastSH === null ? null : hc });
      lastSH = tH; trackH = false;
    }
    if (dnLo) { trackL = true; tL = B.L[t]; tLB = t }
    if (trackL && s !== null && s < -th && B.L[t] < tL) { tL = B.L[t]; tLB = t }
    if (trackL && upLo) {
      cL = 1;
      lc = lastSL === null ? lc : tL > lastSL ? 1 : 0;
      ev.lows.push({ bar: tLB, price: tL, cls: lastSL === null ? null : lc });
      lastSL = tL; trackL = false;
    }
    const brk = lastSH !== null && prevSH !== null && t > 0 && B.C[t] > lastSH && B.C[t - 1] <= prevSH ? 1 : 0;
    out.break_high[t] = s === null && !brk ? null : brk;
    out.swing_high[t] = lastSH; out.swing_low[t] = lastSL;
    out.high_class[t] = hc; out.low_class[t] = lc;
    out.structure[t] = hc === null || lc === null ? null : hc === 1 && lc === 1 ? 2 : hc === 0 && lc === 0 ? 0 : 1;
    // EXEC-TERMINAL-ALERTS A2 (the user 2026-12-17, "1A"): 1 on the bar a swing is confirmed (as I64's), so an alert
    // sounds at every new swing, also when its class does not change; missing before SMI exists, as break_high
    out.confirmed_high[t] = s === null && !cH ? null : cH;
    out.confirmed_low[t] = s === null && !cL ? null : cL;
    prevSH = lastSH;
  }
  return { out, ev };
}
F.alpha_price_structure = def('alpha_price_structure', PS_OUTS, () => 'HLC', (B: Seg, p) => structureRun(B, B.N, p).out);
/* the Terminal's drawing: the Pine's labels (label.style_label_down color.red / style_label_up color.blue, white text,
   size.small) on the swing candles, the class beside the word */
const HIGH_WORD = ['LH', 'HH'], LOW_WORD = ['LL', 'HL'];
DRAWINGS.alpha_price_structure = (B: Bars, p0: Params) => {
  const p = { ...DEFAULTS.alpha_price_structure, ...p0 }, n = B.C.length, ok = (i: number) => [B.H, B.L, B.C].every(x => Number.isFinite(x[i] as number));
  for (const k of ['smi_k_length', 'smi_d_length', 'smi_ema_length']) p[k] = Math.floor(Number(p[k]));
  const d: Drawing = { marks: [], segments: [], shades: [] };
  if (!['smi_k_length', 'smi_d_length', 'smi_ema_length'].every(k => p[k] >= 1) || !Number.isFinite(Number(p.smi_threshold))) return d;
  // on each stretch of bars with prices, as F does (def's segments)
  for (let s = 0; s < n;) {
    while (s < n && !ok(s)) s++;
    let e = s; while (e < n && ok(e)) e++;
    if (e > s) {
      const cut = (x: ArrayLike<number | null | undefined>) => Array.from({ length: e - s }, (_, i) => x[s + i] as number);
      const { ev } = structureRun({ H: cut(B.H), L: cut(B.L), C: cut(B.C) }, e - s, p);
      const label = (x: SwingEvent, high: boolean) => d.marks!.push({ i: s + x.bar, layer: 'swings', position: high ? 'aboveBar' : 'belowBar',
        shape: high ? 'arrowDown' : 'arrowUp', color: high ? '#f23645' : '#2962ff', textColor: '#ffffff', style: 'label', price: x.price, size: 'small',
        text: (high ? 'Swing High' : 'Swing Low') + (x.cls === null ? '' : ' · ' + (high ? HIGH_WORD : LOW_WORD)[x.cls]) });
      ev.highs.forEach(x => label(x, true));
      ev.lows.forEach(x => label(x, false));
    }
    s = e;
  }
  return d;
};

/* ---- I62 EDGE Block Money Anomaly: the user's Pine v6 "Nic - AHP Frequency Analyzer V2", ported as it is (the user's
   "A", 2026-12-06: the price source as the frequency proxy, the three spike methods, Volume Z-Score by default):
   - FA = volume / (source / divisor)^3 x the display multiplier (close, 1, 10^8), missing where the proxy is 0 or less;
   - FA average = SMA(FA, 55); FA / average where the average is above 0;
   - FA spike: FA above the average x 3 (missing while the average is);
   - volume z-score = (volume - SMA(volume, 60)) / the population standard deviation of the same 60 (Pine ta.stdev);
     missing while the window fills, and where the deviation is 0 no z-score and no spike (the Pine's false);
   - Z spike: z-score above 2; the spike of the method chosen (FA Multiplier, Volume Z-Score, Combined (AND): both) is the
     orange bar (`spike`, the Screener's and the Backtest's "block money within N sessions"). */
DEFAULTS.alpha_block_money = { freq_source: 'close', freq_divisor: 1, display_multiplier: 100000000, average_length: 55,
  accumulation_multiplier: 3, z_length: 60, z_threshold: 2, spike_method: 'Volume Z-Score' };
const BM_OUTS = ['fa', 'fa_average', 'spike', 'fa_spike', 'z_spike', 'vol_z', 'fa_ratio'];
/** the Pine's spike rule on FA and its average, the volume and its z-score inputs (shared with the Flow version, FL54) */
export function blockSpikes(fa: Series, vol: Series, p: Params) {
  const avg = sma(fa, p.average_length), mult = Number(p.accumulation_multiplier), zl = p.z_length, zt = Number(p.z_threshold);
  const vm = sma(vol, zl), vs = stdev(vol, zl);
  const ratio = fa.map((v, i) => v !== null && avg[i] !== null && (avg[i] as number) > 0 ? v / (avg[i] as number) : null);
  const faSpike: Series = avg.map((m, i) => m === null ? null : fa[i] !== null && (fa[i] as number) > m * mult ? 1 : 0);
  const volZ: Series = vol.map((v, i) => v === null || vm[i] === null || vs[i] === null || !((vs[i] as number) > 0) ? null : (v - (vm[i] as number)) / (vs[i] as number));
  const zSpike: Series = vm.map((m, i) => m === null || vs[i] === null ? null : volZ[i] !== null && (volZ[i] as number) > zt ? 1 : 0);
  const method = String(p.spike_method);
  const spike: Series = fa.map((_, i) => method === 'FA Multiplier' ? faSpike[i] : method === 'Combined (AND)'
    ? (faSpike[i] === null || zSpike[i] === null ? null : faSpike[i] && zSpike[i] ? 1 : 0) : zSpike[i]);
  return { fa_average: avg, spike, fa_spike: faSpike, z_spike: zSpike, vol_z: volZ, fa_ratio: ratio };
}
F.alpha_block_money = def('alpha_block_money', BM_OUTS, p => 'V' + SRC({ source: p.freq_source }), (B: Seg, p) => {
  const src = srcOf(B, p.freq_source), dv = Number(p.freq_divisor), k = Number(p.display_multiplier);
  const fa: Series = src.map((x, i) => { const proxy = x / dv; return proxy > 0 ? B.V[i] / Math.pow(proxy, 3) * k : null });
  return { fa, ...blockSpikes(fa, B.V, p) };
});

/* ==== EXEC-ALPHA-INDICATORS: the Flow indicators FL53-FL56 (lab since 2026-12-06), from the broker rows ==== */

/** FA of each candle from p's boards (every broker, both investor types; each trade counted once, on its buy side): the
    lots bought x 100 shares / the buy transactions^3 x the display multiplier, summed over the candle first (the
    specification's rule 4: never an average of smaller FAs). Missing where the candle has no broker row, a row without
    its transaction count, or no transaction. `vol` is the same shares, for FL54's z-score. */
export function faOf(c: FlowContext, p: FlowParams): { fa: Series; vol: Series } {
  const R = c.rows, g = K.grid0({ ...p, investors: null }), k = Number(p.multiplier), fa = K.series(R.N), vol = K.series(R.N);
  if (!(Number.isFinite(k) && k > 0)) return { fa, vol };
  for (let t = 0; t < R.N; t++) {
    if (!R.has[t]) continue;
    vol[t] = K.aw(g, 'bl', t, t) * 100;
    if (K.cmiss(g, null, t, t)) continue;
    const f = K.aw(g, 'bf', t, t);
    if (f > 0) fa[t] = (vol[t] as number) / f ** 3 * k;
  }
  return { fa, vol };
}
/** The q-th percentile (0-100, linear interpolation between the closest ranks: Excel PERCENTILE.INC, Pine
    ta.percentile_linear_interpolation) of the last n values up to t, t included; missing unless all n are present. */
export function percentileLine(x: Series, n: number, q: number): Series {
  const out: Series = new Array(x.length).fill(null);
  if (!(q >= 0 && q <= 100)) return out;
  let run = 0;
  for (let t = 0; t < x.length; t++) {
    run = x[t] === null ? 0 : run + 1;
    if (run < n) continue;
    const w = (x.slice(t - n + 1, t + 1) as number[]).sort((a, b) => a - b), h = (n - 1) * q / 100, lo = Math.floor(h);
    out[t] = lo + 1 < n ? w[lo] + (h - lo) * (w[lo + 1] - w[lo]) : w[lo];
  }
  return out;
}
const flag = (x: Series, line: Series): Series => x.map((v, i) => v === null || line[i] === null ? null : above(v, line[i] as number) ? 1 : 0);

/* FL53 EDGE Frequency Analyzer (the user: "bisa dikalkulate dulu baru nanti di indikator tersebut kita bisa tambahkan
   average line, rolling percentile"): FA, its average (SMA) and its rolling percentile line, each adjustable, and
   whether FA is above each line */
registerFlow('FL53', (c, p) => {
  const { fa } = faOf(c, p), average = sma(fa, K.int(p.avg, 20)), pctl = percentileLine(fa, Math.max(2, K.int(p.pct_window, 40)), Number(p.pct));
  return { fa, average, pctl, above_avg: flag(fa, average), above_pctl: flag(fa, pctl) };
});
/* FL54 EDGE Block Frequency Anomaly (the user's "B ... jadi saya bisa contrast"): I62's rules on FL53's FA and the same
   broker volume, so the orange bar of the two can be compared */
registerFlow('FL54', (c, p) => {
  const { fa, vol } = faOf(c, p);
  const { fa_average, ...rest } = blockSpikes(fa, vol, { ...p, average_length: K.int(p.average_length, 55), z_length: K.int(p.z_length, 60) });
  return { fa, average: fa_average, ...rest };
});
/** The Rupiah net buy (buy value - sell value) of the brokers C (null: every broker) on grid g over the last W candles */
const netOver = (c: FlowContext, p: FlowParams, g: ReturnType<typeof K.grid0>, C: number[] | null) => {
  const value = K.each(c.rows, K.W(p, 50), (a, t) => K.cw(g, C, 'bv', a, t) - K.cw(g, C, 'sv', a, t));
  return { value, zero: value.map(v => v === null ? null : 0) };
};
/* FL55 Foreign Strength (the user's answer "Total rupiah net buy"): the foreign investors' net buy in Rupiah, every
   broker, over the rolling period; its zero line carries the zones (green above, red below) */
registerFlow('FL55', (c, p) => netOver(c, p, K.grid0({ ...p, investors: ['Foreign'] }), null));
/* FL56 Broker Strength (the user's answer "Satu kelompok"): the same for one broker group, the institutional-heavy (the
   default) or the retail-heavy list, each list editable and reset to today's classification as FL34's; an empty list
   draws nothing, never a 0 */
registerFlow('FL56', (c, p) => {
  const R = c.rows, retail = p.group === 'retail';
  const want = new Set(K.resolveBrokers(c, retail ? p.retail : p.inst, () => K.classBrokers(c, retail ? 'Retail-heavy' : 'Institutional-heavy')));
  if (!want.size) return { value: K.series(R.N), zero: K.series(R.N) };
  return netOver(c, p, K.grid0(p), R.brokers.map((b, k) => want.has(b) ? k : -1).filter(k => k >= 0));
});

/* ==== UD185: FL57 Group Activity Bubbles (lab since 2026-12-10) ====
   The user 2026-12-09/10: "ketika ada satu investor group atau broker atau the broker group, membeli atau menjual, maka ada
   bubble di candle"; "seberapa besar mereka net buy dan net sell in LOT. Kalau besar maka makin besar"; "ambang relatif bisa
   di adjust top X % dan X prev sessions ... Minimal lot. Tanpa ambang." `net`: the group's net lots of the candle (bought
   minus sold, the chosen boards and investor types); `shown`: 1 when the candle passes the rule, 0 when it does not (null
   while it cannot be told). Relative reads only the N earlier candles that have a value, never t's later ones. */
export function bubbleShown(net: Series, rule: string, topPct: number, n: number, minLots: number): Series {
  const out: Series = new Array(net.length).fill(null);
  /* CHK1210-A3-7: the N earlier candles WITH a value (a candle without broker rows is skipped, it does not start the count
     again); CHK1210-A3-3: the rank in whole numbers ((100 - X) x N / 100), a float product fell one rank short */
  const past: number[] = [];
  for (let t = 0; t < net.length; t++) {
    const v = net[t];
    if (v === null) continue;
    if (rule === 'none') out[t] = v !== 0 ? 1 : 0;
    else if (rule === 'min') out[t] = v !== 0 && Math.abs(v) >= minLots ? 1 : 0;
    else if (past.length >= n) {
      const h = past.slice(past.length - n).sort((a, b) => a - b), q = Math.min(n - 1, Math.floor((100 - topPct) * n / 100 + 1e-9));
      out[t] = v !== 0 && Math.abs(v) >= h[q] ? 1 : 0;
    }
    past.push(Math.abs(v));
  }
  return out;
}
registerFlow('FL57', (c, p) => {
  const R = c.rows, g = K.grid0(p), net = K.series(R.N), group = String(p.group ?? 'investor');
  const list = group === 'inst' ? K.resolveBrokers(c, p.inst, () => K.classBrokers(c, 'Institutional-heavy'))
    : group === 'retail' ? K.resolveBrokers(c, p.retail, () => K.classBrokers(c, 'Retail-heavy'))
    : group === 'list' ? K.resolveBrokers(c, p.list, () => []) : null;
  /* EXEC-FL-UPDATE (UD270): the chosen list may name each broker's investor type, or a group (shared/broker-entries.ts) */
  const C = group === 'list' ? K.selected(g, R, list) : list ? R.brokers.map((b, k) => list.includes(b) ? k : -1).filter(k => k >= 0) : null;
  if (!C || C.length) for (let t = 0; t < R.N; t++) if (R.has[t]) net[t] = K.cw(g, C, 'bl', t, t) - K.cw(g, C, 'sl', t, t);
  const pct = Number(p.top_pct), minLots = Number(p.min_lots);
  return { net, shown: bubbleShown(net, String(p.rule ?? 'relative'), pct >= 1 && pct <= 100 ? pct : 20, Math.max(2, K.int(p.lookback, 120)), Number.isFinite(minLots) && minLots >= 0 ? minLots : 100000) };
});

/* ==== EXEC-ALPHA-STOCHASTIC (the user 2026-12-14; INDICATOR_BETA_TO_LIVE.md Part A): I63-I66, lab ====
   Four ports of the user's Pine v6 scripts, bar by bar. Pine's ta.ema / ta.rma are this module's ema / rma (seeded with
   the SMA of the first `length` values, as I61); a Pine crossing is "above (below) on the bar, at or below (at or above)
   on the bar before", false where either bar has no value. Every 0/1 output is missing where its line is. */

/** crossover / crossunder of a and b at t (Pine ta.crossover / ta.crossunder; b may be a level) */
const xUp = (a: Series, b: Series | number, t: number) => {
  const b0 = typeof b === 'number' ? b : b[t], b1 = typeof b === 'number' ? b : b[t - 1], a0 = a[t], a1 = a[t - 1];
  return t > 0 && a0 !== null && a1 !== null && b0 !== null && b1 !== null && a0 > b0 && a1 <= b1;
};
const xDn = (a: Series, b: Series | number, t: number) => {
  const b0 = typeof b === 'number' ? b : b[t], b1 = typeof b === 'number' ? b : b[t - 1], a0 = a[t], a1 = a[t - 1];
  return t > 0 && a0 !== null && a1 !== null && b0 !== null && b1 !== null && a0 < b0 && a1 >= b1;
};
const bit = (on: boolean) => on ? 1 : 0;
/* TradingView compares two floats as equal when they differ by less than about 1e-10 (calc/indicators.ts PINE_EPS; probed
   on IDX:BBCA, 2026-12-15). A port compares as the Pine does where a compared value decays toward 0: a range or an ATR
   on a flat or suspended stock (ERRORS M734, check round rc1215 A2-01, A2-02: with exact comparisons SMI read about -99
   and the ATR Score 99 for years where the Pine reads 0). The helpers live in calc (UD261: the released ports use them). */
export { PINE_EPS, pineNe, pineLt } from '../calc/indicators';
/** a whole-number parameter that def does not floor (its key is no length key): floored, or null below `min` */
const whole = (v: unknown, min: number): number | null => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= min ? n : null };

/* ---- I63 EDGE Stochastic: the user's Pine "Nic- Oscilator WT1 V5" (a WaveTrend), as it is:
   esa = EMA(close, 5 x tuner); d = EMA(|close - esa|, 5 x tuner); ci = (close - esa) / (0.015 x d) (missing where d is 0,
   the user's accepted assumption); WT1 = EMA(ci, 10 x tuner); WT2 = SMA(WT1, 3); middle = (OB + OS) / 2.
   The WT1 colour as the Pine's priority (wt1_color: 0 aqua, 1 purple on a WT1/WT2 cross between OS and OB, 2 yellow,
   3 blue, 4 red; in the OB zone falling and more than 5 % of |OB| away is yellow, falling blue, else red; the OS zone
   mirrors it); WT2 red at or beyond OB / OS, else yellow (wt2_color 1 / 0). The eleven Pine alerts are outputs, each
   with its own direction where the user's "3 B" asked for it (2026-12-14): Pine's ta.cross is either direction.
   show_pullback is read and changes nothing, as in the Pine (no code of the script uses it; the user kept it, "1.
   abaikan, leave as is"). */
DEFAULTS.alpha_stochastic = { show_pullback: true, pullback_tuner: 5, ob_level: 60, os_level: -60 };
const WT_OUTS = ['wt1', 'wt2', 'ob', 'os', 'middle', 'wt1_color', 'wt2_color',
  'cross_ob', 'cross_ob_up', 'cross_ob_down', 'cross_os', 'cross_os_up', 'cross_os_down',
  'x_above_ob', 'x_above_ob_up', 'x_above_ob_down', 'x_below_os', 'x_below_os_up', 'x_below_os_down',
  'cross_ob_or_os', 'x_ob_or_os', 'in_ob', 'in_os', 'in_ob_or_os', 'mid_up', 'mid_down'];
const WEAK_PCT = 0.05;
/** ta.ema's value (seeded with the SMA of the first n valid values; a missing value before the seed restarts it, later
    ones are skipped), updated as prev + a x (x - prev): the same number up to rounding, and exact on a flat series. In the
    form a x x + (1 - a) x prev an EMA of a constant 1500 drifts off 1500 by rounding (2e-13), so close - EMA and the
    EMA of its size are both rounding noise and WT1 = their ratio reads about -68 on a stock that does not trade (found by
    the flat-price test, 2026-12-14). Exact, the flat series gives d = 0 and no value: the user's accepted assumption. */
function emaExact(x: ArrayLike<number | null>, n: number): Series {
  const o: Series = new Array<Num>(x.length).fill(null), a = 2 / (n + 1);
  // the seed is the mean of the first n values taken from the first one (first + mean of the differences): the same
  // number up to rounding, and exactly the constant on a flat start at any price (1000.47 x 25 / 25 is not 1000.47:
  // WT1 read -66.67 on a flat fractional price; TradingView's EMA of a constant is exact; ERRORS M733, rc1215 A4-02, A2-04)
  let prev: number | null = null, s = 0, c = 0, first = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    if (v === null || !Number.isFinite(v)) { if (prev === null) { s = 0; c = 0 } continue }
    if (prev === null) { if (c === 0) first = v; s += v - first; c++; if (c === n) { prev = first + s / n; o[i] = prev } }
    else { prev = prev + a * (v - prev); o[i] = prev }
  }
  return o;
}
F.alpha_stochastic = def('alpha_stochastic', WT_OUTS, () => 'C', (B: Seg, p) => {
  const n = B.N, tuner = whole(p.pullback_tuner, 1), OB = Number(p.ob_level), OS = Number(p.os_level);
  const out: Record<string, Series> = Object.fromEntries(WT_OUTS.map(k => [k, new Array<Num>(n).fill(null)]));
  if (tuner === null) return out;
  void p.show_pullback;
  const esa = emaExact(B.C, 5 * tuner), d = emaExact(B.C.map((c, i) => esa[i] === null ? null : Math.abs(c - (esa[i] as number))), 5 * tuner);
  const ci: Series = B.C.map((c, i) => esa[i] === null || d[i] === null || d[i] === 0 ? null : (c - (esa[i] as number)) / (0.015 * (d[i] as number)));
  const wt1 = emaExact(ci, 10 * tuner), wt2 = sma(wt1, 3), mid = (OB + OS) / 2;
  out.wt1 = wt1; out.wt2 = wt2;
  for (let t = 0; t < n; t++) {
    const w = wt1[t];
    if (w === null) continue;
    out.ob[t] = OB; out.os[t] = OS; out.middle[t] = mid;
    const w1 = t > 0 ? wt1[t - 1] : null, up = w1 !== null && w > w1, down = w1 !== null && w < w1;
    const weakOB = Math.abs(w - OB) > WEAK_PCT * Math.abs(OB), weakOS = Math.abs(w - OS) > WEAK_PCT * Math.abs(OS);
    const crossWW = xUp(wt1, wt2, t) || xDn(wt1, wt2, t), midCross = crossWW && w <= OB && w >= OS;
    out.wt1_color[t] = midCross ? 1 : w < OS ? (up && weakOS ? 2 : up ? 3 : 4) : w > OB ? (down && weakOB ? 2 : down ? 3 : 4) : 0;
    const obU = xUp(wt1, OB, t), obD = xDn(wt1, OB, t), osU = xUp(wt1, OS, t), osD = xDn(wt1, OS, t);
    out.cross_ob[t] = bit(obU || obD); out.cross_ob_up[t] = bit(obU); out.cross_ob_down[t] = bit(obD);
    out.cross_os[t] = bit(osU || osD); out.cross_os_up[t] = bit(osU); out.cross_os_down[t] = bit(osD);
    out.cross_ob_or_os[t] = bit(obU || obD || osU || osD);
    out.in_ob[t] = bit(w > OB); out.in_os[t] = bit(w < OS); out.in_ob_or_os[t] = bit(w > OB || w < OS);
    out.mid_up[t] = bit(xUp(wt1, mid, t)); out.mid_down[t] = bit(xDn(wt1, mid, t));
    const v2 = wt2[t];
    if (v2 === null) continue;
    out.wt2_color[t] = v2 >= OB || v2 <= OS ? 1 : 0;
    const xu = xUp(wt1, wt2, t), xd = xDn(wt1, wt2, t), aboveOB = w > OB && v2 > OB, belowOS = w < OS && v2 < OS;
    out.x_above_ob[t] = bit((xu || xd) && aboveOB); out.x_above_ob_up[t] = bit(xu && aboveOB); out.x_above_ob_down[t] = bit(xd && aboveOB);
    out.x_below_os[t] = bit((xu || xd) && belowOS); out.x_below_os_up[t] = bit(xu && belowOS); out.x_below_os_down[t] = bit(xd && belowOS);
    out.x_ob_or_os[t] = bit((xu || xd) && (aboveOB || belowOS));
  }
  return out;
});

/* ---- I64 EDGE Price Structure V2: the user's Pine "Nic - HH LL V4", as it is (not I61's rules):
   - SMI = 200 x EMA(EMA(close - (highest(high, K) + lowest(low, K)) / 2, D), D) / EMA(EMA(highest - lowest, D), D),
     0 where that denominator is 0 or has no value yet (Pine: `denominator != 0 ? ... : 0.0`, a comparison with na is
     false); signal = EMA(SMI, E); crossDown / crossUp: SMI crosses its signal;
   - the SMI excursion since the last crossing (that bar included, then reset to SMI on a crossing): a raw swing high is
     a crossDown whose peak reached +threshold, a raw swing low a crossUp whose trough reached -threshold;
   - the state machine of the Pine's section 7: the first raw swing starts a developing swing (its high or low); a
     developing high follows each higher high and tracks the lowest low after it; a raw swing low confirms it (the last
     swing high) and starts a developing low at that lowest low, then the highest high after that low is found by
     looking back over the bars already seen (at most 5000); the low side mirrors it;
   - breakouts are judged before the bar updates the structure, against the level then known (Pine section 6:
     close above it, the bar before at or below it), once per level with One Signal per Swing Level (a newly confirmed
     level is armed again).
   Causal outputs (each known on its bar): break_high, break_low, break_any, confirmed_high, confirmed_low (1 on the bar,
   else 0); swing_high, swing_low (the last confirmed levels); developing_price; swing_state (-1 developing swing low,
   0 not started, 1 developing swing high); high_unbroken (1 while the last swing high has not been broken). The
   Terminal's drawing (DRAWINGS) places the Pine's labels on the swing candles (known on confirmation) and the
   developing label "Swing High*" / "Swing Low*". */
DEFAULTS.alpha_price_structure_v2 = { smi_k_length: 14, smi_d_length: 5, smi_ema_length: 5, smi_threshold: 20, one_signal_per_level: true };
const PS2_OUTS = ['break_high', 'break_low', 'break_any', 'confirmed_high', 'confirmed_low', 'swing_high', 'swing_low',
  'developing_price', 'swing_state', 'high_unbroken'];
const ANCHOR_MAX = 5000;
/** The Pine's SMI and signal. `smi = denominator != 0 ? 200 * doubleEMA(relativeRange, D) / denominator : 0.0` calls the
    numerator's EMAs only on the bars where the denominator has a value other than 0 (TradingView warns that the call is
    conditional): a Pine EMA moves and seeds on the bars it is called on, so the numerator is the double EMA of the
    relative range over those bars alone (a flat stretch, a range of 0 for K sessions, freezes it), and SMI is 0 on the
    other bars. */
export function smiV2(rel: Series, rng: Series, D: number, E: number, close?: ArrayLike<number>): { smi: Series; sig: Series } {
  // Pine's != (PINE_EPS), the denominator being a price range: in the bar's price unit (unitOf; `close` left out: 1)
  const den = ema(ema(rng, D), D), called = den.map((v, i) => v !== null && pineNe(v, 0, close ? unitOf(close[i]) : 1) ? i : -1).filter(i => i >= 0);
  const num = ema(ema(called.map(i => rel[i]), D), D), smi: Series = new Array<Num>(rel.length).fill(0);
  called.forEach((i, j) => { const v = num[j]; smi[i] = v === null ? null : 200 * v / (den[i] as number) });
  // a called bar before the numerator has seeded: Pine's na; the ternary's value is then na, and ta.ema skips it
  return { smi, sig: ema(smi, E) };
}
function structureV2(B: { H: ArrayLike<number>; L: ArrayLike<number>; C: ArrayLike<number> }, n: number, p: Params) {
  const K = p.smi_k_length, D = p.smi_d_length, E = p.smi_ema_length, th = Number(p.smi_threshold), once = p.one_signal_per_level !== false && p.one_signal_per_level !== 'false';
  const ext = (x: ArrayLike<number>, i: number, hi: boolean): Num => {
    if (i < K - 1) return null;
    let m = x[i]; for (let j = i - K + 1; j <= i; j++) m = hi ? Math.max(m, x[j]) : Math.min(m, x[j]);
    return m;
  };
  const hh = Array.from({ length: n }, (_, i) => ext(B.H, i, true)), ll = Array.from({ length: n }, (_, i) => ext(B.L, i, false));
  const rel = hh.map((h, i) => h === null || ll[i] === null ? null : B.C[i] - (h + (ll[i] as number)) / 2);
  const rng = hh.map((h, i) => h === null || ll[i] === null ? null : h - (ll[i] as number));
  const { smi, sig } = smiV2(rel, rng, D, E, B.C);
  const out: Record<string, Series> = Object.fromEntries(PS2_OUTS.map(k => [k, new Array<Num>(n).fill(null)]));
  const highs: SwingEvent[] = [], lows: SwingEvent[] = [];
  let peak: Num = null, trough: Num = null;
  let state = 0, swingPrice: Num = null, swingBar = -1, opp: Num = null, oppBar = -1;
  let lastSH: Num = null, lastSL: Num = null, highBroken = false, lowBroken = false;
  for (let t = 0; t < n; t++) {
    const s = smi[t], crossDown = xDn(smi, sig, t), crossUp = xUp(smi, sig, t);
    // Pine: math.max / math.min with na give na, and na(smiPeak) starts it again from SMI
    if (s === null) { peak = null; trough = null }
    else { peak = peak === null ? s : Math.max(peak, s); trough = trough === null ? s : Math.min(trough, s) }
    const rawHigh = crossDown && peak !== null && peak >= th, rawLow = crossUp && trough !== null && trough <= -th;
    if (crossUp || crossDown) { peak = s; trough = s }
    // section 6: breakouts against the levels known before this bar updates the structure
    let bH = false, bL = false;
    if (lastSH !== null && t > 0 && B.C[t] > lastSH && B.C[t - 1] <= lastSH && (!once || !highBroken)) { bH = true; highBroken = true }
    if (lastSL !== null && t > 0 && B.C[t] < lastSL && B.C[t - 1] >= lastSL && (!once || !lowBroken)) { bL = true; lowBroken = true }
    // section 7: the state machine
    let cH = false, cL = false;
    if (state === 0) {
      if (rawHigh) { state = 1; swingPrice = B.H[t]; swingBar = t; opp = null; oppBar = -1 }
      else if (rawLow) { state = -1; swingPrice = B.L[t]; swingBar = t; opp = null; oppBar = -1 }
    } else if (state === 1) {
      if (t > swingBar && (opp === null || B.L[t] < opp)) { opp = B.L[t]; oppBar = t }
      if (rawLow) {
        lastSH = swingPrice; cH = true; highBroken = false;
        highs.push({ bar: swingBar, price: swingPrice as number, cls: null });
        state = -1; swingPrice = opp === null ? B.L[t] : opp; swingBar = oppBar < 0 ? t : oppBar; opp = null; oppBar = -1;
        const back = Math.min(t - swingBar, ANCHOR_MAX);
        for (let i = 0; i < back; i++) if (opp === null || B.H[t - i] > opp) { opp = B.H[t - i]; oppBar = t - i }
      } else if (B.H[t] > (swingPrice as number)) { swingPrice = B.H[t]; swingBar = t; opp = null; oppBar = -1 }
    } else {
      if (t > swingBar && (opp === null || B.H[t] > opp)) { opp = B.H[t]; oppBar = t }
      if (rawHigh) {
        lastSL = swingPrice; cL = true; lowBroken = false;
        lows.push({ bar: swingBar, price: swingPrice as number, cls: null });
        state = 1; swingPrice = opp === null ? B.H[t] : opp; swingBar = oppBar < 0 ? t : oppBar; opp = null; oppBar = -1;
        const back = Math.min(t - swingBar, ANCHOR_MAX);
        for (let i = 0; i < back; i++) if (opp === null || B.L[t - i] < opp) { opp = B.L[t - i]; oppBar = t - i }
      } else if (B.L[t] < (swingPrice as number)) { swingPrice = B.L[t]; swingBar = t; opp = null; oppBar = -1 }
    }
    out.break_high[t] = bit(bH); out.break_low[t] = bit(bL); out.break_any[t] = bit(bH || bL);
    out.confirmed_high[t] = bit(cH); out.confirmed_low[t] = bit(cL);
    out.swing_high[t] = lastSH; out.swing_low[t] = lastSL;
    out.developing_price[t] = state === 0 ? null : swingPrice;
    out.swing_state[t] = state;
    out.high_unbroken[t] = lastSH === null ? null : bit(!highBroken);
  }
  return { out, highs, lows, last: state === 0 ? null : { bar: swingBar, price: swingPrice as number, high: state === 1 } };
}
F.alpha_price_structure_v2 = def('alpha_price_structure_v2', PS2_OUTS, () => 'HLC', (B: Seg, p) => structureV2(B, B.N, p).out);
/* the Terminal's drawing: the Pine's labels (style_label_down red / style_label_up blue, white text, size.small) on the
   swing candles (layer "swings", Show Confirmed Swing), and the developing swing's label at 50 % (layer "developing",
   Show Developing Swing): one, where the data ends, as the Pine keeps a single label */
const V2_HIGH = '#f23645', V2_LOW = '#2962ff', V2_HIGH_DEV = 'rgba(242, 54, 69, 0.5)', V2_LOW_DEV = 'rgba(41, 98, 255, 0.5)';
DRAWINGS.alpha_price_structure_v2 = (B: Bars, p0: Params) => {
  const p = { ...DEFAULTS.alpha_price_structure_v2, ...p0 }, n = B.C.length, ok = (i: number) => [B.H, B.L, B.C].every(x => Number.isFinite(x[i] as number));
  for (const k of ['smi_k_length', 'smi_d_length', 'smi_ema_length']) p[k] = Math.floor(Number(p[k]));
  const d: Drawing = { marks: [], segments: [], shades: [] };
  if (!['smi_k_length', 'smi_d_length', 'smi_ema_length'].every(k => p[k] >= 1) || !Number.isFinite(Number(p.smi_threshold))) return d;
  let last: { i: number; price: number; high: boolean } | null = null;
  for (let s = 0; s < n;) {
    while (s < n && !ok(s)) s++;
    let e = s; while (e < n && ok(e)) e++;
    if (e > s) {
      const cut = (x: ArrayLike<number | null | undefined>) => Array.from({ length: e - s }, (_, i) => x[s + i] as number);
      const r = structureV2({ H: cut(B.H), L: cut(B.L), C: cut(B.C) }, e - s, p);
      const label = (x: SwingEvent, high: boolean) => d.marks!.push({ i: s + x.bar, layer: 'swings', position: high ? 'aboveBar' : 'belowBar',
        shape: high ? 'arrowDown' : 'arrowUp', color: high ? V2_HIGH : V2_LOW, textColor: '#ffffff', style: 'label', price: x.price, size: 'small',
        text: high ? 'Swing High' : 'Swing Low' });
      r.highs.forEach(x => label(x, true));
      r.lows.forEach(x => label(x, false));
      last = r.last === null ? null : { i: s + r.last.bar, price: r.last.price, high: r.last.high };
    }
    s = e;
  }
  if (last) d.marks!.push({ i: last.i, layer: 'developing', position: last.high ? 'aboveBar' : 'belowBar', shape: last.high ? 'arrowDown' : 'arrowUp',
    color: last.high ? V2_HIGH_DEV : V2_LOW_DEV, textColor: '#ffffff', style: 'label', price: last.price, size: 'small', text: last.high ? 'Swing High*' : 'Swing Low*' });
  d.marks!.sort((a, b) => a.i - b.i);
  return d;
};

/* ---- I65 EDGE SMA Band: the user's Pine "Nic - SMA Percent Band (Adjustable)": SMA(close, length), the bands
   SMA x (1 +- width / 100). The Pine's alerts: close above the upper band, below the lower band, outside the band (0/1
   outputs: a percent band moves by (1 +- width) x a shift of the prices, so the Screener's close-vs-level forms, which
   need a level that moves with the price, do not take it); and, as EDGE Volatile's flags (the user's "Sudah OK",
   2026-12-14), inside the band, leaving it (above the upper band on the bar, not on the bar before; below the lower band
   likewise) and coming back inside from above or below; distance_pct = (close - SMA) / SMA x 100. */
DEFAULTS.alpha_sma_band = { sma_length: 50, band_pct: 1 };
const SB_OUTS = ['sma', 'upper', 'lower', 'distance_pct', 'above_upper', 'below_lower', 'outside', 'inside', 'leave_up', 'leave_down', 'leave_any',
  'back_in_from_above', 'back_in_from_below', 'back_in_any'];
F.alpha_sma_band = def('alpha_sma_band', SB_OUTS, () => 'C', (B: Seg, p) => {
  const n = B.N, w = Number(p.band_pct) / 100, m = sma(B.C, p.sma_length);
  const out: Record<string, Series> = Object.fromEntries(SB_OUTS.map(k => [k, new Array<Num>(n).fill(null)]));
  if (!(w >= 0)) return out;
  for (let t = 0; t < n; t++) {
    const v = m[t];
    if (v === null) continue;
    const up = v * (1 + w), lo = v * (1 - w), c = B.C[t];
    out.sma[t] = v; out.upper[t] = up; out.lower[t] = lo;
    out.distance_pct[t] = v !== 0 ? (c - v) / v * 100 : null;
    const above = c > up, below = c < lo, inside = !above && !below;
    const pv = t > 0 ? m[t - 1] : null, pAbove = pv !== null && B.C[t - 1] > pv * (1 + w), pBelow = pv !== null && B.C[t - 1] < pv * (1 - w);
    out.above_upper[t] = bit(above); out.below_lower[t] = bit(below);
    out.outside[t] = bit(above || below); out.inside[t] = bit(inside);
    out.leave_up[t] = bit(above && pv !== null && !pAbove); out.leave_down[t] = bit(below && pv !== null && !pBelow);
    out.leave_any[t] = bit(out.leave_up[t] === 1 || out.leave_down[t] === 1);
    out.back_in_from_above[t] = bit(inside && pAbove); out.back_in_from_below[t] = bit(inside && pBelow);
    out.back_in_any[t] = bit(inside && (pAbove || pBelow));
  }
  return out;
});

/* ---- I66 EDGE ATR Score: the user's Pine "Nic - ATR Score (All Alert States)":
   ratio = ATR / close with Pine's ta.atr (RMA of the true range; the first bar's true range is high - low, Pine's
   ta.tr(true)); score = the count of the last `lookback` bars (this one included) whose ratio is above this bar's, over
   lookback x 100, as the Pine counts it (a high score: the range is low against its own history, the Pine's "Liquid";
   a low score "Noisy"). Missing until the ratio has a value on each of the `lookback` bars (the user's "2B",
   2026-12-14: no score from a part-filled window). The Pine's alerts and the user's per-direction additions: below
   the lower bound, above the upper bound, outside, between (bounds included), crossing above the upper bound, below the
   lower bound, either of those two (the Pine's "Cross Any Band"), and back below the upper / above the lower bound. */
DEFAULTS.alpha_atr_score = { atr_length: 14, lookback: 100, upper_band: 70, lower_band: 30 };
const AS_OUTS = ['score', 'atr_ratio_pct', 'upper', 'lower', 'below_lower', 'above_upper', 'outside', 'between',
  'cross_up_upper', 'cross_down_lower', 'cross_any', 'cross_down_upper', 'cross_up_lower'];
F.alpha_atr_score = def('alpha_atr_score', AS_OUTS, () => 'HLC', (B: Seg, p) => {
  const n = B.N, L = whole(p.lookback, 2), up = Number(p.upper_band), lo = Number(p.lower_band);
  const out: Record<string, Series> = Object.fromEntries(AS_OUTS.map(k => [k, new Array<Num>(n).fill(null)]));
  if (L === null) return out;
  const tr: Series = B.C.map((_, i) => i === 0 ? B.H[i] - B.L[i]
    : Math.max(B.H[i] - B.L[i], Math.abs(B.H[i] - B.C[i - 1]), Math.abs(B.L[i] - B.C[i - 1])));
  const atr = rma(tr, p.atr_length), ratio: Series = atr.map((a, i) => a === null || !(B.C[i] !== 0) ? null : a / B.C[i]);
  const score = out.score;
  let run = 0;
  for (let t = 0; t < n; t++) {
    const r = ratio[t];
    out.atr_ratio_pct[t] = r === null ? null : r * 100;
    run = r === null ? 0 : run + 1;
    if (run < L) continue;
    let k = 0; for (let i = 0; i < L; i++) if (pineLt(r as number, ratio[t - i] as number)) k++;   // Pine's < (PINE_EPS)
    score[t] = k / L * 100;
  }
  for (let t = 0; t < n; t++) {
    const s = score[t];
    if (s === null) continue;
    out.upper[t] = up; out.lower[t] = lo;
    out.below_lower[t] = bit(s < lo); out.above_upper[t] = bit(s > up); out.outside[t] = bit(s > up || s < lo);
    out.between[t] = bit(s >= lo && s <= up);
    const uu = xUp(score, up, t), dl = xDn(score, lo, t);
    out.cross_up_upper[t] = bit(uu); out.cross_down_lower[t] = bit(dl); out.cross_any[t] = bit(uu || dl);
    out.cross_down_upper[t] = bit(xDn(score, up, t)); out.cross_up_lower[t] = bit(xUp(score, lo, t));
  }
  return out;
});

/* ==== EXEC-ALPHA-SMI-MTF (UD252; the user 2026-12-14: "Opsi B", "249 A / 250 A / 251 A / 252 B"): lab ====
   I67 EDGE SMI Multitimeframe: the user's Pine v6 "Nic - SMI V4 (Custom Timeframe)". SMI (%K, %D, EMA: 10, 3, 3; the
   V4 form `denominator != 0 ? 200 * emaEma(relative, D) / denominator : 0.0`, smiV2) and its EMA are computed on the bars
   of each of three timeframes (tf1 1h, tf2 4h, tf3 daily by default; 5m, 15m, 1h, 4h or daily) and put on the chart's
   bars by calc/mtf.ts (request.security with lookahead off: the last bar of the timeframe known by the chart bar's close;
   a lower timeframe gives its last bar inside the chart bar). Outputs: the three SMI and their EMA and the Pine's alerts
   as 0/1 (each SMI OB / OS / outside; SMI +1 and +2 both; all three; SMI +1 crossing SMI +2 with
   both above OB / below OS, either way as Pine's ta.cross, and each way as the user's "3 B" for EDGE Stochastic). A
   timeframe the input does not hold (not loaded, no file for the ticker) gives no value. The OB and OS lines are the
   Pine's `hline(input)`: guide levels of their parameters in the Terminal (indRegistry.json `guideParams`), not outputs:
   a series of a parameter's value says nothing a condition's value does not, and where it would be drawn follows the
   SMI's whole history on a suspended stock (KOCI, the Screener's history-class test on real prices). */
export const SMI_MTF_DEFAULTS: Params = { k_length: 10, d_length: 3, smi_ema_length: 3, ob_level: 40, os_level: -40, tf1: '1h', tf2: '4h', tf3: 'daily' };
export const SMI_MTF_TIMEFRAMES = ['5m', '15m', '1h', '4h', 'daily'];
const SMI_MTF_OUTS = ['smi1', 'smi1_ema', 'smi2', 'smi2_ema', 'smi3', 'smi3_ema',
  'smi1_ob', 'smi1_os', 'smi1_out', 'smi2_ob', 'smi2_os', 'smi2_out', 'smi3_ob', 'smi3_os', 'smi3_out',
  'both_ob', 'both_os', 'both_out', 'all_ob', 'all_os', 'all_out',
  'x12_ob', 'x12_ob_up', 'x12_ob_down', 'x12_os', 'x12_os_up', 'x12_os_down'];
/** The highest high and lowest low of the last K bars, none when one of them lacks its high or low: two monotonic deques
    (each bar enters and leaves each once), so the work per bar does not grow with K. The user's UD259 B (2026-12-15:
    "Perbaiki ... 259"): the K-bar loop per bar it replaced, on frames of several bars a day, was most of the Screener
    generator's time in CI (ERRORS M714); the values are the loop's exactly (a maximum and a minimum;
    alpha_smi_mtf.test.ts compares them on every bar), and k_length's cost class is O(N) with its reviewed reason
    (screener-overlay.json cost_reviews). */
export function windowHighLow(H: ArrayLike<number>, L: ArrayLike<number>, K: number): { hh: Series; ll: Series } {
  const n = H.length, hh: Series = new Array<Num>(n).fill(null), ll: Series = new Array<Num>(n).fill(null);
  const hi: number[] = [], lo: number[] = [];
  let hs = 0, ls = 0, bad = -1;
  for (let i = 0; i < n; i++) {
    const a = H[i], b = L[i];
    if (!Number.isFinite(a) || !Number.isFinite(b)) bad = i;
    else {
      while (hi.length > hs && (H[hi[hi.length - 1]] as number) <= a) hi.pop();
      hi.push(i);
      while (lo.length > ls && (L[lo[lo.length - 1]] as number) >= b) lo.pop();
      lo.push(i);
    }
    const from = i - K + 1;
    while (hs < hi.length && hi[hs] < from) hs++;
    while (ls < lo.length && lo[ls] < from) ls++;
    if (from >= 0 && bad < from && hs < hi.length) { hh[i] = H[hi[hs]] as number; ll[i] = L[lo[ls]] as number }
  }
  return { hh, ll };
}
/** SMI and its EMA on one timeframe's bars (the Pine's smiFunc) */
export function smiOfBars(H: ArrayLike<number>, L: ArrayLike<number>, C: ArrayLike<number>, K: number, D: number, E: number): { smi: Series; sig: Series } {
  const n = C.length, { hh, ll } = windowHighLow(H, L, K);
  const rel = hh.map((h, i) => h === null || !Number.isFinite(C[i]) ? null : C[i] - (h + (ll[i] as number)) / 2);
  const rng = hh.map((h, i) => h === null ? null : h - (ll[i] as number));
  /* a bar without its high, low or close has no SMI (the Pine's 0 before its denominator exists is for a bar with prices:
     a Pine series has no bar without them); found by the Screener generator's poison probe, which lost a field */
  const lost = (i: number) => !Number.isFinite(H[i]) || !Number.isFinite(L[i]) || !Number.isFinite(C[i]);
  const { smi } = smiV2(rel, rng, D, E, C);
  // ... nor a bar whose K-bar window holds a bar without its high or low (its range is not known: the Pine's 0 there
  // would be a value made from no data; ERRORS M735, rc1215 A2-03, the rest of M713)
  let lastLost = -1;
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(H[i]) || !Number.isFinite(L[i])) lastLost = i;
    if (lost(i) || (lastLost >= 0 && lastLost > i - K)) smi[i] = null;
  }
  return { smi, sig: ema(smi, E) };
}
export function alphaSmiMtf(B: Bars, p0: Params = {}): Record<string, Series> {
  const p: Params = { ...SMI_MTF_DEFAULTS, ...p0 }, n = B.C.length;
  const out: Record<string, Series> = Object.fromEntries(SMI_MTF_OUTS.map(k => [k, new Array<Num>(n).fill(null)]));
  const K = Math.floor(Number(p.k_length)), D = Math.floor(Number(p.d_length)), E = Math.floor(Number(p.smi_ema_length));
  const OB = Number(p.ob_level), OS = Number(p.os_level), tfs = [p.tf1, p.tf2, p.tf3];
  if (![K, D, E].every(v => v >= 1) || !Number.isFinite(OB) || !Number.isFinite(OS) || !tfs.every(t => SMI_MTF_TIMEFRAMES.includes(t))) return out;
  const input = mtfOf(B as Parameters<typeof mtfOf>[0]);
  tfs.forEach((tf: string, k: number) => {
    const own = tf === input.base, frame = own ? { T: B.T ?? [], H: B.H as ArrayLike<number>, L: B.L as ArrayLike<number>, C: B.C as ArrayLike<number>, O: B.O as ArrayLike<number> } : input.frames[tf];
    if (!frame) return;
    const { smi, sig } = smiOfBars(frame.H, frame.L, frame.C, K, D, E);
    const idx = own ? null : frameIndex(input, tf, frame), a = out[`smi${k + 1}`], b = out[`smi${k + 1}_ema`];
    for (let i = 0; i < n; i++) { const j = idx ? idx[i] : i; if (j >= 0) { a[i] = smi[j] ?? null; b[i] = sig[j] ?? null } }
  });
  const [s1, s2, s3] = [out.smi1, out.smi2, out.smi3];
  for (let i = 0; i < n; i++) {
    const zone = (s: Series, k: string) => { const v = s[i]; if (v === null) return null; const ob = v > OB, os = v < OS; out[`${k}_ob`][i] = bit(ob); out[`${k}_os`][i] = bit(os); out[`${k}_out`][i] = bit(ob || os); return { ob, os } };
    const z1 = zone(s1, 'smi1'), z2 = zone(s2, 'smi2'), z3 = zone(s3, 'smi3');
    if (z1 && z2) {
      out.both_ob[i] = bit(z1.ob && z2.ob); out.both_os[i] = bit(z1.os && z2.os); out.both_out[i] = bit((z1.ob || z1.os) && (z2.ob || z2.os));
      const up = xUp(s1, s2, i), dn = xDn(s1, s2, i);
      out.x12_ob[i] = bit((up || dn) && z1.ob && z2.ob); out.x12_ob_up[i] = bit(up && z1.ob && z2.ob); out.x12_ob_down[i] = bit(dn && z1.ob && z2.ob);
      out.x12_os[i] = bit((up || dn) && z1.os && z2.os); out.x12_os_up[i] = bit(up && z1.os && z2.os); out.x12_os_down[i] = bit(dn && z1.os && z2.os);
      if (z3) { out.all_ob[i] = bit(z1.ob && z2.ob && z3.ob); out.all_os[i] = bit(z1.os && z2.os && z3.os); out.all_out[i] = bit((z1.ob || z1.os) && (z2.ob || z2.os) && (z3.ob || z3.os)) }
    }
  }
  return out;
}
DEFAULTS.alpha_smi_mtf = SMI_MTF_DEFAULTS;
F.alpha_smi_mtf = alphaSmiMtf as unknown as typeof F[string];

/* ==== EXEC-CHART-PATTERNS F4 (the user 2026-12-17: "Gas both.", after the Terminal mockup v2): I68 Chart Patterns, lab ====
   The EDGE pattern engine (apps/edge-bff/chartpatterns: 36 types, causal bar by bar, final test read 2026-12-17) on the
   chart's candles. Every pattern is named "Potential ..." (the user 2026-12-17: "untuk setiap pattern kita harus menulis
   bahwa ini potential").
   Causal outputs (the Screener and the Backtest; the look-ahead gate): breakout_up and breakout_down, 1 on the bar a
   pattern of that direction confirms its breakout (the engine's `times.confirmed`, known at that bar's close, the engine's
   knownBy property), else 0; a reading the engine hides as a duplicate of another (`duplicateOf`) is not counted.
   The Terminal's drawing (DRAWINGS `patterns`, never an output; painted by app/cpDraw.ts for app/indicators.ts
   DrawingPrim): the area, the lines and zigzag, the name and the points (Bottom 1, Head ...) as labels, the target as a
   dotted measured move ending in a "Target" label (CP82, mockup v1: one colour per family, the lines to the breakout bar,
   no invalidation drawn: its level is in the card); hover lifts one pattern with a card, a click marks it
   (CHART_INTERACTIONS C6a). Show: "Every pattern" (the default since CP74 A, the user 2026-12-18 "yes": the old default drew only the three
   newest of the last 260 bars, "cumaujung2nya aja yang ada") or "Recent, one per move" (those three newest; a pattern
   whose bars mostly overlap a newer or active one is another reading of the same move).
   EXEC-CHART-PATTERNS T-R1 (CP73 A, the user 2026-12-18 "yes", and "yes" to "keduanya"): Patterns, the 36 types of the
   engine ticked in the settings (the registry's `hidden_types`, the list of the types left unticked; data/typeChoice.ts):
   an unticked type is neither drawn nor counted in the outputs. Its quick choice All · Bullish · Bearish · None replaced
   Direction ("yes"); a saved Direction Bullish or Bearish reads as the other column unticked (the registry's `was`).
   Duplicates are left out before the types, as the Pattern Scan worker does (apps/pattern-worker patterns.ts): a reading
   the engine holds as a duplicate stays out when the first of its group is of an unticked type.
   T-R2 (the user: "bisa tambahkan yang achieve dan yang fail filter dan all di settingsnya nanti? jadi nant tidak perlu
   terlalu penuh chartnya"; mockup v2 "Ok"): Status All · Active (forming, awaiting, confirmed) · Reached (target) ·
   Failed (invalidation); expired and ambiguous only under All. The drawing only: an output is the breakout on its
   confirmation bar, known at that bar's close, while Reached and Failed are known only on a later bar, so a Status on
   the outputs would make a bar's value depend on later bars (the look-ahead gate); at the breakout every pattern is
   confirmed (Active). "Active only" left Show for it: a saved "Active only" reads as Recent, one per move with Status
   Active (the registry's `was`): that mode kept one pattern per move as Recent does, and drew the same patterns on 400
   of 400 synthetic walks of 900 bars (Every pattern with Active: 202 of 400, 2.4 patterns drawn for 0.8). */
import { scanPatterns, FLAG_V0, FLAG_V0_LOOSE, endKind, endReason, END_KINDS, END_WORDS } from '../../../chartpatterns/src/index.ts';
/* the formula reads the profile and the unticked types (CP95, the user 2026-12-20: "Bagian terminal fully remove": the Textbook
   filter went; a saved `textbook_only` is read by nothing, so every pattern shows); Show and Status only choose what the drawing
   shows, so they are the drawing's defaults (CP_VIEW), not the formula's: the Backtest and the Screener record them as not
   read by the calculation module (backtest-worker scripts/build-registry.mjs) and never probe or offer them */
DEFAULTS.chart_patterns = { hidden_types: [], profile: 'Strict' };
const CP_VIEW = { show: 'Every pattern', status: 'All' };
/** what each Status draws (T-R2; CP83, the user 2026-12-18: "reached failed expired dan not breakout mesti dipecah", "Setuju
    usulan"): Active the stages before an ending, the others how a pattern ended (the engine's outcome.ts `endKind`: a failure
    or an expiry before any breakout is Not broken out, never Failed or Expired); All draws every pattern */
const CP_STATUS: Record<string, (x: any) => boolean> = {
  Active: x => ACT_STAGES.has(x.stage),
  ...Object.fromEntries(END_KINDS.map(k => [END_WORDS[k], (x: any) => endKind(x.stage, x.times.confirmed !== null) === k])),
};
/** the unticked types of the parameters (a list of the engine's type names; anything else hides none) */
const cpHidden = (p: Params) => new Set(Array.isArray(p.hidden_types) ? p.hidden_types.filter((t: unknown) => typeof t === 'string') : []);
const cpBars = (B: { O: ArrayLike<any>; H: ArrayLike<any>; L: ArrayLike<any>; C: ArrayLike<any>; V?: ArrayLike<any>; T?: ArrayLike<string> }, s: number, n: number) => {
  const cut = (x: ArrayLike<any> | undefined) => Array.from({ length: n - s }, (_, i) => x && x.length > s + i ? x[s + i] : null);
  const T = B.T && B.T.length >= n ? cut(B.T) as string[] : Array.from({ length: n - s }, (_, i) => 'b' + String(i).padStart(7, '0'));
  return { T, O: cut(B.O), H: cut(B.H), L: cut(B.L), C: cut(B.C), V: cut(B.V) };
};
/* one scan serves the outputs and the drawing of the same bars (the Terminal asks both): the last scan is kept by the
   close column it read, the key column (the engine reads the bar length from the keys: no tight flag under one hour,
   EXEC-CHART-PATTERNS CP68 A, the user 2026-12-18: "No, terminal juga tetap hide it"), its length, its newest close and
   the profile. The keys are the chart's own (app/indicators.ts BARS.T: the candles' time, data/timeframe.ts barKey
   'YYYY-MM-DDTHH:MM' on an intraday chart, the date on D, W and M); bars without keys get 'b0000000', 'b0000001' ...,
   which tell the engine no length, so every type is reported (padded: the engine wants keys in time order as text, and
   'b10' before 'b9' made it refuse the bars as bad data) */
let cpLast: { C: unknown; T: unknown; n: number; c: unknown; profile: string; res: any } | null = null;
const cpScan = (bars: any, profile: string, C?: unknown, T?: unknown) => {
  const n = bars.C.length, c = bars.C[n - 1];
  if (C && cpLast && cpLast.C === C && cpLast.T === T && cpLast.n === n && cpLast.c === c && cpLast.profile === profile) return cpLast.res;
  const res = scanPatterns(bars, profile === 'Loose' ? FLAG_V0_LOOSE : FLAG_V0);
  if (C) cpLast = { C, T, n, c, profile, res };
  return res;
};
F.chart_patterns = def('chart_patterns', ['breakout_up', 'breakout_down'], () => 'HLC', (B: Seg, p) => {
  const up = Array.from({ length: B.N }, () => 0), dn = Array.from({ length: B.N }, () => 0);
  if (B.N < 30) return { breakout_up: up, breakout_down: dn };
  const res = cpScan(cpBars(B, 0, B.N), p.profile, B.C, B.T), hidden = cpHidden(p);
  for (const x of res.patterns as any[]) if (!x.duplicateOf && !hidden.has(x.type) && x.times.confirmed !== null) (x.dir === 1 ? up : dn)[x.times.confirmed] = 1;
  return { breakout_up: up, breakout_down: dn };
});
const CP_NAME: Record<string, string> = { bullish_flag: 'Bullish Flag', bearish_flag: 'Bearish Flag', bullish_pennant: 'Bullish Pennant', bearish_pennant: 'Bearish Pennant',
  bullish_tight_flag: 'Bullish Tight Flag', bearish_tight_flag: 'Bearish Tight Flag', double_bottom: 'Double Bottom', double_top: 'Double Top', triple_bottom: 'Triple Bottom', triple_top: 'Triple Top',
  inverse_head_and_shoulders: 'Inverse Head and Shoulders', head_and_shoulders: 'Head and Shoulders', ascending_triangle_up: 'Ascending Triangle', ascending_triangle_down: 'Ascending Triangle',
  descending_triangle_up: 'Descending Triangle', descending_triangle_down: 'Descending Triangle', symmetrical_triangle_up: 'Symmetrical Triangle', symmetrical_triangle_down: 'Symmetrical Triangle',
  rectangle_up: 'Rectangle', rectangle_down: 'Rectangle', falling_wedge: 'Falling Wedge', rising_wedge: 'Rising Wedge', cup_and_handle: 'Cup and Handle', inverted_cup_and_handle: 'Inverted Cup and Handle',
  cup_breakout: 'Cup Breakout', inverted_cup_breakout: 'Inverted Cup Breakout', cup_short_handle: 'Cup with Short Handle', inverted_cup_short_handle: 'Inverted Cup with Short Handle',
  rally_base_rally: 'Rally-Base-Rally', drop_base_drop: 'Drop-Base-Drop', drop_base_rally: 'Drop-Base-Rally', rally_base_drop: 'Rally-Base-Drop', continuation_up: 'Continuation Up', continuation_down: 'Continuation Down',
  resistance_breakout: 'Resistance Breakout', support_breakdown: 'Support Breakdown' };
/* EXEC-CHART-PATTERNS CP82 (the user 2026-12-18, after two reference pictures: "chart pattern masih kurang yang di terminal,
   tulisan target dll.. bandingkan dengan SS terlampir for every pattern"; mockup v1 verification/pattern_scan/
   mockup_i68_drawing_v1.html, its recommended switches: "Pakai rekomendasi"): one colour per family, whatever the drawing
   order or the direction (before: EDGE's six series colours in turn, so a bullish pattern could be red). The families are
   the Patterns list's (data/indRegistry.json I68 hidden_types groups; tests/calc/chart_patterns.test.ts holds the two
   equal). The one place of these colours. */
export const CP_FAMILIES: readonly { label: string; color: string; types: readonly string[] }[] = [
  { label: 'Flag and pennant', color: '#e8890c', types: ['bullish_flag', 'bearish_flag', 'bullish_pennant', 'bearish_pennant', 'bullish_tight_flag', 'bearish_tight_flag'] },
  { label: 'Continuation', color: '#7928ca', types: ['continuation_up', 'continuation_down'] },
  { label: 'Base', color: '#17348c', types: ['rally_base_rally', 'drop_base_drop', 'drop_base_rally', 'rally_base_drop'] },
  { label: 'Sideways channel', color: '#a16207', types: ['resistance_breakout', 'support_breakdown'] },
  { label: 'Triangle and rectangle', color: '#2962ff', types: ['ascending_triangle_up', 'ascending_triangle_down', 'descending_triangle_up', 'descending_triangle_down',
    'symmetrical_triangle_up', 'symmetrical_triangle_down', 'rectangle_up', 'rectangle_down', 'falling_wedge', 'rising_wedge'] },
  { label: 'Reversal', color: '#0e8f7e', types: ['double_bottom', 'double_top', 'triple_bottom', 'triple_top', 'inverse_head_and_shoulders', 'head_and_shoulders'] },
  { label: 'Cup', color: '#c026d3', types: ['cup_and_handle', 'inverted_cup_and_handle', 'cup_breakout', 'inverted_cup_breakout', 'cup_short_handle', 'inverted_cup_short_handle'] },
];
const CP_FAMILY: Record<string, { label: string; color: string }> = Object.fromEntries(CP_FAMILIES.flatMap(f => f.types.map(t => [t, f])));
/* the card's stage: an active one by its stage; a closed one by how it ended (CP83: Not broken out before any breakout) */
const STAGE_TXT: Record<string, string> = { forming: 'Forming', awaiting: 'Awaiting breakout', confirmed: 'Breakout confirmed', reached: 'Target reached', failed: 'Failed', expired: 'Expired', no_breakout: 'Not broken out' };
const ACT_STAGES = new Set(['forming', 'awaiting', 'confirmed']);
type CpPt = [number, number];
/** a stroke of a pattern: solid where the price drew it, dotted (`dash`) where it is the breakout line or projected */
interface CpLine { i0: number; v0: number; i1: number; v1: number; dash: boolean; role: string }
const cpLineAt = (l: any, i: number) => l.b.index === l.a.index ? l.a.price : l.a.price + (l.b.price - l.a.price) / (l.b.index - l.a.index) * (i - l.a.index);
const cpSlope = (l: any) => l.b.index === l.a.index ? 0 : (l.b.price - l.a.price) / (l.b.index - l.a.index);
/* CP82: one pattern's geometry in the scan's bar indices, as mockup v1 draws it (its generator's `draw`, view "Usulan"):
   - the breakout bar `bi`: the confirmation's; before it, the newest bar for a pattern still in play (the target is drawn
     from there, as before), else the last point (an ended one projects nothing);
   - two lines (flags, pennants, triangles, wedges, rectangles, the sideways box): each from its first touch (the first high
     on the upper line, the first low on the lower, the pole's points excepted; the box square from its start) to the
     breakout bar, or to the apex where the lines meet before it; solid, the zigzag thinner; the area between them from the
     later of the two first touches (CP90 (2), the user 2026-12-19: "ganti dengan your proposed kecuali yang diatas": a left
     edge from one line's first touch to the other's shaded the move into the pattern), the wedges' from each line's own
     first touch as before (the user kept them as they were: "Falling Wedge / Rising Wedge ... keep as is");
   - a base: a box from the leg's end to the breakout bar between the breakout line and the base's far side (ERRORS M958:
     before, a box to the anchor `base_low`, which on a base that reverses is the leg's own low: a strip of a few rupiah);
     the breakout line dotted;
   - a measured move (continuation waves, tight flags; CP89, the user 2026-12-19 with a sketch: "Opsi D tapi yang di draw
     hanya garis merah saja"): the pole, the breakout line dotted from the pole's end to the breakout bar, and the target as a
     dotted leg from the breakout to the target's level (`leg`, half the breakout line's run, at least 3 bars); no correction
     line and no area: the correction has no shape of its own (core.ts wave: two points only), and drawn straight and closed
     to the breakout line it made a triangle the price did not draw;
   - every other shape (reversals, cups): the zigzag solid, the breakout line (neckline, rim) dotted from the first point to
     the breakout bar, a dotted leg from the last point to the breakout, the area its points closed to the line up to the
     breakout; a reversal's lead-in leg (the engine's `lead_in`) solid, its area from where that leg crosses the neckline;
   - a pole (flags, bases, continuation waves) solid: the price drew it (before: dotted).
   Every pattern but a measured move keeps an area (CP80, the user 2026-12-18: "Semua pola diberi arsiran"). */
function cpShape(x: any, last: number) {
  const up = x.dir === 1, an = [...x.anchors].sort((a: any, b: any) => a.index - b.index);
  const lead = an.find((a: any) => a.role === 'lead_in'), own = an.filter((a: any) => a.role !== 'lead_in');
  const role = (r: string) => x.lines.find((l: any) => l.role === r);
  const upper = role('upper'), lower = role('lower'), neck = role('neckline'), pole = role('pole');
  const conf: number | null = x.times.confirmed, brk: number = x.levels.breakout, fe = own[own.length - 1].index;
  /* CP89, CP90 (1): a continuation wave and a tight flag are measured moves (see above) */
  const measured = /^continuation_|_tight_flag$/.test(x.type);
  const bi = conf ?? (ACT_STAGES.has(x.stage) ? Math.max(fe, last) : fe);
  const zigA = own.filter((a: any) => !/^(pole_start|leg_start|box_start)$/.test(a.role));
  const fill: CpPt[] = [], lines: CpLine[] = [], seg = (i0: number, v0: number, i1: number, v1: number, dash: boolean, r: string) => lines.push({ i0, v0, i1, v1, dash, role: r });
  let zig: CpPt[] = zigA.length > 1 ? zigA.map((a: any) => [a.index, a.price]) : [], zw = 2, nameAt: number = own[0].index;
  if (upper && lower) {
    let xe = bi;
    const du = cpSlope(upper), dl = cpSlope(lower);
    if (Math.abs(du - dl) > 1e-12 * unitOf(upper.a.price)) { const xa = (cpLineAt(lower, 0) - cpLineAt(upper, 0)) / (du - dl); if (xa > Math.max(upper.a.index, lower.a.index) && xa < xe) xe = xa }
    const touch = (k: 'H' | 'L') => own.find((a: any) => a.kind === k && !/^pole_/.test(a.role));
    let ux = Math.max(upper.a.index, touch('H')?.index ?? upper.a.index), lx = Math.max(lower.a.index, touch('L')?.index ?? lower.a.index);
    if (/^(resistance_breakout|support_breakdown)$/.test(x.type)) ux = lx = Math.min(upper.a.index, lower.a.index);
    xe = Math.max(xe, ux, lx);
    /* CP90 (2): the area from the later first touch of the two lines; a wedge's from each line's own (kept by the user) */
    const fu = /_wedge$/.test(x.type) ? ux : Math.max(ux, lx), fl = /_wedge$/.test(x.type) ? lx : fu;
    fill.push([fu, cpLineAt(upper, fu)], [xe, cpLineAt(upper, xe)], [xe, cpLineAt(lower, xe)], [fl, cpLineAt(lower, fl)]);
    seg(ux, cpLineAt(upper, ux), xe, cpLineAt(upper, xe), false, 'upper'); seg(lx, cpLineAt(lower, lx), xe, cpLineAt(lower, xe), false, 'lower');
    if (!pole) nameAt = Math.min(ux, lx);
    zw = 1.6;
  } else if (/_base_/.test(x.type)) {
    const e = own.find((a: any) => a.role === 'leg_end'), b = own.find((a: any) => a.role === 'base_low');
    if (e && b) { const far = Math.abs(b.price - brk) > Math.abs(e.price - brk) ? b.price : e.price;
      fill.push([e.index, brk], [bi, brk], [bi, far], [e.index, far]); seg(e.index, brk, bi, brk, true, 'neckline') }
    zig = [];
  } else {
    const br = neck || (up ? upper : lower) || upper || lower, P = (i: number) => br ? cpLineAt(br, i) : brk;
    let pts: CpPt[] = zigA.map((a: any) => [a.index, a.price]);
    if (lead && zigA.length) {
      const f = zigA[0], t = (P(lead.index) - lead.price) / ((f.price - lead.price) - (P(f.index) - P(lead.index)) || 1), cx = lead.index + t * (f.index - lead.index);
      seg(lead.index, lead.price, f.index, f.price, false, 'lead_in');
      if (t > 0 && t < 1) pts = [[cx, P(cx)], ...pts];
      nameAt = lead.index;
    }
    const lastA = own[own.length - 1];
    if (measured) zig = [];      // CP89, CP90 (1): no correction line, no area (the user's sketch: the pole, the breakout line, the leg)
    else {
      if (conf !== null && lastA.index < bi) seg(lastA.index, lastA.price, bi, brk, true, 'breakout_leg');
      if (pts.length) fill.push(...pts, conf !== null ? [bi, brk] : [lastA.index, P(lastA.index)], [pts[0][0], P(pts[0][0])]);
    }
    const nx0 = Math.min(pts.length ? pts[0][0] : bi, br ? br.a.index : bi);
    seg(nx0, P(nx0), bi, P(bi), true, br ? br.role : 'neckline');
  }
  if (pole) seg(pole.a.index, pole.a.price, pole.b.index, pole.b.price, false, 'pole');
  /* the points TradingView names: the bottoms or tops of a double or triple, the shoulders and the head */
  const word = /double|triple/.test(x.type) ? (/bottom/.test(x.type) ? 'Bottom' : 'Top') : '', hs = /head_and_shoulders/.test(x.type);
  const named = hs ? own.filter((a: any) => /^(shoulder_left|head|shoulder_right)$/.test(a.role)) : word ? own.filter((a: any) => /^extreme_\d+$/.test(a.role)) : [];
  const labels = named.map((a: any, j: number) => ({ i: a.index, v: a.price, label: word ? `${word} ${j + 1}` : ['Left shoulder', 'Head', 'Right shoulder'][j] ?? '', below: a.kind === 'L' }));
  /* a measured move's leg: half the breakout line's run (the user's sketch: a short dotted leg to the label), at least 3 bars */
  const leg = measured && pole ? Math.max(3, Math.round(0.5 * Math.max(0, bi - pole.b.index))) : 0;
  return { fill, lines, zig, zw, nameAt, bi, labels, leg };
}
DRAWINGS.chart_patterns = (B: Bars, p0: Params) => {
  const p: Params = { ...CP_VIEW, ...DEFAULTS.chart_patterns, ...p0 }, n = B.C.length;
  /* `high`: the candles' highs, so the painter keeps a pattern's name clear of the candles under it (CP82); `low` and `close`
     with it: the price axis widens to the targets in view over the candles' range (CP84 (1), app/cpDraw.ts cpAxis) */
  const d: any = { marks: [], segments: [], shades: [], patterns: [], high: B.H, low: B.L, close: B.C };
  let s = 0; while (s < n && !Number.isFinite(B.C[s] as number)) s++;
  if (n - s < 30) return d;
  const bars = cpBars(B as any, s, n);
  let res; try { res = cpScan(bars, p.profile, s === 0 ? B.C : null, B.T) } catch { return d }
  const last = n - 1 - s, ACT = ACT_STAGES;
  const span = (x: any) => [x.times.start, x.times.confirmed ?? x.times.outcome ?? last];
  const hidden = cpHidden(p), stages = CP_STATUS[p.status];
  let ps = (res.patterns as any[]).filter(x => !x.duplicateOf && !hidden.has(x.type) && (!stages || stages(x)));
  if (p.show !== 'Every pattern') {
    /* one per move: a pattern whose bars mostly overlap one kept already is another reading of the same move (active and newer first) */
    ps.sort((a, b) => (ACT.has(b.stage) ? 1 : 0) - (ACT.has(a.stage) ? 1 : 0) || span(b)[1] - span(a)[1]);
    const one: any[] = [];
    for (const x of ps) { const [a0, a1] = span(x); if (!one.some(y => { const [b0, b1] = span(y); return Math.min(a1, b1) - Math.max(a0, b0) > 0.4 * Math.min(a1 - a0, b1 - b0) })) one.push(x) }
    ps = one.filter(x => span(x)[1] > last - 260).slice(0, 3);
  }
  ps.sort((a, b) => span(a)[0] - span(b)[0]);
  ps.forEach((x, k) => {
    const I = (i: number) => s + i, P = (q: CpPt): CpPt => [I(q[0]), q[1]], g = cpShape(x, last), fam = CP_FAMILY[x.type] ?? { label: '', color: CP_FAMILIES[0].color };
    /* CP83: a closed pattern says how it ended beside its name and why on its card; one that ended before its breakout has
       no target and no invalidation (the levels it never came to) */
    const confirmed = x.times.confirmed !== null, ended = endKind(x.stage, confirmed), noBreak = ended === 'no_breakout';
    const stage = ended === null ? '' : ' · ' + (ended === 'reached' ? 'target reached' : END_WORDS[ended].toLowerCase());
    const L = x.levels, bx = I(g.bi);
    /* CP82: no invalidation is drawn (the reference shows none); its level stays in the hover card (`info`).
       CP85 (3) B, saved with the chart: `key`, the engine's id of the pattern, its type and the bar keys (dates, or dates and
       times) of its points, never their indices ("Pola dikenali dari jenisnya dan tanggal titik-titiknya, jadi tetap dikenali
       walaupun data bertambah"); `t0` and `t1` the bar keys of its start and of its breakout, end or newest bar, for the list
       of hidden patterns (app/cpHide.ts) */
    d.patterns.push({ g: k, key: x.id, t0: bars.T[x.times.start] ?? null, t1: bars.T[span(x)[1]] ?? null,
      type: x.type, name: 'Potential ' + (CP_NAME[x.type] || x.type), suffix: stage, dir: x.dir, color: fam.color, family: fam.label,
      closed: !ACT.has(x.stage), quietAll: p.show === 'Every pattern', stage: STAGE_TXT[ended ?? x.stage], textbook: !!x.flags?.textbook,
      why: endReason(x.stage, confirmed, x.flags?.deadReason, x.dir),
      fill: g.fill.map(P), lines: g.lines.map(l => ({ ...l, i0: I(l.i0), i1: I(l.i1) })), zig: g.zig.map(P), zw: g.zw, pts: g.labels.map((q: any) => ({ ...q, i: I(q.i) })),
      nameAt: I(g.nameAt), breakout: x.times.confirmed !== null ? { i: bx, v: L.breakout } : null,
      target: L.target !== null && !noBreak ? { i: bx, v0: L.breakout, v1: L.target, ...(g.leg ? { i1: bx + g.leg } : {}) } : null,
      /* CP88 B (the user 2026-12-19: "Pakai opsi B"): a pattern that never broke out has no target (CP83) unless it is
         selected: then the target it would have had, marked "if broken" (the engine's conditional level, M959) */
      ifTarget: L.target !== null && noBreak ? { i: bx, v0: L.breakout, v1: L.target, ...(g.leg ? { i1: bx + g.leg } : {}) } : null,
      info: { breakout: L.breakout, target: noBreak ? null : L.target, inval: noBreak ? null : L.invalidation, close: bars.C[last] } });
  });
  return d;
};

/* ==== EXEC-TRADE-FLOW-IND: the five Trade Flow indicators (lab since 2026-12-24) ====
   The user 2026-12-24: "kita bisa mulai dulu dari indikator trade flow yang tadi sudah kamu buat mockupnya ... ready di
   terminal, screener Dan backtest". They read the stock's trade flow (FlowContext.trade, calc/flow.ts TradeFlow): per
   candle the Rupiah, lots and trades of the aggressive buys (B) and the aggressive sells (S), the side whose order came
   last, Regular board, the whole day. Formulas and evidence: verification/stockbit_intraday_flow/README.md, "Indicator
   candidates", and indicator_study/ (s3, s5, s7); each value at a candle reads that candle and earlier ones only.
   Shared rules: no value on a candle without trade flow, nor while a window reaches before the first candle that has
   it; inside a window a candle without trade flow adds nothing; a ratio whose divisor is 0 has no value. */
type TradeMeasure = 'bv' | 'sv' | 'bl' | 'sl' | 'bf' | 'sf';
interface TradeSums { N: number; first: number; has: Uint8Array; pre: Record<TradeMeasure, Float64Array>; miss: Partial<Record<TradeMeasure, Int32Array>>; day(m: TradeMeasure, t: number): number }
const tradeMemo = new WeakMap<object, TradeSums>();
/** the trade flow of the call's candles with running sums (one pass per context); null when the context carries none. A
    count the source lacks (NaN) is counted beside the sum (`miss`), never added to it: added, one such candle left every
    later candle without a value, not only the windows that read it (ERRORS M1414, A3-F2) */
function tradeOf(c: FlowContext): TradeSums | null {
  const T = c.trade, N = c.rows.N;
  if (!T || T.has.length < N) return null;
  let s = tradeMemo.get(T);
  if (!s || s.N !== N) {
    let first = N; for (let t = 0; t < N; t++) if (T.has[t]) { first = t; break }
    const pre = {} as Record<TradeMeasure, Float64Array>;
    const miss: TradeSums['miss'] = {};
    for (const m of ['bv', 'sv', 'bl', 'sl', 'bf', 'sf'] as const) {
      const a = new Float64Array(N + 1); let gone: Int32Array | null = null;
      for (let t = 0; t < N; t++) {
        const v = T.has[t] ? T[m][t] : 0, ok = Number.isFinite(v);
        a[t + 1] = a[t] + (ok ? v : 0);
        if (!ok) gone ??= new Int32Array(N + 1).fill(0);
        if (gone) gone[t + 1] = gone[t] + (ok ? 0 : 1);
      }
      pre[m] = a; if (gone) miss[m] = gone;
    }
    s = { N, first, has: T.has, pre, miss, day: (m, t) => T.has[t] ? T[m][t] : 0 };
    tradeMemo.set(T, s);
  }
  return s;
}
/** the sum of measure m over the candles a..t; NaN when one of them has no figure of m */
const tsum = (s: TradeSums, m: TradeMeasure, a: number, t: number) => { const g = s.miss[m]; return g && g[t + 1] > g[a] ? NaN : s.pre[m][t + 1] - s.pre[m][a] };
/** for every candle with trade flow whose window of W candles lies inside the data: fn(window start, candle) */
function eachTrade(c: FlowContext, W: number, fn: (s: TradeSums, a: number, t: number) => Num): Series {
  const out = K.series(c.rows.N), s = tradeOf(c);
  if (s && W >= 1) for (let t = 0; t < s.N; t++) { const a = t - W + 1; if (s.has[t] && a >= s.first) out[t] = fn(s, a, t) }
  return out;
}
const pct = (a: number, b: number): Num => { const v = K.div(a, b); return v === null ? null : 100 * v };
/** 100 x (B - S) / (B + S) in Rupiah over the last W candles */
const netRatio = (c: FlowContext, W: number): Series => eachTrade(c, W, (s, a, t) => { const B = tsum(s, 'bv', a, t), S = tsum(s, 'sv', a, t); return pct(B - S, B + S) });
/** the candle's direction against the close before it: 1 up, -1 down, 0 flat or not known (no close on either) */
const candleDir = (c: FlowContext, t: number) => { const x = c.close[t], y = closeBefore(c, t); return x === null || y === null ? 0 : x > y ? 1 : x < y ? -1 : 0 };

/* FL58 Trade Flow · Net Ratio: the net of the aggressive buys over all aggressive trades, in %, over the window; its slow
   line the same over a longer window */
registerFlow('FL58', (c, p) => ({ value: netRatio(c, K.W(p, 5)), slow: netRatio(c, K.int(p.slow_window, 20)) }));

/* FL59 Trade Flow · Up-Day Net: the same net ratio counted only on the candles of the window that closed above the close
   before them (`value`), and only on those that closed below it (`down`); no value while the window holds no such candle
   with a trade */
registerFlow('FL59', (c, p) => {
  const one = (dir: 1 | -1) => eachTrade(c, K.W(p, 20), (s, a, t) => {
    let B = 0, S = 0;
    for (let k = a; k <= t; k++) if (candleDir(c, k) === dir) { B += s.day('bv', k); S += s.day('sv', k) }
    return pct(B - S, B + S);
  });
  return { value: one(1), down: one(-1) };
});

/* FL60 Trade Flow · Price Gap: per candle the average price the aggressive buyers paid over the average price the
   aggressive sellers got, minus 1 (a candle needs lots on both sides; its sessions' lots are on one share basis, put
   there by the caller (shared/price-basis.ts tradedSteps, ERRORS M1401), so a split inside a weekly or monthly candle does
   not move it), then the mean over the window weighted by each candle's traded Rupiah, in % */
registerFlow('FL60', (c, p) => ({ value: eachTrade(c, K.W(p, 20), (s, a, t) => {
  let num = 0, den = 0;
  for (let k = a; k <= t; k++) {
    const B = s.day('bv', k), S = s.day('sv', k), bl = s.day('bl', k), sl = s.day('sl', k);
    if (!(B > 0 && S > 0 && bl > 0 && sl > 0)) continue;
    num += ((B / bl) / (S / sl) - 1) * (B + S); den += B + S;
  }
  return pct(num, den);
}) }));

/* FL61 Trade Flow · Unexplained Move: how far the price moved beyond what its own trade flow explains. Per candle x = the
   net ratio of the candle as a fraction (0 without a trade) and y = the close's change in % (limited to +-35, 0 where a
   close is missing). The line y = a + b x is fitted on the F candles BEFORE the candle (least squares), the candle's
   residual is y - (a + b x), and the value is the sum of the last W residuals over (the sample standard deviation of y
   over the last F candles x sqrt(W)): in standard deviations. `zone` is 1 at or above +level, 2 at or below -level, else 0
   (the Terminal's colours). */
export const MOVE_LIMIT = 35;
registerFlow('FL61', (c, p) => {
  const N = c.rows.N, W = K.W(p, 5), F = Math.max(3, K.int(p.baseline, 60)), level = Number(p.level) > 0 ? Number(p.level) : 1.5;
  const value = K.series(N), zone = K.series(N), s = tradeOf(c);
  if (!s) return { value, zone };
  const x = new Float64Array(N), y = new Float64Array(N);
  for (let t = 0; t < N; t++) {
    const B = s.day('bv', t), S = s.day('sv', t); x[t] = B + S > 0 ? (B - S) / (B + S) : 0;
    const a = c.close[t], b = closeBefore(c, t); y[t] = a === null || b === null || !b ? 0 : Math.max(-MOVE_LIMIT, Math.min(MOVE_LIMIT, 100 * (a / b - 1)));
  }
  const run = (v: (t: number) => number) => { const a = new Float64Array(N + 1); for (let t = 0; t < N; t++) a[t + 1] = a[t] + v(t); return a };
  const px = run(t => x[t]), py = run(t => y[t]), pxx = run(t => x[t] * x[t]), pxy = run(t => x[t] * y[t]), pyy = run(t => y[t] * y[t]);
  const over = (q: Float64Array, a: number, t: number) => q[t + 1] - q[a];
  /* the residual of candle k, its line fitted on k - F .. k - 1 */
  const res = new Float64Array(N).fill(NaN);
  for (let k = s.first + F; k < N; k++) {
    const a = k - F, mx = over(px, a, k - 1) / F, my = over(py, a, k - 1) / F, vx = over(pxx, a, k - 1) / F - mx * mx;
    if (!(vx > 1e-12)) continue;
    const b = (over(pxy, a, k - 1) / F - mx * my) / vx;
    res[k] = y[k] - (my - b * mx + b * x[k]);
  }
  for (let t = s.first + F + W - 1; t < N; t++) {
    if (!s.has[t]) continue;
    let sum = 0; for (let k = t - W + 1; k <= t; k++) sum += res[k];
    const a = t - F + 1, my = over(py, a, t) / F, sd = Math.sqrt(Math.max(0, (over(pyy, a, t) - F * my * my) / (F - 1)));
    if (!Number.isFinite(sum) || !(sd > 0)) continue;
    const v = sum / (sd * Math.sqrt(W));
    value[t] = v; zone[t] = v >= level ? 1 : v <= -level ? 2 : 0;
  }
  return { value, zone };
});

/* FL62 Trade Flow · Ticket Size Ratio: the Rupiah per aggressive buy trade over the Rupiah per aggressive sell trade,
   each summed over the window first; no value where a count is missing or a side has no trade */
registerFlow('FL62', (c, p) => ({ value: eachTrade(c, K.W(p, 20), (s, a, t) => {
  const b = K.div(tsum(s, 'bv', a, t), tsum(s, 'bf', a, t)), q = K.div(tsum(s, 'sv', a, t), tsum(s, 'sf', a, t));
  return b === null || q === null ? null : K.div(b, q);
}) }));
