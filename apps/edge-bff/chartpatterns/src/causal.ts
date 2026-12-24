/* EXEC-CHART-PATTERNS F1: what a scan says that is FIXED by bar t. The one definition the causality checks compare
   (tests/engine.test.ts on synthetic series, verification/chart_patterns/replay.ts --probe on real bars): a scan of the
   bars up to t and a scan of more bars must give the same `knownBy(result, t)`.
   For a pattern whose breakout was confirmed by t, every field is fixed at the breakout bar except what follows it:
   the stage, the outcome and the metrics (read at the last bar). So the whole pattern is compared: anchors, lines,
   levels, scales, fingerprint, checks, flags (the marks), duplicateOf, the times up to the breakout; the outcome only when it came by t.
   (The first probe compared events, levels and signals only: a leak in the fingerprint, the checks or the scales passed
   it, review finding R4.) */
import { patternSignals } from './engine.ts';
import type { ScanResult } from './types.ts';

export function knownBy(r: ScanResult, t: number) {
  const signals = patternSignals(r), on = (a: Uint8Array) => Array.from(a).map((v, i) => v && i <= t ? i : -1).filter(i => i >= 0);
  return {
    events: r.events.filter(e => e.t <= t),
    confirmed: r.patterns.filter(p => p.times.confirmed !== null && p.times.confirmed <= t).map(p => ({
      id: p.id, type: p.type, dir: p.dir, scales: p.scales, anchors: p.anchors, lines: p.lines, levels: p.levels,
      fingerprint: p.fingerprint, checks: p.checks, duplicateOf: p.duplicateOf,
      times: { start: p.times.start, firstSeen: p.times.firstSeen, structureComplete: p.times.structureComplete, confirmed: p.times.confirmed },
      /* every flag is fixed at the breakout bar except the reason of a later end (review 2026-12-17: the marks were
         not compared, so a mark that read a later bar would have passed) */
      flags: Object.fromEntries(Object.entries(p.flags).filter(([k]) => k !== 'deadReason')),
      outcome: p.times.outcome !== null && p.times.outcome <= t ? { t: p.times.outcome, stage: p.stage, reason: p.flags.deadReason ?? null } : null,
    })),
    signals: Object.fromEntries(Object.entries(signals).map(([type, a]) => [type, on(a)])),
  };
}
