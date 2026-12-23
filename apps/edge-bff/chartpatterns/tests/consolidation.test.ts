/* EXEC-CHART-PATTERNS: the consolidation family (Triangle, Rectangle, Falling and Rising Wedge) on SYNTHETIC series:
   the rules and the timing, not evidence of accuracy on market data. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLAG_V0, FLAG_V0_LOOSE, knownBy, patternSignals, scanPatterns, type PatternConfig, type ScanResult } from '../src/index.ts';
import { lineFit, shapeOf } from '../src/consolidation.ts';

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
/* the mechanics are tested on fixed wedge limits: the profiles' are derived from the user's answers (calibration.ts,
   CP109) and move with each answer set; these are the values the fixtures were drawn for */
const FIXED_W = { minHeightAtr: 3, minBars: 15, maxBars: 120, minOpenWidth: 0.25, maxOneSide: 0.5, containTol: 0.1, minLastLeg: 0.4, minAnchorSpan: 0.3, minConverge: 0.2,
  maxDrift: 2, minLegBars: 4, minLastLegBars: 5, maxLastLowAbove: 0.2, maxWaitBars: 60, maxWaitShare: 5000, emptyOver: 0.3, maxEmptyRun: 1, levelFloor: 0, maxLevelHeight: 1000000, lineTol: 0, tidyMax: 1.88, maxSkip: 2 };
const ONLY: PatternConfig = { ...FLAG_V0, families: ['consolidation'], consolidation: { ...FLAG_V0.consolidation, wedge: FIXED_W } };
/* the Strict profile with a wedge line allowed to pass over k swing points (wedge.maxSkip; the profile's own is 2) */
const skipAt = (k: number): PatternConfig => ({ ...ONLY, consolidation: { ...ONLY.consolidation, wedge: { ...ONLY.consolidation.wedge, maxSkip: k } } });
const confirmed = (r: ScanResult) => r.patterns.filter(p => p.times.confirmed !== null && !p.duplicateOf);
const show = (r: ScanResult) => JSON.stringify(r.patterns.map(p => [p.id, p.stage, p.duplicateOf, p.flags]));
/* five points each: a low, a high, a low, a high, a last low, then the breakout */
const RECT = path(100, [[90, 6], [110, 8], [90.3, 8], [110.2, 8], [91, 7], [125, 10]]);
const ASC = path(100, [[90, 6], [110, 8], [96, 6], [110.2, 6], [101, 4], [125, 8]]);
const SYM = path(100, [[90, 6], [112, 8], [95, 6], [107, 5], [99, 3], [125, 8]]);
const WEDGE = path(130, [[100, 10], [112, 5], [94, 7], [102, 4], [91, 5], [120, 9]]);

test('the shape of two lines: level, rising and falling sides; rising highs, or falling lows under level highs, are none', () => {
  const s = (du: number, dl: number) => shapeOf(du, dl, 0.15, 1.25);
  assert.equal(s(0, 0.1), 'rectangle'); assert.equal(s(0.1, 0.5), 'ascending'); assert.equal(s(-0.5, 0), 'descending');
  assert.equal(s(-0.4, 0.4), 'symmetrical'); assert.equal(s(-0.9, -0.3), 'wedge');
  /* the name of a triangle: a "level" line that leans towards the other by more than levelTol makes it symmetrical;
     leaning away, or within levelTol, it keeps its name; two level lines stay a rectangle */
  const n = (du: number, dl: number) => shapeOf(du, dl, 0.15, 1.25, 0.07);
  assert.equal(n(-0.1, 0.5), 'symmetrical'); assert.equal(n(-0.05, 0.5), 'ascending'); assert.equal(n(0.1, 0.5), 'ascending');
  assert.equal(n(-0.5, 0.1), 'symmetrical'); assert.equal(n(-0.5, 0.05), 'descending'); assert.equal(n(-0.5, -0.05), 'descending');
  /* under falling highs, a lower line that leans DOWN by more than levelTol is a wedge's (CP93 U4), with the wedge's own
     limit of drift (U3) */
  assert.equal(n(-0.5, -0.1), 'wedge'); assert.equal(shapeOf(-1.6, -0.5, 0.15, 1.25, 0.07, 2), 'wedge'); assert.equal(shapeOf(-2.4, -0.5, 0.15, 1.25, 0.07, 2), null);
  assert.equal(shapeOf(-1.6, 0.05, 0.15, 1.25, 0.07, 2), null, 'a triangle keeps the family\'s limit');
  assert.equal(n(-0.1, 0.1), 'rectangle'); assert.equal(s(-0.1, 0.5), 'ascending', 'without levelTol the old name');
  assert.equal(s(0, -0.5), null, 'level highs, falling lows: widening'); assert.equal(s(0.5, 0.9), null, 'rising highs');
  assert.equal(s(-3.4, 0.7), null, 'a spike and its fade: the upper line falls by more than the limit');
});

test('rectangle: two flat lines through four pivots; target = the upper line + the width; signal on the breakout bar', () => {
  const B = fromCloses(RECT), r = scanPatterns(B, ONLY), f = confirmed(r);
  assert.equal(r.health.status, 'ok');
  assert.deepEqual(f.map(p => p.type), ['rectangle_up'], show(r));
  const p = f[0], a = Object.fromEntries(p.anchors.map(x => [x.role, x]));
  assert.deepEqual(p.anchors.map(x => [x.role, x.kind]), [['low_1', 'L'], ['high_1', 'H'], ['low_2', 'L'], ['high_2', 'H'], ['low_3', 'L']]);
  const up = p.lines.find(l => l.role === 'upper')!, lw = p.lines.find(l => l.role === 'lower')!;
  assert.ok(up && lw && Math.abs(up.slope) < 0.05 && Math.abs(lw.slope) < 0.05);
  const t = p.times.confirmed!, lineAt = a.high_1.price + up.slope * (t - a.high_1.index);
  assert.ok(Math.abs(p.levels.breakout - lineAt) < 1e-9);
  assert.ok(B.C[t] > lineAt && B.C[t - 1] <= a.high_1.price + up.slope * (t - 1 - a.high_1.index), 'confirmed on the first close above the line');
  assert.ok(Math.abs(p.levels.target! - (p.levels.breakout + p.levels.height)) < 1e-9);
  assert.ok(Math.abs(p.levels.height - 20) < 1.5, `height ${p.levels.height}`);
  assert.ok(p.levels.invalidation <= a.low_3.price && p.levels.invalidation > 85);
  assert.ok(p.anchors.every(x => x.knownAt <= t) && p.times.firstSeen >= a.high_2.knownAt);
  assert.equal(patternSignals(r).rectangle_up[t], 1); assert.equal(patternSignals(r).rectangle_up.reduce((x, y) => x + y, 0), 1);
  assert.ok(p.checks.every(c => c.pass) && p.checks.some(c => c.rule === 'shape_holds') && p.checks.some(c => c.rule === 'size_atr'));
  for(const k of ['size_atr', 'convergence', 'width_end_to_start', 'apex_progress', 'prior_move', 'volume_late_to_early']) assert.ok(k in p.fingerprint, k);
  /* the four-point reading of the same last high is its duplicate: one signal */
  assert.ok(r.patterns.filter(x => x.times.confirmed !== null).every(x => x === p || x.duplicateOf === p.id), show(r));
});

test('ascending and symmetrical triangle and falling wedge: each is read as its own shape', () => {
  for(const [closes, type] of [[ASC, 'ascending_triangle_up'], [SYM, 'symmetrical_triangle_up'], [WEDGE, 'falling_wedge']] as const){
    const r = scanPatterns(fromCloses(closes), ONLY), f = confirmed(r);
    assert.deepEqual(f.map(p => p.type), [type], show(r));
    const p = f[0];
    assert.equal(p.dir, 1); assert.ok(p.levels.target! > p.levels.breakout && p.levels.invalidation < p.levels.breakout);
    assert.ok((p.fingerprint.convergence as number) > 0, 'the lines converge');
    assert.equal(patternSignals(r)[type].reduce((x, y) => x + y, 0), 1);
  }
});

test('the mirror: a breakdown is read by the same rules; the names are the real chart\'s', () => {
  for(const [closes, type] of [[RECT, 'rectangle_down'], [ASC, 'descending_triangle_down'], [SYM, 'symmetrical_triangle_down'], [WEDGE, 'rising_wedge']] as const){
    const up = scanPatterns(fromCloses(closes), ONLY), B = mirror(fromCloses(closes), 260), r = scanPatterns(B, ONLY), f = confirmed(r);
    assert.deepEqual(f.map(p => p.type), [type], show(r));
    const p = f[0], q = confirmed(up)[0];
    assert.equal(p.dir, -1); assert.equal(p.times.confirmed, q.times.confirmed);
    assert.ok(Math.abs(p.levels.breakout - (260 - q.levels.breakout)) < 1e-9 && Math.abs(p.levels.target! - (260 - q.levels.target!)) < 1e-9);
    assert.ok(Math.abs(p.levels.invalidation - (260 - q.levels.invalidation)) < 1e-9);
    assert.ok(p.levels.target! < p.levels.breakout && p.levels.invalidation > p.levels.breakout);
    /* the real chart's upper line is the one the highs touch */
    const upLine = p.lines.find(l => l.role === 'upper')!, lowLine = p.lines.find(l => l.role === 'lower')!;
    assert.ok(upLine.a.price > lowLine.a.price);
  }
});

test('no pattern: a breakout before the second high is known, lines that widen, a close through the lower line', () => {
  const wide = path(100, [[92, 5], [104, 6], [88, 8], [110, 10], [86, 10], [125, 12]]);            // every swing larger: the lines widen
  assert.equal(confirmed(scanPatterns(fromCloses(wide), ONLY)).length, 0);
  const broken = path(100, [[90, 6], [110, 8], [90.3, 8], [110.2, 8], [80, 8], [125, 14]]);         // the last low closes far below the lower line
  const r = scanPatterns(fromCloses(broken), ONLY);
  assert.equal(confirmed(r).filter(p => p.type === 'rectangle_up').length, 0, show(r));
});

test('four points: the last low carries the lower line only once it has stood for the scale\'s bars', () => {
  /* a high, a low, a lower high, a last low, then the breakout. No five-point shape exists here (the low before the
     first high is the base, far below). Three bars after the last low the line through the two lows is a line */
  /* (the two rules on where a breakout may come are tested below; here they are set aside) */
  const FOUR: PatternConfig = { ...ONLY, consolidation: { ...ONLY.consolidation, minApexProgress: 0, maxOneSide: 1, minOpenWidth: 0.15 } };
  const slow = scanPatterns(fromCloses(path(60, [[110, 10], [96, 9], [106, 8], [100, 4], [125, 6]])), FOUR), f = confirmed(slow);
  assert.deepEqual(f.map(p => [p.type, p.anchors.length]), [['symmetrical_triangle_up', 4]], show(slow));
  const stood = f[0].checks.find(c => c.rule === 'last_low_stood')!;
  assert.ok(stood.pass && (stood.value as number) >= Math.min(...f[0].scales));
  assert.deepEqual(f[0].anchors.map(x => x.role), ['high_1', 'low_1', 'high_2', 'low_2']);
  /* the same shape with the breakout on the bar after the last low: that low is one bar old, no swing, and nothing is
     confirmed; the event says which rule refused it */
  const fast = scanPatterns(fromCloses(path(60, [[110, 10], [96, 9], [106, 8], [100, 4], [125, 2]])), FOUR);
  assert.equal(fast.patterns.filter(p => p.times.confirmed !== null).length, 0, show(fast));
});

test('a line is trusted only near its points: a breakout long after them is none; lines that fall together are no wedge', () => {
  /* the rectangle of the first test, then sixty bars at one price (no new swing) before the same breakout: the two
     highs are 16 bars apart in a pattern now over a hundred bars long */
  const flat: [number, number][] = Array.from({ length: 60 }, () => [100, 1] as [number, number]);
  const late = scanPatterns(fromCloses(path(100, [[90, 6], [110, 8], [90.3, 8], [110.2, 8], [100, 4], ...flat, [125, 10]])), ONLY);
  assert.equal(late.patterns.filter(p => p.times.confirmed !== null).length, 0, show(late));
  assert.ok(late.patterns.some(p => p.stage === 'expired' && /too far back/.test(p.flags.deadReason ?? '')), show(late));
  /* a falling channel: both lines fall by the same amount, the width does not shrink */
  const channel = scanPatterns(fromCloses(path(130, [[100, 10], [112, 5], [88, 8], [100, 5], [76, 8], [120, 10]])), ONLY);
  assert.equal(channel.patterns.filter(p => p.type === 'falling_wedge' && p.times.confirmed !== null).length, 0, show(channel));
});

test('a triangle breaks out past half of the way to its apex, and price fills the pattern (the literature\'s two rules)', () => {
  const B = fromCloses(SYM), tri = (k: Partial<PatternConfig['consolidation']>) => confirmed(scanPatterns(B, { ...ONLY, consolidation: { ...ONLY.consolidation, ...k } })).map(p => p.type);
  const p = confirmed(scanPatterns(B, ONLY))[0];
  assert.ok((p.fingerprint.apex_progress as number) >= ONLY.consolidation.minApexProgress && (p.fingerprint.longest_one_side_share as number) <= ONLY.consolidation.maxOneSide);
  assert.ok(p.checks.some(c => c.rule === 'breakout_not_too_early') && p.checks.some(c => c.rule === 'price_fills_the_pattern'));
  /* the same triangle under a rule it does not meet is no triangle: each rule is one that can refuse */
  assert.deepEqual(tri({ minApexProgress: 0.99, minOpenWidth: 0 }), []); assert.deepEqual(tri({ maxOneSide: 0.05 }), []);
  /* a rectangle has no apex: the first rule is not asked of it */
  assert.ok(!confirmed(scanPatterns(fromCloses(RECT), ONLY))[0].checks.some(c => c.rule === 'breakout_not_too_early'));
});

test('causal: a scan of the bars so far gives what the full scan fixes by then, at every cut', () => {
  for(const closes of [RECT, ASC, SYM, WEDGE]) for(const B of [fromCloses(closes), mirror(fromCloses(closes), 260)]){
    const full = scanPatterns(B, ONLY), n = B.C.length;
    for(let t = 45; t < n; t++) assert.deepEqual(knownBy(scanPatterns(head(B, t + 1), ONLY), t), knownBy(full, t), `cut ${t}`);
  }
});

/* ---- the wedge's own rules (the user 2026-12-19, CP93: galleries W1 to W5 and V1) ---- */
const wedges = (r: ScanResult) => confirmed(r).filter(p => p.type === 'falling_wedge' || p.type === 'rising_wedge');

test('a wedge breaks out above its last high, a level, not above its falling line (U1); mirrored, below its last low', () => {
  /* the wedge of the tests above, but after its last low the price first climbs over the falling line and stalls under
     the last high for eight bars, then breaks */
  const closes = path(130, [[100, 10], [112, 5], [94, 7], [102, 4], [91, 5], [100, 4], [100.5, 8], [120, 6]]);
  for(const [B, type, d] of [[fromCloses(closes), 'falling_wedge', 1], [mirror(fromCloses(closes), 260), 'rising_wedge', -1]] as const){
    const r = scanPatterns(B, ONLY), f = wedges(r);
    assert.deepEqual(f.map(p => p.type), [type], show(r));
    const p = f[0], a = Object.fromEntries(p.anchors.map(x => [x.role, x])), t = p.times.confirmed!;
    assert.ok(Math.abs(p.levels.breakout - a.high_2.price) < 1e-9, 'the breakout level is the last high');
    assert.ok(d * (B.C[t] - a.high_2.price) > 0 && d * (B.C[t - 1] - a.high_2.price) <= 0, 'confirmed on the first close beyond it');
    /* the falling line was crossed bars earlier: a close beyond it that is not beyond the last high confirms nothing */
    const line = p.lines.find(l => l.role === (d === 1 ? 'upper' : 'lower'))!, at = (x: number) => line.a.price + line.slope * (x - line.a.index);
    let crossed = -1; for(let x = a.low_3.index; x < t; x++) if(d * (B.C[x] - at(x)) > 0) { crossed = x; break }
    assert.ok(crossed > 0 && t - crossed >= 5, `the line was crossed at ${crossed}, the breakout is at ${t}`);
    assert.ok(Math.abs(p.levels.target! - (p.levels.breakout + d * p.levels.height)) < 1e-9);
    assert.equal(patternSignals(r)[type].reduce((x, y) => x + y, 0), 1); assert.equal(patternSignals(r)[type][t], 1);
  }
});

test('a wedge whose price never takes back its last high is no breakout (U1)', () => {
  const r = scanPatterns(fromCloses(path(130, [[100, 10], [112, 5], [94, 7], [102, 4], [91, 5], [100, 4], [99, 20]])), ONLY);
  assert.equal(wedges(r).length, 0, show(r));
});

test('the last low goes on following the price until the breakout (U5)', () => {
  /* a first last low at 93, a bounce that stays under the last high, a lower low at 91, then the breakout */
  const B = fromCloses(path(130, [[100, 10], [112, 5], [94, 7], [102, 4], [93, 5], [99, 4], [91, 5], [120, 9]])), r = scanPatterns(B, ONLY), f = wedges(r);
  assert.deepEqual(f.map(p => p.type), ['falling_wedge'], show(r));
  const last = f[0].anchors[f[0].anchors.length - 1], t = f[0].times.confirmed!;
  let lowest = t; for(let x = f[0].anchors[3].index; x <= t; x++) if(B.L[x] < B.L[lowest]) lowest = x;
  assert.equal(last.index, lowest, 'the last point is the lowest low before the breakout'); assert.ok(Math.abs(last.price - B.L[lowest]) < 1e-9);
  assert.ok(f[0].levels.invalidation <= last.price);
});

test('a wedge needs room between its points: a leg of fewer than 4 bars, or a last leg of fewer than 5, is none (U2)', () => {
  const ok = scanPatterns(fromCloses(WEDGE), ONLY);
  assert.equal(wedges(ok).length, 1, show(ok)); assert.equal(wedges(ok)[0].fingerprint.shortest_leg_bars, 4); assert.equal(wedges(ok)[0].fingerprint.last_leg_bars, 5);
  /* the same prices with the third leg in 3 bars: drawn through consecutive swings (maxSkip 0) it is none */
  const short = path(130, [[100, 10], [112, 5], [94, 7], [102, 3], [91, 5], [120, 9]]);
  const leg = scanPatterns(fromCloses(short), { ...skipAt(0), diagnostics: true });
  assert.equal(wedges(leg).length, 0, show(leg)); assert.ok(leg.rejections.some(x => /wedge: shortest_leg_bars/.test(x.reason)));
  /* a lower line that passes over the low of the short leg draws no short leg: its points are 5, 10 and 5 bars apart (CP96) */
  const over = wedges(scanPatterns(fromCloses(short), ONLY));
  assert.equal(over.length, 1); assert.ok((over[0].fingerprint.shortest_leg_bars as number) >= 4); assert.ok((over[0].fingerprint.skipped_points as number) >= 1);
  /* the same prices with the last leg in 3 bars: the breakout comes while the rule fails */
  const last = scanPatterns(fromCloses(path(130, [[100, 10], [112, 5], [94, 7], [102, 4], [91, 3], [120, 9]])), ONLY);
  assert.equal(wedges(last).length, 0, show(last));
  /* with the rules opened both are wedges: each rule is one that can refuse */
  const open = { ...ONLY, consolidation: { ...ONLY.consolidation, wedge: { ...ONLY.consolidation.wedge, minLegBars: 1, minLastLegBars: 1 } } };
  assert.equal(wedges(scanPatterns(fromCloses(path(130, [[100, 10], [112, 5], [94, 7], [102, 3], [91, 5], [120, 9]])), open)).length, 1);
  assert.equal(wedges(scanPatterns(fromCloses(path(130, [[100, 10], [112, 5], [94, 7], [102, 4], [91, 3], [120, 9]])), open)).length, 1);
});

test('a wedge line passes over a swing that stays inside it, never over one outside it (CP96, maxSkip)', () => {
  /* highs 120, 113 and 110: the upper line through 120 and 110 runs over 113 (115 there); the lows 104 and 99 lie above the
     lower line through the first low and the last one */
  const inside = path(130, [[100, 10], [120, 5], [104, 6], [113, 5], [99, 6], [110, 5], [95, 6], [125, 9]]);
  for(const [B, type, d] of [[fromCloses(inside), 'falling_wedge', 1], [mirror(fromCloses(inside), 260), 'rising_wedge', -1]] as const){
    assert.equal(wedges(scanPatterns(B, skipAt(0))).length, 0, 'drawn through consecutive swings only, no wedge');
    const r = scanPatterns(B, ONLY), f = wedges(r);
    assert.deepEqual(f.map(p => p.type), [type], show(r));
    const hs = f[0].anchors.filter(a => a.kind === (d === 1 ? 'H' : 'L')).map(a => d === 1 ? a.price : 260 - a.price);   // the prices of the falling picture
    assert.ok(Math.abs(hs[0] - 120.2) < 1e-6 && Math.abs(hs[hs.length - 1] - 110.2) < 1e-6, `the line runs from the first high to the last: ${hs}`);
    assert.ok(!hs.some(h => Math.abs(h - 113.2) < 1e-6), 'the high passed over is no anchor');
    assert.ok((f[0].fingerprint.skipped_points as number) >= 1);
  }
  /* the middle high at 118 is above the line through 120 and 110 (115 there): it is not passed over */
  const outside = wedges(scanPatterns(fromCloses(path(130, [[100, 10], [120, 5], [104, 6], [118, 5], [99, 6], [110, 5], [95, 6], [125, 9]])), ONLY));
  assert.ok(outside.every(p => !(p.anchors.some(a => Math.abs(a.price - 120.2) < 1e-6) && p.anchors.some(a => Math.abs(a.price - 110.2) < 1e-6))), show({ patterns: outside } as ScanResult));
});

test('one structure is one pattern: drawings that share the last point are one group (CP98)', () => {
  /* the wedge of U5 is drawn through its last high 102 and, passing over it, through the later bounce 99: both end on
     the last low 91, one is reported */
  const r = scanPatterns(fromCloses(path(130, [[100, 10], [112, 5], [94, 7], [102, 4], [93, 5], [99, 4], [91, 5], [120, 9]])), ONLY);
  const f = wedges(r), all = r.patterns.filter(p => p.times.confirmed !== null);
  assert.equal(f.length, 1, show(r));
  assert.ok(all.length > 1 && all.filter(p => !p.duplicateOf).length === 1, 'the other drawings carry duplicateOf');
});

test('of the drawings of one wedge, the one whose lines hold the price best is shown, at the same breakout (CP140)', () => {
  /* a high of 112, a lower one of 104, a later bounce to 103: the line from the second to the last leaves the bars round
     the first high above it when it is drawn back to the pattern's start; the line from the first holds them all. The
     user on I4 i18 ("garisnya keluar2") and on ANTM 2024: the drawing they meant was found, and another was shown */
  const B = fromCloses(path(130, [[96, 10], [112, 5], [94, 7], [104, 4], [92.5, 5], [101, 5], [90, 5], [120, 9]])), r = scanPatterns(B, ONLY);
  const all = r.patterns.filter(p => p.times.confirmed !== null && p.type === 'falling_wedge'), shown = all.find(p => !p.duplicateOf)!;
  const outside = (p: typeof shown) => { const [U, D] = ['upper', 'lower'].map(role => { const l = p.lines.find(x => x.role === role)!; return (x: number) => l.a.price + l.slope * (x - l.a.index) });
    let n = 0; for(let x = p.anchors[0].index; x < Math.max(p.anchors[0].index + (p.fingerprint.bars_inside as number), p.anchors[p.anchors.length - 1].index + 1); x++) if(B.C[x] > U(x) || B.C[x] < D(x)) n++; return n };
  const same = all.filter(p => p === shown || p.duplicateOf === shown.id && p.times.confirmed === shown.times.confirmed), n = same.map(outside);
  assert.ok(same.length > 1 && Math.max(...n) > Math.min(...n), 'drawings that differ: ' + n.join());
  assert.equal(outside(shown), Math.min(...n));
  assert.ok(all.every(p => p === shown || p.times.confirmed! >= shown.times.confirmed!), 'the first breakout keeps its place');
});

test('a close that only just passes a line stands on it: the wedge of more touches is shown, not the small one inside (CP142, ANTM 2018)', () => {
  /* the same drawings under a growing tolerance: the breakout bar never moves, no wedge comes or goes, and the drawing
     shown is the one the rule names at that tolerance (fewest closes past the lines by more than it, then touches, then length) */
  const B = fromCloses(path(130, [[96, 10], [110, 4], [95.5, 8], [104.5, 6], [94, 6], [99.5, 4], [89.5, 6], [122, 9]]));
  const at = (lineTol: number) => scanPatterns(B, { ...ONLY, consolidation: { ...ONLY.consolidation, wedge: { ...ONLY.consolidation.wedge, lineTol } } }).patterns.filter(p => p.times.confirmed !== null && p.type === 'falling_wedge');
  const all = at(0), figs = all.map(p => { const [U, D] = ['upper', 'lower'].map(role => { const l = p.lines.find(x => x.role === role)!; return (x: number) => l.a.price + l.slope * (x - l.a.index) }), a = p.anchors[0].index;
    const e = Math.max(a + (p.fingerprint.bars_inside as number), p.anchors[p.anchors.length - 1].index + 1);
    return { id: p.id, t: p.times.confirmed, bars: e - a, ...lineFit(a, e, p.times.confirmed!, U, D, B.H as number[], B.L as number[], B.C as number[], Math.min(...ONLY.scales), ONLY.consolidation.wedge.containTol) } });
  const seen = new Set<string>();
  for(const tol of [0, 0.01, 0.05, 0.1, 0.3, 1]){
    const r = at(tol), shown = r.find(p => !p.duplicateOf)!, key = (f: typeof figs[number]) => [f.past.filter(x => x > tol).length, -f.touches, -f.bars];
    assert.deepEqual(r.map(p => [p.id, p.times.confirmed]).sort(), all.map(p => [p.id, p.times.confirmed]).sort());
    const same = figs.filter(f => f.t === shown.times.confirmed).sort((a, b) => key(a)[0] - key(b)[0] || key(a)[1] - key(b)[1] || key(a)[2] - key(b)[2]);
    assert.deepEqual(key(figs.find(f => f.id === shown.id)!), key(same[0]), `tolerance ${tol}`); seen.add(shown.id);
  }
  assert.ok(seen.size > 1, 'the tolerance picks another drawing somewhere: ' + [...seen].join(' '));
  const start = (tol: number) => at(tol).find(p => !p.duplicateOf)!.anchors[0].index;
  assert.ok(start(0.05) < start(0), 'the wedge from the first low, not the one that starts inside it');
});

test('the mark tidy: the three distances between the points of a wedge about as long, a mark that gates nothing (CP144)', () => {
  /* the user's points A (first low), B, C, D, E: legs of 4 to 7 bars are even (12, 11 and 9 bars apart); a fall of 20 bars between B and C is not */
  const even = fromCloses(path(130, [[97, 10], [112, 5], [95, 7], [103, 4], [93, 5], [120, 9]])), wide = fromCloses(path(130, [[97, 10], [112, 5], [95, 20], [103, 4], [93, 5], [120, 9]]));
  const at = (B: typeof even, tidyMax: number) => scanPatterns(B, { ...ONLY, consolidation: { ...ONLY.consolidation, wedge: { ...FIXED_W, tidyMax } } });
  for(const [B, tidy] of [[even, true], [wide, false]] as const){
    const five = at(B, 1.88).patterns.filter(p => p.type === 'falling_wedge' && p.times.confirmed !== null && p.fingerprint.gap_ratio !== null); assert.ok(five.length > 0, show(at(B, 1.88)));
    const p = five.sort((a, b) => a.anchors[0].index - b.anchors[0].index)[0], x = p.anchors.map(q => q.index), h = p.anchors.filter(q => q.kind === 'H').map(q => q.index), C = x.length === 5 ? x[2] : B.L.indexOf(Math.min(...(B.L as number[]).slice(h[0], h[1])), h[0]);
    const gaps = [C - x[0], h[1] - h[0], x[x.length - 1] - C];
    assert.ok(Math.abs((p.fingerprint.gap_ratio as number) - Math.max(...gaps) / Math.min(...gaps)) < 1e-9, gaps.join()); assert.equal(p.flags.tidy, tidy, gaps.join());
    const ids = (r: ScanResult) => r.patterns.map(q => [q.id, q.stage, q.duplicateOf]);
    assert.deepEqual(ids(at(B, 1)), ids(at(B, 100)), 'it gates nothing');
    assert.ok(at(B, 100).patterns.every(q => q.fingerprint.gap_ratio === null || q.times.confirmed === null ? q.flags.tidy === undefined : q.flags.tidy === true), 'no mark without a point A or before the breakout');
  }
  /* the mirror: a rising wedge carries the same mark */
  const m = (r: ScanResult) => r.patterns.filter(p => p.times.confirmed !== null && p.type.endsWith('_wedge')).map(p => [p.times.confirmed, p.flags.tidy]).sort();
  assert.deepEqual(m(at(mirror(even, 260), 1.88)), m(at(even, 1.88)));
});

test('a wedge on a level floor is held to a height, one on a floor that slopes to none (CP147, galleries I6 and I7)', () => {
  const B = fromCloses(path(130, [[97, 10], [112, 5], [95, 7], [103, 4], [93, 5], [120, 9]]));
  const at = (S: typeof B, levelFloor: number, maxLevelHeight: number) => scanPatterns(S, { ...ONLY, consolidation: { ...ONLY.consolidation, wedge: { ...FIXED_W, levelFloor, maxLevelHeight } } });
  const open = at(B, 0, 1000000), p = open.patterns.find(q => q.type === 'falling_wedge' && q.times.confirmed !== null && !q.duplicateOf)!; assert.ok(p, show(open));
  const fall = p.fingerprint.floor_fall as number, size = p.fingerprint.size_atr as number; assert.ok(fall > 0 && size > 0, `${fall} ${size}`);
  /* the figure: how far the lower line moves from the first point to the bar the price left the wedge, over the first width */
  const line = (role: string) => { const q = p.lines.find(l => l.role === role)!; return (x: number) => q.a.price + q.slope * (x - q.a.index) }, x0 = p.anchors[0].index, x1 = x0 + (p.fingerprint.bars_inside as number);
  assert.ok(Math.abs(fall - (line('lower')(x0) - line('lower')(x1)) / (line('upper')(x0) - line('lower')(x0))) < 1e-9, String(fall));
  assert.ok(!p.checks.some(c => c.rule === 'height_on_level_floor'), 'no floor is level at levelFloor 0: the rule is not read');
  const confirmed = (r: ScanResult, id: string) => r.patterns.some(q => q.id === id && q.times.confirmed !== null);
  /* level and too tall: refused; level and low enough: reported; as tall on a floor that is not level: reported */
  assert.equal(confirmed(at(B, fall + 0.01, size - 0.1), p.id), false, 'a level floor, taller than the limit');
  assert.equal(confirmed(at(B, fall + 0.01, size + 0.1), p.id), true, 'a level floor, under the limit');
  assert.equal(confirmed(at(B, fall - 0.01, size - 0.1), p.id), true, 'the floor slopes: no height limit');
  const held = at(B, fall + 0.01, size + 0.1).patterns.find(q => q.id === p.id)!.checks.find(c => c.rule === 'height_on_level_floor')!;
  assert.ok(held && Math.abs(held.value - size) < 1e-9 && held.pass, JSON.stringify(held));
  /* the mirror: a rising wedge's floor is its upper line; the same wedges are refused */
  const m = (r: ScanResult) => r.patterns.filter(q => q.times.confirmed !== null && q.type.endsWith('_wedge')).map(q => q.times.confirmed).sort();
  for(const [f, h] of [[fall + 0.01, size - 0.1], [fall + 0.01, size + 0.1], [fall - 0.01, size - 0.1]]) assert.deepEqual(m(at(mirror(B, 260), f, h)), m(at(B, f, h)), `${f} ${h}`);
  const up = at(mirror(B, 260), 0, 1000000).patterns.find(q => q.type === 'rising_wedge' && q.times.confirmed === p.times.confirmed && !q.duplicateOf)!;
  assert.ok(up && Math.abs((up.fingerprint.floor_fall as number) - fall) < 1e-9, 'the mirror reads the same fall');
});

test('a wedge is as tall as its widest confirmed point, the first low before its first high included (CP140, BBRI 1H Feb 2026)', () => {
  /* the first low stands about 19 under the upper line, the low between the two highs about 11: with a floor between the two
     the wedge is one; its fingerprint carries the size the floor judged */
  const B = fromCloses(path(130, [[97, 10], [112, 5], [95, 7], [103, 4], [93, 5], [120, 9]])), at = (n: number) => ({ ...ONLY, consolidation: { ...ONLY.consolidation, wedge: { ...FIXED_W, minHeightAtr: n } } });
  const f = wedges(scanPatterns(B, at(1))); assert.equal(f.length, 1, show(scanPatterns(B, at(1))));
  const p = f[0], up = p.lines.find(l => l.role === 'upper')!, U = (x: number) => up.a.price + up.slope * (x - up.a.index), low = p.anchors.filter(x => x.kind === 'L');
  const first = U(low[0].index) - low[0].price, inner = U(low[1].index) - low[1].price, size = p.fingerprint.size_atr as number;
  assert.equal(low[0].index, p.anchors[0].index); assert.ok(first > inner * 1.5, `${first} ${inner}`);
  const floor = size * (first + inner) / 2 / first;
  assert.equal(wedges(scanPatterns(B, at(floor))).length, 1); assert.equal(wedges(scanPatterns(B, at(size * 1.01))).length, 0);
});

test('the last low is level with the low before it, or short of it by at most a fifth of the height (U6)', () => {
  /* the last low stops at 96.5, 2.5 above the low before it (94) in a pattern 18 high (14%): a wedge; with the limit at
     a tenth it is none */
  const closes = path(130, [[100, 10], [112, 5], [94, 7], [102, 4], [96.5, 5], [120, 9]]);
  const r = scanPatterns(fromCloses(closes), ONLY);
  assert.equal(wedges(r).length, 1, show(r));
  const tight = { ...ONLY, consolidation: { ...ONLY.consolidation, wedge: { ...ONLY.consolidation.wedge, maxLastLowAbove: 0.1 } } };
  assert.equal(wedges(scanPatterns(fromCloses(closes), tight)).length, 0);
});

test('a wedge is confirmed only by a close above its last high within the wait after the close left its falling line', () => {
  /* the close leaves the wedge (100, above the falling line) and then stays under the last high (102): 8 bars later the
     close above it confirms the wedge; after 70 bars it no longer does (the wait is 60), and it does with the wait opened */
  const legs = (wait: number): [number, number][] => [[100, 10], [112, 5], [94, 7], [102, 4], [91, 5], [100, 4], [100.5, wait], [120, 6]];
  const soon = scanPatterns(fromCloses(path(130, legs(8))), ONLY);
  assert.equal(wedges(soon).length, 1, show(soon));
  const late = scanPatterns(fromCloses(path(130, legs(70))), ONLY);
  assert.equal(wedges(late).length, 0, show(late));
  const open = { ...ONLY, consolidation: { ...ONLY.consolidation, wedge: { ...ONLY.consolidation.wedge, maxWaitBars: 500 } } };
  assert.equal(wedges(scanPatterns(fromCloses(path(130, legs(70))), open)).length, 1, 'opened, the same bars are a wedge');
  /* and no longer than a share of the bars it spent inside (CP132, I1 i18): 30 bars of waiting after some 24 inside are a
     wedge with the share open, none at half the bars inside; 8 bars still are one */
  const share = (wait: number, maxWaitShare: number) => wedges(scanPatterns(fromCloses(path(130, legs(wait))), { ...ONLY, consolidation: { ...ONLY.consolidation, wedge: { ...ONLY.consolidation.wedge, maxWaitShare } } })).length;
  assert.deepEqual([share(30, 5000), share(30, 0.5), share(8, 0.5)], [1, 0, 1]);
});

test('a wedge whose line runs far over the price for most of its length is two lines around nothing (CP134, I2 i20 and i23)', () => {
  /* a spike to 126, a fall to 94, the price crawling down along the lower line for 24 bars, then up to the falling line */
  const crawl: [number, number][] = Array.from({ length: 8 }, (_, i) => [94.6 - 2 * (i + 1) / 8 + (i % 2 ? 0.8 : -0.8), 3]);
  const B = fromCloses(path(104, [[96, 6], [126, 5], [94, 7], ...crawl, [90, 3], [96, 5], [91, 6], [110, 8]]));
  /* every reading of the structure, the ones named duplicates too: which of them is shown may change with the limit */
  const at = (maxEmptyRun: number, bars = B) => ((r: ScanResult) => r.patterns.filter(p => p.type === 'falling_wedge' && p.times.confirmed !== null))(scanPatterns(bars, { ...ONLY, consolidation: { ...ONLY.consolidation, wedge: { ...FIXED_W, minBars: 5, maxOneSide: 1, containTol: 0.3, minAnchorSpan: 0, minConverge: 0.1, maxDrift: 5, minOpenWidth: 0, maxEmptyRun } } }));
  const share = (q: { checks: { rule: string; value: number }[] }) => q.checks.find(c => c.rule === 'no_empty_space')!.value, p = at(1).sort((a, b) => share(b) - share(a))[0], empty = share(p);
  assert.ok(empty > 0.7, String(empty));
  assert.ok(at(empty).some(q => q.id === p.id), 'at the limit it is a wedge'); assert.ok(!at(empty - 0.01).some(q => q.id === p.id), 'past it, none');
  /* a larger share of the width called empty is reached for fewer bars (CP136) */
  const figure = (emptyOver: number) => share(((r: ScanResult) => r.patterns.find(q => q.id === p.id)!)(scanPatterns(B, { ...ONLY, consolidation: { ...ONLY.consolidation, wedge: { ...FIXED_W, minBars: 5, maxOneSide: 1, containTol: 0.3, minAnchorSpan: 0, minConverge: 0.1, maxDrift: 5, minOpenWidth: 0, emptyOver } } })));
  assert.equal(figure(0.3), empty); assert.ok(figure(0.7) < empty && figure(0.95) < figure(0.7), [figure(0.7), figure(0.95)].join(' '));
  /* a wedge the price fills passes the same limit */
  assert.ok(at(empty - 0.01, fromCloses(WEDGE)).length >= 1);
});

test('falling highs over a lower line that leans down by more than a level line may: a wedge, not a descending triangle (U4)', () => {
  /* highs 112 and 104, lows 95.5 and 94: the lower line falls by about a tenth of the width */
  const r = scanPatterns(fromCloses(path(130, [[95.5, 10], [112, 6], [94, 8], [104, 6], [93.2, 7], [120, 9]])), ONLY), f = confirmed(r);
  assert.deepEqual(f.map(p => p.type), ['falling_wedge'], show(r));
  const d = f[0].fingerprint.lower_drift as number;
  assert.ok(d < -ONLY.consolidation.levelTol && d > -ONLY.consolidation.flatTol, `lower drift ${d}`);
});

test('causal: the wedge\'s level breakout and its moving last low, at every cut', () => {
  const closes = path(130, [[100, 10], [112, 5], [94, 7], [102, 4], [93, 5], [99, 4], [91, 5], [120, 9]]);
  for(const B of [fromCloses(closes), mirror(fromCloses(closes), 260)]){
    const full = scanPatterns(B, ONLY), n = B.C.length;
    for(let t = 45; t < n; t++) assert.deepEqual(knownBy(scanPatterns(head(B, t + 1), ONLY), t), knownBy(full, t), `cut ${t}`);
  }
});

test('the profiles take the wedge limits from the derived file, the triangles keep the family\'s (CP109)', async () => {
  const { WEDGE_LIMITS } = await import('../src/calibration.ts');
  for(const [cfg, d] of [[FLAG_V0, WEDGE_LIMITS.strict], [FLAG_V0_LOOSE, WEDGE_LIMITS.loose]] as const)
    for(const [k, v] of Object.entries(d)) assert.equal((cfg.consolidation.wedge as unknown as Record<string, number>)[k], v, k);
  assert.equal(FLAG_V0.consolidation.maxBars, 120); assert.equal(FLAG_V0.consolidation.minHeightAtr, 3);
});
