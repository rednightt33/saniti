/* The service end to end: a publication calculated by the job in its own process, asked over HTTP, replaced, and kept when
   the next one is broken. */
import assert from 'node:assert/strict';
import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { after, mock, test } from 'node:test';
import { DuckDBInstance } from '@duckdb/node-api';
import { setLogSink } from '../../screener-worker/src/log.ts';
import { loadConfig } from '../src/config.ts';
import { BLIND_MS, OWNER_BUDGET, createService, type Service } from '../src/server.ts';
import { even } from '../src/calc.ts';
import { Screener } from '../src/screen.ts';
import { lineOf } from '../../edge-bff/screener2/src/line.ts';
import { market } from './market.ts';
import { KEY, envFor, startTerminal } from './terminal.ts';

const lines: any[] = []; setLogSink(l => lines.push(JSON.parse(l)));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screener-service-')), M = market({ stocks: 3, brokerDays: 40 }), term = await startTerminal(M.files), env = envFor(term.url, dir); Object.assign(process.env, env); fs.mkdirSync(path.join(dir, 'tables'));
let S: Service, base = ''; const open = async () => { S = createService(loadConfig(env), { poll: false }); await new Promise<void>(ok => S.server.listen(0, '127.0.0.1', () => ok())); base = `http://127.0.0.1:${(S.server.address() as AddressInfo).port}` };
const call = async (p: string, body?: unknown, head: Record<string, string> = { 'x-screener-table-key': KEY }) => { const r = await fetch(base + p, { method: body === undefined ? 'GET' : 'POST', headers: head, ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }) }); return { status: r.status, body: await r.json() as any, retry: r.headers.get('retry-after') } };
const RSI = { id: 'a', i: 'I13', f: 'n1', op: 'gt', v: 0, n: 1, p: {} }; after(async () => { await S?.close(); await term.close(); fs.rmSync(dir, { recursive: true, force: true }) });
await open();

test('before the first table: alive, not ready, and the questions say to wait', async () => {
  assert.equal((await call('/health')).body.table, null); assert.equal((await call('/ready')).status, 503); const r = await call('/v1/meta'); assert.equal(r.status, 503); assert.equal(r.retry, '30'); assert.equal((await call('/v1/meta', undefined, {})).status, 401);
});
test('a round makes the table, then the DuckDB file with the same figures', async () => {
  await S.look(); const h = (await call('/health')).body; assert.ok(h.table, JSON.stringify(h)); assert.equal(h.failures, 0); assert.equal((await call('/ready')).status, 200);
  const m = (await call('/v1/meta')).body; assert.equal(m.total, 3); assert.equal(m.price, M.prices.IHSG.at(-1)![0]); assert.equal(m.published, '2026-10-28T10:00:00Z');
  const r = await call('/v1/screen', { logic: 'all', conds: [RSI], uni: {} }, { 'x-screener-table-key': KEY, 'x-screener-owner': 'a'.repeat(16) }); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.match, 3); assert.equal(r.body.pass.a, 3);
  // the page's usual columns, against the published prices by hand: the change over 5 days, today's volume over the 20 days before, the 30 closes as a line
  for (const x of r.body.rows) { const P = M.prices[x.t], c = P.map((p: any) => p[4]), v = P.map((p: any) => p[5]), n = c.length - 1, near = (a: number, b: number, w: string) => assert.ok(Math.abs(a - b) <= 1e-4 * Math.max(1, Math.abs(b)), `${x.t} ${w}: ${a}, by hand ${b}`);
    near(x.d5, (c[n] / c[n - 5] - 1) * 100, 'd5'); near(x.vol, v[n] / (v.slice(n - 20, n).reduce((a: number, b: number) => a + b, 0) / 20), 'vol'); near(x.d30, (c[n] / c[n - 30] - 1) * 100, 'd30'); assert.equal(x.line, lineOf(c.slice(-31))); assert.equal(x.line.length, 31) }
  // Donchian: a close under the low line of the days before shows how far under it is, not its distance to the line that today itself moved
  for (const [f, op, sign] of [['l3', 'be', -1], ['l1', 'ab', 1]] as const) for (const x of (await call('/v1/screen', { conds: [{ id: 'a', i: 'I10', f, op, v: null, n: 1, p: {} }] })).body.rows) if (x.cells.a.ok) assert.ok(x.cells.a.v * sign > 0, `${x.t} ${f}: ${x.cells.a.v}`);
  assert.deepEqual((await call('/v1/counts', [{ conds: [RSI] }, { conds: [{ ...RSI, op: 'lt' }] }])).body, [3, 0]); assert.equal((await call('/v1/why', { ticker: 'T001', ask: { conds: [RSI] } })).body.cells.a.v, r.body.rows.find((x: any) => x.t === 'T001').cells.a.v); assert.deepEqual((await call('/v1/find?q=t00')).body.map((x: any) => x[0]), M.stocks);
  const ai = (await call('/v1/ai')).body; assert.equal(ai.table, h.table); const part = await fetch(base + ai.path, { headers: { 'x-screener-table-key': KEY, range: 'bytes=0-99' } }); assert.equal(part.status, 206); assert.equal((await part.arrayBuffer()).byteLength, 100); assert.equal(part.headers.get('content-range'), `bytes 0-99/${ai.bytes}`); assert.equal((await fetch(base + ai.path)).status, 401);
  const db = await DuckDBInstance.create(path.join(dir, 'ai', ai.file), { access_mode: 'READ_ONLY' }), c = await db.connect(), sql = async (q: string) => (await c.runAndReadAll(q)).getRowsJson() as any[][];
  assert.deepEqual(await sql("SELECT ticker, round(d0, 3) FROM numbers JOIN series USING (series_id) JOIN stocks USING (stock_id) WHERE key = 'I13.n1:2' ORDER BY 1").then(x => x.map(y => y[0])), M.stocks);
  const at = r.body.rows.find((x: any) => x.t === 'T002').cells.a.v, d = catalogDefault('I13'); assert.ok(Math.abs(Number((await sql(`SELECT d0 FROM numbers JOIN series USING (series_id) JOIN stocks USING (stock_id) WHERE key = 'I13.n1:${d}' AND ticker = 'T002'`))[0][0]) - at) < 1e-4);
  assert.equal(Number((await sql('SELECT count(*) FROM numbers WHERE isnan(d0)'))[0][0]), 0); assert.ok(Number((await sql("SELECT count(*) FROM series WHERE broker = 'YP'"))[0][0]) > 50); assert.deepEqual((await sql("SELECT ticker FROM radar JOIN stocks USING (stock_id) WHERE list = 'S1' AND level = 'standard' AND NOT liquid_only AND NOT near_miss AND days_in_a_row >= 1 AND result_day = (SELECT max(result_day) FROM radar) ORDER BY 1")).map(x => x[0]), ['T000', 'T002']); c.closeSync(); db.closeSync();
});
test('the same files again: only the publication moves; new prices: the broker figures are used again', async () => {
  const id = (await call('/health')).body.table; term.publish({ ...M.files, state: { ...M.files.state, finished_at: '2026-10-28T11:00:00Z' } }); await S.look(); assert.equal((await call('/health')).body.table, id); assert.equal((await call('/v1/meta')).status, 200); assert.equal((await call('/health')).body.published_at, '2026-10-28T11:00:00Z');
  const flow = fs.readdirSync(path.join(dir, 'stocks/flow')).map(f => [f, fs.statSync(path.join(dir, 'stocks/flow', f)).mtimeMs]), N = market({ stocks: 3, brokerDays: 40 }); N.files.xsection.mcap = market({ stocks: 2 }).files.xsection.mcap; term.publish({ ...N.files, state: { ...N.files.state, finished_at: '2026-10-28T12:00:00Z' } }); await S.look();
  const now = (await call('/health')).body; assert.notEqual(now.table, id); assert.equal(now.failures, 0); assert.deepEqual(fs.readdirSync(path.join(dir, 'stocks/flow')).map(f => [f, fs.statSync(path.join(dir, 'stocks/flow', f)).mtimeMs]), flow); assert.deepEqual(fs.readdirSync(path.join(dir, 'ai')).length, 1);
});
test('a publication that cannot be read leaves the old table answering, and a restart opens it at once', async () => {
  const id = (await call('/health')).body.table, broken = `broker-${M.days.at(-1)}`; term.broken.set(broken, 403); const N = market({ stocks: 3, brokerDays: 40, bars: 330 }); fs.rmSync(path.join(dir, 'files'), { recursive: true, force: true }); term.publish({ ...N.files, state: { ...N.files.state, finished_at: '2026-10-29T10:00:00Z' } }); await S.look();
  const h = (await call('/health')).body; assert.equal(h.table, id); assert.equal(h.failures, 1); assert.ok(h.last_error); assert.equal((await call('/v1/screen', { conds: [RSI] })).body.match, 3);
  await S.look(); assert.equal((await call('/health')).body.failures, 1, 'it waits before it tries again'); await S.close(); await open(); assert.equal((await call('/ready')).status, 200); term.broken.clear(); await S.look(); const g = (await call('/health')).body; assert.equal(g.failures, 0); assert.notEqual(g.table, id); assert.deepEqual(fs.readdirSync(path.join(dir, 'tables')), [g.table]);
});
test('a file that cannot be fetched is tried again twice; then the table is made without it and says so', async () => {
  await S.close(); S = createService(loadConfig(env), { poll: false, waitMs: 0 }); await new Promise<void>(ok => S.server.listen(0, '127.0.0.1', () => ok())); base = `http://127.0.0.1:${(S.server.address() as AddressInfo).port}`;
  const N = market({ stocks: 3, brokerDays: 40 }); fs.rmSync(path.join(dir, 'files'), { recursive: true, force: true }); term.broken.set('mcap', 403); term.publish({ ...N.files, state: { ...N.files.state, finished_at: '2026-10-30T10:00:00Z' } }); await S.look(); await S.look(); assert.equal((await call('/health')).body.failures, 2); await S.look(); term.broken.clear();
  const h = (await call('/health')).body; assert.equal(h.failures, 0, h.last_error); assert.deepEqual(S.screener()!.table.file.meta.unreadable.map((x: any) => x.file), ['mcap']); assert.equal((await call('/v1/screen', { conds: [{ id: 'a', i: 'cap', f: 'n1', op: 'gt', v: 0 }] })).body.match, 0); assert.ok((await call('/v1/meta')).body.waiting.includes('cap.n1'));
});
test('the page is given the list it draws from, and the answers name the table and the list they are of', async () => {
  const c = (await call('/v1/catalog')).body, m = (await call('/v1/meta')).body, a = (await call('/v1/screen', { conds: [RSI] })).body; assert.equal(m.catalog, c.id); assert.equal(a.table, m.table); assert.equal(c.indicators.length, C.length); assert.deepEqual(m.timeframes, ['daily', '4h', '1h', '15m']); assert.ok(m.day_only.FL11);
  for (const i of c.indicators) { assert.ok(!('fix' in i) && i.f.every((f: any) => !('o' in f)), i.id); for (const p of i.p) for (const o of p.o) if (o.s) assert.ok(o.s.anchor || /month|week|year/i.test(o.t), `${i.id} ${o.t}`) } assert.ok(!/EXEC-|ERRORS M|\bUD\d/.test(JSON.stringify(c)));
});
test('a wrong request is refused in words that name the place and the way out', async () => {
  const no = async (body: unknown, field: string, words: RegExp, p = '/v1/screen') => { const r = await call(p, body); assert.equal(r.status, 400, JSON.stringify(r.body)); assert.equal(r.body.error.field, field); assert.equal(r.body.error.code, 'INVALID_SCREEN'); assert.match(r.body.error.message, words) }, c = (x: object) => ({ conds: [{ ...RSI, ...x }] });
  await no([], 'body', /Send an object/); await no({}, 'conds', /list of conditions/); await no(c({ i: 'X9' }), 'conds[0].i', /id of the catalog/); await no(c({ f: 'z' }), 'conds[0].f', /It has: n1/); await no(c({ op: 'ab' }), 'conds[0].op', /"gt" \(greater than\)/); await no(c({ v: 'x' }), 'conds[0].v', /Send the number/); await no(c({ op: 'bt', v: 5, v2: 1 }), 'conds[0].v2', /smaller number as v/);
  await no(c({ op: 'xu', n: 21 }), 'conds[0].n', /1 \(today\) to 20/); await no(c({ p: { period: 99 } }), 'conds[0].p.period', /0 = /); await no(c({ sh: 3 }), 'conds[0].sh', /5 or 10/); await no({ conds: [RSI, RSI] }, 'conds[1].id', /used twice/); await no({ conds: Array(21).fill(RSI) }, 'conds', /at most 20/); await no({ logic: 'some', need: 3, conds: [RSI] }, 'need', /from 1 to/);
  await no(c({ i: 'FL11', p: brokerChoice('FL11') }), 'conds[0].br', /send its code/); await no({ conds: [], uni: { radar: { S1: 'x' } } }, 'uni.radar.S1', /Loose, Standard, Strict/); await no([c({ v: null })], '[0].conds[0].v', /Send the number/, '/v1/counts');
  assert.equal((await call('/v1/screen', '{')).body.error.code, 'INVALID_JSON'); assert.equal((await call('/v1/nothing')).status, 404); assert.equal((await call('/v1/screen', { conds: [], x: 'y'.repeat(300_000) })).status, 413);
  const odd = await new Promise<number>((ok, no) => { http.get({ port: Number(new URL(base).port), path: '//' }, r => { r.resume(); ok(r.statusCode!) }).on('error', no) }); assert.equal(odd, 400); assert.equal((await call('/health')).status, 200); assert.equal((await call('/v1/meta', undefined, { 'x-screener-table-key': KEY, 'x-screener-owner': 'me' })).body.error.code, 'INVALID_OWNER');
});
test('fifty people at once are answered; one who asks without pause is slowed, the others not', async () => {
  const ask = (k: number) => call('/v1/screen', { conds: [{ ...RSI, v: k }, { ...RSI, id: 'b', op: 'xu', v: 50, n: 20 }] }, { 'x-screener-table-key': KEY, 'x-screener-owner': k.toString(16).padStart(16, '0') }), rs = await Promise.all(Array.from({ length: 50 }, (_, k) => ask(k))); assert.ok(rs.every(r => r.status === 200));
  const one = { 'x-screener-table-key': KEY, 'x-screener-owner': 'f'.repeat(16) }, many = Array.from({ length: 100 }, () => ({ conds: Array.from({ length: 20 }, (_, k) => ({ ...RSI, id: String(k) })) })), a = await call('/v1/counts', many, one), b = await call('/v1/counts', many, one); assert.ok(OWNER_BUDGET < 2 * 2100); assert.equal(a.status, 200); assert.equal(b.status, 429); assert.match(b.body.error.message, /Try again in \d+ seconds/); assert.equal((await ask(3)).status, 200);
});
// what the check round of 2026-12-26 found (ERRORS M1257 on): each of these failed on the code before it
const next = async (N: ReturnType<typeof market>, at: string) => { term.publish({ ...N.files, state: { ...N.files.state, finished_at: at } }); await S.look(); return (await call('/health')).body };
test('a stock\'s file cut short by a full disk is made again, not used again and not in the way of every later round', async () => {
  const was = (await call('/health')).body.table, flow = path.join(dir, 'stocks/flow'), f = path.join(flow, fs.readdirSync(flow)[0]), size = fs.statSync(f).size; fs.truncateSync(f, size >> 1);
  const N = market({ stocks: 3, brokerDays: 40 }); N.files.xsection.mcap = market({ stocks: 2 }).files.xsection.mcap; const h = await next(N, '2026-10-31T10:00:00Z'); assert.equal(h.failures, 0, h.last_error); assert.notEqual(h.table, was); assert.equal(fs.statSync(f).size, size);
  // the third stock has no market cap in this publication: it is in no size
  const n = async (cap: unknown) => (await call('/v1/screen', { conds: [], uni: { cap } })).body.eligible; assert.equal(await n([null, null]), 3); assert.equal(await n([null, 1e6]), 2); assert.equal(await n([0, null]), 2);
});
test('a table cut short is calculated again after a restart; a part of the market is not taken for all of it', async () => {
  const id = (await call('/health')).body.table; await S.close(); fs.truncateSync(path.join(dir, 'tables', id, 'table.bin'), 100); await open(); assert.equal((await call('/health')).body.table, null); assert.match((await call('/v1/meta')).body.error.message, /calculating its first table|tries again by itself/); await S.look(); const h = (await call('/health')).body; assert.equal(h.table, id); assert.equal(h.failures, 0);
  const few = await next(market({ stocks: 2, brokerDays: 40 }), '2026-11-01T10:00:00Z'); assert.equal(few.table, id); assert.equal(few.failures, 1); assert.match(few.last_error, /lists 2 stocks, the table in use 3/);
  // another publication that fails counts on: the failures in a row are not forgotten
  const again = await next(market({ stocks: 2, brokerDays: 40 }), '2026-11-01T11:00:00Z'); assert.equal(again.failures, 2); const well = await next(market({ stocks: 3, brokerDays: 40 }), '2026-11-01T12:00:00Z'); assert.equal(well.failures, 0); assert.equal(well.ok, true); assert.equal(well.behind_s, 0);
});
test('a publication that cannot be asked for is said by /health, and after a while the service is not well', async () => {
  const alone = fs.mkdtempSync(path.join(os.tmpdir(), 'screener-blind-')), B = createService(loadConfig({ ...env, TERMINAL_URL: 'http://127.0.0.1:9', SCREENER_TABLE_DIR: alone }), { poll: false }); await new Promise<void>(ok => B.server.listen(0, '127.0.0.1', () => ok())); const at = `http://127.0.0.1:${(B.server.address() as AddressInfo).port}`, health = async () => await (await fetch(at + '/health')).json() as any;
  await B.look(); let h = await health(); assert.equal(h.ok, true); assert.equal(h.unread, 1); const now = Date.now(), t = mock.method(Date, 'now', () => now + BLIND_MS + 60_000); h = await health(); assert.equal(h.ok, false); assert.match(h.why[0], /could not be read for 16 minutes/);
  assert.match((await (await fetch(at + '/v1/meta', { headers: { 'x-screener-table-key': KEY } })).json() as any).error.message, /could not be read. It tries again by itself/); t.mock.restore(); await B.close(); fs.rmSync(alone, { recursive: true, force: true });
});
test('a page or a table of another list of settings is not read as this one', async () => {
  const c = (await call('/v1/catalog')).body, m = (await call('/v1/meta')).body; assert.equal(m.shape, c.shape); assert.equal((await call('/v1/screen', { shape: c.shape, conds: [RSI] })).status, 200); const r = await call('/v1/screen', { shape: 'another', conds: [RSI] }); assert.equal(r.status, 409); assert.equal(r.body.error.code, 'CATALOG_CHANGED'); assert.equal((await call('/v1/counts', [{ shape: 'another', conds: [] }])).status, 409);
  // the server of a new release on the table of the one before: a list whose places moved has no figures until its own table is there; one longer at its end has
  const cat = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../catalog.json'), 'utf8')), rsi = cat.indicators.find((i: any) => i.id === 'I13').p[0], T = S.screener()!.table, ask = (s: Screener) => s.screen(s.ask({ conds: [RSI] })).match; assert.equal(ask(new Screener(T, cat)), 3);
  rsi.o.push({ t: '50', s: { length: 50 } }); const longer = new Screener(T, cat); assert.deepEqual([...longer.meta(false).waiting].filter(x => x === 'I13'), ['I13']); rsi.o.pop(); rsi.o.unshift({ t: '3', s: { length: 3 } }); const moved = new Screener(T, cat); assert.equal(ask(moved), 0); assert.ok(moved.meta(false).waiting.includes('I13'));
});
test('only true operators and true booleans are taken', async () => {
  for (const op of ['toString', 'constructor', '__proto__', 'valueOf']) { const r = await call('/v1/screen', { conds: [{ ...RSI, op }] }); assert.equal(r.status, 400, op); assert.equal(r.body.error.field, 'conds[0].op') }
  for (const k of ['stale', 'brk', 'liquid']) { const r = await call('/v1/screen', { conds: [], uni: { [k]: 'false' } }); assert.equal(r.status, 400); assert.equal(r.body.error.field, `uni.${k}`); assert.match(r.body.error.message, /Send true or false/) }
});
test('almost is one condition short of several, never none of what was asked', async () => {
  const never = { ...RSI, op: 'gt', v: 1000 }, other = { ...never, id: 'b', v: 2000 }, all = (await call('/v1/screen', { conds: [] })).body.rows, t = all[0].t;
  for (const [logic, conds] of [['all', [never]], ['any', [never]], ['any', [never, other]]] as const) { const q = { logic, need: 1, conds }, r = await call('/v1/screen', q), w = await call('/v1/why', { ticker: t, ask: q }); assert.equal(r.body.near, 0, logic); assert.equal(w.body.near, false, logic) }
  const two = { logic: 'all', need: 2, conds: [{ ...never, op: 'lt' }, other] }, r = await call('/v1/screen', two), w = await call('/v1/why', { ticker: r.body.rows[0].t, ask: two }); assert.ok(r.body.near > 0); assert.equal(w.body.near, true);
});
test('a Radar list by its result day, its near misses and the days in a row; the counts of the page are the same stocks', async () => {
  const S1 = async (pick: unknown, radar_day = 0, liquid = false) => { const r = await call('/v1/screen', { conds: [], uni: { radar: { S1: pick }, radar_day, liquid } }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.rows.map((x: any) => x.t).sort() };
  assert.deepEqual(await S1('Standard'), ['T000', 'T002']); assert.deepEqual(await S1({ l: 'Standard' }), ['T000', 'T002']); assert.deepEqual(await S1({ l: 'Standard', near: true }), ['T001']); assert.deepEqual(await S1('Loose'), []);
  assert.deepEqual(await S1({ l: 'Standard', run: 'new' }), ['T002']); assert.deepEqual(await S1({ l: 'Standard', run: '2' }), ['T000']); assert.deepEqual(await S1({ l: 'Standard', run: '3' }), ['T000']); assert.deepEqual(await S1({ l: 'Standard', run: '4' }), []);
  assert.deepEqual(await S1('Standard', 1), ['T000']); assert.deepEqual(await S1({ l: 'Standard', near: true }, 1), ['T001']); assert.deepEqual(await S1({ l: 'Standard', run: '2' }, 1), ['T000']); assert.deepEqual(await S1({ l: 'Standard', near: true }, 0, true), ['T001']);
  const m = (await call('/v1/meta?liquid=0')).body, w = (await call('/v1/meta?liquid=0&radar_day=1')).body; assert.equal(m.radar_days.length, 2); assert.equal(m.radar_days[0], m.radar_date); assert.ok(m.radar_days[1] < m.radar_days[0]); assert.equal(m.radar.S1.Standard, 2); assert.deepEqual(m.radar_more.S1.Standard, { near: 1, new: 1, 2: 1, 3: 1, 5: 0 }); assert.equal(w.radar_day, 1); assert.equal(w.radar.S1.Standard, 1); assert.deepEqual(w.radar_more.S1.Standard, { near: 1, new: 0, 2: 1, 3: 0, 5: 0 });
  assert.equal((await call('/v1/meta?liquid=0&radar_day=99')).body.radar_day, 1); assert.equal((await call('/v1/meta?liquid=0&radar_day=x')).body.radar_day, 0);
  for (const [uni, field, words] of [[{ radar_day: 2 }, 'uni.radar_day', /0 to 1/], [{ radar_day: -1 }, 'uni.radar_day', /0 to 1/], [{ radar_day: '1' }, 'uni.radar_day', /0 to 1/], [{ radar: { S1: { l: 'Standard', run: 2 } } }, 'uni.radar.S1', /"new"/], [{ radar: { S1: { l: 'Standard', near: true, run: '2' } } }, 'uni.radar.S1', /no result days in a row/], [{ radar: { S1: { l: 'Standard', near: 1 } } }, 'uni.radar.S1', /true/], [{ radar: { S1: null } }, 'uni.radar.S1', /Loose, Standard, Strict/]] as const) { const r = await call('/v1/screen', { conds: [], uni }); assert.equal(r.status, 400, JSON.stringify(uni)); assert.equal(r.body.error.field, field); assert.match(r.body.error.message, words) }
});
test('two sides a hair apart are equal, on the day and on the day before', () => {
  const view = (xs: number[]) => ({ n: xs.length, from: 0, firstValid: 0, lastValid: xs.length - 1, inputMissing: false, get: (i: number) => xs[i] }), [a, b] = even(view([160, 160, 161]), view([159.99999999999997, 159.9, 160.99])) as any[]; assert.deepEqual([0, 1, 2].map(i => a.get(i) - b.get(i) > 0), [false, true, true]); assert.equal(b.get(0), 160); assert.equal((even(160, view([160.00000000000003])) as any[])[1].get(0), 160);
});
test('the choices of a setting keep their places: a saved screen names a choice by its place', () => {
  // a choice may be added at the end; one moved, taken out or given another meaning changes what people saved. Then this list is written again, with a way for the saved screens
  const kept = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'places.json'), 'utf8')) as Record<string, Record<string, string[]>>, now = new Map<string, any>(C.map((i: any) => [i.id, i]));
  for (const [id, ps] of Object.entries(kept)) for (const [k, was] of Object.entries(ps)) assert.deepEqual(now.get(id)?.p.find((p: any) => p.k === k)?.o.slice(0, was.length).map((o: any) => JSON.stringify(o.s)), was, `${id} ${k}`);
  for (const i of C) for (const p of i.p) assert.equal(kept[i.id]?.[p.k]?.length, p.o.length, `${i.id} ${p.k}: add its new choices to tests/places.json`);
});
const C = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../catalog.json'), 'utf8')).indicators; function catalogDefault(id: string): string { return C.find((i: any) => i.id === id).p.map((q: any) => q.d).join(':') } function brokerChoice(id: string): Record<string, number> { return Object.fromEntries(C.find((i: any) => i.id === id).p.flatMap((q: any) => { const n = q.o.findIndex((o: any) => o.b); return n < 0 ? [] : [[q.k, n]] })) }
