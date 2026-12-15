/* EXEC-CHART-PATTERNS: the pole as an event (poles.ts) on SYNTHETIC series. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLAG_V0, scanPatterns, scanPoles, type PatternConfig } from '../src/index.ts';

function fromCloses(closes: number[], wick = 0.2) {
  const B = { O: [] as number[], H: [] as number[], L: [] as number[], C: [] as number[], V: [] as number[], T: [] as string[] };
  closes.forEach((c, i) => { const o = i ? closes[i - 1] : c; B.O.push(o); B.C.push(c); B.H.push(Math.max(o, c) + wick); B.L.push(Math.min(o, c) - wick); B.V.push(1000); B.T.push('b' + String(i).padStart(4, '0')) });
  return B;
}
function path(from: number, legs: [number, number][]): number[] {
  const c: number[] = []; for(let i = 0; i < 30; i++) c.push(from + (i % 4 < 2 ? 0.3 : -0.3));
  let p = from; for(const [to, n] of legs){ const s = (to - p) / n; for(let i = 1; i <= n; i++) c.push(p + s * i); p = to }
  return c;
}
const head = (B: ReturnType<typeof fromCloses>, n: number) => ({ O: B.O.slice(0, n), H: B.H.slice(0, n), L: B.L.slice(0, n), C: B.C.slice(0, n), V: B.V.slice(0, n), T: B.T.slice(0, n) });
const ONLY: PatternConfig = { ...FLAG_V0, families: ['tight_flag'] };
const B = fromCloses(path(104, [[106, 10], [104, 10], [100, 4], [130, 8], [121, 5], [145, 8]]));

test('a pole is an event at the bar its end became a swing high; the tight flag that follows names the same pole', () => {
  const poles = scanPoles(B, ONLY), up = poles.filter(p => p.dir === 1 && p.end === 61);
  assert.equal(up.length, 1, JSON.stringify(poles));
  const p = up[0], flag = scanPatterns(B, ONLY).patterns.find(x => x.type === 'bullish_tight_flag' && x.times.confirmed !== null)!;
  assert.deepEqual([p.start, p.end], [flag.anchors[0].index, flag.anchors[1].index]);
  assert.ok(p.knownAt > p.end && p.knownAt <= flag.times.firstSeen && Math.abs(p.endPrice - 130.2) < 1e-9 && p.atr >= ONLY.minPoleAtr);
  assert.ok(Math.abs(p.height - (flag.fingerprint.pole_atr as number) * (p.height / p.atr)) < 1e-9);
});

test('causal: the poles of the bars so far are the poles the full scan knew by then', () => {
  const full = scanPoles(B, ONLY);
  assert.ok(full.length > 0);
  for(let t = 50; t < B.C.length; t++) assert.deepEqual(scanPoles(head(B, t + 1), ONLY), full.filter(p => p.knownAt <= t), `cut ${t}`);
});

test('a rebound after a larger fall is no pole event', () => {
  const R = fromCloses(path(140, [[141, 10], [140, 10], [100, 10], [116, 6], [112, 4], [125, 6]]));
  assert.equal(scanPoles(R, ONLY).filter(p => p.dir === 1 && p.endPrice > 115 && p.endPrice < 117).length, 0);
  assert.ok(scanPoles(R, { ...ONLY, maxPriorMove: 100 }).some(p => p.dir === 1 && p.endPrice > 115 && p.endPrice < 117));
});

test('the pole starts where the move began: a lower low within poleStartBack bars before its swing low', () => {
  /* up from 100, a pause too deep to be skipped (112 -> 104), then the last leg to 130: the pole starts at 100 */
  const S = fromCloses(path(104, [[106, 10], [104, 10], [100, 4], [112, 4], [104, 3], [130, 6], [124, 4], [145, 8]]));
  const at = (c: PatternConfig) => scanPoles(S, c).filter(p => p.dir === 1 && p.scale === 2 && Math.abs(p.endPrice - 130.2) < 1e-9);
  const now = at(ONLY), before = at({ ...ONLY, poleStartBack: 0 });
  assert.equal(now.length, 1, JSON.stringify(scanPoles(S, ONLY))); assert.equal(before.length, 1);
  assert.ok(Math.abs(S.L[before[0].start] - 103.8) < 1e-9, 'without the rule: the last swing low');
  assert.ok(Math.abs(S.L[now[0].start] - 99.8) < 1e-9 && now[0].start < before[0].start && now[0].height > before[0].height, 'with it: the low the move began at');
  assert.equal(at({ ...ONLY, poleStartBack: 3 })[0].start, before[0].start, 'the low lies further back than 3 bars');
  const full = scanPoles(S, ONLY);
  for(let t = 50; t < S.C.length; t++) assert.deepEqual(scanPoles(head(S, t + 1), ONLY), full.filter(p => p.knownAt <= t), `cut ${t}`);
});
