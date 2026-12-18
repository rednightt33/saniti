/* EXEC-BACKTEST-REVAMP P1: conditions in the Screener's grammar (kind 'test') computed per bar by the worker
   (src/grammar.ts). The oracle is the Screener itself: for sampled days t, runScreen with the evaluation date t on the
   data cut at t (only what was known that day) must pass a ticker exactly when the backtest's series is 1 on day t
   computed from the whole history. One check covers parity with the Screener and the absence of look-ahead. Also: the
   refusals (reference kinds without a per-day value, the Screener's own validation as the Backtest's ValidationError),
   EVENT within as a rolling window, bar 0, INDICATOR_OUTPUT_EMPTY, the series memo, and the start-up check. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Calc, conditionSeries } from '../../edge-bff/backtest/src/core/conditions.ts';
import { ValidationError } from '../../edge-bff/backtest/src/core/registry.ts';
import type { Definition } from '../../edge-bff/screener/src/core/contract.ts';
import { UNIVERSE_DEFAULTS } from '../../edge-bff/screener/src/core/contract.ts';
import { runScreen } from '../../edge-bff/screener/src/core/screen.ts';
import { SBY_ID } from '../../edge-bff/screener/src/core/registry.ts';
import { tradeDistortions } from '../../edge-bff/backtest/src/core/engine.ts';
import { headBars, memoryEnv, rowOf, synth } from '../../edge-bff/screener/tests/core/helpers.ts';
import { GRAMMAR_DEFAULTS, checkTest, grammarProblems, installBacktestGrammar } from '../src/grammar.ts';
import { REPO_ROOT } from '../src/version.ts';
import { toApiError } from '../src/errors.ts';
import { cutsOf } from '../../edge-bff/screener/tests/core/cuts.ts';

installBacktestGrammar();

const IX = (() => { const t = synth('IHSG', 3, 420, '2024-06-03'); return { ...t, bars: { ...t.bars, V: t.bars.V.map(() => null) } } })();
const A = synth('GA01', 701, 420, '2024-06-03');
const rsi = { kind: 'indicator', indicator: 'I13', output: 'rsi', params: {} };
const close = { kind: 'price', field: 'close' };
const kamaState = { kind: 'indicator', indicator: 'I58', output: 'color_state', params: {} };
const TESTS: Record<string, unknown> = {
  value_between: { kind: 'value', metric: rsi, op: 'between', value: 40, value2: 60 },
  state_cross_line: { kind: 'state', lhs: close, op: 'gt', rhs: { kind: 'indicator', indicator: 'I01', output: 'sma', params: {} } },
  event_cross_donchian: { kind: 'event', within: 2, signal: { lhs: close, op: 'crosses_above', rhs: { kind: 'indicator', indicator: 'I10', output: 'upper', params: { length: 20 } } } },
  event_cross_within: { kind: 'event', within: 5, signal: { lhs: rsi, op: 'crosses_above', rhs: { value: 50 } } },
  state_pattern: { kind: 'state', pattern: { kind: 'pattern', type: 'volspike', params: { length: 20, threshold: 1.5 } } },
  event_pattern: { kind: 'event', within: 3, signal: { pattern: { kind: 'pattern', type: 'breakout', params: { length: 60 } } } },
  value_transform: { kind: 'value', metric: { kind: 'transform', fn: 'zscore', of: close, args: { length: 20 } }, op: 'gt', value: 0.5 },
  value_vs_index: { kind: 'value', metric: { kind: 'transform', fn: 'vs_index', of: close, args: {} }, op: 'gt', value: 0 },
  window_at_least: { kind: 'window', mode: 'at_least', length: 10, count: 3, test: { kind: 'value', metric: rsi, op: 'gt', value: 55 } },
  // the category forms (EXEC-PINE-INDICATORS, Alpha KAMA's colour; a lab indicator, which the worker computes)
  category_state: { kind: 'value', metric: { kind: 'transform', fn: 'in_categories', of: kamaState, args: { categories: 'yellow,yellow_green,green' } }, op: 'gt', value: 0.5 },
  category_change_within: { kind: 'window', mode: 'ever', length: 10, test: { kind: 'value', metric: { kind: 'transform', fn: 'category_change', of: kamaState,
    args: { changes: 'red>orange,orange>yellow,yellow>yellow_green,yellow_green>green,green>yellow_green,yellow_green>yellow,yellow>orange,orange>red' } }, op: 'gt', value: 0.5 } },
  // EXEC-ALERT-LINE-GAP step 6: the Screener's and the Backtest's "Close above / below <line> by" cards (screener forms.ts
  // gapTest), in each unit: a percent above SMA(20), standard deviations below it over 30 sessions, a price amount above
  // Donchian's prior upper band (the card reads it at the session before)
  gap_pct_above: { kind: 'value', metric: { kind: 'transform', fn: 'gap', of: { kind: 'indicator', indicator: 'I01', output: 'sma', params: {} }, args: { unit: 'pct', base: 'close' } }, op: 'ge', value: 1 },
  gap_sd_below: { kind: 'value', metric: { kind: 'transform', fn: 'gap', of: { kind: 'indicator', indicator: 'I01', output: 'sma', params: {} }, args: { unit: 'sd', base: 'close', length: 30 } }, op: 'le', value: -0.5 },
  gap_price_above_prior_band: { kind: 'value', metric: { kind: 'transform', fn: 'gap', of: { kind: 'transform', fn: 'lag', of: { kind: 'indicator', indicator: 'I10', output: 'upper', params: { length: 20 } }, args: { bars: 1 } },
    args: { unit: 'price', base: 'close' } }, op: 'ge', value: 0 },
  // ERRORS M950: the band as drawn (the Terminal's alert and the cards send it so); the core reads it at the session before
  gap_price_above_band: { kind: 'value', metric: { kind: 'transform', fn: 'gap', of: { kind: 'indicator', indicator: 'I10', output: 'upper', params: { length: 20 } },
    args: { unit: 'price', base: 'close' } }, op: 'ge', value: 0 },
};
const U = { ...UNIVERSE_DEFAULTS, price_min: null, adv20_min_idr: null } as Definition['universe'];
const calcOf = (t = A) => new Calc(t.bars as never, undefined, { ticker: t.ticker, dates: t.dates, index: { dates: IX.dates, bars: IX.bars as never } });
const cond = (id: string, t: unknown) => ({ id, kind: 'test', test: t }) as never;

/** The Screener's verdict for ticker t on its day `at`, from the data cut there (ticker and IHSG). */
function screenerPasses(test: unknown, at: number): boolean {
  const E = A.dates[at], t = headBars(A, at + 1), ix = headBars(IX, IX.dates.indexOf(E) + 1);
  const r = runScreen({ universe: U, conditions: [{ id: 'a', enabled: true, test }], logic: 'all' } as unknown as Definition, memoryEnv([t], ix, [rowOf(t, E)], E));
  const row = r.rows.find(x => x.ticker === A.ticker);
  return !!row && row.cells.length === 1 && row.cells[0].status === 'pass';
}

test('every grammar form: the per-bar series equals the Screener on the data cut at each sampled day', () => {
  const days = Array.from({ length: 24 }, (_, k) => 30 + k * 16).filter(i => i < A.dates.length);
  let on = 0, off = 0;
  for (const [name, t] of Object.entries(TESTS)) {
    const s = conditionSeries(calcOf(), cond('a', t), `entry.conditions[0]`);
    // the sampled days and days where the series changes (cuts.ts: a read of the next bar shows only where the
    // series changes; re-check of 2026-11-25, recheck2/NEW-1)
    for (const i of cutsOf(s, A.dates.length, days)) { assert.equal(!!s[i], screenerPasses(t, i), `${name} on ${A.dates[i]} (bar ${i})`); if (s[i]) on++; else off++ }
    assert.ok(s.reduce((a, b) => a + b, 0) > 0, `${name} is true somewhere (a test that never passes proves nothing)`);
  }
  console.log(`parity: ${on} passing and ${off} failing sampled days`);
  assert.ok(on >= 20 && off >= 20, `both verdicts are sampled (${on} pass, ${off} fail)`);
});

test('EVENT within is a rolling window over the markers, bar 0 is never true', () => {
  const t1 = { kind: 'event', within: 1, signal: { lhs: rsi, op: 'crosses_above', rhs: { value: 50 } } };
  const t5 = { ...t1, within: 5 };
  const m = conditionSeries(calcOf(), cond('a', t1), 'f'), w = conditionSeries(calcOf(), cond('a', t5), 'f');
  for (let i = 0; i < m.length; i++) {
    let any = 0; for (let k = Math.max(1, i - 4); k <= i; k++) any |= m[k];
    assert.equal(w[i], i === 0 ? 0 : any, `bar ${i}`);
  }
  assert.equal(conditionSeries(calcOf(), cond('a', TESTS.state_cross_line), 'f')[0], 0);
});

test('reference kinds without a per-day value are refused with their reason, before any computation', () => {
  const refused: [string, unknown][] = [
    ['universe', { kind: 'value', metric: { kind: 'universe', attribute: 'adv20_idr' }, op: 'gt', value: 1 }],
    ['xsection', { kind: 'value', metric: { kind: 'xsection', metric: 'return_rank', params: {} }, op: 'gt', value: 50 }],
    ['rank', { kind: 'value', metric: { kind: 'rank', of: rsi }, op: 'gt', value: 50 }],
    // P3: Flow indicators are read per bar; refused are the ones without a point-in-time value yet, with their reason
    ['flow FL31', { kind: 'value', metric: { kind: 'flow', metric: 'FL31', params: {} }, op: 'gt', value: 0 }],
    ['flow fnet', { kind: 'value', metric: { kind: 'flow', metric: 'fnet', params: {} }, op: 'gt', value: 0 }],
  ];
  for (const [kind, t] of refused) {
    assert.throws(() => conditionSeries(calcOf(), cond('a', t), 'entry.conditions[0]'), (e: unknown) => {
      assert.ok(e instanceof ValidationError, kind);
      assert.equal((e as ValidationError).code, 'CONDITION_UNAVAILABLE', kind);
      assert.match((e as ValidationError).field ?? '', /^entry\.conditions\[0\]\.test\.metric/, kind);
      return true;
    }, kind);
  }
});

test('the Screener\'s validation answers as the Backtest\'s ValidationError, with its code and field', () => {
  assert.throws(() => conditionSeries(calcOf(), cond('a', { kind: 'value', metric: rsi, op: 'between', value: 8, value2: 2 }), 'entry.conditions[1]'),
    (e: unknown) => e instanceof ValidationError && e.code === 'INVALID_CONDITION' && e.field === 'entry.conditions[1].test.value2');
  assert.throws(() => conditionSeries(calcOf(), cond('a', { kind: 'event', within: GRAMMAR_DEFAULTS.withinMax + 1, signal: { lhs: rsi, op: 'crosses_above', rhs: { value: 50 } } }), 'f'),
    (e: unknown) => e instanceof ValidationError && e.code === 'LIMIT_EXCEEDED');
  assert.throws(() => conditionSeries(calcOf(), cond('a', { kind: 'nope' }), 'f'), (e: unknown) => e instanceof ValidationError);
  // parameters completed (normalized): the same condition with and without its defaults is one test
  assert.deepEqual(checkTest(cond('a', TESTS.value_between), 'f'), checkTest(cond('a', { ...(TESTS.value_between as object), metric: { ...rsi, params: { length: 14 } } }), 'f'));
});

test('a series without any value up to the period end is INDICATOR_OUTPUT_EMPTY (the validation path on no bars too)', () => {
  const short = headBars(A, 10);
  assert.throws(() => conditionSeries(calcOf(short), cond('a', TESTS.value_transform), 'f'), (e: unknown) => e instanceof ValidationError && e.code === 'INDICATOR_OUTPUT_EMPTY');
  const empty = new Calc({ O: [], H: [], L: [], C: [], V: [] } as never);
  assert.throws(() => conditionSeries(empty, cond('a', TESTS.value_between), 'f'), (e: unknown) => e instanceof ValidationError && e.code === 'INDICATOR_OUTPUT_EMPTY');
  // up to `last`: values only after the period end do not count
  assert.throws(() => conditionSeries(calcOf(), cond('a', TESTS.value_transform), 'f', 5), (e: unknown) => e instanceof ValidationError && e.code === 'INDICATOR_OUTPUT_EMPTY');
});

test('series are kept per ticker under their resolved key: two conditions on one series compute it once', () => {
  const c = calcOf();
  conditionSeries(c, cond('a', TESTS.value_between), 'f');
  const n = c.seriesMemo.size;
  conditionSeries(c, cond('b', { kind: 'value', metric: rsi, op: 'gt', value: 70 }), 'f');
  assert.equal(c.seriesMemo.size, n);
});

test('start-up: the Screener registry, catalog and their sources agree in this tree', () => {
  assert.deepEqual(grammarProblems(REPO_ROOT), []);
});

test('Stage C F9: a refusal of the Screener\'s validation keeps its details in the worker\'s answer', () => {
  const rsi = { kind: 'indicator', indicator: 'I13', output: 'rsi', params: {} };
  let err: unknown;
  try { checkTest({ id: 'a', kind: 'test', test: { kind: 'event', within: 500, signal: { lhs: rsi, op: 'crosses_above', rhs: { value: 50 } } } }, 'entry.conditions[0]') } catch (e) { err = e }
  assert.ok(err instanceof ValidationError);
  const { status, error } = toApiError(err);
  assert.equal(status, 422); assert.equal(error.code, 'LIMIT_EXCEEDED'); assert.equal(error.field, 'entry.conditions[0].test.within');
  assert.ok(error.details && typeof error.details === 'object' && Object.keys(error.details).length > 0, JSON.stringify(error));
});

test('Stage C F1: the empty-series refusal is decided on the bars up to the period\'s end only', () => {
  const s = synth('AAAA', 3, 400), c = new Calc(s.bars as never, undefined, { ticker: 'AAAA', dates: s.dates });
  const cond = { id: 'a', kind: 'test', test: { kind: 'state', lhs: { kind: 'price', field: 'close' }, op: 'gt', rhs: { kind: 'indicator', indicator: 'I01', output: 'sma', params: { length: 200 } } } } as never;
  // the SMA(200) has its first value on bar 199: a period ending before it is refused, whatever the later bars hold
  assert.throws(() => conditionSeries(c, cond, 'f', 150), (e: unknown) => e instanceof ValidationError && e.code === 'INDICATOR_OUTPUT_EMPTY' && /up to the end of the period/.test(e.message));
  const h = headBars(s, 151);
  assert.throws(() => conditionSeries(new Calc(h.bars as never, undefined, { ticker: 'AAAA', dates: h.dates }), cond, 'f', 150), (e: unknown) => e instanceof ValidationError && e.code === 'INDICATOR_OUTPUT_EMPTY');
  assert.ok(conditionSeries(c, cond, 'f', 250).some(Boolean));
});

/* EXEC-PRICE-DISTORTION UD55 (the user 2026-11-25, "3. Ok boleh": the effective window "used for the cell mark, the row
   badge (D-1) and the Backtest trade flag"): Calc.reach, which decides the trade flag (engine.ts tradeDistortions), reads
   the Screener's lookback rule (evaluate.ts seriesLookbackStarts): an RSI condition reaches back to the first of its
   window's moving bars, as the Screener marks its cell; an output without a window (Stochastic RSI's K: a reset) reaches
   bar 0. */
test('UD55: an RSI condition reaches back its effective window as the Screener marks its cell, Stochastic RSI the whole history; the trade flag follows', () => {
  const W = SBY_ID.I13.outputs.find(o => o.key === 'rsi')!.effective_window!.bars!;
  const c = calcOf(), test = { kind: 'value', metric: rsi, op: 'gt', value: 0 };
  conditionSeries(c, cond('a', test), 'entry.conditions[0]');
  const C = A.bars.C as number[], last = A.dates.length - 1;
  // the W-th moving bar back from bar i (a close that differs from the one before), counted here
  const startAt = (i: number) => { let m = 0; for (let k = i; k >= 0; k--) if ((k === 0 || C[k] !== C[k - 1]) && ++m >= W) return k; return -1 };
  for (const i of [W + 30, 300, last]) assert.equal(c.reach![i], Math.max(0, startAt(i)), `bar ${i}`);
  const s = c.reach![last];
  assert.ok(s > 100, `the reach at the last bar is bounded (${s})`);
  // the Screener's cell on the same day: unmarked for an ex-date on the reach's first bar, marked one bar later
  const cell = (d: number) => {
    const row = rowOf(A, A.dates[last], {}, [{ code: 'PRICE_BREAK', action: 'STOCK_SPLIT', ex_date: A.dates[d], ratio_old: 1, ratio_new: 2, close_ratio: 0.5 }]);
    return runScreen({ universe: U, conditions: [{ id: 'a', enabled: true, test }], logic: 'all' } as unknown as Definition, memoryEnv([A], IX, [row], A.dates[last])).rows[0].cells[0].remark;
  };
  assert.deepEqual([cell(s), cell(s + 1)], [null, 'PRICE_BREAK_IN_LOOKBACK']);
  // the trade flag: a break after the reach's first bar flags a trade signalled on the last bar, one on it or older not
  const flags = (bar: number) => tradeDistortions({ calc: c, data: { prices: { dates: A.dates } }, distortions: [{ date: A.dates[bar], bar, kind: 'unadjusted' }] } as never, last, last).map(x => x.kind);
  assert.deepEqual([flags(s + 1), flags(s), flags(10)], [['unadjusted'], [], []]);
  const k = calcOf();
  conditionSeries(k, cond('b', { kind: 'value', metric: { kind: 'indicator', indicator: 'I14', output: 'k', params: {} }, op: 'gt', value: 50 }), 'entry.conditions[0]');
  assert.equal(k.reach![last], 0);
});

/* EXEC-ALERT-LINE-GAP open part a: gap in standard deviations has a value 2 sessions after its line, but at bar i it reads
   the line over the N sessions before i, so the trade flag reaches back the line's window and N (the Screener's lookback
   rule, evaluate.ts lookbackSides), as the Screener marks the cell; in percent it reads the line at i only. */
test('a gap condition reaches back its line\'s window and, in std dev, the N sessions before; the Screener marks its cell at the same bar', () => {
  const sma = { kind: 'indicator', indicator: 'I01', output: 'sma', params: { length: 20 } }, last = A.dates.length - 1;
  const gapOf = (args: Record<string, unknown>) => ({ kind: 'value', metric: { kind: 'transform', fn: 'gap', of: sma, args }, op: 'ge', value: -1e9 });
  for (const [args, back] of [[{ unit: 'sd', base: 'close', length: 30 }, 30 + 19], [{ unit: 'pct', base: 'close' }, 19], [{ unit: 'sd', base: 'low', length: 5 }, 5 + 19]] as const) {
    const c = calcOf(), test = gapOf(args);
    conditionSeries(c, cond('a', test), 'entry.conditions[0]');
    for (const i of [120, 300, last]) assert.equal(c.reach![i], i - back, `${JSON.stringify(args)} at bar ${i}`);
    const cell = (d: number) => {
      const row = rowOf(A, A.dates[last], {}, [{ code: 'PRICE_BREAK', action: 'STOCK_SPLIT', ex_date: A.dates[d], ratio_old: 1, ratio_new: 2, close_ratio: 0.5 }]);
      return runScreen({ universe: U, conditions: [{ id: 'a', enabled: true, test }], logic: 'all' } as unknown as Definition, memoryEnv([A], IX, [row], A.dates[last])).rows[0].cells[0].remark;
    };
    assert.deepEqual([cell(last - back), cell(last - back + 1)], [null, 'PRICE_BREAK_IN_LOOKBACK'], JSON.stringify(args));
  }
});

/* Re-check round 2 (agents_20261126-backtest, B2-1): a trade's price-distortion flags read the stock's own bars. With the
   period starting long after the stock's first bar, a one-day spike (an anomaly) two months before every signal flags no
   trade whose entry (close against its 5-session average) cannot read it; from the stock's first bar the trades whose
   window holds the spike are flagged. */
test('price-distortion flags follow the signal\'s own bar when the period starts after the stock\'s first bar (B2-1)', async () => {
  const { prepare, run } = await import('../../edge-bff/backtest/src/core/engine.ts');
  const { sessions, ticker } = await import('./lookahead/fixture.ts');
  const dates = sessions('2025-01-06', 300), t = ticker('SPKE', 71, dates);
  const C = t.bars.C as number[], H = t.bars.H as number[], O = t.bars.O as number[], L = t.bars.L as number[];
  C[100] = Math.round(C[99] * 1.6); H[100] = C[100]; O[100] = C[100]; L[100] = C[100];
  const ctx = () => prepare({ ihsg: { ticker: 'IHSG', dates, bars: t.bars, dropped: 0 } as never, classification: {},
    tickers: { SPKE: { prices: { ticker: 'SPKE', dates, bars: t.bars, dropped: 0 } as never, corporate_actions: [] } } } as never);
  const q = (from: number) => ({ schema_version: 1, mode: 'single', single: { ticker: 'SPKE', benchmark: 'buy_and_hold' }, period: { from: dates[from], to: dates[299], oos_fraction: 0 },
    entry: { logic: 'all', at_least: 1, window_bars: 1, conditions: [{ id: 'p', kind: 'test', test: { kind: 'value', metric: { kind: 'transform', fn: 'vs_average', of: { kind: 'price', field: 'close' }, args: { ma: 'SMA', length: 5, form: 'percent' } }, op: 'gt', value: 0 } }] },
    exit: { atr_length: 14, stop: { mode: 'none', pct: 0.07, atr_mult: 2, reward_risk_x: 2, line: { indicator: 'I09', output: 'supertrend' } }, take_profit: { mode: 'none', pct: 0.15, r_multiple: 2, atr_mult: 3 },
      trailing: { mode: 'none', pct: 0.05, chandelier_length: 22, chandelier_mult: 3, line: { indicator: 'I01', output: 'sma' } }, max_hold_bars: 3, signals: { logic: 'any', conditions: [] } },
    sizing: { capital_idr: 100e6, allocation_fraction: 1 }, costs: { buy_fee: 0.0015, sell_fee: 0.0025, slippage: 0.0005, skip_ara_open_gap: false, ara_gap_fraction: 0.2 },
    robustness: { monte_carlo_runs: 0, seed: 7, sensitivity: false } }) as never;
  const flagged = (l: { trades: { signal_bar: number; flags: { distortions?: unknown[] } }[]; dates: string[] }) =>
    l.trades.filter(x => (x.flags.distortions ?? []).length).map(x => dates.indexOf(l.dates[x.signal_bar]));
  const late = run(ctx(), q(150));
  assert.ok(late.trades.length > 0);
  assert.deepEqual(flagged(late), [], 'no trade of a period from bar 150 reads the spike of bar 100');
  const early = run(ctx(), q(1)), near = flagged(early);
  assert.ok(near.length > 0 && near.every(i => i >= 100 && i <= 106), `the flagged signals read the spike: ${near}`);
});
