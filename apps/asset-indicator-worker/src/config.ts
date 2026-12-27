/* The asset indicator worker's configuration, read once from the environment and checked; a missing or invalid variable is an error that names the variable, never
   its value (the keys and the Redis URL are secrets).

   PORT                         HTTP port (default 8080)
   INDICATOR_WORKER_KEY         shared secret its callers send as x-indicator-worker-key (at least 32 characters)
   TERMINAL_URL                 terminal-api origin (private network), without user name, password or path
   TERMINAL_PROXY_KEY           this service's own terminal-api key (at least 32 characters)
   INDICATOR_FILE_ORIGIN        the bucket origin every file's address must have (backtest-worker/src/terminal.ts fileOriginOf)
   ASSET_REDIS_URL              Redis-Assets as its read-only user (redis:// or rediss://)
   INDICATOR_TICK_SECONDS       seconds between two looks at the live candles (default 5, 2 to 60)
   INDICATOR_REFRESH_SECONDS    seconds between two looks for newly published files, and the longest a coin goes unread (default 300, 30 to 3600) */
import { fileOriginOf } from '../../backtest-worker/src/terminal.ts';

export interface Config { port: number; workerKey: string; terminalUrl: string; proxyKey: string; fileOrigin: string; redisUrl: string; tickSeconds: number; refreshSeconds: number }
export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const raw = (k: string) => (env[k] ?? '').trim(), need = (k: string) => { const v = raw(k); if (!v) throw new Error(`${k} is required.`); return v };
  const secret = (k: string) => { const v = need(k); if (v.length < 32) throw new Error(`${k} must be at least 32 characters.`); return v };
  const whole = (k: string, d: number, a: number, z: number) => { const s = raw(k); if (!s) return d; const v = Number(s); if (!Number.isSafeInteger(v) || v < a || v > z) throw new Error(`${k} must be a whole number from ${a} to ${z}.`); return v };
  const terminalUrl = need('TERMINAL_URL').replace(/\/+$/, ''), fileOrigin = need('INDICATOR_FILE_ORIGIN'), redisUrl = need('ASSET_REDIS_URL');
  if (!/^https?:\/\/[^/@]+$/.test(terminalUrl)) throw new Error('TERMINAL_URL must be scheme://host[:port], without user, password or path.');
  if (!fileOriginOf(fileOrigin)) throw new Error('INDICATOR_FILE_ORIGIN must be scheme://host[:port] (a host may start with *.).');
  if (!/^rediss?:\/\//.test(redisUrl)) throw new Error('ASSET_REDIS_URL must start with redis:// or rediss://.');
  return { port: whole('PORT', 8080, 1, 65535), workerKey: secret('INDICATOR_WORKER_KEY'), terminalUrl, proxyKey: secret('TERMINAL_PROXY_KEY'), fileOrigin, redisUrl, tickSeconds: whole('INDICATOR_TICK_SECONDS', 5, 2, 60), refreshSeconds: whole('INDICATOR_REFRESH_SECONDS', 300, 30, 3600) };
}
export const describeConfig = (c: Config) => ({ port: c.port, terminal_url: c.terminalUrl, tick_seconds: c.tickSeconds, refresh_seconds: c.refreshSeconds });
