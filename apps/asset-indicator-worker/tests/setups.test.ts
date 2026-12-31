/* The strategies of the owner's Setups table (src/setups.ts) on made-up coins: their signals and their trades are those of the count of the past (replay.ts), a row between two closes is that of the candle that runs, and the door. The five
   rules are those the owner chose on 2026-12-31 (setups_rules.json); the others go in often, for the comparison. */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type http from 'node:http';
import type net from 'node:net';
import { alarmOf, all, placeOf, rings } from '../src/alarm.ts';
import type { Alarm } from '../src/alarm.ts';
import { STEP, TF_S } from '../src/bars.ts';
import { itemOf } from '../src/catalog.ts';
import { ruleOf, trades } from '../src/replay.ts';
import type { Rule } from '../src/replay.ts';
import { KEY_HEADER, makeServer } from '../src/server.ts';
import { AT_TOUCH, MOST_ROWS, Setups, spotsOf } from '../src/setups.ts';
import type { AskRule } from '../src/setups.ts';
import { figures, named, sentence } from '../src/setup-words.ts';
import { contractOf, hashes, KEY, walk } from './fakes.ts';
import { closers, DAY, days, end, mkt, stand, T } from './stand.ts';

after(async () => { for (const c of closers) await c() });
const A = 'CRYPTO:AAA', BTC = 'CRYPTO:BTC', FIVE: AskRule[] = JSON.parse(fs.readFileSync(new URL('./setups_rules.json', import.meta.url), 'utf8'));
const coin = (ticker: string, seed: number, unit: number) => { const five = walk(seed, days * 288, unit); return mkt(ticker, { five, contract: contractOf(five, seed + 100, unit), whole: true }) };
const now = T + 7 * 3600 + 90, s = await stand([coin(BTC, 100, 500), coin(A, 101, 20)], now); await s.look(); const S = new Setups(s.room);
const px = (output: string | null, op: string, than: object, more = {}) => ({ indicator: 'price', output, compare: 'value', op, level: null, than, ...more }), fig = (indicator: string, output: string, op: string, level: number, more = {}) => ({ indicator, output, compare: 'value', op, level, ...more });
const rule = (id: string, timeframe: string, conditions: object[], more: object = {}, hours = 24): AskRule => ({ id, version: 1, name: id, coins: [A], entry: { side: 'long', timeframe, conditions, stop_atr: 1.5, target_atr: 3, ...more }, hours });
const OFTEN: AskRule[] = [
  rule('ema', '1h', [fig('ema', 'ema', 'crosses_above', 0)]), rule('ema_short', '1h', [fig('ema', 'ema', 'crosses_below', 0)], { side: 'short' }),
  rule('bounce', '1h', [px(null, 'crosses_above', { indicator: 'price', output: 'high', setup: true })], { setup: { within: 6, conditions: [px('low', 'below', { indicator: 'price', output: 'low', over: { how: 'min', n: 12 }, before: 1 })] } }),
  rule('chain', '15m', [fig('rsi', 'rsi', 'above', 50), px(null, 'above', { indicator: 'price', output: 'open' })], { setup: { within: 12, conditions: [fig('rsi', 'rsi', 'crosses_above', 40)], setup: { within: 24, conditions: [px('low', 'below', { indicator: 'price', output: 'low', over: { how: 'min', n: 24 }, before: 1 })] } } }),
  rule('two_coins', '1h', [fig('ema', 'ema', 'above', 0, { ticker: BTC }), fig('rsi', 'rsi', 'crosses_above', 50), fig('ema', 'ema', 'above', -20, { timeframe: '4h' })]),
  rule('flags', '1h', [fig('dv_liquidations', 'bar_s', 'above', .5, { within: 4 }), fig('dv_open_interest', 'change', 'below', 0)]), rule('places', '1h', [{ indicator: 'dv_cvd_futures', output: 'delta', compare: 'percentile', op: 'above', level: 80 }, fig('dv_cvd_spot', 'delta', 'above', 0, { over: { how: 'sum', n: 6 } })]),
];
/** the signals and the trades of a rule by the functions that count its past */
function counted(r: AskRule, since: number) {
  const q = ruleOf({ id: r.id, entry: { ...r.entry, coins: null }, hours: r.hours }) as Rule, a = q.alarm, keys = new Map<string, Set<string>>(), put = (t: string, tf: string, k: string) => { const id = `${t}|${tf}`; keys.set(id, (keys.get(id) ?? new Set()).add(k)) }; put(A, a.timeframe, 'atr');
  for (const c of all(a)) { const p = placeOf(a, c, A); for (const k of [c.indicator, c.than?.indicator]) if (k && k !== 'price') put(p.ticker, p.tf, k); if (!keys.has(`${p.ticker}|${p.tf}`)) keys.set(`${p.ticker}|${p.tf}`, new Set()) }
  const pasts = new Map([...keys].map(([id, k]) => { const [t, tf] = id.split('|'); return [id, s.room.pastFor(t, tf, [...k].map(x => itemOf(x)!))!] as const })), own = pasts.get(`${A}|${a.timeframe}`)!;
  const at = rings(a, own.bars, all(a).map(c => { const p = placeOf(a, c, A); return pasts.get(`${p.ticker}|${p.tf}`)! }), own.from, 0).at.filter(t => t > since); return { at, up: q.up, made: trades({ ...q, alone: false }, own.bars, at, own.values.get('atr')!.atr as any, () => null, { cost_pct: .1, least_reward: 0 }, s.room.coins.get(A)!.frames.get('5m')!.bars) };
}

test('its signals are the closes the count of the past goes in at, and its trades end where that one ends them', async () => {
  const since = now - 30 * DAY, got = await S.exchange({ rules: [...OFTEN, ...FIVE], trades: [], since }) as any; assert.deepEqual(got.errors, {}); let many = 0, followed = 0;
  for (const r of [...OFTEN, ...FIVE]) {
    const mine = got.signals.filter((x: any) => x.setup === r.id), c = counted(r, since); assert.deepEqual(mine.map((x: any) => x.t + STEP), c.at, r.id); many += mine.length;
    const back = (await S.exchange({ rules: [{ ...r, coins: [] }], since: now, trades: mine.map((x: any, i: number) => ({ id: String(i), ticker: A, setup: r.id, signal_t: x.t, atr: x.atr, extreme: x.extreme, held: null })) })).trades as any[];
    const net = back.flatMap((x, i) => x.end ? [[c.at[i], 100 * (c.up * (x.end.price - x.entry.price) - .001 * (x.end.price + x.entry.price)) / x.entry.price]] : []); assert.equal(net.length, c.made.length, r.id); followed += net.length;
    net.forEach(([t, v], i) => { assert.equal(t, c.made[i][0], r.id); assert.ok(Math.abs(v - c.made[i][1]) < 1e-9, `${r.id} ${t}: ${v} ${c.made[i][1]}`) });
    // a trade that is held is followed from its stored prices to the same end
    const held = (await S.exchange({ rules: [], since: now, trades: back.filter(x => x.end).map(x => ({ id: x.id, ticker: A, setup: r.id, signal_t: mine[+x.id].t, atr: 1, extreme: 1, held: { side: c.up > 0 ? 'long' : 'short', entry_t: x.entry.t, stop: x.entry.stop, target: x.entry.target, until: x.entry.until } })) })).trades as any[];
    assert.deepEqual(held.map(x => x.end), back.filter(x => x.end).map(x => x.end), r.id); for (const x of back) if (x.entry) { assert.ok(x.entry.t >= mine[+x.id].t + 2 * STEP, 'not before five minutes after the close'); assert.equal(x.entry.close_tf, AT_TOUCH) }
  }
  assert.ok(many > 150 && followed > 150, `${many} signals, ${followed} trades`);
});
test('a row says of every condition where it stands and what it needs; 100 is a signal and nothing else is', async () => {
  const { rows } = await S.exchange({ rules: [...OFTEN, ...FIVE], trades: [], since: now - DAY }) as any; assert.equal(rows.length, OFTEN.length + 5);
  for (const r of rows) {
    assert.equal(r.score === 100, r.signal, r.setup); assert.ok(r.scores.length === 97 && r.scores.slice(0, -1).every((q: any) => q.t % 900 === 0), 'every quarter of an hour of a day, and now'); assert.equal(r.scores.at(-1).v, r.score); assert.ok(r.plan.stop > 0 && r.plan.target > 0 && r.plan.dist_pct >= .2); assert.deepEqual(r.conditions.map((c: any) => c.n), r.conditions.map((_: any, i: number) => i + 1));
    for (const c of r.conditions) { assert.ok(c.near >= 0 && c.near <= 1 && (c.near === 1) === c.met, `${r.setup} ${c.n} ${c.near}`); assert.doesNotMatch(JSON.stringify(c), /undefined|NaN|"null"/) }
  }
});
test('the five rules in the owner\'s words, and which of their conditions are one candle, in order, or needed at the signal', () => {
  const said = FIVE.map(r => { const a = alarmOf({ id: r.id, tickers: null, timeframe: r.entry.timeframe, match: 'all', conditions: r.entry.conditions, ...(r.entry.setup ? { setup: r.entry.setup } : {}) }) as Alarm; return spotsOf(a).map(x => `${x.active ? '*' : x.d ? '+' : '>'} ${named(x.c, 'CRYPTO:ETH').ind}: ${sentence(x.c, x.c.timeframe ?? a.timeframe, 'CRYPTO:ETH')}`) });
  assert.deepEqual(said, [
    ['* OI Flow: Shorts close unusually fast, in the last 3 candles', '* L/S Trap: Unusually many shorts at a loss, in the last 8 candles', '* Breakout: A close above the highest of the last 6 candles', '* CVD Futures: More bought than sold on futures over 18 candles'],
    ['+ New low: A low under the lowest of the last 18 candles', '+ RSI: RSI at least 3 over its lowest of 18 candles', '+ Funding Rate: Shorts pay: funding under 0%', '> Breakout: A close above the high of that candle', '* NATR: NATR over 0.74%'],
    ['* Breakout: A close above the highest of the last 20 days', '* RVOL: Volume over 2 times its average'],
    ['+ Funding Rate: Shorts pay: funding under −5% a year', '+ New low: A low under the lowest of the last 72 candles', '> EMA 20: A close up through EMA 20', '* Open Interest: Open interest lower than 12 candles ago'],
    ['* L/S Trap: Unusually many longs at a loss, from this candle on', '* EDGE SMA Band: ETH under its average of 50 candles', '* BTC SMA Band: BTC under its average of 50 candles']]);
  const c: any = px(null, 'above', { indicator: 'price', output: 'high' }), at = { decimals: 2, met: false, place: null, ago: 0 }; assert.deepEqual(figures(c, 100, 101.5, at), { now: '100.00', needs: 'over 101.50', val: '1.5% away', ev: 'Close above' });
  assert.equal(figures(fig('dv_trap', 'big_l', 'above', .5) as any, 0, .5, { ...at, place: 14 }).now, 'top 14%'); assert.equal(figures(fig('ema', 'ema', 'crosses_above', 0) as any, -2, 0, { ...at, price: 98 }).needs, 'over 100.00');
});
test('between two closes a row is read on the candle that runs: its price is the one of now, its wait runs down', async () => {
  const from = now - 40 * DAY, r = OFTEN[2], ends = counted(r, from).at, five = s.room.coins.get(A)!.frames.get('5m')!.bars, x = (S as any).read(r, A, from), low = x.b.t.findIndex((t: number, i: number) => t > now - 20 * DAY && x.b.l[i] < Math.min(...x.b.l.slice(i - 12, i)) && !ends.some((e: number) => e > t && e <= t + 4 * 3600)); assert.ok(low > 0);
  for (const minutes of [5, 25, 55]) {
    const at = x.b.t[low] + 3600 + minutes * 60, k = five.t.indexOf(at - STEP), m = (S as any).moment(x, at), told = (S as any).told(x, m); assert.equal(m.price, five.c[k]); assert.equal(told.left, (x.b.t[low] + 7 * 3600) - at); assert.equal(told.stage, 1);
    const [first, then] = told.conditions; assert.ok(first.met && first.grp === 'On one candle, in the last 6' && first.at === x.b.t[low] + 3600); assert.equal(then.met, false); assert.equal(then.needs, `over ${x.b.h[low].toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  }
});
test('the score of an hour ago is the same now as it was then: nothing of a candle that still ran is known before it closed (ERRORS M1874)', async () => {
  const rules = [...FIVE.map(r => ({ ...r, coins: [A, BTC] })), ...OFTEN], [then, later] = await Promise.all([0, 7 * 3600].map(async more => { const q = await stand([coin(BTC, 100, 500), coin(A, 101, 20)], now + more); await q.look(); return await new Setups(q.room).exchange({ rules, trades: [], since: now + more }) as any })); let seen = 0;
  for (const r of then.rows) { const x = later.rows.find((q: any) => q.setup === r.setup && q.ticker === r.ticker), at = new Map(x.scores.map((p: any) => [p.t, p.v])); for (const p of r.scores.slice(0, -1)) if (at.has(p.t)) { seen++; assert.equal(at.get(p.t), p.v, `${r.setup} ${r.ticker} ${p.t}`) } assert.ok(at.size >= 90) }
  assert.ok(seen > 1000, String(seen));
});
test('a signal is on the page until the next five minutes, with what was there when it came', async () => {
  const [r, close] = OFTEN.filter(x => !x.entry.setup).flatMap(x => counted(x, end + 2 * 3600).at.map(t => [x, t] as const))[0], q = await stand([coin(BTC, 100, 500), coin(A, 101, 20)], close + 20); await q.look(); const Q = new Setups(q.room), one = async () => (await Q.exchange({ rules: [r], trades: [], since: close - DAY }) as any);
  const a = await one(); assert.equal(a.rows[0].signal, true); assert.equal(a.rows[0].score, 100); assert.ok(a.rows[0].conditions.every((c: any) => c.met)); const sig = a.signals.at(-1); assert.equal(sig.t, close - STEP); assert.equal(sig.facts.active.length, r.entry.conditions.length);
  const wait = (await Q.exchange({ rules: [r], since: close, trades: [{ id: '1', ticker: A, setup: r.id, signal_t: sig.t, atr: sig.atr, extreme: sig.extreme, held: null }] }) as any).trades[0]; assert.deepEqual(wait, { id: '1' }, 'the candle it goes in at has not opened');
  q.set(close + STEP + 20); await q.look(); const b = await one(); assert.equal(b.rows[0].signal, false); assert.equal(b.signals.at(-1).t, close - STEP);
});
test('a trade is in as soon as the candle it goes in at has opened, at the price that candle keeps, and is followed though that candle is gone later (ERRORS M1878)', async () => {
  const [r, close] = OFTEN.filter(x => !x.entry.setup).flatMap(x => counted(x, end + 2 * 3600).at.map(t => [x, t] as const))[0], q = await stand([coin(BTC, 100, 500), coin(A, 101, 20)], close + 20), Q = new Setups(q.room), five = () => q.room.coins.get(A)!.frames.get('5m')!; await q.look();
  const sig = (await Q.exchange({ rules: [r], trades: [], since: close - 1 }) as any).signals.at(-1), ask = async (held: unknown = null) => (await Q.exchange({ rules: [r], since: close, trades: [{ id: '1', ticker: A, setup: r.id, signal_t: sig.t, atr: sig.atr, extreme: sig.extreme, held }] }) as any).trades[0];
  assert.deepEqual(await ask(), { id: '1' }); q.set(close + STEP + 6); await q.look(); const { entry, ...rest } = await ask(); assert.equal(entry.t, close + STEP); assert.deepEqual(rest, { id: '1' }, 'in, and nothing else to say of it yet');
  // the price of the candle that runs moves at every look, and nothing is computed for it
  const f = five(), was = f.price, h = q.r.h[`asset:bars:5m:${A}`], row = JSON.parse(h[String(close + STEP)]); row[3] *= 1.01; h[String(close + STEP)] = JSON.stringify(row); await q.look(); assert.equal(five().forming, row[3]); assert.equal(five().price, was); assert.equal((await Q.exchange({ rules: [r], trades: [], since: close }) as any).tickers.find((t: any) => t.ticker === A).price, row[3]);
  q.set(close + 3 * STEP + 6); await q.look(); assert.deepEqual((await ask()).entry, entry, 'the same once it closed');
  const held = { side: r.entry.side, entry_t: entry.t, stop: entry.price * (r.entry.side === 'long' ? 1 : 2), target: r.entry.side === 'long' ? 1e9 : 1e-9, until: entry.until }, b = five().bars, k = b.t.indexOf(entry.t); for (const c of Object.values(b)) (c as number[]).splice(k, 1); b.l[k] = entry.price / 2;
  const gone = await ask(held); assert.equal(gone.error, undefined); assert.equal(gone.end.why, 'stop');
});
test('a close is judged once every coin and timeframe the rule reads has come, not on the older candle of the one that is behind (ERRORS M1879)', async () => {
  const [r, close] = OFTEN.filter(x => !x.entry.setup).map(x => ({ ...x, entry: { ...x.entry, conditions: [...x.entry.conditions, fig('ema', 'ema', 'above', -90, { ticker: BTC })] } })).flatMap(x => counted(x, end + 2 * 3600).at.map(t => [x, t] as const))[0], markets = [coin(BTC, 100, 500), coin(A, 101, 20)], q = await stand(markets, close + 20); let now_ = close + 20; const Q = new Setups(q.room, () => now_), got = async () => { const x = await Q.exchange({ rules: [r], trades: [], since: close - 1 }) as any; return [x.signals.map((y: any) => y.t + STEP), x.rows[0].signal] };
  Object.assign(q.r.h, hashes(markets[0], close - 30, { contractLate: 0 })); await q.look(); assert.deepEqual(await got(), [[], false], 'BTC is behind');
  now_ = close + 130; assert.equal((await got())[0].length <= 1, true); now_ = close + 30; q.set(close + 30); await q.look(); assert.deepEqual(await got(), [[close], true]);
});
test('what it holds: of each coin and timeframe the outputs the table reads, computed once for all of its rules, and nothing of a strategy that left (ERRORS M1872)', async () => {
  const Q = new Setups(s.room) as any, asked: string[] = [], real = s.room.pastFor.bind(s.room); (s.room as any).pastFor = (...x: any[]) => { asked.push(`${x[0]}|${x[1]}`); return (real as any)(...x) };
  try {
    const all_ = [...OFTEN, ...FIVE], x = await Q.exchange({ rules: all_, trades: [], since: now - 3 * DAY }); assert.deepEqual(x.errors, {}); assert.equal(asked.length, new Set(asked).size, 'one coin and timeframe computed twice'); assert.equal(Q.pasts.size, asked.length);
    const series = () => [...Q.pasts.values()].flatMap((p: any) => [...p.past.values].flatMap(([k, v]: any) => Object.entries(v).map(([o, y]: any) => [`${p.past.tf} ${k}.${o}`, y]))); for (const [k, y] of series()) assert.ok(y instanceof Float64Array, k);
    // an indicator has up to thirty outputs: only those a condition compares are held, the figure of its flag, its line, and the ATR
    const compared = new Set(all_.flatMap(r => all((ruleOf({ id: r.id, entry: { ...r.entry, coins: null }, hours: r.hours }) as Rule).alarm).flatMap(c => [`${c.indicator}.${c.output}`, ...(c.than ? [`${c.than.indicator}.${c.than.output}`] : [])]))), beside = new Set(series().map(([k]) => k.split(' ')[1]).filter(k => !compared.has(k))); assert.ok(beside.size > 0 && beside.size <= 5, [...beside].join());
    for (const r of Q.reads.values()) for (const g of r.read.gaps.values()) assert.ok(g.of.length <= 30 * DAY / TF_S['5m'] + 60);
    const before = series().length; await Q.exchange({ rules: [OFTEN[0]], trades: [], since: now - 3 * DAY }); assert.equal(Q.pasts.size, 1); assert.equal(Q.reads.size, 1); assert.ok(before > 10);
    // the same answer whoever asks beside it, and two that ask at once are answered in turn
    const one = await Q.exchange({ rules: [FIVE[0]].map(r => ({ ...r, coins: [A] })), trades: [], since: now - 20 * DAY }), [two, three] = await Promise.all([0, 1].map(() => Q.exchange({ rules: all_.map(r => ({ ...r, coins: [A] })), trades: [], since: now - 20 * DAY }))); assert.deepEqual(two, three); assert.deepEqual(two.rows.find((r: any) => r.setup === FIVE[0].id), one.rows[0]);
  } finally { (s.room as any).pastFor = real }
  // a chart that is looked at before the table asks, on the same candles, takes no signal from it (ERRORS M1875)
  const C = new Setups(s.room); for (const r of OFTEN) C.chart(r, A, null, false); const after_ = await C.exchange({ rules: OFTEN, trades: [], since: now - 20 * DAY }), alone = await new Setups(s.room).exchange({ rules: OFTEN, trades: [], since: now - 20 * DAY }); assert.ok(alone.signals.length > 10); assert.deepEqual(after_.signals, alone.signals);
  // asked for older signals than the time before: they are there
  const R = new Setups(s.room), days_ = async (n: number) => (await R.exchange({ rules: OFTEN, trades: [], since: now - n * DAY })).signals.length, [few, many] = [await days_(1), await days_(20)]; assert.ok(many > few + 5, `${few} ${many}`); assert.equal(await days_(1), few);
  const full = Array.from({ length: MOST_ROWS / 2 }, (_, i) => ({ ...OFTEN[0], id: `r${i}`, coins: [A, BTC] })); assert.equal((await new Setups(s.room).exchange({ rules: full, trades: [], since: now })).rows.length, MOST_ROWS); await assert.rejects(new Setups(s.room).exchange({ rules: [...full, { ...OFTEN[0], coins: [A] }], trades: [], since: now }), /at most 60 rows/);
});
test('the door: a rule that cannot be followed says so and costs no other, a wrong question is refused', async () => {
  const server: http.Server = makeServer(KEY, s.room); await new Promise<void>(ok => server.listen(0, '127.0.0.1', ok)); closers.push(() => { server.closeAllConnections(); return new Promise(ok => server.close(ok)) });
  const ask = async (path: string, body: unknown, key = KEY) => { const r = await fetch(`http://127.0.0.1:${(server.address() as net.AddressInfo).port}${path}`, { method: 'POST', headers: { [KEY_HEADER]: key }, body: JSON.stringify(body) }); return [r.status, await r.json()] as [number, any] };
  assert.equal((await ask('/v1/setups', {}, 'x'))[0], 401); assert.equal((await ask('/v1/setups', { rules: 1 }))[0], 422); assert.equal((await ask('/v1/setups/none', {}))[0], 404); assert.equal((await ask('/v1/setups/bars', { ticker: 'CRYPTO:NONE' }))[0], 404);
  const order = { ...OFTEN[0], id: 'order', entry: { ...OFTEN[0].entry, enter: { away_atr: -1, within: 4 } } }, [status, x] = await ask('/v1/setups', { rules: [order, { ...OFTEN[0], coins: ['CRYPTO:NONE', A] }], trades: [], since: now - DAY });
  assert.equal(status, 200); assert.deepEqual(Object.keys(x.errors), [`${A}|order`, 'CRYPTO:NONE|ema']); assert.match(x.errors[`${A}|order`], /waiting order/); assert.equal(x.rows.length, 1); assert.deepEqual(x.tickers.map((t: any) => [t.ticker, t.error]), [[A, null], ['CRYPTO:NONE', 'it is not read']]);
  // one that is broken costs no other row, and no trade of another (ERRORS M1886)
  const broken = { ...OFTEN[0], id: 'broken', entry: { ...OFTEN[0].entry, conditions: [null] } }, wait = (id: string) => ({ id, ticker: A, setup: id, signal_t: now - DAY, atr: 1, extreme: 1, held: null }), [fine, y] = await ask('/v1/setups', { rules: [broken, OFTEN[0]], trades: [wait('broken'), wait(OFTEN[0].id)], since: now - DAY });
  assert.equal(fine, 200); assert.deepEqual(Object.keys(y.errors), [`${A}|broken`]); assert.equal(y.rows.length, 1); assert.ok(y.trades[0].error && !y.trades[0].entry); assert.ok(y.trades[1].entry);
  const [, bars] = await ask('/v1/setups/bars', { ticker: A }); assert.equal(bars.n, bars.c.length); assert.equal(bars.step, STEP);
  for (const r of [...OFTEN, ...FIVE]) { const [ok, c] = await ask('/v1/setups/chart', { ticker: A, rule: r }); assert.equal(ok, 200, r.id); assert.doesNotMatch(JSON.stringify(c), /undefined|NaN/); assert.ok(c.panes.length + c.lines.length + c.levels.length > 0, r.id); for (const p of c.panes) { assert.equal(p.t.length, p.v.length); assert.equal(p.t.at(-1) + p.tf_s <= c.candle_t + STEP, true); assert.ok(Object.values(TF_S).includes(p.tf_s)) } }
});
