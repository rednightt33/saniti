/* The asset indicator worker's private HTTP API (README.md "Routes"). Every route except /health needs x-indicator-worker-key = INDICATOR_WORKER_KEY, else 401.
   It reads and computes; it stores nothing, places no order and calls no model. Logs are JSON lines without secrets. */
import '@edge-lab';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import http from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Redis } from '../../alert-worker/src/redis.ts';
import { alarmOf, MOST_ALARMS } from './alarm.ts';
import type { Alarm } from './alarm.ts';
import { DAY, STEP, TF_S, TIMEFRAMES } from './bars.ts';
import { itemOf, ITEMS, MARKS } from './catalog.ts';
import { describeConfig, loadConfig } from './config.ts';
import { AssetFiles } from './files.ts';
import { glance, readLive, withContract } from './live.ts';
import { askOf } from './replay.ts';
import { Room } from './room.ts';
import { Setups, Wrong } from './setups.ts';
import { mapText, sheetText } from './text.ts';

export const KEY_HEADER = 'x-indicator-worker-key';
const HANG_MS = 300_000, MOST_KEYS = 12, MOST_BODY = 400_000;
export const log = (level: 'info' | 'warn' | 'error', event: string, fields: Record<string, unknown> = {}) => { process.stdout.write(JSON.stringify({ ts: new Date().toISOString(), level, event, ...fields }) + '\n') };
class Refusal extends Error { status: number; code: string; constructor(status: number, code: string, message: string) { super(message); this.status = status; this.code = code } }

const one = (q: URLSearchParams, k: string) => { const v = q.get(k); if (!v) throw new Refusal(422, 'INVALID_INPUT', `${k} is missing.`); return v };
const tfOf = (v: string) => { if (!TIMEFRAMES.includes(v)) throw new Refusal(422, 'INVALID_INPUT', `${v} is not a timeframe of the sheet: ${TIMEFRAMES.join(', ')}.`); return v };
function keysOf(q: URLSearchParams, most = MOST_KEYS): string[] {
  const keys = [...new Set((q.get('keys') ?? '').split(',').filter(Boolean))], wrong = keys.filter(k => !itemOf(k)); if (wrong.length) throw new Refusal(422, 'INVALID_INPUT', `Not an indicator of the catalog (/v1/catalog): ${wrong.join(', ')}.`);
  if (keys.length > most) throw new Refusal(422, 'INVALID_INPUT', `At most ${most} indicators at once.`); return keys;
}
const plain = (s: any) => ({ ...s, frames: s.frames?.map((f: any) => ({ ...f, readings: Object.fromEntries([...f.readings].map(([k, v]: [string, any[]]) => [k, Object.fromEntries(v.map(x => [x.k, { kind: x.kind, ...x.r, ...(x.cross ? { cross: x.cross } : {}), beside: x.beside, ...(x.missing ? { missing: true } : {}) }]))])) })) });
/** why there is nothing of a coin. One that is read, but not yet since the service started, is told apart from one that is not: "has no sheet. Held: …" once named the coin itself among those held */
function nothing(room: Room, ticker: string): Refusal {
  const c = room.coins.get(ticker), soon = 'Nothing is wrong with it: ask again in a minute.'; if (!room.coins.size) return new Refusal(404, 'STARTING', `The service has just started and is reading its coins. ${soon}`);
  if (!c) return new Refusal(404, 'NOT_READ', `${ticker} is not read. Read are: ${[...room.coins.keys()].join(', ')}.`);
  return c.error && c.error !== 'starting' ? new Refusal(404, 'NOT_READABLE', `${ticker} cannot be read now: ${c.error}`) : new Refusal(404, 'STARTING', `${ticker} is still being read, for the service has just started. ${soon}`);
}
export function answer(room: Room, url: URL): { json?: unknown; text?: string } {
  const q = url.searchParams, text = q.get('as') === 'text';
  if (url.pathname === '/v1/catalog') return { json: { timeframes: TIMEFRAMES, indicators: ITEMS.map(({ settings: _s, mtf: _m, req: _r, ...x }) => x), marks: MARKS } };
  if (url.pathname === '/v1/map') { const m = room.map(); return text ? { text: mapText(m) } : { json: { coins: m.map(s => 'frames' in s ? { ...s, frames: s.frames.map(({ readings: _, ...f }) => f) } : s) } } }
  if (url.pathname === '/v1/became') return { json: { timeframe: tfOf(one(q, 'tf')), coins: room.became(one(q, 'tickers').split(','), one(q, 'tf')) } };
  if (url.pathname === '/v1/unusual') return { json: room.unusual(tfOf(one(q, 'tf'))) };
  if (url.pathname === '/v1/sheet') {
    const ticker = one(q, 'ticker'), s = room.sheet(ticker, q.get('tf') ? q.get('tf')!.split(',').map(tfOf) : TIMEFRAMES);
    if (!s) throw nothing(room, ticker); return text ? { text: sheetText(s) } : { json: plain(s) };
  }
  if (url.pathname === '/v1/history') {
    const keys = keysOf(q), n = q.get('candles') === null ? Infinity : Number(q.get('candles')); if (n !== Infinity && !(Number.isSafeInteger(n) && n > 0)) throw new Refusal(422, 'INVALID_INPUT', 'candles is a whole number above 0.');
    const ticker = one(q, 'ticker'), h = room.history(ticker, tfOf(one(q, 'tf')), keys, n); if (!h) throw nothing(room, ticker); return { json: h };
  }
  throw new Refusal(404, 'NOT_FOUND', 'No such route.');
}
/** the sheet of a moment of the past (room.ts `then`), without what each reading stood beside */
async function then(room: Room, q: URLSearchParams): Promise<unknown> {
  const at = Number(one(q, 'at')); if (!Number.isFinite(at)) throw new Refusal(422, 'INVALID_INPUT', 'at is a time in seconds.');
  const ticker = one(q, 'ticker'), s = await room.then(ticker, at, one(q, 'tf').split(',').map(tfOf)); if (!s) throw nothing(room, ticker);
  return { ...s, frames: s.frames.map(f => ({ ...f, readings: Object.fromEntries([...f.readings].map(([k, v]) => [k, Object.fromEntries(v.map(x => [x.k, { kind: x.kind, ...x.r }]))])) })) };
}
/** the most candles of one past: a year of 5 minutes, three of 15 minutes; all there is of an hour and longer. Measured 2026-12-30 with all 82 indicators under the heap of the Dockerfile: 106,000 in 30 s, 245,000 end it */
const PAST_MS = 120_000, MOST_WAITING = 12, MOST_PAST = 366 * DAY / STEP;
/** one process at a time reads a past: a question waits for the one before it */
export function queue() {
  let waiting = 0, turn: Promise<unknown> = Promise.resolve();
  return <T>(run: () => Promise<T>): Promise<T> => { if (waiting >= MOST_WAITING) throw new Refusal(503, 'BUSY', 'Too many ask for a past now. Try again in a minute.'); waiting++; const mine = turn.then(run); turn = mine.catch(() => {}); return mine.finally(() => { waiting-- }) };
}
const QUEUE = queue(), program = (file: string) => fileURLToPath(new URL(file, import.meta.url));
/** from when on a count of an entry rule reads a timeframe of a coin (seconds): all there is, and no more than one past holds. undefined: what a chart opens with is all. A test asks for the same with `since=count`, so that neither reads more than the other (ERRORS M2076) */
const countsFrom = (room: Room, ticker: string, tf: string, now: number): number | undefined => { const r = room.coins.get(ticker)?.reach[tf]; return r && Math.ceil(Math.max(r.from, now - MOST_PAST * TF_S[tf])) };
/** where the older files of a coin begin is known once it was read. Until then a count would begin 300 days back on 1h, and pass for the whole past (ERRORS M2078): it is asked again in a minute */
const known = (room: Room, tickers: Iterable<string>): void => { for (const t of tickers) { const c = room.coins.get(t); if (c && !c.published) throw nothing(room, t) } };
/** the published past as CSV (past.ts), from the day `since` (`count`: from where a count begins) to the day `until` where they are named. `args`: what node is started with, by default as this process was */
export function askPast(args: readonly string[] = [...process.execArgv, program('./past.ts')], env = process.env, inTurn = QUEUE) {
  const run = (ask: readonly string[], res: http.ServerResponse) => new Promise<string | null>(ok => {
    if (res.destroyed) return ok(null);
    const p = spawn(process.execPath, [...args, ...ask], { env, stdio: ['ignore', 'pipe', 'pipe'], timeout: PAST_MS, killSignal: 'SIGKILL' }); let said = '';
    const gone = () => p.kill('SIGKILL'); res.on('close', gone); p.stderr.on('data', d => { said = (said + d).slice(-500) }); p.on('error', e => { said = e.message });
    p.stdout.once('data', d => { res.writeHead(200, { 'content-type': 'text/csv; charset=utf-8', 'content-encoding': 'gzip', 'cache-control': 'no-store' }); res.write(d); p.stdout.pipe(res, { end: false }) });
    // one that ends in the middle breaks the connection: half a past must not pass for a whole one
    p.on('close', code => { res.off('close', gone); if (code === 0 && res.headersSent) { res.end(); return ok(null) } if (res.headersSent) res.destroy(); ok(said || `ended with ${code}`) });
  });
  return async (room: Room, q: URLSearchParams, res: http.ServerResponse): Promise<void> => {
    const ticker = one(q, 'ticker'); if (!room.coins.has(ticker)) throw nothing(room, ticker); if (q.get('since')) known(room, [ticker]);
    const day = (k: string) => { const d = q.get(k) ?? ''; if (d && !(/^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)))) throw new Refusal(422, 'INVALID_INPUT', `${k} is a day, as 2022-01-31.`); return d };
    const tf = tfOf(one(q, 'tf')), s = TF_S[tf], now = Date.now() / 1000, begins = room.coins.get(ticker)?.reach[tf]?.from ?? -Infinity, counted = q.get('since') === 'count' ? countsFrom(room, ticker, tf, now) : undefined, asked = q.get('since') === 'count' ? '' : day('since'), since = counted !== undefined || !!asked, until = day('until');
    const at = (d: string) => Date.parse(d) / 1000, start = counted ?? (asked ? Math.max(at(asked), begins) : 0), n = since ? Math.floor((Math.min(until ? at(until) + DAY : Infinity, now) - start) / s) : 0;
    // days of which there is nothing are a question to put right, and no failure: an AI asked four times for each of three coins (2 Jan 2027)
    if (since && n <= 0) throw new Refusal(422, 'NOTHING_THEN', `There is nothing of ${ticker} ${tf} on the days you named${Number.isFinite(begins) ? `: it begins on ${new Date(begins * 1000).toISOString().slice(0, 10)}` : ''}.`);
    if (n > MOST_PAST) throw new Refusal(422, 'TOO_LONG', `Those are ${n.toLocaleString('en')} candles; one file holds at most ${MOST_PAST.toLocaleString('en')}, ${Math.floor(MOST_PAST * s / DAY)} days of ${tf}. Take it in parts, a file each, with the first and the last day of each.`);
    const ask = [ticker, tf, keysOf(q, Infinity).join(), since ? String(start) : '', until];
    const wrong = await inTurn(() => run(ask, res));
    if (wrong && !res.destroyed) throw new Error(`the past of ${ask.join(' ')}: ${wrong}`); if (wrong) log('warn', 'past_cut_off', { ask: ask.join(' '), message: wrong });
  };
}
/** entry rules on every candle there is of one coin and timeframe (replay.ts). It holds every indicator the rules read at once, over years: it has a heap of its own size (README.md "What it costs"), given back when it ends */
const REPLAY_HEAP = '--max-old-space-size=1024';
export function askReplay(args: readonly string[] = [...process.execArgv.filter(a => !a.startsWith('--max-old-space-size')), REPLAY_HEAP, program('./replay.ts')], env = process.env, inTurn = QUEUE) {
  const run = (said: string) => new Promise<unknown>((ok, no) => {
    const p = spawn(process.execPath, args, { env, stdio: ['pipe', 'pipe', 'pipe'], timeout: PAST_MS, killSignal: 'SIGKILL' }), out: Buffer[] = []; let wrong = ''; p.on('error', no); p.stdin.on('error', () => {}); p.stdin.end(said);
    p.stdout.on('data', d => out.push(d)); p.stderr.on('data', d => { wrong = (wrong + d).slice(-500) }); p.on('close', (code, signal) => { if (code === 0) try { return ok(JSON.parse(Buffer.concat(out).toString())) } catch { wrong ||= 'no answer' } no(new Error(wrong || `ended with ${signal ?? code}`)) });
  });
  return async (room: Room, body: unknown): Promise<unknown> => {
    const q = askOf(body); if (typeof q === 'string') throw new Refusal(422, 'INVALID_INPUT', q); if (!room.coins.has(q.ticker)) throw nothing(room, q.ticker); known(room, [q.ticker, ...[...JSON.stringify(q.rules).matchAll(/"ticker":"([^"]+)"/g)].map(x => x[1])]); const from: Record<string, number> = {}, now = Date.now() / 1000;
    for (const c of room.coins.values()) for (const tf of Object.keys(c.reach)) { const f = countsFrom(room, c.ticker, tf, now); if (f !== undefined) from[`${c.ticker}|${tf}`] = f }
    try { return { ticker: q.ticker, timeframe: q.timeframe, rules: await inTurn(() => run(JSON.stringify({ ...q, from }))) } } catch (e) { if (e instanceof Refusal) throw e; log('warn', 'replay_failed', { ticker: q.ticker, timeframe: q.timeframe, message: (e as Error).message }); throw new Refusal(503, 'NOT_COUNTED', `The past of ${q.ticker} ${q.timeframe} could not be counted: ${(e as Error).message}`) }
  };
}
/** the questions that carry alarms */
export async function asked(room: Room, path: string, body: any): Promise<unknown> {
  const one = (x: unknown): Alarm => { const a = alarmOf(x); if (typeof a === 'string') throw new Refusal(422, 'INVALID_INPUT', a); return a };
  if (path === '/v1/check') { const list = body?.alarms; if (!Array.isArray(list) || list.length > MOST_ALARMS) throw new Refusal(422, 'INVALID_INPUT', `alarms is a list of at most ${MOST_ALARMS}.`); 
    // one that cannot be read (an indicator left the catalog since it was set) says so and holds up no other
    return { alarms: list.map(x => { const a = alarmOf(x); return typeof a === 'string' ? { id: String(x?.id ?? '').slice(0, 40), coins: [], error: a } : room.check([{ ...a, after: Number.isFinite(x.after) ? x.after : null }])[0] }) } }
  if (path === '/v1/rehearse') { const q = body?.quiet_seconds; if (!Number.isFinite(q) || q < 0) throw new Refusal(422, 'INVALID_INPUT', 'quiet_seconds is a number from 0.'); return room.rehearse(one(body.alarm), q) }
  throw new Refusal(404, 'NOT_FOUND', 'No such route.');
}
/** the strategies of the owner's Setups table (setups.ts); edge-bff asks */
export async function setupsAsked(setups: Setups, path: string, body: any): Promise<unknown> {
  const to = body?.to ?? null; if (to !== null && !Number.isFinite(to)) throw new Refusal(422, 'INVALID_INPUT', 'to is a time in seconds, or null.');
  try {
    if (path === '/v1/setups') return await setups.exchange(body); const got = path === '/v1/setups/bars' ? setups.bars(String(body?.ticker), to) : path === '/v1/setups/chart' ? setups.chart(body?.rule, String(body?.ticker), to, !!body?.trade, Number.isFinite(body?.signal) ? body.signal : null) : undefined;
    if (got === undefined) throw new Refusal(404, 'NOT_FOUND', 'No such route.'); if (got === null) throw new Refusal(404, 'NO_CANDLES', 'No candles are held of it.'); return got;
  } catch (e) { if (e instanceof Wrong) throw new Refusal(422, 'INVALID_INPUT', e.message); throw e }
}
async function bodyOf(req: http.IncomingMessage): Promise<unknown> {
  let s = ''; for await (const part of req) { s += part; if (s.length > MOST_BODY) throw new Refusal(413, 'TOO_LARGE', 'The request is too large.') }
  try { return JSON.parse(s) } catch { throw new Refusal(422, 'INVALID_INPUT', 'The request is not JSON.') }
}
export function makeServer(workerKey: string, room: Room, past = askPast(), replay = askReplay()): http.Server {
  const setups = new Setups(room);
  const key = Buffer.from(workerKey), known = (got: unknown) => { if (typeof got !== 'string') return false; const g = Buffer.from(got); return g.length === key.length && crypto.timingSafeEqual(g, key) };
  const send = (res: http.ServerResponse, status: number, body: unknown, type = 'application/json') => { const s = typeof body === 'string' ? body : JSON.stringify(body); res.writeHead(status, { 'content-type': type, 'content-length': Buffer.byteLength(s), 'cache-control': 'no-store' }); res.end(s) };
  return http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://worker');
    try {
      if (req.method !== 'GET' && req.method !== 'POST') throw new Refusal(404, 'NOT_FOUND', 'No such route.');
      if (url.pathname === '/health' && req.method === 'GET') return send(res, 200, room.health());
      if (!known(req.headers[KEY_HEADER])) throw new Refusal(401, 'UNAUTHORIZED', 'The key is missing or wrong.');
      if (req.method === 'POST') { const body = await bodyOf(req); return send(res, 200, await (url.pathname === '/v1/replay' ? replay(room, body) : url.pathname.startsWith('/v1/setups') ? setupsAsked(setups, url.pathname, body) : asked(room, url.pathname, body))) }
      if (url.pathname === '/v1/then') return send(res, 200, await then(room, url.searchParams));
      if (url.pathname === '/v1/price') { const t = one(url.searchParams, 'ticker'), p = await room.price(t); if (!p) throw nothing(room, t); return send(res, 200, p) }
      if (url.pathname === '/v1/past') return await past(room, url.searchParams, res);
      const a = answer(room, url); return a.text !== undefined ? send(res, 200, a.text, 'text/plain; charset=utf-8') : send(res, 200, a.json);
    } catch (e) {
      if (e instanceof Refusal && e.status === 413) res.setHeader('connection', 'close');         // the rest of it is not read
      if (e instanceof Refusal) return send(res, e.status, { error: { code: e.code, message: e.message } });
      log('error', 'request_failed', { path: url.pathname, error: (e as Error).name, message: (e as Error).message }); send(res, 500, { error: { code: 'INTERNAL_ERROR' } });
    }
  });
}

export async function main(env = process.env): Promise<void> {
  const cfg = loadConfig(env), files = new AssetFiles({ url: cfg.terminalUrl, proxyKey: cfg.proxyKey, fileOrigin: cfg.fileOrigin }), redis = new Redis(cfg.redisUrl, 15_000);
  const room = new Room({ tickers: async () => withContract(redis, await files.tickers()), files: (t, have) => files.read(t, have), live: t => readLive(redis, t), glance: ts => glance(redis, ts) }, cfg.refreshSeconds * 1000, log), server = makeServer(cfg.workerKey, room);
  server.listen(cfg.port, () => log('info', 'asset_indicator_worker_started', { ...describeConfig(cfg), indicators: ITEMS.length }));
  let began: number | null = null;
  const look = async () => { if (began !== null) return; began = Date.now(); try { await room.tick(); room.recount() } catch (e) { log('error', 'tick_failed', { error: (e as Error).name, message: (e as Error).message }) } finally { began = null } };
  const timer = setInterval(look, cfg.tickSeconds * 1000); void look();
  // a look that never ends stops the process; Railway starts it again, and it computes everything anew
  const dog = setInterval(() => { if (began !== null && Date.now() - began > HANG_MS) { log('error', 'tick_stuck', { running_ms: Date.now() - began }); process.exit(1) } }, 15_000);
  const stop = () => { clearInterval(timer); clearInterval(dog); server.close(); redis.close(); setTimeout(() => process.exit(0), 1000).unref() }; process.on('SIGTERM', stop); process.on('SIGINT', stop);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main().catch(e => { log('error', 'asset_indicator_worker_failed_to_start', { message: (e as Error).message }); process.exit(1) });
