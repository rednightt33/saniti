/* EXEC-CHART-PATTERNS: the sideways channel and its break (sideways.ts) on SYNTHETIC series: the rules and the timing,
   not evidence of accuracy on market data. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { entryBars } from '../src/sideways.ts';
import { FLAG_V0, patternSignals, scanPatterns, type PatternConfig, type ScanResult } from '../src/index.ts';

interface Raw { O: number[]; H: number[]; L: number[]; C: number[]; V: number[]; T: string[] }
function fromCloses(closes: number[], wick = 0.2): Raw {
  const B: Raw = { O: [], H: [], L: [], C: [], V: [], T: [] };
  closes.forEach((c, i) => { const o = i ? closes[i - 1] : c; B.O.push(o); B.C.push(c); B.H.push(Math.max(o, c) + wick); B.L.push(Math.min(o, c) - wick); B.V.push(1000); B.T.push('b' + String(i).padStart(4, '0')) });
  return B;
}
const mirror = (B: Raw, K: number): Raw => ({ O: B.O.map(v => K - v), C: B.C.map(v => K - v), H: B.L.map(v => K - v), L: B.H.map(v => K - v), V: B.V.slice(), T: B.T.slice() });
const head = (B: Raw, n: number): Raw => ({ O: B.O.slice(0, n), H: B.H.slice(0, n), L: B.L.slice(0, n), C: B.C.slice(0, n), V: B.V.slice(0, n), T: B.T.slice(0, n) });
/* a steep fall from 350 to 100 over 50 bars (so that no box holds its tail), then `swings` swings between 100 and 110 (`per` bars each way), then a run to `to` */
function series(swings: number, to: number, per = 4): number[] {
  const c: number[] = [];
  for(let i = 0; i <= 50; i++) c.push(350 - 5 * i);
  for(let k = 0; k < swings; k++) for(let i = 1; i <= per; i++) c.push(k % 2 === 0 ? 100 + 10 / per * i : 110 - 10 / per * i);
  const from = c[c.length - 1], n = 6; for(let i = 1; i <= n; i++) c.push(from + (to - from) * i / n);
  return c;
}
/* the rules under test stand on limits written here, so a new answer set (calibration.ts) moves no test */
const LIMITS = { minBars: 20, maxBars: 86, minTouches: 4, minEach: 1, minSwings: 4, maxOneSide: 0.5, minCross: 4, maxSlope: 0.6, maxBow: 0.3, minHeightAtr: 1, maxShare: 0.6, minEntryBars: 0, maxHead: 1, maxHalves: 2, minTurns: 0, maxLevel: 1, maxStep: 1, maxFar: 1, minReal: 0, maxFull: 0, fullBars: 0, maxSecond: 1, minPrices: 0, minLeg: 0 };
const ONLY: PatternConfig = { ...FLAG_V0, families: ['sideways'], sideways: { ...FLAG_V0.sideways, main: LIMITS, low: LIMITS, lowerTfSize: 8 } };
const limits = (o: Partial<typeof LIMITS>): PatternConfig => ({ ...ONLY, sideways: { ...ONLY.sideways, main: { ...LIMITS, ...o }, low: { ...LIMITS, ...o } } });
const confirmed = (r: ScanResult) => r.patterns.filter(p => p.times.confirmed !== null && !p.duplicateOf);
const show = (r: ScanResult) => JSON.stringify(r.patterns.map(p => [p.id, p.stage, p.duplicateOf, p.flags, p.fingerprint, p.checks.filter(c => !c.pass).map(c => c.rule)]));

test('sideways channel: a level box whose two lines are touched several times, then a close above it; mirrored below it', () => {
  const B = fromCloses(series(9, 125)), r = scanPatterns(B, ONLY), f = confirmed(r);
  assert.deepEqual(f.map(p => p.type), ['resistance_breakout'], show(r));
  const p = f[0], t = p.times.confirmed!;
  /* the lines are the highest and the lowest candle BODY of the box (the user 2026-12-25); a wick stands out of it */
  assert.ok(Math.abs(p.levels.breakout - 110) < 1e-9 && B.C[t] > 110 && B.C[t - 1] <= 110 && Math.max(...B.H.slice(p.anchors[0].index, t)) > 110.1, show(r));
  assert.ok(Math.abs(p.levels.invalidation - 100) < 1e-9 && Math.abs(p.levels.target! - 120) < 1e-9);
  const g = p.fingerprint as Record<string, number>;
  assert.ok(g.line_touches === g.upper_line_touches + g.lower_line_touches && g.line_touches >= 6 && g.one_side < 0.4 && g.middle_crossings >= 6, show(r));
  assert.ok(Math.abs(g.closes_slope) < 0.3 && Math.abs(g.closes_bow) < 0.2, show(r));
  assert.equal(g.box_bars, t - p.anchors[0].index); assert.ok(g.box_bars >= 30); assert.equal(patternSignals(r).resistance_breakout[t], 1);
  assert.deepEqual(p.lines.map(l => [l.role, l.a.price, l.b.index]).sort(), [['lower', 100, t - 1], ['upper', 110, t - 1]]);
  /* nothing is listed before the break (one box per start bar would be listed many times), and nothing is dated early */
  const before = scanPatterns(head(B, t), ONLY);
  assert.deepEqual([before.patterns.length, before.events.length], [0, 0]);
  assert.deepEqual(r.events.filter(e => e.id === p.id).slice(0, 1).map(e => [e.type, e.t]), [['confirmed', t]]); assert.deepEqual([p.times.firstSeen, p.times.structureComplete], [t, t]);
  const m = confirmed(scanPatterns(mirror(B, 500), ONLY));
  assert.deepEqual(m.map(x => [x.type, x.times.confirmed, x.levels.breakout]), [['support_breakdown', t, 500 - 110]]);
});

test('sideways channel: one far wick moves neither line and does not hold the break back (ERRORS M1340)', () => {
  const B = fromCloses(series(9, 125)), W = { ...B, H: B.H.slice() }; W.H[70] = 135;
  const a = confirmed(scanPatterns(B, ONLY)), b = confirmed(scanPatterns(W, ONLY));
  assert.ok(a.length === 1); assert.deepEqual(b.map(p => [p.times.confirmed, p.levels.breakout, p.levels.invalidation]), a.map(p => [p.times.confirmed, p.levels.breakout, p.levels.invalidation]));
});

test('sideways channel: the lower-timeframe mark is a box small on the chart, its height first and its length with it; the mark gates nothing', () => {
  /* the box after the fall from 350 is low: marked; the same box where the prices before it moved as little is tall: not (the
     user on gallery SE7: the higher the gap between the two lines, the likelier the chart's own timeframe) */
  const ANY = limits({ maxShare: 1 }), low = fromCloses(series(9, 125)), flat = fromCloses(Array.from({ length: 51 }, (_, i) => 105 + (i % 4 < 2 ? 8 : -8)).concat(series(9, 125).slice(51)));
  const f = confirmed(scanPatterns(low, ANY)), g = confirmed(scanPatterns(flat, ANY)), size = (p: ScanResult['patterns'][0]) => p.fingerprint.box_size as number;
  assert.ok(f.length >= 1 && f.every(p => p.flags.lowerTimeframe === true && size(p) < 8 && (p.fingerprint.box_bars as number) >= 30), show(scanPatterns(low, ANY)));
  assert.ok(g.length >= 1 && g.every(p => p.flags.lowerTimeframe === undefined && size(p) >= 8), show(scanPatterns(flat, ANY)));
  for(const p of [...f, ...g]) assert.ok(Math.abs(size(p) - (p.fingerprint.box_height_to_range as number) * (p.fingerprint.box_bars as number)) < 1e-9);
  const all = confirmed(scanPatterns(low, { ...ANY, sideways: { ...ANY.sideways, lowerTfSize: 0 } }));
  assert.deepEqual(all.map(p => [p.id, p.times.confirmed, p.flags.lowerTimeframe]), f.map(p => [p.id, p.times.confirmed, undefined]));
});

test('no sideways channel: too few touches, a box under the least length, a trend, a hump that meets its line only at its ends', () => {
  /* the user's rule (2026-12-16): each line touched several times. One swing down and up touches each line once */
  assert.deepEqual(confirmed(scanPatterns(fromCloses(series(9, 125)), { ...ONLY, sideways: { ...ONLY.sideways, main: { ...LIMITS, minTouches: 20 }, low: { ...LIMITS, minTouches: 20 } } })), []);
  assert.deepEqual(confirmed(scanPatterns(fromCloses(series(3, 125)), ONLY)), []);                    // 12 bars: under the least length
  const up: number[] = []; for(let i = 0; i < 120; i++) up.push(100 + i + (i % 4 < 2 ? 1 : -1));
  assert.deepEqual(confirmed(scanPatterns(fromCloses(up), ONLY)), []);
  /* a rise into a round hump and back down: it meets its lower line only where it starts and ends */
  const hump = (rule: object) => { const c: number[] = []; for(let i = 0; i <= 40; i++) c.push(20 + 2 * i); for(let i = 1; i <= 40; i++) c.push(100 + 30 * Math.sin(Math.PI * i / 41) + (i % 4 < 2 ? 4 : 0)); c.push(97, 90, 85); return confirmed(scanPatterns(fromCloses(c), limits({ minCross: 0, ...rule }))) };
  assert.deepEqual(hump({}).map(p => [p.type, p.fingerprint.box_bars, p.fingerprint.closes_bow]), []);
  assert.ok(hump({ maxBow: 1, maxOneSide: 1, minTouches: 1, minSwings: 1, maxShare: 1 }).length >= 1);
  /* the family adds its own types and takes no other pattern's place */
  const B = fromCloses(series(9, 125)), without = scanPatterns(B, { ...FLAG_V0, families: FLAG_V0.families.filter(x => x !== 'sideways') }), withIt = scanPatterns(B, FLAG_V0);
  assert.deepEqual(withIt.patterns.filter(p => p.type !== 'resistance_breakout' && p.type !== 'support_breakdown').map(p => [p.id, p.stage, p.duplicateOf]),
    without.patterns.map(p => [p.id, p.stage, p.duplicateOf]));
});

test('sideways channel: one structure is reported once; a break whose price came back past the middle leaves room for the next', () => {
  const base = series(9, 114), on = [...base, 115, 114.6, 115.4, 114.8, 115.6, 116.4, 117.2], back = [...base]; for(let k = 0; k < 6; k++) for(let i = 1; i <= 4; i++) back.push(k % 2 === 0 ? 114 - 3.5 * i : 100 + 3.5 * i); back.push(120, 124);
  const ups = (c: number[]) => { const r = scanPatterns(fromCloses(c), ONLY); return { shown: confirmed(r).filter(p => p.type === 'resistance_breakout'), signals: Array.from(patternSignals(r).resistance_breakout).filter(Boolean).length } };
  assert.equal(ups(on).shown.length, 1); assert.equal(ups(on).signals, 1);
  assert.ok(ups(back).shown.length >= 2, String(ups(back).shown.length));
});

test('sideways channel: no candle body stands outside the box before the breakout (the user 2026-12-25)', () => {
  /* one candle opens and closes above the swings in the middle of the box: the line goes up to its body, so the closes at
     111 and 112 after it break nothing; its wick alone moves no line */
  const c = series(12, 125), at = 50 + 24, B = fromCloses(c); c[at] = 113; const O = fromCloses(c);
  const a = confirmed(scanPatterns(B, ONLY)), b = confirmed(scanPatterns(O, ONLY));
  for(const [R, ps] of [[B, a], [O, b]] as const) for(const p of ps) for(let x = p.anchors[0].index; x < p.times.confirmed!; x++){
    const open = x === p.anchors[0].index ? R.C[x] : R.O[x];
    assert.ok(Math.max(open, R.C[x]) <= Math.max(p.levels.breakout, p.levels.invalidation) + 1e-9 && Math.min(open, R.C[x]) >= Math.min(p.levels.breakout, p.levels.invalidation) - 1e-9, `${p.id} bar ${x}`);
  }
  assert.ok(a.length > 0 && b.length > 0);
});

test('sideways channel: the zigzag: a box whose price stays on one side for most of its bars is none', () => {
  /* the same touches of both lines and as many bars; the second holds its lower half for its last two thirds */
  const base = series(8, 104).slice(0, 51 + 32), quiet = [...base, ...Array.from({ length: 40 }, (_, i) => 100.5 + (i % 4 < 2 ? 1 : 0)), 112, 118], brisk = [...base, ...Array.from({ length: 40 }, (_, i) => 105 + 5 * Math.sin(i / 2.2)), 112, 118];
  const of = (x: number[], o = {}) => confirmed(scanPatterns(fromCloses(x), limits(o))).filter(p => p.type === 'resistance_breakout' && (p.fingerprint.box_bars as number) >= 60);
  assert.equal(of(quiet).length, 0); assert.ok(of(brisk).length >= 1); assert.ok(of(quiet, { maxOneSide: 1, minCross: 0, maxBow: 1, maxSlope: 5, minTouches: 1, minSwings: 1 }).length >= 1);
});

test('sideways channel: a V is none: each side of the box is visited twice', () => {
  /* down, a stay at the low with small swings, and up again: up, down, up is three; a second visit to the top makes five */
  const leg = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a + (b - a) * (i + 1) / n), rise = leg(20, 110, 40), end = [116, 122];
  const vee = [...rise, ...leg(110, 100, 10), 101, 100, 101.5, 100.5, 101, 100, ...leg(100, 110, 10), ...end], wave = [...rise, ...leg(110, 100, 7), ...leg(100, 110, 7), ...leg(110, 100, 7), ...leg(100, 109.5, 6), ...end];
  const of = (x: number[], minSwings: number) => scanPatterns(fromCloses(x), limits({ minCross: 0, maxBow: 1, maxOneSide: 1, minTouches: 2, minSwings })).patterns.filter(p => p.type === 'resistance_breakout' && !p.duplicateOf).map(p => [p.anchors[0].index, p.fingerprint.side_swings as number]);
  assert.deepEqual(of(vee, 3)[0], [42, 3]);                                                      // the V itself, from its first top
  assert.ok(of(vee, 4).every(([start, swings]) => start !== 42 && swings >= 4)); assert.ok(of(wave, 4).length === 1 && of(wave, 4)[0][1] >= 4);
});

test('sideways channel: a box right under a spike is none (the user on gallery SM1: the peak is no part of the channel)', () => {
  /* a quiet stretch at 98, one candle up through the whole box to 125, one back, then level swings between 100 and 110 */
  const quiet = Array.from({ length: 50 }, (_, i) => 96 + (i % 3)), swing = series(9, 125).slice(51), spike = [...quiet, 125, 110, ...swing], slow = [...quiet, ...Array.from({ length: 9 }, (_, i) => 99 + 3 * i), 118, 112, ...swing];
  const of = (x: number[], minEntryBars: number) => confirmed(scanPatterns(fromCloses(x), limits({ maxShare: 1, minEntryBars }))).filter(p => p.type === 'resistance_breakout').map(p => [p.anchors[0].index, p.fingerprint.entry_bars as number]);
  assert.ok(of(spike, 0).some(([, entry]) => entry <= 5)); assert.ok(of(spike, 6).every(([, entry]) => entry >= 6));
  assert.ok(of(slow, 6).length >= 1);                                                             // the same peak reached slowly
  /* read on prices, whichever way the box breaks: in the mirrored view the peak stands under the view's lower line */
  const B = fromCloses(spike), v = (d: 1 | -1) => ({ d, cl: Float64Array.from(B.C, x => d * x), op: Float64Array.from(B.O, x => d * x) });
  assert.equal(entryBars(v(1), 51, 110, 100, 0.3), 1); assert.equal(entryBars(v(-1), 51, -100, -110, 0.3), 1);   // the spike candle opens under the box
  const M = mirror(B, 500), w = (d: 1 | -1) => ({ d, cl: Float64Array.from(M.C, x => d * x), op: Float64Array.from(M.O, x => d * x) });
  assert.equal(entryBars(w(1), 51, 400, 390, 0.3), 60);                                           // a sharp low before the box is no peak
});

test('sideways channel: each line is touched at least minEach times, and a box under minBars is none', () => {
  const B = fromCloses(series(9, 125)), of = (o: Partial<typeof LIMITS>) => confirmed(scanPatterns(B, limits(o)));
  const each = of({}).map(p => Math.min(p.fingerprint.upper_line_touches as number, p.fingerprint.lower_line_touches as number)), bars = of({}).map(p => p.fingerprint.box_bars as number);
  assert.ok(each.length > 0 && Math.min(...each) >= 2); assert.equal(of({ minEach: Math.max(...each) + 5 }).length, 0);
  assert.equal(of({ minBars: Math.max(...bars) + 40, maxBars: 200 }).length, 0);
});

test('sideways channel: both halves of the box reach both lines (halves_apart), and the bars of a leg are read from line to line', async () => {
  const { boxTurns, halvesApart } = await import('../src/sideways.ts');
  const read = (C: number[], least = 0.6) => { const b = fromCloses(C), v = { cl: b.C, op: b.O }, e = C.length - 1, top = Math.max(...C, ...b.O.slice(1)), bot = Math.min(...C, ...b.O.slice(1)); return { halves: halvesApart(v as never, 0, e, top, bot), ...boxTurns(v as never, 0, e, top, bot, least) } };
  /* up and down between 100 and 110, five bars a leg */
  const wave = Array.from({ length: 41 }, (_, i) => { const x = i % 10; return 100 + 2 * (x <= 5 ? x : 10 - x) });
  assert.ok(read(wave).halves < 1e-9 && Math.abs(read(wave).leg - 5) < 1e-9 && read(wave).turns === 9, JSON.stringify(read(wave)));
  /* gallery SE8 g04: the first half stays low, the second one high, each line held by one of them */
  const stairs = wave.map((c, i) => 100 + (c - 100) * 0.6 + (i > 20 ? 4 : 0));
  assert.ok(read(stairs).halves > 0.7, String(read(stairs).halves));
  /* the same read upside down and back to front */
  const flip = stairs.map(c => 210 - c); assert.ok(Math.abs(read(flip).halves - read(stairs).halves) < 1e-9 && Math.abs(read(flip).leg - read(stairs).leg) < 1e-9 && read(flip).turns === read(stairs).turns);
  /* a bowl turns twice and once: two highs, one low */
  assert.equal(read(Array.from({ length: 41 }, (_, i) => 100 + Math.abs(i - 20) / 2)).turns, 3);
  const B = fromCloses(series(9, 125)), all = confirmed(scanPatterns(B, limits({}))), worst = Math.min(...all.map(p => p.fingerprint.halves_apart as number)), quick = Math.max(...all.map(p => p.fingerprint.leg_bars as number));
  assert.ok(all.length > 0 && quick > 0); assert.equal(confirmed(scanPatterns(B, limits({ maxHalves: 0 }))).filter(p => (p.fingerprint.halves_apart as number) > 0).length, 0); assert.ok(Number.isFinite(worst));
  assert.equal(confirmed(scanPatterns(B, limits({ minLeg: quick + 50 }))).length, 0);
  const turns = Math.max(...all.map(p => p.fingerprint.turns as number)); assert.ok(turns >= 4); assert.equal(confirmed(scanPatterns(B, limits({ minTurns: turns + 50 }))).length, 0);
});

test('sideways channel: a box reads the same from both sides, a close on its middle included (ERRORS M1341)', async () => {
  const { boxFigures, boxTurns, halvesApart, levelOf, realSwings, stepOf } = await import('../src/sideways.ts');
  /* closes that stop on the middle on their way: 105 of 100 to 110 */
  const C = [100, 105, 110, 105, 104, 105, 106, 105, 100, 105, 110, 107, 105, 103, 100, 105, 110, 105, 105, 108], b = fromCloses(C), S = FLAG_V0.sideways, e = C.length - 1, neg = (v: number[]) => v.map(x => -x);
  const up = { d: 1 as const, hi: b.H, lo: b.L, cl: b.C, op: b.O }, down = { d: -1 as const, hi: neg(b.L), lo: neg(b.H), cl: neg(b.C), op: neg(b.O) };
  const read = (v: typeof up | typeof down, top: number, bot: number) => { const f = boxFigures(v as never, 0, e, top, bot, 1, S); return { touches: f.touches, swings: f.swings, cross: f.cross, one: f.oneSide, slope: Math.abs(f.slope), bow: Math.abs(f.bow), halves: halvesApart(v, 0, e, top, bot), ...boxTurns(v, 0, e, top, bot, 0.6), level: levelOf(v, 0, e, top, bot, 0.4), step: stepOf(v, 0, e, top, bot, 0.6, v.d === 1 ? 'top' : 'low'), far: stepOf(v, 0, e, top, bot, 0.6, v.d === 1 ? 'low' : 'top'), ...(({ real, held, full }) => ({ real, held: +held, full }))(realSwings(v, 0, e, top, bot, 0.5)) } };
  const a = read(up, 110, 100), z = read(down, -100, -110);
  for(const k of Object.keys(a) as (keyof typeof a)[]) assert.ok(Math.abs(a[k] - z[k]) < 1e-9, `${k}: ${a[k]} read up, ${z[k]} read down`);
  assert.ok(a.cross >= 4, JSON.stringify(a));
});

test('sideways channel: a fat box holds two level tops and two level bottoms (the user on gallery SM4)', async () => {
  const { levelOf } = await import('../src/sideways.ts');
  const path = (P: number[]) => P.slice(1).flatMap((p, j) => Array.from({ length: 6 }, (_, i) => P[j] + (p - P[j]) * i / 6)).concat(P[P.length - 1]);
  const level = (P: number[]) => { const b = fromCloses(path(P)), top = Math.max(...P), bot = Math.min(...P); return levelOf({ cl: b.C, op: b.O, hi: b.C, lo: b.C } as never, 0, b.C.length - 1, top, bot, 0.4) };
  assert.ok(level([100, 110, 100, 110, 100]) < 1e-9);
  assert.ok(Math.abs(level([109, 103, 110, 100, 110]) - 0.3) < 1e-9, String(level([109, 103, 110, 100, 110])));   // s13: the first bottom stops short of the line
  assert.equal(level([110, 100, 110]), 1);                                                                       // one bottom alone
  /* the rule asks it of a box at least fatFrom as high as the range around it, and of no other */
  const B = fromCloses(series(9, 125)), any = confirmed(scanPatterns(B, limits({ maxShare: 1 })));
  assert.ok(any.length > 0 && any.every(p => (p.fingerprint.box_height_to_range as number) >= FLAG_V0.sideways.fatFrom || p.fingerprint.tops_bottoms_level === 0));
});

test('sideways channel: tops 1 and 2 stand level, on their bodies or on their wicks (the sketch of gallery SM5)', async () => {
  const { stepOf } = await import('../src/sideways.ts');
  const path = (P: number[]) => P.slice(1).flatMap((p, j) => Array.from({ length: 6 }, (_, i) => P[j] + (p - P[j]) * i / 6)).concat(P[P.length - 1]);
  const step = (P: number[], wick: Record<number, number> = {}) => { const b = fromCloses(path(P)), hi = b.C.map((c, i) => wick[i] ?? c); return stepOf({ cl: b.C, op: b.O, hi, lo: b.C } as never, 0, b.C.length - 1, Math.max(...P), Math.min(...P), 0.6, 'top') };
  assert.ok(step([100, 110, 100, 110, 100]) < 1e-9);
  assert.ok(Math.abs(step([100, 110, 100, 107, 100, 110]) - 0.3) < 1e-9);                 // the second top stops short of the first
  assert.ok(step([100, 110, 100, 107, 100, 110], { 18: 110 }) < 1e-9);                      // its wick reaches it
  const B = fromCloses(series(9, 125)), all = confirmed(scanPatterns(B, limits({}))), most = Math.max(...all.map(p => p.fingerprint.tops_step as number));
  assert.ok(all.length > 0 && confirmed(scanPatterns(B, limits({ maxStep: 0 }))).every(p => p.fingerprint.tops_step === 0) && most < 1);
  assert.ok(confirmed(scanPatterns(B, limits({ maxFar: 0 }))).every(p => p.fingerprint.bottoms_step === 0));       // the other line, gallery SM6
});

test('sideways channel: a box starts on one of its lines, and a second try at the same line is no second box (gallery SM5 t01)', () => {
  /* a channel from 100 to 110 after a stretch in its middle, a close over the line, one back just inside, and the next over it */
  const wave = Array.from({ length: 61 }, (_, i) => { const x = i % 20; return 100 + (x <= 10 ? x : 20 - x) }), after = (back: number) => fromCloses([...Array.from({ length: 70 }, (_, i) => 105 + (i % 2) * 0.4), ...wave.slice(5), ...[102, 104, 106, 108, 112, back, 114, 115, 116]]);
  const run = (back: number) => confirmed(scanPatterns(after(back), limits({ maxShare: 1 }))).filter(p => p.dir === 1);
  const near = run(109), far = run(103);
  assert.equal(near.filter(p => (p.times.confirmed as number) > 125).length, 1, show(scanPatterns(after(109), limits({ maxShare: 1 }))));
  assert.ok(far.length >= near.length);                                                      // back past the middle: what forms next may be a box of its own
  for(const p of [...near, ...far]){ const b = after(109), s = p.anchors[0].index, up = p.lines.find(l => l.role === 'upper')!.a.price, dn = p.lines.find(l => l.role === 'lower')!.a.price, z = FLAG_V0.sideways.touchZone * (up - dn); assert.ok(b.H[s] >= up - z - 1e-9 || b.L[s] <= dn + z + 1e-9, `${s}`) }
});

test('sideways channel: a real swing is a turn the price came to and left again (the user on gallery SM7)', async () => {
  const { realSwings } = await import('../src/sideways.ts');
  const leg = (P: number[]) => P.slice(1).flatMap((p, j) => Array.from({ length: 6 }, (_, i) => P[j] + (p - P[j]) * i / 6)).concat(P[P.length - 1]);
  /* the box starts at the 6 bars' end of `before`; its bars run through `P` */
  const read = (before: number, P: number[]) => { const b = fromCloses(leg([before, ...P])), s = 6, e = b.C.length - 1, C = b.C.slice(s), top = Math.max(...C), bot = Math.min(...C); return realSwings({ cl: b.C, op: b.O, hi: b.C, lo: b.C } as never, s, e, top, bot, 0.5) };
  const real = (before: number, P: number[]) => read(before, P).real;
  assert.equal(real(100, [110, 100, 110, 100]), 3);                        // the price rose to the first top: A, the bottom, B; the last leg is the way out
  assert.equal(real(120, [110, 100, 110, 100]), 2);                        // it fell through the first bar on its way down: no swing high (v15)
  assert.deepEqual([read(120, [110, 100, 109, 100]).held, read(120, [109, 100, 110, 100]).held], [false, true]);   // and no line stands on it (v16)
  assert.equal(read(90, [100, 110, 101, 110]).held, false);                // the first candles of a rise are no swing low (v03)
  /* two tops and two bottoms in a row on the lines: complete, one more top that stops short does not undo it (HYPE/USDT) */
  assert.ok(read(100, [110, 100, 110, 100, 106, 100]).full < 1e-9); assert.equal(read(100, [110, 100, 110]).full, 1); assert.ok(Math.abs(read(100, [110, 100, 107, 100, 107, 100]).full - 0.3) < 1e-9);
  const B = fromCloses(series(9, 125)), all = confirmed(scanPatterns(B, limits({}))), most = Math.max(...all.map(p => p.fingerprint.real_swings as number));
  assert.ok(all.length > 0 && confirmed(scanPatterns(B, limits({ minReal: 3 }))).every(p => (p.fingerprint.real_swings as number) >= 3)); assert.equal(confirmed(scanPatterns(B, limits({ minReal: most + 50 }))).length, 0);
});

test('sideways channel: only a channel complete on both lines may be longer than maxBars, up to fullBars', () => {
  const wave = Array.from({ length: 111 }, (_, i) => { const x = i % 20; return 100 + (x <= 10 ? x : 20 - x) }), B = fromCloses([...Array.from({ length: 70 }, (_, i) => 104 + (i % 2) * 0.4 - (70 - i) * 0.3), ...wave, 103, 106, 113, 114, 115]);
  const longest = (o: Partial<typeof LIMITS>) => Math.max(0, ...confirmed(scanPatterns(B, limits({ maxShare: 1, maxBars: 60, ...o }))).map(p => p.fingerprint.box_bars as number));
  assert.ok(longest({}) <= 60); const l = longest({ maxFull: 0.05, fullBars: 100 }); assert.ok(l > 60 && l <= 100, String(l));
});

test('sideways channel: the second swing reaches each line too, and the box is more than a few price steps high (gallery SM8)', async () => {
  const { pricesOf, PRICES_MOST } = await import('../src/sideways.ts');
  const count = (C: number[]) => { const b = fromCloses(C); return pricesOf({ cl: b.C, op: b.O } as never, 0, C.length - 1) };
  assert.equal(count([50, 51, 52, 51, 50, 51, 52, 53]), 4); assert.equal(count(Array.from({ length: 40 }, (_, i) => 100 + i)), PRICES_MOST);
  const B = fromCloses(series(9, 125)), all = confirmed(scanPatterns(B, limits({}))); assert.ok(all.length > 0 && all.every(p => (p.fingerprint.price_steps as number) >= 2));
  assert.ok(confirmed(scanPatterns(B, limits({ maxSecond: 0.05 }))).every(p => (p.fingerprint.second_touch as number) <= 0.05));
  /* the same channel in whole steps of a cheap stock: two steps high it is none */
  const cheap = fromCloses(series(9, 125).map(c => Math.round(c / 8))), shown = (o: Partial<typeof LIMITS>) => confirmed(scanPatterns(cheap, limits({ maxShare: 1, minHeightAtr: 0, ...o })));
  assert.ok(shown({ minPrices: 5 }).every(p => (p.fingerprint.price_steps as number) >= 5) && shown({ minPrices: 5 }).length <= shown({}).length);
});
