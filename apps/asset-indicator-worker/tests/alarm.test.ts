import { test } from 'node:test';
import assert from 'node:assert/strict';
import '@edge-lab';
import { alarmOf, judge, met, rings, truth } from '../src/alarm.ts';
import type { Alarm, Past } from '../src/alarm.ts';
import { itemOf, ITEMS, MARKS } from '../src/catalog.ts';
import { compute, yearBarsOf } from '../src/compute.ts';
import { comparedOf, pointAt } from '../src/relative.ts';
import { frame } from './made.ts';

const c = (indicator: string, output: string | null, compare: any, op: any, level: number | null = null) => ({ indicator, output, compare, op, level });
const q = frame(21, '1h', 1300), keys = ['rsi', 'dv_cvd_futures', 'dv_open_interest', 'dv_liquidations', 'ema', 'dv_ls_top'], got = compute({ ...q, yearBars: yearBarsOf(3600) }, keys.map(k => itemOf(k)!)), S = 3600, N = 720;
/** every condition read from the alarm's own candles */
const own = (a: Alarm, bars: any, values: any, from: number): Past[] => a.conditions.map(() => ({ tf: '1h', bars, values, from, n: N }));
const alarm = (match: 'all' | 'any', ...conditions: any[]): Alarm => { const a = alarmOf({ id: 'a', tickers: null, timeframe: '1h', match, conditions }); assert.equal(typeof a, 'object', String(a)); return a as Alarm };
const ALARMS: Record<string, Alarm> = {
  flows: alarm('all', c('dv_cvd_futures', 'delta', 'sd', 'below', -1), c('dv_open_interest', 'oi', 'average', 'below')), crossing: alarm('any', c('rsi', 'rsi', 'value', 'crosses_above', 55), c('price', null, 'value', 'crosses_below', q.bars.c[900])),
  level: alarm('all', c('ema', itemOf('ema')!.outs[0].k, 'percentile', 'above', 80), c('dv_liquidations', 'short', 'percentile', 'above', 90)),
};
test('the past rings exactly where it would have rung candle by candle, knowing no more than that candle', () => {
  for (const [name, a] of Object.entries(ALARMS)) {
    const past = rings(a, q.bars, own(a, q.bars, got.values, 400), 400, 0), live: number[] = []; let before = true;
    for (let end = 400; end < 1300; end++) {                          // the data as it was at the close of candle `end`
      const cut = q.bars.c.slice(0, end + 1), each = a.conditions.map(x => { const it = x.indicator === 'price' ? null : itemOf(x.indicator)!, at = it ? comparedOf(it.outs.find(o => o.k === x.output)!.kind, got.values.get(x.indicator)![x.output!].slice(0, end + 1), cut) : (i: number) => cut[i] ?? null, w = it?.window ?? { avg: 1, len: 2 }; return truth(x, pointAt(at, end, N, w), pointAt(at, end - 1, N, w)) });
      const on = met(a, each); if (on && !before && end > 400) live.push(q.bars.t[end] + S); before = on;
    }
    assert.ok(live.length > 8, `${name}: ${live.length}`); assert.deepEqual(past.at.filter(t => t > q.bars.t[400] + S), live, name); assert.equal(past.now, before);
    const cut = 1100, less = Object.fromEntries(Object.entries(q.bars).map(([k, v]) => [k, v.slice(0, cut)])) as any, short = rings(a, less, own(a, less, new Map([...got.values].map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([o, y]) => [o, y.slice(0, cut)]))])), 400), 400, 0); assert.deepEqual(short.at, past.at.filter(t => t <= q.bars.t[cut - 1] + S));
  }
});
test('it keeps quiet after a ring for as long as it was told', () => { const a = ALARMS.crossing, all = rings(a, q.bars, own(a, q.bars, got.values, 400), 400, 0).at, calm = rings(a, q.bars, own(a, q.bars, got.values, 400), 400, 24 * S).at; assert.ok(calm.length < all.length && calm.every((t, i) => all.includes(t) && (!i || t - calm[i - 1] >= 24 * S))) });
test('a number that is not there makes nothing true, above or below', () => {
  for (const op of ['above', 'below'] as const) for (const compare of ['value', 'average', 'sd', 'percentile'] as const) assert.equal(truth(c('rsi', 'rsi', compare, op, compare === 'average' ? null : 0), null, null), false);
  const young = { x: 5, avg: null, sd: null, lo: null, hi: null }; assert.equal(truth(c('rsi', 'rsi', 'sd', 'above', -9), young, null), false); assert.equal(truth(c('rsi', 'rsi', 'value', 'above', 4), young, null), true); assert.equal(truth(c('rsi', 'rsi', 'value', 'crosses_above', 4), young, null), false, 'a crossing needs a candle before');
});
test('what is wrong with an alarm is said', () => {
  const ok = { id: 'x', tickers: ['CRYPTO:A'], timeframe: '1h', match: 'all', conditions: [c('rsi', 'rsi', 'value', 'above', 70)] }; assert.equal(typeof alarmOf(ok), 'object');
  for (const [over, words] of [[{ id: '' }, /id/], [{ tickers: [] }, /null for all/], [{ timeframe: '2h' }, /not a timeframe/], [{ match: 'some' }, /all or any/], [{ conditions: [] }, /1 to 8/], [{ conditions: [c('rsi', 'nope', 'value', 'above', 1)] }, /not an output/], [{ conditions: [c('rsi', 'rsi', 'value', 'above')] }, /has a level/],
    [{ conditions: [c('rsi', 'rsi', 'average', 'above', 3)] }, /none with average/], [{ conditions: [c('price', null, 'sd', 'above', 2)] }, /compare its value/], [{ conditions: [c('dv_liquidations', 'bar_l', 'percentile', 'above', 2)] }, /compare its value/], [{ conditions: [c('chart_patterns', 'x', 'value', 'above', 2)] }, /not an output/], [{ conditions: [c('dv_ls_top', 'top', 'value', 'above', 60)] }, /a day late/],
    [{ conditions: [{ ...c('rsi', 'rsi', 'value', 'above', 1), timeframe: '5m' }] }, /its own timeframe, 1h: .* not 5m/], [{ conditions: [{ ...c('rsi', 'rsi', 'value', 'above', 1), timeframe: '2h' }] }, /2h is not a timeframe/], [{ conditions: [{ ...c('rsi', 'rsi', 'value', 'above', 1), ticker: '' }] }, /is a coin/]] as [any, RegExp][]) assert.match(String(alarmOf({ ...ok, ...over })), words, JSON.stringify(over));
});
test('a condition of a longer timeframe reads its last candle that had closed by then, and a crossing there holds until the next one closes', () => {
  const four = Math.floor(1300 / 4), first = q.bars.t.findIndex(t => t % (4 * S) === 0), L = { t: [] as number[], o: [] as number[], h: [] as number[], l: [] as number[], c: [] as number[], v: [] as number[] };
  for (let k = 0; k < four - 1; k++) { const i = first + 4 * k; L.t.push(q.bars.t[i]); L.o.push(q.bars.o[i]); L.h.push(Math.max(...q.bars.h.slice(i, i + 4))); L.l.push(Math.min(...q.bars.l.slice(i, i + 4))); L.c.push(q.bars.c[i + 3]); L.v.push(1) }
  const level = [...L.c].sort((x, y) => x - y)[L.c.length >> 1];
  for (const op of ['above', 'crosses_above'] as const) {
    const a = alarm('all', c('rsi', 'rsi', 'value', 'above', 45), { ...c('price', null, 'value', op, level), timeframe: '4h' }), past = rings(a, q.bars, [own(a, q.bars, got.values, 400)[0], { tf: '4h', bars: L as any, values: new Map(), from: 0, n: 180 }], 400, 0), live: number[] = []; let before = true;
    for (let i = 400; i < 1300; i++) {
      const T = q.bars.t[i] + S, j = L.t.filter(t => t + 4 * S <= T).length - 1, on = got.values.get('rsi')!.rsi[i]! > 45 && L.c[j] > level && (op === 'above' || L.c[j - 1] <= level); if (on && !before && i > 400) live.push(T); before = on;
    }
    assert.ok(live.length > 3, `${op}: ${live.length}`); assert.deepEqual(past.at.filter(t => t > q.bars.t[400] + S), live, op);
  }
});
/** rules as the AI traders write them (2026-12-29), each beside the same thing counted by hand on the bare columns */
const val = (k: string, o: string) => got.values.get(k)![o] as number[], num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v), B = q.bars, px = (output: string | null) => ({ indicator: 'price', output });
const top = (v: number[], i: number, n: number) => Math.max(...v.slice(i - n + 1, i + 1)), low = (v: number[], i: number, n: number) => Math.min(...v.slice(i - n + 1, i + 1)), some = (i: number, n: number, f: (k: number) => boolean, times = 1) => { let m = 0; for (let k = i; k > i - n; k--) if (f(k)) m++; return m >= times };
const RULES: Record<string, [any, (i: number) => boolean]> = {
  'a close above the highest high of the 6 candles before': [{ conditions: [{ ...c('price', 'close', 'value', 'above'), than: { ...px('high'), over: { how: 'max', n: 6 }, before: 1 } }] }, i => B.c[i] > top(B.h, i - 1, 6)],
  'a new low of 18 candles while the RSI stands 3 over its own': [{ conditions: [{ ...c('price', 'low', 'value', 'below'), than: { ...px('low'), over: { how: 'min', n: 18 }, before: 1 } }, { ...c('rsi', 'rsi', 'value', 'above', 3), than: { indicator: 'rsi', output: 'rsi', over: { how: 'min', n: 18 }, before: 1 } }] },
    i => B.l[i] < low(B.l, i - 1, 18) && val('rsi', 'rsi')[i] > low(val('rsi', 'rsi'), i - 1, 18) + 3],
  'liquidated within 24 candles, open interest falling over 12, the high at its EMA': [{ conditions: [{ ...c('dv_liquidations', 'bar_s', 'value', 'above', 0), within: 24 }, { ...c('dv_open_interest', 'oi', 'value', 'below', 0), over: { how: 'change', n: 12 } }, { ...c('price', 'high', 'value', 'above'), than: { indicator: 'ema', output: 'ema' } }] },
    i => some(i, 24, k => val('dv_liquidations', 'bar_s')[k] > 0) && val('dv_open_interest', 'oi')[i] - val('dv_open_interest', 'oi')[i - 12] < 0 && B.h[i] > val('ema', 'ema')[i]],
  'bought on balance over 4 candles, near the top of 72, twice of 8 under its average': [{ conditions: [{ ...c('dv_cvd_futures', 'delta', 'value', 'above', 0), over: { how: 'sum', n: 4 } }, { ...c('price', null, 'value', 'above', 60), over: { how: 'place', n: 72 } }, { ...c('rsi', 'rsi', 'value', 'below', 50), within: 8, times: 2 }] },
    i => [0, 1, 2, 3].reduce((a, k) => a + val('dv_cvd_futures', 'delta')[i - k], 0) > 0 && 100 * (B.c[i] - low(B.l, i, 72)) / (top(B.h, i, 72) - low(B.l, i, 72)) > 60 && some(i, 8, k => val('rsi', 'rsi')[k] < 50, 2)],
  'first a low RSI at a new low, then within 6 candles a close over that candle': [{ conditions: [{ ...c('price', null, 'value', 'above'), than: { ...px('high'), setup: true } }], setup: { within: 6, conditions: [c('rsi', 'rsi', 'value', 'below', 45), { ...c('price', 'low', 'value', 'below'), than: { ...px('low'), over: { how: 'min', n: 10 }, before: 1 } }] } },
    i => [1, 2, 3, 4, 5, 6].some(k => val('rsi', 'rsi')[i - k] < 45 && B.l[i - k] < low(B.l, i - k - 1, 10) && B.c[i] > B.h[i - k])],
  'the shorts liquidated in 6 candles together more than on nine of ten of the 300 before': [{ conditions: [{ ...c('dv_liquidations', 'short', 'percentile', 'above', 90), over: { how: 'sum', n: 6 } }] },
    i => { const sum = (z: number) => [0, 1, 2, 3, 4, 5].reduce((a, k) => a + (val('dv_liquidations', 'short')[z - k] ?? 0), 0), x = sum(i); let below = 0; for (let k = 0; k < 300; k++) if (sum(i - k) < x) below++; return 100 * below / 299 > 90 }],
  'a rise over 12 candles two deviations over what it was in the 100 before': [{ conditions: [{ ...c('price', null, 'sd', 'above', 2), over: { how: 'change', n: 12 } }] },
    i => { const d = Array.from({ length: 100 }, (_, k) => B.c[i - k] - B.c[i - k - 12]), m = d.reduce((a, b) => a + b, 0) / 100; return (d[0] - m) / Math.sqrt(d.reduce((a, b) => a + (b - m) ** 2, 0) / 100) > 2 }],
  'a cross of the RSI over its mean of 10, at any of the last 5 candles': [{ conditions: [{ ...c('rsi', 'rsi', 'value', 'crosses_above'), than: { indicator: 'rsi', output: 'rsi', over: { how: 'mean', n: 10 } }, within: 5 }] },
    i => some(i, 5, k => { const m = (z: number) => val('rsi', 'rsi').slice(z - 9, z + 1).reduce((a, b) => a + b, 0) / 10; return val('rsi', 'rsi')[k] > m(k) && !(val('rsi', 'rsi')[k - 1] > m(k - 1)) })],
};
test('a rule over the last candles, against another figure or after a setup is true on exactly the candles a count by hand gives', () => {
  for (const [name, [x, by]] of Object.entries(RULES)) {
    const a = alarmOf({ id: 'a', tickers: null, timeframe: '1h', match: 'all', ...x }) as Alarm; assert.equal(typeof a, 'object', `${name}: ${a}`);
    const of = [...a.conditions, ...(a.setup?.conditions ?? [])].map(() => ({ tf: '1h', bars: B, values: got.values, from: 400, n: N })), live: number[] = []; let before = by(430);
    // from where every candle a rule looks back to is one it may be judged on
    for (let i = 431; i < 1300; i++) { const on = by(i); if (on && !before) live.push(B.t[i] + S); before = on }
    assert.ok(live.length > 5 && live.length < 250, `${name}: ${live.length}`); assert.deepEqual(rings(a, B, of, 400, 0).at.filter(t => t > B.t[430] + S), live, name);
  }
});
test('a hole is left out of a figure over candles, and more than half of them missing is no number', () => {
  const hole = val('rsi', 'rsi').map((v, i) => i % 3 === 1 ? null : v), few = val('rsi', 'rsi').map((v, i) => i % 3 ? null : v), a = alarmOf({ id: 'a', tickers: null, timeframe: '1h', match: 'all', conditions: [{ ...c('rsi', 'rsi', 'value', 'above', 0), over: { how: 'mean', n: 12 } }] }) as Alarm;
  const at = (v: any[], i: number) => judge(a, [{ spot: k => k, point: () => null, raw: (_, __, k) => v[k] ?? null }]).at(i); assert.equal(at(hole, 600).met, true); assert.deepEqual([at(few, 600).met, at(few, 600).now], [false, [null]]); assert.equal(at(hole, 601).met, false, 'its own candle has none');
});
test('what is wrong with the new forms is said', () => {
  const ok = { id: 'x', tickers: null, timeframe: '1h', match: 'all' }, r = c('rsi', 'rsi', 'value', 'above', 70), than = px('high'), S1 = { conditions: [r], within: 6 };
  for (const [x, words] of [[{ ...r, within: 1 }, /2 to 100/], [{ ...r, within: 5, times: 6 }, /how many/], [{ ...r, times: 2 }, /how many/], [{ ...r, over: { how: 'median', n: 3 } }, /over is one of/], [{ ...r, over: { how: 'sum', n: 301 } }, /300/], [{ ...c('rsi', 'rsi', 'sd', 'above', 1), than: px('high') }, /than compares the value/],
    [{ ...c('price', 'close', 'value', 'above'), than: px('mid') }, /the price is its/], [{ ...c('price', 'close', 'value', 'above'), than: { indicator: 'dv_ls_top', output: 'top' } }, /a day late/], [{ ...c('price', 'close', 'value', 'above'), than: { ...than, before: 101 } }, /before/], [{ ...c('price', 'close', 'value', 'above'), than: { ...than, setup: true } }, /where the alarm has a setup/]] as [any, RegExp][])
    assert.match(String(alarmOf({ ...ok, conditions: [x] })), words, JSON.stringify(x));
  assert.match(String(alarmOf({ ...ok, conditions: Array(5).fill(r), setup: { conditions: Array(4).fill(r), within: 3 } })), /at most 8/); assert.match(String(alarmOf({ ...ok, conditions: [r], setup: { ...S1, within: 0 } })), /1 to 100/);
  assert.match(String(alarmOf({ ...ok, conditions: [{ ...c('price', 'close', 'value', 'above'), than: { ...than, setup: true }, timeframe: '4h' }], setup: S1 })), /own coin and timeframe/); assert.equal(typeof alarmOf({ ...ok, conditions: [{ ...c('price', 'close', 'value', 'above'), than: { ...than, setup: true } }], setup: S1 }), 'object');
});
test('every mark of the unusual is a condition the judge takes, and every flag and line of the contract is among them', () => {
  for (const m of MARKS) assert.equal(typeof alarmOf({ id: 'x', tickers: null, timeframe: '15m', match: 'all', conditions: [m] }), 'object', JSON.stringify(m));
  const has = (key: string, k: string) => MARKS.some(m => m.indicator === key && m.output === k); assert.equal(new Set(MARKS.map(m => JSON.stringify(m))).size, MARKS.length);
  for (const x of ITEMS) if (x.source === 'contract' && x.outs.some(o => !o.late)) { assert.ok(MARKS.some(m => m.indicator === x.key), x.key); for (const o of x.outs) if (o.kind === 'flag') assert.ok(has(x.key, o.k), `${x.key}.${o.k}`); if (x.line) assert.ok(has(x.key, x.line.k), x.key) }
  // what each names is there: an output that is renamed would drop out unseen
  for (const m of MARKS) assert.ok(itemOf(m.indicator)!.outs.some(o => o.k === m.output), `${m.indicator}.${m.output}`);
});
