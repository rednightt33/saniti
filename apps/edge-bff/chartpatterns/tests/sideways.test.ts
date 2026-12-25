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

test('sideways channel: a level box whose two lines are touched several times, then a close above it; mirrored below it', () => {
  const B = fromCloses(series(9, 125)), r = scanPatterns(B, ONLY), f = confirmed(r);
  assert.deepEqual(f.map(p => p.type), ['resistance_breakout'], show(r));
  const p = f[0], t = p.times.confirmed!;
  /* the lines are the highest and the lowest CLOSE of the box (the user on gallery SE1, CP219); a wick stands out of it */
  assert.ok(Math.abs(p.levels.breakout - 110) < 1e-9 && B.C[t] > 110 && B.C[t - 1] <= 110 && Math.max(...B.H.slice(p.anchors[0].index, t)) > 110.1, show(r));
  assert.ok(Math.abs(p.levels.invalidation - 100) < 1e-9 && Math.abs(p.levels.target! - 120) < 1e-9);
  const g = p.fingerprint as Record<string, number>;
  assert.ok(g.upper_line_touches >= 2 && g.lower_line_touches >= 2 && g.upper_line_touched_inside >= 1 && g.lower_line_touched_inside >= 1 && g.middle_crossings >= 3, show(r));
  assert.ok(Math.abs(g.closes_slope) < 0.3 && Math.abs(g.closes_bow) < 0.2, show(r));
  assert.equal(g.box_bars, t - p.anchors[0].index); assert.ok(g.box_bars >= 30); assert.equal(patternSignals(r).resistance_breakout[t], 1);
  assert.deepEqual(p.lines.map(l => [l.role, l.a.price, l.b.index]).sort(), [['lower', 100, t - 1], ['upper', 110, t - 1]]);
  /* nothing is listed before the break (one box per start bar would be listed many times), and nothing is dated early */
  const before = scanPatterns(head(B, t), ONLY);
  assert.deepEqual([before.patterns.length, before.events.length], [0, 0]);
  assert.equal(r.events.filter(e => e.id === p.id)[0].t, t);
  const m = confirmed(scanPatterns(mirror(B, 500), ONLY));
  assert.deepEqual(m.map(x => [x.type, x.times.confirmed, x.levels.breakout]), [['support_breakdown', t, 500 - 110]]);
});

test('sideways channel: one far wick moves neither line and does not hold the break back (ERRORS M1340)', () => {
  const B = fromCloses(series(9, 125)), W = { ...B, H: B.H.slice() }; W.H[70] = 135;
  const a = confirmed(scanPatterns(B, ONLY)), b = confirmed(scanPatterns(W, ONLY));
  assert.ok(a.length === 1); assert.deepEqual(b.map(p => [p.times.confirmed, p.levels.breakout, p.levels.invalidation]), a.map(p => [p.times.confirmed, p.levels.breakout, p.levels.invalidation]));
});

test('sideways channel: the lower-timeframe mark is a box low against the prices around it, whatever its bars; the mark gates nothing', () => {
  /* the box after the fall from 350 is low: marked; the same box where the prices before it moved as little is not */
  const low = fromCloses(series(9, 125)), flat = fromCloses(Array.from({ length: 51 }, (_, i) => 105 + (i % 4 < 2 ? 8 : -8)).concat(series(9, 125).slice(51)));
  const f = confirmed(scanPatterns(low, ONLY)), g = confirmed(scanPatterns(flat, ONLY));
  assert.ok(f.length >= 1 && f.every(p => p.flags.lowerTimeframe === true && (p.fingerprint.box_bars as number) >= 30), show(scanPatterns(low, ONLY)));
  assert.ok(g.length >= 1 && g.every(p => p.flags.lowerTimeframe === undefined), show(scanPatterns(flat, ONLY)));
  const all = confirmed(scanPatterns(low, { ...ONLY, sideways: { ...ONLY.sideways, lowerTfShare: 0 } }));
  assert.deepEqual(all.map(p => [p.id, p.times.confirmed, p.flags.lowerTimeframe]), f.map(p => [p.id, p.times.confirmed, undefined]));
});

test('no sideways channel: too few touches, a box under the least length, a trend, a hump that meets its line only at its ends', () => {
  /* the user's rule (2026-12-16): each line touched several times. One swing down and up touches each line once */
  assert.deepEqual(confirmed(scanPatterns(fromCloses(series(9, 125)), { ...ONLY, sideways: { ...ONLY.sideways, minTouches: 6 } })), []);
  assert.deepEqual(confirmed(scanPatterns(fromCloses(series(3, 125)), ONLY)), []);                    // 12 bars: under the least length
  const up: number[] = []; for(let i = 0; i < 120; i++) up.push(100 + i + (i % 4 < 2 ? 1 : -1));
  assert.deepEqual(confirmed(scanPatterns(fromCloses(up), ONLY)), []);
  /* a rise into a round hump and back down: it meets its lower line only where it starts and ends */
  const hump = (rule: object) => { const c: number[] = []; for(let i = 0; i <= 40; i++) c.push(20 + 2 * i); for(let i = 1; i <= 40; i++) c.push(100 + 30 * Math.sin(Math.PI * i / 41) + (i % 4 < 2 ? 4 : 0)); c.push(97, 90, 85); return confirmed(scanPatterns(fromCloses(c), { ...ONLY, sideways: { ...ONLY.sideways, minCross: 0, ...rule } })) };
  assert.deepEqual(hump({}).map(p => [p.type, p.fingerprint.box_bars, p.fingerprint.closes_bow]), []);
  assert.ok(hump({ maxBow: 1, minInner: 0, minTouches: 1 }).length >= 1);
  /* the family adds its own types and takes no other pattern's place */
  const B = fromCloses(series(9, 125)), without = scanPatterns(B, { ...FLAG_V0, families: FLAG_V0.families.filter(x => x !== 'sideways') }), withIt = scanPatterns(B, FLAG_V0);
  assert.deepEqual(withIt.patterns.filter(p => p.type !== 'resistance_breakout' && p.type !== 'support_breakdown').map(p => [p.id, p.stage, p.duplicateOf]),
    without.patterns.map(p => [p.id, p.stage, p.duplicateOf]));
});

test('sideways channel: one structure is reported once; a break whose price came back past the middle leaves room for the next', () => {
  const base = series(9, 114), on = [...base, 115, 114.6, 115.4, 114.8, 115.6, 116.4, 117.2], back = [...base]; for(let k = 0; k < 6; k++) for(let i = 1; i <= 4; i++) back.push(k % 2 === 0 ? 114 - 3.5 * i : 100 + 3.5 * i); back.push(120, 124);
  const ups = (c: number[]) => { const r = scanPatterns(fromCloses(c), ONLY); return { shown: confirmed(r).filter(p => p.type === 'resistance_breakout'), signals: Array.from(patternSignals(r).resistance_breakout).filter(Boolean).length } };
  assert.equal(ups(on).shown.length, 1); assert.equal(ups(on).signals, 1);
  assert.ok(ups(back).shown.length >= 2, String(ups(back).shown.length));
});
