import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crossed, read, sig } from '../src/read.ts';
import { just, odd, readOne, trend } from '../src/sheet.ts';
import { itemOf } from '../src/catalog.ts';
import { num } from '../src/text.ts';

const up = Array.from({ length: 100 }, (_, i) => i + 1), n = 100;
test('a figure: now, before, its rank and its run', () => {
  assert.deepEqual(read('figure', up, up, n), { v: 100, prev: 99, pct: 99.5, run: 99 }); assert.deepEqual(read('figure', [...up, 50], [...up, 50], n), { v: 50, prev: 100, pct: 49, run: -1 });
});
test('a figure that mostly stands at zero is not extreme there', () => { const v = up.map(i => i % 10 ? 0 : i); v[99] = 0; assert.equal((read('figure', v, up, n) as any).pct, 45.5) });
test('a line that never moves is a setting, and too few readings have no rank', () => {
  assert.equal(read('figure', up.map(() => 60), up, n), null); assert.equal((read('figure', up.slice(0, 40), up.slice(0, 40), n) as any).pct, null);
});
test('a late reading says how late, and one older than the window is none', () => {
  assert.deepEqual(read('figure', [...up.slice(0, 98), null, undefined], up, n), { v: 98, prev: 97, pct: 99.5, run: 97, late: 2 });
  assert.equal(read('figure', [1, 2, ...new Array(98).fill(null)], up, 50), null);
});
test('a price level is read by how far the price stands from it, by the newest price', () => {
  const r = read('line', up.map((_, i) => i ? 50 : 49), up, n) as any; assert.deepEqual([r.v, r.away, r.pct, r.run], [50, 100, 99.5, 0]);
  assert.equal((read('line', [...up.slice(0, 99), null], up, n) as any).away, sig(100 * (100 / 99 - 1), 4));
});
test('a running sum is read by its change over 20 candles, wherever it began', () => {
  const a = up.map(i => i * i), b = a.map(x => x + 1e6); assert.deepEqual(read('running', a, up, n), read('running', b, up, n)); assert.equal((read('running', a, up, n) as any).change, 100 ** 2 - 80 ** 2);
});
test('an index multiplied up is read in percent, wherever it began', () => { const a = up.map(i => 1000 + i * i), r = read('compound', a, up, n) as any; assert.deepEqual(r, read('compound', a.map(x => 8 * x), up, n)); assert.equal(r.change, sig(100 * (11000 / 7400 - 1))) });
test('a state and how long it has stood; a flag and how long ago', () => {
  assert.deepEqual(read('state', [1, 1, -1, -1, -1], [1, 1, 1, 1, 1], 5), { v: -1, for: 3 });
  assert.deepEqual(read('flag', [0, 1, 0, 0], [1, 1, 1, 1], 4), { on: false, ago: 2, ran: 1, often: 1 }); assert.deepEqual(read('flag', [0, 0, 1, 1], [1, 1, 1, 1], 4), { on: true, ago: 2, ran: 2, often: 2 }); assert.deepEqual(read('flag', [0, 0, 0, 0], [1, 1, 1, 1], 4), { on: false, ago: null, ran: 0, often: 0 });
  assert.deepEqual(read('flag', [1, 0, 1, 1, 1, 0], [1, 1, 1, 1, 1, 1], 6), { on: false, ago: 1, ran: 3, often: 4 });
});
test('a guide crossed, and one only touched from one side', () => {
  assert.deepEqual(crossed([20, 40, 75, 65, 60], [30, 70], 5), { level: 70, up: false, ago: 1 }); assert.equal(crossed([0, 5, 0, 8], [0], 4), null);
  assert.equal(crossed([5, 10.950000000000001, 20, 10.95, 10.950000000000001], [10.95], 5)!.ago, 1, 'the noise of a calculation crosses nothing');
});
test('a coin at 0.0000041 keeps its price', () => { assert.equal(sig(.00000412345678), .00000412346); assert.equal((read('line', up.map(i => i * 1e-8), up.map(i => i * 1.01e-8), n) as any).away, 1) });
test('a reading later than the others of its source is not among the unusual or the new ones; a contract that is late as a whole still is', () => {
  const fig = (pct: number, late?: number) => ({ k: 'x', kind: 'figure', r: { v: 1, prev: 1, pct, run: 1, ...(late ? { late } : {}) } }) as any, flag = (late?: number) => ({ k: 'f', kind: 'flag', r: { on: true, ago: 1, ...(late ? { late } : {}) } }) as any;
  const names = (all: Map<string, any>) => [odd(all).map(o => o.key).sort(), just(all).map(o => o.key).sort()];
  assert.deepEqual(names(new Map([['rsi', [fig(99)]], ['dv_open_interest', [fig(99), flag()]], ['dv_ls_top', [fig(1, 20), flag(20)]]])), [['dv_open_interest', 'rsi'], ['dv_open_interest']]);
  assert.deepEqual(names(new Map([['rsi', [fig(50)]], ['dv_open_interest', [fig(99, 1), flag(1)]], ['dv_ls_top', [fig(1, 21)]]])), [['dv_open_interest'], ['dv_open_interest']]);
});
test('the line of a day: one close an hour and the newest, an hour without its candle left out', () => {
  const bars = (t: number[]) => ({ t, c: t.map(x => x / 300) }) as any, all = Array.from({ length: 600 }, (_, i) => i * 300), n = 599;
  assert.deepEqual(trend(bars(all)), Array.from({ length: 25 }, (_, h) => n - (24 - h) * 12)); assert.deepEqual(trend(bars(all.filter(t => t !== (n - 36) * 300))).length, 24);
  assert.deepEqual(trend(bars(all.slice(0, 13))), [0, 12]); assert.deepEqual(trend(bars([])), []);
});
test('of one indicator the most telling flag that began, never one that has just ended as if it had begun', () => {
  const flag = (k: string, r: any) => ({ k, kind: 'flag', r: { late: undefined, ...r }, last: [] }) as any, on = (ago: number, often: number) => ({ on: true, ago, ran: ago, often }), off = (ago: number, ran: number, often: number) => ({ on: false, ago, ran, often });
  const of = (...list: any[]) => just(new Map([['alpha_sma_band', list]])).map(({ key: _, ...x }) => x);
  assert.deepEqual(of(flag('outside', on(1, 40)), flag('above_upper', on(1, 21)), flag('leave_any', on(1, 30))), [{ k: 'above_upper', ago: 0, ended: false }]);
  assert.deepEqual(of(flag('above_upper', off(1, 9, 21)), flag('inside', on(1, 500))), [{ k: 'inside', ago: 0, ended: false }], 'what holds now goes before what is over'); assert.deepEqual(of(flag('above_upper', off(1, 9, 21))), [{ k: 'above_upper', ago: 1, ended: true }]);
  assert.deepEqual(of(flag('back_in_any', off(1, 1, 30))), [{ k: 'back_in_any', ago: 1, ended: false }], 'an event of one candle has happened'); assert.deepEqual(of(flag('inside', on(3, 3))), []);
});
test('a figure is written so that it can be read, however small', () => { assert.deepEqual([2e-19, 1.23456e-12, .00000371, .5, 48211, -1.2345e9, 0].map(num), ['2e-19', '1.235e-12', '0.00000371', '0.5', '48,211', '-1.234B', '0']) });
test('a flag that only says another of its indicator in general is marked, one that stands for itself is not', () => {
  const x = itemOf('alpha_sma_band')!, n = 200, col = (on: (i: number) => boolean) => Array.from({ length: n }, (_, i) => on(i) ? 1 : 0), below = (i: number) => i >= 195 || i > 50 && i < 60, above = (i: number) => i > 20 && i < 40;
  const got = readOne(x, { above_upper: col(above), below_lower: col(below), outside: col(i => above(i) || below(i)) } as any, { t: Array.from({ length: n }, (_, i) => i * 300), o: [], h: [], l: [], c: Array(n).fill(1), v: [] } as any, '5m');
  assert.deepEqual(got.map(q => [q.k, (q.r as any).general ?? false]), [['above_upper', false], ['below_lower', false], ['outside', true]]);
});
