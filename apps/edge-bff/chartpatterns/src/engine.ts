/* EXEC-CHART-PATTERNS: the engine's entry points. The causal replay and the life cycle are core.ts; the shapes are the
   families (flag.ts: Bullish and Bearish Flag, the channel flag; tightflag.ts: the tight flag; reversal.ts: Double and Triple Top / Bottom, Head and Shoulders and its
   inverse; consolidation.ts: Triangle, Rectangle, Falling and Rising Wedge; cup.ts: Cup and Handle and its inverse; sideways.ts: the sideways channel's Resistance Breakout and Support Breakdown). Research stage no longer (this line said "wired into no page or worker, the profile uncalibrated" until 2026-12-25, re-check rc1 B3-12): the pattern-worker (Pattern Scan) and the Terminal's indicator I68 run it; the limits of the wedges, the doubles and triples and the continuation are derived from the user's gallery answers (calibration.ts), the other values are the first profile's (config.ts). */
import type { Bars } from '../../terminal/src/calc/indicators.ts';
import type { PatternConfig } from './config.ts';
import { patternSignals as signalsOf, scan, type Detector } from './core.ts';
import { base } from './base.ts';
import { consolidation } from './consolidation.ts';
import { cup } from './cup.ts';
import { flag } from './flag.ts';
import { sideways } from './sideways.ts';
import { reversal } from './reversal.ts';
import { tightFlag } from './tightflag.ts';
import { wave } from './wave.ts';
import { PATTERN_TYPES, type PatternType, type ScanResult } from './types.ts';

const DETECTORS: Record<string, Detector> = { flag, tight_flag: tightFlag, reversal, consolidation, cup, base, wave, sideways };
/** Scan one stock's bars of one timeframe for the profile's pattern families (core.ts `scan`). */
export function scanPatterns(bars: Bars, config: PatternConfig): ScanResult {
  const r = scan(bars, config, (config?.families ?? []).filter(f => DETECTORS[f]).map(f => DETECTORS[f]));
  /* what happened inside a continuation wave's correction: the other patterns of its direction whose breakout was
     confirmed after the pole's end and no later than the wave's own (so the list is fixed when the wave is confirmed) */
  for(const w of r.patterns) if(w.type.startsWith('continuation') && w.times.confirmed !== null){
    const from = w.anchors[1].index, to = w.times.confirmed;
    w.flags.inside = [...new Set(r.patterns.filter(p => p !== w && p.dir === w.dir && !p.type.startsWith('continuation') && p.times.confirmed !== null
      && p.times.confirmed > from && p.times.confirmed <= to && p.times.start >= w.anchors[0].index).map(p => p.type))].sort();
  }
  return r;
}
/** The Screener's and the Backtest's view: per pattern type, 1 on the bar its breakout was confirmed (never earlier);
    a pattern hidden as a duplicate of another of its group does not fire a second time. Every type has its series. */
export function patternSignals(result: ScanResult): Record<PatternType, Uint8Array> {
  const got = signalsOf(result), out = {} as Record<PatternType, Uint8Array>;
  for(const t of PATTERN_TYPES) out[t] = got[t] ?? new Uint8Array(result.input.bars);
  return out;
}
/** the names of the first build, kept for its tests and harness */
export const scanFlags = scanPatterns, flagSignals = patternSignals;
