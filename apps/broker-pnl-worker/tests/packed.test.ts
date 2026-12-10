/* Check C1207-C01: an answer compressed once (src/packed.ts) is one ordinary gzip member of head + tail, whatever the tail,
   so a cached answer is sent again without compressing it again. */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { test } from 'node:test';
import { pack, packedBytes, withTail } from '../src/packed.ts';

test('head + tail inflate to the answer for each tail, at every level, from one compression', async () => {
  const rows = Array.from({ length: 30000 }, (_, k) => [`T${k % 900}`, k * 7919 % 100003, crypto.randomBytes(6).toString('hex')]);
  const text = JSON.stringify({ as_of: '2026-11-09', rows, cached: false });
  const head = Buffer.from(text.slice(0, -',"cached":false}'.length));
  for (const level of [1, 4, 9]) {
    const p = await pack(head, level);
    assert.ok(packedBytes(p) < head.byteLength);
    for (const tail of [',"cached":false}', ',"cached":true}', '}']) {
      const gz = withTail(p, tail);
      assert.equal(gz[0], 0x1f); assert.equal(gz[1], 0x8b);
      const out = zlib.gunzipSync(gz);                       // checks the CRC-32 and the length of the trailer
      assert.equal(out.toString(), head.toString() + tail);
      // one member: the header, one deflate stream (its last block final) and the 8-byte trailer, nothing else
      assert.equal(zlib.inflateRawSync(gz.subarray(10, gz.byteLength - 8)).toString(), head.toString() + tail);
    }
  }
  const empty = await pack(Buffer.alloc(0), 1);
  assert.equal(zlib.gunzipSync(withTail(empty, '{}')).toString(), '{}');
  assert.deepEqual(JSON.parse(zlib.gunzipSync(withTail(await pack(head, 1), ',"cached":true}')).toString()).cached, true);
});
