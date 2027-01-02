/* The service's settings, read once and checked; a missing or wrong one is an error that names the variable, never its
   value. Required: SCREENER_TABLE_KEY (what edge-bff sends as x-screener-table-key, 32 characters or more), TERMINAL_URL
   and TERMINAL_PROXY_KEY (terminal-api and this service's own key there), SCREENER_TABLE_FILE_ORIGIN (the bucket's origin),
   SCREENER_TABLE_DIR (the volume). The others have the values measured in README.md. OPENROUTER_API_KEY
   switches the AI Screener's questions on (POST /v1/ask); without it they are answered that they are off, and nothing else changes. */
import { fileOriginOf, type TerminalOptions } from '../../backtest-worker/src/terminal.ts';
export interface Config { port: number; key: string; dir: string; threads: number; pollS: number; /** without a question for this long the publication is no longer asked for, so that Railway can put the service to sleep; 0: asked for always */ idlePollS: number; duckdb: boolean; /** the broker sums between any two days (flows.ts) */ flows: boolean; /** the topics (topics.ts), or as it was before them */ topics: boolean; jobMinutes: number; terminal: TerminalOptions; /** the AI Screener's model service; null where no key is set */ model: { url: string; key: string } | null; /** what a day's questions may cost, in US dollars */ askUsd: number }
export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const raw = (k: string) => (env[k] ?? '').trim(), need = (k: string) => { const v = raw(k); if (!v) throw new Error(`${k} is required.`); return v };
  const whole = (k: string, def: number, min: number, max: number) => { const s = raw(k); if (!s) return def; const v = Number(s); if (!/^\d+$/.test(s) || v < min || v > max) throw new Error(`${k} must be a whole number from ${min} to ${max}.`); return v };
  const secret = (k: string) => { const v = need(k); if (v.length < 32) throw new Error(`${k} must be at least 32 characters.`); return v };
  const url = need('TERMINAL_URL').replace(/\/+$/, ''); if (!/^https?:\/\/[^/?#@]+$/.test(url)) throw new Error('TERMINAL_URL must be an http(s) origin without a path, a user name or a password.');
  const fileOrigin = need('SCREENER_TABLE_FILE_ORIGIN'); if (!fileOriginOf(fileOrigin)) throw new Error('SCREENER_TABLE_FILE_ORIGIN must be scheme://host[:port], the host lowercase and optionally starting with *.');
  const dir = need('SCREENER_TABLE_DIR'); if (!dir.startsWith('/')) throw new Error('SCREENER_TABLE_DIR must be an absolute path.');
  const modelUrl = (raw('OPENROUTER_BASE_URL') || 'https://openrouter.ai/api/v1').replace(/\/+$/, ''); if (!/^https?:\/\/[^?#@]+$/.test(modelUrl)) throw new Error('OPENROUTER_BASE_URL must be an http(s) address.');
  const duck = raw('SCREENER_TABLE_DUCKDB') || 'true'; if (!/^(true|false)$/.test(duck)) throw new Error('SCREENER_TABLE_DUCKDB must be true or false.');
  const flows = raw('SCREENER_TABLE_FLOWS') || 'true'; if (!/^(true|false)$/.test(flows)) throw new Error('SCREENER_TABLE_FLOWS must be true or false.');
  const topics = raw('SCREENER_TABLE_TOPICS') || 'true'; if (!/^(true|false)$/.test(topics)) throw new Error('SCREENER_TABLE_TOPICS must be true or false.');
  return { port: whole('PORT', 8080, 1, 65535), key: secret('SCREENER_TABLE_KEY'), dir, threads: whole('SCREENER_TABLE_THREADS', 4, 1, 32), pollS: whole('SCREENER_TABLE_POLL_S', 60, 1, 3600), idlePollS: whole('SCREENER_TABLE_IDLE_POLL_S', 300, 0, 86_400), duckdb: duck === 'true', flows: flows === 'true', topics: topics === 'true', jobMinutes: whole('SCREENER_TABLE_JOB_MINUTES', 60, 1, 600), model: raw('OPENROUTER_API_KEY') ? { url: modelUrl, key: raw('OPENROUTER_API_KEY') } : null, askUsd: whole('SCREENER_TABLE_ASK_USD', 2, 0, 100),
    terminal: { url, proxyKey: secret('TERMINAL_PROXY_KEY'), cacheBytes: 0, cacheDir: `${dir}/files`, cacheDirBytes: 300_000_000, concurrency: 8, retries: 3, retryBaseMs: 500, timeoutMs: 60_000, fileOrigin, maxFileBytes: 512_000_000 } };
}
export const describeConfig = (c: Config): Record<string, unknown> => ({ port: c.port, dir: c.dir, threads: c.threads, poll_s: c.pollS, idle_poll_s: c.idlePollS, duckdb: c.duckdb, flows: c.flows, topics: c.topics, ask: !!c.model, ask_usd: c.askUsd, terminal: new URL(c.terminal.url).origin, file_origin: c.terminal.fileOrigin });
