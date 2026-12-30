/* The alert worker's configuration, read once from the environment and checked; a missing or invalid variable is an
   error that names the variable, never its value (the keys and the Redis URL are secrets).

   PORT                          HTTP port (default 8080, the port Railway routes to)
   ALERT_WORKER_KEY              shared secret edge-bff sends as x-alert-worker-key (>= 32 characters, as edge-bff
                                 config.py requires of ALERT_WORKER_KEY)
   TERMINAL_URL                  terminal-api origin (private network), without user name, password or path
   TERMINAL_PROXY_KEY            the gateway key (>= 32 characters): GET /bundle, /manifest, /reference
   ALERT_FILE_ORIGIN             the bucket origin every presigned URL must have (terminal.ts fileOriginOf)
   LIVE_REDIS_URL                optional: the read-only Redis user of idx-redis-worker (redis:// or rediss://), as
                                 edge-bff's live_redis_url; without it the alerts read the published bars only (the
                                 newest bar is then the last published one, closed: a bar or minute trigger waits for it)
   ASSET_REDIS_URL               optional: the read-only Redis user of asset-redis-worker and asset-derivative-feed (Redis-Assets), for the
                                 alerts of coins (EXEC-COIN-ALERTS); without it they read the published candles, a day behind
   ALERT_EVAL_SECONDS            seconds between two readings of every alert (default 15, 5..300)
   ALERT_CYCLE_BUDGET_MS         the longest one reading of every alert should take (default 5000, 100..300000; the
                                 load test's budget, EXEC-ALERT-LINE-GAP step 7): /health counts the readings in a row
                                 over it (slow_cycles), and edge-bff's watcher (app/alert_health.py) tells Telegram
   ALERT_CYCLE_HARD_MS           a reading still running after this long stops the process, which Railway starts again
                                 (check round r2 L-02: a hang is not waited out; default 600000, 60000..3600000)
   ALERT_REFRESH_SECONDS         seconds a ticker's published files are kept before terminal-api is asked again
                                 (default 300, 30..3600; files are cached by hash, so a reread is one manifest)
   ALERT_CACHE_BYTES             memory cache of the published files as downloaded (gzip; default 67108864). The worker
                                 keeps each ticker's decoded bars itself and reads a file again only when terminal-api
                                 names a new one (market.ts TerminalHistory), so this cache serves little: a price file
                                 two frames of a ticker share. It was 256 MB, held for as long as the process ran
   ALERT_DOWNLOAD_CONCURRENCY    HTTP requests in flight to terminal-api and the bucket (default 6)
   ALERT_HTTP_TIMEOUT_MS         longest one HTTP request may take (default 20000)
   ALERT_MAX_REQUEST_BYTES       bytes of one request body (default 16777216: a feed of every alert of a site)
   ALERT_MAX_INFLATED_BYTES      bytes one file may inflate to (default 268435456) */
import { fileOriginOf } from '../../backtest-worker/src/terminal.ts';
import type { TerminalOptions } from '../../backtest-worker/src/terminal.ts';

export const KEY_MIN_LENGTH = 32;
export interface Config {
  port: number; workerKey: string; terminal: TerminalOptions; redisUrl: string | null; assetRedisUrl: string | null;
  evalSeconds: number; refreshSeconds: number; maxRequestBytes: number; cycleBudgetMs: number; cycleHardMs: number;
}

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const raw = (k: string) => (env[k] ?? '').trim();
  const need = (k: string) => { const v = raw(k); if (!v) throw new Error(`${k} is required.`); return v };
  const whole = (k: string, dflt: number, min: number, max: number) => {
    const s = raw(k);
    if (!s) return dflt;
    const v = Number(s);
    if (!Number.isSafeInteger(v) || v < min || v > max) throw new Error(`${k} must be a whole number from ${min} to ${max}.`);
    return v;
  };
  const workerKey = need('ALERT_WORKER_KEY');
  if (workerKey.length < KEY_MIN_LENGTH) throw new Error(`ALERT_WORKER_KEY must be at least ${KEY_MIN_LENGTH} characters.`);
  const url = need('TERMINAL_URL').replace(/\/+$/, '');
  if (!/^https?:\/\/[^/@]+$/.test(url)) throw new Error('TERMINAL_URL must be scheme://host[:port], without user, password or path.');
  const proxyKey = need('TERMINAL_PROXY_KEY');
  if (proxyKey.length < 32) throw new Error('TERMINAL_PROXY_KEY must be at least 32 characters.');
  const origin = need('ALERT_FILE_ORIGIN');
  if (!fileOriginOf(origin)) throw new Error('ALERT_FILE_ORIGIN must be scheme://host[:port] (a host may start with *.).');
  const redisAt = (k: string) => { const v = raw(k); if (v && !/^rediss?:\/\//.test(v)) throw new Error(`${k} must start with redis:// or rediss://.`); return v || null };
  const redisUrl = redisAt('LIVE_REDIS_URL'), assetRedisUrl = redisAt('ASSET_REDIS_URL');
  const timeoutMs = whole('ALERT_HTTP_TIMEOUT_MS', 20000, 1000, 120000);
  return {
    port: whole('PORT', 8080, 1, 65535), workerKey, redisUrl, assetRedisUrl,
    evalSeconds: whole('ALERT_EVAL_SECONDS', 15, 5, 300), refreshSeconds: whole('ALERT_REFRESH_SECONDS', 300, 30, 3600),
    cycleBudgetMs: whole('ALERT_CYCLE_BUDGET_MS', 5000, 100, 300000),
    cycleHardMs: whole('ALERT_CYCLE_HARD_MS', 600000, 60000, 3600000),
    maxRequestBytes: whole('ALERT_MAX_REQUEST_BYTES', 16 * 1024 * 1024, 1024, 256 * 1024 * 1024),
    terminal: { url, proxyKey, cacheBytes: whole('ALERT_CACHE_BYTES', 64 * 1024 * 1024, 0, 4 * 1024 ** 3),
      concurrency: whole('ALERT_DOWNLOAD_CONCURRENCY', 6, 1, 64), retries: 2, retryBaseMs: 300, timeoutMs, fileOrigin: origin,
      maxFileBytes: whole('ALERT_MAX_INFLATED_BYTES', 256 * 1024 * 1024, 1024 * 1024, 2 * 1024 ** 3) },
  };
}

/** The configuration without its secrets (the start-up log line). */
export const describeConfig = (c: Config) => ({ port: c.port, terminal_url: c.terminal.url, live: !!c.redisUrl, live_coins: !!c.assetRedisUrl, eval_seconds: c.evalSeconds,
  refresh_seconds: c.refreshSeconds, cycle_budget_ms: c.cycleBudgetMs, cycle_hard_ms: c.cycleHardMs, cache_bytes: c.terminal.cacheBytes, concurrency: c.terminal.concurrency });
