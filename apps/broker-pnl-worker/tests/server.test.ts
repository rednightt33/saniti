/* The worker end to end over HTTP, with terminal-api and the bucket faked (tests/market.ts fakeTerminal: publisher-format
   files of a synthetic market): readiness, the key and the owner tag, the aggregate and Custom answers in terminal-api's
   shapes, the caches, a shared computation, old days read on demand, the refusals (each names its cause and the fix),
   the queue and the deadline, and the refresh rules (unchanged files skipped, a new day read alone, a missing day keeps
   the previous snapshot, no meta = 404). */
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { TerminalClient } from '../../backtest-worker/src/terminal.ts';
import { TerminalApi } from '../src/api.ts';
import { CUSTOM_COLUMNS, STOCK_COLUMNS, customSideRow } from '../src/answers.ts';
import { closesOf } from '../src/data.ts';
import { Scratch, aggregate, customStock } from '../src/figures.ts';
import { pyRound } from '../src/round.ts';
import { createWorker } from '../src/server.ts';
import type { Worker } from '../src/server.ts';
import { KEY, OWNER_A, OWNER_B, call, captureLogs, configFor, snapshotOf } from './helpers.ts';
import { fakeTerminal, makeMarket, publish } from './market.ts';
import type { Market } from './market.ts';

// June 2025 to January 2026: YTD is short, so the presets' window (6M, 126 sessions) starts at session 34 and the
// sessions before it are old days, read on demand
const M = makeMarket({ stocks: 10, brokers: 8, sessions: 160, seed: 5, from: '2025-06-02' });

async function start(m: Market, over: Record<string, string> = {}, files = publish(m)) {
  const state = { finished_at: '2026-12-05T10:00:00Z', ...files };
  const term = fakeTerminal(state);
  const config = configFor(term.base, over);
  const api = new TerminalApi({ url: term.base, proxyKey: config.terminal.proxyKey, retries: 0, retryBaseMs: 1, timeoutMs: 5000, maxBytes: config.limits.max_inflated_bytes, fileOrigin: 'https://bucket.test', fetch: term.fetch });
  const client = new TerminalClient({ ...config.terminal, fetch: term.fetch });
  const w = createWorker({ config, api, client, refresh: false,
    closes: async f => closesOf((await client.file({ url: f.url, sha256: f.sha256, bytes: f.bytes }, 'The price file', 'price')).doc) });
  await new Promise<void>(r => w.server.listen(0, '127.0.0.1', () => r()));
  const base = `http://127.0.0.1:${(w.server.address() as AddressInfo).port}`;
  return { w, base, term, state };
}
const stop = (w: Worker) => w.close();
const H = (owner?: string) => ({ 'x-broker-pnl-worker-key': KEY, ...(owner ? { 'x-broker-pnl-owner': owner } : {}) });

test('before its first snapshot the worker is not ready; the key and the owner tag are checked', async () => {
  // BROKER_PNL_IDLE_POLL_S 0: the behaviour before UD203 (loaded at start; /ready waits for the snapshot); tests/demand.test.ts
  // checks the parts loaded on demand
  const { w, base } = await start(M, { BROKER_PNL_IDLE_POLL_S: '0' });
  try {
    assert.equal((await call(base, 'GET', '/ready', undefined, {})).status, 503);
    assert.equal((await call(base, 'GET', '/health', undefined, {})).body.phase, 'loading');
    const r = await call(base, 'POST', '/v1/aggregate', { period: '3M' }, H());
    assert.equal(r.status, 503); assert.equal(r.body.error, 'broker_pnl_not_ready'); assert.equal(r.headers.get('retry-after'), '5');
    assert.match(r.body.message, /Fix: try again/);
    for (const headers of [{}, { 'x-broker-pnl-worker-key': 'x'.repeat(40) }]) {
      const u = await call(base, 'POST', '/v1/aggregate', { period: '3M' }, headers);
      assert.equal(u.status, 401); assert.equal(u.body.error, 'worker_key_rejected');
    }
    const o = await call(base, 'POST', '/v1/aggregate', { period: '3M' }, { ...H(), 'x-broker-pnl-owner': 'NOT-HEX' });
    assert.equal(o.status, 400); assert.deepEqual(o.body.fields.map((f: any) => f.field), ['x-broker-pnl-owner']);
    assert.equal((await call(base, 'GET', '/v1/other', undefined, H())).status, 404);
  } finally { await stop(w) }
});

test('the aggregate answers terminal-api\'s shape, rounded as Python rounds, and the second ask from the cache', async () => {
  const logs = captureLogs();
  const { w, base } = await start(M);
  try {
    await w.refresher.tick();
    assert.equal((await call(base, 'GET', '/ready', undefined, {})).status, 200);
    const ask = { period: '3M', investor: 'F', show: 'uw', brokers: ['CA-F', 'AA', 'AA'], behaviour: 'all' };
    const r = await call(base, 'POST', '/v1/aggregate', ask, H(OWNER_A));
    assert.equal(r.status, 200, r.text);
    assert.deepEqual(Object.keys(r.body), ['as_of', 'calculated_at', 'period', 'period_start', 'filters', 'columns', 'rows', 'cached']);
    assert.deepEqual(r.body.filters, { investor: 'F', show: 'uw', brokers: ['AA', 'CA-F'], behaviour: 'all' });
    assert.deepEqual(r.body.columns, STOCK_COLUMNS.map(c => c[0]));
    assert.equal(r.body.as_of, M.as_of); assert.equal(r.body.period_start, M.periods.find(p => p.key === '3M')!.from); assert.equal(r.body.cached, false);
    const snap = await snapshotOf(M);
    const want = aggregate(snap, snap.presets.get('3M')!, { period: '3M', investor: 'F', show: 'uw', brokers: ['AA', 'CA-F'], behaviour: 'all' });
    assert.deepEqual(r.body.rows.map((x: unknown[]) => x[0]), want.map(f => f.ticker));
    assert.equal(r.body.rows[0][1], 'F'); assert.equal(r.body.rows[0][2], 'uw');
    assert.equal(r.body.rows[0][5], pyRound(want[0].netV, 0)); assert.equal(r.body.rows[0].at(-1), want[0].sides);
    const again = await call(base, 'POST', '/v1/aggregate', { ...ask, brokers: ['AA', 'CA-F'] }, H(OWNER_B));
    assert.equal(again.body.cached, true); assert.deepEqual(again.body.rows, r.body.rows);
    // check C1207-C01: written and compressed once; a cached answer is the same bytes but its `cached` tail
    assert.equal(r.headers.get('content-encoding'), 'gzip'); assert.equal(again.headers.get('content-encoding'), 'gzip');
    assert.equal(again.text.replace('"cached":true}', '"cached":false}'), r.text);
    assert.equal(logs.events('aggregate').length, 1);
    // a wrong body names every field and what it takes (terminal-api's 400 invalid_request)
    const bad = await call(base, 'POST', '/v1/aggregate', { period: '2Y', show: 'flat', brokers: ['y'], extra: 1 }, H());
    assert.equal(bad.status, 400); assert.equal(bad.body.error, 'invalid_request');
    assert.deepEqual(bad.body.fields.map((f: any) => f.field).sort(), ['brokers.0', 'extra', 'period', 'show']);
  } finally { await stop(w) }
});

test('two callers of the same aggregate share one computation', async () => {
  const logs = captureLogs();
  const { w, base } = await start(M);
  try {
    await w.refresher.tick();
    const ask = { period: 'YTD', behaviour: 'dipadd' };
    const [a, b] = await Promise.all([call(base, 'POST', '/v1/aggregate', ask, H(OWNER_A)), call(base, 'POST', '/v1/aggregate', ask, H(OWNER_B))]);
    assert.equal(a.status, 200); assert.deepEqual(a.body.rows, b.body.rows);
    assert.equal(logs.events('aggregate').length, 1, 'one computation');
    // the second caller joined the computation, or found its answer in the cache when it had ended
    assert.equal(logs.events('http').filter(l => l.joined === true || l.cached === true).length, 1);
  } finally { await stop(w) }
});

test('a Custom range answers terminal-api\'s shape; one too long is refused with the earliest `from` that fits', async () => {
  const { w, base } = await start(M);
  try {
    await w.refresher.tick();
    const S = M.sessions, from = S[100], to = S[130];
    const r = await call(base, 'POST', '/v1/custom', { from, to }, H(OWNER_A));
    assert.equal(r.status, 200, r.text);
    assert.deepEqual(Object.keys(r.body), ['as_of', 'calculated_at', 'from', 'to', 'period_start', 'sessions', 'columns', 'rows', 'stocks', 'cached']);
    assert.deepEqual(r.body.columns, CUSTOM_COLUMNS); assert.deepEqual(r.body.sessions, S.slice(100, 131));
    assert.equal(r.body.period_start, from); assert.equal(r.body.cached, false);
    assert.ok(r.body.rows.length > 20 && r.body.rows.every((x: unknown[]) => x.length === CUSTOM_COLUMNS.length && (x.at(-1) as unknown[]).length === 31));
    assert.deepEqual(r.body.stocks.columns, ['ticker', 'prev_close', 'last_close', 'close', 'traded_value']);
    const again = await call(base, 'POST', '/v1/custom', { from, to }, H(OWNER_B));
    assert.equal(again.body.cached, true); assert.deepEqual(again.body.rows, r.body.rows);
    // check C1207-C01: packed once (a Custom answer is tens of MB), the cached one differs only in its `cached` tail, and
    // a caller that takes no gzip gets the same JSON
    assert.equal(again.headers.get('content-encoding'), 'gzip');
    assert.equal(again.text.replace('"cached":true}', '"cached":false}'), r.text);
    const plain = await call(base, 'POST', '/v1/custom', { from, to }, { ...H(OWNER_B), 'accept-encoding': 'identity' });
    assert.equal(plain.headers.get('content-encoding'), null); assert.equal(plain.text, again.text);
    // check C1207-C01: written and compressed once; a cached answer is the same bytes but its `cached` tail
    assert.equal(r.headers.get('content-encoding'), 'gzip'); assert.equal(again.headers.get('content-encoding'), 'gzip');
    assert.equal(again.text.replace('"cached":true}', '"cached":false}'), r.text);
    const long = await call(base, 'POST', '/v1/custom', { from: S[0], to: S[99] }, H());
    assert.equal(long.status, 400); assert.equal(long.body.error, 'custom_range_too_long');
    assert.match(long.body.message, new RegExp(`the earliest with this \`to\` is ${S[99 - 62]}`));
    assert.deepEqual(long.body.fields, [{ field: 'from', problem: 'at most 63 sessions before `to`' }]);
    for (const body of [{ from: '2024-12-31', to: S[10] }, { from: S[10], to: S[5] }, { from: 'x', to: S[5] }]) {
      const bad = await call(base, 'POST', '/v1/custom', body, H());
      assert.equal(bad.status, 400); assert.equal(bad.body.error, 'invalid_request');
    }
    const none = await call(base, 'POST', '/v1/custom', { from: '2030-01-01', to: '2030-02-01' }, H());
    assert.equal(none.status, 200); assert.deepEqual([none.body.sessions, none.body.rows, none.body.period_start], [[], [], null]);
  } finally { await stop(w) }
});

test('an old Custom range reads its days from storage once, then from memory, and equals the same range walked in memory', async () => {
  const logs = captureLogs();
  const { w, base, term } = await start(M);
  try {
    await w.refresher.tick();
    const snap = w.snapshot()!, S = M.sessions;
    assert.ok(snap.memFrom > 20, 'the presets\' window starts after the range');
    const grants = () => term.calls.filter(c => c.path.endsWith('/xsection')).length;
    const before = grants();
    const r = await call(base, 'POST', '/v1/custom', { from: S[2], to: S[12] }, H());
    assert.equal(r.status, 200, r.text);
    assert.equal(grants(), before + 1, 'one grant for the 11 old days');
    assert.equal(logs.events('custom')[0].old_days, 11);
    assert.deepEqual(w.oldDays.size.days, 11);
    const r2 = await call(base, 'POST', '/v1/custom', { from: S[3], to: S[12] }, H());
    assert.equal(r2.status, 200); assert.equal(grants(), before + 1, 'cached days are not read again');
    // the same values as the walk over every day held in memory (tests/figures.test.ts checks those against the SQL)
    const all = await snapshotOf(M), scr = new Scratch(), want: unknown[] = [];
    for (let j = 0; j < all.stocks.length; j++) {
      const x = customStock(all, j, 2, 12, all.dayAt, scr);
      for (const p of x.positions) want.push(JSON.parse(customSideRow(S[2], all.stocks[j], (x.A as Float64Array)[11], p)));
    }
    assert.deepEqual(r.body.rows, want);
  } finally { await stop(w) }
});

test('the queue: a request beyond it is refused 429 busy with when to try again; a slow one stops at its deadline', async () => {
  const { w, base, term } = await start(M, { BROKER_PNL_QUEUE: '1', BROKER_PNL_OWNER_QUEUE: '1', BROKER_PNL_RUNNING: '1', BROKER_PNL_CUSTOM_DEADLINE_MS: '800' });
  try {
    await w.refresher.tick();
    term.slow.push({ match: '/x/broker-', ms: 2000 });                  // old days read slowly from the bucket
    const S = M.sessions;
    const first = call(base, 'POST', '/v1/custom', { from: S[0], to: S[5] }, H(OWNER_A));
    await new Promise(r => setTimeout(r, 50));
    const second = call(base, 'POST', '/v1/custom', { from: S[6], to: S[9] }, H(OWNER_B));
    await new Promise(r => setTimeout(r, 50));
    const third = await call(base, 'POST', '/v1/custom', { from: S[10], to: S[12] }, H(OWNER_B));
    assert.equal(third.status, 429); assert.equal(third.body.error, 'busy'); assert.equal(third.body.retry_after_s, 10);
    assert.equal(third.headers.get('retry-after'), '10'); assert.match(third.body.message, /Fix: try again in 10 s/);
    const [a, b] = await Promise.all([first, second]);
    assert.equal(a.status, 504); assert.equal(a.body.error, 'broker_pnl_too_slow');
    assert.equal(b.status, 504);
  } finally { await stop(w) }
});

test('the owner lanes: one owner\'s requests wait their turn behind another owner\'s', async () => {
  const { w } = await start(M, { BROKER_PNL_RUNNING: '1' });
  try {
    const order: string[] = [];
    const job = (name: string) => async () => { order.push(name); await new Promise(r => setTimeout(r, 5)) };
    const t = [w.scheduler.submit('aggregate', 'a', job('a1')), w.scheduler.submit('aggregate', 'a', job('a2')), w.scheduler.submit('aggregate', 'a', job('a3')),
      w.scheduler.submit('aggregate', 'b', job('b1'))];
    await Promise.all(t.map(x => x.done));
    assert.deepEqual(order, ['a1', 'b1', 'a2', 'a3']);
  } finally { await stop(w) }
});

test('the refresh: an unchanged publication is skipped, a new day is read alone, a missing day keeps the snapshot', async () => {
  const logs = captureLogs();
  const { w, state, term } = await start(M);
  try {
    await w.refresher.tick();
    const sid = w.snapshot()!.sid;
    state.finished_at = '2026-12-05T11:00:00Z';
    await w.refresher.tick();
    assert.equal(logs.events('refresh_skipped').length, 1); assert.equal(w.snapshot()!.sid, sid);
    assert.equal(w.snapshot()!.finished_at, '2026-12-05T11:00:00Z');
    // the next broker date: one new day file and a new meta
    const next = makeMarket({ stocks: 10, brokers: 8, sessions: 161, seed: 5, from: '2025-06-02' }), files = publish(next);
    Object.assign(state, { finished_at: '2026-12-06T10:00:00Z', xsection: files.xsection, page: files.page });
    const reads = () => term.calls.filter(c => c.path.startsWith('/x/broker-')).length, n = reads();
    await w.refresher.tick();
    const line = logs.events('refresh').at(-1)!;
    assert.equal(line.days_read, 1); assert.equal(reads(), n + 1); assert.equal(w.snapshot()!.meta.as_of, next.as_of);
    // a publication without a window's day: refresh_failed, the snapshot kept
    const held = w.snapshot()!.sid;
    delete state.xsection[`broker-${next.as_of}`];
    state.finished_at = '2026-12-06T11:00:00Z';
    await w.refresher.tick();
    assert.equal(w.snapshot()!.sid, held); assert.equal(w.refresher.phase, 'failed_keeping_previous');
    assert.match(logs.events('refresh_failed').at(-1)!.message, /indexes no broker day file/);
  } finally { await stop(w) }
});

test('a publication without the Broker P&L files answers 404 broker_pnl_not_refreshed', async () => {
  const { w, base } = await start(M, {}, publish(M, { meta: false }));
  try {
    await w.refresher.tick();
    assert.equal(w.refresher.phase, 'not_published');
    const r = await call(base, 'POST', '/v1/aggregate', { period: '3M' }, H());
    assert.equal(r.status, 404); assert.equal(r.body.error, 'broker_pnl_not_refreshed'); assert.match(r.body.message, /Fix:/);
  } finally { await stop(w) }
});

test('UD207: with BROKER_PNL_CACHE_DIR a woken worker reads its broker days from the disk without a grant (same snapshot); a damaged disk copy is granted and read again', async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bpnl-cache-'));
  const over = { BROKER_PNL_CACHE_DIR: dir, BROKER_PNL_CACHE_DIR_BYTES: String(256 * 1024 * 1024) };
  const logs = captureLogs();
  const dayGrants = (term: { calls: { path: string; body: any }[] }) => term.calls.filter(c => c.path.endsWith('/xsection')).flatMap(c => c.body.names).filter((n: string) => n.startsWith('broker-')).length;
  const first = await start(M, over);
  let sid: string;
  try {
    await first.w.refresher.tick();
    sid = first.w.snapshot()!.sid;
    assert.ok(dayGrants(first.term) > 0, 'the first start grants its days');
    assert.equal(logs.events('refresh').at(-1)!.days_from_disk, 0);
    assert.ok(logs.events('refresh').at(-1)!.load_ms >= 0, 'days and closes read together');
  } finally { await stop(first.w) }
  // a new container after sleep: the same directory (the volume), an empty memory
  const second = await start(M, over);
  try {
    await second.w.refresher.tick();
    assert.equal(second.w.snapshot()!.sid, sid!);
    assert.equal(dayGrants(second.term), 0, 'no day granted');
    const line = logs.events('refresh').at(-1)!;
    assert.equal(line.days_from_disk, line.days_read);
    assert.equal(second.term.calls.filter(c => c.path.startsWith('/x/broker-')).length, 0, 'no day downloaded');
  } finally { await stop(second.w) }
  // a disk copy damaged after it was written: its check fails, every day is granted and read again
  const victim = fs.readdirSync(dir).find(f => /^[0-9a-f]{64}/.test(f));
  assert.ok(victim, 'the cache holds files by sha256');
  fs.writeFileSync(path.join(dir, victim!), Buffer.from('not the bytes'));
  const third = await start(M, over);
  try {
    await third.w.refresher.tick();
    assert.equal(third.w.snapshot()!.sid, sid!);
    assert.equal(third.w.refresher.phase, 'ready');
  } finally { await stop(third.w); fs.rmSync(dir, { recursive: true, force: true }) }
});
