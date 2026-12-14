/* EXEC-CHART-PATTERNS: Bullish Flag and Bearish Flag (rule sheets MD 03 sections 5.12 and 5.13, adapted). Written for
   the side that breaks up; core.ts runs it on the mirrored view for the bearish one.
   A flag is a pole and a channel: swing low L0, swing high H1 (the pole L0-H1), then swing low L2 and swing high H3 (four
   confirmed pivots of one scale), then the last low L4 = the lowest low after H3 so far (core.ts). The upper line runs
   through H1 and H3 (the breakout line), the lower through L2 and L4. The pole's start may skip a few shallow pauses of
   the same scale (maxPoleSkips, maxPolePause). Target = the line at the breakout bar + targetK x pole; invalidation =
   the channel's lowest low. One signal per pole end; a later consolidation on a pole that runs on through an earlier
   flag is its own pattern (review R12). */
import { check, type Cand, type Detector, type Draft } from './core.ts';
import { maxOver, mean, num, position52w, ratio, squeeze, viewPctb, viewRsi } from './features.ts';

const geom = (c: Cand) => {
  const [l0, h1, l2, h3] = c.pts, mU = (h3.p - h1.p) / (h3.x - h1.x), mD = c.x4 >= 0 ? (c.p4 - l2.p) / (c.x4 - l2.x) : 0;
  return { l0, h1, l2, h3, mU, mD, P: c.data.P, lineU: (x: number) => h1.p + mU * (x - h1.x), lineD: (x: number) => l2.p + mD * (x - l2.x) };
};

export const flag: Detector = {
  family: 'flag',
  propose(env, v, sw, t) {
    const { config, atr, key } = env, m = sw.length;
    if(m < 4 || sw[m - 1].kind !== 'H') return [];
    const h3 = sw[m - 1], l2 = sw[m - 2], h1 = sw[m - 3];
    let s = m - 4;
    for(let k = 0; k < config.maxPoleSkips && s - 2 >= 0; k++){           // skip shallow pauses of the pole
      const lower = sw[s - 2], pauseHigh = sw[s - 1];
      if(!(lower.price < sw[s].price && pauseHigh.price < h1.price)) break;
      if(pauseHigh.price - sw[s].price > config.maxPolePause * (h1.price - lower.price)) break;
      if(h1.index - lower.index > config.maxPoleBars) break;
      s -= 2;
    }
    const l0 = sw[s], anchors = [l0.index, h1.index, l2.index, h3.index];
    const P = h1.price - l0.price, poleBars = h1.index - l0.index, a = num(atr[l0.index]);
    if(!(P > 0) || poleBars < 1) return [{ refused: 'no pole', anchors }];
    if(a === null || !(a > 0)) return [{ refused: 'ATR not ready at the pole start', anchors }];
    let path = 0;
    for(let x = l0.index + 1; x <= h1.index; x++) path += Math.abs(v.cl[x] - v.cl[x - 1]);
    const eff = path > 0 ? Math.abs(v.cl[h1.index] - v.cl[l0.index]) / path : 0;
    let top = -Infinity, bottom = Infinity;
    for(let x = l0.index; x <= h3.index; x++) if(x !== h1.index) top = Math.max(top, v.hi[x]);
    for(let x = h1.index; x <= h3.index; x++) if(x !== l2.index) bottom = Math.min(bottom, v.lo[x]);
    const staticChecks = [
      check('pole_atr', P / a, '>=', config.minPoleAtr), check('pole_bars', poleBars, '<=', config.maxPoleBars),
      check('pole_efficiency', eff, '>=', config.minPoleEff),
      check('pole_top_is_extreme', (top - h1.price) / P, '<=', 0), check('first_low_is_extreme', (l2.price - bottom) / P, '<=', 0),
      check('pole_rollback_at_first_low', (h1.price - l2.price) / P, '<=', config.maxRollback),
    ];
    const bad = staticChecks.find(x => !x.pass);
    if(bad) return [{ refused: bad.rule, anchors }];
    const name = (i: number) => key(i) ?? String(i), type = v.d === 1 ? 'bullish_flag' as const : 'bearish_flag' as const;
    const draft: Draft = {
      id: `${type}:${name(h1.index)}:${name(l2.index)}:${name(h3.index)}`, type, anchorsKey: `${h1.index}|${l2.index}|${h3.index}`,
      pts: [{ role: 'pole_start', x: l0.index, p: l0.price, kind: 'L', knownAt: l0.knownAt }, { role: 'pole_end', x: h1.index, p: h1.price, kind: 'H', knownAt: h1.knownAt },
        { role: 'channel_low_1', x: l2.index, p: l2.price, kind: 'L', knownAt: l2.knownAt }, { role: 'channel_high_2', x: h3.index, p: h3.price, kind: 'H', knownAt: h3.knownAt }],
      runRole: 'channel_low_2', data: { P, poleBars, atrRef: a, eff, skips: (m - 4 - s) / 2 }, staticChecks,
    };
    void t;
    return [draft];
  },
  line: (c, x) => geom(c).lineU(x),
  gates(env, c, v, u) {
    const { config } = env, { l0, h1, l2, h3, mU, mD, P, lineU, lineD } = geom(c);
    const wRef = lineU(l2.x) - l2.p, wEnd = lineU(u) - lineD(u), span = c.x4 - h1.x;
    const upperDrift = mU * span / P, lowerDrift = mD * span / P;
    let below = 0, above = 0, still = 0;
    for(let x = l0.x; x <= u; x++) if(v.hi[x] === v.lo[x]) still++;
    const tol = config.containTol * wRef;
    for(let x = l2.x; x <= u; x++) if(v.cl[x] < lineD(x) - tol) below++;
    for(let x = h1.x + 1; x < h3.x; x++) if(v.cl[x] > lineU(x) + tol) above++;
    return [
      check('channel_width_positive', wRef / P, '>', 0),
      check('channel_open_at_last_bar', wEnd / P, '>', 0),
      check('rollback', (h1.p - Math.min(l2.p, c.p4)) / P, '<=', config.maxRollback),
      check('width_to_pole', wRef / P, '<=', config.maxWidthRatio),
      check('lower_drift', lowerDrift, '<=', config.flatTol),
      ...(config.requireDrift ? [check('drift_against_pole', Math.min(upperDrift, lowerDrift), '<', 0)] : []),
      check('parallel', wRef > 0 ? Math.abs(mU - mD) * span / wRef : Infinity, '<=', config.parallelTol),
      check('last_leg', wRef > 0 ? (h3.p - c.p4) / wRef : 0, '>=', config.minLastLeg),
      check('closes_below_lower_line', below, '<=', 0),
      check('closes_above_upper_line', above, '<=', 0),
      check('bars_without_range', still / (u - l0.x + 1), '<=', config.maxStillShare),
    ];
  },
  over(env, c, _v, u) {
    const { config } = env, { h1, l2, P } = geom(c), consol = u - h1.x;
    if(consol > config.maxConsolBars || consol > config.maxDurationRatio * c.data.poleBars) return { how: 'expired', reason: 'correction too long' };
    if(c.x4 >= 0 && (h1.p - Math.min(l2.p, c.p4)) / P > config.maxRollback) return { how: 'failed', reason: 'rollback beyond the limit' };
    return null;
  },
  measure: c => ({ M: c.data.P, I: Math.min(c.pts[2].p, c.p4) }),
  lines(c, end) {
    const { l0, h1, lineU, lineD } = geom(c);
    return [{ role: 'pole', a: [l0.x, l0.p], b: [h1.x, h1.p] }, { role: 'upper', a: [h1.x, h1.p], b: [end, lineU(end)] }, { role: 'lower', a: [h1.x, lineD(h1.x)], b: [end, lineD(end)] }];
  },
  fingerprint(_env, c, v, f, ref) {
    const d = c.d, { l0, h1, l2, h3, mU, mD, P, lineU } = geom(c), { poleBars, atrRef, eff } = c.data, confirmed = c.confirmedAt !== null;
    const wRef = lineU(l2.x) - l2.p, span = Math.max(1, c.x4 - h1.x), atrAtRef = num(f.atr[ref]);
    const volPole = mean(l0.x + 1, h1.x, f.V), volCons = mean(h1.x + 1, Math.max(h1.x + 1, ref - (confirmed ? 1 : 0)), f.V);
    const half = Math.floor((ref - h1.x) / 2);
    const e50 = num(f.ema50[l0.x]), e50b = l0.x >= 10 ? num(f.ema50[l0.x - 10]) : null, rng = v.hi[ref] - v.lo[ref];
    /* the figures round 1 asked for (reports/round1_calibration_analysis.md, section 2.3): recorded, gating nothing.
       Each reads bars up to `ref` only */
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
      consolidation_bars: ref - h1.x, duration_ratio: (ref - h1.x) / poleBars,
      rollback: (h1.p - Math.min(l2.p, c.p4)) / P, width_to_pole: wRef / P,
      upper_drift: mU * span / P, lower_drift: mD * span / P, parallel: wRef > 0 ? Math.abs(mU - mD) * span / wRef : null,
      last_leg: wRef > 0 ? (h3.p - c.p4) / wRef : null,
      bb_pctb_pole_max: maxOver(l0.x, h1.x, x => viewPctb(f, d, x)), bb_pctb_pole_end: viewPctb(f, d, h1.x),
      bb_width_ratio: ratio(num(f.bw[ref]), num(f.bw[h1.x])),
      squeeze_at_ref: squeeze(f, ref),
      volume_consolidation_to_pole: ratio(volCons, volPole),
      volume_late_to_early: half >= 1 ? ratio(mean(h1.x + half + 1, ref - (confirmed ? 1 : 0), f.V), mean(h1.x + 1, h1.x + half, f.V)) : null,
      rvol_at_ref: num(f.rvol[ref]), close_location_at_ref: rng > 0 ? (v.cl[ref] - v.lo[ref]) / rng : null,
      gap_atr_at_ref: ref > 0 && atrAtRef ? (v.op[ref] - v.cl[ref - 1]) / atrAtRef : null,
      breakout_distance_atr: confirmed && atrAtRef ? (v.cl[ref] - c.B) / atrAtRef : null,
      trend_vs_ema50_atr: e50 !== null ? d * ((d * l0.p) - e50) / atrRef : null,
      ema50_slope_atr: e50 !== null && e50b !== null ? d * (e50 - e50b) / atrRef : null,
      /* seen from the pole's side, as the %B figures are: RSI and the place in the 52-week range read 100 - x and 1 - x for
         a bearish flag. ADX is the formula's own (it is not symmetric under a mirror of the prices) */
      adx_pole_end: num(f.adx[h1.x]), rsi_pole_end: viewRsi(f, d, h1.x),
      adx7_pole_end: num(f.adx7[h1.x]), adx7_rise_over_pole: num(f.adx7[h1.x]) !== null && num(f.adx7[l0.x]) !== null ? (f.adx7[h1.x] as number) - (f.adx7[l0.x] as number) : null,
      position_52w: position52w(f, d, v.cl[ref], ref),
      /* + converging, - diverging: `parallel` with its sign (the shape that tells a flag from a pennant or a wedge) */
      convergence: wRef > 0 && c.x4 >= 0 ? (mD - mU) * (c.x4 - h1.x) / wRef : null,
      last_low_age: c.x4 >= 0 ? ref - c.x4 : null, last_low_stood: c.x4 >= 0 ? (ref - c.x4 >= c.scale ? 1 : 0) : null,
      breakout_thrust_atr: confirmed && atrAtRef && ref >= 1 ? (v.cl[ref] - before) / atrAtRef : null,
      /* steepness (the user 2026-12-14): a chart's angle in degrees depends on its zoom, so the pole's slope is kept in
         units that do not: ATR per bar (pole_speed), percent per bar, and pole_speed as an angle on the convention that
         one ATR per bar is 45 degrees. How far the flag stands against the pole is rollback (depth), width_to_pole
         (width) and duration_ratio (time) above */
      pole_pct_per_bar: P / Math.abs(l0.p) / poleBars, pole_angle_deg: Math.atan(P / atrRef / poleBars) * 180 / Math.PI, pole_r2: r2,
      pole_speed: P / atrRef / poleBars, pole_wick_share: wick / P, pole_prominence: prior > 0 ? P / prior : null,
      pole_skips: c.data.skips, pole_gap_share: gap / P, pole_still_bars: stillPole,
      upper_anchor_span_share: ref > h1.x ? (h3.x - h1.x) / (ref - h1.x) : null,
      lower_anchor_span_share: ref > h1.x && c.x4 >= 0 ? (c.x4 - l2.x) / (ref - h1.x) : null,
    };
  },
  group: c => String(c.pts[1].x),
  order: c => [c.firstSeen, c.pts[3].x],
};
