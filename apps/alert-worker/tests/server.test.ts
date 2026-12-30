/* EXEC-TERMINAL-ALERTS A5: the private HTTP API (server.ts, CONTRACT.md section 5): the key on every route but /health,
   /v1/validate answering a refusal as 200 {ok: false} naming the field (edge-bff turns it into its 422), the normalized
   conditions without geometry, /v1/exchange's checks, and the configuration's refusals naming the variable only.
   EXEC-ALERT-LINE-GAP step 7: /health's readings in a row over ALERT_CYCLE_BUDGET_MS (CycleBudget), each reading counted
   once, the fields it had before unchanged. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { loadConfig } from '../src/config.ts';
import type { CycleReport, Evaluator } from '../src/loop.ts';
import { CycleBudget, KEY_HEADER, makeServer } from '../src/server.ts';
import { Sites } from '../src/sites.ts';

const KEY = 'k'.repeat(40);
async function withServer(fn: (url: string) => Promise<void>, ev: Evaluator | null = null, budget: CycleBudget | null = null) {
  const s = makeServer({ workerKey: KEY, maxRequestBytes: 4096 }, new Sites(), ev, false, budget);
  await new Promise<void>(r => s.listen(0, '127.0.0.1', r));
  try { await fn(`http://127.0.0.1:${(s.address() as AddressInfo).port}`) } finally { s.close() }
}
const reading = (ms: number, alerts = 10000): CycleReport => ({ alerts, pairs: 800, read: 0, firings: 0, failed: 0, ms });
const post = (url: string, body: unknown, key: string | null = KEY) => fetch(url, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', ...(key ? { [KEY_HEADER]: key } : {}) } });

test('the key: /health is open, every other route answers 401 without it', async () => withServer(async url => {
  assert.equal((await fetch(url + '/health')).status, 200);
  assert.equal((await post(url + '/v1/validate', {}, null)).status, 401);
  assert.equal((await post(url + '/v1/validate', {}, 'x'.repeat(40))).status, 401);
  assert.equal((await post(url + '/v1/exchange', {}, null)).status, 401);
}));

test('/v1/validate: normalized conditions, or a refusal as ok false naming the field', async () => withServer(async url => {
  const geometry = { id: 'h', type: 'horizontal-line', points: [{ time: '2026-12-01', price: 100 }] };
  const ok = await (await post(url + '/v1/validate', { ticker: 'BBCA', timeframe: '1D', conditions: [
    { kind: 'drawing', subject: { kind: 'price', field: 'close' }, op: 'crosses', drawing: { set_id: 'chart', drawing_id: 'h' }, geometry }] })).json();
  assert.deepEqual(ok, { ok: true, reads_flow: false, reads_bars: true, reads_contract: false, line_gap: false, conditions: [{ kind: 'drawing', subject: { kind: 'price', field: 'close' }, op: 'crosses', drawing: { set_id: 'chart', drawing_id: 'h' } }] });
  const no = await post(url + '/v1/validate', { ticker: 'BBCA', timeframe: '1D', conditions: [
    { kind: 'drawing', subject: { kind: 'price', field: 'close' }, op: 'inside', drawing: { set_id: 'chart', drawing_id: 'h' }, geometry }] });
  assert.equal(no.status, 200);
  const body = await no.json();
  assert.deepEqual([body.ok, body.error.field, body.error.details.allowed[0]], [false, 'conditions[0].op', 'crosses']);
  assert.equal((await (await post(url + '/v1/validate', { ticker: 'bbca', timeframe: '1D', conditions: [] })).json()).error.field, 'ticker');
  assert.equal((await (await post(url + '/v1/validate', { ticker: 'BBCA', timeframe: '2D', conditions: [] })).json()).error.field, 'timeframe');
}));

test('/v1/exchange: its body checked; resend without a feed; a body over the limit refused', async () => withServer(async url => {
  assert.deepEqual(await (await post(url + '/v1/exchange', { site: 'beta', version: 'v', alerts: null, acks: [] })).json(), { firings: [], states: {}, resend: true });
  const bad = await post(url + '/v1/exchange', { site: 'prod', version: 'v', alerts: null, acks: [] });
  assert.deepEqual([bad.status, (await bad.json()).error.field], [422, 'site']);
  assert.equal((await post(url + '/v1/exchange', { site: 'beta', version: 'v', alerts: {}, acks: [] })).status, 422);
  assert.equal((await post(url + '/v1/exchange', { site: 'beta', version: 'v', alerts: [], acks: [1] })).status, 422);
  assert.equal((await post(url + '/v1/exchange', { site: 'beta', version: 'v', alerts: [], acks: ['x'.repeat(5000)] })).status, 413);
}));

test('the configuration names the variable, never its value', () => {
  const env = { ALERT_WORKER_KEY: KEY, TERMINAL_URL: 'http://terminal-api.railway.internal:8080', TERMINAL_PROXY_KEY: 'p'.repeat(40), ALERT_FILE_ORIGIN: 'https://*.example.com' };
  const c = loadConfig(env);
  assert.deepEqual([c.port, c.evalSeconds, c.redisUrl, c.cycleBudgetMs], [8080, 15, null, 5000]);
  assert.equal(loadConfig({ ...env, ALERT_CYCLE_BUDGET_MS: '7500' }).cycleBudgetMs, 7500);
  for (const [k, v, words] of [['ALERT_WORKER_KEY', 'short', /ALERT_WORKER_KEY/], ['TERMINAL_URL', 'http://u:p@host', /TERMINAL_URL/], ['LIVE_REDIS_URL', 'http://x', /LIVE_REDIS_URL/], ['ALERT_EVAL_SECONDS', '1', /ALERT_EVAL_SECONDS/],
    ['ALERT_CYCLE_BUDGET_MS', '99', /ALERT_CYCLE_BUDGET_MS/], ['ALERT_CYCLE_BUDGET_MS', '300001', /ALERT_CYCLE_BUDGET_MS/], ['ALERT_CYCLE_BUDGET_MS', '5s', /ALERT_CYCLE_BUDGET_MS/]] as const) {
    assert.throws(() => loadConfig({ ...env, [k]: v }), (e: Error) => words.test(e.message) && !e.message.includes(v));
  }
});

test('CycleBudget: the readings in a row over the budget, each counted once, the run\'s start, back to 0 within it', () => {
  const b = new CycleBudget(5000);
  assert.deepEqual([b.slow, b.since], [0, null]);
  assert.equal(b.observe(null, null), null);                                   // no reading yet
  assert.equal(b.observe(reading(3300), 1_000_000), null);                     // within: nothing to say
  assert.equal(b.observe(reading(6200), 1_020_000), 'slow');                   // the first over
  assert.deepEqual([b.slow, b.since], [1, 1_020_000 - 6200]);                  // the run began when that reading began
  assert.equal(b.observe(reading(6200), 1_020_000), null);                     // the same reading again (a tick that found
  assert.equal(b.slow, 1);                                                     // the next still running, or /health)
  assert.equal(b.observe(reading(5001), 1_040_000), null);
  assert.equal(b.observe(reading(27000), 1_070_000), null);
  assert.deepEqual([b.slow, b.since], [3, 1_020_000 - 6200]);                  // the start stays the first reading's
  assert.equal(b.observe(reading(5000), 1_090_000), 'back');                   // at the budget is within it
  assert.deepEqual([b.slow, b.since], [0, null]);
  assert.equal(b.observe(reading(4000), 1_110_000), null);
});

test('/health: the budget, the readings in a row over it and since when, beside the fields it had before', async () => {
  const ev = { last: null, lastAt: null } as unknown as { last: CycleReport | null; lastAt: number | null };
  const budget = new CycleBudget(5000);
  await withServer(async url => {
    const read = async () => (await fetch(url + '/health')).json();
    let h = await read();
    for (const k of ['ok', 'live', 'live_source', 'sites', 'last_cycle', 'last_cycle_at']) assert.ok(k in h, k);   // unchanged
    assert.deepEqual([h.cycle_budget_ms, h.slow_cycles, h.slow_since, h.last_cycle], [5000, 0, null, null]);
    // check round r2 L-01, L-04: the live source's backoff and the newest live bar it held
    assert.deepEqual(Object.keys(h.live_source), ['ok_at', 'failed_at', 'failing', 'down_until', 'newest_bar_at']);
    // r2 L-05, L-02, L-06: the files' source, a reading still running, the waiting firings dropped
    assert.deepEqual(Object.keys(h.files_source), ['ok_at', 'failed_at', 'failing', 'down_until']);
    assert.deepEqual([h.cycle_running_ms, h.pending_dropped], [null, 0]);
    const t0 = Date.parse('2026-12-18T03:14:00.000Z');
    for (const [k, ms] of [[0, 6200], [1, 26000], [2, 7100]]) {               // three readings over, one /health each
      ev.last = reading(ms); ev.lastAt = t0 + k * 30_000;
      h = await read();
    }
    assert.deepEqual([h.slow_cycles, h.slow_since, h.last_cycle.ms, h.last_cycle.alerts, h.last_cycle_at],
      [3, new Date(t0 - 6200).toISOString(), 7100, 10000, new Date(t0 + 60_000).toISOString()]);
    assert.equal((await read()).slow_cycles, 3);                                // read again: the same reading, not a 4th
    ev.last = reading(3400); ev.lastAt = t0 + 90_000;
    h = await read();
    assert.deepEqual([h.slow_cycles, h.slow_since], [0, null]);
  }, ev as unknown as Evaluator, budget);
  await withServer(async url => {                                               // no budget held: not measured, never 0
    const h = await (await fetch(url + '/health')).json();
    assert.deepEqual([h.cycle_budget_ms, h.slow_cycles, h.slow_since], [null, null, null]);
  });
});

test('r2 L-02: a reading still running shows in /health with its age, so a hang is seen while it lasts', async () => {
  const ev = { last: null, lastAt: null, startedAt: Date.now() - 42_000 } as unknown as Evaluator;
  await withServer(async url => {
    const h = await (await fetch(url + '/health')).json();
    assert.ok(h.cycle_running_ms >= 42_000 && h.cycle_running_ms < 60_000, String(h.cycle_running_ms));
  }, ev);
});

test('r2 L-06: waiting firings past one answer are flagged `more`; past PENDING_MAX they are counted, never dropped unseen', async () => {
  const { PENDING_MAX, FIRINGS_PER_ANSWER } = await import('../src/sites.ts');
  const sites = new Sites();
  sites.exchange('beta', 'v1', [{ alert_id: 'a_00000000000000000001', ticker: 'BBCA', timeframe: '1D', trigger: 'bar', state: null,
    conditions: [{ kind: 'test', test: { kind: 'state', lhs: { kind: 'price', field: 'close' }, op: 'gt', rhs: { value: 1 } } }] }], []);
  const fire = (n: number, from = 0) => Array.from({ length: n }, (_, i) => ({ firing_id: `f${from + i}`, alert_id: 'a_00000000000000000001' }) as never);
  sites.record('beta', 'a_00000000000000000001', fire(FIRINGS_PER_ANSWER + 1), null as never);
  let out = sites.exchange('beta', 'v1', null, []);
  assert.deepEqual([out.firings.length, out.more], [FIRINGS_PER_ANSWER, true]);
  out = sites.exchange('beta', 'v1', null, out.firings.map(f => (f as { firing_id: string }).firing_id));
  assert.deepEqual([out.firings.length, out.more], [1, false]);
  sites.record('beta', 'a_00000000000000000001', fire(PENDING_MAX + 3, 10_000), null as never);
  assert.equal(sites.dropped, 4);
});
