/* What an entry rule would have made on every candle there is (src/replay.ts): the way of a trade on made-up candles, and the whole way through the door against the past an AI is given. */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import type http from 'node:http';
import type net from 'node:net';
import { empty, TF_S } from '../src/bars.ts';
import { askOf, ruleOf, trades, walked } from '../src/replay.ts';
import type { Rule } from '../src/replay.ts';
import { askPast, askReplay, KEY_HEADER, makeServer, queue } from '../src/server.ts';
import { KEY, START } from './fakes.ts';
import { A, B, closers, DAY, end, mkt, stand, T } from './stand.ts';

after(async () => { for (const c of closers) await c() });
const TERMS = { cost_pct: .1, least_reward: 1.2 }, rsi = (op: string, level: number, more = {}) => ({ indicator: 'rsi', output: 'rsi', compare: 'value', op, level, ...more });
const entry = (over = {}) => ({ side: 'long', coins: null, timeframe: '1h', match: 'all', conditions: [rsi('crosses_above', 40)], stop_atr: 2, target_atr: 3, ...over });

const s = await stand([mkt(A, { whole: true }), mkt(B, { whole: true })], T + 90); await s.look();
const env = { ...process.env, INDICATOR_WORKER_KEY: KEY, TERMINAL_URL: s.up.url, TERMINAL_PROXY_KEY: KEY, INDICATOR_FILE_ORIGIN: s.up.url, ASSET_REDIS_URL: 'redis://127.0.0.1:1' };
const serve = async (replay = askReplay(undefined, env), room = s.room) => { const server: http.Server = makeServer(KEY, room, askPast(undefined, env), replay); await new Promise<void>(ok => server.listen(0, '127.0.0.1', ok)); closers.push(() => { server.closeAllConnections(); return new Promise(ok => server.close(ok)) }); return `http://127.0.0.1:${(server.address() as net.AddressInfo).port}` };
const base = await serve(), ask = async (over: object, at = base) => { const r = await fetch(`${at}/v1/replay`, { method: 'POST', headers: { [KEY_HEADER]: KEY }, body: JSON.stringify({ ticker: A, timeframe: '1h', rules: [{ id: '1', entry: entry(), hours: 48 }], ...TERMS, ...over }) }); return [r.status, await r.json()] as [number, any] };
const table = async (tf: string, keys: string) => { const [head, ...rows] = (await (await fetch(`${base}/v1/past?ticker=${A}&tf=${tf}&keys=${keys}`, { headers: { [KEY_HEADER]: KEY } })).text()).trimEnd().split('\n').map(l => l.split(',')); return rows.map(r => Object.fromEntries(head.map((h, i) => [h, i ? r[i] === '' ? NaN : +r[i] : Date.parse(r[i]) / 1000])) as Record<string, number>) };

/** hours of [open, high, low, close] */
const bars = (rows: number[][]) => { const b = empty(); rows.forEach(([o, h, l, c], i) => { b.t.push(i * 3600); b.o.push(o); b.h.push(h); b.l.push(l); b.c.push(c); b.v.push(1) }); return b };
const flat = [100, 100.5, 99.5, 100], ones = new Array(60).fill(1), rule = (over = {}, hours = 48) => ruleOf({ id: 'r', entry: entry(over), hours }) as Rule;
const net = (up: number, p: number, x: number) => 100 * (up * (x - p) - .001 * (x + p)) / p, made = (r: Rule, rows: number[][], at: number[], line: (k: string, i: number) => number | null = () => null) => trades(r, bars(rows), at.map(i => i * 3600), ones, line, TERMS), near = (got: [number, number][], want: [number, number][]) => { assert.deepEqual(got.map(x => x[0]), want.map(x => x[0] * 3600)); got.forEach((x, i) => assert.ok(Math.abs(x[1] - want[i][1]) < 1e-9, `${x[1]} and not ${want[i][1]}`)) };

test('a trade goes in at the next open and out at the stop, the target or when its time is over', () => {
  const r = rule(); near(made(r, [flat, flat, flat, [100, 104, 99, 103]], [1]), [[1, net(1, 100, 103)]]); near(made(r, [flat, flat, flat, [100, 101, 97, 98]], [1]), [[1, net(1, 100, 98)]]);
  near(made(r, [flat, flat, [100, 104, 97, 100]], [1]), [[1, net(1, 100, 98)]]);                                                                             // one candle reached both: the stop counts
  near(made(r, [flat, flat, flat, [96, 97, 95, 96]], [1]), [[1, net(1, 100, 96)]]); near(made(r, [flat, flat, flat, [105, 106, 104, 105]], [1]), [[1, net(1, 100, 105)]]);      // opened beyond it
  near(made(rule({}, 3), [flat, flat, flat, [100, 101, 99, 100.7], flat, flat], [1]), [[1, net(1, 100, 100.7)]]);
  const s = rule({ side: 'short' }); near(made(s, [flat, flat, [100, 101, 96, 97]], [1]), [[1, net(-1, 100, 97)]]); near(made(s, [flat, flat, [100, 102.5, 99, 100]], [1]), [[1, net(-1, 100, 102)]]);
  assert.deepEqual(made(r, [flat, flat, flat], [1]), [], 'its end is not in the candles yet'); assert.deepEqual(made(r, [flat, flat], [2]), [], 'no candle after it'); assert.deepEqual(trades(r, bars([flat, flat]), [3600], [null, null], () => null, TERMS), [], 'no ATR yet');
});
test('a second trade goes in while one is open, unless the rule says one at a time', () => {
  const rows = [flat, flat, flat, flat, [100, 104, 99, 103], flat, [100, 104, 99, 103]]; assert.deepEqual(made(rule(), rows, [1, 2, 5]).map(x => x[0] / 3600), [1, 2, 5]); assert.deepEqual(made(rule({ one_at_a_time: 'strategy' }), rows, [1, 2, 5]).map(x => x[0] / 3600), [1, 5]);
  assert.deepEqual(made(rule({ one_at_a_time: 'strategy' }), rows.slice(0, 4), [1, 2]), [], 'one that is still open holds the next one off too');
});
test('a stop and a target stand at a line where that is nearer, and a target too near leaves the trade out', () => {
  const at = { stop_at: { indicator: 'price', output: 'low', gap_atr: .5 }, target_at: { indicator: 'price', output: 'high' } }, r = rule(at), end_ = [100, 110, 90, 100], lines = (stop: number, target: number) => (k: string) => k === 'stop' ? stop : target;
  near(made(r, [flat, flat, end_], [1], lines(99.5, 102)), [[1, net(1, 100, 99)]]); near(made(r, [flat, flat, [100, 110, 99.5, 100]], [1], lines(99.5, 102)), [[1, net(1, 100, 102)]]);
  near(made(r, [flat, flat, end_], [1], lines(95, 120)), [[1, net(1, 100, 98)]]); near(made(r, [flat, flat, end_], [1], lines(101, 99)), [[1, net(1, 100, 98)]]);        // farther than the ATR, or passed: the ATR counts
  assert.deepEqual(made(r, [flat, flat, end_], [1], lines(99.5, 100.5)), []);
  const wide = trades(rule(), bars([flat, [100, 100, 99.85, 100], [100, 100.35, 99.85, 100]]), [3600], new Array(9).fill(.05), () => null, TERMS); near(wide, [[1, net(1, 100, 100.3)]]);        // a stop is no nearer than what going in and out costs, the target as many times farther
});
test('where its 5-minute candles are there a trade is followed as the engine follows it: in 5 minutes after the close', () => {
  const hours = [flat, flat, [100, 110, 90, 100], [100, 110, 90, 100], [100, 110, 90, 100]], five = (rows: Record<number, number[]>, n = 48, gone: number[] = [], start = 0) => { const b = empty(); for (let k = start; k < n; k++) { if (gone.includes(k)) continue; const [o, h, l, c] = rows[k] ?? [100, 100.2, 99.8, 100]; b.t.push(3600 + k * 300); b.o.push(o); b.h.push(h); b.l.push(l); b.c.push(c); b.v.push(1) } return b };
  const by = (fine: ReturnType<typeof five> | null, r = rule({}, 2), at = [2]) => trades(r, bars(hours), at.map(i => i * 3600), ones, () => null, TERMS, fine);      // the close is at 7200, candle 12 of the five begins there
  near(by(null), [[2, net(1, 100, 98)]]); near(by(five({ 12: [100, 100, 90, 101], 13: [101, 101.2, 100.8, 101], 20: [103, 104.5, 103, 104] })), [[2, net(1, 101, 104)]]);      // what came before it went in touches nothing, and its stop is laid from its own entry
  near(by(five({ 13: [100, 104, 97, 100] })), [[2, net(1, 100, 98)]]); near(by(five({ 20: [96, 97, 95, 96] })), [[2, net(1, 100, 96)]]); near(by(five({ 20: [104, 105, 103.5, 104] })), [[2, net(1, 100, 104)]]);
  near(by(five({ 37: [100.7, 109, 90, 100] })), [[2, net(1, 100, 100.7)]]);                                                        // two hours after it went in: at the open of that candle
  assert.deepEqual(by(five({}, 30)), [], 'its end is not in them yet, whatever the hours say'); near(by(five({ 14: [102, 105.5, 102, 102] }, 48, [13])), [[2, net(1, 102, 105)]]);        // nobody traded it for five minutes
  near(by(five({}, 48, [...Array(12).keys()].map(k => k + 12))), [[2, net(1, 100, 98)]]); near(by(five({}, 6)), [[2, net(1, 100, 98)]]); near(by(five({ 13: [101, 104, 101, 104] }, 48, [], 13)), [[2, net(1, 100, 98)]]);          // not for the whole hour, or not there yet: by the hours
  const one = rule({ one_at_a_time: 'strategy' }, 1.5), b = five({ 23: [103, 103.5, 103, 103] }, 60); assert.deepEqual(by(b, one, [2, 3]).map(x => x[0] / 3600), [2, 3], 'over at the very close: the next may go in'); assert.deepEqual(by(five({ 24: [103, 103.5, 103, 103] }, 60), one, [2, 3]).map(x => x[0] / 3600), [2]);
});
test('beside each trade: what other stops and targets would have made of the same entry, in R after costs', () => {
  const r = rule(), rows = [flat, flat, flat, [100, 104, 98.5, 103], [103, 112, 97.4, 100], ...new Array(60).fill(flat)], got = walked(r, bars(rows), [3600, 2 * 3600], ones, () => null, TERMS, null, { stops: [1, 2], times: [1.5, 5] });
  const R = (p: number, x: number, stop: number) => net(1, p, x) / (100 * stop / p + .2), round = (v: number) => Math.round(1000 * v) / 1000;
  // stop 1 ATR is reached at 99 by both; 2 ATR: its target 3 ATR first, or, the target 10 ATR away, the candle that came as low as 97.4: the stop counts
  assert.deepEqual(got.grid, [1, 2].map(() => [R(100, 99, 1), R(100, 99, 1), R(100, 103, 2), R(100, 98, 2), R(100, 103, 2)].map(round))); assert.deepEqual(got.trades, trades(r, bars(rows), [3600, 2 * 3600], ones, () => null, TERMS));
  const early = walked(r, bars(rows.slice(0, 4)), [3600], ones, () => null, TERMS, null, { stops: [2], times: [1.5, 5] }); assert.deepEqual(early.grid, [[round(R(100, 103, 2)), null, round(R(100, 103, 2))]], 'one of them is not over yet');
});
test('an order waits for its price as the engine keeps one: met from below or above, taken back after its time, and what came in its own candle counts against it', () => {
  // a short order 1 ATR above the close of 100, good for 2 candles; stop 2 ATR, target 3 ATR from 101
  const r = rule({ side: 'short', enter: { away_atr: 1, within: 2 } }); near(made(r, [flat, flat, [100, 101.4, 99.8, 100.4], [100, 100.2, 97.5, 98]], [1]), [[1, net(-1, 101, 98)]]);
  assert.deepEqual(made(r, [flat, flat, flat, [100, 104, 99, 103], flat], [1]), [], 'its time was over'); near(made(r, [flat, flat, [102, 102.2, 97, 98]], [1]), [[1, net(-1, 102, 99)]]);                   // it opened past the order: in at the open
  near(made(r, [flat, flat, [100, 103.5, 99, 103.2]], [1]), [[1, net(-1, 101, 103)]]);                                                                       // the stop in the same candle
  const down = [100, 101.2, 97.5, 99]; assert.deepEqual(made(r, [flat, flat, down], [1]), [], 'its low may have come before the order: no target yet'); near(made(r, [flat, flat, down, [99, 99.2, 97.9, 98]], [1]), [[1, net(-1, 101, 98)]]);
  // at a line, which stands where it stood at the close; a line that is not known makes no order
  const l = rule({ side: 'short', enter: { line: { indicator: 'ema', output: 'ema' }, within: 2 } }), rows = [flat, flat, [100, 100.9, 99.8, 100.4], [100, 100.2, 97, 97.5]]; near(made(l, rows, [1], k => k === 'enter' ? 100.8 : null), [[1, net(-1, 100.8, 97.8)]]); assert.deepEqual(made(l, rows, [1]), []);
  const got = walked(r, bars([flat, flat, [100, 101.4, 99.8, 100.4], [100, 100.2, 97.5, 98]]), [3600], ones, () => null, TERMS, null, { stops: [2], times: [1.5] }); assert.equal(got.grid[0][0], got.grid[0][1], 'the table goes in by the same order');
  for (const enter of [{ within: 2 }, { away_atr: 1 }, { away_atr: 1, within: 0 }, { away_atr: 1, within: 301 }, { line: { indicator: 'ema', output: 'nope' }, within: 2 }]) assert.equal(typeof ruleOf({ id: 'r', entry: entry({ enter }), hours: 48 }), 'string', JSON.stringify(enter));
});
test('… and on 5-minute candles from 5 minutes after the close on', () => {
  const r = rule({ side: 'short', enter: { away_atr: 1, within: 1 } }), five = (at: Record<number, number[]>, n: number) => { const b = empty(); for (let i = 0; i < n; i++) { const [o, h, l, c] = at[i] ?? flat; b.t.push(i * 300); b.o.push(o); b.h.push(h); b.l.push(l); b.c.push(c); b.v.push(1) } return b };
  const by = (f: ReturnType<typeof five>) => trades(r, bars([flat, flat, flat, flat, flat]), [2 * 3600], ones, () => null, TERMS, f).map(x => x[1]), same = (got: number[], want: number[]) => { assert.equal(got.length, want.length); got.forEach((x, i) => assert.ok(Math.abs(x - want[i]) < 1e-9, `${x} ${want[i]}`)) };
  same(by(five({ 24: [100, 101.5, 100, 100] }, 60)), []);                                                                                                    // the candle of the close itself: no order stands yet
  same(by(five({ 26: [100, 101.5, 100, 100], 30: [100, 100, 97.5, 98] }, 60)), [net(-1, 101, 98)]); same(by(five({ 36: [100, 101.5, 100, 100], 40: [100, 100, 97, 98] }, 60)), []);               // an hour after the close it is taken back
});
test('a rule or a question that cannot be read says why', () => {
  assert.match(ruleOf({ id: 'r', entry: entry({ conditions: [rsi('above', 1, { indicator: 'nope' })] }), hours: 48 }) as string, /nope/); assert.match(ruleOf({ id: 'r', entry: entry({ side: 'up' }), hours: 48 }) as string, /long or short/); assert.match(ruleOf({ id: 'r', entry: entry({ stop_atr: 0 }), hours: 48 }) as string, /above 0/);
  assert.match(ruleOf({ id: 'r', entry: entry({ stop_at: { indicator: 'ema', output: 'nope' } }), hours: 48 }) as string, /line of the stop/); const ok = { ticker: A, timeframe: '1h', rules: [{ id: '1', entry: entry(), hours: 48 }], ...TERMS }; assert.equal(typeof askOf(ok), 'object'); assert.deepEqual((askOf({ ...ok, grid: { stops: [1], times: [2], more: 1 } }) as any).grid, { stops: [1], times: [2] });
  for (const bad of [{ grid: { stops: [1] } }, { grid: { stops: [0], times: [2] } }, { grid: { stops: new Array(9).fill(1), times: [2] } }, { ticker: 1 }, { timeframe: '2h' }, { rules: [] }, { cost_pct: null }, { rules: [{ id: '1', entry: entry({ timeframe: '4h' }), hours: 48 }] }]) assert.equal(typeof askOf({ ...ok, ...bad }), 'string', JSON.stringify(bad));
});

test('through the door: the trades an AI counts by itself on the past it is given, on 5-minute candles where they are there', async () => {
  const rows = await table('1h', 'rsi,atr'), fine = await table('5m', ''), [status, j] = await ask({ rules: [{ id: '1', entry: entry(), hours: 48 }, { id: '2', entry: entry({ one_at_a_time: 'strategy' }), hours: 48 }], grid: { stops: [1, 2], times: [1.5, 4] } }); assert.equal(status, 200); const [all, alone] = j.rules, want: [number, number][] = []; let followed = 0;
  for (let i = 1; i + 1 < rows.length; i++) {
    if (!(rows[i]['rsi.rsi'] > 40 && rows[i - 1]['rsi.rsi'] <= 40 && rows[i]['atr.atr'] > 0)) continue; const close = rows[i].time + 3600, a = rows[i]['atr.atr'], five = close >= all.fine, way = five ? fine.filter(k => k.time >= close + 300) : rows.slice(i + 1, i + 49), p = way[0]?.open, stop = p - 2 * a, goal = p + 3 * a; let x = NaN; if (p === undefined) continue;
    for (const k of way) { if (five && k.time >= way[0].time + 48 * 3600) { x = k.open; break } x = k !== way[0] && (k.open <= stop || k.open >= goal) ? k.open : k.low <= stop ? stop : k.high >= goal ? goal : !five && k === way[47] ? k.close : NaN; if (!Number.isNaN(x)) break }
    if (!Number.isNaN(x)) { want.push([close, net(1, p, x)]); followed += +five }
  }
  assert.ok(want.length > 15, `${want.length}`); assert.ok(followed > 2, `${followed} on 5-minute candles`); assert.equal(typeof all.fine, 'number'); assert.deepEqual(all.trades.map((t: number[]) => t[0]), want.map(t => t[0])); all.trades.forEach((t: number[], i: number) => assert.ok(Math.abs(t[1] - want[i][1]) < .02, `${t} and not ${want[i]}`));
  // the rule's own stop and target are among those of the grid: the same trade, and in R what its percent is of the risk
  assert.equal(all.grid.length, all.trades.length); all.grid.forEach((g: number[], i: number) => { assert.equal(g.length, 5); assert.equal(g[2], g[4]); assert.equal(Math.sign(g[4]), Math.sign(all.trades[i][1])) });
  assert.ok(alone.trades.length < all.trades.length && alone.trades.length > 5); assert.equal(all.until, end); assert.ok(all.since >= START && all.since < START + 5 * DAY);
});
test('a trade is followed on the very 5-minute candles a test is handed, older files and all', async () => {
  const from = START + 3 * DAY + 7200, o = await stand([mkt(A, { whole: true, opens: end - 10 * DAY })], T + 90); o.state.past = Object.fromEntries(['5m', '1h'].map(tf => [tf, { from, price: START, begins: { c: from } }])); await o.look();
  const e = { ...env, TERMINAL_URL: o.up.url, INDICATOR_FILE_ORIGIN: o.up.url }, server: http.Server = makeServer(KEY, o.room, askPast(undefined, e), askReplay(undefined, e)); await new Promise<void>(ok => server.listen(0, '127.0.0.1', ok)); closers.push(() => { server.closeAllConnections(); return new Promise(ok => server.close(ok)) }); const at = `http://127.0.0.1:${(server.address() as net.AddressInfo).port}`;
  const [status, j] = await ask({}, at), file = async (q: string) => Date.parse((await (await fetch(`${at}/v1/past?ticker=${A}&tf=5m&keys=atr${q}`, { headers: { [KEY_HEADER]: KEY } })).text()).split('\n')[1].split(',')[0]) / 1000; assert.equal(status, 200); assert.equal(j.rules[0].fine, await file('&since=count')); assert.equal(j.rules[0].fine, from); assert.ok(await file('') > from);
});
test('a rule that asks for more before it, of another coin, of a longer timeframe and of the contract goes in where the live judge rings', async () => {
  const e = entry({ conditions: [rsi('above', 45), { indicator: 'price', output: null, compare: 'value', op: 'above', level: 0, than: { indicator: 'ema', output: 'ema' } }, { indicator: 'rsi', output: 'rsi', compare: 'value', op: 'above', level: 40, timeframe: '4h' }, { indicator: 'rsi', output: 'rsi', compare: 'value', op: 'above', level: 30, ticker: B }], setup: { within: 24, conditions: [{ indicator: 'dv_open_interest', output: 'oi', compare: 'value', op: 'above', level: 0, over: { how: 'change', n: 6 } }, rsi('below', 45)] } }), [status, j] = await ask({ rules: [{ id: '1', entry: e, hours: 48 }] }); assert.equal(status, 200, JSON.stringify(j)); assert.equal(j.rules[0].error, undefined, j.rules[0].error); assert.ok(j.rules[0].trades.length > 5, `${j.rules[0].trades.length}`);
  const { rules: _, ...rest } = j; assert.deepEqual(rest, { ticker: A, timeframe: '1h' }); const live = (await s.room.rehearse({ id: '1', tickers: [A], timeframe: '1h', match: 'all', conditions: e.conditions, setup: (e as any).setup } as any, 0)); assert.ok(live.days > 10); const inside = j.rules[0].trades.length; assert.ok(live.coins[0].rings >= inside - 60 && live.coins[0].rings > 0);
});
test('a past is not counted before the coins of its rules were read: where their older files begin is not known yet (ERRORS M2080)', async () => {
  const o = await stand([mkt(A, { whole: true }), mkt(B, { whole: true })], T + 90); await o.look(); const at = await serve(askReplay(undefined, env), o.room), unread = async (t: string, what: () => Promise<unknown>) => { const c = o.room.coins.get(t)!, p = c.published; c.published = null; c.error = 'starting'; try { return await what() } finally { c.published = p; c.error = null } };
  const code = async (rules?: object) => { const [n, j] = await ask(rules ?? {}, at); return [n, j.error?.code] }, withB = { rules: [{ id: '1', entry: entry({ conditions: [rsi('above', 30, { ticker: B })] }), hours: 48 }] };
  assert.deepEqual(await unread(A, () => code()), [404, 'STARTING']); assert.deepEqual(await unread(B, () => code(withB)), [404, 'STARTING']); assert.deepEqual(await unread(B, () => code()), [200, undefined], 'a coin no rule reads holds nothing up'); assert.deepEqual(await code(withB), [200, undefined]);
  const csv = (q: string) => unread(A, async () => (await fetch(`${at}/v1/past?ticker=${A}&tf=1h&keys=rsi${q}`, { headers: { [KEY_HEADER]: KEY } })).status); assert.equal(await csv('&since=count'), 404); assert.equal(await csv(''), 200);
});
test('what costs one rule does not cost the others, and a past that cannot be counted is no answer', async () => {
  const [, j] = await ask({ rules: [{ id: 'bad', entry: entry({ conditions: [rsi('above', 1, { indicator: 'nope' })] }), hours: 48 }, { id: 'away', entry: entry({ conditions: [rsi('above', 30, { ticker: 'CRYPTO:GONE' })] }), hours: 48 }, { id: 'good', entry: entry(), hours: 48 }] }); assert.match(j.rules[0].error, /nope/); assert.match(j.rules[1].error, /CRYPTO:GONE 1h/); assert.ok(j.rules[2].trades.length > 5);
  assert.equal((await ask({ ticker: 'CRYPTO:NO' }))[0], 404); assert.equal((await ask({ rules: [] }))[0], 422);
  const dead = async (js: string, inTurn = queue()) => ask({}, await serve(askReplay(['-e', js], env, inTurn))); assert.deepEqual((await dead('process.stderr.write("no files"); process.exit(1)')), [503, { error: { code: 'NOT_COUNTED', message: `The past of ${A} 1h could not be counted: no files` } }]); assert.equal((await dead(''))[0], 503); assert.equal((await dead('process.stdout.write("[1")'))[0], 503);
  assert.equal((await ask({}))[0], 200, 'the next one is answered');
});
test('one past at a time, whoever asks, and the sheets are answered meanwhile', async () => {
  const line = queue(), order: string[] = [], slow = (n: string) => line(async () => { order.push(`${n} begins`); await new Promise(ok => setTimeout(ok, 20)); order.push(`${n} ends`); if (n === 'b') throw new Error('b') }); const got = await Promise.allSettled([slow('a'), slow('b'), slow('c')]); assert.deepEqual(order, ['a begins', 'a ends', 'b begins', 'b ends', 'c begins', 'c ends']); assert.deepEqual(got.map(g => g.status), ['fulfilled', 'rejected', 'fulfilled']);
  let done = false; const counting = ask({}).then(() => { done = true }), sheet = await fetch(`${base}/v1/sheet?ticker=${A}`, { headers: { [KEY_HEADER]: KEY } }); assert.equal(sheet.status, 200); assert.equal(done, false); await counting;
});
test('of each trade, when asked: when it was over and by what', async () => {
  const r = rule({}, 3), ends = (rows: number[][], q = r, fine: ReturnType<typeof bars> | null = null) => walked(q, bars(rows), [3600], ones, () => null, TERMS, fine).ends;
  assert.deepEqual(ends([flat, flat, flat, [100, 104, 99, 103]]), [[4 * 3600, 'target']]); assert.deepEqual(ends([flat, flat, [100, 104, 97, 100]]), [[3 * 3600, 'stop']], 'one candle reached both: the stop counts');
  assert.deepEqual(ends([flat, flat, flat, [96, 97, 95, 96]]), [[4 * 3600, 'stop']], 'opened beyond it'); assert.deepEqual(ends([flat, flat, flat, [105, 106, 104, 105]]), [[4 * 3600, 'target']]); assert.deepEqual(ends([flat, flat, flat, flat, flat, flat]), [[4 * 3600, 'time']]);
  const s = rule({ side: 'short' }, 3); assert.deepEqual(ends([flat, flat, [100, 101, 96, 97]], s), [[3 * 3600, 'target']]); assert.deepEqual(ends([flat, flat, [100, 102.5, 99, 100]], s), [[3 * 3600, 'stop']]); assert.deepEqual(ends([flat, flat], r), [], 'not over yet');
  const five = (k: number, row: number[]) => { const b = empty(); for (let i = 0; i < 60; i++) { const [o, h, l, c] = i === k ? row : flat; b.t.push(3600 + i * 300); b.o.push(o); b.h.push(h); b.l.push(l); b.c.push(c); b.v.push(1) } return b };      // in at 3900, the second of them
  assert.deepEqual(ends([flat, flat, flat, flat, flat], r, five(7, [100, 104, 99, 103])), [[3600 + 8 * 300, 'target']]); assert.deepEqual(ends([flat, flat, flat, flat, flat], r, five(7, [100, 101, 97, 98])), [[3600 + 8 * 300, 'stop']]); assert.deepEqual(ends([flat, flat, flat, flat, flat], r, five(99, flat)), [[3900 + 3 * 3600, 'time']]);
  // through the door: beside the same trades, and only when asked
  const [, plain] = await ask({}), [code, got] = await ask({ ends: true }); assert.equal(code, 200); assert.ok(got.rules[0].trades.length > 3); assert.deepEqual(got.rules[0].trades, plain.rules[0].trades); assert.equal(plain.rules[0].ends, undefined); assert.equal(got.rules[0].ends.length, got.rules[0].trades.length);
  got.rules[0].ends.forEach(([over, why]: [number, string], i: number) => { const [at, pct] = got.rules[0].trades[i]; assert.ok(over > at && over <= at + 48 * 3600 + 300 && ['target', 'stop', 'time'].includes(why)); if (why === 'target') assert.ok(pct > 0); if (why === 'stop') assert.ok(pct < 0) });
  assert.equal((await ask({ ends: 'yes' }))[0], 422);
});
