/* EXEC-CHART-PATTERNS: the tight flag (a pole and one pullback) on SYNTHETIC series: the rules and the timing, not
   evidence of accuracy on market data. */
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
const ONLY: PatternConfig = { ...FLAG_V0, families: ['tight_flag'] };
const confirmed = (r: ScanResult) => r.patterns.filter(p => p.times.confirmed !== null && !p.duplicateOf);
const show = (r: ScanResult) => JSON.stringify(r.patterns.map(p => [p.id, p.stage, p.duplicateOf, p.flags]));
/* a base long enough for the profile's history, a dip that ends it (the pole's start), a pole of 30 in 8 bars, a
   pullback of 9 in 5 bars, the breakout */
const TIGHT = path(104, [[106, 10], [104, 10], [100, 4], [130, 8], [121, 5], [145, 8]]);

test('tight flag: a pole, one pullback, a close above the line over the pullback\'s highs; target = line + pole', () => {
  const B = fromCloses(TIGHT), r = scanPatterns(B, ONLY), f = confirmed(r);
  assert.equal(r.health.status, 'ok');
  assert.deepEqual(f.map(p => p.type), ['bullish_tight_flag'], show(r));
  const p = f[0], a = Object.fromEntries(p.anchors.map(x => [x.role, x])), t = p.times.confirmed!;
  assert.deepEqual(p.anchors.map(x => [x.role, x.kind]), [['pole_start', 'L'], ['pole_end', 'H'], ['pullback_low', 'L']]);
  assert.equal(a.pole_start.index, 53); assert.equal(a.pole_end.index, 61); assert.ok(Math.abs(a.pole_end.price - 130.2) < 1e-9); assert.equal(a.pullback_low.index, 66);
  const pole = a.pole_end.price - a.pole_start.price, up = p.lines.find(l => l.role === 'upper')!;
  assert.ok(up.slope < -1, 'the line falls with the pullback (about 1.8 a bar), not level from the top');
  const lineAt = (x: number) => up.a.price + up.slope * (x - up.a.index);
  assert.ok(Math.abs(p.levels.breakout - lineAt(t)) < 1e-9 && Math.abs(p.levels.height - pole) < 1e-9);
  assert.ok(Math.abs(p.levels.target! - (p.levels.breakout + pole)) < 1e-9); assert.equal(p.levels.invalidation, a.pullback_low.price);
  assert.equal(t, 67, 'the first close above the line, the bar after the low'); assert.ok(B.C[t] > lineAt(t));
  /* no high of the way down stands above the line, and one rests on it */
  for(let x = 61; x <= 66; x++) assert.ok(B.H[x] <= lineAt(x) + 1e-9, `bar ${x}`);
  assert.ok([61, 62, 63, 64, 65, 66].some(x => Math.abs(B.H[x] - lineAt(x)) < 1e-9));
  assert.ok(p.anchors.every(x => x.knownAt <= t) && p.times.firstSeen >= a.pole_end.knownAt);
  assert.equal(patternSignals(r).bullish_tight_flag[t], 1); assert.equal(patternSignals(r).bullish_tight_flag.reduce((x, y) => x + y, 0), 1);
  assert.ok(p.checks.every(c => c.pass) && p.checks.some(c => c.rule === 'line_anchor_span') && p.checks.some(c => c.rule === 'pole_atr'));
  for(const k of ['pole_speed', 'pole_angle_deg', 'pole_pct_per_bar', 'pole_r2', 'rollback', 'duration_ratio', 'adx7_pole_end', 'pullback_bars', 'line_drift']) assert.ok(k in p.fingerprint, k);
  assert.ok(Math.abs((p.fingerprint.rollback as number) - (130.2 - 120.8) / pole) < 1e-9);
});

test('no tight flag: a pullback too shallow or too deep; each is one once its rule is taken away', () => {
  const shallow = fromCloses(path(104, [[106, 10], [104, 10], [100, 4], [130, 8], [128, 4], [145, 8]]));                 // gives back 8% of the pole
  assert.equal(confirmed(scanPatterns(shallow, ONLY)).length, 0, show(scanPatterns(shallow, ONLY)));
  assert.deepEqual(confirmed(scanPatterns(shallow, { ...ONLY, tight: { ...ONLY.tight, minRollback: 0 } })).map(p => p.type), ['bullish_tight_flag']);
  const deep = fromCloses(path(104, [[106, 10], [104, 10], [100, 4], [130, 8], [108, 6], [145, 8]]));                    // gives back 74%
  assert.equal(confirmed(scanPatterns(deep, ONLY)).length, 0, show(scanPatterns(deep, ONLY)));
  assert.deepEqual(confirmed(scanPatterns(deep, { ...ONLY, maxRollback: 0.9 })).map(p => p.type), ['bullish_tight_flag']);
});

test('a rebound that wins back part of a larger fall is no pole (it is the fall\'s own correction)', () => {
  /* a fall of 40, a rebound of 16, a small pullback, a push up: by the rebound alone a pole and a tight flag */
  const B = fromCloses(path(140, [[141, 10], [140, 10], [100, 10], [116, 6], [112, 4], [125, 6]])), r = scanPatterns(B, ONLY);
  assert.equal(confirmed(r).filter(p => p.type === 'bullish_tight_flag').length, 0, show(r));
  const free = confirmed(scanPatterns(B, { ...ONLY, maxPriorMove: 100 })).filter(p => p.type === 'bullish_tight_flag');
  assert.equal(free.length, 1, 'with the rule taken away the rebound reads as a pole');
  assert.ok((free[0].fingerprint.pole_prior_move as number) > 2);
});

test('the mirror: a bearish tight flag breaks down by the same rules', () => {
  const up = confirmed(scanPatterns(fromCloses(TIGHT), ONLY))[0], r = scanPatterns(mirror(fromCloses(TIGHT), 260), ONLY), f = confirmed(r);
  assert.deepEqual(f.map(p => p.type), ['bearish_tight_flag'], show(r));
  const p = f[0];
  assert.equal(p.dir, -1); assert.equal(p.times.confirmed, up.times.confirmed);
  for(const k of ['breakout', 'target', 'invalidation'] as const) assert.ok(Math.abs((p.levels[k] as number) - (260 - (up.levels[k] as number))) < 1e-9, k);
  assert.ok(p.lines.find(l => l.role === 'lower')!.slope > 0, 'on the real chart the line is the lower one and rises');
  /* the phase profile is seen from the pole's side: +DI and -DI change places, the signed series change sign (the
     series a mirror K - price leaves symmetric; ROC, ATR% and the Bollinger width divide by the price and are not) */
  for(const name of ['di_plus', 'di_minus', 'ema_slope', 'rsi', 'smi', 'macd_hist']) for(const ph of ['pole', 'flag', 'breakout']){
    const k = `${name}_${ph}_change`, x = p.fingerprint[k] as number, y = up.fingerprint[k] as number;
    assert.ok(Number.isFinite(x) && Math.abs(x - y) < 1e-6, `${k}: ${x} against ${y}`);
  }
  assert.ok((up.fingerprint.di_plus_pole_change as number) > 0 && (up.fingerprint.rsi_pole_change as number) > 0 && (up.fingerprint.rsi_flag_change as number) < 0 && (up.fingerprint.rsi_breakout_change as number) > 0);
});

test('causal: a scan of the bars so far gives what the full scan fixes by then, at every cut', () => {
  for(const B of [fromCloses(TIGHT), mirror(fromCloses(TIGHT), 260)]){
    const full = scanPatterns(B, ONLY), n = B.C.length;
    for(let t = 50; t < n; t++) assert.deepEqual(knownBy(scanPatterns(head(B, t + 1), ONLY), t), knownBy(full, t), `cut ${t}`);
  }
});

test('the textbook mark of a tight flag: a pause of at least textbookMinPauseBars; it gates nothing', () => {
  const B = fromCloses(TIGHT), f = confirmed(scanPatterns(B, ONLY))[0], pause = f.times.confirmed! - f.anchors[1].index;
  const withMin = (n: number) => confirmed(scanPatterns(B, { ...ONLY, tight: { ...ONLY.tight, textbookMinPauseBars: n } }));
  assert.equal(f.flags.textbook, pause >= ONLY.tight.textbookMinPauseBars);
  assert.equal(withMin(pause)[0].flags.textbook, true);
  assert.equal(withMin(pause + 1)[0].flags.textbook, false);
  assert.deepEqual(withMin(pause + 1).map(p => [p.id, p.stage]), withMin(pause).map(p => [p.id, p.stage]));
});
