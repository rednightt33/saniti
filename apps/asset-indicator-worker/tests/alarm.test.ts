import { test } from 'node:test';
import assert from 'node:assert/strict';
import '@edge-lab';
import { alarmOf, met, rings, truth } from '../src/alarm.ts';
import type { Alarm, Past } from '../src/alarm.ts';
import { itemOf } from '../src/catalog.ts';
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
  for (const [over, words] of [[{ id: '' }, /id/], [{ tickers: [] }, /null for all/], [{ timeframe: '2h' }, /not a timeframe/], [{ match: 'some' }, /all or any/], [{ conditions: [] }, /1 to 6/], [{ conditions: [c('rsi', 'nope', 'value', 'above', 1)] }, /not an output/], [{ conditions: [c('rsi', 'rsi', 'value', 'above')] }, /has a level/],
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
