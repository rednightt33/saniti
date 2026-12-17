/* EXEC-CHART-PATTERNS: the pole, shared by every pattern that starts with one (flag.ts: the channel flag; tightflag.ts:
   the tight flag; later the pennant). One search for its start and one set of figures, so that a pole means the same
   thing in each. Written for the side that breaks UP (core.ts mirrors). */
import { check, type Cand, type Env, type Point, type View } from './core.ts';
import { maxOver, mean, num, position52w, ratio, squeeze, viewPctb, viewRsi, type Feats } from './features.ts';
import type { Pivot } from './pivots.ts';
import type { Check } from './types.ts';

export interface Pole { l0: Pivot; h1: Pivot; P: number; poleBars: number; atrRef: number; eff: number; skips: number; prior: number; checks: Check[];
  /** 1 = found by the band finder (bandPole below), 0 = by the swings */
  band: 0 | 1 }
/** The move against the pole just before it, in poles: the highest high of the bars before the pole's start (twice the
    pole's bars, at least priorMoveBars) above that start. Above 1 the "pole" only wins back part of a larger fall: it
    is that fall's own correction (the other side's flag), not a pole (the user 2026-12-15, the pole gallery:
    "banyak yang harusnya flag tapi di considered tiang"). */
export function priorMove(v: View, l0x: number, l0p: number, poleBars: number, P: number, minBars: number): number {
  let top = -Infinity;
  for(let x = Math.max(0, l0x - Math.max(minBars, 2 * poleBars)); x < l0x; x++) top = Math.max(top, v.hi[x]);
  return top === -Infinity ? 0 : Math.max(0, top - l0p) / P;
}
/** The pole that ends at the swing high `sw[hi]`: it starts at the swing low before it, or further back over at most
    maxPoleSkips shallow pauses of the same scale (a pause is shallow up to maxPolePause of the pole so far). Its three
    checks (height in ATR, bars, efficiency) are returned, passed or not. */

export function findPole(env: Env, v: View, sw: Pivot[], hi: number): Pole | { refused: string; l0: Pivot } {
  const swing = swingPole(env, v, sw, hi);
  if(!('refused' in swing) && swing.checks.every(c => c.pass)) return swing;
  const band = bandPole(env, v, sw, hi);
  return band && band.checks.every(c => c.pass) ? band : swing;
}
/** How a pole's figures are measured from its two ends (one place, for both finders). */
function measure(env: Env, v: View, l0: Pivot, h1: Pivot, skips: number, band: 0 | 1, minAtr: number, more: Check[]): Pole | { refused: string; l0: Pivot } {
  const { config, atr } = env, P = h1.price - l0.price, poleBars = h1.index - l0.index, a = num(atr[l0.index]);
  if(!(P > 0) || poleBars < 1) return { refused: 'no pole', l0 };
  if(a === null || !(a > 0)) return { refused: 'ATR not ready at the pole start', l0 };
  let path = 0;
  for(let x = l0.index + 1; x <= h1.index; x++) path += Math.abs(v.cl[x] - v.cl[x - 1]);
  const eff = path > 0 ? Math.abs(v.cl[h1.index] - v.cl[l0.index]) / path : 0;
  const prior = priorMove(v, l0.index, l0.price, poleBars, P, config.priorMoveBars);
  return { l0, h1, P, poleBars, atrRef: a, eff, skips, prior, band, checks: [
    check('pole_atr', P / a, '>=', minAtr), check('pole_bars', poleBars, '<=', config.maxPoleBars), check('pole_efficiency', eff, '>=', config.minPoleEff),
    check('pole_is_not_a_correction', prior, '<=', config.maxPriorMove), ...more] };
}
/** The second finder (the user 2026-12-15, CP28: "Bollinger bukan menjadi syarat, tapi semacam tools tambahan untuk
    mendeteksi potensial yang mungkin saat ini terlewat"; CP30 "Ya bangun dulu saja"): a move that rides its Bollinger
    band. Asked only where the swings give no pole that passes. It ends at the same swing high; the closes outside the
    band on the pole's side (%B above 1 in the view) run up to that high or the bar before it, each at most maxGap bars
    after the one before, at least minCloses of them; it starts at the lowest low of the startBack bars before the first
    such close (no bar there reaching the pole's end). Its own floor of size (such a move is smaller: the gallery B1's
    accepted ones ran from 2.6 ATR); the other pole checks are the swing pole's. Bars up to the pole's end only. */
function bandPole(env: Env, v: View, sw: Pivot[], hi: number): Pole | null {
  const k = env.config.bandPole, h1 = sw[hi];
  if(!k || !env.pctb) return null;
  const out = (x: number) => { const w = num(env.pctb![x]); return w !== null && (v.d === 1 ? w : 1 - w) > 1 };
  let first = -1, closes = 0;
  for(let x = h1.index, last = h1.index + 1; x >= 0 && last - x <= k.maxGap; x--) if(out(x)){ first = last = x; closes++ }
  if(closes < 1) return null;                                             // the last such close is the pole's end or the bar before it
  /* the start is no swing point: it is known when the pole's end is (review 2026-12-17: it carried the knownAt of the
     swing low before it, a bar before its own) */
  let l0: Pivot = { ...h1, kind: 'L', index: first, price: v.lo[first] };
  for(let x = first - 1, from = Math.max(0, first - k.startBack); x >= from; x--){
    if(v.hi[x] >= h1.price) break;
    if(v.lo[x] < l0.price) l0 = { ...l0, index: x, price: v.lo[x] };
  }
  const pole = measure(env, v, l0, h1, 0, 1, k.minAtr, [check('band_closes', closes, '>=', k.minCloses)]);
  return 'refused' in pole ? null : pole;
}
function swingPole(env: Env, v: View, sw: Pivot[], hi: number): Pole | { refused: string; l0: Pivot } {
  const { config } = env, h1 = sw[hi];
  let s = hi - 1;
  for(let k = 0; k < config.maxPoleSkips && s - 2 >= 0; k++){             // skip shallow pauses of the pole
    const lower = sw[s - 2], pauseHigh = sw[s - 1];
    if(!(lower.price < sw[s].price && pauseHigh.price < h1.price)) break;
    if(pauseHigh.price - sw[s].price > config.maxPolePause * (h1.price - lower.price)) break;
    if(h1.index - lower.index > config.maxPoleBars) break;
    s -= 2;
  }
  /* the pole starts where the move began: a lower low in the startBack bars before that swing low, with no high at
     the pole's end between, is its start (the user's gallery S1 of 2026-12-15: where such a low stood, the engine's
     start was "the last leg" and the lower low was chosen, 5 of 5). Bars before the pole's end only. */
  let l0 = sw[s];
  for(let x = l0.index - 1, from = Math.max(0, sw[s].index - config.poleStartBack); x >= from; x--){
    if(v.hi[x] >= h1.price) break;
    if(v.lo[x] < l0.price) l0 = { ...sw[s], index: x, price: v.lo[x] };
  }
  const near = measure(env, v, l0, h1, (hi - 1 - s) / 2, 0, config.minPoleAtr, []);
  if(!config.poleStartFar) return near;
  /* the start of the whole move (the user's gallery S2 of 2026-12-16, 24 poles and legs): the furthest lower low before
     that start, no high at the pole's end between, from which the move still runs with the pole's least efficiency
     and within the pole's most bars. Where the whole pole stayed within maxPoleBars this start was chosen in 9 of 11
     pictures; a longer one kept the nearer start in 8 of 8; a far low reached only by an uneven move was refused in 4
     of 6. The far pole stands when it passes every pole check; else the nearer one does. */
  let best = l0.price, far = -1, path = 0;
  for(let x = l0.index + 1; x <= h1.index; x++) path += Math.abs(v.cl[x] - v.cl[x - 1]);
  for(let x = l0.index - 1; x >= 0 && h1.index - x <= config.maxPoleBars; x--){
    if(v.hi[x] >= h1.price) break;
    path += Math.abs(v.cl[x + 1] - v.cl[x]);
    if(v.lo[x] < best){ best = v.lo[x]; if(path > 0 && Math.abs(v.cl[h1.index] - v.cl[x]) / path >= config.minPoleEff) far = x }
  }
  if(far < 0) return near;
  const pole = measure(env, v, { ...sw[s], index: far, price: v.lo[far] }, h1, (hi - 1 - s) / 2, 0, config.minPoleAtr, []);
  return !('refused' in pole) && pole.checks.every(c => c.pass) ? pole : near;
}

/** How each indicator moves through the three phases of a pole pattern (the user 2026-12-14, a table of what a textbook
    flag is expected to show: ADX, +DI, -DI, EMA slope, ROC, RSI, SMI, MACD histogram, BB width, ATR%, relative volume
    rising in the pole, easing in the flag, rising again at the breakout). Per series three changes: over the pole
    (pole end - pole start), over the consolidation (its last bar before the breakout - pole end) and on the breakout
    bar (that bar - the bar before; null before a breakout). Seen from the pole's side: for a bearish pattern +DI and
    -DI change places and the signed series change sign. Recorded, gating nothing; bars up to `ref` only. */
export const PHASE_SERIES: Record<string, (f: Feats, d: 1 | -1, x: number, atrRef: number) => number | null> = {
  adx: (f, _d, x) => num(f.adx[x]), adx7: (f, _d, x) => num(f.adx7[x]),
  di_plus: (f, d, x) => num((d === 1 ? f.plusDi : f.minusDi)[x]), di_minus: (f, d, x) => num((d === 1 ? f.minusDi : f.plusDi)[x]),
  ema_slope: (f, d, x, a) => { const p = num(f.ema20[x]), q = x >= 3 ? num(f.ema20[x - 3]) : null; return p !== null && q !== null ? d * (p - q) / 3 / a : null },
  roc: (f, d, x) => { const w = num(f.roc[x]); return w === null ? null : d * w },
  rsi: (f, d, x) => viewRsi(f, d, x),
  smi: (f, d, x) => { const w = num(f.tsi[x]); return w === null ? null : d * w },
  macd_hist: (f, d, x, a) => { const w = num(f.macdH[x]); return w === null ? null : d * w / a },
  bb_width: (f, _d, x) => num(f.bw[x]), atr_pct: (f, _d, x) => num(f.natr[x]), rvol: (f, _d, x) => num(f.rvol[x]),
};
export function phaseChanges(c: Cand, f: Feats, ref: number, l0: Point, h1: Point): Record<string, number | null> {
  const confirmed = c.confirmedAt !== null, end = confirmed ? ref - 1 : ref, out: Record<string, number | null> = {};
  for(const [name, g] of Object.entries(PHASE_SERIES)){
    const at = (x: number) => g(f, c.d, x, c.data.atrRef), a = at(l0.x), b = at(h1.x), e = end > h1.x ? at(end) : null, r = confirmed ? at(ref) : null;
    out[`${name}_pole_change`] = a !== null && b !== null ? b - a : null;
    out[`${name}_flag_change`] = b !== null && e !== null ? e - b : null;
    out[`${name}_breakout_change`] = e !== null && r !== null ? r - e : null;
  }
  return out;
}

/** The figures of a pole and of what follows it up to `ref` (the breakout bar, or the last bar read): the pole itself,
    how far the consolidation stands against it, and the indicators around both. `low` is the consolidation's lowest
    low so far. Each reads bars up to `ref` only; recorded, gating nothing. */
export function poleFingerprint(c: Cand, v: View, f: Feats, ref: number, l0: Point, h1: Point, low: number | null): Record<string, number | null> {
  const d = c.d, { P, poleBars, atrRef, eff } = c.data, confirmed = c.confirmedAt !== null, atrAtRef = num(f.atr[ref]);
  const volPole = mean(l0.x + 1, h1.x, f.V), volCons = mean(h1.x + 1, Math.max(h1.x + 1, ref - (confirmed ? 1 : 0)), f.V);
  const half = Math.floor((ref - h1.x) / 2);
  const e50 = num(f.ema50[l0.x]), e50b = l0.x >= 10 ? num(f.ema50[l0.x - 10]) : null, rng = v.hi[ref] - v.lo[ref];
  let prior = 0, gap = 0, stillPole = 0, before = -Infinity;
  for(let a = Math.max(0, l0.x - 60); a + poleBars <= l0.x - 1; a++){     // the largest move of the pole's length in the 60 bars before it
    let hi = -Infinity, lo = Infinity;
    for(let x = a; x <= a + poleBars; x++){ if(v.hi[x] > hi) hi = v.hi[x]; if(v.lo[x] < lo) lo = v.lo[x] }
    if(hi - lo > prior) prior = hi - lo;
  }
  for(let x = l0.x; x <= h1.x; x++){
    if(v.hi[x] === v.lo[x]) stillPole++;
    if(x > l0.x) gap = Math.max(gap, Math.abs(v.op[x] - v.cl[x - 1]));
  }
  for(let x = Math.max(0, ref - 3); x < ref; x++) before = Math.max(before, v.cl[x]);
  const wick = (Math.min(v.op[l0.x], v.cl[l0.x]) - v.lo[l0.x]) + (v.hi[h1.x] - Math.max(v.op[h1.x], v.cl[h1.x]));
  /* how straight the pole is: R squared of its closes against time (1 = a straight line) */
  let r2: number | null = null;
  if(poleBars >= 2){
    const n = poleBars + 1; let sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0;
    for(let x = l0.x; x <= h1.x; x++){ const k = x - l0.x, y = v.cl[x]; sx += k; sy += y; sxx += k * k; sxy += k * y; syy += y * y }
    const vx = sxx - sx * sx / n, vy = syy - sy * sy / n, cov = sxy - sx * sy / n;
    r2 = vx > 0 && vy > 0 ? cov * cov / (vx * vy) : null;
  }
  return {
    pole_atr: P / atrRef, pole_pct: P / Math.abs(l0.p), pole_bars: poleBars, pole_efficiency: eff,
    /* steepness (the user 2026-12-14): a chart's angle in degrees depends on its zoom, so the pole's slope is kept in
       units that do not: ATR per bar (pole_speed), percent per bar, and pole_speed as an angle on the convention that
       one ATR per bar is 45 degrees */
    pole_speed: P / atrRef / poleBars, pole_pct_per_bar: P / Math.abs(l0.p) / poleBars, pole_angle_deg: Math.atan(P / atrRef / poleBars) * 180 / Math.PI, pole_r2: r2,
    pole_prior_move: c.data.prior ?? null, pole_from_band: c.data.band ?? 0, pole_wick_share: wick / P, pole_prominence: prior > 0 ? P / prior : null, pole_skips: c.data.skips, pole_gap_share: gap / P, pole_still_bars: stillPole,
    /* the consolidation against the pole: its length, and how much of the pole it gives back */
    consolidation_bars: ref - h1.x, duration_ratio: (ref - h1.x) / poleBars, rollback: low === null ? null : (h1.p - low) / P,
    bb_pctb_pole_max: maxOver(l0.x, h1.x, x => viewPctb(f, d, x)), bb_pctb_pole_end: viewPctb(f, d, h1.x),
    bb_width_ratio: ratio(num(f.bw[ref]), num(f.bw[h1.x])), squeeze_at_ref: squeeze(f, ref),
    volume_consolidation_to_pole: ratio(volCons, volPole),
    volume_late_to_early: half >= 1 ? ratio(mean(h1.x + half + 1, ref - (confirmed ? 1 : 0), f.V), mean(h1.x + 1, h1.x + half, f.V)) : null,
    rvol_at_ref: num(f.rvol[ref]), close_location_at_ref: rng > 0 ? (v.cl[ref] - v.lo[ref]) / rng : null,
    gap_atr_at_ref: ref > 0 && atrAtRef ? (v.op[ref] - v.cl[ref - 1]) / atrAtRef : null,
    breakout_distance_atr: confirmed && atrAtRef ? (v.cl[ref] - c.B) / atrAtRef : null,
    breakout_thrust_atr: confirmed && atrAtRef && ref >= 1 ? (v.cl[ref] - before) / atrAtRef : null,
    /* the breakout bar itself (the user 2026-12-15: "breakout dari flagnya juga mesti di capture in terms of fingerprint.
       Not just the pole"): its range in ATR, the share of that range that is body in the breakout's direction, its
       volume against the pole's average, and where its close stands against the pole's top (in poles; above 0 = a new
       high). With rvol, close location, gap, distance and thrust above, and each series' `_breakout_change` below */
    breakout_range_atr: confirmed && atrAtRef ? rng / atrAtRef : null,
    breakout_body_share: confirmed && rng > 0 ? (v.cl[ref] - v.op[ref]) / rng : null,
    breakout_volume_to_pole: confirmed ? ratio(num(f.V[ref]), volPole) : null,
    breakout_close_vs_pole_top: confirmed ? (v.cl[ref] - h1.p) / P : null,
    trend_vs_ema50_atr: e50 !== null ? d * ((d * l0.p) - e50) / atrRef : null,
    ema50_slope_atr: e50 !== null && e50b !== null ? d * (e50 - e50b) / atrRef : null,
    /* seen from the pole's side, as the %B figures are: RSI and the place in the 52-week range read 100 - x and 1 - x for
       a bearish pattern. ADX is the formula's own (it is not symmetric under a mirror of the prices); the short one
       (length 7) is the one that moves while a pole forms */
    adx_pole_end: num(f.adx[h1.x]), rsi_pole_end: viewRsi(f, d, h1.x),
    adx7_pole_end: num(f.adx7[h1.x]), adx7_rise_over_pole: num(f.adx7[h1.x]) !== null && num(f.adx7[l0.x]) !== null ? (f.adx7[h1.x] as number) - (f.adx7[l0.x] as number) : null,
    position_52w: position52w(f, d, v.cl[ref], ref),
    last_low_age: c.x4 >= 0 ? ref - c.x4 : null, last_low_stood: c.x4 >= 0 ? (ref - c.x4 >= c.scale ? 1 : 0) : null,
    ...phaseChanges(c, f, ref, l0, h1),
  };
}
