/* EXEC-CHART-PATTERNS: the reversal family, six patterns from three shapes (rule sheets MD 03 sections 5.1 to 5.6,
   adapted). Written for the side that breaks UP (bottoms); core.ts runs it on the mirrored view for the tops.

   - Double Bottom: swing low L1, swing high H2 (two confirmed pivots), then the second bottom = the lowest low after H2
     so far. Neckline = H2's high, level. Height M = neckline - the lower bottom.
   - Triple Bottom: L1, H2, L3, H4 (four confirmed pivots), then the third bottom running. Neckline = the higher of H2
     and H4, level. M = neckline - the lowest bottom.
   - Inverse Head and Shoulders: the same five points with L3, the head, clearly below both shoulders. Neckline = the line
     through H2 and H4 (it may slope). M = the neckline at the head's bar - the head.
   Five points are a Head and Shoulders when the middle low is below the first by at least headProminence of the height,
   else a Triple Bottom: one shape never reads as both.
   The last bottom is one swing down from the last neckline high, and the rise from it to the breakout is one swing (a
   rebound or a pullback of more than maxInnerRebound of the height inside either makes a further bottom).
   Every shape needs a decline into it (the highest high of the trendLookback bars before L1 stands at least
   minPriorTrend heights above L1) and L1 to be the low of that stretch. The start of the leg into L1 is reported as the
   first anchor, `lead_in` (CP82, `leadIn` below), for a chart to draw (I68); it is no point of the shape: times.start, the
   lines, the levels and every rule stay L1's. Breakout = a close above the neckline; target =
   the neckline at the breakout bar + targetK x M; invalidation = the last bottom (the right shoulder).
   One signal per neckline high: of the shapes that end on it, the one confirmed first is reported and the others name it.
   A Double Bottom whose two points end a five-point shape is that shape's duplicate when both break out on one bar; when
   the first neckline high stands above the second, the double breaks out first (its neckline is the lower one) and the
   five-point shape, confirmed later, is its duplicate: a signal given cannot be taken back (review 2026-12-17). */
import { allPass, check, stated, stillBars, type Cand, type Detector, type Draft, type Env, type Point, type Rule, type View } from './core.ts';
import type { ReversalConfig } from './config.ts';
import type { Check } from './types.ts';
import type { Pivot } from './pivots.ts';
import { mean, num, position52w, ratio, squeeze, viewPctb, viewRsi } from './features.ts';
import type { PatternType } from './types.ts';

const NAMES: Record<string, [PatternType, PatternType]> = {             // [breaks up, breaks down (the mirror)]
  double: ['double_bottom', 'double_top'], triple: ['triple_bottom', 'triple_top'], hs: ['inverse_head_and_shoulders', 'head_and_shoulders'],
};
const SHAPES = ['double', 'triple', 'hs'];
const shapeOf = (c: Cand) => SHAPES[c.data.shape];
/** the neckline in view prices: level for a double and a triple, the line through the two highs for a head and shoulders */
const neck = (c: Cand) => {
  const s = shapeOf(c);
  if(s === 'double') return (_x: number) => c.pts[1].p;
  if(s === 'triple') { const N = Math.max(c.pts[1].p, c.pts[3].p); return (_x: number) => N }
  const a = c.pts[1], b = c.pts[3], m = (b.p - a.p) / (b.x - a.x);
  return (x: number) => a.p + m * (x - a.x);
};
/** the bottoms (view lows) in time order, the running last one included when it exists */
const lows = (c: Cand) => { const out = c.pts.filter(p => p.kind === 'L').map(p => ({ x: p.x, p: p.p })); if(c.x4 >= 0) out.push({ x: c.x4, p: c.p4 }); return out };
const height = (c: Cand) => {
  const s = shapeOf(c), N = neck(c);
  if(s === 'hs') return N(c.pts[2].x) - c.pts[2].p;
  return N(0) - Math.min(...lows(c).map(l => l.p));
};
/** The lengths of the user's sketch (gallery R8, 2026-12-24: "panjang A B, Y dan X1 X2 juga diperhatikan, on equal
    footing with other fingerprint"). `pairs`: the bars between each two neighbouring bottoms (A, B). `humps`: the width
    of the rise between them (X1, X2), from the first to the last bar between the two bottoms whose high reaches the
    upper half of the hump (halfway from the higher of its two bottoms to the neckline high between them). The outer
    legs (Y) are the first and the last leg (first_leg_bars, last_leg_bars). Read from bars up to the running last
    bottom only */
function spans(c: Cand, v: View) {
  const ls = lows(c), hs = c.pts.filter(p => p.kind === 'H'), pairs: number[] = [], humps: number[] = [];
  for(let i = 0; i + 1 < ls.length && i < hs.length; i++){
    const a = ls[i], b = ls[i + 1], mid = (hs[i].p + Math.max(a.p, b.p)) / 2;
    let first = -1, last = -1;
    for(let x = a.x + 1; x < b.x; x++) if(v.hi[x] >= mid){ if(first < 0) first = x; last = x }
    pairs.push(b.x - a.x); humps.push(first < 0 ? 0 : last - first + 1);
  }
  return { pairs, humps };
}
/** the smaller of a set of lengths against the larger; 1 when there is one */
const proportion = (xs: number[]) => xs.length < 2 ? 1 : Math.min(...xs) / Math.max(...xs, 1);

/* the decline into the first bottom. A head and shoulders reads the trendLookback bars before it. A double or triple
   (CP102: the user's ANTM 1H double top of 30 Sep and 6 Oct 2026, refused because a high of 21 Sep, before the decline of
   25 to 29 Sep, stood above its first top) reads the decline since the price was last beyond the first bottom: what came
   before that is another move, and the first bottom is the extreme of its own decline */
function context(env: Env, v: View, l1: Pivot, upTo: number, ownMove = false) {
  let from = Math.max(0, l1.index - env.config.reversal.trendLookback);
  if(ownMove) for(let x = l1.index - 1; x >= from; x--) if(v.lo[x] < l1.price) { from = x + 1; break }
  let high = -Infinity, low = Infinity;
  for(let x = from; x < l1.index; x++) high = Math.max(high, v.hi[x]);
  for(let x = from; x <= upTo; x++) if(x !== l1.index) low = Math.min(low, v.lo[x]);
  return { priorHigh: high, otherLow: low, bars: l1.index - from };
}
/* CP82 (the user 2026-12-18, mockup v1 of I68's drawing, "Pakai rekomendasi": the lead-in leg of the user's reference
   picture): the start of the leg into the first bottom, which a chart draws before the pattern. It is the highest high of
   the stretch before the first bottom that is leadInSpan times as long as the first rise (the first bottom to the first
   neckline high), at least leadInMinBars bars, the earliest of equal highs: the reading the agreed mockup drew, near the
   pattern (the decline's high that prior_trend reads lies up to trendLookback bars back, often far off the view). Read
   from bars before the first bottom with the first neckline high's bar, so it is known with that high. No rule reads it. */
function leadIn(env: Env, v: View, l1: Pivot, h2: Pivot): Point {
  const r = env.config.reversal, w = Math.max(r.leadInMinBars, Math.round((h2.index - l1.index) * r.leadInSpan));
  let at = Math.max(0, l1.index - w), high = v.hi[at];
  for(let x = at + 1; x < l1.index; x++) if(v.hi[x] > high) { high = v.hi[x]; at = x }
  return { role: 'lead_in', x: at, p: high, kind: 'H', knownAt: Math.max(l1.knownAt, h2.knownAt) };
}

/* The ways a triple may pass (config.ts tripleSecond; the user 2026-12-24, after galleries R12 and R13): the profile's limits,
   and where the profile holds one a second set of the derived limits. A double and a head and shoulders have one way.
   A candidate keeps, in data.ways, the ways whose static checks it passed (bit k: way k), and in data.way the one its
   static checks are stated with. Its life (over) follows the loosest of its ways' limits; each bar the first of its ways
   whose every rule passes judges it (gates), and its checks state that way's limits. */
interface Judged { sets: ReversalConfig[]; ends: Pick<ReversalConfig, 'dtMaxFormationBars' | 'dtMaxWaitBars' | 'maxLastPast'> }
const WAYS = new WeakMap<ReversalConfig, { all: ReversalConfig[]; by: Map<number, Judged> }>();
function ways(r: ReversalConfig) {
  let w = WAYS.get(r);
  if(!w) WAYS.set(r, w = { all: r.tripleSecond ? [r, { ...r, ...r.tripleSecond }] : [r], by: new Map() });
  return w;
}
/* the ways a candidate may still pass by, and the three limits that end it, each at the loosest of those ways */
function waysOf(r: ReversalConfig, c: Cand): Judged {
  const w = ways(r), mask = c.data.shape === 1 ? c.data.ways ?? 1 : 1;
  let j = w.by.get(mask);
  if(!j){
    const sets = w.all.filter((_, k) => (mask >> k) & 1);
    w.by.set(mask, j = { sets, ends: sets.length === 1 ? sets[0] : { dtMaxFormationBars: Math.max(...sets.map(x => x.dtMaxFormationBars)), dtMaxWaitBars: Math.max(...sets.map(x => x.dtMaxWaitBars)), maxLastPast: Math.max(...sets.map(x => x.maxLastPast)) } });
  }
  return j;
}
/* the limit each static check of a triple reads: the same check is stated again with another way's limit */
const STATIC_LIMIT: Record<string, 'dtMinHeightAtr' | 'dtMinPriorTrend' | 'extremumTol' | 'necklineTol'> = {
  height_atr: 'dtMinHeightAtr', prior_trend: 'dtMinPriorTrend', first_two_bottoms_alike: 'extremumTol', neckline_highs_alike: 'necklineTol' };
const restate = (cs: Check[], s: ReversalConfig) => cs.map(x => x.rule in STATIC_LIMIT ? check(x.rule, x.value as number, x.op, s[STATIC_LIMIT[x.rule]]) : x);

/** the rules at bar u: the ones every shape has (base) and, for a double or triple, the ones each of its ways judges with
    its own limits (Detector.gates and passes; the ones that read every bar are asked last) */
function rulesAt(env: Env, c: Cand, v: View, u: number): { base: Rule[]; judged?: (w: ReversalConfig) => Rule[]; sets: ReversalConfig[] } {
  const r = env.config.reversal, s = shapeOf(c), M = height(c), ls = lows(c), first = c.pts[0], last = ls[ls.length - 1];
  const above = () => {
    const N = neck(c), tol = r.containTol * M, skip = c.pts[c.pts.length - 1].x; let n = 0;
    for(let x = c.pts[1].x + 1; x < u; x++) if(x !== skip && v.cl[x] > N(x) + tol) n++;
    return check('closes_above_neckline', n, '<=', 0);
  };
  /* the last bottom is ONE swing down from the last neckline high: a low, a rebound and a lower low after it are two
     bottoms (a double read that way is a triple, and the five-point candidate reads it) */
  const oneSwing = () => {
    let rebound = 0, low = Infinity;
    for(let x = c.pts[c.pts.length - 1].x + 1; x < c.x4; x++){ low = Math.min(low, v.lo[x]); rebound = Math.max(rebound, v.hi[x] - low) }
    return check('last_leg_is_one_swing', M > 0 ? rebound / M : 0, '<=', r.maxInnerRebound);
  };
  /* and the rise from it is one swing too: a rally and a fall back of that size after the last bottom make a further
     bottom (the next shape reads it) */
  const rise = () => {
    let pullback = 0, high = -Infinity;
    for(let x = c.x4; x <= u; x++){ high = Math.max(high, v.hi[x]); pullback = Math.max(pullback, high - v.lo[x]) }
    return check('rise_from_last_bottom_is_one_swing', M > 0 ? (pullback - (v.hi[c.x4] - v.lo[c.x4])) / M : 0, '<=', r.maxInnerRebound);
  };
  const base: Rule[] = [
    check('height_positive', M, '>', 0),
    oneSwing, rise, above, () => check('bars_without_range', stillBars(v, first.x, u) / (u - first.x + 1), '<=', env.config.maxStillShare),
  ];
  if(s === 'hs'){
    const head = c.pts[2], left = head.x - first.x, right = last.x - head.x;
    base.push(
      check('head_below_right_shoulder', (last.p - head.p) / M, '>=', r.headProminence),
      check('shoulders_alike', Math.abs(first.p - last.p) / M, '<=', r.shoulderTol),
      check('time_symmetry', Math.min(left, right) / Math.max(left, right), '>=', r.minTimeSymmetry),
    );
    return { base, sets: [] };
  } else {
    /* the last bottom may stop short of the lowest bottom before it by at most maxLastShort (passing it: over()); a
       triple's middle bottom is alike to the first and to the last (extremumTol): one that stands apart from either is
       a smaller swing the eye passes over (R2 r15, R3 r12: the user took the double drawn over it) */
    const before = Math.min(...ls.slice(0, -1).map(l => l.p)), ab = c.pts[1].x - c.pts[0].x, bc = last.x - c.pts[c.pts.length - 1].x;
    let kept: ReturnType<typeof spans> | null = null; const sp = () => kept ??= spans(c, v);
    const { sets, ends } = waysOf(r, c);
    const judged = (w: ReversalConfig): Rule[] => [
      check('last_bottom_not_short', (last.p - before) / M, '<=', w.maxLastShort),
      ...(s === 'triple' ? [check('middle_bottom_alike', Math.max(Math.abs(ls[1].p - ls[0].p), Math.abs(ls[1].p - last.p)) / M, '<=', w.extremumTol)] : []),
      check('bottoms_apart', last.x - ls[ls.length - 2].x, '>=', w.minSeparation),
      check('first_leg_bars', c.pts[1].x - c.pts[0].x, '>=', w.dtMinLegAB),
      check('last_leg_bars', last.x - c.pts[c.pts.length - 1].x, '>=', w.dtMinLegBC),
      /* the two legs' proportions (CP132, gallery R6): neither a sliver against the other, nor a last leg that drifts
         far longer than the pattern is tall */
      check('leg_ratio', Math.min(ab, bc) / Math.max(ab, bc, 1), '>=', w.dtMinLegRatio),
      check('last_leg_to_height', c.data.atrRef > 0 && M > 0 ? bc / (M / c.data.atrRef) : 0, '<=', w.dtMaxLastLegAtr),
      /* the lengths of the sketch of gallery R8 (spans above): every two neighbouring bottoms apart (bottoms_apart
         reads the last two only: a triple's first two had no limit, R7 r23 at 5 bars), the two distances and the two
         humps in proportion, and no hump a sliver. Their limits are derived from the answers like the others */
      ...(s === 'triple' ? [
        () => check('every_bottoms_apart', Math.min(...sp().pairs), '>=', w.dtMinPairBars),
        () => check('bottoms_apart_ratio', proportion(sp().pairs), '>=', w.dtMinPairRatio),
        () => check('hump_ratio', proportion(sp().humps), '>=', w.dtMinHumpRatio),
        /* the user's sketch on gallery R9 (2026-12-24: a band between two lines A and B, "kalau bisa titiknya sejajar
           jangan ada yang lebih dari A sendiri, atau lebih rendah dari B sendiri"; on four screenshots the two level
           bottoms marked as a double bottom, the third left out): the three bottoms lie in one band, the highest
           against the lowest. middle_bottom_alike reads the middle one against each neighbour and
           last_bottom_not_short the last against the lowest before it; neither reads the three together */
        check('bottoms_in_band', M > 0 ? (Math.max(...ls.map(l => l.p)) - Math.min(...ls.map(l => l.p))) / M : 0, '<=', w.dtMaxBand),
      ] : []),
      () => check('hump_bars', Math.min(...sp().humps), '>=', w.dtMinHumpBars),
      /* the candidate lives by the loosest of its ways (over): a way that ends sooner states its own limit here, so a
         triple past it cannot pass by that way. With one way there is none: over() has ended the candidate */
      ...(w.dtMaxFormationBars < ends.dtMaxFormationBars ? [check('formation_bars', u - first.x, '<=', w.dtMaxFormationBars)] : []),
      ...(w.dtMaxWaitBars < ends.dtMaxWaitBars ? [check('wait_bars', u - c.x4, '<=', w.dtMaxWaitBars)] : []),
      ...(w.maxLastPast < ends.maxLastPast ? [check('last_bottom_not_past', (before - last.p) / M, '<=', w.maxLastPast)] : []),
    ];
    return { base, judged, sets };
  }
}

export const reversal: Detector = {
  family: 'reversal',
  propose(env, v, sw, _t) {
    const r = env.config.reversal, m = sw.length, out: ReturnType<Detector['propose']> = [];
    if(m < 2 || sw[m - 1].kind !== 'H') return out;
    const name = (i: number) => env.key(i) ?? String(i);
    const point = (role: string, p: Pivot) => ({ role, x: p.index, p: p.price, kind: p.kind, knownAt: p.knownAt });
    /* the first bottom is the low of the decline: of the lookback before it and of the bars up to the first neckline high
       (a head, or a later bottom a little lower, comes after that) */
    const common = (l1: Pivot, firstHigh: Pivot, M0: number, hs = false) => {
      const a = num(env.atr[l1.index]), ctx = context(env, v, l1, firstHigh.index, !hs);
      return { a, checks: a !== null && a > 0 && M0 > 0 && ctx.bars >= 5 ? [
        check('height_atr', M0 / a, '>=', hs ? r.minHeightAtr : r.dtMinHeightAtr),
        check('prior_trend', (ctx.priorHigh - l1.price) / M0, '>=', hs ? r.minPriorTrend : r.dtMinPriorTrend),
        check('first_bottom_is_extreme', (l1.price - ctx.otherLow) / M0, '<=', 0),
      ] : null, prior: ctx.priorHigh, lead: leadIn(env, v, l1, firstHigh) };
    };
    /* a leg from sw[i] to sw[j] that passes over swings stays inside them (CP100, reversal.maxSkip): every swing between
       lies within the two points' prices; consecutive points pass over none */
    const inside = (i: number, j: number) => { const lo = Math.min(sw[i].price, sw[j].price), hi = Math.max(sw[i].price, sw[j].price);
      for(let k = i + 1; k < j; k++) if(sw[k].price < lo || sw[k].price > hi) return false;
      return true };
    /* double: the last two points, the first of them up to maxSkip swing pairs back */
    for(let s = 0; s <= r.maxSkip && m - 2 - 2 * s >= 0; s++){
      if(s > 0 && !inside(m - 2 - 2 * s, m - 1)) continue;
      const h2 = sw[m - 1], l1 = sw[m - 2 - 2 * s], M0 = h2.price - l1.price, anchors = [l1.index, h2.index], c = common(l1, h2, M0);
      if(!c.checks) out.push({ refused: 'double: no height, no ATR or no history before the first bottom', anchors });
      else {
        const bad = c.checks.find(x => !x.pass);
        if(bad) out.push({ refused: 'double: ' + bad.rule, anchors });
        else {
          const type = NAMES.double[v.d === 1 ? 0 : 1];
          out.push({ id: `${type}:${name(l1.index)}:${name(h2.index)}`, type, anchorsKey: `double|${l1.index}|${h2.index}`,
            pts: [point('extreme_1', l1), point('neckline', h2)], runRole: 'extreme_2', lead: c.lead,
            data: { shape: 0, atrRef: c.a as number, priorHigh: c.prior, skip: s }, staticChecks: c.checks } satisfies Draft);
        }
      }
    }
    /* triple or head and shoulders: four points, each leg passing over up to maxSkip swing pairs in all */
    const fours: [number, number, number, number, number][] = [];
    for(let a3 = 0; a3 <= r.maxSkip; a3++) for(let a2 = 0; a2 <= r.maxSkip - a3; a2++) for(let a1 = 0; a1 <= r.maxSkip - a3 - a2; a1++){
      const i4 = m - 1, i3 = i4 - 1 - 2 * a3, i2 = i3 - 1 - 2 * a2, i1 = i2 - 1 - 2 * a1;
      if(i1 >= 0 && inside(i3, i4) && inside(i2, i3) && inside(i1, i2)) fours.push([i1, i2, i3, i4, a1 + a2 + a3]);
    }
    for(const [i1, i2, i3, i4, skip] of fours){
      const h4 = sw[i4], l3 = sw[i3], h2 = sw[i2], l1 = sw[i1], anchors = [l1.index, h2.index, l3.index, h4.index];
      const slope = (h4.price - h2.price) / (h4.index - h2.index), neckAt = (x: number) => h2.price + slope * (x - h2.index);
      const Mhs = neckAt(l3.index) - l3.price, out1 = Mhs > 0 ? (l1.price - l3.price) / Mhs : 0;
      /* a middle low that stands out by headProminence is a head; one that stands out by less than headClear is a triple's too: between
         the two the points are read both ways, each by its own rules. Loose asks less of a head than Strict, and read those points as a
         head and shoulders only, which then failed its rules: triples Strict shows were missing in Loose (check round 2026-12-26, E1-2) */
      for(const isHead of [true, false]){
      if(isHead ? out1 < r.headProminence : out1 >= r.headClear) continue;
      const N = Math.max(h2.price, h4.price), M0 = isHead ? Mhs : N - Math.min(l1.price, l3.price), c = common(l1, h2, M0, isHead);
      const shape = isHead ? 'hs' : 'triple';
      if(isHead && skip > 0) continue;                                   // CP100 covers doubles and triples; a head and shoulders keeps consecutive swings
      if(!c.checks) out.push({ refused: shape + ': no height, no ATR or no history before the first bottom', anchors });
      else {
        const span = h4.index - h2.index;
        const own = isHead ? [
          check('neckline_slope', Math.abs(slope) * span / M0, '<=', r.maxNeckSlope),
          check('left_shoulder_below_neckline', (l1.price - neckAt(l1.index)) / M0, '<', 0),
        ] : [
          check('first_two_bottoms_alike', Math.abs(l1.price - l3.price) / M0, '<=', r.extremumTol),
          check('neckline_highs_alike', Math.abs(h2.price - h4.price) / M0, '<=', r.necklineTol),
        ];
        /* a triple is kept while one of its ways takes these checks (ways above); refused, it names the rule of the
           profile's own limits */
        const checks = c.checks.concat(own), stated = isHead ? [checks] : ways(r).all.map((s, k) => k === 0 ? checks : restate(checks, s));
        const passed = stated.map(cs => cs.every(x => x.pass)), way = passed.indexOf(true);
        if(way < 0) out.push({ refused: shape + ': ' + checks.find(x => !x.pass)!.rule, anchors });
        else {
          const type = NAMES[shape][v.d === 1 ? 0 : 1], roles = isHead ? ['shoulder_left', 'neckline_1', 'head', 'neckline_2'] : ['extreme_1', 'neckline_1', 'extreme_2', 'neckline_2'];
          out.push({ id: `${type}:${name(l1.index)}:${name(h2.index)}:${name(l3.index)}:${name(h4.index)}`, type, anchorsKey: `${shape}|${anchors.join('|')}`,
            pts: [l1, h2, l3, h4].map((p, i) => point(roles[i], p)), runRole: isHead ? 'shoulder_right' : 'extreme_3', lead: c.lead,
            data: { shape: isHead ? 2 : 1, atrRef: c.a as number, priorHigh: c.prior, skip, ways: passed.reduce((m, ok, k) => ok ? m | 1 << k : m, 0), way }, staticChecks: stated[way] } satisfies Draft);
        }
      }
      }
    }
    return out;
  },
  line: (c, x) => neck(c)(x),
  gates(env, c, v, u) {
    const { base, judged, sets } = rulesAt(env, c, v, u), out = stated(base);
    if(!judged) return out;
    /* the first of the candidate's ways whose every rule passes judges it; where none does, the first of them says
       why. The static checks are stated with the limits of the same way */
    const at = Math.max(0, sets.findIndex(w => allPass(judged(w))));
    if(shapeOf(c) === 'triple'){
      const way = ways(env.config.reversal).all.indexOf(sets[at]);
      if((c.data.way ?? 0) !== way) { c.staticChecks = restate(c.staticChecks, sets[at]); c.data.way = way }
    }
    return out.concat(stated(judged(sets[at])));
  },
  passes(env, c, v, u) {
    const { base, judged, sets } = rulesAt(env, c, v, u);
    return allPass(base) && (!judged || sets.some(w => allPass(judged(w))));
  },
  over(env, c, _v, u) {
    const r = env.config.reversal, { ends } = waysOf(r, c);
    if(u - c.pts[0].x > (shapeOf(c) === 'hs' ? r.maxFormationBars : ends.dtMaxFormationBars)) return { how: 'expired', reason: 'formation too long' };
    if(c.x4 < 0) return null;
    /* a double or triple breaks out within dtMaxWaitBars of its last bottom (derived from the answers, CP102: the user
       refused pictures whose breakout came 88 to 134 bars after it) */
    if(shapeOf(c) !== 'hs' && u - c.x4 > ends.dtMaxWaitBars) return { how: 'expired', reason: 'no breakout in time after the last bottom' };
    const M = height(c);
    if(shapeOf(c) === 'hs') { if((c.p4 - c.pts[2].p) / M < r.headProminence) return { how: 'failed', reason: 'right shoulder too close to the head' } }
    else { const before = Math.min(...c.pts.filter(p => p.kind === 'L').map(p => p.p)); if((before - c.p4) / M > ends.maxLastPast) return { how: 'failed', reason: 'last bottom too far below the others' } }
    return null;
  },
  measure: c => ({ M: height(c), I: c.p4 }),
  lines(c, end) {
    const N = neck(c), a = c.pts[1];
    return [{ role: 'neckline', a: [a.x, N(a.x)], b: [end, N(end)] }];
  },
  fingerprint(_env, c, v, f, ref) {
    const d = c.d, M = height(c), ls = lows(c), first = c.pts[0], last = ls[ls.length - 1], confirmed = c.confirmedAt !== null;
    const atrAtRef = num(f.atr[ref]), rng = v.hi[ref] - v.lo[ref], around = (x: number) => mean(Math.max(0, x - 1), x + 1 <= ref ? x + 1 : x, f.V);
    const e50 = num(f.ema50[first.x]), e50b = first.x >= 10 ? num(f.ema50[first.x - 10]) : null;
    const rsi1 = viewRsi(f, d, first.x), rsiN = viewRsi(f, d, last.x), half = Math.floor((ref - first.x) / 2);
    const sp = spans(c, v), some = (xs: number[]) => xs.length ? Math.min(...xs) : null;
    return {
      skipped_points: 2 * (c.data.skip ?? 0), height_atr: M / c.data.atrRef, height_pct: M / Math.abs(first.p), width_bars: last.x - first.x, bars_since_last_bottom: ref - last.x,
      prior_trend: (c.data.priorHigh - first.p) / M,
      bottoms_spread: (Math.max(...ls.map(l => l.p)) - Math.min(...ls.map(l => l.p))) / M,
      /* the same spread as the literature states it, in percent of the price ("lows within 3%") */
      bottoms_spread_pct: (Math.max(...ls.map(l => l.p)) - Math.min(...ls.map(l => l.p))) / Math.abs(first.p),
      last_two_bottoms_apart: ls.length >= 2 ? ls[ls.length - 1].x - ls[ls.length - 2].x : null,
      last_vs_first_bottom: (last.p - first.p) / M,
      time_symmetry: ls.length >= 3 ? Math.min(ls[1].x - first.x, last.x - ls[1].x) / Math.max(ls[1].x - first.x, last.x - ls[1].x) : null,
      /* the sketch of gallery R8: the closest two neighbouring bottoms (time_symmetry is the two distances against each
         other), the narrower hump and the two humps against each other, the outer legs */
      bottoms_apart_min: some(sp.pairs), hump_bars_min: some(sp.humps), hump_bars_ratio: sp.humps.length >= 2 ? proportion(sp.humps) : null,
      first_leg_bars: c.pts[1].x - first.x, last_leg_bars: ls.length >= 2 ? last.x - c.pts[c.pts.length - 1].x : null,
      neckline_slope: shapeOf(c) === 'hs' ? (c.pts[3].p - c.pts[1].p) / M : 0,
      /* seen from the breakout side: a higher RSI at the last bottom than at the first is the classic divergence */
      rsi_first_bottom: rsi1, rsi_last_bottom: rsiN, rsi_divergence: rsi1 !== null && rsiN !== null ? rsiN - rsi1 : null,
      bb_pctb_last_bottom: viewPctb(f, d, last.x),
      volume_last_to_first_bottom: ratio(around(last.x), around(first.x)),
      volume_late_to_early: half >= 1 ? ratio(mean(first.x + half + 1, ref - (confirmed ? 1 : 0), f.V), mean(first.x, first.x + half, f.V)) : null,
      bb_width_ratio: ratio(num(f.bw[ref]), num(f.bw[first.x])), squeeze_at_ref: squeeze(f, ref),
      rvol_at_ref: num(f.rvol[ref]), close_location_at_ref: rng > 0 ? (v.cl[ref] - v.lo[ref]) / rng : null,
      gap_atr_at_ref: ref > 0 && atrAtRef ? (v.op[ref] - v.cl[ref - 1]) / atrAtRef : null,
      breakout_distance_atr: confirmed && atrAtRef ? (v.cl[ref] - c.B) / atrAtRef : null,
      trend_vs_ema50_atr: e50 !== null ? d * ((d * first.p) - e50) / c.data.atrRef : null,
      ema50_slope_atr: e50 !== null && e50b !== null ? d * (e50 - e50b) / c.data.atrRef : null,
      adx_first_bottom: num(f.adx[first.x]),
      position_52w: position52w(f, d, v.cl[ref], ref),
    };
  },
  group: c => String(c.pts[c.pts.length - 1].x),                         // the neckline's last high: a double's H2 is a five-point shape's H4
  /* the bottoms (the head and the shoulders) with the running last one: the neckline's highs are how a reading draws
     them, not what it is (ERRORS M1311) */
  same: c => c.pts.filter(p => p.kind === 'L').map(p => p.x).join(',') + '|' + c.x4,
  /* on one bar: a head and shoulders first, then the double before the triple that holds it (gallery R5, the user
     2026-12-20: of 24 structures read both ways, 11 both right, 6 the double, 2 the triple, 2 neither, 3 unsure; R4 r10
     "ini double top"; "hampir likely di dalam triple top pasti ada double top"). The earlier breakout still wins first
     (core.ts): a signal given is not taken back */
  order: c => [shapeOf(c) === 'hs' ? 0 : shapeOf(c) === 'double' ? 1 : 2, c.firstSeen, c.data.skip ?? 0],
  /* a triple that passes only by its second way is a small one after a large move: the user 2026-12-24 on those pictures,
     "valid, kalau diliat di lower TF", and on the engine's own (gallery R14) "yg baru terdetect triple top pake cara
     barusan result ini masuk ke lower TF ya". A mark, never a gate (CP170) */
  lowerTimeframe: (_env, c) => shapeOf(c) === 'triple' && (c.data.way ?? 0) > 0,
};
