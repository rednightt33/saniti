/* EXEC-MULTI-TIMEFRAME F3: the intraday frames one replica holds (src/frames.ts) and the routes that read them.
   Part 1, the store on a fake host: one load per frame, at most FRAMES_HELD (UD152, "3 frame ok"), the extra frames of
   one screen reading more timeframes held only while it runs and a timeframe not held waiting while the held frames are
   in use (UD153 A), the idle release, the wait that ends in SCREENER_NOT_READY (the user 2026-12-09: a delay is fine), a file that failed its checks not loaded again at once, a publication change, one
   builder at a time. Part 2, the routes on the fake terminal-api serving an `intraday-1h` file: run, the result cache,
   preview, counts, the catalog's timeframes and validate. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { DataError } from '../../edge-bff/backtest/src/core/datafile.ts';
import { ScreenerError } from '../../edge-bff/screener/src/core/errors.ts';
import { BuilderLock, FRAME_FAILED_MS, FRAME_RETRY_SECONDS, FrameStore, catalogTimeframes, frameId, frameKey, intradayIndex } from '../src/frames.ts';
import type { FrameHost, FrameSource, Lease } from '../src/frames.ts';
import { buildFrame } from '../src/intraday.ts';
import type { FrameDesc } from '../src/intraday.ts';
import { createApp } from '../src/server.ts';
import type { WorkerApp } from '../src/server.ts';
import type { IndexEntry } from '../src/snapshot.ts';
import { intradayDoc, startFakeTerminal, universe } from './fake-terminal.mjs';
import { EDGE_CONTEXT, OWNER_A, PROXY, auth, call, captureLogs, configFor, until } from './helpers.ts';

const logs = captureLogs();

/* ---- part 1: the store ------------------------------------------------------------------------------------------- */
const U3 = universe(3, 60);
const KNOWN = new Set(Object.keys(U3.prices));
const DESCS = new Map<string, FrameDesc>();
/** A real frame of the small universe (buildFrame), one per timeframe. */
function descOf(tf: string): FrameDesc {
  let d = DESCS.get(tf);
  if (!d) { d = buildFrame(intradayDoc(U3.prices, tf, { sessions: 10, per: 3 }) as never, tf.padEnd(64, 'f'), '2026-10-27', KNOWN); DESCS.set(tf, d) }
  return d;
}
const entry = (tf: string, sha = tf.padEnd(64, '0')): IndexEntry => ({ key: `v1/xsection/intraday-${tf}.json.gz`, sha256: sha, bytes: 1000, rows: 10, as_of: '2026-10-27' });
const src = (tf: string, through = '2026-10-27', sha?: string): FrameSource => ({ tf, entry: entry(tf, sha), through, known: [...KNOWN] });

interface Gate { open(): void; fail(e: unknown): void }
/** A host whose loads are counted; `hold` keeps a timeframe's load waiting until its gate opens. */
function fakeHost(o: { hold?: string[]; fail?: Record<string, () => unknown> } = {}) {
  const loads: string[] = [], installed = new Set<string>(), dropped: string[] = [], gates = new Map<string, Gate>();
  const host: FrameHost = {
    async load(s) {
      loads.push(s.tf);
      if (o.hold?.includes(s.tf)) await new Promise<void>((ok, no) => gates.set(s.tf, { open: ok, fail: no }));
      const f = o.fail?.[s.tf];
      if (f) throw f();
      return descOf(s.tf);
    },
    async install(key) { installed.add(key) },
    drop(key) { installed.delete(key); dropped.push(key) },
  };
  return { host, loads, installed, dropped, gates };
}
const clock = () => { let t = 1_000_000; return { now: () => t, add: (ms: number) => { t += ms } } };
const isCode = (code: string) => (e: unknown) => e instanceof ScreenerError && e.code === code;

test('a frame is loaded once and shared: concurrent requests wait for the one load, a later one reads it at once', async () => {
  const h = fakeHost(), store = new FrameStore(h.host);
  const [a, b] = await Promise.all([store.acquire([src('1h')]), store.acquire([src('1h')])]);
  assert.deepEqual(h.loads, ['1h']);
  assert.equal(a.frames.get('1h'), b.frames.get('1h'));
  const held = a.frames.get('1h')!;
  assert.equal(held.key, frameKey(src('1h'))); assert.equal(held.key, `frame:1h:${'1h'.padEnd(64, '0')}:2026-10-27`);
  assert.equal(frameId(src('1h')), `${'1h'.padEnd(64, '0')}:2026-10-27`);
  assert.ok(h.installed.has(held.key));
  assert.ok(held.index && held.index.dates.length > 0, 'IHSG bars for the cost estimate');
  assert.equal(held.avgBars, descOf('1h').stats.bars / descOf('1h').tickers.length);
  assert.deepEqual(store.view().map(v => [v.timeframe, v.users]), [['1h', 2]]);
  a.release(); a.release();                                   // twice: counted once
  assert.equal(store.view()[0].users, 1);
  b.release();
  const c = await store.acquire([src('1h')]);
  assert.deepEqual(h.loads, ['1h'], 'no second load');
  c.release();
  assert.equal(logs.events('frame_loaded').filter(l => l.timeframe === '1h').length >= 1, true);
  assert.equal((await store.acquire([])).frames.size, 0, 'a daily request holds nothing');
});

test('UD152: at most 3 frames are held; a fourth timeframe releases the least recently used idle frame first', async () => {
  const h = fakeHost(), c = clock(), store = new FrameStore(h.host, { now: c.now });
  for (const tf of ['5m', '15m', '1h']) { (await store.acquire([src(tf)])).release(); c.add(1000) }
  (await store.acquire([src('5m')])).release(); c.add(1000);        // 5m used again: 15m is now the oldest
  const l = await store.acquire([src('4h')]);
  assert.deepEqual(store.view().map(v => v.timeframe).sort(), ['1h', '4h', '5m']);
  assert.deepEqual(h.dropped, [frameKey(src('15m'))]);
  assert.equal(logs.events('frame_released').at(-1)!.reason, 'held');
  l.release();
  assert.equal(store.view().length, 3);
});

test('UD153 A: one screen reading more timeframes than are held holds the extra frames while it runs, then the replica goes back to 3', async () => {
  const h = fakeHost(), store = new FrameStore(h.host);
  const all = await store.acquire(['5m', '15m', '1h', '4h'].map(tf => src(tf)));
  assert.equal(all.frames.size, 4);
  assert.equal(store.view().length, 4, 'four frames while the screen runs');
  assert.deepEqual(h.dropped, []);
  all.release();
  assert.equal(store.view().length, 3, 'back to three');
  assert.equal(h.dropped.length, 1);
  // a screen of three whose third frame is not held, beside a frame another screen uses: four would be held, so it waits
  // for that screen (it holds nothing meanwhile) and goes on when its frame is idle
  const kept = store.view()[0].timeframe, busy = await store.acquire([src(kept)]);
  const tfs = ['5m', '15m', '1h', '4h'].filter(tf => tf !== kept);
  let got = false;
  const three = store.acquire(tfs.map(tf => src(tf))).then(l => { got = true; return l });
  await new Promise(r => setTimeout(r, 20));
  assert.equal(got, false);
  busy.release();
  const l = await three;
  assert.equal(l.frames.size, 3);
  assert.deepEqual(store.view().map(v => v.timeframe).sort(), [...tfs].sort(), 'the idle frame it does not read made room');
  l.release();
  assert.equal(store.view().length, 3);
});

test('UD153 A: a timeframe not held waits while the held frames are all in use, goes on when one is idle, and is refused SCREENER_NOT_READY past the wait', async () => {
  const h = fakeHost(), store = new FrameStore(h.host, { waitMs: 2000 });
  const busy = new Map<string, Lease>();
  for (const tf of ['5m', '15m', '1h']) busy.set(tf, await store.acquire([src(tf)]));
  // the request's deadline ends the wait: refused, nothing loaded for it, nothing released for it
  await assert.rejects(store.acquire([src('4h')], performance.now() + 30), (e: unknown) => {
    assert.ok(isCode('SCREENER_NOT_READY')(e));
    const d = (e as ScreenerError).details as Record<string, unknown>;
    assert.equal(d.retry_after_seconds, FRAME_RETRY_SECONDS); assert.deepEqual(d.timeframes, ['4h']);
    assert.match((e as Error).message, /running screen/);
    return true;
  });
  assert.ok(!h.loads.includes('4h'));
  assert.deepEqual(store.view().map(v => v.timeframe).sort(), ['15m', '1h', '5m']);
  // one waits; a frame already held is read at once meanwhile; when 15m is idle the waiting request takes its place
  let got = false;
  const waiting = store.acquire([src('4h')]).then(l => { got = true; return l });
  await new Promise(r => setTimeout(r, 20));
  assert.equal(got, false, 'no room yet');
  const held = await store.acquire([src('1h')]);
  held.release();
  busy.get('15m')!.release();
  const four = await waiting;
  assert.ok(four.frames.get('4h'));
  assert.deepEqual(h.dropped, [frameKey(src('15m'))], 'the idle frame made room');
  assert.deepEqual(store.view().map(v => v.timeframe).sort(), ['1h', '4h', '5m']);
  assert.equal(h.loads.filter(t => t === '4h').length, 1);
  // two requests waiting for room hold nothing, so neither holds the other up
  const a = store.acquire([src('15m')]), b = store.acquire([src('30m')]);
  await new Promise(r => setTimeout(r, 20));
  assert.equal(store.view().length, 3);
  busy.get('5m')!.release(); four.release();
  const [la, lb] = await Promise.all([a, b]);
  assert.ok(la.frames.get('15m') && lb.frames.get('30m'));
  la.release(); lb.release(); busy.get('1h')!.release();
  assert.equal(store.view().length, 3);
  assert.ok(store.stats.waited_out >= 1);
});

test('UD152: a frame no request used for 15 minutes is released by the sweep; one in use or used recently is kept', async () => {
  const h = fakeHost(), c = clock(), store = new FrameStore(h.host, { now: c.now });
  (await store.acquire([src('1h')])).release();
  const busy = await store.acquire([src('15m')]);
  c.add(14 * 60_000); store.sweep();
  assert.equal(store.view().length, 2, 'not yet');
  c.add(60_000); store.sweep();
  assert.deepEqual(store.view().map(v => v.timeframe), ['15m'], 'the idle one went; the one in use stays');
  assert.equal(logs.events('frame_released').at(-1)!.reason, 'idle');
  assert.equal(logs.events('frame_released').at(-1)!.idle_s, 15 * 60);
  busy.release();
  c.add(15 * 60_000); store.sweep();
  assert.equal(store.view().length, 0);
});

test('a load longer than the wait is refused SCREENER_NOT_READY with Retry-After; the load goes on and the retry reads it', async () => {
  const h = fakeHost({ hold: ['1h'] }), store = new FrameStore(h.host, { waitMs: 30 });
  await assert.rejects(store.acquire([src('1h')]), (e: unknown) => {
    assert.ok(isCode('SCREENER_NOT_READY')(e));
    const d = (e as ScreenerError).details as Record<string, unknown>;
    assert.equal(d.retry_after_seconds, FRAME_RETRY_SECONDS); assert.deepEqual(d.timeframes, ['1h']);
    return true;
  });
  assert.equal(store.stats.waited_out, 1);
  assert.deepEqual(store.view().map(v => [v.timeframe, v.users, v.loading]), [['1h', 0, true]], 'released, still loading');
  // the request's deadline shortens the wait: an answer due now does not wait at all
  const t0 = performance.now();
  await assert.rejects(store.acquire([src('1h')], performance.now()), isCode('SCREENER_NOT_READY'));
  assert.ok(performance.now() - t0 < 25);
  h.gates.get('1h')!.open();
  await new Promise(r => setTimeout(r, 5));
  const l = await store.acquire([src('1h')]);
  assert.deepEqual(h.loads, ['1h'], 'one load across the three requests');
  assert.ok(l.frames.get('1h'));
  l.release();
});

test('a file that fails its checks (DATA_INTEGRITY) is not loaded again for a minute; another failure is retried at once', async () => {
  const integrity = () => new DataError('DATA_INTEGRITY', 'The intraday-1h file is broken.', 'intraday-1h');
  const h = fakeHost({ fail: { '1h': integrity, '4h': () => new Error('socket hang up') } }), c = clock(), store = new FrameStore(h.host, { now: c.now });
  await assert.rejects(store.acquire([src('1h')]), (e: unknown) => e instanceof DataError && e.code === 'DATA_INTEGRITY');
  await assert.rejects(store.acquire([src('1h')]), (e: unknown) => e instanceof DataError && e.code === 'DATA_INTEGRITY');
  assert.deepEqual(h.loads, ['1h'], 'remembered, not loaded again');
  c.add(FRAME_FAILED_MS);
  await assert.rejects(store.acquire([src('1h')]));
  assert.deepEqual(h.loads, ['1h', '1h'], 'loaded again after a minute');
  await assert.rejects(store.acquire([src('4h')]), /socket hang up/);
  await assert.rejects(store.acquire([src('4h')]), /socket hang up/);
  assert.deepEqual(h.loads.filter(t => t === '4h'), ['4h', '4h']);
  assert.equal(store.view().length, 0);
  assert.ok(logs.events('frame_failed').some(l => l.timeframe === '1h'));
  // a request reading two timeframes of which one fails holds neither afterwards
  await assert.rejects(store.acquire([src('15m'), src('4h')]), /socket hang up/);
  assert.deepEqual(store.view().map(v => [v.timeframe, v.users]), [['15m', 0]]);
});

test('a publication change: an idle frame no snapshot names is released at once, one in use when its request ends', async () => {
  const h = fakeHost(), store = new FrameStore(h.host);
  (await store.acquire([src('15m')])).release();
  const busy = await store.acquire([src('1h')]);
  const kept = await store.acquire([src('4h')]); kept.release();
  store.prune(new Set([frameKey(src('4h'))]));
  assert.deepEqual(h.dropped, [frameKey(src('15m'))]);
  assert.equal(logs.events('frame_released').at(-1)!.reason, 'publication');
  assert.deepEqual(store.view().map(v => v.timeframe).sort(), ['1h', '4h']);
  busy.release();
  assert.deepEqual(h.dropped, [frameKey(src('15m')), frameKey(src('1h'))]);
  assert.deepEqual(store.view().map(v => v.timeframe), ['4h']);
  // the new publication's file of the same timeframe is another frame
  const next = await store.acquire([src('1h', '2026-10-28')]);
  assert.notEqual(next.frames.get('1h')!.key, frameKey(src('1h')));
  next.release();
});

test('one builder at a time: a second build starts only when the first has released the lock', async () => {
  const lock = new BuilderLock(), order: string[] = [];
  let openA!: () => void;
  const a = lock.run(async () => { order.push('a start'); await new Promise<void>(ok => { openA = ok }); order.push('a end') });
  const b = lock.run(async () => { order.push('b start'); order.push('b end') });
  await new Promise(r => setTimeout(r, 10));
  assert.deepEqual(order, ['a start']);
  openA();
  await Promise.all([a, b]);
  assert.deepEqual(order, ['a start', 'a end', 'b start', 'b end']);
  const release = await lock.acquire(); release(); release();      // twice: harmless
  await lock.run(async () => { order.push('c') });
  assert.equal(order.at(-1), 'c');
  // a failing build releases the lock too
  await assert.rejects(lock.run(async () => { throw new Error('boom') }), /boom/);
  await lock.run(async () => { order.push('d') });
  assert.equal(order.at(-1), 'd');
});

test('what a publication serves: the intraday-{tf} files of the index under the file cap, ascending, through cut at E', () => {
  const e = (bytes: number, as_of: string | null): IndexEntry => ({ key: 'k', sha256: 's'.repeat(64), bytes, rows: 1, as_of });
  const xs = { price: e(10, null), actions: e(10, null), 'broker-2026-10-27': e(10, '2026-10-27'), 'intraday-1h': e(100, '2026-10-28'),
    'intraday-5m': e(5000, '2026-10-27'), 'intraday-15m': e(100, '2026-10-26'), 'intraday-2d': e(10, null), 'intraday-': e(10, null), 'intraday-4h': e(100, null) };
  const x = intradayIndex(xs, 1000);
  assert.deepEqual(Object.keys(x.served).sort(), ['15m', '1h', '4h']);
  assert.deepEqual(x.over, ['5m']);
  assert.deepEqual(intradayIndex(null, 1000), { served: {}, over: [] });
  const cat = catalogTimeframes(x.served, { '1h': { through: '2026-10-28', bars_per_year: 1215, window_bars: 1500 }, '4h': { through: '2026-10-20', bars_per_year: null, window_bars: 1500 } }, '2026-10-27');
  assert.deepEqual(cat, [
    { timeframe: '15m', through: '2026-10-26', bars_per_year: null, window_bars: null },      // no state.json `intraday` entry
    { timeframe: '1h', through: '2026-10-27', bars_per_year: 1215, window_bars: 1500 },       // cut at E
    { timeframe: '4h', through: '2026-10-20', bars_per_year: null, window_bars: 1500 },       // the index entry has no as_of
  ]);
  assert.deepEqual(catalogTimeframes({}, null, '2026-10-27'), []);
});

/* ---- part 2: the routes ------------------------------------------------------------------------------------------ */
const apps: { app: WorkerApp; fake: { close(): Promise<void> } }[] = [];
after(async () => { for (const o of apps) { await o.app.close(); await o.fake.close() } });
const U = { security_types: ['stock'], price_min: null, adv20_min_idr: null };
const RSI = { kind: 'value', op: 'lt', value: 101, metric: { kind: 'indicator', indicator: 'I13', params: {}, output: 'rsi' } };
const NEVER = { kind: 'value', op: 'lt', value: -1, metric: { kind: 'indicator', indicator: 'I13', params: {}, output: 'rsi' } };
const def1h = (test = RSI, extra: Record<string, unknown> = {}) => ({ universe: U, timeframe: '1h', conditions: [{ id: 'a', enabled: true, test }], logic: 'all', ...extra });
const runBody = (definition: unknown, seq = 1, extra: Record<string, unknown> = {}) => ({ schema_version: 1, client_order: { page: 'pg-f3', seq }, definition, ...extra });

let w: { app: WorkerApp; port: number; fake: Awaited<ReturnType<typeof startFakeTerminal>> };
before(async () => {
  const u = universe(8, 300);
  const fake = await startFakeTerminal({ key: PROXY, publication: { finished_at: '2026-10-27T13:03:23Z', ...u, actions: [], intraday: { '1h': intradayDoc(u.prices, '1h', { sessions: 40, per: 5 }) } } });
  const app = createApp(configFor(fake.url, { SCREENER_THREADS: '2' }), { pollMs: 3_600_000 });
  const port = await app.listen(0, '127.0.0.1');
  apps.push({ app, fake });
  await app.refresher.tick();
  assert.ok(app.state().current, 'snapshot loaded');
  w = { app, port, fake };
});

test('the catalog lists the served timeframes from the publication; nothing intraday is downloaded before a request reads it', async () => {
  const cat = await call(w.port, 'GET', '/v1/catalog', undefined, auth(OWNER_A));
  assert.equal(cat.status, 200);
  assert.deepEqual(cat.body.timeframes, [{ timeframe: '1h', through: '2026-10-27', bars_per_year: 1215, window_bars: 1500 }]);
  assert.ok(!w.fake.requests.some(r => r.path.includes('intraday-1h')), 'lazy: the refresh does not fetch the frame');
  assert.deepEqual(w.app.frames.view(), []);
});

test('a 1h screen: the frame loads on first use, the answer names the file it read, and a repeat is a cache hit', async () => {
  const r = await call(w.port, 'POST', '/v1/run', runBody(def1h()), auth(OWNER_A));
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 400));
  const sha = w.app.state().current!.intraday['1h'].sha256;
  assert.deepEqual(r.body.versions.timeframe_data, { '1h': sha });
  assert.ok(r.body.match_count > 0, 'RSI < 101 matches every stock with enough 1h bars');
  assert.deepEqual(w.app.frames.view().map(v => [v.timeframe, v.users]), [['1h', 0]], 'held, idle after the answer');
  assert.ok(logs.events('frame_loaded').some(l => l.timeframe === '1h' && l.sha256 === sha));
  const again = await call(w.port, 'POST', '/v1/run', runBody(def1h(), 2), auth(OWNER_A));
  assert.equal(again.status, 200);
  assert.equal(logs.events('run').at(-1)!.cache_hit, true);
  assert.ok(again.raw.equals(r.raw), 'the same bytes');
  assert.deepEqual(logs.events('run').at(-1)!.timeframes, ['1h']);
  // the frame's id is part of the key: another session of the file is another answer (frames idsOf; run.ts resultKey)
  w.app.results.dropSnapshot(w.app.state().current!.sid);
  const fresh = await call(w.port, 'POST', '/v1/run', runBody(def1h(), 6), auth(OWNER_A));
  assert.equal(logs.events('run').at(-1)!.cache_hit, false);
  assert.deepEqual({ ...fresh.body, timings_ms: null }, { ...r.body, timings_ms: null }, 'computed again: the same answer');
  // a daily screen reads no frame and its answer carries no timeframe_data (the daily answers are unchanged)
  const daily = await call(w.port, 'POST', '/v1/run', runBody({ universe: U, conditions: [{ id: 'a', enabled: true, test: RSI }], logic: 'all' }, 3), auth(OWNER_A));
  assert.equal(daily.status, 200);
  assert.equal(daily.body.versions.timeframe_data, undefined);
  // a condition on the daily bars inside a 1h screen (UD147 B: the same or a higher timeframe)
  const mixed = await call(w.port, 'POST', '/v1/run', runBody({ universe: U, timeframe: '1h', conditions: [{ id: 'a', enabled: true, test: RSI }, { id: 'b', enabled: true, test: RSI, timeframe: 'daily' }], logic: 'all' }, 4), auth(OWNER_A));
  assert.equal(mixed.status, 200, JSON.stringify(mixed.body).slice(0, 400));
  assert.deepEqual(mixed.body.versions.timeframe_data, { '1h': sha });
  const none = await call(w.port, 'POST', '/v1/run', runBody(def1h(NEVER), 5), auth(OWNER_A));
  assert.equal(none.status, 200); assert.equal(none.body.match_count, 0);
});

test('validate: a timeframe the publication does not serve is refused with the served list; a lower condition timeframe is refused', async () => {
  const v = await call(w.port, 'POST', '/v1/validate', { schema_version: 1, definition: def1h(RSI, { timeframe: '15m' }) }, auth(OWNER_A));
  assert.equal(v.status, 422, JSON.stringify(v.body));
  assert.equal(v.body.error.code, 'METRIC_UNAVAILABLE');
  assert.deepEqual(v.body.error.details.allowed, ['daily', '1h']);
  const low = await call(w.port, 'POST', '/v1/validate', { schema_version: 1, definition: { universe: U, conditions: [{ id: 'a', enabled: true, test: RSI, timeframe: '1h' }], logic: 'all' } }, auth(OWNER_A));
  assert.equal(low.status, 422, JSON.stringify(low.body));
  assert.equal(low.body.error.code, 'INVALID_CONDITION');
  const ok = await call(w.port, 'POST', '/v1/validate', { schema_version: 1, definition: def1h() }, auth(OWNER_A));
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
});

test('preview on a 1h screen: the chart is on the 1h bars, IHSG aligned to them; perf stays on the daily bars', async () => {
  const v = w.app.state().current!.price_data;
  const p = await call(w.port, 'POST', '/v1/preview', { schema_version: 1, client_order: { page: 'pg-f3', seq: 10 }, data_version: v, definition: def1h(), ticker: 'T001' }, auth(OWNER_A));
  assert.equal(p.status, 200, JSON.stringify(p.body).slice(0, 400));
  assert.equal(p.body.timeframe, '1h');
  assert.equal(p.body.bars.d.length, 200, '40 sessions of 5 bars');
  assert.match(p.body.bars.d[0], /^\d{4}-\d\d-\d\dT\d\d:\d\d$/, 'bar keys carry the clock');
  assert.equal(p.body.ihsg_close.length, 200);
  assert.ok(p.body.overlays.some((o: any) => o.condition_id === 'a' && o.values.length === 200), 'the 1h condition is drawn on the 1h bars');
  assert.deepEqual(Object.keys(p.body.perf), ['1M', '3M', '6M', '1Y'], 'perf on the daily bars');
  assert.deepEqual(p.body.versions.timeframe_data, { '1h': w.app.state().current!.intraday['1h'].sha256 });
});

test('counts on 1h conditions read the frame once for every pending definition', async () => {
  const c = await call(w.port, 'POST', '/v1/counts', { schema_version: 1, definitions: [{ item_id: 'x', definition: def1h() }, { item_id: 'y', definition: def1h(NEVER) }, { item_id: 'z', definition: def1h(RSI, { timeframe: '15m' }) }] }, auth(OWNER_A));
  assert.equal(c.status, 200, JSON.stringify(c.body).slice(0, 400));
  assert.deepEqual(c.body.versions.timeframe_data, { '1h': w.app.state().current!.intraday['1h'].sha256 });
  const [x, y, z] = c.body.counts;
  assert.ok(x.match_count > 0); assert.equal(y.match_count, 0);
  assert.equal(z.error.code, 'METRIC_UNAVAILABLE', 'an unserved timeframe is that entry\'s error');
  const run = await call(w.port, 'POST', '/v1/run', runBody(def1h(), 30), auth(OWNER_A));
  assert.equal(run.body.match_count, x.match_count, 'counts = the run');
  // from the counts cache, the answer still names the file its counts stand on; a daily-only list names none
  const hit = await call(w.port, 'POST', '/v1/counts', { schema_version: 1, definitions: [{ item_id: 'x', definition: def1h() }] }, auth(OWNER_A));
  assert.equal(logs.events('counts').at(-1)!.cache_hits, 1);
  assert.deepEqual(hit.body.versions.timeframe_data, c.body.versions.timeframe_data);
  const daily = await call(w.port, 'POST', '/v1/counts', { schema_version: 1, definitions: [{ item_id: 'd', definition: { universe: U, conditions: [{ id: 'a', enabled: true, test: RSI }], logic: 'all' } }, { item_id: 'z', definition: def1h(RSI, { timeframe: '15m' }) }] }, auth(OWNER_A));
  assert.equal(daily.status, 200);
  assert.equal(daily.body.versions.timeframe_data, undefined, 'a refused entry reads nothing');
});

test('the plan\'s max_timeframes (UD154 B, UD155 A): daily counts, every condition on or off, on validate, run and counts; a cached answer is no way around it', async () => {
  const withLimit = (max: number) => ({ allow: EDGE_CONTEXT.allow, limits: { max_timeframes: max } });
  const mixed = { universe: U, timeframe: '1h', conditions: [{ id: 'a', enabled: true, test: RSI }, { id: 'b', enabled: true, test: RSI, timeframe: 'daily' }], logic: 'all' };
  // an answer computed for a principal with no limit is in the result cache (keyed by the publication and the definition)
  const free = await call(w.port, 'POST', '/v1/run', runBody(mixed, 40), auth(OWNER_A));
  assert.equal(free.status, 200, JSON.stringify(free.body).slice(0, 400));
  const v = await call(w.port, 'POST', '/v1/validate', { schema_version: 1, definition: mixed, context: withLimit(1) }, auth(OWNER_A));
  assert.equal(v.status, 422, JSON.stringify(v.body));
  assert.deepEqual([v.body.error.code, v.body.error.field], ['LIMIT_EXCEEDED', 'definition.conditions[1]']);
  assert.deepEqual(v.body.error.details, { limit: 'max_timeframes', allowed: 1, needed: 2, timeframes: [
    { timeframe: '1h', base: true, conditions: ['a'] }, { timeframe: 'daily', base: false, conditions: ['b'] }] });
  assert.match(v.body.error.message, /This screen combines 2 different timeframes, daily counting as one: 1h \(the screen's own timeframe, definition\.conditions\[0\]\); daily \(definition\.conditions\[1\]\)\. The plan allows at most 1 in one screen/);
  assert.match(v.body.error.message, /right: 1 timeframe, 1h; wrong: 2, 1h \+ daily/);
  const run = await call(w.port, 'POST', '/v1/run', { ...runBody(mixed, 41), context: withLimit(1) }, auth(OWNER_A));
  assert.equal(run.status, 422, 'refused before the cache is read');
  assert.equal(run.body.error.code, 'LIMIT_EXCEEDED');
  assert.equal((await call(w.port, 'POST', '/v1/run', { ...runBody(mixed, 42), context: withLimit(2) }, auth(OWNER_A))).status, 200);
  // a switched-off condition counts: it stays in the screen, as the plan's timeframe items are held
  const off = { ...mixed, conditions: [mixed.conditions[0], { ...mixed.conditions[1], enabled: false }] };
  assert.equal((await call(w.port, 'POST', '/v1/validate', { schema_version: 1, definition: off, context: withLimit(1) }, auth(OWNER_A))).body.error?.field, 'definition.conditions[1]');
  // one timeframe is within any limit: a daily screen of daily conditions, a 1h screen of 1h conditions
  const daily = { universe: U, conditions: [{ id: 'a', enabled: true, test: RSI }, { id: 'b', enabled: true, test: RSI, timeframe: 'daily' }], logic: 'all' };
  assert.equal((await call(w.port, 'POST', '/v1/validate', { schema_version: 1, definition: daily, context: withLimit(1) }, auth(OWNER_A))).status, 200);
  assert.equal((await call(w.port, 'POST', '/v1/validate', { schema_version: 1, definition: def1h(), context: withLimit(1) }, auth(OWNER_A))).status, 200);
  // counts: the definition over the limit is that entry's error, the others are counted
  const c = await call(w.port, 'POST', '/v1/counts', { schema_version: 1, definitions: [{ item_id: 'x', definition: def1h() }, { item_id: 'm', definition: mixed }], context: withLimit(1) }, auth(OWNER_A));
  assert.equal(c.status, 200, JSON.stringify(c.body).slice(0, 400));
  assert.ok(c.body.counts[0].match_count > 0);
  assert.equal(c.body.counts[1].error.code, 'LIMIT_EXCEEDED');
  // the context's value: a whole number of at least 1 (edge-bff's capability value_min)
  const zero = await call(w.port, 'POST', '/v1/validate', { schema_version: 1, definition: mixed, context: withLimit(0) }, auth(OWNER_A));
  assert.deepEqual([zero.body.error.code, zero.body.error.field], ['INVALID_CONTEXT', 'context.limits.max_timeframes']);
});

test('a slow frame download: the request is refused 503 SCREENER_NOT_READY with Retry-After, the load goes on, the retry is answered', async () => {
  const u = universe(4, 300);
  const fake = await startFakeTerminal({ key: PROXY, publication: { finished_at: '2026-10-27T13:03:23Z', ...u, actions: [], intraday: { '1h': intradayDoc(u.prices, '1h', { sessions: 30, per: 5 }) } } });
  const app = createApp(configFor(fake.url, { SCREENER_THREADS: '2' }), { pollMs: 3_600_000, frames: { waitMs: 50 } });
  const port = await app.listen(0, '127.0.0.1');
  apps.push({ app, fake });
  await app.refresher.tick();
  let open!: () => void;
  fake.fault((r: { path: string }) => r.path.startsWith('/bucket/') && r.path.includes('intraday-1h'), [new Promise<void>(ok => { open = ok })]);
  const r = await call(port, 'POST', '/v1/run', runBody(def1h()), auth(OWNER_A));
  assert.equal(r.status, 503, JSON.stringify(r.body));
  assert.equal(r.body.error.code, 'SCREENER_NOT_READY');
  assert.equal(r.headers['retry-after'], String(FRAME_RETRY_SECONDS));
  assert.deepEqual(r.body.error.details.timeframes, ['1h']);
  assert.deepEqual(app.frames.view().map(v => [v.timeframe, v.loading]), [['1h', true]]);
  open();
  await until(() => app.frames.view().some(v => !v.loading));
  const again = await call(port, 'POST', '/v1/run', runBody(def1h(), 2), auth(OWNER_A));
  assert.equal(again.status, 200, JSON.stringify(again.body).slice(0, 300));
  assert.equal(fake.requests.filter(q => q.path.startsWith('/bucket/') && q.path.includes('intraday-1h')).length, 1, 'downloaded once');
  assert.ok(logs.events('frame_built').some(l => l.timeframe === '1h'));
});
