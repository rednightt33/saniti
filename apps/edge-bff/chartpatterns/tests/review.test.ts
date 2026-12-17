/* EXEC-CHART-PATTERNS: the findings of the independent code review of 2026-12-17 (wf_b2103e3b-7d5), each on SYNTHETIC
   bars or on the profile alone: a profile's marks and bounds are validated, a length limit is the longest length, and
   the look-ahead definition compares the marks. */
import test from 'node:test'; import assert from 'node:assert/strict';
import { FLAG_V0, configProblems, scanPatterns } from '../src/index.ts';
import { knownBy } from '../src/causal.ts';

const bad = (o: object) => configProblems({ ...FLAG_V0, ...o } as typeof FLAG_V0).length > 0;
test('a profile: marks per type, the touch base, the naming tolerance and min against max are validated', () => {
  assert.deepEqual(configProblems(FLAG_V0), []);
  for(const m of [{ bulish_flag: 0.7 }, [0.7], { bullish_tight_flag: 0.7 }, { bullish_flag: NaN }]) assert.ok(bad({ volumeDriesUpMax: m }), JSON.stringify(m));
  assert.ok(!bad({ volumeDriesUpMax: { bearish_pennant: 0.5 } }) && !bad({ volumeDriesUpMax: {} }));
  assert.ok(bad({ base: { ...FLAG_V0.base, textbookMinBars: { rally_base_dropp: 21 } } }));
  for(const t of [{ ...FLAG_V0.base.touch, maxDepth: NaN }, { ...FLAG_V0.base.touch, maxBaseBars: -1 }, { ...FLAG_V0.base.touch, tolAtr: 'x' }, undefined]) assert.ok(bad({ base: { ...FLAG_V0.base, touch: t } }));
  for(const v of [NaN, -5]) assert.ok(bad({ consolidation: { ...FLAG_V0.consolidation, levelTol: v } }));
  assert.ok(bad({ sideways: { ...FLAG_V0.sideways, minBars: 70, maxBars: 60 } }) && bad({ wave: { minBars: 9, maxBars: 4 } }));
});

/* the wave fixture of wave.test.ts: a quiet start, a pole of 30 to 130, a correction of k bars down to 125, then up */
function fromPath(k: number) {
  const c: number[] = []; for(let i = 0; i < 30; i++) c.push(104 + (i % 4 < 2 ? 0.3 : -0.3));
  let p = 104; for(const [to, n] of [[106, 10], [104, 10], [100, 4], [130, 8], [125, k], [150, 12]]){ const st = (to - p) / n; for(let i = 1; i <= n; i++) c.push(p + st * i); p = to }
  return { T: c.map((_, i) => 'b' + String(i).padStart(4, '0')), O: c.map((x, i) => i ? c[i - 1] : x), H: c.map((x, i) => Math.max(x, i ? c[i - 1] : x) + 0.2), L: c.map((x, i) => Math.min(x, i ? c[i - 1] : x) - 0.2), C: c, V: c.map(() => 1000) };
}
test('the wave: a correction of exactly maxBars bars is a wave, a longer one is not', () => {
  const seen: number[] = [];
  for(let k = 3; k <= 16; k++) for(const p of scanPatterns(fromPath(k), { ...FLAG_V0, families: ['wave'], wave: { minBars: 4, maxBars: 10 } }).patterns)
    if(p.type === 'continuation_up' && p.times.confirmed !== null) seen.push(p.fingerprint.correction_bars as number);
  assert.equal(Math.max(...seen), 10, JSON.stringify(seen));
});

test('the look-ahead definition compares the marks of a confirmed pattern', () => {
  const r = scanPatterns(fromPath(6), FLAG_V0), t = Math.max(0, ...r.patterns.map(p => p.times.confirmed ?? 0)), k = knownBy(r, t);
  assert.ok(k.confirmed.length > 0 && k.confirmed.every(p => 'flags' in p && !('deadReason' in (p as any).flags)), JSON.stringify(k.confirmed.length));
});
