/* The Screener's private server (CONTRACT.md): questions answered from the table on the disk, and a look at the
   publication every minute; a new one is calculated by job.ts in a process of its own while the old table goes on
   answering. edge-bff is its only caller, on the private network. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { fork, type ChildProcess } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { TerminalApi } from '../../broker-pnl-worker/src/api.ts';
import { errorFields, log } from '../../screener-worker/src/log.ts';
import { describeConfig, loadConfig, type Config } from './config.ts';
import { pageCatalog } from './page-catalog.ts';
import { MAX_SCREENS, Refused, Screener } from './screen.ts';
import { Table, readCurrent } from './table.ts';

export const KEY_HEADER = 'x-screener-table-key', OWNER_HEADER = 'x-screener-owner', MAX_BODY = 262_144;
/** what one owner may ask in ten seconds, counted in conditions read (a full screen of 20 is a few milliseconds) */
export const OWNER_BUDGET = 3_000, OWNER_WINDOW_MS = 10_000;
const catalog = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../catalog.json'), 'utf8')), PAGE = pageCatalog(catalog);
export interface Service { server: http.Server; look(): Promise<void>; close(): Promise<void>; screener(): Screener | null }
class Answered extends Error { readonly status: number; readonly body: Record<string, unknown>; readonly retryS?: number; constructor(status: number, body: Record<string, unknown>, retryS?: number) { super(String(body.message)); this.status = status; this.body = body; this.retryS = retryS } }

export function createService(cfg: Config, o: { poll?: boolean; waitMs?: number; execArgv?: string[]; fetch?: typeof fetch } = {}): Service {
  let S: Screener | null = null, job: ChildProcess | null = null, seen = '', failures = 0, retryAt = 0, calculating = false, last: string | null = null, closed = false, published = '';
  const t = cfg.terminal, api = new TerminalApi({ url: t.url, proxyKey: t.proxyKey, retries: 1, retryBaseMs: t.retryBaseMs, timeoutMs: 15_000, maxBytes: 16_000_000, fileOrigin: t.fileOrigin, ...(o.fetch ? { fetch: o.fetch } : {}) }), spent = new Map<string, { at: number; units: number }>();
  const open = () => { const c = readCurrent(cfg.dir); if (!c) return; published = c.published_at; if (S?.table.file.id === c.id) return; try { const next = new Screener(new Table(path.join(cfg.dir, 'tables', c.id)), catalog), old = S; S = next; if (old) setTimeout(() => old.table.close(), 60_000).unref(); /* a list of counts may still be reading it */ log('info', 'table_in_use', { id: c.id, published_at: c.published_at, rss_mb: Math.round(process.memoryUsage().rss / 1e6) }) } catch (e) { log('error', 'TABLE_UNREADABLE', errorFields(e, true)) } };
  open();

  /** One look at the publication; a new one, or one that failed and has waited, starts a round. */
  async function look(): Promise<void> {
    if (job || closed) return; let at: string; try { at = (await api.state()).finished_at } catch (e) { log('warn', 'state_unavailable', errorFields(e)); return }
    if (job || closed || (at === seen && !failures) || (at === seen && Date.now() < retryAt)) return; calculating = true;
    const p = job = fork(new URL('./job.ts', import.meta.url), failures >= 2 && at === seen ? ['--lenient'] : [], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'], execArgv: o.execArgv ?? [...process.execArgv.filter(a => !a.startsWith('--max-')), '--max-old-space-size=3072'] }), timer = setTimeout(() => { log('error', 'JOB_TOO_LONG', { minutes: cfg.jobMinutes }); p.kill('SIGKILL') }, cfg.jobMinutes * 60_000);
    let done = false; await new Promise<void>(end => {
      p.on('message', (m: any) => { if (m.type === 'table' || m.type === 'same') { done = true; seen = at; failures = 0; calculating = false; last = null; open() } else if (m.type === 'failed') last = m.message });
      p.on('error', e => log('error', 'JOB_FAILED_TO_START', errorFields(e))); p.on('close', code => { clearTimeout(timer); job = null; calculating = false; if (!done && !closed) { failures = at === seen ? failures + 1 : 1; seen = at; const wait = (o.waitMs ?? 60_000) * 2 ** Math.min(failures - 1, 4); retryAt = Date.now() + wait; log('error', 'ROUND_FAILED', { code, failures, keeping: S?.table.file.id ?? null, retry_in_s: wait / 1000 }) } end() });
    });
  }
  const timer = o.poll === false ? null : setInterval(() => void look(), cfg.pollS * 1000); if (timer) void look();

  const same = (a: unknown) => { const h = (x: string) => crypto.createHash('sha256').update(x).digest(); return typeof a === 'string' && crypto.timingSafeEqual(h(a), h(cfg.key)) };
  const body = (req: http.IncomingMessage) => new Promise<any>((ok, no) => { const parts: Buffer[] = []; let n = 0; req.on('data', (d: Buffer) => { n += d.length; if (n <= MAX_BODY) parts.push(d); else { parts.length = 0; no(new Answered(413, { code: 'REQUEST_TOO_LARGE', message: `The request is larger than ${MAX_BODY} bytes. Send fewer screens in one question.` })) } }); req.on('error', no); req.on('end', () => { try { ok(JSON.parse(Buffer.concat(parts).toString('utf8'))) } catch { no(new Answered(400, { code: 'INVALID_JSON', message: 'The body is not JSON. Send application/json, for example {"logic": "all", "conds": [], "uni": {}}.' })) } }) });
  const spend = (owner: string, units: number) => { const now = Date.now(); if (spent.size > 5000) for (const [k, x] of spent) if (now - x.at > OWNER_WINDOW_MS) spent.delete(k); let x = spent.get(owner); if (!x || now - x.at > OWNER_WINDOW_MS) spent.set(owner, x = { at: now, units: 0 }); if (x.units + units > OWNER_BUDGET) { const s = Math.ceil((x.at + OWNER_WINDOW_MS - now) / 1000); throw new Answered(429, { code: 'RATE_LIMITED', message: `Too many questions in a short time. Try again in ${s} seconds.` }, s) } x.units += units };
  async function answer(req: http.IncomingMessage, url: URL): Promise<unknown> {
    const at = `${req.method} ${url.pathname}`; if (at === 'GET /health') return { ok: true, table: S?.table.file.id ?? null, published_at: published || null, calculating, failures, last_error: last, rss_mb: Math.round(process.memoryUsage().rss / 1e6) };
    if (at === 'GET /ready') { if (!S) throw new Answered(503, { code: 'SCREENER_NOT_READY', message: 'The first table is being calculated.' }, 30); return { ready: true } }
    if (!same(req.headers[KEY_HEADER])) throw new Answered(401, { code: 'KEY_REJECTED', message: `Send the service key in ${KEY_HEADER}.` });
    if (!S) throw new Answered(503, { code: 'SCREENER_NOT_READY', message: 'The first table is being calculated. Try again in a few minutes.' }, 30);
    const owner = req.headers[OWNER_HEADER] ?? 'shared'; if (typeof owner !== 'string' || !/^([0-9a-f]{16}|shared)$/.test(owner)) throw new Answered(400, { code: 'INVALID_OWNER', message: `${OWNER_HEADER} must be 16 characters of 0-9 and a-f.` });
    if (at === 'GET /v1/catalog') { spend(owner, 1); return PAGE }
    if (at === 'GET /v1/meta') { spend(owner, 1); return { catalog: PAGE.id, ...S.meta(url.searchParams.get('liquid') === '1') } }
    if (at === 'GET /v1/find') { spend(owner, 1); return S.find((url.searchParams.get('q') ?? '').slice(0, 60)) }
    if (at === 'POST /v1/screen') { const a = S.ask(await body(req)); spend(owner, 1 + a.conds.length); return { table: S.table.file.id, ...S.screen(a) } }
    if (at === 'POST /v1/counts') { const b = await body(req), s = S; if (!Array.isArray(b) || b.length > MAX_SCREENS) throw new Refused('body', `Send a list of at most ${MAX_SCREENS} screens.`); const xs = b.map((x, k) => s.ask(x, `[${k}].`)), out: number[] = []; spend(owner, xs.reduce((a, x) => a + 1 + x.conds.length, 0));
      // others are answered between two screens of a long list
      for (const x of xs) { out.push(s.count(x)); await new Promise(next => setImmediate(next)) } return out }
    if (at === 'POST /v1/why') { const b = await body(req), a = S.ask(b?.ask, 'ask.'); if (typeof b.ticker !== 'string') throw new Refused('ticker', 'Send the stock\'s code, for example {"ticker": "BBCA", "ask": {...}}.'); spend(owner, 1 + a.conds.length); return S.why(b.ticker, a) }
    throw new Answered(404, { code: 'NOT_FOUND', message: `There is no ${at}. CONTRACT.md lists the routes.` });
  }
  /** GET /v1/ai: the DuckDB file's name and size; GET /v1/ai/<name>: the file, or a part of it (Range), as DuckDB reads it over HTTP */
  function ai(req: http.IncomingMessage, res: http.ServerResponse, url: URL): void {
    const dir = path.join(cfg.dir, 'ai'), name = url.pathname.slice('/v1/ai'.length).replace(/^\//, ''), files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /^screener-[0-9a-f-]+\.duckdb$/.test(f)).sort() : [];
    if (!name) { const f = files.pop(); if (!f) throw new Answered(503, { code: 'SCREENER_NOT_READY', message: 'The DuckDB file is not made yet. Try again in a minute.' }, 60); return send(req, res, 200, { file: f, bytes: fs.statSync(path.join(dir, f)).size, path: `/v1/ai/${f}`, table: S?.table.file.id ?? null }) }
    if (!files.includes(name)) throw new Answered(404, { code: 'NOT_FOUND', message: 'That file was replaced by a newer one. Ask GET /v1/ai for its name.' });
    const fd = fs.openSync(path.join(dir, name), 'r'), size = fs.fstatSync(fd).size, m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? ''), from = m ? Number(m[1]) : 0, to = m && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (from > to) { fs.closeSync(fd); res.writeHead(416, { 'content-range': `bytes */${size}` }).end(); return }
    res.writeHead(m ? 206 : 200, { 'content-type': 'application/octet-stream', 'content-length': to - from + 1, 'accept-ranges': 'bytes', etag: `"${name}"`, ...(m ? { 'content-range': `bytes ${from}-${to}/${size}` } : {}) }); if (req.method === 'HEAD') { fs.closeSync(fd); res.end(); return } fs.createReadStream('', { fd, start: from, end: to }).on('error', () => res.destroy()).pipe(res);
  }
  function send(req: http.IncomingMessage, res: http.ServerResponse, status: number, x: unknown, retryS?: number): void {
    const text = JSON.stringify(x), head = { 'content-type': 'application/json', 'cache-control': 'no-store', ...(retryS ? { 'retry-after': String(retryS) } : {}) }; if (text.length < 2048 || !/\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''))) { res.writeHead(status, head).end(text); return }
    zlib.gzip(text, { level: 1 }, (e, z) => { if (e) res.destroy(); else res.writeHead(status, { ...head, 'content-encoding': 'gzip' }).end(z) });
  }
  const server = http.createServer(async (req, res) => {
    const t0 = performance.now(); let url: URL; try { url = new URL(req.url ?? '/', 'http://x') } catch { return void res.writeHead(400).end() } res.on('finish', () => { if (url.pathname.startsWith('/v1')) log('info', 'http', { route: url.pathname.startsWith('/v1/ai/') ? '/v1/ai/file' : url.pathname, status: res.statusCode, ms: Math.round((performance.now() - t0) * 10) / 10 }) });
    try { if (/^\/v1\/ai(\/|$)/.test(url.pathname) && (req.method === 'GET' || req.method === 'HEAD')) { if (!same(req.headers[KEY_HEADER])) throw new Answered(401, { code: 'KEY_REJECTED', message: `Send the service key in ${KEY_HEADER}.` }); return ai(req, res, url) } send(req, res, 200, await answer(req, url)) }
    catch (e) { if (res.headersSent) return void res.destroy(); if (e instanceof Refused) send(req, res, 400, { error: { code: 'INVALID_SCREEN', field: e.field, message: e.message } }); else if (e instanceof Answered) send(req, res, e.status, { error: e.body }, e.retryS); else { log('error', 'request_failed', errorFields(e, true)); send(req, res, 500, { error: { code: 'INTERNAL', message: 'The Screener could not answer. Try again.' } }) } }
  });
  server.requestTimeout = 30_000;
  return { server, look, screener: () => S, close: async () => { closed = true; if (timer) clearInterval(timer); job?.kill('SIGKILL'); await new Promise<void>(r => { server.close(() => r()); server.closeAllConnections() }); S?.table.close() } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cfg = loadConfig(); log('info', 'start', describeConfig(cfg)); fs.mkdirSync(path.join(cfg.dir, 'tables'), { recursive: true });
  const s = createService(cfg); s.server.listen(cfg.port, () =>   /* no address: Node takes :: where there is IPv6 (Railway's private network), else 0.0.0.0 */
    log('info', 'listening', { port: cfg.port, ready: !!s.screener() })); for (const sig of ['SIGTERM', 'SIGINT'] as const) process.on(sig, () => void s.close().then(() => process.exit(0)));
}
