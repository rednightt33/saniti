/* The pattern-worker's service (src/server.ts) on the screener-worker's fake terminal-api: /health and /ready before and
   after the first publication; every other route behind x-pattern-worker-key; the publication loaded with the bars only
   (no series pre-warmed, no broker day, no optional file, no broker or stock-list reference read: the Screener's work is
   not done here, CP55 B); a publication whose daily files are the same advances (the intraday files and the data
   versions follow it, no rebuild); the data version rule (patterns.ts dataVersion) on fixed vectors that edge-bff's
   tests hold too (tests/test_pattern_scan.py), so both sides derive the same version from one /state. */
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createApp } from '../src/server.ts';
import type { WorkerApp } from '../src/server.ts';
import { dataVersion } from '../src/patterns.ts';
import { ENGINE_VERSION } from '../src/version.ts';
import { ENGINE_VERSION as CP_ENGINE } from '../../edge-bff/chartpatterns/src/index.ts';
import { brokerRowsOf, intradayDoc, startFakeTerminal, universe } from '../../screener-worker/tests/fake-terminal.mjs';
import { KEY, PROXY, auth, call, captureLogs, configFor, until } from './helpers.ts';

const logs = captureLogs();
const apps: { app: WorkerApp; fake: { close(): Promise<void> } }[] = [];
after(async () => { for (const o of apps) { await o.app.close(); await o.fake.close() } });

function publication(extra: Record<string, unknown> = {}) {
  const u = universe(4, 120);
  const tickers = Object.keys(u.prices).filter(t => t !== 'IHSG');
  return { finished_at: '2026-10-27T13:03:23Z', ...u, actions: [],
    // what the Screener reads and this worker must not: broker days, the brokers and stock-list references, the mcap file
    broker: { '2026-10-27': brokerRowsOf(1, '2026-10-27', tickers), '2026-10-26': brokerRowsOf(2, '2026-10-26', tickers) },
    brokers: [['AK', 'A', 'Lokal', 'Retail']], mcap: tickers.map(t => [t, 1e12, 40]),
    stockLists: [['idx:LQ45', 'INDEX', 'LQ45', 'LQ45', null, '2026-10-27', tickers.slice(0, 2)]], ...extra };
}
async function start(pub: Record<string, unknown>) {
  const fake = await startFakeTerminal({ key: PROXY, publication: pub });
  const app = createApp(configFor(fake.url), { pollMs: 3_600_000 });
  const port = await app.listen(0, '127.0.0.1');
  apps.push({ app, fake });
  return { app, port, fake };
}

test('the data version rule: sha256 of "<tf>|<price sha256>|<intraday sha256>", 32 hex (the vectors edge-bff holds too)', () => {
  assert.equal(dataVersion('1D', 'a'.repeat(64), null), '12b01414f0590d7c939fccde09a75100');
  assert.equal(dataVersion('4h', 'a'.repeat(64), 'b'.repeat(64)), 'a3fa1e1e96375ba5a6370b6d5365cf6b');
  assert.equal(dataVersion('1h', 'a'.repeat(64), 'c'.repeat(64)), 'c601b85dba1ceb9c3102bc29f42e19ce');
  assert.equal(dataVersion('15m', 'a'.repeat(64), 'd'.repeat(64)), '0f783efa0a6d55c407c989a49d72e24c');
});

test('/health and /ready need no key; /ready is 503 with Retry-After until the publication is loaded, then 200', async () => {
  const w = await start(publication());
  const r0 = await call(w.port, 'GET', '/ready');
  assert.equal(r0.status, 503); assert.equal(r0.headers['retry-after'], '5'); assert.equal(r0.body.error.code, 'SCREENER_NOT_READY');
  const h0 = await call(w.port, 'GET', '/health');
  assert.equal(h0.status, 200); assert.equal(h0.body.refresh, 'loading'); assert.equal(h0.body.data_versions, null);
  // a keyed route before the publication: not ready, with the wait
  const early = await call(w.port, 'POST', '/v1/patterns', { timeframes: ['1D'], profile: 'strict' }, auth());
  assert.deepEqual([early.status, early.body.error.code, early.headers['retry-after']], [503, 'SCREENER_NOT_READY', '5']);
  await w.app.refresher.tick();
  assert.equal((await call(w.port, 'GET', '/ready')).status, 200);
  const h = (await call(w.port, 'GET', '/health')).body, cur = w.app.state().current!;
  assert.equal(h.refresh, 'ready'); assert.equal(h.published_at, '2026-10-27T13:03:23Z');
  assert.deepEqual(h.versions, { pattern_engine: ENGINE_VERSION, chart_patterns: CP_ENGINE, price_data: cur.price_data });
  assert.deepEqual(h.data_versions, { '1D': dataVersion('1D', cur.files.price, null) });
  assert.deepEqual(h.scans, { held: 0, running: 0, slots: 2 });
  assert.ok(!JSON.stringify(h).includes(KEY));
  // the key on every other route; the method, an unknown route, a body past PATTERN_MAX_REQUEST_BYTES
  for (const [m, p] of [['POST', '/v1/patterns'], ['GET', '/v1/patterns/' + '0'.repeat(32)]]) {
    assert.equal((await call(w.port, m, p, m === 'POST' ? {} : undefined)).status, 401, p);
    assert.equal((await call(w.port, m, p, m === 'POST' ? {} : undefined, { 'x-pattern-worker-key': 'x'.repeat(40) })).status, 401, p);
  }
  assert.equal((await call(w.port, 'GET', '/v1/catalog', undefined, auth())).status, 404, 'no Screener route here');
  assert.equal((await call(w.port, 'GET', '/v1/run', undefined, auth())).status, 404);
  assert.equal((await call(w.port, 'POST', '/health')).status, 405);
  const big = await call(w.port, 'POST', '/v1/patterns', 'x'.repeat(5000), auth());
  assert.deepEqual([big.status, big.body.error.code], [413, 'REQUEST_TOO_LARGE']);
  assert.ok(logs.events('http').every(l => !JSON.stringify(l).includes(KEY)), 'no key in a log line');
});

test('the publication is loaded with the bars only: no series pre-warmed, no broker day, no optional file, no reference but the tickers', async () => {
  const w = await start(publication());
  await w.app.refresher.tick();
  const d = w.app.state().current!.desc;
  assert.equal(d.series.length, 0, 'nothing pinned');
  assert.equal(d.tails.length, 1, 'the tails are empty (a buffer of one cell)');
  assert.equal(d.broker.days.length, 0, 'no broker day');
  assert.ok(d.rows.length >= 4 && d.rows.every(r => r.adv20_idr !== undefined && r.cap === null), 'the universe rows, without the market cap');
  const paths = w.fake.requests.map((r: { path: string }) => r.path);
  assert.ok(!paths.some((p: string) => /reference\/(brokers|stock_lists)$/.test(p)), paths.filter((p: string) => p.includes('reference')).join(', '));
  const granted = w.fake.requests.filter((r: { path: string }) => r.path.endsWith('/xsection')).flatMap((r: { body: string }) => JSON.parse(r.body).names);
  assert.deepEqual(granted.sort(), ['actions', 'price']);
  assert.ok(paths.some((p: string) => p.endsWith('/reference/tickers')), 'the names and sectors');
  const refresh = logs.events('refresh').at(-1)!;
  assert.equal(refresh.files, 2);
  assert.deepEqual(refresh.data_versions, { '1D': dataVersion('1D', w.app.state().current!.files.price, null) });
});

test('a publication with the same daily files advances: no rebuild, the intraday files and the data versions follow it', async () => {
  const pub = publication();
  const w = await start(pub);
  await w.app.refresher.tick();
  const before = w.app.state().current!, sid = before.sid;
  const next = { ...pub, finished_at: '2026-10-27T14:03:23Z', intraday: { '4h': intradayDoc(pub.prices as Record<string, unknown[][]>, '4h', { sessions: 20, per: 2, minutes: 240 }) } };
  const st = w.fake.publish(next).state;
  await w.app.refresher.tick();
  const cur = w.app.state().current!;
  assert.equal(cur.sid, sid, 'the same snapshot');
  assert.equal(cur.finished_at, '2026-10-27T14:03:23Z');
  assert.deepEqual(Object.keys(cur.intraday), ['4h']);
  const h = (await call(w.port, 'GET', '/health')).body;
  assert.deepEqual(h.data_versions, { '1D': dataVersion('1D', st.xsection.price.sha256, null), '4h': dataVersion('4h', st.xsection.price.sha256, st.xsection['intraday-4h'].sha256) });
  assert.ok(logs.events('advance').some(l => l.published_at === '2026-10-27T14:03:23Z'));
  // the 4h scan runs on its frame, named by its data version
  const first = await call(w.port, 'POST', '/v1/patterns', { timeframes: ['4h'], profile: 'strict' }, auth());
  let last = first;
  await until(async () => (last = await call(w.port, 'GET', `/v1/patterns/${first.body.key}`, undefined, auth())).status === 200);
  assert.equal(last.body.result.timeframes['4h'].data_version, h.data_versions['4h']);
});

test('an idle worker pauses its /state poll and a keyed request resumes it (Railway can put it to sleep)', async () => {
  const fake = await startFakeTerminal({ key: PROXY, publication: publication() });
  const app = createApp(configFor(fake.url), { pollMs: 3_600_000, idlePollS: 0.05 as never });
  const port = await app.listen(0, '127.0.0.1');
  apps.push({ app, fake });
  await app.refresher.tick();
  await new Promise(r => setTimeout(r, 120));
  const n = fake.requests.filter((r: { path: string }) => r.path.endsWith('/state')).length;
  await app.refresher.tick();
  assert.equal(fake.requests.filter((r: { path: string }) => r.path.endsWith('/state')).length, n, 'paused: no poll');
  assert.ok(logs.events('refresh_poll_paused').length >= 1);
  // any keyed request resumes it (server.ts route: refresher.touch() before the routes); a key no scan has answers 404
  assert.equal((await call(port, 'GET', '/v1/patterns/' + '0'.repeat(32), undefined, auth())).status, 404);
  await until(() => fake.requests.filter((r: { path: string }) => r.path.endsWith('/state')).length > n);
  assert.ok(logs.events('refresh_poll_resumed').length >= 1);
});
