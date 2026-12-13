/* The worker's memory and answer times at the dev data's size (README "Measured"), on a synthetic market (no market
   data): 860 stocks, 100 brokers, every weekday from 2025-01-02 to 2026-11-09 (about 485 broker day files of about
   24,000 Regular rows each, plus Nego rows), a price file of about 1.3 M rows (the real one: 1,331,548). This process
   writes the files to a temporary folder and serves them as terminal-api and the bucket do (tests/market.ts fakeTerminal's
   routes, over HTTP); the worker runs as its own process (node src/server.ts) with the README's proposed variables, so
   its RSS (/health) is the service's own.

   node --experimental-strip-types --max-old-space-size=6144 tests/bench/bench.ts            (from apps/broker-pnl-worker)

   UD203: the files include leaderboard-day (history 312, the Leaderboard's days); BENCH_IDLE_POLL_S (default 0) is the
   worker's BROKER_PNL_IDLE_POLL_S: 0 loads both parts at start (the memory with both held, step memory_both), above 0
   each part loads on its own warm call (steps memory_lazy_idle, memory_broker_pnl_only, memory_both). BENCH_MEMORY_ONLY=1
   stops after the memory steps. UD207: BENCH_CONCURRENCY (default 8) the downloads in flight, BENCH_CACHE_DIR the disk
   cache folder (run twice with the same folder: the second run is a wake that reads its days from the disk).

   Prints one JSON line per step and a summary. Not part of npm test. */
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { xsectionBrokerDoc } from '../../../screener-worker/tests/fake-terminal.mjs';
import { businessDays, periodsOf, rng } from '../market.ts';

const STOCKS = 860, BROKERS = 100, PRICE_DAYS = 1550, KEY = 'w'.repeat(40), PROXY = 'p'.repeat(40);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bp-bench-'));
const say = (step: string, v: Record<string, unknown>) => console.log(JSON.stringify({ step, ...v }));
const files: Record<string, { file: string; sha256: string; bytes: number; rows: number; as_of: string | null }> = {};
function put(name: string, doc: unknown, rows: number, asOf: string | null) {
  const body = zlib.gzipSync(Buffer.from(JSON.stringify(doc)), { level: 1 });
  const file = path.join(dir, name);
  fs.writeFileSync(file, body);
  files[name] = { file, sha256: crypto.createHash('sha256').update(body).digest('hex'), bytes: body.byteLength, rows, as_of: asOf };
}

// ---- the market -------------------------------------------------------------------------------------------------
const t0 = performance.now();
const sessions = businessDays('2025-01-02', 2000).filter(d => d <= '2026-11-09');
const priceDates = businessDays('2020-12-01', PRICE_DAYS + 5).filter(d => d <= '2026-11-09').slice(-PRICE_DAYS);
const tickers = Array.from({ length: STOCKS }, (_, k) => `T${String(k).padStart(3, '0')}`);
const brokers = Array.from({ length: BROKERS }, (_, k) => `${String.fromCharCode(65 + (k % 26))}${String.fromCharCode(65 + Math.floor(k / 26))}`).sort();
// a stock's liquidity: a few large (about 150 broker-sides a day), most small (about 10)
const sides = tickers.map((_, k) => Math.max(12, Math.round(220 * Math.exp(-k / 120))));
const closes = new Map<string, Map<string, number>>();
{
  const cols = { t: [] as string[], d: [] as string[], o: [] as number[], h: [] as number[], l: [] as number[], c: [] as number[], v: [] as number[] };
  for (const t of tickers) {
    const r = rng(crypto.createHash('md5').update(t).digest().readUInt32LE(0)), m = new Map<string, number>();
    let c = 100 + Math.round(r() * 5000);
    for (const d of priceDates) {
      c = Math.max(50, Math.round(c * (1 + (r() - 0.5) * 0.05)));
      m.set(d, c); cols.t.push(t); cols.d.push(d); cols.o.push(c); cols.h.push(c); cols.l.push(c); cols.c.push(c); cols.v.push(Math.round(r() * 1e7));
    }
    closes.set(t, m);
  }
  put('price', { schema_version: 1, dataset: 'xsection', name: 'price', columns: ['t', 'd', 'o', 'h', 'l', 'c', 'v'], ...cols, tickers: [] }, cols.t.length, '2026-11-09');
  say('price_file', { rows: cols.t.length, bytes: files.price.bytes });
}
let dayRows = 0;
for (const d of sessions) {
  const r = rng(Number(d.replace(/-/g, ''))), rows: unknown[][] = [];
  tickers.forEach((t, k) => {
    const c = closes.get(t)?.get(d) ?? 1000, seen = new Set<string>();
    for (let s = 0; s < sides[k]; s++) {
      const b = brokers[Math.floor(r() * BROKERS)], inv = r() < 0.3 ? 'Foreign' : 'Domestic';
      if (seen.has(b + inv)) continue;
      seen.add(b + inv);
      const bl = Math.round(r() * 2000), sl = r() < 0.08 ? bl : Math.round(r() * 2000);
      rows.push([t, b, inv, 'Regular', Math.round(bl * 100 * c * (0.99 + r() * 0.02)), Math.round(sl * 100 * c * (0.99 + r() * 0.02)), bl, sl, 1, 1, false]);
      if (r() < 0.05) rows.push([t, b, inv, 'Nego', 1e8, 1e8, 1000, 1000, 1, 1, false]);
    }
  });
  dayRows += rows.length;
  put(`broker-${d}`, xsectionBrokerDoc(d, rows), rows.length, d);
}
const periods = periodsOf(sessions);
put('broker_pnl-meta', { schema_version: 1, as_of: sessions.at(-1), calculated_at: '2026-12-05 10:00:00+00', prices_through: sessions.at(-1),
  periods: periods.map(p => ({ ...p, stocks: 0, sides: 0, holding: 0 })), sessions, stocks: tickers.map(t => ({ t, name: t, sector: 'Other', industry: null })),
  brokers, basis: { columns: ['t', 'ex', 'type', 'factor', 'status', 'decided'], rows: [['T005', '2026-06-01', 'RIGHT_ISSUE', 1.3, 'terms', '2026-06-22']] }, notes: [] }, STOCKS, sessions.at(-1) as string);
// the Leaderboard's day file (leaderboard.ts parseLbDay): its stocks, every broker's class, its history of 312 dates
put('leaderboard-day', { schema: 1, broker_date: sessions.at(-1), price_date: sessions.at(-1), stocks: { t: tickers }, history: 312,
  brokers: { code: brokers, name: brokers, type: brokers.map(() => 'domestic'), cls: brokers.map((_, k) => ['inst', 'ret', 'mixed', 'niche'][k % 4]) } }, STOCKS, sessions.at(-1) as string);
say('market', { sessions: sessions.length, rows_per_day: Math.round(dayRows / sessions.length), day_gzip_bytes: Math.round(sessions.reduce((s, d) => s + files[`broker-${d}`].bytes, 0) / sessions.length),
  periods, ms: Math.round(performance.now() - t0) });

// ---- terminal-api and the bucket ------------------------------------------------------------------------------------
const entry = (n: string) => ({ key: `v1/xsection/${n}.${files[n].sha256.slice(0, 16)}.json.gz`, sha256: files[n].sha256, bytes: files[n].bytes, rows: files[n].rows, as_of: files[n].as_of });
const server = http.createServer((req, res) => {
  const u = new URL(req.url ?? '/', 'http://x'), body: Buffer[] = [];
  req.on('data', c => body.push(c));
  req.on('end', () => {
    const json = (v: unknown) => { const b = Buffer.from(JSON.stringify(v)); res.writeHead(200, { 'content-type': 'application/json', 'content-length': b.byteLength }); res.end(b) };
    if (u.pathname.startsWith('/bucket/')) { const f = files[u.pathname.slice(8)]; res.writeHead(200, { 'content-length': f.bytes }); fs.createReadStream(f.file).pipe(res); return }
    const p = u.pathname.replace('/api/terminal/v1', ''), origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const grant = (names: string[]) => json({ finished_at: 'bench', expires_in_seconds: 600, files: names.map(n => ({ name: n, url: `${origin}/bucket/${n}`, sha256: files[n].sha256, bytes: files[n].bytes, rows: files[n].rows })) });
    if (p === '/state') return json({ finished_at: 'bench', xsection: Object.fromEntries(Object.keys(files).filter(n => n !== 'broker_pnl-meta' && n !== 'leaderboard-day').map(n => [n, entry(n)])) });
    if (p === '/leaderboard' && req.method === 'GET') return json({ finished_at: 'bench', files: { 'leaderboard-day': entry('leaderboard-day') } });
    if (p === '/leaderboard') return grant(JSON.parse(Buffer.concat(body).toString()).names);
    if (p === '/broker_pnl' && req.method === 'GET') return json({ finished_at: 'bench', files: { 'broker_pnl-meta': entry('broker_pnl-meta') } });
    if (p === '/xsection' || p === '/broker_pnl') return grant(JSON.parse(Buffer.concat(body).toString()).names);
    res.writeHead(404); res.end();
  });
});
await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

// ---- the worker, its own process ------------------------------------------------------------------------------------
const env = { ...process.env, PORT: '18731', BROKER_PNL_WORKER_KEY: KEY, TERMINAL_URL: origin, TERMINAL_PROXY_KEY: PROXY, BROKER_PNL_FILE_ORIGIN: origin,
  BROKER_PNL_DOWNLOAD_CONCURRENCY: process.env.BENCH_CONCURRENCY ?? '8', BROKER_PNL_DOWNLOAD_RETRIES: '2', BROKER_PNL_RETRY_BASE_MS: '250', BROKER_PNL_HTTP_TIMEOUT_MS: '60000',
  BROKER_PNL_MAX_FILE_BYTES: '48000000', BROKER_PNL_MAX_INFLATED_BYTES: '200000000', BROKER_PNL_PRICE_HEAP_MB: '1024', BROKER_PNL_OLD_DAYS: '63',
  BROKER_PNL_QUEUE: '32', BROKER_PNL_OWNER_QUEUE: '8', BROKER_PNL_OWNER_INFLIGHT: '1', BROKER_PNL_RUNNING: '2', BROKER_PNL_CUSTOM_RUNNING: '1',
  BROKER_PNL_AGGREGATE_DEADLINE_MS: '20000', BROKER_PNL_CUSTOM_DEADLINE_MS: '60000', BROKER_PNL_AGGREGATE_CACHE: '256', BROKER_PNL_CUSTOM_CACHE: '2',
  BROKER_PNL_MAX_REQUEST_BYTES: '16384', BROKER_PNL_IDLE_POLL_S: process.env.BENCH_IDLE_POLL_S ?? '0',
  // UD207: BENCH_CONCURRENCY (default 8) and BENCH_CACHE_DIR (the disk cache: a second run with the same folder is a wake)
  ...(process.env.BENCH_CACHE_DIR ? { BROKER_PNL_CACHE_DIR: process.env.BENCH_CACHE_DIR, BROKER_PNL_CACHE_DIR_BYTES: '400000000' } : {}) };
const started = performance.now();
const child = spawn(process.execPath, [...(process.env.BENCH_NODE_FLAGS ?? '').split(' ').filter(Boolean), '--experimental-strip-types', '--no-warnings=ExperimentalWarning', 'src/server.ts'], { env, stdio: ['ignore', 'pipe', 'inherit'] });
const lines: string[] = [];
child.stdout.on('data', c => { for (const l of String(c).split('\n')) if (l.includes('"refresh')) lines.push(l) });
const base = 'http://127.0.0.1:18731';
const get = async (p: string) => { try { const r = await fetch(base + p); return { status: r.status, body: await r.json() } } catch { return { status: 0, body: null } } };
let peak = 0;
for (;;) {
  const h = await get('/health');
  if (h.body) peak = Math.max(peak, h.body.rss);
  if ((await get('/ready')).status === 200) break;
  await new Promise(r => setTimeout(r, 250));
}
const health = (await get('/health')).body;
const refreshLine = lines.map(l => JSON.parse(l)).find(l => l.event === 'refresh') ?? {};
// UD203: the memory with nothing, one part and both parts held
const memoryStep = async (step: string, extra: Record<string, unknown> = {}) => {
  (globalThis as { gc?: () => void }).gc?.();
  await new Promise(r => setTimeout(r, 1500));
  const h = (await get('/health')).body;
  say(step, { rss_mb: Math.round(h.rss / 1e6), memory_mb: h.memory, broker_pnl: h.phase,
    leaderboard: h.leaderboard?.phase, leaderboard_mb: Math.round((h.leaderboard?.bytes ?? 0) / 1e6), leaderboard_days: h.leaderboard?.days,
    rss_peak_loading_mb: Math.round(stepPeak / 1e6), refresh: lines.map(l => JSON.parse(l)).filter(l => l.event === 'refresh').at(-1) ?? null, ...extra });
};
const warm = (part: string) => fetch(`${base}/v1/warm`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-broker-pnl-worker-key': KEY }, body: JSON.stringify({ part }) });
// UD207: the RSS peak while a part loads (sampled every 250 ms), reported by the next memory step
let stepPeak = 0;
const until = async (f: (h: any) => boolean) => { stepPeak = 0; for (;;) { const h = (await get('/health')).body; if (h) stepPeak = Math.max(stepPeak, h.rss); if (h && f(h)) return h; await new Promise(r => setTimeout(r, 250)) } };
if ((env.BROKER_PNL_IDLE_POLL_S ?? '0') !== '0') {
  await memoryStep('memory_lazy_idle');
  let t = performance.now(); await warm('broker_pnl'); await until(h => h.phase === 'ready');
  await memoryStep('memory_broker_pnl_only', { load_s: +((performance.now() - t) / 1000).toFixed(1) });
  t = performance.now(); await warm('leaderboard'); await until(h => h.leaderboard?.phase === 'ready');
  await memoryStep('memory_both', { leaderboard_load_s: +((performance.now() - t) / 1000).toFixed(1) });
} else {
  await until(h => h.leaderboard?.phase === 'ready' || h.leaderboard?.phase === 'failed');
  await memoryStep('memory_both');
}
if (process.env.BENCH_MEMORY_ONLY === '1') { child.kill('SIGTERM'); server.close(); fs.rmSync(dir, { recursive: true, force: true }); process.exit(0) }
say('ready', { seconds: +((performance.now() - started) / 1000).toFixed(1), rss_mb: Math.round(health.rss / 1e6), memory_mb: health.memory, rss_peak_while_loading_mb: Math.round(peak / 1e6), presets: health.presets,
  load: { days_read: refreshLine.days_read, days_ms: refreshLine.days_ms, price_ms: refreshLine.price_ms, build_ms: refreshLine.build_ms, memory_bytes: refreshLine.memory_bytes, snapshot_bytes: refreshLine.snapshot_bytes } });

const post = async (route: string, body: unknown, owner?: string) => {
  const t = performance.now();
  const r = await fetch(`${base}/v1/${route}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-broker-pnl-worker-key': KEY, ...(owner ? { 'x-broker-pnl-owner': owner } : {}) }, body: JSON.stringify(body) });
  const text = await r.text();
  return { status: r.status, ms: Math.round(performance.now() - t), bytes: text.length, cached: /"cached":true/.test(text.slice(-20)) };
};
for (const period of ['20D', '3M', 'YTD']) {
  const ask = { period, behaviour: 'dipadd' };
  say('aggregate', { ask, cold: await post('aggregate', ask), cached: await post('aggregate', ask) });
  const pick = { period, brokers: ['AA-D', 'BA-F', 'CA-D'] };
  say('aggregate', { ask: pick, cold: await post('aggregate', pick) });
}
// 20 different asks at once from 20 owners (the beta's load test: terminal-api refused 9 of 20)
{
  const t = performance.now();
  const all = await Promise.all(Array.from({ length: 20 }, (_, k) => post('aggregate', { period: ['20D', '1M', '3M', '6M', 'YTD'][k % 5], brokers: [`${brokers[k]}-D`], show: k % 2 ? 'uw' : 'all' }, k.toString(16).padStart(16, '0'))));
  const ms = all.map(a => a.ms).sort((a, b) => a - b);
  say('aggregate_20_at_once', { statuses: all.map(a => a.status), ms_min: ms[0], ms_median: ms[10], ms_max: ms[19], wall_ms: Math.round(performance.now() - t) });
}
const S = sessions, last = S.length - 1;
say('custom_in_memory_63', { r: await post('custom', { from: S[last - 62], to: S[last] }), rss_mb: Math.round((await get('/health')).body.rss / 1e6) });
say('custom_in_memory_63_cached', { r: await post('custom', { from: S[last - 62], to: S[last] }) });
say('custom_old_63', { r: await post('custom', { from: S[20], to: S[82] }), rss_mb: Math.round((await get('/health')).body.rss / 1e6) });
say('custom_old_63_again_from_memory', { r: await post('custom', { from: S[21], to: S[82] }) });
say('custom_too_long', { r: await post('custom', { from: S[0], to: S[last] }) });
const end = (await get('/health')).body;
say('end', { rss_mb: Math.round(end.rss / 1e6), memory_mb: end.memory, old_days: end.old_days, caches: end.caches });
child.kill('SIGTERM'); server.close(); fs.rmSync(dir, { recursive: true, force: true });
