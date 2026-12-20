/* EXEC-CHART-PATTERNS: the continuation wave (the user 2026-12-15, with a sketch of a leg, a correction and a further
   leg: "di garis merah a lot can happen, pattern flag, triangle, dll ... apakah engine sudah enough to detect this kind
   of patterns regardless what happen di garis merah?" Measured: 62% of poles go on past their end within 60 bars and
   the named patterns signal only half of those). Written for the side that breaks UP; core.ts mirrors it.

   A pole (pole.ts: the flags' own pole and checks), then a correction of ANY shape that does not undo the pole (its
   low stays above the pole's start), lasting minBars to maxBars, then a close beyond the pole's end. The line is the
   pole's end, a level fixed by a pivot. Target = that level + poleTargetK x pole; invalidation = the correction's low.
   What happened inside the correction is not this detector's business: engine.ts names the patterns confirmed there
   (`flags.inside`). A close beyond the pole's end before minBars is the pole going on, not a wave. One signal per pole
   end. It is the LATEST signal of a pole: a flag or a tight flag on the same pole fires earlier. */
import { check, type Cand, type Detector, type Draft, type Env, type View } from './core.ts';
import { num } from './features.ts';
import { findPole, poleFingerprint, priorMove } from './pole.ts';
import type { Pivot } from './pivots.ts';

/* TYPE A (config.wave.box.on, CP112; the user 2026-12-20 with two sketches: "Continuation pattern itu ada 2 basically.
   Ada yang A dan ada yang B. Tipe A kuncinya ada dalam menentukan panjang poll dan menentukan titik konsolidasi di kotak
   hitamnya"; type B, a correction leaning against the pole, is the flag, tight flag and pennant, "Opsi A"):
   - the pole runs from the start of the whole move: the lowest low since the price was last above the pole's top (at
     most box.lookback bars back), moved on to the latest low within box.eqTol of the pole of that lowest one (a flat base
     before a rise ends where the rise starts; C1 c02, c11, c14: the engine took a late small swing). The pole is at least
     box.minPoleAtr ATR, and the move against it before is at most maxPriorMove poles (C1 c05, c09: a bounce inside a fall
     is no pole);
   - the box: every bar after the pole's top up to the breakout; its span X from box.minBoxBars to box.maxBoxBars, its low
     at most box.maxBoxDepth of the pole under the top, and sideways: the slope of its closes (least squares, over its
     span) at most box.maxBoxSlope of the pole either way (leaning further it is type B);
   - the breakout: a close above the box's highest high (the pole's top or a later high inside the box). */
function boxPole(env: Env, v: View, h1: Pivot): { l0: { index: number; price: number }; P: number; checks: ReturnType<typeof check>[] } | { refused: string } {
  const k = env.config.wave.box, stop = Math.max(0, h1.index - k.lookback);
  let from = stop;
  for(let x = h1.index - 1; x >= stop; x--) if(v.hi[x] > h1.price) { from = x + 1; break }
  if(h1.index - from < 2) return { refused: 'box: no move before the pole\'s top' };
  let lo = Infinity;
  for(let x = from; x < h1.index; x++) lo = Math.min(lo, v.lo[x]);
  const tol = k.eqTol * (h1.price - lo);
  let at = from;
  for(let x = from; x < h1.index; x++) if(v.lo[x] <= lo + tol) at = x;
  const P = h1.price - v.lo[at], a = num(env.atr[at]);
  if(!(P > 0) || a === null || !(a > 0)) return { refused: 'box: no pole height or no ATR' };
  const poleBars = h1.index - at;
  return { l0: { index: at, price: v.lo[at] }, P, checks: [
    check('pole_atr', P / a, '>=', k.minPoleAtr),
    check('prior_move', priorMove(v, at, v.lo[at], poleBars, P, env.config.priorMoveBars), '<=', k.maxPriorMove),
    check('pole_bars', poleBars, '<=', k.maxPoleBars),
  ] };
}
/** the box's highest high, the pole's top included, over the bars before u */
const boxTop = (c: Cand, v: View, u: number) => { let t = c.pts[1].p; for(let x = c.pts[1].x + 1; x < u; x++) t = Math.max(t, v.hi[x]); return t };
/** the slope of the box's closes (least squares) in poles over its span, + rising in the view. When the box's low comes
    in its second half the closes are read only up to that low: the climb from it to the breakout is the breakout's, and
    would flatten a correction that leans against the pole (type B) into a sideways box */
function boxSlope(c: Cand, v: View, u: number): number {
  const a = c.pts[1].x + 1, half = a + (u - a) / 2, end = c.x4 >= a && c.x4 < u && c.x4 >= half ? c.x4 + 1 : u, n = end - a;
  if(n < 3) return 0;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for(let x = a; x < end; x++){ const t = x - a; sx += t; sy += v.cl[x]; sxx += t * t; sxy += t * v.cl[x] }
  const m = (n * sxy - sx * sy) / (n * sxx - sx * sx);
  return m * n / c.data.P;
}

export const wave: Detector = {
  family: 'wave', usesPole: true,
  propose(env, v, sw, _t) {
    const m = sw.length;
    if(m < 2 || sw[m - 1].kind !== 'H') return [];
    if(env.config.wave.box.on === 1){
      const h1 = sw[m - 1], pole = boxPole(env, v, h1);
      if('refused' in pole) return [{ refused: pole.refused, anchors: [h1.index] }];
      const anchors = [pole.l0.index, h1.index], bad = pole.checks.find(x => !x.pass);
      if(bad) return [{ refused: 'box: ' + bad.rule, anchors }];
      const name = (i: number) => env.key(i) ?? String(i), type = v.d === 1 ? 'continuation_up' as const : 'continuation_down' as const;
      return [{ id: `${type}:${name(pole.l0.index)}:${name(h1.index)}`, type, anchorsKey: `box|${anchors.join('|')}`,
        pts: [{ role: 'pole_start', x: pole.l0.index, p: pole.l0.price, kind: 'L', knownAt: h1.knownAt }, { role: 'pole_end', x: h1.index, p: h1.price, kind: 'H', knownAt: h1.knownAt }],
        runRole: 'correction_low', data: { P: pole.P, box: 1, atrRef: num(env.atr[pole.l0.index]) ?? 0, poleBars: h1.index - pole.l0.index }, staticChecks: pole.checks } satisfies Draft];
    }
    const h1 = sw[m - 1], pole = findPole(env, v, sw, m - 1), l0 = pole.l0, anchors = [l0.index, h1.index];
    if('refused' in pole) return [{ refused: pole.refused, anchors }];
    let top = -Infinity;
    for(let x = l0.index; x < h1.index; x++) top = Math.max(top, v.hi[x]);
    const staticChecks = [...pole.checks, check('pole_top_is_extreme', (top - h1.price) / pole.P, '<=', 0)];
    const bad = staticChecks.find(x => !x.pass);
    if(bad) return [{ refused: bad.rule, anchors }];
    const name = (i: number) => env.key(i) ?? String(i), type = v.d === 1 ? 'continuation_up' as const : 'continuation_down' as const;
    return [{ id: `${type}:${name(l0.index)}:${name(h1.index)}`, type, anchorsKey: anchors.join('|'),
      pts: [{ role: 'pole_start', x: l0.index, p: l0.price, kind: 'L', knownAt: l0.knownAt }, { role: 'pole_end', x: h1.index, p: h1.price, kind: 'H', knownAt: h1.knownAt }],
      runRole: 'correction_low', data: { P: pole.P, poleBars: pole.poleBars, atrRef: pole.atrRef, eff: pole.eff, skips: pole.skips, prior: pole.prior, band: pole.band }, staticChecks } satisfies Draft];
  },
  line: (c, x, v) => c.data.box === 1 ? boxTop(c, v, x) : c.pts[1].p,
  gates(env, c, v, u) {
    const k = env.config.wave, l0 = c.pts[0], h1 = c.pts[1];
    if(c.x4 < 0) return [check('correction', 0, '>=', 1)];
    if(c.data.box === 1){
      let still = 0; for(let x = l0.x; x <= u; x++) if(v.hi[x] === v.lo[x]) still++;
      return [
        check('box_bars', u - 1 - h1.x, '>=', k.box.minBoxBars),
        /* the box against the pole (C2: "X terlalu pendek" also on a 30-bar box after a 221-bar pole) */
        check('box_to_pole', (u - 1 - h1.x) / Math.max(1, h1.x - l0.x), '>=', k.box.minBoxPole),
        check('box_depth', (boxTop(c, v, u) - c.p4) / c.data.P, '<=', k.box.maxBoxDepth),
        check('box_sideways', Math.abs(boxSlope(c, v, u)), '<=', k.box.maxBoxSlope),
        check('bars_without_range', still / (u - l0.x + 1), '<=', env.config.maxStillShare),
      ];
    }
    let still = 0; for(let x = l0.x; x <= u; x++) if(v.hi[x] === v.lo[x]) still++;
    return [
      check('correction_bars', u - 1 - h1.x, '>=', k.minBars),
      check('correction_holds_above_the_pole_start', (l0.p - c.p4) / c.data.P, '<', 0),
      check('bars_without_range', still / (u - l0.x + 1), '<=', env.config.maxStillShare),
    ];
  },
  over(env, c, _v, u) {
    const k = env.config.wave, l0 = c.pts[0], h1 = c.pts[1];
    if(c.data.box === 1){
      if(u - 1 - h1.x > k.box.maxBoxBars) return { how: 'expired', reason: 'correction too long' };
      if(c.x4 >= 0 && c.p4 <= l0.p) return { how: 'failed', reason: 'the pole is undone' };
      return null;
    }
    if(u - 1 - h1.x > k.maxBars) return { how: 'expired', reason: 'correction too long' };
    if(c.x4 >= 0 && c.p4 <= l0.p) return { how: 'failed', reason: 'the pole is undone' };
    return null;
  },
  measure: c => ({ M: c.data.P, I: c.x4 >= 0 ? c.p4 : c.pts[0].p, pole: true }),
  lines(c, end) {
    const l0 = c.pts[0], h1 = c.pts[1];
    if(c.data.box === 1){
      /* the box: its top (the breakout level, frozen at the breakout) and its low, from the pole's top */
      const top = Number.isFinite(c.B) ? c.B : h1.p, low = c.x4 >= 0 ? c.p4 : h1.p;
      return [{ role: 'pole', a: [l0.x, l0.p], b: [h1.x, h1.p] }, { role: 'neckline', a: [h1.x, top], b: [end, top] }, { role: 'box_low', a: [h1.x, low], b: [end, low] }];
    }
    return [{ role: 'pole', a: [l0.x, l0.p], b: [h1.x, h1.p] }, { role: 'neckline', a: [h1.x, h1.p], b: [end, h1.p] }];
  },
  fingerprint(_env, c, v, f, ref) {
    const l0 = c.pts[0], h1 = c.pts[1], confirmed = c.confirmedAt !== null, last = confirmed ? ref - 1 : ref;
    if(c.data.box === 1) return {
      pole_bars: h1.x - l0.x, pole_atr: c.data.atrRef > 0 ? c.data.P / c.data.atrRef : null, box_bars: last - h1.x, box_to_pole: (last - h1.x) / Math.max(1, h1.x - l0.x),
      box_depth: c.x4 >= 0 ? (boxTop(c, v, last + 1) - c.p4) / c.data.P : null, box_slope: boxSlope(c, v, last + 1),
      box_low_position: c.x4 >= 0 && last > h1.x ? (c.x4 - h1.x) / (last - h1.x) : null,
      prior_move: priorMove(v, l0.x, l0.p, h1.x - l0.x, c.data.P, _env.config.priorMoveBars),
    };
    let path = 0; for(let x = h1.x + 1; x <= last; x++) path += Math.abs(v.cl[x] - v.cl[x - 1]);
    return {
      ...poleFingerprint(c, v, f, ref, l0, h1, c.x4 >= 0 ? c.p4 : null),
      /* the correction: its length, where its low stands in it (0 at once, 1 at the end), and how straight it ran */
      correction_bars: last - h1.x, correction_low_position: c.x4 >= 0 && last > h1.x ? (c.x4 - h1.x) / (last - h1.x) : null,
      correction_efficiency: path > 0 ? Math.abs(v.cl[last] - v.cl[h1.x]) / path : null,
    };
  },
  /* type A: one pattern per breakout: the boxes that break out on one bar are one structure, read from the earliest top
     (the longest box; C1 c03 and c07: later highs inside one box proposed poles of their own, and a smaller box nested
     in it broke out on the same bar); a box that broke out and the next one are two (C1 c02: a pause in the rise, then
     the box); before a breakout, one per pole's start */
  group: c => c.data.box === 1 ? (c.confirmedAt !== null ? `bc${c.confirmedAt}` : `bo${c.pts[0].x}`) : String(c.pts[1].x),
  order: c => c.data.box === 1 ? [c.pts[1].x] : [c.firstSeen, -c.pts[0].x],
};
