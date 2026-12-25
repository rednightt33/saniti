/* EXEC-CHART-PATTERNS: the sideways channel and its break (the user 2026-12-15: "support breakdown ... Termasuk
   resistance breakout juga"; 2026-12-16, CP35 "Rancang sideway channel", then "sideway adalah seberapa banyak candle
   menyentuh tapi tidak close di upper/ lower line BEBERAPA KALI", and CP36: "Bangun harian dulu, tapi untuk yang saya
   remark tadi bisa di remark as potential sideway lower TF"). Written for the side that breaks UP; core.ts mirrors it.

   A box starts at any bar (one candidate per start bar) and holds every bar from there on: its upper line is the
   highest high so far, its lower line the lowest low. The box is a sideways channel when it lasts minBars to maxBars,
   its bars go sideways (Choppiness Index at least minChop), its closes end near where they began (at most maxDrift of
   the height apart), and EACH line is touched at least minTouches times (a touch: a bar reaching within touchZone of
   the height of the line; touches more than touchGap bars apart count apart). The break is a close beyond the upper
   line of a box that is a sideways channel on the bars before it: Resistance Breakout (mirrored: Support Breakdown).
   While the box is not one, a close beyond its line only widens it (the galleries' draft: the box is the bars before
   the break, whatever they did). Target = the line + targetK x the box's height (the literature's measure);
   invalidation = the other line. The mark `lowerTimeframe`: a confirmed box shorter than lowerTfBelowBars (gallery W2:
   every accepted box of 15 to 25 bars carried the user's note "ya lower TF"); a mark, never a gate. One signal per
   breakout bar: of the boxes broken by one bar, the longest. Nothing is announced before the break (core.ts
   quietBeforeBreakout): the boxes of neighbouring starts are one box seen many times, so a channel still unbroken is
   not listed yet (EXEC.md, open).

   The box's figures live in the candidate's `data`, moved on one bar at a time by `gates` (core.ts asks it once per
   bar, in order); `line` only reads them. */
import { check, type Cand, type Detector, type Draft, type Env, type View } from './core.ts';
import type { PatternConfig } from './config.ts';
import type { Check } from './types.ts';

/** take bar x into the box */
function add(c: Cand, v: View, x: number) {
  const D = c.data;
  D.tr += Math.max(v.hi[x] - v.lo[x], Math.abs(v.hi[x] - v.cl[x - 1]), Math.abs(v.lo[x] - v.cl[x - 1]));
  D.top = Math.max(D.top, v.hi[x]); D.bot = Math.min(D.bot, v.lo[x]); D.end = x; D.bars = x - c.pts[0].x + 1;
  if(v.hi[x] === v.lo[x]) D.still++;
}
/** whether the box as it stands passes every rule, the cheapest first (Detector.passes): the figures it needs no more are
    left as they were, and `rules` works them out when they are stated */
function passes(config: PatternConfig, c: Cand, v: View): boolean {
  const k = config.sideways, D = c.data, s = c.pts[0].x, h = D.top - D.bot;
  D.valid = 0;
  if(!(D.bars >= k.minBars) || !((h > 0 ? Math.abs(v.cl[D.end] - v.cl[s]) / h : 9) <= k.maxDrift)) return false;
  return rules(config, c, v).every(x => x.pass);
}
/** bar u joins the box, unless u breaks it out: at the breakout bar the box is the bars before it (already read) */
function takeIn(env: Env, c: Cand, v: View, u: number) {
  const breaking = c.data.valid === 1 && c.data.end === u - 1 && v.cl[u] > c.data.top + env.config.breakoutBufferAtr * (env.atr[u] as number ?? 0);
  if(!breaking && c.data.end < u) for(let x = c.data.end + 1; x <= u; x++) add(c, v, x);
}
/** the rules of the box as it stands (its bars: the start to data.end) */
function rules(config: PatternConfig, c: Cand, v: View): Check[] {
  const k = config.sideways, D = c.data, s = c.pts[0].x, e = D.end, h = D.top - D.bot;
  D.chop = h > 0 && D.bars > 1 ? 100 * Math.log10(D.tr / h) / Math.log10(D.bars) : 0;
  D.drift = h > 0 ? Math.abs(v.cl[e] - v.cl[s]) / h : 9;
  const first = [check('box_bars', D.bars, '>=', k.minBars), check('choppiness', D.chop, '>=', k.minChop), check('close_drift', D.drift, '<=', k.maxDrift)];
  D.up = D.down = 0;
  if(first.every(x => x.pass)){                                           // the touches are counted only for a box the cheap rules pass
    const zone = k.touchZone * h;
    let lu = -Infinity, ld = -Infinity;
    for(let x = s; x <= e; x++){
      if(v.hi[x] >= D.top - zone){ if(x - lu > k.touchGap) D.up++; lu = x }
      if(v.lo[x] <= D.bot + zone){ if(x - ld > k.touchGap) D.down++; ld = x }
    }
  }
  const out = [...first, check('upper_line_touches', D.up, '>=', k.minTouches), check('lower_line_touches', D.down, '>=', k.minTouches),
    check('bars_without_range', D.still / D.bars, '<=', config.maxStillShare)];
  D.valid = out.every(x => x.pass) ? 1 : 0;
  return out;
}

export const sideways: Detector = {
  family: 'sideways', alsoOnLows: true, quietBeforeBreakout: true,
  propose(env, v, _sw, t) {
    /* a box may start at any bar: every bar of the last startBack bars not proposed yet (core.ts keeps one candidate per
       start) */
    const type = v.d === 1 ? 'resistance_breakout' as const : 'support_breakdown' as const, out: Draft[] = [];
    for(let s = Math.max(0, t - env.config.sideways.startBack); s < t; s++) out.push({ id: `${type}:${env.key(s) ?? String(s)}`, type, anchorsKey: String(s),
      pts: [{ role: 'box_start', x: s, p: v.cl[s], kind: 'H', knownAt: s }], runRole: 'box_low',
      data: { top: v.hi[s], bot: v.lo[s], end: s, bars: 1, tr: v.hi[s] - v.lo[s], still: v.hi[s] === v.lo[s] ? 1 : 0, valid: 0, chop: 0, drift: 0, up: 0, down: 0 }, staticChecks: [] });
    return out;
  },
  /* the upper line of a box that is a sideways channel (or of one that has ended: what is drawn); else a level no close
     reaches, so a close beyond the highs of a box that is not yet a channel widens it instead of breaking it */
  line: c => c.data.valid || c.outcomeAt !== null ? c.data.top : c.d === 1 ? Number.MAX_VALUE : -Number.MIN_VALUE,
  gates(env, c, v, u) { takeIn(env, c, v, u); return rules(env.config, c, v) },
  passes(env, c, v, u) { takeIn(env, c, v, u); return passes(env.config, c, v) },
  over(env, c, _v, u) {
    return u - c.pts[0].x > env.config.sideways.maxBars ? { how: 'expired', reason: 'box too long' } : null;
  },
  measure: c => ({ M: c.data.top - c.data.bot, I: c.data.bot }),
  lines(c) {
    const s = c.pts[0].x, e = c.data.end;
    return [{ role: 'upper', a: [s, c.data.top], b: [e, c.data.top] }, { role: 'lower', a: [s, c.data.bot], b: [e, c.data.bot] }];
  },
  fingerprint(env, c) {
    const a = env.atr[c.pts[0].x], D = c.data;
    return { box_bars: D.bars, box_height_atr: typeof a === 'number' && a > 0 ? (D.top - D.bot) / a : null, choppiness: D.chop, close_drift: D.drift,
      upper_line_touches: D.up, lower_line_touches: D.down };
  },
  marks: (env, c) => ({ lowerTimeframe: c.data.bars < env.config.sideways.lowerTfBelowBars }),
  group: c => c.confirmedAt !== null ? `c${c.confirmedAt}` : c.outcomeAt !== null ? `e${c.outcomeAt}` : 'open',
  order: c => [c.pts[0].x],
};
