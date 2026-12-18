// EXEC-CHART-PATTERNS F4 (the user 2026-12-17: "Gas both."): the lab indicator Chart Patterns (I68). Its outputs are the
// engine's confirmed breakouts (apps/edge-bff/chartpatterns), so the reference is the engine itself on SYNTHETIC series
// (the reversal tests' double bottom and its mirror): the events on the engine's confirmation bars and nowhere else, no
// event on a short series, causality on data cut at t, and the drawing's names and points.
import { describe, expect, it } from 'vitest';
import '../../src/lab/index.ts';
import { DRAWINGS, F } from '../../src/calc/indicators';
import { FLAG_V0, scanPatterns } from '../../../chartpatterns/src/index.ts';
import { barKey } from '../../src/data/timeframe';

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

/* EXEC-CHART-PATTERNS PS-R8, CP68 A (the user 2026-12-18: "tight kita exclude untuk time frame di bawah 1 jam"; asked
   whether the Terminal keeps drawing them: "No, terminal juga tetap hide it"): the engine holds the tight flags back on
   bars shorter than one hour, reading the bar length from the keys. The Terminal hands its candles' own keys (app/
   indicators.ts BARS.T = the candles' time: data/timeframe.ts barKey 'YYYY-MM-DDTHH:MM' on an intraday chart, the date on
   D, W and M), here made by the same barKey. */
describe('Chart Patterns (I68) on intraday charts: no tight flag under one hour (CP68 A)', () => {
  const TIGHT = fromCloses(path(104, [[106, 10], [104, 10], [100, 4], [130, 8], [121, 5], [145, 8]]));
  const OPEN_WIB = Date.UTC(2026, 0, 5, 2, 0) / 1000, WIB = 7 * 3600;          // 2026-01-05 09:00 WIB
  /** the chart's keys of n candles of `minutes` (09:00 to 16:00 WIB, no candle 12:00-13:00 under 4h); minutes 1440: dates */
  const keysOf = (n: number, minutes: number) => {
    const out: string[] = [];
    for(let d = 0; out.length < n; d++){
      if(minutes >= 1440) { out.push(barKey(OPEN_WIB + d * 86400, WIB).slice(0, 10)); continue }
      for(let m = 0; m < 420 && out.length < n; m += minutes){
        if(minutes < 240 && m >= 180 && m < 240) continue;
        out.push(barKey(OPEN_WIB + d * 86400 + m * 60, WIB));
      }
    }
    return out;
  };
  const tightName = /Tight Flag/;
  for(const [tf, minutes, shown] of [['5m', 5, false], ['15m', 15, false], ['1h', 60, true], ['4h', 240, true], ['D', 1440, true]] as [string, number, boolean][]){
    it(`${tf}: the tight flag is ${shown ? 'drawn and counted' : 'neither drawn nor counted'}, up and down`, () => {
      for(const [B0, dir] of [[TIGHT, 1], [mirror(TIGHT, 260), -1]] as [Raw, 1 | -1][]){
        const B = { ...B0, T: keysOf(B0.C.length, minutes) };
        expect(B.T[0]).toBe(minutes >= 1440 ? '2026-01-05' : '2026-01-05T09:00');
        const r = scanPatterns(B as any, FLAG_V0), tight = r.patterns.filter(p => p.type.endsWith('_tight_flag') && p.times.confirmed !== null && !p.duplicateOf);
        expect(r.input.barMinutes).toBe(minutes);
        expect(tight.length > 0).toBe(shown);
        /* the outputs are the engine's confirmations of this direction: a tight flag's bar among them only where it is shown */
        const o = run(B), got = events(dir === 1 ? o.breakout_up : o.breakout_down);
        expect(got).toEqual(engine(B, dir));
        for(const p of tight) expect(got).toContain(p.times.confirmed);
        const d: any = DRAWINGS.chart_patterns(B as any, { show: 'Every pattern' });
        expect(d.patterns.some((x: any) => tightName.test(x.name))).toBe(shown);
        expect(d.patterns.length).toBeGreaterThan(0);
      }
    });
  }
  it('15m: the tight flag\'s breakout bar is no event (on 1h keys the same bars give it)', () => {
    const hour = { ...TIGHT, T: keysOf(TIGHT.C.length, 60) }, quarter = { ...TIGHT, T: keysOf(TIGHT.C.length, 15) };
    const at = scanPatterns(hour as any, FLAG_V0).patterns.find(p => p.type === 'bullish_tight_flag' && p.times.confirmed !== null)!.times.confirmed as number;
    expect(events(run(hour).breakout_up)).toContain(at);
    expect(events(run(quarter).breakout_up)).not.toContain(at);
  });
});
