/* EXEC-TERMINAL-ALERTS A5: an alert's conditions checked and read on every bar (conditions.ts, CONTRACT.md 2.1, 2.4).
   - The check normalizes (parameters complete), keeps `crosses` and the channel (the Screener's validation refuses both,
     decision 1A), and refuses with the field and the fix: bounds the wrong way round, an op the drawing's kind has not,
     a fib without its level, a drawing no longer saved, a rank (no per-bar value), a subject with no per-bar value.
   - The reading equals an independent computation on the Terminal's formulas: RSI crossing 50 either way, the close
     against a trend line, a long position's target touched by the high.
   - No look-ahead: each bar's signal is the same computed on the bars cut at it.
   - A current-only Flow value (FL34) is compared with the value read at the data date before (its stored `prev`). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../edge-bff/screener/scripts/build-screener-registry.mjs';
import { Calc, compare } from '../../edge-bff/backtest/src/core/conditions.ts';
import { F } from '../../edge-bff/terminal/src/calc/indicators.ts';
import { drawingSeries } from '../../edge-bff/shared/alert-geometry.ts';
import { AlertError, checkConditions, currentOnlySeries, readCondition } from '../src/conditions.ts';
import type { AlertCondition } from '../src/conditions.ts';

const B = (G as unknown as { fixture(o: object): Record<string, ArrayLike<number>> & { T: string[] } }).fixture({ seed: 11, bars: 420, start: '2024-06-03' });
const calcOf = (k = B.T.length) => new Calc({ O: Array.from(B.O).slice(0, k), H: Array.from(B.H).slice(0, k), L: Array.from(B.L).slice(0, k), C: Array.from(B.C).slice(0, k), V: Array.from(B.V).slice(0, k) },
  undefined, { ticker: 'ALR', dates: B.T.slice(0, k) });
const C = Array.from(B.C), n = C.length;
const refusal = (f: () => unknown): AlertError => { try { f() } catch (e) { if (e instanceof AlertError) return e; throw e } throw new Error('expected a refusal') };
const rsi = { kind: 'indicator', indicator: 'I13', output: 'rsi' };
const close = { kind: 'price', field: 'close' };
const trend = { id: 'd1', type: 'trend-line', points: [{ time: B.T[300], price: C[300] }, { time: B.T[340], price: C[340] * 1.02 }] };
const withGeo = (c: AlertCondition, geometry: unknown) => ({ ...c, geometry }) as AlertCondition;

test('the check normalizes and keeps crosses and the channel', () => {
  const got = checkConditions([
    { kind: 'test', test: { kind: 'event', within: 1, signal: { lhs: rsi, op: 'crosses', rhs: { value: 50 } } } },
    { kind: 'test', test: { kind: 'channel', of: rsi, op: 'inside', upper: { value: 70 }, lower: { value: 30 } } },
    { kind: 'drawing', subject: close, op: 'crosses_above', drawing: { set_id: 'chart', drawing_id: 'd1' }, geometry: trend },
  ]);
  assert.deepEqual([got.reads_flow, got.reads_bars, got.line_gap], [false, true, false]);
  const [a, b, c] = got.conditions as { test?: { signal?: { op: string; lhs: { params: object } }; kind?: string }; drawing?: unknown; geometry?: unknown }[];
  assert.deepEqual([a.test!.signal!.op, a.test!.signal!.lhs.params], ['crosses', { length: 14, source: 'close', ma_type: 'SMA', ma_length: 14, bb_mult: 2 }]);
  assert.equal(b.test!.kind, 'channel');
  assert.deepEqual([c.drawing, 'geometry' in c], [{ set_id: 'chart', drawing_id: 'd1' }, false]);
});

test('the check refuses, naming the field and the fix', () => {
  const cases: [unknown, string, RegExp][] = [
    [{ kind: 'test', test: { kind: 'channel', of: rsi, op: 'inside', upper: { value: 30 }, lower: { value: 70 } } }, 'conditions[0].test.upper', /right: upper 120, lower 80/],
    [{ kind: 'test', test: { kind: 'channel', of: rsi, op: 'into', upper: { value: 70 }, lower: { value: 30 } } }, 'conditions[0].test.op', /enters/],
    [{ kind: 'test', test: { kind: 'state', lhs: close, op: 'gt', rhs: { kind: 'rank', of: close, among: 'universe' } } }, 'conditions[0].test.rhs.kind', /screen date only/],
    [{ kind: 'drawing', subject: close, op: 'enters', drawing: { set_id: 'chart', drawing_id: 'd1' }, geometry: trend }, 'conditions[0].op', /crosses_above/],
    [{ kind: 'drawing', subject: close, op: 'crosses', drawing: { set_id: 'chart', drawing_id: 'f' }, geometry: { type: 'fib-retracement', points: trend.points } }, 'conditions[0].drawing.level', /0\.618/],
    [{ kind: 'drawing', subject: close, op: 'crosses', drawing: { set_id: 'chart', drawing_id: 'gone' }, geometry: null }, 'conditions[0].drawing', /not saved/],
    [{ kind: 'drawing', subject: close, op: 'crosses', drawing: { set_id: 'chart', drawing_id: 'b' }, geometry: { type: 'brush', points: [] } }, 'conditions[0].drawing', /has no alert/],
    [{ kind: 'drawing', subject: { kind: 'universe', attr: 'last' }, op: 'crosses', drawing: { set_id: 'chart', drawing_id: 'd1' }, geometry: trend }, 'conditions[0].subject.kind', /no value on every bar/],
  ];
  for (const [c, field, words] of cases) {
    const e = refusal(() => checkConditions([c]));
    assert.equal(e.field, field, e.message);
    assert.match(e.message, words);
  }
  assert.equal(refusal(() => checkConditions([])).field, 'conditions');
  assert.equal(refusal(() => checkConditions(Array(6).fill({ kind: 'test', test: { kind: 'event', within: 1, signal: { lhs: rsi, op: 'crosses', rhs: { value: 50 } } } }))).field, 'conditions');
});

test('the reading equals the Terminal formulas: RSI crossing 50, the close over a trend line, a long target hit', () => {
  const c = calcOf();
  const [x] = checkConditions([{ kind: 'test', test: { kind: 'event', within: 1, signal: { lhs: rsi, op: 'crosses', rhs: { value: 50 } } } }]).conditions;
  const r = F.rsi({ O: B.O, H: B.H, L: B.L, C: B.C, V: B.V }, { length: 14 }).rsi as (number | null)[];
  assert.deepEqual(Array.from(readCondition(c, x, 'c', { prev: {} }).signal), Array.from(compare(r, 'crosses', null, 50, n)));

  const [d] = checkConditions([{ kind: 'drawing', subject: close, op: 'crosses_above', drawing: { set_id: 'chart', drawing_id: 'd1' }, geometry: trend }]).conditions;
  const line = drawingSeries(trend, B.T)!.value!;
  const sig = readCondition(c, withGeo(d, trend), 'c', { prev: {} }).signal;
  for (let i = 1; i < n; i++) assert.equal(sig[i], +(Number.isFinite(line[i]) && Number.isFinite(line[i - 1]) && C[i - 1] <= line[i - 1] && C[i] > line[i]), `bar ${i}`);

  const pos = { type: 'long-position', points: [{ time: B.T[380], price: C[380] }], style: { profitLevel: C[380] * 0.02, stopLevel: C[380] * 0.02 } };
  const [p] = checkConditions([{ kind: 'drawing', subject: close, op: 'target_hit', drawing: { set_id: 'chart', drawing_id: 'p' }, geometry: pos }]).conditions;
  const hit = readCondition(c, withGeo(p, pos), 'c', { prev: {} }).signal, target = C[380] * 1.02, H = Array.from(B.H);
  // ERRORS T-09: the bar the high first reaches the target after the entry, once (a position closes there)
  const first = H.findIndex((h, i) => i >= 380 && i > 0 && h >= target);
  for (let i = 0; i < n; i++) assert.equal(hit[i], +(i === first), `bar ${i}`);
});

test('no look-ahead: a bar\'s signal is the same on the bars cut at it (a channel test, a drawing condition)', () => {
  const conds = checkConditions([
    { kind: 'test', test: { kind: 'channel', of: close, op: 'enters', upper: { kind: 'indicator', indicator: 'I27', output: 'upper' }, lower: { kind: 'indicator', indicator: 'I27', output: 'lower' } } },
    { kind: 'drawing', subject: close, op: 'crosses', drawing: { set_id: 'chart', drawing_id: 'd1' }, geometry: trend },
  ]).conditions.map((c, k) => k === 1 ? withGeo(c, trend) : c);
  const whole = conds.map(c => readCondition(calcOf(), c, 'c', { prev: {} }).signal);
  for (const cut of [120, 301, 341, 377, n - 1]) {
    const part = calcOf(cut + 1);
    conds.forEach((c, k) => assert.equal(readCondition(part, c, 'c', { prev: {} }).signal[cut], whole[k][cut], `condition ${k} at ${cut}`));
  }
});

test('a current-only Flow value is compared with the value read at the data date before (CONTRACT 2.4)', () => {
  const dates = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'], days = Uint8Array.from([1, 1, 1, 0]);
  const today = [5, 6, 7, null];                                   // today's classification on every date
  const prev: Record<string, { d: string; v: number | null; pd?: string; pv?: number | null }> = {};
  // the first reading: no earlier value, so no cross can be read
  assert.deepEqual(currentOnlySeries(today, 'k', dates, days, prev), [null, null, 7, null]);
  assert.deepEqual(prev.k, { d: '2026-12-16', v: 7 });
  // the next data date: yesterday's value as read yesterday, not as today's classification gives it
  const next = [1, 2, 3, 9], days2 = Uint8Array.from([1, 1, 1, 1]);
  assert.deepEqual(currentOnlySeries(next, 'k', dates, days2, prev), [null, null, 7, 9]);
  assert.deepEqual(prev.k, { d: '2026-12-17', v: 9, pd: '2026-12-16', pv: 7 });
  // read again on the same data date (a live bar changed): still against the date before
  assert.deepEqual(currentOnlySeries([1, 2, 3, 10], 'k', dates, days2, prev), [null, null, 7, 10]);
});

/* EXEC-CHART-PATTERNS PS-R8, CP68 A (the user 2026-12-18: no tight flag under one hour, in the Terminal and in alerts too):
   the chart pattern engine reads the bar length from the bars' keys. This worker never computes I68 Chart Patterns: it
   is Terminal-only (CP55 B, backtest-registry.json `terminal_only`), so the grammar refuses it. Its bars (market.ts
   barsOf) carry no keys, so a change that makes I68 an alert indicator must first hand the engine the frame's keys
   (`T: r.dates`: 'YYYY-MM-DDTHH:MM' intraday, the date on 1D, 1W, 1M) and test that a 15m frame gives no tight flag; this
   test fails at that change to say so. The patterns alerts read today come from the Pattern Scan's port (the
   pattern-worker's scans, CP57), where the engine is given the keys. */
test('I68 Chart Patterns is not an alert indicator here (Terminal-only); making it one needs the bar keys (CP68 A)', () => {
  let code = '';
  try { checkConditions([{ kind: 'test', test: { kind: 'event', within: 1, signal: { lhs: { kind: 'indicator', indicator: 'I68', output: 'breakout_up' }, op: 'crosses_above', rhs: { value: 0.5 } } } } as AlertCondition]) }
  catch (e) { code = e instanceof AlertError ? e.code : String(e) }
  assert.equal(code, 'UNKNOWN_INDICATOR', 'I68 became evaluable: pass the frame keys to the engine (market.ts barsOf) and test 15m against 1h first');
});

/* ERRORS T-01 (the 21-item check of 2026-12-17): "Appears" on an event output fires on every bar the event is 1, two bars in
   a row included; an alert stored the old way (a cross above 0.5) is read the new way */
test('"appears" fires on each bar an event output is 1; the old cross of 0.5 is read the same', () => {
  const ib = { kind: 'indicator', indicator: 'I55', output: 'ib' };
  const now = { kind: 'test', test: { kind: 'state', lhs: ib, op: 'gt', rhs: { value: 0.5 } } };
  const old = { kind: 'test', test: { kind: 'event', within: 1, signal: { lhs: ib, op: 'crosses_above', rhs: { value: 0.5 } } } };
  const [a, b] = checkConditions([now, old]).conditions;
  assert.equal((b as { test: { kind: string } }).test.kind, 'state');
  const c = calcOf(), sa = readCondition(c, a, 'a', { prev: {} }), sb = readCondition(c, b, 'b', { prev: {} });
  assert.deepEqual(Array.from(sb.signal), Array.from(sa.signal));
  const on = Array.from(sa.signal), raw = Array.from(sa.value as ArrayLike<number>);
  for (let i = 1; i < n; i++) assert.equal(on[i], +(raw[i] > 0.5), `bar ${i}`);
  assert.ok(on.some((x, i) => x && on[i - 1]), 'the fixture holds an event on two bars in a row');
});

/* EXEC-ALERT-LINE-GAP (the load test of 2026-12-18): the loop reads a test's signal on the bars its state has not read only
   (ReadContext.from). Each grammar rule reads a bar and a known number of bars before it (signalReach), so the signal
   from a bar on is the same as on every bar: the tests over a window (ever, at least, streak; the inner one a comparison,
   a cross, a channel), an event read through its `within`, a comparison, a channel, read from every bar of the fixture. */
test('a signal read from a bar on equals the signal on every bar (windows, an event\'s within, crosses, channels)', () => {
  const sma = (length: number) => ({ kind: 'indicator', indicator: 'I01', output: 'sma', params: { length } });
  const above = { kind: 'state', lhs: close, op: 'gt', rhs: sma(10) }, cross = { kind: 'event', within: 1, signal: { lhs: close, op: 'crosses', rhs: sma(10) } };
  const inside = { kind: 'channel', of: rsi, op: 'inside', upper: { value: 60 }, lower: { value: 40 } };
  const tests: unknown[] = [above, cross, inside,
    { kind: 'event', within: 7, signal: { lhs: close, op: 'crosses_above', rhs: sma(10) } },
    { kind: 'value', metric: rsi, op: 'between', value: 45, value2: 55 },
    { kind: 'channel', of: rsi, op: 'exits', upper: { value: 60 }, lower: { value: 40 } },
    { kind: 'window', mode: 'streak', length: 4, test: above },
    { kind: 'window', mode: 'ever', length: 9, test: cross },
    { kind: 'window', mode: 'at_least', length: 12, count: 5, test: inside },
    { kind: 'window', mode: 'at_least', length: 30, count: 2, test: { kind: 'event', within: 1, signal: { lhs: close, op: 'crosses_below', rhs: sma(10) } } }];
  const conds = tests.map(t => checkConditions([{ kind: 'test', test: t }]).conditions[0]);
  const c = calcOf();
  conds.forEach((cond, k) => {
    const whole = readCondition(c, cond, 'c', { prev: {} }).signal;
    assert.ok(whole.some(x => x === 1) && whole.some(x => x === 0), `test ${k} holds on some bars and not on others`);
    for (let from = 0; from <= n; from++) {
      const part = readCondition(c, cond, 'c', { prev: {}, from }).signal;
      for (let i = from; i < n; i++) if (part[i] !== whole[i]) assert.fail(`test ${k} (${JSON.stringify(tests[k])}) read from bar ${from}: bar ${i} is ${part[i]}, on every bar ${whole[i]}`);
    }
  });
});

/* EXEC-ALERT-LINE-GAP (the load test of 2026-12-18, memory): once a frame's alerts are read, its Calc lets go of what it
   computed (releaseCalc) and the shared Flow computations of the ticker let go of their rows and rankings (grammar.ts
   trimFlowShare); the lines already computed stay. A line read after that (the same one at the next live bar, a new alert's
   line) has the values a Calc that shares nothing computes. */
test('after a frame is read and let go, a Flow line read again and a new one equal a fresh computation', async () => {
  const { brokerColumns, head, market } = await import('../../backtest-worker/tests/lookahead/fixture.ts');
  const { releaseCalc } = await import('../src/conditions.ts');
  const M = market(), A = M.stocks[0], h = head(A, 500), cols = brokerColumns(M.rows[A.ticker].filter(r => r.d <= h.dates[h.dates.length - 1]));
  const cls = { AA: 'Institutional-heavy', BK: 'Retail-heavy', SQ: 'Institutional-heavy', YP: 'Retail-heavy', XL: 'Mixed' };
  const calc = (share: boolean) => new Calc({ O: Array.from(h.bars.O), H: Array.from(h.bars.H), L: Array.from(h.bars.L), C: Array.from(h.bars.C), V: Array.from(h.bars.V) } as never, undefined,
    { ticker: A.ticker, dates: h.dates, broker: { columns: cols, classification: cls }, carryFlow: true, ...(share ? { flowShare: cols } : {}) });
  const px = { kind: 'price', field: 'close' };
  const line = (metric: string, params: object) => ({ kind: 'flow', metric, output: 'value', params });
  const tests = [
    { kind: 'state', lhs: px, op: 'gt', rhs: line('FL43', { scope: 'topn', top: 3, rank: 'net_buy', window: 20 }) },
    { kind: 'value', metric: { kind: 'transform', fn: 'pct_distance', of: line('FL42', { top: 2, window: 10 }) }, op: 'gt', value: 0 },
    { kind: 'event', within: 1, signal: { lhs: px, op: 'crosses', rhs: line('FL43', { scope: 'topn', top: 2, rank: 'gross_buy', window: 15 }) } },
  ];
  const conds = tests.map(t => checkConditions([{ kind: 'test', test: t }]).conditions[0]);
  const read = (c: Calc, k: number) => { const r = readCondition(c, conds[k], 'c', { prev: {} }); return [Array.from(r.signal), Array.from(r.value as ArrayLike<number | null>), r.target === null || typeof r.target === 'number' ? r.target : Array.from(r.target)] };
  const plain = conds.map((_, k) => read(calc(false), k));
  assert.ok(plain.every(p => (p[1] as (number | null)[]).some(v => typeof v === 'number')), 'each line has values on the fixture');
  // the first reading computes the first line, then the frame is let go
  const first = calc(true);
  assert.deepEqual(read(first, 0), plain[0]);
  releaseCalc(first);
  assert.equal(first.seriesMemo.size + first.memo.size, 0);
  // the next reading (a new Calc on the same broker data): the kept line, and two lines not computed before
  const second = calc(true);
  conds.forEach((_, k) => assert.deepEqual(read(second, k), plain[k], `line ${k} on the second reading`));
  releaseCalc(second);
  const third = calc(true);
  conds.forEach((_, k) => assert.deepEqual(read(third, k), plain[k], `line ${k} on the third reading`));
});

test('UD465: an Above By / Below By condition (the transform gap) is reported as line_gap, wherever it stands', () => {
  const sma = { kind: 'indicator', indicator: 'I01', output: 'sma' };
  const gap = { kind: 'transform', fn: 'gap', of: sma, args: { unit: 'pct', base: 'close', length: 20 } };
  const above = checkConditions([{ kind: 'test', test: { kind: 'value', metric: gap, op: 'ge', value: 3 } }]);
  assert.deepEqual([above.reads_flow, above.reads_bars, above.line_gap], [false, true, true]);
  const second = checkConditions([
    { kind: 'test', test: { kind: 'event', within: 1, signal: { lhs: rsi, op: 'crosses', rhs: { value: 50 } } } },
    { kind: 'test', test: { kind: 'value', metric: { ...gap, args: { unit: 'sd', base: 'close', length: 20 } }, op: 'le', value: -2 } },
  ]);
  assert.equal(second.line_gap, true);
  const plain = checkConditions([{ kind: 'test', test: { kind: 'event', within: 1, signal: { lhs: close, op: 'crosses_above', rhs: sma } } }]);
  assert.equal(plain.line_gap, false);
});

/* Check round r2 P-01 (run agents_20261218-alerts-r2, verified): Above By against a Flow line, on a bar whose line is empty
   though the broker data is out (and on every bar after it), read the distance of the bar before, so the close moving did
   not move it: the result of the transform was carried as a whole (conditions.ts). Now the Flow series carries the latest
   published line itself (flowmetrics.ts TickerFlow.carry) and the transform reads the day's price against it; the same
   for any transform over a Flow line and the price (pct_distance), and a Flow series read as it is keeps T-07. */
test('r2 P-01: a gap over a Flow line reads the day\'s price against the last published line on a bar where the line is empty', async () => {
  const { brokerColumns, head, market } = await import('../../backtest-worker/tests/lookahead/fixture.ts');
  const M = market(), A = M.stocks[0], h = head(A, 500), cols = brokerColumns(M.rows[A.ticker].filter(r => r.d <= h.dates[h.dates.length - 1]));
  const cls = { AA: 'Institutional-heavy', BK: 'Retail-heavy', SQ: 'Institutional-heavy', YP: 'Retail-heavy', XL: 'Mixed' };
  const calc = (carry: boolean) => new Calc({ O: Array.from(h.bars.O), H: Array.from(h.bars.H), L: Array.from(h.bars.L), C: Array.from(h.bars.C), V: Array.from(h.bars.V) } as never, undefined,
    { ticker: A.ticker, dates: h.dates, broker: { columns: cols, classification: cls }, ...(carry ? { carryFlow: true } : {}) });
  const line = { kind: 'flow', metric: 'FL43', output: 'value' };
  const value = (c: Calc, metric: unknown) => Array.from(readCondition(c, checkConditions([{ kind: 'test', test: { kind: 'value', metric, op: 'ge', value: 60 } }]).conditions[0], 'c', { prev: {} }).value as ArrayLike<number | null>);
  // the line as published (a Calc that carries nothing): a bar inside the broker data with no value, after one with a value
  const { seriesOfRef } = await import('../../backtest-worker/src/grammar.ts');
  const raw = Array.from(seriesOfRef(calc(false), checkConditions([{ kind: 'test', test: { kind: 'value', metric: line, op: 'ge', value: 0 } }]).conditions[0].test.metric, 'c') as ArrayLike<number | null>), close = Array.from(h.bars.C) as number[];
  const lastDate = cols.dates[cols.dates.length - 1], end = h.dates.lastIndexOf(lastDate);
  const empty: number[] = [];
  for (let i = 1, seen = false; i <= end; i++) { if (typeof raw[i - 1] === 'number') seen = true; if (seen && raw[i] === null) empty.push(i) }
  assert.ok(empty.length > 0, 'the fixture has a bar with broker data and an empty line after a value');
  const lastLine = (i: number) => { for (let j = i; j >= 0; j--) if (typeof raw[j] === 'number') return raw[j] as number; return null };
  const c = calc(true);
  const gapPrice = value(c, { kind: 'transform', fn: 'gap', of: line, args: { unit: 'price', base: 'close' } });
  const gapPct = value(c, { kind: 'transform', fn: 'gap', of: line, args: { unit: 'pct', base: 'close' } });
  const dist = value(c, { kind: 'transform', fn: 'pct_distance', of: line });
  const carried = value(c, line);
  for (const i of [...empty.slice(0, 5), end + 1, h.dates.length - 1].filter(i => i > 0 && i < h.dates.length)) {
    const L = lastLine(i) as number;
    assert.equal(carried[i], L, `bar ${i}: the line read as it is is the last published (T-07)`);
    assert.ok(Math.abs((gapPrice[i] as number) - (close[i] - L)) < 1e-9, `bar ${i}: gap price ${gapPrice[i]} = close ${close[i]} - line ${L}`);
    assert.ok(Math.abs((gapPct[i] as number) - (close[i] - L) / L * 100) < 1e-9, `bar ${i}: gap pct ${gapPct[i]}`);
    assert.equal(typeof dist[i], 'number', `bar ${i}: pct_distance has a value`);
  }
  // the close moving moves the distance on consecutive bars without a line (before: the day before's distance repeated)
  const after = Array.from({ length: h.dates.length - end - 1 }, (_, k) => end + 1 + k).filter(i => close[i] !== close[i - 1]);
  for (const i of after) assert.notEqual(gapPrice[i], gapPrice[i - 1], `bar ${i}: the distance follows the close`);
  // where the line has its own value, nothing changes
  const plain = value(calc(false), { kind: 'transform', fn: 'gap', of: line, args: { unit: 'price', base: 'close' } });
  for (let i = 0; i <= end; i++) if (typeof raw[i] === 'number') assert.equal(gapPrice[i], plain[i], `bar ${i}`);
});

/* EXEC-ALERT-LAYOUTS L7 (ERRORS M908 A-01, the user's "Ok" to the plan 2026-12-19): VWAP with its default anchor Session, as
   the chart opens it, was refused (the Screener's narrowing, P17 a, read by the worker); an alert reads one stock, so it
   takes every option the chart computes, and reads the same VWAP as the chart. The Screener keeps its narrowing. */
test('L7: an alert on VWAP at anchor Session is accepted and reads the chart\'s VWAP', async () => {
  const vwap = { kind: 'indicator', indicator: 'I43', output: 'vwap', params: {} };
  const cond = checkConditions([{ kind: 'test', test: { kind: 'state', lhs: close, op: 'gt', rhs: vwap } }]).conditions[0];
  assert.equal(((cond as { test: { rhs: { params: { anchor: string } } } }).test.rhs.params.anchor), 'Session');
  const r = readCondition(calcOf(), cond, 'c', { prev: {} });
  const want = F.vwap({ O: B.O, H: B.H, L: B.L, C: B.C, V: B.V, T: B.T } as never, { anchor: 'Session', source: 'hlc3', bands_mode: 'StdDev', band_1_multiplier: 1 }).vwap as (number | null)[];
  const got = Array.from(r.target as ArrayLike<number | null>);
  let same = 0;
  for (let i = 0; i < n; i++) if (typeof want[i] === 'number') { assert.ok(Math.abs((got[i] as number) - (want[i] as number)) < 1e-9, `bar ${i}`); same++ }
  assert.ok(same > 400);
  // the Screener's own narrowing stays: its binding (no oneStock) still refuses Session
  const { bindCondition } = await import('../../edge-bff/screener/src/core/condition.ts');
  const { METRICS_CATALOG } = await import('../../edge-bff/screener/src/core/catalog.ts');
  assert.throws(() => bindCondition({ id: 's', enabled: true, test: { kind: 'state', lhs: close, op: 'gt', rhs: vwap } } as never, 's', { capBudgetMs: 4500, withinMax: 130, catalog: METRICS_CATALOG } as never), /not offered/);
});
