/* EXEC-TERMINAL-ALERTS A5: the live bars (live.ts, redis.ts): the Redis hash read as the worker writes it, the join to
   the published bars by the links (the Terminal's rule: storage wins, a broken link takes nothing after it), and the RESP
   parser on replies split anywhere. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barOfHash, joinLive, keyOfOpen, openOfKey } from '../src/live.ts';
import type { LiveBar } from '../src/live.ts';
import { RedisReplyError, RespParser, encode, hashOf } from '../src/redis.ts';

const open = (key: string) => openOfKey(key);
const bar = (key: string, prev: string | null, tf = '5m'): LiveBar => ({ b: open(key), key, o: 1, h: 1, l: 1, c: 1, v: 1, closedMs: null, p: prev === null ? null : open(prev), seq: 1 });

test('keys on the exchange clock: an intraday bar its open, a D bar its session date', () => {
  const b = Date.parse('2026-12-17T02:15:00Z') / 1000;            // 09:15 WIB
  assert.equal(keyOfOpen('5m', b), '2026-12-17T09:15');
  assert.equal(keyOfOpen('D', b), '2026-12-17');
  assert.equal(openOfKey('2026-12-17T09:15'), b);
});

test('a bar from its hash: four prices or none, closed with its close time, a live one without', () => {
  const b = open('2026-12-17T09:15');
  const live = barOfHash('5m', b, { open: '100', high: '105', low: '99', close: '104', volume: 'null', seq: '7', status: 'live', prev_s: String(b - 300) })!;
  assert.deepEqual([live.key, live.v, live.closedMs, live.p, live.seq], ['2026-12-17T09:15', null, null, b - 300, 7]);
  const closed = barOfHash('5m', b, { open: '1', high: '1', low: '1', close: '1', status: 'closed', closed_at_ms: '1700000000000' })!;
  assert.equal(closed.closedMs, 1700000000000);
  assert.equal(barOfHash('5m', b, { open: '1', high: 'x', low: '1', close: '1' }), null);
});

test('the join: newer than the newest stored bar and linked back to it without a gap', () => {
  const stored = '2026-12-17T09:05';
  const chain = [bar('2026-12-17T09:05', '2026-12-17T09:00'), bar('2026-12-17T09:10', stored), bar('2026-12-17T09:15', '2026-12-17T09:10'), bar('2026-12-17T09:20', '2026-12-17T09:15')];
  assert.deepEqual(joinLive(stored, chain, '5m').map(x => x.key), ['2026-12-17T09:10', '2026-12-17T09:15', '2026-12-17T09:20']);
  // a hole: the 09:15 bar links to a bar Redis does not hold; nothing after it is taken
  const hole = [chain[1], bar('2026-12-17T09:20', '2026-12-17T09:15')];
  assert.deepEqual(joinLive(stored, hole, '5m').map(x => x.key), ['2026-12-17T09:10']);
  // the first live bar does not link to the stored bar (published bars behind): nothing
  assert.deepEqual(joinLive('2026-12-17T08:55', chain.slice(1), '5m'), []);
  // an unknown link: nothing
  assert.deepEqual(joinLive(stored, [bar('2026-12-17T09:10', null)], '5m'), []);
  // nothing stored: every live bar
  assert.equal(joinLive(null, chain, '5m').length, 4);
  // a D bar links to the session before by its open
  const d = { ...bar('2026-12-17T09:00', '2026-12-16T09:00'), key: '2026-12-17' };
  assert.deepEqual(joinLive('2026-12-16', [d], 'D').map(x => x.key), ['2026-12-17']);
});

test('RESP: replies split at any byte, bulk, arrays, nil and errors; commands encoded with byte lengths', () => {
  const wire = Buffer.from('*2\r\n$3\r\nabc\r\n:5\r\n$-1\r\n-ERR no\r\n*4\r\n$4\r\nopen\r\n$3\r\n1.5\r\n$5\r\nclose\r\n$1\r\n2\r\n+OK\r\n');
  for (let cut = 1; cut < wire.length; cut++) {
    const p = new RespParser(), got: unknown[] = [];
    p.push(wire.subarray(0, cut));
    for (let r = p.next(); r !== undefined; r = p.next()) got.push(r);
    p.push(wire.subarray(cut));
    for (let r = p.next(); r !== undefined; r = p.next()) got.push(r);
    assert.equal(got.length, 5, `cut ${cut}`);
    assert.deepEqual(got[0], ['abc', 5]);
    assert.equal(got[1], null);
    assert.ok(got[2] instanceof RedisReplyError);
    assert.deepEqual(hashOf(got[3] as never), { open: '1.5', close: '2' });
    assert.equal(got[4], 'OK');
  }
  assert.equal(encode(['HGETALL', 'idx:ohlcv:5m:BBCA:1']), '*2\r\n$7\r\nHGETALL\r\n$19\r\nidx:ohlcv:5m:BBCA:1\r\n');
  assert.equal(encode(['é']), '*1\r\n$2\r\né\r\n');
});
