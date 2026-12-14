/* EXEC-CHART-PATTERNS: the engine's entry points. The causal replay and the life cycle are core.ts; the shapes are the
   families (flag.ts: Bullish and Bearish Flag; reversal.ts: Double and Triple Top / Bottom, Head and Shoulders and its
   inverse; consolidation.ts: Triangle, Rectangle, Falling and Rising Wedge). Research stage: wired into no page or worker, the profile uncalibrated (config.ts). */
import type { Bars } from '../../terminal/src/calc/indicators.ts';
import type { PatternConfig } from './config.ts';
import { ENGINE_VERSION, patternSignals as signalsOf, scan, type Detector } from './core.ts';
import { consolidation } from './consolidation.ts';
import { flag } from './flag.ts';
import { reversal } from './reversal.ts';
import { PATTERN_TYPES, type PatternType, type ScanResult } from './types.ts';

export { ENGINE_VERSION };
const DETECTORS: Record<string, Detector> = { flag, reversal, consolidation };
/** Scan one stock's bars of one timeframe for the profile's pattern families (core.ts `scan`). */
export function scanPatterns(bars: Bars, config: PatternConfig): ScanResult {
  return scan(bars, config, (config?.families ?? []).filter(f => DETECTORS[f]).map(f => DETECTORS[f]));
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
