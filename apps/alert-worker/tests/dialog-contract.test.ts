/* EXEC-TERMINAL-ALERTS A6: the contract between the Terminal's alert dialog (terminal/src/app/alertModel.ts) and the
   worker: every condition the dialog can build (the thirteen on a price, an indicator, a Flow output; an event, a state, a
   category; a drawing condition of each kind) passes the worker's check and is read on every bar. A dialog choice the
   worker refused would reach the person as a refusal of something the page offered. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../edge-bff/screener/scripts/build-screener-registry.mjs';
import { Calc } from '../../edge-bff/backtest/src/core/conditions.ts';
import { GAP_OPS, GAP_UNITS, LINE_GROUPS, drawingCondition, drawingOps, kindOf, lineCondition, lineOps, signalCondition } from '../../edge-bff/terminal/src/app/alertModel.ts';
import type { LineChoice, Source } from '../../edge-bff/terminal/src/app/alertModel.ts';
import { AlertError, checkConditions, readCondition } from '../src/conditions.ts';
import KINDS from '../../edge-bff/shared/alert-output-kinds.json' with { type: 'json' };
import { brokerColumns, market } from '../../backtest-worker/tests/lookahead/fixture.ts';

const B = (G as unknown as { fixture(o: object): Record<string, ArrayLike<number>> & { T: string[] } }).fixture({ seed: 5, bars: 300, start: '2024-06-03' });
const calc = new Calc({ O: Array.from(B.O), H: Array.from(B.H), L: Array.from(B.L), C: Array.from(B.C), V: Array.from(B.V) }, undefined, { ticker: 'ALR', dates: B.T });
/* every condition is read twice: on every bar, and (the loop's way, conditions.ts ReadContext.from) on the bars from a
   given one only; the signal from that bar on is the same, wherever it starts (the first bars, the middle, the newest bar) */
let tails = 0;
const ok = (conds: unknown[], c: Calc = calc) => {
  const checked = checkConditions(conds);
  return checked.conditions.map((x, k) => {
    const cond = { ...x, ...((conds[k] as { geometry?: unknown }).geometry ? { geometry: (conds[k] as { geometry?: unknown }).geometry } : {}) } as never;
    const whole = readCondition(c, cond, `c${k}`, { prev: {} }).signal, n = whole.length;
    for (const from of [0, 1, 2, 7, 40, n >> 1, n - 30, n - 3, n - 2, n - 1, n]) {
      if (from < 0 || from > n) continue;
      const part = readCondition(c, cond, `c${k}`, { prev: {}, from }).signal;
      assert.equal(part.length, n);
      assert.deepEqual(Array.from(part.subarray(from)), Array.from(whole.subarray(from)), `condition ${JSON.stringify(conds[k])} read from bar ${from}`);
      tails++;
    }
    return whole;
  });
};
const close: Source = { kind: 'price', field: 'close' };
const rsi: Source = { kind: 'indicator', indicator: 'I13', output: 'rsi', params: { length: 14, source: 'close' } };
const sma: Source = { kind: 'indicator', indicator: 'I01', output: 'sma', params: { length: 20, source: 'close' } };
const smooth: Source = { kind: 'indicator', indicator: 'I13', output: 'smooth_ma', params: { length: 14, source: 'close', ma_type: 'EMA', ma_length: 9, bb_mult: 2 } };
const bbU: Source = { kind: 'indicator', indicator: 'I27', output: 'upper', params: {} }, bbL: Source = { kind: 'indicator', indicator: 'I27', output: 'lower', params: {} };

test('the thirteen on a price, against a number, an indicator line and a channel', () => {
  for (const g of LINE_GROUPS) for (const { op } of g.ops) {
    if (GAP_OPS.includes(op)) continue;                       // a line only: below, in each unit
    const c: LineChoice = { source: close, op, target: { value: Number(B.C[150]) }, upper: bbU, lower: bbL, amount: 10, bars: 5 };
    const [sig] = ok([lineCondition(c)]);
    assert.equal(sig.length, B.T.length, op);
    if (op === 'gt' || op === 'crosses') assert.ok(sig.reduce((a, b) => a + b, 0) > 0, `${op} fires somewhere`);
  }
  // EXEC-ALERT-LINE-GAP: Above By / Below By on a price against a line on the price chart, in each unit (the dialog offers no
  // number as their target, and nothing but a price as what they read: lineOps)
  for (const op of GAP_OPS) for (const { v: gapUnit } of GAP_UNITS) {
    const [sig] = ok([lineCondition({ source: close, op, target: sma, amount: gapUnit === 'price' ? 10 : 1, gapUnit, gapN: 20 })]);
    assert.equal(sig.length, B.T.length, `${op} ${gapUnit}`);
    assert.ok(sig.reduce((a, b) => a + b, 0) > 0, `${op} ${gapUnit} fires somewhere`);
  }
  ok([lineCondition({ source: close, op: 'crosses_above', target: sma })]);
});

test('the thirteen on an oscillator and its smoothing line; the percent moves off where the unit can be below zero', () => {
  // every condition the dialog offers on the oscillator (not those it shows off: Above By / Below By read a price only)
  const offered = lineOps(rsi, 'index_0_100').filter(o => !o.off).map(o => o.op);
  for (const op of offered)
    ok([lineCondition({ source: rsi, op, target: { value: 50 }, upper: { value: 70 }, lower: { value: 30 }, amount: 5, bars: 3 })]);
  assert.deepEqual(lineOps(rsi, 'index_0_100').filter(o => GAP_OPS.includes(o.op)).map(o => !!o.off), [true, true]);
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

/* ERRORS T-06 (the 21-item check of 2026-12-17: I68 shipped with no alert kind): every output the dialog offers (a kind other
   than none in shared/alert-output-kinds.json), with the registry's default parameters and its own categories, is one the
   worker's check accepts, so an indicator the worker does not compute (I68, the lab Chart Patterns) is marked none, never
   offered to be refused; derived from the files, so a new indicator is held to it without a change here.
   KNOWN: TEMPORARY, the gaps found and recorded, each to be closed by its fix (the test fails when one closes, so the list
   only shrinks): A-01 (found by this test), VWAP's default anchor Session, which the worker does not offer (an alert on a
   VWAP as the chart opens it is refused). T-05 (the category outputs whose categories the registry does not list) was closed
   by their kinds in the file: a state for a two-valued code, a value for more. */
import REG from '../../edge-bff/terminal/src/data/indRegistry.json' with { type: 'json' };
const KNOWN = new Set(['I43.vwap', 'I43.upper1', 'I43.lower1', 'I43.upper2', 'I43.lower2', 'I43.upper3', 'I43.lower3']);   // A-01
test('every output the dialog offers passes the worker\'s check', () => {
  const cats = new Map<string, string[]>((REG as { id: string; outs: { k: string; categories?: { key: string }[] }[] }[])
    .flatMap(r => r.outs.filter(o => o.categories?.length).map(o => [`${r.id}.${o.k}`, o.categories!.map(c => String(c.key))] as [string, string[]])));
  const refused: string[] = [], closed: string[] = [];
  for (const [id, outs] of Object.entries((KINDS as { indicators: Record<string, Record<string, string>> }).indicators))
    for (const [out, kind] of Object.entries(outs)) {
      if (kind === 'none') continue;
      const key = `${id}.${out}`, source: Source = { kind: 'indicator', indicator: id, output: out, params: {} }, keys = cats.get(key) ?? ['a', 'b'];
      const cond = kind === 'value' ? lineCondition({ source, op: 'gt', target: { value: 0 } })
        : kind === 'category' ? signalCondition({ source, way: 'changes', from: null, to: keys[0], keys }) : signalCondition({ source, way: kind === 'state' ? 'starts' : 'appears' });
      let ok = true;
      try { checkConditions([cond]) } catch (e) { ok = false; if (!KNOWN.has(key)) refused.push(`${key} (${kind}): ${(e as Error).message.slice(0, 140)}`) }
      if (ok && KNOWN.has(key)) closed.push(key);
    }
  assert.deepEqual(refused, [], 'outputs the dialog offers but the worker refuses: mark them none in shared/alert-output-kinds.json, or teach the worker');
  assert.deepEqual(closed, [], 'a known gap is closed: take it out of KNOWN (and record the fix)');
});

/* ERRORS E2-03, E2-05 (the re-check of 2026-12-18): "Add alert on …" is offered only on an indicator with an output an alert
   can read; a drawing on a point-in-time Flow output (FL18) is checked as a test's side is, not refused as the Screener's
   own entry */
import { hasAlertKind } from '../../edge-bff/terminal/src/app/alertModel.ts';
test('the alert is offered only where an output can be read; a drawing on a point-in-time Flow output passes', () => {
  assert.equal(hasAlertKind('I13', false), true);
  assert.equal(hasAlertKind('I68', false), false);
  assert.equal(hasAlertKind('FL51', true), false);
  assert.equal(hasAlertKind('FL34', true), true);
  const geometry = { type: 'horizontal-line', points: [{ time: B.T[200], price: 0 }] };
  const [c] = checkConditions([{ kind: 'drawing', subject: { kind: 'flow', metric: 'FL18', output: 'value', params: { anchor: B.T[5] } }, op: 'crosses', drawing: { set_id: 'pane_0123456789abcdef', drawing_id: 'h' }, geometry }]).conditions;
  assert.equal(c.kind, 'drawing');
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

test('every condition above was also read on its newest bars only, with the same signal there', () => {
  assert.ok(tails > 500, `${tails} readings from a bar on`);
});
