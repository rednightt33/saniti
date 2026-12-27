// EXEC-CHART-PATTERNS F4 (the user 2026-12-17: "Gas both."): the lab indicator Chart Patterns (I68). Its outputs are the
// engine's confirmed breakouts (apps/edge-bff/chartpatterns), so the reference is the engine itself on SYNTHETIC series
// (the reversal tests' double bottom and its mirror): the events on the engine's confirmation bars and nowhere else, no
// event on a short series, causality on data cut at t, and the drawing's names and points.
import { describe, expect, it } from 'vitest';
import { DRAWINGS, F } from '../../src/calc/indicators';
import '../../src/calc/edgeIndicators';      // I61-I68 in the same tables
import { FLAG_V0, scanPatterns } from '../../../chartpatterns/src/index.ts';
import { barKey } from '../../src/data/timeframe';

interface Raw { O: number[]; H: number[]; L: number[]; C: number[]; V: number[]; T: string[] }
function fromCloses(closes: number[], wick = 0.2): Raw {
  const B: Raw = { O: [], H: [], L: [], C: [], V: [], T: [] };
  closes.forEach((c, i) => { const o = i ? closes[i - 1] : c; B.O.push(o); B.C.push(c); B.H.push(Math.max(o, c) + wick); B.L.push(Math.min(o, c) - wick); B.V.push(1000); B.T.push('b' + String(i).padStart(4, '0')) });
  return B;
}
function path(from: number, legs: [number, number][]): number[] {
  const c: number[] = []; for(let i = 0; i < 30; i++) c.push(from + (i % 4 < 2 ? 0.3 : -0.3));
  let p = from; for(const [to, n] of legs){ const s = (to - p) / n; for(let i = 1; i <= n; i++) c.push(p + s * i); p = to }
  return c;
}
const mirror = (B: Raw, K: number): Raw => ({ O: B.O.map(v => K - v), C: B.C.map(v => K - v), H: B.L.map(v => K - v), L: B.H.map(v => K - v), V: B.V.slice(), T: B.T.slice() });
const head = (B: Raw, n: number): Raw => ({ O: B.O.slice(0, n), H: B.H.slice(0, n), L: B.L.slice(0, n), C: B.C.slice(0, n), V: B.V.slice(0, n), T: B.T.slice(0, n) });
/* the two bottoms stand apart by the profile's own smallest distance and two bars more: that limit is derived from the
   user's answers (chartpatterns/src/calibration.ts) and moves with them, so the fixture reads it (ERRORS M1312) */
const LEG = Math.ceil((FLAG_V0.reversal.minSeparation + 2) / 2), SOON = 30 + 12 + 2 * LEG + 5 + 3;   // SOON: three bars after the breakout leg
const DOUBLE = fromCloses(path(130, [[100, 12], [114, LEG], [100.5, LEG], [116, 5], [136, 8], [138, 10]]));
type Out = Record<string, (number | null)[]>;
const run = (B: Raw, p: Record<string, unknown> = {}) => F.chart_patterns(B as any, p) as unknown as Out;
const events = (a: (number | null)[]) => a.flatMap((v, i) => v === 1 ? [i] : []);
const engine = (B: Raw, dir: 1 | -1) => [...new Set(scanPatterns(B as any, FLAG_V0).patterns.filter(p => !p.duplicateOf && p.times.confirmed !== null && p.dir === dir).map(p => p.times.confirmed as number))].sort((a, b) => a - b);

describe('Chart Patterns (I68): the engine\'s confirmed breakouts', () => {
  it('a bullish event on every bar the engine confirms a bullish pattern, none elsewhere, no bearish one here', () => {
    const o = run(DOUBLE), want = engine(DOUBLE, 1);
    expect(want.length).toBeGreaterThan(0);
    expect(events(o.breakout_up)).toEqual(want);
    expect(events(o.breakout_down)).toEqual(engine(DOUBLE, -1));
    expect(o.breakout_up.every(v => v === 0 || v === 1)).toBe(true);
  });
  it('the mirror: the same bars as bearish breakdowns', () => {
    const M = mirror(DOUBLE, 300), o = run(M);
    expect(events(o.breakout_down)).toEqual(engine(M, -1));
    expect(events(o.breakout_down).length).toBeGreaterThan(0);
  });
  it('bars without keys: every pattern still read (the stand-in keys sort as text: b10 after b9)', () => {
    const { T: _keys, ...noKeys } = DOUBLE, o = run(noKeys as Raw);
    expect(events(o.breakout_up)).toEqual(engine(DOUBLE, 1));
    expect(events(o.breakout_up).length).toBeGreaterThan(0);
  });
  it('a short series gives zeros, a missing close gives no value', () => {
    const o = run(head(DOUBLE, 20));
    expect(o.breakout_up.every(v => v === 0)).toBe(true);
    const B = { ...DOUBLE, C: DOUBLE.C.map((v, i) => i === 3 ? NaN : v) }, o2 = run(B);
    expect(o2.breakout_up[3]).toBe(null);
  });
  it('causal: on data cut at t, every value up to t is the full run\'s', () => {
    const full = run(DOUBLE), last = events(full.breakout_up).at(-1) as number;
    for(const t of [last - 3, last - 1, last, last + 1, last + 6]){
      const cut = run(head(DOUBLE, t + 1));
      for(const k of ['breakout_up', 'breakout_down']) expect(cut[k]).toEqual(full[k].slice(0, t + 1));
    }
  });
  it('the drawing: a Potential name, the bottoms as points, the target of an active pattern; the invalidation in the card only (CP82)', () => {
    const B = head(DOUBLE, SOON), d: any = DRAWINGS.chart_patterns(B as any, { show: 'Every pattern' });
    const db = d.patterns.find((x: any) => /Double Bottom/.test(x.name));
    expect(db.name).toBe('Potential Double Bottom');
    expect(db.pts.map((q: any) => q.label)).toEqual(['Bottom 1', 'Bottom 2']);
    expect(db.target && db.target.v1 > db.target.v0).toBe(true);
    /* CP82 (mockup v1, "Pakai rekomendasi"): no invalidation is drawn; its level stays in the hover card's figures */
    expect(db).not.toHaveProperty('inval');
    expect(db.info.inval).toBeLessThan(db.target.v0);
    expect(d.patterns.every((x: any) => x.name.startsWith('Potential '))).toBe(true);
    /* the constructed double bottom's lead-in (the engine's lead_in: the highest high of the bars before the first bottom
       at 41, as many as its rule gives for a first rise of LEG bars; on this straight decline the earliest of them), its
       leg solid into the first bottom, the area from where it crosses the neckline at 114.2 */
    const leg = db.lines.find((l: any) => l.role === 'lead_in'), R = FLAG_V0.reversal, lead = 41 - Math.max(R.leadInMinBars, Math.round(LEG * R.leadInSpan));
    expect([leg.i0, leg.i1, leg.dash]).toEqual([lead, 41, false]);
    expect(db.fill[0][1]).toBeCloseTo(114.2, 9); expect(db.fill[0][0] > lead && db.fill[0][0] < 41).toBe(true);
    expect(db.color).toBe('#0e8f7e');
  });
});

/* EXEC-CHART-PATTERNS PS-R8, CP68 A (the user 2026-12-18: "tight kita exclude untuk time frame di bawah 1 jam"; asked
   whether the Terminal keeps drawing them: "No, terminal juga tetap hide it"): the engine holds the tight flags back on
   bars shorter than one hour, reading the bar length from the keys. The Terminal hands its candles' own keys (app/
   indicators.ts BARS.T = the candles' time: data/timeframe.ts barKey 'YYYY-MM-DDTHH:MM' on an intraday chart, the date on
   D, W and M), here made by the same barKey. */
describe('Chart Patterns (I68) on intraday charts: no tight flag under one hour (CP68 A)', () => {
  const TIGHT = fromCloses(path(104, [[106, 10], [104, 10], [100, 4], [130, 8], [121, 5], [145, 8]]));
  const OPEN_WIB = Date.UTC(2026, 0, 5, 2, 0) / 1000, WIB = 7 * 3600;          // 2026-01-05 09:00 WIB
  /** the chart's keys of n candles of `minutes` (09:00 to 16:00 WIB, no candle 12:00-13:00 under 4h); minutes 1440: dates */
  const keysOf = (n: number, minutes: number) => {
    const out: string[] = [];
    for(let d = 0; out.length < n; d++){
      if(minutes >= 1440) { out.push(barKey(OPEN_WIB + d * 86400, WIB).slice(0, 10)); continue }
      for(let m = 0; m < 420 && out.length < n; m += minutes){
        if(minutes < 240 && m >= 180 && m < 240) continue;
        out.push(barKey(OPEN_WIB + d * 86400 + m * 60, WIB));
      }
    }
    return out;
  };
  const tightName = /Tight Flag/;
  for(const [tf, minutes, shown] of [['5m', 5, false], ['15m', 15, false], ['1h', 60, true], ['4h', 240, true], ['D', 1440, true]] as [string, number, boolean][]){
    it(`${tf}: the tight flag is ${shown ? 'drawn and counted' : 'neither drawn nor counted'}, up and down`, () => {
      for(const [B0, dir] of [[TIGHT, 1], [mirror(TIGHT, 260), -1]] as [Raw, 1 | -1][]){
        const B = { ...B0, T: keysOf(B0.C.length, minutes) };
        expect(B.T[0]).toBe(minutes >= 1440 ? '2026-01-05' : '2026-01-05T09:00');
        const r = scanPatterns(B as any, FLAG_V0), tight = r.patterns.filter(p => p.type.endsWith('_tight_flag') && p.times.confirmed !== null && !p.duplicateOf);
        expect(r.input.barMinutes).toBe(minutes);
        expect(tight.length > 0).toBe(shown);
        /* the outputs are the engine's confirmations of this direction: a tight flag's bar among them only where it is shown */
        const o = run(B), got = events(dir === 1 ? o.breakout_up : o.breakout_down);
        expect(got).toEqual(engine(B, dir));
        for(const p of tight) expect(got).toContain(p.times.confirmed);
        const d: any = DRAWINGS.chart_patterns(B as any, { show: 'Every pattern' });
        expect(d.patterns.some((x: any) => tightName.test(x.name))).toBe(shown);
        expect(d.patterns.length).toBeGreaterThan(0);
      }
    });
  }
  it('15m: the tight flag\'s breakout bar is no event (on 1h keys the same bars give it)', () => {
    const hour = { ...TIGHT, T: keysOf(TIGHT.C.length, 60) }, quarter = { ...TIGHT, T: keysOf(TIGHT.C.length, 15) };
    const at = scanPatterns(hour as any, FLAG_V0).patterns.find(p => p.type === 'bullish_tight_flag' && p.times.confirmed !== null)!.times.confirmed as number;
    expect(events(run(hour).breakout_up)).toContain(at);
    expect(events(run(quarter).breakout_up)).not.toContain(at);
  });
});

/* EXEC-CHART-PATTERNS T-R1, T-R2, CP74 A (the user 2026-12-18): the types ticked in the settings (hidden_types: the unticked
   ones) leave BOTH the drawing and the outputs ("yes" to "keduanya"); Status (All, Active, Reached, Failed) chooses the
   drawing's patterns by their stage and never the outputs (an output is known at its breakout's close, a stage later);
   the default Show is "Every pattern" (CP74 A: the old default drew only the three newest of the last 260 bars). On a
   SYNTHETIC walk (made-up prices) whose patterns end in every stage. */
function walk(seed: number, n: number): Raw {
  let a = seed >>> 0; const r = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
  const C: number[] = []; let p = 1000, drift = 0, left = 0;
  for(let i = 0; i < n; i++){ if(left-- <= 0){ const k = r(); drift = k < .3 ? .002 + r() * .004 : k < .55 ? -(.002 + r() * .004) : (r() - .5) * .001; left = 8 + Math.floor(r() * 40) } p *= 1 + drift + (r() - .5) * .014; C.push(p) }
  const O = C.map((c, i) => i ? C[i - 1] : c);
  return { O, C, H: C.map((c, i) => Math.max(c, O[i]) * (1 + r() * .006)), L: C.map((c, i) => Math.min(c, O[i]) * (1 - r() * .006)), V: C.map(() => 1000), T: C.map((_, i) => 'b' + String(i).padStart(5, '0')) };
}
const WALK = walk(11, 900);
const listed = (B: Raw) => scanPatterns(B as any, FLAG_V0).patterns.filter(p => !p.duplicateOf);
const nameOf = (x: any) => x.name.replace(/^Potential /, '');
const STAGE_WORD: Record<string, string> = { forming: 'Forming', awaiting: 'Awaiting breakout', confirmed: 'Breakout confirmed', reached: 'Target reached', failed: 'Failed', expired: 'Expired', ambiguous: 'Closed' };

describe('Chart Patterns (I68): the ticked types (T-R1) leave the drawing and the outputs', () => {
  it('a type unticked is not counted: the outputs are the engine\'s confirmations of the other types only', () => {
    const hide = ['double_bottom'], o = run(DOUBLE, { hidden_types: hide });
    const want = [...new Set(listed(DOUBLE).filter(p => p.dir === 1 && p.times.confirmed !== null && !hide.includes(p.type)).map(p => p.times.confirmed as number))].sort((a, b) => a - b);
    const db = listed(DOUBLE).find(p => p.type === 'double_bottom' && p.times.confirmed !== null)!;
    expect(db).toBeTruthy();
    expect(events(o.breakout_up)).toEqual(want);
    expect(events(o.breakout_up)).not.toContain(db.times.confirmed);
    expect(events(run(DOUBLE).breakout_up)).toContain(db.times.confirmed);
  });
  it('a type unticked is not drawn; the others still are', () => {
    const all: any = DRAWINGS.chart_patterns(head(DOUBLE, SOON) as any, {}), off: any = DRAWINGS.chart_patterns(head(DOUBLE, SOON) as any, { hidden_types: ['double_bottom'] });
    expect(all.patterns.some((x: any) => nameOf(x) === 'Double Bottom')).toBe(true);
    expect(off.patterns.some((x: any) => nameOf(x) === 'Double Bottom')).toBe(false);
    expect(off.patterns.length).toBe(all.patterns.length - all.patterns.filter((x: any) => nameOf(x) === 'Double Bottom').length);
  });
  it('the bearish types unticked (the quick choice Bullish): no bearish event and no bearish pattern drawn, on a walk with both', () => {
    const bears = [...new Set(listed(WALK).filter(p => p.dir === -1).map(p => p.type))], o = run(WALK, { hidden_types: bears }), d: any = DRAWINGS.chart_patterns(WALK as any, { hidden_types: bears });
    expect(events(run(WALK).breakout_down).length).toBeGreaterThan(0);
    expect(events(o.breakout_down)).toEqual([]);
    expect(events(o.breakout_up)).toEqual(events(run(WALK).breakout_up));
    expect(d.patterns.length).toBeGreaterThan(0);
    expect(d.patterns.every((x: any) => x.dir === 1)).toBe(true);
  });
  it('every type unticked (None): nothing drawn, no event', () => {
    const allTypes = [...new Set(scanPatterns(WALK as any, FLAG_V0).patterns.map(p => p.type))], o = run(WALK, { hidden_types: allTypes });
    expect(events(o.breakout_up).concat(events(o.breakout_down))).toEqual([]);
    expect((DRAWINGS.chart_patterns(WALK as any, { hidden_types: allTypes }) as any).patterns).toEqual([]);
  });
});

describe('Chart Patterns (I68): Status (T-R2) chooses the drawing by stage, never the outputs', () => {
  const stagesOf = (status: string) => (DRAWINGS.chart_patterns(WALK as any, { show: 'Every pattern', status }) as any).patterns.map((x: any) => x.stage);
  const byStage = (ss: string[]) => listed(WALK).filter(p => ss.includes(p.stage)).length;
  it('Reached draws the patterns whose target was reached, and only them; the outputs stay as they are', () => {
    for(const st of ['reached', 'failed', 'expired']) expect(byStage([st])).toBeGreaterThan(0);   // the walk holds every stage
    const got = stagesOf('Reached');
    expect(got.length).toBe(byStage(['reached']));
    expect(new Set(got)).toEqual(new Set([STAGE_WORD.reached]));
    expect(run(WALK, { status: 'Reached' })).toEqual(run(WALK));
  });
  /* CP83 (the user 2026-12-18: "reached failed expired dan not breakout mesti dipecah", "Setuju usulan"): Failed and Expired
     are endings after a breakout; a pattern that ended before its breakout is Not broken out, whatever its stage */
  const broke = (p: any) => p.times.confirmed !== null;
  const count = (f: (p: any) => boolean) => listed(WALK).filter(f).length;
  it('Failed and Expired draw the endings after a breakout only; Not broken out the endings before one; Active the forming, awaiting and confirmed ones; the outputs stay as they are', () => {
    const f = stagesOf('Failed'), e = stagesOf('Expired'), nb = stagesOf('Not broken out'), a = stagesOf('Active');
    expect(f.length).toBe(count(p => broke(p) && ['failed', 'ambiguous'].includes(p.stage)));
    expect(new Set(f)).toEqual(new Set([STAGE_WORD.failed]));
    expect(e.length).toBe(count(p => broke(p) && p.stage === 'expired'));
    if(e.length) expect(new Set(e)).toEqual(new Set([STAGE_WORD.expired]));
    expect(nb.length).toBe(count(p => !broke(p) && ['failed', 'expired'].includes(p.stage)));
    expect(nb.length).toBeGreaterThan(0);
    expect(new Set(nb)).toEqual(new Set(['Not broken out']));
    expect(a.length).toBe(byStage(['forming', 'awaiting', 'confirmed']));
    expect(a.every((w: string) => [STAGE_WORD.forming, STAGE_WORD.awaiting, STAGE_WORD.confirmed].includes(w))).toBe(true);
    for(const status of ['Active', 'Failed', 'Expired', 'Not broken out']) expect(run(WALK, { status })).toEqual(run(WALK));
  });
  it('a pattern that did not break out: no target and no invalidation, its reason on its card in plain words; one that did keeps both', () => {
    const d: any = DRAWINGS.chart_patterns(WALK as any, { show: 'Every pattern', status: 'Not broken out' });
    for(const p of d.patterns) {
      expect(p.target).toBeNull(); expect(p.info.target).toBeNull(); expect(p.info.inval).toBeNull();
      expect(p.suffix).toBe(' · not broken out');
      expect(p.why).toMatch(/^(broke the other way|ran out of time): /);
    }
    /* CP88 B: the target it would have had travels with it, drawn only when it is selected */
    expect(d.patterns.filter((p: any) => p.ifTarget && Number.isFinite(p.ifTarget.v1) && p.ifTarget.v1 !== p.ifTarget.v0).length).toBeGreaterThan(0);
    const f: any = DRAWINGS.chart_patterns(WALK as any, { show: 'Every pattern', status: 'Failed' });
    for(const p of f.patterns) { expect(p.info.inval).not.toBeNull(); expect(p.why).toMatch(/invalidation/) }
  });
  it('All draws every stage, expired and closed included', () => {
    const all = stagesOf('All');
    expect(all.length).toBe(listed(WALK).length);
    expect(all.length).toBe(['Active', 'Reached', 'Failed', 'Expired', 'Not broken out'].reduce((n, s) => n + stagesOf(s).length, 0));
  });
  it('Recent, one per move with a Status keeps at most three patterns, all of that stage', () => {
    const d: any = DRAWINGS.chart_patterns(WALK as any, { show: 'Recent, one per move', status: 'Reached' });
    expect(d.patterns.length).toBeGreaterThan(0);
    expect(d.patterns.length).toBeLessThanOrEqual(3);
    expect(d.patterns.every((x: any) => x.stage === STAGE_WORD.reached)).toBe(true);
  });
});

describe('Chart Patterns (I68): the default Show is Every pattern (CP74 A)', () => {
  it('with no settings the drawing holds every pattern of the chart, not the three newest', () => {
    const d: any = DRAWINGS.chart_patterns(WALK as any, {});
    expect(listed(WALK).length).toBeGreaterThan(3);
    expect(d.patterns.length).toBe(listed(WALK).length);
    expect(d.patterns.every((x: any) => x.quietAll === true)).toBe(true);
  });
});

/* T-R1, T-R2: a chart saved before them keeps its meaning. Its old settings read through the registry's `was` rules (data/
   typeChoice.ts migrateParams, what app/indicators.ts dropStale runs on a saved chart, an import and a preset): Direction
   Bullish draws and counts what it did, and Show "Active only" draws what it drew. The reference is the old drawing's rule
   itself (before 2026-12-18: the active patterns, one per move, every one of them). */
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { readFileSync } from 'node:fs';
import { migrateParams } from '../../src/data/typeChoice';
/* the registry as it is on disk: the test build's import keeps only the released items (shared/release-filter.mjs) */
const REG = JSON.parse(readFileSync(new URL('../../src/data/indRegistry.json', import.meta.url), 'utf8')) as any[];
describe('Chart Patterns (I68): an old saved Direction and Show "Active only" keep their meaning', () => {
  const params = REG.find(r => r.key === 'chart_patterns').params;
  const ACT = new Set(['forming', 'awaiting', 'confirmed']);
  function oldActiveOnly(B: Raw, dir: string) {
    const res = scanPatterns(B as any, FLAG_V0), last = B.C.length - 1, span = (x: any) => [x.times.start, x.times.confirmed ?? x.times.outcome ?? last];
    const ps = res.patterns.filter(x => !x.duplicateOf && (dir === 'All' || (dir === 'Bullish') === (x.dir === 1)) && ACT.has(x.stage));
    ps.sort((a, b) => (ACT.has(b.stage) ? 1 : 0) - (ACT.has(a.stage) ? 1 : 0) || span(b)[1] - span(a)[1]);
    const one: any[] = [];
    for(const x of ps){ const [a0, a1] = span(x); if(!one.some(y => { const [b0, b1] = span(y); return Math.min(a1, b1) - Math.max(a0, b0) > 0.4 * Math.min(a1 - a0, b1 - b0) })) one.push(x) }
    return one.sort((a, b) => a.times.start - b.times.start).map(x => [x.dir, x.levels.breakout]);
  }
  it('Direction Bullish: the outputs and the drawing of the bullish types only', () => {
    const p = migrateParams({ show: 'Every pattern', direction: 'Bullish', profile: 'Strict' }, params);
    expect('direction' in p).toBe(false);
    const o = run(WALK, p), d: any = DRAWINGS.chart_patterns(WALK as any, p);
    expect(events(o.breakout_down)).toEqual([]);
    expect(events(o.breakout_up)).toEqual(events(run(WALK).breakout_up));
    expect(d.patterns.length).toBe(listed(WALK).filter(x => x.dir === 1).length);
    expect(d.patterns.every((x: any) => x.dir === 1)).toBe(true);
  });
  it('Direction Bearish: the bearish types only', () => {
    const p = migrateParams({ direction: 'Bearish' }, params), o = run(WALK, p);
    expect(events(o.breakout_up)).toEqual([]);
    expect(events(o.breakout_down)).toEqual(events(run(WALK).breakout_down));
  });
  it('Show "Active only" draws what it drew, with any Direction, on several walks', () => {
    let drawn = 0;
    for(const seed of [3, 5, 8, 13, 21, 34]) for(const dir of ['All', 'Bullish', 'Bearish']) {
      const B = walk(seed, 700), p = migrateParams({ show: 'Active only', direction: dir, profile: 'Strict' }, params);
      expect([p.show, p.status]).toEqual(['Recent, one per move', 'Active']);   // choices today's dialog offers
      const d: any = DRAWINGS.chart_patterns(B as any, p);
      expect(d.patterns.map((x: any) => [x.dir, x.info.breakout])).toEqual(oldActiveOnly(B, dir));
      expect(d.patterns.every((x: any) => x.quietAll === false && !x.closed)).toBe(true);
      drawn += d.patterns.length;
    }
    expect(drawn).toBeGreaterThan(0);
  }, 30000);   // 18 scans of 700 bars: about 2.7 s alone, past vitest's 5 s default when the suite shares the CPU (2026-12-18)
});

/* CP80 (the user 2026-12-18, option 2: "Semua pola diberi arsiran. Continuation dan Tight flag diarsir di bagian
   koreksinya, dan pola yang tidak disorot tidak dipudarkan sekeras sekarang, misalnya tetap minimal 8%"): every pattern
   drawn has an area, as on the Pattern Scan chart; none is shaded below 8%. */
import { CP_AREA_MIN, cpAreaAlpha } from '../../src/app/cpArea';
describe('Chart Patterns (I68): every pattern drawn has an area (CP80)', () => {
  const TIGHT = fromCloses(path(104, [[106, 10], [104, 10], [100, 4], [130, 8], [121, 5], [145, 8]]));
  const WAVE = fromCloses(path(100, [[100.5, 10], [130, 8], [121, 6], [123, 4], [131, 3], [150, 8]]));
  const hourly = (B: Raw): Raw => ({ ...B, T: B.T.map((_, i) => `2026-01-${String(5 + Math.floor(i / 6)).padStart(2, '0')}T${String(9 + (i % 6)).padStart(2, '0')}:00`) });
  const charts: [string, Raw][] = [['double', DOUBLE], ['tight 1h', hourly(TIGHT)], ['tight 1h down', hourly(mirror(TIGHT, 260))], ['wave', WAVE], ['wave down', mirror(WAVE, 260)]];
  const drawn = charts.flatMap(([k, B]) => ((DRAWINGS.chart_patterns(B as any, { show: 'Every pattern' }) as any).patterns as any[]).map(x => ({ k, x })));
  it('the charts hold a tight flag and a continuation wave, both ways', () => {
    for(const re of [/Bullish Tight Flag/, /Bearish Tight Flag/, /Continuation Up/, /Continuation Down/]) expect(drawn.some(({ x }) => re.test(x.name)), String(re)).toBe(true);
  });
  it('each pattern drawn but a measured move has an area of three points or more, all of them on the chart', () => {
    for(const { k, x } of drawn.filter(({ x }) => !/Tight Flag|Continuation/.test(x.name))) {
      expect(x.fill.length, `${k}: ${x.name}`).toBeGreaterThanOrEqual(3);
      expect(x.fill.every((q: number[]) => Number.isFinite(q[0]) && Number.isFinite(q[1])), `${k}: ${x.name}`).toBe(true);
    }
  });
  /* CP89 (the user 2026-12-19, a sketch: "Opsi D tapi yang di draw hanya garis merah saja") and CP90 (1): before, the
     correction was drawn straight and closed to the breakout line, a triangle the price did not draw (the MAPA daily
     continuation down the user marked) */
  it('a tight flag and a continuation wave are measured moves: the pole, the breakout line from the pole\'s end, a leg to the target; no correction, no area', () => {
    const measured = drawn.filter(({ x }) => /Tight Flag|Continuation/.test(x.name));
    expect(measured.length).toBeGreaterThanOrEqual(4);
    for(const { k, x } of measured) {
      const m = `${k}: ${x.name}`, pole = x.lines.find((l: any) => l.role === 'pole'), brk = x.lines.find((l: any) => l.dash);
      expect(x.fill, m).toEqual([]);
      expect(x.zig, m).toEqual([]);
      expect(x.lines.map((l: any) => l.role).sort(), m).toEqual([brk.role, 'pole'].sort());   // two strokes only
      expect(pole.dash, m).toBe(false);
      expect(brk.i0, m).toBe(pole.i1);                                     // the breakout line from the pole's end
      if(!x.breakout) continue;
      expect(brk.i1, m).toBe(x.breakout.i);
      const t = x.target ?? x.ifTarget, run = x.breakout.i - pole.i1;
      if(!t) continue;
      expect([t.i, t.v0], m).toEqual([x.breakout.i, x.breakout.v]);        // the leg starts at the breakout
      expect(t.i1, m).toBe(x.breakout.i + Math.max(3, Math.round(0.5 * Math.max(0, run))));   // half the breakout line's run, 3 bars at least
      expect(Math.sign(t.v1 - t.v0), m).toBe(x.dir);
    }
  });
  it('CP82 on these constructed charts: one colour per family, no invalidation drawn, every dotted line to its breakout bar, the pole solid', () => {
    const COL: Record<string, string> = { 'Tight Flag': '#e8890c', Continuation: '#7928ca', 'Double Bottom': '#0e8f7e' };
    let dotted = 0;
    for(const { k, x } of drawn) {
      const fam = Object.keys(COL).find(w => x.name.includes(w));
      if(fam) expect(x.color, `${k}: ${x.name}`).toBe(COL[fam]);
      expect(x, `${k}: ${x.name}`).not.toHaveProperty('inval');
      for(const l of x.lines) {
        if(l.role === 'pole') expect(l.dash, `${k}: ${x.name}`).toBe(false);
        if(l.dash && x.breakout) { dotted++; expect(l.i1, `${k}: ${x.name} ${l.role}`).toBe(x.breakout.i) }
      }
    }
    expect(dotted).toBeGreaterThan(4);
  });
  it('the area\'s opacity: the pattern in focus 22%, an active one 14%, a closed one 9%, none below 8% (another in focus, Every pattern)', () => {
    expect(cpAreaAlpha(2, 2, true, true)).toBe(0.22);
    expect(cpAreaAlpha(null, 1, false, false)).toBe(0.14);
    expect(cpAreaAlpha(null, 1, true, false)).toBe(0.09);
    expect(cpAreaAlpha(null, 1, true, true)).toBe(CP_AREA_MIN);
    for(const closed of [false, true]) for(const quiet of [false, true]) expect(cpAreaAlpha(0, 1, closed, quiet)).toBe(CP_AREA_MIN);
    expect(CP_AREA_MIN).toBe(0.08);
  });
});

/* CP95 (the user 2026-12-20: "Bagian terminal fully remove di bagian settingsnya"): no Textbook filter in I68; a chart saved with it
   on shows every pattern and fires every breakout */
import REG95 from '../../src/data/indRegistry.json';
describe('CP95: I68 has no Textbook filter', () => {
  it('no Textbook setting; a saved textbook_only: true changes neither the drawing nor the outputs', () => {
    const I68 = (REG95 as any[]).find(r => r.id === 'I68' || r.def === 'chart_patterns' || r.key === 'chart_patterns');
    expect(JSON.stringify(I68 ?? REG95).includes('textbook_only')).toBe(false);
    const B = walk(14, 700) as any;
    const a: any = DRAWINGS.chart_patterns(B, { show: 'Every pattern' }), b: any = DRAWINGS.chart_patterns(B, { show: 'Every pattern', textbook_only: true } as any);
    expect(b.patterns.length).toBe(a.patterns.length); expect(a.patterns.length).toBeGreaterThan(0);
    const fa = F.chart_patterns(B, {} as any), fb = F.chart_patterns(B, { textbook_only: true } as any);
    expect(JSON.stringify(fb)).toBe(JSON.stringify(fa));
  });
});
