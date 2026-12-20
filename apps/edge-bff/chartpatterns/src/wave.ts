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
import { check, type Detector, type Draft } from './core.ts';
import { findPole, poleFingerprint } from './pole.ts';

export const wave: Detector = {
  family: 'wave', usesPole: true,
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
    const name = (i: number) => env.key(i) ?? String(i), type = v.d === 1 ? 'continuation_up' as const : 'continuation_down' as const;
    return [{ id: `${type}:${name(l0.index)}:${name(h1.index)}`, type, anchorsKey: anchors.join('|'),
      pts: [{ role: 'pole_start', x: l0.index, p: l0.price, kind: 'L', knownAt: l0.knownAt }, { role: 'pole_end', x: h1.index, p: h1.price, kind: 'H', knownAt: h1.knownAt }],
      runRole: 'correction_low', data: { P: pole.P, poleBars: pole.poleBars, atrRef: pole.atrRef, eff: pole.eff, skips: pole.skips, prior: pole.prior, band: pole.band }, staticChecks } satisfies Draft];
  },
  line: c => c.pts[1].p,
  gates(env, c, v, u) {
    const k = env.config.wave, l0 = c.pts[0], h1 = c.pts[1];
    if(c.x4 < 0) return [check('correction', 0, '>=', 1)];
    let still = 0; for(let x = l0.x; x <= u; x++) if(v.hi[x] === v.lo[x]) still++;
    return [
      check('correction_bars', u - 1 - h1.x, '>=', k.minBars),
      check('correction_holds_above_the_pole_start', (l0.p - c.p4) / c.data.P, '<', 0),
      check('bars_without_range', still / (u - l0.x + 1), '<=', env.config.maxStillShare),
    ];
  },
  over(env, c, _v, u) {
    const k = env.config.wave, l0 = c.pts[0], h1 = c.pts[1];
    if(u - 1 - h1.x > k.maxBars) return { how: 'expired', reason: 'correction too long' };
    if(c.x4 >= 0 && c.p4 <= l0.p) return { how: 'failed', reason: 'the pole is undone' };
    return null;
  },
  measure: c => ({ M: c.data.P, I: c.x4 >= 0 ? c.p4 : c.pts[0].p, pole: true }),
  lines(c, end) {
    const l0 = c.pts[0], h1 = c.pts[1];
    return [{ role: 'pole', a: [l0.x, l0.p], b: [h1.x, h1.p] }, { role: 'neckline', a: [h1.x, h1.p], b: [end, h1.p] }];
  },
  fingerprint(_env, c, v, f, ref) {
    const l0 = c.pts[0], h1 = c.pts[1], confirmed = c.confirmedAt !== null, last = confirmed ? ref - 1 : ref;
    let path = 0; for(let x = h1.x + 1; x <= last; x++) path += Math.abs(v.cl[x] - v.cl[x - 1]);
    return {
      ...poleFingerprint(c, v, f, ref, l0, h1, c.x4 >= 0 ? c.p4 : null),
      /* the correction: its length, where its low stands in it (0 at once, 1 at the end), and how straight it ran */
      correction_bars: last - h1.x, correction_low_position: c.x4 >= 0 && last > h1.x ? (c.x4 - h1.x) / (last - h1.x) : null,
      correction_efficiency: path > 0 ? Math.abs(v.cl[last] - v.cl[h1.x]) / path : null,
    };
  },
  group: c => String(c.pts[1].x),
  order: c => [c.firstSeen, -c.pts[0].x],
};
