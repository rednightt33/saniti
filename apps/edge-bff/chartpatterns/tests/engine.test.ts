/* EXEC-CHART-PATTERNS F1: formula and causality tests of the chart pattern engine. The series here are SYNTHETIC
   (built below from a seeded generator): they lock the rules and the timing, they are not evidence of accuracy on
   market data (that is the pilot's job, on the real snapshot, outside Git). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Bars } from '../../terminal/src/calc/indicators.ts';
import { FLAG_V0, FLAG_V0_LOOSE, Swings, configHash, configProblems, flagSignals, highPivotAt, lowPivotAt, scanFlags, type ScanResult } from '../src/index.ts';

function rng(seed: number) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
interface Raw { O: number[]; H: number[]; L: number[]; C: number[]; V: number[]; T: string[] }
/** bars from a list of closes: each opens at the last close, with a small wick either side */
function fromCloses(closes: number[], wick = 0.2, vol: number[] = []): Raw {
  const B: Raw = { O: [], H: [], L: [], C: [], V: [], T: [] };
  closes.forEach((c, i) => { const o = i ? closes[i - 1] : c; B.O.push(o); B.C.push(c); B.H.push(Math.max(o, c) + wick); B.L.push(Math.min(o, c) - wick); B.V.push(vol[i] ?? 1000); B.T.push('b' + String(i).padStart(4, '0')) });
  return B;
}
const mirror = (B: Raw, K: number): Raw => ({ O: B.O.map(v => K - v), C: B.C.map(v => K - v), H: B.L.map(v => K - v), L: B.H.map(v => K - v), V: B.V.slice(), T: B.T.slice() });
/** a quiet base, a dip, a pole, a falling channel of two swings, then the breakout and a run to the target */
function flagCloses(): number[] {
  const c: number[] = [];
  for(let i = 0; i < 40; i++) c.push(101 + (i % 4 < 2 ? 0.3 : -0.3));
  c.push(100.6, 100.2, 100);                                              // the dip: L0
  for(let i = 1; i <= 8; i++) c.push(100 + i * 2.5);                      // the pole to 120: H1
  c.push(118.7, 117.4, 116.2);                                            // L2
  c.push(117, 117.8, 118.4);                                              // H3
  c.push(117.2, 116.2, 115.3);                                            // L4
  c.push(116.4, 117.6, 119.4);                                            // 117.6 is the first close above the upper line
  for(let i = 1; i <= 12; i++) c.push(119.4 + i * 2);                     // on to the target
  return c;
}

test('pivots: a pivot is known scale bars later, and the earliest of equal extremes is the pivot', () => {
  const H = [1, 2, 3, 5, 5, 3, 2, 1, 2, 3];
  assert.equal(highPivotAt(H, 4, 2), null, 'bar 2 is no high pivot');
  assert.deepEqual(highPivotAt(H, 5, 2), { index: 3, price: 5, kind: 'H', knownAt: 5, scale: 2 });
  assert.equal(highPivotAt(H, 6, 2), null, 'the second of two equal highs is not a pivot');
  assert.equal(highPivotAt(H, 3, 2), null, 'a pivot is never returned before its right bars exist');
  const L = [5, 4, 3, 1, 1, 3, 4, 5];
  assert.deepEqual(lowPivotAt(L, 5, 2), { index: 3, price: 1, kind: 'L', knownAt: 5, scale: 2 });
  assert.equal(lowPivotAt(L, 6, 2), null);
  assert.equal(highPivotAt(H, 3, 5), null, 'not enough bars on the left');
});

test('swings: highs and lows alternate; of two in a row the more extreme stays, the earlier on a tie', () => {
  const s = new Swings();
  const p = (index: number, price: number, kind: 'H' | 'L') => ({ index, price, kind, knownAt: index + 2, scale: 2 });
  assert.equal(s.add(p(1, 10, 'H')), true);
  assert.equal(s.add(p(3, 12, 'H')), true); assert.equal(s.points.length, 1); assert.equal(s.points[0].index, 3);
  assert.equal(s.add(p(5, 12, 'H')), false, 'a tie keeps the earlier');
  assert.equal(s.add(p(7, 8, 'L')), true); assert.equal(s.add(p(9, 9, 'L')), false);
  assert.deepEqual(s.points.map(x => x.index), [3, 7]);
});

test('profile: validated, and its hash follows every value', () => {
  assert.deepEqual(configProblems(FLAG_V0), []); assert.deepEqual(configProblems(FLAG_V0_LOOSE), []);
  assert.notEqual(configHash(FLAG_V0), configHash(FLAG_V0_LOOSE));
  assert.equal(configHash(FLAG_V0), configHash({ ...FLAG_V0 }));
  assert.notEqual(configHash(FLAG_V0), configHash({ ...FLAG_V0, maxRollback: 0.51 }));
  assert.ok(configProblems({ ...FLAG_V0, scales: [] }).length); assert.ok(configProblems({ ...FLAG_V0, maxRollback: 2 }).length);
  assert.ok(configProblems({ ...FLAG_V0, atrLength: 14.5 }).length);
  assert.throws(() => scanFlags(fromCloses(flagCloses()), { ...FLAG_V0, targetK: 0 }), /invalid profile/);
});

test('bullish flag: confirmed on the breakout bar, levels from the pole and the lines', () => {
  const closes = flagCloses(), B = fromCloses(closes), r = scanFlags(B, FLAG_V0);
  assert.equal(r.health.status, 'ok');
  const flags = r.patterns.filter(p => !p.duplicateOf && p.times.confirmed !== null);
  assert.equal(flags.length, 1, JSON.stringify(r.patterns.map(p => [p.id, p.stage, p.flags])));
  /* the upper line falls 1.6 in 6 bars from 120.2: 117.53 at bar 60 (close 116.4, under it), 117.27 at bar 61 (close 117.6) */
  const f = flags[0], brk = closes.indexOf(117.6);
  assert.equal(brk, 61);
  assert.equal(f.type, 'bullish_flag'); assert.equal(f.times.confirmed, brk);
  const a = Object.fromEntries(f.anchors.map(x => [x.role, x]));
  assert.equal(a.pole_start.index, 42); assert.equal(a.pole_end.index, 50); assert.equal(a.channel_low_1.index, 53);
  assert.equal(a.channel_high_2.index, 56); assert.equal(a.channel_low_2.index, 59);
  assert.equal(a.pole_end.price, 120.2); assert.equal(a.pole_start.price, 99.8);
  const P = 120.2 - 99.8, slope = (a.channel_high_2.price - 120.2) / 6, line = 120.2 + slope * (brk - 50);
  assert.ok(Math.abs(f.levels.height - P) < 1e-9);
  assert.ok(Math.abs(f.levels.breakout - line) < 1e-9, 'the breakout level is the upper line at the breakout bar');
  assert.ok(Math.abs(f.levels.target - (line + P)) < 1e-9); assert.equal(f.levels.invalidation, a.channel_low_2.price);
  assert.equal(f.levels.conditional, false); assert.equal(f.stage, 'reached');
  assert.ok(f.anchors.every(x => x.knownAt <= brk), 'every anchor was known by the breakout bar');
  assert.ok(f.times.firstSeen >= a.channel_high_2.knownAt, 'never seen before its last pivot was known');
  const s = flagSignals(r);
  assert.deepEqual(Array.from(s.bullish_flag).map((v, i) => v ? i : -1).filter(i => i >= 0), [brk]);
  assert.equal(s.bearish_flag.reduce((x, y) => x + y, 0), 0);
  assert.ok(f.checks.length >= 15 && f.checks.every(c => c.pass), 'every rule is listed with its value and passes');
  for(const k of ['pole_atr', 'rollback', 'bb_pctb_pole_max', 'volume_consolidation_to_pole', 'rvol_at_ref']) assert.ok(k in f.fingerprint, k);
});

test('bearish flag: the mirrored series gives the mirrored pattern on the same bars', () => {
  const up = fromCloses(flagCloses()), K = 400, down = mirror(up, K);
  const a = scanFlags(up, FLAG_V0).patterns.filter(p => !p.duplicateOf && p.times.confirmed !== null);
  const b = scanFlags(down, FLAG_V0).patterns.filter(p => !p.duplicateOf && p.times.confirmed !== null);
  assert.equal(b.length, a.length); assert.equal(b[0].type, 'bearish_flag');
  assert.deepEqual(b[0].anchors.map(x => x.index), a[0].anchors.map(x => x.index));
  assert.deepEqual(b[0].times, a[0].times); assert.equal(b[0].stage, a[0].stage);
  for(const k of ['breakout', 'target', 'invalidation'] as const) assert.ok(Math.abs(b[0].levels[k] - (K - a[0].levels[k])) < 1e-9, k);
  assert.ok(b[0].levels.target < b[0].levels.breakout, 'a bearish target is below its breakout line');
  assert.deepEqual(b[0].anchors.map(x => x.kind), a[0].anchors.map(x => x.kind === 'H' ? 'L' : 'H'));
  for(const k of ['pole_atr', 'rollback', 'parallel', 'bb_pctb_pole_max', 'close_location_at_ref', 'gap_atr_at_ref'])
    assert.ok(Math.abs((b[0].fingerprint[k] as number) - (a[0].fingerprint[k] as number)) < 1e-6, `fingerprint ${k} mirrors`);
});

test('a bearish flag whose target would be at or below zero is not reported', () => {
  const down = mirror(fromCloses(flagCloses()), 135);                  // prices 135 - x: the target falls below zero
  const r = scanFlags(down, FLAG_V0);
  assert.equal(r.patterns.filter(p => p.times.confirmed !== null).length, 0);
});

test('stages before the breakout: forming, then awaiting; conditional levels; no signal', () => {
  const closes = flagCloses(), cut = closes.indexOf(115.3) + 1;        // through the last low
  const early = scanFlags(fromCloses(closes.slice(0, cut)), FLAG_V0).patterns.filter(p => !p.duplicateOf);
  assert.equal(early.length, 1); assert.equal(early[0].stage, 'forming'); assert.equal(early[0].levels.conditional, true);
  assert.equal(early[0].anchors[4].provisional, true); assert.equal(early[0].times.confirmed, null);
  const held = closes.slice(0, cut).concat([115.6, 115.5, 115.7]);     // the low stands for three bars under the line
  const later = scanFlags(fromCloses(held), FLAG_V0);
  const p = later.patterns.filter(x => !x.duplicateOf)[0];
  assert.equal(p.stage, 'awaiting'); assert.equal(p.anchors[4].provisional, false); assert.ok(p.metrics.toBreakout! > 0);
  assert.equal(flagSignals(later).bullish_flag.reduce((a, b) => a + b, 0), 0);
});

test('a correction that gives back too much of the pole fails the flag', () => {
  const closes = flagCloses(), cut = closes.indexOf(115.3) + 1;
  const deep = closes.slice(0, cut).concat([113, 111, 109, 107, 105]);
  const r = scanFlags(fromCloses(deep), FLAG_V0);
  assert.equal(r.patterns.filter(p => p.times.confirmed !== null).length, 0);
  assert.ok(r.patterns.some(p => p.stage === 'failed' && p.flags.deadReason === 'rollback beyond the limit'));
});

test('input: bad bars and short histories are named, never read as "no pattern"', () => {
  const B = fromCloses(flagCloses());
  const bad = { ...B, H: B.H.slice() }; bad.H[10] = NaN;
  assert.equal(scanFlags(bad, FLAG_V0).health.status, 'bad_data');
  const low = { ...B, L: B.L.slice() }; low.L[12] = B.C[12] + 5;
  assert.equal(scanFlags(low, FLAG_V0).health.status, 'bad_data');
  assert.equal(scanFlags(fromCloses(flagCloses().slice(0, 30)), FLAG_V0).health.status, 'insufficient_history');
});

/* ---- causality: what the engine says by bar t never depends on a bar after t ---- */
function wander(seed: number, n: number): Raw {
  const r = rng(seed), closes: number[] = [], vol: number[] = []; let p = 500, i = 0;
  const push = (v: number, w = 1) => { p = Math.max(20, v); closes.push(p); vol.push(800 + r() * 800 * w) };
  while(i < n){
    const kind = r();
    if(kind < 0.55){ const k = 4 + Math.floor(r() * 10); for(let j = 0; j < k && i < n; j++, i++) push(p + (r() - 0.5) * 6) }
    else {                                                              // an impulse and a drifting correction, either way
      const d = r() < 0.5 ? 1 : -1, k = 4 + Math.floor(r() * 7), step = 6 + r() * 8;
      for(let j = 0; j < k && i < n; j++, i++) push(p + d * step * (0.6 + r() * 0.8), 2);
      const legs = 2 + Math.floor(r() * 3);
      for(let g = 0; g < legs; g++){ const m = 2 + Math.floor(r() * 4), s = (g % 2 ? 1 : -1) * d * (2 + r() * 4); for(let j = 0; j < m && i < n; j++, i++) push(p + s + (r() - 0.5) * 2, 0.6) }
      const out = 3 + Math.floor(r() * 5); for(let j = 0; j < out && i < n; j++, i++) push(p + (r() < 0.6 ? d : -d) * step * (0.5 + r()), 1.6);
    }
  }
  return fromCloses(closes, 1.2, vol);
}
const head = (B: Raw, n: number): Raw => ({ O: B.O.slice(0, n), H: B.H.slice(0, n), L: B.L.slice(0, n), C: B.C.slice(0, n), V: B.V.slice(0, n), T: B.T.slice(0, n) });
const frozen = (r: ScanResult, t: number) => r.patterns.filter(p => p.times.confirmed !== null && p.times.confirmed <= t)
  .map(p => ({ id: p.id, type: p.type, anchors: p.anchors.map(a => [a.role, a.index, a.price, a.knownAt]), lines: p.lines,
    breakout: p.levels.breakout, target: p.levels.target, invalidation: p.levels.invalidation, height: p.levels.height,
    firstSeen: p.times.firstSeen, confirmed: p.times.confirmed,
    outcome: p.times.outcome !== null && p.times.outcome <= t ? [p.times.outcome, p.stage] : null }));

test('causality: a scan of the bars up to t gives exactly the events and the confirmed patterns the full scan dates up to t', () => {
  let confirmed = 0, cuts = 0; const types = new Set<string>(), outcomes = new Set<string>();
  for(const seed of [11, 23, 37, 58]) for(const config of [FLAG_V0, FLAG_V0_LOOSE]){
    const B = wander(seed, 900), full = scanFlags(B, config);
    assert.equal(full.health.status, 'ok');
    for(const p of full.patterns) if(p.times.confirmed !== null) { confirmed++; types.add(p.type); outcomes.add(p.stage) }
    const marks = new Set<number>([120, 333, 610, 899]);
    for(const e of full.events) { marks.add(e.t); marks.add(e.t - 1) }   // every bar something was said on, and the bar before
    for(const t of [...marks].filter(x => x >= 60 && x < 900).sort((a, b) => a - b)){
      const part = scanFlags(head(B, t + 1), config); cuts++;
      assert.deepEqual(part.events, full.events.filter(e => e.t <= t), `seed ${seed} ${config.profile} cut ${t}: events`);
      assert.deepEqual(frozen(part, t), frozen(full, t), `seed ${seed} ${config.profile} cut ${t}: confirmed patterns`);
      assert.deepEqual(Array.from(flagSignals(part).bullish_flag), Array.from(flagSignals(full).bullish_flag.subarray(0, t + 1)), `seed ${seed} cut ${t}: signals`);
      assert.deepEqual(Array.from(flagSignals(part).bearish_flag), Array.from(flagSignals(full).bearish_flag.subarray(0, t + 1)));
    }
  }
  /* the probe has teeth only if the series hold what it looks for */
  assert.ok(confirmed >= 20, `only ${confirmed} confirmed flags on the synthetic series`);
  assert.ok(types.has('bullish_flag') && types.has('bearish_flag'), 'both directions');
  assert.ok(outcomes.has('reached') && outcomes.has('failed'), [...outcomes].join());
  assert.ok(cuts >= 200, `${cuts} cuts`);
});

test('causality self-test: the probe catches a pattern dated before its last pivot was known', () => {
  const B = fromCloses(flagCloses()), full = scanFlags(B, FLAG_V0);
  const f = full.patterns.find(p => p.times.confirmed !== null)!;
  const leaky = { ...full, events: full.events.map(e => e.type === 'seen' ? { ...e, t: f.anchors[3].index } : e) };   // dated at H3 itself
  const t = f.anchors[3].index, part = scanFlags(head(B, t + 1), FLAG_V0);
  assert.notDeepEqual(part.events, leaky.events.filter(e => e.t <= t), 'a look-ahead of the scale\'s right bars is seen');
  assert.deepEqual(part.events, full.events.filter(e => e.t <= t));
});

test('determinism: the same bars and profile give the same result', () => {
  const B = wander(7, 600);
  assert.deepEqual(scanFlags(B, FLAG_V0_LOOSE), scanFlags(B, FLAG_V0_LOOSE));
});

test('diagnostics: refused candidates keep their reason, bounded', () => {
  const r = scanFlags(wander(5, 600), { ...FLAG_V0, diagnostics: true, maxRejections: 50 });
  assert.ok(r.rejections.length > 0 && r.rejections.length <= 50);
  assert.ok(r.rejections.every(x => typeof x.reason === 'string' && x.anchors.length === 4));
});
