/* The past of a coin: the whole published one as CSV from a process of its own, and the sheet of a moment. */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import type http from 'node:http';
import type net from 'node:net';
import { slice, STEP } from '../src/bars.ts';
import { ITEMS, itemOf } from '../src/catalog.ts';
import { framesFor } from '../src/past.ts';
import { KEY_HEADER, makeServer, askPast } from '../src/server.ts';
import { fold, KEY, START } from './fakes.ts';
import { A, closers, DAY, end, five, made, mkt, stand, T } from './stand.ts';

after(async () => { for (const c of closers) await c() });
const s = await stand([mkt(A, { whole: true })], T + 90); await s.look();
const env = { ...process.env, INDICATOR_WORKER_KEY: KEY, TERMINAL_URL: s.up.url, TERMINAL_PROXY_KEY: KEY, INDICATOR_FILE_ORIGIN: s.up.url, ASSET_REDIS_URL: 'redis://127.0.0.1:1' };
const serve = async (past: ReturnType<typeof askPast>, room = s.room) => { const server: http.Server = makeServer(KEY, room, past); await new Promise<void>(ok => server.listen(0, '127.0.0.1', ok)); closers.push(() => { server.closeAllConnections(); return new Promise(ok => server.close(ok)) }); return `http://127.0.0.1:${(server.address() as net.AddressInfo).port}` };
const base = await serve(askPast(undefined, env)), get = (path: string, at = base) => fetch(at + path, { headers: { [KEY_HEADER]: KEY } });
const start35 = START + 35 * DAY;
const table = (text: string) => { const [head, ...rows] = text.trimEnd().split('\n').map(l => l.split(',')); return { head, rows, at: (r: string[], k: string) => r[head.indexOf(k)] } };

test('the published past is every candle of the files with the values of a sheet at their close', async () => {
  const r = await get(`/v1/past?ticker=${A}&tf=5m&keys=rsi,dv_cvd_futures,dv_trap,dv_ls_top`), t = table(await r.text()); assert.equal(r.status, 200); assert.match(r.headers.get('content-type')!, /csv/);
  assert.equal(t.rows.length, (end - START) / STEP); assert.equal(s.room.health().coins[0].frames[0].past, t.rows.length, 'as many as was said'); assert.equal(t.rows[0][0], new Date(START * 1000).toISOString().slice(0, 19) + 'Z'); assert.ok(t.head.includes('dv_trap.share') && !t.head.includes('dv_ls_top.top'), 'what is known a day later is not in it');
  const i = t.rows.length - 1, last = t.rows[i], then = (await s.room.then(A, end, ['5m']))!.frames[0]; assert.equal(then.closed_at, end); assert.equal(+t.at(last, 'close'), five.c[i]);
  for (const [k, o] of [['rsi', 'rsi'], ['dv_cvd_futures', 'delta'], ['dv_trap', 'share']]) assert.equal(+t.at(last, `${k}.${o}`), (then.readings.get(k)!.find(x => x.k === o)!.r as any).v, k);
  assert.ok(Math.abs(+t.at(last, 'dv_cvd_futures.delta') / made[i][2]! - 1) < 1e-5);
});
test('a past begins on the day it is asked from, price and contract together, with the values the whole history gives', async () => {
  const from = START + 3 * DAY + 7200, o = await stand([mkt(A, { whole: true, opens: end - 10 * DAY })], T + 90); o.state.past = { '5m': { from, price: START, begins: { c: from, oi: from } }, '1h': { from, price: START, begins: { c: from } } }; await o.look();
  const at = await serve(askPast(undefined, { ...env, TERMINAL_URL: o.up.url, INDICATOR_FILE_ORIGIN: o.up.url }), o.room), keys = 'rsi,ema,dv_trap,dv_cvd_futures,dv_ls_zscore', day = (t: number) => new Date(t * 1000).toISOString().slice(0, 10), past = async (q: string, url = at) => table(await (await get(`/v1/past?ticker=${A}&tf=5m&keys=${keys}${q}`, url)).text());
  assert.deepEqual(o.room.health().coins[0].frames[0].reach, { from, begins: { c: from, oi: from } }); const usual = await past(''), whole = await past('', base), sums = new Set(['dv_cvd_futures.cvd', 'dv_cvd_futures.cvd_ma']), first = (t: { rows: string[][] }) => Date.parse(t.rows[0][0]) / 1000;
  assert.equal(first(usual), end - 10 * DAY + 1500 * STEP, 'what a chart opens with, without the candles a formula settles in');
  const late = await past(`&since=${day(start35)}`); assert.equal(first(late), start35); assert.equal(late.rows.length, (end - start35) / STEP); const same = new Map(whole.rows.map(r => [r[0], r])); let seen = 0;
  // a sum counts from its first candle, wherever that is
  for (const r of late.rows) for (const [i, h] of late.head.entries()) { if (sums.has(h)) continue; seen++; const w = whole.at(same.get(r[0])!, h); assert.ok(r[i] === w || Math.abs(+r[i] - +w) <= 1e-5 * Math.max(Math.abs(+w), 1), `${h} at ${r[0]}: ${r[i]} and ${w}`) } assert.ok(seen > 2000);
  const early = await past('&since=2020-01-01'); assert.equal(first(early), Math.ceil(from / STEP) * STEP, 'from where both are there'); const some = await past(`&since=${day(start35)}&until=${day(start35 + DAY)}`); assert.equal(some.rows.length, 2 * DAY / STEP); assert.deepEqual(some.rows[5], late.rows[5]);
  // as a count of a rule reads it: from where that begins, and, where no more than a chart's is published, all of that. ERRORS M2069: the tests of the AIs had a month of 5 minutes where the count followed trades on a year of them
  const counted = await past('&since=count'); assert.equal(first(counted), Math.ceil(from / STEP) * STEP); assert.deepEqual(counted.rows, early.rows); assert.deepEqual((await past('&since=count', base)).rows, whole.rows); assert.equal((await past(`&since=count&until=${day(start35)}`)).rows.length, late.rows.length ? (start35 + DAY - first(counted)) / STEP : -1);
  // days of which there is nothing are a question to put right, with the day it begins on, whatever the timeframe (claude-8 asked four times for each of three coins, and was told of a failure)
  for (const tf of ['5m', '1h']) for (const q of [`&since=2020-01-01&until=${day(from - DAY)}`, `&since=count&until=${day(from - DAY)}`, '&since=2099-01-01']) { const r = await get(`/v1/past?ticker=${A}&tf=${tf}&keys=rsi${q}`, at), said = await r.text(); assert.equal(r.status, 422, tf + q); assert.ok(said.includes(`nothing of ${A} ${tf} on the days you named: it begins on ${day(from)}`), said) }
  // a file holds a year of 5 minutes at most, and the answer says how to take the rest
  const long = await get(`/v1/past?ticker=${A}&tf=5m&keys=rsi&since=2020-01-01`, base); assert.equal(long.status, 422); assert.match(await long.text(), /one file holds at most 105,408, 366 days of 5m\. Take it in parts/);
  assert.equal((await get(`/v1/past?ticker=${A}&tf=5m&keys=rsi&since=2026-01-01&until=2026-12-31`)).status, 200);
  for (const q of ['&since=2020', '&since=2020-13-41', '&since=2020-01-01&until=now']) assert.equal((await get(`/v1/past?ticker=${A}&tf=5m&keys=rsi${q}`, at)).status, 422, q);
});
test('a day to begin on never gives less than none, and what is said is what is given', async () => {
  const opens = end - 10 * DAY, usual = opens + 1500 * STEP, day = 86400, first = (t: { rows: string[][] }) => Date.parse(t.rows[0][0]) / 1000;
  // its contract began after what a chart opens with (GRAM, 1h); its price began when the coin was older already, so its first candles have no settled value (PEPE); a young coin with nothing before it
  for (const [name, reach, want] of [['late contract', { from: end - 2 * day, price: START, begins: { c: end - 2 * day } }, usual], ['late price', { from: START + 20 * day, price: START + 20 * day, begins: { c: START + 19 * day } }, START + 20 * day + 1500 * STEP], ['young', { from: START, price: START, begins: { c: START } }, START]] as const) {
    const o = await stand([mkt(A, { whole: true, opens })], T + 90); o.state.past = { '5m': reach }; await o.look(); const at = await serve(askPast(undefined, { ...env, TERMINAL_URL: o.up.url, INDICATOR_FILE_ORIGIN: o.up.url }), o.room), past = async (q: string) => table(await (await get(`/v1/past?ticker=${A}&tf=5m&keys=rsi,dv_trap${q}`, at)).text());
    const said = o.room.health().coins[0].frames[0], [none, all] = [await past(''), await past('&since=2020-01-01')]; assert.equal(said.reach!.from, want, name); assert.equal(first(all), want, name); assert.equal(none.rows.length, said.past); assert.ok(all.rows.length >= none.rows.length, name); if (want === usual) assert.deepEqual(all.rows, none.rows);
  }
});
test('a past may hold every indicator there is: which of them matter most is asked of all', async () => {
  const every = ITEMS.filter(x => x.outs.length).map(x => x.key), r = await get(`/v1/past?ticker=${A}&tf=1h&keys=${every.join()}`), t = table(await r.text()); assert.equal(r.status, 200); assert.ok(every.length > 60);
  const parts = new Map<string, string>(); for (let i = 0; i < every.length; i += 12) { const p = table(await (await get(`/v1/past?ticker=${A}&tf=1h&keys=${every.slice(i, i + 12).join()}`)).text()); p.head.forEach(h => parts.set(h, p.at(p.rows.at(-1)!, h))) }
  assert.deepEqual(new Set(t.head), new Set(parts.keys()), 'the columns that parts of twelve give'); for (const [h, v] of parts) assert.equal(t.at(t.rows.at(-1)!, h), v, h);
  assert.equal((await get(`/v1/history?ticker=${A}&tf=1h&keys=${every.join()}`)).status, 422, 'what is held in the service itself is asked for in small parts');
});
test('the share of the trap is the longs\' part of both, in points from half', async () => {
  const r = (await s.room.then(A, end, ['1h']))!.frames[0].readings.get('dv_trap')!, v = (k: string) => (r.find(x => x.k === k)!.r as any).v, l = -v('trap_l'), h = v('trap_s'); assert.ok(l > 0 && h > 0); assert.ok(Math.abs(v('share') - (100 * l / (l + h) - 50)) < .01); assert.ok(!itemOf('dv_trap')!.outs.some(o => o.k === 'ratio'), 'the same once more');
});
test('a moment of the past reads what a sheet read then, and nothing of what came after', async () => {
  const at = T - 5 * DAY, was = await stand([mkt(A, { whole: true, published: end - 5 * DAY })], at + 90); await was.look();
  const now = (await s.room.then(A, at, ['15m', '1h']))!, old = was.room.sheet(A, ['15m', '1h'])!; assert.deepEqual(now.frames.map(f => f.closed_at), [at, at]); const wrong: string[] = []; let seen = 0;
  // sums since the first candle and the ratios of the 30 days before the files begin where each publication begins: their level is not compared
  now.frames.forEach((f, i) => { for (const [k, list] of old.frames[i].readings) for (const x of list) { const y = f.readings.get(k)?.find(q => q.k === x.k); if ((x.kind !== 'figure' && x.kind !== 'line') || k === 'dv_ls_zscore' || k === 'dv_ls_top') continue; seen++; const a = (x.r as any).v, b = (y?.r as any)?.v; if (!(Math.abs(a - b) <= 1e-4 * Math.abs(a))) wrong.push(`${f.tf} ${k}.${x.k} ${a} ${b}`) } });
  assert.ok(seen > 100, `${seen}`); assert.deepEqual(wrong, []);
  assert.equal((await s.room.then(A, START + DAY, ['1h']))!.frames.length, 0, 'before the candles held'); assert.equal(await s.room.then('CRYPTO:NO', at, ['1h']), null);
  const r = await get(`/v1/then?ticker=${A}&at=${at}&tf=1h`), j: any = await r.json(); assert.equal(j.frames[0].readings.rsi.rsi.kind, 'figure'); assert.equal((await get(`/v1/then?ticker=${A}&at=x&tf=1h`)).status, 422);
});
test('wrong questions are refused, a process that fails is an error and not half a file', async () => {
  for (const [q, code] of [[`ticker=${A}&tf=2h`, 422], [`ticker=${A}&tf=1h&keys=nope`, 422], ['ticker=CRYPTO:NO&tf=1h', 404]] as const) assert.equal((await get(`/v1/past?${q}`)).status, code, q);
  const says = async (js: string) => get(`/v1/past?ticker=${A}&tf=1h`, await serve(askPast(['-e', js], env)));
  assert.equal((await says('process.stderr.write("no files"); process.exit(1)')).status, 500); assert.equal((await says('')).status, 500, 'nothing was written');
  const cut = await says('process.stdout.write(require("zlib").gzipSync("time,open").subarray(0, 12), () => setTimeout(() => process.exit(1), 200))'); assert.equal(cut.status, 200); await assert.rejects(cut.text());
  assert.equal((await get(`/v1/past?ticker=${A}&tf=1D`)).status, 200, 'the next one is answered');
});
test('questions at once are answered one after another', async () => { const all = await Promise.all(['1h', '4h', '1D'].map(tf => get(`/v1/past?ticker=${A}&tf=${tf}&keys=rsi`).then(async r => table(await r.text()).rows.length))); assert.deepEqual(all, ['1h', '4h', '1D'].map(tf => fold(slice(five, 0, (end - START) / STEP), tf).t.length)) });
test('the timeframes an indicator reads beside its own are read with it', () => { assert.deepEqual(framesFor('1h', ['rsi']), ['1h', '1D']); assert.ok(framesFor('5m', ['alpha_smi_mtf']).length > 2) });
