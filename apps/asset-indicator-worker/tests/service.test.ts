/* The service end to end: made-up terminal-api, bucket and Redis, the real client, room and server. */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import type http from 'node:http';
import type net from 'node:net';
import { STEP } from '../src/bars.ts';
import { ITEMS } from '../src/catalog.ts';
import { loadConfig } from '../src/config.ts';
import { MOST_COINS, Room } from '../src/room.ts';
import { answer, KEY_HEADER, makeServer } from '../src/server.ts';
import { sheetText } from '../src/text.ts';
import { KEY, START } from './fakes.ts';
import { A, B, closers, days, DAY, end, five, made, mkt, stand, T } from './stand.ts';

after(async () => { for (const c of closers) await c() });
const s1 = await stand([mkt(A), mkt(B, { contract: null }), mkt('CRYPTO:CLOSED', { calendar: 'XNYS' })], T + 90); await s1.look();
const fig = (room: Room, tf: string, key: string, k: string) => room.sheet(A)!.frames.find(f => f.tf === tf)!.readings.get(key)?.find(x => x.k === k)?.r as any;

test('the coins are those with a recorded contract, found by asking', () => { assert.deepEqual([...s1.room.coins.keys()], [A]); assert.deepEqual(s1.logs.filter(l => l.level !== 'info'), []) });
test('every timeframe ends on its own newest closed candle, and the contract with it', () => {
  const s = s1.room.sheet(A, undefined, (T + 90) * 1000)!; assert.equal(s.frames[0].fresh, true); assert.deepEqual(s.frames.map(f => [f.tf, f.closed_at]), [['5m', T], ['15m', T], ['1h', T], ['4h', T - 2 * 3600], ['1D', end]]);
  for (const f of s.frames) { assert.ok(f.fresh && f.contract_fresh, `${f.tf} ${f.contract_at}`); assert.deepEqual(f.failed, []); assert.ok(f.readings.size > (f.tf === '1D' ? 40 : 75), `${f.tf}: ${f.readings.size}`) }
  assert.equal(s.frames[2].candle.close, five.c[(T - START) / STEP - 1]);
});
test('the map gives every coin its changes and the line of its day', () => { const [m] = s1.room.map((T + 90) * 1000) as any[], i = (T - START) / STEP - 1; assert.equal(m.trend.length, 25); assert.equal(m.trend.at(-1), five.c[i]); assert.equal(m.trend[0], five.c[i - 288]) });
test('a sum of a candle is the sum of its twelve 5 minutes', () => {
  const i = (T - START) / STEP, hour = made.slice(i - 12, i).reduce((a, r) => a + r[2]!, 0); assert.ok(Math.abs(fig(s1.room, '1h', 'dv_cvd_futures', 'delta').v / hour - 1) < 1e-5); assert.ok(Math.abs(fig(s1.room, '1h', 'dv_open_interest', 'oi').v / made[i - 1][6]! - 1) < 1e-5);
});
test('a contract\'s file that ends before the candles a sheet keeps is no reason to stop', () => {
  const c = s1.room.coins.get(A)!, files = (c.rows.get('5m') as any).files; assert.equal(files.length, 2); assert.equal(files[0].cols.find(([k]: [string]) => k === 't')[1].length, 0, 'the first file has no row left'); assert.equal(c.error, null);
});
test('a coin that cannot be computed is tried once per candle, not at every look', async () => {
  const s = await stand([mkt(A)], T + 90); await s.look(); const c = s.room.coins.get(A)!, kept = c.published!; c.published = { ...kept, bars: null as any };
  s.set(T + STEP + 90); await s.look(); assert.match(c.error!, /./); const failed = () => s.logs.filter(l => l.event === 'coin_failed').length; assert.equal(failed(), 1); await s.look(T + STEP + 95); await s.look(T + STEP + 100); assert.equal(failed(), 1);
  c.published = kept; s.set(T + 2 * STEP + 90); await s.look(); assert.equal(c.error, null); assert.equal(s.room.sheet(A)!.frames[0].closed_at, T + 2 * STEP);
});
test('the price of this moment is that of the candle that runs, read anew, not the one of the sheet', async () => {
  const s = await stand([mkt(A), mkt(B, { contract: null })], T + 90); await s.look(); const was = s.room.sheet(A, ['5m'])!.price, k = `asset:bars:5m:${A}`, put = (p: number) => { s.r.h[k][T] = JSON.stringify([was, p, was, p, 5, false, 9, T - STEP]) };
  put(was * 1.01); assert.deepEqual(await s.room.price(A), { ticker: A, price: was * 1.01, candle: T }); put(was * 1.02); assert.equal((await s.room.price(A))!.price, was * 1.02);
  delete s.r.h[k][T]; assert.equal((await s.room.price(A))!.candle, T - STEP, 'nobody has traded it since: the close stands'); assert.equal(await s.room.price('CRYPTO:NONE'), null);
});
test('nothing new: nothing is read or computed again', async () => { const f = s1.room.coins.get(A)!.frames.get('5m'); await s1.look(T + 95); assert.equal(s1.room.coins.get(A)!.frames.get('5m'), f) });
test('a contract that is late is not summed from a part of the candle: the frame says until when it reads, the candle\'s own stand', async () => {
  const N = T + 3600; s1.set(N + 5, 60); await s1.look(N + 5); assert.equal(s1.room.sheet(A)!.frames[2].closed_at, N); const of = () => s1.room.sheet(A)!.frames[2].contract_at, was = fig(s1.room, '1h', 'dv_cvd_futures', 'delta').v; assert.equal(of(), T); assert.equal(fig(s1.room, '1h', 'rsi', 'rsi').late, undefined);
  s1.set(N + 70, 60); await s1.look(N + 70); assert.equal(of(), N); assert.notEqual(fig(s1.room, '1h', 'dv_cvd_futures', 'delta').v, was); assert.equal(fig(s1.room, '1h', 'dv_cvd_futures', 'delta').late, undefined);
});
test('the contract is computed once a candle, when its last values have come, and without them after two minutes', async () => {
  const s = await stand([mkt(A)], T + 100); await s.look(); const of = (tf: string) => s.room.coins.get(A)!.frames.get(tf)!, seen: any[] = [], N = T + STEP;
  for (const late of [5, 20, 45, 75, 100]) { s.set(N + late, 12, { readingsLate: 70 }); await s.look(); seen.push([late, of('5m').contractAt! - T, of('5m').contract]) }
  assert.deepEqual(seen.map(x => x[1]), [0, 0, 0, STEP, STEP]); assert.equal(new Set(seen.map(x => x[2])).size, 2, 'once'); const day = of('1D').contract;
  const M = N + STEP; for (const late of [20, 100, 149]) { s.set(M + late, 12, { readingsLate: 9999 }); await s.look(); assert.equal(of('5m').contractAt, N) } await s.look(M + 151); assert.equal(of('5m').contractAt, M, 'nothing new was heard, and it is looked at again'); assert.equal(of('1D').contract, day, 'a longer timeframe is not computed again for a row of the next candle');
});
test('a corrected live candle is computed again', async () => {
  const N = T + 3600, was = fig(s1.room, '5m', 'rsi', 'rsi').v, k = `asset:bars:5m:${A}`, v = JSON.parse(s1.r.h[k][N - STEP]); v[3] *= 1.02; v[1] = Math.max(v[1], v[3]); s1.r.h[k][N - STEP] = JSON.stringify(v); await s1.look(N + 75); assert.ok(fig(s1.room, '5m', 'rsi', 'rsi').v > was);
});
test('Redis gone or refusing: the last sheet stands and is called not fresh', async () => {
  for (const mode of ['gone', 'refuse'] as const) { const s = await stand([mkt(A)], T + 90); await s.look(); s.r.mode = mode; if (mode === 'gone') s.rd.drop(); await s.look(T + 1300); const sheet = s.room.sheet(A, ['5m'], (T + 1300) * 1000)!; assert.equal(sheet.frames[0].fresh, false, mode); assert.equal(sheet.frames[0].quiet, false); assert.match(sheetText(sheet), /ago - LATE: a newer candle is due/); assert.ok(s.logs.some(l => l.event === 'source_unreadable' && l.source === 'live'), mode) }
});
test('a pair nobody trades for a while is no feed that is late: its price stands, and the reader is told', async () => {
  // nothing on spot from T to T + 15 min and from T + 20 on, while the contract goes on; `sold`: the contract's own feed knows of a trade on spot, so a candle is missing
  const thin = (from: number, to: number) => (t: number) => t < T || t >= from && t < to, only = (keep: (t: number) => boolean) => { const k = five.t.map((t, i) => keep(t) ? i : -1).filter(i => i >= 0), pick = (v: number[]) => k.map(i => v[i]); return { t: pick(five.t), o: pick(five.o), h: pick(five.h), l: pick(five.l), c: pick(five.c), v: pick(five.v) } };
  const dry = (keep: (t: number) => boolean) => made.map(r => keep(r[0]) ? r : r.map((v, k) => [4, 5, 13].includes(k) ? 0 : v)) as typeof made, at = async (keep: (t: number) => boolean, now: number, o: { beside?: boolean; sold?: boolean } = {}) => { const s = await stand([...(o.beside === false ? [] : [mkt(A)]), mkt(B, { five: only(keep), contract: o.sold ? made : dry(keep) })], now); await s.look(); return s.room.sheet(B, undefined, now * 1000)! }, by = (x: any) => Object.fromEntries(x.frames.map((f: any) => [f.tf, [f.closed_at - T, f.fresh, f.quiet]]));
  const none = thin(0, 0), M = 60, q = await at(none, T + 25 * M); assert.deepEqual(by(q), { '5m': [0, true, true], '15m': [0, true, true], '1h': [0, true, false], '4h': [-7200, true, false], '1D': [end - T, true, false] }); assert.ok(q.frames[0].contract_fresh);
  assert.match(sheetText(q), /25 min ago\. NO SPOT TRADE SINCE: nobody has traded this pair after it.*its futures go on: open/); assert.ok(!/LATE/.test(sheetText(q)));
  // one trade in between: its 5 minutes are there, and the quarter before it that nobody traded in is no gap
  assert.deepEqual(by(await at(thin(T + 15 * M, T + 20 * M), T + 22 * M))['15m'], [0, true, true]); assert.deepEqual(by(await at(none, T + 7 * M))['5m'], [0, true, false], 'not due yet');
  // what comes beside it says otherwise: a trade that the contract's feed heard, no other coin that has a newer candle, or a contract that stopped too
  assert.deepEqual(by(await at(none, T + 25 * M, { sold: true }))['5m'], [0, false, false]); assert.deepEqual(by(await at(none, T + 25 * M, { beside: false }))['5m'], [0, false, false]);
  const s = await stand([mkt(A), mkt(B, { five: only(none), contract: dry(none).filter(r => r[0] < T) })], T + 25 * M); await s.look(); assert.equal(s.room.sheet(B, ['5m'], (T + 25 * M) * 1000)!.frames[0].fresh, false);
  // a quarter that was traded in and has no candle is late, whatever the 5 minutes say
  const w = await stand([mkt(A), mkt(B, { five: only(thin(T, T + 5 * M)), contract: dry(thin(T, T + 5 * M)) })], T + 22 * M); for (const t of Object.keys(w.r.h[`asset:bars:15m:${B}`])) if (+t >= T) delete w.r.h[`asset:bars:15m:${B}`][t]; await w.look(); assert.deepEqual(by(w.room.sheet(B, undefined, (T + 22 * M) * 1000)!)['15m'], [0, false, false]);
  const text = await (async () => { const { mapText } = await import('../src/text.ts'); const m = await stand([mkt(A), mkt(B, { five: only(none), contract: dry(none) })], T + 25 * M); await m.look(); return mapText(m.room.map((T + 25 * M) * 1000)) })(); assert.match(text, /5m \(no spot trade since 14:00 UTC\)/);
});
test('the published files gone or damaged: no sheet, and the reason', async () => {
  const s = await stand([mkt(A)], T + 90); s.state.down = true; await s.look(); assert.equal(s.room.coins.size, 0); const d = await stand([mkt(A)], T + 90); d.state.spoil = true; await d.look(); assert.equal(d.room.sheet(A), null); assert.ok(d.logs.some(l => /sha256/.test(l.message ?? '')), JSON.stringify(d.logs));
});
test('a coin whose contract is recorded later joins by itself', async () => {
  const m = mkt(B, { contract: null }), s = await stand([mkt(A), m], T + 90); await s.look(); assert.deepEqual([...s.room.coins.keys()], [A]); m.contract = made; s.set(T + 3700); await s.look(T + 3700); assert.deepEqual([...s.room.coins.keys()], [A, B]); assert.ok(s.room.sheet(B));
});

const server: http.Server = makeServer(KEY, s1.room); await new Promise<void>(ok => server.listen(0, '127.0.0.1', ok)); closers.push(() => server.close());
const base = `http://127.0.0.1:${(server.address() as net.AddressInfo).port}`, get = (p: string, key: string | null = KEY) => fetch(base + p, { headers: key ? { [KEY_HEADER]: key } : {} });
test('the key opens every route but /health', async () => {
  assert.equal((await get('/health', null)).status, 200); for (const p of ['/v1/map', '/v1/catalog', `/v1/sheet?ticker=${A}`]) { assert.equal((await get(p, null)).status, 401, p); assert.equal((await get(p, 'x'.repeat(40))).status, 401, p); assert.equal((await get(p)).status, 200, p) }
});
test('a wrong question is answered with what is wrong', async () => {
  for (const [p, status] of [['/v1/sheet', 422], [`/v1/sheet?ticker=${A}&tf=2h`, 422], ['/v1/sheet?ticker=CRYPTO:NO', 404], [`/v1/history?ticker=${A}&tf=1h&keys=nope`, 422], ['/v1/other', 404]] as const) { const r = await get(p); assert.equal(r.status, status, p); assert.ok((await r.json()).error.message.length > 10) }
});
test('a coin that is only being read after a start is told from one that is not read, and from one that fails', async () => {
  const s = await stand([mkt(A), mkt(B)], T + 90), at = (p: string) => { try { answer(s.room, new URL(p, 'http://w')); return '' } catch (e) { return (e as Error).message } }, sheet = `/v1/sheet?ticker=${A}`, past = `/v1/history?ticker=${A}&tf=1h`;
  for (const p of [sheet, past]) assert.match(at(p), /has just started and is reading its coins\. .*ask again in a minute/);
  await s.look(); assert.equal(at(sheet), ''); assert.match(at('/v1/sheet?ticker=CRYPTO:NO'), new RegExp(`CRYPTO:NO is not read\\. Read are: ${A}, ${B}\\.`)); const c = s.room.coins.get(A)!;
  Object.assign(c, { published: null, error: 'starting' }); for (const p of [sheet, past]) { assert.match(at(p), new RegExp(`${A} is still being read, .*ask again in a minute`)); assert.doesNotMatch(at(p), /Read are|Held/) } c.error = 'its published files cannot be read'; assert.match(at(sheet), /cannot be read now: its published files/);
});
test('the history ends where the sheet reads', async () => {
  const h = await (await get(`/v1/history?ticker=${A}&tf=1h&keys=rsi,dv_open_interest&candles=30`)).json(); assert.equal(h.t.length, 30); assert.equal(h.columns['rsi.rsi'].at(-1), fig(s1.room, '1h', 'rsi', 'rsi').v); assert.equal(h.columns['dv_open_interest.oi'].at(-1), fig(s1.room, '1h', 'dv_open_interest', 'oi').v);
});
test('the history is every candle held, with the indicators at their close; the start of a formula is left out where older candles exist', async () => {
  const ask = async (q: string) => { const r = await get(`/v1/history?${q}`); const body = await r.json() as any; return { status: r.status, body } };
  const { body: h } = await ask(`ticker=${A}&tf=1h&keys=rsi,dv_long_short`), b = s1.room.coins.get(A)!.frames.get('1h')!.bars, n = h.t.length;
  assert.equal(n, b.t.length); assert.deepEqual([h.t[n - 1], h.close[n - 1], h.high[5]], [b.t[n - 1], b.c[n - 1], b.h[5]]); assert.deepEqual(Object.keys(h.columns), ['rsi.rsi', 'dv_long_short.ls']);
  for (const c of Object.values<any[]>(h.columns)) assert.equal(c.length, n);
  const five5 = (await ask(`ticker=${A}&tf=5m`)).body, held = s1.room.coins.get(A)!.frames.get('5m')!.bars.t; assert.equal(five5.t[0], held[1500]); assert.equal(five5.t.at(-1), held.at(-1));
  const last = (await ask(`ticker=${A}&tf=1h&keys=rsi&candles=2`)).body; assert.deepEqual([last.t, last.columns['rsi.rsi']], [h.t.slice(-2), h.columns['rsi.rsi'].slice(-2)]); assert.equal((await ask(`ticker=${A}&tf=1h&candles=0`)).status, 422);
  // the top traders' share is published a day after its candle: on it, a test of the past would know the future (2026-12-28)
  assert.deepEqual(Object.keys((await ask(`ticker=${A}&tf=1h&keys=dv_ls_top,rsi`)).body.columns), ['rsi.rsi']);
  assert.equal((await ask(`ticker=${A}&tf=1h&keys=nope`)).status, 422); assert.equal((await ask(`ticker=${A}&tf=1h&keys=${ITEMS.slice(0, 13).map(x => x.key).join()}`)).status, 422); assert.equal((await ask('ticker=CRYPTO:NONE&tf=1h')).status, 404);
});
const post = (p: string, body: unknown) => fetch(base + p, { method: 'POST', headers: { [KEY_HEADER]: KEY }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const cond = (indicator: string, output: string | null, compare: string, op: string, level: number | null = null) => ({ indicator, output, compare, op, level });
test('where a condition reads the contract and another the price, the contract is waited for', async () => {
  const s = await stand([mkt(A)], T + 90, 120), both = { id: 'both', tickers: [A], timeframe: '1h', match: 'all', conditions: [cond('rsi', 'rsi', 'value', 'above', 0), cond('dv_open_interest', 'oi', 'value', 'above', 0)] } as any; await s.look();
  const at = (id: string, k: any[]) => { const x = s.room.check([{ ...both, id, conditions: k }], T + 95)[0].coins[0]; return [x.closes.at(-1)!.at, x.waits] }; assert.deepEqual(at('both', both.conditions), [T - 3600, true]); assert.deepEqual(at('price', [both.conditions[0]]), [T, false]); assert.deepEqual(at('contract', [both.conditions[1]]), [T - 3600, true]);
  s.set(T + 95, 0); await s.look(); assert.deepEqual(at('both', both.conditions), [T, false]); assert.equal(s.room.check([{ ...both, tickers: ['CRYPTO:NONE'] }])[0].coins.length, 0);
});
test('the alarms\' questions over the wire: the key, the answers, and what is wrong', async () => {
  const a = { id: '7', tickers: null, timeframe: '1h', match: 'all', conditions: [cond('dv_cvd_futures', 'delta', 'sd', 'above', 1)] }; assert.equal((await fetch(base + '/v1/check', { method: 'POST', body: '{}' })).status, 401);
  const j = await (await post('/v1/check', { alarms: [a] })).json(); assert.equal(j.alarms[0].id, '7'); assert.deepEqual(Object.keys(j.alarms[0].coins[0]), ['ticker', 'waits', 'closes']); assert.deepEqual(Object.keys(j.alarms[0].coins[0].closes[0]), ['at', 'met', 'known', 'each', 'now', 'beside', 'by', 'ago', 'then', 'was']);
  const two = await (await post('/v1/check', { alarms: [{ ...a, timeframe: '2h' }, a] })).json(); assert.match(two.alarms[0].error, /not a timeframe/); assert.deepEqual(two.alarms[1], j.alarms[0], 'one that cannot be read holds up no other');
  // the contract of this coin is held for 5 days by the hour and for 35 by 5 minutes: too little to judge an alarm on, and enough
  assert.deepEqual(await (await post('/v1/rehearse', { alarm: a, quiet_seconds: 0 })).json(), { days: 0, calls: 0, per_day: null, coins: [], without: [A], now: [] }); const five5 = { ...a, timeframe: '5m' };
  const p = await (await post('/v1/rehearse', { alarm: five5, quiet_seconds: 14400 })).json(); assert.ok(p.days >= 34 && p.calls > 30 && p.coins[0].rings === p.calls, JSON.stringify(p)); const all = await (await post('/v1/rehearse', { alarm: five5, quiet_seconds: 0 })).json(); assert.ok(all.calls >= p.calls);
  for (const [path, body, status] of [['/v1/check', {}, 422], ['/v1/check', 'x', 422], ['/v1/rehearse', { alarm: a }, 422], ['/v1/other', {}, 404], ['/health', {}, 404], ['/v1/check', 'x'.repeat(500_000), 413]] as const) { const r = await post(path, body); assert.equal(r.status, status, path); assert.ok((await r.json()).error.message.length > 10) }
});
test('the sheet as JSON and in words', async () => {
  const j = await (await get(`/v1/sheet?ticker=${A}&tf=1h`)).json(); assert.equal(j.frames.length, 1); assert.equal(j.frames[0].readings.rsi.rsi.kind, 'figure'); const t = await (await get(`/v1/sheet?ticker=${A}&as=text`)).text(); assert.match(t, /## 5m[\s\S]*### Momentum\nRelative Strength Index \(14\): RSI: [\d.]+, was [\d.]+/); assert.doesNotMatch(t, /undefined|NaN|null|\[object/); const map = await (await get('/v1/map?as=text')).text(); assert.match(map, /## AAA: /); assert.doesNotMatch(map, /undefined|NaN/); assert.match(map, / p\d/);
  assert.match(t, /Bollinger Bands \(20\): .*close [+-]?[\d.]+%/); assert.match(t, /## 1D[\s\S]*Volume Weighted Average Price \(from the start of the (month|quarter)\)/); assert.doesNotMatch(t, /, price [+-]/);
  assert.match(t, /CVD Futures: .*Taker buy minus sell, futures \(coins\): .* \[avg -?[\d.,KMB]+, [+-][\d.]+ sd, p\d+(, (ABOVE|BELOW) ITS LINE)?\]/); assert.match(t, /In \[ \], .*The last 300 instead of 100 for Funding Rate, Liquidations/); assert.ok(j.frames[0].readings.rsi.rsi.beside.sd !== null);
});
test('a wrong setting is named, never its value', () => {
  const env = { INDICATOR_WORKER_KEY: KEY, TERMINAL_URL: 'http://t:8080', TERMINAL_PROXY_KEY: KEY, INDICATOR_FILE_ORIGIN: 'https://*.example.com', ASSET_REDIS_URL: 'redis://u:p@r:6379' }; assert.equal(loadConfig(env).tickSeconds, 5);
  for (const [k, v] of [['INDICATOR_WORKER_KEY', 'short-secret'], ['TERMINAL_URL', 'http://a:b@c'], ['ASSET_REDIS_URL', 'http://secret'], ['INDICATOR_TICK_SECONDS', '1']]) assert.throws(() => loadConfig({ ...env, [k]: v }), (e: Error) => e.message.includes(k) && !e.message.includes(v === '1' ? '\u0000' : v), k);
});
test('no more coins join than the memory holds, those held stay, and the ones left out are named', async () => {
  const names = Array.from({ length: MOST_COINS + 3 }, (_, i) => `CRYPTO:C${i}`), said: any[] = []; let list = names.slice(0, 2);
  const room = new Room({ tickers: async () => list, files: async () => null, live: async () => { throw new Error('none') }, glance: async t => t.map(() => ({ mark: '', run: null })) }, 300_000, (_l, e, f) => said.push([e, f])); await room.tick(0); list = [...names].reverse(); await room.tick(3_600_000);
  assert.equal(room.coins.size, MOST_COINS); assert.ok(room.coins.has(names[0]) && room.coins.has(names[1])); assert.equal(room.health().left_out.length, 3); assert.equal(said.filter(([e]) => e === 'coins_left_out').length, 1);
});
