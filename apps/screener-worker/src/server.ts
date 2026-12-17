/* The screener-worker's private HTTP API (report API CONTRACT 8.11; TARGET ARCHITECTURE 6.4-6.7, 6.16;
   MULTI-USER SCALE AND COST 6d.2-6d.6). edge-bff (app/screener.py ScreenerWorker) is its only caller, on the private
   network; the browser never reaches it.

   GET  /health        no key: {ok, versions, published_at, snapshot_age_seconds, refresh} (contract.ts WorkerHealth;
                       refresh 'loading' before the first snapshot, 'refreshing' while one is built, else the latest
                       publication's outcome)
   GET  /ready         no key (a Railway healthcheck sends no header): 200 {ready: true} only with a loaded snapshot,
                       else 503 SCREENER_NOT_READY with Retry-After
   every other route needs x-screener-worker-key (else 401 UNAUTHORIZED) and reads x-screener-owner (16 hex; the
   owner's lane; absent = one shared lane '-'):
   GET  /v1/catalog    the publication's catalog (catalog.ts), ETag; If-None-Match -> 304
   GET  /v1/universe   every listed stock's attributes and remarks, ETag
   POST /v1/run        RunRequest -> RunResponse (gzip); POST /v1/preview PreviewRequest -> PreviewResponse (gzip);
   POST /v1/counts     CountsRequest -> CountsResponse (gzip); POST /v1/validate {schema_version, definition} ->
                       {valid, definition_hash, normalized, versions}
   Versions (6d.4): data_version pins run, counts and preview to a snapshot: the current one, or the previous one for
   SCREENER_PREVIOUS_GRACE_S after a swap; a version older than both answers 409 DATA_VERSION_CHANGED; one the replica
   has not loaded yet (terminal-api names a newer publication) 409 DATA_VERSION_PENDING, which edge-bff retries.
   No snapshot: 503 SCREENER_NOT_READY with Retry-After while the first one loads; 424 DATA_INTEGRITY or
   DATA_UNAVAILABLE when the latest publication failed and none is held (8.8).
   Admission of a computing request (pool.ts header): result cache hit at once; else the per-request compute budget
   (422 compute_budget), the owner's budget (P33, 422 owner_cpu_budget), the queue (409 BUSY), the owner's lane.
   Answers are written once the request body is read to its end (the connection stays usable for edge-bff's pool); a
   caller that leaves before its answer cancels its work (8.11). Logs: one `http` line per request and one `run`,
   `preview` or `counts` line that explains it (6.16): stages with tickers in and out and ms, conditions with their
   source and the tickers evaluated, pruned, cache hits, queue, busy and total ms, payload bytes.
   EXEC-MULTI-TIMEFRAME F3 (the user's go 2026-12-07): the publication's intraday files (`intraday-{tf}`, its xsection
   index) are the timeframes a definition may name (catalog.timeframes, ValidateContext.timeframes). A run, preview or
   counts request that reads one holds its frame (frames.ts FrameStore: loaded on its first use, at most three kept,
   UD177, UD178 A) from after the cache lookup to its thread's answer; the result and counts keys and the answer's
   versions.timeframe_data name the files it read. A frame still loading after FRAME_WAIT_MS answers 503
   SCREENER_NOT_READY with Retry-After. A frame is built on a builder thread behind the refresh's own build
   (BuilderLock). EXEC-CHART-PATTERNS F3: Pattern Scan's routes (patternRoute below; patterns.ts). */
import '@edge-lab';                         // the lab formulas' one registration point (loader/resolve.mjs, 3f TR-2)
import crypto from 'node:crypto';
import http from 'node:http';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';
import type { Availability, CatalogPreset, CatalogTimeframe, Definition, Grouping } from '../../edge-bff/screener/src/core/contract.ts';
import { TICKER, WORKER_KEY_HEADER, WORKER_OWNER_HEADER, WORKER_OWNER_TAG } from '../../edge-bff/screener/src/core/contract.ts';
import { METRICS_CATALOG } from '../../edge-bff/screener/src/core/catalog.ts';
import type { MetricsCatalog, PresetDefinition } from '../../edge-bff/screener/src/core/catalog.ts';
import { tailLength } from '../../edge-bff/screener/src/core/metrics.ts';
import type { TickerBars } from '../../edge-bff/screener/src/core/metrics.ts';
import type { CostTracker } from '../../edge-bff/screener/src/core/plan.ts';
import { presetAvailability, presetDefinitions } from '../../edge-bff/screener/src/core/validate.ts';
import type { ValidateContext } from '../../edge-bff/screener/src/core/validate.ts';
import { ScreenerError } from '../../edge-bff/screener/src/core/errors.ts';
import { DataError } from '../../edge-bff/backtest/src/core/datafile.ts';
import { TerminalClient } from '../../backtest-worker/src/terminal.ts';
import type { TickerReference } from '../../backtest-worker/src/terminal.ts';
import { catalogDoc, metricAvailability, universeDoc } from './catalog.ts';
import type { Doc } from './catalog.ts';
/** EXEC-MCAP check D-02: the files a snapshot read, less the optional ones its build refused (their metrics stay unavailable) */
const usableFiles = (files: Readonly<Record<string, unknown>>, desc: { unusable?: string[] }): string[] => Object.keys(files).filter(n => !desc.unusable?.includes(n));
import { cacheShare, describeConfig, loadConfig } from './config.ts';
import type { Config, Limits } from './config.ts';
/** The worker's limits for one request: its own lowered to the plan's, with the plan-only max_timeframes (run.ts). */
type PlanLimits = Limits & { max_timeframes?: number };
import { HttpError, fromSerial, refuse, toApiError } from './errors.ts';
import { REPLICA, errorFields, log } from './log.ts';
import { OwnerBudget, Pool, SYSTEM, TaskFailed, ThreadStopped } from './pool.ts';
import type { ComputeThread } from './pool.ts';
import type { PreviewOutcome, PreviewTask } from './preview.ts';
import { Refresher, TerminalApi } from './refresh.ts';
import type { Held, RefreshHost } from './refresh.ts';
import { tfMinutes } from '../../edge-bff/backtest/src/core/timekey.ts';
import { countsAnswer, countsEnvelope, definitionTimeframes, effectiveLimits, estimateCost, forAllow, gate, gateSent, newCostTracker, normalize, presetItems, previewEnvelope, resultKey, runEnvelope, validateEnvelope } from './run.ts';
import type { Allow } from './run.ts';
import type { CountsEntryOut, CountsTask, Envelope, Estimate, FrameCost, RunOptionsN, RunOutcome, RunTask } from './run.ts';
import { BuilderLock, FrameStore, catalogTimeframes, frameId, frameKey, intradayIndex } from './frames.ts';
import type { FrameHost, FrameSource, Lease, StoreOptions } from './frames.ts';
import { frameFile } from './intraday.ts';
import type { FrameDesc } from './intraday.ts';
import { flowContextOf, groupingsOf, materialize, referenceHash } from './snapshot.ts';
import type { BuildStats, IndexEntry, SnapshotDesc, SnapshotReference, TickerEntry } from './snapshot.ts';
import type { BuildTask } from './thread.ts';
import { BAR_KEY, PATTERN_TFS, PatternScans, chartBars, patternRequest, refuseUnserved, type PatternAnswer, type PatternTf } from './patterns.ts';
import { ENGINE_VERSION, REGISTRY_VERSION, SCREENER_REGISTRY_VERSION, checkStartup } from './version.ts';

export const LOADING_RETRY_SECONDS = 5;      // Retry-After while the first snapshot loads (a hint, not a limit)
export const PENDING_CHECK_MS = 5_000;       // an unknown data_version re-reads /state at most this often
const GZIP_MIN_BYTES = 1024;
const NO_OPTIONS: RunOptionsN = { exhaustive: false, explain: false };

/** One snapshot as the HTTP thread holds it. */
export interface Snap {
  sid: string; desc: SnapshotDesc; price_data: string; finished_at: string; files: Record<string, string>; refHash: string;
  vctx: ValidateContext; pinned: Set<string>; position: Map<string, number>; index: TickerBars;
  groupings: Grouping[]; availability: Map<string, { availability: Availability; reason: string | null }>;
  presets: CatalogPreset[]; catalog: Doc; universe: Doc; expiresAt: number | null;
  brokerMissing: number;             // P4: days of the publication's broker window this snapshot could not load (yet)
  /** EXEC-MULTI-TIMEFRAME F3: the intraday files of the publication it serves (timeframe -> index entry; frames.ts
      intradayIndex) and catalog.timeframes; both follow the publication (an advance updates them) */
  intraday: Record<string, IndexEntry>; timeframes: CatalogTimeframe[];
}

/* ---- the main thread's half of the engine (the worker's tests replace it; production uses run.ts and the core) ---- */
export interface Engine {
  normalize(definition: unknown, snap: Snap, field?: string): Promise<{ normalized: Definition; hash: string }>;
  estimate(def: Definition, snap: Snap, only?: string, frames?: ReadonlyMap<string, FrameCost>): Estimate;
  observe(list: RunOutcome['observe']): void;
  validateContext(desc: SnapshotDesc, groupings: Grouping[], metrics: MetricsCatalog, availability: Snap['availability'], timeframes?: readonly string[]): ValidateContext;
}
export function coreEngine(cfg: Config): Engine {
  const tracker: CostTracker = newCostTracker();
  const env = { capBudgetMs: cfg.limits.cap_budget_ms, withinMax: cfg.limits.within_max };
  return {
    normalize: (definition, snap, field) => normalize(definition, snap.vctx, field),
    estimate: (def, snap, only, frames) => estimateCost(def, snap, tracker, env, only, frames),
    // QA unit B, QA4: every observation of a cost signature, its time shared among its kernels by their predicted cost
    observe(list) { for (const o of list) tracker.observeShared(o.units.map((u, k) => ({ ...u, bars: o.bars[k] })), o.ms) },
    validateContext: (desc, groupings, metrics, availability, timeframes = []) => ({
      limits: { max_conditions: cfg.limits.max_conditions, max_metric_filters: cfg.limits.max_metric_filters, within_max: cfg.limits.within_max },
      capBudgetMs: cfg.limits.cap_budget_ms, tickers: new Set(desc.rows.map(r => r.ticker)), groupings, metrics, availability,
      flow: flowContextOf(desc),                 // P5a: the loaded broker window (K1 depth, availability, anchors)
      stockLists: desc.stockLists,               // EXEC-SCREENER-STOCK-LISTS: the codes an index or group filter may name
      timeframes,                                // EXEC-MULTI-TIMEFRAME F3: the intraday timeframes the publication serves
    }),
  };
}

/* ---- the result cache (8.10; 6d.2: keyed by the publication, versions and definition, nothing of the owner) ----- */
interface Cached { sid: string; gzip: Uint8Array; etag: string; bytes: number; pinned: boolean }
export class ResultCache {
  private map = new Map<string, Cached>(); private lru = 0; private budget: number;
  hits = 0; misses = 0;
  constructor(budget: number) { this.budget = budget }
  get(key: string): Cached | undefined {
    const e = this.map.get(key);
    if (!e) { this.misses++; return undefined }
    this.hits++;
    if (!e.pinned) { this.map.delete(key); this.map.set(key, e) }
    return e;
  }
  /** pinned: the publication's own results (the presets), never evicted, dropped with their snapshot. */
  set(key: string, sid: string, gzip: Uint8Array, etag: string, pinned = false): void {
    const bytes = gzip.byteLength + key.length + 64;
    if (!pinned && bytes > this.budget) return;
    this.delete(key);
    this.map.set(key, { sid, gzip, etag, bytes, pinned });
    if (!pinned) {
      this.lru += bytes;
      for (const [k, e] of this.map) { if (this.lru <= this.budget) break; if (!e.pinned) { this.map.delete(k); this.lru -= e.bytes } }
    }
  }
  delete(key: string): void { const e = this.map.get(key); if (e) { this.map.delete(key); if (!e.pinned) this.lru -= e.bytes } }
  dropSnapshot(sid: string): void { for (const [k, e] of [...this.map]) if (e.sid === sid) this.delete(k) }
  get size(): { entries: number; lru_bytes: number } { return { entries: this.map.size, lru_bytes: this.lru } }
}

/* ---- the counts cache: match and near counts by (snapshot, definition hash), for runs and counts requests ------- */
/** Entries the counts cache keeps besides the pinned ones (least recently used out): one per distinct definition
    computed on a snapshot, about 360 bytes each (its key and counts), so about 18 MB at most. Without a bound it grew
    with every distinct definition until the next publication (performance review 2026-10-29). */
export const COUNTS_KEEP = 50_000;
interface Counted { match_count: number; near_count: number; sid: string; pinned: boolean }
export class CountsCache {
  private map = new Map<string, Counted>(); private lru = 0; private max: number;
  constructor(max = COUNTS_KEEP) { this.max = max }
  get(key: string): Counted | undefined {
    const e = this.map.get(key);
    if (e && !e.pinned) { this.map.delete(key); this.map.set(key, e) }
    return e;
  }
  /** pinned: the presets' counts (with their pinned results), never evicted, dropped with their snapshot. */
  set(key: string, v: { match_count: number; near_count: number; sid: string }, pinned = false): void {
    this.delete(key);
    this.map.set(key, { match_count: v.match_count, near_count: v.near_count, sid: v.sid, pinned });
    if (pinned) return;
    this.lru++;
    for (const [k, e] of this.map) { if (this.lru <= this.max) break; if (!e.pinned) { this.map.delete(k); this.lru-- } }
  }
  delete(key: string): void { const e = this.map.get(key); if (e) { this.map.delete(key); if (!e.pinned) this.lru-- } }
  dropSnapshot(sid: string): void { for (const [k, e] of [...this.map]) if (e.sid === sid) this.delete(k) }
  get size(): number { return this.map.size }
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
function sendDoc(req: http.IncomingMessage, res: http.ServerResponse, d: Doc): void {
  const inm = String(req.headers['if-none-match'] ?? '');
  if (inm && inm.split(',').some(t => { const x = t.trim(); return x === '*' || x.replace(/^W\//, '') === d.etag })) { res.writeHead(304, { etag: d.etag, 'cache-control': 'no-store' }); res.end(); return }
  if (acceptsGzip(req) && d.json.byteLength >= GZIP_MIN_BYTES) { res.writeHead(200, { 'content-type': 'application/json', 'content-encoding': 'gzip', 'content-length': String(d.gzip.byteLength), etag: d.etag, 'cache-control': 'no-store' }); res.end(d.gzip); return }
  res.writeHead(200, { 'content-type': 'application/json', 'content-length': String(d.json.byteLength), etag: d.etag, 'cache-control': 'no-store' });
  res.end(d.json);
}
function parseJson(body: Buffer | null): unknown {
  const text = body ? body.toString('utf8') : '';
  try { return text ? JSON.parse(text) : null } catch { throw refuse('INVALID_INPUT', 'The request body is not JSON.', 'body') }
}
/** compute_budget's refusal (the gate rule: the catalog's limit entry states it before, its example_refused names how to
    pass): the costliest condition by its number in the definition (details.costliest keeps its id, which the page
    words as the card), how to pass and a right and a wrong example. A flow condition's cost grows with the broker rows
    of the stocks it reads and, anchored, with its anchor (run.ts costUnits). */
const budgetRefusal = (what: string, e: Estimate, max: number, def: Definition) => {
  const at = e.costliest ? def.conditions.findIndex(c => c.id === e.costliest) : -1;
  return refuse('LIMIT_EXCEEDED',
    `This ${what} is predicted to need ${e.needed_ms} ms of compute, above the ${max} ms budget${at >= 0 ? `; the costliest is condition ${at + 1}` : ''}. To pass, use default parameters, fewer custom or flow conditions, shorter lengths, windows or anchors, or a narrower universe (right: one flow condition at its default window on the whole market; wrong: five anchored flow conditions at an anchor of 40 sessions on the whole market).`,
    undefined, { limit: 'compute_budget', allowed: max, needed: e.needed_ms, ...(e.costliest ? { costliest: e.costliest } : {}) });
};

export interface AppOptions {
  engine?: Engine;                       // tests
  metrics?: MetricsCatalog; presets?: PresetDefinition[];
  pollMs?: number;
  idlePollS?: number;                    // EXEC-U4-WORKERS: overrides SCREENER_IDLE_POLL_S (tests)
  now?: () => number;
  frames?: StoreOptions;                 // EXEC-MULTI-TIMEFRAME F3: the frame store's held, idle and wait (tests)
  patterns?: { slots?: number; chunk?: number };   // EXEC-CHART-PATTERNS F3: chunk slots and stocks per chunk (tests)
}
export interface WorkerApp {
  server: http.Server; pool: Pool; refresher: Refresher; results: ResultCache; budget: OwnerBudget; frames: FrameStore; patterns: PatternScans;
  state(): { current: Snap | null; previous: Snap | null; outcome: string };
  listen(port?: number, host?: string): Promise<number>;
  start(): void;
  close(): Promise<void>;
}

export function createApp(cfg: Config, opts: AppOptions = {}): WorkerApp {
  const engine = opts.engine ?? coreEngine(cfg);
  const metrics = opts.metrics ?? METRICS_CATALOG;
  const presetDefs: PresetDefinition[] = [...(opts.presets ?? presetDefinitions())];
  const now = opts.now ?? Date.now;
  const L = cfg.limits, TAIL = tailLength(L.within_max);
  const env = { capBudgetMs: L.cap_budget_ms, withinMax: L.within_max, maxResponseBytes: L.max_response_bytes };
  const { fetch: _f, log: _l, ...terminal } = cfg.terminal;
  const script = new URL('./thread.ts', import.meta.url);
  const budget = new OwnerBudget(L.owner_cpu_ms, now);
  const pool = new Pool({ threads: cfg.threads, queue: L.queue, ownerInflight: L.owner_inflight, quantumMs: L.max_cpu_ms / 4, script, data: { env, terminal: null }, budget, heapMb: cfg.threadHeapMb });
  const results = new ResultCache(cacheShare(cfg));
  const counts = new CountsCache();
  const key = Buffer.from(cfg.workerKey);
  const engineVersions = { screener_engine: ENGINE_VERSION, registry: REGISTRY_VERSION, screener_registry: SCREENER_REGISTRY_VERSION };
  const client = new TerminalClient({ ...cfg.terminal, log: (event, fields) => log('info', event, { thread: 'http', ...fields }) });
  const api = new TerminalApi({ url: cfg.terminal.url, proxyKey: cfg.terminal.proxyKey, retries: cfg.terminal.retries, retryBaseMs: cfg.terminal.retryBaseMs,
    timeoutMs: cfg.terminal.timeoutMs, maxBytes: cfg.terminal.maxFileBytes, concurrency: cfg.terminal.concurrency });

  let current: Snap | null = null, previous: Snap | null = null;
  let outcome: 'ready' | 'failed_keeping_previous' | 'failed' | 'loading' = 'loading';
  let failure: DataError | null = null;
  const retired = new Set<string>();             // price_data of snapshots dropped: older than any held (CHANGED)
  let graceTimer: NodeJS.Timeout | null = null;
  const countsKey = (s: Snap, hash: string, frameIds?: Record<string, string>) => resultKey(s.desc, hash, NO_OPTIONS, 'counts', frameIds);

  /* ---- the intraday frames (EXEC-MULTI-TIMEFRAME F3; frames.ts) ------------------------------------------------- */
  const builderLock = new BuilderLock();
  let buildRelease: (() => void) | null = null;
  const releaseBuild = () => { const r = buildRelease; buildRelease = null; r?.() };
  /** A frame's file granted by terminal-api for this publication (the same rules as the refresh's rule 4: the file the
      index names, by sha256 and size, on the bucket origin; a skewed answer is asked again, then the request is told
      to retry). */
  async function grantFrame(tf: string, name: string, e: IndexEntry): Promise<string> {
    for (let attempt = 0; ; attempt++) {
      const g = await api.xsection([name]);
      const f = g.files.find(x => x.name === name);
      if (f && f.sha256 === e.sha256 && f.bytes === e.bytes) {
        if (!refresher.fileOrigin(f.url)) throw new DataError('DATA_INTEGRITY', `terminal-api /xsection answered a URL for ${name} that is not on the bucket origin (SCREENER_FILE_ORIGIN).`, name);
        return f.url;
      }
      log('warn', 'frame_grant_skew', { name, attempt: attempt + 1, xsection_finished_at: g.finished_at });
      if (attempt >= api.retries) throw refuse('SCREENER_NOT_READY', `The ${tf} bars of this publication are not served yet; retry in ${LOADING_RETRY_SECONDS} s.`, undefined, { retry_after_seconds: LOADING_RETRY_SECONDS, timeframes: [tf] });
      await new Promise(r => setTimeout(r, api.retryBaseMs * 2 ** attempt));
    }
  }
  const frameHost: FrameHost = {
    async load(src) {
      const name = frameFile(src.tf), e = src.entry;
      if (e.bytes > L.max_file_bytes)
        throw new DataError('DATA_INTEGRITY', `The ${name} file has ${e.bytes} bytes; SCREENER_MAX_FILE_BYTES allows ${L.max_file_bytes}.`, name, { limit: 'file_bytes', allowed: L.max_file_bytes, needed: e.bytes });
      return builderLock.run(async () => {
        const t0 = performance.now();
        const url = await refresher.isCached(e) ? '' : await grantFrame(src.tf, name, e);
        const b = pool.builder(`builder-${src.tf}`, { role: 'builder', env, terminal });
        try {
          const { done } = await b.run({ kind: 'frame', name, file: { url, sha256: e.sha256, bytes: e.bytes }, through: src.through, known: [...src.known] });
          const out = await onBuilder(() => done) as { desc: FrameDesc; cached: boolean; download_ms: number; build_ms: number };
          log('info', 'frame_built', { timeframe: src.tf, cached: out.cached, granted: !!url, download_ms: out.download_ms, build_ms: out.build_ms, ms: Math.round(performance.now() - t0) });
          return out.desc;
        } finally { await b.kill() }
      });
    },
    install: async (key, desc) => { await pool.installFrame(key, desc, ENGINE_VERSION) },
    drop: key => pool.drop(key),
  };
  const frames = new FrameStore(frameHost, opts.frames);
  /** The frames a request reads on snapshot s: each timeframe of `tfs` the publication serves, read through E (one it
      does not serve is left to the core, which refuses it METRIC_UNAVAILABLE naming the field). */
  const sourcesOf = (s: Snap, tfs: readonly string[]): FrameSource[] =>
    tfs.flatMap(tf => s.intraday[tf] ? [{ tf, entry: s.intraday[tf], through: s.desc.data.evaluation_date, known: s.desc.tickers }] : []);
  const idsOf = (src: readonly FrameSource[]): Record<string, string> => Object.fromEntries(src.map(x => [x.tf, frameId(x)]));
  const keysOf = (lease: Lease): Record<string, string> | undefined => lease.frames.size ? Object.fromEntries([...lease.frames].map(([tf, f]) => [tf, f.key])) : undefined;
  /** versions with timeframe_data (the files read, timeframe -> sha256) when any; a daily answer's are as they were */
  const versionsOf = (s: Snap, src: readonly FrameSource[]) => src.length ? { ...s.desc.versions, timeframe_data: Object.fromEntries(src.map(x => [x.tf, x.entry.sha256])) } : { ...s.desc.versions };
  // EXEC-CHART-PATTERNS F3: Pattern Scan (patterns.ts): chunks in the system lane (a scan is shared), SCREENER_THREADS - 1 at once
  const patterns = new PatternScans({ slots: opts.patterns?.slots ?? Math.max(1, cfg.threads - 1), chunk: opts.patterns?.chunk, acquire: src => frames.acquire(src),
    submit: (task, cost, deadlineAt) => pool.submit({ owner: SYSTEM, kind: 'system', page: null, order: null, cost, deadlineAt, task }) });
  /** A publication change: the frames neither held snapshot reads any more go (frames.ts prune). */
  function pruneFrames(): void {
    const wanted = new Set<string>();
    for (const s of [current, previous]) if (s) for (const [tf, entry] of Object.entries(s.intraday)) wanted.add(frameKey({ tf, entry, through: s.desc.data.evaluation_date }));
    frames.prune(wanted);
  }
  /** The publication's intraday files and catalog.timeframes of a snapshot, from a state (a swap or an advance). */
  function servedOf(st: { xsection: Record<string, IndexEntry> | null; intraday?: Record<string, { through: string | null; bars_per_year: number | null; window_bars: number | null }> | null }, E: string): { intraday: Record<string, IndexEntry>; timeframes: CatalogTimeframe[] } {
    const x = intradayIndex(st.xsection, L.max_file_bytes);
    if (x.over.length) log('warn', 'intraday_over_cap', { timeframes: x.over, max_file_bytes: L.max_file_bytes });
    return { intraday: x.served, timeframes: catalogTimeframes(x.served, st.intraday ?? null, E) };
  }

  /* ---- the refresh host (refresh.ts drives it) ------------------------------------------------------------------ */
  /** A builder thread's failure as the error it was: a file or snapshot problem is the DataError the refresh classifies
      (DATA_INTEGRITY keeps the previous snapshot and is reported as such; anything else is DATA_UNAVAILABLE). */
  const builderError = (e: unknown): unknown => {
    if (!(e instanceof TaskFailed)) return e;
    const x = e.serial.error;
    if (x.code === 'DATA_INTEGRITY' || x.code === 'DATA_UNAVAILABLE' || x.code === 'DATA_MISSING') return new DataError(x.code, x.message ?? x.code, x.field, x.details);
    return fromSerial(e.serial);
  };
  const onBuilder = async <T>(work: () => Promise<T>): Promise<T> => { try { return await work() } catch (e) { throw builderError(e) } };
  let builder: ComputeThread | null = null, staged: { desc: SnapshotDesc; entries: TickerEntry[]; stats: BuildStats; ref: SnapshotReference } | null = null;
  const lruBytes = cacheShare(cfg);
  const host: RefreshHost = {
    held: (): Held | null => current && { finished_at: current.finished_at, files: current.files, refHash: current.refHash, price_data: current.price_data,
      broker: Object.fromEntries(current.desc.broker.days.map(d => [d.name, { sha256: d.sha256, dropped: d.dropped.length }])), brokerMissing: current.brokerMissing },
    async build(input) {
      releaseBuild();
      buildRelease = await builderLock.acquire();         // F3: never beside a frame's build (frames.ts BuilderLock)
      builder = pool.builder('builder', { role: 'builder', env, terminal });
      // P4: the days to carry come out of the held snapshot's store (shared columns, nothing copied)
      const broker = { ...input.broker, from: input.broker.carry.length ? current?.desc.broker ?? null : null };
      const task: BuildTask = { kind: 'build', files: input.files, broker, ref: input.ref, state: input.state, engine: engineVersions, tailLength: TAIL, presets: presetDefs };
      const { done } = await builder.run(task);
      const out = await onBuilder(() => done) as { desc: SnapshotDesc; entries: TickerEntry[]; stats: BuildStats; download_ms: number; decode_ms: number; download_bytes: number };
      staged = { desc: out.desc, entries: out.entries, stats: out.stats, ref: input.ref };
      const st = out.stats;
      return { entries: out.entries, stats: { download_ms: out.download_ms, decode_ms: out.decode_ms, downloaded_bytes: out.download_bytes, tickers: st.tickers, stocks: st.stocks,
        bars: st.bars, dropped_rows: st.dropped, no_price: st.no_price, actions: st.actions, pinned_series: st.series,
        pinned_skipped: st.skipped.length, pinned_skipped_first: st.skipped.slice(0, 3), broker_days: { ...st.broker }, market_cap: st.market_cap, unusable: st.unusable } };   // EXEC-MCAP M5-4, check D-02
    },
    async complete(input) {
      if (!staged || !builder) throw new Error('complete: nothing staged');
      const { desc, ref } = staged, b = builder, fields: Record<string, unknown> = { data_version: desc.versions.price_data, orphans: 0 };
      // pre-warm: the builder alone while a snapshot serves; at a cold start the compute threads with it (6d.4)
      const t0 = performance.now();
      const workers: ComputeThread[] = current ? [b] : [b, ...pool.threads];
      const T = desc.tickers.length, size = Math.max(1, Math.ceil(T / (workers.length * 4))), chunks: [number, number][] = [];
      for (let a = 0; a < T; a += size) chunks.push([a, Math.min(T, a + size)]);
      await Promise.all(workers.map(async w => {
        for (let c = chunks.shift(); c; c = chunks.shift()) { const { done } = await w.run({ kind: 'prewarm', desc, from: c[0], to: c[1] }); await onBuilder(() => done) }
      }));
      fields.defaults_ms = Math.round(performance.now() - t0);
      const { done } = await b.run({ kind: 'digest', desc });
      desc.digest = ((await done) as { digest: string }).digest;
      fields.snapshot_digest = desc.digest;
      await b.kill(); builder = null;
      releaseBuild();
      // install everywhere (all-or-nothing), then the HTTP thread's view, the presets and the documents, then the swap
      const ti = performance.now();
      await pool.install(desc.sid, desc, lruBytes);
      fields.install_ms = Math.round(performance.now() - ti);
      try {
        const groupings = groupingsOf(ref), availability = metricAvailability(metrics, input.state.xsection, usableFiles(input.files, desc), flowContextOf(desc));
        const served = servedOf(input.state, desc.data.evaluation_date);
        const snap: Snap = {
          sid: desc.sid, desc, price_data: desc.versions.price_data, finished_at: input.state.finished_at, files: input.files, refHash: referenceHash(ref),
          vctx: engine.validateContext(desc, groupings, metrics, availability, Object.keys(served.intraday)), pinned: new Set(desc.series.map(s => s.key)),
          position: new Map(desc.tickers.map((t, j) => [t, j])), index: materialize(desc, desc.index), groupings, availability,
          presets: [], catalog: null as unknown as Doc, universe: universeDoc(desc), expiresAt: null, brokerMissing: desc.broker.missing, ...served,
        };
        const tp = performance.now();
        snap.presets = await presets(snap);
        fields.presets_ms = Math.round(performance.now() - tp);
        snap.catalog = catalogDoc({ desc, refresh: 'ready', limits: L, metrics, availability, groupings, presets: snap.presets, timeframes: snap.timeframes });
        fields.catalog_bytes = snap.catalog.json.byteLength; fields.universe_bytes = snap.universe.json.byteLength;
        swap(snap);
      } catch (e) { pool.drop(desc.sid); results.dropSnapshot(desc.sid); throw e }
      staged = null;
      return fields;
    },
    abandon() { if (builder) builder.kill().catch(() => {}); builder = null; staged = null; releaseBuild() },
    advance(st, broker) {
      if (!current) return;
      const s = current;
      s.finished_at = st.finished_at;
      // P4: the same broker days; whether the new index's window is complete with them
      s.brokerMissing = broker.missing;
      const window = s.desc.data.broker_window ? { ...s.desc.data.broker_window, complete: broker.missing === 0 } : undefined;
      s.desc.data = { ...s.desc.data, published_at: st.finished_at, price_through: st.price_through ?? s.desc.data.price_through, broker_behind_sessions: st.broker_behind_sessions, ...(window ? { broker_window: window } : {}) };
      // availability from this publication's index and the files the snapshot read, by the rule of the swap, so the
      // catalog, validation and the presets below never answer by an index the publication no longer has
      s.availability = metricAvailability(metrics, st.xsection, usableFiles(s.files, s.desc), flowContextOf(s.desc));
      // F3: the publication's intraday files may change without the daily files (their own stamps, publisher.py)
      Object.assign(s, servedOf(st, s.desc.data.evaluation_date));
      s.vctx = engine.validateContext(s.desc, s.groupings, metrics, s.availability, Object.keys(s.intraday));
      pruneFrames();
      // a cached answer carries the data block it was computed with (published_at): drop this snapshot's answers and
      // counts, so every answer names the publication it is served at (the numbers are the same), and compute the
      // presets again in the system lane, pinned as at a swap
      results.dropSnapshot(s.sid); counts.dropSnapshot(s.sid);
      s.presets = s.presets.map(p => presetByMap(p, presetDefs, s.availability, metrics)); rebuildDocs(s);   // by the new map at once
      const at = s.finished_at;                                  // a later advance's presets win over this one's
      presets(s).then(p => { if (current === s && s.finished_at === at) { s.presets = p; rebuildDocs(s) } })
        .catch(e => log('error', 'preset_failed', { phase: 'advance', ...errorFields(e, true) }));
    },
    outcome(state, error) {
      const before = outcome;
      outcome = state; failure = error;
      if (current && before !== state && (state === 'ready' || state === 'failed_keeping_previous')) rebuildDocs(current);
    },
  };
  function rebuildDocs(s: Snap): void {
    s.catalog = catalogDoc({ desc: s.desc, refresh: outcome === 'failed_keeping_previous' ? 'failed_keeping_previous' : 'ready', limits: L, metrics, availability: s.availability, groupings: s.groupings, presets: s.presets, timeframes: s.timeframes });
    s.universe = universeDoc(s.desc);
  }
  /** The swap (6.5 rule 5, 6d.4 rule 2): the new snapshot serves; the one it replaces serves requests pinned to it for
      SCREENER_PREVIOUS_GRACE_S; an older previous one is dropped at once. */
  function swap(s: Snap): void {
    const old = current, gone = previous;
    current = s; outcome = 'ready'; failure = null;
    patterns.stopOthers(s.sid);                  // F3: a scan of an older snapshot stops; its page posts again
    if (gone) retire(gone);
    if (old) {
      // same price_data (actions, reference or, since P4, broker days changed): nothing to pin, but a request already
      // queued or running on the old snapshot finishes on it; every request ends by its deadline, so the old one goes
      // SCREENER_DEADLINE_MS + 1 s later (dropped at once, such a request answered 500: P4 review 2026-11-07)
      if (old.price_data === s.price_data) { const t = setTimeout(() => retire(old), L.deadline_ms + 1000); t.unref?.() }
      else {
        old.expiresAt = now() + L.previous_grace_s * 1000; previous = old;
        if (graceTimer) clearTimeout(graceTimer);
        graceTimer = setTimeout(() => { if (previous === old) retire(old) }, L.previous_grace_s * 1000);
        graceTimer.unref?.();
      }
    }
    log('info', 'swap', { data_version: s.price_data, published_at: s.finished_at, sid: s.sid, previous: previous?.price_data ?? null, grace_s: L.previous_grace_s });
    pruneFrames();
  }
  function retire(s: Snap): void {
    // the sid keys the threads' install and both caches: never dropped while a snapshot still held has it (EXEC-MCAP check
    // D-01; the identity follows every file read, so this guards a collision rather than meets one)
    if ([current, previous].some(x => x && x !== s && x.sid === s.sid)) log('warn', 'retire_shared_sid', { sid: s.sid, published_at: s.finished_at });
    else { pool.drop(s.sid); results.dropSnapshot(s.sid); counts.dropSnapshot(s.sid); patterns.dropSnapshot(s.sid) }
    if (s.price_data !== current?.price_data) retired.add(s.price_data);
    if (previous === s) previous = null;
    pruneFrames();
  }
  /** Each preset's availability (validate.ts presetAvailability), and for an available one its match and near counts and
      its full result kept pinned in the result cache (6.7, 6c.4), computed on the staged snapshot in the system lane
      before the swap. */
  async function presets(s: Snap): Promise<CatalogPreset[]> {
    return Promise.all(presetDefs.map(async (p): Promise<CatalogPreset> => {
      // EXEC-MU-ACCOUNTS Phase 3b (C2 F1): the items the preset reads, by the same walk as the allow check (checkAllow),
      // so edge-bff leaves the preset (and its counts, computed with every item) out for a plan without one of them
      const base = { id: p.id, category: p.category, name: p.name, why: p.why, definition: p.definition, ...(p.view ? { view: p.view } : {}),
                     items: presetItems(p.definition) };
      const a = presetAvailability(p, s.availability, metrics);
      if (a.availability !== 'AVAILABLE') return { ...base, availability: a.availability, reason: a.reason, match_count: null, near_count: null, unavailable_legs: a.unavailable_legs };
      try {
        const n = await engine.normalize(p.definition, s, `presets.${p.id}`);
        const o = await compute(s, n.normalized, n.hash, NO_OPTIONS, SYSTEM, null, null, performance.now() + Math.max(L.deadline_ms, 60_000), true);
        return { ...base, availability: 'AVAILABLE', reason: null, match_count: o.match_count, near_count: o.near_count, unavailable_legs: [] };
      } catch (e) {
        log('error', 'preset_failed', { preset: p.id, ...errorFields(e, !(e instanceof ScreenerError)) });
        return { ...base, availability: 'AVAILABLE', reason: null, match_count: null, near_count: null, unavailable_legs: [] };
      }
    }));
  }

  /* ---- versions (6d.4) ------------------------------------------------------------------------------------------ */
  function notReady(): ScreenerError {
    if (outcome === 'failed' && failure) {
      const integrity = failure.code === 'DATA_INTEGRITY';
      return refuse(integrity ? 'DATA_INTEGRITY' : 'DATA_UNAVAILABLE', integrity
        ? 'The latest publication failed its checks and no earlier one is loaded; it retries at the next publication.'
        : 'No published data is loaded yet; it loads after the next publication or within minutes of a restart; try again later.');
    }
    return refuse('SCREENER_NOT_READY', `The screener is loading the published data; retry in ${LOADING_RETRY_SECONDS} s.`, undefined, { retry_after_seconds: LOADING_RETRY_SECONDS });
  }
  async function pinned(version: string | null): Promise<Snap> {
    if (!current) throw notReady();
    if (version === null || version === current.price_data) return current;
    if (previous && version === previous.price_data && previous.expiresAt !== null && now() < previous.expiresAt) return previous;
    if (!retired.has(version) && previous?.price_data !== version) {
      await refresher.latest(PENDING_CHECK_MS);
      if (refresher.behind()) throw refuse('DATA_VERSION_PENDING', 'This replica has not loaded the publication the page shows yet; ask again shortly.', 'data_version');
    }
    throw refuse('DATA_VERSION_CHANGED', 'New data was published since the page loaded its catalog: read the catalog again and run the screen on it.', 'data_version');
  }

  /* ---- compute ---------------------------------------------------------------------------------------------- */
  interface Computed { gzip: Uint8Array; etag: string; match_count: number; near_count: number; cache_hit: boolean; outcome: RunOutcome | null; queue_ms: number; predicted_ms: number }
  /** One run (or a preset's) on a snapshot: the result cache, the budgets, the owner's lane (pool.ts). */
  async function compute(s: Snap, def: Definition, hash: string, options: RunOptionsN, owner: string, order: Envelope['client_order'], res: http.ServerResponse | null, deadlineAt: number, system = false, lim: Limits = L): Promise<Computed> {
    const src = sourcesOf(s, definitionTimeframes(def)), ids = idsOf(src);
    const k = resultKey(s.desc, hash, options, 'run', ids);
    const hit = results.get(k);
    const c = counts.get(countsKey(s, hash, ids));
    if (hit && c) return { gzip: hit.gzip, etag: hit.etag, match_count: c.match_count, near_count: c.near_count, cache_hit: true, outcome: null, queue_ms: 0, predicted_ms: 0 };
    // F3: the frames it reads, held from here to the thread's answer (loaded on their first use)
    const lease = await frames.acquire(src, deadlineAt);
    try {
      const e = engine.estimate(def, s, undefined, lease.frames);
      if (!system && e.needed_ms > lim.max_cpu_ms) throw budgetRefusal('screen', e, lim.max_cpu_ms, def);
      if (!system) budget.check(owner, pool.reserved(owner), e.needed_ms, lim.owner_cpu_ms);
      const keys = keysOf(lease), data = s.desc.data;
      const task: RunTask = { kind: 'run', sid: s.sid, definition: def, hash, options, queue_ms: 0, s0_ms: e.s0_ms, versions: versionsOf(s, src), data, ...(keys ? { frames: keys } : {}) };
      const job = pool.submit({ owner, kind: system ? 'system' : 'run', page: order?.page ?? null, order: order?.seq ?? null, cost: e.needed_ms, deadlineAt, task, inflight: lim.owner_inflight });
      res?.once('close', () => { if (!res.writableFinished) job.cancel() });
      const { outcome: o, queue_ms } = await job.promise;
      const out = o as RunOutcome;
      budget.record(owner, out.busy_ms);
      engine.observe(out.observe);
      // a job submitted before an advance (same files, a newer published_at) answers with the data block it was given:
      // it is sent to its caller, but never cached, so no later answer names the older publication (advance dropped this
      // snapshot's answers; caching this one after that would bring the old data block back)
      if (out.gzip && out.etag && data === s.desc.data) results.set(k, s.sid, out.gzip, out.etag, system);
      counts.set(countsKey(s, hash, ids), { match_count: out.match_count, near_count: out.near_count, sid: s.sid }, system);
      return { gzip: out.gzip as Uint8Array, etag: out.etag as string, match_count: out.match_count, near_count: out.near_count, cache_hit: false, outcome: out, queue_ms, predicted_ms: e.needed_ms };
    } finally { lease.release() }
  }

  /* ---- routes ------------------------------------------------------------------------------------------------- */
  function health() {
    const refresh = refresher.phase === 'refreshing' ? 'refreshing' : !current ? 'loading' : outcome === 'failed_keeping_previous' ? 'failed_keeping_previous' : 'ready';
    const published = current?.finished_at ?? null;
    return { ok: true, versions: current ? { ...current.desc.versions } : null, published_at: published,
      snapshot_age_seconds: published ? Math.max(0, Math.round((now() - Date.parse(published)) / 1000)) : null, refresh };
  }
  function ownerOf(req: http.IncomingMessage): string {
    const tag = req.headers[WORKER_OWNER_HEADER];
    if (tag === undefined) return '-';
    if (typeof tag !== 'string' || !WORKER_OWNER_TAG.test(tag)) throw refuse('INVALID_INPUT', `${WORKER_OWNER_HEADER} must be 16 lowercase hex characters (the first 16 hex of HMAC-SHA256(SCREENER_WORKER_KEY, owner_key)).`, WORKER_OWNER_HEADER);
    return tag;
  }
  async function route(req: http.IncomingMessage, res: http.ServerResponse, path: string, raw: Buffer | null, arrived: number, asked: { allow: Allow | null }): Promise<void> {
    const method = req.method ?? 'GET';
    const allow = (m: string) => { if (method !== m) throw new HttpError(405, 'METHOD_NOT_ALLOWED', `Use ${m}.`) };
    if (path === '/health') { allow('GET'); return sendJson(res, 200, health()) }
    if (path === '/ready') {
      allow('GET');
      if (current) return sendJson(res, 200, { ready: true });
      return sendJson(res, 503, { ready: false, retry_after_seconds: LOADING_RETRY_SECONDS, error: { code: 'SCREENER_NOT_READY', message: 'No snapshot is loaded yet.' } }, { 'retry-after': String(LOADING_RETRY_SECONDS) });
    }
    if (!sameKey(req.headers[WORKER_KEY_HEADER], key)) throw new HttpError(401, 'UNAUTHORIZED');
    refresher.touch();                                         // EXEC-U4-WORKERS: in use, the /state poll runs
    const owner = ownerOf(req), deadlineAt = arrived + L.deadline_ms;
    /* EXEC-MU-ACCOUNTS Phase 3b (CONTRACT 8b "3b in detail"): the request's ceilings, min(SCREENER_*, context.limits),
       and the snapshot as normalize sees it with the plan's max_conditions and max_metric_filters (validate.ts reads
       them from vctx.limits). The order on validate, run, preview and counts: gateSent (restrict, the rights, then
       context.allow, checkAllow) on the definition as sent, before normalize can name a parameter of an admin-only
       version (ERRORS M521) or list the registry (3f L2); normalize; then gate (restrict and checkAllow again on the
       normalized definition), before any cache read: the result and counts caches are keyed by the publication and the
       definition only (6d.2), so a result an admin filled is never served to a principal without one of its items.
       Every refusal leaves through forAllow with the principal's allow (`asked`, set once the envelope is read). */
    const limitsOf = (e: Envelope): PlanLimits => effectiveLimits(L, e.limits);
    // EXEC-MULTI-TIMEFRAME UD179 B: and the plan's max_timeframes (validate.ts, through tflimit.ts), absent when none
    const forPlan = (s: Snap, lim: PlanLimits): Snap => lim.max_conditions === L.max_conditions && lim.max_metric_filters === L.max_metric_filters && lim.max_timeframes === undefined ? s
      : { ...s, vctx: { ...s.vctx, limits: { ...s.vctx.limits, max_conditions: lim.max_conditions, max_metric_filters: lim.max_metric_filters,
          ...(lim.max_timeframes !== undefined ? { max_timeframes: lim.max_timeframes } : {}) } } };
    if (path === '/v1/catalog') { allow('GET'); if (!current) throw notReady(); return sendDoc(req, res, current.catalog) }
    if (path === '/v1/universe') { allow('GET'); if (!current) throw notReady(); return sendDoc(req, res, current.universe) }
    if (path === '/v1/validate') {
      allow('POST');
      const e = validateEnvelope(parseJson(raw));
      asked.allow = e.allow;                                     // every refusal from here on goes out through forAllow
      const s = current;
      if (!s) throw notReady();
      gateSent(e.definition, e);                                 // M521, 3f L2: rights and allow before normalize
      const n = await engine.normalize(e.definition, forPlan(s, limitsOf(e)));
      gate(n.normalized, e);                                     // P5 (K8 b) admins-only flow versions; Phase 3b allow
      // versions (additive): the registries the definition was checked against, so edge-bff stores them with the item
      return sendJson(res, 200, { valid: true, definition_hash: n.hash, normalized: n.normalized, versions: { ...s.desc.versions } });
    }
    if (path === '/v1/run') {
      allow('POST');
      const e = runEnvelope(parseJson(raw));
      asked.allow = e.allow;
      const s = await pinned(e.data_version), lim = limitsOf(e);
      gateSent(e.definition, e);                                 // M521, 3f L2: rights and allow before normalize
      const n = await engine.normalize(e.definition, forPlan(s, lim));
      gate(n.normalized, e);                                     // before compute's result-cache read
      let r: Computed | null = null, status = 'ok';
      try {
        r = await compute(s, n.normalized, n.hash, e.options, owner, e.client_order, res, deadlineAt, false, lim);
        if (res.destroyed) { status = 'caller_left'; return }
        sendGzip(req, res, r.gzip, r.etag);
      } catch (x) { status = (x as Error)?.name === 'CallerLeft' ? 'caller_left' : toApiError(x).error.code; throw x }
      finally { runLog(s, n.hash, owner, n.normalized, r, performance.now() - arrived, status) }
      return;
    }
    if (path === '/v1/preview') {
      allow('POST');
      const e = previewEnvelope(parseJson(raw));
      asked.allow = e.allow;
      const s = await pinned(e.data_version), lim = limitsOf(e);
      gateSent(e.definition, e);                                 // M521, 3f L2: rights and allow before normalize
      const n = await engine.normalize(e.definition, forPlan(s, lim));
      gate(n.normalized, e);                                     // before the preview cache read
      const ticker = e.ticker as string;
      if (!s.position.has(ticker) || !s.desc.rows.some(r => r.ticker === ticker)) throw refuse('INVALID_INPUT', `${ticker} is not a listed stock of this publication; look up a listed ticker instead.`, 'ticker');
      // F3: the frames its conditions and its chart (the base) read
      const src = sourcesOf(s, definitionTimeframes(n.normalized, true));
      const k = resultKey(s.desc, n.hash, e.options, `preview:${ticker}`, idsOf(src)), hit = results.get(k);
      const line = (o: Record<string, unknown>) => log('info', 'preview', { definition_hash: n.hash, data_version: s.price_data, ticker, owner_tag: owner, replica: REPLICA,
        ...(src.length ? { timeframes: src.map(x => x.tf) } : {}), ...o, total_ms: Math.round(performance.now() - arrived) });
      if (hit) { sendGzip(req, res, hit.gzip, hit.etag); line({ cache_hit: true }); return }
      const lease = await frames.acquire(src, deadlineAt);
      try {
        const est = engine.estimate(n.normalized, s, ticker, lease.frames);
        if (est.needed_ms > lim.max_cpu_ms) throw budgetRefusal('preview', est, lim.max_cpu_ms, n.normalized);
        budget.check(owner, pool.reserved(owner), est.needed_ms, lim.owner_cpu_ms);
        const data = s.desc.data, keys = keysOf(lease);   // replaced by an advance: an answer computed before it is not cached (compute)
        const task: PreviewTask = { kind: 'preview', sid: s.sid, definition: n.normalized, ticker, periods: metrics.periods ?? null, versions: versionsOf(s, src), data: { ...data }, ...(keys ? { frames: keys } : {}) };
        const job = pool.submit({ owner, kind: 'preview', page: e.client_order?.page ?? null, order: e.client_order?.seq ?? null, cost: est.needed_ms, deadlineAt, task, inflight: lim.owner_inflight });
        res.once('close', () => { if (!res.writableFinished) job.cancel() });
        const { outcome: o, queue_ms } = await job.promise;
        const out = o as PreviewOutcome;
        budget.record(owner, out.busy_ms);
        if (s.desc.data === data) results.set(k, s.sid, out.gzip, out.etag);
        if (res.destroyed) return;
        sendGzip(req, res, out.gzip, out.etag);
        line({ cache_hit: false, status: out.status, predicted_ms: est.needed_ms, queue_ms: Math.round(queue_ms), busy_ms: out.busy_ms, payload_bytes: out.gzip.byteLength });
      } finally { lease.release() }
      return;
    }
    if (path === '/v1/counts') {
      allow('POST');
      const e = countsEnvelope(parseJson(raw), L.max_counts);          // max_counts: min(own, context.limits) there
      asked.allow = e.allow;
      const s = await pinned(e.data_version), lim = limitsOf(e), sp = forPlan(s, lim);
      const defs = e.definitions ?? [];
      const entries: (CountsEntryOut | null)[] = [], items: CountsTask['items'] = [];
      // F3: each entry not in the counts cache, with the frames it reads; the frames of all of them are held at once
      const pending: { k: number; item_id: string; definition: Definition; hash: string; ids: Record<string, string> }[] = [];
      // read: the frames to hold for the entries computed now; srcOf: each entry's frames, so the answer's
      // versions.timeframe_data names the files of every counted entry, a cache hit's included
      const read = new Map<string, FrameSource>(), srcOf = new Map<number, FrameSource[]>();
      let cost = 0, hits = 0;
      for (const [k, d] of defs.entries()) {
        try {
          gateSent(d.definition, e, `definitions[${k}].definition`);    // M521, 3f L2: before normalize
          const n = await engine.normalize(d.definition, sp, `definitions[${k}].definition`);
          gate(n.normalized, e, `definitions[${k}].definition`);   // per entry, before the counts cache read
          const src = sourcesOf(s, definitionTimeframes(n.normalized)), ids = idsOf(src);
          const c = counts.get(countsKey(s, n.hash, ids));
          srcOf.set(k, src);
          if (c) { hits++; entries.push({ item_id: d.item_id, match_count: c.match_count, near_count: c.near_count, busy_ms: 0 }); continue }
          for (const x of src) read.set(x.tf, x);
          pending.push({ k, item_id: d.item_id, definition: n.normalized, hash: n.hash, ids });
          entries.push(null);
        } catch (x) {
          const a = toApiError(x);
          if (!a.known) throw x;
          entries.push({ item_id: d.item_id, error: a.error });
        }
      }
      let queue_ms = 0, busy = 0, computed: CountsEntryOut[] = [];
      const lease = await frames.acquire([...read.values()], deadlineAt);
      try {
        for (const p of pending) {
          try {
            const est = engine.estimate(p.definition, s, undefined, lease.frames);
            if (est.needed_ms > lim.max_cpu_ms) throw budgetRefusal('screen', est, lim.max_cpu_ms, p.definition);
            cost += est.needed_ms;
            items.push({ item_id: p.item_id, definition: p.definition, hash: p.hash });
          } catch (x) {
            const a = toApiError(x);
            if (!a.known) throw x;
            entries[p.k] = { item_id: p.item_id, error: a.error };
          }
        }
        if (items.length) {
          budget.check(owner, pool.reserved(owner), cost, lim.owner_cpu_ms);
          const keys = keysOf(lease);
          const job = pool.submit({ owner, kind: 'counts', page: null, order: null, cost, deadlineAt, task: { kind: 'counts_list', sid: s.sid, items, ...(keys ? { frames: keys } : {}) }, inflight: lim.owner_inflight });
          res.once('close', () => { if (!res.writableFinished) job.cancel() });
          const r = await job.promise;
          queue_ms = r.queue_ms;
          computed = (r.outcome as { counts: CountsEntryOut[] }).counts.filter(g => items.some(i => i.item_id === g.item_id));
          engine.observe((r.outcome as { observe?: RunOutcome['observe'] }).observe ?? []);      // a count teaches the cost model as a run does
          for (const g of computed) {
            if ('match_count' in g) {
              busy += g.busy_ms;
              const it = pending.find(i => i.item_id === g.item_id)!;
              counts.set(countsKey(s, it.hash, it.ids), { match_count: g.match_count, near_count: g.near_count, sid: s.sid });
            }
          }
          budget.record(owner, busy);
        }
      } finally { lease.release() }
      // every entry is counts or an error (contract.ts CountsEntry), in request order; an item without an answer is its error
      const answer = countsAnswer(defs, entries, computed);
      for (const c of answer.counts) if ('error' in c && c.error) c.error = forAllow(c.error, e.allow);     // every entry's refusal
      if (answer.missing.length) log('error', 'counts_entry_missing', { data_version: s.price_data, owner_tag: owner, item_ids: answer.missing.slice(0, 5), missing: answer.missing.length });
      const named = new Map<string, FrameSource>();
      answer.counts.forEach((c, k) => { if ('match_count' in c) for (const x of srcOf.get(k) ?? []) named.set(x.tf, x) });
      const body = { versions: versionsOf(s, sourcesOf(s, [...named.keys()].sort((x, y) => tfMinutes(x) - tfMinutes(y)))), data: { ...s.desc.data }, counts: answer.counts };
      const json = Buffer.from(JSON.stringify(body));
      if (json.byteLength > L.max_response_bytes)
        throw refuse('LIMIT_EXCEEDED', `The answer would have ${json.byteLength} bytes of JSON; the limit is ${L.max_response_bytes}.`, undefined, { limit: 'max_response_bytes', allowed: L.max_response_bytes, needed: json.byteLength });
      if (res.destroyed) return;
      sendGzip(req, res, zlib.gzipSync(json), `"${crypto.createHash('sha256').update(json).digest('hex')}"`);
      log('info', 'counts', { data_version: s.price_data, owner_tag: owner, replica: REPLICA, definitions: defs.length, cache_hits: hits, computed: items.length, predicted_ms: cost, queue_ms: Math.round(queue_ms), busy_ms: busy, total_ms: Math.round(performance.now() - arrived) });
      return;
    }
    if (path === '/v1/patterns' || path.startsWith('/v1/patterns/') || path === '/v1/pattern-bars') return patternRoute(req, res, path, raw, allow, deadlineAt);
    throw new HttpError(404, 'NOT_FOUND', 'No such route.');
  }
  function runLog(s: Snap, hash: string, owner: string, def: Definition, r: Computed | null, total: number, status: string): void {
    const o = r?.outcome;
    log(status === 'ok' ? 'info' : 'warn', 'run', {
      definition_hash: hash, data_version: s.price_data, owner_tag: owner, replica: REPLICA, n_conditions: def.conditions.filter(c => c.enabled).length,
      ...(definitionTimeframes(def).length ? { timeframes: definitionTimeframes(def) } : {}),
      cache_hit: r?.cache_hit ?? false, predicted_ms: r?.predicted_ms ?? null, stages: o?.log.stages ?? [], conditions: o?.log.conditions ?? [], pruned: o?.log.pruned ?? 0,
      pinned_hits: o?.log.pinned_hits ?? 0, lru_hits: o?.log.lru_hits ?? 0, series_computed: o?.log.computed ?? 0, series_reused: o?.log.reused ?? 0,
      queue_ms: Math.round(r?.queue_ms ?? 0), busy_ms: o?.busy_ms ?? 0, total_ms: Math.round(total), payload_bytes: r?.gzip.byteLength ?? 0, status,
    });
  }

  const server = http.createServer((req, res) => {
    const t0 = performance.now(), path = (req.url ?? '/').split('?')[0];
    if (path !== '/health' && path !== '/ready') res.once('close', () => log('info', 'http', { method: req.method, path, status: res.statusCode, ms: Math.round(performance.now() - t0) }));
    const asked: { allow: Allow | null } = { allow: null };       // the principal's allow once its envelope is read
    const failed = (e: unknown) => {
      if ((e as Error)?.name === 'CallerLeft') return;
      const x = e instanceof ThreadStopped ? new HttpError(500, e.code === 'ERR_WORKER_OUT_OF_MEMORY' ? 'OUT_OF_MEMORY' : 'INTERNAL_ERROR', 'The compute thread stopped; the error is in the worker log.') : e;
      const a = toApiError(x);
      if (!a.known) log('error', 'request_failed', { path, ...errorFields(e, true) });
      if (res.destroyed) return;
      if (!res.headersSent) sendJson(res, a.status, { error: forAllow(a.error, asked.allow) }, a.headers); else res.destroy();
    };
    // the body is read to its end before the answer (the connection stays usable), at most SCREENER_MAX_REQUEST_BYTES
    // of it kept; the body of a caller without the key is read and dropped
    const keep = path !== '/health' && path !== '/ready' && sameKey(req.headers[WORKER_KEY_HEADER], key), parts: Buffer[] = [];
    let size = 0, over = false;
    req.on('data', (c: Buffer) => { if (!keep || over) return; size += c.length; if (size > L.max_request_bytes) { over = true; parts.length = 0 } else parts.push(c) });
    req.on('end', () => {
      if (over) return failed(refuse('REQUEST_TOO_LARGE', `The request has more than ${L.max_request_bytes} bytes: remove conditions or filters.`, 'body', { limit: 'request_bytes', allowed: L.max_request_bytes }));
      route(req, res, path, keep && parts.length ? Buffer.concat(parts) : null, performance.now(), asked).catch(failed);
    });
    req.on('error', () => res.destroy());
  });
  server.keepAliveTimeout = 5000;

  /* EXEC-CHART-PATTERNS F3 (the user's go 2026-12-17, "Gas both."; verification/pattern_scan/CONTRACT.md section 2):
     POST /v1/patterns   {timeframes, profile} -> 200 {state: done, key, result} once every timeframe's scan is held, else
                         202 {state: running, key, progress}; a timeframe the publication does not serve 400
                         TIMEFRAME_UNAVAILABLE naming it
     GET  /v1/patterns/{key}  the same shapes for a key a POST gave; 404 NOT_FOUND for one this replica does not hold
     GET  /v1/pattern-bars?ticker=&tf=[&from=]  one stock's bars for the chart (from: a pattern's t_start); 404 NOT_FOUND for a ticker the snapshot does not
                         list
     The scans run in the compute threads in chunks (patterns.ts PatternScans), shared by every caller; the key and the
     owner tag are checked by route() before. */
  async function patternRoute(req: http.IncomingMessage, res: http.ServerResponse, path: string, raw: Buffer | null, allow: (m: string) => void, deadlineAt: number): Promise<void> {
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

  const refresher = new Refresher({ api, client, host, limits: L, fileOrigin: cfg.terminal.fileOrigin, pollMs: opts.pollMs,
                                   idleMs: (opts.idlePollS ?? cfg.idlePollS ?? 0) * 1000 });
  return {
    server, pool, refresher, results, budget, frames, patterns,
    state: () => ({ current, previous, outcome }),
    start: () => { refresher.start(); frames.start() },
    listen: (port = cfg.port, hostName = '0.0.0.0') => new Promise((ok, no) => {
      server.once('error', no);
      server.listen(port, hostName, () => { server.off('error', no); ok((server.address() as { port: number }).port) });
    }),
    close: async () => {
      refresher.stop(); frames.stop();
      if (graceTimer) clearTimeout(graceTimer);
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
  const check = await checkStartup();
  if (!check.ok) { log('error', 'startup_check_failed', { problems: check.problems }); process.exit(1) }
  const app = createApp(cfg);
  const port = await app.listen();
  log('info', 'start', { ...describeConfig(cfg), port, screener_engine: ENGINE_VERSION, registry: REGISTRY_VERSION, screener_registry: SCREENER_REGISTRY_VERSION, node: process.version, replica: REPLICA });
  app.start();
  const stop = (signal: string) => { log('info', 'stop', { signal }); app.close().finally(() => process.exit(0)) };
  process.once('SIGTERM', () => stop('SIGTERM'));
  process.once('SIGINT', () => stop('SIGINT'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

/** A catalog preset by an availability map (an advance, before the presets are counted again on the snapshot): its
    counts kept while it stays AVAILABLE (the same files), none for one whose availability changed, so a catalog read
    meanwhile (edge-bff's, once /health names the new publication) never shows a preset by the map before. */
function presetByMap(p: CatalogPreset, defs: readonly PresetDefinition[], availability: Snap['availability'], metrics: MetricsCatalog): CatalogPreset {
  const a = presetAvailability(defs.find(d => d.id === p.id)!, availability, metrics);
  if (a.availability === 'AVAILABLE' && p.availability === 'AVAILABLE') return p;
  return { ...p, availability: a.availability, reason: a.reason, unavailable_legs: a.unavailable_legs, match_count: null, near_count: null };
}
