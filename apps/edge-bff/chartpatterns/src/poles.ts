/* EXEC-CHART-PATTERNS step 3 (the user 2026-12-15: "Keynya ada dalam mendeteksi pole dulu, tapi setelah pole akan ada
   banyak pattern... sampai pattern terconfirmasi maka we do not know which"): the pole as an event of its own. A pole
   is reported at the bar its end became a swing high of some scale (pivots.ts), by the same search and the same checks
   the flags use (pole.ts findPole, with its top the highest high of the pole). What follows it (a tight flag, a flag, a
   pennant, a continuation, a collapse) is read by the families and counted by verification/chart_patterns/after_pole.ts.
   Causal: an event at `knownAt` reads bars up to `knownAt` only. Bars as scanPatterns takes them (complete, validated
   there); the profile's atrLength and scales. */
import { F, type Bars } from '../../terminal/src/calc/indicators.ts';
import type { PatternConfig } from './config.ts';
import type { Env, View } from './core.ts';
import { Swings, highPivotAt, lowPivotAt } from './pivots.ts';
import { findPole } from './pole.ts';

export interface PoleEvent { dir: 1 | -1; start: number; end: number; knownAt: number;
  /** the scale that found it first (a larger scale that finds the same pole later changes nothing) */
  scale: number;
  startPrice: number; endPrice: number; height: number; bars: number; atr: number; efficiency: number; skips: number; priorMove: number;
  /** 1 = found by the band finder (pole.ts bandPole) */
  band: 0 | 1 }
export function scanPoles(bars: Bars, config: PatternConfig): PoleEvent[] {
  const n = bars.C.length, H = Float64Array.from(bars.H as number[]), L = Float64Array.from(bars.L as number[]), C = Float64Array.from(bars.C as number[]), O = Float64Array.from(bars.O as number[]);
  const neg = (a: Float64Array) => a.map(v => -v);
  const views: View[] = [{ d: 1, hi: H, lo: L, cl: C, op: O }, { d: -1, hi: neg(L), lo: neg(H), cl: neg(C), op: neg(O) }];
  const env: Env = { n, config, atr: F.atr(bars, { length: config.atrLength }).atr, key: i => bars.T ? bars.T[i] ?? null : null,
    pctb: config.bandPole ? F.bollinger_pctb(bars, {}).percent_b : undefined };
  const swings = new Map<string, Swings>(), found = new Map<string, PoleEvent>();
  for(let t = 0; t < n; t++) for(const v of views) for(const scale of config.scales){
    const id = `${v.d}|${scale}`; let sw = swings.get(id); if(!sw) swings.set(id, sw = new Swings());
    const h = highPivotAt(v.hi, t, scale), l = lowPivotAt(v.lo, t, scale), order = sw.points[sw.points.length - 1]?.kind === 'H' ? [l, h] : [h, l];
    for(const p of order) if(p && sw.add(p) && p.kind === 'H' && sw.points.length >= 2){
      const pole = findPole(env, v, sw.points, sw.points.length - 1);
      if('refused' in pole || !pole.checks.every(c => c.pass)) continue;
      let top = -Infinity; for(let x = pole.l0.index; x < p.index; x++) top = Math.max(top, v.hi[x]);
      if(top > p.price) continue;
      const k = `${v.d}|${pole.l0.index}|${p.index}`, seen = found.has(k);
      if(seen) continue;
      found.set(k, { dir: v.d, start: pole.l0.index, end: p.index, knownAt: t, scale, startPrice: v.d * pole.l0.price, endPrice: v.d * p.price,
        height: pole.P, bars: pole.poleBars, atr: pole.P / pole.atrRef, efficiency: pole.eff, skips: pole.skips, priorMove: pole.prior, band: pole.band });
    }
  }
  return [...found.values()].sort((a, b) => a.knownAt - b.knownAt || a.end - b.end || a.start - b.start);
}
