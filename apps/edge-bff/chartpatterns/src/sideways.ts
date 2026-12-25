/* EXEC-CHART-PATTERNS: the sideways channel and its break (the user 2026-12-15: "support breakdown ... Termasuk
   resistance breakout juga"; 2026-12-16, CP35 "Rancang sideway channel", then "sideway adalah seberapa banyak candle
   menyentuh tapi tidak close di upper/ lower line BEBERAPA KALI"; refined 2026-12-25, CP218 to CP220: "kita perlu refine
   sideways channel"). Written for the side that breaks UP; core.ts mirrors it.

   A box starts at any bar (one candidate per start bar) and holds every bar from there on. Its upper line is the highest
   CLOSE so far, its lower line the lowest close: the lines the user accepted in gallery SE1 (20 of 24, none refused) stand
   there, and not at the farthest wick, where the first build drew them (its boxes were half as tall again, so the price
   never came near a line twice and a break was seen late or not at all; ERRORS M1340). A wick may stand out of the box.

   The box is a sideways channel (config.sideways, the limits derived from the answers) when it lasts minBars to maxBars;
   each line is touched at least minTouches times (a touch: a bar whose high, or low, reaches within touchZone of the
   height of the line; touches more than touchGap bars apart count apart) and at least minInner times away from the box's
   two ends (a hump or a bowl touches a line only where it starts and ends); its closes cross its middle at least minCross
   times, lean at most maxSlope of the height over the box and bend at most maxBow of it.
   The break is a close beyond the upper line of a box that is a channel on the bars before it: Resistance Breakout
   (mirrored: Support Breakdown). While the box is not one, a close beyond its line only widens it. Target = the line +
   targetK x the box's height; invalidation = the other line.
   The mark `lowerTimeframe` (the user on SE1: "lower TF" on nine boxes, of 20 to 50 bars): a box low against the prices
   around it, its height under lowerTfShare of the range of its own bars and the lowerTfBack before it; bars do not tell it.
   Of the boxes broken by one bar one is shown, the longest that is level and well touched (`order`); a later break of the
   same way whose box began before that one's break is the same structure (`again`) unless the price had closed back past
   the middle of the box. Nothing is announced before the break (core.ts quietBeforeBreakout): the boxes of neighbouring
   starts are one box seen many times, so a channel still unbroken is not listed yet (EXEC.md, open).

   The box's figures live in the candidate's `data`, moved on one bar at a time by `gates` and `passes` (core.ts asks one of
   them once per bar, in order). Whether the box is a channel is asked only at a close beyond its line, by `line`: every bar
   starts a box, so asking it at every bar cost most of the family's time (CP220). */
import { check, type Cand, type Detector, type Draft, type Env, type View } from './core.ts';
import type { PatternConfig } from './config.ts';
import type { Check } from './types.ts';

/** take bar x into the box */
function add(c: Cand, v: View, x: number) {
  const D = c.data, y = v.cl[x], k = x - c.pts[0].x;
  D.top = Math.max(D.top, y); D.bot = Math.min(D.bot, y); D.end = x; D.bars = k + 1;
  D.sy += y; D.sxy += k * y; D.valid = 0;
  if(v.hi[x] === v.lo[x]) D.still++;
}
/** the lean of the closes over the box (least squares), in box heights: kept from two running sums */
function slopeOf(c: Cand): number {
  const D = c.data, n = D.bars, h = D.top - D.bot, sx = n * (n - 1) / 2, sxx = (n - 1) * n * (2 * n - 1) / 6;
  return h > 0 && n > 1 ? (n * D.sxy - sx * D.sy) / (n * sxx - sx * sx) * n / h : 0;
}
/** bar u joins the box, unless u breaks it out: at the breakout bar the box is the bars before it (already read) */
function takeIn(env: Env, c: Cand, v: View, u: number) {
  if(c.data.end >= u) return;
  const breaking = c.data.valid === 1 && c.data.end === u - 1 && v.cl[u] > c.data.top + env.config.breakoutBufferAtr * (env.atr[u] as number ?? 0);
  if(!breaking) for(let x = c.data.end + 1; x <= u; x++) add(c, v, x);
}
/** whether the box as it stands passes every rule, the cheapest first */
function passes(config: PatternConfig, c: Cand, v: View): boolean {
  const k = config.sideways, D = c.data;
  D.valid = 0;
  if(!(D.bars >= k.minBars) || !(D.top > D.bot) || !(Math.abs(slopeOf(c)) <= k.maxSlope)) return false;
  return rules(config, c, v).every(x => x.pass);
}
/** the rules of the box as it stands (its bars: the start to data.end) */
function rules(config: PatternConfig, c: Cand, v: View): Check[] {
  const k = config.sideways, D = c.data, s = c.pts[0].x, e = D.end, n = D.bars, h = D.top - D.bot, zone = k.touchZone * h, mid = (D.top + D.bot) / 2;
  const third = Math.max(1, Math.floor(n / 3)), edge = Math.max(3, Math.round(k.edgeShare * n));
  let up = 0, down = 0, inUp = 0, inDown = 0, lu = -Infinity, ld = -Infinity, cross = 0, side = 0, ends = 0, middle = 0;
  for(let x = s; x <= e; x++){
    const inner = x - s >= edge && e - x >= edge, y = v.cl[x];
    if(v.hi[x] >= D.top - zone){ if(x - lu > k.touchGap){ up++; if(inner) inUp++ } lu = x }
    if(v.lo[x] <= D.bot + zone){ if(x - ld > k.touchGap){ down++; if(inner) inDown++ } ld = x }
    const now = y >= mid ? 1 : -1; if(side !== 0 && now !== side) cross++; side = now;
    if(x - s < third || e - x < third) ends += y; else middle += y;
  }
  const inside = n - 2 * third;
  /* the box's height against the range of its own bars and the ones before it */
  let hi = -Infinity, lo = Infinity; for(let x = Math.max(0, s - k.lowerTfBack); x <= e; x++){ if(v.hi[x] > hi) hi = v.hi[x]; if(v.lo[x] < lo) lo = v.lo[x] }
  D.share = hi > lo ? h / (hi - lo) : 0;
  D.up = up; D.down = down; D.inUp = inUp; D.inDown = inDown; D.cross = cross; D.slope = slopeOf(c);
  D.bow = h > 0 && inside > 0 ? (middle / inside - ends / (2 * third)) / h : 0;
  const out = [check('box_bars', n, '>=', k.minBars), check('box_height', h, '>', 0), check('closes_level', Math.abs(D.slope), '<=', k.maxSlope), check('closes_not_bent', Math.abs(D.bow), '<=', k.maxBow),
    check('middle_crossings', cross, '>=', k.minCross), check('upper_line_touches', up, '>=', k.minTouches), check('lower_line_touches', down, '>=', k.minTouches),
    check('upper_line_touched_inside', inUp, '>=', k.minInner), check('lower_line_touched_inside', inDown, '>=', k.minInner), check('bars_without_range', D.still / n, '<=', config.maxStillShare)];
  D.valid = out.every(x => x.pass) ? 1 : 0;
  return out;
}

export const sideways: Detector = {
  family: 'sideways', alsoOnLows: true, quietBeforeBreakout: true,
  propose(env, v, _sw, t) {
    /* a box may start at any bar: every bar of the last startBack bars not proposed yet (core.ts keeps one candidate per
       start) */
    const type = v.d === 1 ? 'resistance_breakout' as const : 'support_breakdown' as const, out: Draft[] = [], k = env.config.sideways;
    for(let s = Math.max(0, t - k.startBack); s < t; s++){
      out.push({ id: `${type}:${env.key(s) ?? String(s)}`, type, anchorsKey: String(s),
        pts: [{ role: 'box_start', x: s, p: v.cl[s], kind: 'H', knownAt: s }], runRole: 'box_low',
        data: { top: v.cl[s], bot: v.cl[s], share: 0, end: s, bars: 1, sy: v.cl[s], sxy: 0, still: v.hi[s] === v.lo[s] ? 1 : 0, valid: 0, slope: 0, bow: 0, cross: 0, up: 0, down: 0, inUp: 0, inDown: 0 }, staticChecks: [] });
    }
    return out;
  },
  /* the upper line of a box that is a sideways channel (or of one that has ended: what is drawn); else a level no close
     reaches, so a close beyond a box that is not yet a channel widens it instead of breaking it */
  line(c, u, v, env) {
    const D = c.data;
    if(c.outcomeAt !== null) return D.top;
    if(env && D.end === u - 1 && v.cl[u] > D.top) D.valid = passes(env.config, c, v) ? 1 : 0;
    return D.valid ? D.top : c.d === 1 ? Number.MAX_VALUE : -Number.MIN_VALUE;
  },
  gates(env, c, v, u) { takeIn(env, c, v, u); return rules(env.config, c, v) },
  /* a box still unbroken is no pattern yet (quietBeforeBreakout): nothing asks for its rules before `line` does */
  passes(env, c, v, u) { takeIn(env, c, v, u); return false },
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
    return { box_bars: D.bars, box_height_atr: typeof a === 'number' && a > 0 ? (D.top - D.bot) / a : null, box_height_to_range: D.share, closes_slope: D.slope, closes_bow: D.bow, middle_crossings: D.cross,
      upper_line_touches: D.up, lower_line_touches: D.down, upper_line_touched_inside: D.inUp, lower_line_touched_inside: D.inDown };
  },
  lowerTimeframe: (env, c) => c.data.share < env.config.sideways.lowerTfShare,
  group: c => c.confirmedAt !== null ? `c${c.confirmedAt}` : c.outcomeAt !== null ? `e${c.outcomeAt}` : 'open',
  /* the longest box that is level and well touched: its bars, less what its closes lean, less what it lacks of eight touches */
  order: c => [-c.data.bars * (1 - Math.abs(c.data.slope)) * Math.min(1, (c.data.up + c.data.down) / 8), c.pts[0].x],
  again(later, first, v) {
    if(later.pts[0].x >= (first.confirmedAt as number)) return false;
    for(let x = (first.confirmedAt as number) + 1; x < (later.confirmedAt as number); x++) if(v.cl[x] < (first.data.top + first.data.bot) / 2) return false;
    return true;
  },
};
