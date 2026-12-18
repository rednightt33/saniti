/* EXEC-CHART-PATTERNS: the pennant (the flag's four points with converging lines) and the `textbook` mark, on SYNTHETIC
   series: the rules and the timing, not evidence of accuracy on market data. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLAG_V0, knownBy, patternSignals, scanPatterns, type PatternConfig, type ScanResult } from '../src/index.ts';

interface Raw { O: number[]; H: number[]; L: number[]; C: number[]; V: number[]; T: string[] }
function fromCloses(closes: number[], wick = 0.2): Raw {
  const B: Raw = { O: [], H: [], L: [], C: [], V: [], T: [] };
  closes.forEach((c, i) => { const o = i ? closes[i - 1] : c; B.O.push(o); B.C.push(c); B.H.push(Math.max(o, c) + wick); B.L.push(Math.min(o, c) - wick); B.V.push(1000); B.T.push('b' + String(i).padStart(4, '0')) });
  return B;
}
const mirror = (B: Raw, K: number): Raw => ({ O: B.O.map(v => K - v), C: B.C.map(v => K - v), H: B.L.map(v => K - v), L: B.H.map(v => K - v), V: B.V.slice(), T: B.T.slice() });
const head = (B: Raw, n: number): Raw => ({ O: B.O.slice(0, n), H: B.H.slice(0, n), L: B.L.slice(0, n), C: B.C.slice(0, n), V: B.V.slice(0, n), T: B.T.slice(0, n) });
function path(from: number, legs: [number, number][]): number[] {
  const c: number[] = []; for(let i = 0; i < 30; i++) c.push(from + (i % 4 < 2 ? 0.3 : -0.3));
  let p = from; for(const [to, n] of legs){ const s = (to - p) / n; for(let i = 1; i <= n; i++) c.push(p + s * i); p = to }
  return c;
}
const ONLY: PatternConfig = { ...FLAG_V0, families: ['flag'] };
const confirmed = (r: ScanResult) => r.patterns.filter(p => p.times.confirmed !== null && !p.duplicateOf);
const show = (r: ScanResult) => JSON.stringify(r.patterns.map(p => [p.id, p.stage, p.duplicateOf, p.flags, p.checks.filter(c => !c.pass).map(c => c.rule)]));
const BASE: [number, number][] = [[106, 10], [104, 10], [100, 4], [130, 8]];
/* after the pole: a lower high and a HIGHER low (the lines converge), the low stands, then the breakout */
const PENNANT = path(104, [...BASE, [122, 5], [128, 4], [124.5, 4], [125.2, 3], [150, 8]]);
/* after the pole: a lower high and a LOWER low (a channel against the pole), then the breakout */
const CHANNEL = path(104, [...BASE, [122, 5], [127, 4], [119.5, 5], [150, 10]]);

test('pennant: the upper line falls, the lower rises; one signal, and it is not also a flag', () => {
  const B = fromCloses(PENNANT), r = scanPatterns(B, ONLY), f = confirmed(r);
  assert.deepEqual(f.map(p => p.type), ['bullish_pennant'], show(r));
  const p = f[0];
  assert.ok(p.lines.find(l => l.role === 'upper')!.slope < 0 && p.lines.find(l => l.role === 'lower')!.slope > 0);
  assert.ok((p.fingerprint.convergence as number) >= ONLY.pennantMinConverge);
  assert.ok(p.checks.every(c => c.pass) && p.checks.some(c => c.rule === 'pennant_shape') && p.checks.some(c => c.rule === 'last_low_stood'));
  assert.ok(Math.abs(p.levels.target! - (p.levels.breakout + 0.8 * p.levels.height)) < 1e-9 && typeof p.flags.textbook === 'boolean', 'CP69 B: 0.8 x the pole');
  assert.equal(patternSignals(r).bullish_pennant.reduce((x, y) => x + y, 0), 1); assert.equal(patternSignals(r).bullish_flag.reduce((x, y) => x + y, 0), 0);
  const m = confirmed(scanPatterns(mirror(B, 260), ONLY));
  assert.deepEqual(m.map(x => [x.type, x.times.confirmed]), [['bearish_pennant', p.times.confirmed]]);
});

test('a channel against the pole stays a flag; the textbook mark follows the strict standard and gates nothing', () => {
  const B = fromCloses(CHANNEL), r = scanPatterns(B, ONLY), f = confirmed(r);
  assert.deepEqual(f.map(p => p.type), ['bullish_flag'], show(r));
  assert.equal(typeof f[0].flags.textbook, 'boolean');
  /* the same scan with a strict standard nothing meets, and with one everything meets: the same pattern, the mark differs */
  const none = confirmed(scanPatterns(B, { ...ONLY, textbook: { ...ONLY.textbook, minPoleAtr: 1e6 } })), all = confirmed(scanPatterns(B, { ...ONLY, textbook: { maxRollback: 1, parallelTol: 99, maxWidthRatio: 99, flatTol: 99, maxConsolBars: 1e6, maxDurationRatio: 1e6, minPoleAtr: 0, minBreakoutAtr: 0, maxVolumeRatio: 1e6 } }));
  assert.deepEqual([none[0].id, none[0].times.confirmed, none[0].flags.textbook], [f[0].id, f[0].times.confirmed, false]);
  assert.deepEqual([all[0].id, all[0].times.confirmed, all[0].flags.textbook], [f[0].id, f[0].times.confirmed, true]);
  assert.ok(!r.patterns.some(p => p.times.confirmed === null && 'textbook' in p.flags), 'no mark before a breakout');
  /* the volume mark (CP43): on the types the profile names, by the profile's limit; it gates nothing, no other type has it */
  assert.equal(typeof f[0].flags.volumeDriesUp, 'boolean');
  const vd = (m: Record<string, number>) => confirmed(scanPatterns(B, { ...ONLY, volumeDriesUpMax: m })).map(p => [p.id, p.times.confirmed, p.flags.volumeDriesUp]);
  assert.deepEqual(vd({ bullish_flag: 100 }), [[f[0].id, f[0].times.confirmed, true]]);
  assert.deepEqual(vd({ bullish_flag: 0 }), [[f[0].id, f[0].times.confirmed, false]]);
  assert.deepEqual(vd({ bearish_flag: 100 }), [[f[0].id, f[0].times.confirmed, undefined]]);
  assert.ok(!r.patterns.some(p => p.times.confirmed === null && 'volumeDriesUp' in p.flags), 'no volume mark before a breakout');
});

test('causal: a scan of the bars so far gives what the full scan fixes by then, at every cut', () => {
  for(const closes of [PENNANT, CHANNEL]) for(const B of [fromCloses(closes), mirror(fromCloses(closes), 260)]){
    const full = scanPatterns(B, ONLY), n = B.C.length;
    for(let t = 50; t < n; t++) assert.deepEqual(knownBy(scanPatterns(head(B, t + 1), ONLY), t), knownBy(full, t), `cut ${t}`);
  }
});
