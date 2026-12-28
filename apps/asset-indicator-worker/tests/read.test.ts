import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crossed, read, sig } from '../src/read.ts';
import { just, odd, trend } from '../src/sheet.ts';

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
  assert.deepEqual(read('flag', [0, 1, 0, 0], [1, 1, 1, 1], 4), { on: false, ago: 2 }); assert.deepEqual(read('flag', [0, 0, 1, 1], [1, 1, 1, 1], 4), { on: true, ago: 2 }); assert.deepEqual(read('flag', [0, 0, 0, 0], [1, 1, 1, 1], 4), { on: false, ago: null });
});
test('a guide crossed, and one only touched from one side', () => {
  assert.deepEqual(crossed([20, 40, 75, 65, 60], [30, 70], 5), { level: 70, up: false, ago: 1 }); assert.equal(crossed([0, 5, 0, 8], [0], 4), null);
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
