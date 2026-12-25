/* EXEC-CHART-PATTERNS F1: the result contract of the chart pattern engine (EXEC.md, "Output mesin"). Prices are the
   bars' own prices; an index is a position in the bars given to the scan, a key is the bar's own key (Bars.T) when the
   caller gives one. Nothing here is a page or a worker contract yet. */
export type Dir = 1 | -1;
export type Stage = 'forming' | 'awaiting' | 'confirmed' | 'reached' | 'failed' | 'expired' | 'ambiguous';
export const PATTERN_TYPES = ['bullish_flag', 'bearish_flag', 'bullish_pennant', 'bearish_pennant', 'bullish_tight_flag', 'bearish_tight_flag', 'double_bottom', 'double_top', 'triple_bottom', 'triple_top',
  'inverse_head_and_shoulders', 'head_and_shoulders',
  /* the consolidation family: a type has one direction, so a shape that breaks either way has two types */
  'ascending_triangle_up', 'ascending_triangle_down', 'descending_triangle_up', 'descending_triangle_down',
  'symmetrical_triangle_up', 'symmetrical_triangle_down', 'rectangle_up', 'rectangle_down', 'falling_wedge', 'rising_wedge',
  'cup_and_handle', 'inverted_cup_and_handle', 'cup_breakout', 'inverted_cup_breakout', 'cup_short_handle', 'inverted_cup_short_handle',
  /* the base family: a leg, a base, a breakout that goes on (rally-base-rally, drop-base-drop) or undoes the leg */
  'rally_base_rally', 'drop_base_drop', 'drop_base_rally', 'rally_base_drop',
  /* the continuation wave: a pole, a correction of any shape, a close beyond the pole's end */
  'continuation_up', 'continuation_down',
  /* the sideways channel's break: a close beyond the upper line (resistance) or the lower line (support) of a flat box */
  'resistance_breakout', 'support_breakdown'] as const;
export type PatternType = typeof PATTERN_TYPES[number];

export interface Anchor {
  role: string; index: number; key: string | null; price: number; kind: 'H' | 'L';
  /** the bar at whose close this anchor was known (a pivot: its bar plus the scale's right bars) */
  knownAt: number;
  /** true while the anchor is the running extreme after the last confirmed one (it may still move) */
  provisional: boolean;
}
export interface Line { role: 'upper' | 'lower' | 'pole' | 'neckline' | 'box_low'; a: { index: number; price: number }; b: { index: number; price: number }; slope: number }
export interface Check { rule: string; value: number | null; op: '<=' | '>=' | '>' | '<'; limit: number; pass: boolean }
export interface Levels {
  /** the breakout line's price at the breakout bar (confirmed) or at the last bar read (before the breakout) */
  /** target: the breakout line + targetK x height, or poleTargetK x height where the height is a pole (flags, pennants,
      tight flags, continuation waves, Rally-Base-Rally, Drop-Base-Drop; CP69 B: 0.8); null when the measured target would be at or below zero (a bearish pattern whose height exceeds the price
      left; flags.noTarget): the pattern is still reported, it can fail or expire but never reach */
  breakout: number; target: number | null; invalidation: number; height: number;
  /** true before the breakout: the levels move with the line and the running last anchor */
  conditional: boolean;
}
export interface Pattern {
  id: string; type: PatternType; dir: Dir; scales: number[]; stage: Stage;
  /** in time order; the reversal family's first is `lead_in` (CP82): the highest high (lowest low for a top) of the
      lookback before the first bottom, the start of the move into the pattern, drawn by a chart and no point of the shape
      (times.start is the anchor after it) */
  anchors: Anchor[]; lines: Line[]; levels: Levels;
  times: { start: number; firstSeen: number; structureComplete: number | null; confirmed: number | null; outcome: number | null };
  /** at the last bar read (or the outcome bar): close, signed distance to the breakout line and to the target as
      fractions of the close, progress from the breakout to the target, geometric reward / risk, bars since the
      breakout (else since first seen) */
  metrics: { close: number; toBreakout: number | null; toTarget: number | null; progress: number | null; rr: number | null; ageBars: number };
  /** measured at the breakout bar (confirmed) or the last bar read; every figure from bars up to that bar only */
  fingerprint: Record<string, number | null>;
  checks: Check[];
  /** the id of the pattern on the same pole that was reported first (this one is hidden from an inventory) */
  duplicateOf: string | null;
  /** `textbook`: a confirmed flag or pennant that also meets the strict standard (config `textbook`; the user
      2026-12-15, CP18 A and C: every flag is shown, the strict ones carry this mark) */
  flags: { targetPassedAtConfirmation?: boolean; noTarget?: boolean; deadReason?: string; textbook?: boolean;
    /** set from the first bar a pattern is listed, before its breakout too (the user 2026-12-25, CP205 (2)): a short
        continuation, one whose pause is shorter than the box reading's minimum (wave.box.minBoxBars; CP129); a sideways channel shorter than the profile's `sideways.lowerTfBelowBars`: potentially a sideways
        channel of a lower timeframe (the user 2026-12-16, CP36); a triple top or bottom that passes only by
        its second way (`reversal.tripleSecond`): small after a large move, a triple of a lower timeframe (the user
        2026-12-24, CP170) */
    lowerTimeframe?: boolean;
    /** a confirmed flag or pennant of a type the profile's `volumeDriesUpMax` names: the consolidation's average
        volume is at most that share of the pole's (the user 2026-12-17, CP43: a mark from results, never a rule) */
    volumeDriesUp?: boolean;
    /** a confirmed wedge whose three distances A to C, B to D and C to E are about as long (the profile's wedge.tidyMax; the
        user 2026-12-23, CP144); absent where the wedge has no point A (two distances said nothing of its outcome) */
    tidy?: boolean;
    /** a confirmed continuation wave: the types of the other patterns confirmed inside its correction, same direction */
    inside?: string[] };
}
export type EventType = 'seen' | 'stage' | 'confirmed' | 'outcome' | 'dead';
export interface PatternEvent { t: number; id: string; type: EventType; stage: Stage | 'pending' | 'dead'; detail?: string }
export interface Rejection { t: number; dir: Dir; scale: number; reason: string; anchors: number[] }
export interface ScanResult {
  /** the profile read and its hash. The engine's own identity is not here: it is derived from the engine's files by the
      process that has them (the pattern-worker's version.ts CHART_PATTERNS_VERSION, CP71 A), never a number in the code */
  engine: { profile: string; configHash: string };
  /** barMinutes: the bar length every key given tells (barlength.ts: a date key a day, an intraday key the most common gap
      of a date), null when the keys do not tell it; the engine decides at each bar by the keys up to it (core.ts) */
  input: { bars: number; first: string | null; last: string | null; barMinutes: number | null };
  /** volumeCoverage: the share of bars with a volume (the fingerprint's volume figures are null where it is missing) */
  health: { status: 'ok' | 'insufficient_history' | 'bad_data'; detail: string | null; volumeCoverage: number };
  /** the patterns as they stand at the last bar read: those whose rules pass there (forming, awaiting) and those that
      reached a stage of their own. A candidate that was seen and whose rules fail at the last bar is not listed: its
      last event says so (type 'stage', stage 'pending') */
  patterns: Pattern[];
  events: PatternEvent[];
  /** only with config.diagnostics: the candidates the hard gates refused, and why */
  rejections: Rejection[];
}
