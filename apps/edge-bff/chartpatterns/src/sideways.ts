/* EXEC-CHART-PATTERNS: the sideways channel and its break (the user 2026-12-15: "support breakdown ... Termasuk
   resistance breakout juga"; 2026-12-16, CP35 "Rancang sideway channel", then "sideway adalah seberapa banyak candle
   menyentuh tapi tidak close di upper/ lower line BEBERAPA KALI"; refined 2026-12-25, CP218 to CP221, on galleries SE1 to
   SE6: 144 boxes the agent drew by eye, 95 accepted). Written for the side that breaks UP; core.ts mirrors it.

   Its upper line is the highest candle body of the box, its lower line the lowest: no body stands outside the box before the
   breakout (the user 2026-12-25: "tidak boleh ada satu candle atau dua candle yang ada di atas horizontal line sebelum
   dinyatakan breakout"); a wick may (one does in each of the 95 accepted boxes). The first build drew the lines at the
   farthest wick (ERRORS M1340). The open of the first bar belongs to the move into the box and is not read.

   Found at the breakout, looking back (`propose`, asked at every bar t): each start whose box up to t - 1 the close of t
   leaves upwards is read, and the boxes that are sideways channels are weighed. A box followed from its start instead ends
   at the first close beyond a smaller box inside it, and the larger one the eye sees is never reached (49 of the 95
   accepted boxes against 65; measured before this build). A box is a channel when it passes the limits of its size
   (config.sideways.main, or .low for a box that reads as one of a lower timeframe), derived from the answers by
   scripts/chart_pattern_limits.py:
     box_bars        its bars, minBars to maxBars ("tetap ada panjang minimal"; the public rule: under three weeks a flag)
     each_line_touches       touches of the less touched line (the public rule: two highs and two lows at least)
     line_touches    touches of its two lines together: a bar whose high, or low, reaches within touchZone of the height of
                     the line; touches more than touchGap bars apart count apart
     side_swings     the zigzag ("zigzagnya harus lebih jelas"): how many times in turn the closes come to the upper side of
                     the box (its upper sideZone) and to the lower one. A V or a bowl is 3 (up, down, up); 4 is each side
                     visited twice
     one_side        the zigzag too: the longest stretch, as a share of the bars, before the closes pass to the other side
     middle_crossings        the zigzag too: how often the closes pass the middle of the box
     turns           the zigzag on its bodies: how many times the price turns after a leg of at least legShare of the height from
                     one line to the other (the chart's own timeframe: four, two highs and two lows, the public minimum). A bowl
                     whose sides are visited twice by small steps turns three times
     leg_bars        the bars of such a leg, on average (the user's sketch of 2026-12-25: "berapa banyak candlenya"); two of them are the
                     distance X from top 1 to top 2; read at each derivation: it tells the two timeframes apart in part, a right box from a wrong one not
     halves_apart    the user on gallery SE8: "garis horizontal tidak sejajar dengan titik": both parts of the box, cut anywhere in
                     its middle fifth, reach both lines; two steps of a stair, each holding one line, are no channel
     tops_bottoms_level      a "fat" sideways, a box at least fatFrom as high as the range around it, holds a great double top and a
                     double bottom (the user on gallery SM4: "hampir ada kaya double top + double bottom besar kalau fat
                     sideways"): two tops at the upper line and two bottoms at the lower one, each a turn of its own. A box
                     that rises to its line twice and falls to the other once is none (s13: "tidak nyentuh horizontal line
                     beberapa kali dan tidak sejajar"). 0 for a box less high
     tops_step       the user's sketch on gallery SM5 ("baik high/ close atau wick 1 dan 2 sejajar"): from one top at the breakout line
                     to the next, on the bodies or on the wicks, whichever stand nearer, the greatest step (share of the height)
     bottoms_step    the same at the other line (the user on gallery SM6: "yang ragu adalah A dan B biasanya tidak menyentuh (either
                     close atau wicknya) garis horizontal yang sama", drawn for both lines)
     real_swings     its real swings (`realSwings`), the user on gallery SM7: "titik A kurang jelas that they are a swing high", with the
                     Terminal's EDGE Price Structure as the example: a turn counts when the price came to it from the other side and
                     left it again. A bar the price passes on its way into the box is none, nor is the touch that becomes the
                     breakout (v04). 0 when such a passing bar sets one of the two lines (v03, v16). Strict asks three: A, the turn
                     at the other line, B. The indicator itself marks its swings by momentum and leaves two thirds of the accepted
                     boxes without three of them, so its rule is used and not its marks
     channel_full    a channel complete on both lines: four real swings in a row, two tops and two bottoms, all on their lines. Such a
                     box may be longer (fullBars), bent, or have one more turn that stops short: HYPE/USDT 15 minutes of 11 to 13
                     December 2026, drawn by the user
     second_touch    the user on gallery SM8 (w24, an arrow from the second bottom to the lower line): "kalau titik ini touch ke
                     horizontal line bawah, baru pantas disebut sideways": tops_bottoms_level asked of every box of the chart's own
                     timeframe in Strict, not of a fat one alone
     price_steps     the different prices its bodies stand at: of the answered boxes with four or fewer 4 accepted, 10 not
     box_height_to_range     its height against the range of its own bars and the lowerTfBack before it. No limit since gallery
                     SE8 ("ini bisa jadi fat sideways"): the 60% before it was the agent's own start and no answer's
     entry_bars      the user on gallery SM1: "harga naik dulu, kemudian baru ada channel di bawahnya candle peak, yang mana
                     peak candle itu ... tidak berada di dalam channel": the bars from the last body at the lower line or
                     under it, up through the whole box to a peak clearly over it (sideZone of its height), and back down to
                     the box's start. A few bars: the box is what is left of a spike. A price peak only, whichever way the
                     box breaks: no answer refuses a box after a sharp low
     entry_height    the share of the box's height that only its first bars hold (headShare of them, at least 3): the tail of
                     the move into the box, and not a turn in it, sets a line
     closes_level (the lean, least squares), closes_not_bent (a hump or a bowl), box_height_atr
   Shown: of the boxes one bar breaks, the longest that is level and well touched (`weight`; of eight ways tried the one
   that most often chose the user's start). The best of each size is proposed, so that on bars too short for a lower
   timeframe's pattern the other still stands. The break is that close: Resistance Breakout (mirrored: Support Breakdown).
   Target = the line + targetK x the box's height; invalidation = the other line.
   The mark `lowerTimeframe` (the user on gallery SE7: "yang main time frame sebenarnya bedanya ... adalah jarak horizontal
   atas dan horizontal bawah ... gapnya semakin tinggi, then it's likely a main time frame sideways"): a box small on the
   chart, its height against the range of its own bars and the lowerTfBack before it, times its bars, under lowerTfSize. The
   height tells most of it, the length with it more (calibration.ts has the count).
   A later break of the same way whose box began before that one's break is the same structure (`again`) unless the price
   had closed back past the middle of the box. One close back inside had been enough until gallery SM5: the second box took
   the closes of the first try into its upper line, and the user drew the first one's line over it (t01: "line atas mulai
   dari titik merah seharusnya"); one structure in seven was shown twice. A channel still unbroken is not listed (EXEC.md, open). */
import { check, type Cand, type Detector, type Draft, type Env, type View } from './core.ts';
import type { PatternConfig, SidewaysConfig, SidewaysLimits } from './config.ts';
import type { Check } from './types.ts';

/** the figures of the box of bars s to e, whose bodies reach from `bot` to `top`: what its rules judge. The labels of the
    answered galleries are read with it (verification/chart_patterns/sideways_answer_labels.ts), so the limits derived from
    them stand on the engine's own figures */
export interface BoxFigures { bars: number; up: number; down: number; touches: number; swings: number; oneSide: number; cross: number; slope: number; bow: number; heightAtr: number; share: number; size: number; still: number; entry: number; head: number; halves: number; leg: number; turns: number; level: number; step: number; far: number; real: number; full: number; second: number; prices: number }
export function boxFigures(v: Pick<View, 'hi' | 'lo' | 'cl' | 'op' | 'd'>, s: number, e: number, top: number, bot: number, atr: number, k: Pick<SidewaysConfig, 'touchZone' | 'touchGap' | 'sideZone' | 'lowerTfBack' | 'headShare'>): BoxFigures {
  const n = e - s + 1, h = top - bot, zone = k.touchZone * h, mid = (top + bot) / 2, high = top - k.sideZone * h, low = bot + k.sideZone * h, third = Math.max(1, Math.floor(n / 3));
  let up = 0, down = 0, swings = 0, lu = -Infinity, ld = -Infinity, cross = 0, half = 0, side = 0, since = s, longest = 0, ends = 0, middle = 0, sy = 0, sxy = 0, still = 0;
  let hi = -Infinity, lo = Infinity;
  for(let x = Math.max(0, s - k.lowerTfBack); x < s; x++){ if(v.hi[x] > hi) hi = v.hi[x]; if(v.lo[x] < lo) lo = v.lo[x] }
  for(let x = s; x <= e; x++){
    const y = v.cl[x], H = v.hi[x], L = v.lo[x];
    if(H > hi) hi = H; if(L < lo) lo = L; if(H === L) still++;
    if(H >= top - zone){ if(x - lu > k.touchGap) up++; lu = x }
    if(L <= bot + zone){ if(x - ld > k.touchGap) down++; ld = x }
    const now = y > mid ? 1 : y < mid ? -1 : half; if(half !== 0 && now !== half) cross++; half = now;   // a close on the middle crosses nothing, whichever way the box is read
    const at = y >= high ? 1 : y <= low ? -1 : 0; if(at !== 0 && at !== side){ swings++; if(x - since > longest) longest = x - since; since = x; side = at }
    if(x - s < third || e - x < third) ends += y; else middle += y;
    sy += y; sxy += (x - s) * y;
  }
  if(e + 1 - since > longest) longest = e + 1 - since;
  let rt = -Infinity, rb = Infinity;
  for(let x = s + Math.max(3, Math.round(k.headShare * n)); x <= e; x++){ const o = v.op[x], y = v.cl[x], a = o > y ? o : y, b = o < y ? o : y; if(a > rt) rt = a; if(b < rb) rb = b }
  const inside = n - 2 * third, sx = n * (n - 1) / 2, sxx = (n - 1) * n * (2 * n - 1) / 6;
  return { bars: n, up, down, touches: up + down, swings, oneSide: longest / n, cross, slope: n > 1 && h > 0 ? (n * sxy - sx * sy) / (n * sxx - sx * sx) * n / h : 0,
    bow: h > 0 && inside > 0 ? (middle / inside - ends / (2 * third)) / h : 0, heightAtr: atr > 0 ? h / atr : 0, share: hi > lo ? h / (hi - lo) : 0, size: hi > lo ? h / (hi - lo) * n : 0, still: still / n,
    entry: ENTRY_BACK, head: h > 0 && rt > rb ? 1 - (rt - rb) / h : 0, halves: 0, leg: 0, turns: 0, level: 0, step: 0, far: 0, real: 0, full: 1, second: 1, prices: 0 };
}
/** the turns of the box of bars s to e in time order, read on its bodies: a leg from one line's side to the other's is at least
    `least` of the box's height */
function eachTurn(v: Pick<View, 'cl' | 'op'>, s: number, e: number, top: number, bot: number, least: number, turn: (x: number, side: 'top' | 'low') => void): void {
  const need = least * (top - bot); let hi = s, lo = s, hv = v.cl[s], lv = v.cl[s], d = 0;
  for(let x = s + 1; x <= e; x++){
    const o = v.op[x], y = v.cl[x], a = o > y ? o : y, b = o < y ? o : y;
    if(d >= 0 && a > hv){ hi = x; hv = a } if(d <= 0 && b < lv){ lo = x; lv = b }
    const fell = d >= 0 && x > hi && hv - b >= need, rose = d <= 0 && x > lo && a - lv >= need;
    if(fell && (!rose || hi <= lo)){ turn(hi, 'top'); d = -1; lo = x; lv = b } else if(rose){ turn(lo, 'low'); d = 1; hi = x; hv = a }
  }
  if(d === 1) turn(hi, 'top'); else if(d === -1) turn(lo, 'low');
}
/** whether the price came to its level p at bar x from the other side: before it a body stands at least `need` away on that side, and none past it on
    the way. The bar a falling price passes on its way down is no swing high, the first candles of a rise are no swing low */
export function cameTo(v: Pick<View, 'cl' | 'op'>, x: number, side: 'top' | 'low', p: number, need: number): boolean {
  for(let i = x - 1; i >= Math.max(0, x - SWING_BACK); i--){
    const o = v.op[i], y = v.cl[i], a = o > y ? o : y, b = o < y ? o : y;
    if(side === 'top' ? a > p : b < p) return false;
    if(side === 'top' ? p - b >= need : a - p >= need) return true;
  }
  return false;
}
export const SWING_BACK = 90;
/** the real swings of the box of bars s to e: its turns the price came to and left again, each by a leg of at least `least` of the
    height. The first turn may be no more than a bar the price passed on its way into the box, the last is the way to the breakout.
    real: how many. held: whether each line is one a real swing or the way to the breakout set, and not that first bar. full: how far
    from its line the farthest of four real swings in a row stands, two tops and two bottoms, at the best such four (share of the
    height, on the body or the wick, whichever is nearer; 1 when there are no four): a channel complete on both lines */
export function realSwings(v: Pick<View, 'cl' | 'op' | 'hi' | 'lo'>, s: number, e: number, top: number, bot: number, least: number): { real: number; held: boolean; full: number } {
  const T: { x: number; at: 'top' | 'low'; p: number }[] = [];
  eachTurn(v, s, e, top, bot, least, (x, at) => { const y = v.cl[x], o = x === s ? y : v.op[x]; T.push({ x, at, p: at === 'top' ? (o > y ? o : y) : (o < y ? o : y) }) });
  if(T.length < 2) return { real: 0, held: false, full: 1 };
  const h = top - bot, came = cameTo(v, T[0].x, T[0].at, T[0].p, least * h), gaps: number[] = [];
  for(let k = came ? 0 : 1; k < T.length - 1; k++){
    const { x, at, p } = T[k]; let g = at === 'top' ? top - p : p - bot;
    for(let i = Math.max(s, x - 1); i <= Math.min(e, x + 1); i++) g = Math.min(g, Math.max(0, at === 'top' ? top - v.hi[i] : v.lo[i] - bot));
    gaps.push(g / h);
  }
  let full = 1; for(let k = 3; k < gaps.length; k++) full = Math.min(full, Math.max(gaps[k - 3], gaps[k - 2], gaps[k - 1], gaps[k]));
  return { real: gaps.length, held: came || T[0].p !== (T[0].at === 'top' ? top : bot), full };
}
/** how many turns the box has, and the bars of a leg on average (leg_bars) */
export function boxTurns(v: Pick<View, 'cl' | 'op'>, s: number, e: number, top: number, bot: number, least: number): { turns: number; leg: number } {
  let first = -1, last = -1, n = 0; eachTurn(v, s, e, top, bot, least, x => { if(n++ === 0) first = x; last = x });
  return { turns: n, leg: n > 1 ? (last - first) / (n - 1) : 0 };
}
/** tops_bottoms_level of the box of bars s to e: the second nearest of its tops to the upper line, and of its bottoms to the lower
    one, the farther of the two (share of the height): 0 when two tops and two bottoms, each a turn of its own after a leg of at
    least `least` of the height, touch their lines. A wick within a bar of the turn may do the touching; 1 when a line has but one turn */
export function levelOf(v: Pick<View, 'cl' | 'op' | 'hi' | 'lo'>, s: number, e: number, top: number, bot: number, least: number): number {
  const h = top - bot, near: Record<'top' | 'low', [number, number]> = { top: [1, 1], low: [1, 1] };
  eachTurn(v, s, e, top, bot, least, (x, side) => {
    let gap = Infinity; for(let i = Math.max(s, x - 1); i <= Math.min(e, x + 1); i++) gap = Math.min(gap, side === 'top' ? top - v.hi[i] : v.lo[i] - bot);
    const g = Math.max(0, gap) / h, q = near[side]; if(g < q[0]) { q[1] = q[0]; q[0] = g } else if(g < q[1]) q[1] = g;
  });
  return Math.max(near.top[1], near.low[1]);
}
/** tops_step of the box of bars s to e: the greatest step from one turn at a line to the next at the same line (share of the height),
    each step read on the bodies or on the wicks, whichever stand nearer. `side`: the line the box breaks through */
export function stepOf(v: Pick<View, 'cl' | 'op' | 'hi' | 'lo'>, s: number, e: number, top: number, bot: number, least: number, side: 'top' | 'low'): number {
  let body = NaN, wick = NaN, out = 0;
  eachTurn(v, s, e, top, bot, least, (x, at) => {
    if(at !== side) return;
    const o = x === s ? v.cl[x] : v.op[x], y = v.cl[x], b = side === 'top' ? Math.max(o, y) : Math.min(o, y); let w = side === 'top' ? -Infinity : Infinity;
    for(let i = Math.max(s, x - 1); i <= Math.min(e, x + 1); i++) w = side === 'top' ? Math.max(w, v.hi[i]) : Math.min(w, v.lo[i]);
    if(body === body) out = Math.max(out, Math.min(Math.abs(b - body), Math.abs(w - wick)));
    body = b; wick = w;
  });
  return out / (top - bot);
}
/** price_steps of the box of bars s to e: how many different prices its bodies open and close at, counted to PRICES_MOST. A cheap stock moves
    by whole price steps; a box three of them high turns from line to line with every trade */
export const PRICES_MOST = 12;
export function pricesOf(v: Pick<View, 'cl' | 'op'>, s: number, e: number): number {
  const seen: number[] = [], near = (p: number) => { for(const q of seen) if(Math.abs(q - p) <= 1e-9 * Math.abs(p)) return true; return false };
  for(let x = s; x <= e && seen.length < PRICES_MOST; x++){ if(!near(v.cl[x])) seen.push(v.cl[x]); if(x > s && !near(v.op[x])) seen.push(v.op[x]) }
  return Math.min(seen.length, PRICES_MOST);
}
/** halves_apart of the box of bars s to e: cut in two anywhere in its middle fifth, how far the highest and the lowest body of
    each part stand from the box's lines, the four together, at the worst cut (share of the height): 0 when both parts reach
    both lines. At the worst cut, so that a line one bar in the middle holds is no part's */
export function halvesApart(v: Pick<View, 'cl' | 'op'>, s: number, e: number, top: number, bot: number): number {
  const n = e - s + 1, h = top - bot, from = s + Math.floor(0.4 * n), to = s + Math.ceil(0.6 * n), after: number[] = []; let u = -Infinity, d = Infinity, out = 0;
  const read = (x: number) => { const y = v.cl[x], o = x === s ? y : v.op[x], p = o > y ? o : y, q = o < y ? o : y; if(p > u) u = p; if(q < d) d = q };
  for(let x = e; x >= from; x--){ read(x); if(x <= to) after[x - from] = top - u + (d - bot) }
  u = -Infinity; d = Infinity;
  for(let x = s; x < to; x++){ read(x); const c = after[x + 1 - from]; if(c !== undefined && top - u + (d - bot) + c > out) out = top - u + (d - bot) + c }   // cut after bar x
  return h > 0 ? out / h : 0;
}
/** entry_bars above of the box that starts at s; ENTRY_BACK when there is no such peak in that many bars */
export const ENTRY_BACK = 60;
export function entryBars(v: Pick<View, 'cl' | 'op' | 'd'>, s: number, top: number, bot: number, sideZone: number): number {
  /* a price peak stands over the view's upper line, or in the mirrored view under its lower one */
  const up = v.d === 1, over = up ? top + sideZone * (top - bot) : bot - sideZone * (top - bot); let peak = false;
  for(let x = s; x >= Math.max(0, s - ENTRY_BACK + 1); x--){
    const o = v.op[x], y = v.cl[x], a = o > y ? o : y, b = o < y ? o : y;
    const high = up ? a >= over : b <= over, low = up ? b <= bot : a >= top;
    /* a candle that spans both rose to the peak, or fell from it: then the low came after, and is no start of the rise */
    if(low && (peak || (high && (up ? y > o : y < o)))) return s - x;
    if(high) peak = true;
  }
  return ENTRY_BACK;
}
/** the limits a box of this size is judged by */
export const limitsOf = (k: SidewaysConfig, size: number): SidewaysLimits => size < k.lowerTfSize ? k.low : k.main;

/** of the boxes broken by one bar the greatest is shown: the longest that is level and well touched (its bars, less what its
    closes lean, less what it lacks of eight touches) */
const weight = (f: BoxFigures): number => f.bars * (1 - Math.min(1, Math.abs(f.slope))) * Math.min(1, f.touches / 8);
/** the rules of a box, from its figures */
function rules(env: Env, f: BoxFigures): Check[] {
  const m = limitsOf(env.config.sideways, f.size), full = m.maxFull > 0 && f.full <= m.maxFull;   // complete on both lines: longer, bent or with one turn that stops short, it is a channel all the same
  return [check('box_bars', f.bars, '>=', m.minBars), check('box_bars_max', f.bars, '<=', full ? Math.max(m.maxBars, m.fullBars) : m.maxBars), check('box_height_atr', f.heightAtr, '>=', m.minHeightAtr), check('box_height_to_range', f.share, '<=', m.maxShare),
    check('line_touches', f.touches, '>=', m.minTouches), check('each_line_touches', Math.min(f.up, f.down), '>=', m.minEach), check('side_swings', f.swings, '>=', m.minSwings), check('one_side', f.oneSide, '<=', m.maxOneSide), check('middle_crossings', f.cross, '>=', m.minCross),
    check('closes_level', Math.abs(f.slope), '<=', m.maxSlope), check('closes_not_bent', Math.abs(f.bow), '<=', full ? 1 : m.maxBow), check('entry_bars', f.entry, '>=', m.minEntryBars), check('entry_height', f.head, '<=', m.maxHead), check('halves_apart', f.halves, '<=', m.maxHalves), check('turns', f.turns, '>=', m.minTurns), check('tops_bottoms_level', f.level, '<=', m.maxLevel), check('tops_step', f.step, '<=', m.maxStep), check('bottoms_step', f.far, '<=', full ? 1 : m.maxFar), check('real_swings', f.real, '>=', m.minReal), check('second_touch', f.second, '<=', m.maxSecond), check('price_steps', f.prices, '>=', m.minPrices), check('leg_bars', f.leg, '>=', m.minLeg), check('bars_without_range', f.still, '<=', env.config.maxStillShare)];
}
/** whether the rules read in one pass over the box (boxFigures) leave it a chance: most starts end here, and the figures that walk the box
    again are read for the others alone. What a complete channel is excused from (`rules`) is not asked here */
function hopeful(env: Env, f: BoxFigures): boolean {
  const m = limitsOf(env.config.sideways, f.size);
  return f.bars >= m.minBars && f.bars <= Math.max(m.maxBars, m.fullBars) && f.heightAtr >= m.minHeightAtr && f.share <= m.maxShare && f.touches >= m.minTouches && Math.min(f.up, f.down) >= m.minEach && f.swings >= m.minSwings
    && f.oneSide <= m.maxOneSide && f.cross >= m.minCross && Math.abs(f.slope) <= m.maxSlope && f.head <= m.maxHead && f.still <= env.config.maxStillShare;
}
const figures = (c: Cand): BoxFigures => c.data as unknown as BoxFigures;

export const sideways: Detector = {
  family: 'sideways', everyBar: true, quietBeforeBreakout: true,
  propose(env, v, _sw, t) {
    const k = env.config.sideways, least = Math.min(k.main.minBars, k.low.minBars), most = Math.max(k.main.maxBars, k.low.maxBars, k.main.fullBars, k.low.fullBars), y = v.cl[t], beyond = y - env.config.breakoutBufferAtr * (env.atr[t] as number ?? 0);
    let top = -Infinity, bot = Infinity, a: number | null = null;
    const best: { main: Found | null; low: Found | null } = { main: null, low: null };
    for(let s = t - 1; s >= Math.max(0, t - most); s--){
      const c = v.cl[s], hi = c > top ? c : top, lo = c < bot ? c : bot;                         // the start bar: its close alone
      if(!(beyond > hi)) break;                                                                  // from here back the close of t leaves no box
      /* the box starts on one of its lines, as the user draws it (gallery SM5 t01, SE8 g17) */
      if(t - s >= least && hi > lo && (v.hi[s] >= hi - k.touchZone * (hi - lo) || v.lo[s] <= lo + k.touchZone * (hi - lo))){
        a ??= typeof env.atr[t - 1] === 'number' ? env.atr[t - 1] as number : 0;
        const f = boxFigures(v, s, t - 1, hi, lo, a, k), size = f.size < k.lowerTfSize ? 'low' : 'main', w = weight(f), was = best[size];
        if(was !== null && w <= was.w) { const o = v.op[s]; top = o > hi ? o : hi; bot = o < lo ? o : lo; continue }
        if(!hopeful(env, f)){ const o = v.op[s]; top = o > hi ? o : hi; bot = o < lo ? o : lo; continue }
        f.entry = entryBars(v, s, hi, lo, k.sideZone);
        f.halves = halvesApart(v, s, t - 1, hi, lo); const z = boxTurns(v, s, t - 1, hi, lo, k.legShare); f.turns = z.turns; f.leg = z.leg; f.second = levelOf(v, s, t - 1, hi, lo, k.levelShare); f.level = f.share >= k.fatFrom ? f.second : 0; f.prices = pricesOf(v, s, t - 1); f.step = stepOf(v, s, t - 1, hi, lo, k.legShare, 'top'); f.far = stepOf(v, s, t - 1, hi, lo, k.legShare, 'low'); const w3 = realSwings(v, s, t - 1, hi, lo, k.swingShare); f.real = w3.held ? w3.real : 0; f.full = w3.held ? w3.full : 1;
        if(rules(env, f).every(x => x.pass)) best[size] = { s, top: hi, bot: lo, f, w };
      }
      const o = v.op[s]; top = o > hi ? o : hi; bot = o < lo ? o : lo;
    }
    const type = v.d === 1 ? 'resistance_breakout' as const : 'support_breakdown' as const, out: Draft[] = [];
    for(const b of [best.main, best.low]) if(b) out.push({ id: `${type}:${env.key(b.s) ?? String(b.s)}:${env.key(t) ?? String(t)}`, type, anchorsKey: `${b.s}:${t}`,
      pts: [{ role: 'box_start', x: b.s, p: v.cl[b.s], kind: 'H', knownAt: b.s }], runRole: 'box_low', data: { top: b.top, bot: b.bot, at: t, weight: b.w, ...b.f }, staticChecks: [] });
    return out;
  },
  /* the upper line, a price from the breakout bar on; before it a level no close reaches (core.ts reads the box's bars again
     on their way to that bar) */
  line: (c, u) => u >= c.data.at ? c.data.top : c.d === 1 ? Number.MAX_VALUE : -Number.MIN_VALUE,
  gates: (env, c) => rules(env, figures(c)),
  passes: () => false,                                                                           // no pattern before its breakout
  over: () => null,
  measure: c => ({ M: c.data.top - c.data.bot, I: c.data.bot }),
  lines(c) {
    const s = c.pts[0].x, e = c.data.at - 1;
    return [{ role: 'upper', a: [s, c.data.top], b: [e, c.data.top] }, { role: 'lower', a: [s, c.data.bot], b: [e, c.data.bot] }];
  },
  fingerprint(_env, c) {
    const f = figures(c);
    return { box_bars: f.bars, box_height_atr: f.heightAtr, box_height_to_range: f.share, box_size: f.size, line_touches: f.touches, upper_line_touches: f.up, lower_line_touches: f.down, side_swings: f.swings, one_side: f.oneSide, middle_crossings: f.cross, closes_slope: f.slope, closes_bow: f.bow, entry_bars: f.entry, entry_height: f.head, halves_apart: f.halves, leg_bars: f.leg, turns: f.turns, tops_bottoms_level: f.level, tops_step: f.step, bottoms_step: f.far, real_swings: f.real, channel_full: f.full, second_touch: f.second, price_steps: f.prices };
  },
  lowerTimeframe: (env, c) => c.data.size < env.config.sideways.lowerTfSize,
  group: c => `c${c.data.at}`,
  order: c => [-c.data.weight, c.pts[0].x],
  again(later, first, v) {
    if(later.pts[0].x >= (first.confirmedAt as number)) return false;
    for(let x = (first.confirmedAt as number) + 1; x < (later.confirmedAt as number); x++) if(v.cl[x] <= (first.data.top + first.data.bot) / 2) return false;
    return true;
  },
};
interface Found { s: number; top: number; bot: number; f: BoxFigures; w: number }
