/* EXEC-STRATEGY-ENGINE S1: the candles' road (published files, the live ones, a hole, a correction, a source that is silent), a
   restart, the trades edge-bff asks about, and the private API. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type net from 'node:net';
import { Redis } from '../../alert-worker/src/redis.ts';
import { loadConfig } from '../src/config.ts';
import { Room } from '../src/engine-room.ts';
import { compile, read } from '../src/engine.ts';
import { AssetFiles, NotSupported } from '../src/files.ts';
import { join, readLive, rowOf } from '../src/live.ts';
import type { LiveRow } from '../src/live.ts';
import { KEY_HEADER, makeServer, tradesOf } from '../src/server.ts';
import { replay } from '../src/trades.ts';
import { fakeRedis, KEY, liveRows, upstream } from './fakes.ts';
import { KIND_SPECS } from '../src/kinds.ts';
import { readBook } from '../src/setups.ts';
import { book, series, slice, walk } from './made-up.ts';

const DAY = 288, HYPE = 'CRYPTO:HYPE', b = walk(1891, 40 * DAY), rowsOf = (a: number, z: number, running = false) => Object.entries(liveRows(b, a, z, running)).map(([k, v]) => rowOf(k, v)) as LiveRow[];
const inst = { symbol: 'HYPE', name: 'Hyperliquid', pair: 'HYPEUSDT', venue: 'Binance', quote: 'USDT', decimals: 3 };
/** a room on candles in memory: published up to `pub`, live up to `now` (the one at `now` running) */
const roomAt = (pub: () => number, now: () => number, live: () => LiveRow[] | Error = () => rowsOf(pub() - 200, now(), true)) => new Room({ files: async () => ({ bars: slice(b, 0, pub()), instrument: inst, generated_at: String(pub()) }), live: async () => { const r = live(); if (r instanceof Error) throw r; return r } }, 0);

test('the published parts are read, checked and joined; the same publication is not downloaded again', async () => {
  const state = { generated_at: 'g1' } as any, parts = [slice(b, 0, 30 * DAY), slice(b, 30 * DAY, 35 * DAY)], up = await upstream(HYPE, parts, state);
  try {
    const f = new AssetFiles({ url: up.url, proxyKey: KEY, fileOrigin: up.url }), p = await f.read(HYPE); assert.deepEqual(p.bars, slice(b, 0, 35 * DAY)); assert.deepEqual(p.instrument, { ...inst, name: 'Test', pair: 'TESTUSDT' });
    let n = up.asked.length; assert.equal(await f.read(HYPE), p); assert.equal(up.asked.length, n + 1, 'the manifest alone');
    // a new day: only the part that changed is downloaded
    parts[1] = slice(b, 30 * DAY, 36 * DAY); state.generated_at = 'g2'; n = up.asked.length; assert.equal((await f.read(HYPE)).bars.t.length, 36 * DAY); assert.deepEqual(up.asked.slice(n), [`GET /api/terminal/v1/manifest/${HYPE}`, 'POST /api/terminal/v1/bundle', 'GET /file/1']);
    state.generated_at = 'g3'; state.spoil = true; parts[1] = slice(b, 30 * DAY, 37 * DAY); await assert.rejects(f.read(HYPE), /sha256/);
    await assert.rejects(new AssetFiles({ url: up.url, proxyKey: KEY, fileOrigin: 'https://elsewhere.example' }).read(HYPE), /not on the bucket/);
    await assert.rejects(new AssetFiles({ url: up.url, proxyKey: 'x'.repeat(40), fileOrigin: up.url }).read(HYPE), /answered 401/);
  } finally { await up.close() }
});
test('an asset whose market closes is refused for good, with the reason', async () => {
  const up = await upstream(HYPE, [slice(b, 0, 20 * DAY)], { calendar: 'NYSE' });
  try {
    const f = new AssetFiles({ url: up.url, proxyKey: KEY, fileOrigin: up.url }); await assert.rejects(f.read(HYPE), NotSupported);
    const r = new Room({ files: t => f.read(t), live: async () => [] }, 0); await r.tick(); await r.tick(); assert.match(String((r.exchange(0, []).tickers[0] as any).error), /not open all day/); assert.equal(up.asked.filter(q => q.includes('bundle')).length, 2, 'asked once by the room, not at every tick');
  } finally { await up.close() }
});
test('live candles join by their links: stored wins, a hole takes nothing after it, the running one stays apart', () => {
  const s = slice(b, 0, 1000), j = join(s, rowsOf(900, 1010, true)); assert.equal(j.bars.t.length, 1010); assert.equal(j.live, 10); assert.deepEqual(j.forming, { t: b.t[1010], o: b.o[1010], h: b.h[1010], l: b.l[1010], c: b.c[1010] }); assert.equal(j.gap, false);
  const hole = join(s, rowsOf(1003, 1010)); assert.equal(hole.bars.t.length, 1000); assert.equal(hole.gap, true);
  const inside = join(s, rowsOf(990, 1010).filter(q => q.b !== b.t[1005])); assert.equal(inside.bars.t.length, 1005); assert.equal(inside.gap, true);
  // a candle nobody traded in: the link names the one before it, so it is no hole
  const quiet = rowsOf(1000, 1004); quiet.splice(2, 1); quiet[2] = { ...quiet[2], p: b.t[1001] }; assert.equal(join(s, quiet).bars.t.length, 1004); assert.equal(join(s, quiet).gap, false);
  assert.equal(rowOf('abc', '[1,2,3,4,5,1,1,0]'), null); assert.equal(rowOf('1767225600', '{"a":1}'), null); assert.equal(s.t.length, 1000, 'the published candles are not changed');
});
test('Redis: the rows as the live worker writes them; a refusal is a failure, not "no candles"', async () => {
  const mode = { v: 'ok' as 'ok' | 'refuse' }, r = await fakeRedis({ [`asset:bars:5m:${HYPE}`]: liveRows(b, 100, 140, true) }, mode), c = new Redis(r.url, 500);
  try { const rows = await readLive(c, HYPE); assert.equal(rows.length, 41); assert.equal(rows[40].closed, false); assert.equal(rows[40].p, b.t[139]); assert.deepEqual(r.seen, [['HGETALL', `asset:bars:5m:${HYPE}`]]); assert.deepEqual(await readLive(c, 'CRYPTO:NONE'), []); mode.v = 'refuse'; await assert.rejects(readLive(c, HYPE)) } finally { c.close(); await r.close() }
});

test('the room says at every candle what the whole history says, and a restart says the same', async () => {
  let now = 38 * DAY; const room = roomAt(() => 37 * DAY, () => now); await room.tick();
  for (; now < 38 * DAY + 40; now++) await room.tick();
  now--; const all = book.setups.map(s => read(compile(s, series(slice(b, 0, now))))), got = room.exchange(0, []);
  assert.equal((got.tickers[0] as any).candle_t, b.t[now - 1]); assert.equal((got.tickers[0] as any).price, b.c[now]); assert.equal((got.tickers[0] as any).live, true);
  assert.deepEqual(got.rows.map(r => r.stage), all.map(r => r.k)); assert.deepEqual((got.signals as any[]).map(s => [s.setup, s.t, s.extreme]), all.flatMap((r, k) => r.signals.map(s => [book.setups[k].id, s.t, s.extreme])));
  const again = roomAt(() => 37 * DAY, () => now); await again.tick(); const q = again.exchange(0, []); assert.deepEqual({ ...q, at: 0 }, { ...got, at: 0 });
  assert.equal((room.exchange(b.t[now], []).signals as any[]).length, 0, 'since: only newer signals');
});
test('nothing is computed again until a closed candle is new or corrected', async () => {
  const now = 38 * DAY; let live = rowsOf(37 * DAY - 200, now, true); const room = roomAt(() => 37 * DAY, () => now, () => live); await room.tick(); const w = room.tickers.get(HYPE)!, x = w.x;
  live = rowsOf(37 * DAY - 200, now, true); live[live.length - 1].c += .5; await room.tick(); assert.equal(w.x, x, 'the running candle moved'); assert.equal((room.exchange(0, []).tickers[0] as any).price, b.c[now] + .5);
  live = rowsOf(37 * DAY - 200, now, true); live[live.length - 5].h += .01; await room.tick(); assert.notEqual(w.x, x, 'a closed candle was corrected');
});
test('Redis silent or a hole: what was read stands, and the page is told', async () => {
  const now = 38 * DAY; let live: LiveRow[] | Error = rowsOf(37 * DAY - 200, now, true); const room = roomAt(() => 37 * DAY, () => now, () => live); await room.tick(); const t = (room.exchange(0, []).tickers[0] as any).candle_t;
  live = new Error('silent'); await room.tick(); assert.equal((room.exchange(0, []).tickers[0] as any).candle_t, t); assert.equal(room.health().live.failed_at > 0, true);
  const holed = roomAt(() => 37 * DAY, () => now, () => rowsOf(37 * DAY + 5, now)); await holed.tick(); const q = holed.exchange(0, []).tickers[0] as any; assert.equal(q.live, false); assert.equal(q.candle_t, b.t[37 * DAY - 1]); assert.equal(holed.health().tickers[0].gap, true);
});

test('Redis silent while a new publication comes: its newer candles are read, never older ones', async () => {
  const now = 38 * DAY; let pub = 37 * DAY, live: LiveRow[] | Error = rowsOf(37 * DAY - 200, now, true); const src = { files: async () => ({ bars: slice(b, 0, pub), instrument: inst, generated_at: String(pub) }), live: async () => { if (live instanceof Error) throw live; return live } };
  const room = new Room(src, 0), newest = () => (room.exchange(0, []).tickers[0] as any).candle_t; await room.tick(); assert.equal(newest(), b.t[now - 1]);
  live = new Error('silent'); pub = 37 * DAY + 100; await room.tick(); assert.equal(newest(), b.t[now - 1], 'a publication behind the live candles takes none of them away');
  pub = 39 * DAY; await room.tick(); assert.equal(newest(), b.t[39 * DAY - 1]);
});

test('an emptied Redis or a hole takes no candle away that was read', async () => {
  const now = 38 * DAY; let live = rowsOf(37 * DAY - 200, now, true); const room = roomAt(() => 37 * DAY, () => now, () => live), t = () => room.exchange(0, []).tickers[0] as any; await room.tick(); assert.equal(t().candle_t, b.t[now - 1]);
  live = []; await room.tick(); assert.deepEqual([t().candle_t, t().live, t().forming], [b.t[now - 1], false, null]);
  live = rowsOf(37 * DAY + 5, now + 3); await room.tick(); assert.deepEqual([t().candle_t, t().live], [b.t[now - 1], false]);
  live = rowsOf(37 * DAY - 200, now + 1); await room.tick(); assert.deepEqual([t().candle_t, t().live], [b.t[now + 1], true]);
});
test('a ticker whose files fail does not keep the ones after it from theirs', async () => {
  const other = readBook({ setups: JSON.parse(JSON.stringify(book.setups)), watch: ['CRYPTO:AAA', 'CRYPTO:BBB', HYPE].map(ticker => ({ ticker, setups: ['merah_a'] })) }, KIND_SPECS), asked: string[] = [];
  const room = new Room({ files: async t => { asked.push(t); if (t !== HYPE) throw new Error('it has no published 5-minute candles'); return { bars: slice(b, 0, 37 * DAY), instrument: inst, generated_at: 'g' } }, live: async () => rowsOf(37 * DAY - 200, 38 * DAY, true) }, 300_000, () => {}, other);
  for (let s = 0; s < 300; s += 5) await room.tick(1e12 + s * 1000); const q = room.exchange(0, []); assert.equal((q.tickers as any[]).find(w => w.ticker === HYPE).candle_t, b.t[38 * DAY - 1], `asked: ${asked.join(' ')}`); assert.ok(asked.includes('CRYPTO:AAA') && asked.includes('CRYPTO:BBB'));
});
test('a setup that cannot be computed is named and takes no other one with it', async () => {
  const mine = JSON.parse(JSON.stringify(book)); mine.setups[1].conditions[3].pattern = 'moon'; const lines: string[] = [];
  const room = new Room({ files: async () => ({ bars: slice(b, 0, 37 * DAY), instrument: inst, generated_at: 'g' }), live: async () => [] }, 300_000, (_, e, f) => lines.push(`${e} ${(f as any)?.setup ?? ''}`), mine); await room.tick(); const q = room.exchange(0, []);
  assert.deepEqual(q.rows.map(r => r.setup), ['merah_a', 'merah_d', 'merah_e']); assert.match((q.tickers[0] as any).error, /merah_c cannot be computed/); await room.tick(); assert.deepEqual(lines.filter(l => l.startsWith('setup_failed')), ['setup_failed merah_c'], 'said once per candle');
});
test('a trade is followed from its own prices: entered at the next open, ended as the replay ends it', async () => {
  const now = b.t.length - 1, room = roomAt(() => now - 200, () => now); await room.tick(); let n = 0, ended = 0;
  for (const s of book.setups) { const c = compile(s, series(slice(b, 0, now))); for (const q of replay(c, read(c).signals, .002).filter(v => !v.skipped)) {
    const ask = { id: `${s.id}${q.signal.t}`, ticker: HYPE, setup: s.id, signal_t: q.signal.t, extreme: q.signal.extreme, atr: s.id === 'merah_a' ? (room.exchange(0, []).signals as any[]).find(v => v.setup === s.id && v.t === q.signal.t).atr : null };
    const a = (room.exchange(0, [{ ...ask, held: null }]).trades as any[])[0]; n++; assert.equal(a.entry.t, q.entry_t); assert.equal(a.entry.price, q.price); assert.equal(a.entry.stop, q.stop); assert.deepEqual(a.end ?? null, q.end);
    // asked again with the stored prices, the setup unknown: the end does not need the signal or the setup
    const e = a.entry, h = { side: 'long' as const, entry_t: e.t, stop: e.stop, target: e.target, emergency: e.emergency, close_tf: e.close_tf, until: e.until }, z = (room.exchange(0, [{ ...ask, setup: 'gone', held: h }]).trades as any[])[0]; assert.deepEqual(z.end ?? null, q.end); if (q.end) ended++ } }
  assert.ok(n > 5 && ended > 5, `${n} trades, ${ended} ended`);
  const late = { id: 'x', ticker: HYPE, setup: 'merah_a', signal_t: b.t[now - 1], extreme: b.l[now - 1], atr: .5, held: null }, a = (room.exchange(0, [late]).trades as any[])[0]; assert.equal(a.entry.t, b.t[now], 'the running candle gives the entry: its open does not change'); assert.equal(a.entry.price, b.o[now]);
  const v = (version: number) => (room.exchange(0, [{ ...late, version }]).trades as any[])[0]; assert.equal(v(1).entry.t, b.t[now]); assert.match(v(2).error, /other rules now/, 'never priced by rules its signal did not come from (B6)');
  assert.match((room.exchange(0, [{ ...late, ticker: 'CRYPTO:NONE' }]).trades as any[])[0].error, /not read/);
});

test('an emergency stop touched in the candle that runs ends the trade then, and as the closed candle has it (ERRORS M1918)', async () => {
  const now = 38 * DAY; let live = rowsOf(37 * DAY - 200, now, true); const room = roomAt(() => 37 * DAY, () => now, () => live); await room.tick(); const own = book.setups[0], t = b.t[now], at = (emergency: number) => (room.exchange(0, [{ id: '1', ticker: HYPE, setup: own.id, version: own.version, signal_t: t - 600, extreme: 1, atr: 1, held: { side: 'long', entry_t: t - 300, stop: 0.01, target: 9e9, emergency, close_tf: '1h', until: t + 9e5 } }]).trades[0] as any).end;
  assert.equal(at(1e-6), undefined); live = rowsOf(37 * DAY - 200, now, true); const low = b.l[now - 1] * .9; live[live.length - 1].l = low; await room.tick(); const e = at(low * 1.001); assert.equal(e.why, 'emergency'); assert.equal(e.price, Math.min(live[live.length - 1].o, low * 1.001)); assert.ok(e.t <= t + 300);
  assert.equal(room.exchange(0, []).rows[0].hours, own.hold_hours, 'the page names the time limit of every plan');
});
test('the chart: 28 days of candles once, a setup\'s panes over them, and an old trade\'s window', async () => {
  const now = b.t.length - 1, room = roomAt(() => now - 200, () => now); await room.tick(); const q = room.bars(HYPE, null)!, g = room.chart(HYPE, 'merah_a', null)!;
  assert.equal(q.n, 8064); assert.equal(q.t0 + (q.n - 1) * 300, b.t[now - 1]); assert.equal(q.c[q.n - 1], b.c[now - 1]); assert.equal(g.from_t, q.t0); assert.deepEqual(g.panes.map(p => p.n), [1, 3]); assert.equal(g.panes[1].v.length, q.n); assert.ok(g.panes[0].met.every(([a, z]) => z > a && a % 3600 === 0));
  const to = b.t[20 * DAY], old = room.chart(HYPE, 'merah_a', to)!; assert.equal(old.candle_t, to - 300); assert.equal(old.facts.from, null); assert.equal(room.bars(HYPE, b.t[0]), null); assert.equal(room.chart(HYPE, 'gone', null), null); const bare = room.chart(HYPE, 'gone', to, true)!; assert.deepEqual([bare.candle_t, bare.panes, bare.levels, bare.side], [to - 300, [], [], null], 'an old trade of a setup taken off still has its candles (B7)');
  assert.ok(!/ma_length|lookback|z_multiplier|"ma"/.test(JSON.stringify(g)), 'no setting of EDGE Volatile leaves the worker (UD666)'); assert.ok(!/"ma"|lookback|"z"|gap/.test(JSON.stringify(room.exchange(0, []).rows)));
});

test('the private API: the key, the shapes, the refusals', async () => {
  const now = 38 * DAY, room = roomAt(() => 37 * DAY, () => now); await room.tick(); const s = makeServer(KEY, room); await new Promise<void>(ok => s.listen(0, '127.0.0.1', ok)); const u = `http://127.0.0.1:${(s.address() as net.AddressInfo).port}`;
  const post = async (p: string, v: unknown, key = KEY) => { const r = await fetch(u + p, { method: 'POST', headers: { [KEY_HEADER]: key }, body: typeof v === 'string' ? v : JSON.stringify(v) }); return [r.status, await r.json()] as [number, any] };
  try {
    const h = await (await fetch(u + '/health')).json(); assert.equal(h.ok, true); assert.equal(h.tickers[0].candles, now); assert.equal((await post('/v1/exchange', {}, 'no'))[0], 401);
    const [st, x] = await post('/v1/exchange', { since: 0, trades: [] }); assert.equal(st, 200); assert.deepEqual(x.setups.map((q: any) => [q.id, q.paper.risk_pct, q.watched.length]), [['merah_a', 2, 1], ['merah_c', 1, 1], ['merah_d', 1, 1], ['merah_e', 2, 1]]);
    assert.deepEqual((await post('/v1/exchange', { since: 'x' }))[1].error.field, 'since'); assert.equal((await post('/v1/exchange', '[1'))[0], 400); assert.equal((await post('/v1/chart', { ticker: HYPE }))[1].error.field, 'setup'); assert.equal((await post('/v1/chart', { ticker: HYPE, setup: 'gone' }))[0], 404); assert.equal((await post('/v1/bars', { ticker: HYPE }))[0], 200); assert.equal((await post('/v1/none', {}))[0], 404);
    assert.throws(() => tradesOf([{ id: 'a', ticker: HYPE, setup: 'merah_a', signal_t: 1, extreme: 1, atr: null, held: { side: 'up' } }]), /trades\[0\]\.held/);
  } finally { s.closeAllConnections(); s.close() }
});
test('the configuration names what is wrong, never its value', () => {
  const env = { STRATEGY_WORKER_KEY: KEY, TERMINAL_URL: 'http://t:8080', TERMINAL_PROXY_KEY: KEY, STRATEGY_FILE_ORIGIN: 'https://*.example.com', ASSET_REDIS_URL: 'redis://u:secret@h:1' }; assert.equal(loadConfig(env).tickSeconds, 5);
  for (const [k, v] of [['STRATEGY_WORKER_KEY', 'short-secret'], ['TERMINAL_URL', 'http://a:b@c'], ['ASSET_REDIS_URL', 'http://secret'], ['STRATEGY_TICK_SECONDS', '1']] as const) assert.throws(() => loadConfig({ ...env, [k]: v }), (e: Error) => e.message.includes(k) && !e.message.includes(v === '1' ? 'zzz' : v));
});
