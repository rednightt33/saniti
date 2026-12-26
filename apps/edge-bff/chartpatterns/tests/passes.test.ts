/* ERRORS M1339: a family that can say whether its rules pass without stating them (core.ts Detector.passes) must say
   what the stated rules say, at every bar. The whole scan is run twice on synthetic walks, once with `passes` and once
   with it taken away, so that the core states every rule at every bar as it did before; the two results are the same to
   the last figure, for every family, in both profiles, on whole series and on series that stop while patterns are open. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLAG_V0, FLAG_V0_LOOSE } from '../src/index.ts';
import { scan, type Detector } from '../src/core.ts';
import { consolidation } from '../src/consolidation.ts';
import { reversal } from '../src/reversal.ts';
import { wave } from '../src/wave.ts';

function rng(seed: number) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
/** a walk with moves and pauses in turn (runs of a drift, then runs without one), so that every family finds shapes */
function walk(seed: number, n: number) {
  const r = rng(seed), B = { T: [] as string[], O: [] as number[], H: [] as number[], L: [] as number[], C: [] as number[], V: [] as number[] };
  let p = 1000, left = 0, drift = 0, size = 8;
  for(let i = 0; i < n; i++){
    if(left-- <= 0){ left = 6 + Math.floor(r() * 40); drift = r() < .5 ? 0 : (r() - .5) * 24; size = 3 + r() * 10 }
    const o = p; p = Math.max(50, p + drift + (r() - .5) * 2 * size);
    B.T.push(new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10)); B.O.push(o); B.C.push(p); B.H.push(Math.max(o, p) + r() * size); B.L.push(Math.min(o, p) - r() * size); B.V.push(1000 + r() * 500);
  }
  return B;
}
const cut = (B: ReturnType<typeof walk>, n: number) => Object.fromEntries(Object.entries(B).map(([k, v]) => [k, v.slice(0, n)])) as unknown as ReturnType<typeof walk>;
/* the families whose candidates wait for their breakout under rules that `passes` asks. The sideways channel is not one: its
   boxes are found at the breakout, so it answers no at every bar before it (sideways.test.ts: the breakout is its first event) */
const FAMILIES: Detector[] = [reversal, consolidation, wave];

for(const det of FAMILIES) test(`${det.family}: asking whether the rules pass and stating them agree at every bar`, () => {
  assert.equal(typeof det.passes, 'function');
  const { passes: _gone, ...plain } = det; void _gone;
  let shown = 0, open = 0;
  for(const [profile, base] of [['strict', FLAG_V0], ['loose', FLAG_V0_LOOSE]] as const) for(let seed = 1; seed <= 4; seed++){
    const config = { ...base, families: [det.family] }, whole = walk(seed * 7919, 420);
    for(const n of [420, 365, 310]){
      const B = cut(whole, n), asked = scan(B, config, [det]), stated = scan(B, config, [plain]);
      assert.deepEqual(asked, stated, `${det.family}, ${profile}, walk ${seed}, ${n} bars`);
      shown += asked.patterns.length; open += asked.patterns.filter(p => (p.stage === 'forming' || p.stage === 'awaiting')).length;
    }
  }
  assert.ok(shown > 20, `the walks show too few ${det.family} patterns to prove anything (${shown})`);
  assert.ok(open > 0, `no ${det.family} pattern is still open at the end of a walk`);
});
