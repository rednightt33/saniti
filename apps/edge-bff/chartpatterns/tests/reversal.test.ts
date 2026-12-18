/* EXEC-CHART-PATTERNS: the reversal family (Double and Triple Top / Bottom, Head and Shoulders and its inverse) on
   SYNTHETIC series: the rules and the timing, not evidence of accuracy on market data. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLAG_V0, FLAG_V0_LOOSE, knownBy, patternSignals, scanPatterns, type PatternConfig, type ScanResult } from '../src/index.ts';

interface Raw { O: number[]; H: number[]; L: number[]; C: number[]; V: number[]; T: string[] }
function fromCloses(closes: number[], wick = 0.2): Raw {
  const B: Raw = { O: [], H: [], L: [], C: [], V: [], T: [] };
  closes.forEach((c, i) => { const o = i ? closes[i - 1] : c; B.O.push(o); B.C.push(c); B.H.push(Math.max(o, c) + wick); B.L.push(Math.min(o, c) - wick); B.V.push(1000); B.T.push('b' + String(i).padStart(4, '0')) });
  return B;
}
const mirror = (B: Raw, K: number): Raw => ({ O: B.O.map(v => K - v), C: B.C.map(v => K - v), H: B.L.map(v => K - v), L: B.H.map(v => K - v), V: B.V.slice(), T: B.T.slice() });
const head = (B: Raw, n: number): Raw => ({ O: B.O.slice(0, n), H: B.H.slice(0, n), L: B.L.slice(0, n), C: B.C.slice(0, n), V: B.V.slice(0, n), T: B.T.slice(0, n) });
/** closes: a quiet base at `from`, then straight legs to each [price, bars] */
function path(from: number, legs: [number, number][]): number[] {
  const c: number[] = []; for(let i = 0; i < 30; i++) c.push(from + (i % 4 < 2 ? 0.3 : -0.3));
  let p = from; for(const [to, n] of legs){ const s = (to - p) / n; for(let i = 1; i <= n; i++) c.push(p + s * i); p = to }
  return c;
}
const ONLY: PatternConfig = { ...FLAG_V0, families: ['reversal'] };
const confirmed = (r: ScanResult) => r.patterns.filter(p => p.times.confirmed !== null && !p.duplicateOf);
const DOUBLE = path(130, [[100, 12], [114, 5], [100.5, 5], [116, 5], [136, 8]]);
const TRIPLE = path(130, [[100, 12], [112, 5], [100.4, 5], [111.4, 5], [100.2, 5], [114, 5], [134, 8]]);
const HS = path(130, [[104, 10], [112, 4], [96, 6], [112.5, 6], [104.5, 4], [116, 5], [136, 8]]);

test('double bottom: neckline at the middle high, target = neckline + height, invalidation at the second bottom', () => {
  const B = fromCloses(DOUBLE), r = scanPatterns(B, ONLY), f = confirmed(r);
  assert.equal(r.health.status, 'ok');
  assert.deepEqual(f.map(p => p.type), ['double_bottom'], JSON.stringify(r.patterns.map(p => [p.id, p.stage, p.flags])));
  const p = f[0], a = Object.fromEntries(p.anchors.map(x => [x.role, x]));
  assert.deepEqual(p.anchors.map(x => [x.role, x.index, x.kind]), [['extreme_1', 41, 'L'], ['neckline', 46, 'H'], ['extreme_2', 51, 'L']]);
  const N = 114.2, M = N - 99.8;
  assert.ok(Math.abs(p.levels.breakout - N) < 1e-9); assert.ok(Math.abs(p.levels.height - M) < 1e-9);
  assert.ok(Math.abs(p.levels.target! - (N + M)) < 1e-9); assert.equal(p.levels.invalidation, a.extreme_2.price);
  /* CP69 B: a double bottom's height is no pole: its target stays at the whole height, whatever poleTargetK is */
  assert.equal(confirmed(scanPatterns(B, { ...ONLY, poleTargetK: 0.5 }))[0].levels.target, p.levels.target);
  assert.equal(B.C[p.times.confirmed!] > N && B.C[p.times.confirmed! - 1] <= N, true, 'confirmed on the first close above the neckline');
  assert.equal(p.stage, 'reached'); assert.equal(p.lines[0].role, 'neckline'); assert.equal(p.lines[0].slope, 0);
  assert.ok(p.anchors.every(x => x.knownAt <= p.times.confirmed!) && p.times.firstSeen >= a.neckline.knownAt);
  assert.equal(patternSignals(r).double_bottom[p.times.confirmed!], 1);
  assert.ok(p.checks.every(c => c.pass) && p.checks.some(c => c.rule === 'prior_trend') && p.checks.some(c => c.rule === 'bottoms_alike'));
  for(const k of ['height_atr', 'rsi_divergence', 'volume_last_to_first_bottom', 'prior_trend']) assert.ok(k in p.fingerprint, k);
});

test('double bottom: no decline into it, or a second bottom far below the first, is no double bottom', () => {
  const flat = path(104, [[100, 3], [114, 5], [100.5, 5], [116, 5], [136, 8]]);          // no decline before the first bottom
  assert.equal(confirmed(scanPatterns(fromCloses(flat), ONLY)).length, 0);
  const deep = path(130, [[100, 12], [114, 5], [94, 6], [116, 7], [136, 8]]);            // the second bottom 6 below the first
  const r = scanPatterns(fromCloses(deep), ONLY);
  assert.equal(confirmed(r).filter(p => p.type === 'double_bottom' && p.anchors[0].index === 41).length, 0);
});

test('triple bottom: five points with alike bottoms; the double inside it is its duplicate', () => {
  const r = scanPatterns(fromCloses(TRIPLE), ONLY), f = confirmed(r);
  assert.deepEqual(f.map(p => p.type), ['triple_bottom'], JSON.stringify(r.patterns.map(p => [p.id, p.stage, p.duplicateOf])));
  const p = f[0];
  assert.deepEqual(p.anchors.map(x => x.role), ['extreme_1', 'neckline_1', 'extreme_2', 'neckline_2', 'extreme_3']);
  assert.ok(Math.abs(p.levels.breakout - 112.2) < 1e-9, 'the neckline is the higher of the two highs');
  assert.ok(Math.abs(p.levels.height - (112.2 - 99.8)) < 1e-9);
  /* the first two points alone are no double bottom here: its "second bottom" would be two swings (a low, a rebound
     to the second high, a lower low), and the later two are none either (their first bottom is not the decline's low) */
  assert.ok(!r.patterns.some(x => x.type === 'double_bottom' && x.times.confirmed !== null));
  /* with a middle bottom a little below the first, the last two bottoms do read as a double bottom on the same
     neckline high: one signal, the five-point shape's */
  const B2 = fromCloses(path(130, [[100, 12], [112, 5], [99.6, 5], [111.4, 5], [100.2, 5], [114, 5], [134, 8]])), r2 = scanPatterns(B2, ONLY);
  const t2 = confirmed(r2); assert.deepEqual(t2.map(x => x.type), ['triple_bottom']);
  const inner = r2.patterns.find(x => x.type === 'double_bottom' && x.times.confirmed !== null);
  assert.ok(inner, 'the last two bottoms also read as a double bottom'); assert.equal(inner!.duplicateOf, t2[0].id);
  assert.equal(inner!.anchors[1].index, t2[0].anchors[3].index, 'on the same neckline high');
  assert.equal(patternSignals(r2).double_bottom.reduce((a, b) => a + b, 0), 0, 'one signal for the neckline');
  assert.equal(patternSignals(r2).triple_bottom.reduce((a, b) => a + b, 0), 1);
});

test('inverse head and shoulders: a head below both shoulders, a neckline through the two highs, never also a triple', () => {
  const B = fromCloses(HS), r = scanPatterns(B, ONLY), f = confirmed(r);
  assert.deepEqual(f.map(p => p.type), ['inverse_head_and_shoulders'], JSON.stringify(r.patterns.map(p => [p.id, p.stage, p.duplicateOf, p.flags])));
  const p = f[0], a = Object.fromEntries(p.anchors.map(x => [x.role, x]));
  assert.deepEqual(p.anchors.map(x => x.role), ['shoulder_left', 'neckline_1', 'head', 'neckline_2', 'shoulder_right']);
  assert.ok(a.head.price < a.shoulder_left.price && a.head.price < a.shoulder_right.price);
  const slope = (a.neckline_2.price - a.neckline_1.price) / (a.neckline_2.index - a.neckline_1.index), neckAt = (x: number) => a.neckline_1.price + slope * (x - a.neckline_1.index);
  assert.ok(slope > 0, 'this neckline rises'); assert.ok(Math.abs(p.lines[0].slope - slope) < 1e-9);
  assert.ok(Math.abs(p.levels.height - (neckAt(a.head.index) - a.head.price)) < 1e-9, 'height = the neckline at the head bar minus the head');
  assert.ok(Math.abs(p.levels.breakout - neckAt(p.times.confirmed!)) < 1e-9, 'the breakout level is the neckline at the breakout bar');
  assert.ok(Math.abs(p.levels.target! - (p.levels.breakout + p.levels.height)) < 1e-9);
  assert.ok(!r.patterns.some(x => x.type === 'triple_bottom'), 'five points are a head and shoulders or a triple, never both');
});

test('tops: the mirrored series gives the mirrored patterns on the same bars', () => {
  for(const [closes, up, down] of [[DOUBLE, 'double_bottom', 'double_top'], [TRIPLE, 'triple_bottom', 'triple_top'], [HS, 'inverse_head_and_shoulders', 'head_and_shoulders']] as const){
    const B = fromCloses(closes), K = 400, a = confirmed(scanPatterns(B, ONLY)), b = confirmed(scanPatterns(mirror(B, K), ONLY));
    assert.deepEqual(a.map(p => p.type), [up]); assert.deepEqual(b.map(p => p.type), [down]);
    assert.deepEqual(b[0].anchors.map(x => [x.role, x.index]), a[0].anchors.map(x => [x.role, x.index]));
    assert.deepEqual(b[0].anchors.map(x => x.kind), a[0].anchors.map(x => x.kind === 'H' ? 'L' : 'H'));
    assert.deepEqual(b[0].times, a[0].times); assert.equal(b[0].stage, a[0].stage);
    for(const k of ['breakout', 'target', 'invalidation'] as const) assert.ok(Math.abs((b[0].levels[k] as number) - (K - (a[0].levels[k] as number))) < 1e-9, `${down} ${k}`);
    assert.ok(Math.abs(b[0].lines[0].slope + a[0].lines[0].slope) < 1e-9, 'the neckline mirrors');
    for(const k of ['height_atr', 'prior_trend', 'bottoms_spread', 'rsi_divergence', 'bb_pctb_last_bottom', 'position_52w', 'close_location_at_ref'])
      assert.ok(Math.abs((b[0].fingerprint[k] as number) - (a[0].fingerprint[k] as number)) < 1e-6, `${down} fingerprint ${k}`);
  }
});

test('a sloping neckline that runs out of the price range ends the pattern: no level at or below zero', () => {
  /* a head and shoulders top whose neckline falls steeply, on prices near zero, that never breaks down */
  const up = path(130, [[104, 10], [118, 4], [96, 6], [106, 6], [101, 4], [103, 60]]);   // inverse shape, a falling neckline, then sideways under it
  const B = mirror(fromCloses(up), 0 + 134), r = scanPatterns(B, { ...FLAG_V0_LOOSE, families: ['reversal'] });
  assert.equal(r.health.status, 'ok');
  for(const p of r.patterns) for(const k of ['breakout', 'invalidation'] as const) assert.ok(p.levels[k] > 0, `${p.id} ${p.stage} ${k} ${p.levels[k]}`);
});

test('stages and causality: seen before the breakout, and a scan of the bars so far says the same', () => {
  for(const closes of [DOUBLE, TRIPLE, HS]){
    const B = fromCloses(closes), full = scanPatterns(B, ONLY), p = confirmed(full)[0];
    assert.ok(p.times.firstSeen < p.times.confirmed!, `${p.type} is seen before it breaks out`);
    const early = scanPatterns(head(B, p.times.confirmed!), ONLY).patterns.find(x => x.id === p.id)!;
    assert.ok(early.stage === 'forming' || early.stage === 'awaiting'); assert.equal(early.levels.conditional, true);
    for(let t = 50; t < B.C.length; t++) assert.deepEqual(knownBy(scanPatterns(head(B, t + 1), ONLY), t), knownBy(full, t), `${p.type} cut ${t}`);
  }
});
