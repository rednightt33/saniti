/* EXEC-CHART-PATTERNS CP83 (the user 2026-12-18, SSIA daily: "reached failed expired dan not breakout mesti dipecah ...
   alasan failed i think mesti di specify", then "Setuju usulan" and "Ok boleh langsung sama pattern SCAN"): how a pattern
   that is no longer active ended, in one place for the Terminal's I68 and the pattern-worker's rows (the Pattern Scan page).

   The kind is derived from the engine's stage and whether the breakout was confirmed: a pattern that ended before its
   breakout is "not broken out" whatever its stage (failed: it broke the other way; expired: it ran out of time), so it is
   never counted as a failed or an expired breakout. The reason is the engine's own (`flags.deadReason`, written where the
   life cycle ends a pattern: core.ts and each detector's over()) in plain words, read in the pattern's direction: a
   detector reads a bearish pattern in the flipped view, so its "lower line" is the chart's upper one.
   tests/outcome.test.ts reads every reason the engine's files can give and fails when one has no words here. */
import type { Dir, Stage } from './types.ts';

export type EndKind = 'reached' | 'failed' | 'expired' | 'no_breakout';
export const END_KINDS: readonly EndKind[] = ['reached', 'failed', 'expired', 'no_breakout'];

/** null while the pattern is active (forming, awaiting, confirmed); an ambiguous ending (target and invalidation on one
    bar, or the invalidation touched on the breakout bar) is a failed breakout */
export function endKind(stage: Stage | string, confirmed: boolean): EndKind | null {
  if (stage === 'reached') return 'reached';
  if (stage !== 'failed' && stage !== 'expired' && stage !== 'ambiguous') return null;
  if (!confirmed) return 'no_breakout';
  return stage === 'expired' ? 'expired' : 'failed';
}

/* the engine's reasons (core.ts `end`, each detector's over()), by kind of ending. A reason ending a pattern before
   its breakout says whether it broke the other way or ran out of time; `w` reads the direction: [bullish, bearish] */
type W = string | [string, string];
const AFTER: Record<string, W> = {
  'target': 'reached its target',
  'target passed at the breakout': 'passed its target on the breakout bar',
  'invalidation': ['fell below its invalidation after the breakout', 'rose above its invalidation after the breakout'],
  'target and invalidation in one bar': 'touched its target and its invalidation on one bar',
  'invalidation touched on the breakout bar': 'touched its invalidation on the breakout bar',
  'no outcome in time': 'reached neither its target nor its invalidation in time after the breakout',
};
const OTHER_WAY: Record<string, W> = {
  'close below the lower line': ['closed below the lower line', 'closed above the upper line'],
  'close below the invalidation before the breakout': ['closed below its invalidation before the breakout', 'closed above its invalidation before the breakout'],
  'the leg went on': ['the move before the base went on', 'the move before the base went on'],
  'the base gave back too much of the leg': 'the base gave back too much of the move before it',
  'handle too deep': ['the handle fell too deep', 'the handle rose too high'],
  'rollback beyond the limit': 'the pullback undid too much of the pole',
  'the pole is undone': 'the pullback undid the whole pole',
  'right shoulder too close to the head': 'the right shoulder came too close to the head',
  'last bottom too far below the others': ['the last bottom fell too far below the others', 'the last top rose too far above the others'],
};
const OUT_OF_TIME: Record<string, W> = {
  'formation too long': 'the pattern took too long to break out',
  'no breakout in time after the last bottom': ['no breakout in time after its last bottom', 'no breakdown in time after its last top'],
  'correction too long': 'the pullback lasted too long',
  'correction long enough for a box': 'the pullback grew long enough for a box of the main timeframe',
  'base too long': 'the base lasted too long',
  'handle too long': 'the handle lasted too long',
  'box too long': 'the range lasted too long',
  'the breakout line\'s points are too far back': 'its breakout line\'s points are too far back',
  'the upper line\'s points are too far back': ['its upper line\'s points are too far back', 'its lower line\'s points are too far back'],
  'left the wedge while a rule fails': 'the price left the wedge while one of its rules failed',
  'no close above the last high in time': ['no close above its last high in time', 'no close below its last low in time'],
  'the lines met': 'its lines met before a breakout',
  'breakout line left the price range': 'its breakout line left the price range',
};
/** the reasons that end a candidate only before it is reported (core.ts `dead`): never on a pattern's card */
export const DEAD_ONLY = ['breakout before the structure was known', 'breakout without a last low', 'breakout while a rule fails'];
/** every reason this module has words for (the test compares it with the engine's files) */
export const REASONS_WITH_WORDS = [...Object.keys(AFTER), ...Object.keys(OTHER_WAY), ...Object.keys(OUT_OF_TIME)];

const say = (w: W | undefined, dir: Dir) => (w === undefined ? null : typeof w === 'string' ? w : w[dir === 1 ? 0 : 1]);

/** the reason in plain words, with what it means for a pattern that did not break out ("broke the other way: …", "ran out
    of time: …"); null while the pattern is active or for a reason without words (the test keeps that from shipping) */
export function endReason(stage: Stage | string, confirmed: boolean, reason: string | null | undefined, dir: Dir): string | null {
  const kind = endKind(stage, confirmed);
  if (kind === null || !reason) return null;
  if (kind !== 'no_breakout') return say(AFTER[reason], dir);
  const other = say(OTHER_WAY[reason], dir);
  if (other !== null) return `broke the other way: ${other}`;
  const time = say(OUT_OF_TIME[reason], dir);
  return time === null ? null : `ran out of time: ${time}`;
}

/** the words of each kind, for a status, a filter or a card */
export const END_WORDS: Record<EndKind, string> = { reached: 'Reached', failed: 'Failed', expired: 'Expired', no_breakout: 'Not broken out' };
