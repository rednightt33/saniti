/* The engine against itself (EXEC-CHART-PATTERNS CP251, the check round of 2026-12-26): what must hold for every family, read on
   SYNTHETIC walks (a seeded generator, made-up prices; not evidence of accuracy on a market). Each seed named here is one on which
   the engine before the fix broke the rule. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { FLAG_V0, FLAG_V0_LOOSE, scanPatterns } from '../src/index.ts';
import { TIE, beyondLine, check } from '../src/core.ts';

function rng(seed: number) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
interface Raw { T: string[]; O: number[]; H: number[]; L: number[]; C: number[]; V: number[] }
/** a walk in regimes of 3 to 24 bars, its prices on a tick */
function walk(seed: number, n: number, tick: number): Raw {
  const r = rng(seed), B: Raw = { T: [], O: [], H: [], L: [], C: [], V: [] }, q = (x: number) => Math.max(tick, Math.round(x / tick) * tick);
  let p = 3000, drift = 0, left = 0;
  for(let i = 0; i < n; i++){
    if(left-- <= 0){ const k = r(); drift = k < .3 ? .004 + r() * .012 : k < .55 ? -(.004 + r() * .012) : (r() - .5) * .003; left = 3 + Math.floor(r() * 22) }
    const o = p; p = Math.max(200, p * (1 + drift + (r() - .5) * .025)); const O = q(o), C = q(p);
    B.T.push(new Date(Date.UTC(2020, 0, 1) + i * 864e5).toISOString().slice(0, 10)); B.O.push(O); B.C.push(C);
    B.H.push(Math.max(O, C, q(Math.max(o, p) * (1 + r() * .008)))); B.L.push(Math.min(O, C, q(Math.min(o, p) * (1 - r() * .008)))); B.V.push(1000);
  }
  return B;
}
const mirror = (B: Raw): Raw => { const K = Math.max(...B.H) + Math.min(...B.L), m = (a: number[]) => a.map(v => K - v); return { T: B.T, O: m(B.O), H: m(B.L), L: m(B.H), C: m(B.C), V: B.V } };
const PROFILES = [['Strict', FLAG_V0], ['Loose', FLAG_V0_LOOSE]] as const;
const points = (p: { anchors: { role: string; index: number }[] }) => p.anchors.filter(a => a.role !== 'lead_in').map(a => a.index).join();

test('a breakout stands beyond the level that ends its pattern, in every family (E1-1: a tight flag\'s falling line ran past its own low, a bullish breakout on a new low)', () => {
  let confirmed = 0, tight = 0;
  for(const seed of [2, 7, 12, 14, 17]) for(const [name, config] of PROFILES) for(const p of scanPatterns(walk(seed, 900, 5), config).patterns){
    if(p.times.confirmed === null) continue;
    confirmed++; if(/tight/.test(p.type)) tight++;
    assert.ok(p.dir * ((p.levels.breakout as number) - (p.levels.invalidation as number)) > 0, `${name} ${seed} ${p.id}: breakout ${p.levels.breakout}, invalidation ${p.levels.invalidation}`);
  }
  assert.ok(confirmed > 500 && tight > 50, `${confirmed} breakouts, ${tight} of tight flags`);
});

test('an up type is its down type mirrored, also where a price stands exactly on a line or a limit (E1-4)', () => {
  /* the sideways channel is left out: no channel right under a spike is a rule of one side, the user's (CP222) */
  const families = ['flag', 'tight_flag', 'reversal', 'consolidation', 'cup', 'wave'] as const, key = (p: ReturnType<typeof scanPatterns>['patterns'][number], k: number) => `${k * p.dir}|${p.anchors.map(a => a.index).join()}|${p.times.confirmed}|${p.stage}|${!!p.duplicateOf}`;
  for(const [seed, tick] of [[12, 0.1], [34, 0.1], [3, 5]]) for(const [name, c] of PROFILES){
    const B = walk(seed, 600, tick), config = { ...c, families: [...families] };
    assert.deepEqual(scanPatterns(mirror(B), config).patterns.map(p => key(p, -1)).sort(), scanPatterns(B, config).patterns.map(p => key(p, 1)).sort(), `${name}, walk ${seed}`);
  }
  // two figures nearer than their rounding are one, whichever way the rule reads
  assert.equal(check('x', 0.9 + TIE / 10, '<=', 0.9).pass, true); assert.equal(check('x', 0.9 - TIE / 10, '>=', 0.9).pass, true);
  assert.equal(check('x', 0.9 + TIE / 10, '>', 0.9).pass, false); assert.equal(check('x', 0.9 - TIE / 10, '<', 0.9).pass, false);
  assert.deepEqual([check('x', Infinity, '<=', 1), check('x', Infinity, '>', 1), check('x', -Infinity, '>=', 1), check('x', NaN, '<=', 1)].map(c => c.pass), [false, true, false, false]);
  assert.equal(check('x', 1e-12, '>', 0).pass, true);                    // a height in the prices of a small coin
  assert.equal(check('x', 0.9001, '<=', 0.9).pass, false); assert.equal(beyondLine(0.1 + 0.2, 0.3), false); assert.equal(beyondLine(2391.1913, 2391.1912), true);
});

test('Loose shows every triple Strict shows (E1-2: read as a head and shoulders only, and refused)', () => {
  let triples = 0;
  for(const seed of [37, 38, 39]){
    const B = walk(seed, 900, 5), of = (c: typeof FLAG_V0) => scanPatterns(B, c).patterns.filter(p => /^triple/.test(p.type)), loose = new Set(of(FLAG_V0_LOOSE).map(p => p.type + points(p)));
    for(const p of of(FLAG_V0)) if(p.duplicateOf === null && p.times.confirmed !== null) { triples++; assert.ok(loose.has(p.type + points(p)), `walk ${seed}: ${p.id}`) }
  }
  assert.ok(triples > 0);
});

test('a short continuation breaks out only when a bar before showed it; one that ended is no second report beside the one of its top (E2-2, E2-3)', () => {
  const only = (c: typeof FLAG_V0) => ({ ...c, families: ['wave'] as typeof c.families }); let short = 0;
  for(const [seed, n, tick, c] of [[2619, 700, 5, FLAG_V0], [5754, 700, 5, FLAG_V0_LOOSE], [282, 700, 1, FLAG_V0_LOOSE], [8, 900, 5, FLAG_V0_LOOSE]] as const){
    const shown = scanPatterns(walk(seed, n, tick), only(c)).patterns.filter(p => p.duplicateOf === null), top = (p: typeof shown[number]) => `${p.dir}:${p.anchors.find(a => /pole_end/.test(a.role))?.index}`;
    const broke = new Set(shown.filter(p => p.times.confirmed !== null).map(top));
    for(const p of shown) if(/:ltf/.test(p.id)){
      if(p.times.confirmed !== null) { short++; assert.ok(p.times.firstSeen < p.times.confirmed, `walk ${seed}: ${p.id} first seen on its breakout bar`) }
      else if(p.times.outcome !== null) assert.ok(!broke.has(top(p)), `walk ${seed}: ${p.id} beside the pattern of its top that broke out`);
    }
  }
  assert.ok(short > 20, `${short} short continuations`);
});
