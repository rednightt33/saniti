/* EXEC-SCREENER-FLOW-CANDLES P5a (verification/screener/P5_FLOW.md), end to end against the fake terminal-api with
   60 broker day files in the publisher's format and the reference file `brokers` (its classification): the catalog
   shows the Terminal's 48 flow indicators and the Screener's own flow entries (P5b: fnet; FL31 and ksei_net
   REQUIRES_DATA), a run reads each stock at its last candle with broker data (eval_date, source flow) with the value
   flow.ts computeFlow gives the Terminal's way on the same rows (FL34 on the reference file's classification, read at
   the last broker date only), the eight bandar presets run on a loaded window, a condition beyond the loaded window is
   refused LIMIT_EXCEEDED broker_depth, and while the window is still loading a flow condition is refused with
   FLOW_UNAVAILABLE in its details and the catalog's words. */
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { computeFlow, flowDefaults, flowRows, tradeFlow } from '../../edge-bff/terminal/src/calc/flow.ts';
import { round12 } from '../../edge-bff/screener/src/core/evaluate.ts';
import { createApp } from '../src/server.ts';
import type { WorkerApp } from '../src/server.ts';
import { BROKER_DAY_SESSIONS } from '../src/broker.ts';
import { FLOW_DESIGN_SESSIONS } from '../../edge-bff/screener/src/core/flowmetrics.ts';
import SCREENER_REGISTRY from '../../edge-bff/screener/src/core/screener-registry.json' with { type: 'json' };
import { brokerRowsOf as fakeRows, startFakeTerminal, universe } from './fake-terminal.mjs';
import { OWNER_A, PROXY, auth, call, captureLogs, configFor } from './helpers.ts';

captureLogs();
const open: { app: WorkerApp; fake: { close(): Promise<void> } }[] = [];
after(async () => { for (const o of open) { await o.app.close(); await o.fake.close() } });

const STOCKS = ['T000', 'T001', 'T002', 'T003', 'T004', 'T005'];
const CLASSES: [string, string, string, string][] = [['AK', 'A', 'Local', 'Institutional-heavy'], ['BK', 'B', 'Foreign', 'Retail-heavy'], ['CC', 'C', 'Local', 'Mixed'],
  ['DX', 'D', 'Local', 'Institutional-heavy'], ['YP', 'Y', 'Local', 'Retail-heavy'], ['ZP', 'Z', 'Foreign', 'Mixed']];
const u = universe(6, 300), all = u.prices.IHSG.map((r: unknown[]) => r[0] as string);
/** the 60 broker days: the sessions before the last two (the price runs two sessions ahead of the broker data) */
const DAYS = all.slice(-62, -2), FIRST = DAYS[0], LAST = DAYS[59];
const broker = Object.fromEntries(DAYS.map((d: string, k: number) => [d, fakeRows(k + 1, d, STOCKS)]));
const pubOf = (finished_at: string, extra: Record<string, unknown> = {}) => ({ finished_at, ...u, actions: [], broker, brokers: CLASSES, ...extra });
const U = { security_types: ['stock'], price_min: null, adv20_min_idr: null };
const def = (test: unknown) => ({ universe: U, logic: 'all', conditions: [{ id: 'a', enabled: true, test }] });
let seq = 0;
const run = (port: number, test: unknown) => call(port, 'POST', '/v1/run', { schema_version: 1, client_order: { page: 'p', seq: ++seq }, definition: def(test), options: { exhaustive: true } }, auth(OWNER_A));

async function start(publication: any, env: Record<string, string> = {}) {
  const fake = await startFakeTerminal({ key: PROXY, publication });
  const app = createApp(configFor(fake.url, { SCREENER_THREADS: '1', ...env }), { pollMs: 3_600_000 });
  const port = await app.listen(0, '127.0.0.1');
  open.push({ app, fake });
  await app.refresher.tick();
  await app.refresher.tick();                    // a follow-up refresh of the broker days, when one is due
  assert.ok(app.state().current, 'snapshot loaded');
  return { app, fake, port };
}
/** flow.ts computeFlow the Terminal's way on the rows the fake published for a stock: flowRows of the rows as objects in
    the file's order, the stock's price dates inside the window as candles, its close and volume. */
function terminal(t: string, id: string, params: Record<string, unknown>, classification: Record<string, string> = {}) {
  const prices = (u.prices[t] as unknown[][]).filter(r => (r[0] as string) >= FIRST && (r[0] as string) <= LAST);
  const candles = prices.map(r => r[0] as string), at = new Map(candles.map((d, k) => [d, k]));
  const cp = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
  const rows = DAYS.flatMap((d: string) => (broker[d] as unknown[][]).filter(r => r[0] === t).sort((x, y) => cp(x[1] as string, y[1] as string) || cp(x[2] as string, y[2] as string) || cp(x[3] as string, y[3] as string))
    .map(r => ({ d, b: r[1] as string, i: r[2] as string, m: r[3] as string, bv: r[4] as number, sv: r[5] as number, bl: r[6] as number, sl: r[7] as number, bf: r[8] as number | null, sf: r[9] as number | null })));
  const ctx = { rows: flowRows(rows, candles.length, d => at.get(d) ?? -1), dates: candles, close: prices.map(r => r[4] as number), volume: prices.map(r => r[5] as number), insider: [], classification };
  return { out: computeFlow(id, ctx, params), candles, has: ctx.rows.has };
}

test('the window of K1 is the publisher\'s: 60 sessions, the core\'s design window for a baseline left out without a loaded one', () => {
  assert.equal(BROKER_DAY_SESSIONS, 60);
  assert.equal(FLOW_DESIGN_SESSIONS, BROKER_DAY_SESSIONS);
});

test('the catalog: the Terminal\'s flow indicators with their Terminal setup and the Screener\'s own flow entries, available on a complete window (FL31 and ksei_net need data not published); the Screener\'s versions marked; no other flow entry', async () => {
  const { port, app } = await start(pubOf('2026-10-27T13:03:23Z'));
  assert.deepEqual(app.state().current!.desc.data.broker_window, { first: FIRST, last: LAST, sessions: 60, complete: true });
  assert.equal(Object.keys(app.state().current!.desc.brokerClasses).length, CLASSES.length, 'the classification of the reference file brokers');
  const cat = (await call(port, 'GET', '/v1/catalog', undefined, auth())).body;
  // EXEC-TERMINAL-REFINE R9: the page's broker list carries each broker's class, the dot of its row in the picker
  assert.deepEqual((cat.data.brokers as { code: string; cls?: string }[]).map(b => [b.code, b.cls]), CLASSES.map(r => [r[0], r[3]]));
  const flows = (cat.metrics as any[]).filter(m => m.kind === 'flow' && m.flow);
  // derived (step 3 of 2026-11-23, the lab Flow dry run): every generated flow entry (screener-registry.json `flows`: 48
  // of the Terminal's indicators and the Screener's fnet and ksei_net today), so a new or lab Flow indicator changes no
  // pin here; each of them is in the worker's catalog and no other flow entry is
  const generated = (SCREENER_REGISTRY as { flows: { id: string }[] }).flows.map(f => f.id);
  assert.ok(generated.length >= 50, `${generated.length} generated flow entries`);
  assert.deepEqual(flows.map(m => m.id).sort(), [...generated].sort());
  assert.equal((cat.metrics as any[]).filter(m => m.kind === 'flow').length, generated.length, 'every flow entry is a generated one');
  // EXEC-TRADE-FLOW-IND: and the entries that read the trade flow (the registry's `needs`), this publication having no
  // `tradeflow` file
  const needy = (SCREENER_REGISTRY as { flows: { id: string; needs?: string }[] }).flows.filter(f => f.needs).map(f => f.id);
  assert.deepEqual(flows.filter(m => m.availability !== 'AVAILABLE').map(m => m.id).sort(), ['FL31', 'ksei_net', ...needy].sort());
  assert.deepEqual(flows.filter(m => m.flow.version === 'screener').map(m => m.id), ['FL18', 'FL19', 'FL20', 'FL23', 'FL44', 'FL45', 'fnet', 'ksei_net']);
  const fl23 = flows.find(m => m.id === 'FL23'), fl18 = flows.find(m => m.id === 'FL18');
  assert.deepEqual([fl23.flow.outputs.map((o: any) => o.key), fl23.flow.depth, fl18.flow.depth, fl18.flow.params.find((p: any) => p.key === 'anchor_sessions')],
    [['value', 'count'], 20, 21, { key: 'anchor_sessions', label: 'Anchor: sessions before the evaluated candle', kind: 'int', default: 20, min: 1, max: 59, text: fl18.flow.params.find((p: any) => p.key === 'anchor_sessions').text, condition: true, screener: true }]);
  const fl24 = flows.find(m => m.id === 'FL24'), fl37 = flows.find(m => m.id === 'FL37');
  // EXEC-FL-SD-REF: then the Reference line's tests (derived from its `ref` parameter, the generated entry's), the sessions
  // each line reads at the catalog's numbers for it, and the Standard deviation's look-back capped to the window (K1)
  const tests = (SCREENER_REGISTRY as { flows: { id: string; outputs: { key: string; kind: unknown; label?: string; ref?: unknown }[] }[] }).flows.find(f => f.id === 'FL24')!.outputs.filter(o => o.ref).map(({ key, kind, label, ref }) => ({ key, kind, label, ref }));
  assert.deepEqual(tests.map(o => o.key), ['value_above', 'value_below', 'value_out']);
  assert.deepEqual([fl24.label, fl24.unit, fl24.params, fl24.flow.default_output, fl24.flow.depth, fl24.flow.sessions, fl24.flow.outputs], ['Top Brokers · %', '%', [], 'value', 10, 60, [{ key: 'value', kind: 'K' }, ...tests]]);
  assert.deepEqual([fl24.flow.ref_depth, fl24.flow.params.find((p: any) => p.key === 'ref_sd_len').default, fl24.flow.params.find((p: any) => p.key === 'ref').default], [{ avg: 29, pctl: 49, sd: 60 }, 50, 'off']);
  assert.deepEqual([fl37.flow.params.find((p: any) => p.key === 'baseline').default, fl37.flow.depth], [40, 60], 'the built-in baseline capped to the window less its own (K1)');
  // the limit is published with its rule and examples before a user meets it (the gate rule)
  const limit = (cat.limits as any[]).find(l => l.name === 'broker_depth');
  assert.deepEqual([limit.value, limit.unit, limit.example_ok], [60, 'sessions', 'Top Brokers · % over 10 sessions with a percentile over 50 sessions (60 in all)']);
  // the eight bandar presets read the flow entries: available on the loaded window, with their counts computed
  for (const id of ['bigacc', 'fstreak', 'silent', 'freq', 'bavg', 'follow']) {
    const p = (cat.presets as any[]).find(x => x.id === id);
    assert.deepEqual([id, p.availability, typeof p.match_count], [id, 'AVAILABLE', 'number']);
  }
  for (const id of ['qflow', 'vacc']) assert.deepEqual([id, (cat.presets as any[]).find(x => x.id === id).unavailable_legs.every((l: string) => l === 'a' || l === 'b')], [id, true]);
});

test('a run reads each stock at its last candle with broker data, with the Terminal\'s value: FL24 at its defaults and FL34 on the reference file\'s classification', async () => {
  const { port } = await start(pubOf('2026-10-27T14:00:00Z'));
  const classification = Object.fromEntries(CLASSES.map(r => [r[0], r[3]]));
  for (const [id, cls] of [['FL24', {}], ['FL34', classification]] as const) {
    const r = await run(port, { kind: 'value', metric: { kind: 'flow', metric: id }, op: 'gt', value: -1e9 });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual([r.body.conditions[0].source, r.body.conditions[0].eval_date_basis], ['flow', 'flow_date']);
    let checked = 0;
    for (const t of STOCKS) {
      const T = terminal(t, id, flowDefaults(id), cls), k = T.candles.length - 1 - [...T.has].reverse().indexOf(1), want = T.out.value[k];
      const cell = r.body.rows.find((x: any) => x.ticker === t)?.cells[0];
      if (want === null) { assert.ok(!cell || cell.status !== 'pass', `${id} ${t}`); continue }
      assert.deepEqual([id, t, cell.status, cell.eval_date, cell.value], [id, t, 'pass', T.candles[k], round12(want)]);
      checked++;
    }
    assert.ok(checked >= 3, `${id}: ${checked} stocks compared`);
    assert.ok(r.body.rows.every((x: any) => x.cells[0].eval_date === LAST || x.cells[0].eval_date < LAST), 'never after the last broker day');
    assert.ok(r.body.rows.some((x: any) => x.cells[0].eval_date === LAST && x.last_bar_date > LAST), 'the price runs ahead');
  }
});

/** test rows (not published values) of the `tradeflow` file on these sessions: stocks T000 to T004, T005 without any */
const tradeRows = (days: string[]) => days.flatMap((d, k) => STOCKS.slice(0, 5).map((t, j) => {
  const up = (k + j) % 5 < 3, big = 4e9 + 1e7 * ((k * 7 + j * 13) % 31), small = 2e9 + 1e7 * ((k * 3 + j * 5) % 17);
  return [t, d, up ? big : small, up ? small : big, 5e4 + 100 * k, 4e4 + 90 * j, j === 4 && k % 9 === 0 ? null : 300 + k, 250 + j];      // T004: a count the source lacks every ninth day
}));
/** computeFlow the Terminal's way for a trade flow indicator: on the stock's whole price history (as the Terminal has it:
    the close before the file's first session is there, ERRORS M1404), the rows of the file on their candles */
function terminalTrade(flows: unknown[][], t: string, id: string, params: Record<string, unknown>) {
  const prices = u.prices[t] as unknown[][], candles = prices.map(r => r[0] as string), at = new Map(candles.map((d, k) => [d, k]));
  const mine = flows.filter(r => r[0] === t).map(r => ({ d: r[1] as string, bv: r[2] as number, sv: r[3] as number, bl: r[4] as number, sl: r[5] as number, bf: r[6] as number | null, sf: r[7] as number | null }));
  const ctx = { rows: flowRows([], candles.length, () => -1), dates: candles, close: prices.map(r => r[4] as number), volume: prices.map(r => r[5] as number), insider: [], classification: {},
    trade: tradeFlow(mine as never, candles.length, d => at.get(d) ?? -1) };
  return { out: computeFlow(id, ctx, params), candles, last: mine.length ? Math.max(...mine.map(r => at.get(r.d) ?? -1)) : -1 };
}
/** the settings the Screener computes at: the Terminal's defaults with the catalog's own (a baseline lowered to fit) */
const settingsOf = (cat: any, id: string) => ({ ...flowDefaults(id), ...Object.fromEntries(((cat.metrics as any[]).find(x => x.id === id).flow.params as { key: string; default: unknown }[]).map(q => [q.key, q.default])) });

test('EXEC-TRADE-FLOW-IND: the trade flow indicators read the file `tradeflow`: REQUIRES_DATA without it, and with it each stock\'s value is the Terminal\'s on the same sessions', async () => {
  const flows = tradeRows(DAYS);
  const IDS = (SCREENER_REGISTRY.flows as { id: string; needs?: string }[]).filter(f => f.needs === 'trade_flow').map(f => f.id);
  assert.ok(IDS.length >= 5, `the registry's trade flow entries: ${IDS.join(',')}`);
  // without the file: in the catalog with the reason, and a condition on one is refused, never run on empty values
  const bare = await start(pubOf('2026-10-27T14:30:00Z'));
  const catBare = (await call(bare.port, 'GET', '/v1/catalog', undefined, auth())).body;
  for (const id of IDS) {
    const m = (catBare.metrics as any[]).find(x => x.id === id);
    assert.deepEqual([id, m.availability], [id, 'REQUIRES_DATA']);
    assert.match(m.reason, /trade flow/i, id);
  }
  const refused = await run(bare.port, { kind: 'value', metric: { kind: 'flow', metric: IDS[0] }, op: 'gt', value: -1e9 });
  assert.equal(refused.status, 422, JSON.stringify(refused.body).slice(0, 300));
  // with the file
  const { port, app } = await start(pubOf('2026-10-27T14:40:00Z', { tradeflow: flows }));
  assert.deepEqual(app.state().current!.desc.trade!.dates, DAYS);
  const cat = (await call(port, 'GET', '/v1/catalog', undefined, auth())).body;
  for (const id of IDS) assert.deepEqual([id, (cat.metrics as any[]).find(x => x.id === id).availability], [id, 'AVAILABLE']);
  // a baseline lowered to fit the loaded window (K1: FL61's 60 sessions of baseline and 5 of sum do not fit 60 sessions)
  const fl61 = (cat.metrics as any[]).find(x => x.id === 'FL61');
  if (fl61) assert.ok(fl61.flow.params.find((q: any) => q.key === 'baseline').default + 5 <= 60 && fl61.flow.depth <= 60, 'FL61 fits the window');
  for (const id of IDS) {
    const r = await run(port, { kind: 'value', metric: { kind: 'flow', metric: id }, op: 'gt', value: -1e9 });
    assert.equal(r.status, 200, `${id}: ${JSON.stringify(r.body).slice(0, 400)}`);
    let checked = 0;
    for (const t of STOCKS) {
      const T = terminalTrade(flows, t, id, settingsOf(cat, id)), k = T.last, want = T.out.value[k];
      const cell = r.body.rows.find((x: any) => x.ticker === t)?.cells[0];
      if (want === null || want === undefined || Number.isNaN(want)) { assert.ok(!cell || cell.status !== 'pass', `${id} ${t}: no value, so no pass`); continue }
      assert.deepEqual([id, t, cell.status, cell.eval_date, cell.value], [id, t, 'pass', T.candles[k], round12(want)]);
      checked++;
    }
    assert.ok(checked >= 3, `${id}: ${checked} stocks compared`);
    // the stock the file does not hold has no value
    assert.ok(r.body.rows.every((x: any) => x.ticker !== 'T005'), `${id}: T005 has no trade flow`);
  }
});

test('ERRORS M1403: a condition is read at the last session of the data it reads: a trade flow file that ends before the broker data, or after it, gives the Terminal\'s value there, and the answers say its date', async () => {
  const IDS = (SCREENER_REGISTRY.flows as { id: string; needs?: string }[]).filter(f => f.needs === 'trade_flow').map(f => f.id);
  // behind: the file ends three sessions before the broker data; ahead: at the prices' last session, two after it
  for (const [name, days] of [['behind', DAYS.slice(0, -3)], ['ahead', all.slice(-60)]] as const) {
    const end = days[days.length - 1];
    // T001's own rows end two sessions earlier than the file: read there (a stock with broker rows but no trade flow on the last session)
    const flows = tradeRows([...days]).filter(r => r[0] !== 'T001' || (r[1] as string) <= days[days.length - 3]);
    const { port } = await start(pubOf(name === 'behind' ? '2026-10-27T14:50:00Z' : '2026-10-27T14:55:00Z', { tradeflow: flows }));
    const cat = (await call(port, 'GET', '/v1/catalog', undefined, auth())).body;
    assert.deepEqual([name, cat.data.trade_flow_through, cat.data.flow_through], [name, end, LAST]);
    for (const id of IDS) {
      const m = (cat.metrics as any[]).find(x => x.id === id);
      assert.deepEqual([id, m.availability, m.flow.needs, m.flow.sessions], [id, 'AVAILABLE', 'trade_flow', days.length], 'the sessions it holds are its own file\'s');
      const r = await run(port, { kind: 'value', metric: { kind: 'flow', metric: id }, op: 'gt', value: -1e9 });
      assert.equal(r.status, 200, `${id}: ${JSON.stringify(r.body).slice(0, 400)}`);
      let checked = 0;
      for (const t of STOCKS.slice(0, 5)) {
        const T = terminalTrade(flows, t, id, settingsOf(cat, id)), want = T.out.value[T.last], cell = r.body.rows.find((x: any) => x.ticker === t)?.cells[0];
        assert.equal(T.candles[T.last], t === 'T001' ? days[days.length - 3] : end);
        if (want === null || Number.isNaN(want)) { assert.ok(!cell || cell.status === 'na', `${name} ${id} ${t}`); continue }
        assert.deepEqual([name, id, t, cell.status, cell.eval_date, cell.value], [name, id, t, 'pass', T.candles[T.last], round12(want)]);
        checked++;
      }
      assert.ok(checked >= 2, `${name} ${id}: ${checked} stocks compared`);
      // a file that ends before the broker data is said once in the answer
      assert.deepEqual(r.body.warnings.filter((w: any) => w.code === 'FLOW_LAGGED').map((w: any) => w.details), name === 'behind' ? [{ data: 'trade_flow', through: end }] : []);
    }
    // a condition on the broker data is read where it always was, and says nothing of the trade flow
    const b = await run(port, { kind: 'value', metric: { kind: 'flow', metric: 'FL24' }, op: 'gt', value: -1e9 });
    assert.ok(b.body.rows.some((x: any) => x.cells[0].eval_date === LAST) && b.body.rows.every((x: any) => !(x.cells[0].eval_date > LAST)));
    assert.deepEqual(b.body.warnings.filter((w: any) => w.code === 'FLOW_LAGGED'), []);
    // one that reads both is read at the stock's last session that has both
    const both = (await Promise.all(['gt', 'lt'].map(op => run(port, { kind: 'state', lhs: { kind: 'flow', metric: 'FL24' }, op, rhs: { kind: 'flow', metric: IDS[0] } }))));
    for (const x of both) assert.equal(x.status, 200, JSON.stringify(x.body).slice(0, 300));
    assert.deepEqual([...new Set(both.flatMap(x => x.body.rows).filter((x: any) => x.ticker !== 'T001').map((x: any) => x.cells[0].eval_date))], [end < LAST ? end : LAST]);
  }
});

test('beyond the loaded window a flow condition is refused LIMIT_EXCEEDED broker_depth, naming both numbers and the window', async () => {
  const { port } = await start(pubOf('2026-10-27T15:00:00Z'));
  const pct = (length: number) => ({ kind: 'value', metric: { kind: 'transform', fn: 'percentile', of: { kind: 'flow', metric: 'FL24' }, args: { length } }, op: 'ge', value: 90 });
  assert.equal((await run(port, pct(40))).status, 200);
  const r = await run(port, pct(55));
  assert.equal(r.status, 422);
  assert.deepEqual([r.body.error.code, r.body.error.field, r.body.error.details], ['LIMIT_EXCEEDED', 'definition.conditions[0].test', { limit: 'broker_depth', allowed: 60, needed: 65 }]);
});

test('while the window is still loading, a flow condition is refused with FLOW_UNAVAILABLE and the catalog\'s words; the other conditions run', async () => {
  // the oldest day is indexed larger than one refresh may download: it waits, so the window stays incomplete
  const name = `broker-${FIRST}`;
  const { port, app } = await start(pubOf('2026-10-27T16:00:00Z', { files: { [name]: { bytes: 3_000_000 } } }), { SCREENER_MAX_REFRESH_BYTES: '2000000' });
  assert.deepEqual(app.state().current!.desc.data.broker_window, { first: DAYS[1], last: LAST, sessions: 59, complete: false });
  const cat = (await call(port, 'GET', '/v1/catalog', undefined, auth())).body, fl24 = (cat.metrics as any[]).find(m => m.id === 'FL24');
  assert.equal(fl24.availability, 'REQUIRES_DATA');
  assert.match(fl24.reason, /^The broker data is still loading \(59 sessions loaded so far\)/);
  const v = await call(port, 'POST', '/v1/validate', { schema_version: 1, definition: def({ kind: 'value', metric: { kind: 'flow', metric: 'FL24' }, op: 'gt', value: 0 }) }, auth(OWNER_A));
  assert.equal(v.status, 422);
  assert.deepEqual([v.body.error.code, v.body.error.details.availability, v.body.error.details.reason, v.body.error.details.reason_code], ['METRIC_UNAVAILABLE', 'REQUIRES_DATA', fl24.reason, 'FLOW_UNAVAILABLE']);
  const r = await run(port, { kind: 'value', metric: { kind: 'flow', metric: 'FL24' }, op: 'gt', value: 0 });
  assert.equal(r.body.error.code, 'METRIC_UNAVAILABLE');
  assert.equal((await run(port, { kind: 'value', op: 'lt', value: 101, metric: { kind: 'indicator', indicator: 'I13', params: {}, output: 'rsi' } })).status, 200);
});

test('EXEC-PRICE-DISTORTION D-5: a lots output is marked FLOW_BASIS_IN_LOOKBACK across an action whose lots are not on one basis (the actions file\'s basis), not across a `same` one, and across every one of an older file without the column (R2); a rupiah output never; the values unchanged', async () => {
  const EX = DAYS[50], share = { kind: 'value', metric: { kind: 'flow', metric: 'FL03', params: { window: 20 } }, op: 'gt', value: -1e9 };
  const rupiah = { kind: 'value', metric: { kind: 'flow', metric: 'FL25' }, op: 'gt', value: -1e9 };
  const cells = async (port: number, test: unknown) => {
    const r = await run(port, test);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    return Object.fromEntries((r.body.rows as any[]).map(x => [x.ticker, x.cells[0]]));
  };
  // T001 terms, T002 same (the publisher's statuses); T003 a cash dividend on the same date (not a share-count change)
  const withColumn = [['T001', EX, 'STOCK_SPLIT', 1, 2, null, null, 'terms'], ['T002', EX, 'STOCK_SPLIT', 1, 2, null, null, 'same'], ['T003', EX, 'DIVIDEND', null, null, 10, 'IDR', null]];
  const a = await start(pubOf('2026-10-27T17:00:00Z', { actions: withColumn }));
  assert.deepEqual(a.app.state().current!.desc.flowBasis, { T001: [EX] });
  const s = await cells(a.port, share), r = await cells(a.port, rupiah);
  assert.deepEqual([s.T001.remark, s.T001.remark_dates, s.T002.remark, s.T003.remark], ['FLOW_BASIS_IN_LOOKBACK', [EX], null, null]);
  assert.ok(Object.values(r).every((c: any) => c.remark === null), 'a rupiah output is never marked');
  // an older actions file without the column: the action the publisher did not measure is marked rather than passed over
  const old = await start(pubOf('2026-10-27T18:00:00Z', { actions: withColumn.map(x => x.slice(0, 7)) }));
  assert.deepEqual(old.app.state().current!.desc.flowBasis, { T001: [EX], T002: [EX] });
  const so = await cells(old.port, share);
  assert.deepEqual([so.T001.remark, so.T002.remark, so.T003.remark], ['FLOW_BASIS_IN_LOOKBACK', 'FLOW_BASIS_IN_LOOKBACK', null]);
  for (const t of ['T001', 'T002', 'T003']) assert.deepEqual([t, so[t].status, so[t].value], [t, s[t].status, s[t].value], 'the value, pass and fail never change');
});

test('check C1207 (B01): a broker step before the ex date (the actions file\'s basis_step) marks a lots output across the step, the `same` action itself not; an actions file without the column reads as before', async () => {
  const EX = DAYS[55], STEP = DAYS[45], share = { kind: 'value', metric: { kind: 'flow', metric: 'FL03', params: { window: 20 } }, op: 'gt', value: -1e9 };
  // T001: PBSA's case (the split `same` across its ex date, the lots before STEP on the old basis); T002: no step
  const rows = [['T001', EX, 'STOCK_SPLIT', 1, 2, null, null, 'same', STEP], ['T002', EX, 'STOCK_SPLIT', 1, 2, null, null, 'same', null]];
  const a = await start(pubOf('2026-10-27T19:00:00Z', { actions: rows }));
  assert.deepEqual(a.app.state().current!.desc.flowBasis, { T001: [STEP] });
  const r = await run(a.port, share);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const s = Object.fromEntries((r.body.rows as any[]).map(x => [x.ticker, x.cells[0]]));
  assert.deepEqual([s.T001.remark, s.T001.remark_dates, s.T002.remark], ['FLOW_BASIS_IN_LOOKBACK', [STEP], null]);
  const old = await start(pubOf('2026-10-27T20:00:00Z', { actions: rows.map(x => x.slice(0, 8)) }));
  assert.deepEqual(old.app.state().current!.desc.flowBasis, {});
});
