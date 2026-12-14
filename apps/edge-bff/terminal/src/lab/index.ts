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
import { DEFAULTS, DRAWINGS, F, SRC, def, ema, sma, srcOf, stdev, type Bars, type Drawing, type Num, type Params, type Seg, type Series } from '../calc/indicators';
import { above, flowKit as K, registerFlow, type FlowContext, type FlowParams } from '../calc/flow';

/* ---- I61 Alpha Bullish Price Structure: the user's Pine v6 "Nic - HH LL" (EXEC-ALPHA-INDICATORS; the user's "B": the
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
   1 Mixed, 2 Bullish). The Terminal's drawing (DRAWINGS, never an output) places the Pine's "Swing High" and "Swing Low"
   labels on the swing candles, with the class beside the word. */
DEFAULTS.alpha_price_structure = { smi_k_length: 14, smi_d_length: 5, smi_ema_length: 5, smi_threshold: 40 };
const PS_OUTS = ['break_high', 'swing_high', 'swing_low', 'high_class', 'low_class', 'structure'];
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
    if (upHi) { trackH = true; tH = B.H[t]; tHB = t }
    if (trackH && s !== null && s > th && B.H[t] > tH) { tH = B.H[t]; tHB = t }
    if (trackH && dnHi) {
      hc = lastSH === null ? hc : tH > lastSH ? 1 : 0;
      ev.highs.push({ bar: tHB, price: tH, cls: lastSH === null ? null : hc });
      lastSH = tH; trackH = false;
    }
    if (dnLo) { trackL = true; tL = B.L[t]; tLB = t }
    if (trackL && s !== null && s < -th && B.L[t] < tL) { tL = B.L[t]; tLB = t }
    if (trackL && upLo) {
      lc = lastSL === null ? lc : tL > lastSL ? 1 : 0;
      ev.lows.push({ bar: tLB, price: tL, cls: lastSL === null ? null : lc });
      lastSL = tL; trackL = false;
    }
    const brk = lastSH !== null && prevSH !== null && t > 0 && B.C[t] > lastSH && B.C[t - 1] <= prevSH ? 1 : 0;
    out.break_high[t] = s === null && !brk ? null : brk;
    out.swing_high[t] = lastSH; out.swing_low[t] = lastSL;
    out.high_class[t] = hc; out.low_class[t] = lc;
    out.structure[t] = hc === null || lc === null ? null : hc === 1 && lc === 1 ? 2 : hc === 0 && lc === 0 ? 0 : 1;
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

/* ---- I62 Alpha Block Money Anomaly: the user's Pine v6 "Nic - AHP Frequency Analyzer V2", ported as it is (the user's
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

/* FL53 Alpha Frequency Analyzer (the user: "bisa dikalkulate dulu baru nanti di indikator tersebut kita bisa tambahkan
   average line, rolling percentile"): FA, its average (SMA) and its rolling percentile line, each adjustable, and
   whether FA is above each line */
registerFlow('FL53', (c, p) => {
  const { fa } = faOf(c, p), average = sma(fa, K.int(p.avg, 20)), pctl = percentileLine(fa, Math.max(2, K.int(p.pct_window, 40)), Number(p.pct));
  return { fa, average, pctl, above_avg: flag(fa, average), above_pctl: flag(fa, pctl) };
});
/* FL54 Alpha Block Frequency Anomaly (the user's "B ... jadi saya bisa contrast"): I62's rules on FL53's FA and the same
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
  const C = list ? R.brokers.map((b, k) => list.includes(b) ? k : -1).filter(k => k >= 0) : null;
  if (!C || C.length) for (let t = 0; t < R.N; t++) if (R.has[t]) net[t] = K.cw(g, C, 'bl', t, t) - K.cw(g, C, 'sl', t, t);
  const pct = Number(p.top_pct), minLots = Number(p.min_lots);
  return { net, shown: bubbleShown(net, String(p.rule ?? 'relative'), pct >= 1 && pct <= 100 ? pct : 20, Math.max(2, K.int(p.lookback, 120)), Number.isFinite(minLots) && minLots >= 0 ? minLots : 100000) };
});

/* ==== EXEC-TERMINAL-MULTICHART (the user 2026-12-14: "go fase 0 dan 1 ... goal for now adalah BETA dulu"): the
   multi-chart Terminal, Sync across charts, Maximise and "Change interval", lab on the beta (app/grid/) ==== */
import '../app/grid';
