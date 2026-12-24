/* EXEC-CHART-PATTERNS F1: formula and causality tests of the chart pattern engine. The series here are SYNTHETIC
   (built below from a seeded generator): they lock the rules and the timing, they are not evidence of accuracy on
   market data (that is the pilot's job, on the real snapshot, outside Git). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Bars } from '../../terminal/src/calc/indicators.ts';
import { FLAG_V0 as ALL_V0, FLAG_V0_LOOSE as ALL_LOOSE, Swings, configHash, configProblems, flagSignals, highPivotAt, lowPivotAt, knownBy, scanFlags, type FlagConfig, type ScanResult } from '../src/index.ts';
/* this file tests the core and the channel flag: its fixtures are read with the flag family alone (a channel flag's
   first pullback is also a tight flag, tests/tightflag.test.ts); the causality probes on random walks run every family */
const FLAG_V0: FlagConfig = { ...ALL_V0, families: ['flag'] }, FLAG_V0_LOOSE: FlagConfig = { ...ALL_LOOSE, families: ['flag'] };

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

test('CP69 B: poleTargetK is validated and hashed; it moves a pole\'s target only, targetK every other one', () => {
  assert.ok(configProblems({ ...FLAG_V0, poleTargetK: 0 }).some(x => x.startsWith('poleTargetK')));
  assert.notEqual(configHash(FLAG_V0), configHash({ ...FLAG_V0, poleTargetK: 1 }));
  const B = fromCloses(flagCloses()), at = (c: FlagConfig) => { const f = scanFlags(B, c).patterns.find(p => !p.duplicateOf && p.times.confirmed !== null)!; return f.levels };
  const v0 = at(FLAG_V0), whole = at({ ...FLAG_V0, poleTargetK: 1 });
  assert.ok(Math.abs(v0.target - (v0.breakout + 0.8 * v0.height)) < 1e-9 && Math.abs(whole.target - (v0.breakout + v0.height)) < 1e-9, 'the pole: 0.8, or 1 as the profile says');
  assert.equal(at({ ...FLAG_V0, targetK: 2 }).target, v0.target, 'targetK does not reach a pole\'s target');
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
  /* CP69 B (the user 2026-12-18: "yang sifatnya pole, targetnya kita potong 80%"): a pole's target at 0.8 of it */
  assert.equal(FLAG_V0.poleTargetK, 0.8); assert.equal(FLAG_V0_LOOSE.poleTargetK, 0.8);
  assert.ok(Math.abs(f.levels.target - (line + 0.8 * P)) < 1e-9); assert.equal(f.levels.invalidation, a.channel_low_2.price);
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
  for(const k of ['pole_atr', 'rollback', 'parallel', 'bb_pctb_pole_max', 'close_location_at_ref', 'gap_atr_at_ref', 'rsi_pole_end', 'position_52w', 'trend_vs_ema50_atr'])
    assert.ok(Math.abs((b[0].fingerprint[k] as number) - (a[0].fingerprint[k] as number)) < 1e-6, `fingerprint ${k} mirrors`);
});

test('a bearish flag whose target would be at or below zero is reported without a target (CP13)', () => {
  /* the series to three bars after the breakout, mirrored at 130: every price stays above zero (the lowest is 6.4), the
     breakdown line is at 12.7 and the pole is 20.4, so the measured target would be 12.7 - 0.8 x 20.4 = -3.62 (CP69 B) */
  const short = fromCloses(flagCloses().slice(0, 65)), down = mirror(short, 130);
  const r = scanFlags(down, FLAG_V0); assert.equal(r.health.status, 'ok');
  const f = r.patterns.filter(p => p.times.confirmed !== null && !p.duplicateOf);
  assert.equal(f.length, 1); assert.equal(f[0].type, 'bearish_flag'); assert.equal(f[0].times.confirmed, 61);
  assert.equal(f[0].levels.target, null); assert.equal(f[0].flags.noTarget, true);
  assert.equal(f[0].metrics.toTarget, null); assert.equal(f[0].metrics.progress, null); assert.equal(f[0].metrics.rr, null);
  assert.ok(f[0].levels.breakout > 0 && f[0].levels.invalidation > 0);
  assert.notEqual(f[0].stage, 'reached', 'a pattern without a target never reaches one');
  assert.equal(flagSignals(r).bearish_flag[61], 1, 'the breakdown still signals');
  const same = scanFlags(mirror(short, 400), FLAG_V0).patterns.find(p => p.times.confirmed !== null && !p.duplicateOf)!;
  assert.ok(same.levels.target !== null && Math.abs((same.levels.breakout - same.levels.target) - 0.8 * 20.4) < 1e-9);
  assert.deepEqual(f[0].anchors.map(a => a.index), same.anchors.map(a => a.index), 'the same structure as with a target');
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
  /* review R11: keys out of order or repeated, a column of another length, and the volume's coverage */
  const twice = { ...B, T: B.T.slice() }; twice.T[20] = twice.T[19];
  assert.equal(scanFlags(twice, FLAG_V0).health.status, 'bad_data');
  const back: Raw = { O: B.O.slice().reverse(), H: B.H.slice().reverse(), L: B.L.slice().reverse(), C: B.C.slice().reverse(), V: B.V.slice(), T: B.T.slice().reverse() };
  assert.equal(scanFlags(back, FLAG_V0).health.status, 'bad_data');
  assert.equal(scanFlags({ ...B, V: B.V.slice(0, 10) }, FLAG_V0).health.status, 'bad_data');
  assert.equal(scanFlags({ ...B, V: undefined as unknown as number[] }, FLAG_V0).health.status, 'bad_data');
  assert.equal(scanFlags(B, FLAG_V0).health.volumeCoverage, 1);
  const gappy = { ...B, V: B.V.map((v, i) => i % 7 ? v : NaN) }, g = scanFlags(gappy, FLAG_V0);
  assert.equal(g.health.status, 'ok'); assert.ok(g.health.volumeCoverage < 0.9 && g.health.volumeCoverage > 0.8);
  assert.deepEqual(Array.from(flagSignals(g).bullish_flag), Array.from(flagSignals(scanFlags(B, FLAG_V0)).bullish_flag), 'a missing volume changes no signal');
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
type Engine = (B: Raw, c: FlagConfig) => ScanResult;
/** The probe: for an engine, the cuts at which a scan of the bars up to t differs from what the full scan fixes by t.
    Cuts: every bar something was said on, the bar before it, and 1 and 7 bars after each breakout. */
function probe(engine: Engine, B: Raw, config: FlagConfig): { cuts: number; bad: number[]; full: ScanResult } {
  const full = engine(B, config), n = B.C.length, marks = new Set<number>([120, 333, 610, n - 1]);
  for(const e of full.events) { marks.add(e.t); marks.add(e.t - 1) }
  for(const p of full.patterns) if(p.times.confirmed !== null) { marks.add(p.times.confirmed + 1); marks.add(p.times.confirmed + 7) }
  const cuts = [...marks].filter(x => x >= 60 && x < n).sort((a, b) => a - b), bad: number[] = [];
  for(const t of cuts){
    try { assert.deepEqual(knownBy(engine(head(B, t + 1), config), t), knownBy(full, t)) } catch { bad.push(t) }
  }
  return { cuts: cuts.length, bad, full };
}

test('causality: a scan of the bars up to t gives exactly what the full scan fixes by t (every field of a confirmed pattern)', () => {
  let confirmed = 0, cuts = 0, multiScale = 0; const types = new Set<string>(), outcomes = new Set<string>();
  for(const seed of [11, 23, 37, 58]) for(const config of [ALL_V0, ALL_LOOSE]){
    const r = probe(scanFlags, wander(seed, 900), config);
    assert.equal(r.full.health.status, 'ok');
    assert.deepEqual(r.bad, [], `seed ${seed} ${config.profile}: cuts that differ`);
    cuts += r.cuts;
    for(const p of r.full.patterns) if(p.times.confirmed !== null) { confirmed++; types.add(p.type); outcomes.add(p.stage); if(p.scales.length > 1) multiScale++ }
  }
  /* the probe has teeth only if the series hold what it looks for */
  assert.ok(confirmed >= 20, `only ${confirmed} confirmed flags on the synthetic series`);
  assert.ok(types.has('bullish_flag') && types.has('bearish_flag'), 'both directions');
  assert.ok(outcomes.has('reached') && outcomes.has('failed'), [...outcomes].join());
  assert.ok(multiScale >= 3, `${multiScale} patterns found by more than one scale`);
  assert.ok(cuts >= 300, `${cuts} cuts`);
});

test('causality self-test: the probe catches engines that leak (mutants of the real one)', () => {
  const B = wander(23, 900);
  const mutants: Record<string, Engine> = {
    /* a fingerprint figure that reads the bar after the breakout */
    fingerprint_reads_next_bar: (b, c) => { const r = scanFlags(b, c); for(const p of r.patterns) if(p.times.confirmed !== null) p.fingerprint.peek = b.C[p.times.confirmed + 1] ?? null; return r },
    /* a check of a confirmed pattern evaluated again on the last bar read */
    checks_follow_later_bars: (b, c) => { const r = scanFlags(b, c); for(const p of r.patterns) if(p.times.confirmed !== null) p.checks[0] = { ...p.checks[0], value: b.C[b.C.length - 1] }; return r },
    /* the scales list still growing after the breakout */
    scales_grow_later: (b, c) => { const r = scanFlags(b, c); for(const p of r.patterns) if(p.times.confirmed !== null && b.C.length - 1 >= p.times.confirmed + 5) p.scales = [...p.scales, 99]; return r },
    /* a pattern announced on its last pivot's own bar, before that pivot was known */
    seen_dated_at_the_pivot: (b, c) => { const r = scanFlags(b, c), at = new Map(r.patterns.map(p => [p.id, p.anchors[p.anchors.length - 2].index /* its last confirmed pivot */])); r.events = r.events.map(e => e.type === 'seen' && at.has(e.id) && b.C.length - 1 > e.t ? { ...e, t: at.get(e.id)! } : e); return r },
    /* a breakout signal one bar early */
    signal_one_bar_early: (b, c) => { const r = scanFlags(b, c); for(const p of r.patterns) if(p.times.confirmed !== null && b.C.length - 1 > p.times.confirmed) p.times = { ...p.times, confirmed: p.times.confirmed - 1 }; return r },
  };
  assert.deepEqual(probe(scanFlags, B, FLAG_V0_LOOSE).bad, [], 'the real engine passes');
  for(const [name, engine] of Object.entries(mutants)) assert.ok(probe(engine, B, FLAG_V0_LOOSE).bad.length > 0, `the probe misses the mutant ${name}`);
});

test('a candidate that already forms when its last pivot becomes known is announced on that bar (review R1)', () => {
  /* scale 3 alone: the last pivot (bar 56) is known at bar 59; the rules first pass at bar 58, a bar the candidate only
     catches up on, and still pass at 59. It must be announced at 59, not at its breakout (61) */
  const B = fromCloses(flagCloses()), r = scanFlags(B, { ...FLAG_V0_LOOSE, scales: [3] });
  const p = r.patterns.find(x => !x.duplicateOf && x.times.confirmed !== null)!, first = r.events.find(e => e.id === p.id)!;
  assert.equal(p.anchors[3].knownAt, 59); assert.equal(p.times.confirmed, 61);
  assert.deepEqual([first.type, first.t, first.stage], ['seen', 59, 'forming']); assert.equal(p.times.firstSeen, 59);
  const at59 = scanFlags(head(B, 60), { ...FLAG_V0_LOOSE, scales: [3] }).patterns;
  assert.deepEqual(at59.map(x => [x.id, x.stage]), [[p.id, 'forming']], 'listed in the inventory at bar 59');
  /* on the wandering series: every pattern's first event is on its firstSeen bar */
  for(const seed of [11, 37]){
    const w = scanFlags(wander(seed, 900), ALL_LOOSE);
    for(const q of w.patterns){ const e = w.events.find(x => x.id === q.id)!; assert.equal(e.t, q.times.firstSeen); assert.ok(e.type === 'seen' || e.type === 'confirmed') }
  }
});

test('the scales of a pattern are those that found it by its breakout: a larger scale that finds it later changes nothing (review R3)', () => {
  /* a channel of 5-bar legs that breaks out 3 bars after its second high: scale 2 knows that high before the breakout,
     scales 3 and 5 only at or after it */
  const c: number[] = [];
  for(let i = 0; i < 40; i++) c.push(101 + (i % 4 < 2 ? 0.3 : -0.3));
  c.push(100.6, 100.2, 100);
  for(let i = 1; i <= 8; i++) c.push(100 + i * 2.5);                      // H1 at bar 50
  c.push(118.8, 117.6, 116.4, 115.2, 114);                                // L2 at bar 55
  c.push(114.6, 115.2, 115.8, 116.4, 117);                                // H3 at bar 60
  c.push(115.2, 113.6);                                                   // L4 at bar 62
  c.push(116.6, 116.7, 116.8);                                            // the breakout is bar 63; two quiet bars
  for(let i = 1; i <= 12; i++) c.push(116.8 + i * 2);
  const B = fromCloses(c), r = scanFlags(B, FLAG_V0_LOOSE);
  const p = r.patterns.find(x => !x.duplicateOf && x.times.confirmed !== null)!;
  assert.deepEqual(p.anchors.map(a => a.index), [42, 50, 55, 60, 62]); assert.equal(p.times.confirmed, 63);
  assert.deepEqual(p.scales, [2]);
  assert.deepEqual(probe(scanFlags, B, FLAG_V0_LOOSE).bad, []);
  assert.deepEqual(scanFlags(head(B, 64), FLAG_V0_LOOSE).patterns.find(x => x.id === p.id)!.scales, [2]);
});

test('no level at or below zero leaves the detector, before the breakout or after: a target that would be is null (review R2, CP13)', () => {
  let patterns = 0, bearish = 0, none = 0;
  for(const seed of [11, 23, 37, 58, 71]){
    const up = wander(seed, 900), top = Math.max(...up.H);
    for(const B of [up, mirror(up, top + 25)]){                         // the mirror puts the lows of the series near zero
      const r = scanFlags(B, ALL_LOOSE);
      for(const p of r.patterns){ patterns++; if(p.dir === -1) bearish++; if(p.levels.target === null) { none++; assert.equal(p.flags.noTarget, true); assert.equal(p.dir, -1) }
        for(const k of ['breakout', 'target', 'invalidation'] as const) assert.ok(p.levels[k] === null ? k === 'target' : (p.levels[k] as number) > 0 && Number.isFinite(p.levels[k]), `${p.id} ${p.stage} ${k} ${p.levels[k]}`) }
    }
  }
  assert.ok(patterns > 50 && bearish > 20 && none > 0, `${patterns} patterns, ${bearish} bearish, ${none} without a target`);
});

test('an ended pattern has no provisional anchor (review R14)', () => {
  let ended = 0;
  for(const seed of [11, 23]) for(const p of scanFlags(wander(seed, 900), ALL_LOOSE).patterns)
    if(p.stage === 'failed' || p.stage === 'expired' || p.times.confirmed !== null) { ended++; assert.ok(p.anchors.every(a => !a.provisional), p.id) }
  assert.ok(ended > 10);
});

test('a stretch of bars without a range is no pattern', () => {
  const closes = flagCloses(), B = fromCloses(closes);
  assert.ok(scanFlags(B, FLAG_V0).patterns.some(p => p.times.confirmed !== null));
  const dead = { ...B, O: B.O.slice(), H: B.H.slice(), L: B.L.slice() };
  for(let i = 51; i <= 60; i++) { dead.O[i] = dead.C[i]; dead.H[i] = dead.C[i]; dead.L[i] = dead.C[i] }   // the channel's bars: one price each
  assert.equal(scanFlags(dead, FLAG_V0).patterns.filter(p => p.times.confirmed !== null).length, 0);
});

test('determinism: the same bars and profile give the same result', () => {
  const B = wander(7, 600);
  assert.deepEqual(scanFlags(B, FLAG_V0_LOOSE), scanFlags(B, FLAG_V0_LOOSE));
});

test('diagnostics: refused candidates keep their reason, bounded', () => {
  const r = scanFlags(wander(5, 600), { ...FLAG_V0, diagnostics: true, maxRejections: 50 });
  assert.ok(r.rejections.length > 0 && r.rejections.length <= 50);
  assert.ok(r.rejections.every(x => typeof x.reason === 'string' && /^(flag|tight_flag|reversal|consolidation|cup|base|wave): /.test(x.reason) && x.anchors.length >= 2));
});
