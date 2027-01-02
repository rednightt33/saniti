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
  assert.deepEqual(lineOps(rsi, 'index_0_100').filter(o => GAP_OPS.includes(o.op)).map(o => !!o.off), GAP_OPS.map(() => true));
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
   only shrinks): none now. A-01 (found by this test: VWAP's default anchor Session, refused) was closed by EXEC-ALERT-LAYOUTS
   L7 (an alert's reading of one stock takes every option the chart computes). T-05 (the category outputs whose categories
   the registry does not list) was closed by their kinds in the file: a state for a two-valued code, a value for more. */
import REG from '../../edge-bff/terminal/src/data/indRegistry.json' with { type: 'json' };
const KNOWN = new Set<string>();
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
import { FLOW_BY_ID } from '../../edge-bff/screener/src/core/flowmetrics.ts';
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

/* ERRORS M1415: the other way round. What the dialog does not offer the worker refuses too, for a request that did not come
   from the dialog: every output of kind none, as a test's side, inside a transform and as a drawing's subject; and every
   output of a Flow whose data the worker does not load (`needs`), its Reference line tests included, which would be kept
   and stay silent for ever. */
test('every output without an alert is refused by name, however the request came', () => {
  const K = KINDS as unknown as Record<'indicators' | 'flows', Record<string, Record<string, string>>>;
  const taken: string[] = [], geometry = { type: 'horizontal-line', points: [{ time: B.T[200], price: 0 }] };
  let seen = 0;
  const refusedAll = (key: string, ref: Record<string, unknown>) => {
    seen++;
    const at = [[{ kind: 'test', test: { kind: 'value', metric: ref, op: 'gt', value: 0 } }],
      [{ kind: 'test', test: { kind: 'event', within: 1, signal: { lhs: { kind: 'transform', fn: 'change', of: ref, args: { bars: 1 } }, op: 'crosses_above', rhs: { value: 0 } } } }],
      [{ kind: 'drawing', subject: ref, op: 'crosses', drawing: { set_id: 'pane_0123456789abcdef', drawing_id: 'h' }, geometry }]];
    at.forEach((c, k) => { try { checkConditions(c); taken.push(`${key} #${k}`) } catch (e) { if (!(e instanceof AlertError)) throw e } });
  };
  for (const table of ['indicators', 'flows'] as const) for (const [id, outs] of Object.entries(K[table])) for (const [output, kind] of Object.entries(outs))
    if (kind === 'none') refusedAll(`${id}.${output}`, table === 'indicators' ? { kind: 'indicator', indicator: id, output } : { kind: 'flow', metric: id, output });
  const needs = Object.values(FLOW_BY_ID).filter(e => (e as { needs?: string }).needs);
  for (const e of needs) for (const o of e.outputs) refusedAll(`${e.id}.${o.key}`, { kind: 'flow', metric: e.id, output: o.key });
  assert.ok(needs.length >= 5 && seen > 25, `${seen} outputs asked, ${needs.length} Flow entries on data the worker does not load`);
  assert.deepEqual(taken, [], 'outputs the dialog does not offer and the worker takes');
  // the refusal says where and what to use instead
  const why = (c: unknown) => { try { checkConditions([c]); return null } catch (e) { return [(e as AlertError).field, (e as Error).message] as const } };
  const flow = why({ kind: 'test', test: { kind: 'value', metric: { kind: 'flow', metric: needs[0].id }, op: 'gt', value: 0 } })!;
  assert.equal(flow[0], 'conditions[0].test.metric.metric');
  assert.match(flow[1], /it reads the trade flow data, which alerts do not read yet\); use another Terminal Flow indicator \(right: "FL24"\)/);
});

test('the check above finds an offered output the worker cannot read (its self-test)', () => {
  for (const source of [{ kind: 'indicator', indicator: 'I68', output: 'breakout_up', params: {} }, { kind: 'flow', metric: 'FL50', output: 'verdict', params: {} }] as Source[])
    assert.throws(() => checkConditions([signalCondition({ source, way: 'starts' })]), (e: unknown) => e instanceof AlertError && /\.(indicator|metric)$/.test(e.field));
});

/* ERRORS M1026 (found 2026-12-23 building UD545): the walks above send an output with no setting, or with the few a condition
   takes, while the page sends every setting its chart holds. 35 Flow indicators, ADR and RVOL were refused at Save for one
   that only draws them (Plot, the reference line's contrast colour). Here each indicator goes as the page sends it: every
   setting of the chart's own registry at its default, then each choice of each setting in turn, on every output offered. */
import FLOWREG from '../../edge-bff/terminal/src/data/flowRegistry.json' with { type: 'json' };
import { computeFlow, refKeysOf, REF_TESTS } from '../../edge-bff/terminal/src/calc/flow.ts';
import { onlyDraws, readingLabel, withoutDrawing } from '../src/conditions.ts';
type FParam = { key: string; kind: string; min?: number; default?: unknown; options?: unknown[]; terminal_only?: boolean };
const FREG = (FLOWREG as unknown as { indicators: { id: string; unit: string; outputs: string[]; params: FParam[] }[] }).indicators;
const KINDS_OF = KINDS as unknown as Record<'indicators' | 'flows', Record<string, Record<string, string>>>;
/** the settings of a Flow indicator as the page sends them (flowIndicators.ts alertParams): a start from the view is its date */
const flowSettings = (r: { params: FParam[] }): Record<string, unknown> => Object.fromEntries(r.params.map(q => [q.key,
  q.kind === 'date' || (q.key === 'start' && q.kind === 'fixed') ? B.T[5] : q.kind === 'multi' && q.key.endsWith('boards') ? ['Regular'] : q.default]).filter(([, v]) => v !== undefined));
const choices = (q: FParam): unknown[] => q.kind === 'bool' ? [true, false] : q.kind === 'select' ? (q.options ?? []).map(o => Array.isArray(o) ? o[0] : o)
  : q.kind === 'multi' ? (q.key.endsWith('boards') ? [['Regular', 'Nego', 'Cash'], ['Nego']] : [['Foreign'], ['Domestic']]) : [];
const refusal = (source: Source, kind: string): string | null => {
  const cond = kind === 'value' ? lineCondition({ source, op: 'gt', target: { value: 0 } }) : signalCondition({ source, way: kind === 'state' ? 'starts' : 'appears' });
  try { checkConditions([cond]); return null } catch (e) { return `${(e as AlertError).field}: ${(e as Error).message.slice(0, 400)}` }
};
/* what the page offers under these settings: the series the chart draws with them (Side on Buy draws no sell series) */
const drawn = (id: string, params: Record<string, unknown>) => { const o = flowOut(id, params); return (k: string) => Array.isArray(o[k]) };
/* A choice of the chart the grammar has no reading of, refused with the choice to make (as the Screener and the Backtest
   refuse it): the cost of a position is a net buyer's, so FL19 and FL20 rank by net buying only. Known, not M1026. */
const knownLimit = (id: string, what: string, m: string) => /^rank=/.test(what) && /is computed for net buyers only .*set params\.rank to net_buy/.test(m);
test('M1026: every Flow output, with every setting its chart holds, is taken', () => {
  const refused: string[] = []; let sent = 0;
  for (const r of FREG) {
    const kinds = KINDS_OF.flows[r.id] ?? {}, base = flowSettings(r);
    const outs = Object.entries(kinds).filter(([, k]) => k !== 'none');
    if (!outs.length) continue;
    const settings: [string, Record<string, unknown>][] = [['defaults', base], ...r.params.flatMap(q => choices(q).map(v => [`${q.key}=${JSON.stringify(v)}`, { ...base, [q.key]: v,
      // the brokers a "Selected" scope reads are the ones the user names (without one the chart draws nothing either)
      ...(v === 'selected' ? { [q.key.replace('scope', 'brokers')]: ['AK', 'YP'] } : {}) }] as [string, Record<string, unknown>]))];
    for (const [what, params] of settings) { const has = drawn(r.id, params); for (const [output, kind] of outs) {
      if (!has(output)) continue;
      sent++;
      const m = refusal({ kind: 'flow', metric: r.id, output, params }, kind);
      if (m && !knownLimit(r.id, what, m)) refused.push(`${r.id}.${output} ${what}: ${m}`);
    } }
  }
  assert.ok(sent > 600, `${sent} sent`);
  assert.deepEqual(refused, []);
});
test('M1026: every indicator output, with every setting its chart holds, is taken', () => {
  const refused: string[] = [];
  for (const r of REG as unknown as { id: string; params: { k: string; def: unknown; opts?: unknown[]; type: string }[] }[]) {
    const base = Object.fromEntries((r.params ?? []).filter(q => q.type !== 'fixed' && q.def !== undefined && q.def !== null).map(q => [q.k, q.def]));
    for (const [output, kind] of Object.entries(KINDS_OF.indicators[r.id] ?? {})) {
      if (kind !== 'value' && kind !== 'state' && kind !== 'event') continue;
      const m = refusal({ kind: 'indicator', indicator: r.id, output, params: base }, kind);
      if (m) refused.push(`${r.id}.${output}: ${m}`);
    }
  }
  assert.deepEqual(refused, []);
});
test('M1026: a setting left out changes no value of an output offered; one that does, or an unknown one, is refused by name', () => {
  const moved: string[] = []; let left = 0;
  for (const r of FREG) {
    const outs = Object.entries(KINDS_OF.flows[r.id] ?? {}).filter(([, k]) => k !== 'none').map(([o]) => o), base = flowSettings(r);
    for (const q of r.params) if (outs.length && onlyDraws('flow', r.id, q.key)) {
      left++;
      // the settings the condition keeps are the same whichever choice the chart draws with
      const kept = [undefined, ...choices(q)].map(v => JSON.stringify(withoutDrawing({ kind: 'flow', metric: r.id, output: outs[0], params: { ...base, [q.key]: v } })));
      if (new Set(kept).size !== 1) moved.push(`${r.id}.${q.key}`);
      // and it is drawing only: the chart's own formula gives the same outputs under every choice
      for (const v of choices(q)) {
        const a = flowOut(r.id, { ...base }), b = flowOut(r.id, { ...base, [q.key]: v });
        for (const o of outs) if (a[o] && b[o] && JSON.stringify(a[o]) !== JSON.stringify(b[o])) moved.push(`${r.id}.${q.key}=${JSON.stringify(v)} moves ${o}`);
      }
    }
  }
  assert.ok(left > 80, `${left} settings only draw`);
  assert.deepEqual(moved, []);
  const src = (metric: string, params: Record<string, unknown>) => refusal({ kind: 'flow', metric, output: 'value', params } as Source, 'value');
  assert.match(String(src('FL11', { windw: 5 })), /params\.windw/);                                 // a typing error is named, never dropped
  assert.equal(onlyDraws('flow', 'FL49', 'window'), false);
  assert.equal(onlyDraws('flow', 'FL14', 'window'), false);
});
function flowOut(id: string, params: Record<string, unknown>): Record<string, unknown> {
  return computeFlow(id, FCTX as never, params as never) as Record<string, unknown>;
}
import { GRAMMAR_DEFAULTS, seriesOfRef } from '../../backtest-worker/src/grammar.ts';
import { probeContext } from '../../edge-bff/screener/src/core/flowprobe.ts';
const FCTX = probeContext(160);
const CLASSES = Object.fromEntries([...new Set((FCTX as unknown as { rows: { brokers: string[] } }).rows.brokers)].map((b, i) => [b, i % 2 ? 'Institutional' : 'Retail']));

/* UD545 (the user 2026-12-23: "ketika value HI keluar dari, in this case percentile, maka alert akan trigger"; "Go, bangun
   keduanya"): every Flow indicator with a Reference line, each of its series, each line (Average, Percentile, Standard
   deviation) and each test the dialog offers: the worker takes it as the page sends it, and the alert's signal is the
   chart's own reading of that value against that line; the message names the value and the line, not 0 and 1. */
test('UD545: a Flow value against its own Reference line, on every indicator that has one', () => {
  const M = market(), A = M.stocks[0];
  const calcOf = (more: object) => new Calc(A.bars as never, undefined, { ticker: A.ticker, dates: A.dates, broker: { columns: brokerColumns(M.rows[A.ticker]), classification: CLASSES }, ...more } as never);
  // the worker's frame carries a Flow value over the days without one (T-07); the plain one is the chart's own reading, empty
  // there and while the line starts again after a gap: then the alert keeps the last known side and fires nothing
  const c = calcOf({ carryFlow: true }), plain = calcOf({});
  let read = 0, fired = 0, indicators = 0, blank = 0; const blankIds = new Set<string>();
  for (const r of FREG) {
    const keys = refKeysOf(r.id).filter(k => KINDS_OF.flows[r.id]?.[k] === 'value');
    if (!keys.length) continue;
    indicators++;
    for (const ref of ['avg', 'pctl', 'sd']) for (const k of keys) for (const t of REF_TESTS) {
      if (t === 'out' && ref !== 'sd') continue;
      // a sided indicator draws the side chosen: each side with its own setting
      const params = { ...flowSettings(r), ...(r.params.some(q => q.key === 'side') && ['buy', 'sell'].includes(k) ? { side: k } : {}), ref, ref_avg: 5, ref_pct: 80, ref_window: 10, ref_sd: 1, ref_sd_len: 10 };
      const source: Source = { kind: 'flow', metric: r.id, output: `${k}_${t}`, params };
      assert.equal(kindOf(source), 'state', `${r.id}.${k}_${t}`);
      const { conditions } = checkConditions([signalCondition({ source, way: 'starts' })]);
      const stored = (conditions[0] as { test: { signal: { lhs: { params: Record<string, unknown> } } } }).test.signal.lhs.params;
      assert.equal(stored.ref, ref);
      assert.ok(!('ref_color' in stored) && !('plot' in stored));
      const x = readCondition(c, conditions[0], 'c0', { prev: {} });
      const on = readCondition(c, checkConditions([signalCondition({ source, way: 'holds', bars: 1 })]).conditions[0], 'c0', { prev: {} }).signal;
      const v = x.value as (number | null)[], line = x.target as (number | null)[];
      const chart = seriesOfRef(plain, { kind: 'flow', metric: r.id, output: source.output, params: stored }, 'chart');
      for (let i = 1; i < on.length; i++) {
        if (typeof chart[i] !== 'number') { if (x.signal[i]) assert.fail(`${r.id}.${k} ${ref} ${t}: fired on bar ${i}, where the chart has no line`); continue }
        read++; fired += x.signal[i];
        assert.equal(on[i], chart[i], `${r.id}.${k} ${ref} ${t} as the chart, bar ${i}`);
        // the message's value and line are the ones the test read (a series that stands still is on its zero-width band)
        if (typeof line[i] !== 'number') { blank++; blankIds.add(r.id); continue }
        const d = v[i]! - line[i]!, still = Math.abs(d) <= 1e-9 * (1 + Math.abs(line[i]!));
        if (!still && t === 'above') assert.equal(on[i], +(d > 0), `${r.id}.${k} ${ref} above, bar ${i}: ${v[i]} against ${line[i]}`);
        if (!still && t === 'below') assert.equal(on[i], +(d < 0), `${r.id}.${k} ${ref} below, bar ${i}: ${v[i]} against ${line[i]}`);
        // the first bar past the line, never one more while it stays there
        if (x.signal[i]) assert.ok(on[i] && !on[i - 1], `${r.id}.${k} ${ref} ${t} starts, bar ${i}`);
      }
    }
  }
  assert.ok(indicators >= 27, `${indicators} indicators`);
  assert.ok(read > 5000 && fired > 200, `${read} read, ${fired} fired`);
  // a line left out of the message (refReading): only of the indicators that read the prices too, right after a session without
  // broker rows (one in 29 here, stage C2 of the fixture)
  assert.ok(blank < read / 50, `${blank} of ${read} bars without the line`);
  assert.deepEqual([...blankIds], ['FL28']);
});

/* UD545: Above or Below By X fires where Above By X or Below By X would, on every bar and in each unit, an amount met to the
   digit included (a distance in rupiah is a whole number: "by 100" at exactly 100) */
test('UD545: Above or Below By is Above By or Below By, the exact amount included', () => {
  const one = (op: 'above_by' | 'below_by' | 'either_by', amount: number, gapUnit: 'price' | 'pct' | 'sd', target: LineChoice['target'] = sma) =>
    ok([lineCondition({ source: close, op, target, amount, gapUnit, gapN: 20 })])[0];
  for (const { v: unit } of GAP_UNITS) for (const amount of unit === 'price' ? [10, 25] : [0.5, 1, 2]) {
    const a = one('above_by', amount, unit), b = one('below_by', amount, unit), e = one('either_by', amount, unit);
    assert.ok(a.some(x => x) && b.some(x => x), `${unit} ${amount}: both sides happen`);
    assert.deepEqual(Array.from(e), Array.from(a, (x, i) => +(x || b[i])), `${unit} ${amount}`);
  }
  const gap = Math.abs(Number(B.C[120]) - Number(B.O[120])), open: Source = { kind: 'price', field: 'open' };
  if (gap > 0) assert.equal(one('either_by', gap, 'price', open)[120], 1, 'met at the amount itself');
  assert.equal(checkConditions([lineCondition({ source: close, op: 'either_by', target: sma, amount: 2, gapUnit: 'sd' })]).line_gap, true);   // within the plan's line alerts (UD465)
});

/* ERRORS M2069: the check alone said nothing of the reading: a price against Buy VWAP · Anchored was taken and could not be read, so the alert never rang, and Above By and Moving on it were refused when it was saved.
   Every condition the window offers on every Flow line, its own settings and bands included, is taken AND read on a stock's broker data, and has a value there. */
import { D_SPECS, checkDRef } from '../../backtest-worker/src/pit/spec.ts';
import { dSeries } from '../../backtest-worker/src/pit/series.ts';
import { MOVE_OPS, isPriceLevel } from '../../edge-bff/terminal/src/app/alertModel.ts';
test('M2069: every condition the window offers on a Flow line is taken and read, the point-in-time ones too', () => {
  const M = market(), A = M.stocks[0], columns = brokerColumns(M.rows[A.ticker]), day = A.dates[60];
  const c = new Calc(A.bars as never, undefined, { ticker: A.ticker, dates: A.dates, broker: { columns, classification: { AA: 'Institutional-heavy', BK: 'Retail-heavy' } }, carryFlow: true, flowShare: columns });
  // (a look-back of 40 and more is shortened: this market has days without broker rows, and an average starts again after one)
  const C = Array.from((A.bars as unknown as { C: ArrayLike<number> }).C), silent: string[] = [], refused: string[] = []; let read = 0, lines = 0;
  for (const [id, outs] of Object.entries((KINDS as { flows: Record<string, Record<string, string>> }).flows)) for (const [output, kind] of Object.entries(outs)) {
    if (kind !== 'value') continue;
    const d = D_SPECS[id], sided = FREG.find(r => r.id === id)?.params.some(q => q.key === 'side') && ['buy', 'sell'].includes(output), long = d ? [] : FREG.find(r => r.id === id)!.params.filter(q => q.kind === 'int' && !q.terminal_only && Number(q.default) >= 40).map(q => [q.key, Math.max(q.min ?? 1, 10)]),
      params = { ...(d ? { [d.date]: day } : Object.fromEntries(long)), ...(sided ? { side: output } : {}) }, line: Source = { kind: 'flow', metric: id, output, params };
    const ref = d ? checkDRef(line as never, 'x') : null, unit = FREG.find(r => r.id === id)!.unit;
    const s = Array.from(seriesOfRef(c, line as never, 'line', { ...GRAMMAR_DEFAULTS, oneStock: true } as never) as ArrayLike<number>), v = s.filter(Number.isFinite), mid = v.length ? v[v.length >> 1] : 0;
    const level = isPriceLevel(line, unit); if (level) lines++;
    const conds = lineOps(line, unit).filter(o => !o.off).map(o => lineCondition({ source: line, op: o.op, target: { value: mid }, upper: { value: mid + 1 }, lower: { value: mid - 1 }, amount: 1, bars: 3 }));
    if (level) for (const base of ['close', 'high', 'low', 'open'] as const) for (const o of lineOps({ kind: 'price', field: base }, 'price')) {
      if (o.off || MOVE_OPS.includes(o.op)) continue; const src: Source = { kind: 'price', field: base }, band = (b: 'upper' | 'lower') => ({ band: b, line, sd: 2, bars: 20 });
      if (GAP_OPS.includes(o.op)) for (const { v: gapUnit } of GAP_UNITS) conds.push(lineCondition({ source: src, op: o.op, target: line, amount: 1, gapUnit, gapN: 20 }));
      else conds.push(lineCondition({ source: src, op: o.op, target: line, upper: line, lower: line }), lineCondition({ source: src, op: o.op, target: band('upper'), upper: band('upper'), lower: band('lower') }));
    }
    for (const cond of conds) { try { checkConditions([cond]) } catch (e) { refused.push(`${id}.${output}: ${JSON.stringify(cond.test).slice(0, 60)}: ${(e as Error).message.slice(0, 200)}`); continue } ok([cond], c); read++; const r = readCondition(c, checkConditions([cond]).conditions[0], 'c', { prev: {} }); if (r.never) silent.push(`${id}.${output} ${JSON.stringify(cond.test).slice(0, 90)}`) }
    if (!ref) continue;
    // the line itself: the Backtest's, day for day; on a day after the newest broker data the last one known; the same read again on another Calc of the same data (kept), and on prices written again
    const own = Array.from(dSeries(c, ref, 'x')), got = readCondition(c, checkConditions([lineCondition({ source: line, op: 'gt', target: { value: 0 } })]).conditions[0], 'c', { prev: {} }).value!;
    let last: number | null = null; for (let i = 0; i < own.length; i++) { last = typeof own[i] === 'number' ? own[i] as number : last; assert.equal(got[i] ?? null, last, `${id} day ${A.dates[i]}`) }
    const moved = C.map(x => x * 2), again = new Calc({ ...(A.bars as object), C: moved } as never, undefined, c.meta);
    assert.deepEqual(Array.from(readCondition(again, checkConditions([lineCondition({ source: line, op: 'gt', target: { value: 0 } })]).conditions[0], 'c', { prev: {} }).value!).map(x => x ?? null).filter((_, i) => typeof own[i] === 'number'),
      Array.from(dSeries(again, ref, 'x')).filter(x => typeof x === 'number'), `${id} on prices written again`);
  }
  assert.ok(read > 1000 && lines >= 6, `${read} conditions read, ${lines} lines on the price`); assert.deepEqual(refused, []); assert.deepEqual(silent, []);
});
test('M2069: a line counted from before the stock has broker data counts from that data\'s first day, as the chart draws it', () => {
  const M = market(), A = M.stocks[0], rows = M.rows[A.ticker].filter(r => r.d >= A.dates[40]), columns = brokerColumns(rows), c = new Calc(A.bars as never, undefined, { ticker: A.ticker, dates: A.dates, broker: { columns, classification: {} } });
  const at = (anchor: string) => Array.from(readCondition(c, checkConditions([lineCondition({ source: { kind: 'flow', metric: 'FL18', output: 'value', params: { anchor } }, op: 'gt', target: { value: 0 } })]).conditions[0], 'c', { prev: {} }).value!);
  assert.deepEqual(at(A.dates[3]), at(columns.dates[0])); assert.ok(at(A.dates[3]).some(x => typeof x === 'number'));
});

test('every condition above was also read on its newest bars only, with the same signal there', () => {
  assert.ok(tails > 500, `${tails} readings from a bar on`);
});

test('EXEC-ALERT-TELEGRAM: what a firing\'s value is, in words; null where the close says it', () => {
  const ind = (indicator: string, output: string) => ({ kind: 'indicator', indicator, output }), flow = (metric: string, output: string) => ({ kind: 'flow', metric, output });
  const value = (metric: unknown) => ({ kind: 'test', test: { kind: 'value', metric, op: 'gt', value: 1 } });
  const cross = (lhs: unknown) => ({ kind: 'test', test: { kind: 'event', within: 1, signal: { lhs, op: 'crosses', rhs: { value: 1 } } } });
  const said = (c: unknown) => readingLabel(c as never);
  assert.equal(said(value(ind('I13', 'rsi'))), 'RSI');
  assert.equal(said(cross(ind('I27', 'upper'))), 'BB Upper');
  assert.equal(said(cross(ind('I07', 'adx'))), 'DMI ADX');
  assert.equal(said(cross({ kind: 'price', field: 'high' })), 'High');
  assert.equal(said(cross({ kind: 'price', field: 'close' })), null);
  assert.equal(said({ kind: 'drawing', subject: ind('I13', 'rsi'), op: 'crosses', drawing: {} }), 'RSI');
  assert.equal(said({ kind: 'test', test: { kind: 'channel', of: ind('I13', 'rsi'), op: 'enters', lower: { value: 30 }, upper: { value: 70 } } }), 'RSI');
  assert.equal(said(cross(flow('FL14', 'value_above'))), 'Concentration HHI · Buy − Sell');          // the series, not the 0/1 test
  assert.equal(said(value({ kind: 'transform', transform: 'gap', of: ind('I01', 'sma'), args: {} })), null);
  assert.equal(said(undefined), null);
  // every output the dialog offers as a value has words, one that is a signal or a state has none
  let named = 0;
  for (const [group, kind] of [['indicators', 'indicator'], ['flows', 'flow']] as const) for (const [id, outs] of Object.entries((KINDS as unknown as Record<string, Record<string, Record<string, string>>>)[group])) for (const [k, v] of Object.entries(outs)) {
    if (v === 'none') continue;
    const words = said(value(kind === 'flow' ? flow(id, k) : ind(id, k)));
    if (v === 'value') { named++; assert.ok(words && !/undefined|null/.test(words), `${id} ${k}: ${words}`) } else assert.equal(words, null, `${id} ${k}`);
  }
  assert.ok(named > 100, `${named} named`);
});

/* UD548 (the user 2026-12-24, "Go, bangun sesuai gambar"): the condition an alert opens on from an indicator (the price, or the
   volume, against its line), and every form of a price against a Flow line's Deviation bands, is one the worker takes. Derived
   from the registries: every price level of an indicator, every volume average, every Flow price line. */
import { deviationBands } from '../../edge-bff/terminal/src/calc/deviation.ts';
import { crossOff, crossesOneWay, openingOn } from '../../edge-bff/terminal/src/app/alertModel.ts';
type Lines = { source: Source; unit: string | null; kind: 'value' }[];
const LINES: Lines = [...(REG as { id: string; unit: string }[]).flatMap(r => Object.entries(KINDS_OF.indicators[r.id] ?? {}).filter(([, k]) => k === 'value')
  .map(([output]) => ({ source: { kind: 'indicator', indicator: r.id, output, params: {} } as Source, unit: r.unit, kind: 'value' as const }))),
...FREG.filter(r => (r as unknown as { unit: string }).unit === 'price' && KINDS_OF.flows[r.id]?.value === 'value').map(r => ({ source: { kind: 'flow', metric: r.id, output: 'value', params: flowSettings(r) } as Source, unit: 'price', kind: 'value' as const }))];
test('UD548: the condition an alert opens on from an indicator passes the worker\'s check, both ways where Crossing is offered', () => {
  let price = 0, volume = 0, one = 0;
  for (const l of LINES) {
    const o = openingOn(l); if (!o) continue;
    if (o.field === 'volume') volume++; else price++;
    const src: Source = { kind: 'price', field: o.field }, name = JSON.stringify(l.source);
    assert.doesNotThrow(() => checkConditions([lineCondition({ source: src, op: o.op, target: l.source })]), name);
    // Crossing either way is off exactly where the worker refuses it, on either side of the pair
    const taken = (a: Source, b: Source) => { try { checkConditions([lineCondition({ source: a, op: 'crosses', target: b })]); return true } catch { return false } };
    assert.equal(taken(src, l.source), !crossOff(src, l.source), name); assert.equal(taken(l.source, src), !crossOff(l.source, src), name);
    if (crossesOneWay(l.source)) one++;
  }
  assert.ok(price >= 40 && volume === 2 && one === 2, `the walk opened ${price} lines on the price, ${volume} on the volume, ${one} crossed one way`);
});
test('UD548: a price against a Flow line\'s Deviation bands, on every condition the dialog offers there, passes and reads as the band', () => {
  const M = market(), A = M.stocks[0];
  const c = new Calc(A.bars as never, undefined, { ticker: A.ticker, dates: A.dates, broker: { columns: brokerColumns(M.rows[A.ticker]), classification: {} } });
  for (const base of ['close', 'high', 'low', 'open'] as const) for (const sd of [2, 0.5]) {
    const line: Source = { kind: 'flow', metric: 'FL17', output: 'value', params: {} }, src: Source = { kind: 'price', field: base };
    const band = (b: 'upper' | 'lower') => ({ band: b, line, sd, bars: 20 });
    const [up, down, over, out] = ok([lineCondition({ source: src, op: 'crosses_above', target: band('upper') }), lineCondition({ source: src, op: 'crosses_below', target: band('lower') }),
      lineCondition({ source: src, op: 'gt', target: band('upper') }), lineCondition({ source: src, op: 'outside', upper: band('upper'), lower: band('lower') })], c);
    for (const op of ['crosses', 'lt'] as const) ok([lineCondition({ source: src, op, target: band('lower') })], c);
    for (const op of ['enters', 'exits', 'inside'] as const) ok([lineCondition({ source: src, op, upper: band('upper'), lower: band('lower') })], c);
    // the band as the chart draws it: the line plus or minus sd of the closes' usual distances from it
    const v = Array.from(seriesOfRef(c, line as never, 'line', { ...GRAMMAR_DEFAULTS, oneStock: true } as never) as ArrayLike<number>), C = Array.from((A.bars as { C: ArrayLike<number> }).C), P = Array.from((A.bars as unknown as Record<string, ArrayLike<number>>)[base[0].toUpperCase()]);
    const { upper, lower } = deviationBands(v.map(x => Number.isFinite(x) ? x : null), C, 20, sd);
    let n = 0, hits = 0;
    for (let i = 0; i < P.length; i++) { if (upper[i] == null) continue; n++;
      const above = P[i] > upper[i]!, below = P[i] < lower[i]!; if (above || below) hits++;
      assert.equal(over[i], +above, `${base} ${sd} bar ${i} above the upper band`); assert.equal(out[i], +(above || below), `${base} ${sd} bar ${i} outside the bands`);
      if (up[i]) assert.ok(above); if (down[i]) assert.ok(below) }
    assert.ok(n > 100 && hits > 0, `${n} bars with bands, ${hits} outside`);
  }
});
