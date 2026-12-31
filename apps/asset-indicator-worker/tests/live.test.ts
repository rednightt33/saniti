import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLS, slice, STEP } from '../src/bars.ts';
import { candle, contractRows, join } from '../src/live.ts';
import { START, walk } from './fakes.ts';

const b = walk(3, 60), rows = (a: number, z: number, o: { open?: boolean; cut?: number } = {}) => Array.from({ length: z - a }, (_, k) => a + k).map(i => candle(String(b.t[i]), JSON.stringify([b.o[i], b.h[i], b.l[i], b.c[i], b.v[i], o.open && i === z - 1 ? 0 : 1, 1, i === o.cut ? 1 : b.t[i - 1]]))!);
test('published candles win and the live ones continue them', () => {
  const j = join(slice(b, 0, 40), rows(30, 60, { open: true }), 1000); assert.deepEqual([j.bars.t.length, j.live, j.gap, j.forming], [59, 19, false, b.c[59]]); assert.deepEqual(j.next, { t: b.t[59], o: b.o[59], h: b.h[59], l: b.l[59], c: b.c[59] }, 'the candle that runs: its open stands from its first moment'); assert.equal(join(slice(b, 0, 40), rows(30, 60), 1000).next, null); for (const k of COLS) assert.deepEqual(j.bars[k], b[k].slice(0, 59), k);
});
test('a broken link takes nothing after it', () => { const j = join(slice(b, 0, 40), rows(30, 60, { cut: 50 }), 1000); assert.deepEqual([j.bars.t.length, j.gap], [50, true]); assert.equal(join(slice(b, 0, 20), rows(30, 60), 1000).gap, true) });
test('only the candles a sheet needs are kept', () => { const j = join(slice(b, 0, 40), rows(30, 60), 10); assert.equal(j.bars.t[0], b.t[30]); assert.equal(j.bars.t.length, 30) });
test('a row that cannot be read is none', () => { for (const x of ['', '{}', '[1,2]', '[1,2,null,4,5,1,1,0]', 'x']) assert.equal(candle('300', x), null, x); assert.equal(candle('x', '[1,2,3,4,5,1,1,0]'), null) });

const f = (t: number, closed: number, v = 100, bought = 60) => JSON.stringify([1, 1, 1, 2, v, 2 * v, 9, bought, 2 * bought, 5000, null, 1.5, .0001, 0, 7, null, null, closed]), s = (closed: number) => JSON.stringify([10, 20, 3, 4, 8, closed]);
test('the contract\'s row in the columns of the published files', () => {
  const c = contractRows({ [START]: f(START, 1) }, { [START]: s(1) }, { [START]: '0.0002' }, START + 400); assert.deepEqual(c.rows, [[START, 2, 20, 40, -2, -4, 5000, 1.5, .0001, 0, 7, null, 200, 20]]); assert.deepEqual(c.paid, { t: [START], rate: [.0002] }); assert.equal(c.through, START + STEP);
});
test('a running 5 minutes is left out, and spot is waited for a moment', () => {
  const T = START + STEP; assert.equal(contractRows({ [START]: f(START, 1), [T]: f(T, 0) }, { [START]: s(1), [T]: s(0) }, {}, T + 100).through, START + STEP);
  assert.equal(contractRows({ [START]: f(START, 1), [T]: f(T, 1) }, { [START]: s(1), [T]: s(0) }, {}, T + STEP + 5).through, START + STEP); assert.equal(contractRows({ [START]: f(START, 1), [T]: f(T, 1) }, { [START]: s(1) }, {}, T + STEP + 31).through, T + STEP);
  const late = contractRows({ [START]: f(START, 1), [T]: f(T, 1) }, { [START]: s(1), [T]: s(0) }, {}, T + STEP + 31); assert.equal(late.through, T + STEP); assert.deepEqual([late.rows[1][4], late.rows[1][13]], [null, null], 'after the wait too: its first trades are not the whole of it');
  assert.equal(contractRows({ [START]: f(START, 1) }, {}, {}, START + STEP + 1).through, START + STEP, 'a coin whose spot is not recorded waits for none');
});
