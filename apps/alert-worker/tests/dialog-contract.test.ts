/* EXEC-TERMINAL-ALERTS A6: the contract between the Terminal's alert dialog (terminal/src/app/alertModel.ts) and the
   worker: every condition the dialog can build (the thirteen on a price, an indicator, a Flow output; an event, a state, a
   category; a drawing condition of each kind) passes the worker's check and is read on every bar. A dialog choice the
   worker refused would reach the person as a refusal of something the page offered. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../edge-bff/screener/scripts/build-screener-registry.mjs';
import { Calc } from '../../edge-bff/backtest/src/core/conditions.ts';
import { LINE_GROUPS, drawingCondition, drawingOps, kindOf, lineCondition, lineOps, signalCondition } from '../../edge-bff/terminal/src/app/alertModel.ts';
import type { LineChoice, Source } from '../../edge-bff/terminal/src/app/alertModel.ts';
import { AlertError, checkConditions, readCondition } from '../src/conditions.ts';
import KINDS from '../../edge-bff/shared/alert-output-kinds.json' with { type: 'json' };
import { brokerColumns, market } from '../../backtest-worker/tests/lookahead/fixture.ts';

const B = (G as unknown as { fixture(o: object): Record<string, ArrayLike<number>> & { T: string[] } }).fixture({ seed: 5, bars: 300, start: '2024-06-03' });
const calc = new Calc({ O: Array.from(B.O), H: Array.from(B.H), L: Array.from(B.L), C: Array.from(B.C), V: Array.from(B.V) }, undefined, { ticker: 'ALR', dates: B.T });
const ok = (conds: unknown[], c: Calc = calc) => {
  const checked = checkConditions(conds);
  return checked.conditions.map((x, k) => readCondition(c, { ...x, ...((conds[k] as { geometry?: unknown }).geometry ? { geometry: (conds[k] as { geometry?: unknown }).geometry } : {}) } as never, `c${k}`, { prev: {} }).signal);
};
const close: Source = { kind: 'price', field: 'close' };
const rsi: Source = { kind: 'indicator', indicator: 'I13', output: 'rsi', params: { length: 14, source: 'close' } };
const sma: Source = { kind: 'indicator', indicator: 'I01', output: 'sma', params: { length: 20, source: 'close' } };
const smooth: Source = { kind: 'indicator', indicator: 'I13', output: 'smooth_ma', params: { length: 14, source: 'close', ma_type: 'EMA', ma_length: 9, bb_mult: 2 } };
const bbU: Source = { kind: 'indicator', indicator: 'I27', output: 'upper', params: {} }, bbL: Source = { kind: 'indicator', indicator: 'I27', output: 'lower', params: {} };

test('the thirteen on a price, against a number, an indicator line and a channel', () => {
  for (const g of LINE_GROUPS) for (const { op } of g.ops) {
    const c: LineChoice = { source: close, op, target: { value: Number(B.C[150]) }, upper: bbU, lower: bbL, amount: 10, bars: 5 };
    const [sig] = ok([lineCondition(c)]);
    assert.equal(sig.length, B.T.length, op);
    if (op === 'gt' || op === 'crosses') assert.ok(sig.reduce((a, b) => a + b, 0) > 0, `${op} fires somewhere`);
  }
  ok([lineCondition({ source: close, op: 'crosses_above', target: sma })]);
});

test('the thirteen on an oscillator and its smoothing line; the percent moves off where the unit can be below zero', () => {
  for (const g of LINE_GROUPS) for (const { op } of g.ops)
    ok([lineCondition({ source: rsi, op, target: { value: 50 }, upper: { value: 70 }, lower: { value: 30 }, amount: 5, bars: 3 })]);
  ok([lineCondition({ source: rsi, op: 'crosses', target: smooth })]);
  assert.equal(lineOps(rsi, 'index_0_100').find(o => o.op === 'moving_up_pct')!.off, null);
  assert.match(lineOps({ kind: 'indicator', indicator: 'I06', output: 'histogram', params: {} }, 'oscillator').find(o => o.op === 'moving_up_pct')!.off!, /no meaning/);
});

test('a signal, a state and a category output, each by its kind', () => {
  const brk: Source = { kind: 'indicator', indicator: 'I64', output: 'break_high', params: {} };
  assert.equal(kindOf(brk), 'event');
  const st: Source = { kind: 'indicator', indicator: 'I64', output: 'high_unbroken', params: {} };
  assert.equal(kindOf(st), 'state');
  const cat: Source = { kind: 'indicator', indicator: 'I61', output: 'structure', params: {} };
  assert.equal(kindOf(cat), 'category');
  ok([signalCondition({ source: brk, way: 'appears' }), signalCondition({ source: st, way: 'holds', bars: 3 })]);
  ok([signalCondition({ source: st, way: 'starts' })]);
  ok([signalCondition({ source: cat, way: 'changes', from: null, to: 'bullish', keys: ['bearish', 'mixed', 'bullish'] })]);
  ok([signalCondition({ source: cat, way: 'changes', from: 'mixed', to: 'bullish', keys: ['bearish', 'mixed', 'bullish'] })]);
});

test('a Flow output with the thirteen (one stock: any line against any number)', () => {
  const M = market(), A = M.stocks[0];
  const c = new Calc(A.bars as never, undefined, { ticker: A.ticker, dates: A.dates, broker: { columns: brokerColumns(M.rows[A.ticker]), classification: {} } });
  const buy: Source = { kind: 'flow', metric: 'FL01', output: 'buy', params: {} };
  for (const op of ['crosses_above', 'gt', 'moving_up', 'inside'] as const)
    ok([lineCondition({ source: buy, op, target: { value: 1000 }, upper: { value: 1e9 }, lower: { value: 0 }, amount: 100, bars: 2 })], c);
});

test('a drawing condition of each kind the dialog offers', () => {
  const t = B.T, p = Number(B.C[200]);
  const shapes: [string, object][] = [
    ['trend-line', { points: [{ time: t[200], price: p }, { time: t[250], price: p * 1.05 }] }],
    ['horizontal-line', { points: [{ time: t[200], price: p }] }],
    ['parallel-channel', { points: [{ time: t[200], price: p }, { time: t[250], price: p * 1.05 }, { time: t[220], price: p * 0.95 }] }],
    ['rectangle', { points: [{ time: t[200], price: p * 1.1 }, { time: t[290], price: p * 0.9 }] }],
    ['fib-retracement', { points: [{ time: t[200], price: p * 1.2 }, { time: t[230], price: p * 0.8 }] }],
    ['long-position', { points: [{ time: t[260], price: p }], style: { profitLevel: p * 0.05, stopLevel: p * 0.05 } }],
  ];
  for (const [kind, g] of shapes) for (const { op } of drawingOps(kind)) {
    const cond = drawingCondition(close, op, 'chart', 'd1', kind === 'fib-retracement' ? 0.618 : undefined);
    ok([{ ...cond, geometry: { id: 'd1', type: kind, ...g } }]);
  }
});

/* ERRORS M893 (CI red on main 2ea6301c, ERRORS M874: I68 had no alert kind): every output the dialog offers is one the
   worker reads. The dialog lists an indicator's or a Flow's output when its kind is not `none` (alerts.ts sources, kindOf),
   with the instance's parameters; the worker resolves it through the Screener's registry (decision 3A), which leaves out
   a Terminal-only indicator or output (`terminal_only`: I68 by CP55 B; FL49-FL52, FL34's band and FL55/FL56's zero line
   by the user's "A" of 2026-11-08) and refuses a Flow whose data is not published (FL31's insider data). Such an output is
   `none`: offered, it reached the person as a refusal at Save ("FL50 is not a flow indicator"). A refusal of a parameter
   the dialog fills from the chart (FL23's start, a side) is not one: it names the parameter, never the indicator or the
   output. */
test('every output with an alert kind is one the worker reads (an output it cannot read is none)', () => {
  const K = KINDS as unknown as Record<'indicators' | 'flows', Record<string, Record<string, string>>>;
  const refused: string[] = [];
  let offered = 0;
  for (const table of ['indicators', 'flows'] as const) for (const [id, outs] of Object.entries(K[table])) for (const [output, kind] of Object.entries(outs)) {
    if (kind === 'none') continue;
    offered += 1;
    const source: Source = table === 'indicators' ? { kind: 'indicator', indicator: id, output, params: {} } : { kind: 'flow', metric: id, output, params: {} };
    const cond = kind === 'value' ? lineCondition({ source, op: 'gt', target: { value: 0 } }) : signalCondition({ source, way: 'starts' });
    try { checkConditions([cond]) } catch (e) {
      if (!(e instanceof AlertError)) throw e;
      if (/\.(indicator|metric|output)$/.test(e.field)) refused.push(`${id}.${output} (${kind}): ${e.message}`);
    }
  }
  assert.ok(offered > 250, `the walk reads the kinds file (${offered} offered outputs)`);
  assert.deepEqual(refused, [], 'outputs the dialog offers and the worker refuses: set their kind to none in apps/edge-bff/shared/alert-output-kinds.json');
});

test('the check above finds an offered output the worker cannot read (its self-test)', () => {
  for (const source of [{ kind: 'indicator', indicator: 'I68', output: 'breakout_up', params: {} }, { kind: 'flow', metric: 'FL50', output: 'verdict', params: {} }] as Source[])
    assert.throws(() => checkConditions([signalCondition({ source, way: 'starts' })]), (e: unknown) => e instanceof AlertError && /\.(indicator|metric)$/.test(e.field));
});
