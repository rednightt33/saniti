/* How a trade ends (HYPEUSDT_STRATEGIES.md 8.3, EXEC-STRATEGY-ENGINE E): by hand-made candles, long and short. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compile, read } from '../src/engine.ts';
import { end, endNow, plan, replay } from '../src/trades.ts';
import type { Held } from '../src/trades.ts';
import { book, series, T0, walk } from './made-up.ts';

const flat = (n: number, p = 100) => ({ t: Array.from({ length: n }, (_, i) => T0 + i * 300), o: Array(n).fill(p), h: Array(n).fill(p + .1), l: Array(n).fill(p - .1), c: Array(n).fill(p) });
const L: Held = { side: 'long', entry_t: T0 + 600, stop: 99, target: 104, emergency: 98, close_tf: '1h', until: T0 + 600 + 86400 };
const S: Held = { side: 'short', entry_t: T0 + 600, stop: 101, target: 96, emergency: 102, close_tf: '1h', until: T0 + 600 + 86400 };

test('nothing happens while the price stays, and a trade not yet entered has no end', () => { assert.equal(end(flat(40), L), null); assert.equal(end(flat(2), L), null) });
test('a price under the stop ends the trade only at the hour\'s close', () => {
  const b = flat(40); for (let i = 5; i < 9; i++) { b.l[i] = 98.4; b.c[i] = 98.5 } assert.equal(end(b, L), null, 'back over the stop before the hour ended');
  b.c[11] = 98.7; b.l[11] = 98.6; assert.deepEqual(end(b, L), { t: T0 + 3600, price: 98.7, why: 'stop' });
  const g = flat(40); g.c[11] = 101.4; g.h[11] = 101.5; assert.deepEqual(end(g, S), { t: T0 + 3600, price: 101.4, why: 'stop' });
});
test('the emergency stop is touched, and a candle that opens beyond it fills at its open', () => {
  const b = flat(40); b.l[7] = 97.9; assert.deepEqual(end(b, L), { t: T0 + 2400, price: 98, why: 'emergency' });
  b.o[7] = 97.5; assert.equal(end(b, L)?.price, 97.5); assert.equal(end({ ...b }, { ...L, emergency: null }), null);
  const g = flat(40); g.h[7] = 102.6; g.o[7] = 102.5; assert.equal(end(g, S)?.price, 102.5);
});
test('the target is touched; in a candle that touches both, the worse one counts', () => {
  const b = flat(40); b.h[9] = 104.2; assert.deepEqual(end(b, L), { t: T0 + 3000, price: 104, why: 'target' }); b.o[9] = 104.1; assert.equal(end(b, L)?.price, 104.1);
  b.l[9] = 97; assert.equal(end(b, L)?.why, 'emergency'); const g = flat(40); g.l[9] = 95.9; assert.equal(end(g, S)?.price, 96);
});
test('of the candle that runs only the emergency stop counts: what else it touches waits for its close, as the closed candles have it (ERRORS M1918)', () => {
  const f = { t: T0 + 600, o: 100, h: 104.5, l: 97.9 }; assert.deepEqual(endNow(f, L, T0 + 700), { t: T0 + 700, price: 98, why: 'emergency' }); assert.equal(endNow({ ...f, o: 97.5 }, L, T0 + 700)?.price, 97.5); assert.equal(endNow({ ...f, t: L.entry_t - 300 }, L, T0 + 700), null, 'before it went in');
  assert.equal(endNow({ ...f, l: 98.4 }, L, T0 + 700), null, 'the target is touched, and the emergency stop may still be'); assert.deepEqual(endNow({ ...f, l: 98.4 }, { ...L, emergency: null }, T0 + 9999), { t: T0 + 900, price: 104, why: 'target' }, 'never after the candle');
  const b = flat(40), k = 9; b.h[k] = 104.5; b.l[k] = 97.9; const x = endNow({ t: b.t[k], o: b.o[k], h: 101, l: 97.9 }, L, b.t[k] + 60)!, y = end(b, L)!; assert.deepEqual([x.price, x.why], [y.price, y.why], 'the same end as on the closed candle');
});
test('the time limit ends it at the close of the last candle inside it', () => { const b = flat(400); assert.deepEqual(end(b, L), { t: T0 + 600 + 86400, price: 100, why: 'time' }) });
test('an hour whose last candle never traded still closes the stop', () => { const b = flat(40); b.c[10] = 98.8; b.l[10] = 98.7; const g = { t: b.t.filter((_, i) => i !== 11), o: b.o.filter((_, i) => i !== 11), h: b.h.filter((_, i) => i !== 11), l: b.l.filter((_, i) => i !== 11), c: b.c.filter((_, i) => i !== 11) }; assert.equal(end(g, L)?.why, 'stop') });
test('the plan: the stop at the lowest price, at least 1% away; over 2% it is too far', () => {
  const c = compile(book.setups[1], series(walk(1, 900)));
  assert.deepEqual({ ...plan(c, 98.5, null, 100), dist_pct: 0 }, { price: 100, stop: 98.5, dist_pct: 0, target: 109, emergency: 97, too_far: false });
  assert.equal(plan(c, 99.8, null, 100).stop, 99); assert.equal(plan(c, 97.9, null, 100).too_far, true); assert.equal(plan(compile(book.setups[2], c.x), 98.5, null, 100).target, null);
});
test('a replay\'s result in R is its return over its own stop distance, after the fee', () => {
  const c = compile(book.setups[1], series(walk(1891, 60 * 288))), o = replay(c, read(c).signals, .002); assert.ok(o.length > 5);
  for (const q of o) if (q.end) { assert.ok(Math.abs((q.r as number) * (1 - q.stop / q.price) - (q.ret as number)) < 1e-12); assert.ok(!q.skipped); if (q.end.why === 'target') assert.ok((q.r as number) > 5) }
});
