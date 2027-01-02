/* The alert worker's private HTTP API (apps/edge-bff/alerts/CONTRACT.md section 5; edge-bff app/alerts.py WorkerClient
   is its only caller). JSON in and out; every route except /health needs x-alert-worker-key = ALERT_WORKER_KEY, else 401
   {"error": {"code": "UNAUTHORIZED"}}.

   GET  /health            {ok, live, live_source: {ok_at, failed_at, failing}, sites: {beta|live: {alerts, unreadable, pending}}, last_cycle,
                           last_cycle_at, cycle_budget_ms, slow_cycles, slow_since} (CycleBudget: the readings in a row over
                           ALERT_CYCLE_BUDGET_MS; edge-bff app/alert_health.py reads it every minute and tells Telegram)
   POST /v1/validate {ticker, timeframe, conditions}
                           200 {ok: true, reads_flow, reads_bars, reads_contract, line_gap, conditions} (normalized: parameters complete, no geometry), or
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
import { contractNeed, readsShare, SHARE_FRAMES } from './contract.ts';
import { checkConditions } from './conditions.ts';
import type { AlertCondition, DrawingCondition } from './conditions.ts';
import { describeConfig, loadConfig } from './config.ts';
import type { Config } from './config.ts';
import { readLive } from './live.ts';
import { Evaluator } from './loop.ts';
import type { CycleReport } from './loop.ts';
import { TerminalHistory } from './market.ts';
import { CoinSource } from './coins.ts';
import { AssetFiles } from '../../asset-indicator-worker/src/files.ts';
import type { LiveSource } from './market.ts';
import { SourceGate } from './gate.ts';
import { heardOf } from './feed.ts';
import { Redis } from './redis.ts';
import { isTicker, SITES, Sites, timeframesOf } from './sites.ts';
import { isAsset, rolls } from './coins.ts';
import type { Site } from './sites.ts';

export const KEY_HEADER = 'x-alert-worker-key';
/** how long a new alert is looked at before it is taken as it is (edge-bff waits 15 s for the answer) */
const LOOK_MS = 8_000;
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
const STARTED = Date.now();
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
  if (!isTicker(b.ticker)) return { ok: false, error: { code: 'INVALID_INPUT', field: 'ticker', message: 'ticker is 1 to 12 capital letters or digits, or a coin with its class (right: "BBRI", "CRYPTO:BTC").' } };
  const frames = timeframesOf(b.ticker);
  if (!frames.includes(b.timeframe as string)) return { ok: false, error: { code: 'INVALID_INPUT', field: 'timeframe', message: `timeframe is one of ${frames.join(', ')}.` } };
  try {
    const c = checkConditions(b.conditions, undefined, isAsset(b.ticker), rolls(b.ticker, b.timeframe as string));
    if (readsShare(c.conditions) && !SHARE_FRAMES.includes(b.timeframe as string)) return { ok: false, error: { code: 'INVALID_CONDITION', field: 'timeframe', message: `this indicator of a stock is counted on its days: timeframe is one of ${SHARE_FRAMES.join(', ')} (right: "1D"; wrong: "15m").` } };
    return { ok: true, reads_flow: c.reads_flow, reads_bars: c.reads_bars, reads_contract: contractNeed(c.conditions) !== null, line_gap: c.line_gap, conditions: c.conditions.map(x => x.kind === 'drawing' ? { kind: x.kind, subject: x.subject, op: x.op, drawing: x.drawing } as Omit<DrawingCondition, 'geometry'> : x) };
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

/** EXEC-ALERT-LINE-GAP step 7 (the user, 2026-12-18: "waktu putaran di /health worker dan peringatan Telegram bila
    melewati anggaran"): the readings in a row whose time (CycleReport.ms) is over the budget. Each finished reading is
    counted once, known by its time stamp (Evaluator.lastAt): one over the budget adds one to `slow` (the run's start,
    the first slow reading's start, kept in `since`), one within it sets both back; a reading still running is counted
    when it ends. observe answers the change it saw ('slow' the first reading over, 'back' the first within after a run),
    for the log. */
export class CycleBudget {
  readonly budgetMs: number;
  slow = 0;
  since: number | null = null;
  private seen: number | null = null;
  constructor(budgetMs: number) { this.budgetMs = budgetMs }
  observe(r: CycleReport | null, at: number | null): 'slow' | 'back' | null {
    if (!r || at === null || at === this.seen) return null;
    this.seen = at;
    if (r.ms > this.budgetMs) {
      if (this.slow++ === 0) { this.since = at - r.ms; return 'slow' }
      return null;
    }
    const was = this.slow;
    this.slow = 0; this.since = null;
    return was ? 'back' : null;
  }
}

export function makeServer(cfg: Pick<Config, 'workerKey' | 'maxRequestBytes'>, sites: Sites, ev: Evaluator | null, live: boolean, budget: CycleBudget | null = null,
  sources: { live?: LiveSource | null; files?: SourceGate | null; coins?: CoinSource | null } = {}): http.Server {
  const none = new SourceGate('none'), liveGate = sources.live?.gate ?? none, filesGate = sources.files ?? none, newest = sources.live?.newest ?? { at: 0 };
  const key = Buffer.from(cfg.workerKey);
  const iso = (ms: number | null) => ms ? new Date(ms).toISOString() : null;
  return http.createServer((req, res) => {
    const path = (req.url ?? '').split('?')[0];
    (async () => {
      if (req.method === 'GET' && path === '/health') {
        budget?.observe(ev?.last ?? null, ev?.lastAt ?? null);       // a reading the loop's tick has not counted yet
        // the budget's three fields are null without a CycleBudget (not measured), never 0 (that would read as within it)
        const t = Date.now();
        return send(res, 200, { ok: true, live, live_source: { ok_at: iso(liveGate.ok_at), failed_at: iso(liveGate.failed_at),
          failing: liveGate.failing, down_until: iso(liveGate.down_until > t ? liveGate.down_until : 0),
          // check round r2 L-04: the open of the newest live bar read, so a feed that stopped writing is seen
          newest_bar_at: iso(newest.at) },
          // r2 L-05: the published files (terminal-api)
          files_source: { ok_at: iso(filesGate.ok_at), failed_at: iso(filesGate.failed_at), failing: filesGate.failing,
            down_until: iso(filesGate.down_until > t ? filesGate.down_until : 0) },
          // EXEC-COIN-ALERTS: the coins' two sources, and the coins whose live candles do not lead back to the published ones
          ...(sources.coins ? { coins: Object.fromEntries([...[['files', sources.coins.filesGate], ['live', sources.coins.liveGate]].map(([k, g]) => [k, { ok_at: iso((g as SourceGate).ok_at), failed_at: iso((g as SourceGate).failed_at), failing: (g as SourceGate).failing }]), ['gaps', [...sources.coins.gaps]]]) } : {}),
          // ERRORS M1767: the alerts that are not read as they should be, whatever the reason, and when this process began (one that begins again and again is no engine)
          blind: Object.fromEntries(Object.entries(sites.blind()).map(([k, x]) => [k, { alerts: x.alerts, since: iso(x.since) }])), started_at: iso(STARTED),
          sites: sites.counts(), last_cycle: ev?.last ?? null, last_cycle_at: iso(ev?.lastAt ?? null),
          // r2 L-02: a reading still running and for how long (a hang is seen while it lasts, not only when it ends)
          cycle_running_ms: ev?.startedAt != null ? t - ev.startedAt : null,
          cycle_budget_ms: budget?.budgetMs ?? null, slow_cycles: budget ? budget.slow : null, slow_since: iso(budget?.since ?? null),
          pending_dropped: sites.dropped });
      }
      if (!keyOk(req.headers[KEY_HEADER], key)) throw new HttpError(401, 'UNAUTHORIZED');
      if (req.method === 'POST' && path === '/v1/validate') {
        const body = await readBody(req, cfg.maxRequestBytes) as { ticker: string; timeframe: string; conditions: AlertCondition[] }, got = validateBody(body) as { ok: boolean };
        // ERRORS M1769: read once on what there is; a source that is slow or away says nothing against the alert
        const why = got.ok && ev ? await Promise.race([ev.lacking(body.ticker, body.timeframe, body.conditions).catch(() => null), new Promise<null>(r => setTimeout(r, LOOK_MS, null).unref())]) : null;
        return send(res, 200, why ? { ok: false, error: { code: 'NEVER_RINGS', field: 'conditions', message: why } } : got);
      }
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
  // check round r2 L-01, L-04: the live source keeps its gate and the newest bar it read; r2 L-05: the files' gate is the history's
  const live: LiveSource | null = redis ? { read: (tf, ticker, since) => readLive(redis, tf, ticker, since), heard: heardOf(redis, 'idx:worker:heartbeat', 'last_frame_ms'), gate: new SourceGate('live'), newest: { at: 0 } } : null;
  const sites = new Sites();
  const history = new TerminalHistory(client, cfg.refreshSeconds * 1000);
  const assetRedis = cfg.assetRedisUrl ? new Redis(cfg.assetRedisUrl) : null, t = cfg.terminal;
  const coins = new CoinSource(new AssetFiles({ url: t.url, proxyKey: t.proxyKey, fileOrigin: t.fileOrigin!, timeoutMs: t.timeoutMs }), assetRedis, cfg.refreshSeconds * 1000);
  const ev = new Evaluator(sites, history, live, { log, coins });
  const budget = new CycleBudget(cfg.cycleBudgetMs);
  const server = makeServer(cfg, sites, ev, !!redis, budget, { live, files: history.gate, coins });
  server.listen(cfg.port, () => log('info', 'alert_worker_started', describeConfig(cfg)));
  const tick = async () => {
    try { const r = await ev.cycle(); if (r && (r.firings || r.failed)) log('info', 'alert_cycle', { ...r }) }
    catch (e) { log('error', 'alert_cycle_failed', { error: (e as Error).name, message: (e as Error).message }) }
    finally {
      // every finished reading counted against the budget (a failed one too: its report is kept); a tick that found the
      // previous reading still running counts nothing new
      const seen = budget.observe(ev.last, ev.lastAt);
      if (seen === 'slow') log('warn', 'alert_cycle_over_budget', { ...ev.last, budget_ms: budget.budgetMs });
      if (seen === 'back') log('info', 'alert_cycle_within_budget', { ...ev.last, budget_ms: budget.budgetMs });
    }
  };
  const timer = setInterval(tick, cfg.evalSeconds * 1000);
  /* check round r2 L-02: a reading that hangs (a source that never answers past every time limit, a promise that never
     settles) stopped every alert for good and nobody saw it. A reading still running after ALERT_CYCLE_HARD_MS stops the
     process: Railway starts it again (railway.json restartPolicyType ON_FAILURE), and the readings after the start catch
     up the bars missed (CONTRACT 2.3: late up to 60 minutes). /health shows a running reading's age meanwhile. */
  const watchdog = setInterval(() => {
    if (ev.startedAt != null && Date.now() - ev.startedAt > cfg.cycleHardMs) {
      log('error', 'alert_cycle_stuck', { running_ms: Date.now() - ev.startedAt, hard_ms: cfg.cycleHardMs });
      process.exit(1);
    }
  }, 15_000);
  watchdog.unref?.();
  const stop = () => { clearInterval(timer); server.close(); redis?.close(); assetRedis?.close(); setTimeout(() => process.exit(0), 2000).unref() };
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main().catch(e => { log('error', 'alert_worker_failed_to_start', { message: (e as Error).message }); process.exit(1) });
