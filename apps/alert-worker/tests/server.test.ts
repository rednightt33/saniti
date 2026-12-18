/* EXEC-TERMINAL-ALERTS A5: the private HTTP API (server.ts, CONTRACT.md section 5): the key on every route but /health,
   /v1/validate answering a refusal as 200 {ok: false} naming the field (edge-bff turns it into its 422), the normalized
   conditions without geometry, /v1/exchange's checks, and the configuration's refusals naming the variable only. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { loadConfig } from '../src/config.ts';
import { KEY_HEADER, makeServer } from '../src/server.ts';
import { Sites } from '../src/sites.ts';

const KEY = 'k'.repeat(40);
async function withServer(fn: (url: string) => Promise<void>) {
  const s = makeServer({ workerKey: KEY, maxRequestBytes: 4096 }, new Sites(), null, false);
  await new Promise<void>(r => s.listen(0, '127.0.0.1', r));
  try { await fn(`http://127.0.0.1:${(s.address() as AddressInfo).port}`) } finally { s.close() }
}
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
  assert.deepEqual(ok, { ok: true, reads_flow: false, conditions: [{ kind: 'drawing', subject: { kind: 'price', field: 'close' }, op: 'crosses', drawing: { set_id: 'chart', drawing_id: 'h' } }] });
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
  assert.deepEqual([c.port, c.evalSeconds, c.redisUrl], [8080, 15, null]);
  for (const [k, v, words] of [['ALERT_WORKER_KEY', 'short', /ALERT_WORKER_KEY/], ['TERMINAL_URL', 'http://u:p@host', /TERMINAL_URL/], ['LIVE_REDIS_URL', 'http://x', /LIVE_REDIS_URL/], ['ALERT_EVAL_SECONDS', '1', /ALERT_EVAL_SECONDS/]] as const) {
    assert.throws(() => loadConfig({ ...env, [k]: v }), (e: Error) => words.test(e.message) && !e.message.includes(v));
  }
});
