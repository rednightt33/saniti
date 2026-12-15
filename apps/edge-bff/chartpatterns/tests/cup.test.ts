/* EXEC-CHART-PATTERNS: Cup and Handle and its inverse on SYNTHETIC series: the rules and the timing, not evidence of
   accuracy on market data. */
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
/* V0 is the profile as shipped (three names). ONLY joins the two handle names (longHandleBars = namedHandleBars), so the
   tests of the other rules read one name for every handle; the test of the three names below uses V0. */
const V0: PatternConfig = { ...FLAG_V0, families: ['cup'] };
const ONLY: PatternConfig = { ...V0, cup: { ...V0.cup, longHandleBars: V0.cup.namedHandleBars } };
const confirmed = (r: ScanResult) => r.patterns.filter(p => p.times.confirmed !== null && !p.duplicateOf);
const show = (r: ScanResult) => JSON.stringify(r.patterns.map(p => [p.id, p.stage, p.duplicateOf, p.flags]));
/* an advance to the left lip, a bowl, the right lip at the same level, a handle, the breakout */
const CUP = path(100, [[130, 12], [114, 3], [110, 6], [111, 8], [110, 6], [116, 3], [130.3, 4], [124, 4], [150, 8]]);
/* the same with swings inside the bowl: the lips are not neighbours in the swing view */
const BUMPY = path(100, [[130, 12], [113, 3], [117, 3], [110, 6], [114, 5], [111, 4], [116, 3], [130.3, 4], [124, 4], [150, 8]]);

test('cup and handle: lips at one level, the bottom between them, breakout above the right lip; target = lip + depth', () => {
  for(const closes of [CUP, BUMPY]){
    const B = fromCloses(closes), r = scanPatterns(B, ONLY), f = confirmed(r);
    assert.equal(r.health.status, 'ok');
    assert.deepEqual(f.map(p => p.type), ['cup_and_handle'], show(r));
    const p = f[0], a = Object.fromEntries(p.anchors.map(x => [x.role, x])), t = p.times.confirmed!;
    assert.deepEqual(p.anchors.map(x => [x.role, x.kind]), [['lip_left', 'H'], ['bottom', 'L'], ['lip_right', 'H'], ['handle_low', 'L']]);
    assert.ok(Math.abs(a.lip_left.price - 130.2) < 1e-9 && Math.abs(a.lip_right.price - 130.5) < 1e-9 && Math.abs(a.bottom.price - 109.8) < 1e-9);
    const depth = 130.2 - 109.8;
    assert.ok(Math.abs(p.levels.breakout - 130.5) < 1e-9 && Math.abs(p.levels.height - depth) < 1e-9);
    assert.ok(Math.abs(p.levels.target! - (130.5 + depth)) < 1e-9); assert.equal(p.levels.invalidation, a.handle_low.price);
    assert.ok(B.C[t] > 130.5 && B.C[t - 1] <= 130.5, 'confirmed on the first close above the right lip');
    assert.ok(p.anchors.every(x => x.knownAt <= t) && p.times.firstSeen >= a.lip_right.knownAt);
    assert.equal(patternSignals(r).cup_and_handle[t], 1); assert.equal(patternSignals(r).cup_and_handle.reduce((x, y) => x + y, 0), 1);
    assert.ok(p.checks.every(c => c.pass) && p.checks.some(c => c.rule === 'cup_fill') && p.checks.some(c => c.rule === 'handle_depth'));
    for(const k of ['depth_atr', 'cup_fill', 'bottom_position', 'handle_depth', 'volume_handle_to_cup', 'prior_advance']) assert.ok(k in p.fingerprint, k);
  }
});

test('no cup: a bottom at the edge (a spike and a slow recovery), no advance into the left lip, a handle too deep', () => {
  /* each series is a cup once its one rule is taken away: the rule is what refuses it */
  const without = (k: Partial<PatternConfig['cup']>): PatternConfig => ({ ...ONLY, cup: { ...ONLY.cup, ...k } });
  const spike = fromCloses(path(100, [[130, 12], [110, 3], [130.3, 33], [124, 4], [150, 8]]));
  assert.equal(confirmed(scanPatterns(spike, ONLY)).length, 0);
  assert.deepEqual(confirmed(scanPatterns(spike, without({ minBottomPos: 0, minFill: 0 }))).map(p => p.type), ['cup_and_handle']);
  const noAdvance = fromCloses(path(129, [[130, 2], [114, 3], [110, 6], [111, 8], [110, 6], [116, 3], [130.3, 4], [124, 4], [150, 8]]));
  assert.equal(confirmed(scanPatterns(noAdvance, ONLY)).length, 0);
  assert.deepEqual(confirmed(scanPatterns(noAdvance, without({ minPriorAdvance: 0 }))).map(p => p.type), ['cup_and_handle']);
  const deep = fromCloses(path(100, [[130, 12], [114, 3], [110, 6], [111, 8], [110, 6], [116, 3], [130.3, 4], [114, 6], [150, 10]]));
  assert.equal(confirmed(scanPatterns(deep, ONLY)).length, 0, show(scanPatterns(deep, ONLY)));
  assert.deepEqual(confirmed(scanPatterns(deep, without({ maxHandleDepth: 1 }))).map(p => p.type), ['cup_and_handle']);
  /* a V between the lips (straight down, straight up) fills half of the bowl. The user accepted V-like bowls (gallery
     C2 of 2026-12-15), so the shipped floor lets it through; the rule still refuses it once the floor is above a half */
  const vee = fromCloses(path(100, [[130, 12], [110, 15], [130.3, 15], [124, 4], [150, 8]]));
  assert.equal(confirmed(scanPatterns(vee, ONLY)).length, 1, show(scanPatterns(vee, ONLY)));
  assert.equal(confirmed(scanPatterns(vee, without({ minFill: 0.6 }))).length, 0);
  /* the fill is read against the lowest close: a bottom that is one candle's wick does not make the bowl look empty */
  const wick = fromCloses(CUP), plain = confirmed(scanPatterns(fromCloses(CUP), ONLY));
  wick.L[plain[0].anchors[1].index] -= 8;
  const w = confirmed(scanPatterns(wick, ONLY));
  assert.equal(w.length, 1, show(scanPatterns(wick, ONLY)));
  assert.ok(Math.abs((w[0].fingerprint.cup_fill as number) - (plain[0].fingerprint.cup_fill as number)) < 0.05 && w[0].levels.height > plain[0].levels.height + 7, JSON.stringify([w[0].fingerprint.cup_fill, plain[0].fingerprint.cup_fill, w[0].levels.height, plain[0].levels.height]));
});

test('the mirror: an inverted cup and handle breaks down by the same rules', () => {
  const up = confirmed(scanPatterns(fromCloses(CUP), ONLY))[0], r = scanPatterns(mirror(fromCloses(CUP), 260), ONLY), f = confirmed(r);
  assert.deepEqual(f.map(p => p.type), ['inverted_cup_and_handle'], show(r));
  const p = f[0];
  assert.equal(p.dir, -1); assert.equal(p.times.confirmed, up.times.confirmed);
  for(const k of ['breakout', 'target', 'invalidation'] as const) assert.ok(Math.abs((p.levels[k] as number) - (260 - (up.levels[k] as number))) < 1e-9, k);
  assert.deepEqual(p.anchors.map(x => x.kind), ['L', 'H', 'L', 'H']);
  assert.equal(patternSignals(r).inverted_cup_and_handle[p.times.confirmed!], 1);
});

test('causal: a scan of the bars so far gives what the full scan fixes by then, at every cut', () => {
  for(const closes of [CUP, BUMPY]) for(const B of [fromCloses(closes), mirror(fromCloses(closes), 260)]){
    const full = scanPatterns(B, ONLY), n = B.C.length;
    for(let t = 45; t < n; t++) assert.deepEqual(knownBy(scanPatterns(head(B, t + 1), ONLY), t), knownBy(full, t), `cut ${t}`);
  }
});

test('two names by the handle\'s length: a short handle is a cup breakout, a long one a cup and handle; one signal per bottom and name', () => {
  /* the cup of the first test, the rim broken three bars after the right lip */
  const SHORT = path(100, [[130, 12], [114, 3], [110, 6], [111, 8], [110, 6], [116, 3], [130.3, 4], [127, 2], [150, 6]]);
  const B = fromCloses(SHORT), r = scanPatterns(B, ONLY), f = confirmed(r);
  assert.deepEqual(f.map(p => p.type), ['cup_breakout'], show(r));
  assert.ok((f[0].fingerprint.handle_bars as number) < ONLY.cup.namedHandleBars && f[0].checks.some(c => c.rule === 'handle_is_short' && c.pass));
  assert.equal(patternSignals(r).cup_breakout[f[0].times.confirmed!], 1);
  const any: PatternConfig = { ...ONLY, cup: { ...ONLY.cup, namedHandleBars: 1, namedHandleRatio: 0, longHandleBars: 1 } };
  assert.deepEqual(confirmed(scanPatterns(B, any)).map(p => p.type), ['cup_and_handle'], 'the name follows the rule, not the series');
  assert.deepEqual(confirmed(scanPatterns(mirror(B, 300), ONLY)).map(p => p.type), ['inverted_cup_breakout']);
  for(const p of confirmed(scanPatterns(fromCloses(CUP), ONLY))) assert.ok((p.fingerprint.handle_bars as number) >= ONLY.cup.namedHandleBars && p.type === 'cup_and_handle');
  const full = scanPatterns(B, ONLY), n = B.C.length;
  for(let t = 50; t < n; t++) assert.deepEqual(knownBy(scanPatterns(head(B, t + 1), ONLY), t), knownBy(full, t), `cut ${t}`);
});

test('a cup whose right lip is the lower one is a cup: each wall is read against its own lip', () => {
  const LOWER = path(100, [[130, 12], [114, 3], [110, 6], [111, 8], [110, 6], [116, 3], [128, 4], [123, 4], [150, 8]]);
  const r = scanPatterns(fromCloses(LOWER), ONLY), f = confirmed(r);
  assert.deepEqual(f.map(p => p.type), ['cup_and_handle'], show(r));
  const a = Object.fromEntries(f[0].anchors.map(x => [x.role, x]));
  assert.ok(a.lip_right.price < a.lip_left.price && Math.abs(f[0].levels.breakout - a.lip_right.price) < 1e-9 && (f[0].fingerprint.lips_diff as number) < 0);
  /* a bar after the bottom that stands above the right lip: that lip is not the cup's */
  const over = path(100, [[130, 12], [114, 3], [110, 6], [111, 8], [110, 6], [129.5, 3], [124, 3], [128, 3], [123, 4], [150, 8]]);
  for(const p of confirmed(scanPatterns(fromCloses(over), ONLY))) assert.ok(Math.abs(Object.fromEntries(p.anchors.map(x => [x.role, x])).lip_right.price - 128.2) > 1e-9, 'the lower later high is no right lip');
});

test('the bowl is round: a W between the lips is no cup; the rule is what refuses it', () => {
  /* down, back up most of the way, down again, up: the closes follow no bowl (gallery M1 of 2026-12-15) */
  const w = fromCloses(path(100, [[130, 12], [111, 6], [126, 6], [110, 6], [130.3, 8], [124, 4], [150, 8]]));
  const loose = (k: Partial<PatternConfig['cup']>): PatternConfig => ({ ...ONLY, cup: { ...ONLY.cup, minFill: 0, ...k } });
  assert.equal(confirmed(scanPatterns(w, loose({}))).length, 0, show(scanPatterns(w, loose({}))));
  const r = scanPatterns(w, loose({ minBowlR2: 0 })), f = confirmed(r);
  assert.deepEqual(f.map(p => p.type), ['cup_and_handle'], show(r));
  assert.ok(f[0].fingerprint.bowl_round! < ONLY.cup.minBowlR2, String(f[0].fingerprint.bowl_round));
  assert.equal(confirmed(scanPatterns(mirror(w, 260), loose({}))).length, 0);
  assert.ok(confirmed(scanPatterns(fromCloses(CUP), ONLY))[0].fingerprint.bowl_round! >= ONLY.cup.minBowlR2);
});

test('the cup starts at its rim: with a higher left lip, the last bar of the left wall at the right lip\'s level', () => {
  /* the left lip stands 2.5 above the right one and the fall from it is slow at first (the user's drawing on m12) */
  const closes = path(100, [[132.8, 12], [131, 4], [114, 3], [110, 6], [111, 8], [110, 6], [116, 3], [130.3, 4], [124, 4], [150, 8]]);
  const B = fromCloses(closes), r = scanPatterns(B, ONLY), f = confirmed(r);
  assert.deepEqual(f.map(p => p.type), ['cup_and_handle'], show(r));
  const p = f[0], a = Object.fromEntries(p.anchors.map(x => [x.role, x])), neck = p.lines.find(l => l.role === 'neckline')!;
  let rim = a.lip_left.index;
  for(let x = a.bottom.index; x > a.lip_left.index; x--) if(B.H[x] >= a.lip_right.price) { rim = x; break }
  assert.ok(rim > a.lip_left.index + 2, 'the rim lies after the left lip');
  assert.equal(p.fingerprint.rim_after_left_lip, rim - a.lip_left.index);
  assert.equal(p.fingerprint.cup_bars, a.lip_right.index - rim);
  assert.equal(neck.a.index, rim);
  /* known by the confirmation, the same at every cut */
  for(let n = p.times.confirmed! + 1; n <= B.C.length; n += 3) assert.deepEqual(knownBy(scanPatterns(head(B, n), ONLY), n - 1), knownBy(r, n - 1), `cut ${n}`);
});

test('three names by the handle\'s length: cup breakout, cup with a short handle, cup and handle', () => {
  const cupWith = (down: number, up: number) => fromCloses(path(100, [[130, 12], [114, 3], [110, 6], [111, 8], [110, 6], [116, 3], [130.3, 4], [124, down], [150, up]]));
  const cases: [Raw, string, string][] = [
    [fromCloses(path(100, [[130, 12], [114, 3], [110, 6], [111, 8], [110, 6], [116, 3], [130.3, 4], [127, 2], [150, 6]])), 'cup_breakout', 'handle_is_short'],
    [cupWith(4, 8), 'cup_short_handle', 'handle_is_short_handle'], [cupWith(7, 14), 'cup_and_handle', 'handle_long_enough']];
  for(const [B, type, rule] of cases){
    const r = scanPatterns(B, V0), f = confirmed(r);
    assert.deepEqual(f.map(p => p.type), [type], show(r));
    const h = f[0].fingerprint.handle_bars as number, k = V0.cup;
    assert.equal(h < k.namedHandleBars ? 'cup_breakout' : h < k.longHandleBars ? 'cup_short_handle' : 'cup_and_handle', type, `handle of ${h} bars`);
    assert.ok(f[0].checks.some(c => c.rule === rule && c.pass));
    const sig = patternSignals(r) as Record<string, number[]>;
    assert.equal(sig[type][f[0].times.confirmed!], 1); assert.equal(sig[type].reduce((x, y) => x + y, 0), 1);
    assert.deepEqual(confirmed(scanPatterns(mirror(B, 300), V0)).map(p => p.type), ['inverted_' + type]);
    for(let t = 50; t < B.C.length; t += 2) assert.deepEqual(knownBy(scanPatterns(head(B, t + 1), V0), t), knownBy(r, t), `${type} cut ${t}`);
  }
});
