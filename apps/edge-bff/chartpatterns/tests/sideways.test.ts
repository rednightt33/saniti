/* EXEC-CHART-PATTERNS: the sideways channel and its break (sideways.ts) on SYNTHETIC series: the rules and the timing,
   not evidence of accuracy on market data. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLAG_V0, patternSignals, scanPatterns, type PatternConfig, type ScanResult } from '../src/index.ts';

interface Raw { O: number[]; H: number[]; L: number[]; C: number[]; V: number[]; T: string[] }
function fromCloses(closes: number[], wick = 0.2): Raw {
  const B: Raw = { O: [], H: [], L: [], C: [], V: [], T: [] };
  closes.forEach((c, i) => { const o = i ? closes[i - 1] : c; B.O.push(o); B.C.push(c); B.H.push(Math.max(o, c) + wick); B.L.push(Math.min(o, c) - wick); B.V.push(1000); B.T.push('b' + String(i).padStart(4, '0')) });
  return B;
}
const mirror = (B: Raw, K: number): Raw => ({ O: B.O.map(v => K - v), C: B.C.map(v => K - v), H: B.L.map(v => K - v), L: B.H.map(v => K - v), V: B.V.slice(), T: B.T.slice() });
const head = (B: Raw, n: number): Raw => ({ O: B.O.slice(0, n), H: B.H.slice(0, n), L: B.L.slice(0, n), C: B.C.slice(0, n), V: B.V.slice(0, n), T: B.T.slice(0, n) });
/* a steep fall from 350 to 100 over 50 bars (so that no box holds its tail), then `swings` swings between 100 and 110 (`per` bars each way), then a run to `to` */
function series(swings: number, to: number, per = 4): number[] {
  const c: number[] = [];
  for(let i = 0; i <= 50; i++) c.push(350 - 5 * i);
  for(let k = 0; k < swings; k++) for(let i = 1; i <= per; i++) c.push(k % 2 === 0 ? 100 + 10 / per * i : 110 - 10 / per * i);
  const from = c[c.length - 1], n = 6; for(let i = 1; i <= n; i++) c.push(from + (to - from) * i / n);
  return c;
}
const ONLY: PatternConfig = { ...FLAG_V0, families: ['sideways'] };
const confirmed = (r: ScanResult) => r.patterns.filter(p => p.times.confirmed !== null && !p.duplicateOf);
const show = (r: ScanResult) => JSON.stringify(r.patterns.map(p => [p.id, p.stage, p.duplicateOf, p.flags, p.fingerprint, p.checks.filter(c => !c.pass).map(c => c.rule)]));

test('sideways channel: a flat box whose two lines are touched several times, then a close above it; mirrored below it', () => {
  const B = fromCloses(series(9, 125)), r = scanPatterns(B, ONLY), f = confirmed(r);
  assert.deepEqual(f.map(p => p.type), ['resistance_breakout'], show(r));
  const p = f[0], t = p.times.confirmed!;
  /* the lines are the box's highest high and lowest low; the break is the first close above the upper one */
  assert.ok(Math.abs(p.levels.breakout - 110.2) < 1e-9 && B.C[t] > 110.2 && B.C[t - 1] <= 110.2, show(r));
  assert.ok(Math.abs(p.levels.invalidation - 99.8) < 1e-9 && Math.abs(p.levels.target! - (110.2 + 10.4)) < 1e-9);
  assert.ok((p.fingerprint.upper_line_touches as number) >= 2 && (p.fingerprint.lower_line_touches as number) >= 2 && (p.fingerprint.choppiness as number) >= 61.8);
  assert.equal(p.fingerprint.box_bars, t - p.anchors[0].index); assert.ok((p.fingerprint.box_bars as number) >= 30);
  assert.equal(p.flags.lowerTimeframe, undefined); assert.equal(patternSignals(r).resistance_breakout[t], 1);
  assert.deepEqual(p.lines.map(l => [l.role, l.a.price, l.b.index]).sort(), [['lower', 99.8, t - 1], ['upper', 110.2, t - 1]]);
  /* nothing is listed before the break (one box per start bar would be listed many times), and nothing is dated early */
  const before = scanPatterns(head(B, t), ONLY);
  assert.deepEqual([before.patterns.length, before.events.length], [0, 0]);
  assert.equal(r.events.filter(e => e.id === p.id)[0].t, t);
  const m = confirmed(scanPatterns(mirror(B, 500), ONLY));
  assert.deepEqual(m.map(x => [x.type, x.times.confirmed, x.levels.breakout]), [['support_breakdown', t, 500 - 110.2]]);
});

test('sideways channel: a short box is reported with the lower-timeframe mark; the mark gates nothing', () => {
  const B = fromCloses(series(11, 125, 2)), r = scanPatterns(B, ONLY), f = confirmed(r);
  /* a second, wider box (it starts in the fall's last bars and holds the first break) may break later: both are short */
  assert.ok(f.length >= 1 && f.every(p => p.type === 'resistance_breakout' && p.flags.lowerTimeframe === true), show(r));
  assert.ok((f[0].fingerprint.box_bars as number) < 30 && (f[0].fingerprint.box_bars as number) >= 15);
  const all = confirmed(scanPatterns(B, { ...ONLY, sideways: { ...ONLY.sideways, lowerTfBelowBars: 0 } }));
  assert.deepEqual(all.map(p => [p.id, p.times.confirmed, p.flags.lowerTimeframe]), f.map(p => [p.id, p.times.confirmed, undefined]));
});

test('no sideways channel: one touch of a line, a box under the least length, or a trend', () => {
  /* the user's rule (2026-12-16): each line touched several times. One swing down and up touches each line once */
  assert.deepEqual(confirmed(scanPatterns(fromCloses(series(9, 125)), { ...ONLY, sideways: { ...ONLY.sideways, minTouches: 6 } })), []);
  assert.deepEqual(confirmed(scanPatterns(fromCloses(series(3, 125)), ONLY)), []);                    // 12 bars: under 3 weeks
  const up: number[] = []; for(let i = 0; i < 120; i++) up.push(100 + i + (i % 4 < 2 ? 1 : -1));
  assert.deepEqual(confirmed(scanPatterns(fromCloses(up), ONLY)), []);
  /* the family adds its own types and takes no other pattern's place */
  const B = fromCloses(series(9, 125)), without = scanPatterns(B, { ...FLAG_V0, families: FLAG_V0.families.filter(x => x !== 'sideways') }), withIt = scanPatterns(B, FLAG_V0);
  assert.deepEqual(withIt.patterns.filter(p => !p.type.endsWith('breakout') || p.type.includes('cup')).filter(p => p.type !== 'support_breakdown').map(p => [p.id, p.stage, p.duplicateOf]),
    without.patterns.map(p => [p.id, p.stage, p.duplicateOf]));
});
