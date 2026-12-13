/* UD203 (the user 2026-12-11, ERRORS M656): each part of the worker (the Broker P&L, the Leaderboard) loads on the first
   request that names it, polls /state only while requests come (so Railway can put the idle service to sleep) and lets
   its days go after BROKER_PNL_IDLE_DROP_S without one. The clock is the test's (Deps.now). */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import zlib from 'node:zlib';
import { TerminalClient } from '../../backtest-worker/src/terminal.ts';
import { TerminalApi } from '../src/api.ts';
import { loadConfig } from '../src/config.ts';
import { closesOf } from '../src/data.ts';
import { Demand } from '../src/demand.ts';
import { createWorker } from '../src/server.ts';
import { KEY, call, captureLogs, configFor, envFor } from './helpers.ts';
import { fakeTerminal, makeMarket, publish } from './market.ts';
import type { Market, Published } from './market.ts';

const M = makeMarket({ stocks: 8, brokers: 6, sessions: 300, seed: 11, from: '2025-01-02' });
const H = { 'x-broker-pnl-worker-key': KEY };
const MIN = 60_000;

function lbPublished(m: Market): Record<string, Published> {
  const codes = [...new Set(m.sessions.flatMap(d => m.broker[d].map(r => r[1] as string)))].sort();
  const doc = { schema: 1, broker_date: m.as_of, price_date: m.as_of, stocks: { t: m.stocks }, history: 257,
    brokers: { code: codes, name: codes, type: codes.map(() => 'domestic'), cls: codes.map(() => 'inst') } };
  const body = zlib.gzipSync(Buffer.from(JSON.stringify(doc)));
  return { 'leaderboard-day': { body, sha256: crypto.createHash('sha256').update(body).digest('hex'), bytes: body.byteLength, rows: m.stocks.length, as_of: m.as_of } };
}
async function start(over: Record<string, string> = {}) {
  const clock = { t: 1_000_000 };
  const state = { finished_at: '2026-12-11T10:00:00Z', ...publish(M), leaderboard: lbPublished(M) };
  const term = fakeTerminal(state);
  const config = configFor(term.base, over);
  const api = new TerminalApi({ url: term.base, proxyKey: config.terminal.proxyKey, retries: 0, retryBaseMs: 1, timeoutMs: 5000, maxBytes: config.limits.max_inflated_bytes, fileOrigin: 'https://bucket.test', fetch: term.fetch });
  const client = new TerminalClient({ ...config.terminal, fetch: term.fetch });
  const w = createWorker({ config, api, client, refresh: false, now: () => clock.t,
    closes: async f => closesOf((await client.file({ url: f.url, sha256: f.sha256, bytes: f.bytes }, 'The price file', 'price')).doc) });
  await new Promise<void>(r => w.server.listen(0, '127.0.0.1', () => r()));
  return { w, base: `http://127.0.0.1:${(w.server.address() as AddressInfo).port}`, term, clock };
}
/** until the condition holds (a load runs in the background after a touch) */
async function until(f: () => boolean, ms = 5000): Promise<void> {
  const t0 = Date.now();
  while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out'); await new Promise(r => setTimeout(r, 10)) }
}
const stateCalls = (term: ReturnType<typeof fakeTerminal>) => term.calls.filter(c => c.path.endsWith('/state')).length;

test('Demand: a lazy part polls only while asked for and lets go only after its idle time, its poll paused', () => {
  const c = { t: 0 }, d = new Demand(5 * MIN, 15 * MIN, () => c.t);
  assert.equal(d.lazy, true); assert.equal(d.active(), false); assert.equal(d.expired(), false); assert.equal(d.idleFor(), null);
  c.t = 1000; assert.equal(d.touch(), true); assert.equal(d.touch(), false); assert.equal(d.active(), true);
  c.t += 5 * MIN - 1; assert.equal(d.active(), true);
  c.t += 1; assert.equal(d.active(), false); assert.equal(d.expired(), false);
  c.t = 1000 + 15 * MIN; assert.equal(d.expired(), true); assert.equal(d.idleFor(), 900);
  assert.equal(d.touch(), true);                                 // a paused part resumes with one poll at once
  // idle 0: the behaviour before UD203 (always polls, never lets go)
  const always = new Demand(0, 15 * MIN, () => c.t);
  assert.equal(always.lazy, false); assert.equal(always.active(), true); always.touch(); c.t += 60 * MIN; assert.equal(always.expired(), false);
});

test('the configuration: idle times optional, the drop at least the poll pause', () => {
  const env = envFor('http://terminal.test');
  assert.equal(loadConfig(env).limits.idle_poll_s, 300); assert.equal(loadConfig(env).limits.idle_drop_s, 900);
  assert.equal(loadConfig({ ...env, BROKER_PNL_IDLE_POLL_S: '0' }).limits.idle_poll_s, 0);
  assert.equal(loadConfig({ ...env, BROKER_PNL_IDLE_DROP_S: '0' }).limits.idle_drop_s, 0);
  assert.throws(() => loadConfig({ ...env, BROKER_PNL_IDLE_POLL_S: '600', BROKER_PNL_IDLE_DROP_S: '300' }), /BROKER_PNL_IDLE_DROP_S must be 0 or at least BROKER_PNL_IDLE_POLL_S/);
  assert.throws(() => loadConfig({ ...env, BROKER_PNL_IDLE_POLL_S: '-1' }), /BROKER_PNL_IDLE_POLL_S must be a whole number/);
});

test('a part loads only when a page asks for it: ready at once, nothing read, then each part on its own request', async () => {
  const { w, base, term } = await start();
  try {
    w.refresher.start(); w.leaderboard.start();                  // start() reads nothing while no page asked
    const ready = await call(base, 'GET', '/ready', undefined, {});
    assert.equal(ready.status, 200); assert.deepEqual(ready.body, { ready: true, broker_pnl: 'idle', leaderboard: 'idle' });
    assert.equal(term.calls.length, 0);
    const health = (await call(base, 'GET', '/health', undefined, {})).body;
    assert.equal(health.phase, 'idle'); assert.equal(health.leaderboard.phase, 'idle'); assert.equal(health.demand.lazy, true);
    // the warm call: keyed, its part named, answered at once without waiting for the load
    assert.equal((await call(base, 'POST', '/v1/warm', { part: 'broker_pnl' }, {})).status, 401);
    for (const bad of [{}, { part: 'x' }, { part: 'broker_pnl', more: 1 }, []]) {
      const r = await call(base, 'POST', '/v1/warm', bad, H);
      assert.equal(r.status, 400); assert.deepEqual(r.body.fields.map((f: any) => f.field), ['part']);
    }
    const warm = await call(base, 'POST', '/v1/warm', { part: 'broker_pnl' }, H);
    assert.equal(warm.status, 200); assert.equal(warm.body.part, 'broker_pnl'); assert.equal(warm.body.phase, 'loading'); assert.equal(warm.body.ready, false);
    // a request while it loads: 503 broker_pnl_not_ready with its wait (edge-bff: WARMING, the page asks again)
    const early = await call(base, 'POST', '/v1/aggregate', { period: '3M' }, H);
    if (early.status === 503) { assert.equal(early.body.error, 'broker_pnl_not_ready'); assert.equal(early.body.retry_after_s, 5); assert.equal(early.headers.get('retry-after'), '5') }
    await until(() => !!w.refresher.held);
    assert.equal((await call(base, 'POST', '/v1/aggregate', { period: '3M' }, H)).status, 200);
    // the Leaderboard read nothing: its page did not ask
    assert.equal(w.leaderboard.held, null); assert.equal(w.leaderboard.phase, 'idle');
    assert.equal(term.calls.some(c => c.path.endsWith('/leaderboard')), false);
    const lb = await call(base, 'POST', '/v1/leaderboard/group', { group: 'f|all|||all' }, H);
    assert.equal(lb.status, 503); assert.equal(lb.body.error, 'leaderboard_not_ready'); assert.equal(lb.body.retry_after_s, 5);
    await until(() => !!w.leaderboard.held);
    assert.equal((await call(base, 'POST', '/v1/leaderboard/group', { group: 'f|all|||all' }, H)).status, 200);
  } finally { await w.close() }
});

test('an idle part stops polling (no outbound call, so the service can sleep), resumes on a request and lets its days go', async () => {
  const logs = captureLogs();
  const { w, base, term, clock } = await start();
  try {
    await call(base, 'POST', '/v1/warm', { part: 'broker_pnl' }, H);
    await until(() => !!w.refresher.held);
    clock.t += 4 * MIN;
    let n = stateCalls(term);
    w.refresher.poll(); await until(() => stateCalls(term) === n + 1);   // asked within the last 5 minutes: it polls
    clock.t += 2 * MIN;                                             // 6 minutes without a request
    n = stateCalls(term);
    w.refresher.poll(); w.refresher.poll(); w.leaderboard.poll();
    await new Promise(r => setTimeout(r, 50));
    assert.equal(stateCalls(term), n, 'a paused part sends nothing');
    assert.equal(logs.events('broker_pnl_poll_paused').length, 1);
    assert.equal(w.refresher.held !== null, true, 'held until BROKER_PNL_IDLE_DROP_S');
    // a request resumes the poll at once, served from the snapshot held
    n = stateCalls(term);
    const r = await call(base, 'POST', '/v1/aggregate', { period: '3M' }, H);
    assert.equal(r.status, 200);
    await until(() => stateCalls(term) === n + 1);
    assert.equal(logs.events('broker_pnl_poll_resumed').length, 1);
    // 15 minutes without a request: the days go; the next request loads them again
    clock.t += 15 * MIN;
    w.refresher.poll();
    assert.equal(w.refresher.held, null); assert.equal(w.refresher.phase, 'idle');
    const released = logs.events('broker_pnl_released');
    assert.equal(released.length, 1); assert.ok(released[0].memory_bytes > 0); assert.equal(released[0].idle_s, 900);
    const again = await call(base, 'POST', '/v1/aggregate', { period: '3M' }, H);
    assert.equal(again.status, 503); assert.equal(again.body.error, 'broker_pnl_not_ready');
    assert.match(again.body.message, /\(loading\)/);
    await until(() => !!w.refresher.held);
    assert.equal((await call(base, 'POST', '/v1/aggregate', { period: '3M' }, H)).status, 200);
  } finally { await w.close() }
});

test('BROKER_PNL_IDLE_POLL_S 0 keeps the behaviour before UD203: both parts load at start and never let go', async () => {
  const { w, clock } = await start({ BROKER_PNL_IDLE_POLL_S: '0' });
  try {
    assert.equal(w.refresher.phase, 'loading'); assert.equal(w.leaderboard.phase, 'loading');
    w.refresher.start(); w.leaderboard.start();
    await until(() => !!w.refresher.held && !!w.leaderboard.held);
    clock.t += 60 * MIN;
    w.refresher.poll(); w.leaderboard.poll();
    assert.notEqual(w.refresher.held, null); assert.notEqual(w.leaderboard.held, null);
  } finally { await w.close() }
});
