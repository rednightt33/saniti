/* The strategy worker's private HTTP API (README.md "Routes"; edge-bff app/strategy.py is its only caller). JSON in and out; every
   route except /health needs x-strategy-worker-key = STRATEGY_WORKER_KEY, else 401. It keeps nothing and tells nobody: edge-bff
   stores the signals and trades, sizes them and sends the messages. Logs are JSON lines without secrets. */
import '@edge-lab';
import crypto from 'node:crypto';
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { Redis } from '../../alert-worker/src/redis.ts';
import { describeConfig, loadConfig } from './config.ts';
import { Room } from './engine-room.ts';
import type { TradeAsk } from './engine-room.ts';
import { AssetFiles } from './files.ts';
import { readLive } from './live.ts';

export const KEY_HEADER = 'x-strategy-worker-key';
const MAX_BODY = 1024 * 1024, HANG_MS = 180_000;
export const log = (level: 'info' | 'warn' | 'error', event: string, fields: Record<string, unknown> = {}) => { process.stdout.write(JSON.stringify({ ts: new Date().toISOString(), level, event, ...fields }) + '\n') };
class Refusal extends Error { status: number; code: string; field?: string; constructor(status: number, code: string, message: string, field?: string) { super(message); this.status = status; this.code = code; this.field = field } }
const bad = (field: string, message: string) => new Refusal(422, 'INVALID_INPUT', message, field);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v), str = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 80;

function send(res: http.ServerResponse, status: number, body: unknown) { const s = JSON.stringify(body); res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(s), 'cache-control': 'no-store' }); res.end(s) }
const readBody = (req: http.IncomingMessage) => new Promise<any>((ok, no) => {
  const parts: Buffer[] = []; let n = 0; req.on('data', (c: Buffer) => { n += c.length; if (n <= MAX_BODY) parts.push(c) }); req.on('error', no);
  req.on('end', () => { if (n > MAX_BODY) return no(new Refusal(413, 'BODY_TOO_LARGE', `The body is over ${MAX_BODY} bytes.`)); try { const v = JSON.parse(Buffer.concat(parts).toString('utf8')); if (!v || typeof v !== 'object' || Array.isArray(v)) throw 0; ok(v) } catch { no(new Refusal(400, 'INVALID_JSON', 'The body is a JSON object.')) } });
});
/** the trades edge-bff asks about, checked: a wrong one is named, never followed on a guess */
export function tradesOf(v: unknown): TradeAsk[] {
  if (!Array.isArray(v) || v.length > 1000) throw bad('trades', 'trades is a list of at most 1,000.');
  return v.map((t, k) => { const h = t?.held, at = `trades[${k}]`;
    if (!str(t?.id) || !str(t.ticker) || !str(t.setup) || !num(t.signal_t) || !num(t.extreme) || !(t.atr === null || num(t.atr)) || !(t.version === undefined || num(t.version))) throw bad(at, `${at} is {id, ticker, setup, signal_t, extreme, atr, held}.`);
    if (h !== null && !((h?.side === 'long' || h?.side === 'short') && num(h.entry_t) && num(h.stop) && num(h.until) && str(h.close_tf) && [h.target, h.emergency].every(q => q === null || num(q)))) throw bad(`${at}.held`, `${at}.held is null, or {side, entry_t, stop, target, emergency, close_tf, until}.`);
    return t as TradeAsk });
}
export function makeServer(workerKey: string, room: Room): http.Server {
  const key = Buffer.from(workerKey), known = (got: unknown) => { if (typeof got !== 'string') return false; const g = Buffer.from(got); return g.length === key.length && crypto.timingSafeEqual(g, key) };
  return http.createServer((req, res) => {
    const path = (req.url ?? '').split('?')[0];
    (async () => {
      if (req.method === 'GET' && path === '/health') return send(res, 200, room.health());
      if (!known(req.headers[KEY_HEADER])) throw new Refusal(401, 'UNAUTHORIZED', 'The key is missing or wrong.');
      if (req.method !== 'POST') throw new Refusal(404, 'NOT_FOUND', 'No such route.');
      if (path === '/v1/exchange') { const b = await readBody(req); if (!num(b.since)) throw bad('since', 'since is a time in UTC seconds.'); return send(res, 200, room.exchange(b.since, tradesOf(b.trades))) }
      if (path === '/v1/bars' || path === '/v1/chart') {
        const b = await readBody(req), to = b.to ?? null; if (!str(b.ticker)) throw bad('ticker', 'ticker is an asset code such as CRYPTO:HYPE.'); if (to !== null && !num(to)) throw bad('to', 'to is a time in UTC seconds, or null for the newest candles.');
        if (path === '/v1/chart' && !str(b.setup)) throw bad('setup', 'setup is a setup\'s id such as merah_a.');
        const out = path === '/v1/bars' ? room.bars(b.ticker, to) : room.chart(b.ticker, b.setup, to, b.trade === true); if (!out) throw new Refusal(404, 'NO_CANDLES', 'No candles are held for this ticker, setup and time.'); return send(res, 200, out);
      }
      throw new Refusal(404, 'NOT_FOUND', 'No such route.');
    })().catch(e => { if (e instanceof Refusal) return send(res, e.status, { error: { code: e.code, message: e.message, ...(e.field ? { field: e.field } : {}) } }); log('error', 'request_failed', { path, error: (e as Error).name, message: (e as Error).message }); send(res, 500, { error: { code: 'INTERNAL_ERROR' } }) });
  });
}

export async function main(env = process.env): Promise<void> {
  const cfg = loadConfig(env), files = new AssetFiles({ url: cfg.terminalUrl, proxyKey: cfg.proxyKey, fileOrigin: cfg.fileOrigin }), redis = new Redis(cfg.redisUrl);
  const room = new Room({ files: t => files.read(t), live: t => readLive(redis, t) }, cfg.refreshSeconds * 1000, log), server = makeServer(cfg.workerKey, room);
  server.listen(cfg.port, () => log('info', 'strategy_worker_started', { ...describeConfig(cfg), tickers: [...room.tickers.keys()] }));
  let began: number | null = null;
  const look = async () => { if (began !== null) return; began = Date.now(); try { await room.tick() } catch (e) { log('error', 'tick_failed', { error: (e as Error).name, message: (e as Error).message }) } finally { began = null } };
  const timer = setInterval(look, cfg.tickSeconds * 1000); void look();
  // a look that never ends stops the process; Railway starts it again, and it computes everything anew
  const dog = setInterval(() => { if (began !== null && Date.now() - began > HANG_MS) { log('error', 'tick_stuck', { running_ms: Date.now() - began }); process.exit(1) } }, 15_000);
  const stop = () => { clearInterval(timer); clearInterval(dog); server.close(); redis.close(); setTimeout(() => process.exit(0), 1000).unref() }; process.on('SIGTERM', stop); process.on('SIGINT', stop);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main().catch(e => { log('error', 'strategy_worker_failed_to_start', { message: (e as Error).message }); process.exit(1) });
