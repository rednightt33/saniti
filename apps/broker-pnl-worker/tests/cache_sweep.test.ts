/* UD159 (the user 2026-12-07, "7 Kadaluarsa sendiri"): an answer nobody asked for in CACHE_IDLE_MS leaves its cache, so the
   worker's memory falls back to its data when the pages are not used; one asked again stays. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CACHE_IDLE_MS, Lru } from '../src/server.ts';

test('an answer not asked for the idle time leaves the cache; one asked again stays', async () => {
  const c = new Lru<string>(8), t0 = Date.now();
  c.set('a', 'A'); c.set('b', 'B');
  assert.equal(c.sweep(CACHE_IDLE_MS, t0 + CACHE_IDLE_MS - 1000), 0, 'nothing leaves before the idle time');
  await new Promise(r => setTimeout(r, 40));
  c.get('b');                                                    // b asked again now, a not since 40 ms
  assert.equal(c.sweep(30), 1, 'a, idle 40 ms against 30, leaves; b, asked again, stays');
  assert.equal(c.size, 1); assert.equal(c.get('b'), 'B'); assert.equal(c.get('a'), undefined);
  assert.equal(c.sweep(CACHE_IDLE_MS, Date.now() + CACHE_IDLE_MS + 1), 1); assert.equal(c.size, 0);
});
test('the least recently used still leaves first when the cache is full, and its time with it', () => {
  const c = new Lru<number>(2);
  c.set('x', 1); c.set('y', 2); c.set('z', 3);
  assert.equal(c.size, 2); assert.equal(c.get('x'), undefined);
  assert.equal(c.sweep(0, Date.now() + 1), 2, 'only the two held are swept: the one pushed out left with its time');
});
