/* EXEC-CHART-PATTERNS: the consolidation family, two lines that hold the price between them (rule sheets MD 03
   sections 5.9, 5.10, 5.15 and 5.16, adapted): Triangle (ascending, descending, symmetrical), Rectangle, Falling Wedge
   and Rising Wedge. Written for the side that breaks UP; core.ts runs it on the mirrored view for the breakdowns.

   The upper line (the breakout line) runs through two confirmed swing highs. The lower line has two forms:
   - five points: swing low, swing high, swing low, swing high (four confirmed pivots), then the last low running. The
     lower line runs through the two confirmed lows; the last low stays above it;
   - four points: swing high, swing low, swing high (three confirmed pivots), then the last low running. The lower line
     runs through the confirmed low and the last low, which counts only once it has stood for the scale's bars and is a
     real leg down (round 1 of the flag: a "last low" that is one to three bars old makes lines that fit nothing).
   The pattern's size Z is its width where it is known from pivots alone: the upper line above the confirmed low
   between the two highs, at that low's bar (the range of the points would call a steep channel level: its range is
   mostly its own slope). The shape is read from how much higher or lower each line's second point is than its first,
   as a share of Z, in the view:
     rectangle            both level
     ascending triangle   highs level, lows rising
     descending triangle  highs falling, lows level
     symmetrical triangle highs falling, lows rising
     falling wedge        both falling, and the lines converge (the width shrinks by at least minConverge)
   Highs that rise, lows that fall under level highs, or a line that moves by more than maxDrift widths (a spike and
   its fade, a steep trend) are none of these. Mirrored, an ascending triangle that breaks
   down is the view's descending one, and the view's falling wedge is a Rising Wedge that breaks down: the names below
   are the real chart's, and every type has one direction.
   A line is trusted only near its points: each line's two points span at least minAnchorSpan of the pattern's length
   at the breakout (two points close together, drawn on for a hundred bars, are a lever, not a line), and the lines are
   still apart there (at least minOpenWidth of the width at the first bar: a breakout at the apex is none).
   Breakout = a close above the upper line; height M = the width between the lines at the pattern's first bar, at most
   the pattern's range; target = the line at the breakout bar + targetK x M; invalidation = the lower of the last low
   and the lower line at that bar (the last low alone where the line has left the price range).
   One signal per last high: the four-point reading of a five-point pattern is its duplicate.

   The wedge's own rules (the user 2026-12-19, CP93 "Go, toleransi 10%", galleries W1 to W5 and V1; config.wedge; Falling
   Wedge and, mirrored, Rising Wedge only):
   - its breakout is a close above the LAST HIGH, a level line (the user: "Merah level breakout"), not above the falling
     upper line: the price has to take back the pattern's last high. Until then the last low goes on following the price
     (the user on V1: "you remark last point wrong"), so the wedge's last point is the lowest low before its breakout;
   - since the sloping line no longer dates the breakout, the lines are judged where the price leaves them, at the first
     close above the falling upper line after the last low (how open they are, how much they converge, how far apart
     each line's points are, how the price fills them), not at the breakout bar; the invalidation is the lower of the
     last low and the lower line at that bar.
   - every leg between two consecutive points lasts at least wedge.minLegBars bars, the last one (last high to last low)
     at least wedge.minLastLegBars;
   - the last low is at most wedge.maxLastLowAbove of the pattern's height above the low before it;
   - the wedge is the one the galleries W4, W5 and V1 showed (the user 2026-12-19: "Sampe sini latest good point"): every
     rule passes at the bar the close leaves the wedge through its falling line, the lines and the last low are fixed
     there, and the close above the last high comes within wedge.maxWaitBars bars and wedge.maxWaitShare of the bars spent inside, before a close below the invalidation;
     a lower low made while it waits is the last POINT (drawn, and read by the rule above), never a point of a line;
   - a triangle's "level" lower line that leans down by more than levelTol, under falling highs, is a wedge's (W1: the
     user called 4 of 6 such descending triangles falling wedges), and the wedge has its own maxDrift, minConverge and
     minAnchorSpan. */
import { check, type Cand, type Detector, type Draft, type View } from './core.ts';
import type { Pivot } from './pivots.ts';
import { mean, num, position52w, ratio, squeeze, viewRsi } from './features.ts';
import type { PatternType } from './types.ts';

const SHAPES = ['rectangle', 'ascending', 'descending', 'symmetrical', 'wedge'] as const;
type Shape = typeof SHAPES[number];
const NAMES: Record<Shape, [PatternType, PatternType]> = {              // [breaks up, breaks down (the mirror)]
  rectangle: ['rectangle_up', 'rectangle_down'], ascending: ['ascending_triangle_up', 'descending_triangle_down'],
  descending: ['descending_triangle_up', 'ascending_triangle_down'], symmetrical: ['symmetrical_triangle_up', 'symmetrical_triangle_down'],
  wedge: ['falling_wedge', 'rising_wedge'],
};
/** the shape of two lines by their drifts (the second point above the first, as a share of Z; + rises in the view), or
    null. A wedge must also converge (the gates measure that on the widths).
    The NAME of a triangle (round 2, 2026-12-15: both verifiers called 33 of 62 ascending or descending triangles
    symmetrical, their "level" line leaning; the user accepted them as triangles, so it is a naming error): beside a
    line that is not level, the other is the level line of an ascending or descending triangle only within levelTol;
    leaning TOWARDS the first by more (the two converge from both sides) the triangle is symmetrical. Leaning away it
    keeps its name. What is found does not change, and two level lines stay a rectangle. */
export function shapeOf(du: number, dl: number, flatTol: number, maxDrift: number, levelTol = flatTol, wedgeMaxDrift = maxDrift): Shape | null {
  const flat = (x: number) => Math.abs(x) <= flatTol;
  /* both lines fall, the lower one by more than a level line may lean: a wedge, with the wedge's own limit of drift */
  if(du < -flatTol && dl < -levelTol) return Math.abs(du) > wedgeMaxDrift || Math.abs(dl) > wedgeMaxDrift ? null : 'wedge';
  if(Math.abs(du) > maxDrift || Math.abs(dl) > maxDrift) return null;
  if(flat(du)) return flat(dl) ? 'rectangle' : dl > flatTol ? (du < -levelTol ? 'symmetrical' : 'ascending') : null;
  if(du > flatTol) return null;
  return flat(dl) ? (dl > levelTol ? 'symmetrical' : 'descending') : 'symmetrical';
}
const isWedge = (c: Cand) => SHAPES[c.data.shape] === 'wedge';
/** the bar a wedge's lines are judged at: the bar the close left the wedge through its falling upper line (c.data.lb,
    kept by over(): the first close above that line once there is a last low), or bar u
    while the price is still inside. Read from bars up to u only. */
const wedgeEnd = (c: Cand, u: number) => c.data.lb >= 0 ? Math.min(c.data.lb, u) : u;
/** the last low the lines and the rules read: a wedge's is fixed at the bar the close left the wedge (c.data.lx, lp: the
    galleries W4, W5 and V1 the user accepted drew the lines as they stood at that bar); every other shape's, and a
    wedge's before that bar, is the running last low */
/** how far a wedge's floor (its lower line in the view) moves from the first point to the bar e, a share of the opening
    height (wedge.levelFloor, CP147) */
const floorFall = (g: { first: { x: number }; w0: number; lineL: (x: number) => number }, e: number) => g.w0 > 0 ? (g.lineL(g.first.x) - g.lineL(e)) / g.w0 : Infinity;
const lastLow = (c: Cand) => c.data.lb >= 0 ? { x: c.data.lx, p: c.data.lp } : { x: c.x4, p: c.p4 };
/* the line points by their place in c.pts (data u1, u2: the upper line's; l1, l2: the lower line's, l2 -1 when the lower
   line runs to the last low). A line may pass over swing points (wedge.maxSkip): those are no anchors */
const geom = (c: Cand) => {
  const d = c.data, five = d.l2 >= 0, hi1 = c.pts[d.u1], hi2 = c.pts[d.u2], first = c.pts[0];
  const mU = (hi2.p - hi1.p) / (hi2.x - hi1.x), lineU = (x: number) => hi1.p + mU * (x - hi1.x);
  /* the lower line: through the two confirmed lows, or through the confirmed low and the running last low */
  const run = lastLow(c), lowA = c.pts[d.l1], lowB = five ? c.pts[d.l2] : (run.x >= 0 ? run : null);
  const mL = lowB ? (lowB.p - lowA.p) / (lowB.x - lowA.x) : NaN, lineL = (x: number) => lowA.p + mL * (x - lowA.x);
  const Z = c.data.Z, w0 = lineU(first.x) - lineL(first.x);
  /* prev: the last confirmed point of the lower line (the low the last low is read against) */
  return { five, first, hi1, hi2, lowA, lowB, prev: c.pts[five ? d.l2 : d.l1], mU, mL, lineU, lineL, Z, w0, du: (hi2.p - hi1.p) / Z, dl: lowB ? (lowB.p - lowA.p) / Z : NaN };
};

/** how two lines hold the bars from `first` to the bar before e: how far each close past a line is, in widths there, and
    how many swings touch a line. A touch is a bar whose extreme stands over its neighbours' (`side` bars either side, none
    after `last`; a tie counts once, at its last bar) within `near` of the width from the line. The same on a mirrored
    view; verification/chart_patterns/wedge_answer_labels.ts reads it for the drawings of the user's cases */
export function lineFit(first: number, e: number, last: number, lineU: (x: number) => number, lineL: (x: number) => number,
  hi: ArrayLike<number>, lo: ArrayLike<number>, cl: ArrayLike<number>, side: number, near: number): { past: number[]; touches: number } {
  const past: number[] = [];
  let touches = 0;
  for(let x = first; x < e; x++){
    const U = lineU(x), D = lineL(x), W = U - D, out = Math.max(cl[x] - U, D - cl[x]);
    if(out > 0) past.push(W > 0 ? out / W : Infinity);
    let top = true, low = true;
    for(let k = 1; k <= side; k++){
      if(hi[x - k] > hi[x] || (x + k <= last && hi[x + k] >= hi[x])) top = false;
      if(lo[x - k] < lo[x] || (x + k <= last && lo[x + k] <= lo[x])) low = false;
    }
    if(top && Math.abs(hi[x] - U) <= near * W) touches++;
    if(low && Math.abs(lo[x] - D) <= near * W) touches++;
  }
  return { past, touches };
}
/** the longest over the shortest of a wedge's three distances in bars, as the user marks its points (CP144): A to C and C to E
    between the lows, B to D between the highs. A: the low before the first high; C: the lowest low between the two highs,
    a point of the line or not. null without a low before the first high or a last low */
function gapRatio(c: Cand, g: ReturnType<typeof geom>, v: View): number | null {
  const A = c.pts[0], E = lastLow(c);
  if(A.kind !== 'L' || A.x >= g.hi1.x || E.x < 0) return null;
  let C = g.hi1.x + 1;
  for(let x = C; x < g.hi2.x; x++) if(v.lo[x] < v.lo[C]) C = x;
  const gaps = [C - A.x, g.hi2.x - g.hi1.x, E.x - C];
  return Math.max(...gaps) / Math.max(1, Math.min(...gaps));
}

/** how many swing lows a lower line passed over are under it by more than tol (data k0x, k0p, ...; nk of them) */
function passedBelow(c: Cand, g: ReturnType<typeof geom>, tol: number): number {
  let n = 0;
  for(let i = 0; i < c.data.nk; i++) if(c.data[`k${i}p`] < g.lineL(c.data[`k${i}x`]) - tol) n++;
  return n;
}
/** the longest run of bars, from the pattern's first bar to the bar before u, whose close stays on one side of the
    middle between the two lines (white space: a pattern price does not cross is two lines around nothing) */
function oneSide(g: ReturnType<typeof geom>, v: View, u: number): number {
  let run = 0, best = 0, side = 0;
  for(let x = g.first.x; x < u; x++){ const s = v.cl[x] >= (g.lineU(x) + g.lineL(x)) / 2 ? 1 : -1; run = s === side ? run + 1 : 1; side = s; if(run > best) best = run }
  return best;
}

/** the longest run of bars, from `first` to the bar before u, that leaves more than `over` of the width at that bar empty
    between the price and one line: the empty space the eye sees (CP134, the user's X on I2 i20 and i23; CP136, on I3
    i14). oneSide reads the closes against the middle and misses it, since a few bars across the middle start its count
    again. The same on a mirrored view; verification/chart_patterns/wedge_answer_labels.ts reads it for other shares */
export function emptyRun(first: number, u: number, lineU: (x: number) => number, lineL: (x: number) => number, hi: ArrayLike<number>, lo: ArrayLike<number>, over: number): number {
  let up = 0, down = 0, best = 0;
  for(let x = first; x < u; x++){
    const U = lineU(x), D = lineL(x), room = (U - D) * over;
    up = U - hi[x] > room ? up + 1 : 0; down = lo[x] - D > room ? down + 1 : 0; best = Math.max(best, up, down);
  }
  return best;
}

/** Wedges whose lines pass over swing points (CP96, the user 2026-12-19: "A"; config wedge.maxSkip): the eye draws a line
    through the two swings that hold the price, and a swing between them that stays inside is passed over (AALI 1H, 4 to
    21 Sep 2026: the upper line through the high of 4 Sep and the high of 18 Sep over the high of 10 Sep). The upper line
    runs from an earlier high (up to maxSkip highs passed over, each at most containTol x Z above it) to the newest high;
    the lower line through two confirmed lows (five points: every low between them at most containTol x Z under it) or
    from a confirmed low to the running last low (four points: the lows passed over are checked as the last low moves,
    gates `passed_lows_above_lower_line`). Its first low may be the low before the upper line's first high. Only
    wedges: the consecutive drafts above are left as they are, and a draft they already make is not made twice. */
function skipDrafts(env: Parameters<Detector['propose']>[0], v: View, sw: Pivot[], name: (i: number) => string,
  point: (role: string, p: Pivot) => Draft['pts'][number]): ReturnType<Detector['propose']> {
  const k = env.config.consolidation, m = sw.length, out: ReturnType<Detector['propose']> = [], hi2 = sw[m - 1];
  for(let s = 0; s <= k.wedge.maxSkip; s++){
    const j = m - 3 - 2 * s; if(j < 0) break;
    const hi1 = sw[j], inner = sw.slice(j + 1, m - 1), highsIn = inner.filter(p => p.kind === 'H'), lowsIn = inner.filter(p => p.kind === 'L');
    const mU = (hi2.price - hi1.price) / (hi2.index - hi1.index), lineU = (x: number) => hi1.price + mU * (x - hi1.index);
    const Z = Math.max(...lowsIn.map(p => lineU(p.index) - p.price)), tol = k.wedge.containTol * Z;
    if(!(Z > 0) || highsIn.some(p => p.price > lineU(p.index) + tol)) continue;
    const du = (hi2.price - hi1.price) / Z;
    if(!(du < -k.flatTol) || du < -k.wedge.maxDrift) continue;
    const lows = [...(j >= 1 ? [sw[j - 1]] : []), ...lowsIn];
    const make = (la: Pivot, lb: Pivot | null) => {
      const five = lb !== null, first = la.index < hi1.index ? la : hi1;
      /* the consecutive drafts: five points L, H, L, H and four points H, L, H */
      if(s === 0 && (five ? la === sw[m - 4] && lb === sw[m - 2] : la === sw[m - 2])) return;
      const passed = lows.filter(p => p.index > la.index && p !== lb), anchors = [la, hi1, ...(lb ? [lb] : []), hi2].sort((x, y) => x.index - y.index);
      const idx = anchors.map(p => p.index), a = num(env.atr[first.index]), span = hi2.index - first.index, tag = `${five ? 'five' : 'four'} points over ${s} high(s)`;
      if(a === null || !(a > 0)) return;
      const mL = lb ? (lb.price - la.price) / (lb.index - la.index) : NaN, lineL = (x: number) => la.price + mL * (x - la.index);
      let above = 0, below = 0;
      for(let x = first.index; x <= hi2.index; x++){
        if(x !== hi1.index && x !== hi2.index && v.cl[x] > lineU(x) + tol) above++;
        if(five && v.cl[x] < lineL(x) - tol) below++;
      }
      /* its size: the farthest a confirmed low stands under the upper line, the first low before the first high included
         (CP140, BBRI 1H Feb 2026: measured only between the two highs, the user's wedge was too small to be one) */
      const size = Math.max(Z, la.index < hi1.index ? lineU(la.index) - la.price : 0);
      const dl = lb ? (lb.price - la.price) / Z : NaN, w0 = lineU(first.index) - lineL(first.index), wEnd = lineU(hi2.index) - lineL(hi2.index);
      let shortest = Infinity;
      for(let i = 1; i < idx.length; i++) shortest = Math.min(shortest, idx[i] - idx[i - 1]);
      const checks = [
        check('size_atr', size / a, '>=', k.wedge.minHeightAtr), check('formation_bars', span, '>=', k.wedge.minBars), check('closes_above_upper_line', above, '<=', 0),
        ...(five ? [check('shape_holds', shapeOf(du, dl, k.flatTol, k.maxDrift, k.levelTol, k.wedge.maxDrift) === 'wedge' ? 1 : 0, '>=', 1),
          check('closes_below_lower_line', below, '<=', 0), check('passed_lows_above_lower_line', passed.filter(p => p.price < lineL(p.index) - tol).length, '<=', 0),
          check('open_at_last_high', w0 > 0 ? wEnd / w0 : 0, '>=', k.wedge.minOpenWidth), check('converges', w0 > 0 ? wEnd / w0 : Infinity, '<=', 1 - k.wedge.minConverge)] : []),
        check('shortest_leg_bars', shortest, '>=', k.wedge.minLegBars),
      ];
      const bad = checks.find(x => !x.pass);
      if(bad) { out.push({ refused: `${tag}: wedge: ${bad.rule}`, anchors: idx }); return }
      const roles = { H: 0, L: 0 }, pts = anchors.map(p => point(`${p.kind === 'H' ? 'high' : 'low'}_${++roles[p.kind]}`, p));
      const at = (p: Pivot) => anchors.indexOf(p), type = NAMES.wedge[v.d === 1 ? 0 : 1];
      const data: Record<string, number> = { layout: five ? 0 : 1, shape: SHAPES.indexOf('wedge'), Z, size, atrRef: a, lb: -1, lx: -1, lp: NaN, inv: NaN, seen: -1,
        u1: at(hi1), u2: at(hi2), l1: at(la), l2: lb ? at(lb) : -1, skip: s + passed.length, nk: five ? 0 : passed.length };
      if(!five) passed.forEach((p, i) => { data[`k${i}x`] = p.index; data[`k${i}p`] = p.price });
      out.push({ id: `${type}:${idx.map(name).join(':')}`, type, anchorsKey: `wedge|${idx.join('|')}`, pts, runRole: `low_${roles.L + 1}`, data, staticChecks: checks } satisfies Draft);
    };
    for(const la of lows){
      make(la, null);
      for(const lb of lowsIn) if(lb.index > la.index) make(la, lb);
    }
  }
  return out;
}

export const consolidation: Detector = {
  family: 'consolidation',
  propose(env, v, sw, _t) {
    const k = env.config.consolidation, m = sw.length, out: ReturnType<Detector['propose']> = [];
    if(m < 3 || sw[m - 1].kind !== 'H') return out;
    const name = (i: number) => env.key(i) ?? String(i);
    const point = (role: string, p: Pivot) => ({ role, x: p.index, p: p.price, kind: p.kind, knownAt: p.knownAt });
    const hi2 = sw[m - 1], lo = sw[m - 2], hi1 = sw[m - 3];
    const mU = (hi2.price - hi1.price) / (hi2.index - hi1.index), lineU = (x: number) => hi1.price + mU * (x - hi1.index);
    for(const layout of [0, 1]){
      if(layout === 0 && m < 4) continue;
      const first = layout === 0 ? sw[m - 4] : hi1, anchors = (layout === 0 ? [first, hi1, lo, hi2] : [hi1, lo, hi2]).map(p => p.index);
      const Z = lineU(lo.index) - lo.price;
      const a = num(env.atr[first.index]), span = hi2.index - first.index, tag = layout === 0 ? 'five points' : 'four points';
      if(!(Z > 0) || a === null || !(a > 0)) { out.push({ refused: `${tag}: no size or no ATR at the first point`, anchors }); continue }
      const du = (hi2.price - hi1.price) / Z, dl = layout === 0 ? (lo.price - first.price) / Z : NaN;
      const mL = layout === 0 ? (lo.price - first.price) / (lo.index - first.index) : NaN;
      const lineL = (x: number) => first.price + mL * (x - first.index);
      /* the closes outside the lines, counted with the family's tolerance and with the wedge's own (CP109) */
      const count = (tol: number) => { let above = 0, below = 0;
        for(let x = first.index; x <= hi2.index; x++){
          if(x !== hi1.index && x !== hi2.index && v.cl[x] > lineU(x) + tol) above++;
          if(layout === 0 && v.cl[x] < lineL(x) - tol) below++;
        }
        return { above, below } };
      /* five points: the shape is fixed by four pivots. Four points: the lower line still moves with the last low, so
         every shape the upper line allows is a candidate of its own, and at most one of them fits at the breakout */
      const shapes: Shape[] = layout === 0 ? [shapeOf(du, dl, k.flatTol, k.maxDrift, k.levelTol, k.wedge.maxDrift)].filter((s): s is Shape => s !== null)
        : Math.abs(du) <= k.flatTol ? ['rectangle', du < -k.levelTol ? 'symmetrical' : 'ascending']
        : du < -k.flatTol ? [...(du >= -k.maxDrift ? ['descending', 'symmetrical'] as Shape[] : []), ...(du >= -k.wedge.maxDrift ? ['wedge'] as Shape[] : [])] : [];
      if(!shapes.length) { out.push({ refused: `${tag}: the highs rise, the lows fall under level highs, or a line moves too far`, anchors }); continue }
      const w0 = lineU(first.index) - lineL(first.index), wEnd = lineU(hi2.index) - lineL(hi2.index);
      /* the family's limits, or the wedge's own (CP109: derived from the user's answers, apart from the triangles') */
      const size = layout === 0 ? Math.max(Z, lineU(first.index) - first.price) : Z;   // a wedge's (skipDrafts); the others keep Z
      const checksOf = (wedge: boolean) => { const q = wedge ? k.wedge : k, { above, below } = count(q.containTol * Z);
        return [
          check('size_atr', (wedge ? size : Z) / a, '>=', q.minHeightAtr), check('formation_bars', span, '>=', q.minBars),
          check('closes_above_upper_line', above, '<=', 0),
          ...(layout === 0 ? [check('closes_below_lower_line', below, '<=', 0), check('open_at_last_high', w0 > 0 ? wEnd / w0 : 0, '>=', q.minOpenWidth),
            ...(wedge && shapes[0] === 'wedge' ? [check('converges', w0 > 0 ? wEnd / w0 : Infinity, '<=', 1 - k.wedge.minConverge)] : [])] : []),
        ] };
      const familyChecks = checksOf(false), wedgeChecks = shapes.includes('wedge') ? checksOf(true) : familyChecks;
      /* a wedge: every leg between its confirmed points lasts at least wedge.minLegBars bars */
      let shortest = Infinity;
      for(let i = 1; i < anchors.length; i++) shortest = Math.min(shortest, anchors[i] - anchors[i - 1]);
      const legs = check('shortest_leg_bars', shortest, '>=', k.wedge.minLegBars);
      for(const shape of shapes){
        const checks0 = shape === 'wedge' ? wedgeChecks : familyChecks, bad = checks0.find(x => !x.pass);
        if(bad) { out.push({ refused: `${tag}: ${shape === 'wedge' ? 'wedge: ' : ''}${bad.rule}`, anchors }); continue }
        if(shape === 'wedge' && !legs.pass) { out.push({ refused: `${tag}: wedge: ${legs.rule}`, anchors }); continue }
        const type = NAMES[shape][v.d === 1 ? 0 : 1];
        out.push({ id: `${type}:${anchors.map(name).join(':')}`, type, anchorsKey: `${shape}|${anchors.join('|')}`,
          pts: layout === 0 ? [point('low_1', first), point('high_1', hi1), point('low_2', lo), point('high_2', hi2)] : [point('high_1', hi1), point('low_1', lo), point('high_2', hi2)],
          runRole: layout === 0 ? 'low_3' : 'low_2', data: { layout, shape: SHAPES.indexOf(shape), Z, size: shape === 'wedge' ? size : Z, atrRef: a, lb: -1, lx: -1, lp: NaN, inv: NaN, seen: -1,
            ...(layout === 0 ? { u1: 1, u2: 3, l1: 0, l2: 2 } : { u1: 0, u2: 2, l1: 1, l2: -1 }), skip: 0, nk: 0 }, staticChecks: shape === 'wedge' ? [...checks0, legs] : checks0 } satisfies Draft);
      }
    }
    if(k.wedge.maxSkip > 0) out.push(...skipDrafts(env, v, sw, name, point));
    return out;
  },
  /* a wedge breaks out above its last high (a level); every other shape above its upper line */
  line: (c, x) => isWedge(c) ? c.pts[c.pts.length - 1].p : geom(c).lineU(x),
  gates(env, c, v, u) {
    const k = env.config.consolidation, g = geom(c), tol = (isWedge(c) ? k.wedge.containTol : k.containTol) * g.Z;
    if(!g.lowB || c.x4 < 0) return [check('last_low', 0, '>=', 1)];
    let below = 0, still = 0;
    const upTo = isWedge(c) ? wedgeEnd(c, u) : u;                         // a wedge's lower line holds the closes while the price is inside it
    for(let x = g.first.x; x <= u; x++){ if(x <= upTo && v.cl[x] < g.lineL(x) - tol) below++; if(v.hi[x] === v.lo[x]) still++ }
    const shape = shapeOf(g.du, g.dl, k.flatTol, k.maxDrift, k.levelTol, k.wedge.maxDrift);
    if(isWedge(c)){
      /* judged where the price left the lines (header) */
      const e = wedgeEnd(c, u), open = g.w0 > 0 ? (g.lineU(e) - g.lineL(e)) / g.w0 : 0, len = Math.max(1, e - g.first.x);
      const L = lastLow(c), prev = g.prev, height = Math.max(g.hi1.p, g.hi2.p) - Math.min(g.lowA.p, prev.p, c.p4);
      return [
        check('shape_holds', shape === 'wedge' ? 1 : 0, '>=', 1),
        check('open_where_price_leaves', open, '>=', k.wedge.minOpenWidth),
        check('price_fills_the_pattern', oneSide(g, v, e) / len, '<=', k.wedge.maxOneSide),
        check('no_empty_space', emptyRun(g.first.x, e, g.lineU, g.lineL, v.hi, v.lo, k.wedge.emptyOver) / len, '<=', k.wedge.maxEmptyRun),
        check('converges', open, '<=', 1 - k.wedge.minConverge),
        /* on a level floor the height is one swing up and down again: held to a height (CP147) */
        ...(floorFall(g, e) <= k.wedge.levelFloor ? [check('height_on_level_floor', c.data.size / c.data.atrRef, '<=', k.wedge.maxLevelHeight)] : []),
        check('upper_anchor_span', (g.hi2.x - g.hi1.x) / len, '>=', k.wedge.minAnchorSpan),
        check('lower_anchor_span', (g.lowB.x - g.lowA.x) / len, '>=', k.wedge.minAnchorSpan),
        check('closes_below_lower_line', below, '<=', 0),
        check('last_low_above_lower_line', (g.lineL(L.x) - L.p) / g.Z, '<=', k.wedge.containTol),
        check('last_leg_bars', L.x - g.hi2.x, '>=', k.wedge.minLastLegBars),
        check('last_low_reaches_previous_low', height > 0 ? (c.p4 - prev.p) / height : Infinity, '<=', k.wedge.maxLastLowAbove),
        ...(g.five ? [] : [check('last_low_stood', e - L.x, '>=', c.scale), check('last_leg', (g.hi2.p - L.p) / g.Z, '>=', k.wedge.minLastLeg)]),
        check('bars_without_range', still / (u - g.first.x + 1), '<=', env.config.maxStillShare),
        /* a lower line that passes over swing lows keeps them above it (within containTol) */
        ...(c.data.nk > 0 ? [check('passed_lows_above_lower_line', passedBelow(c, g, tol), '<=', 0)] : []),
      ];
    }
    const open = g.w0 > 0 ? (g.lineU(u) - g.lineL(u)) / g.w0 : 0, len = u - g.first.x;
    return [
      check('shape_holds', shape === SHAPES[c.data.shape] ? 1 : 0, '>=', 1),
      check('open_at_last_bar', open, '>=', k.minOpenWidth),
      /* a triangle's breakout comes after at least minApexProgress of the way to the apex (1 - the width left) */
      ...(shape === 'ascending' || shape === 'descending' || shape === 'symmetrical' ? [check('breakout_not_too_early', 1 - open, '>=', k.minApexProgress)] : []),
      check('price_fills_the_pattern', oneSide(g, v, u) / Math.max(1, len), '<=', k.maxOneSide),
      check('upper_anchor_span', (g.hi2.x - g.hi1.x) / len, '>=', k.minAnchorSpan),
      check('lower_anchor_span', (g.lowB.x - g.lowA.x) / len, '>=', k.minAnchorSpan),
      check('closes_below_lower_line', below, '<=', 0),
      check('last_low_above_lower_line', (g.lineL(c.x4) - c.p4) / g.Z, '<=', k.containTol),
      /* four points: the last low carries the lower line, so it must be a swing (stood for the scale's bars) and a leg */
      ...(g.five ? [] : [check('last_low_stood', u - c.x4, '>=', c.scale), check('last_leg', (g.hi2.p - c.p4) / g.Z, '>=', k.minLastLeg)]),
      check('bars_without_range', still / (len + 1), '<=', env.config.maxStillShare),
    ];
  },
  over(env, c, v, u) {
    const k = env.config.consolidation, g = geom(c);
    if(u - g.first.x > (isWedge(c) ? k.wedge.maxBars : k.maxBars)) return { how: 'expired', reason: 'formation too long' };
    if(isWedge(c)){
      /* the bar the close leaves the wedge through its upper line; the bars it then waits under its last high do not
         wear the lines out, and a lower low made while it waits moves the last point (and what is measured from it:
         the last leg, the low against the low before it, the lower line of four points), not this bar (V1 w12 and w14:
         the user took both as rising wedges with their last point at the later extreme) */
      /* Two steps, as the galleries the user accepted were made (W4, W5, V1). Step 1, the old breakout: the close leaves
         the wedge through its falling line with every rule passing at that bar and the last low as it stood before it;
         the lines and that low are fixed there (a wedge whose rules fail at that bar is no wedge). Step 2: within
         wedge.maxWaitBars bars a close above the last high confirms it (core.ts, `line`); a close below the
         invalidation of step 1 ends it. core.ts asks twice a bar (before and after the bar's low is read): step 1
         reads the first, as the old breakout did. */
      const first = c.data.seen !== u; c.data.seen = u;
      if(c.data.lb < 0 && first && c.x4 >= 0 && v.cl[u] > g.lineU(u) + env.config.breakoutBufferAtr * (env.atr[u] ?? 0)){
        if(!consolidation.gates(env, c, v, u).every(x => x.pass)) return { how: 'expired', reason: 'left the wedge while a rule fails' };
        c.data.inv = consolidation.measure(c, u).I; c.data.lx = c.x4; c.data.lp = c.p4; c.data.lb = u;
        return null;
      }
      if(c.data.lb >= 0){
        if(u - c.data.lb > Math.min(k.wedge.maxWaitBars, k.wedge.maxWaitShare * (c.data.lb - g.first.x))) return { how: 'expired', reason: 'no close above the last high in time' };
        if(v.cl[u] < c.data.inv) return { how: 'failed', reason: 'close below the invalidation before the breakout' };
        return null;
      }
      if(u > g.first.x && (g.hi2.x - g.hi1.x) / (u - g.first.x) < k.wedge.minAnchorSpan) return { how: 'expired', reason: 'the upper line\'s points are too far back' };
      if(g.five && v.cl[u] < g.lineL(u) - k.wedge.containTol * g.Z) return { how: 'failed', reason: 'close below the lower line' };
      if(g.five && g.lineU(u) - g.lineL(u) <= 0) return { how: 'expired', reason: 'the lines met' };
      return null;
    }
    if((g.hi2.x - g.hi1.x) / (u - g.first.x) < k.minAnchorSpan) return { how: 'expired', reason: 'the breakout line\'s points are too far back' };
    if(g.five && v.cl[u] < g.lineL(u) - k.containTol * g.Z) return { how: 'failed', reason: 'close below the lower line' };
    if(g.five && g.lineU(u) - g.lineL(u) <= 0) return { how: 'expired', reason: 'the lines met' };
    return null;
  },
  measure(c, u) {
    /* the lower line counts while it is a price (above zero on the real chart): a falling wedge's can leave the range */
    const g = geom(c), has = g.lowB !== null, at = has ? g.lineL(isWedge(c) ? wedgeEnd(c, u) : u) : NaN, low = has && c.d * at > 0 ? at : Infinity;
    const floor = Math.min(g.lowA.p, c.x4 >= 0 ? c.p4 : Infinity, g.five ? g.prev.p : Infinity), range = Math.max(g.hi1.p, g.hi2.p) - floor;
    return { M: has && g.w0 > 0 ? Math.min(g.w0, range) : range, I: Math.min(c.x4 >= 0 ? c.p4 : g.lowA.p, low) };
  },
  lines(c, end) {
    const g = geom(c), out: ReturnType<Detector['lines']> = [{ role: 'upper', a: [g.first.x, g.lineU(g.first.x)], b: [end, g.lineU(end)] }];
    if(g.lowB) out.push({ role: 'lower', a: [g.first.x, g.lineL(g.first.x)], b: [end, g.lineL(end)] });
    return out;
  },
  fingerprint(env, c, v, f, ref) {
    const d = c.d, g = geom(c), confirmed = c.confirmedAt !== null, has = g.lowB !== null, atrAtRef = num(f.atr[ref]);
    const w0 = has ? g.w0 : null, wEnd = has ? g.lineU(ref) - g.lineL(ref) : null, len = Math.max(1, ref - g.first.x);
    /* the bar the two lines meet, when they converge */
    const apex = has && g.mL > g.mU ? g.first.x + (w0 as number) / (g.mL - g.mU) : null;
    const lastBar = ref - (confirmed ? 1 : 0), half = Math.floor((lastBar - g.first.x) / 2), rng = v.hi[ref] - v.lo[ref];
    const back = Math.max(0, g.first.x - 60), e50 = num(f.ema50[g.first.x]);
    let before = -Infinity;
    for(let x = Math.max(0, ref - 3); x < ref; x++) before = Math.max(before, v.cl[x]);
    return {
      size_atr: c.data.size / c.data.atrRef, size_pct: g.Z / Math.abs(g.lowA.p), formation_bars: ref - g.first.x, points: c.pts.length + 1, skipped_points: c.data.skip,
      upper_drift: g.du, lower_drift: has ? g.dl : null, convergence: has && (w0 as number) > 0 ? 1 - (wEnd as number) / (w0 as number) : null,
      width_end_to_start: ratio(wEnd, w0),
      longest_one_side_share: has ? oneSide(g, v, ref) / len : null, bars_inside: isWedge(c) ? wedgeEnd(c, ref) - g.first.x : null, longest_empty_run_share: has ? emptyRun(g.first.x, ref, g.lineU, g.lineL, v.hi, v.lo, env.config.consolidation.wedge.emptyOver) / len : null,
      upper_anchor_span_share: (g.hi2.x - g.hi1.x) / len, lower_anchor_span_share: g.lowB ? (g.lowB.x - g.lowA.x) / len : null, apex_progress: apex !== null && apex > g.first.x ? (ref - g.first.x) / (apex - g.first.x) : null,
      last_low_to_lower_line: has && c.x4 >= 0 ? (c.p4 - g.lineL(c.x4)) / g.Z : null,
      last_low_age: c.x4 >= 0 ? ref - c.x4 : null,
      /* the distances between the points, in bars, and the last low against the low before it (the wedge's rules read them) */
      last_leg_bars: c.x4 >= 0 ? lastLow(c).x - g.hi2.x : null,
      gap_ratio: isWedge(c) ? gapRatio(c, g, v) : null,
      floor_fall: isWedge(c) && has && Number.isFinite(floorFall(g, wedgeEnd(c, ref))) ? floorFall(g, wedgeEnd(c, ref)) : null,
      shortest_leg_bars: Math.min(...c.pts.slice(1).map((p, i) => p.x - c.pts[i].x), c.x4 >= 0 ? lastLow(c).x - g.hi2.x : Infinity),
      last_low_vs_previous_low: c.x4 >= 0 ? (c.p4 - g.prev.p) / Math.max(1e-12, Math.max(g.hi1.p, g.hi2.p) - Math.min(g.lowA.p, g.prev.p, c.p4)) : null,
      /* the move into the pattern: the close at its first bar against the close 60 bars before, in sizes, seen from the
         breakout side (+ = the pattern continues that move) */
      prior_move: g.first.x > back ? (v.cl[g.first.x] - v.cl[back]) / g.Z : null,
      trend_vs_ema50_atr: e50 !== null ? d * (d * v.cl[g.first.x] - e50) / c.data.atrRef : null,
      volume_late_to_early: half >= 1 ? ratio(mean(g.first.x + half + 1, lastBar, f.V), mean(g.first.x, g.first.x + half, f.V)) : null,
      rvol_at_ref: num(f.rvol[ref]), bb_width_ratio: ratio(num(f.bw[ref]), num(f.bw[g.first.x])), squeeze_at_ref: squeeze(f, ref),
      close_location_at_ref: rng > 0 ? (v.cl[ref] - v.lo[ref]) / rng : null,
      gap_atr_at_ref: ref > 0 && atrAtRef ? (v.op[ref] - v.cl[ref - 1]) / atrAtRef : null,
      breakout_distance_atr: confirmed && atrAtRef ? (v.cl[ref] - c.B) / atrAtRef : null,
      breakout_thrust_atr: confirmed && atrAtRef && ref >= 1 ? (v.cl[ref] - before) / atrAtRef : null,
      adx_at_ref: num(f.adx[ref]), rsi_at_ref: viewRsi(f, d, ref), position_52w: position52w(f, d, v.cl[ref], ref),
    };
  },
  /* one pattern per structure, and a structure ends at its last point (CP98, the user 2026-12-19: "Pilih B"): a wedge line
     may pass over swing points, so two drawings of one structure can end at different highs while they share the last
     low and break out together (with the last high as the group, 476 of 2,459 Loose wedges of the training set were
     reported twice); a triangle and a wedge on one last point are one structure too, and the group's rank (core.ts)
     keeps one of them */
  group: c => 'p' + c.x4,
  /* five points before four, then the first seen (as before CP96); the count of points passed over only breaks a tie: the
     same anchors reached by a line that passes over points at one scale and by consecutive swings at another are one
     drawing, and that count must not put it behind another shape of its group (11 wedges of the training set lost to a
     triangle when it came first) */
  order: c => [c.data.layout, c.firstSeen, c.data.skip],
  /* the user's idea of a well-made wedge (CP144): its three distances about as long. A mark, never a gate */
  marks(env, c, v) {
    const r = isWedge(c) ? gapRatio(c, geom(c), v) : null;
    return r === null ? {} : { tidy: r <= env.config.consolidation.wedge.tidyMax };
  },
  /* which drawing of a wedge is shown (CP140, the user on I4 i18, "garisnya keluar2", and on ANTM 2024: the drawing they
     meant was found and hidden, since the first one seen was shown): the fewest closes outside the two lines from its first
     point to its last (a drawing the price has left before its last point does not hold it: BBRI 1H Feb 2026, I1 i18 "titik
     biru sampai keluar"), then the most swings touching a line, then the longest. A close at most wedge.lineTol of the width
     past a line stands on it (CP142: one close 1.7% past it hid ANTM 2018, the user's wedge, behind a small one inside) */
  fit(env, c, v) {
    if(!isWedge(c) || c.confirmedAt === null) return [];
    const g = geom(c), e = Math.max(wedgeEnd(c, c.confirmedAt), c.x4 + 1), k = env.config.consolidation.wedge;
    if(!g.lowB) return [];
    const { past, touches } = lineFit(g.first.x, e, c.confirmedAt, g.lineU, g.lineL, v.hi, v.lo, v.cl, Math.min(...env.config.scales), k.containTol);
    return [past.filter(x => x > k.lineTol).length, -touches, g.first.x - e];
  },
};
