/* Agent D (EXEC-MCAP check 2026-12-15): a publication whose mcap file changes only in free_float_pct (same market_cap
   values) is a new snapshot (sameFiles) with the SAME sid. swap() retires the old snapshot after deadline+1s:
   pool.drop(old.sid) = pool.drop(new sid). Does the current snapshot still answer after that? */
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createApp } from '/home/user/saniti/apps/screener-worker/src/server.ts';
import { startFakeTerminal, universe } from '/home/user/saniti/apps/screener-worker/tests/fake-terminal.mjs';
import { OWNER_A, PROXY, auth, call, configFor } from '/home/user/saniti/apps/screener-worker/tests/helpers.ts';

const U = { security_types: ['stock'], price_min: null, adv20_min_idr: null };
const pub = (finished_at: string, ff: number) => ({ finished_at, ...universe(6, 300), actions: [], files: {},
  mcap: Object.keys(universe(6, 300).prices).filter(t => t !== 'IHSG').map((t, i) => [t, (i + 2) * 1e12, ff]) });
const run = (port: number) => call(port, 'POST', '/v1/run', { schema_version: 1, client_order: { page: 'p', seq: 1 }, options: { exhaustive: true },
  definition: { universe: { ...U, metric_filters: [{ kind: 'value', metric: { kind: 'universe', attr: 'cap' }, op: 'gt', value: 3.5e12 }] }, logic: 'all',
    conditions: [{ id: 'a', enabled: true, test: { kind: 'value', metric: { kind: 'universe', attr: 'bars' }, op: 'gt', value: 0 } }] } }, auth(OWNER_A));

test('same market caps, other free float: same sid, new snapshot; the answers after the old one is retired', async () => {
  const fake = await startFakeTerminal({ key: PROXY, publication: pub('2026-10-27T13:03:23Z', 35) });
  const app = createApp(configFor(fake.url, { SCREENER_THREADS: '1', SCREENER_DEADLINE_MS: '1000' }), { pollMs: 3_600_000 });
  const port = await app.listen(0, '127.0.0.1');
  try {
    await app.refresher.tick();
    const sid0 = app.state().current!.sid, f0 = app.state().current!.finished_at;
    const r0 = await run(port);
    assert.equal(r0.status, 200, JSON.stringify(r0.body));
    fake.publish(pub('2026-10-27T23:00:00Z', 36));
    await app.refresher.tick();
    const cur = app.state().current!;
    console.log('SID0', sid0, 'SID1', cur.sid, 'finished_at', f0, '->', cur.finished_at, 'same sid:', sid0 === cur.sid);
    const r1 = await run(port);
    console.log('run right after swap:', r1.status, r1.body?.code ?? '', r1.body?.rows?.length);
    await new Promise(r => setTimeout(r, 2500));
    const r2 = await run(port);
    console.log('run 2.5 s after swap (old retired):', r2.status, JSON.stringify(r2.body).slice(0, 300));
    const u = await call(port, 'GET', '/v1/universe', undefined, auth());
    console.log('universe:', u.status);
  } finally { await app.close(); await fake.close() }
});
