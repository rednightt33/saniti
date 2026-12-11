/* The broker-pnl-worker's configuration, read once from the environment and checked (the screener-worker's convention,
   apps/screener-worker/src/config.ts): every limit is a variable with NO default, so the service does not start without
   it, and a missing or invalid variable is an error naming the variable, never its value (the keys are secrets). PORT
   has the repository's default (8080); BROKER_PNL_CACHE_DIR, BROKER_PNL_IDLE_POLL_S and BROKER_PNL_IDLE_DROP_S are
   optional. README.md "Configuration" lists the measured values.

   PORT                            HTTP port
   BROKER_PNL_WORKER_KEY           shared secret edge-bff sends as x-broker-pnl-worker-key (>= 32 characters)
   TERMINAL_URL                    terminal-api origin (private network), without user name, password or path
   TERMINAL_PROXY_KEY              the worker's own service key (>= 32 characters), the reference
                                   ${{terminal-api.TERMINAL_SERVICE_KEY_BROKER_PNL_WORKER}} (account
                                   broker-pnl-worker@terminal.local, UD132), never the EDGE gateway key: GET /state,
                                   POST /xsection, GET and POST /broker_pnl, sent as x-terminal-proxy-key
   BROKER_PNL_FILE_ORIGIN          the bucket origin every presigned URL must have (terminal.ts fileOriginOf)
   BROKER_PNL_DOWNLOAD_CONCURRENCY HTTP requests in flight to terminal-api and the bucket
   BROKER_PNL_DOWNLOAD_RETRIES     retries of a network error or a 5xx
   BROKER_PNL_RETRY_BASE_MS        backoff base: retry k waits base x 2^k
   BROKER_PNL_HTTP_TIMEOUT_MS      longest one HTTP request may take, body included
   BROKER_PNL_MAX_FILE_BYTES       gzip bytes of one file (checked on the index before any grant)
   BROKER_PNL_MAX_INFLATED_BYTES   bytes one file may inflate to (the price file is the largest)
   BROKER_PNL_PRICE_HEAP_MB        the V8 old-generation limit of the thread that reads the price file (it parses the
                                   whole file and hands back the closes; its heap is released when it ends)
   BROKER_PNL_CACHE_DIR            optional: the directory of the file cache by sha256 (terminal.ts DiskCache); with it
                                   BROKER_PNL_CACHE_DIR_BYTES
   BROKER_PNL_OLD_DAYS             broker days outside the presets' window kept in memory after a Custom range read them
                                   (least recently used out)
   BROKER_PNL_QUEUE                requests waiting, every owner together (429 busy beyond)
   BROKER_PNL_OWNER_QUEUE          requests of one owner tag waiting (429 busy beyond)
   BROKER_PNL_OWNER_INFLIGHT       requests of one owner tag computing at once (its lane)
   BROKER_PNL_RUNNING              requests computing at once on the replica
   BROKER_PNL_CUSTOM_RUNNING       Custom requests computing at once (each holds an answer of up to MAX_CUSTOM_BYTES)
   BROKER_PNL_AGGREGATE_DEADLINE_MS longest an aggregate may take from arrival, queue included (504 beyond)
   BROKER_PNL_CUSTOM_DEADLINE_MS   longest a Custom request may take from arrival (old days read from storage included)
   BROKER_PNL_AGGREGATE_CACHE      aggregate answers kept per snapshot (least recently used out)
   BROKER_PNL_CUSTOM_CACHE         Custom answers kept (each up to MAX_CUSTOM_BYTES)
   BROKER_PNL_MAX_REQUEST_BYTES    bytes of one request body
   BROKER_PNL_IDLE_POLL_S          optional (default 300; 0 = the behaviour before UD203: both parts load at start and
                                   poll all day): UD203, the user 2026-12-11. A part (the Broker P&L, the Leaderboard)
                                   loads on the first request that names it and polls /state only while a request named
                                   it in this many seconds, so the service sends nothing when nobody uses it and Railway
                                   can put it to sleep (demand.ts)
   BROKER_PNL_IDLE_DROP_S          optional (default 900; 0 = never): a part not asked for this many seconds lets its
                                   days go (at least BROKER_PNL_IDLE_POLL_S: a part that still polls would load them
                                   again at once) */
import { fileOriginOf } from '../../backtest-worker/src/terminal.ts';
import type { TerminalOptions } from '../../backtest-worker/src/terminal.ts';

export const DEFAULT_PORT = 8080;
export const KEY_MIN_LENGTH = 32;

export interface Limits {
  max_file_bytes: number; max_inflated_bytes: number; price_heap_mb: number; old_days: number;
  queue: number; owner_queue: number; owner_inflight: number; running: number; custom_running: number;
  aggregate_deadline_ms: number; custom_deadline_ms: number; aggregate_cache: number; custom_cache: number;
  max_request_bytes: number;
  idle_poll_s: number; idle_drop_s: number;
}
export interface Config { port: number; workerKey: string; terminal: TerminalOptions; limits: Limits }

type Env = Record<string, string | undefined>;

/** The configuration, or an Error naming the first variable that is missing or invalid. */
export function loadConfig(env: Env = process.env): Config {
  const raw = (k: string) => (env[k] ?? '').trim();
  const need = (k: string) => { const v = raw(k); if (!v) throw new Error(`${k} is required.`); return v };
  const whole = (k: string, min: number, def?: number) => {
    const s = raw(k);
    if (!s) { if (def === undefined) throw new Error(`${k} is required.`); return def }
    const v = Number(s);
    if (!/^\d+$/.test(s) || !Number.isSafeInteger(v) || v < min) throw new Error(`${k} must be a whole number of at least ${min}.`);
    return v;
  };
  const port = whole('PORT', 1, DEFAULT_PORT);
  if (port > 65535) throw new Error('PORT must be a whole number from 1 to 65535.');
  const workerKey = need('BROKER_PNL_WORKER_KEY');
  if (workerKey.length < KEY_MIN_LENGTH) throw new Error(`BROKER_PNL_WORKER_KEY must be at least ${KEY_MIN_LENGTH} characters.`);
  const url = need('TERMINAL_URL').replace(/\/+$/, '');
  let parsed: URL | null = null;
  try { parsed = new URL(url) } catch { /* refused below */ }
  if (!parsed || !/^https?:\/\/[^/?#]+$/.test(url)) throw new Error('TERMINAL_URL must be an http(s) origin without a path.');
  if (parsed.username || parsed.password) throw new Error('TERMINAL_URL must not contain a user name or password.');
  const proxyKey = need('TERMINAL_PROXY_KEY');
  if (proxyKey.length < 32) throw new Error('TERMINAL_PROXY_KEY must be at least 32 characters.');
  const fileOrigin = need('BROKER_PNL_FILE_ORIGIN');
  if (!fileOriginOf(fileOrigin)) throw new Error('BROKER_PNL_FILE_ORIGIN must be scheme://host[:port], http or https, the host lowercase and optionally starting with *.');
  const limits: Limits = {
    max_file_bytes: whole('BROKER_PNL_MAX_FILE_BYTES', 1),
    max_inflated_bytes: whole('BROKER_PNL_MAX_INFLATED_BYTES', 1),
    price_heap_mb: whole('BROKER_PNL_PRICE_HEAP_MB', 64),
    old_days: whole('BROKER_PNL_OLD_DAYS', 0),
    queue: whole('BROKER_PNL_QUEUE', 1),
    owner_queue: whole('BROKER_PNL_OWNER_QUEUE', 1),
    owner_inflight: whole('BROKER_PNL_OWNER_INFLIGHT', 1),
    running: whole('BROKER_PNL_RUNNING', 1),
    custom_running: whole('BROKER_PNL_CUSTOM_RUNNING', 1),
    aggregate_deadline_ms: whole('BROKER_PNL_AGGREGATE_DEADLINE_MS', 1),
    custom_deadline_ms: whole('BROKER_PNL_CUSTOM_DEADLINE_MS', 1),
    aggregate_cache: whole('BROKER_PNL_AGGREGATE_CACHE', 0),
    custom_cache: whole('BROKER_PNL_CUSTOM_CACHE', 0),
    max_request_bytes: whole('BROKER_PNL_MAX_REQUEST_BYTES', 64),
    idle_poll_s: whole('BROKER_PNL_IDLE_POLL_S', 0, 300),
    idle_drop_s: whole('BROKER_PNL_IDLE_DROP_S', 0, 900),
  };
  if (limits.idle_drop_s && limits.idle_drop_s < limits.idle_poll_s) throw new Error('BROKER_PNL_IDLE_DROP_S must be 0 or at least BROKER_PNL_IDLE_POLL_S (a part that still polls would load its days again at once).');
  if (limits.custom_running > limits.running) throw new Error('BROKER_PNL_CUSTOM_RUNNING must be at most BROKER_PNL_RUNNING (a Custom request computes in one of the replica\'s slots).');
  if (limits.owner_queue > limits.queue) throw new Error('BROKER_PNL_OWNER_QUEUE must be at most BROKER_PNL_QUEUE.');
  const cacheDir = raw('BROKER_PNL_CACHE_DIR') || undefined;
  const terminal: TerminalOptions = {
    url, proxyKey, cacheBytes: 0, cacheDir, cacheDirBytes: cacheDir ? whole('BROKER_PNL_CACHE_DIR_BYTES', 1) : undefined,
    concurrency: whole('BROKER_PNL_DOWNLOAD_CONCURRENCY', 1), retries: whole('BROKER_PNL_DOWNLOAD_RETRIES', 0),
    retryBaseMs: whole('BROKER_PNL_RETRY_BASE_MS', 0), timeoutMs: whole('BROKER_PNL_HTTP_TIMEOUT_MS', 1),
    fileOrigin, maxFileBytes: limits.max_inflated_bytes,
  };
  return { port, workerKey, terminal, limits };
}

/** What may be logged of a configuration: no key, no URL credentials. */
export function describeConfig(c: Config): Record<string, unknown> {
  const t = c.terminal;
  return {
    port: c.port, limits: c.limits,
    terminal: { origin: new URL(t.url).origin, file_origin: t.fileOrigin, cache_dir: !!t.cacheDir, cache_dir_bytes: t.cacheDirBytes ?? null,
      concurrency: t.concurrency, retries: t.retries, retry_base_ms: t.retryBaseMs, timeout_ms: t.timeoutMs },
  };
}
