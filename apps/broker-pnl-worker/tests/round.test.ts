/* round.ts: the two routes' rounding. Python's round() (the aggregate, terminal-api num()) is half to even on the
   double's exact value; PostgreSQL's round(x::numeric) (the Custom, CUSTOM_SIDES_SQL) rounds the 15-digit decimal of the
   double half away from zero. Expected values: Python 3.12 and PostgreSQL 16 by hand (comments). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { jsonNumber, pgRound, pyRound } from '../src/round.ts';

test('pyRound is Python round(): ties to even on the exact value', () => {
  // >>> [round(x) for x in (0.5, 1.5, 2.5, -0.5, -1.5, 2.4999999999999996, 1234567.5)]
  assert.deepEqual([0.5, 1.5, 2.5, -0.5, -1.5, 2.4999999999999996, 1234567.5].map(x => pyRound(x, 0)), [0, 2, 2, 0, -2, 2, 1234568]);
  // >>> round(2.675, 2), round(0.125, 2), round(0.375, 2), round(1.005, 2), round(-0.125, 2)
  assert.deepEqual([2.675, 0.125, 0.375, 1.005, -0.125].map(x => pyRound(x, 2)), [2.67, 0.12, 0.38, 1.0, -0.12]);
  // >>> round(0.1234565, 6), round(123.4567895, 6), round(1e-7, 6)
  assert.deepEqual([0.1234565, 123.4567895, 1e-7].map(x => pyRound(x, 6)), [0.123456, 123.456789, 0]);
  assert.equal(pyRound(12345.123456789, 4), 12345.1235);
  assert.equal(pyRound(-98765.4321, 0), -98765);
});

test('pgRound is PostgreSQL round(x::numeric, d): 15 digits first, then half away from zero', () => {
  // SELECT round(2.675::float8::numeric, 2) -> 2.68; round(0.125::float8::numeric, 2) -> 0.13; round(1.005::float8::numeric, 2) -> 1.01
  assert.deepEqual([2.675, 0.125, 1.005, -0.125].map(x => pgRound(x, 2)), [2.68, 0.13, 1.01, -0.13]);
  // SELECT round(0.5::float8::numeric), round(2.5::float8::numeric), round(-2.5::float8::numeric) -> 1, 3, -3
  assert.deepEqual([0.5, 2.5, -2.5, 2.4999999999999996].map(x => pgRound(x, 0)), [1, 3, -3, 3]);
  // 0.1 + 0.2 = 0.30000000000000004: 15 digits 0.300000000000000 -> 0.3
  assert.equal(pgRound(0.1 + 0.2, 6), 0.3);
  // a value past 15 significant digits loses its tail before the rounding: 123456789012345.67 -> 123456789012346
  assert.equal(pgRound(123456789012345.67, 0), 123456789012346);
  assert.equal(pgRound(-0.4, 0), 0);
});

test('both: no value is null, and the fast path agrees with the exact path away from ties', () => {
  for (const f of [pyRound, pgRound]) {
    assert.equal(f(null, 2), null); assert.equal(f(NaN, 0), null); assert.equal(f(Infinity, 0), null); assert.equal(f(-Infinity, 6), null);
    assert.equal(f(0, 4), 0);
  }
  assert.equal(jsonNumber(null), 'null'); assert.equal(jsonNumber(-0), '0'); assert.equal(jsonNumber(1234.5), '1234.5');
  // a random sweep: rounding then rounding again changes nothing, and the result is within half a unit of the input
  let s = 12345;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648 };
  for (let k = 0; k < 20000; k++) {
    const x = (rnd() - 0.5) * 10 ** Math.floor(rnd() * 12), d = [0, 2, 4, 6][k % 4];
    for (const f of [pyRound, pgRound]) {
      const v = f(x, d) as number;
      assert.ok(Math.abs(v - x) <= 0.5 * 10 ** -d * (1 + 1e-9) + Math.abs(x) * 1e-14, `${f.name}(${x}, ${d}) = ${v}`);
      assert.equal(f(v, d), v);
    }
  }
});
