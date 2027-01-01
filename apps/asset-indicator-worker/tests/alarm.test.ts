import { test } from 'node:test';
import assert from 'node:assert/strict';
import '@edge-lab';
import { alarmOf, all, judge, met, reach, rings, trackOf, truth } from '../src/alarm.ts';
import type { Alarm, Past } from '../src/alarm.ts';
import { itemOf, ITEMS, MARKS } from '../src/catalog.ts';
import { compute, yearBarsOf } from '../src/compute.ts';
import { comparedOf, pointAt } from '../src/relative.ts';
import { frame } from './made.ts';

const c = (indicator: string, output: string | null, compare: any, op: any, level: number | null = null) => ({ indicator, output, compare, op, level });
const q = frame(21, '1h', 1300), keys = ['rsi', 'dv_cvd_futures', 'dv_open_interest', 'dv_liquidations', 'ema', 'dv_ls_top'], got = compute({ ...q, yearBars: yearBarsOf(3600) }, keys.map(k => itemOf(k)!)), S = 3600, N = 720;
/** every condition read from the alarm's own candles */
const own = (a: Alarm, bars: any, values: any, from: number): Past[] => all(a).map(() => ({ tf: '1h', bars, values, from, n: N }));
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
  for (const [over, words] of [[{ id: '' }, /id/], [{ tickers: [] }, /null for all/], [{ timeframe: '2h' }, /not a timeframe/], [{ match: 'some' }, /all or any/], [{ conditions: [] }, /1 to 10/], [{ conditions: [c('rsi', 'nope', 'value', 'above', 1)] }, /not an output/], [{ conditions: [c('rsi', 'rsi', 'value', 'above')] }, /has a level/],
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
  // a pattern of three steps (2026-12-30): a flush, the bounce after it, and its failure under the low of the candle before the bounce
  'first a low RSI, then a close over the 3 highs before, then a close under the low two candles before that one': [{ conditions: [{ ...c('price', null, 'value', 'below'), than: { ...px('low'), setup: true, before: 2 } }],
    setup: { within: 8, conditions: [{ ...c('price', null, 'value', 'above'), than: { ...px('high'), over: { how: 'max', n: 3 }, before: 1 } }], setup: { within: 12, conditions: [c('rsi', 'rsi', 'value', 'below', 40)] } } },
    i => [1, 2, 3, 4, 5, 6, 7, 8].some(k => { const j = i - k; return B.c[j] > top(B.h, j - 1, 3) && some(j - 1, 12, z => val('rsi', 'rsi')[z] < 40) && B.c[i] < B.l[j - 2] })],
  'the low RSI of the first step is read by the second, at its own candle': [{ conditions: [{ ...c('price', null, 'value', 'above'), than: { ...px('high'), setup: true } }], setup: { within: 5, conditions: [{ ...c('rsi', 'rsi', 'value', 'above', 8), than: { indicator: 'rsi', output: 'rsi', setup: true } }], setup: { within: 4, conditions: [c('rsi', 'rsi', 'value', 'below', 45)] } } },
    i => [1, 2, 3, 4, 5].some(k => B.c[i] > B.h[i - k] && [1, 2, 3, 4].some(m => val('rsi', 'rsi')[i - k - m] < 45 && val('rsi', 'rsi')[i - k] > val('rsi', 'rsi')[i - k - m] + 8))],
  'a new low of 12 candles, and either the shorts liquidated or the RSI under 35 on one of 3': [{ conditions: [{ ...c('price', 'low', 'value', 'below'), than: { ...px('low'), over: { how: 'min', n: 12 }, before: 1 } }, { ...c('dv_liquidations', 'bar_s', 'value', 'above', 0), or: [{ ...c('rsi', 'rsi', 'value', 'below', 35), within: 3 }] }] },
    i => B.l[i] < low(B.l, i - 1, 12) && (val('dv_liquidations', 'bar_s')[i] > 0 || some(i, 3, k => val('rsi', 'rsi')[k] < 35))],
  'a fall of more than 1.5% in 9 candles, open interest not up with it': [{ conditions: [{ ...c('price', null, 'value', 'below', -1.5), over: { how: 'change_pct', n: 9 } }, { ...c('dv_open_interest', 'oi', 'value', 'below', 1), over: { how: 'change_pct', n: 9 } }] },
    i => 100 * (B.c[i] - B.c[i - 9]) / B.c[i - 9] < -1.5 && 100 * (val('dv_open_interest', 'oi')[i] / val('dv_open_interest', 'oi')[i - 9] - 1) < 1],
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
    const of = all(a).map(() => ({ tf: '1h', bars: B, values: got.values, from: 400, n: N })), live: number[] = [], got_ = rings(a, B, of, 400, 0), start = B.t.findIndex(t => t + S === got_.since); let before = by(start - 1);
    assert.ok(start >= 400 && start <= 500, `${name}: ${start}`); for (let i = start; i < 1300; i++) { const on = by(i); if (on && !before) live.push(B.t[i] + S); before = on }
    assert.ok(live.length > 5 && live.length < 250, `${name}: ${live.length}`); assert.deepEqual(got_.at, live, name);
  }
});
test('a hole is left out of a figure over candles, and more than half of them missing is no number', () => {
  const hole = val('rsi', 'rsi').map((v, i) => i % 3 === 1 ? null : v), few = val('rsi', 'rsi').map((v, i) => i % 3 ? null : v), a = alarmOf({ id: 'a', tickers: null, timeframe: '1h', match: 'all', conditions: [{ ...c('rsi', 'rsi', 'value', 'above', 0), over: { how: 'mean', n: 12 } }] }) as Alarm;
  const at = (v: any[], i: number) => judge(a, [{ spot: k => k, point: () => null, raw: (_, __, k) => v[k] ?? null }]).at(i); assert.equal(at(hole, 600).met, true); assert.deepEqual([at(few, 600).met, at(few, 600).now], [false, [null]]); assert.equal(at(hole, 601).met, false, 'its own candle has none');
});
test('what is wrong with the new forms is said', () => {
  const ok = { id: 'x', tickers: null, timeframe: '1h', match: 'all' }, r = c('rsi', 'rsi', 'value', 'above', 70), than = px('high'), S1 = { conditions: [r], within: 6 };
  for (const [x, words] of [[{ ...r, within: 1 }, /2 to 100/], [{ ...r, within: 5, times: 6 }, /how many/], [{ ...r, times: 2 }, /how many/], [{ ...r, over: { how: 'median', n: 3 } }, /over is one of/], [{ ...r, over: { how: 'sum', n: 301 } }, /300/], [{ ...c('rsi', 'rsi', 'sd', 'above', 1), than: px('high') }, /than compares the value/],
    [{ ...c('price', 'close', 'value', 'above'), than: px('mid') }, /the price is its/], [{ ...c('price', 'close', 'value', 'above'), than: { indicator: 'dv_ls_top', output: 'top' } }, /a day late/], [{ ...c('price', 'close', 'value', 'above'), than: { ...than, before: 101 } }, /before/], [{ ...c('price', 'close', 'value', 'above'), than: { ...than, setup: true } }, /where a setup came before it/], [{ ...r, or: [] }, /or is a list/], [{ ...r, or: [{ ...r, or: [r] }] }, /without another or/], [{ ...r, or: [{ ...r, level: null }] }, /has a level/]] as [any, RegExp][])
    assert.match(String(alarmOf({ ...ok, conditions: [x] })), words, JSON.stringify(x));
  assert.match(String(alarmOf({ ...ok, conditions: Array(6).fill(r), setup: { conditions: Array(5).fill(r), within: 3 } })), /at most 10/); assert.match(String(alarmOf({ ...ok, conditions: Array(5).fill({ ...r, or: [r] }), setup: S1 })), /at most 10/); assert.match(String(alarmOf({ ...ok, conditions: [r], setup: { ...S1, within: 0 } })), /1 to 100/);
  assert.match(String(alarmOf({ ...ok, conditions: [{ ...c('price', 'close', 'value', 'above'), than: { ...than, setup: true }, timeframe: '4h' }], setup: S1 })), /own coin and timeframe/); assert.equal(typeof alarmOf({ ...ok, conditions: [{ ...c('price', 'close', 'value', 'above'), than: { ...than, setup: true } }], setup: S1 }), 'object');
});
test('a figure beside that of another coin is read at the same moments, and where the other has no candle there is no number: the rule stands as it stood', () => {
  const o = frame(77, '1h', 1300).bars, gone = 700, other = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, (v as number[]).filter((_, i) => i !== gone)])) as any, pct = { over: { how: 'change_pct', n: 24 } }, Y = 'CRYPTO:Y';
  const a = alarmOf({ id: 'a', tickers: null, timeframe: '1h', match: 'all', conditions: [{ ...c('price', null, 'value', 'below', -1), ...pct, than: { ...px(null), ...pct, ticker: Y } }] }) as Alarm; assert.equal(typeof a, 'object', String(a)); assert.deepEqual(o.t, B.t);
  const got_ = rings(a, B, [{ tf: '1h', bars: B, values: new Map(), from: 400, n: N, than: { tf: '1h', bars: other, values: new Map(), from: 300, n: N } }], 400, 0), ch = (v: number[], i: number) => 100 * (v[i] / v[i - 24] - 1), known = (i: number) => i !== gone && i - 24 !== gone, by = (i: number): boolean => known(i) ? ch(B.c, i) < ch(o.c, i) - 1 : by(i - 1);
  const start = B.t.findIndex(t => t + S === got_.since), live: number[] = []; for (let i = start; i < 1300; i++) if (by(i) && !by(i - 1)) live.push(B.t[i] + S); assert.equal(start, 424); assert.ok(live.length > 8, String(live.length)); assert.deepEqual(got_.at, live);
  // from where the other's figures are right, where that is later
  assert.equal(B.t.findIndex(t => t + S === rings(a, B, [{ tf: '1h', bars: B, values: new Map(), from: 400, n: N, than: { tf: '1h', bars: o, values: new Map(), from: 500, n: N } }], 400, 0).since), 524);
  assert.match(String(alarmOf({ ...a, conditions: [{ ...a.conditions[0], than: { ...px(null), ticker: '' } }] })), /is a coin/);
});
test('which of several was true is said, and data that one coin does not have holds up no other condition in its place', () => {
  const a = alarm('all', { ...c('dv_cvd_spot', 'delta', 'value', 'above', 0), or: [c('rsi', 'rsi', 'value', 'above', 50)] }), track = (v: number | null) => ({ spot: (k: number) => k, point: () => v === null ? null : { x: v, avg: null, sd: null, lo: null, hi: null }, raw: () => v });
  const at = (x: number | null, y: number | null) => { const j = judge(a, [track(x), track(y)]), s = j.at(5); return [s.met, s.each, s.now, s.by, j.known(5)] };
  assert.deepEqual(at(3, 60), [true, [true], [3], [0], true]); assert.deepEqual(at(-3, 60), [true, [true], [60], [1], true]); assert.deepEqual(at(null, 60), [true, [true], [60], [1], true]); assert.deepEqual(at(-3, 40), [false, [false], [-3], [0], true]); assert.deepEqual(at(null, null), [false, [false], [null], [0], false]);
});
test('a close at which a figure is missing is no word on a rule, unless another of its conditions is false', () => {
  const a = alarm('all', c('dv_open_interest', 'oi', 'value', 'above', 0), c('rsi', 'rsi', 'value', 'above', 50)), any = alarm('any', c('dv_open_interest', 'oi', 'value', 'above', 0), c('rsi', 'rsi', 'value', 'above', 50)), track = (v: number | null) => ({ spot: (k: number) => k, point: () => v === null ? null : { x: v, avg: null, sd: null, lo: null, hi: null }, raw: () => v });
  const at = (r: Alarm, x: number | null, y: number | null) => { const s = judge(r, [track(x), track(y)]).at(5); return [s.met, s.known] };
  assert.deepEqual([at(a, 3, 60), at(a, null, 60), at(a, null, 40), at(a, -3, 60)], [[true, true], [false, false], [false, true], [false, true]]); assert.deepEqual([at(any, null, 60), at(any, null, 40), at(any, -3, 40)], [[true, true], [false, false], [false, true]]);
  // the same rule over candles, one of them without its figure in the middle of a time it is true
  const v = B.t.map((_, i) => i < 500 ? -1 : i === 510 ? null : i < 520 ? 1 : i < 530 ? -1 : 1), past = { tf: '1h', bars: B, values: new Map([['dv_open_interest', { oi: v } as any]]), from: 400, n: N }, one = alarm('all', c('dv_open_interest', 'oi', 'value', 'above', 0));
  assert.deepEqual(rings(one, B, [past], 400, 0).at.map(t => B.t.indexOf(t - S)), [500, 530]);
});
test('a sum over candles is that of all of them or none, and so is what a running sum changed by', () => {
  const d = B.t.map((_, i) => i === 600 ? null : 100); let sum = 0; const cvd = d.map(x => x === null ? null : sum += x), past = { tf: '1h', bars: B, values: new Map([['dv_cvd_futures', { delta: d, cvd } as any]]), from: 400, n: N };
  const less = (output: string, more: any) => rings(alarm('all', { ...c('dv_cvd_futures', output, 'value', 'below', 1950), ...more }), B, [past], 400, 0).at.map(t => B.t.indexOf(t - S));
  assert.deepEqual([less('delta', { over: { how: 'sum', n: 20 } }), less('cvd', { over: { how: 'change', n: 20 } }), less('cvd', {})], [[], [], []], 'nineteen hundred stood there for a while: a candle was missing');
  assert.deepEqual(less('delta', { over: { how: 'sum', n: 19 } }).length, 0); assert.deepEqual(rings(alarm('all', { ...c('dv_cvd_futures', 'delta', 'value', 'above', 90), over: { how: 'mean', n: 20 } }), B, [past], 400, 0).at, [], 'an average goes on');
});
test('of a condition of the last candles it is said where it was true, and what it was there', () => {
  const v = B.t.map((_, i) => i === 500 ? -7 : i > 500 ? .1 : 0), past = { tf: '1h', bars: B, values: new Map([['roc', { roc: v } as any]]), from: 400, n: N }, a = alarm('all', { ...c('roc', 'roc', 'value', 'below', -4), within: 16 });
  const track = { spot: (k: number) => k, point: (k: number) => ({ x: v[k], avg: null, sd: null, lo: null, hi: null }), raw: (_: string, __: string | null, k: number) => v[k] ?? null }, at = (i: number) => { const x = judge(a, [track]).at(i); return [x.met, x.now, x.ago, x.then] };
  assert.deepEqual([at(500), at(507), at(515), at(516)], [[true, [-7], [0], [null]], [true, [.1], [7], [[-7, null]]], [true, [.1], [15], [[-7, null]]], [false, [.1], [0], [null]]]); assert.equal(rings(a, B, [past], 400, 0).at.length, 1);
});
test('the past is judged from where all that a rule looks back over is there', () => {
  const since = (x: any) => { const a = alarmOf({ id: 'a', tickers: null, timeframe: '1h', match: 'all', ...x }) as Alarm; assert.equal(typeof a, 'object', String(a)); return B.t.findIndex(t => t + S === rings(a, B, all(a).map(() => ({ tf: '1h', bars: B, values: got.values, from: 400, n: N })), 400, 0).since) }, r = c('rsi', 'rsi', 'value', 'above', 50), hi = { ...px('high'), over: { how: 'max', n: 18 }, before: 1 };
  assert.deepEqual([{ conditions: [r] }, { conditions: [{ ...r, within: 73 }] }, { conditions: [{ ...c('price', null, 'value', 'above'), than: hi }] }, { conditions: [{ ...c('price', null, 'value', 'below', 0), over: { how: 'change_pct', n: 72 } }] },
    { conditions: [r], setup: { within: 6, conditions: [{ ...r, within: 10 }], setup: { within: 20, conditions: [r, { ...c('price', null, 'value', 'above'), than: hi }] } } }].map(since), [400, 472, 418, 472, 444]);
});
test('how far back an alarm reads grows with every step before it', () => {
  const r = c('rsi', 'rsi', 'value', 'above', 70), S2 = { conditions: [r], within: 100 }, far = (setup?: any) => reach(alarmOf({ id: 'a', tickers: null, timeframe: '1h', match: 'all', conditions: [r], setup }) as Alarm); assert.deepEqual([far(S2) - far(), far({ ...S2, setup: { ...S2, setup: S2 } }) - far()], [100, 300]);
});
test('every mark of the unusual is a condition the judge takes, and every flag and line of the contract is among them', () => {
  for (const m of MARKS) assert.equal(typeof alarmOf({ id: 'x', tickers: null, timeframe: '15m', match: 'all', conditions: [m] }), 'object', JSON.stringify(m));
  const has = (key: string, k: string) => MARKS.some(m => m.indicator === key && m.output === k); assert.equal(new Set(MARKS.map(m => JSON.stringify(m))).size, MARKS.length);
  for (const x of ITEMS) if (x.source === 'contract' && x.outs.some(o => !o.late)) { assert.ok(MARKS.some(m => m.indicator === x.key), x.key); for (const o of x.outs) if (o.kind === 'flag') assert.ok(has(x.key, o.k), `${x.key}.${o.k}`); if (x.line) assert.ok(has(x.key, x.line.k), x.key) }
  // what each names is there: an output that is renamed would drop out unseen
  for (const m of MARKS) assert.ok(itemOf(m.indicator)!.outs.some(o => o.k === m.output), `${m.indicator}.${m.output}`);
});

/** the candles at which a rule rings, by its own past */
const at_ = (a: Alarm) => rings(a, q.bars, own(a, q.bars, got.values, 400), 700, 0).at.map(t => q.bars.t.indexOf(t - S));
test('a percentile stands among as many candles as the condition asks for, on every candle, live as in the past', () => {
  const x = { ...c('rsi', 'rsi', 'percentile', 'below', 50), window: 300 }, a = alarm('all', x), v = got.values.get('rsi')!.rsi as number[], hand = (i: number) => { let n = 0; for (let k = i - 299; k < i; k++) if (v[k] <= v[i]) n++; return 100 * n / 299 < 50 };
  assert.deepEqual(at_(a), q.bars.t.map((_, i) => i).filter(i => i >= 700 && hand(i) && !hand(i - 1))); assert.notDeepEqual(at_(a), at_(alarm('all', c('rsi', 'rsi', 'percentile', 'below', 50))));
  assert.ok(reach(a) > reach(alarm('all', c('rsi', 'rsi', 'percentile', 'below', 50))), 'and it looks back as far');
  for (const wrong of [{ ...x, window: 10 }, { ...x, window: 301 }, { ...c('rsi', 'rsi', 'value', 'above', 50), window: 100 }]) assert.match(String(alarmOf({ id: 'x', tickers: null, timeframe: '1h', match: 'all', conditions: [wrong] })), /window is 20 to 300/);
});
test('a rule that marks its triggers signals only at the candle they become true, never later because another condition came true', () => {
  const hot = c('rsi', 'rsi', 'value', 'above', 55), calm = c('dv_open_interest', 'oi', 'percentile', 'below', 60), v = got.values.get('rsi')!.rsi as number[], plain = at_(alarm('all', hot, calm)), marked = at_(alarm('all', { ...hot, trigger: true }, calm));
  assert.ok(marked.length > 5 && marked.length < plain.length, `${marked.length} of ${plain.length}`); assert.ok(marked.every(i => plain.includes(i) && v[i] > 55 && !(v[i - 1] > 55))); assert.deepEqual(marked, plain.filter(i => !(v[i - 1] > 55)));
  assert.match(String(alarmOf({ id: 'x', tickers: null, timeframe: '1h', match: 'all', conditions: [hot], setup: { conditions: [{ ...hot, trigger: true }], within: 3 } })), /trigger is true, on a condition of the rule itself/);
});
test('a field nothing knows is refused, wherever it stands: passed over, the rule would go on as another one', () => {
  const r = c('rsi', 'rsi', 'value', 'above', 70), ok = { id: 'x', tickers: null, timeframe: '1h', match: 'all', conditions: [r] }, px = { ...c('price', 'close', 'value', 'above'), than: { indicator: 'price', output: 'high', over: { how: 'max', n: 5 } } };
  for (const [x, words] of [[{ ...r, label: { name: 'x' } }, /label is nothing a condition has: indicator, .*trigger/], [{ ...r, windows: 300 }, /windows is nothing a condition has/], [{ ...r, or: [{ ...r, lenght: 3 }] }, /lenght is nothing a condition/], [{ ...px, than: { ...px.than, shift: 1 } }, /shift is nothing a than has/],
    [{ ...px, than: { ...px.than, over: { how: 'max', n: 5, tf: '4h' } } }, /tf is nothing an over has/], [{ ...c('rsi', 'rsi', 'value', 'above', 70), over: { how: 'max', n: 5, of: 1 } }, /of is nothing an over has/]] as [any, RegExp][]) assert.match(String(alarmOf({ ...ok, conditions: [x] })), words, JSON.stringify(x));
  assert.match(String(alarmOf({ ...ok, setup: { conditions: [r], within: 3, before: 2 } })), /before is nothing a setup has: conditions, within, setup/); for (const x of [r, px, { ...r, or: [r] }]) assert.equal(typeof alarmOf({ ...ok, conditions: [x] }), 'object');
});
test('a trigger whose figure is missing at a candle has not begun anew when it is back (ERRORS M2032)', () => {
  const n = q.bars.t.length, i = 1000, off = Array(n).fill(0), at = (k: string, out: string, v: number[], gap: number | null) => { const hot = off.map((_, j) => j >= i - 2 && j <= i + 1 ? v[1] : v[0]) as (number | null)[]; if (gap !== null) hot[i] = gap === -99 ? null : gap; const values = new Map<string, any>([[k, { [out]: hot }], ['ema', { ema: off.map((_, j) => q.bars.c[j] * (j >= i + 1 ? .5 : 2)) }]]);
    const a = alarm('all', { ...c(k, out, 'value', 'above', (v[0] + v[1]) / 2), trigger: true }, c('ema', 'ema', 'value', 'above', 0)); return rings(a, q.bars, own(a, q.bars, values, 700), 700, 0).at.map(t => q.bars.t.indexOf(t - S)) };
  // the trigger stands from i - 2 on, the other condition holds from i + 1 on: too late, whether the figure of candle i is there or not. Where the trigger was off at i it begins at i + 1
  for (const [k, out, v] of [['rsi', 'rsi', [40, 60]], ['dv_open_interest', 'change', [-1, 1]], ['dv_liquidations', 'bar_s', [0, 1]]] as [string, string, number[]][]) { assert.deepEqual(at(k, out, v, null), [], k); assert.deepEqual(at(k, out, v, -99), [], `${k}: missing`); assert.deepEqual(at(k, out, v, v[0]), [i + 1], `${k}: off and on again`) }
});
test('of two alternatives that held some candles ago, the one that is told is the newest (ERRORS M2054)', () => {
  const hot = { ...c('rsi', 'rsi', 'value', 'above', 62), within: 13, or: [{ ...c('rsi', 'rsi', 'value', 'below', 38), within: 13 }] }, a = alarm('all', hot), v = got.values.get('rsi')!.rsi as number[], j = judge(a, all(a).map((x, k) => trackOf(x, own(a, q.bars, got.values, 400)[k], q.bars, S))); let many = 0;
  for (let i = 700; i < v.length; i++) { const last = (f: (x: number) => boolean) => { for (let g = 0; g < 13; g++) if (f(v[i - g])) return g; return 99 }, up = last(x => x > 62), down = last(x => x < 38), x = j.at(i); if (Math.min(up, down) > 12) continue; if (up < 99 && down < 99) many++; assert.equal(x.ago[0], Math.min(up, down), `candle ${i}`); assert.equal(x.by[0], up <= down ? 0 : 1) }
  assert.ok(many > 5, String(many));
});
test('where the candle before cannot be told, a strategy does not begin: a signal one candle late is none of its rule (ERRORS M2061)', () => {
  const n = q.bars.t.length, i = 1000, rows = (hole: number | null, from: number) => q.bars.t.map((_, j) => j === hole ? null : j >= from && j <= i + 3 ? 60 : 40), at = (marked: boolean, hole: number | null, from: number, sure = true) => { const values = new Map<string, any>([['rsi', { rsi: rows(hole, from) }], ['ema', { ema: q.bars.c.map(x => x * .5) }]]), a = alarm('all', { ...c('rsi', 'rsi', 'value', 'above', 50), ...(marked ? { trigger: true } : {}) }, c('ema', 'ema', 'value', 'above', 0)); return rings(a, q.bars, own(a, q.bars, values, 700), 700, 0, undefined, sure).at.map(t => q.bars.t.indexOf(t - S)) };
  for (const marked of [true, false]) { assert.deepEqual(at(marked, null, i), [i]); assert.deepEqual(at(marked, i, i), [], 'it stood from the candle that is missing on, or not: nobody knows'); assert.deepEqual(at(marked, i - 1, i + 1), [i + 1], 'the candle before is there'); assert.deepEqual(at(marked, i - 1, i), [], 'the candle before is the one that is missing') }
  assert.deepEqual(at(false, i, i, false), [i + 1], 'the alarms of the AI traders go on as they were'); assert.equal(n, q.bars.t.length);
});
