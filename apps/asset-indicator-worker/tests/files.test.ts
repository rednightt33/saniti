/* What is asked once more, and what is not (src/files.ts `ask`): terminal-api and the bucket answered 408 or dropped the connection three times on 2026-12-30, and each time the next question was answered. */
import '@edge-lab';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AssetFiles, Unreachable } from '../src/files.ts';

const STAMP = '2026-12-30T00:00:00Z', good = () => new Response(JSON.stringify({ generated_at: STAMP })), late = () => { throw new DOMException('its time was up', 'TimeoutError') }, gone = () => { throw new TypeError('fetch failed') };
const broken = () => new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('{"gen')); c.error(new TypeError('terminated')) } })), says = (status: number) => () => new Response('', { status });
/** the manifest asked of one that answers `list` in turn -> what became of it, and how often it was asked */
async function asked(...list: (() => Response)[]): Promise<[unknown, number]> {
  let n = 0; const files = new AssetFiles({ url: 'http://up', proxyKey: 'k'.repeat(40), fileOrigin: 'http://up', fetch: (async () => list[Math.min(n++, list.length - 1)]()) as typeof fetch });
  try { return [await files.read('CRYPTO:BTC', STAMP), n] } catch (e) { return [e, n] }
}
test('what was dropped on the way is asked once more', async () => {
  for (const [what, first] of Object.entries({ 408: says(408), 500: says(500), 503: says(503), 'a connection that broke': gone, 'half an answer': broken })) assert.deepEqual(await asked(first, good), [null, 2], what);
});
test('once, and then it is said as before', async () => {
  for (const first of [says(408), says(502), gone, broken]) { const [e, n] = await asked(first); assert.ok(e instanceof Unreachable, String(e)); assert.equal(n, 2); assert.equal((e as Error).name, 'Unreachable') }
  const [e] = await asked(says(408)); assert.match((e as Error).message, /The manifest of CRYPTO:BTC: answered 408/);
  const [other, n] = await asked(gone, says(404)); assert.ok(!(other instanceof Unreachable)); assert.match((other as Error).message, /answered 404/); assert.equal(n, 2, 'the second answer is what counts');
});
test('what a second question does not change is not asked again', async () => {
  for (const [first, unreachable] of [[says(404), false], [says(422), false], [says(401), true], [says(403), true], [says(429), true], [late, true]] as const) { const [e, n] = await asked(first); assert.equal(n, 1, String(e)); assert.equal(e instanceof Unreachable, unreachable, String(e)) }
});
