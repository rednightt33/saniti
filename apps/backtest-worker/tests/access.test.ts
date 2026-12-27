/* EDGE multi-user Phase 3b (verification/edge_multiuser/access_tiers/CONTRACT.md section 8b, "3b in detail"): the plan's
   items (context.allow) and limits (context.limits) as validate.ts and run.ts apply them, without the HTTP layer
   (tests/server.test.ts calls the routes). Every place a request names an item is refused with the item's JSON path and
   its Backtest capability when allow lacks it, and passes when allow holds it; "*" and an absent allow (an internal
   call) pass everything, while the HTTP layer requires allow (server.ts contextGrants, step 3 of the 3b deploy order);
   a malformed allow or limits is INVALID_CONTEXT; a plan's limit is the smaller of the two. No market data. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BacktestRequest, Condition } from '../../edge-bff/backtest/src/core/contract.ts';
import { MAX_PORTFOLIO_TICKERS, MAX_POSITIONS } from '../../edge-bff/backtest/src/core/engine.ts';
import { ValidationError } from '../../edge-bff/backtest/src/core/registry.ts';
import { CANDLE_IDS } from '../../edge-bff/backtest/src/core/candles.ts';
import { ALLOW_ALL, ALLOW_KINDS, FAMILY, allowOf, applyLimits, limitsOf, requireItem } from '../src/access.ts';
import type { Allow } from '../src/access.ts';
import type { Config } from '../src/config.ts';
import { WorkerError, toApiError } from '../src/errors.ts';
import { testItems } from '../src/grammar.ts';
import { contextGrants } from '../src/server.ts';
import { beyondFace } from '../../edge-bff/screener/src/core/served.ts';
import { checkRequest, checkSignalsRequest } from '../src/validate.ts';
import type { References } from '../src/validate.ts';

const REFS: References = {
  tickers: [{ ticker: 'BBCA', name: 'BBCA (test name)', type: 'stock', groups: { sector: 'Sector A' } }, { ticker: 'BMRI', name: 'BMRI (test name)', type: 'stock', groups: { sector: 'Sector A' } },
    { ticker: 'IHSG', name: 'IHSG (test name)', type: 'index', groups: { sector: null } }],
  brokers: [{ code: 'YU', name: 'test broker', type: 'Foreign' }],
};
const CFG: Pick<Config, 'limits' | 'flow'> = {
  limits: { max_positions: MAX_POSITIONS, window_bars: { min: 1, max: 20 }, monte_carlo_runs: 1000, max_portfolio_tickers: MAX_PORTFOLIO_TICKERS, max_download_bytes: 1e9, max_broker_rows: 1e9, timeout_seconds: 600, queued_per_owner: 3, max_conditions: 20, max_flow_series: 8 },
  flow: { enabled: true, reason: null },
};

const close = { kind: 'price', field: 'close' };
const rsi = { kind: 'indicator', indicator: 'I13', output: 'rsi', params: {} };
const T = (id: string, test: unknown, enabled = true) => ({ id, enabled, kind: 'test', test }) as unknown as Condition;
/** a registry indicator condition (kind 'indicator'), as the page's registry card writes it */
const IND = (id: string, enabled = true) => ({ id, enabled, kind: 'indicator', indicator: 'I13', params: {}, lhs: { type: 'output', output: 'rsi' }, op: 'gt', rhs: { type: 'value', value: 50 } }) as unknown as Condition;

function request(entry: Condition[], exit: Condition[] = []): BacktestRequest {
  return {
    schema_version: 1, mode: 'single', single: { ticker: 'BBCA', benchmark: 'buy_and_hold' },
    period: { from: '2019-06-03', to: '2026-10-23', oos_fraction: 0.3 },
    entry: { logic: 'any', at_least: 1, window_bars: 5, conditions: entry },
    exit: {
      atr_length: 14,
      stop: { mode: 'line', pct: 0.07, atr_mult: 2, reward_risk_x: 2, line: { indicator: 'I09', output: 'supertrend' } },
      take_profit: { mode: 'pct', pct: 0.15, r_multiple: 2, atr_mult: 3 },
      trailing: { mode: 'none', pct: 0.05, chandelier_length: 22, chandelier_mult: 3, line: { indicator: 'I01', output: 'sma', params: { length: 20 } } },
      max_hold_bars: 20, signals: { logic: 'any', conditions: exit },
    },
    sizing: { capital_idr: 100e6, allocation_fraction: 1 },
    costs: { buy_fee: 0.0015, sell_fee: 0.0025, slippage: 0.0005, skip_ara_open_gap: true, ara_gap_fraction: 0.2 },
    robustness: { monte_carlo_runs: 1000, seed: 7, sensitivity: true },
  };
}

/** Every item the request below names, with its path: the full set a plan must hold to run it. */
const ENTRY: Condition[] = [
  IND('a1'),                                                                                                            // entry.conditions[0].indicator
  T('a2', { kind: 'state', lhs: close, op: 'gt', rhs: { kind: 'indicator', indicator: 'I01', output: 'sma', params: {} } }),   // [1].test.rhs.indicator
  T('a3', { kind: 'event', within: 3, signal: { lhs: { kind: 'flow', metric: 'FL17', params: { window: 20 } }, op: 'crosses_above', rhs: close } }),   // [2].test.signal.lhs.metric
  T('a4', { kind: 'state', pattern: { kind: 'pattern', type: 'hammer', params: {} } }),                                 // [3].test.pattern.type (candle)
  T('a5', { kind: 'event', within: 3, signal: { pattern: { kind: 'pattern', type: 'breakout', params: { length: 60 } } } }),   // [4].test.signal.pattern.type (Screener)
  // a transform has no id: the indicator inside it is checked
  T('a6', { kind: 'value', metric: { kind: 'transform', fn: 'change', of: { kind: 'indicator', indicator: 'I07', output: 'adx', params: {} }, args: { bars: 1 } }, op: 'gt', value: 0 }),
  // switched off: still checked (it is stored with the job)
  T('a7', { kind: 'window', mode: 'ever', length: 5, test: { kind: 'value', metric: { kind: 'indicator', indicator: 'I14', output: 'k', params: {} }, op: 'gt', value: 80 } }, false),
];
const EXIT: Condition[] = [T('x1', { kind: 'event', within: 1, signal: { lhs: rsi, op: 'crosses_below', rhs: { value: 70 } } })];
const NAMED: [string, string, string][] = [   // [field, kind, id]
  ['entry.conditions[0].indicator', 'indicator', 'I13'],
  ['entry.conditions[1].test.rhs.indicator', 'indicator', 'I01'],
  ['entry.conditions[2].test.signal.lhs.metric', 'flow_indicator', 'FL17'],
  ['entry.conditions[3].test.pattern.type', 'candle_pattern', 'hammer'],
  ['entry.conditions[4].test.signal.pattern.type', 'screener_metric', 'breakout'],
  ['entry.conditions[5].test.metric.of.indicator', 'indicator', 'I07'],
  ['entry.conditions[6].test.test.metric.indicator', 'indicator', 'I14'],
  ['exit.signals.conditions[0].test.signal.lhs.indicator', 'indicator', 'I13'],
  ['exit.stop.line.indicator', 'indicator', 'I09'],
  ['exit.trailing.line.indicator', 'indicator', 'I01'],
];
/** allow holding exactly the items NAMED lists, less the ones `without` drops (an id named twice stays while another
    place names it) */
function allowOf_(without: (kind: string, id: string) => boolean = () => false): Allow {
  const a: Record<string, string[]> = Object.fromEntries(ALLOW_KINDS.map(k => [k, []]));
  for (const [, kind, id] of NAMED) if (!without(kind, id) && !a[kind].includes(id)) a[kind].push(id);
  return allowOf(a);
}
const refusal = (f: () => unknown) => {
  try { f() } catch (e) { if (e instanceof WorkerError || e instanceof ValidationError) { const a = toApiError(e); return { status: a.status, ...a.error } } throw e }
  return null;
};

test('the request passes with every item it names allowed, with "*" for every kind, and with allow left out', () => {
  const q = request(ENTRY, EXIT);
  assert.equal(refusal(() => checkRequest(q, REFS, CFG, undefined, allowOf_())), null);
  assert.equal(refusal(() => checkRequest(q, REFS, CFG, undefined, allowOf({ indicator: '*', flow_indicator: '*', candle_pattern: '*', screener_metric: '*' }))), null);
  assert.equal(refusal(() => checkRequest(q, REFS, CFG)), null);                         // internal calls: everything
  assert.equal(refusal(() => checkRequest(q, REFS, CFG, undefined, ALLOW_ALL)), null);
  // the walk finds every item of a test (testItems), and only those
  const found = ENTRY.flatMap((c, k) => (c as { kind: string }).kind === 'test' ? testItems((c as { test: unknown }).test, `entry.conditions[${k}].test`) : []);
  assert.deepEqual(found.map(x => [x.field, x.kind, x.id]), NAMED.filter(([f]) => f.startsWith('entry.conditions[') && f.includes('.test.')));
});

test('every place an item is named: refused 403 CAPABILITY_REQUIRED at its JSON path with the Backtest capability', () => {
  const q = request(ENTRY, EXIT);
  // each item alone left out of allow: the refusal names the first place it appears in the order of the checks
  // (the price lines before the conditions, entry before exit)
  const order = [...NAMED.filter(([f]) => f.startsWith('exit.') && f.includes('.line.')), ...NAMED.filter(([f]) => !f.includes('.line.'))];
  const ids = [...new Set(NAMED.map(([, kind, id]) => `${kind}\t${id}`))];
  for (const key of ids) {
    const [kind, id] = key.split('\t');
    const first = order.find(([, k, i]) => k === kind && i === id)!;
    const r = refusal(() => checkRequest(q, REFS, CFG, undefined, allowOf_((k, i) => k === kind && i === id)));
    const capability = `${FAMILY[kind as keyof typeof FAMILY]}:${id}`;
    assert.deepEqual(r && { status: r.status, code: r.code, field: r.field, details: r.details }, { status: 403, code: 'CAPABILITY_REQUIRED', field: first[0], details: { kind, id, capability } }, key);
    // re-check R1-34: the message names the item; the internal key stays in details.capability only
    assert.ok(r!.message!.includes(id) && r!.message!.includes('not included in your plan') && !r!.message!.includes(capability), r!.message);
  }
  // the families (edge-bff app/allow.py FAMILIES; CONTRACT 8b "3b follow-up", user 2026-11-18 "gate-nya adalah
  // terminal"): the indicator and Flow items are the Terminal's grants, a candlestick pattern backtest.candle_pattern,
  // a Screener metric screener.metric; EXEC-MULTI-TIMEFRAME: an intraday timeframe backtest.timeframe
  assert.deepEqual(FAMILY, { indicator: 'terminal.indicator', flow_indicator: 'terminal.flow_indicator', candle_pattern: 'backtest.candle_pattern', screener_metric: 'screener.metric', timeframe: 'backtest.timeframe' });
  // every candle id of the core's registry is a candle_pattern; any other pattern type a screener_metric
  for (const id of CANDLE_IDS) assert.equal(testItems({ kind: 'state', pattern: { kind: 'pattern', type: id } }, 't')[0].kind, 'candle_pattern', id);
  assert.equal(testItems({ kind: 'state', pattern: { kind: 'pattern', type: 'squeeze' } }, 't')[0].kind, 'screener_metric');
  // a universe attribute and a cross-section metric are Screener metrics (the backtest then refuses them as not per day)
  assert.deepEqual(testItems({ kind: 'value', metric: { kind: 'universe', attr: 'pe' }, op: 'gt', value: 1 }, 't'), [{ kind: 'screener_metric', id: 'pe', field: 't.metric.attr' }]);
  assert.deepEqual(testItems({ kind: 'value', metric: { kind: 'xsection', metric: 'return_rank' }, op: 'gt', value: 1 }, 't'), [{ kind: 'screener_metric', id: 'return_rank', field: 't.metric.metric' }]);
  const pe = request([T('u1', { kind: 'value', metric: { kind: 'universe', attr: 'pe' }, op: 'gt', value: 1 })]);
  assert.equal(refusal(() => checkRequest(pe, REFS, CFG, undefined, allowOf_()))?.code, 'CAPABILITY_REQUIRED');
  assert.equal(refusal(() => checkRequest(pe, REFS, CFG, undefined, ALLOW_ALL))?.code, 'CONDITION_UNAVAILABLE');
  // the four transform metrics carry no id on the wire: nothing to check by id
  assert.deepEqual(testItems({ kind: 'value', metric: { kind: 'transform', fn: 'pct_distance', of: { kind: 'transform', fn: 'rolling_max', of: { kind: 'price', field: 'high' }, args: { length: 252 } }, args: {} }, op: 'gt', value: -5 }, 't'), []);
});

test('a price line is checked whatever its mode, and the point-in-time right still applies to an allowed D item', () => {
  const q = request([IND('a1')]);
  q.exit.stop.mode = 'pct';                                                              // the line is not read, but stored
  const a = allowOf({ indicator: ['I13', 'I01'], flow_indicator: [], candle_pattern: [], screener_metric: [] });
  assert.deepEqual(refusal(() => checkRequest(q, REFS, CFG, undefined, a))?.field, 'exit.stop.line.indicator');
  const d = request([IND('a1'), T('d1', { kind: 'value', metric: { kind: 'flow', metric: 'FL45', params: { anchor: '2026-01-02' } }, op: 'gt', value: 5 }, false)]);
  const all = allowOf({ indicator: '*', flow_indicator: ['FL45'], candle_pattern: [], screener_metric: [] });
  const none = allowOf({ indicator: '*', flow_indicator: ['FL01'], candle_pattern: [], screener_metric: [] });
  assert.deepEqual(refusal(() => checkRequest(d, REFS, CFG, new Set(['flow_point_in_time']), none))?.details, { kind: 'flow_indicator', id: 'FL45', capability: 'terminal.flow_indicator:FL45' });
  assert.equal(refusal(() => checkRequest(d, REFS, CFG, new Set(), all))?.code, 'CONDITION_RESTRICTED');
  assert.equal(refusal(() => checkRequest(d, REFS, CFG, new Set(['flow_point_in_time']), all)), null);
});

test('signals preview: the entry and detail.exit_signals items, the latter at their own path', () => {
  const p = { schema_version: 1, tickers: ['BBCA'], period: { from: '2024-01-02', to: '2026-10-23' }, entry: { logic: 'any', at_least: 1, window_bars: 5, conditions: [IND('a1')] },
    detail: { ticker: 'BBCA', exit_signals: { logic: 'any', conditions: [EXIT[0], T('x2', { kind: 'state', pattern: { kind: 'pattern', type: 'doji_star_not_a_candle' } }, false)] } } };
  // everything allowed: the unknown pattern type is the Screener validation's refusal (422), not the plan's
  assert.equal(refusal(() => checkSignalsRequest(p, REFS, CFG))?.status, 422);
  const only = (ids: string[], metrics: string[] = []) => allowOf({ indicator: ids, flow_indicator: [], candle_pattern: [], screener_metric: metrics });
  assert.deepEqual(refusal(() => checkSignalsRequest(p, REFS, CFG, undefined, only([]))), {
    status: 403, code: 'CAPABILITY_REQUIRED', field: 'entry.conditions[0].indicator', details: { kind: 'indicator', id: 'I13', capability: 'terminal.indicator:I13' },
    message: 'entry.conditions[0].indicator: the indicator I13 is not included in your plan; remove it or change the plan to run this strategy.' });
  // a switched-off exit condition naming an unknown pattern type: the plan check comes first, and names the true path
  assert.deepEqual(refusal(() => checkSignalsRequest(p, REFS, CFG, undefined, only(['I13'])))?.field, 'detail.exit_signals.conditions[1].test.pattern.type');
  assert.deepEqual(refusal(() => checkSignalsRequest(p, REFS, CFG, undefined, only(['I13'])))?.details, { kind: 'screener_metric', id: 'doji_star_not_a_candle', capability: 'screener.metric:doji_star_not_a_candle' });
  const q = { ...p, detail: { ticker: 'BBCA', exit_signals: { logic: 'any', conditions: [EXIT[0]] } } };
  assert.equal(refusal(() => checkSignalsRequest(q, REFS, CFG, undefined, only(['I13']))), null);
  assert.equal(refusal(() => checkSignalsRequest(q, REFS, CFG, undefined, allowOf({ indicator: '*', flow_indicator: '*', candle_pattern: '*', screener_metric: '*' }))), null);
});

test('allow and limits: the shapes refused as INVALID_CONTEXT, with the key and how to fix it', () => {
  const ok = { indicator: '*', flow_indicator: ['FL01'], candle_pattern: [], screener_metric: ['breakout', 'hi52'] };
  // EXEC-MULTI-TIMEFRAME: `timeframe` may be left out (an edge-bff before the kind): no intraday timeframe, fail closed
  assert.deepEqual(allowOf(ok), { ...ok, timeframe: [] });
  assert.deepEqual(allowOf({ ...ok, timeframe: ['1h', '5m'] }), { ...ok, timeframe: ['1h', '5m'] });
  assert.equal(allowOf(undefined), ALLOW_ALL);
  const bad: [unknown, string][] = [
    [null, 'context.allow'], ['*', 'context.allow'], [[], 'context.allow'],
    [{ ...ok, screener_preset: '*' }, 'context.allow.screener_preset'],
    [{ indicator: '*', flow_indicator: '*', candle_pattern: '*' }, 'context.allow.screener_metric'],
    [{ ...ok, indicator: 'all' }, 'context.allow.indicator'], [{ ...ok, indicator: ['I01', 'I01'] }, 'context.allow.indicator'],
    [{ ...ok, indicator: ['I01', 7] }, 'context.allow.indicator'], [{ ...ok, indicator: [''] }, 'context.allow.indicator'], [{ ...ok, indicator: null }, 'context.allow.indicator'],
    [{ ...ok, timeframe: 'all' }, 'context.allow.timeframe'], [{ ...ok, timeframe: ['1h', '1h'] }, 'context.allow.timeframe'], [{ ...ok, timeframe: null }, 'context.allow.timeframe'],
  ];
  for (const [v, field] of bad) {
    const r = refusal(() => allowOf(v));
    assert.deepEqual(r && [r.status, r.code, r.field], [422, 'INVALID_CONTEXT', field], JSON.stringify(v));
    assert.ok(r!.message!.startsWith(field), r!.message);
  }
  assert.deepEqual(limitsOf(undefined), {});
  assert.deepEqual(limitsOf({}), {});
  assert.deepEqual(limitsOf({ max_portfolio_tickers: 5, max_broker_rows: 0 }), { max_portfolio_tickers: 5, max_broker_rows: 0 });
  for (const [v, field] of [[[], 'context.limits'], [5, 'context.limits'], [{ max_tickers: 5 }, 'context.limits.max_tickers'], [{ timeout_seconds: 5 }, 'context.limits.timeout_seconds'],
    [{ queued_per_owner: 1 }, 'context.limits.queued_per_owner'], [{ max_conditions: 0 }, 'context.limits.max_conditions'], [{ max_conditions: 2.5 }, 'context.limits.max_conditions'],
    [{ max_conditions: '3' }, 'context.limits.max_conditions'], [{ max_broker_rows: -1 }, 'context.limits.max_broker_rows']] as [unknown, string][]) {
    const r = refusal(() => limitsOf(v));
    assert.deepEqual(r && [r.status, r.code, r.field], [422, 'INVALID_CONTEXT', field], JSON.stringify(v));
  }
  // the context as a whole (server.ts contextGrants): allow required (step 3), rights and limits optional, any other
  // key refused; the refusal of a missing allow names context.allow and shows a right example
  for (const c of [undefined, {}, { rights: [], limits: {} }]) {
    const r = refusal(() => contextGrants(c));
    assert.deepEqual(r && [r.status, r.code, r.field], [422, 'INVALID_CONTEXT', 'context.allow'], JSON.stringify(c));
    assert.ok(r!.message!.includes('right: {"indicator": "*"') && r!.message!.includes('wrong: no allow'), r!.message);
  }
  assert.deepEqual(contextGrants({ allow: ok }), { rights: [], allow: { ...ok, timeframe: [] }, limits: {} });
  assert.deepEqual(contextGrants({ rights: [], allow: ok, limits: {} }), { rights: [], allow: { ...ok, timeframe: [] }, limits: {} });
  assert.deepEqual(refusal(() => contextGrants({ allow: ok, plan: 'paid' }))?.field, 'context.plan');
  assert.deepEqual(refusal(() => contextGrants({ allow: { ...ok, indicator: 'I01' } }))?.field, 'context.allow.indicator');
  // requireItem alone
  assert.equal(refusal(() => requireItem(allowOf(ok), 'flow_indicator', 'FL01', 'f')), null);
  assert.equal(refusal(() => requireItem(allowOf(ok), 'flow_indicator', 'FL02', 'f'))?.status, 403);
});

test('limits: the plan lowers a limit (the smaller of the two), never raises one; the checks then name the plan\'s value', () => {
  assert.equal(applyLimits(CFG.limits, {}), CFG.limits);
  assert.deepEqual(applyLimits(CFG.limits, { max_conditions: 2, max_portfolio_tickers: 999 }), { ...CFG.limits, max_conditions: 2 });
  // EXEC-MULTI-TIMEFRAME UD179 B: max_timeframes has no value of the worker's own, so the plan's is the limit
  assert.equal(CFG.limits.max_timeframes, undefined);
  assert.deepEqual(applyLimits(CFG.limits, { max_timeframes: 2 }), { ...CFG.limits, max_timeframes: 2 });
  assert.deepEqual(limitsOf({ max_timeframes: 1 }), { max_timeframes: 1 });
  assert.equal(refusal(() => limitsOf({ max_timeframes: 0 }))?.field, 'context.limits.max_timeframes');
  const lowered = { ...CFG, limits: applyLimits(CFG.limits, { max_conditions: 1 }) };
  const q = request([IND('a1'), IND('a2')]);
  assert.equal(refusal(() => checkRequest(q, REFS, CFG)), null);
  assert.deepEqual(refusal(() => checkRequest(q, REFS, lowered))?.details, { limit: 'max_conditions', allowed: 1, needed: 2 });
  const p = { schema_version: 1, tickers: ['BBCA', 'BMRI'], period: { from: '2024-01-02', to: '2026-10-23' }, entry: { logic: 'any', at_least: 1, window_bars: 5, conditions: [IND('a1')] } };
  assert.equal(refusal(() => checkSignalsRequest(p, REFS, CFG)), null);
  assert.equal(refusal(() => checkSignalsRequest(p, REFS, { ...CFG, limits: applyLimits(CFG.limits, { max_portfolio_tickers: 1 }) }))?.code, 'INVALID_PORTFOLIO');
});

test('legacy cards: a type that is a catalog id is gated by that id (derived from the registries); a built-in type is not', async () => {
  const { LEGACY, legacyCard, legacyToCondition } = await import('../../edge-bff/backtest/src/core/catalog.ts');
  const { legacyItemKind } = await import('../src/validate.ts');
  const card = (t: string, over: Record<string, unknown> = {}) => legacyToCondition(legacyCard(t as never, 'c1', over as never));
  const with_ = (kind: string, ids: string[]) => allowOf({ indicator: '*', flow_indicator: '*', candle_pattern: '*', screener_metric: '*', [kind]: ids });
  // the overlap today, derived: breakout, volspike, macross (Screener metrics), fnet (a Flow indicator), broker and top5
  // (the core's flow group: they read broker data, CONTRACT 8b "3b follow-up"); macd and dip built in
  const kinds = Object.fromEntries(Object.keys(LEGACY).map(t => [t, (card(t) as { kind: string }).kind === 'indicator' ? 'registry' : legacyItemKind((card(t) as { type: string }).type)]));
  assert.deepEqual(kinds, { adx: 'registry', dmi: 'registry', stoch: 'registry', rsi: 'registry', macd: null, ma: 'registry', macross: 'screener_metric', volspike: 'screener_metric',
    breakout: 'screener_metric', bb: 'registry', dip: null, fnet: 'flow_indicator', broker: 'flow_indicator', top5: 'flow_indicator' });
  const breakout = request([card('breakout')]);
  assert.deepEqual(refusal(() => checkRequest(breakout, REFS, CFG, undefined, with_('screener_metric', ['volspike']))), {
    status: 403, code: 'CAPABILITY_REQUIRED', field: 'entry.conditions[0].type', details: { kind: 'screener_metric', id: 'breakout', capability: 'screener.metric:breakout' },
    message: 'entry.conditions[0].type: the Screener metric breakout is not included in your plan; remove it or change the plan to run this strategy.' });
  assert.equal(refusal(() => checkRequest(breakout, REFS, CFG, undefined, with_('screener_metric', ['breakout']))), null);
  // a switched-off fnet card in the exit signals: refused at its path, allowed with fnet
  const fnet = request([card('breakout')], [{ ...card('fnet'), id: 'x1', enabled: false } as Condition]);
  assert.deepEqual(refusal(() => checkRequest(fnet, REFS, CFG, undefined, with_('flow_indicator', ['FL01'])))?.details, { kind: 'flow_indicator', id: 'fnet', capability: 'terminal.flow_indicator:fnet' });
  assert.equal(refusal(() => checkRequest(fnet, REFS, CFG, undefined, with_('flow_indicator', ['FL01'])))?.field, 'exit.signals.conditions[0].type');
  assert.equal(refusal(() => checkRequest(fnet, REFS, CFG, undefined, with_('flow_indicator', ['fnet']))), null);
  // the technical built-in types (dip, macd) pass with nothing of their kinds allowed
  const builtIn = request([card('dip'), card('macd')].map((c, k) => ({ ...c, id: `b${k}` }) as Condition));
  const nothing = allowOf({ indicator: '*', flow_indicator: [], candle_pattern: [], screener_metric: [] });
  assert.equal(refusal(() => checkRequest(builtIn, REFS, CFG, undefined, nothing)), null);
  // broker and top5 are gated by their own id, enabled or switched off
  for (const [t, over] of [['broker', { broker: 'YU' }], ['top5', {}]] as [string, Record<string, unknown>][]) {
    const q = request([card('breakout'), { ...card(t, over), id: 'f1', enabled: false } as Condition]);
    assert.deepEqual(refusal(() => checkRequest(q, REFS, CFG, undefined, with_('flow_indicator', ['fnet']))), {
      status: 403, code: 'CAPABILITY_REQUIRED', field: 'entry.conditions[1].type', details: { kind: 'flow_indicator', id: t, capability: `terminal.flow_indicator:${t}` },
      message: `entry.conditions[1].type: the Flow indicator ${t} is not included in your plan; remove it or change the plan to run this strategy.` }, t);
    assert.equal(refusal(() => checkRequest(q, REFS, CFG, undefined, with_('flow_indicator', [t]))), null, t);
  }
});

/* Test-out wf_c72ae04c-a73 (L2-CAT-3, the Backtest worker's part): a reference whose id is not a string, or is missing,
   and a legacy card whose type the core does not know, were left to the validation, which answered every registry id
   (UNKNOWN_INDICATOR details.allowed of the Screener's validation, "use one of FL01, ..." for a Flow metric, every
   pattern and universe metric, the legacy types). The rule: no refusal to a principal whose allow is not everything
   names an item outside it. Planted at every place a request names an item, with a number, null, a list, an object and
   no id; the whole refusal is searched for every catalog id outside allow. */
test('every place an item is named: a non-string, missing or unknown id names no item outside allow', async () => {
  const { BY_ID } = await import('../../edge-bff/backtest/src/core/registry.ts');
  const { FLOW_BY_ID } = await import('../../edge-bff/screener/src/core/flowmetrics.ts');
  const { default: METRICS } = await import('../../edge-bff/screener/src/core/screener-metrics.json', { with: { type: 'json' } });
  const { SHOWN_ATTRIBUTES } = await import('../../edge-bff/screener/src/core/catalog.ts');
  const { forAllow } = await import('../src/access.ts');
  const held = { indicator: ['I13', 'I09', 'I01'], flow_indicator: ['FL17'], candle_pattern: ['hammer'], screener_metric: ['breakout'] };
  const allow = allowOf(held);
  const catalogIds = [...new Set([...Object.keys(BY_ID), ...Object.keys(FLOW_BY_ID), ...CANDLE_IDS, ...(METRICS as { metrics: { id: string }[] }).metrics.map(m => m.id)])].filter(id => !SHOWN_ATTRIBUTES.has(id));
  const outside = catalogIds.filter(id => !Object.values(held).some(l => l.includes(id)));
  assert.ok(outside.length > 100, String(outside.length));
  const word = (id: string) => new RegExp(`(^|[^A-Za-z0-9_])${id}([^A-Za-z0-9_]|$)`);
  // the refusal as it leaves the worker (server.ts answers every refusal of a principal through forAllow)
  const leaving = (f: () => unknown) => { const r = refusal(f); return r && { ...r, ...forAllow({ code: r.code, field: r.field, message: r.message, details: r.details } as never, allow) } };
  const bad: [string, unknown][] = [['a number', 7], ['null', null], ['a list', ['X_PLANTED']], ['an object', { id: 'X_PLANTED' }], ['no id', undefined]];   // the sender's own value may be echoed; a registry id may not
  const set = (o: Record<string, unknown>, key: string, v: unknown) => { const x = { ...o }; if (v === undefined) delete x[key]; else x[key] = v; return x };
  const places: [string, (v: unknown) => Condition, string][] = [
    ['grammar indicator', v => T('p1', { kind: 'value', metric: set({ kind: 'indicator', output: 'sma', params: {} }, 'indicator', v), op: 'gt', value: 0 }), 'indicator'],
    ['grammar flow', v => T('p1', { kind: 'value', metric: set({ kind: 'flow', params: {} }, 'metric', v), op: 'gt', value: 0 }), 'metric'],
    ['grammar pattern', v => T('p1', { kind: 'state', pattern: set({ kind: 'pattern', params: {} }, 'type', v) }), 'type'],
    ['grammar xsection', v => T('p1', { kind: 'value', metric: set({ kind: 'xsection', params: {} }, 'metric', v), op: 'gt', value: 0 }), 'metric'],
    ['grammar universe', v => T('p1', { kind: 'value', metric: set({ kind: 'universe' }, 'attr', v), op: 'gt', value: 0 }), 'attr'],
    ['registry card', v => set(IND('p1') as unknown as Record<string, unknown>, 'indicator', v) as unknown as Condition, 'indicator'],
    ['price action card', v => set({ id: 'p1', enabled: true, kind: 'price_action', op: 'close_above_high', params: { length: 20 } }, 'type', v) as unknown as Condition, 'type'],
    ['flow card', v => set({ id: 'p1', enabled: true, kind: 'flow', op: 'gt', value: 0, params: { length: 20 } }, 'type', v) as unknown as Condition, 'type'],
  ];
  for (const [place, make, key] of places) for (const [what, v] of [...bad, ['an unknown id', 'NOT_AN_ITEM_7']] as [string, unknown][]) {
    for (const [route, check] of [['job', (c: Condition) => checkRequest(request([c]), REFS, CFG, undefined, allow)],
      ['signals', (c: Condition) => checkSignalsRequest({ schema_version: 1, tickers: ['BBCA'], period: { from: '2024-01-02', to: '2026-10-23' }, entry: { logic: 'any', at_least: 1, window_bars: 5, conditions: [c] }, detail: { ticker: 'BBCA', exit_signals: { logic: 'any', conditions: [] } } }, REFS, CFG, undefined, allow)]] as const) {
      const r = leaving(() => check(make(v)));
      assert.ok(r, `${route} ${place} ${what}: refused`);
      const text = JSON.stringify(r);
      assert.deepEqual(outside.filter(id => word(id).test(text)), [], `${route} ${place} ${what}: ${text}`);
      assert.ok(String(r.field).endsWith(key) && r.status !== 500, `${route} ${place} ${what}: ${text}`);
    }
  }
  // a price line with a non-string indicator
  for (const [what, v] of bad.filter(([w]) => w !== 'no id')) {
    const q = request([IND('a1')]);
    (q.exit.stop.line as Record<string, unknown>).indicator = v;
    const r = leaving(() => checkRequest(q, REFS, CFG, undefined, allow));
    assert.ok(r && String(r.field).startsWith('exit.stop.line'), `line ${what}: ${JSON.stringify(r)}`);
    assert.deepEqual(outside.filter(id => word(id).test(JSON.stringify(r))), [], `line ${what}: ${JSON.stringify(r)}`);
  }
  // with everything allowed the validation's own lists are answered as before (they are the admin's to see)
  const own = refusal(() => checkRequest(request([places[1][1](7)]), REFS, CFG));
  assert.ok(own && word('FL02').test(JSON.stringify(own)), JSON.stringify(own));
});

/* 3f W2 (test-out wf_c72ae04c-a73): the request walks of the Backtest worker called themselves (grammar.ts refKinds,
   pit/evaluate.ts hasD) and overflowed the stack at about 6,000 levels: 500 INTERNAL_ERROR where the validation answers
   422. Every depth, every shape that nests, with and without a plan's allow: a ValidationError or a WorkerError, never a
   RangeError. (server.test.ts sends the same over every route.) */
test('a request nested thousands of levels deep is refused 422 at every depth, with or without allow', () => {
  const shapes: Record<string, (n: number) => unknown> = {
    'metric of': n => { let x: unknown = { kind: 'price', field: 'close' }; for (let i = 0; i < n; i++) x = { of: x }; return T('d1', { kind: 'value', metric: x, op: 'gt', value: 0 }) },
    'lists': n => { let x: unknown = 0; for (let i = 0; i < n; i++) x = [x]; return T('d1', { kind: 'value', metric: x, op: 'gt', value: 0 }) },
    'windows': n => { let x: unknown = { kind: 'value', metric: rsi, op: 'gt', value: 0 }; for (let i = 0; i < n; i++) x = { kind: 'window', mode: 'ever', length: 2, test: x }; return T('d1', x) },
    'ranks': n => { let x: unknown = rsi; for (let i = 0; i < n; i++) x = { kind: 'rank', of: x }; return T('d1', { kind: 'value', metric: x, op: 'gt', value: 0 }) },
    'transforms': n => { let x: unknown = rsi; for (let i = 0; i < n; i++) x = { kind: 'transform', fn: 'change', of: x, args: { bars: 1 } }; return T('d1', { kind: 'value', metric: x, op: 'gt', value: 0 }) },
    // a point-in-time Flow indicator at the bottom: the worker's own checks (pit/evaluate.ts) read the windows
    'windows over a point-in-time Flow indicator': n => { let x: unknown = { kind: 'value', metric: { kind: 'flow', metric: 'FL45', params: { anchor: '2026-01-02' } }, op: 'gt', value: 5 }; for (let i = 0; i < n; i++) x = { kind: 'window', mode: 'ever', length: 2, test: x }; return T('d1', x) },
  };
  const restricted = allowOf({ indicator: ['I13', 'I09', 'I01'], flow_indicator: ['FL45'], candle_pattern: [], screener_metric: [] });
  for (const depth of [1_500, 6_000, 20_000]) for (const [name, make] of Object.entries(shapes)) for (const allow of [undefined, restricted]) {
    const r = refusal(() => checkRequest(request([make(depth) as Condition]), REFS, CFG, new Set(['flow_point_in_time']), allow));
    assert.ok(r && r.status === 422, `${name} ${depth} ${allow ? 'restricted' : 'all'}: ${JSON.stringify(r)?.slice(0, 300)}`);
  }
});

test('a stop line outside allow is refused by the plan alike for a known and an unknown id (test-out 2026-11-23, LLA-F4)', () => {
  // the plan's allow is read before the full registry, so the answer does not tell a lab or held id from an unknown one
  const allow = allowOf({ indicator: ['I01'], flow_indicator: [], candle_pattern: [], screener_metric: [] });
  const answer = (indicator: string) => {
    const q = request([]); q.exit.stop.mode = 'line'; q.exit.stop.line = { indicator, output: 'rsi' } as never;
    const r = refusal(() => checkRequest(q, REFS, CFG, undefined, allow));
    return r && [r.code, r.field];
  };
  assert.deepEqual(answer('I13'), answer('I999'));
  assert.equal((answer('I13') ?? [])[0], 'CAPABILITY_REQUIRED');
});

/* UD666: context.served over the grants, and a request held to the face (screener core served.ts) */
test('context.served: read with the grants, a wrong one refused; a card or a grammar test asking for more than the face is found by its place', () => {
  const allow = Object.fromEntries(ALLOW_KINDS.map(k => [k, '*']));
  assert.deepEqual(contextGrants({ allow, served: ['I54'] }).served, ['I54']);
  assert.equal('served' in contextGrants({ allow }), false);
  for (const served of ['I54', ['I13'], ['I54', 'I54']]) assert.throws(() => contextGrants({ allow, served }), (e: { code: string; field: string }) => e.code === 'INVALID_CONTEXT' && e.field === 'context.served');
  const card = (over: object) => ({ entry: { conditions: [{ id: 'a', kind: 'indicator', indicator: 'I54', lhs: { type: 'output', output: 'back_in_any' }, op: 'crosses_above', rhs: { type: 'value', value: 0.5 }, ...over }] } });
  assert.equal(beyondFace(card({}), '', ['I54']), null);
  assert.equal(beyondFace(card({ params: {} }), '', ['I54']), null);
  assert.equal(beyondFace(card({ params: { ma_length: 26 } }), '', ['I54'])!.field, 'entry.conditions[0].params');
  assert.equal(beyondFace(card({ rhs: { type: 'output', output: 'upper_z' } }), '', ['I54'])!.field, 'entry.conditions[0].rhs.output');
  assert.equal(beyondFace(card({ params: { ma_length: 26 } }), '', []), null, 'the holder of the original');
});
