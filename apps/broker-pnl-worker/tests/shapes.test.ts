/* The worker answers in terminal-api's shapes (verification/broker_pnl/CONTRACT.md 5.1): its columns, decimals and
   bounds are read here from apps/terminal-api/app/broker_pnl.py itself, so a change on either side that the other does
   not follow fails this test; and the price file's closes come back the same through the reading thread. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { decodeColumnar } from '../../edge-bff/backtest/src/core/datafile.ts';
import { CUSTOM_COLUMNS, CUSTOM_STOCK_COLUMNS, MAX_BROKERS, MAX_CUSTOM_BYTES, MAX_CUSTOM_SESSIONS, SIDE_COLUMNS, STOCK_COLUMNS } from '../src/answers.ts';
import { decodeBrokerDay } from '../../screener-worker/src/broker.ts';
import { FIRST_DATE, PERIODS, closesOf, rawDay } from '../src/data.ts';
import type { RawDay } from '../src/data.ts';
import { closesInThread, daysInThread } from '../src/publication.ts';
import { makeMarket, publish } from './market.ts';

const API = readFileSync(new URL('../../terminal-api/app/broker_pnl.py', import.meta.url), 'utf8');
/** a Python tuple or number constant of terminal-api's module, as JSON */
function constant(name: string): unknown {
  const one = new RegExp(`^${name} = ([^\\n(\\[#]+?)\\s*(?:#.*)?$`, 'm').exec(API);
  if (one) return JSON.parse(one[1].replace(/_(?=\d)/g, '').replace(/'/g, '"'));
  const m = new RegExp(`^${name} = ([\\s\\S]*?)\\n(?=[A-Z_]+ = |\\n|#|def |class )`, 'm').exec(API);
  if (!m) throw new Error(`terminal-api broker_pnl.py defines no ${name}`);
  const py = m[1].replace(/#[^\n]*/g, '').replace(/\bNone\b/g, 'null').replace(/'/g, '"').replace(/\(/g, '[').replace(/\)/g, ']').replace(/_(?=\d)/g, '').replace(/,\s*]/g, ']');
  return JSON.parse(py.includes('dt.date') ? '0' : py);
}

test('the columns and decimals are terminal-api\'s', () => {
  assert.deepEqual(STOCK_COLUMNS, constant('STOCK_COLUMNS'));
  assert.deepEqual(SIDE_COLUMNS, constant('SIDE_COLUMNS'));
  assert.deepEqual(CUSTOM_STOCK_COLUMNS, constant('CUSTOM_STOCK_COLUMNS'));
  assert.deepEqual(CUSTOM_COLUMNS, [...(constant('SIDE_COLUMNS') as [string][]).map(c => c[0]), 'daily_net_value']);
  assert.deepEqual(PERIODS, constant('PERIODS'));
});

test('the bounds are terminal-api\'s: brokers, Custom sessions and bytes, the first date', () => {
  assert.equal(MAX_BROKERS, constant('MAX_BROKERS'));
  assert.equal(MAX_CUSTOM_SESSIONS, constant('MAX_CUSTOM_SESSIONS'));
  assert.equal(MAX_CUSTOM_BYTES, constant('MAX_CUSTOM_BYTES'));
  assert.match(API, new RegExp(`FIRST_DATE = dt\\.date\\(${FIRST_DATE.slice(0, 4)}, ${+FIRST_DATE.slice(5, 7)}, ${+FIRST_DATE.slice(8)}\\)`));
  // the refusal codes edge-bff maps (terminal_access.refused_answer): the same words in both
  for (const code of ['custom_range_too_long', 'custom_range_too_large', 'broker_pnl_not_refreshed', 'broker_pnl_too_slow', "'busy'"])
    assert.ok(API.includes(code) || readFileSync(new URL('../../terminal-api/app/main.py', import.meta.url), 'utf8').includes(code), code);
});

test('the price file read in its own thread gives the closes read inline', async () => {
  const m = makeMarket({ stocks: 6, sessions: 30, seed: 3 }), file = publish(m).xsection.price;
  const server = http.createServer((req, res) => { res.writeHead(200, { 'content-length': String(file.bytes) }); res.end(file.body) });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  try {
    const port = (server.address() as AddressInfo).port, url = `http://127.0.0.1:${port}/price`;
    const options = { url: 'http://terminal.test', proxyKey: 'p'.repeat(40), cacheBytes: 0, concurrency: 2, retries: 0, retryBaseMs: 1, timeoutMs: 5000, fileOrigin: `http://127.0.0.1:${port}`, maxFileBytes: 64 * 1024 * 1024 };
    const c = await closesInThread({ name: 'price', url, sha256: file.sha256, bytes: file.bytes }, options, 128);
    const inline = closesOf(await decodeColumnar(file.body));
    assert.deepEqual([c.tickers, [...c.offsets], [...c.days], [...c.values]], [inline.tickers, [...inline.offsets], [...inline.days], [...inline.values]]);
    await assert.rejects(closesInThread({ name: 'price', url, sha256: '0'.repeat(64), bytes: file.bytes }, options, 128), /does not match its manifest sha256/);
  } finally { server.close() }
});

test('the broker days read in their own thread give the days read inline', async () => {
  const m = makeMarket({ stocks: 6, sessions: 12, seed: 4 }), files = publish(m).xsection;
  const names = m.sessions.slice(0, 5).map(d => `broker-${d}`);
  const server = http.createServer((req, res) => { const f = files[(req.url ?? '').slice(1)]; res.writeHead(200, { 'content-length': String(f.bytes) }); res.end(f.body) });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  try {
    const port = (server.address() as AddressInfo).port, at = (n: string) => ({ name: n, url: `http://127.0.0.1:${port}/${n}`, sha256: files[n].sha256, bytes: files[n].bytes });
    const options = { url: 'http://terminal.test', proxyKey: 'p'.repeat(40), cacheBytes: 0, concurrency: 2, retries: 0, retryBaseMs: 1, timeoutMs: 5000, fileOrigin: `http://127.0.0.1:${port}`, maxFileBytes: 64 * 1024 * 1024 };
    const got = await daysInThread(options, 128)(names.map(at));
    const flat = (r: RawDay) => [r.name, r.tickers, r.brokers, ...[r.off, r.b, r.inv, r.n0, r.p0, r.tv, r.regular].map(a => [...a])];
    const inline = await Promise.all(names.map(async n => rawDay(decodeBrokerDay(await decodeColumnar(files[n].body), n, files[n].sha256))));
    assert.deepEqual(got.map(flat).sort((a, b) => String(a[0]).localeCompare(String(b[0]))), inline.map(flat));
    await assert.rejects(daysInThread(options, 128)([{ ...at(names[0]), sha256: '0'.repeat(64) }]), /does not match its manifest sha256/);
  } finally { server.close() }
});
