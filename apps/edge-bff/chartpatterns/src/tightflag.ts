/* EXEC-CHART-PATTERNS: the Tight Flag, bullish and bearish (the user 2026-12-14, CP17 option C: the channel flag and
   the tight flag are two named types, each measured on its own). Written for the side that breaks UP; core.ts runs it
   on the mirrored view for the bearish one.

   A tight flag is a pole and ONE pullback: the pole (pole.ts: the same pole as the channel flag's) ends at a confirmed
   swing high; after it the price gives back part of the pole in one swing down (the running last low) and breaks out
   before a second swing high ever forms. Round 1 found that this is what a reader marks as a flag most often, and what
   a rule of four swing points cannot see (8 of the 20 marks the channel flag missed).
   - The breakout line is the pullback's own falling edge: the straight line fitted (least squares) to the highs from
     the pole's top to the pullback's low, raised until no high of that stretch stands above it. (A line drawn from the
     top through one later high rests on the bar next to the top, which is nearly as high: it comes out level and is
     broken only at the old top.) It exists once the pullback is a pullback: minPullbackBars from the top to its low and
     minRollback of the pole given back; before that the line is the pole's top itself (a close above it then is the
     pole going on, not a flag).
   - The line is trusted only near the bars it was fitted to (the consolidation family's rule): they span at least
     minAnchorSpan of the way from the top to the breakout bar. It falls or is level; the pullback gives back at most
     maxRollback of the pole and lasts at most maxConsolBars and maxDurationRatio of the pole. (A rebound inside the
     way down closes above this line by its nature, so the pullback is one swing without a rule of its own.)
   Breakout = a close above the line; target = the line at the breakout bar + poleTargetK x pole; invalidation = the
   pullback's low. One signal per pole end. */
import { check, type Cand, type Detector, type Draft, type View } from './core.ts';
import { findPole, poleFingerprint } from './pole.ts';

/** the pullback's falling edge: the least-squares line of the highs from the pole's top to the running low, raised to
    the highest of them (`b` is its price at the top's bar); null while the pullback is not one yet */
function edge(c: Cand, v: View, minBars: number, minRollback: number): { slope: number; b: number } | null {
  const h1 = c.pts[1];
  if(c.x4 < 0 || c.x4 - h1.x < minBars || (h1.p - c.p4) / c.data.P < minRollback) return null;
  const n = c.x4 - h1.x + 1; let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for(let x = h1.x; x <= c.x4; x++){ const k = x - h1.x, y = v.hi[x]; sx += k; sy += y; sxx += k * k; sxy += k * y }
  const slope = (sxy - sx * sy / n) / (sxx - sx * sx / n);
  let b = -Infinity;
  for(let x = h1.x; x <= c.x4; x++) b = Math.max(b, v.hi[x] - slope * (x - h1.x));
  return { slope, b };
}

export const tightFlag: Detector = {
  family: 'tight_flag', usesPole: true,
  propose(env, v, sw, _t) {
    const m = sw.length;
    if(m < 2 || sw[m - 1].kind !== 'H') return [];
    const h1 = sw[m - 1], pole = findPole(env, v, sw, m - 1), l0 = pole.l0, anchors = [l0.index, h1.index];
    if('refused' in pole) return [{ refused: pole.refused, anchors }];
    let top = -Infinity;
    for(let x = l0.index; x < h1.index; x++) top = Math.max(top, v.hi[x]);
    const staticChecks = [...pole.checks, check('pole_top_is_extreme', (top - h1.price) / pole.P, '<=', 0)];
    const bad = staticChecks.find(x => !x.pass);
    if(bad) return [{ refused: bad.rule, anchors }];
    const name = (i: number) => env.key(i) ?? String(i), type = v.d === 1 ? 'bullish_tight_flag' as const : 'bearish_tight_flag' as const;
    return [{ id: `${type}:${name(l0.index)}:${name(h1.index)}`, type, anchorsKey: anchors.join('|'),
      pts: [{ role: 'pole_start', x: l0.index, p: l0.price, kind: 'L', knownAt: l0.knownAt }, { role: 'pole_end', x: h1.index, p: h1.price, kind: 'H', knownAt: h1.knownAt }],
      runRole: 'pullback_low', /* the line's two thresholds ride with the candidate: line() is given no profile */
      data: { P: pole.P, poleBars: pole.poleBars, atrRef: pole.atrRef, eff: pole.eff, skips: pole.skips, prior: pole.prior, band: pole.band, slope: 0, b: pole.h1.price, fit: -1,
        minBars: env.config.tight.minPullbackBars, minRollback: env.config.tight.minRollback }, staticChecks } satisfies Draft];
  },
  line(c, x, v) {
    const h1 = c.pts[1];
    if(c.confirmedAt !== null) return c.data.b + c.data.slope * (x - h1.x);  // frozen at the breakout
    const e = edge(c, v, c.data.minBars, c.data.minRollback);
    return e ? e.b + e.slope * (x - h1.x) : h1.p;
  },
  gates(env, c, v, u) {
    const k = env.config.tight, h1 = c.pts[1], P = c.data.P;
    if(c.x4 < 0) return [check('pullback', 0, '>=', 1)];
    const e = edge(c, v, k.minPullbackBars, k.minRollback), depth = h1.p - c.p4;
    let still = 0;
    for(let x = c.pts[0].x; x <= u; x++) if(v.hi[x] === v.lo[x]) still++;
    if(e) { c.data.slope = e.slope; c.data.b = e.b; c.data.fit = c.x4 }    // what lines() and the fingerprint draw from
    return [
      check('pullback_bars', c.x4 - h1.x, '>=', k.minPullbackBars),
      check('rollback_min', depth / P, '>=', k.minRollback),
      check('rollback', depth / P, '<=', env.config.maxRollback),
      check('line_against_pole', e ? e.slope * (u - h1.x) / P : 0, '<=', 0),
      check('line_anchor_span', e ? (c.x4 - h1.x) / (u - h1.x) : 0, '>=', k.minAnchorSpan),
      check('bars_without_range', still / (u - c.pts[0].x + 1), '<=', env.config.maxStillShare),
    ];
  },
  over(env, c, _v, u) {
    const { config } = env, h1 = c.pts[1], consol = u - h1.x;
    if(consol > config.maxConsolBars || consol > config.maxDurationRatio * c.data.poleBars) return { how: 'expired', reason: 'correction too long' };
    if(c.x4 >= 0 && (h1.p - c.p4) / c.data.P > config.maxRollback) return { how: 'failed', reason: 'rollback beyond the limit' };
    return null;
  },
  measure: c => ({ M: c.data.P, I: c.x4 >= 0 ? c.p4 : c.pts[0].p, pole: true }),
  lines(c, end) {
    const l0 = c.pts[0], h1 = c.pts[1];
    return [{ role: 'pole', a: [l0.x, l0.p], b: [h1.x, h1.p] }, { role: 'upper', a: [h1.x, c.data.b], b: [end, c.data.b + c.data.slope * (end - h1.x)] }];
  },
  fingerprint(_env, c, v, f, ref) {
    const l0 = c.pts[0], h1 = c.pts[1], P = c.data.P;
    let rebound = 0, low = Infinity;
    for(let x = h1.x + 1; x < c.x4; x++){ low = Math.min(low, v.lo[x]); rebound = Math.max(rebound, v.hi[x] - low) }
    return {
      ...poleFingerprint(c, v, f, ref, l0, h1, c.x4 >= 0 ? c.p4 : null),
      /* the pullback: its length to the low, the line's fall as a share of the pole, the share of the way to `ref` the
         line was fitted on, the largest rebound inside the way down */
      pullback_bars: c.x4 >= 0 ? c.x4 - h1.x : null, line_drift: c.data.fit >= 0 ? c.data.slope * (ref - h1.x) / P : null,
      line_anchor_span_share: c.data.fit >= 0 && ref > h1.x ? (c.data.fit - h1.x) / (ref - h1.x) : null,
      pullback_inner_rebound: c.x4 >= 0 && h1.p - c.p4 > 0 ? rebound / (h1.p - c.p4) : null,
    };
  },
  /* the quality mark (CP32): a pause long enough to read as a flag, whichever finder gave the pole (CP33: the user's
     gallery F1 read all six such flags on a band pole as clear). Read at the breakout bar; gates nothing */
  marks(env, c, _v, _f, ref) { return { textbook: ref - c.pts[1].x >= env.config.tight.textbookMinPauseBars } },
  group: c => String(c.pts[1].x),
  order: c => [c.firstSeen, -c.pts[0].x],
};
