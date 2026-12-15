/* Agent D: an indexed but invalid mcap file (a negative market cap) while the price/actions files are fine and newer:
   does the Screener keep serving the older snapshot (no new prices) until the publisher is fixed? */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '/home/user/saniti/apps/screener-worker/src/server.ts';
import { startFakeTerminal, universe, xsectionMcapDoc } from '/home/user/saniti/apps/screener-worker/tests/fake-terminal.mjs';
import { PROXY, auth, call, configFor } from '/home/user/saniti/apps/screener-worker/tests/helpers.ts';
const names = (u: any) => Object.keys(u.prices).filter(t => t !== 'IHSG');
test('invalid optional mcap file blocks a refresh that has newer prices', async () => {
  const u = universe(6, 300), u2 = universe(6, 301);
  const good = { finished_at: '2026-10-27T13:03:23Z', ...u, actions: [], files: {}, mcap: names(u).map((t, i) => [t, (i + 2) * 1e12, 35]) };
  const fake = await startFakeTerminal({ key: PROXY, publication: good });
  const app = createApp(configFor(fake.url, { SCREENER_THREADS: '1' }), { pollMs: 3_600_000 });
  await app.listen(0, '127.0.0.1');
  try {
    await app.refresher.tick();
    const s0 = app.state().current!;
    console.log('S0 finished_at', s0.finished_at, 'price_data', s0.price_data.slice(0, 8));
    // a newer publication (one more bar), mcap file with a negative market cap
    fake.publish({ finished_at: '2026-10-28T13:03:23Z', ...u2, actions: [], files: { mcap: { doc: xsectionMcapDoc(names(u2).map((t, i) => [t, i === 0 ? -5 : (i + 2) * 1e12, 35])) } }, mcap: names(u2).map(t => [t, 1e12, 35]) });
    await app.refresher.tick();
    const s1 = app.state().current!;
    console.log('S1 finished_at', s1.finished_at, 'price_data', s1.price_data.slice(0, 8), 'outcome', JSON.stringify(app.state().outcome ?? app.state()).slice(0, 200));
  } finally { await app.close(); await fake.close() }
});
