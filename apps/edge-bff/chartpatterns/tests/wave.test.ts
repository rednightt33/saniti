/* EXEC-CHART-PATTERNS: the continuation wave (a pole, a correction of any shape, a close beyond the pole's end) on
   SYNTHETIC series: the rules and the timing, not evidence of accuracy on market data. */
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
/* the old wave (a pole from the swings, a correction of any shape) is tested with type A off: it is kept as wave.box.on 0 */
const ONLY: PatternConfig = { ...FLAG_V0, families: ['wave'], wave: { ...FLAG_V0.wave, box: { ...FLAG_V0.wave.box, on: 0 } } };
const confirmed = (r: ScanResult) => r.patterns.filter(p => p.times.confirmed !== null && !p.duplicateOf);
const show = (r: ScanResult) => JSON.stringify(r.patterns.map(p => [p.id, p.stage, p.duplicateOf, p.flags, p.checks.filter(c => !c.pass).map(c => c.rule)]));
const BASE: [number, number][] = [[106, 10], [104, 10], [100, 4], [130, 8]];
/* a pole of 30, then a deep, uneven correction (down 22, up 9, down 6: no flag, no base), then through the pole's top */
const DEEP = path(104, [...BASE, [108, 7], [117, 4], [111, 5], [150, 12]]);

test('continuation: a pole, a correction of any shape that holds above the pole\'s start, a close above the pole\'s top', () => {
  const B = fromCloses(DEEP), r = scanPatterns(B, ONLY), f = confirmed(r);
  assert.deepEqual(f.map(p => p.type), ['continuation_up'], show(r));
  const p = f[0], a = Object.fromEntries(p.anchors.map(x => [x.role, x])), t = p.times.confirmed!;
  assert.ok(Math.abs(p.levels.breakout - 130.2) < 1e-9 && B.C[t] > 130.2 && B.C[t - 1] <= 130.2);
  const pole = 130.2 - a.pole_start.price;
  assert.ok(Math.abs(p.levels.target! - (130.2 + 0.8 * pole)) < 1e-9 && Math.abs(p.levels.invalidation - 107.8) < 1e-9, 'CP69 B: 0.8 x the pole');
  assert.ok((p.fingerprint.rollback as number) > 0.7 && (p.fingerprint.correction_bars as number) >= 16);
  assert.deepEqual(p.flags.inside, []); assert.equal(patternSignals(r).continuation_up[t], 1);
  /* the flag and the base on this pole have nothing to say about a correction this deep: the wave is its only signal */
  assert.equal(confirmed(scanPatterns(B, { ...FLAG_V0, families: ['flag', 'base'] })).filter(x => x.dir === 1 && x.anchors[1].index === a.pole_end.index).length, 0);
  const m = confirmed(scanPatterns(mirror(B, 260), ONLY));
  assert.deepEqual(m.map(x => [x.type, x.times.confirmed]), [['continuation_down', t]]);
});

test('no continuation: the correction undoes the pole, or the pole simply goes on; the named pattern inside is listed', () => {
  const undone = fromCloses(path(104, [...BASE, [98, 9], [150, 14]]));                      // below the pole's start, then up
  assert.equal(confirmed(scanPatterns(undone, ONLY)).filter(p => p.anchors[1].index === 61).length, 0, show(scanPatterns(undone, ONLY)));
  const on = fromCloses(path(104, [...BASE, [128, 2], [150, 8]]));                          // two bars, then on
  assert.equal(confirmed(scanPatterns(on, ONLY)).filter(p => p.anchors[1].index === 61).length, 0, show(scanPatterns(on, ONLY)));
  /* a pole, one pullback, the breakout: a tight flag first, then the wave when the pole's top goes, naming it */
  const B = fromCloses(path(104, [...BASE, [121, 5], [145, 8]])), r = scanPatterns(B, { ...ONLY, families: ['tight_flag', 'wave'] });
  const w = confirmed(r).find(p => p.type === 'continuation_up')!, tf = confirmed(r).find(p => p.type === 'bullish_tight_flag')!;
  assert.ok(w && tf && tf.times.confirmed! < w.times.confirmed!, show(r)); assert.deepEqual(w.flags.inside, ['bullish_tight_flag']);
  /* with type A on (the profiles) a five-bar pullback is no box of the main timeframe (X is too short): main's reading
     names it, marked potentially of a lower timeframe (CP129) */
  const rA = scanPatterns(B, { ...FLAG_V0, families: ['tight_flag', 'wave'] });
  assert.deepEqual(confirmed(rA).map(p => [p.type, p.flags.lowerTimeframe ?? false]), [['bullish_tight_flag', false], ['continuation_up', true]], show(rA));
});

test('causal: a scan of the bars so far gives what the full scan fixes by then, at every cut', () => {
  const ALL: PatternConfig = { ...FLAG_V0, families: ['tight_flag', 'wave'] };
  for(const closes of [DEEP, path(104, [...BASE, [121, 5], [145, 8]])]) for(const B of [fromCloses(closes), mirror(fromCloses(closes), 260)]){
    const full = scanPatterns(B, ALL), n = B.C.length;
    for(let t = 50; t < n; t++) assert.deepEqual(knownBy(scanPatterns(head(B, t + 1), ALL), t), knownBy(full, t), `cut ${t}`);
  }
});

/* ---- type A (CP112, CP113; the user's continuation with a sideways box; wave.box.on) ---- */
const BOXA = { on: 1, closeTop: 1, minTouchTop: 0, minTouchBottom: 0, minBoxShape: 0, minShapeHeightAtr: 0, lookback: 250, eqTol: 0.05, minPoleAtr: 4, maxPriorMove: 3, maxPoleBars: 250, minBoxBars: 20, minBoxPole: 0.3, maxBoxBars: 200, maxBoxDepth: 0.6, maxBoxSlope: 0.35 };
const A_ON: PatternConfig = { ...FLAG_V0, families: ['wave'], wave: { ...FLAG_V0.wave, box: BOXA } };
const zig = (lo: number, hi: number, legs: number, n: number): [number, number][] => Array.from({ length: legs }, (_, i) => [i % 2 ? hi : lo, n] as [number, number]);
test('type A: the pole from the start of the whole move, a sideways box, a close above its highest high', () => {
  /* a flat base at 100, a rise to 130 in 12 bars with a pause, a box between 122 and 129 for 32 bars, then up */
  const B = fromCloses(path(100, [[116, 6], [112, 2], [130, 4], ...zig(123, 129, 8, 4), [140, 6]])), f = confirmed(scanPatterns(B, A_ON)).filter(p => p.type === 'continuation_up');
  assert.equal(f.length, 1, show(scanPatterns(B, A_ON)));
  const start = f[0].anchors.find(a => a.role === 'pole_start')!, end = f[0].anchors.find(a => a.role === 'pole_end')!;
  assert.ok(start.index <= 31 && start.price < 101, `the pole starts where the rise starts, over its pause: ${start.index} ${start.price}`);
  assert.ok(Math.abs(end.price - 130.2) < 1e-6);
  assert.ok((f[0].fingerprint.box_bars as number) >= BOXA.minBoxBars && Math.abs(f[0].fingerprint.box_slope as number) <= BOXA.maxBoxSlope);
  /* the zigzag on both sides (CP120, CP122): the box's top is touched 5 times (the bar after the pole's top, which opens
     there, and the 4 peaks at 129 of the 8 legs between 123 and 129), its bottom 4; a limit above either refuses the box,
     limits at them keep it */
  const tb = f[0].fingerprint as Record<string, number>, need = (top: number, bottom: number) => confirmed(scanPatterns(B, { ...A_ON, wave: { ...A_ON.wave, box: { ...BOXA, minTouchTop: top, minTouchBottom: bottom } } })).filter(p => p.type === 'continuation_up').length;
  assert.deepEqual([tb.box_touches_top, tb.box_touches_bottom], [5, 4], JSON.stringify(tb));
  assert.equal(need(5, 4), 1); assert.equal(need(6, 0), 0); assert.equal(need(0, 5), 0);
  /* the same rise with a box of 12 bars is too short (X) and a box leaning down is type B: no continuation of the main
     timeframe; main's reading may name them, marked potentially of a lower timeframe (CP129) */
  const main = (p: { type: string; flags: { lowerTimeframe?: boolean } }) => p.type === 'continuation_up' && !p.flags.lowerTimeframe;
  const short = confirmed(scanPatterns(fromCloses(path(100, [[116, 6], [112, 2], [130, 4], ...zig(123, 129, 3, 4), [140, 6]])), A_ON));
  assert.equal(short.filter(main).length, 0); assert.ok(short.filter(p => p.type === 'continuation_up').every(p => p.flags.lowerTimeframe === true));
  assert.equal(confirmed(scanPatterns(fromCloses(path(100, [[116, 6], [112, 2], [130, 4], [125, 4], [127, 3], [121, 4], [123, 3], [117, 4], [119, 3], [114, 4], [116, 3], [140, 8]])), A_ON)).filter(main).length, 0);
  assert.ok(f.every(p => !p.flags.lowerTimeframe), 'the box of 32 bars is the main timeframe\'s');
});

test('type A with closeTop 1 (off in the profiles, CP118): the box at its closes; a breakout that falls back into the box: the box goes on from its start (CP117, Opsi A)', () => {
  /* the pole to 130.2 (its high), a box of closes between 123 and 129 for 32 bars, a poke to 133 that falls back to 124, the box again
     for 16 bars, then up to 140 */
  const legs: [number, number][] = [[116, 6], [112, 2], [130, 4], ...zig(123, 129, 8, 4), [133, 3], [124, 4], ...zig(129, 123, 4, 4), [140, 6]];
  const B = fromCloses(path(100, legs)), r = scanPatterns(B, A_ON), f = confirmed(r).filter(p => p.type === 'continuation_up');
  const first = f.find(p => p.anchors.every(a => a.role !== 'failed_breakout')), cont = f.find(p => p.anchors.some(a => a.role === 'failed_breakout'));
  assert.ok(first && cont, show(r));
  const at = (p: typeof first, role: string) => p!.anchors.find(a => a.role === role)!;
  /* the poke is a breakout as it happens (a close above the pole's top, 130.2); the signal stays */
  assert.ok(B.C[first!.times.confirmed!] > 130 && B.C[first!.times.confirmed!] < 133, show(r));
  /* the continued box: the same pole and the same start, its top the highest close of the whole box (the poke's 133), its
     low the lowest since the start; it breaks out on the climb to 140 */
  assert.equal(at(cont, 'pole_end').index, at(first, 'pole_end').index); assert.equal(at(cont, 'pole_start').index, at(first, 'pole_start').index);
  assert.ok(Math.abs(cont!.levels.breakout - 133) < 1e-9 && B.C[cont!.times.confirmed!] > 133 && B.C[cont!.times.confirmed! - 1] <= 133, show(r));
  assert.equal(cont!.fingerprint.box_continued, 1); assert.ok((cont!.fingerprint.box_bars as number) > (first!.fingerprint.box_bars as number));
  /* the breakout that held (the price stays above 130 after the poke): no continued box confirms */
  const held: [number, number][] = [[116, 6], [112, 2], [130, 4], ...zig(123, 129, 8, 4), [133, 3], [131, 4], ...zig(134, 131, 4, 4), [145, 6]];
  const rh = scanPatterns(fromCloses(path(100, held)), A_ON);
  assert.equal(confirmed(rh).filter(p => p.anchors.some(a => a.role === 'failed_breakout')).length, 0, show(rh));
  /* causal: a scan of the bars so far gives what the full scan fixes by then, at every cut */
  for(const closes of [path(100, legs), path(100, held)]) for(const X of [fromCloses(closes), mirror(fromCloses(closes), 260)]){
    const full = scanPatterns(X, A_ON);
    for(let t = 50; t < X.C.length; t++) assert.deepEqual(knownBy(scanPatterns(head(X, t + 1), A_ON), t), knownBy(full, t), `cut ${t}`);
  }
});

test('type A on: the reading of main is the short one (CP129): marked lower timeframe, ended where a box could begin', () => {
  /* DEEP: a pole of 30 and a correction of about 21 bars to its breakout: under a box minimum of 25 main's reading
     confirms it, marked; under a minimum of 12 that correction is long enough for a box and main's reading ends before
     its breakout */
  const at = (minBoxBars: number) => scanPatterns(fromCloses(DEEP), { ...A_ON, wave: { ...A_ON.wave, box: { ...BOXA, minBoxBars } } }).patterns.filter(p => p.id.includes(':ltf'));
  const c25 = at(25).filter(p => p.times.confirmed !== null);
  assert.ok(c25.length >= 1 && c25.every(p => p.flags.lowerTimeframe === true && (p.fingerprint.correction_bars as number) < 25), JSON.stringify(c25.map(p => [p.id, p.flags, p.fingerprint.correction_bars])));
  assert.equal(at(12).filter(p => p.times.confirmed !== null).length, 0);
  assert.ok(at(12).some(p => p.stage === 'expired'), 'it ends: the correction grew long enough for a box');
});

test('type A: on in both profiles (the user 2026-12-20, CP115); the profiles take its limits from the derived file (CP113)', async () => {
  const { WAVE_BOX_LIMITS } = await import('../src/calibration.ts');
  const { FLAG_V0_LOOSE } = await import('../src/index.ts');
  assert.equal(FLAG_V0.wave.box.on, 1); assert.equal(FLAG_V0_LOOSE.wave.box.on, 1);
  for(const [cfg, d] of [[FLAG_V0, WAVE_BOX_LIMITS.strict], [FLAG_V0_LOOSE, WAVE_BOX_LIMITS.loose]] as const)
    for(const [k, v] of Object.entries(d)) assert.equal((cfg.wave.box as unknown as Record<string, number>)[k], v, k);
});
