/* The pattern-worker's private HTTP API (EXEC-CHART-PATTERNS CP55 B, the user 2026-12-17: "B — Worker hanya untuk halaman
   Pattern Scan"; verification/pattern_scan/CONTRACT.md section 2). edge-bff (app/pattern_scan.py) is its only caller, on
   the private network; the browser never reaches it. It holds the latest publication's bars (the daily bars in a
   bars-only snapshot, the 4h, 1h and 15m intraday frames loaded on first use) and scans them for the chart patterns of the
   EDGE engine; it computes nothing else, so the screener-worker (the Screener's) computes no pattern.

   GET  /health        no key: {ok, versions, published_at, data_versions, refresh, scans}
   GET  /ready         no key (a Railway healthcheck sends no header): 200 {ready: true} with a loaded publication, else
                       503 SCREENER_NOT_READY with Retry-After
   every other route needs x-pattern-worker-key (else 401 UNAUTHORIZED):
   POST /v1/patterns   {timeframes, profile} -> 200 {state: done, key, result} once every timeframe's scan is held, else
                       202 {state: running, key, progress}; a timeframe the publication does not serve 400
                       TIMEFRAME_UNAVAILABLE naming it
   GET  /v1/patterns/{key}  the same shapes for a key a POST gave; 404 NOT_FOUND for one this replica does not hold
   GET  /v1/pattern-bars?ticker=&tf=[&from=]  one stock's bars for the chart (from: a pattern's t_start); 404 NOT_FOUND
                       for a ticker the publication does not list
   The publication is loaded by the screener-worker's refresh (refresh.ts Refresher, bars only: the price and actions
   files and the tickers reference, checked against every ticker's /manifest; no optional file, no broker day), built on a
   builder thread (thread.ts build: snapshot.ts buildSnapshot barsOnly, nothing pre-warmed), installed on every compute
   thread (the screener-worker's Pool) and swapped in all-or-nothing; a failure keeps the previous one. The intraday
   frames are the screener-worker's (frames.ts FrameStore, intraday.ts). A swap stops the scans of the older publication
   (their keys answer 404, edge-bff posts again) and drops it at once: no request is pinned to a version here. With a
   publication loaded, the /state poll pauses after PATTERN_IDLE_POLL_S without a keyed request, so Railway can put the
   service to sleep (EXEC-U4-WORKERS); the next keyed request resumes it. Logs: one `http` line per request (never a key,
   a header or a body), `refresh`, `swap`, `patterns`, `frame_*` lines. */
import crypto from 'node:crypto';
import http from 'node:http';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { TICKER } from '../../edge-bff/screener/src/core/contract.ts';
import { DataError } from '../../edge-bff/backtest/src/core/datafile.ts';
import { ScreenerError } from '../../edge-bff/screener/src/core/errors.ts';
import { TerminalClient } from '../../backtest-worker/src/terminal.ts';
import { HttpError, fromSerial, refuse, toApiError } from '../../screener-worker/src/errors.ts';
import { REPLICA, errorFields, log } from '../../screener-worker/src/log.ts';
import { OwnerBudget, Pool, SYSTEM, TaskFailed, ThreadStopped } from '../../screener-worker/src/pool.ts';
import type { ComputeThread } from '../../screener-worker/src/pool.ts';
import { Refresher, TerminalApi } from '../../screener-worker/src/refresh.ts';
import type { Held, RefreshHost } from '../../screener-worker/src/refresh.ts';
import { BuilderLock, FrameStore, frameKey, intradayIndex } from '../../screener-worker/src/frames.ts';
import type { FrameHost, FrameSource, StoreOptions } from '../../screener-worker/src/frames.ts';
import { frameFile } from '../../screener-worker/src/intraday.ts';
import type { FrameDesc } from '../../screener-worker/src/intraday.ts';
import { materialize, referenceHash } from '../../screener-worker/src/snapshot.ts';
import type { BuildStats, IndexEntry, PublicationState, SnapshotDesc, SnapshotReference, TickerEntry } from '../../screener-worker/src/snapshot.ts';
import { THREAD_SCRIPT } from './thread.ts';
import type { BarsBuildTask } from './thread.ts';
import { BAR_KEY, CP_ENGINE_VERSION, PATTERN_TFS, PatternScans, chartBars, dataVersion, patternRequest, refuseUnserved } from './patterns.ts';
import type { PatternAnswer, PatternTf } from './patterns.ts';
import { describeConfig, loadConfig } from './config.ts';
import type { Config } from './config.ts';
import { ENGINE_VERSION } from './version.ts';

export const KEY_HEADER = 'x-pattern-worker-key';
export const LOADING_RETRY_SECONDS = 5;      // Retry-After while the first publication loads (a hint, not a limit)

/** One publication as the HTTP thread holds it. */
export interface Snap {
  sid: string; desc: SnapshotDesc; price_data: string; finished_at: string; files: Record<string, string>; refHash: string;
  position: Map<string, number>;
  /** the intraday files of the publication it serves (timeframe -> index entry; frames.ts intradayIndex), following
      the publication (an advance updates them) */
  intraday: Record<string, IndexEntry>;
}

/* ---- HTTP helpers ------------------------------------------------------------------------------------------------- */
const sameKey = (given: string | string[] | undefined, key: Buffer) => {
  if (typeof given !== 'string') return false;
  const g = Buffer.from(given);
  return g.length === key.length && crypto.timingSafeEqual(g, key);
};
const acceptsGzip = (req: http.IncomingMessage) => /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''));
function sendJson(res: http.ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  const b = Buffer.from(JSON.stringify(body));
  res.writeHead(status, { 'content-type': 'application/json', 'content-length': String(b.length), 'cache-control': 'no-store', ...headers });
  res.end(b);
}
/** A gzip answer as it is, or inflated for a caller that takes no gzip. */
function sendGzip(req: http.IncomingMessage, res: http.ServerResponse, gz: Uint8Array, etag: string): void {
  const base = { 'content-type': 'application/json', 'cache-control': 'no-store', etag };
  if (acceptsGzip(req)) { res.writeHead(200, { ...base, 'content-encoding': 'gzip', 'content-length': String(gz.byteLength) }); res.end(gz); return }
  const plain = zlib.gunzipSync(gz);
  res.writeHead(200, { ...base, 'content-length': String(plain.byteLength) }); res.end(plain);
}
function parseJson(body: Buffer | null): unknown {
  const text = body ? body.toString('utf8') : '';
  try { return text ? JSON.parse(text) : null } catch { throw refuse('INVALID_INPUT', 'The request body is not JSON.', 'body') }
}

export interface AppOptions {
  pollMs?: number;
  idlePollS?: number;                    // overrides PATTERN_IDLE_POLL_S (tests)
  frames?: StoreOptions;                 // the frame store's held, idle and wait (tests)
  patterns?: { slots?: number; chunk?: number };   // chunk slots and stocks per chunk (tests)
}
export interface WorkerApp {
  server: http.Server; pool: Pool; refresher: Refresher; frames: FrameStore; patterns: PatternScans;
  state(): { current: Snap | null; outcome: string };
  listen(port?: number, host?: string): Promise<number>;
  start(): void;
  close(): Promise<void>;
}

/** The data version of each timeframe the snapshot serves (patterns.ts dataVersion; /health). */
export function dataVersionsOf(s: Pick<Snap, 'files' | 'intraday'>): Partial<Record<PatternTf, string>> {
  const out: Partial<Record<PatternTf, string>> = {};
  for (const tf of PATTERN_TFS) if (tf === '1D' || s.intraday[tf]) out[tf] = dataVersion(tf, s.files.price ?? '', tf === '1D' ? null : s.intraday[tf].sha256);
  return out;
}

export function createApp(cfg: Config, opts: AppOptions = {}): WorkerApp {
  const L = cfg.limits;
  const { fetch: _f, log: _l, ...terminal } = cfg.terminal;
  // every scan runs in the system lane; the owners' budget and queue are the Screener's and unused here
  const pool = new Pool({ threads: cfg.threads, queue: 0, ownerInflight: 1, quantumMs: 1000, script: THREAD_SCRIPT,
    data: { env: { capBudgetMs: 1, withinMax: 1, maxResponseBytes: 1 }, terminal: null }, budget: new OwnerBudget(1), heapMb: cfg.threadHeapMb });
  const key = Buffer.from(cfg.workerKey);
  const engine = { screener_engine: ENGINE_VERSION, registry: '-', screener_registry: '-' };
  const client = new TerminalClient({ ...cfg.terminal, log: (event, fields) => log('info', event, { thread: 'http', ...fields }) });
  const api = new TerminalApi({ url: cfg.terminal.url, proxyKey: cfg.terminal.proxyKey, retries: cfg.terminal.retries, retryBaseMs: cfg.terminal.retryBaseMs,
    timeoutMs: cfg.terminal.timeoutMs, maxBytes: cfg.terminal.maxFileBytes, concurrency: cfg.terminal.concurrency });

  let current: Snap | null = null;
  let outcome: 'ready' | 'failed_keeping_previous' | 'failed' | 'loading' = 'loading';
  let failure: DataError | null = null;

  /* ---- the intraday frames (the screener-worker's frames.ts) ----------------------------------------------------- */
  const builderLock = new BuilderLock();
  let buildRelease: (() => void) | null = null;
  const releaseBuild = () => { const r = buildRelease; buildRelease = null; r?.() };
  /** A frame's file granted by terminal-api for this publication (the refresh's rule 4: the file the index names, by
      sha256 and size, on the bucket origin; a skewed answer is asked again, then the request is told to retry). */
  async function grantFrame(tf: string, name: string, e: IndexEntry): Promise<string> {
    for (let attempt = 0; ; attempt++) {
      const g = await api.xsection([name]);
      const f = g.files.find(x => x.name === name);
      if (f && f.sha256 === e.sha256 && f.bytes === e.bytes) {
        if (!refresher.fileOrigin(f.url)) throw new DataError('DATA_INTEGRITY', `terminal-api /xsection answered a URL for ${name} that is not on the bucket origin (PATTERN_FILE_ORIGIN).`, name);
        return f.url;
      }
      log('warn', 'frame_grant_skew', { name, attempt: attempt + 1, xsection_finished_at: g.finished_at });
      if (attempt >= api.retries) throw refuse('SCREENER_NOT_READY', `The ${tf} bars of this publication are not served yet; retry in ${LOADING_RETRY_SECONDS} s.`, undefined, { retry_after_seconds: LOADING_RETRY_SECONDS, timeframes: [tf] });
      await new Promise(r => setTimeout(r, api.retryBaseMs * 2 ** attempt));
    }
  }
  /** A builder thread's failure as the error it was (a file problem is the DataError the refresh classifies). */
  const builderError = (e: unknown): unknown => {
    if (!(e instanceof TaskFailed)) return e;
    const x = e.serial.error;
    if (x.code === 'DATA_INTEGRITY' || x.code === 'DATA_UNAVAILABLE' || x.code === 'DATA_MISSING') return new DataError(x.code, x.message ?? x.code, x.field, x.details);
    return fromSerial(e.serial);
  };
  const onBuilder = async <T>(work: () => Promise<T>): Promise<T> => { try { return await work() } catch (e) { throw builderError(e) } };
  const builderData = { role: 'builder' as const, env: { capBudgetMs: 1, withinMax: 1, maxResponseBytes: 1 }, terminal };
  const frameHost: FrameHost = {
    async load(src) {
      const name = frameFile(src.tf), e = src.entry;
      if (e.bytes > L.max_file_bytes)
        throw new DataError('DATA_INTEGRITY', `The ${name} file has ${e.bytes} bytes; PATTERN_MAX_FILE_BYTES allows ${L.max_file_bytes}.`, name, { limit: 'file_bytes', allowed: L.max_file_bytes, needed: e.bytes });
      return builderLock.run(async () => {
        const t0 = performance.now();
        const url = await refresher.isCached(e) ? '' : await grantFrame(src.tf, name, e);
        const b = pool.builder(`builder-${src.tf}`, builderData);
        try {
          const { done } = await b.run({ kind: 'frame', name, file: { url, sha256: e.sha256, bytes: e.bytes }, through: src.through, known: [...src.known] } as never);
          const out = await onBuilder(() => done) as { desc: FrameDesc; cached: boolean; download_ms: number; build_ms: number };
          log('info', 'frame_built', { timeframe: src.tf, cached: out.cached, granted: !!url, download_ms: out.download_ms, build_ms: out.build_ms, ms: Math.round(performance.now() - t0) });
          return out.desc;
        } finally { await b.kill() }
      });
    },
    install: async (k, desc) => { await pool.installFrame(k, desc, ENGINE_VERSION) },
    drop: k => pool.drop(k),
  };
  const frames = new FrameStore(frameHost, opts.frames);
  const sourcesOf = (s: Snap, tfs: readonly string[]): FrameSource[] =>
    tfs.flatMap(tf => s.intraday[tf] ? [{ tf, entry: s.intraday[tf], through: s.desc.data.evaluation_date, known: s.desc.tickers }] : []);
  const patterns = new PatternScans({ slots: opts.patterns?.slots ?? cfg.threads, chunk: opts.patterns?.chunk, keep: L.scans_keep, acquire: src => frames.acquire(src),
    submit: (task, cost, deadlineAt) => pool.submit({ owner: SYSTEM, kind: 'system', page: null, order: null, cost, deadlineAt, task: task as never }) });
  /** A publication change: the frames the held publication no longer reads go (frames.ts prune). */
  function pruneFrames(): void {
    const wanted = new Set<string>();
    if (current) for (const [tf, entry] of Object.entries(current.intraday)) wanted.add(frameKey({ tf, entry, through: current.desc.data.evaluation_date }));
    frames.prune(wanted);
  }
  function servedOf(st: Pick<PublicationState, 'xsection'>): Record<string, IndexEntry> {
    const x = intradayIndex(st.xsection, L.max_file_bytes);
    if (x.over.length) log('warn', 'intraday_over_cap', { timeframes: x.over, max_file_bytes: L.max_file_bytes });
    return x.served;
  }

  /* ---- the refresh host (refresh.ts drives it; bars only) ------------------------------------------------------ */
  let builder: ComputeThread | null = null, staged: { desc: SnapshotDesc; entries: TickerEntry[]; stats: BuildStats; ref: SnapshotReference } | null = null;
  const host: RefreshHost = {
    held: (): Held | null => current && { finished_at: current.finished_at, files: current.files, refHash: current.refHash, price_data: current.price_data, broker: {}, brokerMissing: 0 },
    async build(input) {
      releaseBuild();
      buildRelease = await builderLock.acquire();         // never beside a frame's build (frames.ts BuilderLock)
      builder = pool.builder('builder', builderData);
      const files = input.files as unknown as BarsBuildTask['files'];
      const task: BarsBuildTask = { kind: 'build', files: { price: files.price, actions: files.actions }, ref: input.ref, state: input.state, engine };
      const { done } = await builder.run(task as never);
      const out = await onBuilder(() => done) as { desc: SnapshotDesc; entries: TickerEntry[]; stats: BuildStats; download_ms: number; decode_ms: number; download_bytes: number };
      staged = { desc: out.desc, entries: out.entries, stats: out.stats, ref: input.ref };
      const st = out.stats;
      return { entries: out.entries, stats: { download_ms: out.download_ms, decode_ms: out.decode_ms, downloaded_bytes: out.download_bytes, tickers: st.tickers,
        stocks: st.stocks, bars: st.bars, dropped_rows: st.dropped, no_price: st.no_price } };
    },
    async complete(input) {
      if (!staged || !builder) throw new Error('complete: nothing staged');
      const { desc, ref } = staged, fields: Record<string, unknown> = { data_version: desc.versions.price_data };
      await builder.kill(); builder = null;
      releaseBuild();
      const ti = performance.now();
      await pool.install(desc.sid, desc, 0);
      fields.install_ms = Math.round(performance.now() - ti);
      const snap: Snap = { sid: desc.sid, desc, price_data: desc.versions.price_data, finished_at: input.state.finished_at, files: input.files, refHash: referenceHash(ref),
        position: new Map(desc.tickers.map((t, j) => [t, j])), intraday: servedOf(input.state) };
      swap(snap);
      fields.data_versions = dataVersionsOf(snap);
      staged = null;
      return fields;
    },
    abandon() { if (builder) builder.kill().catch(() => {}); builder = null; staged = null; releaseBuild() },
    advance(st) {
      if (!current) return;
      const s = current;
      s.finished_at = st.finished_at;
      s.desc.data = { ...s.desc.data, published_at: st.finished_at, price_through: st.price_through ?? s.desc.data.price_through, broker_behind_sessions: st.broker_behind_sessions };
      // the publication's intraday files may change without the daily files (their own stamps, publisher.py)
      s.intraday = servedOf(st);
      pruneFrames();
      log('info', 'advance', { published_at: st.finished_at, data_versions: dataVersionsOf(s) });
    },
    outcome(state, error) { outcome = state; failure = error },
  };
  /** The swap: the new publication serves; the scans of the one it replaces stop and it is dropped at once (nothing here
      is pinned to a version: a scan's key names its publication, and edge-bff posts again on 404). */
  function swap(s: Snap): void {
    const old = current;
    current = s; outcome = 'ready'; failure = null;
    patterns.stopOthers(s.sid);
    if (old && old.sid !== s.sid) { pool.drop(old.sid); patterns.dropSnapshot(old.sid) }
    log('info', 'swap', { data_version: s.price_data, published_at: s.finished_at, sid: s.sid, previous: old?.price_data ?? null, data_versions: dataVersionsOf(s) });
    pruneFrames();
  }
  function notReady(): ScreenerError {
    if (outcome === 'failed' && failure) {
      const integrity = failure.code === 'DATA_INTEGRITY';
      return refuse(integrity ? 'DATA_INTEGRITY' : 'DATA_UNAVAILABLE', integrity
        ? 'The latest publication failed its checks and no earlier one is loaded; it retries at the next publication.'
        : 'No published data is loaded yet; it loads after the next publication or within minutes of a restart; try again later.');
    }
    return refuse('SCREENER_NOT_READY', `The pattern scan is loading the published data; retry in ${LOADING_RETRY_SECONDS} s.`, undefined, { retry_after_seconds: LOADING_RETRY_SECONDS });
  }

  /* ---- routes ------------------------------------------------------------------------------------------------- */
  function health() {
    const refresh = refresher.phase === 'refreshing' ? 'refreshing' : !current ? 'loading' : outcome === 'failed_keeping_previous' ? 'failed_keeping_previous' : 'ready';
    const v = patterns.view();
    return { ok: true, versions: { pattern_engine: ENGINE_VERSION, chart_patterns: CP_ENGINE_VERSION, price_data: current?.price_data ?? null },
      published_at: current?.finished_at ?? null, data_versions: current ? dataVersionsOf(current) : null, refresh,
      scans: { held: v.held.length, running: v.held.filter(x => x.state === 'running').length, slots: v.slots } };
  }
  async function route(req: http.IncomingMessage, res: http.ServerResponse, path: string, raw: Buffer | null, arrived: number): Promise<void> {
    const method = req.method ?? 'GET';
    const allow = (m: string) => { if (method !== m) throw new HttpError(405, 'METHOD_NOT_ALLOWED', `Use ${m}.`) };
    if (path === '/health') { allow('GET'); return sendJson(res, 200, health()) }
    if (path === '/ready') {
      allow('GET');
      if (current) return sendJson(res, 200, { ready: true });
      return sendJson(res, 503, { ready: false, retry_after_seconds: LOADING_RETRY_SECONDS, error: { code: 'SCREENER_NOT_READY', message: 'No publication is loaded yet.' } }, { 'retry-after': String(LOADING_RETRY_SECONDS) });
    }
    if (!sameKey(req.headers[KEY_HEADER], key)) throw new HttpError(401, 'UNAUTHORIZED');
    refresher.touch();                                         // in use: the /state poll runs
    const deadlineAt = arrived + L.deadline_ms;
    if (path === '/v1/patterns') {
      allow('POST');
      const b = patternRequest(parseJson(raw));
      if (!current) throw notReady();
      return sendPatterns(req, res, await patterns.answer(patterns.start(current, b.timeframes, b.profile)));
    }
    const scanKey = /^\/v1\/patterns\/([^/]*)$/.exec(path);
    if (scanKey) {
      allow('GET');
      const found = /^[0-9a-f]{32}$/.test(scanKey[1]) ? patterns.get(scanKey[1]) : undefined;
      if (!found) throw new HttpError(404, 'NOT_FOUND', 'This worker holds no scan with this key (a new publication or a restart); post the scan again.', {}, 'key');
      return sendPatterns(req, res, await patterns.answer(found));
    }
    if (path === '/v1/pattern-bars') {
      allow('GET');
      const q = new URL(req.url ?? '/', 'http://worker').searchParams, ticker = q.get('ticker') ?? '', tf = q.get('tf') ?? '';
      if (!TICKER.test(ticker)) throw refuse('INVALID_INPUT', 'ticker is 1 to 12 capital letters or digits (right: BBCA; wrong: bbca).', 'ticker');
      if (!(PATTERN_TFS as readonly string[]).includes(tf)) throw refuse('INVALID_INPUT', `tf is one of ${PATTERN_TFS.join(', ')}.`, 'tf');
      const fromKey = q.get('from');
      if (fromKey !== null && !BAR_KEY.test(fromKey)) throw refuse('INVALID_INPUT', "from is a pattern's t_start as the rows give it (right: 2026-03-02 or 2026-03-02 09:00; wrong: 02/03/2026).", 'from');
      const s = current;
      if (!s) throw notReady();
      refuseUnserved(s, [tf], 'tf');
      if (!s.desc.rows.some(r => r.ticker === ticker)) throw new HttpError(404, 'NOT_FOUND', `${ticker} is not a listed stock of this publication; look up a listed ticker instead.`, {}, 'ticker');
      let body: ReturnType<typeof chartBars>;
      if (tf === '1D') body = chartBars(ticker, '1D', materialize(s.desc, s.position.get(ticker) as number), fromKey);
      else {
        const lease = await frames.acquire(sourcesOf(s, [tf]), deadlineAt);
        try {
          const f = (lease.frames.get(tf) as { desc: FrameDesc }).desc, j = f.tickers.indexOf(ticker);
          body = chartBars(ticker, tf as PatternTf, j < 0 ? undefined : materialize(f, j), fromKey);
        } finally { lease.release() }
      }
      const json = Buffer.from(JSON.stringify(body));
      return sendGzip(req, res, zlib.gzipSync(json), `"${crypto.createHash('sha256').update(json).digest('hex')}"`);
    }
    throw new HttpError(404, 'NOT_FOUND', 'No such route.');
  }
  function sendPatterns(req: http.IncomingMessage, res: http.ServerResponse, a: PatternAnswer): void {
    if (res.destroyed) return;
    if (a.status === 202) sendJson(res, 202, a.body); else sendGzip(req, res, a.gzip, a.etag);
  }

  const server = http.createServer((req, res) => {
    const t0 = performance.now(), path = (req.url ?? '/').split('?')[0];
    if (path !== '/health' && path !== '/ready') res.once('close', () => log('info', 'http', { method: req.method, path, status: res.statusCode, ms: Math.round(performance.now() - t0) }));
    const failed = (e: unknown) => {
      const x = e instanceof ThreadStopped ? new HttpError(500, e.code === 'ERR_WORKER_OUT_OF_MEMORY' ? 'OUT_OF_MEMORY' : 'INTERNAL_ERROR', 'The compute thread stopped; the error is in the worker log.') : e;
      const a = toApiError(x);
      if (!a.known) log('error', 'request_failed', { path, ...errorFields(e, true) });
      if (res.destroyed) return;
      if (!res.headersSent) sendJson(res, a.status, { error: a.error }, a.headers); else res.destroy();
    };
    // the body is read to its end before the answer (the connection stays usable), at most PATTERN_MAX_REQUEST_BYTES of
    // it kept; the body of a caller without the key is read and dropped
    const keep = path !== '/health' && path !== '/ready' && sameKey(req.headers[KEY_HEADER], key), parts: Buffer[] = [];
    let size = 0, over = false;
    req.on('data', (c: Buffer) => { if (!keep || over) return; size += c.length; if (size > L.max_request_bytes) { over = true; parts.length = 0 } else parts.push(c) });
    req.on('end', () => {
      if (over) return failed(refuse('REQUEST_TOO_LARGE', `The request has more than ${L.max_request_bytes} bytes.`, 'body', { limit: 'request_bytes', allowed: L.max_request_bytes }));
      route(req, res, path, keep && parts.length ? Buffer.concat(parts) : null, performance.now()).catch(failed);
    });
    req.on('error', () => res.destroy());
  });
  server.keepAliveTimeout = 5000;

  const refresher = new Refresher({ api, client, host, limits: { max_file_bytes: L.max_file_bytes, max_refresh_bytes: L.max_refresh_bytes }, fileOrigin: cfg.terminal.fileOrigin,
    pollMs: opts.pollMs, idleMs: (opts.idlePollS ?? cfg.idlePollS ?? 0) * 1000, barsOnly: true });
  return {
    server, pool, refresher, frames, patterns,
    state: () => ({ current, outcome }),
    start: () => { refresher.start(); frames.start() },
    listen: (port = cfg.port, hostName = '0.0.0.0') => new Promise((ok, no) => {
      server.once('error', no);
      server.listen(port, hostName, () => { server.off('error', no); ok((server.address() as { port: number }).port) });
    }),
    close: async () => {
      refresher.stop(); frames.stop();
      await new Promise<void>(ok => { server.close(() => ok()); server.closeAllConnections() });
      if (builder) await builder.kill();
      patterns.close();
      await pool.close();
    },
  };
}

async function main(): Promise<void> {
  let cfg: Config;
  try { cfg = loadConfig() } catch (e) { log('error', 'config_invalid', { message: (e as Error).message }); process.exit(1) }
  const app = createApp(cfg);
  const port = await app.listen();
  log('info', 'start', { ...describeConfig(cfg), port, pattern_engine: ENGINE_VERSION, chart_patterns: CP_ENGINE_VERSION, node: process.version, replica: REPLICA });
  app.start();
  const stop = (signal: string) => { log('info', 'stop', { signal }); app.close().finally(() => process.exit(0)) };
  process.once('SIGTERM', () => stop('SIGTERM'));
  process.once('SIGINT', () => stop('SIGINT'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
