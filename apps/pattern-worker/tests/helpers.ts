/* The pattern-worker's test helpers: a configuration for a local worker against the screener-worker's fake terminal-api
   (apps/screener-worker/tests/fake-terminal.mjs), the key header; the HTTP client, the log capture and the wait are the
   screener-worker's (the log module is the same one this worker imports). */
import { loadConfig } from '../src/config.ts';
import type { Config } from '../src/config.ts';
import { KEY_HEADER } from '../src/server.ts';
export { call, captureLogs, sleep, until } from '../../screener-worker/tests/helpers.ts';
export type { Answer } from '../../screener-worker/tests/helpers.ts';

export const KEY = 'k'.repeat(40);
export const PROXY = 'p'.repeat(40);

/** Every limit set (no default exists); overrides by variable name. */
export function envFor(url: string, over: Record<string, string> = {}): Record<string, string> {
  return {
    PATTERN_WORKER_KEY: KEY, TERMINAL_URL: url, TERMINAL_PROXY_KEY: PROXY, PATTERN_FILE_ORIGIN: url,
    PATTERN_THREADS: '2', PATTERN_THREAD_HEAP_MB: '512',
    PATTERN_DOWNLOAD_CONCURRENCY: '8', PATTERN_DOWNLOAD_RETRIES: '1', PATTERN_RETRY_BASE_MS: '10', PATTERN_HTTP_TIMEOUT_MS: '10000',
    PATTERN_DEADLINE_MS: '20000', PATTERN_SCANS_KEEP: '12',
    PATTERN_MAX_FILE_BYTES: String(64 * 1024 * 1024), PATTERN_MAX_INFLATED_BYTES: String(256 * 1024 * 1024), PATTERN_MAX_REFRESH_BYTES: String(128 * 1024 * 1024),
    PATTERN_MAX_REQUEST_BYTES: '4096',
    ...over,
  };
}
export const configFor = (url: string, over: Record<string, string> = {}): Config => loadConfig(envFor(url, over));
export const auth = (): Record<string, string> => ({ [KEY_HEADER]: KEY });
