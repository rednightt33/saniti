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
     give one Cup Breakout (the rim broken with a short handle) and one Cup and Handle (a handle formed, then broke). */
import { check, type Cand, type Detector, type Draft } from './core.ts';
import { mean, num, position52w, ratio, squeeze, viewRsi } from './features.ts';

const parts = (c: Cand) => ({ A: c.pts[0], B: c.pts[1], C: c.pts[2], depth: c.data.depth, cupBars: c.pts[2].x - c.pts[0].x });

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
      const anchors = [A.index, bx, C.index], a = num(env.atr[A.index]), bars = C.index - A.index;
      if(a === null || !(a > 0)) { out.push({ refused: 'ATR not ready at the left lip', anchors }); break }
      let fill = 0, priorLow = Infinity;
      for(let x = A.index; x <= C.index; x++) fill += Math.min(1, Math.max(0, (lip - v.cl[x]) / depth));
      for(let x = Math.max(0, A.index - k.trendLookback); x < A.index; x++) priorLow = Math.min(priorLow, v.lo[x]);
      const pos = (bx - A.index) / bars;
      const checks = [
        check('cup_bars', bars, '>=', k.minCupBars), check('depth_atr', depth / a, '>=', k.minDepthAtr),
        check('lips_alike', Math.abs(A.price - C.price) / depth, '<=', k.lipTol),
        check('inside_below_lips', Math.max(innerL - A.price, innerR - C.price) / depth, '<=', 0),
        check('bottom_not_at_left_edge', pos, '>=', k.minBottomPos), check('bottom_not_at_right_edge', pos, '<=', 1 - k.minBottomPos),
        check('cup_fill', fill / (bars + 1), '>=', k.minFill),
        check('prior_advance', Number.isFinite(priorLow) ? (A.price - priorLow) / depth : 0, '>=', k.minPriorAdvance),
      ];
      const bad = checks.find(x => !x.pass);
      if(bad) out.push({ refused: bad.rule, anchors });
      else {
        for(const named of [1, 0]){
        const type = (['cup_breakout', 'inverted_cup_breakout', 'cup_and_handle', 'inverted_cup_and_handle'] as const)[named * 2 + (v.d === 1 ? 0 : 1)];
        out.push({ id: `${type}:${name(A.index)}:${name(bx)}:${name(C.index)}`, type, anchorsKey: `${named}|${anchors.join('|')}`,
          pts: [{ role: 'lip_left', x: A.index, p: A.price, kind: 'H', knownAt: A.knownAt },
            /* the bottom is the lowest low between the lips: known as that once the right lip is a pivot */
            { role: 'bottom', x: bx, p: bp, kind: 'L', knownAt: C.knownAt }, { role: 'lip_right', x: C.index, p: C.price, kind: 'H', knownAt: C.knownAt }],
          runRole: 'handle_low', data: { depth, atrRef: a, fill: fill / (bars + 1), pos, prior: (A.price - priorLow) / depth, named }, staticChecks: checks } satisfies Draft);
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
    const long = u - C.x >= k.namedHandleBars && (u - C.x) / cupBars >= k.namedHandleRatio;
    return [
      c.data.named === 1 ? check('handle_long_enough', long ? 1 : 0, '>=', 1) : check('handle_is_short', long ? 1 : 0, '<=', 0),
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
  lines(c, end) { const { A, C } = parts(c); return [{ role: 'neckline', a: [A.x, C.p], b: [end, C.p] }] },
  fingerprint(_env, c, v, f, ref) {
    const d = c.d, { A, B, C, depth, cupBars } = parts(c), confirmed = c.confirmedAt !== null, atrAtRef = num(f.atr[ref]);
    const lastBar = ref - (confirmed ? 1 : 0), third = Math.floor(cupBars / 3), rng = v.hi[ref] - v.lo[ref];
    let before = -Infinity;
    for(let x = Math.max(0, ref - 3); x < ref; x++) before = Math.max(before, v.cl[x]);
    return {
      depth_atr: depth / c.data.atrRef, depth_pct: depth / Math.abs(Math.min(A.p, C.p)), cup_bars: cupBars,
      lips_diff: (C.p - A.p) / depth, bottom_position: c.data.pos, cup_fill: c.data.fill, prior_advance: c.data.prior,
      handle_depth: c.x4 >= 0 ? (C.p - c.p4) / depth : null, handle_bars: ref - C.x, handle_to_cup_bars: (ref - C.x) / cupBars,
      handle_low_age: c.x4 >= 0 ? ref - c.x4 : null,
      /* volume: the bottom third of the cup against its two sides, and the handle against the cup */
      volume_bottom_to_sides: third >= 1 ? ratio(mean(A.x + third, C.x - third, f.V), mean(A.x, A.x + third - 1, f.V)) : null,
      volume_handle_to_cup: lastBar > C.x ? ratio(mean(C.x + 1, lastBar, f.V), mean(A.x, C.x, f.V)) : null,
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
