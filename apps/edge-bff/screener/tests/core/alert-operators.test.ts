/* EXEC-TERMINAL-ALERTS A1 (go user 2026-12-17: "Go 1A 2A"): the two grammar additions the alerts read.
   - The backtest core's compare with `crosses` (either way) is crosses_above OR crosses_below, bar by bar.
   - The backtest core's channel() equals an independent reading of its rule (min/max bounds included, bar 0 never true,
     a missing value false, enters / exits need the bar before).
   - The grammar binds them: an EVENT `crosses` and a CHANNEL test, whose cell at the evaluation bar and whose per-bar
     signal (conditionSignal, what the alert worker reads) equal the core; a channel inside a window counts per session.
   - Refusals name the field and the fix: an unknown channel op, constant bounds the wrong way round, a cross either way
     against a level the price reads one bar late (Donchian).
   - The Screener's own validation still refuses both (the Screener and Backtest pages do not offer them, decision 1A).
   EXEC-ALERT-LINE-GAP: Above By / Below By, VALUE tests of the transform gap, bind and read the line's arithmetic. */
import { describe, expect, it } from 'vitest';
import { channel, compare } from '../../../backtest/src/core/conditions.ts';
import { F } from '../../../terminal/src/calc/indicators.ts';
import { bindCondition, conditionSignal } from '../../src/core/condition.ts';
import { ScreenerError } from '../../src/core/errors.ts';
import { validateTest } from '../../src/core/validate.ts';
import { resolveSeries, tickerCalc } from '../../src/core/metrics.ts';
import { gap } from '../../src/core/transforms.ts';
import { OPTS, memoryEnv, rowOf, synth, vctx } from './helpers.ts';

const isN = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const refusal = (fn: () => unknown): ScreenerError => { try { fn() } catch (e) { if (e instanceof ScreenerError) return e; throw e } throw new Error('expected a ScreenerError') };

const IX = synth('IHSG', 3, 520, '2024-06-03'), T = synth('ALR', 91, 520, '2024-06-03'), E = T.dates.at(-1)!;
const env = memoryEnv([T], IX, [rowOf(T, E)], E);
const at = T.dates.length - 1, n = T.dates.length;
const close = Array.from(T.bars.C as ArrayLike<number>);
const rsi = (() => { const r = F.rsi(T.bars, { length: 14 }).rsi.slice() as (number | null)[]; for (let i = 0; i < r.length; i++) if (i % 47 === 11) r[i] = null; return r })();
const bb = F.bollinger(T.bars, { length: 20, mult: 2 }) as unknown as { upper: (number | null)[]; lower: (number | null)[] };
const input = { ticker: 'ALR', dates: T.dates, bars: T.bars, at, row: rowOf(T, E), ihsgCalendar: IX.dates, series: (r: never) => env.series(r, T), xsection: () => null } as never;
const calc = tickerCalc(T);
/** the full series of a resolved reference on the ticker's bars (what the alert worker hands conditionSignal) */
const full = (r: { full(c: unknown): unknown }) => r.full(calc) as ArrayLike<number | null>;

/** an independent reading of the channel rule: 1 inside, 0 outside, -1 missing */
const where = (x: number | null | undefined, u: number | null | undefined, l: number | null | undefined) =>
  !isN(x) || !isN(u) || !isN(l) ? -1 : x >= Math.min(u, l) && x <= Math.max(u, l) ? 1 : 0;
const brute = (a: (number | null)[], op: string, u: (number | null)[] | number, l: (number | null)[] | number): number[] =>
  a.map((x, i) => {
    if (i === 0) return 0;
    const U = (k: number) => typeof u === 'number' ? u : u[k], L = (k: number) => typeof l === 'number' ? l : l[k];
    const now = where(x, U(i), L(i)), before = where(a[i - 1], U(i - 1), L(i - 1));
    if (now < 0) return 0;
    if (op === 'inside') return +(now === 1);
    if (op === 'outside') return +(now === 0);
    if (before < 0) return 0;
    return op === 'enters' ? +(now === 1 && before === 0) : +(now === 0 && before === 1);
  });

describe('core: compare crosses and channel', () => {
  it('crosses is crosses_above or crosses_below on every bar (series against series and against a value)', () => {
    const sma = F.sma(T.bars, { length: 20 }).sma as (number | null)[];
    for (const [a, b, v] of [[close, sma, 0], [rsi, null, 50]] as const) {
      const up = compare(a, 'crosses_above', b, v, n), down = compare(a, 'crosses_below', b, v, n), any = compare(a, 'crosses', b, v, n);
      for (let i = 0; i < n; i++) expect([i, any[i]]).toEqual([i, up[i] | down[i]]);
      expect(any.reduce((s, x) => s + x, 0)).toBeGreaterThan(0);
    }
  });
  it('channel equals the independent reading for each op, with series bounds, constant bounds and bounds given the other way round', () => {
    for (const op of ['enters', 'exits', 'inside', 'outside'] as const) {
      const got = Array.from(channel(close, op, bb.upper, 0, bb.lower, 0, n));
      expect(got).toEqual(brute(close, op, bb.upper, bb.lower));
      expect(Array.from(channel(close, op, bb.lower, 0, bb.upper, 0, n))).toEqual(got);           // swapped: the same channel
      expect(Array.from(channel(rsi, op, null, 70, null, 30, n))).toEqual(brute(rsi, op, 70, 30));
    }
  });
  it('bar 0 is never true; a missing value is false; enters needs the bar before', () => {
    expect(Array.from(channel([5, 5, 5], 'inside', null, 10, null, 0, 3))).toEqual([0, 1, 1]);
    expect(Array.from(channel([5, null, 5, 5], 'enters', null, 10, null, 0, 4))).toEqual([0, 0, 0, 0]);
    expect(Array.from(channel([12, 5, 12, 12], 'enters', null, 10, null, 0, 4))).toEqual([0, 1, 0, 0]);
    expect(Array.from(channel([5, 12, 12, -1], 'exits', null, 10, null, 0, 4))).toEqual([0, 1, 0, 0]);
    expect(Array.from(channel([10, 10, 0], 'inside', null, 10, null, 0, 3))).toEqual([0, 1, 1]);                // bounds included
  });
});

describe('grammar: EVENT crosses and the CHANNEL test', () => {
  const rsiRef = { kind: 'indicator', indicator: 'I13', output: 'rsi', params: { length: 14 } } as const;
  const priceRef = { kind: 'price', field: 'close' } as const;
  const upper = { kind: 'indicator', indicator: 'I27', output: 'upper' } as const, lower = { kind: 'indicator', indicator: 'I27', output: 'lower' } as const;

  it('an EVENT crosses on RSI against 50: its per-bar signal is core compare on the resolved series, its cell the last bar', () => {
    const b = bindCondition({ id: 'x', enabled: true, test: { kind: 'event', within: 1, signal: { lhs: rsiRef, op: 'crosses', rhs: { value: 50 } } } }, 'c', env);
    const series = full(b.series[0]) as (number | null)[];
    const sig = conditionSignal(b, r => full(r), n)!;
    expect(Array.from(sig)).toEqual(Array.from(compare(series, 'crosses', null, 50, n)));
    expect(b.evaluate(input).cell.status).toBe(sig[at] ? 'pass' : 'fail');
  });
  it('a CHANNEL test of the close against Bollinger upper and lower: signal and cell for each op equal the core', () => {
    for (const op of ['enters', 'exits', 'inside', 'outside'] as const) {
      const b = bindCondition({ id: 'k', enabled: true, test: { kind: 'channel', of: priceRef, op, upper, lower } }, 'c', env);
      const [c, u, l] = b.series.map(r => Array.from(full(r)) as (number | null)[]);
      const sig = conditionSignal(b, r => full(r), n)!;
      expect(Array.from(sig)).toEqual(brute(c, op, u, l));
      expect([op, b.evaluate(input).cell.status]).toEqual([op, sig[at] ? 'pass' : 'fail']);
      expect(b.test).toEqual({ kind: 'channel', of: priceRef, op, upper: b.series[1].ref, lower: b.series[2].ref });
    }
  });
  it('a CHANNEL test against constant bounds and inside a window (the sessions it holds, counted)', () => {
    const b = bindCondition({ id: 'k', enabled: true, test: { kind: 'channel', of: rsiRef, op: 'inside', upper: { value: 70 }, lower: { value: 30 } } }, 'c', env);
    const series = Array.from(full(b.series[0])) as (number | null)[];
    expect(Array.from(conditionSignal(b, r => full(r), n)!)).toEqual(brute(series, 'inside', 70, 30));
    const w = bindCondition({ id: 'w', enabled: true, test: { kind: 'window', mode: 'streak', length: 3, test: { kind: 'channel', of: rsiRef, op: 'outside', upper: { value: 70 }, lower: { value: 30 } } } }, 'c', env);
    const out = brute(series, 'outside', 70, 30), run = (out[at] && out[at - 1] && out[at - 2]) ? 'pass' : 'fail';
    expect(w.evaluate(input).cell.status).toBe(run);
  });
  it('no look-ahead: each bar\'s signal is the same computed on the bars up to it (the alert worker reads the newest bar)', () => {
    const b = bindCondition({ id: 'k', enabled: true, test: { kind: 'channel', of: priceRef, op: 'enters', upper, lower } }, 'c', env);
    const x = bindCondition({ id: 'x', enabled: true, test: { kind: 'event', within: 1, signal: { lhs: rsiRef, op: 'crosses', rhs: { value: 50 } } } }, 'c', env);
    const whole = [conditionSignal(b, r => full(r), n)!, conditionSignal(x, r => full(r), n)!];
    for (const cut of [60, 200, 377, n - 1]) {
      const T2 = { ...T, dates: T.dates.slice(0, cut + 1), bars: Object.fromEntries(Object.entries(T.bars).map(([k, v]) => [k, Array.isArray(v) || ArrayBuffer.isView(v) ? Array.from(v as ArrayLike<number>).slice(0, cut + 1) : v])) } as unknown as typeof T;
      const c2 = tickerCalc(T2), f2 = (r: { full(c: unknown): unknown }) => r.full(c2) as ArrayLike<number | null>;
      expect([cut, conditionSignal(b, f2, cut + 1)![cut], conditionSignal(x, f2, cut + 1)![cut]]).toEqual([cut, whole[0][cut], whole[1][cut]]);
    }
  });
  it('refuses, naming the field and the fix', () => {
    const e1 = refusal(() => bindCondition({ id: 'k', enabled: true, test: { kind: 'channel', of: rsiRef, op: 'into' as never, upper: { value: 70 }, lower: { value: 30 } } }, 'c', env));
    expect([e1.code, e1.field]).toEqual(['INVALID_CONDITION', 'c.test.op']);
    const e2 = refusal(() => bindCondition({ id: 'k', enabled: true, test: { kind: 'channel', of: rsiRef, op: 'inside', upper: { value: 30 }, lower: { value: 70 } } }, 'c', env));
    expect([e2.field, /right: upper 120, lower 80/.test(e2.message)]).toEqual(['c.test.upper', true]);
    const donchian = { kind: 'indicator', indicator: 'I10', output: 'upper', params: { length: 20 } } as const;
    const e3 = refusal(() => bindCondition({ id: 'x', enabled: true, test: { kind: 'event', within: 1, signal: { lhs: priceRef, op: 'crosses', rhs: donchian } } }, 'c', env));
    expect([e3.field, /Use crosses_above or crosses_below/.test(e3.message)]).toEqual(['c.test.signal.op', true]);
    const ok = bindCondition({ id: 'x', enabled: true, test: { kind: 'event', within: 1, signal: { lhs: priceRef, op: 'crosses_above', rhs: donchian } } }, 'c', env);
    expect(ok.kind).toBe('event');
  });
  it('one stock (an alert, BindContext.oneStock): the output-type rules of a screen of many stocks are not applied', () => {
    // Flow lots per transaction crossing a fixed number: refused in a screen (not comparable across stocks), bound for
    // one stock; a price level above a fixed number the same (OPERATORS.md section 4, typeAllows)
    const buy = { kind: 'flow', metric: 'FL01', output: 'buy' } as const;
    const cross = { kind: 'event', within: 1, signal: { lhs: buy, op: 'crosses_above', rhs: { value: 1000 } } } as never;
    const e = refusal(() => bindCondition({ id: 'x', enabled: true, test: cross }, 'c', env));
    expect([e.code, e.field, /lots per transaction/.test(e.message)]).toEqual(['INVALID_CONDITION', 'c.test.signal.lhs', true]);
    expect(bindCondition({ id: 'x', enabled: true, test: cross }, 'c', { ...env, oneStock: true } as never).kind).toBe('event');
    const value = { kind: 'value', metric: buy, op: 'gt', value: 1000 } as never;
    expect(refusal(() => bindCondition({ id: 'v', enabled: true, test: value }, 'c', env)).field).toBe('c.test.op');
    expect(bindCondition({ id: 'v', enabled: true, test: value }, 'c', { ...env, oneStock: true } as never).kind).toBe('value');
  });
  it('the Screener validation still refuses both (decision 1A: the pages do not offer them)', () => {
    const ctx = vctx(['ALR']);
    expect(refusal(() => validateTest({ kind: 'channel', of: rsiRef, op: 'inside', upper: { value: 70 }, lower: { value: 30 } }, 't', ctx)).field).toBe('t.kind');
    expect(refusal(() => validateTest({ kind: 'event', within: 1, signal: { lhs: rsiRef, op: 'crosses', rhs: { value: 50 } } }, 't', ctx)).field).toBe('t.signal.op');
  });
});

/* EXEC-ALERT-LINE-GAP (the user 2026-12-18, UD464; transforms.ts gap): "Above By X" is the VALUE test gap ge X and
   "Below By X" gap le -X, in a price amount, a percent of the line or standard deviations of the price around the line. */
describe('grammar: Above By / Below By as a VALUE test of gap', () => {
  const sma = { kind: 'indicator', indicator: 'I01', output: 'sma', params: { length: 50 } } as const;
  const line = Array.from(full(resolveSeries(sma, 'l', OPTS)));
  const price = { close: T.bars.C, high: T.bars.H, low: T.bars.L, open: T.bars.O } as Record<string, ArrayLike<number | null>>;
  const CASES = [
    ['Above By 3 %', { unit: 'pct' }, 'ge', 3],
    ['Below By 2 std dev on the low', { unit: 'sd', base: 'low' }, 'le', -2],
    ['Above By 1 on the high (a price amount)', { unit: 'price', base: 'high' }, 'ge', 1],
    ['Below By 1.5 std dev over 30 sessions', { unit: 'sd', length: 30 }, 'le', -1.5],
  ] as const;

  it('each binds, in a screen and for one stock (an alert): its per-bar signal and its cell equal the arithmetic on the line', () => {
    for (const [name, args, op, value] of CASES) for (const ctx of [env, { ...env, oneStock: true }]) {
      const b = bindCondition({ id: 'g', enabled: true, test: { kind: 'value', metric: { kind: 'transform', fn: 'gap', of: sma, args }, op, value } } as never, 'c', ctx as never);
      const a = { unit: 'pct', base: 'close', length: 20, ...args };
      expect([name, (b.series[0].ref as { args: unknown }).args]).toEqual([name, a]);
      const g = gap(price[a.base], line, T.bars.C, a.unit, a.length), want = g.map(v => +(isN(v) && (op === 'ge' ? v >= value : v <= value)));
      const sig = Array.from(conditionSignal(b, r => full(r), n)!);
      expect([name, sig]).toEqual([name, want]);
      expect([name, sig.some(x => x === 1), sig.some(x => x === 0)]).toEqual([name, true, true]);   // the case passes on some bars and fails on others
      expect([name, b.evaluate(input).cell.status]).toEqual([name, !isN(g[at]) ? 'na' : sig[at] ? 'pass' : 'fail']);
    }
  });
  it('no look-ahead: each bar\'s signal is the same computed on the bars up to it', () => {
    const binds = CASES.map(([, args, op, value]) => bindCondition({ id: 'g', enabled: true, test: { kind: 'value', metric: { kind: 'transform', fn: 'gap', of: sma, args }, op, value } } as never, 'c', env));
    const whole = binds.map(b => conditionSignal(b, r => full(r), n)!);
    for (const cut of [60, 200, 377, n - 1]) {
      const T2 = { ...T, dates: T.dates.slice(0, cut + 1), bars: Object.fromEntries(Object.entries(T.bars).map(([k, v]) => [k, Array.isArray(v) || ArrayBuffer.isView(v) ? Array.from(v as ArrayLike<number>).slice(0, cut + 1) : v])) } as unknown as typeof T;
      const c2 = tickerCalc(T2), f2 = (r: { full(c: unknown): unknown }) => r.full(c2) as ArrayLike<number | null>;
      expect([cut, ...binds.map(b => conditionSignal(b, f2, cut + 1)![cut])]).toEqual([cut, ...whole.map(w => w[cut])]);
    }
  });
  it('ERRORS M950: Above By on a band the price is compared with at the session before (Donchian upper) reads it there, as Greater Than does; Below By on it does not; the definition keeps the band as drawn', () => {
    const dc = { kind: 'indicator', indicator: 'I10', output: 'upper' };
    const bind = (of: unknown, op: string, value: number) => bindCondition({ id: 'g', enabled: true, test: { kind: 'value', metric: { kind: 'transform', fn: 'gap', of, args: { unit: 'pct' } }, op, value } } as never, 'c', env as never);
    const sig = (b: ReturnType<typeof bind>) => Array.from(conditionSignal(b, r => full(r), n)!);
    const plain = bind(dc, 'ge', 0.5), written = bind({ kind: 'transform', fn: 'lag', of: dc, args: { bars: 1 } }, 'ge', 0.5);
    expect(sig(plain)).toEqual(sig(written));                                  // read at the session before, once (no double lag)
    expect(sig(plain).some(x => x === 1)).toBe(true);                         // it can fire (on the same session's band it never could)
    expect((plain.test as { metric: { of: unknown } }).metric.of).toMatchObject(dc);
    const band = Array.from(full(resolveSeries(dc as never, 'b', OPTS)));
    const same = gap(T.bars.C, band, T.bars.C, 'pct', 20).map(v => +(isN(v) && v <= -0.5));
    expect(sig(bind(dc, 'le', -0.5))).toEqual(same);                           // Below By the upper band: the session's own band
  });
  it('the Screener validation takes it as a value test, its arguments completed', () => {
    const t = validateTest({ kind: 'value', metric: { kind: 'transform', fn: 'gap', of: sma, args: { unit: 'sd' } }, op: 'le', value: -2 }, 't', vctx(['ALR'])) as { metric: { args: unknown } };
    expect(t.metric.args).toEqual({ unit: 'sd', base: 'close', length: 20 });
  });
  it('refuses a line that is not a price level, in a screen and for one stock, naming the field and how to pass', () => {
    for (const ctx of [env, { ...env, oneStock: true }]) {
      const e = refusal(() => bindCondition({ id: 'g', enabled: true, test: { kind: 'value', metric: { kind: 'transform', fn: 'gap', of: { kind: 'indicator', indicator: 'I13', output: 'rsi' }, args: { unit: 'pct' } }, op: 'ge', value: 3 } } as never, 'c', ctx as never));
      expect([e.code, e.field]).toEqual(['INVALID_CONDITION', 'c.test.metric.of']);
      expect(e.message).toMatch(/must be a price level .+\(right: gap of SMA\(20\) or of Bollinger upper; wrong: gap of RSI or of volume\)\.$/);
    }
  });
});
