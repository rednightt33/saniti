/* EXEC-CHART-PATTERNS: the base family (rally-base-rally, drop-base-drop, drop-base-rally, rally-base-drop) on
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
function path(from: number, legs: [number, number][]): number[] {
  const c: number[] = []; for(let i = 0; i < 30; i++) c.push(from + (i % 4 < 2 ? 0.3 : -0.3));
  let p = from; for(const [to, n] of legs){ const s = (to - p) / n; for(let i = 1; i <= n; i++) c.push(p + s * i); p = to }
  return c;
}
/* the fixtures' bases are 8 bars long: the rules are tested with the base's least length at 3; the profile's own
   least length (11 bars, from the user's gallery) is tested on its own below */
const ONLY: PatternConfig = { ...FLAG_V0, families: ['base'], base: { ...FLAG_V0.base, continuation: 1, minBaseBars: 3 } };
const confirmed = (r: ScanResult) => r.patterns.filter(p => p.times.confirmed !== null && !p.duplicateOf);
const show = (r: ScanResult) => JSON.stringify(r.patterns.map(p => [p.id, p.stage, p.duplicateOf, p.flags, p.checks.filter(c => !c.pass).map(c => c.rule)]));
/* a rally of 30, a shallow base of eight bars under its top, a close above the top */
const RBR = path(104, [[106, 10], [104, 10], [100, 4], [130, 8], [126, 3], [127.5, 3], [126.5, 2], [146, 6]]);
/* a drop of 34, a base of eight bars above its low, a close above the base's high */
const DBR = path(141, [[140, 10], [141, 10], [144, 4], [110, 8], [114, 3], [112, 3], [114.5, 2], [136, 8]]);

test('rally-base-rally: a close above the leg\'s top after a shallow base; target = top + 0.8 x leg (CP69 B), invalidation = the base\'s low', () => {
  const B = fromCloses(RBR), r = scanPatterns(B, ONLY), f = confirmed(r).filter(p => p.type === 'rally_base_rally');
  assert.equal(f.length, 1, show(r));
  const p = f[0], a = Object.fromEntries(p.anchors.map(x => [x.role, x])), t = p.times.confirmed!;
  assert.ok(Math.abs(a.leg_end.price - 130.2) < 1e-9 && Math.abs(p.levels.breakout - 130.2) < 1e-9);
  assert.ok(B.C[t] > 130.2 && B.C[t - 1] <= 130.2 && Math.abs(p.levels.target! - (130.2 + 0.8 * p.levels.height)) < 1e-9);
  assert.ok(Math.abs(p.levels.height - (130.2 - a.leg_start.price)) < 1e-9 && Math.abs(p.levels.invalidation - 125.8) < 1e-9);
  assert.ok((p.fingerprint.base_bars as number) >= ONLY.base.minBaseBars && p.checks.every(c => c.pass));
  assert.equal(patternSignals(r).rally_base_rally[t], 1);
  const m = confirmed(scanPatterns(mirror(B, 260), ONLY)).filter(x => x.type === 'drop_base_drop');
  assert.deepEqual(m.map(x => x.times.confirmed), [t]); assert.ok(Math.abs(m[0].levels.target! - (260 - p.levels.target!)) < 1e-9);
});

test('drop-base-rally: the base holds above the drop\'s low; a close above the base\'s high; the target is the drop\'s start', () => {
  const B = fromCloses(DBR), r = scanPatterns(B, ONLY), f = confirmed(r).filter(p => p.type === 'drop_base_rally');
  assert.equal(f.length, 1, show(r));
  const p = f[0], a = Object.fromEntries(p.anchors.map(x => [x.role, x])), t = p.times.confirmed!;
  assert.deepEqual([a.leg_start.kind, a.leg_end.kind], ['H', 'L']);
  assert.ok(Math.abs(a.leg_start.price - 144.2) < 1e-9 && Math.abs(a.leg_end.price - 109.8) < 1e-9);
  let hi = -Infinity; for(let x = a.leg_end.index + 1; x < t; x++) hi = Math.max(hi, B.H[x]);
  assert.ok(Math.abs(p.levels.breakout - hi) < 1e-9 && B.C[t] > hi, 'the line is the base\'s highest high before the breakout bar');
  assert.ok(Math.abs(p.levels.target! - 144.2) < 1e-9, 'the drop undone'); assert.ok(Math.abs(p.levels.invalidation - 109.8) < 1e-9);
  /* CP69 B: the target is the drop's start, not a multiple of a pole: poleTargetK does not move it */
  assert.equal(confirmed(scanPatterns(B, { ...ONLY, poleTargetK: 0.5 })).find(x => x.type === 'drop_base_rally')!.levels.target, p.levels.target);
  const m = confirmed(scanPatterns(mirror(B, 260), ONLY)).filter(x => x.type === 'rally_base_drop');
  assert.deepEqual(m.map(x => x.times.confirmed), [t]); assert.ok(Math.abs(m[0].levels.target! - (260 - 144.2)) < 1e-9);
  /* the textbook mark (CP38): on the type the profile names, by the base's bars; it gates nothing, and no other type has it */
  assert.equal(m[0].flags.textbook, false); assert.equal(p.flags.textbook, undefined);
  const marked = confirmed(scanPatterns(mirror(B, 260), { ...ONLY, base: { ...ONLY.base, textbookMinBars: { rally_base_drop: 5 } } })).filter(x => x.type === 'rally_base_drop');
  assert.deepEqual(marked.map(x => [x.times.confirmed, x.flags.textbook]), [[t, true]]);
});

test('no base pattern: a base that gives back too much, a leg that goes on at once; each is one once its rule is taken away', () => {
  const deep = fromCloses(path(104, [[106, 10], [104, 10], [100, 4], [130, 8], [112, 5], [114, 3], [146, 8]]));     // 60% of the rally given back
  assert.equal(confirmed(scanPatterns(deep, ONLY)).filter(p => p.type === 'rally_base_rally').length, 0, show(scanPatterns(deep, ONLY)));
  assert.equal(confirmed(scanPatterns(deep, { ...ONLY, base: { ...ONLY.base, maxDepth: 0.9 } })).filter(p => p.type === 'rally_base_rally').length, 1);
  const quick = fromCloses(path(141, [[140, 10], [141, 10], [144, 4], [110, 8], [136, 6]]));                       // a V: no base under the rally
  assert.equal(confirmed(scanPatterns(quick, ONLY)).filter(p => p.type === 'drop_base_rally').length, 0, show(scanPatterns(quick, ONLY)));
  assert.equal(confirmed(scanPatterns(quick, { ...ONLY, base: { ...ONLY.base, maxBaseEff: 1 } })).filter(p => p.type === 'drop_base_rally').length, 1);
});

test('the profile\'s base is at least 11 bars long: the 8-bar base of the fixtures is none under it, a 12-bar one is', () => {
  const V0: PatternConfig = { ...FLAG_V0, families: ['base'], base: { ...FLAG_V0.base, continuation: 1 } };
  assert.equal(confirmed(scanPatterns(fromCloses(RBR), V0)).filter(p => p.type === 'rally_base_rally').length, 0);
  const long = fromCloses(path(104, [[106, 10], [104, 10], [100, 4], [130, 8], [126, 3], [127.5, 3], [126, 3], [127.5, 3], [146, 6]]));
  const f = confirmed(scanPatterns(long, V0)).filter(p => p.type === 'rally_base_rally');
  assert.equal(f.length, 1); assert.ok((f[0].fingerprint.base_bars as number) >= 11);
});

test('a base that touches one level twice may be longer: 36 bars with two tops at one level is a base, and none without the touch route', () => {
  /* on the limits of length before 2026-12-16 (30 bars, 2.5 legs): the touch route is what lets the longer base through */
  const V0: PatternConfig = { ...FLAG_V0, families: ['base'], base: { ...FLAG_V0.base, continuation: 1, maxBaseBars: 30, maxBaseToLeg: 2.5 } };
  /* a rally of 30 in 12 bars, then 35 bars under its top: down, back to the top's level, down, up and through */
  const B = fromCloses(path(104, [[106, 10], [104, 10], [100, 4], [130, 12], [122, 9], [129.6, 9], [122, 9], [128, 8], [146, 6]]));
  const f = confirmed(scanPatterns(B, V0)).filter(p => p.type === 'rally_base_rally');
  assert.equal(f.length, 1, show(scanPatterns(B, V0)));
  assert.ok((f[0].fingerprint.base_bars as number) > V0.base.maxBaseBars && (f[0].fingerprint.base_touches_top as number) >= 2);
  const off: PatternConfig = { ...V0, base: { ...V0.base, touch: { ...V0.base.touch, minTouches: 99 } } };
  assert.equal(confirmed(scanPatterns(B, off)).filter(p => p.type === 'rally_base_rally').length, 0, 'without its touches the base is too long');
  const m = confirmed(scanPatterns(mirror(B, 260), V0)).filter(x => x.type === 'drop_base_drop');
  assert.deepEqual(m.map(x => x.times.confirmed), [f[0].times.confirmed]);
  const n = B.C.length, full = scanPatterns(B, V0);
  for(let u = 50; u < n; u++) assert.deepEqual(knownBy(scanPatterns(head(B, u + 1), V0), u), knownBy(full, u), `cut ${u}`);
});

test('causal: a scan of the bars so far gives what the full scan fixes by then, at every cut', () => {
  for(const closes of [RBR, DBR]) for(const B of [fromCloses(closes), mirror(fromCloses(closes), 260)]){
    const full = scanPatterns(B, ONLY), n = B.C.length;
    for(let t = 50; t < n; t++) assert.deepEqual(knownBy(scanPatterns(head(B, t + 1), ONLY), t), knownBy(full, t), `cut ${t}`);
  }
});

test('the profile takes a base of up to 46 bars and 3.5 legs without the touch route (gallery L1); a longer one expires', () => {
  const V0: PatternConfig = { ...FLAG_V0, families: ['base'], base: { ...FLAG_V0.base, continuation: 1, touch: { ...FLAG_V0.base.touch, minTouches: 99 } } };
  const B = fromCloses(path(104, [[106, 10], [104, 10], [100, 4], [130, 12], [122, 9], [129.6, 9], [122, 9], [128, 8], [146, 6]]));
  const f = confirmed(scanPatterns(B, V0)).filter(p => p.type === 'rally_base_rally');
  assert.equal(f.length, 1, show(scanPatterns(B, V0)));
  assert.ok((f[0].fingerprint.base_bars as number) > 30 && (f[0].fingerprint.base_bars as number) <= V0.base.maxBaseBars);
  assert.equal(confirmed(scanPatterns(B, { ...V0, base: { ...V0.base, maxBaseBars: 30 } })).filter(p => p.type === 'rally_base_rally').length, 0);
  assert.equal(confirmed(scanPatterns(B, { ...V0, base: { ...V0.base, maxBaseToLeg: 2.5 } })).filter(p => p.type === 'rally_base_rally').length, 0);
});

test('the profiles read the continuation bases as continuation type A (CP120, "Continuation saja"); the reversal bases stay', () => {
  assert.equal(FLAG_V0.base.continuation, 0); assert.equal(FLAG_V0_LOOSE.base.continuation, 0);
  /* a fixture the base family reads as rally-base-rally with the switch on gives no rally-base-rally with the profile's */
  const B = fromCloses(path(104, [[106, 10], [104, 10], [100, 4], [130, 8], [126, 6], [128, 3], [125, 3], [150, 10]]));
  const on = scanPatterns(B, { ...FLAG_V0, families: ['base'], base: { ...FLAG_V0.base, continuation: 1, minBaseBars: 3 } }).patterns.filter(p => p.type === 'rally_base_rally');
  const off = scanPatterns(B, { ...FLAG_V0, families: ['base'], base: { ...FLAG_V0.base, minBaseBars: 3 } }).patterns.filter(p => p.type === 'rally_base_rally' || p.type === 'drop_base_drop');
  assert.ok(on.length > 0, 'the fixture is a rally-base-rally with the switch on'); assert.equal(off.length, 0);
});
