/* R1 re-check D-02: other ways an optional (indexed) mcap file can be bad. Does the newer price publication still serve? */
import { test } from 'node:test';
import { createApp } from '/home/user/saniti/apps/screener-worker/src/server.ts';
import { startFakeTerminal, universe } from '/home/user/saniti/apps/screener-worker/tests/fake-terminal.mjs';
import { PROXY, auth, call, configFor } from '/home/user/saniti/apps/screener-worker/tests/helpers.ts';
const names = (u: any) => Object.keys(u.prices).filter(t => t !== 'IHSG');
const variants: Record<string, (u2: any) => any> = {
  oversize_index: u2 => ({ mcap: names(u2).map(t => [t, 1e12, 35]), files: { mcap: { bytes: 999_999_999 } } }),
  not_gzip_body: u2 => ({ mcap: names(u2).map(t => [t, 1e12, 35]), files: { mcap: { body: 'garbage not gzip' } } }),
  sha_mismatch: u2 => ({ mcap: names(u2).map(t => [t, 1e12, 35]), files: { mcap: { sha256: 'a'.repeat(64) } } }),
  http_500: u2 => ({ mcap: names(u2).map(t => [t, 1e12, 35]), files: { mcap: { status: 500 } } }),
  wrong_dataset: u2 => ({ mcap: names(u2).map(t => [t, 1e12, 35]), files: { mcap: { doc: { schema_version: 1, dataset: 'broker', columns: ['t', 'market_cap'], t: ['A'], market_cap: [1] } } } }),
};
for (const [v, mk] of Object.entries(variants)) test(`R1 optional mcap: ${v}`, async () => {
  const u = universe(6, 300), u2 = universe(6, 301);
  const fake = await startFakeTerminal({ key: PROXY, publication: { finished_at: '2026-10-27T13:03:23Z', ...u, actions: [], files: {}, mcap: names(u).map((t, i) => [t, (i + 2) * 1e12, 35]) } });
  const app = createApp(configFor(fake.url, { SCREENER_THREADS: '1' }), { pollMs: 3_600_000 });
  const port = await app.listen(0, '127.0.0.1');
  try {
    await app.refresher.tick();
    fake.publish({ finished_at: '2026-10-28T13:03:23Z', ...u2, actions: [], ...mk(u2) });
    await app.refresher.tick();
    const st = app.state(); const cat = await call(port, 'GET', '/v1/catalog', undefined, auth());
    const cap = JSON.stringify(cat.body).match(/"market_cap"[^}]{0,200}/)?.[0]?.slice(0, 160);
    console.log(`RESULT ${v}: current=${st.current!.finished_at} outcome=${JSON.stringify((st as any).outcome)} refresh=${JSON.stringify((st as any).refresh ?? '').slice(0, 200)}`);
  } finally { await app.close(); await fake.close() }
});
