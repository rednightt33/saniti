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
import { itemOf, ITEMS } from '../src/catalog.ts';
import { looksAt } from '../src/compute.ts';
import { ruleOf, trades } from '../src/replay.ts';
import type { Rule } from '../src/replay.ts';
import { KEY_HEADER, makeServer } from '../src/server.ts';
import { AT_TOUCH, figured, MOST_ROWS, Setups, spotsOf } from '../src/setups.ts';
import type { AskRule } from '../src/setups.ts';
import { join } from '../src/live.ts';
import { figures, named, sentence } from '../src/setup-words.ts';
import { contractOf, KEY, walk } from './fakes.ts';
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
  // triggers beside what only has to hold, and a longer past to stand beside (UD1170): in one step, and after a setup
  rule('marked', '1h', [fig('rsi', 'rsi', 'above', 55, { trigger: true }), { indicator: 'dv_open_interest', output: 'oi', compare: 'percentile', op: 'below', level: 60, window: 300 }]),
  rule('marked_after', '1h', [px(null, 'above', { indicator: 'price', output: 'open' }, { trigger: true }), { indicator: 'stddev', output: 'stddev', compare: 'percentile', op: 'below', level: 60, window: 200 }], { setup: { within: 12, conditions: [fig('rsi', 'rsi', 'below', 45)] } }),
];
/** the owner's own ten of HYPE, as the files hold them (scripts/strategy/rules) */
const OWN: AskRule[] = (d => fs.readdirSync(d).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(new URL(f, d), 'utf8'))).map(x => ({ id: x.setup, version: x.version, name: x.title, coins: [A], entry: x.entry, hours: x.hold_hours })).sort((a, b) => +a.id.slice(3) - +b.id.slice(3)))(new URL('../../../scripts/strategy/rules/', import.meta.url));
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
test('a trigger that stood at the candle before opens nothing any more: the row says so, and counts it as two steps away (UD1170)', async () => {
  // RSI stood over the level at the last candle and at the one before; what else the rule needs is not there, so nothing signalled, and nothing can until RSI has been under it again
  const past = s.room.pastFor(A, '1h', [itemOf('rsi')!])!, v = past.values.get('rsi')!.rsi as number[], n = past.bars.t.findLastIndex(t => t + 3600 <= now), level = Math.min(v[n], v[n - 1]) - 1, never = fig('rsi', 'rsi', 'above', 99), ask = async (id: string, more: object) => (await S.exchange({ rules: [rule(id, '1h', [fig('rsi', 'rsi', 'above', level, more), never])], trades: [], since: now - DAY }) as any).rows[0];
  const row = await ask('marked_rsi', { trigger: true }), [t, other] = row.conditions; assert.equal(row.signal, false); assert.deepEqual([t.passed, t.holds, t.met, t.near], [true, true, false, .5]); assert.equal(other.passed, undefined);
  const plain = await ask('plain_rsi', {}); assert.deepEqual([plain.conditions[0].passed, plain.conditions[0].met || plain.conditions[0].near], [undefined, true], 'not marked, it only has to hold'); assert.ok(plain.score > row.score);
});
test('the owner\'s own ten stand on the table as their files have them, each with its words, and give the signals of their count (UD1170)', async () => {
  assert.deepEqual(OWN.map(r => r.id), Array.from({ length: 10 }, (_, i) => `rp_${i + 1}`)); const since = now - 30 * DAY, got = await S.exchange({ rules: OWN, trades: [], since }) as any; assert.deepEqual(got.errors, {}); assert.equal(got.rows.length, 10);
  for (const r of OWN) { assert.deepEqual(got.signals.filter((x: any) => x.setup === r.id).map((x: any) => x.t + STEP), counted(r, since).at, r.id); assert.equal(r.entry.risk_pct, 1); assert.equal(r.entry.one_at_a_time, 'strategy') }
  const words = Object.fromEntries(got.rows.map((r: any) => [r.setup, r.conditions.map((c: any) => `${c.active ? '*' : c.grp ? '+' : '>'} ${c.ind}: ${c.rule}`)])); assert.ok(words.rp_2.at(-1).endsWith('of the last 300 candles'), words.rp_2.at(-1)); assert.ok(words.rp_7.some((w: string) => /of the last 300 candles/.test(w))); if (process.env.SAY) console.log(JSON.stringify(words, null, 1));
  const order = Object.fromEntries(got.rows.map((r: any) => [r.setup, r.order])); assert.deepEqual([order.rp_1, order.rp_4, order.rp_2, order.rp_7, order.rp_5], ['together', 'together', 'sequence', 'sequence', 'sequence']);
  assert.deepEqual([words.rp_2[3], words.rp_4[0], words.rp_5[3], words.rp_6[4], words.rp_9[0], words.rp_3[4]], ['> Candle: A red candle', '* KC 20: A close under the lower band of KC 20', '* EDGE SMI 1h: SMI 1h overbought or oversold', '* EDGE SMI daily: SMI daily not oversold', '+ %B: A close under the lower Bollinger band', '* BTC SMA Band: BTC above its average of 50 candles']);
});
test('a flag shown as the figure it is of is true at the same candles, either way round, and the row says figures, not yes (UD1170)', async () => {
  const KEYS: [string, string][] = [['alpha_sma_band', 'above_upper'], ['alpha_sma_band', 'below_lower'], ['alpha_stochastic', 'in_ob'], ['alpha_stochastic', 'in_os'], ['alpha_volatile', 'outside_up'], ['alpha_volatile', 'outside_down'], ...[1, 2, 3].flatMap(n => ['ob', 'os', 'out'].map(k => ['alpha_smi_mtf', `smi${n}_${k}`] as [string, string]))];
  const past = s.room.pastFor(A, '1h', [...new Set(KEYS.map(k => k[0]))].map(k => itemOf(k)!))!, alarm = (c: object) => alarmOf({ id: 'z', tickers: null, timeframe: '1h', match: 'all', conditions: [c] }) as Alarm, rang = (a: Alarm) => rings(a, past.bars, all(a).map(() => past), past.from, 0).at; let many = 0;
  for (const [k, o] of KEYS) for (const op of ['above', 'below']) for (const more of [{}, { within: 4 }]) { const a = alarm(fig(k, o, op, .5, more)), b = figured(a), two = o.endsWith('_out') && op === 'below'; assert.equal(b === a, two, `${k}.${o} ${op}`); if (!two) assert.ok(all(b).every(c => c.output !== o)); const at = rang(a); many += at.length; assert.deepEqual(rang(b), at, `${k}.${o} ${op} ${JSON.stringify(more)}`) }
  assert.ok(many > 500, String(many)); const three = alarm(fig('alpha_smi_mtf', 'smi1_out', 'above', .5, { within: 8, times: 3 })); assert.equal(figured(three), three, 'so many of the last candles, each at either end, is no figure of one end');
  const mixed = alarm({ ...fig('alpha_volatile', 'outside_up', 'above', .5), or: [fig('rsi', 'rsi', 'above', 70), fig('alpha_smi_mtf', 'smi3_out', 'above', .5)] }); assert.deepEqual(all(figured(mixed)).map(c => c.output), ['distance', 'rsi', 'smi3', 'smi3']);
  const { rows } = await S.exchange({ rules: OWN, trades: [], since: now - DAY }) as any, left = rows.flatMap((r: any) => r.conditions.filter((c: any) => c.needs === 'yes' || c.needs === 'no').map((c: any) => `${r.setup} ${c.rule}`)); assert.deepEqual(left, []);
});
test('steps that follow each other are steps of their own, though each may be as long ago as the next (ERRORS M2022)', async () => {
  const { rows } = await S.exchange({ rules: OWN, trades: [], since: now - DAY }) as any, at = (id: string) => rows.find((r: any) => r.setup === id).conditions.map((c: any) => c.step ?? 0);
  assert.deepEqual([at('rp_3'), at('rp_5'), at('rp_7'), at('rp_10')], [[2, 1, 1, 0, 0], [2, 1, 0, 0], [2, 1, 0, 0], [1, 1, 1, 0]]);
  const over = (id: string) => rows.find((r: any) => r.setup === id).conditions.map((c: any) => c.grp ?? ''); assert.deepEqual([over('rp_3').slice(0, 2), over('rp_7')[0]], [['In the last 3 candles', 'On one candle, in the last 3'], 'In the last 12 candles'], 'one condition alone is joined to nothing');
});
test('a step that was met by another of its alternatives is shown, drawn and stored with the figures of that one (ERRORS M2023)', async () => {
  const UO = { indicator: 'ultimate_osc', output: 'uo', compare: 'value', op: 'below', level: 48 }, r = rule('other', '1h', [px(null, 'above', { indicator: 'price', output: 'open' })], { setup: { within: 100, conditions: [{ ...fig('rsi', 'rsi', 'above', 99), or: [UO] }] } }), got = await S.exchange({ rules: [r], trades: [], since: now - 20 * DAY }) as any;
  const past = s.room.pastFor(A, '1h', [itemOf('ultimate_osc')!])!, uo = past.values.get('ultimate_osc')!.uo as number[], of = (t: number) => uo[past.bars.t.indexOf(t)]; assert.ok(got.signals.length > 5);
  for (const x of got.signals) { const m = x.facts.marks.find((q: any) => q.n === 1); assert.ok(of(m.t) < 48 && Math.abs(m.v - of(m.t)) < 1e-3, `${m.v} ${of(m.t)}`) }
  const [first] = got.rows[0].conditions; assert.ok(first.met && first.needs === 'under 48', JSON.stringify(first)); const pane = (S.chart(r, A, null, false) as any).panes[0]; assert.equal(pane.ref, 48); assert.match(pane.name, /^UO/);
});
test('a trigger that has passed says whether it gave a signal (ERRORS M2024)', async () => {
  // RSI goes over the level at candle i; twenty minutes later the same beginning gave a signal where the rest of the rule held, and none where it did not
  const past = s.room.pastFor(A, '1h', [itemOf('rsi')!])!, v = past.values.get('rsi')!.rsi as number[], b = past.bars, i = b.t.findIndex((t, i) => t > end && v[i] - v[i - 1] > 3), hot = fig('rsi', 'rsi', 'above', (v[i] + v[i - 1]) / 2, { trigger: true }), x = await stand([coin(BTC, 100, 500), coin(A, 101, 20)], b.t[i] + 3600 + 1200); await x.look();
  const { rows, signals } = await new Setups(x.room).exchange({ rules: [rule('gave', '1h', [hot, fig('rsi', 'rsi', 'above', 1)]), rule('none', '1h', [hot, fig('rsi', 'rsi', 'above', 99)])], trades: [], since: b.t[i] - 3 * DAY }) as any; assert.ok(signals.some((q: any) => q.setup === 'gave' && q.t + STEP === b.t[i] + 3600)); assert.ok(rows.every((r: any) => r.conditions[0].passed && !r.signal)); assert.deepEqual(rows.map((r: any) => r.given), [true, false]);
});
test('that an SMI cross did not happen is not said as if it had (ERRORS M2025)', () => {
  for (const o of ['x12_ob', 'x12_os', 'smi1_ob', 'smi2_out']) { const say = (op: string) => sentence(fig('alpha_smi_mtf', o, op, .5) as any, '1h', A); assert.match(say('below'), /\bnot\b/, say('below')); assert.doesNotMatch(say('above'), /\bnot\b/); assert.notEqual(say('below'), say('above')) }
});
/** the row of a rule some minutes into a candle of the made-up market */
const rowAt = async (r: AskRule, t: number) => { const x = await stand([coin(BTC, 100, 500), coin(A, 101, 20)], t); await x.look(); const Q = new Setups(x.room); return { Q, row: (await Q.exchange({ rules: [r], trades: [], since: t - 3 * DAY }) as any).rows[0] } };
const hours = () => { const b = s.room.coins.get(A)!.frames.get('1h')!.bars, f = s.room.coins.get(A)!.frames.get('5m')!.bars; return { b, f, at: (t: number) => f.t.indexOf(t) } };
test('all of a rule on the candle that runs is no signal yet, and is not told as one that was given (ERRORS M2051)', async () => {
  const { b, f, at } = hours(), r = rule('green', '1h', [px(null, 'above', { indicator: 'price', output: 'open' }), fig('rsi', 'rsi', 'above', 1)]), up = (i: number) => b.c[i] > b.o[i], on = (i: number) => f.c[at(b.t[i]) + 3] > b.o[i] * 1.0005, i = b.t.findIndex((t, i) => t > end && !up(i - 1) && on(i)), k = b.t.findIndex((t, i) => t > end && up(i - 1) && on(i)); assert.ok(i > 0 && k > 0);
  for (const [n, given] of [[i, false], [k, true]] as const) { const { row } = await rowAt(r, b.t[n] + 1200); assert.ok(row.conditions.every((c: any) => c.met), JSON.stringify(row.conditions)); assert.equal(row.signal, false); assert.equal(row.given, given) }
});
test('what held some candles ago is marked on the candle it held on, and "this candle" is the one that runs (ERRORS M2052, M2054)', async () => {
  const r = rule('within', '1h', [px(null, 'above', { indicator: 'price', output: 'open' })], { setup: { within: 6, conditions: [fig('rsi', 'rsi', 'below', 42, { within: 7 }), px(null, 'above', { indicator: 'price', output: 'open' })] } }), got = await S.exchange({ rules: [r], trades: [], since: now - 25 * DAY }) as any, past = s.room.pastFor(A, '1h', [itemOf('rsi')!])!, v = past.values.get('rsi')!.rsi as number[]; let moved = 0;
  assert.ok(got.signals.length > 8); for (const x of got.signals) { const m = x.facts.marks.find((q: any) => q.n === 1), at = v[past.bars.t.indexOf(m.t)]; assert.ok(at < 42 && Math.abs(at - m.v) < 1e-2, `${m.v} ${at}`); if (m.t + 3600 < x.facts.met[0].t) moved++ } assert.ok(moved > 2, String(moved));
  // RSI under the level at the last closed candle alone: twenty minutes into the next one that is one candle ago, and the wait ends where the seven candles do
  const low = past.bars.t.findIndex((t, i) => t > end && v[i] < v[i - 1] - 1 && Math.min(...v.slice(i - 7, i)) > v[i] + .5), held = rule('held', '1h', [fig('rsi', 'rsi', 'below', v[low] + .2, { within: 7 }), fig('rsi', 'rsi', 'above', 99)]), t = past.bars.t[low]; assert.ok(low > 0);
  const { row } = await rowAt(held, t + 3600 + 1200); assert.equal(row.conditions[0].now, '1 candle ago'); assert.equal(row.left_s, 7 * 3600 - 3600 - 1200);
});
test('the chart of a trade draws the alternative its signal came from, whenever it is opened (ERRORS M2053)', async () => {
  const r = rule('either', '1h', [px(null, 'above', { indicator: 'price', output: 'open' })], { setup: { within: 3, conditions: [{ ...fig('rsi', 'rsi', 'above', 60), or: [fig('rsi', 'rsi', 'below', 42)] }] } }), { signals } = await S.exchange({ rules: [r], trades: [], since: now - 25 * DAY }) as any, sides = new Set<number>();
  for (const x of signals) { const m = x.facts.marks.find((q: any) => q.n === 1), want = m.v < 42 ? 42 : 60; sides.add(want); const p = (S.chart(r, A, null, true, x.t + STEP) as any).panes[0]; assert.equal(p.ref, want, `${m.v}`); assert.equal(p.below, want === 42) } assert.equal(sides.size, 2);
});
test('what a condition needs is said as the rule has it: a crossing, a line that was passed some candles ago, an edge (ERRORS M2054)', () => {
  const o = { decimals: 2, met: false, place: null, ago: 0 }, place = (op: string, level: number) => ({ indicator: 'dv_open_interest', output: 'oi', compare: 'percentile', op, level }) as any, need = (c: any, x: number, y: number, more = {}) => { const f = figures(c, x, y, { ...o, ...more }); return [f.now, f.needs] };
  assert.deepEqual(need(fig('rsi', 'rsi', 'crosses_below', 60), 58.1, 60), ['58.1', 'down through 60']); assert.deepEqual(need(fig('rsi', 'rsi', 'crosses_below', 60), 68, 60), ['68', 'under 60']); assert.deepEqual(need(fig('rsi', 'rsi', 'crosses_above', 40), 71.7, 40), ['71.7', 'up through 40']); assert.deepEqual(need(fig('rsi', 'rsi', 'below', 60), 58.1, 60), ['58.1', 'under 60']);
  assert.deepEqual(need(place('above', 95), 94.8, 95), ['top 5.2%', 'top 5%']); assert.deepEqual(need(place('above', 95), 95, 95), ['just outside', 'top 5%']); assert.deepEqual(need(place('below', 50), 50.3, 50), ['lowest 50.3%', 'lowest 50%']); assert.deepEqual(need(place('above', 95), 95.2, 95, { met: true }), ['top 5%', 'top 5%']); assert.deepEqual(need(place('above', 95), 60, 95), ['top 40%', 'top 5%']);
  for (const q of OWN) for (const t of Array.from({ length: 60 }, (_, k) => end - k * 7 * 3600)) { const x = (S as any).read(q, A, Infinity), { conditions } = (S as any).told(x, (S as any).moment(x, t)); for (const c of conditions) if (/more than 1%/.test(c.rule)) assert.doesNotMatch(c.needs, /(over|under) 0%/, `${q.id} ${c.rule}`) }
});
test('marked triggers say that they have to begin, where no setup comes before them (ERRORS M2055)', async () => {
  const { rows } = await S.exchange({ rules: OWN, trades: [], since: now - DAY }) as any, of = (id: string) => rows.find((r: any) => r.setup === id).conditions.map((c: any) => !!c.begins); assert.deepEqual([of('rp_1'), of('rp_4')], [[true, true, true, false, false, false], [true, true, true, false]]); assert.ok(rows.filter((r: any) => !['rp_1', 'rp_4'].includes(r.setup)).every((r: any) => r.conditions.every((c: any) => !c.begins)));
});
test('a figure of the contract that did not come is not shown as the one of the candle before, and is told (ERRORS M2062)', async () => {
  const r = rule('liq', '1h', [fig('dv_liquidations', 'short', 'above', 1e5, { trigger: true }), px(null, 'above', { indicator: 'price', output: 'low' })]), close = T + 9 * 3600; let had = 0;
  for (const [late, hole] of [[40, true], [1200, true], [1200, false]] as const) {
    const q = await stand([coin(BTC, 100, 500), coin(A, 101, 20)], close + late), h = q.r.h[`asset:derivatives:5m:${A}`], gone = close - 1800; if (hole) { const x = JSON.parse(h[String(gone)]); x[13] = x[14] = x[15] = x[16] = null; h[String(gone)] = JSON.stringify(x) } await q.look();
    const { rows: [row] } = await new Setups(q.room).exchange({ rules: [r], trades: [], since: close - DAY }) as any, now = row.conditions[0].now.replace(' ✓', ''), newest = row.contracts[A];
    if (late === 40) had = newest; else if (hole) { assert.equal(now, 'no reading'); assert.equal(row.conditions[0].holds, false); assert.equal(newest, gone - STEP, 'as old as the last five minutes before the hole') } else { assert.notEqual(now, 'no reading'); assert.ok(newest > close) }
  } assert.ok(had >= close - 2 * STEP, 'right after the close it is waited for, and nothing is told');
});
test('a candle the publication lacks and the live ones have ends a trade all the same (ERRORS M2057)', () => {
  const T0 = 1_796_000_400, k = ['o', 'h', 'l', 'c'] as const, bars: any = { t: [], o: [], h: [], l: [], c: [], v: [] }, row = (i: number) => [100, i === 5 ? 104 : 100.1, i === 3 ? 97 : 99.9, 100, 1]; for (const i of [0, 1, 2, 4, 5, 6]) { bars.t.push(T0 + i * STEP); k.forEach((q, n) => bars[q].push(row(i)[n])); bars.v.push(1) }
  const j = join(bars, [1, 2, 3, 4, 5, 6].map(i => ({ b: T0 + i * STEP, row: row(i), closed: true, p: T0 + (i - 1) * STEP })) as any, 100), Q = new Setups({ coins: new Map([[A, { frames: new Map([['5m', j]]) }]]) } as any, () => T0 + 10 * STEP);
  const end_ = (Q as any).follow({ id: '1', ticker: A, setup: 's', signal_t: T0 - STEP, atr: 1, extreme: 100, held: { side: 'long', entry_t: T0 + STEP, stop: 98, target: 103, until: T0 + 100 * STEP } }, undefined).end; assert.deepEqual(end_, { t: T0 + 4 * STEP, price: 98, why: 'stop' }); assert.equal(j.bars.t.length, 6, 'the candles the indicators read stay the published ones');
});
test('the chart of a row that signals shows its signal, asked for before the table is or after (UD1170)', async () => {
  const [r, t] = OFTEN.flatMap(r => counted(r, end).at.map((t): [AskRule, number] => [r, t])).sort((a, b) => b[1] - a[1])[0], x = await stand([coin(BTC, 100, 500), coin(A, 101, 20)], t + 90); await x.look(); const first = new Setups(x.room), early = first.chart(r, A, null, false) as any, { rows: [row] } = await first.exchange({ rules: [r], trades: [], since: t - DAY }) as any;
  assert.equal(row.signal, true, r.id); assert.deepEqual(first.chart(r, A, null, false), early); assert.deepEqual(early.levels, [], 'nothing is left to break'); assert.equal(early.candle_t, t - STEP);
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
    const [first, then] = told.conditions; assert.ok(first.met && first.grp === 'In the last 6 candles' && first.at === x.b.t[low] + 3600); assert.equal(then.met, false); assert.equal(then.needs, `over ${x.b.h[low].toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  }
});
test('an entry is told while its candle still runs, at the price it opened at, and is the one the count of the past takes (ERRORS M1928)', async () => {
  const q = await stand([coin(BTC, 100, 500), coin(A, 101, 20)], now); await q.look(); const Q = new Setups(q.room), r = rule('ema', '1h', [fig('ema', 'ema', 'crosses_above', 0)]), sig = ((await Q.exchange({ rules: [r], trades: [], since: now - 30 * DAY })) as any).signals.at(-1);
  // a signal that closed at C goes in at C + 5 minutes. The clock stands on the hour the candle of `go` opens
  const five = q.room.coins.get(A)!.frames.get('5m')!.bars, C = five.t.at(-1)! + STEP, go = C + STEP, trade = { id: '1', ticker: A, setup: 'ema', signal_t: C - STEP, atr: sig.atr, extreme: five.c.at(-1)!, held: null }, ask = (t: any = trade) => Q.exchange({ rules: [r], trades: [t], since: now }) as any;
  assert.deepEqual((await ask()).trades, [{ id: '1', by: C + 3600 }], 'before that candle there is nothing to tell but when it has to be in by'); q.set(go + 20); let reads = 0; const live = (q.room as any).src.live; (q.room as any).src.live = (t: string) => { if (t === A) reads++; return live(t) };
  await q.look(); const e = (await ask()).trades[0]; assert.equal(e.entry.t, go, 'twenty seconds after it opened'); assert.ok(e.end === undefined && e.error === undefined, JSON.stringify(e)); assert.ok(e.entry.stop < e.entry.price && e.entry.target > e.entry.price);
  const held = { ...trade, held: { side: 'long', entry_t: go, stop: e.entry.stop, target: e.entry.target, until: e.entry.until } }; assert.deepEqual((await ask(held)).trades, [{ id: '1' }], 'held at a candle that runs: no end and no error');
  q.set(go + STEP + 20); await q.look(); assert.deepEqual((await ask()).trades[0].entry, e.entry, 'the same once the candle closed');
});
test('the open a trade waits for is looked for at every look, not at the next close (ERRORS M1928)', async () => {
  const q = await stand([coin(BTC, 100, 500), coin(A, 101, 20)], now); await q.look(); const Q = new Setups(q.room), r = rule('ema', '1h', [fig('ema', 'ema', 'crosses_above', 0)]), five = q.room.coins.get(A)!.frames.get('5m')!.bars, C = five.t.at(-1)! + STEP, go = C + STEP;
  const ask = () => Q.exchange({ rules: [r], trades: [{ id: '1', ticker: A, setup: 'ema', signal_t: C - STEP, atr: 1, extreme: five.c.at(-1)!, held: null }], since: now }) as any; await ask();
  // the candle before it is there and closed, its own first trade has not come yet
  q.set(go + 3); const key = `asset:bars:5m:${A}`, running = q.r.h[key][String(go)]; assert.ok(running); delete q.r.h[key][String(go)]; await q.look(); assert.deepEqual((await ask()).trades, [{ id: '1', by: C + 3600 }]); q.r.h[key][String(go)] = running; await q.look(go + 8); assert.equal((await ask()).trades[0].entry?.t, go);
});
test('the candle that runs moves the price and ends a trade at its stop at once; its target waits for the close, for the stop may still come (ERRORS M1918)', async () => {
  const q = await stand([coin(BTC, 100, 500), coin(A, 101, 20)], now); await q.look(); let clock = now; const Q = new Setups(q.room, () => clock), five = q.room.coins.get(A)!.frames.get('5m')!.bars, open = five.t.at(-1)! + STEP, key = `asset:bars:5m:${A}`; let reads = 0; const live = (q.room as any).src.live; (q.room as any).src.live = (t: string) => { reads++; return live(t) };
  for (const k of ['o', 'h', 'l', 'c'] as const) five[k][five[k].length - 1] = 100; const run = async (o: number, h: number, l: number, c: number, late = 60) => { const v = JSON.parse(q.r.h[key][String(open)] ?? 'null') ?? [0, 0, 0, 0, 1, 0, 0, open - STEP]; v.splice(0, 4, o, h, l, c); v[5] = 0; q.r.h[key][String(open)] = JSON.stringify(v); clock = open + late; await q.look(open + late) };
  const held = (x: object = {}) => ({ id: '1', ticker: A, setup: 'gone', signal_t: open - 20 * STEP, atr: 1, extreme: 1, held: { side: 'long', entry_t: open - STEP, stop: 1, target: 9e9, until: open + 90 * STEP, ...x } }), ask = async (x: object = {}) => await Q.exchange({ rules: [], trades: [held(x)], since: now }) as any;
  await run(100, 100, 100, 100); reads = 0; await run(100, 103, 96, 98); const got = await ask({ stop: 97 }); assert.equal(got.tickers[0].price, 98, 'the price of this moment'); assert.deepEqual(got.trades[0].end, { t: open + 60, price: 97, why: 'stop' }, 'a minute into the candle, not at its close');
  assert.equal(reads, 0, 'no coin is read whole for it'); assert.equal((await ask({ target: 102 })).trades[0].end, undefined, 'the same candle may still reach the stop'); assert.equal((await ask({ stop: 95 })).trades[0].end, undefined);
  assert.deepEqual((await ask({ side: 'short', stop: 102, target: 1 })).trades[0].end, { t: open + 60, price: 102, why: 'stop' });
  assert.deepEqual((await ask({ until: open })).trades[0].end, { t: open, price: 100, why: 'time' }, 'its time is over with the first price after it'); assert.equal((await ask({ entry_t: open, stop: 97 })).trades[0].end.why, 'stop', 'the candle it went in at counts from its open');
  await run(96, 97, 95, 96); assert.deepEqual((await ask({ stop: 97 })).trades[0].end, { t: open + 60, price: 96, why: 'stop' }, 'it opened beyond the stop'); await run(105, 106, 104, 105); assert.deepEqual((await ask({ target: 102 })).trades[0].end, { t: open + 60, price: 105, why: 'target' }, 'it opened beyond the target');
  // on the closed candles the same trade ends the same way
  const b = q.room.coins.get(A)!.frames.get('5m')!.bars; b.t.push(open); b.o.push(100); b.h.push(103); b.l.push(96); b.c.push(98); b.v.push(1); const over = async (x: object) => { const { why, price } = (await ask(x)).trades[0].end; return [why, price] }; assert.deepEqual(await over({ stop: 97 }), ['stop', 97]); assert.deepEqual(await over({ stop: 97, target: 102 }), ['stop', 97]); assert.deepEqual(await over({ target: 102 }), ['target', 102]);
});
test('a coin nobody trades for a whole candle of the rule is not gone in at, as in the count of the past (ERRORS M1913)', async () => {
  const q = await stand([coin(BTC, 100, 500), coin(A, 101, 20)], now); await q.look(); const Q = new Setups(q.room), b = q.room.coins.get(A)!.frames.get('5m')!.bars, k = b.t.length - 60, C = b.t[k];
  const ask = async (tf: string) => (await Q.exchange({ rules: [rule('ema', tf, [fig('ema', 'ema', 'above', 0)])], trades: [{ id: '1', ticker: A, setup: 'ema', signal_t: C - STEP, atr: 1, extreme: b.c[k - 1], held: null }], since: now }) as any).trades[0];
  assert.equal((await ask('1h')).entry.t, C + STEP); for (const c of ['t', 'o', 'h', 'l', 'c', 'v'] as const) b[c].splice(k, 15); assert.deepEqual(await ask('1h'), { id: '1', by: C + 3600, none: true }); assert.equal((await ask('4h')).entry.t, C + 15 * STEP, 'a rule of four hours still takes it');
});
test('a rule that cannot be read costs only its own rows (ERRORS M1914)', async () => {
  const good = rule('ema', '1h', [fig('ema', 'ema', 'above', 0)]), broken = { ...good, id: 'broken', entry: { ...good.entry, conditions: [null] } } as any, x = await S.exchange({ rules: [broken, good], trades: [{ id: '1', ticker: A, setup: 'broken', signal_t: now - 3600, atr: 1, extreme: 1, held: null }], since: now }) as any;
  assert.deepEqual(x.rows.map((r: any) => r.setup), ['ema']); assert.match(x.errors[`${A}|broken`], /cannot be read/); assert.match(x.trades[0].error, /rule is not there/);
});
test('a trade whose entry candle a later publication does not hold is followed on those after it (ERRORS M1907)', async () => {
  const q = await stand([coin(BTC, 100, 500), coin(A, 101, 20)], now); await q.look(); const Q = new Setups(q.room), b = q.room.coins.get(A)!.frames.get('5m')!.bars, k = b.t.length - 200, p = b.o[k], low = Math.min(...b.l.slice(k + 1, k + 150)), high = Math.max(...b.h.slice(k, k + 150)) * 1.5;
  const trade = { id: '1', ticker: A, setup: 'gone', signal_t: b.t[k] - 2 * STEP, atr: 1, extreme: 1, held: { side: 'long', entry_t: b.t[k], stop: low * 1.0001, target: high, until: b.t[k] + 90 * STEP } }, ask = async (t = trade) => (await Q.exchange({ rules: [], trades: [t], since: now }) as any).trades[0];
  const whole = await ask(); assert.ok(whole.end); for (const c of ['t', 'o', 'h', 'l', 'c', 'v'] as const) b[c].splice(k, 1); const got = await ask(); assert.equal(got.error, undefined); assert.deepEqual(got.end, whole.end); assert.ok(p > 0);
  assert.match((await ask({ ...trade, held: { ...trade.held, entry_t: b.t[0] - STEP } })).error, /not held any more/);
});
test('a close is judged when every candle that closes with it is there, another coin\'s too (ERRORS M1909)', async () => {
  const of = (level: number) => rule('both', '1h', [fig('rsi', 'rsi', 'crosses_above', level), fig('ema', 'ema', 'above', -1000, { ticker: BTC, timeframe: '4h' })]);
  // a signal at the close of a 4-hour candle that no publication holds yet: one of the levels gives it
  const [r, at] = Array.from({ length: 60 }, (_, i) => of(20 + i)).map(r => [r, counted(r, end).at.filter(t => t % 14400 === 0).at(-1)] as const).find(x => x[1])! as [AskRule, number]; assert.ok(at, 'the made-up walk has such a close');
  // both coins read before the close, then the coin alone, as in the moment between the two: BTC stands at its candle before
  const q = await stand([coin(BTC, 100, 500), coin(A, 101, 20)], at - 10); await q.look(); const src = (q.room as any).src, live = src.live, was = await live(BTC); q.set(at + 5); src.live = (t: string) => t === BTC ? was : live(t); await q.look();
  const Q = new Setups(q.room), rang = async () => (await Q.exchange({ rules: [r], trades: [], since: at - DAY }) as any).signals.map((x: any) => x.t + STEP).includes(at); assert.equal(await rang(), false, 'not judged on the candle before'); assert.equal(await rang(), false);
  src.live = live; for (const c of q.room.coins.values()) c.seen = ''; await q.look(at + 10); assert.equal(await rang(), true, 'read once it is there');
  // while it does not come no close is judged without it, and after ten minutes the row says so: an older candle of BTC gave a signal the rule does not have (ERRORS M2060)
  for (const [late, said] of [[130, undefined], [700, /^BTC has no 4h candle of .* UTC yet, and without it the rule cannot be judged\.$/]] as const) {
    const p = await stand([coin(BTC, 100, 500), coin(A, 101, 20)], at + late), key = `asset:bars:4h:${BTC}`; for (const t of [at - 14400, at]) delete p.r.h[key][String(t)]; await p.look(); const got = await new Setups(p.room).exchange({ rules: [r, rule('alone', '1h', [fig('rsi', 'rsi', 'above', 1)])], trades: [], since: at - DAY }) as any;
    assert.ok(!got.signals.some((x: any) => x.setup === r.id && x.t + STEP === at)); const e = got.errors[`${A}|${r.id}`]; if (said) assert.match(e, said); else assert.equal(e, undefined); assert.ok(got.rows.some((x: any) => x.setup === 'alone'), 'a rule that reads the coin alone goes on');
  }
  // the alarms of the AI traders wait for a candle that has to come, for the coin was traded in it
  const w = await stand([coin(BTC, 100, 500), coin(A, 101, 20)], at + 130); delete w.r.h[`asset:bars:4h:${BTC}`][String(at - 14400)]; delete w.r.h[`asset:bars:4h:${BTC}`][String(at)]; await w.look(); const closes = w.room.check([alarmOf({ id: 'x', tickers: [A], timeframe: '1h', match: 'all', conditions: r.entry.conditions }) as Alarm], at + 130)[0].coins; assert.ok(!closes.some(x => x.closes.some(y => y.at === at)) && closes[0].waits);
});
test('it says of every row how old the futures figures are that its own rule reads (ERRORS M1897, M1935)', async () => {
  const q = await stand([coin(BTC, 100, 500), coin(A, 101, 20)], now); await q.look(); const Q = new Setups(q.room), oi = (o = {}) => fig('dv_open_interest', 'change', 'below', 0, o), funding = fig('dv_funding', 'rate', 'below', 0), ema = fig('ema', 'ema', 'above', 0);
  const rules = [rule('ema', '1h', [ema]), rule('oi', '1h', [oi()]), rule('btc', '1h', [ema, oi({ ticker: BTC })]), rule('funding', '1h', [funding]), rule('accounts', '1h', [fig('dv_long_short', 'ls', 'below', 0)]), rule('both', '1h', [funding, oi()]), rule('one_of', '1h', [{ ...oi(), or: [funding] }]), rule('or_price', '1h', [{ ...oi(), or: [ema] }]), rule('flow', '1h', [fig('dv_oi_flow', 'xl', 'above', 0)])];
  const ask = async () => Object.fromEntries(((await Q.exchange({ rules, trades: [], since: now }) as any).rows).map((r: any) => [r.setup, r.contracts])), open = Math.floor(now / STEP) * STEP - STEP, h = () => q.r.h[`asset:derivatives:5m:${A}`];
  assert.deepEqual(await ask(), { ema: {}, oi: { [A]: open }, btc: { [BTC]: open }, funding: { [A]: open }, accounts: { [A]: open }, both: { [A]: open }, one_of: { [A]: open }, or_price: {}, flow: { [A]: open } });
  // the accounts alone stop coming, then open interest too: funding goes on, and so does a rule that reads it
  const without = (k: number, from: number) => { for (const t of Object.keys(h())) if (+t > from) { const v = JSON.parse(h()[t]); v[k] = null; h()[t] = JSON.stringify(v) } }, later = open + 3600; q.set(now + 3600); without(11, open); without(9, open + 1800); await q.look();
  assert.deepEqual(await ask(), { ema: {}, oi: { [A]: open + 1800 }, btc: { [BTC]: later }, funding: { [A]: later }, accounts: { [A]: open }, both: { [A]: open + 1800 }, one_of: { [A]: later }, or_price: {}, flow: { [A]: open + 1800 } });
  // the whole contract is gone from Redis-Assets: as old as the published files' last candle, never "none" (ERRORS M1936)
  for (const t of Object.keys(h())) delete h()[t]; q.room.coins.get(A)!.seen = ''; await q.look(); const gone = await ask(), files = gone.funding[A]; assert.ok(typeof files === 'number' && files < open, String(files)); assert.deepEqual([gone.oi, gone.accounts, gone.one_of], [{ [A]: files }, { [A]: files }, { [A]: files }]); assert.equal(gone.btc[BTC], later);
});
test('what a contract\'s indicator reads is seen from its own formula, of every one there is (ERRORS M1935)', () => {
  const of = Object.fromEntries(ITEMS.filter(x => x.source === 'contract' && x.outs.length).map(x => [x.key, looksAt(x)])); assert.ok(Object.keys(of).length >= 15); assert.deepEqual([of.dv_open_interest, of.dv_funding, of.dv_long_short], [['oi'], ['fr'], ['ls']]);
  for (const [k, v] of Object.entries(of)) assert.ok(v.length, `${k} reads nothing`);
});
test('the score of an hour ago is the same now as it was then: nothing of a candle that still ran is known before it closed (ERRORS M1874)', async () => {
  const rules = [...FIVE.map(r => ({ ...r, coins: [A, BTC] })), ...OFTEN], [then, later] = await Promise.all([0, 7 * 3600].map(async more => { const q = await stand([coin(BTC, 100, 500), coin(A, 101, 20)], now + more); await q.look(); return await new Setups(q.room).exchange({ rules, trades: [], since: now + more }) as any })); let seen = 0;
  for (const r of then.rows) { const x = later.rows.find((q: any) => q.setup === r.setup && q.ticker === r.ticker), at = new Map(x.scores.map((p: any) => [p.t, p.v])); for (const p of r.scores.slice(0, -1)) if (at.has(p.t)) { seen++; assert.equal(at.get(p.t), p.v, `${r.setup} ${r.ticker} ${p.t}`) } assert.ok(at.size >= 90) }
  assert.ok(seen > 1000, String(seen));
});
test('a signal is on the page until the next five minutes, with what was there when it came', async () => {
  const [r, close] = OFTEN.filter(x => !x.entry.setup).flatMap(x => counted(x, end + 2 * 3600).at.map(t => [x, t] as const))[0], q = await stand([coin(BTC, 100, 500), coin(A, 101, 20)], close + 20); await q.look(); const Q = new Setups(q.room), one = async () => (await Q.exchange({ rules: [r], trades: [], since: close - DAY }) as any);
  const a = await one(); assert.equal(a.rows[0].signal, true); assert.equal(a.rows[0].score, 100); assert.ok(a.rows[0].conditions.every((c: any) => c.met)); const sig = a.signals.at(-1); assert.equal(sig.t, close - STEP); assert.equal(sig.facts.active.length, r.entry.conditions.length);
  const wait = (await Q.exchange({ rules: [r], since: close, trades: [{ id: '1', ticker: A, setup: r.id, signal_t: sig.t, atr: sig.atr, extreme: sig.extreme, held: null }] }) as any).trades[0]; assert.deepEqual(wait, { id: '1', by: close + TF_S[r.entry.timeframe] }, 'the candle it goes in at has not opened');
  q.set(close + STEP + 20); await q.look(); const b = await one(); assert.equal(b.rows[0].signal, false); assert.equal(b.signals.at(-1).t, close - STEP);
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
  const [, bars] = await ask('/v1/setups/bars', { ticker: A }); assert.equal(bars.n, bars.c.length); assert.equal(bars.step, STEP);
  for (const r of [...OFTEN, ...FIVE]) { const [ok, c] = await ask('/v1/setups/chart', { ticker: A, rule: r }); assert.equal(ok, 200, r.id); assert.doesNotMatch(JSON.stringify(c), /undefined|NaN/); assert.ok(c.panes.length + c.lines.length + c.levels.length > 0, r.id); for (const p of c.panes) { assert.equal(p.t.length, p.v.length); assert.equal(p.t.at(-1) + p.tf_s <= c.candle_t + STEP, true); assert.ok(Object.values(TF_S).includes(p.tf_s)) } }
});
