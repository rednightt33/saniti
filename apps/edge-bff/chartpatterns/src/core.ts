/* EXEC-CHART-PATTERNS: the shared causal replay of the chart pattern engine. One life cycle for every pattern family
   (flag.ts, reversal.ts, consolidation.ts, cup.ts); a family gives the shapes, this file gives the time.

   The bars are read once, in order; at bar t the engine knows the bars up to t and nothing later:
   - a pivot of scale s at bar i is known at bar i + s (pivots.ts); every indicator series read is causal (the
     Terminal's own formulas, calc/indicators.ts F);
   - a candidate is proposed by a family's detector from the swing view of one scale, at the bar its newest pivot became
     known. Its confirmed anchors are pivots; its LAST anchor is the running extreme after them (the lowest low so far, in
     the view), not a pivot that needs s more bars: a pattern often breaks out within a bar or two of its last low, and a
     breakout that waited for that pivot would be dated late or missed. The candidate first catches up on the bars
     between its newest pivot and the bar that pivot became known (nothing is announced for those; a breakout in them
     ends it: it happened before the structure was known), then lives bar by bar;
   - stages: forming (the family's rules pass, the last anchor still fresh), awaiting (it has stood for the scale's
     bars), confirmed (a close beyond the family's breakout line: geometry, target and invalidation are frozen at that
     bar), then reached, failed, expired or ambiguous from the next bar on. No signal is ever dated before its structure
     was known;
   - every detector is written once, for the side that breaks UP, and run on two views of the bars: the bars themselves
     and their mirror (highs and lows swapped, prices negated inside the engine only). Every price that leaves the engine
     is a real one; a target that would be at or below zero is null (the user 2026-12-14, CP13: such a breakdown is
     still reported, without a target; it can fail or expire, never reach).
   Pure module: no DOM, no Node API, no clock. */
import { F, type Bars } from '../../terminal/src/calc/indicators.ts';
import { BarLength, barMinutes } from './barlength.ts';
import { configHash, configProblems, type PatternConfig } from './config.ts';
import { features, num, type Feats } from './features.ts';
import { Swings, highPivotAt, lowPivotAt, type Pivot } from './pivots.ts';
import type { Anchor, Check, Dir, Line, Pattern, PatternEvent, PatternType, Rejection, ScanResult, Stage } from './types.ts';

export type State = 'pending' | Stage | 'dead';
const TERMINAL = new Set<State>(['reached', 'failed', 'expired', 'ambiguous', 'dead']);
const ENDED = new Set<string>(['reached', 'failed', 'expired', 'ambiguous']);

/** One orientation of the bars: `d` 1 = as they are, -1 = mirrored (hi = -low, lo = -high, cl = -close). */
export interface View { d: Dir; hi: Float64Array; lo: Float64Array; cl: Float64Array; op: Float64Array }
/** A confirmed anchor of a candidate, in view prices; `kind` is its kind in the view. */
export interface Point { role: string; x: number; p: number; kind: 'H' | 'L'; knownAt: number }
export interface Cand {
  id: string; family: string; type: PatternType; d: Dir; scale: number; scales: number[];
  /** the confirmed anchors, in time order, and the role of the running last low */
  pts: Point[]; runRole: string;
  /** a point before the first anchor that is no part of the shape: the start of the move into it (reversal.ts `lead_in`,
      CP82), reported as the first anchor; never read by the life cycle (times.start, the lines, the levels) */
  lead?: Point;
  /** the running last low after the newest confirmed anchor (x4 -1: none yet) */
  x4: number; p4: number;
  /** the last bar at which the breakout line was a price (above zero): a sloping line drawn on far enough leaves the
      price range, and the candidate ends there */
  lineAt: number;
  /** the family's own figures, fixed when the candidate was proposed */
  data: Record<string, number>;
  state: State; reported: boolean; firstSeen: number; structureComplete: number | null;
  confirmedAt: number | null; outcomeAt: number | null;
  /** frozen at the breakout, in view prices: line, target, invalidation, height */
  B: number; T: number; I: number; M: number;
  staticChecks: Check[]; checks: Check[]; passedAtConfirm: boolean; deadReason: string | null;
  /** the bar its rules were last only asked at (Detector.passes); -1 or none: `checks` are stated already */
  gatedAt?: number;
  /** its rules passed on a live bar (Detector.shownFirst) */
  passed?: boolean;
}
export interface Env { n: number; config: PatternConfig; atr: (number | null)[]; key: (i: number) => string | null;
  /** Bollinger %B per bar (the band pole finder of pole.ts reads it; a value at x uses bars up to x) */
  pctb?: ArrayLike<number | null> }
/** a draft may bring its running last low (x4, p4) when its shape began before its last point: wave.ts's continued box
    (CP117), whose low may stand before the failed breakout it is proposed on */
export type Draft = Pick<Cand, 'id' | 'type' | 'pts' | 'runRole' | 'lead' | 'data' | 'staticChecks'> & { anchorsKey: string; x4?: number; p4?: number };
export interface Detector {
  family: string;
  /** nothing of a candidate is announced before its breakout (a family whose candidates overlap by the hundred while
      they form: sideways.ts, one box per start bar); one that ends unbroken is never listed */
  quietBeforeBreakout?: boolean;
  /** whether this reading's breakout counts only when its rules passed on some bar before it: one first seen on its own breakout bar is
      none (the short continuation, re-check rc1 B1-4, ERRORS M1327; check round 2026-12-26, E2-2) */
  shownFirst?(c: Cand): boolean;
  /** its candidates start with a pole of pole.ts (asked a second time for the pole's nearer start: config.poleStartFar) */
  usesPole?: boolean;
  /** asked at every bar, and not when a swing point becomes known: a family whose shape is found at its breakout, looking
      back from it (sideways.ts) */
  everyBar?: boolean;
  /** New candidates from one scale's swing view (highs and lows in turn, view kinds), called at the bar its newest
      point, a view high, became known. A draft's static checks have all passed; a refusal names its rule. */
  propose(env: Env, v: View, sw: Pivot[], t: number): (Draft | { refused: string; anchors: number[] })[];
  /** the breakout line at bar x (view price). A line that follows the bars (a tight flag's) reads the view, and only
      bars before x */
  line(c: Cand, x: number, v: View): number;
  /** the rules that read the running last low, at bar u */
  gates(env: Env, c: Cand, v: View, u: number): Check[];
  /** whether every rule of `gates` passes at bar u, without stating them: the same rules (one list, `Rule` below), the ones
      that read the whole pattern asked last. It changes nothing in its candidate but what `gates` would. The core then
      states a waiting candidate's checks once, for the bar they were last read at (settle), and not at every bar
      (ERRORS M1339: a scan took twice the time, most of it on candidates whose cheap rules failed) */
  passes?(env: Env, c: Cand, v: View, u: number): boolean;
  /** before the breakout: the reason the candidate is over at bar u (a rule that cannot recover), or null */
  over(env: Env, c: Cand, v: View, u: number): { how: 'expired' | 'failed'; reason: string } | null;
  /** at bar u, in view prices: the measured height and the invalidation level; `pole` true when the height is the
      pattern's pole (its target is then the line + config.poleTargetK x M, CP69 B; else targetK x M) */
  measure(c: Cand, u: number): { M: number; I: number; pole?: boolean };
  /** the lines to draw, in view prices, as far as bar `end` */
  /** `level`: the breakout level the pattern reports at this bar (levels.breakout, in view prices), for a family whose
      line before the breakout is not a fixed anchor (the continuation's box top; ERRORS M1328) */
  lines(c: Cand, end: number, level?: number): { role: Line['role']; a: [number, number]; b: [number, number] }[];
  fingerprint(env: Env, c: Cand, v: View, f: Feats, ref: number): Record<string, number | null>;
  /** marks of a pattern (a level of quality the page can filter on; never a gate), read at bar `ref`: its breakout bar, or
      before the breakout the newest bar (the bar it ended at) */
  marks?(env: Env, c: Cand, v: View, f: Feats, ref: number): { textbook?: boolean; volumeDriesUp?: boolean; tidy?: boolean };
  /** at bar `ref` the pattern is small enough to read as one of a lower timeframe: its flag `lowerTimeframe`, from the
      first bar it is listed (EXEC-CHART-PATTERNS CP205 (2)), and what the profile's minBarMinutesLowerTf holds back */
  lowerTimeframe?(env: Env, c: Cand, ref: number): boolean;
  /** at bar u the candidate's breakout is not judged: another reading of the family holds the structure at that bar and
      its own line is not passed (the continuation's short reading while the box reading shows the pause; ERRORS M1329).
      The bar is then read as any other bar of the candidate; read from bars up to u only */
  holds?(env: Env, c: Cand, v: View, u: number): boolean;
  /** one signal per group: the patterns of a group are duplicates of its first (group key, then the order after
      "breakout confirmed first": smaller sorts first) */
  group(c: Cand): string; order(c: Cand): number[];
  /** of the readings of one structure with the group's first name and breakout bar, the one whose drawing fits the price
      best is shown (CP140): figures to sort by, smallest first, read from bars up to the breakout only. The type, the bar
      and so every event and signal are those of the group's first; without it the first is shown */
  fit?(env: Env, c: Cand, v: View): number[];
  /** the points that make a reading the pattern it is: of two shown readings of one type and direction with the same
      key, one is shown (ERRORS M1311: a double or triple was reported twice, with another bar as its neckline point).
      Without it only the group decides */
  same?(c: Cand, env: Env): string | string[];
  /** whether a later breakout is the one already shown, seen again (the same way, a box that began before that breakout and
      whose price never came back; sideways.ts): it is hidden behind the first. Reads bars up to the later breakout only, so
      what was shown stays shown */
  again?(later: Cand, first: Cand, v: View): boolean;
}
/** the multiple of the height a target lies beyond the breakout line: poleTargetK where the height is a pole (CP69 B: "yang
    sifatnya pole, targetnya kita potong 80%"), targetK otherwise */
export const targetK = (config: PatternConfig, m: { pole?: boolean }): number => m.pole ? config.poleTargetK : config.targetK;
/** two figures nearer than this share of themselves are one: a value exactly on a limit, or a close exactly on a line, was read by the last
    bit of its rounding, so a type and its mirror could part on it (check round 2026-12-26, E1-4). A share, never an amount: some rules
    read prices, and a coin's may all be smaller than any amount (ERRORS M1130); a value is told from a limit of 0 as before */
export const TIE = 1e-9;
export const check = (rule: string, value: number, op: Check['op'], limit: number): Check => {
  const size = Math.max(Math.abs(value), Math.abs(limit)), tie = size < Infinity ? TIE * size : 0;     // an endless figure (no point to measure) is no tie
  return { rule, value, op, limit, pass: op === '<=' ? value <= limit + tie : op === '>=' ? value >= limit - tie : op === '>' ? value > limit + tie : value < limit - tie };
};
/** a price beyond a line: past it by more than the rounding of its own arithmetic */
export const beyondLine = (price: number, line: number): boolean => price - line > TIE * Math.abs(line);

/** a rule of a family's list: stated already, or a function that states it where that reads many bars. Its place in the
    list is its place in the checks; null: the rule does not apply at this bar */
export type Rule = Check | (() => Check | null);
export const stated = (rules: Rule[]): Check[] => rules.map(r => typeof r === 'function' ? r() : r).filter((x): x is Check => x !== null);
/** how many bars from a to b have no range (their high is their low) */
export function stillBars(v: View, a: number, b: number): number { let n = 0; for(let x = a; x <= b; x++) if(v.hi[x] === v.lo[x]) n++; return n }
/** every rule passes: the ones stated already first, then the ones that read many bars, up to the first that fails */
export function allPass(rules: Rule[]): boolean {
  for(const r of rules) if(typeof r !== 'function' && !r.pass) return false;
  for(const r of rules) if(typeof r === 'function' && r()?.pass === false) return false;
  return true;
}

/** Scan one stock's bars of one timeframe. `bars.T`, when given, names each bar: keys that sort in time order, each
    after the one before it (the core's bar keys, 'YYYY-MM-DD' or 'YYYY-MM-DDTHH:MM', do). The bars must be complete,
    with finite prices above zero; a volume may be missing (NaN or null): the volume figures of the fingerprint are then
    null and `health.volumeCoverage` says how many bars had one. The keys also tell the bar's length (barlength.ts): a type
    the profile's `minBarMinutes` holds back on bars that short is never proposed; without readable keys every type is. */
export function scan(bars: Bars, config: PatternConfig, detectors: Detector[]): ScanResult {
  const problems = configProblems(config);
  if(problems.length) throw new Error('chart patterns: invalid profile: ' + problems.join('; '));
  const n = bars.C.length, key = (i: number) => bars.T ? bars.T[i] ?? null : null;
  const base = {
    engine: { profile: config.profile, configHash: configHash(config) },
    input: { bars: n, first: n ? key(0) : null, last: n ? key(n - 1) : null, barMinutes: barMinutes(bars.T) },
  };
  let withVolume = 0;
  for(let i = 0; i < n; i++){ const w = bars.V?.[i]; if(typeof w === 'number' && Number.isFinite(w) && w >= 0) withVolume++ }
  const volumeCoverage = n ? withVolume / n : 0;
  const empty = (status: 'insufficient_history' | 'bad_data', detail: string): ScanResult =>
    ({ ...base, health: { status, detail, volumeCoverage }, patterns: [], events: [], rejections: [] });
  for(const k of ['O', 'H', 'L', 'V'] as const) if(!bars[k] || bars[k].length !== n) return empty('bad_data', `column ${k}: ${bars[k] ? bars[k].length : 'no'} values for ${n} bars`);
  if(bars.T && bars.T.length !== n) return empty('bad_data', `column T: ${bars.T.length} keys for ${n} bars`);
  if(bars.T) for(let i = 1; i < n; i++) if(!(bars.T[i - 1] < bars.T[i])) return empty('bad_data', `bar ${i} (${bars.T[i]}): its key is not after the bar before it (${bars.T[i - 1]}); keys must be unique and in time order`);
  const O = Float64Array.from(bars.O as number[]), H = Float64Array.from(bars.H as number[]),
    L = Float64Array.from(bars.L as number[]), C = Float64Array.from(bars.C as number[]);
  for(let i = 0; i < n; i++){
    const ok = [O[i], H[i], L[i], C[i]].every(v => Number.isFinite(v) && v > 0) && H[i] >= Math.max(O[i], C[i]) && L[i] <= Math.min(O[i], C[i]);
    if(!ok) return empty('bad_data', `bar ${i}${key(i) ? ' (' + key(i) + ')' : ''}: a price is missing, not above zero, or outside its high and low`);
  }
  const maxScale = Math.max(...config.scales);
  if(n < config.atrLength + 4 * maxScale + 4) return empty('insufficient_history', `${n} bars: fewer than the ${config.atrLength + 4 * maxScale + 4} the profile needs`);

  const atr = F.atr(bars, { length: config.atrLength }).atr;
  const env: Env = { n, config, atr, key, pctb: config.bandPole ? F.bollinger_pctb(bars, {}).percent_b : undefined };
  const envNear: Env | null = config.poleStartFar ? { ...env, config: { ...config, poleStartFar: false } } : null;
  const neg = (a: Float64Array) => a.map(v => -v);
  const views: View[] = [{ d: 1, hi: H, lo: L, cl: C, op: O }, { d: -1, hi: neg(L), lo: neg(H), cl: neg(C), op: neg(O) }];
  const viewOf = (c: Cand) => views[c.d === 1 ? 0 : 1], detOf = new Map(detectors.map(d => [d.family, d]));
  const swings = new Map<string, Swings>();
  /* the candidates still followed, each with its family, its view and the bar its anchors were known at */
  const live: { c: Cand; det: Detector; v: View; from: number }[] = [], all: Cand[] = [], byAnchors = new Map<string, Cand>();
  const events: PatternEvent[] = [], rejections: Rejection[] = [];
  const emit = (t: number, c: Cand, type: PatternEvent['type'], detail?: string) =>
    events.push({ t, id: c.id, type, stage: c.state as PatternEvent['stage'], ...(detail ? { detail } : {}) });
  const end = (c: Cand, t: number, state: State, reason: string, announce: boolean) => {
    c.state = state; c.deadReason = reason;
    if(state !== 'dead') c.outcomeAt = t;
    if(announce && c.reported) emit(t, c, state === 'dead' ? 'dead' : 'outcome', reason);
  };

  /* ---- one bar of one candidate. `isLive` is false while a new candidate catches up ---- */
  const step = (det: Detector, c: Cand, v: View, u: number, isLive: boolean) => {
    if(TERMINAL.has(c.state)) return;
    if(c.state === 'confirmed'){
      const hitT = c.d * c.T > 0 && v.hi[u] >= c.T, hitI = v.lo[u] < c.I;   // a pattern without a target can fail or expire, never reach
      if(hitT && hitI) end(c, u, 'ambiguous', 'target and invalidation in one bar', isLive);
      else if(hitT) end(c, u, 'reached', 'target', isLive);
      else if(hitI) end(c, u, 'failed', 'invalidation', isLive);
      else if(u - (c.confirmedAt as number) >= config.maxOutcomeBars) end(c, u, 'expired', 'no outcome in time', isLive);
      return;
    }
    /* an end before the breakout is an outcome of a pattern that was reported; one never reported, or too small for these
       bars when it ends (tooSmall), is withdrawn */
    const ended = (how: 'expired' | 'failed'): State => c.reported && !tooSmall(det, c, v, u) ? how : 'dead';
    const line = det.line(c, u, v), buffer = config.breakoutBufferAtr * (num(atr[u]) ?? 0), isPrice = c.d * line > 0;
    if(isPrice) c.lineAt = u;
    const expired = det.over(env, c, v, u);
    if(expired && expired.how === 'expired') return end(c, u, ended('expired'), expired.reason, isLive);
    /* no level at or below zero leaves the engine: a sloping breakout line (a neckline, later a triangle's or a wedge's
       side) that has run out of the price range ends the candidate */
    if(!isPrice) return end(c, u, ended('expired'), 'breakout line left the price range', isLive);
    /* the breakout line stands beyond the level that ends the pattern (its invalidation), or there is no pattern to break out: a
       falling edge that has run past the pullback's own low gave a bullish breakout on a new low, with its invalidation over its
       entry (check round 2026-12-26, E1-1: BRIS 1h). The pattern waits: a new low moves its line, or its time runs out */
    const past = () => c.x4 >= 0 && !beyondLine(line, det.measure(c, u).I);
    if(beyondLine(v.cl[u], line + buffer) && !(isLive && (past() || (c.x4 >= 0 && det.holds?.(env, c, v, u))))){
      if(!isLive) return end(c, u, 'dead', 'breakout before the structure was known', false);
      if(c.x4 < 0) return end(c, u, 'dead', 'breakout without a last low', true);
      if(!c.passed && det.shownFirst?.(c)) return end(c, u, 'dead', 'breakout of a pattern no bar had shown', true);
      const g = det.gates(env, c, v, u);
      c.checks = c.staticChecks.concat(g); c.gatedAt = -1;
      if(!g.every(x => x.pass)) return end(c, u, 'dead', 'breakout while a rule fails: ' + g.filter(x => !x.pass).map(x => x.rule).join(', '), true);
      if(tooSmall(det, c, v, u)) return end(c, u, 'dead', 'a lower timeframe pattern on bars this short', true);
      const m = det.measure(c, u), { M, I } = m, B = line, T = B + targetK(config, m) * M;
      const hasTarget = c.d * T > 0;                                      // module header: a target at or below zero is null
      c.B = B; c.T = T; c.I = I; c.M = M; c.confirmedAt = u; c.state = 'confirmed';
      if(c.structureComplete === null) c.structureComplete = u;
      if(!c.reported) { c.reported = true; c.firstSeen = u }
      emit(u, c, 'confirmed');
      if(v.lo[u] < I) end(c, u, 'ambiguous', 'invalidation touched on the breakout bar', true);
      else if(hasTarget && v.cl[u] >= T) { c.passedAtConfirm = true; end(c, u, 'reached', 'target passed at the breakout', true) }
      return;
    }
    /* the bar's low is read as the new last low for the rules of over(), which judge the shape with it; when over() ends the
       pattern on this bar, that bar was the move that broke it, not a part of it: the last low, its time and the bar the
       structure was complete go back to what they were, so the levels and the anchors of the ended pattern are the
       structure's own (ERRORS M959: a wedge that closed below its lower line was given that bar's low as its last low, its
       height measured to it, a target of +99.8 % and an invalidation 1,335 on SSIA daily) */
    const was = { x4: c.x4, p4: c.p4, sc: c.structureComplete };
    if(c.x4 < 0 || v.lo[u] < c.p4) { c.x4 = u; c.p4 = v.lo[u]; c.structureComplete = null }
    const failed = det.over(env, c, v, u);
    if(failed && failed.how === 'failed') {
      if(was.x4 >= 0) { c.x4 = was.x4; c.p4 = was.p4; c.structureComplete = was.sc }
      return end(c, u, ended('failed'), failed.reason, isLive);
    }
    let ok: boolean;
    if(det.passes) { ok = det.passes(env, c, v, u); c.gatedAt = u }
    else { const g = det.gates(env, c, v, u); c.checks = c.staticChecks.concat(g); ok = g.every(x => x.pass) }
    if(ok && past()) ok = false;
    if(ok && isLive) c.passed = true;                                     // a pattern held back as too small for these bars could be shown all the same
    if(ok && tooSmall(det, c, v, u)) ok = false;
    const stage: State = !ok ? 'pending' : u >= c.x4 + c.scale ? 'awaiting' : 'forming';
    if(stage === 'awaiting' && c.structureComplete === null) c.structureComplete = u;
    if(stage === c.state && (c.reported || stage === 'pending' || !isLive)) return;   // a candidate that formed during its catch-up is announced on its first live bar
    c.state = stage;
    if(!isLive || det.quietBeforeBreakout) return;
    if(stage === 'pending') { if(c.reported) emit(u, c, 'stage', 'a rule fails for now'); return }
    if(!c.reported) { c.reported = true; c.firstSeen = u; emit(u, c, 'seen') } else emit(u, c, 'stage');
  };

  /* the checks of a candidate whose rules were only asked (Detector.passes), stated for the bar they were last asked at:
     nothing the rules read has changed since (a bar that ended it put its last low back) */
  const settle = (det: Detector, c: Cand, v: View) => {
    if(!(c.gatedAt! >= 0)) return;
    const g = det.gates(env, c, v, c.gatedAt!); c.checks = c.staticChecks.concat(g); c.gatedAt = -1;
  };

  /* a pattern small enough to be a lower timeframe's, on bars already shorter than the profile lets that be (config.ts
     minBarMinutesLowerTf): no pattern at this bar. It waits like one whose rule fails, is shown from the bar it has grown
     past the mark, and a breakout before that ends it, so it fires no event, no signal and hides no other reading */
  const tooSmall = (det: Detector, c: Cand, v: View, u: number): boolean => {
    const b = barLength.minutes;
    if(!det.lowerTimeframe || b === null || b >= config.minBarMinutesLowerTf) return false;
    settle(det, c, v);                                                    // a triple's mark is the way that judged it, known once its rules are stated
    return det.lowerTimeframe(env, c, u);
  };

  /* ---- the replay ---- */
  /* the bar length as the keys up to t tell it (barlength.ts; causal): a type the profile holds back on bars this short
     (minBarMinutes; CP68 A) is refused when it is proposed, so it never fires an event, a signal or a duplicate */
  const barLength = new BarLength(), heldBack = (type: string) => {
    const m = Object.hasOwn(config.minBarMinutes, type) ? config.minBarMinutes[type] : undefined, b = barLength.minutes;
    return m !== undefined && b !== null && b < m;
  };
  /** take a family's drafts of bar t in as candidates, and bring each up to that bar */
  const admit = (det: Detector, v: View, scale: number, drafts: ReturnType<Detector['propose']>, t: number) => {
    for(const draft of drafts){
     if('refused' in draft) { if(config.diagnostics && rejections.length < config.maxRejections) rejections.push({ t, dir: v.d, scale, reason: `${det.family}: ${draft.refused}`, anchors: draft.anchors }); continue }
     if(heldBack(draft.type)) { if(config.diagnostics && rejections.length < config.maxRejections) rejections.push({ t, dir: v.d, scale, reason: `${det.family}: bar_minutes (${barLength.minutes} < ${config.minBarMinutes[draft.type]} for ${draft.type})`, anchors: draft.pts.map(p => p.x) }); continue }
     /* a candidate on a pole the band finder found (pole.ts) is one of its own beside the swings' candidate on the same
        anchors: it never takes that one's place (the swings' pole may only be known later, at a larger scale) */
     const viaBand = draft.data.band === 1, sfx = (viaBand ? '|band' : '') + (draft.data.near === 1 ? '|near' : '');
     const k = `${det.family}|${v.d}|${draft.anchorsKey}${sfx}`;
     /* the same pole reached as the nearer start by one scale and as the only start by another is one candidate
        (review 2026-12-17: it was listed twice, as X and X:near) */
     const twinKey = draft.data.near === 1 ? k.slice(0, -'|near'.length) : `${k}|near`, twin = byAnchors.get(twinKey);
     const seen = byAnchors.get(k) ?? (twin && twin.data.P === draft.data.P ? twin : undefined);
     /* the scales that found it up to its breakout (or its end): a later one changes nothing known before */
     if(seen) { if(seen.confirmedAt === null && !TERMINAL.has(seen.state) && !seen.scales.includes(scale)) seen.scales.push(scale); continue }
     /* every field written out, in one order: each candidate is read at every bar, and one shape of object for all of
        them keeps those reads fast (a spread of the draft and a `delete` made each a slow one; ERRORS M1339) */
     const c: Cand = { id: draft.id + sfx.replaceAll('|', ':'), family: det.family, type: draft.type, d: v.d, scale, scales: [scale], pts: draft.pts, runRole: draft.runRole, lead: draft.lead,
       x4: draft.x4 ?? -1, p4: draft.p4 ?? NaN, lineAt: -1, data: draft.data, state: 'pending', reported: false,
       firstSeen: -1, structureComplete: null, confirmedAt: null, outcomeAt: null, B: NaN, T: NaN, I: NaN, M: NaN,
       staticChecks: draft.staticChecks, checks: draft.staticChecks, passedAtConfirm: false, deadReason: null, gatedAt: -1, passed: false };
     byAnchors.set(k, c); all.push(c); live.push({ c, det, v, from: c.pts[c.pts.length - 1].knownAt });
     for(let u = c.pts[c.pts.length - 1].x + 1; u <= t && !TERMINAL.has(c.state); u++) step(det, c, v, u, u === t);
    }
  };
  for(let t = 0; t < n; t++){
    barLength.push(key(t));
    for(let k = 0; k < live.length; k++){
      const x = live[k];
      if(x.from < t) step(x.det, x.c, x.v, t, true);
    }
    for(const v of views) for(const scale of config.scales){
      const id = `${v.d}|${scale}`;
      let sw = swings.get(id); if(!sw) swings.set(id, sw = new Swings());
      const h = highPivotAt(v.hi, t, scale), l = lowPivotAt(v.lo, t, scale);
      const lastKind = sw.points[sw.points.length - 1]?.kind;
      const order = lastKind === 'H' ? [l, h] : [h, l];                   // the kind that alternates first
      for(const p of order) if(p && sw.add(p)) for(const det of detectors) if(p.kind === 'H' && !det.everyBar){
       const drafts = det.propose(env, v, sw.points, t);
       /* a pole whose start pole.ts moved far back (config.poleStartFar) changes the pattern's size, and a rule measured
          against the pole can fail on it: the candidate on the nearer start is kept beside it, so that what the engine
          reported before that rule still is (the user 2026-12-15, CP22) */
       if(envNear && det.usesPole) for(const d of det.propose(envNear, v, sw.points, t)){
         if('refused' in d || drafts.some(x => !('refused' in x) && x.anchorsKey === d.anchorsKey && x.data.P === d.data.P && x.data.band === d.data.band)) continue;
         d.data.near = 1; drafts.push(d);
       }
       admit(det, v, scale, drafts, t);
      }
    }
    for(const det of detectors) if(det.everyBar) for(const v of views) admit(det, v, config.scales[0], det.propose(env, v, [], t), t);
    let kept = 0;
    for(let k = 0; k < live.length; k++) if(!TERMINAL.has(live[k].c.state)) live[kept++] = live[k];
    live.length = kept;
  }

  /* ---- results: every reported candidate whose rules pass at the last bar read (forming, awaiting) or that reached a
     stage of its own (confirmed and after, or failed / expired before the breakout). A reported candidate that ended
     withdrawn (`dead`) or whose rules fail at the last bar (`pending`) is not a pattern now: its last event says so
     (type 'dead', or type 'stage' with stage 'pending') ---- */
  const feats = features(bars, atr), listed: { c: Cand; p: Pattern }[] = [];
  for(const c of all){
    if(!c.reported || c.state === 'dead' || c.state === 'pending') continue;
    settle(detOf.get(c.family)!, c, viewOf(c));
    listed.push({ c, p: materialize(env, detOf.get(c.family)!, c, viewOf(c), feats) });
  }
  /* one pattern per group in an inventory: the first whose breakout was confirmed (so a confirmed one never loses its
     place later), then, of two confirmed at the same bar, the one whose pole the swings found before the one
     the band finder found (pole.ts: what the engine reported before that finder keeps its place) and the one on the
     pole's far start before the one on its nearer start, then the family's own
     order; the others of the group name it */
  /* the last tie-break reads the id after its type name: a change of a NAME never changes which structure is first */
  const tail = (id: string) => id.slice(id.indexOf(':') + 1);
  type Listed = { c: Cand; p: Pattern };
  /* a reading that ended without a breakout (failed, expired: its pole undone, its pause too long, its shape lost)
     never stands before one of the same structure that is still alive (ERRORS M1301, M1325; the user 2026-12-25:
     "keluarga pola juga"): it would hide the living one behind a pattern that is over. Among the unconfirmed, the
     living come first; a confirmed one keeps its place as before */
  const over = (c: Cand) => c.confirmedAt === null && c.outcomeAt !== null ? 1 : 0;
  /* the pole's start is chosen by the same rule before the breakout as at it (EXEC-CHART-PATTERNS CP204 (5), the user
     2026-12-25, "awal tiang pakai A": the farther start). Before, the one seen first was shown while the pattern waited,
     the nearer start as a rule, and the pole and its target changed on the breakout bar itself */
  const rank = (x: Listed) => [x.c.confirmedAt ?? Infinity, over(x.c), x.c.data.band ?? 0, x.c.data.near ?? 0, ...detOf.get(x.c.family)!.order(x.c)];
  const before = (a: Listed, b: Listed) => { const x = rank(a), y = rank(b); for(let i = 0; i < x.length; i++) if(x[i] !== y[i]) return x[i] - y[i]; const i = tail(a.p.id), j = tail(b.p.id); return i !== j ? (i < j ? -1 : 1) : a.p.id < b.p.id ? -1 : 1 };
  const firstOf = (g: Listed[]): Listed => {
    const det = detOf.get(g[0].c.family)!, first = g.slice().sort(before)[0];
    if(!det.fit || first.c.confirmedAt === null) return first;
    const same = g.filter(x => x.p.type === first.p.type && x.c.confirmedAt === first.c.confirmedAt), figures = new Map(same.map(x => [x, det.fit!(env, x.c, viewOf(x.c))]));
    return same.reduce((best, x) => { const a = figures.get(x)!, b = figures.get(best)!; for(let i = 0; i < a.length; i++) if(a[i] !== b[i]) return a[i] < b[i] ? x : best; return best }, first);
  };
  const groups = new Map<string, Listed[]>();
  for(const x of listed){ const k = `${x.c.family}|${x.c.d}|${detOf.get(x.c.family)!.group(x.c)}`; groups.set(k, [...(groups.get(k) ?? []), x]) }
  for(const g of groups.values()){ const first = firstOf(g); for(const x of g) x.p.duplicateOf = x === first ? null : first.p.id }
  /* one pattern per set of defining points as well (Detector.same, ERRORS M1311): of the readings shown after the step
     above (each the first of its group) of one family, type and direction with the same key, the first by the same rank
     stays shown; the others name it, and so do the readings of their groups. A reading already hidden in its group
     changes nothing here: it does not hide a reading with its points that is shown (EXEC CP158). A confirmed pattern
     never loses its place to a later one: the rank puts the earlier breakout first, the first of a group with a
     confirmed breakout stays its first, and a key no longer moves once its breakout is confirmed */
  const alike = new Map<string, Listed[]>();
  for(const x of listed){ const det = detOf.get(x.c.family)!; if(!det.same || x.p.duplicateOf !== null) continue; for(const key of [det.same(x.c, env)].flat()){ const k = `${x.c.family}|${x.c.d}|${x.p.type}|${key}`; alike.set(k, [...(alike.get(k) ?? []), x]) } }
  for(const all of alike.values()){
    const g = all.filter(x => x.p.duplicateOf === null); if(g.length < 2) continue;      // a reading with two keys may be hidden by the first already
    const first = g.slice().sort(before)[0];
    for(const x of g) if(x !== first){ for(const y of listed) if(y.p.duplicateOf === x.p.id) y.p.duplicateOf = first.p.id; x.p.duplicateOf = first.p.id }
  }
  /* one pattern per structure over time (Detector.again): of the breakouts shown so far, in time order, one that a family
     says is the last one of its way seen again names that one, and so do the readings of its group */
  for(const det of detectors) if(det.again) for(const v of views){
    let first: Listed | null = null;
    for(const x of listed.filter(x => x.c.family === det.family && x.c.d === v.d && x.p.duplicateOf === null && x.c.confirmedAt !== null).sort((a, b) => (a.c.confirmedAt as number) - (b.c.confirmedAt as number))){
      if(first && det.again(x.c, first.c, v)) { for(const y of listed) if(y.p.duplicateOf === x.p.id) y.p.duplicateOf = first.p.id; x.p.duplicateOf = first.p.id }
      else first = x;
    }
  }
  const patterns = listed.map(x => x.p);
  patterns.sort((a, b) => a.times.firstSeen - b.times.firstSeen || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { ...base, health: { status: 'ok', detail: null, volumeCoverage }, patterns, events, rejections };
}

function materialize(env: Env, det: Detector, c: Cand, v: View, f: Feats): Pattern {
  const d = c.d, real = (p: number) => d * p, last = env.n - 1;
  const ref = c.confirmedAt ?? (c.outcomeAt ?? last);                    // the bar the levels and the fingerprint are read at
  const confirmed = c.confirmedAt !== null, now: { M: number; I: number; pole?: boolean } = confirmed ? { M: c.M, I: c.I } : det.measure(c, ref);
  const B = confirmed ? c.B : det.line(c, Math.min(ref, c.lineAt), v), I = now.I;   // an ended pattern's line is read where it last was a price
  const target = confirmed ? c.T : B + targetK(env.config, now) * now.M, hasTarget = d * target > 0;
  const hk = (k: 'H' | 'L'): 'H' | 'L' => d === 1 ? k : k === 'H' ? 'L' : 'H';
  const anchors: Anchor[] = (c.lead ? [c.lead, ...c.pts] : c.pts).map(p => ({ role: p.role, index: p.x, key: env.key(p.x), price: real(p.p), kind: hk(p.kind), knownAt: p.knownAt, provisional: false }));
  anchors.push({ role: c.runRole, index: c.x4, key: env.key(c.x4), price: real(c.p4), kind: hk('L'), knownAt: c.structureComplete ?? ref,
    provisional: !confirmed && c.structureComplete === null && !ENDED.has(c.state) });
  const end = Math.max(c.x4, c.pts[c.pts.length - 1].x);
  /* a line's role is named as it is on the real chart: a view's upper line is a bearish pattern's lower one */
  const roleOf = (r: Line['role']): Line['role'] => d === 1 ? r : r === 'upper' ? 'lower' : r === 'lower' ? 'upper' : r;
  const lines: Line[] = det.lines(c, end, B).map(l => ({ role: roleOf(l.role), a: { index: l.a[0], price: real(l.a[1]) }, b: { index: l.b[0], price: real(l.b[1]) },
    slope: real(l.b[0] === l.a[0] ? 0 : (l.b[1] - l.a[1]) / (l.b[0] - l.a[0])) }));
  const at = Math.min(last, ENDED.has(c.state) ? (c.outcomeAt ?? last) : last);
  const cl = v.cl[at], stage = c.state as Stage;
  const progress = confirmed && hasTarget && target > B ? (cl - B) / (target - B) : null;
  const rr = (stage === 'awaiting' || stage === 'confirmed') && hasTarget && target - cl > 0 && cl - I > 0 ? (target - cl) / (cl - I) : null;
  const rc = real(cl), rB = real(B), rT = hasTarget ? real(target) : null;
  return {
    id: c.id, type: c.type, dir: d, scales: c.scales.slice().sort((a, b) => a - b), stage,
    anchors, lines,
    levels: { breakout: rB, target: rT, invalidation: real(I), height: now.M, conditional: !confirmed },
    times: { start: c.pts[0].x, firstSeen: c.firstSeen, structureComplete: c.structureComplete, confirmed: c.confirmedAt, outcome: c.outcomeAt },
    metrics: { close: rc, toBreakout: confirmed ? null : (rB - rc) / rc, toTarget: rT === null ? null : (rT - rc) / rc, progress, rr,
      ageBars: at - (c.confirmedAt ?? c.firstSeen) },
    fingerprint: det.fingerprint(env, c, v, f, ref), checks: c.checks, duplicateOf: null,
    flags: { ...(c.passedAtConfirm ? { targetPassedAtConfirmation: true } : {}), ...(hasTarget ? {} : { noTarget: true }), ...(c.deadReason ? { deadReason: c.deadReason } : {}),
      ...(confirmed && det.marks ? det.marks(env, c, v, f, ref) : {}),
      /* "Lower TF" from the first bar the pattern is listed (EXEC-CHART-PATTERNS CP205 (2), the user 2026-12-25: "Tanda
         Lower TF muncul sejak sebelum breakout"): it says how the pattern is to be read while one still decides. The other
         marks are read at the breakout (a standard met, a volume, a shape) and stay there */
      ...(det.lowerTimeframe?.(env, c, ref) ? { lowerTimeframe: true } : {}) },
  };
}

/** The Screener's and the Backtest's view: per pattern type, 1 on the bar its breakout was confirmed (never earlier);
    a pattern hidden as a duplicate of another of its group does not fire a second time. */
export function patternSignals(result: ScanResult): Record<string, Uint8Array> {
  const out: Record<string, Uint8Array> = {};
  for(const p of result.patterns) if(p.times.confirmed !== null && !p.duplicateOf) (out[p.type] ??= new Uint8Array(result.input.bars))[p.times.confirmed] = 1;
  return out;
}
