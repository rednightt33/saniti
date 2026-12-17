// EXEC-CHART-PATTERNS F4 (the user 2026-12-17: "Gas both."): the lab indicator Chart Patterns (I68). Its outputs are the
// engine's confirmed breakouts (apps/edge-bff/chartpatterns), so the reference is the engine itself on SYNTHETIC series
// (the reversal tests' double bottom and its mirror): the events on the engine's confirmation bars and nowhere else, no
// event on a short series, causality on data cut at t, and the drawing's names and points.
import { describe, expect, it } from 'vitest';
import '../../src/lab/index.ts';
import { DRAWINGS, F } from '../../src/calc/indicators';
import { FLAG_V0, scanPatterns } from '../../../chartpatterns/src/index.ts';

interface Raw { O: number[]; H: number[]; L: number[]; C: number[]; V: number[]; T: string[] }
function fromCloses(closes: number[], wick = 0.2): Raw {
  const B: Raw = { O: [], H: [], L: [], C: [], V: [], T: [] };
  closes.forEach((c, i) => { const o = i ? closes[i - 1] : c; B.O.push(o); B.C.push(c); B.H.push(Math.max(o, c) + wick); B.L.push(Math.min(o, c) - wick); B.V.push(1000); B.T.push('b' + String(i).padStart(4, '0')) });
  return B;
}
function path(from: number, legs: [number, number][]): number[] {
  const c: number[] = []; for(let i = 0; i < 30; i++) c.push(from + (i % 4 < 2 ? 0.3 : -0.3));
  let p = from; for(const [to, n] of legs){ const s = (to - p) / n; for(let i = 1; i <= n; i++) c.push(p + s * i); p = to }
  return c;
}
const mirror = (B: Raw, K: number): Raw => ({ O: B.O.map(v => K - v), C: B.C.map(v => K - v), H: B.L.map(v => K - v), L: B.H.map(v => K - v), V: B.V.slice(), T: B.T.slice() });
const head = (B: Raw, n: number): Raw => ({ O: B.O.slice(0, n), H: B.H.slice(0, n), L: B.L.slice(0, n), C: B.C.slice(0, n), V: B.V.slice(0, n), T: B.T.slice(0, n) });
const DOUBLE = fromCloses(path(130, [[100, 12], [114, 5], [100.5, 5], [116, 5], [136, 8], [138, 10]]));
type Out = Record<string, (number | null)[]>;
const run = (B: Raw, p: Record<string, unknown> = {}) => F.chart_patterns(B as any, p) as unknown as Out;
const events = (a: (number | null)[]) => a.flatMap((v, i) => v === 1 ? [i] : []);
const engine = (B: Raw, dir: 1 | -1) => [...new Set(scanPatterns(B as any, FLAG_V0).patterns.filter(p => !p.duplicateOf && p.times.confirmed !== null && p.dir === dir).map(p => p.times.confirmed as number))].sort((a, b) => a - b);

describe('Chart Patterns (I68): the engine\'s confirmed breakouts', () => {
  it('a bullish event on every bar the engine confirms a bullish pattern, none elsewhere, no bearish one here', () => {
    const o = run(DOUBLE), want = engine(DOUBLE, 1);
    expect(want.length).toBeGreaterThan(0);
    expect(events(o.breakout_up)).toEqual(want);
    expect(events(o.breakout_down)).toEqual(engine(DOUBLE, -1));
    expect(o.breakout_up.every(v => v === 0 || v === 1)).toBe(true);
  });
  it('the mirror: the same bars as bearish breakdowns', () => {
    const M = mirror(DOUBLE, 300), o = run(M);
    expect(events(o.breakout_down)).toEqual(engine(M, -1));
    expect(events(o.breakout_down).length).toBeGreaterThan(0);
  });
  it('a short series gives zeros, a missing close gives no value', () => {
    const o = run(head(DOUBLE, 20));
    expect(o.breakout_up.every(v => v === 0)).toBe(true);
    const B = { ...DOUBLE, C: DOUBLE.C.map((v, i) => i === 3 ? NaN : v) }, o2 = run(B);
    expect(o2.breakout_up[3]).toBe(null);
  });
  it('causal: on data cut at t, every value up to t is the full run\'s', () => {
    const full = run(DOUBLE), last = events(full.breakout_up).at(-1) as number;
    for(const t of [last - 3, last - 1, last, last + 1, last + 6]){
      const cut = run(head(DOUBLE, t + 1));
      for(const k of ['breakout_up', 'breakout_down']) expect(cut[k]).toEqual(full[k].slice(0, t + 1));
    }
  });
  it('the drawing: a Potential name, the bottoms as points, the target and the invalidation of an active pattern', () => {
    const B = head(DOUBLE, 60), d: any = DRAWINGS.chart_patterns(B as any, { show: 'Every pattern' });
    const db = d.patterns.find((x: any) => /Double Bottom/.test(x.name));
    expect(db.name).toBe('Potential Double Bottom');
    expect(db.pts.map((q: any) => q.label)).toEqual(['Bottom 1', 'Bottom 2']);
    expect(db.target && db.target.v1 > db.target.v0).toBe(true);
    expect(db.inval.v).toBeLessThan(db.target.v0);
    expect(d.patterns.every((x: any) => x.name.startsWith('Potential '))).toBe(true);
  });
});
