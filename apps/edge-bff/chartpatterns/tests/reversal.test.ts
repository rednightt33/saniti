/* EXEC-CHART-PATTERNS: the reversal family (Double and Triple Top / Bottom, Head and Shoulders and its inverse) on
   SYNTHETIC series: the rules and the timing, not evidence of accuracy on market data. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLAG_V0, FLAG_V0_LOOSE, configProblems, knownBy, patternSignals, scanPatterns, type PatternConfig, type ScanResult } from '../src/index.ts';

interface Raw { O: number[]; H: number[]; L: number[]; C: number[]; V: number[]; T: string[] }
function fromCloses(closes: number[], wick = 0.2): Raw {
  const B: Raw = { O: [], H: [], L: [], C: [], V: [], T: [] };
  closes.forEach((c, i) => { const o = i ? closes[i - 1] : c; B.O.push(o); B.C.push(c); B.H.push(Math.max(o, c) + wick); B.L.push(Math.min(o, c) - wick); B.V.push(1000); B.T.push('b' + String(i).padStart(4, '0')) });
  return B;
}
const mirror = (B: Raw, K: number): Raw => ({ O: B.O.map(v => K - v), C: B.C.map(v => K - v), H: B.L.map(v => K - v), L: B.H.map(v => K - v), V: B.V.slice(), T: B.T.slice() });
const head = (B: Raw, n: number): Raw => ({ O: B.O.slice(0, n), H: B.H.slice(0, n), L: B.L.slice(0, n), C: B.C.slice(0, n), V: B.V.slice(0, n), T: B.T.slice(0, n) });
/** closes: a quiet base at `from`, then straight legs to each [price, bars] */
function path(from: number, legs: [number, number][]): number[] {
  const c: number[] = []; for(let i = 0; i < 30; i++) c.push(from + (i % 4 < 2 ? 0.3 : -0.3));
  let p = from; for(const [to, n] of legs){ const s = (to - p) / n; for(let i = 1; i <= n; i++) c.push(p + s * i); p = to }
  return c;
}
/* the mechanics are tested on fixed limits: the profiles' limits of doubles and triples are derived from the user's
   answers (calibration.ts, CP102) and move with each answer set; these are the values the fixtures were drawn for */
const FIXED = { minSeparation: 10, maxLastPast: 0.15, maxLastShort: 0.15, necklineTol: 0.25, extremumTol: 0.15, dtMinPriorTrend: 1.5, dtMinHeightAtr: 4, dtMaxFormationBars: 150, dtMaxWaitBars: 5000, dtMinLegAB: 1, dtMinLegBC: 1, dtMinLegRatio: 0, dtMaxLastLegAtr: 5000,
  dtMinPairBars: 1, dtMinPairRatio: 0, dtMinHumpBars: 0, dtMinHumpRatio: 0, dtMaxBand: 1 };
/* one way only: a triple's second way (tripleSecond) is derived too, and has its own test below */
const ONLY: PatternConfig = { ...FLAG_V0, families: ['reversal'], reversal: { ...FLAG_V0.reversal, ...FIXED, tripleSecond: null } };
const confirmed = (r: ScanResult) => r.patterns.filter(p => p.times.confirmed !== null && !p.duplicateOf);
const DOUBLE = path(130, [[100, 12], [114, 5], [100.5, 5], [116, 5], [136, 8]]);
const TRIPLE = path(130, [[100, 12], [112, 5], [100.4, 5], [111.4, 5], [100.2, 5], [114, 5], [134, 8]]);
const HS = path(130, [[104, 10], [112, 4], [96, 6], [112.5, 6], [104.5, 4], [116, 5], [136, 8]]);

test('double bottom: neckline at the middle high, target = neckline + height, invalidation at the second bottom', () => {
  const B = fromCloses(DOUBLE), r = scanPatterns(B, ONLY), f = confirmed(r);
  assert.equal(r.health.status, 'ok');
  assert.deepEqual(f.map(p => p.type), ['double_bottom'], JSON.stringify(r.patterns.map(p => [p.id, p.stage, p.flags])));
  const p = f[0], a = Object.fromEntries(p.anchors.map(x => [x.role, x]));
  assert.deepEqual(p.anchors.map(x => [x.role, x.index, x.kind]), [['lead_in', 34, 'H'], ['extreme_1', 41, 'L'], ['neckline', 46, 'H'], ['extreme_2', 51, 'L']]);
  const N = 114.2, M = N - 99.8;
  assert.ok(Math.abs(p.levels.breakout - N) < 1e-9); assert.ok(Math.abs(p.levels.height - M) < 1e-9);
  assert.ok(Math.abs(p.levels.target! - (N + M)) < 1e-9); assert.equal(p.levels.invalidation, a.extreme_2.price);
  /* CP69 B: a double bottom's height is no pole: its target stays at the whole height, whatever poleTargetK is */
  assert.equal(confirmed(scanPatterns(B, { ...ONLY, poleTargetK: 0.5 }))[0].levels.target, p.levels.target);
  assert.equal(B.C[p.times.confirmed!] > N && B.C[p.times.confirmed! - 1] <= N, true, 'confirmed on the first close above the neckline');
  assert.equal(p.stage, 'reached'); assert.equal(p.lines[0].role, 'neckline'); assert.equal(p.lines[0].slope, 0);
  assert.ok(p.anchors.every(x => x.knownAt <= p.times.confirmed!) && p.times.firstSeen >= a.neckline.knownAt);
  assert.equal(patternSignals(r).double_bottom[p.times.confirmed!], 1);
  assert.ok(p.checks.every(c => c.pass) && p.checks.some(c => c.rule === 'prior_trend') && p.checks.some(c => c.rule === 'last_bottom_not_short'));
  for(const k of ['height_atr', 'rsi_divergence', 'volume_last_to_first_bottom', 'prior_trend']) assert.ok(k in p.fingerprint, k);
});

test('double bottom: no decline into it, or a second bottom far below the first, is no double bottom', () => {
  const flat = path(104, [[100, 3], [114, 5], [100.5, 5], [116, 5], [136, 8]]);          // no decline before the first bottom
  assert.equal(confirmed(scanPatterns(fromCloses(flat), ONLY)).length, 0);
  const deep = path(130, [[100, 12], [114, 5], [94, 6], [116, 7], [136, 8]]);            // the second bottom 6 below the first
  const r = scanPatterns(fromCloses(deep), ONLY);
  assert.equal(confirmed(r).filter(p => p.type === 'double_bottom' && p.anchors.find(a => a.role === 'extreme_1')!.index === 41).length, 0);
});

test('triple bottom: five points with alike bottoms; the double inside it that breaks out on the same bar is reported (R5)', () => {
  const r = scanPatterns(fromCloses(TRIPLE), ONLY), f = confirmed(r);
  assert.deepEqual(f.map(p => p.type), ['triple_bottom'], JSON.stringify(r.patterns.map(p => [p.id, p.stage, p.duplicateOf])));
  const p = f[0];
  assert.deepEqual(p.anchors.map(x => x.role), ['lead_in', 'extreme_1', 'neckline_1', 'extreme_2', 'neckline_2', 'extreme_3']);
  assert.ok(Math.abs(p.levels.breakout - 112.2) < 1e-9, 'the neckline is the higher of the two highs');
  assert.ok(Math.abs(p.levels.height - (112.2 - 99.8)) < 1e-9);
  /* the first two points alone are no double bottom here: its "second bottom" would be two swings (a low, a rebound
     to the second high, a lower low), and the later two are none either (their first bottom is not the decline's low) */
  assert.ok(!r.patterns.some(x => x.type === 'double_bottom' && x.times.confirmed !== null));
  /* with a middle bottom a little below the first, the last two bottoms read as a double bottom on the same neckline
     high, breaking out on the same bar: one signal, the double's (gallery R5: of 24 structures read both ways the user
     took the double 6 times, the triple 2, both 11) */
  const B2 = fromCloses(path(130, [[100, 12], [112, 5], [99.6, 5], [111.4, 5], [100.2, 5], [114, 5], [134, 8]])), r2 = scanPatterns(B2, ONLY);
  const t2 = confirmed(r2); assert.deepEqual(t2.map(x => x.type), ['double_bottom']);
  const outer = r2.patterns.find(x => x.type === 'triple_bottom' && x.times.confirmed !== null);
  assert.ok(outer, 'the five points also read as a triple bottom'); assert.equal(outer!.duplicateOf, t2[0].id);
  assert.equal(outer!.times.confirmed, t2[0].times.confirmed, 'on the same breakout bar');
  const role = (q: typeof outer, k: string) => q!.anchors.find(a => a.role === k)!.index;
  assert.equal(role(t2[0], 'neckline'), role(outer, 'neckline_2'), 'on the same neckline high');
  assert.equal(patternSignals(r2).triple_bottom.reduce((a, b) => a + b, 0), 0, 'one signal for the neckline');
  assert.equal(patternSignals(r2).double_bottom.reduce((a, b) => a + b, 0), 1);
});

test('inverse head and shoulders: a head below both shoulders, a neckline through the two highs, never also a triple', () => {
  const B = fromCloses(HS), r = scanPatterns(B, ONLY), f = confirmed(r);
  assert.deepEqual(f.map(p => p.type), ['inverse_head_and_shoulders'], JSON.stringify(r.patterns.map(p => [p.id, p.stage, p.duplicateOf, p.flags])));
  const p = f[0], a = Object.fromEntries(p.anchors.map(x => [x.role, x]));
  assert.deepEqual(p.anchors.map(x => x.role), ['lead_in', 'shoulder_left', 'neckline_1', 'head', 'neckline_2', 'shoulder_right']);
  assert.ok(a.head.price < a.shoulder_left.price && a.head.price < a.shoulder_right.price);
  const slope = (a.neckline_2.price - a.neckline_1.price) / (a.neckline_2.index - a.neckline_1.index), neckAt = (x: number) => a.neckline_1.price + slope * (x - a.neckline_1.index);
  assert.ok(slope > 0, 'this neckline rises'); assert.ok(Math.abs(p.lines[0].slope - slope) < 1e-9);
  assert.ok(Math.abs(p.levels.height - (neckAt(a.head.index) - a.head.price)) < 1e-9, 'height = the neckline at the head bar minus the head');
  assert.ok(Math.abs(p.levels.breakout - neckAt(p.times.confirmed!)) < 1e-9, 'the breakout level is the neckline at the breakout bar');
  assert.ok(Math.abs(p.levels.target! - (p.levels.breakout + p.levels.height)) < 1e-9);
  assert.ok(!r.patterns.some(x => x.type === 'triple_bottom'), 'five points are a head and shoulders or a triple, never both');
});

test('tops: the mirrored series gives the mirrored patterns on the same bars', () => {
  for(const [closes, up, down] of [[DOUBLE, 'double_bottom', 'double_top'], [TRIPLE, 'triple_bottom', 'triple_top'], [HS, 'inverse_head_and_shoulders', 'head_and_shoulders']] as const){
    const B = fromCloses(closes), K = 400, a = confirmed(scanPatterns(B, ONLY)), b = confirmed(scanPatterns(mirror(B, K), ONLY));
    assert.deepEqual(a.map(p => p.type), [up]); assert.deepEqual(b.map(p => p.type), [down]);
    assert.deepEqual(b[0].anchors.map(x => [x.role, x.index]), a[0].anchors.map(x => [x.role, x.index]));
    assert.deepEqual(b[0].anchors.map(x => x.kind), a[0].anchors.map(x => x.kind === 'H' ? 'L' : 'H'));
    assert.deepEqual(b[0].times, a[0].times); assert.equal(b[0].stage, a[0].stage);
    for(const k of ['breakout', 'target', 'invalidation'] as const) assert.ok(Math.abs((b[0].levels[k] as number) - (K - (a[0].levels[k] as number))) < 1e-9, `${down} ${k}`);
    assert.ok(Math.abs(b[0].lines[0].slope + a[0].lines[0].slope) < 1e-9, 'the neckline mirrors');
    for(const k of ['height_atr', 'prior_trend', 'bottoms_spread', 'rsi_divergence', 'bb_pctb_last_bottom', 'position_52w', 'close_location_at_ref'])
      assert.ok(Math.abs((b[0].fingerprint[k] as number) - (a[0].fingerprint[k] as number)) < 1e-6, `${down} fingerprint ${k}`);
  }
});

/* CP82 (the user 2026-12-18, mockup v1 of I68's drawing, "Pakai rekomendasi"): the leg into the first bottom (top), drawn by
   I68 as in the reference picture, starts at the engine's `lead_in`, reported as the first anchor: the highest high of the
   stretch before the first bottom 1.4 times as long as the first rise (at least 5 bars), the reading of the agreed mockup.
   It is no point of the shape (times.start, the lines and the levels stay the first bottom's), it is known with the first
   neckline high, the same on the mirror, and fixed on data cut at any bar from then on */
test('the lead-in: the start of the leg into the first bottom, the first anchor, known with the first neckline high (CP82)', () => {
  const { leadInSpan, leadInMinBars } = ONLY.reversal;
  assert.deepEqual([leadInSpan, leadInMinBars], [1.4, 5]);
  for(const closes of [DOUBLE, TRIPLE, HS]){
    for(const [B, d] of [[fromCloses(closes), 1], [mirror(fromCloses(closes), 400), -1]] as const){
      const r = scanPatterns(B, ONLY), p = confirmed(r)[0], [lead, first, neck] = p.anchors;
      assert.equal(lead.role, 'lead_in', p.type); assert.equal(lead.kind, d === 1 ? 'H' : 'L');
      assert.equal(p.times.start, first.index, 'the shape starts at its first bottom, not at the lead-in');
      assert.ok(/^(neckline|neckline_1)$/.test(neck.role), neck.role);
      /* the highest high (lowest low for a top) of the stretch before the first bottom, the earliest of equal ones */
      const w = Math.max(leadInMinBars, Math.round((neck.index - first.index) * leadInSpan)), ext = (i: number) => d === 1 ? B.H[i] : -B.L[i];
      let at = Math.max(0, first.index - w); for(let i = at + 1; i < first.index; i++) if(ext(i) > ext(at)) at = i;
      assert.equal(lead.index, at, p.type); assert.equal(lead.price, d === 1 ? B.H[at] : B.L[at]);
      assert.ok(d * (lead.price - first.price) > 0, 'the leg runs into the first bottom');
      assert.equal(lead.knownAt, neck.knownAt); assert.equal(lead.provisional, false);
      /* fixed from the bar it is known: every scan cut from then on that lists the pattern gives the same lead-in */
      let listed = 0;
      for(let t = neck.knownAt; t <= p.times.confirmed!; t++) {
        const q = scanPatterns(head(B, t + 1), ONLY).patterns.find(x => x.id === p.id);
        if(q) { listed++; assert.deepEqual(q.anchors[0], lead, `${p.type} cut at ${t}`) }
      }
      assert.ok(listed > 0, 'listed before or at its breakout');
    }
  }
  /* a profile without the two numbers is refused */
  for(const k of ['leadInSpan', 'leadInMinBars'] as const) assert.ok(configProblems({ ...ONLY, reversal: { ...ONLY.reversal, [k]: -1 } }).some(x => x.startsWith(`reversal.${k}`)), k);
});

test('a sloping neckline that runs out of the price range ends the pattern: no level at or below zero', () => {
  /* a head and shoulders top whose neckline falls steeply, on prices near zero, that never breaks down */
  const up = path(130, [[104, 10], [118, 4], [96, 6], [106, 6], [101, 4], [103, 60]]);   // inverse shape, a falling neckline, then sideways under it
  const B = mirror(fromCloses(up), 0 + 134), r = scanPatterns(B, { ...FLAG_V0_LOOSE, families: ['reversal'] });
  assert.equal(r.health.status, 'ok');
  for(const p of r.patterns) for(const k of ['breakout', 'invalidation'] as const) assert.ok(p.levels[k] > 0, `${p.id} ${p.stage} ${k} ${p.levels[k]}`);
});

test('stages and causality: seen before the breakout, and a scan of the bars so far says the same', () => {
  for(const closes of [DOUBLE, TRIPLE, HS]){
    const B = fromCloses(closes), full = scanPatterns(B, ONLY), p = confirmed(full)[0];
    assert.ok(p.times.firstSeen < p.times.confirmed!, `${p.type} is seen before it breaks out`);
    const early = scanPatterns(head(B, p.times.confirmed!), ONLY).patterns.find(x => x.id === p.id)!;
    assert.ok(early.stage === 'forming' || early.stage === 'awaiting'); assert.equal(early.levels.conditional, true);
    for(let t = 50; t < B.C.length; t++) assert.deepEqual(knownBy(scanPatterns(head(B, t + 1), ONLY), t), knownBy(full, t), `${p.type} cut ${t}`);
  }
});

/* ---- CP102: doubles and triples on the user's answers (the user 2026-12-19: "terserah dari mana, pokoknya benerin semuanya") ---- */
test('a double bottom reads the decline since the price was last below its first bottom, not an older low (CP102, ANTM 1H Oct)', () => {
  /* an older low at 90, a rally to 130, then the double bottom at 100: the older low is the end of another move */
  const B = fromCloses(path(95, [[90, 8], [130, 15], [100, 12], [114, 5], [100.5, 5], [116, 5], [136, 8]])), f = confirmed(scanPatterns(B, ONLY));
  assert.deepEqual(f.map(p => p.type), ['double_bottom']);
  const pt = f[0].checks.find(c => c.rule === 'prior_trend')!, M = f[0].levels.height;
  assert.ok(Math.abs(Number(pt.value) - (130.2 - 99.8) / M) < 0.05, `the decline is measured from the rally's high: ${pt.value}`);
});

test('a triple whose middle bottom stands apart is none; the double drawn over it is reported (CP102, R2 r15, R3 r12, ANTM 1H Apr)', () => {
  /* bottoms 100, 101.5 and 99.2 under highs 111 and 114: the first two alike (0.11 of the height), the middle one 0.16
     above the last; with extremumTol 0.12 the middle bottom is a smaller swing and the double over it is the pattern (the
     first two bottoms 9 bars apart, so they are no double of their own) */
  const B = fromCloses(path(130, [[100, 12], [111, 4], [101.5, 5], [114, 6], [99.2, 7], [136, 8]])), cfg = { ...ONLY, reversal: { ...ONLY.reversal, extremumTol: 0.12 } };
  const r = scanPatterns(B, cfg), f = confirmed(r);
  assert.deepEqual(f.map(p => p.type), ['double_bottom'], JSON.stringify(r.patterns.map(p => [p.id, p.stage, p.duplicateOf])));
  const ext = f[0].anchors.filter(a => a.role.startsWith('extreme')).map(a => Math.round(a.price)), neck = f[0].anchors.find(a => a.role === 'neckline')!;
  assert.deepEqual(ext, [100, 99]); assert.equal(Math.round(neck.price), 114, 'the neckline is the high the eye takes, over the smaller swing of 111 and 101.5');
  assert.ok((f[0].fingerprint.skipped_points as number) > 0);
  /* the rule refuses it: opened, the same bars are a triple */
  assert.ok(scanPatterns(B, { ...cfg, reversal: { ...cfg.reversal, extremumTol: 0.3 } }).patterns.some(p => p.type === 'triple_bottom' && p.times.confirmed !== null));
});

test('a double or triple breaks out within dtMaxWaitBars of its last bottom (CP102)', () => {
  const slow = path(130, [[100, 12], [114, 5], [100.5, 5], [108, 6], [102, 6], [108, 6], [102, 6], [116, 6], [136, 8]]);
  assert.equal(confirmed(scanPatterns(fromCloses(slow), ONLY)).filter(p => p.type === 'double_bottom').length, 1);
  const r = scanPatterns(fromCloses(slow), { ...ONLY, reversal: { ...ONLY.reversal, dtMaxWaitBars: 10 } });
  assert.equal(confirmed(r).filter(p => p.type === 'double_bottom').length, 0, JSON.stringify(r.patterns.map(p => [p.id, p.stage, p.flags])));
});

test('the lengths of the user\'s sketch: every two bottoms of a triple apart, the two distances and the two humps in proportion, no hump a sliver (gallery R8)', () => {
  /* the sketch: A and B the bars between neighbouring bottoms, X1 and X2 the humps between them, Y the outer legs. TRIPLE
     is even (10 and 10 bars apart, each hump 6 bars across its upper half). In NEAR the first two bottoms stand 4 bars
     apart and the last two 12, with humps of 3 and 8 bars: the limit on bars apart reads the last two only (12), so it
     is a triple until a limit on these lengths is set; each one set refuses NEAR and keeps TRIPLE */
  const NEAR = path(130, [[100, 12], [112, 2], [100.4, 2], [111.4, 6], [100.2, 6], [114, 5], [134, 8]]);
  const at = (c: number[], rule: object) => confirmed(scanPatterns(fromCloses(c), { ...ONLY, reversal: { ...ONLY.reversal, ...rule } })).filter(p => p.type === 'triple_bottom');
  const fig = (p: ScanResult['patterns'][number], rule: string) => p.checks.find(c => c.rule === rule)!.value;
  const even = at(TRIPLE, {})[0], near = at(NEAR, {})[0];
  assert.deepEqual(['every_bottoms_apart', 'bottoms_apart_ratio', 'hump_bars', 'hump_ratio'].map(r => fig(even, r)), [10, 1, 6, 1]);
  assert.deepEqual([fig(near, 'every_bottoms_apart'), fig(near, 'bottoms_apart'), fig(near, 'hump_bars')], [4, 12, 3]);
  assert.ok(Math.abs(fig(near, 'bottoms_apart_ratio') - 4 / 12) < 1e-9); assert.ok(Math.abs(fig(near, 'hump_ratio') - 3 / 8) < 1e-9);
  for(const rule of [{ dtMinPairBars: 5 }, { dtMinPairRatio: 0.34 }, { dtMinHumpBars: 4 }, { dtMinHumpRatio: 0.38 }]){
    assert.equal(at(NEAR, rule).length, 0, JSON.stringify(rule)); assert.equal(at(TRIPLE, rule).length, 1, JSON.stringify(rule));
  }
  for(const rule of [{ dtMinPairBars: 4 }, { dtMinPairRatio: 0.33 }, { dtMinHumpBars: 3 }, { dtMinHumpRatio: 0.37 }]) assert.equal(at(NEAR, rule).length, 1, JSON.stringify(rule));
  /* the fingerprint carries them, the outer legs (Y) with them */
  const f = near.fingerprint;
  assert.deepEqual([f.bottoms_apart_min, f.hump_bars_min, f.hump_bars_ratio, f.first_leg_bars, f.last_leg_bars], [4, 3, 3 / 8, 2, 6]);
  /* a double has one distance and one hump: nothing to compare, and its distance is bottoms_apart */
  const d = confirmed(scanPatterns(fromCloses(DOUBLE), ONLY)).find(p => p.type === 'double_bottom')!;
  assert.equal(d.checks.some(c => ['every_bottoms_apart', 'bottoms_apart_ratio', 'hump_ratio'].includes(c.rule)), false);
  assert.equal(fig(d, 'hump_bars'), d.fingerprint.hump_bars_min); assert.equal(d.fingerprint.hump_bars_ratio, null);
  assert.equal(d.fingerprint.bottoms_apart_min, d.fingerprint.last_two_bottoms_apart);
  assert.equal(confirmed(scanPatterns(fromCloses(DOUBLE), { ...ONLY, reversal: { ...ONLY.reversal, dtMinHumpBars: (fig(d, 'hump_bars') as number) + 1 } })).filter(p => p.type === 'double_bottom').length, 0);
});

test('the band of the user\'s sketch: a triple\'s three bottoms within one band of the height; the double of the level two is what is left (gallery R9)', () => {
  /* the sketch: two lines A and B, "kalau bisa titiknya sejajar jangan ada yang lebih dari A sendiri, atau lebih rendah
     dari B sendiri". TRIPLE is level (its bottoms 0.4 apart on a height of 12.4). In LONE the first two bottoms are level
     and the third stands 1.2 above the second, 1.6 above the first */
  const LONE = path(130, [[100, 12], [112, 5], [100.4, 5], [111.4, 5], [101.6, 5], [114, 5], [134, 8]]);
  const at = (c: number[], rule: object) => confirmed(scanPatterns(fromCloses(c), { ...ONLY, reversal: { ...ONLY.reversal, ...rule } })).filter(p => p.type === 'triple_bottom');
  const fig = (p: ScanResult['patterns'][number], rule: string) => p.checks.find(c => c.rule === rule)!.value as number;
  const near = (v: number, w: number) => assert.ok(Math.abs(v - w) < 1e-9, `${v} is not ${w}`);
  const M = 12.4, even = at(TRIPLE, {})[0], lone = at(LONE, {})[0];
  near(fig(even, 'bottoms_in_band'), 0.4 / M); near(fig(lone, 'bottoms_in_band'), 1.6 / M); near(lone.fingerprint.bottoms_spread as number, 1.6 / M);
  assert.deepEqual([TRIPLE, LONE].map(c => at(c, { dtMaxBand: 0.12 }).length), [1, 0]); assert.equal(at(LONE, { dtMaxBand: 0.13 }).length, 1);
  /* what is left where the triple is refused. In TWO the rise after the second bottom stops 4 under the first neckline
     high and falls back to a third bottom 1.2 above the second: a swing within maxInnerRebound, so the double of the two
     level bottoms is reported (the user on R9 r13, r22, r24: "double bottom"). In LONE that swing is a whole third leg
     (over maxInnerRebound): the double's own rule reads a further bottom there, and nothing is left (R9 r09, r12) */
  const TWO = path(130, [[100, 12], [112, 5], [100.4, 5], [108, 5], [101.6, 5], [114, 5], [134, 8]]);
  const shown = (c: number[], rule: object) => confirmed(scanPatterns(fromCloses(c), { ...ONLY, reversal: { ...ONLY.reversal, necklineTol: 0.35, ...rule } })).map(p => p.type).sort();
  assert.deepEqual(shown(TWO, {}), ['double_bottom', 'triple_bottom']); assert.deepEqual(shown(TWO, { dtMaxBand: 0.12 }), ['double_bottom']);
  assert.deepEqual(shown(LONE, { dtMaxBand: 0.12 }), []);
  /* a double has two bottoms: last_bottom_not_short and the limit on passing the first are its band */
  const d = confirmed(scanPatterns(fromCloses(DOUBLE), ONLY)).find(p => p.type === 'double_bottom')!;
  assert.equal(d.checks.some(c => c.rule === 'bottoms_in_band'), false);
});

test('a double\'s two legs keep a proportion: no sliver of a first leg, no last leg far longer than the pattern is tall (CP132)', () => {
  /* R6 r15: 3 bars up to the neckline, 30 down to the second bottom; r17: a last leg of 60 bars on a pattern of the same
     height. Each is a double with its limit open and none with it set; the even double passes both */
  const at = (c: number[], rule: object) => confirmed(scanPatterns(fromCloses(c), { ...ONLY, reversal: { ...ONLY.reversal, ...rule } })).filter(p => p.type === 'double_bottom');
  const sliver = path(130, [[100, 12], [114, 3], [100.5, 30], [116, 5], [136, 8]]), drift = path(130, [[100, 12], [114, 12], [100.5, 60], [116, 5], [136, 8]]), even = DOUBLE;
  assert.equal(at(sliver, {}).length, 1); assert.equal(at(sliver, { dtMinLegRatio: 0.11 }).length, 0); assert.equal(at(even, { dtMinLegRatio: 0.11 }).length, 1);
  const p = at(drift, {})[0], figure = p.checks.find(c => c.rule === 'last_leg_to_height')!.value;
  assert.ok(Math.abs(figure - 60 / (p.fingerprint.height_atr as number)) < 1e-9, String(figure));
  assert.equal(at(drift, { dtMaxLastLegAtr: figure }).length, 1); assert.equal(at(drift, { dtMaxLastLegAtr: figure - 0.01 }).length, 0); assert.equal(at(even, { dtMaxLastLegAtr: figure - 0.01 }).length, 1);
});

/* ERRORS M1311: the engine read one triple twice, with another bar as its second neckline high (the first reading takes
   the high before a small dip, the second skips the dip and takes the high after it); both were listed. Two readings of
   one type with the same bottoms are one pattern: the first by the group's rank is shown, the other names it */
const TWIN = path(130, [[100, 12], [112, 5], [100.4, 5], [109, 4], [106, 2], [111.4, 4], [100.2, 6], [114, 5], [134, 8]]);
test('one pattern per set of bottoms: a triple read twice with another neckline high is shown once (M1311)', () => {
  const role = (p: ScanResult['patterns'][number], r: string) => p.anchors.filter(a => a.role.startsWith(r)).map(a => a.index);
  for(const [B, type] of [[fromCloses(TWIN), 'triple_bottom'], [mirror(fromCloses(TWIN), 400), 'triple_top']] as const){
    const full = scanPatterns(B, ONLY), read = full.patterns.filter(p => p.type === type && p.times.confirmed !== null);
    assert.equal(read.length, 2, JSON.stringify(full.patterns.map(p => [p.id, p.stage])));
    assert.deepEqual(role(read[0], 'extreme'), role(read[1], 'extreme'), 'the same three bottoms');
    assert.notDeepEqual(role(read[0], 'neckline'), role(read[1], 'neckline'), 'another bar as a neckline high');
    assert.equal(read[0].times.confirmed, read[1].times.confirmed);
    const shown = read.filter(p => !p.duplicateOf), other = read.filter(p => p.duplicateOf);
    assert.equal(shown.length, 1, `${type}: one of the two readings is shown`);
    assert.equal(other[0].duplicateOf, shown[0].id);
    assert.equal(shown[0].fingerprint.skipped_points, 0, 'the reading that skips no point stands for both');
    assert.deepEqual(confirmed(full).map(p => p.type), [type]);
    /* and a scan of the bars so far says the same at every bar: which reading is shown never changes afterwards */
    for(let t = 50; t < B.C.length; t++) assert.deepEqual(knownBy(scanPatterns(head(B, t + 1), ONLY), t), knownBy(full, t), `${type} cut ${t}`);
  }
});

test('a triple\'s second way: one the profile\'s limits refuse passes by a second set of them, with that set\'s limits in its checks; a double has one way (galleries R12, R13)', () => {
  /* NEAR (above): its first two bottoms 4 bars apart. The first way asks 5 between every two, so it refuses NEAR and
     keeps TRIPLE. A second set that asks 4, and a larger move into the pattern, takes NEAR */
  const NEAR = path(130, [[100, 12], [112, 2], [100.4, 2], [111.4, 6], [100.2, 6], [114, 5], [134, 8]]);
  const first = { ...ONLY.reversal, dtMinPairBars: 5 }, second = { ...FIXED, dtMinPairBars: 4, dtMinPriorTrend: 2 };
  const scan = (c: number[], tripleSecond: object | null, more: object = {}) => scanPatterns(fromCloses(c), { ...ONLY, reversal: { ...first, ...more, tripleSecond } as PatternConfig['reversal'] });
  const triples = (r: ScanResult) => confirmed(r).filter(p => p.type === 'triple_bottom'), lim = (p: ScanResult['patterns'][number], rule: string) => p.checks.find(c => c.rule === rule)?.limit;
  assert.equal(triples(scan(NEAR, null)).length, 0);
  const near = triples(scan(NEAR, second));
  assert.equal(near.length, 1); assert.ok(near[0].checks.every(c => c.pass));
  assert.deepEqual([lim(near[0], 'every_bottoms_apart'), lim(near[0], 'prior_trend'), lim(near[0], 'height_atr')], [4, 2, 4], 'the checks state the second way\'s limits, the static ones too');
  const prior = near[0].checks.find(c => c.rule === 'prior_trend')!.value as number, bars = near[0].times.confirmed! - near[0].anchors.find(a => a.role === 'extreme_1')!.index;
  assert.ok(prior > 2 && prior < 3, String(prior));
  assert.equal(triples(scan(NEAR, { ...second, dtMinPriorTrend: prior + 0.01 })).length, 0, 'the second way has every limit of its own: a smaller move into the pattern does not pass it');
  /* what passes the first way is reported as before, with the first way's limits */
  const even = triples(scan(TRIPLE, second)), alone = triples(scan(TRIPLE, null));
  assert.deepEqual(even, alone); assert.deepEqual([lim(even[0], 'every_bottoms_apart'), lim(even[0], 'prior_trend')], [5, 1.5]);
  /* the mark (CP170, the user 2026-12-24: "yg baru terdetect ... pake cara barusan result ini masuk ke lower TF ya"): only
     the triple that passes by the second way carries it; one the first way takes, and a double, do not */
  assert.equal(near[0].flags.lowerTimeframe, true); assert.equal(even[0].flags.lowerTimeframe, undefined);
  assert.ok(confirmed(scan(NEAR, second)).filter(p => p.type !== 'triple_bottom').every(p => p.flags.lowerTimeframe === undefined));
  /* and while it waits for its breakout (CP205 (2), the user 2026-12-25: "Tanda Lower TF muncul sejak sebelum breakout") */
  const waits = (c: number[]) => { const out: (boolean | undefined)[] = []; for(let n = c.length - 30; n <= c.length; n++) for(const p of scan(c.slice(0, n), second).patterns) if(p.type === 'triple_bottom' && p.stage === 'awaiting') out.push(p.flags.lowerTimeframe); return out };
  const wNear = waits(NEAR), wEven = waits(TRIPLE);
  assert.ok(wNear.length >= 1 && wNear.every(x => x === true), JSON.stringify(wNear)); assert.ok(wEven.length >= 1 && wEven.every(x => x === undefined), JSON.stringify(wEven));
  /* a way that ends sooner than the candidate lives states its own limit (the candidate lives by the loosest of its
     ways): NEAR passes both ways' static checks, so it lives by the first way's 150 bars and the second way's shorter
     limit is a check of its own. With the second way alone (the first refuses the move into it), that limit ends the
     candidate and is no check */
  assert.equal(lim(near[0], 'formation_bars'), undefined, 'a limit no tighter than the life\'s is no check');
  const tight = triples(scan(NEAR, { ...second, dtMaxFormationBars: bars }));
  assert.equal(lim(tight[0], 'formation_bars'), bars); assert.equal(triples(scan(NEAR, { ...second, dtMaxFormationBars: bars - 1 })).length, 0);
  const lone = triples(scan(NEAR, { ...second, dtMaxFormationBars: bars }, { dtMinPriorTrend: prior + 0.01 }));
  assert.equal(lone.length, 1); assert.equal(lim(lone[0], 'formation_bars'), undefined);
  assert.equal(triples(scan(NEAR, { ...second, dtMaxFormationBars: bars - 1 }, { dtMinPriorTrend: prior + 0.01 })).length, 0);
  /* a double never reads the second set: its two bottoms 10 bars apart stay refused at 11 */
  const doubles = (tripleSecond: object | null) => confirmed(scan(DOUBLE, tripleSecond, { minSeparation: 11 })).filter(p => p.type === 'double_bottom').length;
  assert.equal(confirmed(scan(DOUBLE, null)).filter(p => p.type === 'double_bottom').length, 1); assert.deepEqual([doubles(null), doubles({ ...second, minSeparation: 4 })], [0, 0]);
  /* the profile: null, or every derived limit and nothing else, each in its limit's range */
  const problems = (tripleSecond: unknown) => configProblems({ ...ONLY, reversal: { ...ONLY.reversal, tripleSecond } as PatternConfig['reversal'] });
  assert.deepEqual(problems(null), []); assert.deepEqual(problems(second), []);
  const { dtMaxBand: _band, ...short } = second;
  assert.deepEqual(problems(short), ['reversal.tripleSecond.dtMaxBand: a number from 0 to 1']);
  assert.deepEqual(problems({ ...second, minHeightAtr: 3 }), ['reversal.tripleSecond.minHeightAtr: not a derived limit']);
  assert.deepEqual(problems({ ...second, minSeparation: 0.5 }), ['reversal.tripleSecond.minSeparation: a whole number from 1 to 500']);
  assert.deepEqual(problems(7), ['reversal.tripleSecond: null or the derived limits']);
});

test('the profiles take the limits of doubles and triples from the derived file (CP102)', async () => {
  const { REVERSAL_DT_LIMITS, REVERSAL_TRIPLE_SECOND } = await import('../src/calibration.ts');
  /* the second way: the derived set, the same keys as the limits (or none) */
  for(const [cfg, d] of [[FLAG_V0, REVERSAL_TRIPLE_SECOND.strict], [FLAG_V0_LOOSE, REVERSAL_TRIPLE_SECOND.loose]] as const){
    assert.deepEqual(cfg.reversal.tripleSecond, d);
    if(d) assert.deepEqual(Object.keys(d), Object.keys(REVERSAL_DT_LIMITS.strict));
  }
  for(const [cfg, d] of [[FLAG_V0, REVERSAL_DT_LIMITS.strict], [FLAG_V0_LOOSE, REVERSAL_DT_LIMITS.loose]] as const)
    for(const [k, v] of Object.entries(d)) assert.equal((cfg.reversal as unknown as Record<string, number>)[k], v, k);
  assert.deepEqual(configProblems(FLAG_V0), []); assert.deepEqual(configProblems(FLAG_V0_LOOSE), []);
});
