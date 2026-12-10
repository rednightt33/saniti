/* EXEC-MULTI-TIMEFRAME F3 (the user's go 2026-12-07, "A - jalankan"; UD172 B, UD174 A, UD176 A): the Screener core on
   intraday bars.
   - evaluationBar picks a stock's last bar whose SESSION is on or before E (an intraday key's first ten characters),
     daily keys exactly as before;
   - validateDefinition: a timeframe left out or "daily" normalizes away (a daily definition's hash does not move); an
     intraday base and a condition's own timeframe (the base or higher) are kept, refused with where and how when the
     publication does not serve it, when it is shorter than the base, or when the test reads a daily-only reference
     (Flow, a cross-section, a rank, a universe attribute), which normalizes to daily when left out;
   - runScreen reads each condition on its timeframe's frame: the cell equals F over the frame's bars at the stock's own
     last bar of session E; a stock with no frame bar is NA INSUFFICIENT_HISTORY; a frame the env lacks is refused;
   - UD176 A: a value that reads past the start of a stock's intraday window (a cumulative output, a lookback longer
     than the bars) carries WINDOW_START_IN_LOOKBACK naming the window's first bar, and only where the window was cut;
     the remark is no distortion (no row badge, no PRICE_BREAKS_IN_RESULT). */
import { describe, expect, it } from 'vitest';
import { F } from '../../../terminal/src/calc/indicators.ts';
import type { Definition, UniverseRow } from '../../src/core/contract.ts';
import { UNIVERSE_DEFAULTS } from '../../src/core/contract.ts';
import { ScreenerError } from '../../src/core/errors.ts';
import { evaluationBar } from '../../src/core/evaluate.ts';
import { SeriesCache, series, tailLength, tickerCalc } from '../../src/core/metrics.ts';
import type { SeriesContext, TickerBars, TickerCalc } from '../../src/core/metrics.ts';
import { previewCells, runScreen } from '../../src/core/screen.ts';
import type { ScreenFrame } from '../../src/core/screen.ts';
import { DAILY_ONLY, dailyOnlyRef } from '../../src/core/dailyonly.ts';
import { definitionHash, validateDefinition } from '../../src/core/validate.ts';
import type { ValidateContext } from '../../src/core/validate.ts';
import { WITHIN_MAX, memoryEnv, rowOf, synth, vctx } from './helpers.ts';

/** A daily ticker's bars re-keyed as `per` intraday bars a session on the sessions of `sessions` (09:00, 10:00, ...). */
function intraday(t: TickerBars, sessions: readonly string[], per = 6, ticker = t.ticker): TickerBars {
  const n = Math.min(t.dates.length, sessions.length * per);
  const keys = Array.from({ length: n }, (_, k) => `${sessions[Math.floor(k / per)]}T${String(9 + (k % per)).padStart(2, '0')}:00`);
  const cut = (a: ArrayLike<unknown>) => Array.from(a).slice(0, n) as any;
  return { ticker, dates: keys, bars: { O: cut(t.bars.O), H: cut(t.bars.H), L: cut(t.bars.L), C: cut(t.bars.C), V: cut(t.bars.V), T: keys } };
}
/** The first `n` bars of a ticker. */
const head = (t: TickerBars, n: number): TickerBars => {
  const cut = (a: ArrayLike<unknown>) => Array.from(a).slice(0, n) as any;
  return { ticker: t.ticker, dates: t.dates.slice(0, n), bars: { O: cut(t.bars.O), H: cut(t.bars.H), L: cut(t.bars.L), C: cut(t.bars.C), V: cut(t.bars.V), T: t.dates.slice(0, n) } };
};

const IX = (() => { const t = synth('IHSG', 3, 300, '2025-01-06'); return { ...t, bars: { ...t.bars, V: t.bars.V.map(() => null) } } })();
const E = IX.dates[IX.dates.length - 1];
const SESSIONS = IX.dates.slice(-50);                                         // the frame covers the newest 50 sessions
const DAILY = ['AAAA', 'BBBB', 'CCCC', 'NOFR', 'LAGG'].map((s, k) => synth(s, 40 + k, 300, '2025-01-06'));
const FRAME = new Map<string, TickerBars>([
  ['AAAA', intraday(synth('AAAA', 140, 300), SESSIONS)],
  ['BBBB', intraday(synth('BBBB', 141, 300), SESSIONS)],
  ['CCCC', intraday(synth('CCCC', 142, 300), SESSIONS)],
  // LAGG's intraday bars stop one session before E (its own last bar is read, as a stale daily stock's is)
  ['LAGG', head(intraday(synth('LAGG', 143, 300), SESSIONS), 49 * 6)],
  // NOFR has no bar on this timeframe
]);
const IX_FRAME = intraday(synth('IHSG', 144, 300), SESSIONS);
const ROWS: UniverseRow[] = DAILY.map(t => rowOf(t, E, { adv20_idr: 5e9, last: 1000 }));
const U = { ...UNIVERSE_DEFAULTS, price_min: null, adv20_min_idr: null } as Definition['universe'];
const CTX: ValidateContext = { ...vctx(DAILY.map(t => t.ticker)), timeframes: ['15m', '1h'] };
const ind = (indicator: string, output: string, params?: Record<string, unknown>) => ({ kind: 'indicator' as const, indicator, output, ...(params ? { params } : {}) });
const close = { kind: 'price', field: 'close' } as const;

/** The worker's frame of one timeframe, in memory: its own series cache, keyed by its own data (never the daily one). */
function frameOf(bars: Map<string, TickerBars>, windowStarts: Record<string, string> = {}, timeframe = '1h'): ScreenFrame {
  const cache = new SeriesCache(1 << 28), calcs = new Map<string, TickerCalc>();
  const sctx: SeriesContext = { versions: { price_data: 'f'.repeat(64), screener_engine: 'e'.repeat(16) }, tailLength: tailLength(WITHIN_MAX), cache };
  const calc = (t: TickerBars) => { let c = calcs.get(t.ticker); if (!c) calcs.set(t.ticker, c = tickerCalc(t)); return c };
  const all = [...bars.values()];
  return {
    timeframe, evaluationDate: E, bars: t => bars.get(t), index: IX_FRAME, series: (r, t) => series(sctx, calc(t), r),
    windowStart: t => windowStarts[t], avgBars: all.reduce((n, t) => n + t.dates.length, 0) / all.length,
  };
}
const envWith = (f: ScreenFrame | undefined) => memoryEnv(DAILY, IX, ROWS, E, { frame: tf => (f && tf === f.timeframe ? f : undefined) });
const norm = (d: unknown, ctx: ValidateContext = CTX) => validateDefinition(d, ctx) as Definition;
const refusal = (fn: () => unknown): ScreenerError => { try { fn() } catch (e) { return e as ScreenerError } throw new Error('not refused') };

describe('evaluationBar reads the session of a key', () => {
  it('daily keys: the last date on or before E, as before', () => {
    const d = ['2026-12-01', '2026-12-02', '2026-12-04'];
    expect([evaluationBar(d, '2026-12-04'), evaluationBar(d, '2026-12-03'), evaluationBar(d, '2026-11-30')]).toEqual([2, 1, -1]);
  });
  it('intraday keys: the last bar of session E (a bare `key <= E` would drop every bar of E), none of a later session', () => {
    const k = ['2026-12-03T14:00', '2026-12-04T09:00', '2026-12-04T15:00', '2026-12-05T09:00'];
    expect(evaluationBar(k, '2026-12-04')).toBe(2);
    expect(evaluationBar(k, '2026-12-03')).toBe(0);
    expect(evaluationBar(k, '2026-12-02')).toBe(-1);
  });
});

describe('a definition\'s timeframes (UD172 B)', () => {
  const base: Definition = { universe: U, logic: 'all', conditions: [
    { id: 'a', enabled: true, test: { kind: 'value', op: 'lt', value: 45, metric: ind('I13', 'rsi', { length: 7 }) } }] } as Definition;
  it('left out or "daily" normalizes away, so a daily definition and its hash do not move', async () => {
    const plain = norm(base);
    expect(plain.timeframe).toBeUndefined();
    expect(plain.conditions[0].timeframe).toBeUndefined();
    const spelled = norm({ ...base, timeframe: 'daily', conditions: [{ ...base.conditions[0], timeframe: 'daily' }] });
    expect(spelled).toEqual(plain);
    expect(await definitionHash(spelled)).toBe(await definitionHash(plain));
  });
  it('an intraday base and a higher condition timeframe are kept; a condition on the base drops its own', async () => {
    const d = norm({ ...base, timeframe: '15m', conditions: [{ ...base.conditions[0], timeframe: '1h' }, { ...base.conditions[0], id: 'b', timeframe: '15m' }] });
    expect(d.timeframe).toBe('15m');
    expect(d.conditions.map(c => c.timeframe)).toEqual(['1h', undefined]);
    expect(await definitionHash(d)).not.toBe(await definitionHash(norm(base)));
  });
  it('a condition shorter than the base is refused naming its field, with a right and a wrong example', () => {
    const e = refusal(() => norm({ ...base, timeframe: '1h', conditions: [{ ...base.conditions[0], timeframe: '15m' }] }));
    expect([e.code, e.field]).toEqual(['INVALID_CONDITION', 'definition.conditions[0].timeframe']);
    expect(e.message).toMatch(/right: .*wrong: /);
  });
  it('a timeframe the publication does not serve is refused (METRIC_UNAVAILABLE), on the base and on an enabled condition', () => {
    const b = refusal(() => norm({ ...base, timeframe: '4h' }));
    expect([b.code, b.field]).toEqual(['METRIC_UNAVAILABLE', 'definition.timeframe']);
    const c = refusal(() => norm({ ...base, timeframe: '15m', conditions: [{ ...base.conditions[0], timeframe: '4h' }] }));
    expect([c.code, c.field]).toEqual(['METRIC_UNAVAILABLE', 'definition.conditions[0].timeframe']);
    // a switched-off condition is checked for its shape only
    expect(norm({ ...base, timeframe: '15m', conditions: [{ ...base.conditions[0], enabled: false, timeframe: '4h' }] }).conditions[0].timeframe).toBe('4h');
    // on a daily base every intraday condition is shorter than the base
    expect(refusal(() => norm({ ...base, conditions: [{ ...base.conditions[0], timeframe: '1h' }] })).code).toBe('INVALID_CONDITION');
    // with no intraday file published, only daily is served
    const none = refusal(() => norm({ ...base, timeframe: '1h' }, vctx(DAILY.map(t => t.ticker))));
    expect(none.message).toMatch(/only daily bars are published now/);
  });
  it('a value that is no timeframe is refused with the timeframes the catalog lists', () => {
    const e = refusal(() => norm({ ...base, timeframe: '1d' }));
    expect([e.code, e.field]).toEqual(['INVALID_CONDITION', 'definition.timeframe']);
    expect((e.details as { allowed: string[] }).allowed).toEqual(['daily', '15m', '1h']);
  });
  it('a Flow test reads daily: left out it is daily on an intraday base; any other timeframe is refused', () => {
    // switched off, so the broker data need not be published: the timeframe rule is checked all the same
    const flow = { id: 'f', enabled: false, test: { kind: 'value', op: 'gt', value: 0, metric: { kind: 'flow', metric: 'fnet', params: { window: 20 } } } };
    const d = norm({ ...base, timeframe: '1h', conditions: [flow] });
    expect(d.conditions[0].timeframe).toBe('daily');
    const e = refusal(() => norm({ ...base, timeframe: '15m', conditions: [{ ...flow, timeframe: '1h' }] }));
    expect([e.code, e.field]).toEqual(['INVALID_CONDITION', 'definition.conditions[0].timeframe']);
    expect(e.message).toMatch(/daily/);
  });
  it('every daily-only kind of dailyonly.ts (the page reads the same list, F4) is a metric reference kind of the validator', () => {
    // a reference of an unknown kind is refused with the kinds the validator knows (validate.ts REF_KEYS)
    const bad = { id: 'x', enabled: false, test: { kind: 'value', op: 'gt', value: 0, metric: { kind: 'no-such-kind' } } };
    const allowed = (refusal(() => norm({ ...base, conditions: [bad] })).details as { allowed: string[] }).allowed;
    expect(Object.keys(DAILY_ONLY).filter(k => !allowed.includes(k))).toEqual([]);
    expect(dailyOnlyRef({ kind: 'value', op: 'gt', value: 0, metric: { kind: 'indicator', indicator: 'rsi' } }, 't')).toBeNull();
    expect(dailyOnlyRef({ kind: 'cross', a: { kind: 'price', field: 'close' }, b: { kind: 'rank', of: {} } }, 't')).toEqual({ field: 't.b', why: DAILY_ONLY.rank });
  });
});

describe('runScreen on a frame', () => {
  // an hourly screen with one daily condition (UD172 B: a condition reads the base or a higher timeframe)
  const def = norm({ universe: U, logic: 'all', timeframe: '1h', conditions: [
    { id: 'd', enabled: true, timeframe: 'daily', test: { kind: 'value', op: 'lt', value: 101, metric: ind('I13', 'rsi', { length: 14 }) } },
    { id: 'h', enabled: true, test: { kind: 'value', op: 'lt', value: 101, metric: ind('I13', 'rsi', { length: 14 }) } }] });
  it('an intraday cell is F over the frame\'s bars at the stock\'s last bar of session E; its summary names the timeframe', () => {
    const res = runScreen(def, envWith(frameOf(FRAME)), { exhaustive: true });
    for (const tk of ['AAAA', 'BBBB', 'CCCC']) {
      const t = FRAME.get(tk)!, at = t.dates.length - 1;
      const cell = res.rows.find(r => r.ticker === tk)!.cells.find(c => c.id === 'h')!;
      expect(cell.eval_date).toBe(t.dates[at]);
      expect(cell.eval_date!.slice(0, 10)).toBe(E);
      expect(cell.value).toBeCloseTo(F.rsi(t.bars as never, { length: 14 }).rsi[at]!, 9);
    }
    expect(res.conditions.find(c => c.id === 'h')!.timeframe).toBe('1h');
    expect(res.conditions.find(c => c.id === 'd')!.timeframe).toBeUndefined();
  });
  it('a stock whose bars stopped earlier is read at its own last bar; one with no frame bar is NA INSUFFICIENT_HISTORY', () => {
    const res = runScreen(def, envWith(frameOf(FRAME)), { exhaustive: true });
    const lag = res.rows.find(r => r.ticker === 'LAGG')!.cells.find(c => c.id === 'h')!;
    expect(lag.eval_date).toBe(FRAME.get('LAGG')!.dates.at(-1));
    expect(lag.eval_date! < E).toBe(true);
    const none = res.rows.find(r => r.ticker === 'NOFR')!.cells.find(c => c.id === 'h')!;
    expect([none.status, none.reason]).toEqual(['na', 'INSUFFICIENT_HISTORY']);
  });
  it('a bar of a session after E is never read (the worker drops them; the core reads by session too)', () => {
    const later = new Map(FRAME);
    const a = FRAME.get('AAAA')!, extra = `${'9999-12-31'}T09:00`;
    later.set('AAAA', { ...a, dates: [...a.dates, extra], bars: { ...a.bars, C: [...Array.from(a.bars.C), 1e9] as any, O: [...Array.from(a.bars.O), 1] as any,
      H: [...Array.from(a.bars.H), 1e9] as any, L: [...Array.from(a.bars.L), 1] as any, V: [...Array.from(a.bars.V as ArrayLike<number>), 1] as any, T: [...a.dates, extra] } });
    const cell = runScreen(def, envWith(frameOf(later)), { exhaustive: true }).rows.find(r => r.ticker === 'AAAA')!.cells.find(c => c.id === 'h')!;
    expect(cell.eval_date).toBe(a.dates.at(-1));
  });
  it('a frame the env does not hold is refused METRIC_UNAVAILABLE naming the condition\'s timeframe', () => {
    const e = refusal(() => runScreen(def, envWith(undefined), {}));
    expect([e.code, e.field]).toEqual(['METRIC_UNAVAILABLE', 'definition.conditions[1].timeframe']);
  });
  it('the preview reads the same frame cells', () => {
    const env = envWith(frameOf(FRAME));
    const run = runScreen(def, env, { exhaustive: true }).rows.find(r => r.ticker === 'BBBB')!;
    const p = previewCells(def, env, 'BBBB');
    expect(p.cells).toEqual(run.cells);
    expect(p.frames.map(f => f?.timeframe ?? null)).toEqual([null, '1h']);
  });
});

describe('the start of the intraday window (UD176 A)', () => {
  const def = norm({ universe: U, logic: 'all', timeframe: '1h', conditions: [
    // OBV above its 20-bar average: a cumulative line, which reads the whole history (report 6.12)
    { id: 'obv', enabled: true, test: { kind: 'state', lhs: ind('I40', 'obv'), op: 'gt', rhs: { kind: 'transform', fn: 'ma', of: ind('I40', 'obv'), args: { ma: 'SMA', length: 20 } } } },
    { id: 'sma', enabled: true, test: { kind: 'state', lhs: close, op: 'gt', rhs: ind('I01', 'sma', { length: 5 }) } },
    { id: 'long', enabled: true, test: { kind: 'event', within: 20, signal: { lhs: close, op: 'crosses_above', rhs: ind('I01', 'sma', { length: 5 }) } } }] });
  const starts = { AAAA: FRAME.get('AAAA')!.dates[0] };                        // AAAA's window was cut; BBBB's holds its whole history
  it('a cumulative value on a cut window carries the remark naming the window\'s first bar; a short window does not', () => {
    const res = runScreen(def, envWith(frameOf(FRAME, starts)), { exhaustive: true });
    const a = res.rows.find(r => r.ticker === 'AAAA')!;
    const obv = a.cells.find(c => c.id === 'obv')!;
    expect([obv.remark, obv.remark_dates]).toEqual(['WINDOW_START_IN_LOOKBACK', [starts.AAAA]]);
    expect(obv.status).not.toBe('na');                                        // shown as computed, marked only
    expect(a.cells.find(c => c.id === 'sma')!.remark ?? null).toBeNull();
    expect(a.cells.find(c => c.id === 'long')!.remark ?? null).toBeNull();
    const b = res.rows.find(r => r.ticker === 'BBBB')!;
    expect(b.cells.find(c => c.id === 'obv')!.remark ?? null).toBeNull();     // the whole history: nothing cut
  });
  it('the remark is no distortion: no PRICE_BREAK badge, no PRICE_BREAKS_IN_RESULT warning', () => {
    const res = runScreen(def, envWith(frameOf(FRAME, starts)), { exhaustive: true });
    expect(res.warnings.map(w => w.code)).not.toContain('PRICE_BREAKS_IN_RESULT');
    expect(res.rows.find(r => r.ticker === 'AAAA')!.remarks).toEqual([]);
  });
  it('a lookback longer than the stock\'s bars on a cut window carries it too (an EVENT whose search passes the start)', () => {
    const short = new Map(FRAME);
    short.set('AAAA', head(FRAME.get('AAAA')!, 12));                          // 12 bars: within 20 reaches before the first
    const cut = { AAAA: short.get('AAAA')!.dates[0] };
    const late = { ...def, conditions: def.conditions.filter(c => c.id === 'long') };
    const ev = previewCells(late, envWith(frameOf(short, cut)), 'AAAA').cells[0];
    expect(ev.remark).toBe('WINDOW_START_IN_LOOKBACK');
    expect(ev.remark_dates).toEqual([cut.AAAA]);
  });
});
