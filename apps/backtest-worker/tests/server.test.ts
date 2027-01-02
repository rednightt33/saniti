/* The worker's private HTTP API (src/server.ts, src/compute.ts, src/catalog.ts, src/config.ts) as edge-bff
   app/backtest.py WorkerClient calls it, on real stored bars: the Terminal parity fixtures (7 stocks and IHSG)
   published by tests/fake-terminal.mjs in the publisher's format. A job runs on the job thread; its gzip result must be
   the result run.ts computes in this process from the same files (meta.duration_ms aside; JSON writes -0 as 0).
   A small proxy in front of the fake terminal-api delays /bundle answers on demand, so a job can be held in its
   loading phase (BUSY, cancel, timeout) without a timer inside the worker, and holds /reference answers until the test
   releases them, so a request can be held while the worker waits for the reference lists (review V1). Sector labels
   and company names of the fake reference list are test labels, not published values. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { after, before, test } from 'node:test';
import zlib from 'node:zlib';
import { loadFixtures } from '../../edge-bff/terminal/tests/calc/fixtures.mjs';
import type { BacktestRequest, BacktestResult, Catalog, JobProgress, JobStatus, SignalsPreview } from '../../edge-bff/backtest/src/core/contract.ts';
import { DEFAULT_ENTRY, LEGACY, legacyCard, legacyToCondition } from '../../edge-bff/backtest/src/core/catalog.ts';
import type { LegacyCard } from '../../edge-bff/backtest/src/core/catalog.ts';
import { MAX_PORTFOLIO_TICKERS, MAX_POSITIONS } from '../../edge-bff/backtest/src/core/engine.ts';
import { lineageKey as coreLineageKey, variantHash as coreVariantHash } from '../../edge-bff/backtest/src/core/hash.ts';
import { hashForm, lineageForm } from '../src/canonical.ts';
// the worker hashes a request's hash form (canonical.ts, EXEC-BACKTEST-REVAMP K7 a)
const lineageKey = (q: BacktestRequest) => coreLineageKey(lineageForm(q));
const variantHash = (q: BacktestRequest) => coreVariantHash(hashForm(q));
import { packResult } from '../src/compute.ts';
import { FLOW_OFF_REASON, MAIN_RESERVE_BYTES, containerMemoryBytes, loadConfig, threadHeapMb } from '../src/config.ts';
import { PlannedClient } from '../src/load.ts';
import { setLogSink } from '../src/log.ts';
import { runJob, runSignals } from '../src/run.ts';
import { PhaseClock, createApp } from '../src/server.ts';
import type { WorkerApp } from '../src/server.ts';
import type { References } from '../src/validate.ts';
import { ENGINE_VERSION, REGISTRY_VERSION, checkRegistry } from '../src/version.ts';
import { brokersRef, pricePack, priceYears, startFakeTerminal, tickersRef } from './fake-terminal.mjs';

const WORKER_DIR = new URL('..', import.meta.url).pathname;
/** the image's command (Dockerfile CMD, exec form): the start-up test runs exactly it, with this test's node */
const IMAGE_CMD: string[] = JSON.parse(fs.readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8').match(/^CMD (\[.*\])$/m)![1]);

/* ---- the published market (as tests/run.test.ts) -------------------------------------------------------------------- */
interface Fixture { ticker: string; T: string[]; O: number[]; H: number[]; L: number[]; C: number[]; V: (number | null)[] }
const FX = new Map((loadFixtures() as Fixture[]).map(f => [f.ticker, f]));
const STOCKS = [...FX.keys()].filter(t => t !== 'IHSG').sort();
const THROUGH = [...FX.values()].map(f => f.T[f.T.length - 1]).sort().pop()!;
const SECTOR: Record<string, string> = { BBCA: 'Sector A', UNVR: 'Sector A', GOTO: 'Sector A' };    // test labels
// test labels of the publisher's industry column; 'Undefined' is the table's value for no classification (PF6)
const INDUSTRY: Record<string, string> = { BBCA: 'Industry A', UNVR: 'Industry A', GOTO: 'Undefined' };
const SECTOR_A = ['BBCA', 'GOTO', 'UNVR'];
// broker manifests (test dates, no file): the publisher wrote its broker data_through into UNVR's manifest last, BBCA's earlier
const BROKER_THROUGH: Record<string, string> = { UNVR: THROUGH, BBCA: '2026-10-20' };
// price: the pack the worker reads and the yearly files the publisher writes next to it (the manifest lists those)
const rowsOf = (f: Fixture) => f.T.map((d, i) => [d, f.O[i], f.H[i], f.L[i], f.C[i], f.V[i]]);
const MARKET = Object.fromEntries([...FX.values()].map(f => [f.ticker, { generated_at: '2026-10-25T18:20:00+00:00', datasets: {
  price: { data_through: THROUGH, first_year: +f.T[0].slice(0, 4), files: [{ pack: 'price', doc: pricePack(f.ticker, rowsOf(f)) }, ...priceYears(f.ticker, rowsOf(f))] },
  ...(f.ticker === 'IHSG' ? {} : { events: { data_through: null, files: [] } }),
  ...(BROKER_THROUGH[f.ticker] ? { broker: { data_through: BROKER_THROUGH[f.ticker], first_year: 2016, files: [] } } : {}),
} }]));
const REFS = {
  // LQ45: a test row of an index without a company name (the reference file holds null there)
  tickers: tickersRef([...[...FX.keys()].sort().map(t => [t, `${t} (test name)`, t === 'IHSG' ? 'index' : 'stock', t === 'IHSG' ? null : SECTOR[t] ?? 'Sector B',
    t === 'IHSG' ? 'Undefined' : INDUSTRY[t] ?? 'Industry B']), ['LQ45', null, 'index', null, null]]),
  brokers: brokersRef([['YU', 'test broker', 'Foreign'], ['ZP', 'test broker 2', 'Local']]),
};

/** The page's boot request (tests/run.test.ts pageDefault: state.ts S through buildRequest, flow cards left out). */
function pageDefault(ticker: string): BacktestRequest {
  const cards = DEFAULT_ENTRY.map(([t, over], k) => legacyCard(t, `c${k + 1}`, over as Partial<LegacyCard>)).filter(c => LEGACY[c.type].group !== 'flow');
  return {
    schema_version: 1, mode: 'single', single: { ticker, benchmark: 'buy_and_hold' },
    period: { from: '2019-06-03', to: THROUGH, oos_fraction: 30 / 100 as 0.3 },
    entry: { logic: 'at_least', at_least: 3, window_bars: 5, conditions: cards.map(legacyToCondition) },
    exit: {
      atr_length: 14,
      stop: { mode: 'pct', pct: 7 / 100, atr_mult: 2, reward_risk_x: 2, line: { indicator: 'I09', output: 'supertrend' } },
      take_profit: { mode: 'pct', pct: 15 / 100, r_multiple: 2, atr_mult: 3 },
      trailing: { mode: 'none', pct: 5 / 100, chandelier_length: 22, chandelier_mult: 3, line: { indicator: 'I01', output: 'sma' } },
      max_hold_bars: 20, signals: { logic: 'any', conditions: [] },
    },
    sizing: { capital_idr: 100e6, allocation_fraction: 100 / 100 },
    costs: { buy_fee: .15 / 100, sell_fee: .25 / 100, slippage: .05 / 100, skip_ara_open_gap: true, ara_gap_fraction: 0.2 },
    robustness: { monte_carlo_runs: 1000, seed: 7, sensitivity: true },
  };
}
/** The page's portfolio defaults (tests/run.test.ts portfolioDefault) on picked stocks, every fixture stock unless named. */
function portfolioDefault(tickers: string[] = STOCKS): BacktestRequest {
  const q = pageDefault('BBCA');
  delete q.single;
  return { ...q, mode: 'portfolio', portfolio: { tickers: [...tickers], max_positions: 5, rank_by: 'adx', min_avg_value_20d_idr: 5 * 1e9 } };
}
const noDuration = (r: BacktestResult) => ({ ...r, meta: { ...r.meta, duration_ms: 0 } });
/** As JSON carries a value: -0 written as 0. */
const plusZero = (v: unknown): unknown => typeof v === 'number' ? (v === 0 ? 0 : v) : Array.isArray(v) ? v.map(plusZero)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plusZero(x)])) : v;
function finiteOrNull(v: unknown, path = 'result'): void {
  if (typeof v === 'number') assert.ok(Number.isFinite(v), `${path} = ${v}`);
  else if (Array.isArray(v)) v.forEach((x, i) => finiteOrNull(x, `${path}[${i}]`));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) finiteOrNull(x, `${path}.${k}`);
  else assert.ok(v === null || typeof v === 'string' || typeof v === 'boolean', `${path} is ${typeof v}`);
}
const PHASES: JobProgress['phase'][] = ['queued', 'loading', 'signals', 'backtest', 'sensitivity', 'monte_carlo', 'finalizing'];

/* ---- the fake terminal-api, a delaying proxy in front of it, the worker ------------------------------------------- */
const WORKER_KEY = 'server-test-worker-key-'.padEnd(48, 'w');
const PROXY_KEY = 'server-test-proxy-key-'.padEnd(48, 'p');
let fake: Awaited<ReturnType<typeof startFakeTerminal>>;
const slow = { bundleMs: 0 };
/** While shut, the proxy keeps every /reference request (in arrival order) until release(). */
const hold = {
  shut: false, held: 0, waiting: [] as (() => void)[],
  release() { this.shut = false; for (const go of this.waiting.splice(0)) go() },
};
let proxy: http.Server, proxyUrl = '';
function startProxy(): Promise<void> {
  proxy = http.createServer((req, res) => {
    const parts: Buffer[] = [];
    req.on('data', c => parts.push(c));
    req.on('end', () => {
      const go = () => {
        const out = http.request(fake.url + req.url, { method: req.method, headers: req.headers }, a => { res.writeHead(a.statusCode!, a.headers); a.pipe(res) });
        out.on('error', () => res.destroy());
        out.end(Buffer.concat(parts));
      };
      if (hold.shut && req.url?.startsWith('/api/terminal/v1/reference/')) { hold.held++; hold.waiting.push(go) }
      else if (req.url === '/api/terminal/v1/bundle' && slow.bundleMs) setTimeout(go, slow.bundleMs); else go();
    });
  });
  return new Promise(ok => proxy.listen(0, '127.0.0.1', () => { proxyUrl = `http://127.0.0.1:${(proxy.address() as net.AddressInfo).port}`; ok() }));
}
const ENV = (over: Record<string, string> = {}): Record<string, string> => ({
  BACKTEST_WORKER_KEY: WORKER_KEY, TERMINAL_URL: proxyUrl, TERMINAL_PROXY_KEY: PROXY_KEY,
  BACKTEST_CACHE_BYTES: '100000000', BACKTEST_DOWNLOAD_CONCURRENCY: '4', BACKTEST_DOWNLOAD_RETRIES: '0', BACKTEST_RETRY_BASE_MS: '0', BACKTEST_HTTP_TIMEOUT_MS: '20000',
  BACKTEST_FILE_ORIGIN: fake.url, BACKTEST_MAX_FILE_BYTES: '100000000',
  BACKTEST_MAX_DOWNLOAD_BYTES: '1000000000', BACKTEST_MAX_BROKER_ROWS: '1000000000', BACKTEST_TIMEOUT_SECONDS: '60',
  BACKTEST_MAX_CONDITIONS: '20', BACKTEST_MAX_RESULT_BYTES: '100000000', ...over,
});

const lines: string[] = [];
let app: WorkerApp, base = '', refs: References;
before(async () => {
  setLogSink(line => lines.push(line));
  fake = await startFakeTerminal({ key: PROXY_KEY, tickers: MARKET, refs: REFS });
  await startProxy();
  app = createApp(loadConfig(ENV()));
  base = `http://127.0.0.1:${await app.listen(0, '127.0.0.1')}`;
  refs = { tickers: (await local().reference('tickers')).tickers, brokers: await local().reference('brokers') };
});
after(async () => { await app.close(); proxy.closeAllConnections(); await new Promise(ok => proxy.close(ok)); await fake.close() });

/** A client in this process, for the result run.ts computes without the HTTP layer. */
const local = () => new PlannedClient({ url: fake.url, proxyKey: PROXY_KEY, cacheBytes: 100_000_000, concurrency: 4, retries: 0, retryBaseMs: 0, timeoutMs: 20_000, fileOrigin: fake.url, maxFileBytes: 100_000_000 });
const directEnv = () => {
  const c = loadConfig(ENV());
  return { client: local(), config: { limits: c.limits, flow: c.flow, terminal: { concurrency: 4 } }, versions: { engine_version: ENGINE_VERSION, registry_version: REGISTRY_VERSION } };
};

interface Answer { status: number; headers: http.IncomingHttpHeaders; body: Buffer; json(): any }
function call(method: string, path: string, body?: unknown, o: { key?: string | null; at?: string; raw?: string; signal?: AbortSignal; agent?: http.Agent } = {}): Promise<Answer> {
  return new Promise((ok, no) => {
    const data = o.raw ?? (body === undefined || method === 'GET' ? undefined : JSON.stringify(body));
    const headers: Record<string, string> = { 'content-type': 'application/json', ...(data === undefined ? {} : { 'content-length': String(Buffer.byteLength(data)) }) };
    if (o.key !== null) headers['x-backtest-worker-key'] = o.key ?? WORKER_KEY;
    const req = http.request((o.at ?? base) + path, { method, headers, signal: o.signal, agent: o.agent }, res => {
      const parts: Buffer[] = [];
      res.on('data', c => parts.push(c));
      res.on('end', () => { const b = Buffer.concat(parts); ok({ status: res.statusCode!, headers: res.headers, body: b, json: () => JSON.parse(b.toString()) }) });
    });
    req.on('error', no);
    req.end(data);
  });
}
const tick = (ms: number) => new Promise(r => setTimeout(r, ms));
let n = 0;
const newId = () => `bt_${(++n).toString(16).padStart(8, '0')}${'0'.repeat(24)}`;
/** The context edge-bff sends on every call (step 3 of the 3b deploy order, CONTRACT 8b "3b follow-up": the worker's
    HTTP layer requires context.allow): the switch-off owner's, every item. The tests of the refusal send their own. */
const EDGE = { allow: { indicator: '*', flow_indicator: '*', candle_pattern: '*', screener_metric: '*' } } as const;
const sig = (request: unknown) => ({ request, context: EDGE });
const jobBody = (job_id: string, request: unknown, prior_trials: unknown[] = []) => ({ job_id, request, context: { job_id, prior_trials, ...EDGE } });
/** Polls the job until it ends; the distinct phases seen on the way. */
async function until(id: string, at = base, ms = 30_000): Promise<{ status: JobStatus; phases: string[] }> {
  const phases: string[] = [], t0 = Date.now();
  for (;;) {
    const a = await call('GET', `/v1/jobs/${id}`, undefined, { at });
    assert.equal(a.status, 200, a.body.toString());
    const s = a.json() as JobStatus;
    if (s.progress && phases[phases.length - 1] !== s.progress.phase) phases.push(s.progress.phase);
    if (['FINISHED', 'FAILED', 'CANCELLED'].includes(s.state)) return { status: s, phases };
    assert.ok(Date.now() - t0 < ms, `job ${id} still ${s.state} after ${ms} ms`);
    await tick(3);
  }
}
const resultOf = async (id: string, at = base): Promise<BacktestResult> => {
  const a = await call('GET', `/v1/jobs/${id}/result`, undefined, { at });
  assert.equal(a.status, 200, a.body.toString());
  return JSON.parse(zlib.gunzipSync(a.body).toString());
};
const subsequence = (seen: string[], of: string[]) => seen.every((p, k) => of.includes(p) && (k === 0 || of.indexOf(p) > of.indexOf(seen[k - 1])));

/* ---- auth, health, catalog, validate ----------------------------------------------------------------------------- */
test('every route but /health needs x-backtest-worker-key', async () => {
  const h = await call('GET', '/health', undefined, { key: null });
  assert.equal(h.status, 200);
  assert.deepEqual(h.json(), { ok: true, engine_version: ENGINE_VERSION, registry_version: REGISTRY_VERSION });
  const routes: [string, string][] = [['GET', '/v1/catalog'], ['POST', '/v1/validate'], ['POST', '/v1/signals'], ['POST', '/v1/jobs'],
    ['GET', `/v1/jobs/${newId()}`], ['GET', `/v1/jobs/${newId()}/result`], ['POST', `/v1/jobs/${newId()}/cancel`], ['GET', '/v1/nothing']];
  for (const [m, p] of routes) for (const key of [null, '', 'x'.repeat(48), WORKER_KEY.slice(0, -1), WORKER_KEY + 'x']) {
    const a = await call(m, p, {}, { key });
    assert.equal(a.status, 401, `${m} ${p} with ${key === null ? 'no key' : `a key of ${key.length}`}`);
    assert.deepEqual(a.json(), { error: { code: 'UNAUTHORIZED' } });
  }
  // a refused POST leaves its keep-alive connection usable (the answer waits for the end of the body)
  const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });
  try {
    for (let k = 0; k < 3; k++) {
      assert.equal((await call('POST', '/v1/jobs', { job_id: newId(), request: pageDefault('UNVR') }, { key: null, agent })).status, 401);
      assert.equal((await call('POST', '/v1/validate', { context: EDGE, request: {} }, { agent })).status, 422);
    }
  } finally { agent.destroy() }
  assert.equal((await call('GET', '/v1/nothing')).status, 404);
  assert.deepEqual((await call('GET', '/v1/nothing')).json().error.code, 'NOT_FOUND');
  assert.equal((await call('GET', '/v1/validate')).json().error.code, 'METHOD_NOT_ALLOWED');
  assert.equal((await call('POST', '/health', undefined, { key: null })).status, 405);
});

test('catalog: the published tickers with their groups, the groupings, the brokers, IHSG\'s first and last bar, limits, flow off with its reason', async () => {
  const a = await call('GET', '/v1/catalog');
  assert.equal(a.status, 200);
  const c = a.json() as Catalog;
  assert.equal(c.schema_version, 1); assert.equal(c.engine_version, ENGINE_VERSION); assert.equal(c.registry_version, REGISTRY_VERSION);
  assert.equal(c.data_through, FX.get('IHSG')!.T.at(-1)); assert.equal(c.first_date, FX.get('IHSG')!.T[0]);
  // Stage D (D5): the grammar's refused reference kinds with their reasons, the worker's own (grammar.ts NOT_PER_DAY)
  assert.deepEqual(Object.keys(c.grammar_refusals ?? {}).sort(), ['rank', 'universe', 'xsection']);
  assert.match(c.grammar_refusals!.universe, /screen date only/);
  assert.deepEqual(c.tickers, refs.tickers.map(r => ({ ticker: r.ticker, name: r.name, type: r.type, groups: r.groups })));
  assert.deepEqual(c.tickers.find(t => t.ticker === 'IHSG'), { ticker: 'IHSG', name: 'IHSG (test name)', type: 'index', groups: { sector: null, industry: null } });
  assert.deepEqual(c.tickers.find(t => t.ticker === 'LQ45'), { ticker: 'LQ45', name: null, type: 'index', groups: { sector: null, industry: null } });   // as published
  assert.deepEqual(c.tickers.find(t => t.ticker === 'GOTO')!.groups, { sector: 'Sector A', industry: null });   // 'Undefined': unclassified
  // PF6: the grouping columns of the publisher's reference file, in its order; the stocks only (IHSG and LQ45 are
  // indices, not counted); GOTO's 'Undefined' industry is counted apart, never a value
  assert.deepEqual(c.groupings, [{ key: 'sector', values: [{ value: 'Sector A', tickers: 3 }, { value: 'Sector B', tickers: STOCKS.length - 3 }], unclassified: 0 },
    { key: 'industry', values: [{ value: 'Industry A', tickers: 2 }, { value: 'Industry B', tickers: STOCKS.length - 3 }], unclassified: 1 }]);
  assert.equal('universes' in c, false);
  assert.deepEqual(c.flow, { available: false, reason: FLOW_OFF_REASON, brokers: ['YU', 'ZP'], data_through: null });
  const manifests = () => fake.requests.filter(r => r.path.startsWith('/api/terminal/v1/manifest/')).length, m0 = manifests();
  assert.deepEqual(c.limits, { max_positions: MAX_POSITIONS, window_bars: { min: 1, max: 20 }, monte_carlo_runs: 1000, max_portfolio_tickers: MAX_PORTFOLIO_TICKERS, max_download_bytes: 1e9, max_broker_rows: 1e9, timeout_seconds: 60, queued_per_owner: 3, max_conditions: 20, max_flow_series: 8 });
  assert.equal(manifests(), m0, 'flow off: no manifest is asked');
  // flow on: available, no reason, and the newest broker data_through of every stock's manifest
  const on = createApp(loadConfig(ENV({ BACKTEST_FLOW_ENABLED: '1' })));
  try {
    const at = `http://127.0.0.1:${await on.listen(0, '127.0.0.1')}`;
    assert.deepEqual((await call('GET', '/v1/catalog', undefined, { at })).json().flow, { available: true, reason: null, brokers: ['YU', 'ZP'], data_through: THROUGH });
    assert.equal(manifests() - m0, STOCKS.length, 'one manifest per stock (no index)');
    // the broker list of terminal-api reaches the validation: an unlisted code is UNKNOWN_BROKER, a listed one passes
    const q = pageDefault('UNVR'), withBroker = (code: string) => ({ ...q, entry: { ...q.entry, conditions: [...q.entry.conditions, legacyToCondition(legacyCard('broker', 'b1', { broker: code, len: 5, val: 0 }))] } });
    const x = await call('POST', '/v1/validate', { context: EDGE, request: withBroker('XX') }, { at });
    assert.equal(x.status, 422); assert.deepEqual([x.json().error.code, x.json().error.field], ['UNKNOWN_BROKER', 'entry.conditions[3].params.broker']);
    assert.equal((await call('POST', '/v1/validate', { context: EDGE, request: withBroker('ZP') }, { at })).status, 200);
    const j = await call('POST', '/v1/jobs', jobBody(newId(), withBroker('XX')), { at });
    assert.equal(j.status, 422); assert.equal(j.json().error.code, 'UNKNOWN_BROKER');
  } finally { await on.close() }
});

test('catalog per publication (EXEC-BACKTEST-LOAD K1): built once per /state finished_at, flow date = its broker_through, no stock manifest asked', async () => {
  fake.state = { finished_at: '2026-10-27T13:03:17Z', price_through: FX.get('IHSG')!.T.at(-1), broker_through: '2026-10-20', broker_behind_sessions: 0 };
  const on = createApp(loadConfig(ENV({ BACKTEST_FLOW_ENABLED: '1' })));
  try {
    const at = `http://127.0.0.1:${await on.listen(0, '127.0.0.1')}`, r0 = fake.requests.length;
    const [a, b] = await Promise.all([call('GET', '/v1/catalog', undefined, { at }), call('GET', '/v1/catalog', undefined, { at })]);
    assert.equal(a.status, 200); assert.deepEqual(a.json(), b.json());
    assert.equal(a.json().flow.data_through, '2026-10-20');
    const seen = () => fake.requests.slice(r0).map(x => x.path);
    assert.equal(seen().filter(x => x.startsWith('/api/terminal/v1/manifest/') && x !== '/api/terminal/v1/manifest/IHSG').length, 0, 'no stock manifest');
    assert.equal(seen().filter(x => x === '/api/terminal/v1/reference/tickers').length, 1, 'one build for both callers');
    const r1 = fake.requests.length;
    assert.deepEqual((await call('GET', '/v1/catalog', undefined, { at })).json(), a.json());
    assert.equal(fake.requests.length, r1, 'within the check interval: nothing asked');
    const v = await call('POST', '/v1/validate', { context: EDGE, request: pageDefault('UNVR') }, { at });
    assert.equal(v.status, 200);
    assert.equal(fake.requests.slice(r1).filter(x => x.path.startsWith('/api/terminal/v1/reference/')).length, 2, 'the validation keeps its own lists, once');
  } finally { await on.close(); fake.state = null }
});

test('validate: the hashes and tickers of a valid request, the field of a refused one, nothing started', async () => {
  const q = pageDefault('UNVR');
  const a = await call('POST', '/v1/validate', { context: EDGE, request: q });
  assert.equal(a.status, 200, a.body.toString());
  assert.deepEqual(a.json(), { ok: true, lineage_key: await lineageKey(q), variant_hash: await variantHash(q), tickers: ['UNVR'] });
  // three picked stocks, in any order (PF3): the same answer, the hashes of the sorted request
  const picked = await call('POST', '/v1/validate', { context: EDGE, request: portfolioDefault(SECTOR_A) });
  assert.deepEqual(picked.json(), { ok: true, lineage_key: await lineageKey(portfolioDefault(SECTOR_A)), variant_hash: await variantHash(portfolioDefault(SECTOR_A)), tickers: SECTOR_A });
  assert.deepEqual((await call('POST', '/v1/validate', { context: EDGE, request: portfolioDefault(['UNVR', 'BBCA', 'GOTO']) })).json(), picked.json());
  const refused: [unknown, string, string][] = [
    [{ context: EDGE, request: { ...q, single: { ticker: 'IHSG', benchmark: 'buy_and_hold' } } }, 'UNKNOWN_TICKER', 'single.ticker'],
    [{ context: EDGE, request: portfolioDefault(['BBCA', 'IHSG']) }, 'UNKNOWN_TICKER', 'portfolio.tickers[1]'],
    [{ context: EDGE, request: portfolioDefault(Array.from({ length: MAX_PORTFOLIO_TICKERS + 1 }, (_, k) => `S${k}`)) }, 'INVALID_PORTFOLIO', 'portfolio.tickers'],
    [{ context: EDGE, request: { ...q, extra: 1 } }, 'UNKNOWN_FIELD', 'extra'],
    [{ context: EDGE, request: { ...q, client_request_id: 'c'.repeat(32) } }, 'UNKNOWN_FIELD', 'client_request_id'],   // edge-bff strips it
    [{ context: EDGE, request: { ...q, period: { ...q.period, from: '2019-02-30' } } }, 'INVALID_PERIOD', 'period.from'],
    [{ context: EDGE, request: { ...q, entry: { ...q.entry, conditions: [...q.entry.conditions, legacyToCondition(legacyCard('fnet', 'f1', { len: 5, val: 0 }))] } } }, 'FLOW_UNAVAILABLE', 'entry.conditions[3]'],
    [{ context: EDGE, request: q, more: 1 }, 'INVALID_REQUEST', 'body'],
    [[q], 'INVALID_REQUEST', 'body'],
    [{ context: EDGE }, 'INVALID_REQUEST', 'request'],
  ];
  for (const [body, code, field] of refused) {
    const r = await call('POST', '/v1/validate', body);
    assert.equal(r.status, 422, `${code}: ${r.body}`);
    assert.equal(r.json().error.code, code); assert.equal(r.json().error.field, field);
    assert.equal(typeof r.json().error.message, 'string');
  }
  const bad = await call('POST', '/v1/validate', undefined, { raw: '{"request":' });
  assert.equal(bad.status, 422); assert.equal(bad.json().error.code, 'INVALID_JSON');
  // the published data (lead decision 2026-10-26): PERIOD_AFTER_DATA with the job's code, field and message, on IHSG's
  // manifest alone: no /bundle (terminal-api counts every file it grants in the quota and writes an audit row), no file
  // but the reference lists
  for (const to of ['2026-10-26', '2026-10-24']) {                     // the day after IHSG's last bar (a Saturday) is after it too
    const late = { ...q, period: { ...q.period, to } }, r0 = fake.requests.length;
    const after = await call('POST', '/v1/validate', { context: EDGE, request: late });
    const seen = fake.requests.slice(r0).map(x => x.path);
    assert.equal(after.status, 422, after.body.toString());
    // EXEC-BACKTEST-LOAD: /state names the publication (no file, no quota); this fake has none, so nothing is kept
    assert.deepEqual(seen.filter(x => x.startsWith('/api/terminal/v1/')).sort(), ['/api/terminal/v1/manifest/IHSG', '/api/terminal/v1/reference/brokers', '/api/terminal/v1/reference/tickers', '/api/terminal/v1/state']);
    assert.deepEqual(seen.filter(x => x.startsWith('/bucket/v1/')).sort(), ['/bucket/v1/ref/brokers.json.gz', '/bucket/v1/ref/tickers.json.gz']);
    const job = await runJob(late, { prior_trials: [] }, refs, directEnv()).catch(e => e);
    assert.deepEqual([after.json().error.code, after.json().error.field, after.json().error.message], ['PERIOD_AFTER_DATA', 'period.to', job.message]);
    assert.equal(job.message, `period.to is after the latest published bar (${FX.get('IHSG')!.T.at(-1)}).`);
  }
  assert.equal((await call('POST', '/v1/validate', { context: EDGE, request: { ...q, period: { ...q.period, to: THROUGH } } })).status, 200, 'period.to on the last bar');
});

test('validate with flow on: FLOW_DATA_THROUGH on the stocks\' manifests (the catalog\'s date) before PERIOD_AFTER_DATA, as the job', async () => {
  const t = createApp(loadConfig(ENV({ BACKTEST_FLOW_ENABLED: '1' })));
  try {
    const at = `http://127.0.0.1:${await t.listen(0, '127.0.0.1')}`, q = pageDefault('UNVR');
    const flow = { ...q, entry: { ...q.entry, conditions: [...q.entry.conditions, legacyToCondition(legacyCard('fnet', 'f1', { len: 5, val: 0 }))] } };
    const asked = async (request: unknown) => {
      const r0 = fake.requests.length, a = await call('POST', '/v1/validate', { context: EDGE, request }, { at }), seen = fake.requests.slice(r0).map(x => x.path);
      assert.ok(!seen.includes('/api/terminal/v1/bundle') && seen.every(x => !x.startsWith('/bucket/v1/') || x.startsWith('/bucket/v1/ref/')), seen.join(' '));
      return { a, manifests: seen.filter(x => x.startsWith('/api/terminal/v1/manifest/')).map(x => x.slice('/api/terminal/v1/manifest/'.length)) };
    };
    // UNVR's manifest says THROUGH, BBCA's 2026-10-20: the broker data is published through THROUGH. UNVR's own
    // manifest reaches period.to, so no other stock's is asked; then IHSG's for PERIOD_AFTER_DATA
    const ok = await asked(flow);
    assert.equal(ok.a.status, 200, ok.a.body.toString());
    assert.deepEqual(ok.manifests, ['UNVR', 'IHSG']);
    // three picked stocks: their manifests first (UNVR among them)
    const sector = await asked({ ...portfolioDefault(SECTOR_A), entry: flow.entry });
    assert.equal(sector.a.status, 200, sector.a.body.toString());
    assert.deepEqual(sector.manifests.sort(), ['BBCA', 'GOTO', 'IHSG', 'UNVR']);
    // after the broker date: every stock's manifest is asked (none reaches period.to), and the date named is the catalog's
    const late = await asked({ ...flow, period: { ...flow.period, to: '2026-10-26' } });
    assert.equal(late.a.status, 422, late.a.body.toString());
    assert.deepEqual(late.manifests.sort(), STOCKS);
    assert.deepEqual([late.a.json().error.code, late.a.json().error.field, late.a.json().error.message], ['FLOW_DATA_THROUGH', 'period.to',
      `The broker data is published through ${THROUGH}: a run with flow conditions or ranked by foreign net flow must end on or before it (period.to is 2026-10-26).`]);
    assert.equal((await call('GET', '/v1/catalog', undefined, { at })).json().flow.data_through, THROUGH);
    // without a flow condition the broker date is not asked: PERIOD_AFTER_DATA on IHSG's manifest
    const plain = await asked({ ...q, period: { ...q.period, to: '2026-10-26' } });
    assert.deepEqual([plain.a.json().error.code, plain.manifests], ['PERIOD_AFTER_DATA', ['IHSG']]);
  } finally { await t.close() }
});

/* ---- jobs ---------------------------------------------------------------------------------------------------------- */
test('a single-stock job with the page default settings: 202, phases in order, the gzip result until the next job, then 410', async () => {
  const q = pageDefault('UNVR'), id = newId(), prior = [{ variant_hash: 'c'.repeat(64), sharpe_daily: 0.02 }];
  const t0 = performance.now();
  const p = await call('POST', '/v1/jobs', jobBody(id, q, prior));
  assert.equal(p.status, 202); assert.deepEqual(p.json(), { job_id: id });
  const { status, phases } = await until(id);
  const ms = performance.now() - t0;
  assert.equal(status.state, 'FINISHED', JSON.stringify(status.error));
  assert.ok(subsequence(phases, PHASES), phases.join(','));
  assert.deepEqual(status.progress, { phase: 'finalizing', done: 1, total: 1 });
  assert.equal(status.request_id, id); assert.equal(status.error, null);
  assert.ok(status.created_at <= status.started_at! && status.started_at! <= status.finished_at!);
  assert.ok(Number.isInteger(status.duration_ms) && status.duration_ms! >= 0 && status.duration_ms! <= ms + 5);

  const a = await call('GET', `/v1/jobs/${id}/result`);
  assert.equal(a.status, 200);
  assert.equal(a.headers['content-encoding'], 'gzip'); assert.equal(a.headers['content-type'], 'application/json');
  assert.equal(+a.headers['content-length']!, a.body.length); assert.equal(status.result_bytes, a.body.length);
  const r = JSON.parse(zlib.gunzipSync(a.body).toString()) as BacktestResult;
  const direct = await runJob(q, { prior_trials: prior }, refs, directEnv());
  assert.deepStrictEqual(noDuration(r), plusZero(noDuration(direct)));
  assert.ok(r.meta.duration_ms > 0 && r.meta.duration_ms <= status.duration_ms!);
  assert.equal(r.meta.trials.prior, 1); assert.equal(r.robustness.monte_carlo!.runs, 1000);
  finiteOrNull(r);
  observed.single = { job_ms: status.duration_ms!, compute_ms: r.meta.duration_ms, json_bytes: zlib.gunzipSync(a.body).length, gzip_bytes: a.body.length, trades: r.trades.length };

  // asked again (a caller that lost the answer): the same bytes, until the next job starts (lead decision 2026-10-26)
  for (let k = 0; k < 2; k++) {
    const again = await call('GET', `/v1/jobs/${id}/result`);
    assert.equal(again.status, 200); assert.deepEqual(again.body, a.body);
  }
  assert.equal((await call('GET', `/v1/jobs/${id}`)).json().state, 'FINISHED');     // the status stays
  // the same id again: 202 (edge-bff retries a POST whose answer it lost), nothing new starts
  assert.equal((await call('POST', '/v1/jobs', jobBody(id, q))).status, 202);
  assert.equal((await call('GET', `/v1/jobs/${id}`)).json().state, 'FINISHED');
  assert.equal((await call('GET', `/v1/jobs/${id}/result`)).status, 200);
  // a newer job: the replaced job's result is gone (410), its status unknown; one job further back, both unknown
  const next = newId();
  assert.equal((await call('POST', '/v1/jobs', jobBody(next, pageDefault('BBCA')))).status, 202);
  const gone = await call('GET', `/v1/jobs/${id}/result`);
  assert.equal(gone.status, 410); assert.equal(gone.json().error.code, 'RESULT_GONE');
  assert.deepEqual((await call('GET', `/v1/jobs/${id}`)).json(), { error: { code: 'UNKNOWN_JOB' } });
  assert.equal((await until(next)).status.state, 'FINISHED');
  const third = newId();
  assert.equal((await call('POST', '/v1/jobs', jobBody(third, pageDefault('BBCA')))).status, 202);
  assert.equal((await call('GET', `/v1/jobs/${id}/result`)).status, 404);
  assert.equal((await call('GET', `/v1/jobs/${next}/result`)).status, 410);
  assert.equal((await until(third)).status.state, 'FINISHED');
});

test('the same request on the same data gives the same result through the API (meta.duration_ms aside)', async () => {
  const q = pageDefault('UNVR'), out: BacktestResult[] = [];
  for (let k = 0; k < 2; k++) {
    const id = newId();
    assert.equal((await call('POST', '/v1/jobs', jobBody(id, q))).status, 202);
    assert.equal((await until(id)).status.state, 'FINISHED');
    out.push(await resultOf(id));
  }
  assert.deepStrictEqual(noDuration(out[1]), noDuration(out[0]));
});

test('a portfolio job on the fixture tickers through the API', async () => {
  const q = portfolioDefault(), id = newId();
  assert.equal((await call('POST', '/v1/jobs', jobBody(id, q))).status, 202);
  const { status, phases } = await until(id);
  assert.equal(status.state, 'FINISHED', JSON.stringify(status.error));
  assert.ok(subsequence(phases, PHASES), phases.join(','));
  const r = await resultOf(id);
  assert.deepEqual(r.meta.tickers, STOCKS); assert.deepEqual(r.meta.benchmark, { kind: 'ihsg', ticker: 'IHSG' });
  assert.deepStrictEqual(noDuration(r), plusZero(noDuration(await runJob(q, { prior_trials: [] }, refs, directEnv()))));
  finiteOrNull(r);
  observed.portfolio = { job_ms: status.duration_ms!, compute_ms: r.meta.duration_ms, tickers: r.meta.tickers.length, trades: r.trades.length, gzip_bytes: status.result_bytes! };
});

test('one job at a time: BUSY for another id while one runs, 202 for its own id, UNKNOWN_JOB, NOT_FINISHED', async () => {
  slow.bundleMs = 400;
  try {
    const id = newId(), other = newId();
    assert.equal((await call('POST', '/v1/jobs', jobBody(id, pageDefault('UNVR')))).status, 202);
    const busy = await call('POST', '/v1/jobs', jobBody(other, pageDefault('BBCA')));
    assert.equal(busy.status, 409); assert.equal(busy.json().error.code, 'BUSY');
    assert.equal((await call('POST', '/v1/jobs', jobBody(id, pageDefault('UNVR')))).status, 202);
    const s = (await call('GET', `/v1/jobs/${id}`)).json() as JobStatus;
    assert.equal(s.state, 'RUNNING'); assert.ok(['queued', 'loading'].includes(s.progress!.phase));
    const nf = await call('GET', `/v1/jobs/${id}/result`);
    assert.equal(nf.status, 409); assert.equal(nf.json().error.code, 'NOT_FINISHED');
    for (const p of [`/v1/jobs/${other}`, `/v1/jobs/${other}/result`]) {
      const u = await call('GET', p);
      assert.equal(u.status, 404); assert.deepEqual(u.json(), { error: { code: 'UNKNOWN_JOB' } });
    }
    assert.equal((await call('POST', `/v1/jobs/${other}/cancel`)).status, 404);
    assert.equal((await until(id)).status.state, 'FINISHED');
    // once it ended, the next job starts and the previous one is gone
    slow.bundleMs = 0;
    assert.equal((await call('POST', '/v1/jobs', jobBody(other, pageDefault('BBCA')))).status, 202);
    assert.equal((await call('GET', `/v1/jobs/${id}`)).status, 404);
    assert.equal((await until(other)).status.state, 'FINISHED');
  } finally { slow.bundleMs = 0 }
});

test('cancel: 202, the job ends CANCELLED without an error or a result; a cancel after the end changes nothing', async () => {
  slow.bundleMs = 300;
  try {
    const id = newId();
    assert.equal((await call('POST', '/v1/jobs', jobBody(id, pageDefault('UNVR')))).status, 202);
    const c = await call('POST', `/v1/jobs/${id}/cancel`);
    assert.equal(c.status, 202); assert.equal((c.json() as JobStatus).request_id, id);
    const { status } = await until(id);
    assert.equal(status.state, 'CANCELLED'); assert.equal(status.error, null); assert.equal(status.result_bytes, null);
    assert.equal((await call('GET', `/v1/jobs/${id}/result`)).json().error.code, 'NOT_FINISHED');
    assert.equal((await call('POST', `/v1/jobs/${id}/cancel`)).status, 202);
    assert.equal((await call('GET', `/v1/jobs/${id}`)).json().state, 'CANCELLED');
  } finally { slow.bundleMs = 0 }
  const done = newId();
  assert.equal((await call('POST', '/v1/jobs', jobBody(done, pageDefault('BBCA')))).status, 202);
  assert.equal((await until(done)).status.state, 'FINISHED');
  assert.equal((await call('POST', `/v1/jobs/${done}/cancel`)).status, 202);
  assert.equal((await call('GET', `/v1/jobs/${done}`)).json().state, 'FINISHED');
  assert.equal((await call('GET', `/v1/jobs/${done}/result`)).status, 200);
});

test('job bodies: the job id, the context and its prior trials are checked; a refused request never becomes a job', async () => {
  const q = pageDefault('UNVR'), id = newId();
  const cases: [unknown, string, string][] = [
    [{ ...jobBody(id, q), job_id: 'bt_123' }, 'INVALID_JOB_ID', 'job_id'],
    [{ ...jobBody(id, q), job_id: `bt_${'A'.repeat(32)}` }, 'INVALID_JOB_ID', 'job_id'],
    [{ job_id: id, request: q }, 'INVALID_CONTEXT', 'context'],
    [{ job_id: id, request: q, context: { job_id: newId(), prior_trials: [] } }, 'INVALID_CONTEXT', 'context.job_id'],
    [{ job_id: id, request: q, context: { job_id: id } }, 'INVALID_CONTEXT', 'context.prior_trials'],
    [{ job_id: id, request: q, context: { job_id: id, prior_trials: [], owner: 'x' } }, 'UNKNOWN_FIELD', 'context.owner'],
    [jobBody(id, q, [{ variant_hash: 'x', sharpe_daily: 0 }]), 'INVALID_CONTEXT', 'context.prior_trials[0].variant_hash'],
    [jobBody(id, q, [{ variant_hash: 'a'.repeat(64), sharpe_daily: null }]), 'INVALID_CONTEXT', 'context.prior_trials[0].sharpe_daily'],
    [jobBody(id, q, [{ variant_hash: 'a'.repeat(64), sharpe_daily: 0, kind: 'run' }]), 'INVALID_CONTEXT', 'context.prior_trials[0]'],
    [{ ...jobBody(id, q), priority: 1 }, 'UNKNOWN_FIELD', 'priority'],
    [jobBody(id, { ...q, robustness: { ...q.robustness, monte_carlo_runs: 10 } }), 'INVALID_ROBUSTNESS', 'robustness.monte_carlo_runs'],
    [jobBody(id, portfolioDefault(['BBCA', 'NOPE'])), 'UNKNOWN_TICKER', 'portfolio.tickers[1]'],
    [jobBody(id, { ...portfolioDefault(), portfolio: { ...portfolioDefault().portfolio!, universe: 'all' } }), 'UNKNOWN_FIELD', 'portfolio.universe'],
  ];
  for (const [body, code, field] of cases) {
    const a = await call('POST', '/v1/jobs', body);
    assert.equal(a.status, 422, `${code}: ${a.body}`);
    assert.equal(a.json().error.code, code); assert.equal(a.json().error.field, field);
  }
  assert.equal((await call('GET', `/v1/jobs/${id}`)).status, 404, 'no job was made');
});

test('a field the chosen mode does not read is checked before the hand-over: a 4000-deep object is 422, never a 500 (review VAL-1)', async () => {
  // exit.stop.line under stop mode pct, its params 4000 objects deep (25 KB, under edge-bff's 128 KiB body limit): it
  // passed /v1/validate, then failed POST /v1/jobs with 500 INTERNAL_ERROR (RangeError in Worker.postMessage), which
  // edge-bff retries and ends WORKER_LOST
  const depth = 4000, id = newId(), errors0 = lines.filter(l => /"level":"error"/.test(l)).length;
  const text = JSON.stringify(pageDefault('UNVR')).replace('"line":{"indicator":"I09","output":"supertrend"}',
    `"line":{"indicator":"I09","output":"supertrend","params":${'{"a":'.repeat(depth)}1${'}'.repeat(depth)}}`);
  assert.ok(text.length > 25_000 && text.length < 128 * 1024, String(text.length));
  for (const [path, raw] of [['/v1/validate', `{"request":${text},"context":${JSON.stringify(EDGE)}}`], ['/v1/jobs', `{"job_id":"${id}","request":${text},"context":{"job_id":"${id}","prior_trials":[],"allow":${JSON.stringify(EDGE.allow)}}}`]]) {
    const a = await call('POST', path, undefined, { raw });
    assert.equal(a.status, 422, `${path}: ${a.body.toString().slice(0, 200)}`);
    assert.deepEqual([a.json().error.code, a.json().error.field], ['PARAM_NOT_ACCEPTED', 'exit.stop.line.params.a'], path);
  }
  assert.equal((await call('GET', `/v1/jobs/${id}`)).status, 404, 'no job was made');
  assert.equal(lines.filter(l => /"level":"error"/.test(l)).length, errors0, 'no error was logged');
});

test('a data error after the hand-over ends the job FAILED with the error the core gave', async () => {
  const q = pageDefault('ISEA'), id = newId();
  q.period = { from: '2019-06-03', to: '2023-12-29', oos_fraction: 0 };     // ISEA has no bar before 2024-07-08
  assert.equal((await call('POST', '/v1/jobs', jobBody(id, q))).status, 202);
  const { status } = await until(id);
  assert.equal(status.state, 'FAILED');
  assert.equal(status.error!.code, 'DATA_MISSING'); assert.equal(status.error!.field, 'ISEA');
  assert.equal((await call('GET', `/v1/jobs/${id}/result`)).json().error.code, 'NOT_FINISHED');
  const late = pageDefault('UNVR'), id2 = newId(); late.period.to = '2026-10-26';
  assert.equal((await call('POST', '/v1/jobs', jobBody(id2, late))).status, 202);
  const s2 = (await until(id2)).status;
  assert.equal(s2.state, 'FAILED'); assert.deepEqual([s2.error!.code, s2.error!.field], ['PERIOD_AFTER_DATA', 'period.to']);
  assert.equal((await call('GET', `/v1/jobs/${id}/result`)).status, 404, 'a replaced job without a result is unknown, not gone');
});

test('a result over BACKTEST_MAX_RESULT_BYTES of JSON ends the job FAILED LIMIT_EXCEEDED with its sizes; one at the limit is kept', async () => {
  const r = await runJob(pageDefault('UNVR'), { prior_trials: [] }, refs, directEnv()), bytes = Buffer.byteLength(JSON.stringify(r));
  const packed = packResult(r, bytes);
  assert.deepEqual([packed.json_bytes, JSON.parse(zlib.gunzipSync(packed.gzip).toString()).meta.request_hash], [bytes, r.meta.request_hash]);
  const e = (() => { try { packResult(r, bytes - 1) } catch (x) { return x as { status: number; code: string; details: unknown } } assert.fail('not refused') })();
  assert.deepEqual([e.status, e.code, e.details], [422, 'LIMIT_EXCEEDED', { limit: 'max_result_bytes', allowed: bytes - 1, needed: bytes }]);
  // the job's own result differs from r only in meta.duration_ms, whose digits are its own (review V3): the limit is
  // the size with a 1-digit duration less a byte, which any duration exceeds; the job's size is that size with its
  // duration's digits, 1 to 5 (BACKTEST_TIMEOUT_SECONDS is 60 here, so at most 60000 ms)
  const least = Buffer.byteLength(JSON.stringify(noDuration(r))), maxDigits = String(60 * 1000).length;
  const t = createApp(loadConfig(ENV({ BACKTEST_MAX_RESULT_BYTES: String(least - 1) })));
  try {
    const at = `http://127.0.0.1:${await t.listen(0, '127.0.0.1')}`, id = newId();
    assert.equal((await call('POST', '/v1/jobs', jobBody(id, pageDefault('UNVR')), { at })).status, 202);
    const { status } = await until(id, at);
    assert.equal(status.state, 'FAILED');
    const d = status.error!.details as { limit: string; allowed: number; needed: number };
    assert.deepEqual([status.error!.code, d.limit, d.allowed], ['LIMIT_EXCEEDED', 'max_result_bytes', least - 1]);
    const digits = d.needed - (least - 1);
    assert.ok(Number.isInteger(digits) && digits >= 1 && digits <= maxDigits, `needed ${d.needed}: ${digits} duration digits`);
    assert.equal((await call('GET', `/v1/jobs/${id}/result`, undefined, { at })).json().error.code, 'NOT_FINISHED');
  } finally { await t.close() }
});

/* ERRORS M994 (UD469 A, the user 2026-12-19: "A, perlebar margin"): the job run after the timed-out one works under the
   same limit, so the limit leaves it room on a slow runner: 3 s (it was 1 s, and a CI runner timed the next job out too),
   the timed-out job's download 3.5 s, its deadline bound scaled */
test('a job over BACKTEST_TIMEOUT_SECONDS ends FAILED TIMEOUT, its thread is stopped, and the next job runs', async () => {
  const t = createApp(loadConfig(ENV({ BACKTEST_TIMEOUT_SECONDS: '3' })));
  try {
    const at = `http://127.0.0.1:${await t.listen(0, '127.0.0.1')}`;
    slow.bundleMs = 3500;
    const id = newId(), t0 = performance.now();
    assert.equal((await call('POST', '/v1/jobs', jobBody(id, pageDefault('UNVR')), { at })).status, 202);
    const { status } = await until(id, at);
    assert.equal(status.state, 'FAILED'); assert.equal(status.error!.code, 'TIMEOUT');
    assert.ok(performance.now() - t0 < 3450, 'ended at the deadline, not when the download came back');
    assert.equal(t.threads.jobs.busy, false);
    // a preview over the time: 504 TIMEOUT
    const p = await call('POST', '/v1/signals', sig({ schema_version: 1, tickers: STOCKS, period: { from: '2019-06-03', to: THROUGH }, entry: pageDefault('UNVR').entry }), { at });
    assert.equal(p.status, 504); assert.equal(p.json().error.code, 'TIMEOUT');
    slow.bundleMs = 0;
    const next = newId();
    assert.equal((await call('POST', '/v1/jobs', jobBody(next, pageDefault('BBCA')), { at })).status, 202);
    assert.equal((await until(next, at)).status.state, 'FINISHED');
  } finally { slow.bundleMs = 0; await t.close() }
});

/* ---- memory (ERRORS M463, user 2026-11-16 "Go untuk opsi 1") ---------------------------------------------------- */
test('M463: a compute thread ends once it has no task left, the next task starts a new one, and the memory of each step is logged', async () => {
  const t = createApp(loadConfig(ENV(), 2_000_000_000)), from = lines.length;
  try {
    const at = `http://127.0.0.1:${await t.listen(0, '127.0.0.1')}`;
    assert.deepEqual([t.threads.jobs.alive, t.threads.previews.alive], [false, false], 'no thread before the first task');
    for (const ticker of ['UNVR', 'BBCA']) {                       // a new thread for each job, both finish
      const id = newId();
      assert.equal((await call('POST', '/v1/jobs', jobBody(id, pageDefault(ticker)), { at })).status, 202);
      assert.equal((await until(id, at)).status.state, 'FINISHED');
      assert.equal(t.threads.jobs.alive, false, `the job thread ended after ${ticker}'s job`);
      assert.equal((await call('GET', `/v1/jobs/${id}/result`, undefined, { at })).status, 200, 'its result stays with the HTTP thread');
    }
    const p = await call('POST', '/v1/signals', sig({ schema_version: 1, tickers: STOCKS, period: { from: '2019-06-03', to: THROUGH }, entry: pageDefault('UNVR').entry }), { at });
    assert.equal(p.status, 200, p.body.toString());
    assert.equal(t.threads.previews.alive, false, 'the preview thread ended after its preview');
    // the log is shared by every app of this file: this app's threads are the ones started with its heap limit (the
    // others have none here), and the ends are counted (another app's thread may end meanwhile)
    const ended = (thread: string) => linesFrom(from).filter(o => o.event === 'thread_end' && o.thread === thread && o.reason === 'idle').length;
    for (const t0 = Date.now(); ended('jobs') < 2 || ended('previews') < 1; await tick(10))
      assert.ok(Date.now() - t0 < 10_000, 'thread_end was never logged');
    const seen = linesFrom(from), heap = threadHeapMb(2_000_000_000);
    const starts = seen.filter(o => o.event === 'thread_start' && o.heap_mb === heap), ends = seen.filter(o => o.event === 'thread_end');
    assert.deepEqual(starts.map(o => o.thread), ['jobs', 'jobs', 'previews'], 'a new thread for each task, with the heap limit derived from the container');
    for (const o of [...starts, ...ends]) assert.ok(Number.isInteger(o.rss_bytes) && o.rss_bytes > 0, JSON.stringify(o));
  } finally { await t.close() }
});

test('M463: the heap limit of a compute thread comes from the container\'s memory, or from BACKTEST_THREAD_HEAP_MB', () => {
  const read = (files: Record<string, string>) => (p: string) => { if (!(p in files)) throw new Error('ENOENT'); return files[p] };
  assert.equal(containerMemoryBytes(read({ '/sys/fs/cgroup/memory.max': '2000000000\n' })), 2_000_000_000);         // cgroup v2
  assert.equal(containerMemoryBytes(read({ '/sys/fs/cgroup/memory.max': 'max\n' })), null);                        // no limit
  assert.equal(containerMemoryBytes(read({ '/sys/fs/cgroup/memory/memory.limit_in_bytes': '1073741824' })), 1_073_741_824);   // v1
  assert.equal(containerMemoryBytes(read({ '/sys/fs/cgroup/memory/memory.limit_in_bytes': '9223372036854771712' })), null);   // v1, none
  assert.equal(containerMemoryBytes(read({})), null);                                                               // a laptop
  // the container less the HTTP thread's reserve, shared by two threads, half of each for its heap
  assert.equal(threadHeapMb(2_000_000_000), Math.floor((2_000_000_000 - MAIN_RESERVE_BYTES) / 4 / 2 ** 20));
  assert.equal(threadHeapMb(2_000_000_000), 412);
  assert.equal(threadHeapMb(1_000_000_000), 174);
  assert.equal(threadHeapMb(300_000_000), 64, 'never below 64 MB');
  assert.equal(threadHeapMb(null), null);
  assert.equal(loadConfig(ENV(), 2_000_000_000).memory.thread_heap_mb, 412);
  assert.deepEqual(loadConfig(ENV(), null).memory, { container_bytes: null, thread_heap_mb: null });
  assert.equal(loadConfig(ENV({ BACKTEST_THREAD_HEAP_MB: '300' }), 2_000_000_000).memory.thread_heap_mb, 300);
  assert.equal(loadConfig(ENV({ BACKTEST_THREAD_HEAP_MB: '0' }), 2_000_000_000).memory.thread_heap_mb, null, '0: no limit');
  assert.throws(() => loadConfig(ENV({ BACKTEST_THREAD_HEAP_MB: '-1' })), /BACKTEST_THREAD_HEAP_MB must be a whole number/);
});

test('M463: a job over its thread\'s heap ends FAILED OUT_OF_MEMORY with what to change; the worker keeps answering and the next task runs', async () => {
  const t = createApp(loadConfig(ENV({ BACKTEST_THREAD_HEAP_MB: '8' })));
  try {
    const at = `http://127.0.0.1:${await t.listen(0, '127.0.0.1')}`, id = newId();
    assert.equal((await call('POST', '/v1/jobs', jobBody(id, pageDefault('UNVR')), { at })).status, 202);
    const { status } = await until(id, at);
    assert.equal(status.state, 'FAILED');
    assert.equal(status.error!.code, 'OUT_OF_MEMORY');
    assert.match(status.error!.message, /fewer stocks or a shorter period/);
    assert.equal((await call('GET', '/health', undefined, { at })).status, 200, 'the process lives on');
    assert.equal(t.threads.jobs.alive, false);
  } finally { await t.close() }
  const next = newId();                                            // the shared app, its own limit: unaffected
  assert.equal((await call('POST', '/v1/jobs', jobBody(next, pageDefault('BBCA')))).status, 202);
  assert.equal((await until(next)).status.state, 'FINISHED');
});

/* ---- signals preview ------------------------------------------------------------------------------------------------ */
test('signals preview: the rows run.ts computes, its refusals, and a preview the caller abandoned does not block the next', async () => {
  const body = { schema_version: 1, tickers: STOCKS, period: { from: '2019-06-03', to: THROUGH }, entry: pageDefault('UNVR').entry };
  const t0 = performance.now();
  const a = await call('POST', '/v1/signals', sig(body));
  observed.preview_ms = Math.round(performance.now() - t0);
  assert.equal(a.status, 200, a.body.toString());
  const p = a.json() as SignalsPreview;
  assert.deepEqual(p, await runSignals(body, refs, directEnv()));
  assert.deepEqual(p.rows.map(r => r.ticker), STOCKS);
  const bad = await call('POST', '/v1/signals', sig({ ...body, tickers: ['BBCA', 'NOPE'] }));
  assert.equal(bad.status, 422); assert.deepEqual([bad.json().error.code, bad.json().error.field], ['UNKNOWN_TICKER', 'tickers[1]']);
  // previews run while a job runs (their own thread)
  slow.bundleMs = 300;
  const id = newId();
  try {
    assert.equal((await call('POST', '/v1/jobs', jobBody(id, pageDefault('UNVR')))).status, 202);
    const ac = new AbortController();
    const gone = call('POST', '/v1/signals', sig(body), { signal: ac.signal }).catch(e => e);
    await tick(100); ac.abort();
    assert.equal((await gone).name, 'AbortError');
    slow.bundleMs = 0;
    const b = await call('POST', '/v1/signals', sig(body));
    assert.equal(b.status, 200); assert.deepEqual(b.json(), p);
  } finally { slow.bundleMs = 0 }
  assert.equal((await until(id)).status.state, 'FINISHED');
});

test('a caller that leaves while the worker waits for the reference lists queues nothing: no preview, no job (review V1)', async () => {
  // before 2026-10-27 the caller-gone watch was added after that wait, and a 'close' that came during it was never seen:
  // the abandoned preview ran for nobody and the next preview waited behind it; an abandoned job started
  const t = createApp(loadConfig(ENV()));
  const previews: string[][] = [], jobs: string[] = [];
  const runPreview = t.threads.previews.run.bind(t.threads.previews), runJobTask = t.threads.jobs.run.bind(t.threads.jobs);
  t.threads.previews.run = (task, p) => { previews.push((task.request as { tickers: string[] }).tickers); return runPreview(task, p) };
  t.threads.jobs.run = (task, p) => { jobs.push((task.request as BacktestRequest).single!.ticker); return runJobTask(task, p) };
  const preview = (tickers: string[]) => ({ schema_version: 1, tickers, period: { from: '2019-06-03', to: THROUGH }, entry: pageDefault('UNVR').entry });
  /** Sends a request held at the reference lists, leaves when both are held, then lets them through. */
  const leave = async (path: string, body: unknown, at: string) => {
    hold.shut = true;
    const held = hold.held, ac = new AbortController();
    const gone = call('POST', path, body, { at, signal: ac.signal }).catch(e => e);
    for (const t0 = Date.now(); hold.held < held + 2; await tick(2)) assert.ok(Date.now() - t0 < 10_000, 'the reference lists were never asked');
    ac.abort();
    assert.equal((await gone).name, 'AbortError');
    hold.release();
  };
  try {
    const at = `http://127.0.0.1:${await t.listen(0, '127.0.0.1')}`, b0 = fake.requests.length;
    await leave('/v1/signals', sig(preview(['BBCA'])), at);
    const next = await call('POST', '/v1/signals', sig(preview(['UNVR'])), { at });
    assert.equal(next.status, 200, next.body.toString());
    assert.deepEqual(next.json(), await runSignals(preview(['UNVR']), refs, directEnv()));
    const after = await call('POST', '/v1/signals', sig(preview(['GOTO'])), { at });
    assert.equal(after.status, 200, after.body.toString());
    assert.deepEqual(previews, [['UNVR'], ['GOTO']], 'the abandoned preview never reached the preview thread, so the next one waited for nothing');
    // and it loaded no data: the bundles asked since are the two previews' own (a fresh thread: nothing is cached)
    const bundled = fake.requests.slice(b0).filter(x => x.path === '/api/terminal/v1/bundle').map(x => JSON.parse(x.body).ticker);
    assert.deepEqual([...new Set(bundled)].sort(), ['GOTO', 'IHSG', 'UNVR']);              // a preview reads IHSG too (P2)
    // a job: the abandoned POST /v1/jobs never starts (edge-bff finds the id unknown and posts it again)
    const left = newId();
    await leave('/v1/jobs', jobBody(left, pageDefault('BBCA')), at);
    const id = newId();
    let a: Answer;
    for (const t0 = Date.now(); (a = await call('POST', '/v1/jobs', jobBody(id, pageDefault('UNVR')), { at })).status === 409; await tick(5))
      assert.ok(Date.now() - t0 < 30_000, 'still BUSY');                // BUSY only while the abandoned request still waits
    assert.equal(a.status, 202, a.body.toString());
    assert.equal((await until(id, at)).status.state, 'FINISHED');
    assert.deepEqual(jobs, ['UNVR'], 'the abandoned job was never started');
    assert.equal((await call('GET', `/v1/jobs/${left}`, undefined, { at })).status, 404);
  } finally { hold.release(); await t.close() }
});

/* ---- logs and start-up ---------------------------------------------------------------------------------------------- */
test('logs: one JSON object per line, no key, no presigned URL, no request body', async () => {
  assert.ok(lines.length > 20);
  const events = new Set<string>();
  for (const l of lines) {
    const o = JSON.parse(l);
    assert.ok(typeof o.ts === 'string' && ['info', 'warn', 'error'].includes(o.level) && typeof o.event === 'string', l);
    events.add(o.event);
    for (const secret of [WORKER_KEY, PROXY_KEY, 'X-Amz-Signature', '/bucket/v1/', 'x-terminal-proxy-key', 'x-backtest-worker-key']) assert.ok(!l.includes(secret), `a log line holds ${secret.slice(0, 12)}: ${l.slice(0, 200)}`);
    assert.ok(!l.includes('"conditions"'), 'a request body was logged');
  }
  for (const e of ['http', 'job_start', 'job_end', 'job_cancel', 'terminal_bundle', 'terminal_file']) assert.ok(events.has(e), `no ${e} line`);
  assert.ok(lines.some(l => l.includes('"event":"job_end"') && l.includes('"code":"TIMEOUT"')));
});

test('start-up: the registry artifact matches; a bad configuration exits 1 naming the variable, never a value', async () => {
  assert.equal(IMAGE_CMD[0], 'node');
  const reg = await checkRegistry();
  assert.equal(reg.ok, true, JSON.stringify(reg));
  const run = (env: Record<string, string>, until?: (out: string) => boolean) => new Promise<{ code: number | null; out: string; child: ReturnType<typeof spawn> }>(ok => {
    const child = spawn(process.execPath, IMAGE_CMD.slice(1), { cwd: WORKER_DIR, env: { PATH: process.env.PATH ?? '', ...env } });
    let out = '';
    child.stdout.on('data', c => { out += c; if (until?.(out)) ok({ code: null, out, child }) });
    child.stderr.on('data', c => { out += c });
    child.on('exit', code => ok({ code, out, child }));
  });
  const missing = await run({ ...ENV(), BACKTEST_WORKER_KEY: '' });
  assert.equal(missing.code, 1);
  const line = JSON.parse(missing.out.trim().split('\n').pop()!);
  assert.deepEqual([line.event, line.message], ['config_invalid', 'BACKTEST_WORKER_KEY is required.']);
  assert.ok(!missing.out.includes(PROXY_KEY));
  const short = await run({ ...ENV(), TERMINAL_PROXY_KEY: 'short-secret' });
  assert.equal(short.code, 1); assert.ok(!short.out.includes('short-secret') && short.out.includes('TERMINAL_PROXY_KEY'));
  assert.equal((await run({ ...ENV(), BACKTEST_FLOW_ENABLED: 'yes' })).code, 1);
  // the image's command with a valid configuration: listens, answers /health, stops on SIGTERM
  const port = await new Promise<number>(ok => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = (s.address() as net.AddressInfo).port; s.close(() => ok(p)) }) });
  const t0 = performance.now();
  const up = await run({ ...ENV(), PORT: String(port) }, out => out.includes('"event":"start"'));
  observed.startup_ms = Math.round(performance.now() - t0);
  try {
    const start = JSON.parse(up.out.split('\n').find(l => l.includes('"event":"start"'))!);
    assert.equal(start.port, port); assert.equal(start.engine_version, ENGINE_VERSION); assert.equal(start.flow_enabled, false);
    assert.ok(!up.out.includes(WORKER_KEY) && !up.out.includes(PROXY_KEY));
    const h = await call('GET', '/health', undefined, { at: `http://127.0.0.1:${port}`, key: null });
    assert.deepEqual(h.json(), { ok: true, engine_version: ENGINE_VERSION, registry_version: REGISTRY_VERSION });
  } finally {
    const exit = new Promise<number | null>(ok => up.child.on('exit', ok));
    up.child.kill('SIGTERM');
    assert.equal(await exit, 0);
  }
});

/* ---- EXEC-MU-RUNTIME Phase 0: where the time goes (verification/edge_multiuser/runtime/backtest.md section 7) ---------- */
const linesFrom = (from: number) => lines.slice(from).map(l => JSON.parse(l) as Record<string, any>);

test('PhaseClock: the time from each reported phase to the next, a phase reported again is no change', () => {
  const c = new PhaseClock(100);
  c.report('loading', 110); c.report('loading', 150); c.report('signals', 160); c.report('backtest', 160.4); c.report('signals', 170);
  assert.deepEqual(c.stop(200), { start: 10, loading: 50, signals: 30, backtest: 10 });  // rounded totals; signals twice summed (0.4 + 30)
});

test('job_end names the job (mode, stocks, broker) and where its time went (phases_ms), with the memory; job_start too', async () => {
  const id = newId(), q = portfolioDefault(), from = lines.length;
  assert.equal((await call('POST', '/v1/jobs', jobBody(id, q))).status, 202);
  const { status, phases } = await until(id);
  assert.equal(status.state, 'FINISHED', JSON.stringify(status.error));
  const seen = linesFrom(from), start = seen.find(o => o.event === 'job_start' && o.job_id === id)!, end = seen.find(o => o.event === 'job_end' && o.job_id === id)!;
  for (const o of [start, end]) assert.deepEqual([o.mode, o.tickers, o.broker], ['portfolio', STOCKS.length, false]);
  const names = Object.keys(end.phases_ms), total = Object.values(end.phases_ms as Record<string, number>).reduce((a, b) => a + b, 0);
  assert.equal(names[0], 'start'); assert.equal(names[names.length - 1], 'finalizing');
  assert.ok(subsequence(names.slice(1), PHASES) && phases.slice(1).every(p => names.includes(p)), `${names} / ${phases}`);
  assert.ok(Object.values(end.phases_ms).every(v => Number.isInteger(v) && (v as number) >= 0));
  assert.ok(Math.abs(total - end.ms) <= names.length + 1, `${total} vs ${end.ms}`);          // the phases cover the job
  assert.ok(end.rss_bytes > 0 && end.max_rss_bytes + 4096 >= end.rss_bytes);
  observed.phases_ms = end.phases_ms;
});

test('preview_end: each preview\'s wait in the queue (preview_wait_ms), its compute time, the previews ahead and its outcome', async () => {
  const body = (tickers: string[]) => ({ schema_version: 1, tickers, period: { from: '2019-06-03', to: THROUGH }, entry: pageDefault('UNVR').entry });
  slow.bundleMs = 900;                                   // the first preview outlasts the three waits below by far: on a busy runner 30 ms were too few for a request to stand in the queue (run 53280913240)
  try {
    const from = lines.length;
    const first = call('POST', '/v1/signals', sig(body(STOCKS)));
    await tick(80);
    const ac = new AbortController();
    const left = call('POST', '/v1/signals', sig(body(['GOTO'])), { signal: ac.signal }).catch(e => e);   // queued behind it
    await tick(150);
    const second = call('POST', '/v1/signals', sig(body(['BBCA'])));
    await tick(150); ac.abort();
    assert.equal((await left).name, 'AbortError');
    const [a, b] = await Promise.all([first, second]);
    assert.equal(a.status, 200); assert.equal(b.status, 200);
    slow.bundleMs = 0;
    assert.equal((await call('POST', '/v1/signals', sig(body(['BBCA', 'NOPE'])))).status, 422);
    const ends = linesFrom(from).filter(o => o.event === 'preview_end'), by = (n: number, outcome: string) => ends.find(o => o.tickers === n && o.outcome === outcome)!;
    assert.equal(ends.length, 4);
    const [p1, gone, p2, bad] = [by(STOCKS.length, 'ok'), by(1, 'left'), by(1, 'ok'), by(2, 'failed')];
    assert.deepEqual([p1.ahead, gone.ahead, p2.ahead], [0, 1, 2]);                       // the computing one and the queued ones
    assert.ok(p1.compute_ms >= 300 && p1.preview_wait_ms < 50, JSON.stringify(p1));
    assert.ok(gone.compute_ms === null && gone.preview_wait_ms >= 20, JSON.stringify(gone)); // left while queued
    assert.ok(p2.preview_wait_ms >= 100 && p2.compute_ms >= 300, JSON.stringify(p2));      // waited for the first
    assert.equal(bad.code, 'UNKNOWN_TICKER');
    assert.ok(ends.every(o => Number.isInteger(o.refs_ms) && o.rss_bytes > 0));
  } finally { slow.bundleMs = 0 }
});

/* ---- what was observed (durations on this machine, for the report; not asserted) ---------------------------------- */
const observed: Record<string, unknown> = {};
after(() => { process.stdout.write(`# observed ${JSON.stringify(observed)}\n`) });

test('P5: rights from the context only, fail closed; unknown rights and fields refused; D refused even switched off', async () => {
  const { rightsOf } = await import('../src/server.ts');
  assert.deepEqual(rightsOf(undefined), []);
  assert.deepEqual(rightsOf(['flow_point_in_time']), ['flow_point_in_time']);
  for (const bad of [['admin'], 'flow_point_in_time', ['flow_point_in_time', 'flow_point_in_time'], [1]])
    assert.throws(() => rightsOf(bad), (e: unknown) => (e as { code?: string }).code === 'INVALID_CONTEXT', JSON.stringify(bad));
  const { checkRequest } = await import('../src/validate.ts');
  const q = pageDefault('UNVR');
  const d = { id: 'd1', enabled: false, kind: 'test', test: { kind: 'value', metric: { kind: 'flow', metric: 'FL45', params: { anchor: '2026-01-02' } }, op: 'gt', value: 5 } };
  const withD = { ...q, entry: { ...q.entry, conditions: [...q.entry.conditions, d] } };
  assert.throws(() => checkRequest(withD, refs, { limits: loadConfig(ENV()).limits, flow: { enabled: true, reason: null } }),
    (e: unknown) => (e as { code?: string; field?: string }).code === 'CONDITION_RESTRICTED' && (e as { field?: string }).field === `entry.conditions[${q.entry.conditions.length}].test.metric`);
  checkRequest(withD, refs, { limits: loadConfig(ENV()).limits, flow: { enabled: true, reason: null } }, new Set(['flow_point_in_time']));
});

/* ---- EDGE multi-user Phase 3b (CONTRACT 8b): context.allow and context.limits on every route ------------------------ */
/* Test-out wf_c72ae04c-a73 (L2-CAT-3): every refusal leaves the worker through forAllow (access.ts). A Screener metric the
   plan holds ('pe'), named as a pattern type it is not, passes the plan check (the id is held) and the Screener's
   validation lists every pattern metric (catalog.ts metricSpec); the answer to a principal without them names none. */
test('a refusal that lists the registry is cut to the items held, on validate and jobs', async () => {
  const { default: METRICS } = await import('../../edge-bff/screener/src/core/screener-metrics.json', { with: { type: 'json' } });
  const patterns = (METRICS as { metrics: { id: string; kind: string; ref?: unknown }[] }).metrics.filter(m => m.kind === 'pattern' && !m.ref).map(m => m.id);
  assert.ok(patterns.length > 5, patterns.join(' '));
  const allow = { indicator: '*', flow_indicator: '*', candle_pattern: '*', screener_metric: ['pe'] };
  const q = pageDefault('UNVR');
  const extra = { id: 'pz', enabled: true, kind: 'test', test: { kind: 'state', pattern: { kind: 'pattern', type: 'pe', params: {} } } };
  const r = { ...q, entry: { ...q.entry, conditions: [...q.entry.conditions.filter((c: { kind: string; type?: string }) => !(c.kind === 'price_action' || c.kind === 'flow')), extra] } };
  const word = (id: string) => new RegExp(`(^|[^A-Za-z0-9_])${id}([^A-Za-z0-9_]|$)`);
  const id = newId();
  for (const [path, body] of [['/v1/validate', { request: r, context: { allow, limits: {} } }], ['/v1/jobs', { job_id: id, request: r, context: { job_id: id, prior_trials: [], allow, limits: {} } }]] as const) {
    const a = await call('POST', path, body);
    const text = a.body.toString();
    assert.equal(a.status, 422, `${path}: ${text}`);
    assert.deepEqual(patterns.filter(p => word(p).test(text)), [], `${path}: ${text}`);
  }
  // the principal holding every item reads the validation's own list
  const own = await call('POST', '/v1/validate', { request: r, context: { allow: { ...allow, screener_metric: '*' }, limits: {} } });
  assert.ok(patterns.some(p => word(p).test(own.body.toString())), own.body.toString());
});

test('3b: an item outside context.allow is 403 CAPABILITY_REQUIRED on validate, jobs and signals; limits lowered', async () => {
  const none = { indicator: [], flow_indicator: [], candle_pattern: [], screener_metric: [] };
  const all = { indicator: '*', flow_indicator: '*', candle_pattern: '*', screener_metric: '*' };
  const q = pageDefault('UNVR');
  const refused = (a: Answer) => ({ status: a.status, ...a.json().error });
  const lineRefusal = { status: 403, code: 'CAPABILITY_REQUIRED', field: 'exit.stop.line.indicator', details: { kind: 'indicator', id: 'I09', capability: 'terminal.indicator:I09' },
    message: 'exit.stop.line.indicator: the indicator I09 is not included in your plan; remove it or change the plan to run this strategy.' };
  // validate: refused, allowed with "*", malformed refused (without allow: the step 3 test below)
  assert.deepEqual(refused(await call('POST', '/v1/validate', { request: q, context: { rights: [], allow: none, limits: {} } })), lineRefusal);
  const ok = await call('POST', '/v1/validate', { request: q, context: { allow: all, limits: {} } });
  assert.equal(ok.status, 200, ok.body.toString());
  for (const [context, field] of [[{ allow: { ...all, indicator: 'I09' } }, 'context.allow.indicator'], [{ allow: { indicator: '*' } }, 'context.allow.flow_indicator'],
    [{ allow: all, limits: { timeout_seconds: 1 } }, 'context.limits.timeout_seconds'], [{ allow: all, limits: [] }, 'context.limits']] as [unknown, string][]) {
    const a = await call('POST', '/v1/validate', { request: q, context });
    assert.deepEqual([a.status, a.json().error.code, a.json().error.field], [422, 'INVALID_CONTEXT', field], JSON.stringify(context));
  }
  // limits: the plan's value when smaller (the default entry has more than one enabled condition)
  const low = await call('POST', '/v1/validate', { request: q, context: { allow: all, limits: { max_conditions: 1 } } });
  assert.deepEqual([low.status, low.json().error.code, low.json().error.details.allowed], [422, 'LIMIT_EXCEEDED', 1]);
  assert.equal((await call('POST', '/v1/validate', { request: q, context: { allow: all, limits: { max_conditions: 1000 } } })).status, 200);
  // jobs: refused before it becomes a job; the job context takes allow and limits
  const id = newId();
  assert.deepEqual(refused(await call('POST', '/v1/jobs', { job_id: id, request: q, context: { job_id: id, prior_trials: [], allow: none, limits: {} } })), lineRefusal);
  assert.equal((await call('GET', `/v1/jobs/${id}`)).status, 404);
  const bad = await call('POST', '/v1/jobs', { job_id: id, request: q, context: { job_id: id, prior_trials: [], allow: { ...none, candle_pattern: '?' } } });
  assert.deepEqual([bad.status, bad.json().error.field], [422, 'context.allow.candle_pattern']);
  // signals: checked on the preview thread, the same refusal and status
  const entry = { logic: 'any', at_least: 1, window_bars: 5, conditions: [{ id: 'r1', enabled: true, kind: 'indicator', indicator: 'I13', params: {}, lhs: { type: 'output', output: 'rsi' }, op: 'gt', rhs: { type: 'value', value: 50 } }] };
  const preview = { schema_version: 1, tickers: ['UNVR'], period: { from: '2024-01-02', to: THROUGH }, entry };
  const s = await call('POST', '/v1/signals', { request: preview, context: { allow: { ...all, indicator: ['I01'] } } });
  assert.deepEqual(refused(s), { status: 403, code: 'CAPABILITY_REQUIRED', field: 'entry.conditions[0].indicator', details: { kind: 'indicator', id: 'I13', capability: 'terminal.indicator:I13' },
    message: 'entry.conditions[0].indicator: the indicator I13 is not included in your plan; remove it or change the plan to run this strategy.' });
  assert.equal((await call('POST', '/v1/signals', { request: preview, context: { allow: { ...all, indicator: ['I13'] } } })).status, 200);
  const few = await call('POST', '/v1/signals', { request: { ...preview, tickers: ['BBCA', 'UNVR'] }, context: { allow: all, limits: { max_portfolio_tickers: 1 } } });
  assert.deepEqual([few.status, few.json().error.code], [422, 'INVALID_PORTFOLIO']);
});

test('3b step 3: the HTTP layer requires context.allow on validate, jobs and signals, and refuses a bare signals body', async () => {
  // CONTRACT 8b "3b follow-up" (step 3 of the 3b deploy order): absent, INVALID_CONTEXT naming context.allow with how to
  // pass it and a right example (AGENTS.md "Gates and evidence"); nothing is computed or queued
  const q = pageDefault('UNVR'), id = newId();
  const preview = { schema_version: 1, tickers: ['UNVR'], period: { from: '2024-01-02', to: THROUGH }, entry: q.entry };
  const refusedWithout = async (path: string, body: unknown, what: string) => {
    const a = await call('POST', path, body);
    assert.deepEqual([a.status, a.json().error.code, a.json().error.field], [422, 'INVALID_CONTEXT', 'context.allow'], `${what}: ${a.body}`);
    const m: string = a.json().error.message;
    assert.ok(m.includes('context.allow') && m.includes('right: {"indicator": "*"') && m.includes('wrong: no allow'), m);
  };
  await refusedWithout('/v1/validate', { request: q }, 'validate, no context');
  await refusedWithout('/v1/validate', { request: q, context: { rights: [], limits: {} } }, 'validate, a context without allow');
  await refusedWithout('/v1/jobs', { job_id: id, request: q, context: { job_id: id, prior_trials: [] } }, 'jobs, a context without allow');
  assert.equal((await call('GET', `/v1/jobs/${id}`)).status, 404, 'no job was made');
  await refusedWithout('/v1/signals', { request: preview }, 'signals, no context');
  await refusedWithout('/v1/signals', { request: preview, context: { rights: [] } }, 'signals, a context without allow');
  await refusedWithout('/v1/signals', preview, 'signals, the bare body of an edge-bff from before P5');
  const other = await call('POST', '/v1/signals', [preview]);
  assert.deepEqual([other.status, other.json().error.code, other.json().error.field], [422, 'INVALID_REQUEST', 'body']);
  // with allow, each passes
  assert.equal((await call('POST', '/v1/validate', { request: q, context: EDGE })).status, 200);
  assert.equal((await call('POST', '/v1/signals', sig(preview))).status, 200);
  // the internal calls (tests, the look-ahead gate) keep every item: run.ts without an allow
  assert.equal((await runSignals(preview, refs, directEnv())).rows.length, 1);
});

test('3b: the job re-checks on the job thread (run.ts runJob): an item outside allow ends it CAPABILITY_REQUIRED', async () => {
  const q = pageDefault('UNVR');
  await assert.rejects(runJob(q, { prior_trials: [], allow: { indicator: ['I01'], flow_indicator: '*', candle_pattern: '*', screener_metric: '*' } }, refs, directEnv()),
    (e: unknown) => (e as { code?: string; status?: number; field?: string }).code === 'CAPABILITY_REQUIRED' && (e as { status: number }).status === 403 && (e as { field: string }).field === 'exit.stop.line.indicator');
  await assert.rejects(runSignals({ schema_version: 1, tickers: ['UNVR'], period: { from: '2024-01-02', to: THROUGH }, entry: q.entry }, refs, directEnv(), {}, { limits: { max_conditions: 1 } }),
    (e: unknown) => (e as { code?: string }).code === 'LIMIT_EXCEEDED');
});
