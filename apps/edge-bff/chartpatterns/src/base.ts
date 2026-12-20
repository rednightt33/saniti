/* EXEC-CHART-PATTERNS: the base family (the user 2026-12-14: "Rally Base Rally (RBR) is one of the four core
   price-action patterns, alongside Drop Base Rally (DBR), Rally Base Drop (RBD), and Drop Base Drop (DBD)"; built
   2026-12-15 after step 3 showed that they cover most of what follows a pole). Written for the side that breaks UP;
   core.ts runs it on the mirrored view for the breakdowns.

   A leg, a base, a breakout:
   - the leg is a pole (pole.ts findPole: the flags' own pole and checks), up or down;
   - the base is the bars after the leg's end: at least minBaseBars of them, at most maxBaseBars and maxBaseToLeg times
     the leg's bars, all within maxDepth of the leg from the leg's end, and going sideways (maxBaseEff: a straight
     run from the leg's end, a V, is no base);
   - continuation (the leg runs UP, the breakout goes on): Rally-Base-Rally, mirrored Drop-Base-Drop. Breakout = a close
     above the highest high of the leg's end and the base; height M = the leg (a pole: target = the line + poleTargetK x M,
     CP69 B); invalidation = the base's low;
   - reversal (the leg runs DOWN, the breakout undoes it): Drop-Base-Rally, mirrored Rally-Base-Drop. The base holds
     above the leg's low; breakout = a close above the base's highest high; the target is the leg's START (the leg
     undone), so M = that start - the line; invalidation = the leg's low.
   A continuation base that touches one level two or three times (a double or triple top or bottom after a pole, the
   user 2026-12-15) may be longer and deeper: config.base.touch. The touches are counted on the bars before u only.
   Before the base has its bars the line is out of a base's reach (the leg's end for a continuation: a close above it
   is the leg going on; the leg's start for a reversal). One signal per leg end. */
import { check, type Cand, type Detector, type Draft, type View } from './core.ts';
import { num, ratio, viewRsi } from './features.ts';
import type { Pivot } from './pivots.ts';
import { findPole } from './pole.ts';

const flipped = new WeakMap<View, View>();
/** the same bars seen the other way up (a leg down is a pole there) */
function flip(v: View): View {
  let w = flipped.get(v);
  if(!w) flipped.set(v, w = { d: -v.d as 1 | -1, hi: v.lo.map(x => -x), lo: v.hi.map(x => -x), cl: v.cl.map(x => -x), op: v.op.map(x => -x) });
  return w;
}
const NAMES = [['rally_base_rally', 'drop_base_drop'], ['drop_base_rally', 'rally_base_drop']] as const;   // [kind][breaks up, breaks down]
/** the base at bar u: the bars after the leg's end and before u */
function baseOf(c: Cand, v: View, u: number) {
  const e = c.pts[1].x; let hi = -Infinity, lo = Infinity;
  for(let x = e + 1; x < u; x++){ if(v.hi[x] > hi) hi = v.hi[x]; if(v.lo[x] < lo) lo = v.lo[x] }
  let path = 0; for(let x = e + 1; x < u; x++) path += Math.abs(v.cl[x] - v.cl[x - 1]);
  return { bars: u - 1 - e, hi, lo, eff: path > 0 ? Math.abs(v.cl[u - 1] - v.cl[e]) / path : 0 };
}

/** the touches of the base's top and of its bottom at bar u (the bars from the leg's end to u - 1) */
export function baseTouches(c: Cand, v: View, u: number, k: { tolAtr: number; minGap: number }) {
  const e = c.pts[1].x, tol = k.tolAtr * c.data.atrRef; let top = v.hi[e], bot = Infinity;
  for(let x = e + 1; x < u; x++){ if(v.hi[x] > top) top = v.hi[x]; if(v.lo[x] < bot) bot = v.lo[x] }
  const count = (a: ArrayLike<number>, lvl: number, sg: number) => { let n = 0, last = -Infinity;
    for(let x = e; x < u; x++){
      let ext = Math.abs(a[x] - lvl) <= tol;
      for(let j = Math.max(e, x - 2); ext && j <= Math.min(u - 1, x + 2); j++) if(sg * (a[j] - a[x]) > 0) ext = false;
      if(ext && x - last >= k.minGap){ n++; last = x }
    }
    return n };
  return { top: count(v.hi, top, 1), bottom: u - e > 1 ? count(v.lo, bot, -1) : 0 };
}
/** the limits of the base at bar u: the touch route's for a continuation base that has its touches (never tighter) */
function limits(env: { config: { base: any } }, c: Cand, v: View, u: number) {
  const k = env.config.base, t = k.touch;
  if(c.data.kind === 0 && t){ const n = baseTouches(c, v, u, t); if(Math.max(n.top, n.bottom) >= t.minTouches) return { touched: true, maxBars: Math.max(k.maxBaseBars, t.maxBaseBars), maxToLeg: Math.max(k.maxBaseToLeg, t.maxBaseToLeg), maxDepth: Math.max(k.maxDepth, t.maxDepth) } }
  return { touched: false, maxBars: k.maxBaseBars, maxToLeg: k.maxBaseToLeg, maxDepth: k.maxDepth };
}

export const base: Detector = {
  family: 'base', alsoOnLows: true, usesPole: true,
  propose(env, v, sw, _t) {
    const m = sw.length; if(m < 2) return [];
    const last = sw[m - 1], kind = last.kind === 'H' ? 0 : 1, name = (i: number) => env.key(i) ?? String(i);
    /* the continuation bases are continuation type A's when base.continuation is 0 (CP120): one pattern, Continuation */
    if(kind === 0 && env.config.base.continuation === 0) return [];
    /* a leg down is searched as a pole of the flipped view, over the last few swings flipped the same way */
    const from = Math.max(0, m - 8), pole = kind === 0 ? findPole(env, v, sw, m - 1)
      : findPole(env, flip(v), sw.slice(from).map((p): Pivot => ({ ...p, price: -p.price, kind: p.kind === 'H' ? 'L' : 'H' })), m - 1 - from);
    const anchors = [pole.l0.index, last.index];
    if('refused' in pole) return [{ refused: pole.refused, anchors }];
    const w = kind === 0 ? v : flip(v); let top = -Infinity;
    for(let x = pole.l0.index; x < last.index; x++) top = Math.max(top, w.hi[x]);
    const staticChecks = [...pole.checks, check('leg_end_is_extreme', (top - pole.h1.price) / pole.P, '<=', 0)];
    const bad = staticChecks.find(x => !x.pass);
    if(bad) return [{ refused: bad.rule, anchors }];
    const type = NAMES[kind][v.d === 1 ? 0 : 1], pivot = sw[m - 1 - 1 - 2 * pole.skips],
      /* the leg starts where the pole does (a band pole's start, or a start pole.ts moved back, is no swing point):
         it is known when the pole's start is, not when the swing before it was (re-check 2026-12-17) */
      start = { ...pivot, index: pole.l0.index, price: kind === 0 ? pole.l0.price : -pole.l0.price, knownAt: pole.l0.knownAt };
    return [{ id: `${type}:${name(start.index)}:${name(last.index)}`, type, anchorsKey: `${kind}|${anchors.join('|')}`,
      pts: [{ role: 'leg_start', x: start.index, p: start.price, kind: start.kind, knownAt: start.knownAt }, { role: 'leg_end', x: last.index, p: last.price, kind: last.kind, knownAt: last.knownAt }],
      runRole: 'base_low', data: { kind, P: pole.P, legBars: pole.poleBars, atrRef: pole.atrRef, eff: pole.eff, prior: pole.prior, band: pole.band, lvl: NaN, minBars: env.config.base.minBaseBars }, staticChecks } satisfies Draft];
  },
  line(c, x, v) {
    if(c.confirmedAt !== null) return c.data.lvl;
    const b = baseOf(c, v, x), k = c.data.minBars;
    if(c.data.kind === 0) return b.bars >= 1 ? Math.max(c.pts[1].p, b.hi) : c.pts[1].p;
    return b.bars >= k ? b.hi : c.pts[0].p;
  },
  gates(env, c, v, u) {
    const k = env.config.base, b = baseOf(c, v, u), end = c.pts[1].p, P = c.data.P, kind = c.data.kind;
    if(b.bars < 1) return [check('base_bars', 0, '>=', k.minBaseBars)];
    c.data.lvl = kind === 0 ? Math.max(end, b.hi) : b.hi;                  // what the breakout bar was read against
    let still = 0; for(let x = c.pts[0].x; x <= u; x++) if(v.hi[x] === v.lo[x]) still++;
    return [
      check('base_bars', b.bars, '>=', k.minBaseBars),
      check('base_depth', kind === 0 ? (end - b.lo) / P : (b.hi - end) / P, '<=', limits(env, c, v, u).maxDepth),
      check('base_goes_sideways', b.eff, '<=', k.maxBaseEff),
      ...(kind === 1 ? [check('base_holds_above_the_leg', (end - b.lo) / P, '<=', 0)] : []),
      check('bars_without_range', still / (u - c.pts[0].x + 1), '<=', env.config.maxStillShare),
    ];
  },
  over(env, c, v, u) {
    const k = env.config.base, e = c.pts[1], n = u - 1 - e.x, lim = limits(env, c, v, u);   // the base's bars were bar u its breakout (baseOf): maxBaseBars is the longest base
    if(n > lim.maxBars || n > lim.maxToLeg * c.data.legBars) return { how: 'expired', reason: 'base too long' };
    if(c.data.kind === 0 && c.x4 >= 0 && (e.p - c.p4) / c.data.P > Math.max(k.maxDepth, k.touch?.maxDepth ?? 0)) return { how: 'failed', reason: 'the base gave back too much of the leg' };
    if(c.data.kind === 1 && v.lo[u] < e.p) return { how: 'failed', reason: 'the leg went on' };
    return null;
  },
  measure(c) {
    const e = c.pts[1].p, lvl = c.data.lvl;
    if(c.data.kind === 0) return { M: c.data.P, I: c.x4 >= 0 ? c.p4 : e, pole: true };   // the leg is a pole (CP69 B)
    return { M: Number.isFinite(lvl) ? Math.max(c.pts[0].p - lvl, 0) : c.data.P, I: e };
  },
  lines(c, end) {
    const e = c.pts[1], lvl = Number.isFinite(c.data.lvl) ? c.data.lvl : e.p;
    return [{ role: 'pole', a: [c.pts[0].x, c.pts[0].p], b: [e.x, e.p] }, { role: 'neckline', a: [e.x, lvl], b: [end, lvl] }];
  },
  fingerprint(env, c, v, f, ref) {
    const e = c.pts[1], P = c.data.P, confirmed = c.confirmedAt !== null, b = baseOf(c, v, ref + (confirmed ? 0 : 1)), a = num(f.atr[ref]);
    const tk = env.config.base.touch, tc = tk && b.bars >= 1 ? baseTouches(c, v, ref + (confirmed ? 0 : 1), tk) : null;
    let before = -Infinity; for(let x = Math.max(0, ref - 3); x < ref; x++) before = Math.max(before, v.cl[x]);
    const rng = v.hi[ref] - v.lo[ref];
    return {
      leg_atr: P / c.data.atrRef, leg_bars: c.data.legBars, leg_speed: P / c.data.atrRef / c.data.legBars, leg_efficiency: c.data.eff, leg_prior_move: c.data.prior, leg_from_band: c.data.band ?? 0,
      base_bars: b.bars, base_to_leg_bars: b.bars / c.data.legBars, base_height_to_leg: b.bars >= 1 ? (b.hi - b.lo) / P : null,
      base_efficiency: b.bars >= 1 ? b.eff : null, base_touches_top: tc ? tc.top : null, base_touches_bottom: tc ? tc.bottom : null,
      base_depth: b.bars >= 1 ? (c.data.kind === 0 ? (e.p - b.lo) / P : (b.hi - e.p) / P) : null,
      adx7_leg_end: num(f.adx7[e.x]), rsi_at_ref: viewRsi(f, c.d, ref), rvol_at_ref: num(f.rvol[ref]), bb_width_ratio: ratio(num(f.bw[ref]), num(f.bw[e.x])),
      breakout_distance_atr: confirmed && a ? (v.cl[ref] - c.B) / a : null, breakout_thrust_atr: confirmed && a && ref >= 1 ? (v.cl[ref] - before) / a : null,
      breakout_range_atr: confirmed && a ? rng / a : null, breakout_body_share: confirmed && rng > 0 ? (v.cl[ref] - v.op[ref]) / rng : null,
    };
  },
  /* the textbook mark (never a gate): a confirmed base of a type the profile names (config.base.textbookMinBars), with at
     least that many bars (the user 2026-12-16, CP38 "A": every Rally-Base-Drop is reported, the long-based ones marked) */
  marks(env, c, v, _f, ref) {
    const min = env.config.base.textbookMinBars[c.type];
    return min === undefined ? {} : { textbook: !c.data.band && baseOf(c, v, ref).bars >= min };   // a band pole's pattern is never textbook (CP30)
  },
  group: c => `${c.data.kind}|${c.pts[1].x}`,
  order: c => [c.firstSeen, -c.pts[0].x],
};
