/* A service nobody asks anything: it stops asking for the publication, which is what lets Railway put it to sleep, and goes on
   the moment somebody does (EXEC UD1183). */
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';
import { setLogSink } from '../../screener-worker/src/log.ts';
import { loadConfig, type Config } from '../src/config.ts';
import { createService, type Service } from '../src/server.ts';
import { market } from './market.ts';
import { KEY, envFor, startTerminal } from './terminal.ts';

setLogSink(() => {});
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screener-rest-')), M = market({ stocks: 3, brokerDays: 40, quiet: 4 }), term = await startTerminal(M.files), env = envFor(term.url, dir, { SCREENER_TABLE_DUCKDB: 'false' }); Object.assign(process.env, env); fs.mkdirSync(path.join(dir, 'tables'));
/** twenty looks a second and half a second without a question, for a minute and five */
const cfg: Config = { ...loadConfig(env), pollS: 0.05, idlePollS: 0.5 }; assert.equal(loadConfig(env).idlePollS, 300); assert.equal(loadConfig({ ...env, SCREENER_TABLE_IDLE_POLL_S: '0' }).idlePollS, 0);
let S: Service, base = '', id = ''; const open = async (c: Config) => { S = createService(c); await new Promise<void>(ok => S.server.listen(0, '127.0.0.1', () => ok())); base = `http://127.0.0.1:${(S.server.address() as AddressInfo).port}` };
const get = async (p: string, key = true) => { const r = await fetch(base + p, { headers: key ? { 'x-screener-table-key': KEY } : {} }); return { status: r.status, body: await r.json() as any } }, health = async () => (await get('/health', false)).body, wait = (ms: number) => new Promise(ok => setTimeout(ok, ms));
const until = async (what: string, is: () => boolean | Promise<boolean>, ms = 120_000 /* they end long before; a busy machine takes ten times as long */) => { const end = Date.now() + ms; while (!await is()) { assert.ok(Date.now() < end, what); await wait(20) } }, looks = () => term.requests.filter(r => r === 'GET /state').length;
/** the looks of a second */
const more = async () => { const n = looks(); await wait(1000); return looks() - n };
const next = (finished_at: string, files = M.files) => term.publish({ ...files, state: { ...files.state, finished_at } });
after(async () => { await S?.close(); await term.close(); fs.rmSync(dir, { recursive: true, force: true }) });

test('while a round runs the publication is asked for all the same, and the service does not say it rests', async () => {
  await open(cfg); await until('the round starts', async () => (await health()).calculating); const n = looks(); await until('the round’s end', async () => { const h = await health(); if (h.calculating) assert.equal(h.rests, false); return !h.calculating }); assert.ok(looks() - n >= 8, `${looks() - n} looks beside a round of some seconds`);
  await until('the first table', async () => !!(await health()).table); await until('at rest', async () => (await health()).rests); id = (await health()).table;
});
test('nobody asks: the publication is left alone, and a look at /health changes nothing of that', async () => {
  await until('no looks', async () => await more() === 0); for (let k = 0; k < 5; k++) assert.equal((await health()).rests, true); assert.equal(await more(), 0);
  // a new one is not seen; who knows of it asks something, and the round runs without anybody waiting for it
  next('2026-10-28T11:00:00Z'); assert.equal(await more(), 0); assert.equal((await health()).published_at, '2026-10-28T10:00:00Z');
  const held = await get('/v1/patterns'); assert.equal(held.status, 200); await until('the new publication', async () => (await health()).published_at === '2026-10-28T11:00:00Z'); await until('at rest again', async () => (await health()).rests);
  // the same files: the table is the one there was, and the page is told the time of the newest publication all the same
  assert.equal((await health()).table, id); assert.equal((await get('/v1/meta')).body.published, '2026-10-28T11:00:00Z');
  assert.ok(await more() > 0, 'a question has the publication asked for again'); await until('no looks again', async () => await more() === 0);
});
test('a key that is not the service\'s wakes nothing', async () => { const r = await fetch(`${base}/v1/meta`, { headers: { 'x-screener-table-key': 'x'.repeat(40) } }); assert.equal(r.status, 401); assert.equal(await more(), 0) });
test('what could not be done is tried again, asked or not: a publication that cannot be read, a round that failed', async () => {
  term.broken.set('/state', 503); await get('/v1/patterns'); await until('a look that failed', async () => (await health()).unread > 0); await wait(700); assert.equal((await health()).rests, false); assert.ok(await more() > 0);
  term.broken.clear(); await until('read again', async () => (await health()).unread === 0); await until('at rest', async () => (await health()).rests);
  const N = market({ stocks: 3, brokerDays: 40, bars: 330 }); fs.rmSync(path.join(dir, 'files'), { recursive: true, force: true }); term.broken.set(`broker-${M.days.at(-1)}`, 403); next('2026-10-29T10:00:00Z', N.files); await get('/v1/patterns'); await until('a round that failed', async () => (await health()).failures > 0); await wait(700); const h = await health(); assert.equal(h.rests, false); assert.ok(await more() > 0); term.broken.clear();
});
test('a service told never to rest asks as it always did, and says that it does not rest', async () => {
  await S.close(); next('2026-10-28T12:00:00Z'); await open({ ...cfg, idlePollS: 0 }); await until('the publication', async () => (await health()).published_at === '2026-10-28T12:00:00Z'); await wait(900); assert.equal((await health()).rests, false); assert.ok(await more() > 0);
});
