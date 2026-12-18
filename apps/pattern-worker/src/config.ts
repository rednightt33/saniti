/* The pattern-worker's configuration (EXEC-CHART-PATTERNS CP55 B), read once from the environment and checked, in the
   screener-worker's style (apps/screener-worker/src/config.ts): every limit is a variable with NO default, the service
   does not start without it, and a missing or invalid variable is an error that names the variable, never its value (the
   keys are secrets). PORT has the repository's default (8080) and PATTERN_IDLE_POLL_S its own (300).

   PORT                         HTTP port
   PATTERN_WORKER_KEY           shared secret edge-bff sends as x-pattern-worker-key (>= 32 characters, as edge-bff
                                config.py requires of the same value)
   TERMINAL_URL                 terminal-api origin (private network), without user name, password or path
   TERMINAL_PROXY_KEY           the key the worker sends terminal-api (>= 32 characters): GET /state, POST /xsection,
                                GET /manifest, GET /reference/tickers
   PATTERN_FILE_ORIGIN          the bucket origin every presigned URL must have (terminal.ts fileOriginOf:
                                scheme://host[:port], a host may start with '*.')
   PATTERN_THREADS              compute threads (worker_threads) that run the scans; every one of them scans
   PATTERN_THREAD_HEAP_MB       each compute and builder thread's V8 old-generation limit in MB; a thread that needs more
                                stops alone and is started again
   PATTERN_CACHE_DIR            optional: the directory of the file cache by sha256 (the container's own disk); with it
                                PATTERN_CACHE_DIR_BYTES
   PATTERN_DOWNLOAD_CONCURRENCY HTTP requests in flight to terminal-api and the bucket (the /manifest reads)
   PATTERN_DOWNLOAD_RETRIES     retries of a network error or a 5xx; also the quick retries of a skewed /xsection
   PATTERN_RETRY_BASE_MS        backoff base: retry k waits base x 2^k
   PATTERN_HTTP_TIMEOUT_MS      longest one HTTP request to terminal-api or the bucket may take, body included
   PATTERN_DEADLINE_MS          bounds no wait since 2026-12-18: it bounded the chart's bars route, removed then (the
                                page reads the candles from the published files, EXEC-CHART-PATTERNS CP70 B); still read
                                and required until it is taken off the service (a scan's chunks keep CHUNK_DEADLINE_MS)
   PATTERN_SCANS_KEEP           finished scans kept in memory, each one timeframe's scan of one profile on one
                                publication (the least recently used go first; a scan running is never dropped)
   PATTERN_MAX_FILE_BYTES       gzip bytes of one xsection file (checked on the index before any grant)
   PATTERN_MAX_INFLATED_BYTES   bytes one file may inflate to (TerminalClient maxFileBytes, inflateVerified)
   PATTERN_MAX_REFRESH_BYTES    gzip bytes one refresh may download in total
   PATTERN_MAX_REQUEST_BYTES    bytes of one request body
   PATTERN_IDLE_POLL_S          optional (default 300; 0 = never pause): with a publication loaded, the /state poll
                                pauses after this many seconds without a keyed request, so the service sends nothing and
                                Railway can put it to sleep (EXEC-U4-WORKERS); the next keyed request resumes it */
import { fileOriginOf } from '../../backtest-worker/src/terminal.ts';
import type { TerminalOptions } from '../../backtest-worker/src/terminal.ts';

export const DEFAULT_PORT = 8080;
export const DEFAULT_IDLE_POLL_S = 300;
export const KEY_MIN_LENGTH = 32;

export interface Limits {
  deadline_ms: number; scans_keep: number; max_file_bytes: number; max_inflated_bytes: number; max_refresh_bytes: number;
  max_request_bytes: number;
}
export interface Config {
  port: number;
  workerKey: string;
  threads: number;
  threadHeapMb: number;
  terminal: TerminalOptions;          // the backtest worker's client options (maxFileBytes = PATTERN_MAX_INFLATED_BYTES)
  limits: Limits;
  idlePollS: number;
}

type Env = Record<string, string | undefined>;

/** The variables loadConfig reads, each with whether it is required (README.md "Configuration" lists the same). */
export const VARIABLES: readonly [string, boolean][] = [
  ['PORT', false], ['PATTERN_WORKER_KEY', true], ['TERMINAL_URL', true], ['TERMINAL_PROXY_KEY', true], ['PATTERN_FILE_ORIGIN', true],
  ['PATTERN_THREADS', true], ['PATTERN_THREAD_HEAP_MB', true], ['PATTERN_CACHE_DIR', false], ['PATTERN_CACHE_DIR_BYTES', false],
  ['PATTERN_DOWNLOAD_CONCURRENCY', true], ['PATTERN_DOWNLOAD_RETRIES', true], ['PATTERN_RETRY_BASE_MS', true],
  ['PATTERN_HTTP_TIMEOUT_MS', true], ['PATTERN_DEADLINE_MS', true], ['PATTERN_SCANS_KEEP', true], ['PATTERN_MAX_FILE_BYTES', true],
  ['PATTERN_MAX_INFLATED_BYTES', true], ['PATTERN_MAX_REFRESH_BYTES', true], ['PATTERN_MAX_REQUEST_BYTES', true],
  ['PATTERN_IDLE_POLL_S', false],
];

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
  const workerKey = need('PATTERN_WORKER_KEY');
  if (workerKey.length < KEY_MIN_LENGTH) throw new Error(`PATTERN_WORKER_KEY must be at least ${KEY_MIN_LENGTH} characters.`);
  const url = need('TERMINAL_URL').replace(/\/+$/, '');
  let parsed: URL | null = null;
  try { parsed = new URL(url) } catch { /* refused below */ }
  if (!parsed || !/^https?:\/\/[^/?#]+$/.test(url)) throw new Error('TERMINAL_URL must be an http(s) origin without a path.');
  if (parsed.username || parsed.password) throw new Error('TERMINAL_URL must not contain a user name or password.');
  const proxyKey = need('TERMINAL_PROXY_KEY');
  if (proxyKey.length < KEY_MIN_LENGTH) throw new Error(`TERMINAL_PROXY_KEY must be at least ${KEY_MIN_LENGTH} characters.`);
  const fileOrigin = need('PATTERN_FILE_ORIGIN');
  if (!fileOriginOf(fileOrigin)) throw new Error('PATTERN_FILE_ORIGIN must be scheme://host[:port], http or https, the host lowercase and optionally starting with *.');
  const cacheDir = raw('PATTERN_CACHE_DIR') || undefined;
  const limits: Limits = {
    deadline_ms: whole('PATTERN_DEADLINE_MS', 1),
    scans_keep: whole('PATTERN_SCANS_KEEP', 1),
    max_file_bytes: whole('PATTERN_MAX_FILE_BYTES', 1),
    max_inflated_bytes: whole('PATTERN_MAX_INFLATED_BYTES', 1),
    max_refresh_bytes: whole('PATTERN_MAX_REFRESH_BYTES', 1),
    max_request_bytes: whole('PATTERN_MAX_REQUEST_BYTES', 1),
  };
  const terminal: TerminalOptions = {
    url, proxyKey, cacheBytes: 0, cacheDir, cacheDirBytes: cacheDir ? whole('PATTERN_CACHE_DIR_BYTES', 1) : undefined,
    concurrency: whole('PATTERN_DOWNLOAD_CONCURRENCY', 1), retries: whole('PATTERN_DOWNLOAD_RETRIES', 0),
    retryBaseMs: whole('PATTERN_RETRY_BASE_MS', 0), timeoutMs: whole('PATTERN_HTTP_TIMEOUT_MS', 1),
    fileOrigin, maxFileBytes: limits.max_inflated_bytes,
  };
  return { port, workerKey, threads: whole('PATTERN_THREADS', 1), threadHeapMb: whole('PATTERN_THREAD_HEAP_MB', 64), terminal, limits,
           idlePollS: whole('PATTERN_IDLE_POLL_S', 0, DEFAULT_IDLE_POLL_S) };
}

/** What may be logged of a configuration: no key, no URL credentials. */
export function describeConfig(c: Config): Record<string, unknown> {
  const t = c.terminal;
  return {
    port: c.port, threads: c.threads, thread_heap_mb: c.threadHeapMb, limits: c.limits, idle_poll_s: c.idlePollS,
    terminal: { origin: new URL(t.url).origin, file_origin: t.fileOrigin, max_file_bytes: t.maxFileBytes, cache_dir: !!t.cacheDir,
      cache_dir_bytes: t.cacheDirBytes ?? null, concurrency: t.concurrency, retries: t.retries, retry_base_ms: t.retryBaseMs, timeout_ms: t.timeoutMs },
  };
}
