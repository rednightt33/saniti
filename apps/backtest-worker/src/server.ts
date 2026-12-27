/* The backtest worker's private HTTP API (CONTRACT.md section 8; edge-bff app/backtest.py WorkerClient is its only
   caller). JSON in and out; every route except /health needs x-backtest-worker-key = BACKTEST_WORKER_KEY, else 401
   {"error":{"code":"UNAUTHORIZED"}}.

   GET  /health                   {ok: true, engine_version, registry_version}
   GET  /v1/catalog               Catalog (catalog.ts)
   POST /v1/validate {request, context}
                                  200 {ok: true, lineage_key, variant_hash, tickers} | 422 (validate.ts on the reference
                                  ticker and broker lists, then run.ts checkPublished on terminal-api's manifests:
                                  FLOW_DATA_THROUGH, PERIOD_AFTER_DATA; no /bundle, no file)
   POST /v1/signals {request, context}
                                  SignalsPreviewRequest -> SignalsPreview, computed on the preview thread while the
                                  caller waits; one preview at a time, the next ones wait in arrival order; a preview
                                  whose caller leaves is dropped from the queue or stopped, and one whose caller left
                                  while its reference lists were read is never queued (review V1)
   POST /v1/jobs {job_id, request, context}
                                  202 {job_id} once the request passed validate.ts; the job starts at once on the job
                                  thread. 409 BUSY while another job runs; the same job_id again is 202 (edge-bff retries
                                  a POST whose answer it lost). A refused request is 422 and never becomes a job, and
                                  neither does one whose caller left while its reference lists were read (edge-bff
                                  finds the job unknown and posts it again, backtest.py dispatch).
   GET  /v1/jobs/{id}             JobStatus; 404 UNKNOWN_JOB for any job but the latest (the worker keeps one job, and
                                  none after a restart)
   GET  /v1/jobs/{id}/result      200 gzip of the BacktestResult JSON (Content-Encoding gzip), as often as it is asked
                                  (a caller that lost an answer asks again); 409 NOT_FINISHED; kept until the next job
                                  starts (lead decision 2026-10-26), then 410 RESULT_GONE for the job it replaced; 404
                                  UNKNOWN_JOB for any older job
   POST /v1/jobs/{id}/cancel      202 JobStatus; a running job stops at its next check and ends CANCELLED (a result
                                  that completes after the cancel is dropped); an ended job is left as it is
   context (validate, signals, jobs): rights (P5), and from EDGE multi-user Phase 3b (access.ts) allow, the plan's items
   per kind ("*" or the ids), and limits, the plan's per-request limits (the smaller of the worker's and the plan's;
   absent: the worker's). allow is required (step 3 of the 3b deploy order, CONTRACT 8b "3b follow-up"): a body
   without a context, or a context without allow, is 422 INVALID_CONTEXT naming context.allow with a right example,
   and a /v1/signals body without the {request, context} wrapper is refused the same way (it would carry no allow).
   Only the internal calls (tests, the look-ahead gate) leave allow out and get every item. An item outside allow is
   403 CAPABILITY_REQUIRED (validate.ts); a malformed allow or limits is 422 INVALID_CONTEXT.
   Errors: {"error": {code, field?, message?, details?}} with errors.ts statuses (validation 422, a plan's item 403,
   data 424, BUSY and NOT_FINISHED 409, UNKNOWN_JOB 404, TIMEOUT 504). A job, a preview, a validation and a catalog each get
   limits.timeout_seconds; a job or preview over it has its thread terminated (FAILED TIMEOUT / 504 TIMEOUT).
   Start: the registry artifact must match the files in the image (version.ts checkRegistry), and the Screener's
   registry and catalog too (grammar.ts grammarProblems, the conditions in its grammar), else exit 1. Logs are
   JSON lines without secrets (no header, body, key or presigned URL). */
import '@edge-lab';                         // the lab formulas' one registration point (loader/resolve.mjs, 3f TR-2)
import crypto from 'node:crypto';
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import type { BacktestRequest, JobState, JobStatus } from '../../edge-bff/backtest/src/core/contract.ts';
import { canonicalRequest, lineageKey, variantHash } from '../../edge-bff/backtest/src/core/hash.ts';
import { buildCatalog, ByPublication } from './catalog.ts';
import { ComputeThread, TaskFailed, ThreadStopped, threadConfig } from './compute.ts';
import type { Outcome, Task } from './compute.ts';
import { describeConfig, loadConfig } from './config.ts';
import type { Config } from './config.ts';
import { WorkerError, invalid, toApiError } from './errors.ts';
import type { ErrorBody } from './errors.ts';
import { errorFields, log } from './log.ts';
import { checkPublished } from './run.ts';
import { TerminalClient } from './terminal.ts';
import { checkRequest } from './validate.ts';
import { beyondFace, servedProblem } from '../../edge-bff/screener/src/core/served.ts';
import { ALLOW_HOW, applyLimits, forAllow, limitsOf, requiredAllowOf } from './access.ts';
import type { Allow } from './access.ts';
import type { Allow, PlanLimits } from './access.ts';
import { D_RIGHT } from './pit/spec.ts';
import type { CheckedRequest, References } from './validate.ts';
import { hashForm, lineageForm } from './canonical.ts';
import { grammarProblems } from './grammar.ts';
import { ENGINE_VERSION, REGISTRY_VERSION, REPO_ROOT, checkRegistry } from './version.ts';

export const KEY_HEADER = 'x-backtest-worker-key';

/* EXEC-BACKTEST-REVAMP P5 (user 2026-11-15: "mekanisme hak akses disiapkan sekarang"): the rights edge-bff sets from the
   session (context.rights). Absent: none (fail closed: the point-in-time indicators are refused, everything else
   runs); a value outside KNOWN_RIGHTS, or anything but a list of distinct strings, is refused (INVALID_CONTEXT). */
export const KNOWN_RIGHTS: readonly string[] = [D_RIGHT];
export function rightsOf(v: unknown, field = 'context.rights'): string[] {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.some(x => typeof x !== 'string') || new Set(v).size !== v.length)
    throw invalid('INVALID_CONTEXT', field, `${field} must be a list of distinct rights (${KNOWN_RIGHTS.join(', ')}).`);
  const unknown = v.find(x => !KNOWN_RIGHTS.includes(x));
  if (unknown !== undefined) throw invalid('INVALID_CONTEXT', field, `${field}: ${JSON.stringify(unknown)} is not a right the worker knows (${KNOWN_RIGHTS.join(', ')}).`);
  return v as string[];
}
/** What a context grants (Phase 3b, access.ts): the rights, the plan's items (absent: every item) and the plan's
    limits (absent: the worker's own). */
export interface Grants { rights: string[]; allow: Allow; limits: PlanLimits; served?: readonly string[] }
/** UD666: context.served, the indicators the account has the public face of (screener core served.ts; absent: none), and the request held to
    it: a setting or another output of one is INVALID_CONDITION by its place. */
function servedOf(v: unknown): { served?: readonly string[] } {
  const wrong = servedProblem(v);
  if (wrong) throw invalid('INVALID_CONTEXT', 'context.served', `context.served ${wrong}.`);
  return v === undefined ? {} : { served: v as string[] };
}
function faceOnly(request: unknown, served: readonly string[] = []): void {
  const more = beyondFace(request, '', served);
  if (more) throw invalid('INVALID_CONDITION', more.field, more.message);
}
/** The grants of a {request, context} body's context ({rights, allow, limits}): allow required (step 3 of the 3b
    deploy order; absent, or no context at all, INVALID_CONTEXT naming context.allow); rights absent: none; limits
    absent: the worker's own. */
export function contextGrants(c: unknown): Grants {
  if (c === undefined) throw invalid('INVALID_CONTEXT', 'context.allow', `The body has no context: send {request, context: {rights, allow, limits}}; ${ALLOW_HOW}.`);
  if (!c || typeof c !== 'object' || Array.isArray(c)) throw invalid('INVALID_CONTEXT', 'context', 'context must be an object {rights, allow, limits}.');
  for (const k of Object.keys(c)) if (!['rights', 'allow', 'limits', 'served'].includes(k)) throw invalid('UNKNOWN_FIELD', `context.${k}`, `context.${k} is not a field of this context.`);
  const x = c as { rights?: unknown; allow?: unknown; limits?: unknown; served?: unknown };
  return { rights: rightsOf(x.rights), allow: requiredAllowOf(x.allow), limits: limitsOf(x.limits), ...servedOf(x.served) };
}
export const JOB_ID = /^bt_[0-9a-f]{32}$/;            // edge-bff backtest.py JOB_ID ('bt_' + secrets.token_hex(16))
const HEX64 = /^[0-9a-f]{64}$/;
const ENDED: JobState[] = ['FINISHED', 'FAILED', 'CANCELLED'];

interface Job {
  id: string; status: JobStatus; gzip: Uint8Array | null; seq: number; t0: number;
  cancel: boolean; timer: NodeJS.Timeout | null; json_bytes: number | null;
  clock: PhaseClock; kind: JobKind;
  allow: Allow | null;          // the principal's: the job's error leaves through forAllow (access.ts)
}
/** What a job is, for its log lines (EXEC-MU-RUNTIME Phase 0, c_job per class): its mode, how many stocks and whether it
    reads the broker files; never the request itself. */
interface JobKind { mode: unknown; tickers: number; broker: boolean }

/** Where a job's time goes (EXEC-MU-RUNTIME Phase 0, verification/edge_multiuser/runtime/backtest.md section 7), logged
    with its job_end line as phases_ms: the milliseconds from one phase the job thread reports to the next, on this
    thread's clock as each progress message arrives (the thread posts every one, compute.ts), so the phases are the
    JobStatus phases edge-bff and the page see: start (the hand-over until the thread's first report), loading,
    signals, backtest, sensitivity, monte_carlo, finalizing (until the packed result arrived). A phase the job does not
    reach is absent. Logs only: no phase, result, check or limit depends on it. */
export class PhaseClock {
  private at: number; private phase = 'start';
  readonly ms: Record<string, number> = {};
  constructor(t0: number) { this.at = t0 }
  /** the phase now reported (the same phase again is no change) */
  report(phase: string, now = performance.now()): void {
    if (phase === this.phase) return;
    this.close(now);
    this.phase = phase;
  }
  /** the current phase ends now; the totals, rounded */
  stop(now = performance.now()): Record<string, number> {
    this.close(now);
    return Object.fromEntries(Object.entries(this.ms).map(([k, v]) => [k, Math.round(v)]));
  }
  private close(now: number): void { this.ms[this.phase] = (this.ms[this.phase] ?? 0) + (now - this.at); this.at = now }
}
/** The process's memory for a log line: resident now and the most since the process started (BT3, RSS per thread). */
const memory = () => ({ rss_bytes: process.memoryUsage.rss(), max_rss_bytes: process.resourceUsage().maxRSS * 1024 });

export interface WorkerApp {
  server: http.Server;
  listen(port?: number, host?: string): Promise<number>;
  close(): Promise<void>;
  /** EXEC-BACKTEST-LOAD: build the catalog now (at start), so the first page that asks does not wait for it */
  warm(): void;
  /** for tests: the threads and the current job */
  threads: { jobs: ComputeThread; previews: ComputeThread };
}

const send = (res: http.ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) => {
  const b = Buffer.from(JSON.stringify(body));
  res.writeHead(status, { 'content-type': 'application/json', 'content-length': String(b.length), 'cache-control': 'no-store', ...headers });
  res.end(b);
};
const fail = (res: http.ServerResponse, status: number, error: ErrorBody) => send(res, status, { error });

/** The body as JSON (null when empty), or 422 INVALID_JSON. */
function parseJson(body: Buffer | null): unknown {
  const text = body ? body.toString('utf8') : '';
  try { return text ? JSON.parse(text) : null } catch { throw new WorkerError(422, 'INVALID_JSON', 'The request body is not JSON.') }
}
const sameKey = (given: string | string[] | undefined, key: Buffer) => {
  if (typeof given !== 'string') return false;
  const g = Buffer.from(given);
  return g.length === key.length && crypto.timingSafeEqual(g, key);
};
/** Whether the caller has left (its connection closed before the answer was sent). Watched from the start of a
    route that waits for something (the reference lists) before it queues or starts work, so a caller that leaves
    during that wait queues nothing: the 'close' event is not repeated for a listener added after it (review V1). */
function callerWatch(res: http.ServerResponse): () => boolean {
  let left = false;
  res.once('close', () => { if (!res.writableFinished) left = true });
  return () => left || res.destroyed;
}
/** A promise that rejects with 504 TIMEOUT after `seconds` (and its timer, to clear). */
function deadline(seconds: number, what: string): { promise: Promise<never>; clear(): void } {
  let t: NodeJS.Timeout;
  const promise = new Promise<never>((_, no) => { t = setTimeout(() => no(new WorkerError(504, 'TIMEOUT', `${what} took longer than ${seconds} s.`)), seconds * 1000) });
  promise.catch(() => {});
  return { promise, clear: () => clearTimeout(t) };
}

export function createApp(cfg: Config): WorkerApp {
  const versions = { engine_version: ENGINE_VERSION, registry_version: REGISTRY_VERSION };
  const tc = threadConfig(cfg);
  const threads = { jobs: new ComputeThread('jobs', tc, versions), previews: new ComputeThread('previews', tc, versions) };
  // the HTTP thread's own client: reference lists, and IHSG's files for the catalog
  const client = new TerminalClient({ ...cfg.terminal, log: (event, fields) => log('info', event, { thread: 'http', ...fields }) });
  const key = Buffer.from(cfg.workerKey);
  const timeout = cfg.limits.timeout_seconds;
  let job: Job | null = null, starting = false;
  let replaced: string | null = null;                   // the FINISHED job the current one replaced: its result is gone

  // EXEC-BACKTEST-LOAD (K1): the reference lists and the catalog are kept per publication (catalog.ts ByPublication)
  const refsKept = new ByPublication<References>(client, async p => {
    const [tickers, brokers] = await Promise.all([client.reference('tickers'), client.reference('brokers')]);
    return { tickers: tickers.tickers, brokers, trade_flow_through: p?.trade_flow_through ?? null };   // EXEC-TRADE-FLOW-IND
  });
  const refs = () => refsKept.get();
  const catalog = new ByPublication(client, p => buildCatalog(client, cfg, versions, p));
  const within = async <T>(what: string, work: Promise<T>): Promise<T> => {
    const d = deadline(timeout, what);
    try { return await Promise.race([work, d.promise]) } finally { d.clear() }
  };

  /* ---- jobs ---- */
  const running = (j: Job) => !ENDED.includes(j.status.state);
  function end(j: Job, state: JobState, error: ErrorBody | null): void {
    if (!running(j)) return;
    if (j.timer) clearTimeout(j.timer);
    Object.assign(j.status, { state, error: error && forAllow(error, j.allow), finished_at: new Date().toISOString(), duration_ms: Math.round(performance.now() - j.t0) });
    log(state === 'FAILED' ? 'warn' : 'info', 'job_end', { job_id: j.id, state, code: error?.code ?? null, ms: j.status.duration_ms, result_bytes: j.status.result_bytes, json_bytes: j.json_bytes,
      ...j.kind, phases_ms: j.clock.stop(), ...memory() });
  }
  function settle(j: Job, e: unknown): void {
    if (e instanceof TaskFailed) {
      if (e.serial.cancelled) end(j, 'CANCELLED', null);
      else end(j, 'FAILED', e.serial.error);
    } else if (e instanceof ThreadStopped && e.reason === 'killed') {
      // the server killed the thread for this job's time; the state was set there
    } else if (e instanceof ThreadStopped) {
      end(j, 'FAILED', answerError(e).error);
    } else {
      log('error', 'job_settle_failed', errorFields(e, true));
      end(j, 'FAILED', { code: 'INTERNAL_ERROR', message: 'The worker failed; the error is in its log.' });
    }
  }
  function startJob(id: string, task: Extract<Task, { kind: 'job' }>, kind: JobKind): Job {
    const at = new Date().toISOString(), t0 = performance.now();
    const j: Job = {
      id, gzip: null, seq: 0, t0, cancel: false, timer: null, json_bytes: null, clock: new PhaseClock(t0), kind, allow: task.context.allow ?? null,
      status: { request_id: id, state: 'RUNNING', progress: { phase: 'queued', done: 0, total: 0 }, error: null, created_at: at, started_at: at, finished_at: null, duration_ms: null, result_bytes: null },
    };
    const { seq, done } = threads.jobs.run(task, p => { if (running(j)) { j.status.progress = p; j.clock.report(p.phase) } });
    j.seq = seq;
    j.timer = setTimeout(() => {
      if (!running(j)) return;
      end(j, j.cancel ? 'CANCELLED' : 'FAILED', j.cancel ? null : { code: 'TIMEOUT', message: `The backtest took longer than ${timeout} s.` });
      threads.jobs.kill().catch(e => log('error', 'thread_kill_failed', errorFields(e)));
    }, timeout * 1000);
    j.timer.unref();
    done.then((o: Outcome) => {
      if (!running(j) || o.kind !== 'job') return;
      if (j.cancel) { end(j, 'CANCELLED', null); return }               // asked to stop: the late result is dropped
      j.gzip = o.gzip; j.json_bytes = o.json_bytes;
      j.status.result_bytes = o.gzip.byteLength;
      j.status.progress = { phase: 'finalizing', done: 1, total: 1 };
      end(j, 'FINISHED', null);
    }, e => settle(j, e));
    log('info', 'job_start', { job_id: id, prior_trials: task.context.prior_trials.length, ...kind });
    return j;
  }

  /** The configuration a request is checked with: the worker's limits lowered to the plan's (access.ts applyLimits). */
  const within_plan = (limits: PlanLimits): Config => Object.keys(limits).length ? { ...cfg, limits: applyLimits(cfg.limits, limits) } : cfg;
  function checkJobBody(b: unknown): { job_id: string; request: unknown; prior_trials: { variant_hash: string; sharpe_daily: number }[]; owner_trials?: { variant_hash: string; sharpe_daily: number }[] } & Grants {
    if (!b || typeof b !== 'object' || Array.isArray(b)) throw invalid('INVALID_REQUEST', 'body', 'The body must be {job_id, request, context}.');
    const { job_id, request, context, ...rest } = b as Record<string, unknown>;
    const extra = Object.keys(rest)[0];
    if (extra) throw invalid('UNKNOWN_FIELD', extra, `${extra} is not a field of a job.`);
    if (typeof job_id !== 'string' || !JOB_ID.test(job_id)) throw invalid('INVALID_JOB_ID', 'job_id', 'job_id must be bt_ followed by 32 lowercase hex characters.');
    if (!context || typeof context !== 'object' || Array.isArray(context)) throw invalid('INVALID_CONTEXT', 'context', 'context is required.');
    const c = context as Record<string, unknown>;
    for (const k of Object.keys(c)) if (!['job_id', 'prior_trials', 'owner_trials', 'rights', 'allow', 'limits', 'served'].includes(k)) throw invalid('UNKNOWN_FIELD', `context.${k}`, `context.${k} is not a field of the job context.`);
    if (c.job_id !== job_id) throw invalid('INVALID_CONTEXT', 'context.job_id', 'context.job_id must equal job_id.');
    if (!Array.isArray(c.prior_trials)) throw invalid('INVALID_CONTEXT', 'context.prior_trials', 'context.prior_trials must be a list.');
    if (c.owner_trials !== undefined && !Array.isArray(c.owner_trials)) throw invalid('INVALID_CONTEXT', 'context.owner_trials', 'context.owner_trials must be a list.');
    const trialsOf = (list: unknown[], name: string) => list.map((t: unknown, k: number) => {
      const f = `context.${name}[${k}]`, x = t as Record<string, unknown>;
      if (!t || typeof t !== 'object' || Array.isArray(t) || Object.keys(x).some(n => n !== 'variant_hash' && n !== 'sharpe_daily'))
        throw invalid('INVALID_CONTEXT', f, `${f} must be {variant_hash, sharpe_daily}.`);
      if (typeof x.variant_hash !== 'string' || !HEX64.test(x.variant_hash)) throw invalid('INVALID_CONTEXT', `${f}.variant_hash`, `${f}.variant_hash must be a sha256 hex string.`);
      if (typeof x.sharpe_daily !== 'number' || !Number.isFinite(x.sharpe_daily)) throw invalid('INVALID_CONTEXT', `${f}.sharpe_daily`, `${f}.sharpe_daily must be a finite number.`);
      return { variant_hash: x.variant_hash, sharpe_daily: x.sharpe_daily };
    });
    const prior_trials = trialsOf(c.prior_trials, 'prior_trials');
    // K6 a: the owner's trials across lines (absent from an edge-bff before it: no owner-wide deflated Sharpe)
    const owner_trials = c.owner_trials === undefined ? undefined : trialsOf(c.owner_trials as unknown[], 'owner_trials');
    return { job_id, request, prior_trials, owner_trials, rights: rightsOf(c.rights), allow: requiredAllowOf(c.allow), limits: limitsOf(c.limits), ...servedOf(c.served) };
  }

  /* ---- previews: one at a time on the preview thread, the next ones wait in arrival order ---- */
  interface Waiting {
    task: Task; ok(o: Outcome): void; no(e: unknown): void; gone: boolean; seq: number | null;
    /* EXEC-MU-RUNTIME Phase 0 (backtest.md section 7, BT2): when it was queued, when its computation started, how many
       previews were ahead of it, and what its preview_end line says besides */
    queued: number; started: number | null; ahead: number; info: PreviewInfo; logged: boolean;
  }
  interface PreviewInfo { refs_ms: number; tickers: number | null }
  const queue: Waiting[] = [];
  let previewing: Waiting | null = null;
  /** One preview_end line per queued preview, when its caller got its answer or left: preview_wait_ms, the wait in the
      queue (until now for one that never started); compute_ms, from its start on the preview thread (null when it
      never started); outcome ok, failed (code: the error's), timeout or left (the caller went away, queued or
      computing). Logs only: the queue, the answers and the deadline are as before. */
  function previewEnd(w: Waiting, outcome: 'ok' | 'failed' | 'timeout' | 'left', code: string | null = null): void {
    if (w.logged) return;
    w.logged = true;
    const now = performance.now();
    log('info', 'preview_end', { outcome, code, preview_wait_ms: Math.round((w.started ?? now) - w.queued),
      compute_ms: w.started === null ? null : Math.round(now - w.started), ahead: w.ahead, ...w.info, ...memory() });
  }
  function nextPreview(): void {
    if (previewing) return;
    const w = queue.shift();
    if (!w) return;
    previewing = w;
    w.started = performance.now();
    const { seq, done } = threads.previews.run(w.task);
    w.seq = seq;
    done.then(w.ok, w.no).finally(() => { previewing = null; nextPreview() });
  }
  function preview(task: Task, res: http.ServerResponse, info: PreviewInfo): Promise<Outcome> {
    return new Promise<Outcome>((ok, no) => {
      const w: Waiting = { task, ok, no, gone: false, seq: null, queued: performance.now(), started: null, ahead: queue.length + (previewing ? 1 : 0), info, logged: false };
      const d = deadline(timeout, 'The signals preview');
      d.promise.catch(e => {
        if (w.gone) return;
        w.gone = true;
        const k = queue.indexOf(w);
        if (k >= 0) queue.splice(k, 1);
        else if (previewing === w) threads.previews.kill().catch(err => log('error', 'thread_kill_failed', errorFields(err)));
        previewEnd(w, 'timeout', 'TIMEOUT');
        no(e);
      });
      // the caller gave up (edge-bff's own timeout): stop computing for nobody
      res.on('close', () => {
        if (w.gone || res.writableFinished) return;
        w.gone = true;
        previewEnd(w, 'left');
        const k = queue.indexOf(w);
        if (k >= 0) queue.splice(k, 1);
        else if (previewing === w && w.seq !== null) threads.previews.cancel(w.seq);
      });
      w.ok = o => { d.clear(); if (!w.gone) { w.gone = true; previewEnd(w, 'ok'); ok(o) } };
      w.no = e => { d.clear(); if (!w.gone) { w.gone = true; previewEnd(w, 'failed', answerError(e).error.code); no(e) } };
      queue.push(w);
      nextPreview();
    });
  }

  /* ---- routes ---- */
  async function route(req: http.IncomingMessage, res: http.ServerResponse, path: string, raw: Buffer | null, granted: { allow: Allow | null }): Promise<void> {
    const method = req.method ?? 'GET';
    const allow = (m: string) => { if (method !== m) throw new WorkerError(405, 'METHOD_NOT_ALLOWED', `Use ${m}.`) };
    if (path === '/health') { allow('GET'); return send(res, 200, { ok: true, ...versions }) }
    if (!sameKey(req.headers[KEY_HEADER], key)) return fail(res, 401, { code: 'UNAUTHORIZED' });

    if (path === '/v1/catalog') { allow('GET'); return send(res, 200, await within('The catalog', catalog.get())) }
    if (path === '/v1/validate') {
      allow('POST');
      const body = parseJson(raw) as { request?: unknown; context?: unknown } | null;
      if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(k => k !== 'request' && k !== 'context')) throw invalid('INVALID_REQUEST', 'body', 'The body must be {request, context}.');
      const g = contextGrants(body.context), planned = within_plan(g.limits);
      granted.allow = g.allow;                                             // every refusal from here on leaves through forAllow
      const out = await within('The validation', (async () => {
        const list = await refs(), checked = checkRequest(body.request, list, planned, new Set(g.rights), g.allow);
        faceOnly(body.request, g.served);
        const q = canonicalRequest(body.request as BacktestRequest);        // the picked stocks in ticker order (PF3)
        await checkPublished(q, checked, list, { client, config: planned });
        // the hash and lineage forms (canonical.ts, K7 a, Stage C F4), as the job hashes
        const [lineage_key, variant_hash] = await Promise.all([lineageKey(lineageForm(q)), variantHash(hashForm(q))]);
        return { ok: true, lineage_key, variant_hash, tickers: checked.tickers };
      })());
      return send(res, 200, out);
    }
    if (path === '/v1/signals') {
      allow('POST');
      // EXEC-BACKTEST-REVAMP P5: {request, context} as /v1/jobs. The bare request an edge-bff from before P5 sent was
      // read until step 3 of the 3b deploy order (CONTRACT 8b "3b follow-up"): it carries no allow, so it is refused
      // INVALID_CONTEXT context.allow, as a wrapped body without allow is
      const raw0 = parseJson(raw), wrapped = !!raw0 && typeof raw0 === 'object' && !Array.isArray(raw0) && 'request' in raw0;
      if (!wrapped && !!raw0 && typeof raw0 === 'object' && !Array.isArray(raw0) && 'schema_version' in raw0)
        throw invalid('INVALID_CONTEXT', 'context.allow', `The body is a bare signals request with no context: send {request: <the preview request>, context: {rights, allow, limits}}; ${ALLOW_HOW}.`);
      if (!wrapped || Object.keys(raw0 as object).some(k => k !== 'request' && k !== 'context')) throw invalid('INVALID_REQUEST', 'body', 'The body must be {request, context}.');
      const body = (raw0 as { request: unknown }).request, g = contextGrants((raw0 as { context?: unknown }).context);
      granted.allow = g.allow;
      const left = callerWatch(res), asked = performance.now();
      faceOnly(body, g.served);
      const list = await within('The reference list', refs());
      if (left()) return;                                                // nobody waits for it: never queued
      const picked = (body as { tickers?: unknown } | null)?.tickers;
      const o = await preview({ kind: 'signals', request: body, refs: list, rights: g.rights, allow: g.allow, limits: g.limits }, res,
        { refs_ms: Math.round(performance.now() - asked), tickers: Array.isArray(picked) ? picked.length : null });
      return send(res, 200, o.kind === 'signals' ? o.preview : null);
    }
    if (path === '/v1/jobs') {
      allow('POST');
      const b = checkJobBody(parseJson(raw));
      granted.allow = b.allow;
      if (job && job.id === b.job_id) return send(res, 202, { job_id: b.job_id });
      if (starting || (job && running(job))) return fail(res, 409, { code: 'BUSY', message: 'Another backtest is running.' });
      starting = true;
      const left = callerWatch(res);
      let list: References, checked: CheckedRequest;
      try { list = await within('The validation', refs()); checked = checkRequest(b.request, list, within_plan(b.limits), new Set(b.rights), b.allow); faceOnly(b.request, b.served) }
      finally { starting = false }
      if (left()) return;                                                // nobody waits for its 202: never started
      if (job && running(job)) return fail(res, 409, { code: 'BUSY', message: 'Another backtest is running.' });
      replaced = job && job.status.state === 'FINISHED' ? job.id : null;
      job = startJob(b.job_id, { kind: 'job', request: b.request, context: { prior_trials: b.prior_trials, ...(b.owner_trials ? { owner_trials: b.owner_trials } : {}), rights: b.rights, allow: b.allow, limits: b.limits, ...(b.served ? { served: b.served } : {}) }, refs: list },   // the previous job and its result are dropped
        { mode: (b.request as { mode?: unknown }).mode, tickers: checked.tickers.length, broker: checked.broker });
      return send(res, 202, { job_id: b.job_id });
    }
    const m = /^\/v1\/jobs\/([^/]+)(\/result|\/cancel)?$/.exec(path);
    if (m) {
      const [, id, sub] = m;
      allow(sub === '/cancel' ? 'POST' : 'GET');
      const j = job && job.id === id ? job : null;
      if (!j && sub === '/result' && id === replaced) return fail(res, 410, { code: 'RESULT_GONE', message: 'A newer backtest has started on the worker; this result is no longer kept.' });
      if (!j) return fail(res, 404, { code: 'UNKNOWN_JOB' });
      if (!sub) return send(res, 200, j.status);
      if (sub === '/cancel') {
        if (running(j)) { j.cancel = true; threads.jobs.cancel(j.seq); log('info', 'job_cancel', { job_id: j.id }) }
        return send(res, 202, j.status);
      }
      if (j.status.state !== 'FINISHED') return fail(res, 409, { code: 'NOT_FINISHED' });
      const gz = j.gzip as Uint8Array;                                   // a FINISHED job has its result until it is replaced
      res.writeHead(200, { 'content-type': 'application/json', 'content-encoding': 'gzip', 'content-length': String(gz.byteLength), 'cache-control': 'no-store' });
      res.end(gz);
      return;
    }
    throw new WorkerError(404, 'NOT_FOUND', 'No such route.');
  }

  /** The answer of a failed request: a compute thread's error as the thread gave it, else errors.ts. */
  function answerError(e: unknown): { status: number; error: ErrorBody; known: boolean } {
    if (e instanceof TaskFailed) return e.serial;
    if (e instanceof ThreadStopped) return { status: 500, known: true, error: e.code === 'ERR_WORKER_OUT_OF_MEMORY'
      ? { code: 'OUT_OF_MEMORY', message: 'The computation ran out of memory; choose fewer stocks or a shorter period.' }
      : { code: 'INTERNAL_ERROR', message: 'The compute thread stopped; the error is in the worker log.' } };
    return toApiError(e);
  }

  const server = http.createServer((req, res) => {
    const t0 = performance.now(), path = (req.url ?? '/').split('?')[0];
    if (path !== '/health') res.once('close', () => log('info', 'http', { method: req.method, path, status: res.statusCode, ms: Math.round(performance.now() - t0) }));
    const granted: { allow: Allow | null } = { allow: null };     // the principal's allow once its body is read
    const failed = (e: unknown) => {
      const a = answerError(e);
      if (!a.known) log('error', 'request_failed', { path, ...errorFields(e, true) });
      if (res.destroyed) return;                                         // the caller is gone (a cancelled preview)
      if (!res.headersSent) fail(res, a.status, forAllow(a.error, granted.allow)); else res.destroy();
    };
    // the answer goes out once the request has been read to its end, so its connection stays usable for the caller's
    // pool (Node closes a connection whose request body was left unread); the body of a caller without the key, and
    // of /health, is read and dropped.
    const keep = path !== '/health' && sameKey(req.headers[KEY_HEADER], key), parts: Buffer[] = [];
    if (keep) req.on('data', (c: Buffer) => parts.push(c)); else req.resume();
    req.on('end', () => route(req, res, path, keep && parts.length ? Buffer.concat(parts) : null, granted).catch(failed));
    req.on('error', () => res.destroy());
  });
  server.keepAliveTimeout = 5000;

  return {
    server, threads,
    warm: () => { catalog.get().catch(e => log('warn', 'catalog_warm_failed', { error: (e as Error)?.name, code: (e as { code?: string })?.code })) },
    listen: (port = cfg.port, host = '0.0.0.0') => new Promise((ok, no) => {
      server.once('error', no);
      server.listen(port, host, () => { server.off('error', no); ok((server.address() as { port: number }).port) });
    }),
    close: async () => {
      await new Promise<void>(ok => { server.close(() => ok()); server.closeAllConnections() });
      await Promise.all([threads.jobs.kill(), threads.previews.kill()]);
    },
  };
}

async function main(): Promise<void> {
  let cfg: Config;
  try { cfg = loadConfig() } catch (e) { log('error', 'config_invalid', { message: (e as Error).message }); process.exit(1) }
  const reg = await checkRegistry();
  if (!reg.ok) { log('error', 'registry_mismatch', { registry_version: reg.expected, sources_hash: reg.found }); process.exit(1) }
  const grammar = grammarProblems(REPO_ROOT);                     // EXEC-BACKTEST-REVAMP P1: the Screener's grammar
  if (grammar.length) { log('error', 'grammar_mismatch', { problems: grammar }); process.exit(1) }
  const app = createApp(cfg);
  const port = await app.listen();
  log('info', 'start', { ...describeConfig(cfg), port, engine_version: ENGINE_VERSION, registry_version: REGISTRY_VERSION, node: process.version });
  app.warm();
  const stop = (signal: string) => { log('info', 'stop', { signal }); app.close().finally(() => process.exit(0)) };
  process.once('SIGTERM', () => stop('SIGTERM'));
  process.once('SIGINT', () => stop('SIGINT'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
