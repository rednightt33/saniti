/* The alert worker's private HTTP API (apps/edge-bff/alerts/CONTRACT.md section 5; edge-bff app/alerts.py WorkerClient
   is its only caller). JSON in and out; every route except /health needs x-alert-worker-key = ALERT_WORKER_KEY, else 401
   {"error": {"code": "UNAUTHORIZED"}}.

   GET  /health            {ok, live, live_source: {ok_at, failed_at, failing}, sites: {beta|live: {alerts, unreadable, pending}}, last_cycle, last_cycle_at}
   POST /v1/validate {ticker, timeframe, conditions}
                           200 {ok: true, reads_flow, conditions} (normalized: parameters complete, no geometry), or
                           200 {ok: false, error: {code, field, message, details?}}: edge-bff answers the refusal to
                           the page as 422 naming the field (a 4xx here would read as the worker being down)
   POST /v1/exchange {site, version, alerts | null, acks}
                           200 {firings, states, resend} (sites.ts): the acks applied, the feed replaced when one came
   Logs are JSON lines without secrets (no header, body or key). */
import '@edge-lab';                         // the lab formulas' one registration point (loader/resolve.mjs, 3f TR-2)
import crypto from 'node:crypto';
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { TerminalClient } from '../../backtest-worker/src/terminal.ts';
import { checkConditions } from './conditions.ts';
import type { DrawingCondition } from './conditions.ts';
import { describeConfig, loadConfig } from './config.ts';
import type { Config } from './config.ts';
import { readLive } from './live.ts';
import { Evaluator } from './loop.ts';
import { ALERT_TIMEFRAMES, LIVE_HEALTH, TerminalHistory } from './market.ts';
import type { LiveSource } from './market.ts';
import { Redis } from './redis.ts';
import { SITES, Sites } from './sites.ts';
import type { Site } from './sites.ts';

export const KEY_HEADER = 'x-alert-worker-key';
type Log = (level: 'info' | 'warn' | 'error', event: string, fields?: Record<string, unknown>) => void;
export const log: Log = (level, event, fields = {}) => {
  let line: string;
  try { line = JSON.stringify({ ts: new Date().toISOString(), level, event, ...fields }) } catch { line = JSON.stringify({ ts: new Date().toISOString(), level, event }) }
  process.stdout.write(line + '\n');
};

class HttpError extends Error {
  status: number; code: string; field?: string;
  constructor(status: number, code: string, message = '', field?: string) { super(message); this.status = status; this.code = code; this.field = field }
}
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

function send(res: http.ServerResponse, status: number, body: unknown): void {
  const s = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(s), 'cache-control': 'no-store' });
  res.end(s);
}
function readBody(req: http.IncomingMessage, max: number): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const parts: Buffer[] = [];
    let size = 0;
    // a body over the limit is read to its end and dropped (nothing kept), so the 413 reaches the caller
    req.on('data', (c: Buffer) => { size += c.length; if (size <= max) parts.push(c) });
    req.on('end', () => {
      if (size > max) return reject(new HttpError(413, 'BODY_TOO_LARGE', `The body is over ${max} bytes.`));
      try { resolve(JSON.parse(Buffer.concat(parts).toString('utf8') || 'null')) } catch { reject(new HttpError(400, 'INVALID_JSON', 'The body is not JSON.')) }
    });
    req.on('error', reject);
  });
}
const keyOk = (got: unknown, key: Buffer) => { if (typeof got !== 'string') return false; const g = Buffer.from(got); return g.length === key.length && crypto.timingSafeEqual(g, key) };

/** POST /v1/validate: the conditions as the worker reads them, or the refusal naming the field. */
export function validateBody(b: unknown): unknown {
  if (!isObj(b)) return { ok: false, error: { code: 'INVALID_INPUT', field: 'body', message: 'The body is {ticker, timeframe, conditions}.' } };
  if (typeof b.ticker !== 'string' || !/^[A-Z0-9]{1,12}$/.test(b.ticker)) return { ok: false, error: { code: 'INVALID_INPUT', field: 'ticker', message: 'ticker is 1 to 12 capital letters or digits.' } };
  if (!(ALERT_TIMEFRAMES as readonly string[]).includes(b.timeframe as string)) return { ok: false, error: { code: 'INVALID_INPUT', field: 'timeframe', message: `timeframe is one of ${ALERT_TIMEFRAMES.join(', ')}.` } };
  try {
    const c = checkConditions(b.conditions);
    return { ok: true, reads_flow: c.reads_flow, conditions: c.conditions.map(x => x.kind === 'drawing' ? { kind: x.kind, subject: x.subject, op: x.op, drawing: x.drawing } as Omit<DrawingCondition, 'geometry'> : x) };
  } catch (e) {
    const x = e as { code?: string; field?: string; message?: string; details?: unknown };
    if (!x.code) throw e;
    return { ok: false, error: { code: x.code, field: x.field ?? 'conditions', message: x.message ?? '', ...(x.details ? { details: x.details } : {}) } };
  }
}

/** POST /v1/exchange's body checked. */
export function exchangeArgs(b: unknown): { site: Site; version: string; alerts: unknown[] | null; acks: string[] } {
  if (!isObj(b)) throw new HttpError(422, 'INVALID_INPUT', 'The body is {site, version, alerts, acks}.', 'body');
  if (!(SITES as readonly string[]).includes(b.site as string)) throw new HttpError(422, 'INVALID_INPUT', `site is one of ${SITES.join(', ')}.`, 'site');
  if (typeof b.version !== 'string' || b.version.length > 200) throw new HttpError(422, 'INVALID_INPUT', 'version is the feed version edge-bff computed (a string).', 'version');
  if (b.alerts !== null && !Array.isArray(b.alerts)) throw new HttpError(422, 'INVALID_INPUT', 'alerts is the list of the site\'s active alerts, or null when unchanged.', 'alerts');
  if (!Array.isArray(b.acks) || b.acks.some(x => typeof x !== 'string')) throw new HttpError(422, 'INVALID_INPUT', 'acks is the list of firing ids edge-bff applied.', 'acks');
  return { site: b.site as Site, version: b.version, alerts: b.alerts as unknown[] | null, acks: b.acks as string[] };
}

export function makeServer(cfg: Pick<Config, 'workerKey' | 'maxRequestBytes'>, sites: Sites, ev: Evaluator | null, live: boolean): http.Server {
  const key = Buffer.from(cfg.workerKey);
  return http.createServer((req, res) => {
    const path = (req.url ?? '').split('?')[0];
    (async () => {
      if (req.method === 'GET' && path === '/health')
        return send(res, 200, { ok: true, live, live_source: { ok_at: LIVE_HEALTH.ok_at ? new Date(LIVE_HEALTH.ok_at).toISOString() : null,
          failed_at: LIVE_HEALTH.failed_at ? new Date(LIVE_HEALTH.failed_at).toISOString() : null, failing: LIVE_HEALTH.failed_at > LIVE_HEALTH.ok_at },
          sites: sites.counts(), last_cycle: ev?.last ?? null, last_cycle_at: ev?.lastAt ? new Date(ev.lastAt).toISOString() : null });
      if (!keyOk(req.headers[KEY_HEADER], key)) throw new HttpError(401, 'UNAUTHORIZED');
      if (req.method === 'POST' && path === '/v1/validate') return send(res, 200, validateBody(await readBody(req, cfg.maxRequestBytes)));
      if (req.method === 'POST' && path === '/v1/exchange') {
        const a = exchangeArgs(await readBody(req, cfg.maxRequestBytes));
        const out = sites.exchange(a.site, a.version, a.alerts, a.acks);
        if (a.alerts) log('info', 'alert_feed', { site: a.site, alerts: a.alerts.length, unreadable: sites.alerts(a.site).filter(x => x.error).length });
        return send(res, 200, out);
      }
      throw new HttpError(404, 'NOT_FOUND');
    })().catch(e => {
      if (e instanceof HttpError) return send(res, e.status, { error: { code: e.code, ...(e.field ? { field: e.field } : {}), ...(e.message ? { message: e.message } : {}) } });
      log('error', 'alert_request_failed', { path, error: (e as Error).name, message: (e as Error).message });
      send(res, 500, { error: { code: 'INTERNAL_ERROR' } });
    });
  });
}

/** The process: the configuration, the clients, the loop and the server. */
export async function main(env = process.env): Promise<void> {
  const cfg = loadConfig(env);
  const client = new TerminalClient({ ...cfg.terminal, log: (event, fields) => log('info', event, fields) });
  const redis = cfg.redisUrl ? new Redis(cfg.redisUrl) : null;
  const live: LiveSource | null = redis ? { read: (tf, ticker, since) => readLive(redis, tf, ticker, since) } : null;
  const sites = new Sites();
  const ev = new Evaluator(sites, new TerminalHistory(client, cfg.refreshSeconds * 1000), live, { log });
  const server = makeServer(cfg, sites, ev, !!redis);
  server.listen(cfg.port, () => log('info', 'alert_worker_started', describeConfig(cfg)));
  const tick = async () => {
    try { const r = await ev.cycle(); if (r && (r.firings || r.failed)) log('info', 'alert_cycle', { ...r }) }
    catch (e) { log('error', 'alert_cycle_failed', { error: (e as Error).name, message: (e as Error).message }) }
  };
  const timer = setInterval(tick, cfg.evalSeconds * 1000);
  const stop = () => { clearInterval(timer); server.close(); redis?.close(); setTimeout(() => process.exit(0), 2000).unref() };
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main().catch(e => { log('error', 'alert_worker_failed_to_start', { message: (e as Error).message }); process.exit(1) });
