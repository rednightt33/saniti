/* EXEC-BACKTEST-REVAMP P4: the eight point-in-time Flow indicators (src/pit/). On the synthetic market of the look-ahead
   gate (tests/lookahead/fixture.ts: Nego and Cash crossings, both investor types, a broker that appears late and one
   that stops, no database):
   - no look-ahead: every indicator, output and option on the data cut at day t equals the full series up to t;
   - the Terminal's value (calc/flow.ts computeFlow, loadersTable): with brokers the user names, on every candle after the
     warm-up; with the brokers chosen, on the last candle with data (the Terminal ranks once up to there);
   - the edge cases and refusals of the plan (EXEC P4 item 5), and the admins-only gate (CONDITION_RESTRICTED). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as TF from '../../edge-bff/terminal/src/calc/flow.ts';
import { Calc, conditionSeries } from '../../edge-bff/backtest/src/core/conditions.ts';
import type { BasisAction, BrokerColumns } from '../../edge-bff/backtest/src/core/datafile.ts';
import { onPriceBasis } from '../../edge-bff/backtest/src/core/datafile.ts';
import { ValidationError } from '../../edge-bff/backtest/src/core/registry.ts';
import { head, market } from './lookahead/fixture.ts';
import type { Row, Ticker } from './lookahead/fixture.ts';
import { cutsFor, cutsOf } from '../../edge-bff/screener/tests/core/cuts.ts';
import { installBacktestGrammar, seriesOfRef } from '../src/grammar.ts';
import { WARM_UP, autoCohorts } from '../src/pit/compute.ts';
import { InvPick, PICK_MAX, closeReturn } from '../../edge-bff/terminal/src/calc/invPick.ts';
import { checkDRef } from '../src/pit/spec.ts';

installBacktestGrammar();
const M = market(), A = M.stocks[0], ROWS = M.rows[A.ticker];
// LAST: the last candle with broker rows (the fixture's newest two sessions have none, Stage C2 lens 1 F4)
const ANCHOR = A.dates[120], START = A.dates[90], LAST = A.dates.lastIndexOf(ROWS[ROWS.length - 1].d);

function columns(rows: readonly Row[]): BrokerColumns {
  const dates: string[] = [], brokers: string[] = [], at = new Map<string, number>(), inv = ['Foreign', 'Domestic'], brd = ['Regular', 'Nego', 'Tunai'];
  const D: number[] = [], B: number[] = [], I: number[] = [], Mm: number[] = [], V: number[][] = [[], [], [], [], [], []];
  for (const r of rows) {
    if (dates[dates.length - 1] !== r.d) dates.push(r.d);
    if (!at.has(r.b)) { at.set(r.b, brokers.length); brokers.push(r.b) }
    D.push(dates.length - 1); B.push(at.get(r.b)!); I.push(inv.indexOf(r.i)); Mm.push(brd.indexOf(r.m === 'Cash' ? 'Tunai' : r.m));
    [r.bv, r.sv, r.bl, r.sl, r.bf, r.sf].forEach((x, k) => V[k].push(x));
  }
  const f = (a: number[]) => Float64Array.from(a);
  return { rows: D.length, dates, brokers, investor_types: inv, boards: brd, D: Int32Array.from(D), B: Int32Array.from(B), I: Uint8Array.from(I), M: Uint8Array.from(Mm),
    BV: f(V[0]), SV: f(V[1]), BL: f(V[2]), SL: f(V[3]), BF: f(V[4]), SF: f(V[5]) };
}
const calcAt = (t: Ticker, rows: readonly Row[], n: number, basis: BasisAction[] = []) => {
  const h = head(t, n), last = h.dates[h.dates.length - 1];
  return new Calc(h.bars as never, undefined, { ticker: t.ticker, dates: h.dates, broker: { columns: onPriceBasis(columns(rows.filter(r => r.d <= last)), basis), classification: {}, basis } });
};
const terminalCtx = (t: Ticker, rows: readonly Row[]): TF.FlowContext => {
  const at = new Map(t.dates.map((d, k) => [d, k]));
  return { rows: TF.flowRows(rows as never, t.dates.length, d => at.get(d) ?? -1), dates: t.dates, close: t.bars.C as number[], volume: t.bars.V as number[], insider: [], classification: {} };
};
const near = (a: number | null | undefined, b: number | null | undefined) => (a ?? null) === (b ?? null) || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)));
const ref = (metric: string, params: Record<string, unknown>, output?: string) => ({ kind: 'flow', metric, ...(output ? { output } : {}), params });

/** Every indicator with its options, one at a time (the plan's "setiap D dan opsi"). */
const VARIANTS: [string, Record<string, unknown>, string[]][] = [
  ...['FL18', 'FL19', 'FL20', 'FL44', 'FL45'].flatMap(id => [{}, { top: 1 }, { top: 10 }, { boards: ['Regular', 'Nego', 'Cash'] }, { investors: ['Foreign'] },
    ...(id === 'FL19' || id === 'FL20' ? [] : [{ rank: 'gross_buy' }, { rank: 'net_sell' }]), { scope: 'selected', brokers: ['AA', 'BK'] }]
    .map(v => [id, { anchor: ANCHOR, ...v }, ['value', 'cohort_changed']] as [string, Record<string, unknown>, string[]])),
  ...[{}, { unit: 'value' }, { view: 'daily' }, { brokers: ['AA', 'LATE', 'GONE'] }, { boards: ['Regular', 'Nego', 'Cash'] }]
    .map(v => ['FL23', { start: START, ...v }, ['total', 'cohort_changed']] as [string, Record<string, unknown>, string[]]),
  ...[{}, { cost: 'model' }, { top: 5 }, { loader: 1 }, { loader: 3 }, { investors: ['Domestic'] }]
    .map(v => ['FL51', { start: START, ...v }, ['cost', 'distance', 'share', 'cohort_changed']] as [string, Record<string, unknown>, string[]]),
];

test('no look-ahead: every point-in-time indicator, output and option on the data cut at t equals the full series up to t', () => {
  const full = calcAt(A, ROWS, A.dates.length), leaks: string[] = [];
  let checked = 0;
  for (const [id, p, outs] of VARIANTS) for (const o of outs) {
    const s = seriesOfRef(full, ref(id, p, o), 'f');
    assert.ok(Array.from(s).some(v => typeof v === 'number'), `${id}.${o} ${JSON.stringify(p)} has values`);
    // the data cut at bar c (k = c + 1 bars): the fixed cuts and the bars where the series changes (cuts.ts: a
    // read of the next bar shows only there; re-check of 2026-11-25, recheck2/NEW-1)
    for (const k of cutsOf(s, A.dates.length, [139, 259, 350, 469]).map(c => c + 1)) {
      const part = seriesOfRef(calcAt(A, ROWS, k), ref(id, p, o), 'f');
      for (let i = 0; i < k; i++) if (!near(part[i], s[i])) { leaks.push(`${id}.${o} ${JSON.stringify(p)} bar ${i} cut ${k}`); break }
      checked++;
    }
  }
  assert.ok(checked > 300, `${checked} cuts`);
  assert.deepEqual(leaks, []);
});

test('the Terminal\'s value: with named brokers on every candle after the warm-up, with chosen brokers on the last candle', () => {
  const c = calcAt(A, ROWS, A.dates.length), ctx = terminalCtx(A, ROWS);
  const firstValue = (() => { let seen = 0; for (let i = 120; i < A.dates.length; i++) if (ctx.rows.has[i] && ++seen === WARM_UP) return i; return -1 })();
  for (const id of ['FL18', 'FL19', 'FL20', 'FL44', 'FL45']) {
    for (const v of [{ scope: 'selected', brokers: ['AA', 'BK'] }, { scope: 'selected', brokers: ['LATE'] }, { scope: 'selected', brokers: ['GONE', 'SQ'], boards: ['Regular', 'Nego', 'Cash'] }]) {
      const p = { anchor: ANCHOR, ...v }, mine = seriesOfRef(c, ref(id, p), 'f'), theirs = TF.computeFlow(id, ctx, { ...p, top: 3, rank: 'net_buy' }).value;
      for (let i = firstValue; i < A.dates.length; i++) assert.ok(near(mine[i], theirs[i]), `${id} ${JSON.stringify(v)} bar ${i}: ${mine[i]} vs ${theirs[i]}`);
      for (let i = 0; i < firstValue; i++) assert.equal(mine[i] ?? null, null, `${id}: empty during the warm-up (bar ${i})`);
    }
    for (const v of [{}, { top: 5 }, { rank: 'gross_buy' }, { boards: ['Regular', 'Nego'] }]) {
      if ((id === 'FL19' || id === 'FL20') && 'rank' in v) continue;
      const p = { anchor: ANCHOR, ...v }, mine = seriesOfRef(c, ref(id, p), 'f'), theirs = TF.computeFlow(id, ctx, p).value;
      assert.ok(near(mine[LAST], theirs[LAST]), `${id} ${JSON.stringify(v)} on the last candle: ${mine[LAST]} vs ${theirs[LAST]}`);
    }
  }
  // FL23: named brokers on every candle; auto_c (K2 a) on the last
  for (const v of [{ brokers: ['AA', 'BK', 'LATE'] }, { brokers: ['GONE'], unit: 'value' }, { brokers: ['AA', 'XL'], view: 'daily' }]) {
    const p = { start: START, ...v }, mine = seriesOfRef(c, ref('FL23', p), 'f'), theirs = TF.computeFlow('FL23', ctx, { ...p, total: true }).total;
    let seen = 0;
    for (let i = 90; i < A.dates.length; i++) { if (!ctx.rows.has[i]) continue; if (++seen < WARM_UP) continue; assert.ok(near(mine[i], theirs[i]), `FL23 ${JSON.stringify(v)} bar ${i}`) }
  }
  for (const v of [{}, { unit: 'value' }, { boards: ['Regular', 'Nego', 'Cash'], investors: ['Foreign'] }]) {
    const p = { start: START, ...v }, mine = seriesOfRef(c, ref('FL23', p), 'f'), theirs = TF.computeFlow('FL23', ctx, { ...p, brokers: 'auto_c', total: true }).total;
    assert.ok(near(mine[LAST], theirs[LAST]), `FL23 auto_c ${JSON.stringify(v)} on the last candle: ${mine[LAST]} vs ${theirs[LAST]}`);
  }
  // FL51: the loaders and their costs on the last candle (the Terminal's box up to its last candle)
  for (const cost of ['avg', 'model']) for (const top of [3, 5]) {
    const T = TF.loadersTable(ctx, { start: START, end: A.dates[LAST], side: 'load', top: String(top), cost, boards: ['Regular'], investors: ['Foreign', 'Domestic'] });
    for (let k = 1; k <= Math.min(top, T.rows.length); k++)
      assert.ok(near(seriesOfRef(c, ref('FL51', { start: START, top, cost, loader: k }), 'f')[LAST], T.rows[k - 1].cost), `FL51 ${cost} top ${top} loader ${k}`);
    assert.ok(near(seriesOfRef(c, ref('FL51', { start: START, top, cost }, 'share'), 'f')[LAST], T.share), `FL51 ${cost} share`);
  }
});

test('FL23 auto_c, 3 + 2 of the pool (EXEC-TERMINAL-INV-UI, user 2026-12-07 "Opsi B", "1A OK", UD150): on each day the Terminal\'s choice on the data cut at that day, at most 5', () => {
  const ctx = terminalCtx(A, ROWS), close = A.bars.C as number[], s = A.dates.indexOf(START);
  let checked = 0, full5 = 0, hindsight = 0;
  for (const v of [{}, { boards: ['Regular', 'Nego', 'Cash'], investors: ['Foreign'] }]) {
    const p = { start: START, boards: ['Regular'], investors: ['Foreign', 'Domestic'], ...v };
    const mine = autoCohorts(ctx.rows, A.dates, close, null, p), full = TF.autoInventoryBrokers(ctx, p);
    for (let t = s; t <= LAST; t++) {
      if (!ctx.rows.has[t]) { assert.equal(mine[t], null, `no choice on a candle without data (${t})`); continue }
      const codes = mine[t]!.map(b => ctx.rows.brokers[b]);
      assert.ok(codes.length <= PICK_MAX && new Set(codes).size === codes.length, `at most ${PICK_MAX}, no broker twice (${t})`);
      if (codes.length === PICK_MAX) full5++;
      if (t % 5 && t !== LAST) continue;
      // the self-check: the Terminal's rule on the rows, closes and candles up to t only, from the same start
      const at = new Map(A.dates.slice(0, t + 1).map((d, k) => [d, k]));
      const cut: TF.FlowContext = { ...ctx, rows: TF.flowRows(ROWS.filter(r => r.d <= A.dates[t]) as never, t + 1, d => at.get(d) ?? -1), dates: A.dates.slice(0, t + 1), close: close.slice(0, t + 1) };
      assert.deepEqual(codes, TF.autoInventoryBrokers(cut, p), `day ${t} ${JSON.stringify(v)}`);
      if (JSON.stringify(codes) !== JSON.stringify(full)) hindsight++;
      checked++;
    }
    assert.deepEqual(mine[LAST]!.map(b => ctx.rows.brokers[b]), full, 'on the last candle the Terminal\'s choice');
  }
  assert.ok(checked > 40, `${checked} days checked`);
  assert.ok(full5 > 0, `the rule fills its ${PICK_MAX} places`);
  // the choice with the whole period (the Terminal's, read on an earlier day) differs on some days: a hindsight choice
  // would be caught by the comparison above
  assert.ok(hindsight > 0, 'the full-period choice differs from the day\'s on some days');
  // the fixture reaches the movers (a positive Corr. over at least 20 sessions), not only the net-buyer fill
  const P = new InvPick(ctx.rows.brokers), R = ctx.rows;
  for (let t = s; t <= LAST; t++) { P.begin(); for (let k = 0; k < R.n; k++) if (R.t[k] === t && R.brd[k] === 0) { P.traded(R.bv[k]); P.row(R.b[k], R.inv[k], R.bv[k], R.sv[k], R.bl[k], R.sl[k]) } P.end(closeReturn(close[t], close[t - 1])) }
  const r = P.pick();
  assert.ok(r.movers.length > 0 && r.sellers.length === 2 && r.sessions >= 20, JSON.stringify({ movers: r.movers, fill: r.fill, sellers: r.sellers, sessions: r.sessions }));
  assert.deepEqual(r.codes, TF.autoInventoryBrokers(ctx, { start: START, boards: ['Regular'] }));
});

test('edge cases: anchor after the data, before it, no positive buyers, a broker without rows, cohort changes, the warm-up', () => {
  const c = calcAt(A, ROWS, A.dates.length);
  const cond = (r: object, op = 'gt', value = 0) => ({ id: 'd1', kind: 'test', test: { kind: 'value', metric: r, op, value } }) as never;
  assert.throws(() => conditionSeries(c, cond(ref('FL18', { anchor: '2030-01-02' })), 'f'), (e: unknown) => e instanceof ValidationError && e.code === 'FLOW_OUTPUT_EMPTY');
  assert.throws(() => conditionSeries(c, cond(ref('FL18', { anchor: '2016-01-04' })), 'f'), (e: unknown) => e instanceof ValidationError && e.code === 'ANCHOR_BEFORE_DATA' && /AAAA has broker data from 2018-01-02/.test(e.message));
  assert.throws(() => conditionSeries(c, cond(ref('FL18', { anchor: ANCHOR, scope: 'selected', brokers: ['ZZ'] })), 'f'), (e: unknown) => e instanceof ValidationError && e.code === 'UNKNOWN_BROKER' && e.field === 'f.test.metric.params.brokers[0]');
  // a broker that appears later (LATE, from session 200) is decided on the rows up to the period's end only
  const late = cond(ref('FL23', { start: START, brokers: ['AA', 'LATE'] }), 'ne', 0);
  assert.throws(() => conditionSeries(c, late, 'f', 150), (e: unknown) => e instanceof ValidationError && e.code === 'UNKNOWN_BROKER' && /up to the end of the period/.test(e.message));
  assert.ok(conditionSeries(c, late, 'f', 300).some(Boolean));
  // only sellers: no broker with a positive net buy, so no cohort and no value
  const sellers = ROWS.map(r => ({ ...r, bv: 0, bl: 0 })), s = seriesOfRef(calcAt(A, sellers, A.dates.length), ref('FL18', { anchor: ANCHOR }), 'f');
  assert.ok(Array.from(s).every(v => v === null));
  const changed = seriesOfRef(c, ref('FL18', { anchor: ANCHOR }, 'cohort_changed'), 'f');
  assert.ok(Array.from(changed).some(v => v === 1) && Array.from(changed).every(v => v === null || v === 0 || v === 1), 'cohort_changed is 0/1 and changes');
  // odd lots (fractional, as PSSI's after its bonus) compute as any other
  const odd = ROWS.map(r => ({ ...r, bl: r.bl + 0.3171 })), o = seriesOfRef(calcAt(A, odd, A.dates.length), ref('FL19', { anchor: ANCHOR }), 'f');
  assert.ok(Array.from(o).some(v => typeof v === 'number'));
  // the Nego / Cash boards are noted for the run's warning
  const n = calcAt(A, ROWS, A.dates.length);
  seriesOfRef(n, ref('FL18', { anchor: ANCHOR, boards: ['Regular', 'Nego'] }), 'f');
  assert.equal(n.flowNotes?.crossing, true);
  assert.equal(n.flowNotes?.first, ANCHOR);
  // P9, EXEC-PRICE-DISTORTION (user 2026-11-24, UD41 A): an action after the anchor whose basis is not settled
  // (unresolved): every value from the anchor is kept as computed, and the bars from its ex date on are noted (the span
  // crosses it); one the lots are scaled for (terms) notes nothing once decided
  const at = A.dates[300], k3 = calcAt(A, ROWS, A.dates.length, [{ ex: at, type: 'STOCK_SPLIT', factor: 1, status: 'unresolved', price: null }]);
  const m = seriesOfRef(k3, ref('FL18', { anchor: ANCHOR }), 'f'), plain = seriesOfRef(calcAt(A, ROWS, A.dates.length), ref('FL18', { anchor: ANCHOR }), 'f');
  assert.ok(Array.from(m).every((v, i) => v === (plain[i] ?? null)), 'the values as computed');
  assert.ok([...k3.flowNotes!.distorted].every(i => i >= 300) && Array.from(m).every((v, i) => i < 300 || v === null || k3.flowNotes!.distorted.has(i)), 'noted from the ex date on');
  assert.ok(Array.from(seriesOfRef(k3, ref('FL23', { start: START }), 'f')).some(v => typeof v === 'number'), 'lots are not a price: kept (warned)');
  // lots published on the traded scale before a rights issue (1.2x fewer) and scaled back by its factor: the values of
  // the rows on one basis; the same rows without the factor are off the day's range: kept as computed and noted
  const traded = ROWS.map(r => r.d < at ? { ...r, bl: r.bl / 1.2, sl: r.sl / 1.2 } : r), terms = [{ ex: at, type: 'RIGHT_ISSUE', factor: 1.2, status: 'terms' as const, price: 'adjusted' as const }];
  const scaled = seriesOfRef(calcAt(A, traded, A.dates.length, terms), ref('FL18', { anchor: ANCHOR }), 'f');
  assert.ok(Array.from(scaled).every((v, i) => near(v, plain[i])), 'a terms action: the values on one basis');
  const u = calcAt(A, traded, A.dates.length, [{ ...terms[0], status: 'unresolved', factor: 1 }]), unscaled = seriesOfRef(u, ref('FL18', { anchor: ANCHOR }), 'f');
  assert.ok(Array.from(unscaled).some(v => typeof v === 'number'), 'the traded scale without its factor: the values are kept');
  assert.ok(Array.from(unscaled).every((v, i) => v === null || u.flowNotes!.distorted.has(i)), 'and every one of them is noted');
});

test('refusals name the field and the fix', () => {
  const r = (p: Record<string, unknown>, id = 'FL18', output?: string) => { try { checkDRef(ref(id, p, output) as never, 'entry.conditions[1].test.metric'); return 'ok' } catch (e) { return `${(e as ValidationError).code} ${(e as ValidationError).field}` } };
  assert.equal(r({}), 'ANCHOR_REQUIRED entry.conditions[1].test.metric.params.anchor');
  assert.equal(r({ anchor: 'view' }), 'ANCHOR_REQUIRED entry.conditions[1].test.metric.params.anchor');
  assert.equal(r({ anchor: '2024-13-45' }), 'INVALID_ANCHOR entry.conditions[1].test.metric.params.anchor');
  assert.equal(r({ anchor: '2024-1-2' }), 'INVALID_ANCHOR entry.conditions[1].test.metric.params.anchor');
  assert.equal(r({ anchor: '2024-01-02', top: 11 }), 'TOP_N_LIMIT entry.conditions[1].test.metric.params.top');
  assert.equal(r({ anchor: '2024-01-02', rank: 'gross_buy' }, 'FL19'), 'RANK_NOT_ALLOWED entry.conditions[1].test.metric.params.rank');
  assert.equal(r({ anchor: '2024-01-02', ranking: 'frozen' }), 'INVALID_CONDITION entry.conditions[1].test.metric.params.ranking');
  assert.equal(r({ anchor: '2024-01-02' }, 'FL18', 'lines'), 'INVALID_CONDITION entry.conditions[1].test.metric.output');
  assert.equal(r({ start: '2024-01-02', end: '2024-06-03' }, 'FL51'), 'CONDITION_UNAVAILABLE entry.conditions[1].test.metric.params.end');
  assert.equal(r({ start: '2024-01-02' }, 'FL52'), 'CONDITION_UNAVAILABLE entry.conditions[1].test.metric');
  assert.equal(r({ start: '2024-01-02' }, 'FL23'), 'ok');
  // completed: the same condition with and without its defaults is one form (one trial)
  assert.deepEqual(checkDRef(ref('FL18', { anchor: '2024-01-02' }) as never, 'f'), checkDRef(ref('FL18', { anchor: '2024-01-02', top: 3, rank: 'net_buy', boards: ['Regular'] }) as never, 'f'));
});

test('Stage C F1: no look-ahead in the point-in-time conditions themselves (dSignal and the empty-series decision), on the data cut at t', () => {
  const close = { kind: 'price', field: 'close' }, sma = { kind: 'indicator', indicator: 'I01', output: 'sma', params: { length: 20 } };
  const conds: [string, unknown][] = [
    ['state close gt FL18', { kind: 'state', lhs: close, op: 'gt', rhs: ref('FL18', { anchor: ANCHOR }) }],
    ['state FL44 lt sma', { kind: 'state', lhs: ref('FL44', { anchor: ANCHOR }), op: 'lt', rhs: sma }],
    ['event FL45 crosses above 2', { kind: 'event', within: 3, signal: { lhs: ref('FL45', { anchor: ANCHOR }), op: 'crosses_above', rhs: { value: 2 } } }],
    ['event close crosses below FL19', { kind: 'event', within: 1, signal: { lhs: close, op: 'crosses_below', rhs: ref('FL19', { anchor: ANCHOR }) } }],
    ['value FL51 distance', { kind: 'value', metric: ref('FL51', { start: START }, 'distance'), op: 'between', value: -5, value2: 5 }],
    ['window FL23 cohort changed', { kind: 'window', mode: 'at_least', length: 10, count: 1, test: { kind: 'value', metric: ref('FL23', { start: START }, 'cohort_changed'), op: 'gt', value: 0 } }],
    ['window always FL20', { kind: 'window', mode: 'always', length: 3, test: { kind: 'value', metric: ref('FL20', { anchor: ANCHOR }), op: 'gt', value: 0 } }],
  ];
  const full = calcAt(A, ROWS, A.dates.length);
  let compared = 0;
  // the fixed cuts and the bars where the condition's signal changes (cuts.ts; re-check of 2026-11-25,
  // recheck2/NEW-1: a read of the next bar in a sparse 0/1 series shows only there)
  const whole = (t: unknown) => { try { return { s: conditionSeries(full, { id: 'p', kind: 'test', test: t } as never, 'f') } } catch (e) { if (e instanceof ValidationError) return null; throw e } };
  for (const [name, t] of conds) for (const k of cutsFor(whole(t), A.dates.length, [110, 150, 260, 390, 520])) {
    const cond = { id: 'p', kind: 'test', test: t } as never, cut = calcAt(A, ROWS, k + 1);
    const at = (c: Calc) => { try { return Array.from(conditionSeries(c, cond, 'f', k)) } catch (e) { if (e instanceof ValidationError) return e.code; throw e } };
    const a = at(full), b = at(cut);
    if (typeof a === 'string' || typeof b === 'string') { assert.equal(b, a, `${name} cut ${k}: the same refusal`); continue }
    for (let i = 0; i <= k; i++) assert.equal(b[i], a[i], `${name} cut ${k} bar ${i}`);
    compared++;
  }
  assert.ok(compared >= 25, `${compared} cases compared`);
});
