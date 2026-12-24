/* EXEC-CHART-PATTERNS: Bullish Flag and Bearish Flag (rule sheets MD 03 sections 5.12 and 5.13, adapted). Written for
   the side that breaks up; core.ts runs it on the mirrored view for the bearish one.
   A flag is a pole and a channel: swing low L0, swing high H1 (the pole L0-H1), then swing low L2 and swing high H3 (four
   confirmed pivots of one scale), then the last low L4 = the lowest low after H3 so far (core.ts). The upper line runs
   through H1 and H3 (the breakout line), the lower through L2 and L4. The pole's start may skip a few shallow pauses of
   the same scale (maxPoleSkips, maxPolePause). Target = the line at the breakout bar + poleTargetK x pole; invalidation =
   the channel's lowest low. One signal per pole end; a later consolidation on a pole that runs on through an earlier
   flag is its own pattern (review R12). */
import { check, type Cand, type Detector, type Draft } from './core.ts';
import { mean, ratio } from './features.ts';
import { findPole, poleFingerprint } from './pole.ts';

const geom = (c: Cand) => {
  const [l0, h1, l2, h3] = c.pts, mU = (h3.p - h1.p) / (h3.x - h1.x), mD = c.x4 >= 0 ? (c.p4 - l2.p) / (c.x4 - l2.x) : 0;
  return { l0, h1, l2, h3, mU, mD, P: c.data.P, lineU: (x: number) => h1.p + mU * (x - h1.x), lineD: (x: number) => l2.p + mD * (x - l2.x) };
};

export const flag: Detector = {
  family: 'flag', usesPole: true,
  propose(env, v, sw, t) {
    const { config, key } = env, m = sw.length;
    if(m < 4 || sw[m - 1].kind !== 'H') return [];
    const h3 = sw[m - 1], l2 = sw[m - 2], h1 = sw[m - 3], pole = findPole(env, v, sw, m - 3);
    const l0 = pole.l0, anchors = [l0.index, h1.index, l2.index, h3.index];
    if('refused' in pole) return [{ refused: pole.refused, anchors }];
    const { P, poleBars, atrRef: a, eff, skips, prior } = pole;
    let top = -Infinity, bottom = Infinity;
    for(let x = l0.index; x <= h3.index; x++) if(x !== h1.index) top = Math.max(top, v.hi[x]);
    for(let x = h1.index; x <= h3.index; x++) if(x !== l2.index) bottom = Math.min(bottom, v.lo[x]);
    const staticChecks = [
      ...pole.checks,
      check('pole_top_is_extreme', (top - h1.price) / P, '<=', 0), check('first_low_is_extreme', (l2.price - bottom) / P, '<=', 0),
      check('pole_rollback_at_first_low', (h1.price - l2.price) / P, '<=', config.maxRollback),
    ];
    const bad = staticChecks.find(x => !x.pass);
    if(bad) return [{ refused: bad.rule, anchors }];
    /* the same four points read two ways: a flag (a channel) and a pennant (the lines converge: the upper falls, the
       lower rises). Which one it is depends on the last low, which still moves, so each is a candidate of its own and
       the rules let at most one of them pass at the breakout */
    const name = (i: number) => key(i) ?? String(i);
    const draftOf = (shape: number): Draft => { const type = (['bullish_flag', 'bearish_flag', 'bullish_pennant', 'bearish_pennant'] as const)[shape * 2 + (v.d === 1 ? 0 : 1)]; return {
      id: `${type}:${name(h1.index)}:${name(l2.index)}:${name(h3.index)}`, type, anchorsKey: `${shape}|${h1.index}|${l2.index}|${h3.index}`,
      pts: [{ role: 'pole_start', x: l0.index, p: l0.price, kind: 'L', knownAt: l0.knownAt }, { role: 'pole_end', x: h1.index, p: h1.price, kind: 'H', knownAt: h1.knownAt },
        { role: 'channel_low_1', x: l2.index, p: l2.price, kind: 'L', knownAt: l2.knownAt }, { role: 'channel_high_2', x: h3.index, p: h3.price, kind: 'H', knownAt: h3.knownAt }],
      runRole: 'channel_low_2', data: { P, poleBars, atrRef: a, eff, skips, prior, band: pole.band, shape }, staticChecks,
    } };
    void t;
    return [draftOf(0), draftOf(1)];
  },
  line: (c, x) => geom(c).lineU(x),
  gates(env, c, v, u) {
    const { config } = env, { l0, h1, l2, h3, mU, mD, P, lineU, lineD } = geom(c);
    const wRef = lineU(l2.x) - l2.p, wEnd = lineU(u) - lineD(u), span = c.x4 - h1.x;
    const upperDrift = mU * span / P, lowerDrift = mD * span / P;
    const pennant = wRef > 0 && mU < 0 && mD > 0 && (mD - mU) * span / wRef >= config.pennantMinConverge && u - c.x4 >= c.scale;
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
      ...(c.data.shape === 1 ? [
        check('pennant_shape', pennant ? 1 : 0, '>=', 1),
        /* the last low carries the rising line: it counts once it has stood for the scale's bars (round 1: a low of
           one to three bars makes converging lines out of anything) */
        check('last_low_stood', u - c.x4, '>=', c.scale),
      ] : [
        check('not_a_pennant', pennant ? 1 : 0, '<=', 0),
        check('lower_drift', lowerDrift, '<=', config.flatTol),
        ...(config.requireDrift ? [check('drift_against_pole', Math.min(upperDrift, lowerDrift), '<', 0)] : []),
        check('parallel', wRef > 0 ? Math.abs(mU - mD) * span / wRef : Infinity, '<=', config.parallelTol),
      ]),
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
  measure: c => ({ M: c.data.P, I: Math.min(c.pts[2].p, c.p4), pole: true }),
  lines(c, end) {
    const { l0, h1, lineU, lineD } = geom(c);
    return [{ role: 'pole', a: [l0.x, l0.p], b: [h1.x, h1.p] }, { role: 'upper', a: [h1.x, h1.p], b: [end, lineU(end)] }, { role: 'lower', a: [h1.x, lineD(h1.x)], b: [end, lineD(end)] }];
  },
  fingerprint(_env, c, v, f, ref) {
    const { l0, h1, l2, h3, mU, mD, P, lineU } = geom(c), wRef = lineU(l2.x) - l2.p, span = Math.max(1, c.x4 - h1.x);
    return {
      ...poleFingerprint(c, v, f, ref, l0, h1, Math.min(l2.p, c.p4)),
      /* the channel: its width against the pole, how its lines lean (shares of the pole over the channel), how far from
         parallel they are, and that with its sign (+ converging, - diverging: what tells a flag from a pennant or a wedge) */
      width_to_pole: wRef / P, upper_drift: mU * span / P, lower_drift: mD * span / P,
      parallel: wRef > 0 ? Math.abs(mU - mD) * span / wRef : null,
      convergence: wRef > 0 && c.x4 >= 0 ? (mD - mU) * (c.x4 - h1.x) / wRef : null,
      last_leg: wRef > 0 ? (h3.p - c.p4) / wRef : null,
      upper_anchor_span_share: ref > h1.x ? (h3.x - h1.x) / (ref - h1.x) : null,
      lower_anchor_span_share: ref > h1.x && c.x4 >= 0 ? (c.x4 - l2.x) / (ref - h1.x) : null,
    };
  },
  marks(env, c, v, f, ref) {
    const k = env.config.textbook, { l0, h1, l2, mU, mD, P, lineU } = geom(c), wRef = lineU(l2.x) - l2.p, span = Math.max(1, c.x4 - h1.x);
    const a = env.atr[ref], consol = ref - h1.x, isPennant = c.data.shape === 1;
    /* volume falls in the flag (every source says so, none makes it a rule: here it is part of the mark, no gate) */
    const volume = ratio(mean(h1.x + 1, Math.max(h1.x + 1, ref - 1), f.V), mean(l0.x + 1, h1.x, f.V));
    /* a pole the band finder found is never textbook (CP30) */
    /* volume dries up (CP43): per pattern type the profile names, the same ratio at most its limit; no type named, no mark */
    const dry = env.config.volumeDriesUpMax[c.type];
    return { ...(dry === undefined ? {} : { volumeDriesUp: volume !== null && volume <= dry }), textbook: !c.data.band && (h1.p - Math.min(l2.p, c.p4)) / P <= k.maxRollback && wRef / P <= k.maxWidthRatio && consol <= k.maxConsolBars
      && consol / c.data.poleBars <= k.maxDurationRatio && P / c.data.atrRef >= k.minPoleAtr
      && typeof a === 'number' && a > 0 && (v.cl[ref] - c.B) / a >= k.minBreakoutAtr
      && volume !== null && volume <= k.maxVolumeRatio
      && (isPennant || (mD * span / P <= k.flatTol && wRef > 0 && Math.abs(mU - mD) * span / wRef <= k.parallelTol)) };
  },
  group: c => String(c.pts[1].x),
  order: c => [c.firstSeen, c.pts[3].x],
};
