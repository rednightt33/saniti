/* The broker-pnl-worker's private HTTP API (CONTRACT.md). edge-bff (apps/edge-bff/app/broker_pnl.py) is its only
   caller, on the private network; the browser never reaches it.

   GET  /health        no key: {ok, phase, published_at, as_of, calculated_at, sessions, memory, old_days, presets,
                       anomalies, load, rss}
   GET  /ready         no key (a Railway healthcheck sends no header): 200 {ready: true, broker_pnl, leaderboard} once
                       the server listens when the parts load on demand (UD203, BROKER_PNL_IDLE_POLL_S above 0: their
                       phases), else (BROKER_PNL_IDLE_POLL_S 0) 200 with a Broker P&L snapshot and 503 without
   every other route needs x-broker-pnl-worker-key (else 401 worker_key_rejected) and reads x-broker-pnl-owner (16 hex,
   the owner's lane; absent: one shared lane):
   POST /v1/aggregate  terminal-api's POST /broker_pnl/aggregate, the same request and answer (answers.ts)
   POST /v1/custom     terminal-api's POST /broker_pnl/custom, the same request and answer
   POST /v1/leaderboard/group, /v1/leaderboard/custom
                       EXEC-LEADERBOARD: a broker group's figures and a Custom window of the Leaderboard page, from the
                       broker day files of its own snapshot (leaderboard.ts; verification/leaderboard/CONTRACT.md 5)
   POST /v1/warm       UD203 {part: "broker_pnl" | "leaderboard"}: edge-bff's call when it serves that page's index (the
                       page opened): the part loads now if it holds nothing and polls again (demand.ts); answers at once
                       200 {part, phase, ready}, never waiting for the load. Every keyed route names its part the same
                       way, so a request that comes while its part loads is refused 503 *_not_ready with retry_after_s
                       (edge-bff: WARMING, the page asks again after the wait)

   Check C1207-C01: every computed answer (aggregate, Custom, Leaderboard) is written once and compressed once (packed.ts:
   gzip without its `cached` tail, in the thread pool, after its scheduler slot is free), kept so in its cache, and sent
   as gzip to a caller that takes gzip (edge-bff), only its few-byte tail compressed per request; neither the worker nor
   edge-bff writes or compresses it again. A caller that takes no gzip gets the same JSON inflated.

   A computing request: the snapshot's cache answers it at once (cached: true); else it joins the same computation if
   one is waiting or running; else it is admitted by the scheduler (scheduler.ts: queue, owner lane, deadline). A caller
   that leaves before its answer stops its work unless another caller waits for the same answer. Logs: one `http` line
   per request (route, status, ms, cached, joined, waited, bytes) and one `aggregate` or `custom` line per computation;
   never a key, a header, a body or a presigned URL. */
import crypto from 'node:crypto';
import http from 'node:http';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { TerminalClient } from '../../backtest-worker/src/terminal.ts';
import { errorFields, log } from '../../screener-worker/src/log.ts';
import { TerminalApi } from './api.ts';
import type { Granted } from './api.ts';
import { MAX_CUSTOM_BYTES, MAX_CUSTOM_SESSIONS, Refused, aggregateAnswer, aggregateAsk, customAsk, customHead, customMiddle, customSideRow, customStockRow, customTail, refusal, tooLarge, tooLong } from './answers.ts';
import { describeConfig, loadConfig } from './config.ts';
import type { Config } from './config.ts';
import { BrokerRegistry } from './data.ts';
import type { Closes } from './data.ts';
import { Scratch, aggregate, customStock } from './figures.ts';
import type { DayAt } from './figures.ts';
import { DayReader, OldDays, Refresher, closesInThread, daysInThread, inlineDays } from './publication.ts';
import type { Phase } from './publication.ts';
import { Scheduler, Stopped } from './scheduler.ts';
import type { Kind, Signal } from './scheduler.ts';
import { viewOf } from './book.ts';
import type { DayView, Snapshot } from './book.ts';
import { pack, packedBytes, withTail } from './packed.ts';
import type { Packed } from './packed.ts';
import { Demand } from './demand.ts';
import { LB_CACHE, LB_GZIP_LEVEL, LbRefresher, answerKey, customAnswer, groupAnswer, groupAsk, inlineLb, lbCustomAsk, lbInThread, lbRange, lbSnapshotBytes } from './leaderboard.ts';
import type { GroupRequest, LbCustomAsk, LbSnap } from './leaderboard.ts';

export const KEY_HEADER = 'x-broker-pnl-worker-key';
export const OWNER_HEADER = 'x-broker-pnl-owner';
const OWNER = /^[0-9a-f]{16}$/;
export const NOT_READY_RETRY_S = 5;
/** the process memory in MB: rss, the V8 heap used and held, the buffers outside it (typed arrays, answers) */
const memoryOf = () => Object.fromEntries(Object.entries(process.memoryUsage()).map(([k, v]) => [k, Math.round(v / 1e6)]));
const CHUNK_MS = 15;                                  // a Custom computation yields the event loop this often
// the gzip level of an answer, compressed once (packed.ts): the aggregate (hundreds of KB) and the Leaderboard's (1-3 MB)
// at LB_GZIP_LEVEL; a Custom answer (tens of MB) at 1, fast (edge-bff compressed it at 1 before check C1207-C01)
const CUSTOM_GZIP_LEVEL = 1;
const tailOf = (cached: boolean) => `,"cached":${cached ? 'true' : 'false'}}`;
/** whether the caller takes a gzip body (its Accept-Encoding names gzip with a weight above 0) */
const takesGzip = (h: string | string[] | undefined) => typeof h === 'string' && h.split(',').some(x => /^\s*(gzip|\*)\s*(;\s*q=(0?\.\d*[1-9]\d*|1(\.0*)?)\s*)?$/i.test(x));

/* ---- caches ------------------------------------------------------------------------------------------------------ */
/* UD159 (the user 2026-12-07, "7 Kadaluarsa sendiri"): the worker held about 0.49 GB with nobody using it, about 140 MB of
   it answers kept in these caches since the morning's checks (two Custom answers of 25-30 MB, groups of 1-3 MB) that
   nothing ever let go. An answer not asked for CACHE_IDLE_MS leaves its cache (sweep, each SWEEP_MS); the data the pages
   read from memory (the Broker P&L snapshot, the Leaderboard's days) stayed, as decided (UD148), until UD203 (the user
   2026-12-11): a part now lets its days go after BROKER_PNL_IDLE_DROP_S without a request (demand.ts) */
export const CACHE_IDLE_MS = 10 * 60_000, SWEEP_MS = 60_000;
export class Lru<V> {
  private map = new Map<string, V>(); private used = new Map<string, number>(); private max: number;
  hits = 0; misses = 0;
  constructor(max: number) { this.max = max }
  get(k: string): V | undefined { const v = this.map.get(k); if (v === undefined) { this.misses++; return undefined } this.hits++; this.map.delete(k); this.map.set(k, v); this.used.set(k, Date.now()); return v }
  set(k: string, v: V): void { if (this.max <= 0) return; this.map.delete(k); this.map.set(k, v); this.used.set(k, Date.now()); while (this.map.size > this.max) { const o = this.map.keys().next().value as string; this.map.delete(o); this.used.delete(o) } }
  /** the entries not asked for `idle` ms leave (UD159); how many left */
  sweep(idle: number, now = Date.now()): number { let n = 0; for (const [k, t] of this.used) if (now - t >= idle) { this.map.delete(k); this.used.delete(k); n++ } return n }
  dropPrefix(p: string): void { for (const k of [...this.map.keys()]) if (k.startsWith(p)) { this.map.delete(k); this.used.delete(k) } }
  get size(): number { return this.map.size }
  bytes(f: (v: V) => number): number { let n = 0; for (const v of this.map.values()) n += f(v); return n }
}

export interface Deps {
  config: Config;
  api?: TerminalApi; client?: TerminalClient;
  /** the price file's closes (production: a thread of its own) */
  closes?: (file: Granted) => Promise<Closes>;
  refresh?: boolean;                                   // start polling (false in tests that drive tick() themselves)
  now?: () => number;                                  // UD203: the demand's clock (tests move it)
}
export interface Worker { server: http.Server; refresher: Refresher; leaderboard: LbRefresher; scheduler: Scheduler; oldDays: OldDays; snapshot(): Snapshot | null; close(): Promise<void> }

export function createWorker(d: Deps): Worker {
  const cfg = d.config, L = cfg.limits;
  const api = d.api ?? new TerminalApi({ url: cfg.terminal.url, proxyKey: cfg.terminal.proxyKey, retries: cfg.terminal.retries, retryBaseMs: cfg.terminal.retryBaseMs,
    timeoutMs: cfg.terminal.timeoutMs, maxBytes: L.max_inflated_bytes, fileOrigin: cfg.terminal.fileOrigin });
  const client = d.client ?? new TerminalClient({ ...cfg.terminal, log: (event, fields) => log('info', event, fields) });
  const threadOptions = { ...cfg.terminal };                    // no function in it: it crosses to the reading threads
  // the files are read in threads of their own in production; tests that bring their own client read them inline
  // UD207: with BROKER_PNL_CACHE_DIR a day in the disk cache is read without a grant (the reading thread's client takes it
  // from the same directory by its sha256)
  const onDisk = cfg.terminal.cacheDir ? (sha256: string) => client.cached({ ticker: 'BROKER_DAY', generated_at: null, granted_at: 0, expires_in_seconds: null,
    datasets: { price: { data_through: null, first_year: null, files: [{ url: '', sha256, bytes: 0 }] } } } as never) : undefined;
  const reg = new BrokerRegistry(), reader = new DayReader(api, d.client ? inlineDays(client) : daysInThread(threadOptions, L.price_heap_mb), reg, onDisk);
  const oldDays = new OldDays(reader, L.old_days);
  const aggCache = new Lru<Packed>(L.aggregate_cache), customCache = new Lru<Packed>(L.custom_cache);
  const inflight = new Map<string, { done: Promise<unknown>; callers: number; leave(): void }>();
  const scheduler = new Scheduler(L);
  // UD203: each part loads, polls and lets go on its own requests (demand.ts; BROKER_PNL_IDLE_POLL_S 0: as before)
  const demandOf = () => new Demand(L.idle_poll_s * 1000, L.idle_drop_s * 1000, d.now);
  const refresher = new Refresher({ api, reader, oldDays, reg, maxFileBytes: L.max_file_bytes, demand: demandOf(),
    closes: d.closes ?? (f => closesInThread(f, threadOptions, L.price_heap_mb)),
    onSnapshot: (s, before) => { if (before) { aggCache.dropPrefix(`${before.sid} `); customCache.dropPrefix(`${before.sid} `) } } });
  const snapshot = () => refresher.held?.snap ?? null;
  // EXEC-LEADERBOARD: the Leaderboard's snapshot (its own broker table and days), its answers packed (C1207-C01), dropped
  // with the snapshot they were computed from
  const lbCache = new Lru<Packed>(LB_CACHE);
  /* UD159: the caches let go of what nobody asked for in CACHE_IDLE_MS (a timer that never keeps the process alive) */
  const sweeper = setInterval(() => {
    const n = aggCache.sweep(CACHE_IDLE_MS) + customCache.sweep(CACHE_IDLE_MS) + lbCache.sweep(CACHE_IDLE_MS) + oldDays.sweep(CACHE_IDLE_MS);
    if (n) log('info', 'cache_swept', { entries: n, rss: process.memoryUsage().rss });
  }, SWEEP_MS); sweeper.unref();
  const leaderboard = new LbRefresher({ api, read: d.client ? inlineLb(client) : lbInThread(threadOptions, L.price_heap_mb), reg: new BrokerRegistry(),
    maxFileBytes: L.max_file_bytes, demand: demandOf(), has: onDisk, onSnapshot: (_s, before) => { if (before) lbCache.dropPrefix(`${before.sid} `) } });
  const lazy = refresher.demand.lazy;
  const partOf = (raw: unknown): 'broker_pnl' | 'leaderboard' => {
    const o = raw as Record<string, unknown> | null, part = o && typeof o === 'object' && !Array.isArray(o) ? o.part : undefined;
    if (part !== 'broker_pnl' && part !== 'leaderboard' || Object.keys(o as object).length !== 1)
      throw refusal(400, 'invalid_request', 'Check the listed fields.', { fields: [{ field: 'part', problem: 'the body is {"part": "broker_pnl"} or {"part": "leaderboard"}' }] });
    return part;
  };

  /* ---- the computations ---------------------------------------------------------------------------------------- */
  const yieldTurn = () => new Promise<void>(r => setImmediate(r));
  async function computeAggregate(snap: Snapshot, ask: ReturnType<typeof aggregateAsk>): Promise<Record<string, unknown>> {
    const t0 = performance.now(), p = snap.presets.get(ask.period);
    const figures = p ? aggregate(snap, p, ask, new Scratch()) : [];
    const answer = aggregateAnswer({ as_of: snap.meta.as_of, calculated_at: snap.meta.calculated_at, period_start: p ? snap.S[p.a] : '' }, ask, figures);
    log('info', 'aggregate', { period: ask.period, investor: ask.investor, show: ask.show, brokers: ask.brokers.length, behaviour: ask.behaviour, rows: figures.length, ms: Math.round(performance.now() - t0) });
    return answer;
  }
  /** The sessions [a, b] of a Custom range (none: b < a); 400 custom_range_too_long before any work. */
  function rangeOf(snap: Snapshot, from: string, to: string): { a: number; b: number } {
    const S = snap.S;
    let a = S.findIndex(s => s >= from), b = S.length - 1;
    while (b >= 0 && S[b] > to) b--;
    if (a < 0 || b < a) return { a: 0, b: -1 };
    if (b - a + 1 > MAX_CUSTOM_SESSIONS) throw tooLong(from, to, b - a + 1, S[b - MAX_CUSTOM_SESSIONS + 1]);
    return { a, b };
  }
  async function computeCustom(snap: Snapshot, from: string, to: string, signal: Signal): Promise<Buffer> {
    const t0 = performance.now(), S = snap.S, { a, b } = rangeOf(snap, from, to);
    const sessions = S.slice(a, b + 1);
    // the days: the snapshot's memory, or old days read on demand (they may wait for storage)
    const old = new Map<number, DayView>();
    let oldRead = 0;
    if (sessions.length && a < snap.memFrom) {
      const files = [];
      for (let k = a; k <= Math.min(b, snap.memFrom - 1); k++) {
        const e = snap.dayEntries.get(S[k]);
        if (!e) throw refusal(503, 'broker_days_missing', `The broker data of ${S[k]} is not published as a file yet, so a Custom range over it cannot be computed. Fix: pick a range from ${S[snap.memFrom]} on, or try again after the publisher's next run (it fills the broker day files from 2025-01-02).`, { retry_after_s: 600 }, { 'retry-after': '600' });
        files.push(e);
      }
      const recs = await oldDays.get(files, () => signal.check());
      recs.forEach((r, i) => old.set(a + i, viewOf(r, snap.stocks)));
      oldRead = recs.length;
    }
    signal.check();
    const dayAt: DayAt = k => (k >= snap.memFrom ? snap.memory[k] : old.get(k)) as DayView;
    const parts: Buffer[] = [Buffer.from(customHead({ as_of: snap.meta.as_of, calculated_at: snap.meta.calculated_at, from, to, sessions }))];
    const stockRows: string[] = [], scr = new Scratch();
    let bytes = parts[0].byteLength, sides = 0, chunk: string[] = [], tick = performance.now();
    for (let j = 0; j < snap.stocks.length && sessions.length; j++) {
      const r = customStock(snap, j, a, b, dayAt, scr);
      for (const p of r.positions) {
        const row = customSideRow(S[a], snap.stocks[j], (r.A as Float64Array)[sessions.length], p);
        bytes += row.length + 1; sides++;
        if (bytes > MAX_CUSTOM_BYTES) throw tooLarge(from, to, sides - 1, sessions.length);
        chunk.push(row);
      }
      if (r.stock) { const row = customStockRow(r.stock); bytes += row.length + 1; stockRows.push(row) }
      if (performance.now() - tick > CHUNK_MS) {
        if (chunk.length) { parts.push(Buffer.from((parts.length > 1 ? ',' : '') + chunk.join(','))); chunk = [] }
        await yieldTurn(); signal.check(); tick = performance.now();
      }
    }
    if (chunk.length) parts.push(Buffer.from((parts.length > 1 ? ',' : '') + chunk.join(',')));
    if (bytes > MAX_CUSTOM_BYTES) throw tooLarge(from, to, sides, sessions.length);
    parts.push(Buffer.from(customMiddle + stockRows.join(',') + customTail(false)));
    const body = Buffer.concat(parts);
    log('info', 'custom', { from, to, sessions: sessions.length, sides, stocks: stockRows.length, old_days: oldRead, bytes: body.byteLength, ms: Math.round(performance.now() - t0) });
    return body;
  }

  /* ---- HTTP ------------------------------------------------------------------------------------------------------- */
  const keyHash = crypto.createHash('sha256').update(cfg.workerKey).digest();
  const keyOk = (v: string | string[] | undefined) => typeof v === 'string' && crypto.timingSafeEqual(crypto.createHash('sha256').update(v).digest(), keyHash);
  function send(res: http.ServerResponse, status: number, body: Buffer | Record<string, unknown>, headers: Record<string, string> = {}): number {
    const raw = Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body));
    res.writeHead(status, { 'content-type': 'application/json', 'content-length': String(raw.byteLength), 'cache-control': 'no-store', ...headers });
    res.end(raw);
    return raw.byteLength;
  }
  function lbNotReady(): Refused {
    if (leaderboard.phase === 'not_published')
      return refusal(404, 'leaderboard_not_published', 'The Leaderboard files are not published yet: terminal-publisher writes leaderboard-day (its mode leaderboard, or the daily run once its sources exist). Fix: wait for the next publication.');
    const why = leaderboard.lastError ? ` The last attempt failed: ${leaderboard.lastError.message}` : '';
    return refusal(503, 'leaderboard_not_ready', `The worker is still loading the Leaderboard's broker days (${leaderboard.phase}).${why} Fix: try again in ${NOT_READY_RETRY_S} s.`,
      { retry_after_s: NOT_READY_RETRY_S }, { 'retry-after': String(NOT_READY_RETRY_S) });
  }
  /** The answer's JSON without its closing brace (the `cached` tail is added per request), computed and written on the
      event loop: the scheduled work (its slot is held for this only). */
  async function computeLb(ls: LbSnap, route: 'lb_group' | 'lb_custom', ask: GroupRequest | LbCustomAsk): Promise<Buffer> {
    const t0 = performance.now();
    const answer = route === 'lb_group' ? groupAnswer(ls, ask as GroupRequest) : customAnswer(ls, ask as LbCustomAsk);
    const text = JSON.stringify(answer);
    log('info', route === 'lb_group' ? 'leaderboard_group' : 'leaderboard_custom', { key: answerKey(ask), bytes: text.length, ms: Math.round(performance.now() - t0) });
    return Buffer.from(text.slice(0, -1));
  }
  /** An answer's head packed once per answer (callers that joined share it), in the thread pool after its slot is free. */
  const packing = new Map<string, Promise<Packed>>();
  function packOnce(key: string, head: Promise<Buffer>, level: number): Promise<Packed> {
    let packed = packing.get(key);
    if (!packed) {
      packed = head.then(async h => {
        const t0 = performance.now(), p = await pack(h, level);
        log('info', 'packed', { bytes: h.byteLength, gzip: packedBytes(p), ms: Math.round(performance.now() - t0) });
        return p;
      });
      packing.set(key, packed);
      packed.finally(() => packing.delete(key)).catch(() => {});
    }
    return packed;
  }
  /** The packed answer of `key` (its kind first): a computation of it waiting or running is joined (shared: a caller
      that leaves stops it only when no other caller waits), one being packed is awaited, else `run` (the answer's head)
      is admitted by the scheduler and packed once after it (packOnce). */
  async function computed(key: string, kind: Kind, owner: string, run: (s: Signal) => Promise<Buffer>, res: http.ServerResponse,
    level: number): Promise<{ answer: Packed; joined: boolean; waited_ms: number }> {
    const pending = inflight.has(key) ? undefined : packing.get(key);
    if (pending) return { answer: await pending, joined: true, waited_ms: 0 };
    const job = shared(key, kind, owner, run, res);
    const answer = await packOnce(key, job.done as Promise<Buffer>, level);
    return { answer, joined: job.joined, waited_ms: Math.round(job.waited()) };
  }
  /** A packed answer with its `cached` tail: gzip to a caller that takes gzip, else inflated (a test, a curl). */
  function sendPacked(req: http.IncomingMessage, res: http.ServerResponse, p: Packed, tail: string): number {
    const gz = withTail(p, tail);
    return takesGzip(req.headers['accept-encoding']) ? send(res, 200, gz, { 'content-encoding': 'gzip', vary: 'accept-encoding' })
      : send(res, 200, zlib.gunzipSync(gz), { vary: 'accept-encoding' });
  }
  function notReady(): Refused {
    if (refresher.phase === 'not_published')
      return refusal(404, 'broker_pnl_not_refreshed', 'The Broker P&L files are not published yet: terminal-publisher writes them after a broker round (refresh_feature_09). Fix: wait for the next publication, or run the publisher in its mode broker_pnl.');
    const why = refresher.lastError ? ` The last attempt failed: ${refresher.lastError.message}` : '';
    return refusal(503, 'broker_pnl_not_ready', `The Broker P&L worker is still loading the publication (${refresher.phase}).${why} Fix: try again in ${NOT_READY_RETRY_S} s.`,
      { retry_after_s: NOT_READY_RETRY_S }, { 'retry-after': String(NOT_READY_RETRY_S) });
  }
  async function readBody(req: http.IncomingMessage): Promise<unknown> {
    const parts: Buffer[] = []; let n = 0, over = false;
    for await (const c of req) { n += (c as Buffer).byteLength; if (n > L.max_request_bytes) over = true; else parts.push(c as Buffer) }
    if (over) throw refusal(413, 'request_too_large', `The request body is larger than ${L.max_request_bytes} bytes (BROKER_PNL_MAX_REQUEST_BYTES). Fix: send the request alone, as edge-bff writes it (an aggregate names at most MAX_BROKERS, 240, broker-sides).`);
    try { return JSON.parse(Buffer.concat(parts).toString('utf8') || 'null') }
    catch { throw refusal(400, 'invalid_request', 'Check the listed fields.', { fields: [{ field: '', problem: 'the body is not JSON' }] }) }
  }
  /** One computation per key: a caller joins one already waiting or running. */
  function shared<T>(key: string, kind: Kind, owner: string, run: (s: Signal) => Promise<T>, res: http.ServerResponse): { done: Promise<T>; joined: boolean; waited: () => number } {
    const had = inflight.get(key);
    if (had) {
      had.callers++;
      res.once('close', () => { if (!res.writableFinished && --had.callers === 0) had.leave() });
      return { done: had.done as Promise<T>, joined: true, waited: () => 0 };
    }
    const ticket = scheduler.submit(kind, owner, run);
    const entry = { done: ticket.done, callers: 1, leave: () => ticket.leave() };
    inflight.set(key, entry);
    ticket.done.finally(() => inflight.delete(key)).catch(() => {});
    res.once('close', () => { if (!res.writableFinished && --entry.callers === 0) entry.leave() });
    return { done: ticket.done, joined: false, waited: ticket.waited };
  }

  const server = http.createServer(async (req, res) => {
    const t0 = performance.now(), path = (req.url ?? '/').split('?')[0];
    const line: Record<string, unknown> = { route: path, method: req.method };
    let status = 500, bytes = 0;
    try {
      if (path === '/health' && req.method === 'GET') {
        const s = snapshot();
        status = 200;
        bytes = send(res, 200, { ok: true, phase: refresher.phase, published_at: s?.finished_at ?? null, as_of: s?.meta.as_of ?? null, calculated_at: s?.meta.calculated_at ?? null,
          sessions: s?.S.length ?? 0, memory: s ? { from: s.S[s.memFrom], days: s.S.length - s.memFrom } : null, old_days: oldDays.size,
          presets: s ? Object.fromEntries([...s.presets].map(([k, p]) => [k, { from: s.S[p.a], sessions: p.W, stocks: p.stocks, sides: p.sides, holding: p.holding, ms: p.ms }])) : null,
          anomalies: s?.anomalies ?? null, last_error: refresher.lastError, load: scheduler.load,
          demand: { lazy, broker_pnl: { idle_s: refresher.demand.idleFor(), polling: refresher.demand.active() }, leaderboard: { idle_s: leaderboard.demand.idleFor(), polling: leaderboard.demand.active() } },
          caches: { aggregate: aggCache.size, aggregate_bytes: aggCache.bytes(packedBytes), custom: customCache.size, custom_bytes: customCache.bytes(packedBytes) },
          leaderboard: { phase: leaderboard.phase, published_at: leaderboard.held?.finished_at ?? null, as_of: leaderboard.held?.meta.broker_date ?? null,
            days: leaderboard.held?.dates.length ?? 0, from: leaderboard.held?.dates[0] ?? null, bytes: leaderboard.held ? lbSnapshotBytes(leaderboard.held) : 0,
            cache: lbCache.size, cache_bytes: lbCache.bytes(packedBytes), last_error: leaderboard.lastError },
          rss: process.memoryUsage().rss, memory: memoryOf() });
        return;
      }
      if (path === '/ready' && req.method === 'GET') {
        // UD203: a part that loads on demand holds nothing at start, so the healthcheck waits only for the server
        status = lazy || snapshot() ? 200 : 503;
        bytes = send(res, status, status === 200 ? { ready: true, broker_pnl: refresher.phase, leaderboard: leaderboard.phase } : { ready: false, retry_after_seconds: NOT_READY_RETRY_S, phase: refresher.phase },
          status === 200 ? {} : { 'retry-after': String(NOT_READY_RETRY_S) });
        return;
      }
      const route = path === '/v1/aggregate' ? 'aggregate' : path === '/v1/custom' ? 'custom'
        : path === '/v1/leaderboard/group' ? 'lb_group' : path === '/v1/leaderboard/custom' ? 'lb_custom' : path === '/v1/warm' ? 'warm' : null;
      if (!route) throw refusal(404, 'not_found', `No route ${path}. Fix: ask POST /v1/aggregate, /v1/custom, /v1/leaderboard/group, /v1/leaderboard/custom or /v1/warm (CONTRACT.md section 2).`);
      if (!keyOk(req.headers[KEY_HEADER])) { for await (const _ of req) { /* drain */ } throw refusal(401, 'worker_key_rejected', `A valid ${KEY_HEADER} header is required. Fix: send the value of BROKER_PNL_WORKER_KEY (edge-bff reads it by reference).`) }
      if (req.method !== 'POST') throw refusal(405, 'method_not_allowed', `${path} takes POST. Fix: send the question as a POST with a JSON body.`);
      const tag = req.headers[OWNER_HEADER];
      if (tag !== undefined && !(typeof tag === 'string' && OWNER.test(tag)))
        throw refusal(400, 'invalid_request', 'Check the listed fields.', { fields: [{ field: OWNER_HEADER, problem: 'the owner tag is 16 lowercase hex characters' }] });
      const owner = (tag as string | undefined) ?? '-';
      const body = await readBody(req);
      if (route === 'warm') {
        const part = partOf(body), r = part === 'broker_pnl' ? refresher : leaderboard;
        r.touch();
        line.part = part;
        status = 200; bytes = send(res, 200, { part, phase: r.phase, ready: !!r.held });
        return;
      }
      if (route === 'lb_group' || route === 'lb_custom') {
        const ask = route === 'lb_group' ? groupAsk(body) : lbCustomAsk(body);
        leaderboard.touch();
        const ls = leaderboard.held;
        if (!ls) throw lbNotReady();
        if (route === 'lb_custom') lbRange(ls, (ask as LbCustomAsk).from, (ask as LbCustomAsk).to);   // refused before it waits
        const key = `${ls.sid} ${route} ${answerKey(ask)}`, hit = lbCache.get(key);
        line.cached = !!hit;
        if (hit) { status = 200; bytes = sendPacked(req, res, hit, tailOf(true)); return }
        const { answer, ...how } = await computed(`lb ${key}`, 'aggregate', owner, () => computeLb(ls, route, ask), res, LB_GZIP_LEVEL);
        if (leaderboard.held?.sid === ls.sid) lbCache.set(key, answer);
        Object.assign(line, how);
        status = 200; bytes = sendPacked(req, res, answer, tailOf(false));
        return;
      }
      if (route === 'aggregate') {
        const ask = aggregateAsk(body);
        refresher.touch();
        const snap = snapshot();
        if (!snap) throw notReady();
        const key = `${snap.sid} ${ask.key}`, hit = aggCache.get(key);
        line.cached = !!hit;
        if (hit) { status = 200; bytes = sendPacked(req, res, hit, tailOf(true)); return }
        // the answer written once without its closing brace (`cached` is its tail), packed once
        const { answer, ...how } = await computed(`aggregate ${key}`, 'aggregate', owner,
          async () => Buffer.from(JSON.stringify(await computeAggregate(snap, ask)).slice(0, -1)), res, LB_GZIP_LEVEL);
        if (snapshot()?.sid === snap.sid) aggCache.set(key, answer);           // not an answer of a snapshot swapped meanwhile
        Object.assign(line, how);
        status = 200; bytes = sendPacked(req, res, answer, tailOf(false));
        return;
      }
      const { from, to } = customAsk(body);
      refresher.touch();
      const snap = snapshot();
      if (!snap) throw notReady();
      rangeOf(snap, from, to);                                     // a range too long is refused before it waits
      const key = `${snap.sid} ${from} ${to}`, hit = customCache.get(key);
      line.cached = !!hit;
      if (hit) { status = 200; bytes = sendPacked(req, res, hit, customTail(true)); return }
      // the body without its `cached` tail, packed once (a Custom answer is tens of MB: never compressed per request)
      const { answer, ...how } = await computed(`custom ${key}`, 'custom', owner, async sig => {
        const b = await computeCustom(snap, from, to, sig);
        return b.subarray(0, b.byteLength - customTail(false).length);
      }, res, CUSTOM_GZIP_LEVEL);
      if (snapshot()?.sid === snap.sid) customCache.set(key, answer);
      Object.assign(line, how);
      status = 200; bytes = sendPacked(req, res, answer, customTail(false));
    } catch (e) {
      if (e instanceof Stopped && e.reason === 'gone') { status = 499; if (!res.headersSent) res.destroy(); return }
      if (e instanceof Refused) { status = e.r.status; if (!res.headersSent && !res.destroyed) bytes = send(res, status, e.r.body, e.r.headers ?? {}); line.error = e.r.body.error; return }
      log('error', 'request_failed', { route: path, ...errorFields(e, true) });
      status = 500;
      if (!res.headersSent && !res.destroyed) bytes = send(res, 500, { error: 'internal_error', message: 'The worker failed; the error is in its log.' });
    } finally {
      if (path !== '/health' && path !== '/ready') log('info', 'http', { ...line, status, bytes, ms: Math.round(performance.now() - t0) });
    }
  });
  server.keepAliveTimeout = 65_000;
  if (d.refresh !== false) { refresher.start(); leaderboard.start() }
  return { server, refresher, leaderboard, scheduler, oldDays, snapshot, close: () => { clearInterval(sweeper); refresher.stop(); leaderboard.stop(); return new Promise(r => server.close(() => r())) } };
}

export function main(): void {
  let config: Config;
  try { config = loadConfig() }
  catch (e) { log('error', 'config_invalid', { message: (e as Error).message }); process.exit(1) }
  log('info', 'start', { config: describeConfig(config), node: process.version });
  const w = createWorker({ config });
  w.server.listen(config.port, () => log('info', 'listening', { port: config.port }));
  const stop = () => { log('info', 'stopping', {}); void w.close().then(() => process.exit(0)) };
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
