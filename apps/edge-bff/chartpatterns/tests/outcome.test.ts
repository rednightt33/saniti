/* EXEC-CHART-PATTERNS CP83 and ERRORS M947: how a pattern ended (src/outcome.ts) and the bar that ends a pattern before
   its breakout, on SYNTHETIC series. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DEAD_ONLY, END_KINDS, endKind, endReason, FLAG_V0, REASONS_WITH_WORDS, scanPatterns, type PatternConfig, type ScanResult } from '../src/index.ts';

interface Raw { O: number[]; H: number[]; L: number[]; C: number[]; V: number[]; T: string[] }
function fromCloses(closes: number[], wick = 0.2): Raw {
  const B: Raw = { O: [], H: [], L: [], C: [], V: [], T: [] };
  closes.forEach((c, i) => { const o = i ? closes[i - 1] : c; B.O.push(o); B.C.push(c); B.H.push(Math.max(o, c) + wick); B.L.push(Math.min(o, c) - wick); B.V.push(1000); B.T.push('b' + String(i).padStart(4, '0')) });
  return B;
}
const mirror = (B: Raw, K: number): Raw => ({ O: B.O.map(v => K - v), C: B.C.map(v => K - v), H: B.L.map(v => K - v), L: B.H.map(v => K - v), V: B.V.slice(), T: B.T.slice() });
function path(from: number, legs: [number, number][]): number[] {
  const c: number[] = []; for(let i = 0; i < 30; i++) c.push(from + (i % 4 < 2 ? 0.3 : -0.3));
  let p = from; for(const [to, n] of legs){ const s = (to - p) / n; for(let i = 1; i <= n; i++) c.push(p + s * i); p = to }
  return c;
}
const show = (r: ScanResult) => JSON.stringify(r.patterns.map(p => [p.id, p.stage, p.times, p.flags.deadReason, p.anchors.map(a => [a.role, a.index, a.price])]));

/* every reason the engine's files can end a pattern with, read from the files themselves: a reason added to a detector
   or to the life cycle without words here fails, and words for a reason the engine no longer gives fail too */
function engineReasons(): string[] {
  const dir = new URL('../src/', import.meta.url), out = new Set<string>();
  const lit = /'((?:[^'\\]|\\.)*)'/.source;
  for(const f of readdirSync(dir).filter(f => f.endsWith('.ts') && f !== 'outcome.ts')){
    const s = readFileSync(new URL(f, dir), 'utf8');
    for(const m of s.matchAll(new RegExp(`how: '(?:expired|failed)', reason: ${lit}`, 'g'))) out.add(m[1].replace(/\\'/g, '\''));
    for(const m of s.matchAll(new RegExp(`end\\(c, u, [^,]+, ${lit}`, 'g'))) out.add(m[1].replace(/\\'/g, '\''));
  }
  return [...out].sort();
}

test('every reason the engine gives has its words, and every word is a reason the engine gives', () => {
  const reasons = engineReasons();
  assert.ok(reasons.length >= 20, `the reader found the engine's reasons: ${reasons.length}`);
  const missing = reasons.filter(r => !REASONS_WITH_WORDS.includes(r) && !DEAD_ONLY.some(d => r.startsWith(d)));
  assert.deepEqual(missing, [], 'reasons without words in src/outcome.ts');
  const stale = REASONS_WITH_WORDS.filter(w => !reasons.includes(w));
  assert.deepEqual(stale, [], 'words for a reason the engine no longer gives');
  for(const r of REASONS_WITH_WORDS) for(const d of [1, -1] as const)
    assert.ok(endReason('failed', false, r, d) !== null || endReason('failed', true, r, d) !== null || endReason('reached', true, r, d) !== null, r);
});

test('the kind: reached, failed or expired after the breakout; not broken out before it, whatever the stage', () => {
  assert.equal(endKind('forming', false), null); assert.equal(endKind('awaiting', false), null); assert.equal(endKind('confirmed', true), null);
  assert.equal(endKind('reached', true), 'reached');
  assert.equal(endKind('failed', true), 'failed'); assert.equal(endKind('ambiguous', true), 'failed');
  assert.equal(endKind('expired', true), 'expired');
  assert.equal(endKind('failed', false), 'no_breakout'); assert.equal(endKind('expired', false), 'no_breakout');
  assert.deepEqual([...END_KINDS], ['reached', 'failed', 'expired', 'no_breakout']);
});

test('the words read the direction: a bearish pattern\'s lower line in the flipped view is the chart\'s upper one', () => {
  assert.equal(endReason('failed', false, 'close below the lower line', 1), 'broke the other way: closed below the lower line');
  assert.equal(endReason('failed', false, 'close below the lower line', -1), 'broke the other way: closed above the upper line');
  assert.equal(endReason('expired', false, 'formation too long', 1), 'ran out of time: the pattern took too long to break out');
  assert.equal(endReason('failed', true, 'invalidation', -1), 'rose above its invalidation after the breakout');
  assert.equal(endReason('expired', true, 'no outcome in time', 1), 'reached neither its target nor its invalidation in time after the breakout');
  assert.equal(endReason('confirmed', true, null, 1), null);
});

/* a falling wedge whose price closes far below its lower line before any breakout (SSIA daily's case, ERRORS M947) */
const ONLY: PatternConfig = { ...FLAG_V0, families: ['consolidation'] };
const BROKEN_WEDGE = path(130, [[100, 10], [112, 5], [94, 7], [102, 4], [91, 5], [92, 2], [60, 1], [60, 10]]);

test('M947: the bar that ends a pattern before its breakout is not its last low; the levels are the structure\'s own', () => {
  for(const [B, type, d] of [[fromCloses(BROKEN_WEDGE), 'falling_wedge', 1], [mirror(fromCloses(BROKEN_WEDGE), 260), 'rising_wedge', -1]] as const){
    const r = scanPatterns(B, ONLY), p = r.patterns.find(x => x.type === type && !x.duplicateOf);
    assert.ok(p, show(r));
    assert.equal(p.stage, 'failed'); assert.equal(p.times.confirmed, null); assert.equal(p.flags.deadReason, 'close below the lower line');
    assert.equal(endKind(p.stage, false), 'no_breakout');
    assert.equal(endReason(p.stage, false, p.flags.deadReason, p.dir), d === 1 ? 'broke the other way: closed below the lower line' : 'broke the other way: closed above the upper line');
    const out = p.times.outcome!, last = p.anchors[p.anchors.length - 1], crash = d === 1 ? B.L[out] : B.H[out];
    assert.ok(last.index < out, `the last low is a bar of the structure, not the bar that broke it: ${show(r)}`);
    assert.notEqual(last.price, crash);
    assert.ok(d * (p.levels.invalidation - crash) > 10, `the invalidation is the structure's, not the crash's: ${p.levels.invalidation} against ${crash}`);
    assert.ok(p.times.structureComplete !== null && p.times.structureComplete < out);
  }
});

test('M947, the same mechanism on the other families: every pattern that failed before its breakout keeps its last low before the bar that ended it', () => {
  /* the families' own fixtures through one rule: a flag that gives back its pole, a wave that undoes it, a double bottom
     whose last bottom falls too far: each ends on a bar, and none takes that bar as its last low */
  const cases: [string, number[]][] = [
    ['flag', path(100, [[130, 8], [124, 6], [128, 4], [122, 4], [104, 3]])],
    ['wave', path(100, [[130, 8], [118, 8], [99, 3]])],
    ['reversal', path(130, [[100, 10], [115, 8], [100.5, 8], [108, 3], [80, 2]])],
  ];
  let seen = 0;
  for(const [fam, closes] of cases) for(const B of [fromCloses(closes), mirror(fromCloses(closes), 300)]){
    const r = scanPatterns(B, { ...FLAG_V0, families: [fam] as any });
    for(const p of r.patterns.filter(x => x.stage === 'failed' && x.times.confirmed === null)){
      seen++;
      const last = p.anchors[p.anchors.length - 1];
      assert.ok(last.index < p.times.outcome!, `${fam} ${p.type}: ${show(r)}`);
    }
  }
  assert.ok(seen > 0, 'the fixtures give at least one pattern that failed before its breakout');
});
