/* EXEC-CHART-PATTERNS: Cup and Handle and Inverted Cup and Handle (rule sheets MD 03 sections 5.7 and 5.8, adapted).
   Written for the side that breaks UP; core.ts runs it on the mirrored view for the inverted one.

   - Right lip: a confirmed swing high C. Left lip: the nearest earlier swing high A of the same scale that stands at
     C's level (not below it by more than lipTol of the depth); everything between them is below both lips. A cup is
     far longer than one swing, so the lips are not neighbours in the swing view: the swings between them are the cup.
   - Bottom B: the lowest low between the lips. Depth = the lower lip - B.
   - The cup is a bowl, not a spike: its bottom lies in the middle part of its length, and the closes fill at least
     minFill of the area between the lip level and the bottom (a V fills half; a spike and a slow recovery, or a slow
     fall and a spike, put the bottom at an edge).
   - There is an advance into the left lip (the lowest low of the trendLookback bars before A is at least
     minPriorAdvance depths below it).
   - Handle: the lowest low after the right lip so far (the running last low). It gives back at least minHandleDepth
     and at most maxHandleDepth of the cup's depth and lasts at most maxHandleRatio of the cup's bars.
   Breakout = a close above the right lip's high (level); target = that level + targetK x depth; invalidation = the
   handle's low.

   The user's galleries of 2026-12-15 (C1, and the two pictures the user drew over):
   - two names by the handle's LENGTH, which is what the user's answers follow (its depth does not separate them): a
     handle of at least namedHandleBars bars and namedHandleRatio of the cup's bars is a Cup and Handle; a shorter one
     is a Cup Breakout ("harga yang menembus resistance.. could also be used as a pattern"; "yang sekarang dibiarkan":
     what the engine found before is still found, under that name). Two drafts per cup, as the flag and the pennant;
   - the walls are read each against its own lip: nothing from the left lip to the bottom stands above the left lip,
     nothing from the bottom to the right lip above the right lip. (Read against the lower lip, the bars beside the
     higher lip always stood "above the lips": a cup whose right lip is the lower one was never found.)
   - one signal per cup BOTTOM and name: the first reading whose breakout is confirmed is the cup; a later right lip
     over the same bottom (the high the first breakout ran to) is the same cup again, a duplicate. A bottom may so
     give one Cup Breakout (the rim broken with a short handle) and one Cup and Handle (a handle formed, then broke).

   The user's gallery of 2026-12-15 (M1, the bowl alone: 17 a bowl, 5 not, 2 unsure):
   - the bowl is ROUND: a parabola through the closes from the rim to the right lip explains at least minBowlR2 of
     their variance and opens upwards (a W, an M or a spike and a shelf does not). It followed the user's answers; the
     fill and the bottom's place did not (accepted bowls fill 0.50 to 0.67, refused ones 0.57 to 0.66);
   - the cup starts at its RIM ("neckline mangkuk mulai dari tanda panah hitam"): when the left lip is the higher one,
     the last bar of the left wall that still reaches the right lip's level. Its length, fill, bottom's place and
     roundness are measured from there; the left lip stays the pivot the cup is named by.

   Gallery C2 and the user's "Tiga nama cup" (2026-12-15): three names by the handle's length. No handle to speak of
   (under namedHandleBars bars or namedHandleRatio of the cup) = Cup Breakout; a handle of namedHandleBars up to
   longHandleBars - 1 bars = Cup with a Short Handle ("handle terlalu pendek, but OK"); longHandleBars or more = Cup and
   Handle. Three drafts per cup with gates that exclude each other; one signal per bottom and name. */
import { check, type Cand, type Detector, type Draft } from './core.ts';
import { mean, num, position52w, ratio, squeeze, viewRsi } from './features.ts';

/* the cup is measured from its RIM: the last bar of the left wall that still reaches the right lip's level (the left
   lip itself when it is not the higher one) */
const parts = (c: Cand) => ({ A: c.pts[0], B: c.pts[1], C: c.pts[2], depth: c.data.depth, rim: c.data.rim, cupBars: c.pts[2].x - c.data.rim });

/** How round the bowl is: R2 of the least-squares parabola through y[0..n-1], 0 when the parabola opens downwards. */
export function bowlR2(y: ArrayLike<number>): number {
  const n = y.length;
  if(n < 4) return 0;
  let s1 = 0, s2 = 0, s3 = 0, s4 = 0, sy = 0, sty = 0, st2y = 0;
  const t = (i: number) => 2 * i / (n - 1) - 1;
  for(let i = 0; i < n; i++){ const x = t(i), x2 = x * x; s1 += x; s2 += x2; s3 += x2 * x; s4 += x2 * x2; sy += y[i]; sty += x * y[i]; st2y += x2 * y[i] }
  const M = [[n, s1, s2], [s1, s2, s3], [s2, s3, s4]], R = [sy, sty, st2y];
  const det = (m: number[][]) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const d0 = det(M);
  if(!(Math.abs(d0) > 0)) return 0;
  const b = [0, 1, 2].map(k => det(M.map((row, i) => row.map((v, j) => j === k ? R[i] : v))) / d0), avg = sy / n;
  let ssT = 0, ssR = 0;
  for(let i = 0; i < n; i++){ const x = t(i); ssT += (y[i] - avg) ** 2; ssR += (y[i] - (b[0] + b[1] * x + b[2] * x * x)) ** 2 }
  return ssT > 0 && b[2] > 0 ? Math.max(0, 1 - ssR / ssT) : 0;
}

export const cup: Detector = {
  family: 'cup',
  propose(env, v, sw, _t) {
    const k = env.config.cup, m = sw.length, out: ReturnType<Detector['propose']> = [];
    if(m < 3 || sw[m - 1].kind !== 'H') return out;
    const C = sw[m - 1], name = (i: number) => env.key(i) ?? String(i);
    for(let j = m - 3; j >= 0; j -= 2){
      const A = sw[j];
      if(C.index - A.index > k.maxCupBars) break;
      let bx = -1, bp = Infinity, innerL = -Infinity, innerR = -Infinity;
      for(let x = A.index + 1; x < C.index; x++) if(v.lo[x] < bp) { bp = v.lo[x]; bx = x }
      for(let x = A.index + 1; x < C.index; x++){ if(x <= bx && v.hi[x] > innerL) innerL = v.hi[x]; if(x >= bx && v.hi[x] > innerR) innerR = v.hi[x] }
      const lip = Math.min(A.price, C.price), depth = lip - bp;
      if(bx < 0 || !(depth > 0)) continue;
      if(A.price < C.price - k.lipTol * depth) continue;                  // below the right lip's level: part of the cup, look further back
      let rim = A.index;
      if(A.price > C.price) for(let x = bx; x > A.index; x--) if(v.hi[x] >= C.price) { rim = x; break }
      const anchors = [A.index, bx, C.index], a = num(env.atr[A.index]), bars = C.index - rim;
      if(a === null || !(a > 0)) { out.push({ refused: 'ATR not ready at the left lip', anchors }); break }
      let fill = 0, priorLow = Infinity;
      /* the fill is read on closes throughout: against the lowest CLOSE of the bowl, not the lowest low (a bottom
         that is one candle's wick made every close look shallow; the depth, the target and the bottom stay the low) */
      let lowClose = Infinity;
      for(let x = rim; x <= C.index; x++) lowClose = Math.min(lowClose, v.cl[x]);
      const fillDepth = lip - lowClose;
      if(!(fillDepth > 0)) continue;
      for(let x = rim; x <= C.index; x++) fill += Math.min(1, Math.max(0, (lip - v.cl[x]) / fillDepth));
      for(let x = Math.max(0, A.index - k.trendLookback); x < A.index; x++) priorLow = Math.min(priorLow, v.lo[x]);
      const pos = (bx - rim) / bars, round = bowlR2(v.cl.slice(rim, C.index + 1));
      const checks = [
        check('cup_bars', bars, '>=', k.minCupBars), check('depth_atr', depth / a, '>=', k.minDepthAtr),
        check('lips_alike', Math.abs(A.price - C.price) / depth, '<=', k.lipTol),
        check('inside_below_lips', Math.max(innerL - A.price, innerR - C.price) / depth, '<=', 0),
        check('bottom_not_at_left_edge', pos, '>=', k.minBottomPos), check('bottom_not_at_right_edge', pos, '<=', 1 - k.minBottomPos),
        check('cup_fill', fill / (bars + 1), '>=', k.minFill), check('bowl_round', round, '>=', k.minBowlR2),
        check('prior_advance', Number.isFinite(priorLow) ? (A.price - priorLow) / depth : 0, '>=', k.minPriorAdvance),
      ];
      const bad = checks.find(x => !x.pass);
      if(bad) out.push({ refused: bad.rule, anchors });
      else {
        for(const named of [2, 1, 0]){
        const type = (['cup_breakout', 'inverted_cup_breakout', 'cup_short_handle', 'inverted_cup_short_handle', 'cup_and_handle', 'inverted_cup_and_handle'] as const)[named * 2 + (v.d === 1 ? 0 : 1)];
        out.push({ id: `${type}:${name(A.index)}:${name(bx)}:${name(C.index)}`, type, anchorsKey: `${named}|${anchors.join('|')}`,
          pts: [{ role: 'lip_left', x: A.index, p: A.price, kind: 'H', knownAt: A.knownAt },
            /* the bottom is the lowest low between the lips: known as that once the right lip is a pivot */
            { role: 'bottom', x: bx, p: bp, kind: 'L', knownAt: C.knownAt }, { role: 'lip_right', x: C.index, p: C.price, kind: 'H', knownAt: C.knownAt }],
          runRole: 'handle_low', data: { depth, atrRef: a, fill: fill / (bars + 1), pos, prior: (A.price - priorLow) / depth, named, rim, round }, staticChecks: checks } satisfies Draft);
        }
      }
      break;                                                              // the nearest high at the right lip's level is the left lip
    }
    return out;
  },
  line: c => c.pts[2].p,
  gates(env, c, v, u) {
    const k = env.config.cup, { A, C, depth, cupBars } = parts(c);
    if(c.x4 < 0) return [check('handle', 0, '>=', 1)];
    let still = 0;
    for(let x = A.x; x <= u; x++) if(v.hi[x] === v.lo[x]) still++;
    const is = u - C.x >= k.namedHandleBars && (u - C.x) / cupBars >= k.namedHandleRatio, name = !is ? 0 : u - C.x >= k.longHandleBars ? 2 : 1;
    return [
      c.data.named === 2 ? check('handle_long_enough', name, '>=', 2) : c.data.named === 1 ? check('handle_is_short_handle', name === 1 ? 1 : 0, '>=', 1) : check('handle_is_short', name, '<=', 0),
      check('handle_depth_min', (C.p - c.p4) / depth, '>=', k.minHandleDepth),
      check('handle_depth', (C.p - c.p4) / depth, '<=', k.maxHandleDepth),
      check('handle_to_cup_bars', (u - C.x) / cupBars, '<=', k.maxHandleRatio),
      check('bars_without_range', still / (u - A.x + 1), '<=', env.config.maxStillShare),
    ];
  },
  over(env, c, _v, u) {
    const k = env.config.cup, { C, depth, cupBars } = parts(c);
    if((u - C.x) / cupBars > k.maxHandleRatio) return { how: 'expired', reason: 'handle too long' };
    if(c.x4 >= 0 && (C.p - c.p4) / depth > k.maxHandleDepth) return { how: 'failed', reason: 'handle too deep' };
    return null;
  },
  measure: c => ({ M: c.data.depth, I: c.x4 >= 0 ? c.p4 : c.pts[1].p }),
  lines(c, end) { const { C, rim } = parts(c); return [{ role: 'neckline', a: [rim, C.p], b: [end, C.p] }] },
  fingerprint(_env, c, v, f, ref) {
    const d = c.d, { A, B, C, depth, cupBars } = parts(c), confirmed = c.confirmedAt !== null, atrAtRef = num(f.atr[ref]);
    const lastBar = ref - (confirmed ? 1 : 0), third = Math.floor(cupBars / 3), rng = v.hi[ref] - v.lo[ref];
    let before = -Infinity;
    for(let x = Math.max(0, ref - 3); x < ref; x++) before = Math.max(before, v.cl[x]);
    /* the cup runs from its rim (cupBars is counted from it), and it has two sides (review 2026-12-17) */
    const rim: number = c.data.rim, sL = mean(rim, rim + third - 1, f.V), sR = mean(C.x - third + 1, C.x, f.V), sides = sL !== null && sR !== null ? (sL + sR) / 2 : null;
    return {
      depth_atr: depth / c.data.atrRef, depth_pct: depth / Math.abs(Math.min(A.p, C.p)), cup_bars: cupBars,
      lips_diff: (C.p - A.p) / depth, bottom_position: c.data.pos, cup_fill: c.data.fill, bowl_round: c.data.round, rim_after_left_lip: c.data.rim - A.x, prior_advance: c.data.prior,
      handle_depth: c.x4 >= 0 ? (C.p - c.p4) / depth : null, handle_bars: ref - C.x, handle_to_cup_bars: (ref - C.x) / cupBars,
      handle_low_age: c.x4 >= 0 ? ref - c.x4 : null,
      /* volume: the bottom third of the cup against its two sides, and the handle against the cup */
      volume_bottom_to_sides: third >= 1 ? ratio(mean(rim + third, C.x - third, f.V), sides) : null,
      volume_handle_to_cup: lastBar > C.x ? ratio(mean(C.x + 1, lastBar, f.V), mean(rim, C.x, f.V)) : null,
      rvol_at_ref: num(f.rvol[ref]), bb_width_ratio: ratio(num(f.bw[ref]), num(f.bw[B.x])), squeeze_at_ref: squeeze(f, ref),
      close_location_at_ref: rng > 0 ? (v.cl[ref] - v.lo[ref]) / rng : null,
      gap_atr_at_ref: ref > 0 && atrAtRef ? (v.op[ref] - v.cl[ref - 1]) / atrAtRef : null,
      breakout_distance_atr: confirmed && atrAtRef ? (v.cl[ref] - c.B) / atrAtRef : null,
      breakout_thrust_atr: confirmed && atrAtRef && ref >= 1 ? (v.cl[ref] - before) / atrAtRef : null,
      adx_at_ref: num(f.adx[ref]), rsi_at_ref: viewRsi(f, d, ref), position_52w: position52w(f, d, v.cl[ref], ref),
    };
  },
  group: c => `${c.pts[1].x}|${c.data.named}`,
  order: c => [c.firstSeen],
};
