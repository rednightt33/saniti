/* Agent D: dumps the worker's real /v1/catalog and /v1/universe (publication with and without the mcap file) for the old-page check */
import { test } from 'node:test';
import fs from 'node:fs';
import { createApp } from '/home/user/saniti/apps/screener-worker/src/server.ts';
import { startFakeTerminal, universe } from '/home/user/saniti/apps/screener-worker/tests/fake-terminal.mjs';
import { PROXY, auth, call, configFor } from '/home/user/saniti/apps/screener-worker/tests/helpers.ts';
const OUT = '/tmp/claude-0/s/724314823624/scratchpad/dump';
for (const withCap of [true, false]) test(`dump ${withCap}`, async () => {
  const u = universe(6, 300);
  const pub = { finished_at: '2026-10-27T13:03:23Z', ...u, actions: [], files: {}, ...(withCap ? { mcap: Object.keys(u.prices).filter(t => t !== 'IHSG').map((t, i) => [t, i === 1 ? null : (i + 2) * 1e12, 35]) } : {}) };
  const fake = await startFakeTerminal({ key: PROXY, publication: pub });
  const app = createApp(configFor(fake.url, { SCREENER_THREADS: '1' }), { pollMs: 3_600_000 });
  const port = await app.listen(0, '127.0.0.1');
  try {
    await app.refresher.tick();
    const c = await call(port, 'GET', '/v1/catalog', undefined, auth()), un = await call(port, 'GET', '/v1/universe', undefined, auth());
    fs.writeFileSync(`${OUT}/catalog_${withCap ? 'cap' : 'nocap'}.json`, JSON.stringify(c.body));
    fs.writeFileSync(`${OUT}/universe_${withCap ? 'cap' : 'nocap'}.json`, JSON.stringify(un.body));
  } finally { await app.close(); await fake.close() }
});
