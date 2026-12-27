/* EXEC-CHART-PATTERNS: the continuation wave (a pole, a correction of any shape, a close beyond the pole's end) on
   SYNTHETIC series: the rules and the timing, not evidence of accuracy on market data. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLAG_V0, FLAG_V0_LOOSE, knownBy, patternSignals, scanPatterns, type PatternConfig, type ScanResult } from '../src/index.ts';
import { poleCuts } from '../src/wave.ts';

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
  /* the flag on this pole has nothing to say about a correction this deep: the wave is its only signal */
  assert.equal(confirmed(scanPatterns(B, { ...FLAG_V0, families: ['flag'] })).filter(x => x.dir === 1 && x.anchors[1].index === a.pole_end.index).length, 0);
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
const BOXA = { on: 1, closeTop: 1, touchZone: 0.15, touchGap: 2, minTouchTop: 0, minTouchBottom: 0, minBoxShape: 0, minShapeHeightAtr: 0, lookback: 250, eqTol: 0.05, minPoleAtr: 4, maxPriorMove: 3, maxPoleBars: 250, minBoxBars: 20, minBoxPole: 0.3, maxBoxBars: 200, maxBoxDepth: 0.6, maxBoxSlope: 0.35, cut: 0, cutShare: 0.2, cutBars: 8, cutSize: 0.25, cutMinAtr: 4 };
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
  const tb = f[0].fingerprint as Record<string, number>, need = (top: number, bottom: number) => confirmed(scanPatterns(B, { ...A_ON, wave: { ...A_ON.wave, box: { ...BOXA, minTouchTop: top, minTouchBottom: bottom } } })).filter(p => p.type === 'continuation_up');
  const isBox = (p: { id: string }) => !p.id.includes(':ltf'), bars = (p: { fingerprint: Record<string, number | null> }) => p.fingerprint.correction_bars as number;
  assert.deepEqual([tb.box_touches_top, tb.box_touches_bottom], [5, 4], JSON.stringify(tb));
  assert.equal(need(5, 4).filter(isBox).length, 1); assert.equal(need(6, 0).filter(isBox).length, 0); assert.equal(need(0, 5).filter(isBox).length, 0);
  /* a correction the box reading refuses is still a continuation (CP175, ERRORS M1320): main's reading shows it past the
     box's minimum and names its breakout, one pattern, without the mark of a lower timeframe (it is not a short one) */
  for(const r of [need(6, 0), need(0, 5)]){ assert.equal(r.length, 1, JSON.stringify(r.map(p => p.id))); assert.ok(r[0].id.includes(':ltf') && !r[0].flags.lowerTimeframe && bars(r[0]) >= BOXA.minBoxBars) }
  assert.equal(need(5, 4).length, 1, 'the box the box reading takes is one pattern: main\'s reading does not name it too');
  /* the same rise with a box of 12 bars is too short (X): no continuation of the main timeframe; main's reading names
     it, marked potentially of a lower timeframe (CP129) */
  const main = (p: { type: string; flags: { lowerTimeframe?: boolean } }) => p.type === 'continuation_up' && !p.flags.lowerTimeframe;
  const short = confirmed(scanPatterns(fromCloses(path(100, [[116, 6], [112, 2], [130, 4], ...zig(123, 129, 3, 4), [140, 6]])), A_ON));
  assert.equal(short.filter(main).length, 0); assert.ok(short.filter(p => p.type === 'continuation_up').every(p => p.flags.lowerTimeframe === true));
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

/* a pole of 30 from a flat base, then a correction leaning against it for 28 bars (down 16 of the 30, in steps): no box
   (box_sideways), the user's slanting form (2026-12-24: "Ada 2 kepala cangkul dan ada yang straight out horizontal") */
const LEAN = path(100, [[116, 6], [112, 2], [130, 4], [125, 4], [127, 3], [121, 4], [123, 3], [117, 4], [119, 3], [114, 4], [116, 3], [140, 8]]);
/** the continuations shown inside a correction (forming or awaiting, not a duplicate) on the pole's top `top`, at the cut t */
const shownAt = (B: Raw, t: number, top: number, type = 'continuation_up') => scanPatterns(head(B, t + 1), A_ON).patterns
  .filter(p => p.type === type && !p.duplicateOf && (p.stage === 'forming' || p.stage === 'awaiting') && p.anchors.some(a => a.role === 'pole_end' && a.index === top));

test('type A on: one of the two readings shows a correction that lives, whatever its shape (CP175, ERRORS M1320)', () => {
  /* the leaning correction: the box reading refuses it, main's reading shows it at every bar from the box's minimum to
     the breakout (before CP175 it ended at that minimum and nothing was shown) and names the breakout, unmarked */
  const B = fromCloses(LEAN), r = scanPatterns(B, A_ON), f = confirmed(r).filter(p => p.type === 'continuation_up');
  assert.equal(f.length, 1, show(r));
  const top = f[0].anchors.find(a => a.role === 'pole_end')!.index, out = f[0].times.confirmed!;
  assert.ok(f[0].id.includes(':ltf') && !f[0].flags.lowerTimeframe && (f[0].fingerprint.correction_bars as number) >= BOXA.minBoxBars, show(r));
  assert.ok(out - top - 1 >= BOXA.minBoxBars + 5, 'the correction runs well past the box\'s minimum');
  /* exactly one at every bar: main's reading, or the box reading at a bar its rules pass (the lean is read up to the
     correction's low, so a box may pass for a while); never none, never both */
  const readers = new Set<boolean>();
  for(let t = top + 1 + BOXA.minBoxBars; t < out; t++){ const a = shownAt(B, t, top); assert.equal(a.length, 1, `bar ${t}: ${JSON.stringify(a.map(p => [p.id, p.stage]))}`); readers.add(a[0].id.includes(':ltf')) }
  assert.ok(readers.has(true), 'main\'s reading shows the leaning correction past the box\'s minimum');
  assert.ok(r.patterns.every(p => p.flags.deadReason !== 'correction long enough for a box'));
  /* its mirror, a pole down and a correction leaning up */
  const m = confirmed(scanPatterns(mirror(B, 260), A_ON)).filter(p => p.type === 'continuation_down');
  assert.deepEqual(m.map(p => [p.times.confirmed, p.flags.lowerTimeframe ?? false]), [[out, false]]);
  /* the sideways box the box reading takes: from its minimum to its breakout the box reading alone shows it */
  const S = fromCloses(path(100, [[116, 6], [112, 2], [130, 4], ...zig(123, 129, 8, 4), [140, 6]])), fs = confirmed(scanPatterns(S, A_ON)).filter(p => p.type === 'continuation_up');
  assert.equal(fs.length, 1); assert.ok(!fs[0].id.includes(':ltf'));
  const st = fs[0].anchors.find(a => a.role === 'pole_end')!.index;
  for(let t = st + 1 + BOXA.minBoxBars; t < fs[0].times.confirmed!; t++){ const a = shownAt(S, t, st); assert.equal(a.length, 1, `bar ${t}: ${JSON.stringify(a.map(p => [p.id, p.stage]))}`) }
  assert.deepEqual(shownAt(S, fs[0].times.confirmed! - 1, st).map(p => p.id.includes(':ltf')), [false], 'the bar before the breakout: the box reading');
  /* causal: a scan of the bars so far gives what the full scan fixes by then, at every cut */
  for(const X of [B, mirror(B, 260)]){
    const full = scanPatterns(X, A_ON);
    for(let t = 50; t < X.C.length; t++) assert.deepEqual(knownBy(scanPatterns(head(X, t + 1), A_ON), t), knownBy(full, t), `cut ${t}`);
  }
});

test('type A on: the reading of main beside the box (CP129, CP175): marked lower timeframe while its correction is shorter than a box', () => {
  /* DEEP: a pole of 30 and a correction of about 21 bars to its breakout, too deep for a box: under a box minimum of 25
     main's reading confirms it, marked; under a minimum of 12 the correction is as long as a box, the box reading
     refuses it, and main's reading names its breakout without the mark */
  const at = (minBoxBars: number) => scanPatterns(fromCloses(DEEP), { ...A_ON, wave: { ...A_ON.wave, box: { ...BOXA, minBoxBars } } }).patterns.filter(p => p.id.includes(':ltf'));
  const c25 = at(25).filter(p => p.times.confirmed !== null);
  assert.ok(c25.length >= 1 && c25.every(p => p.flags.lowerTimeframe === true && (p.fingerprint.correction_bars as number) < 25), JSON.stringify(c25.map(p => [p.id, p.flags, p.fingerprint.correction_bars])));
  const c12 = at(12).filter(p => p.times.confirmed !== null);
  assert.ok(c12.length >= 1 && c12.every(p => !p.flags.lowerTimeframe && (p.fingerprint.correction_bars as number) >= 12), JSON.stringify(at(12).map(p => [p.id, p.stage, p.flags, p.fingerprint.correction_bars])));
});

test('type A: on in both profiles (the user 2026-12-20, CP115); the profiles take its limits from the derived file (CP113)', async () => {
  const { WAVE_BOX_LIMITS } = await import('../src/calibration.ts');
  const { FLAG_V0_LOOSE } = await import('../src/index.ts');
  assert.equal(FLAG_V0.wave.box.on, 1); assert.equal(FLAG_V0_LOOSE.wave.box.on, 1);
  for(const [cfg, d] of [[FLAG_V0, WAVE_BOX_LIMITS.strict], [FLAG_V0_LOOSE, WAVE_BOX_LIMITS.loose]] as const)
    for(const [k, v] of Object.entries(d)) assert.equal((cfg.wave.box as unknown as Record<string, number>)[k], v, k);
});

/* a pole of 30 bars, a dip, a climb back to the pole's end, a second dip, the breakout */
const BLADE = path(104, [[106, 10], [104, 10], [100, 4], [130, 30], [118, 5], [128.5, 5], [119, 6], [145, 10]]);

test('the blade from the pole\'s end to the price now (wave.minReach, CP177, CP179, CP182): shown while it is long enough, hidden when the price is back at the pole\'s end, the breakout judged by what it reached before', () => {
  const B = fromCloses(BLADE), cfg = (minReach: number): PatternConfig => ({ ...ONLY, wave: { ...ONLY.wave, minReach } });
  const free = scanPatterns(B, cfg(0)), p0 = confirmed(free).find(p => p.type === 'continuation_up')!, a = Object.fromEntries(p0.anchors.map(x => [x.role, x])), l0 = a.pole_start.index, h1 = a.pole_end.index, t = p0.times.confirmed!;
  assert.ok(h1 - l0 >= 25, show(free));
  /* the figure at bar u, from the bars up to u alone */
  const P = a.pole_end.price - a.pole_start.price, reach = (u: number) => Math.hypot((u - 1 - h1) / (h1 - l0), Math.max(0, (a.pole_end.price - B.C[u]) / P));
  const bars = Array.from({ length: t - h1 - 1 - FLAG_V0.wave.minBars }, (_, k) => h1 + FLAG_V0.wave.minBars + 1 + k), limit = 0.3;
  const want = bars.map(u => reach(u) >= limit), flips = want.filter((w, k) => k > 0 && w !== want[k - 1]).length;
  assert.ok(want[0] && flips >= 2, `the fixture is shown, hidden and shown again: ${want.map(Number).join('')}`);
  const listed = (r: ScanResult) => r.patterns.some(p => p.id === p0.id && (p.stage === 'forming' || p.stage === 'awaiting'));
  bars.forEach((u, k) => {
    const r = scanPatterns(head(B, u + 1), cfg(limit));
    assert.equal(listed(r), want[k], `cut ${u}`);
    const c = r.patterns.find(p => p.id === p0.id)?.checks.find(x => x.rule === 'correction_reach');
    if(c) assert.ok(Math.abs(c.value - reach(u)) < 1e-12 && c.pass === want[k], `the figure at ${u}`);
  });
  /* the breakout bar has no pullback left: it is judged by the furthest the blade reached before it */
  const r = scanPatterns(B, cfg(limit)), best = Math.max(...bars.map(reach));   // the bars at which the correction could be shown (wave.minBars on)
  assert.deepEqual(confirmed(r).filter(p => p.id === p0.id).map(p => p.times.confirmed), [t], show(r));
  assert.ok(Math.abs(confirmed(r).find(p => p.id === p0.id)!.checks.find(x => x.rule === 'correction_reach')!.value - best) < 1e-12);
  /* a blade that never reaches the limit: the breakout comes while the rule fails, and this reading names no continuation */
  const never = scanPatterns(B, cfg(best + 0.01));
  assert.equal(never.patterns.filter(p => p.id === p0.id).length, 0, show(never)); assert.equal(never.events.some(e => e.id === p0.id), false);
  /* the mirror, and the profiles: both carry the limit derived from the user's answers */
  const m = scanPatterns(mirror(B, 260), cfg(limit)), md = confirmed(m).find(p => p.type === 'continuation_down' && p.times.confirmed === t)!;
  assert.deepEqual(m.events.filter(e => e.id === md.id).map(e => [e.t, e.type]), r.events.filter(e => e.id === p0.id).map(e => [e.t, e.type]));
  assert.ok(FLAG_V0.wave.minReach > 0 && FLAG_V0_LOOSE.wave.minReach > 0 && FLAG_V0_LOOSE.wave.minReach <= FLAG_V0.wave.minReach);
});

test('inside the pause the fingerprint states how far the close is below the pole\'s end and how often such a correction went on (wave.chance, CP183): internal, from the derived table', () => {
  const B = fromCloses(BLADE), cfg: PatternConfig = { ...ONLY, wave: { ...ONLY.wave, minReach: 0.3 } };
  const full = scanPatterns(B, cfg), p0 = confirmed(full).find(p => p.type === 'continuation_up' && p.anchors[1].index - p.anchors[0].index >= 25)!;
  const a = Object.fromEntries(p0.anchors.map(x => [x.role, x])), h1 = a.pole_end.index, P = a.pole_end.price - a.pole_start.price, k = FLAG_V0.wave.chance;
  /* the table: the stocks' shares of calibration.ts, one per band, falling as the price is further below the pole's end */
  assert.ok(k.step > 0 && k.share.length >= 5 && k.share.every((x, i) => x > 0 && x < 1 && (i === 0 || x <= k.share[i - 1])), JSON.stringify(k));
  let seen = 0;
  for(let u = h1 + FLAG_V0.wave.minBars + 1; u < p0.times.confirmed!; u++){
    const p = scanPatterns(head(B, u + 1), cfg).patterns.find(x => x.id === p0.id && (x.stage === 'forming' || x.stage === 'awaiting'));
    if(!p) continue;
    const now = Math.max(0, (a.pole_end.price - B.C[u]) / P);
    assert.ok(Math.abs((p.fingerprint.price_below_pole_end as number) - now) < 1e-12, `cut ${u}`);
    assert.equal(p.fingerprint.chance_goes_on, k.share[Math.min(k.share.length - 1, Math.floor(now / k.step))], `cut ${u}`);
    seen++;
  }
  assert.ok(seen >= 5);
  /* once it has broken out there is no chance left to state */
  assert.equal(p0.fingerprint.chance_goes_on, null); assert.equal(p0.fingerprint.price_below_pole_end, null);
});

test('type A: the pole starts after the last long move against it inside the whole move, down to a pole of cutMinAtr; the whole move stays in the fingerprint (wave.box.cut, CP188)', () => {
  /* a rise from 100 to 120, a fall of 10 bars back to 108, then a rise of 12 bars to 140: the whole move is 100 to 140
     with a long move against it inside; then a box between 133 and 139 for 32 bars and a close above it */
  const closes = path(100, [[120, 10], [108, 10], [140, 12], ...zig(133, 139, 8, 4), [150, 6]]), B = fromCloses(closes);
  const poleOf = (cfg: PatternConfig, bars = B) => { const r = scanPatterns(bars, cfg), f = confirmed(r).filter(p => p.type === (bars === B ? 'continuation_up' : 'continuation_down') && !p.id.includes(':ltf'));
    assert.equal(f.length, 1, show(r)); return { start: f[0].anchors.find(a => a.role === 'pole_start')!.index, end: f[0].anchors.find(a => a.role === 'pole_end')!.index, fp: f[0].fingerprint as Record<string, number> } };
  const cut = (k: Partial<typeof BOXA>): PatternConfig => ({ ...A_ON, wave: { ...A_ON.wave, box: { ...BOXA, cut: 1, ...k } } });
  const whole = poleOf(A_ON), short = poleOf(cut({}));
  assert.ok(whole.start <= 30, `off, the pole is the whole move: it starts at ${whole.start}`);
  assert.equal(short.end, whole.end);
  assert.equal(short.start, 49, 'on, the pole starts at the low the fall ends at (bars 0 to 29 flat, 10 up, 10 down)');
  assert.equal(short.fp.pole_bars, 12);
  /* the whole move is kept (CP188, "simpan abu-abu"): its bars to the pole's end, the price it starts at, its height; on a pole not cut they are the pole's own */
  assert.equal(short.fp.pole_whole_bars, whole.fp.pole_bars); assert.equal(whole.fp.pole_whole_bars, whole.fp.pole_bars);
  assert.equal(short.fp.pole_whole_price, B.L[whole.start]); assert.ok(Math.abs(short.fp.pole_whole_height - (B.H[whole.end] - B.L[whole.start])) < 1e-9);
  assert.ok(Math.abs(whole.fp.pole_whole_height / whole.fp.pole_atr - short.fp.pole_whole_height / whole.fp.pole_atr) < 1e-9);
  /* every rule of the box is measured on the cut pole: the same box is deeper and longer against it */
  assert.ok(short.fp.box_depth > whole.fp.box_depth && short.fp.box_to_pole > whole.fp.box_to_pole, `${short.fp.box_depth} ${whole.fp.box_depth}`);
  /* a move against too short (15 bars from the close at 120 to the close back above it, against cutBars 16), or too small (12 of a pole of 40 against cutSize 0.5), is no cut */
  assert.equal(poleOf(cut({ cutBars: 16 })).start, whole.start);
  assert.equal(poleOf(cut({ cutSize: 0.5 })).start, whole.start);
  /* a cut is taken only down to a pole of cutMinAtr average ranges: with the floor just above the cut pole's size it stays whole, at its size it is cut */
  const left = short.fp.pole_atr;
  assert.equal(poleOf(cut({ cutMinAtr: left + 0.01 })).start, whole.start, 'a cut pole under box.cutMinAtr stays whole');
  assert.equal(poleOf(cut({ cutMinAtr: left })).start, 49);
  /* on in both profiles (CP188, the user 2026-12-24: "saya pilih A + simpan abu-abu"), with the form and the floor the answers give */
  for(const P of [FLAG_V0, FLAG_V0_LOOSE]){ assert.equal(P.wave.box.cut, 1); assert.ok(P.wave.box.cutShare > 0 && P.wave.box.cutBars >= 1 && P.wave.box.cutSize > 0 && P.wave.box.cutMinAtr > 0) }
  /* the same on a fall (the mirror) and at every cut of the bars (only bars up to the pole's top are read) */
  const down = poleOf(cut({}), mirror(B, 300));
  assert.equal(down.start, 49); assert.equal(down.fp.pole_whole_price, 300 - B.L[whole.start]); assert.equal(down.fp.pole_whole_bars, whole.fp.pole_bars);
  const full = scanPatterns(B, cut({}));
  for(let t = 60; t < B.C.length; t += 3) assert.deepEqual(knownBy(scanPatterns(head(B, t + 1), cut({})), t), knownBy(full, t), `cut ${t}`);
});

test('a reading that ended never hides a living reading of the same top (core rank; ERRORS M1301, M1325; the user 2026-12-25: "keluarga pola juga")', () => {
  /* a flat base, a rise with a pause, a top at 132, then a fall almost to the base: the reading from the nearer start
     (the base's last low, 100.1) is undone at 99.8, the one from the farther start (99.5) is not */
  const B = fromCloses(path(100, [[114, 7], [109, 4], [132, 9], [100.0, 12], [104, 5], [101, 4], [105, 5]]));
  const at = (t: number) => scanPatterns(head(B, t + 1), { ...FLAG_V0, families: ['wave'] }).patterns.filter(p => p.type === 'continuation_up' && p.anchors.some(a => a.role === 'pole_end' && a.index === 49));
  const before = at(60), after = at(70);
  /* while both live, the one from the farther start is shown, as at a breakout (CP204 (5), the user 2026-12-25: A) */
  assert.deepEqual(before.map(p => p.stage).sort(), ['forming', 'forming'], show(scanPatterns(head(B, 61), { ...FLAG_V0, families: ['wave'] })));
  assert.deepEqual(before.filter(p => !p.duplicateOf).map(p => p.id.endsWith(':near')), [false]);
  /* once the nearer one is undone, the living one is the pattern shown and the ended one names it */
  const near = after.find(p => p.id.endsWith(':near'))!, far = after.find(p => p.id.endsWith(':ltf'))!;
  assert.equal(near.stage, 'failed'); assert.equal(far.stage, 'awaiting');
  assert.equal(far.duplicateOf, null, 'the living reading is shown');
  assert.equal(near.duplicateOf, far.id, 'the ended reading is its duplicate');
  /* the same on the mirror (a pole down) */
  const M = mirror(B, 300), m = scanPatterns(head(M, 71), { ...FLAG_V0, families: ['wave'] }).patterns.filter(p => p.type === 'continuation_down' && p.anchors.some(a => a.role === 'pole_end' && a.index === 49));
  assert.deepEqual(m.filter(p => !p.duplicateOf).map(p => p.stage), ['awaiting']);
});

test('with the box reading on, the short reading shows a leaning pause for as long as a box may run, not only wave.maxBars (CP173, ERRORS M1326)', () => {
  /* the pole of BASE (100 to 130 in 8 bars), then a pause that leans down for 100 bars to 112: no level box (its slope
     is 0.6 of the pole, the box allows under 0.4), the pole never undone */
  const B = fromCloses(path(104, [...BASE, [112, 100]])), top = 30 + 10 + 10 + 4 + 8 - 1;
  const shown = (cfg: PatternConfig, t: number) => scanPatterns(head(B, t + 1), cfg).patterns.filter(p => p.type === 'continuation_up' && !p.duplicateOf && (p.stage === 'forming' || p.stage === 'awaiting'));
  const ON: PatternConfig = { ...FLAG_V0, families: ['wave'] };
  assert.ok(FLAG_V0.wave.box.on === 1 && FLAG_V0.wave.box.maxBoxBars > FLAG_V0.wave.maxBars);
  for(const pause of [30, FLAG_V0.wave.maxBars + 5, FLAG_V0.wave.maxBars + 30]) assert.equal(shown(ON, top + pause).length, 1, `shown at a pause of ${pause} bars: ${show(scanPatterns(head(B, top + pause + 1), ON))}`);
  /* with the box reading off (the old wave) the pause still ends at wave.maxBars */
  assert.equal(shown(ONLY, top + 30).length, 1);
  assert.equal(shown(ONLY, top + FLAG_V0.wave.maxBars + 5).length, 0);
});

test('a dip on the first bars after the pole, which no bar could show, names no continuation at its breakout (re-check rc1 B1-4, ERRORS M1327)', () => {
  /* the pole of BASE (100 to 130), three bars down to 110, back to just under the top on the fourth and fifth, then through it:
     the correction is listable from its fifth bar (wave.minBars 4), where the price is back at the pole's end. Its reach there is 0.5 (4 bars over a pole of 8), on the dip 0.71: the
     limit 0.6 stands between them */
  const B = fromCloses(path(104, [...BASE, [110, 3], [129.5, 1], [129.8, 1], [150, 6]])), top = 30 + 10 + 10 + 4 + 8 - 1;
  const cfg = (minReach: number): PatternConfig => ({ ...ONLY, wave: { ...ONLY.wave, minReach } });
  const free = confirmed(scanPatterns(B, cfg(0))).filter(p => p.type === 'continuation_up' && p.anchors[1].index === top);
  assert.equal(free.length, 1, show(scanPatterns(B, cfg(0))));
  const t = free[0].times.confirmed!, r = scanPatterns(B, cfg(0.6));
  assert.ok(t - 1 - top >= FLAG_V0.wave.minBars + 1, 'the breakout comes after a bar that could list the correction');
  /* with the rule on: never listed before the breakout, so not named at it */
  for(let u = top + 1; u < t; u++) assert.equal(scanPatterns(head(B, u + 1), cfg(0.6)).patterns.some(p => p.id === free[0].id && (p.stage === 'forming' || p.stage === 'awaiting')), false, `cut ${u}`);
  assert.equal(confirmed(r).some(p => p.id === free[0].id), false, show(r));
  assert.equal(r.events.some(e => e.id === free[0].id), false);
});

test('type A: before the breakout the line drawn is the level a close must pass, the box\'s top, not the pole\'s end (re-check rc1 B4-1, ERRORS M1328)', () => {
  /* BOXA's pole to 130, then a box whose highs go above the pole's end without a close that breaks out */
  const closes = path(104, [...BASE]), top = closes.length - 1;
  for(let i = 0; i < 40; i++) closes.push(i % 6 < 3 ? 127 : 125);
  const B = fromCloses(closes); B.H[top + 12] = 133;                      // a wick above the pole's end inside the box
  const cfg: PatternConfig = { ...FLAG_V0, families: ['wave'], wave: { ...FLAG_V0.wave, box: { ...FLAG_V0.wave.box, cut: 0, minBoxBars: 10, minBoxPole: 0, minTouchTop: 0 } } };
  const r = scanPatterns(B, cfg), box = r.patterns.filter(p => p.type === 'continuation_up' && !p.id.includes(':ltf') && (p.stage === 'forming' || p.stage === 'awaiting') && p.anchors.some(a => a.role === 'pole_end' && a.index === top));
  assert.equal(box.length, 1, show(r));
  for(const p of box){
    const line = p.lines.find(l => l.role === 'neckline')!;
    assert.ok(p.levels.breakout > p.anchors.find(a => a.role === 'pole_end')!.price, 'the fixture: the box\'s top is above the pole\'s end');
    assert.equal(line.a.price, p.levels.breakout); assert.equal(line.b.price, p.levels.breakout);
  }
  /* the mirror */
  for(const p of scanPatterns(mirror(B, 300), cfg).patterns.filter(p => p.type === 'continuation_down' && !p.id.includes(':ltf') && (p.stage === 'forming' || p.stage === 'awaiting')))
    assert.equal(p.lines.find(l => l.role === 'neckline')!.a.price, p.levels.breakout);
});

/* the hand-over between the two readings (re-check rc1 A1-3, A1-4, A2-1; ERRORS M1329; the user 2026-12-25: "Bangun
   perbaikannya"), with the profiles' own box top (closeTop 0: the box's highest high) */
const A0 = (box: Partial<typeof BOXA> = {}): PatternConfig => ({ ...FLAG_V0, families: ['wave'], wave: { ...FLAG_V0.wave, box: { ...BOXA, closeTop: 0, ...box } } });
const onTop = (r: ScanResult, top: number, type = 'continuation_up') => r.patterns.filter(p => p.type === type && p.anchors.some(a => a.role === 'pole_end' && a.index === top));

test('hand-over: a close above the pole\'s end while the box holds the pause ends nothing; when the box refuses the pause, the short reading has it back and names its breakout', () => {
  /* the pole to 130 (bar 41), a box between 123 and 129 with a wick to 134 (the box's top), a close at 131.5 (above the
     pole's end, under the box's top), then down to 112 (too deep for the box), then up through the pole's end */
  const B = fromCloses(path(100, [[116, 6], [112, 2], [130, 4], ...zig(123, 129, 7, 4), [131.5, 2], [129, 2], [112, 6], [118, 4], [140, 8]])), top = 41;
  B.H[top + 6] = 134;
  const r = scanPatterns(B, A0()), f = onTop(r, top).filter(p => p.times.confirmed !== null && !p.duplicateOf);
  assert.equal(f.length, 1, show(r)); assert.ok(f[0].id.includes(':ltf') && !f[0].flags.lowerTimeframe);
  const poke = B.C.findIndex((c, i) => i > top && c > 130.2), out = f[0].times.confirmed!;
  assert.ok(poke > top + BOXA.minBoxBars && poke < out, 'the close above the pole\'s end comes inside the box, before the breakout named');
  assert.equal(r.events.some(e => e.type === 'dead' && e.id === f[0].id), false);
  /* at that close the box is the pattern shown, and it is no breakout of either reading */
  const at = (t: number) => onTop(scanPatterns(head(B, t + 1), A0()), top).filter(p => !p.duplicateOf && (p.stage === 'forming' || p.stage === 'awaiting'));
  assert.deepEqual(at(poke).map(p => p.id.includes(':ltf')), [false], JSON.stringify(at(poke).map(p => [p.id, p.stage])));
  /* from the box's minimum to the breakout: never two readings shown on this top */
  for(let t = top + 1 + BOXA.minBoxBars; t < out; t++) assert.ok(at(t).length <= 1, `bar ${t}: ${JSON.stringify(at(t).map(p => p.id))}`);
  /* a close beyond the box's own top is the box's breakout, as before: one signal, the box's */
  const S = fromCloses(path(100, [[116, 6], [112, 2], [130, 4], ...zig(123, 129, 8, 4), [140, 6]])), fs = onTop(scanPatterns(S, A0()), top).filter(p => p.times.confirmed !== null && !p.duplicateOf);
  assert.deepEqual(fs.map(p => p.id.includes(':ltf')), [false]);
  /* the mirror, and causal at every cut */
  const M = mirror(B, 260), m = onTop(scanPatterns(M, A0()), top, 'continuation_down').filter(p => p.times.confirmed !== null && !p.duplicateOf);
  assert.deepEqual(m.map(p => p.times.confirmed), [out]);
  for(const X of [B, M]){ const full = scanPatterns(X, A0()); for(let t = 50; t < X.C.length; t++) assert.deepEqual(knownBy(scanPatterns(head(X, t + 1), A0()), t), knownBy(full, t), `cut ${t}`) }
});

test('hand-over: one signal a top for the main timeframe: the box of a top the short reading already named is its duplicate', () => {
  /* a leaning pause (no box), a close above the pole's end: the short reading's breakout, unmarked (21 bars); then a
     flat stretch under an early wick at 134 and a close above it: the box's own, later breakout on the same top */
  const B = fromCloses(path(100, [[116, 6], [112, 2], [130, 4], [118, 12], [131.5, 10], ...zig(128, 131.8, 10, 4), [142, 6]])), top = 41;
  B.H[top + 3] = 134;
  const r = scanPatterns(B, A0()), c = onTop(r, top).filter(p => p.times.confirmed !== null);
  const short = c.find(p => p.id.includes(':ltf'))!, box = c.find(p => !p.id.includes(':ltf'))!;
  assert.ok(short && box && short.times.confirmed! < box.times.confirmed! && !short.flags.lowerTimeframe, show(r));
  assert.equal(short.duplicateOf, null); assert.equal(box.duplicateOf, short.id);
  assert.equal(patternSignals(r).continuation_up[box.times.confirmed!] ?? 0, 0, 'no second signal');
  /* fixed by the box's breakout bar (causal) */
  for(let t = short.times.confirmed!; t < B.C.length; t++) assert.deepEqual(knownBy(scanPatterns(head(B, t + 1), A0()), t), knownBy(r, t), `cut ${t}`);
  /* a short reading marked potentially of a lower timeframe is that timeframe's: the main timeframe's box stays beside it (CP129) */
  const L = scanPatterns(B, A0({ minBoxBars: 30 })), lc = onTop(L, top).filter(p => p.times.confirmed !== null);
  const ls = lc.find(p => p.id.includes(':ltf')), lb = lc.find(p => !p.id.includes(':ltf'));
  if(ls && lb){ assert.equal(ls.flags.lowerTimeframe, true); assert.equal(lb.duplicateOf, null) }
});

test('hand-over: the boxes of one whole move are one structure before a breakout, also when the pole reader starts their poles apart (CP188)', () => {
  /* one rise from the base: a first top at 130 and its box, then a higher top on a wick and its box. With the pole
     reader on, the second top's pole starts inside the first box; with it off, at the base */
  const B = fromCloses(path(100, [[116, 6], [112, 2], [130, 4], ...zig(121, 129, 6, 4), [128, 2], ...zig(127, 129.5, 8, 4)])), t1 = 41, t2 = 41 + 24 + 2;
  B.H[t2] = 132.5;
  for(const cut of [1, 0]){
    const r = scanPatterns(B, A0({ cut })), open = r.patterns.filter(p => p.type === 'continuation_up' && !p.id.includes(':ltf') && (p.stage === 'forming' || p.stage === 'awaiting'));
    const a = open.find(p => p.anchors.some(x => x.role === 'pole_end' && x.index === t1))!, b = open.find(p => p.anchors.some(x => x.role === 'pole_end' && x.index === t2))!;
    assert.ok(a && b, `cut ${cut}: ${show(r)}`);
    const start = (p: typeof a) => p.anchors.find(x => x.role === 'pole_start')!.index;
    if(cut === 1) assert.ok(start(b) > t1, 'the fixture: the reader starts the second pole inside the first box');
    assert.equal(start(a) - 0, t1 - (a.fingerprint.pole_whole_bars as number), 'the first pole is the whole move');
    assert.equal(t2 - (b.fingerprint.pole_whole_bars as number), start(a), 'one whole move');
    assert.equal(a.duplicateOf, null, `cut ${cut}`); assert.equal(b.duplicateOf, a.id, `cut ${cut}: the later top names the earliest`);
  }
});

test('the pole reader reads no bar after the pole\'s top (re-check rc1 A5-1, ERRORS M1334: a read past the top is fixed by nothing else, the bars exist when the top is known)', () => {
  /* a long walk with rises, falls and pauses; every (start, top) pair of a grid: the cuts on the series as it is, on the
     series cut at the top, and on the series with every later bar replaced */
  const legs: [number, number][] = []; let p = 100;
  for(let i = 0; i < 40; i++){ const to = p + (i % 3 === 1 ? -(6 + (i * 7) % 9) : 5 + (i * 5) % 13), n = 4 + (i * 3) % 9; legs.push([to, n]); p = to }
  const B = fromCloses(path(100, legs)), n = B.C.length;
  const view = (X: Raw) => ({ d: 1 as const, hi: Float64Array.from(X.H), lo: Float64Array.from(X.L), cl: Float64Array.from(X.C), op: Float64Array.from(X.O) });
  const k = { ...BOXA, cut: 1 }, whole = view(B);
  let pairs = 0, withCut = 0;
  for(let top = 45; top < n - 25; top += 7) for(const back of [12, 25, 40]){
    const at = top - back, here = poleCuts(whole as never, at, top, k);
    const short = poleCuts(view(head(B, top + 1)) as never, at, top, k);
    const other = head(B, n); for(let x = top + 1; x < n; x++){ const v = 50 + ((x * 37) % 90); other.O[x] = v; other.C[x] = v + 1; other.H[x] = v + 2; other.L[x] = v - 1 }
    assert.deepEqual(short, here, `cut at the top: ${at}..${top}`); assert.deepEqual(poleCuts(view(other) as never, at, top, k), here, `later bars replaced: ${at}..${top}`);
    pairs++; if(here.length) withCut++;
  }
  assert.ok(pairs >= 60 && withCut >= 10, `the fixture exercises the reader: ${withCut} of ${pairs} poles cut`);
  /* the sharp case: a shallow pause that is still open at the top (the top is a wick), and a deep fall after the top:
     read to the top, the pause is too small to cut the pole; a reader that looked on would see the fall and cut it */
  const D = fromCloses(path(100, [[130, 10], [127, 2], ...zig(127.6, 127, 5, 2), [128, 1], [110, 8]])), dt = 30 + 10 + 2 + 10 + 1 - 1;
  D.H[dt] = 131.5;
  assert.deepEqual(poleCuts(view(D) as never, 29, dt, k), [], 'no cut: the pause is shallow up to the top');
  assert.deepEqual(poleCuts(view(head(D, dt + 1)) as never, 29, dt, k), []);
});

/* ---- the mark and the internal records from the first bar (CP205, the user 2026-12-25) ---- */
const open = (r: ScanResult) => r.patterns.filter(p => (p.stage === 'forming' || p.stage === 'awaiting') && !p.duplicateOf && p.type.startsWith('continuation_'));
test('a short continuation carries Lower TF from the first bar it is listed; one whose pause reaches the box\'s minimum loses it, and no box carries it; no other mark is set before a breakout (CP205 (2))', () => {
  const cfg: PatternConfig = { ...FLAG_V0, families: ['wave'] }, min = FLAG_V0.wave.box.minBoxBars;
  /* a pause leaning far against the pole: never a box, so the short reading shows it past the box's minimum too */
  const B = fromCloses(path(104, [...BASE, [104, 30], [108, 2]])), end = 30 + BASE.reduce((a, l) => a + l[1], 0) - 1;
  for(const [bars, type] of [[B, 'continuation_up'], [mirror(B, 260), 'continuation_down']] as const){
    let short = 0, long = 0;
    for(let u = end + 2; u < B.C.length; u++) for(const p of open(scanPatterns(head(bars, u + 1), cfg)).filter(x => x.type === type && x.anchors.find(a => a.role === 'pole_end')!.index === end)){
      assert.ok(p.id.includes(':ltf'), p.id);
      const pause = u - 1 - end; if(pause < min) short++; else long++;
      assert.equal(p.flags.lowerTimeframe ?? false, pause < min, `cut ${u}, pause ${pause}`);
    }
    assert.ok(short >= 3 && long >= 3, `${short} ${long}`);
  }
  /* a box waiting for its breakout is the main timeframe's */
  const box = fromCloses(path(100, [[116, 6], [112, 2], [130, 4], ...zig(123, 129, 8, 4)])), w = open(scanPatterns(box, cfg)).filter(p => !p.id.includes(':ltf'));
  assert.ok(w.length >= 1 && w.every(p => p.flags.lowerTimeframe === undefined), show(scanPatterns(box, cfg)));
  /* the marks of a breakout (a standard met, a volume, a tidy shape) wait for it, in every family */
  for(const bars of [B, box, fromCloses(DEEP), fromCloses(path(104, [...BASE, [121, 5]]))]) for(let u = 60; u <= bars.C.length; u += 3)
    for(const p of scanPatterns(head(bars, u), FLAG_V0).patterns) if(p.times.confirmed === null) for(const k of ['textbook', 'volumeDriesUp', 'tidy'] as const) assert.equal(p.flags[k], undefined, `${p.id} ${k}`);
});

test('every continuation of both readings states the whole move and, inside its pause, how often such a one went on, each reading by its own table (CP205 (3)); no rule reads them', () => {
  const cfg: PatternConfig = { ...FLAG_V0, families: ['wave'] }, k = FLAG_V0.wave.chance;
  assert.ok(k.box.length === k.share.length && k.box.every(x => x > 0 && x < 1) && k.box.some((x, i) => x !== k.share[i]), JSON.stringify(k));
  /* the pole starts after a long move against it (the whole move from 100): once in a box, once in a short pause */
  const rise: [number, number][] = [[120, 10], [108, 10], [140, 12]], end = 30 + 32 - 1;
  const long = fromCloses(path(100, [...rise, ...zig(133, 139, 8, 4)])), brief = fromCloses(path(100, [...rise, [128, 6], [150, 6]]));
  const seen = { box: 0, short: 0, cutShort: 0 };
  for(const [bars, d] of [[long, 1], [brief, 1], [mirror(long, 300), -1], [mirror(brief, 300), -1]] as const) for(let u = end + 3; u <= bars.C.length; u++) for(const p of scanPatterns(head(bars, u), cfg).patterns){
    if(!p.type.startsWith('continuation_')) continue;
    const f = p.fingerprint as Record<string, number | null>, a = Object.fromEntries(p.anchors.map(x => [x.role, x])), box = !p.id.includes(':ltf'), bars1 = a.pole_end.index - a.pole_start.index;
    for(const key of ['pole_whole_bars', 'pole_whole_price', 'pole_whole_height', 'price_below_pole_end', 'chance_goes_on']) assert.ok(key in f, `${p.id} ${key}`);
    assert.ok(f.pole_whole_bars! >= bars1 && f.pole_whole_height! >= Math.abs(a.pole_end.price - a.pole_start.price) - 1e-9, `${p.id}: the whole move holds the pole`);
    const from = a.pole_end.index - f.pole_whole_bars!; assert.equal(f.pole_whole_price, d === 1 ? bars.L[from] : bars.H[from]);
    if(!box && f.pole_whole_bars! > bars1) seen.cutShort++;
    if(p.stage === 'forming' || p.stage === 'awaiting'){
      const now = Math.max(0, d * (a.pole_end.price - bars.C[u - 1]) / Math.abs(a.pole_end.price - a.pole_start.price)), t = box ? k.box : k.share;
      assert.ok(Math.abs(f.price_below_pole_end! - now) < 1e-12); assert.equal(f.chance_goes_on, t[Math.min(t.length - 1, Math.floor(now / k.step))], `${p.id} at ${u}`); seen[box ? 'box' : 'short']++;
    } else { assert.equal(f.chance_goes_on, null); assert.equal(f.price_below_pole_end, null) }
  }
  assert.ok(seen.box >= 10 && seen.short >= 4 && seen.cutShort >= 4, JSON.stringify(seen));
  /* recorded only: with another table the same patterns are found at the same bars */
  const other: PatternConfig = { ...cfg, wave: { ...cfg.wave, chance: { step: 0.1, share: [0.5], box: [0.5] } } };
  for(const bars of [long, brief]) assert.deepEqual(scanPatterns(bars, other).events, scanPatterns(bars, cfg).events);
});
