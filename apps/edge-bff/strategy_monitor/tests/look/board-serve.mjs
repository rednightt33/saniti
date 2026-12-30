/* The Indicators tab on made-up data, for its look check (board.mjs) and for eyes: the lab build of the page, and edge-bff's answers in the form the real services give them (the short file:
   apps/asset-publisher/board.py; the live routes: apps/edge-bff/app/live_prices.py). After npm run build:
     node tests/look/board-serve.mjs <port>
     POST /__set {"away": ["CVX"] (their files fail), "old": ["XMR"] (their files end 6 days ago), "stop": true (no live prices), "deaf": true (no live contracts),
       "hush": ["RAY"] (their prices and contracts ended a quarter of an hour ago), "dead": true (the service lives and hears no exchange), "out": true (the session ended), "slow": 3000 (the files take so many ms)}
   No market data; never in the image. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';

const APP = path.join(import.meta.dirname, '../../../static/strategy_monitor-app-lab'), PAGE = '/strategy_monitor-app/', DAY = 86400, STEP = { '5m': 300, '15m': 900, '1h': 3600, '4h': 14400, '1D': DAY };
const COLUMNS = ['c', 'f', 'fu', 's', 'su', 'oi', 'ls', 'fr', 'lo', 'sh', 'tp', 'fv', 'sv', 'xl', 'xs', 'yl', 'ys', 'tl', 'ts', 'el', 'es'], READ = new Set(['c', 'oi', 'ls', 'fr', 'tp', 'tl', 'ts', 'el', 'es']), g9 = v => v === null ? null : Number(v.toPrecision(9));
/** [code, name, price, decimals, size of its flows; 0: no contract] */
const COINS = [['BTC', 'Bitcoin', 96420, 2, 9e5], ['ETH', 'Ethereum', 3318.4, 2, 5e5], ['HYPE', 'Hyperliquid', 27.94, 3, 1.6e5], ['XMR', 'Monero', 211.6, 2, 3e4], ['GRAM', 'Gram', 5.482, 4, 4e4], ['PEPE', 'Pepe', .00001842, 8, 1.1e5], ['PUMP', 'Pump.fun', .004213, 6, 7e4], ['LIT', 'Lighter', 2.871, 3, 1.4e4], ['RAY', 'Raydium', 4.906, 3, 1.8e4], ['CVX', 'Convex Finance', 4.118, 3, 9e3], ['DATA', 'Streamr', .0392, 5, 6e3], ['SOL', 'Solana', 188.4, 2, 0], ['BNB', 'BNB', 702.5, 1, 0], ['DOGE', 'Dogecoin', .3184, 5, 0]];
const now = () => Math.floor(Date.now() / 1000), START = now(), END = Math.floor(START / DAY) * DAY, random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };

/** a coin's 5 minutes from 70 days back until the end of today */
function make([code, name, price, decimals, size], seed) {
  const r = random(seed * 7919 + 11), n = r => (r() + r() + r() + r() - 2) * 1.2, t0 = END - 70 * DAY, N = (DAY * 71) / 300, B = { t: [], o: [], h: [], l: [], c: [], v: [] }, K = Object.fromEntries(COLUMNS.map(k => [k, []])); let p = 1, drift = 0, oi = size * 40, ls = 1.2 + r(), fr = 1e-4, tp = 1.3 + r() * .5, tl = 9e5, ts = 7e5, el = 1, es = 1, heat = 0;
  for (let i = 0; i < N; i++) {
    if (r() < .004) drift = n(r) * .0011; if (r() < .006) heat = 3 + r() * 5; heat *= .93; const vol = .0016 * (1 + heat * .5), o = p, move = drift + n(r) * vol; p = Math.max(.2, p * (1 + move)); drift *= .985; const w = Math.abs(n(r)) * vol * p * .6, V = size * (1 + heat) * (.5 + r());
    B.t.push(t0 + i * 300); B.o.push(o); B.h.push(Math.max(o, p) + w); B.l.push(Math.min(o, p) - w); B.c.push(p); B.v.push(V / price / p);
    const f = (move / vol * .5 + n(r)) * V * .3, s = (move / vol * .4 + n(r)) * V * .12, open = Math.max(0, n(r) * V * .2 * (1 + heat)); oi = Math.max(size * 10, oi + n(r) * V * .15); ls = Math.max(.4, ls + n(r) * .012 - move * 3); fr = fr * .995 + n(r) * 6e-6 + move * .002; tp = Math.max(.5, tp + n(r) * .006); tl = Math.max(1e4, tl * (1 + n(r) * .01 - move * 6)); ts = Math.max(1e4, ts * (1 + n(r) * .01 + move * 6)); el = p * (1 + n(r) * .01); es = p * (1 - n(r) * .01);
    const row = { c: p, f: f / 24, fu: f, s: s / 24, su: s, oi, ls, fr, lo: r() < .25 + heat * .05 ? Math.max(0, -move / vol) * V * .02 * (1 + heat) : 0, sh: r() < .25 + heat * .05 ? Math.max(0, move / vol) * V * .02 * (1 + heat) : 0, tp, fv: V, sv: V * .3, xl: open * .5, xs: open * .4, yl: open * .3, ys: open * .3, tl, ts, el, es }; for (const k of COLUMNS) K[k].push(row[k]);
  }
  /* the price now is the one of the list */
  const at = Math.floor((START - t0) / 300), m = price / B.c[at]; for (const k of ['o', 'h', 'l', 'c']) B[k] = B[k].map(v => g9(v * m)); for (const k of ['c', 'el', 'es']) K[k] = K[k].map(v => g9(v * m)); return { ticker: `CRYPTO:${code}`, name, decimals, contract: size > 0, B, K };
}
const DATA = new Map(COINS.map((c, i) => make(c, i + 1)).map(c => [c.ticker, c]));
function fold({ B, K }, step, end) {
  const by = new Map(); B.t.forEach((t, i) => { if (t < end) (by.get(t - t % step) ?? by.set(t - t % step, []).get(t - t % step)).push(i) }); const n = Math.max(400 + DAY / step, Math.floor((3 * DAY + 600) / step)), I = [...by].slice(-n), last = L => L[L.length - 1];
  return [{ t: I.map(([t]) => t), o: I.map(([, L]) => B.o[L[0]]), h: I.map(([, L]) => Math.max(...L.map(i => B.h[i]))), l: I.map(([, L]) => Math.min(...L.map(i => B.l[i]))), c: I.map(([, L]) => B.c[last(L)]), v: I.map(([, L]) => g9(L.reduce((a, i) => a + B.v[i], 0))) },
    { t: I.map(([t]) => t), ...Object.fromEntries(COLUMNS.map(k => [k, I.map(([, L]) => g9(READ.has(k) ? K[k][last(L)] : L.reduce((a, i) => a + K[k][i], 0)))])) }];
}
const files = new Map(), put = doc => { const b = zlib.gzipSync(JSON.stringify(doc)), sha = crypto.createHash('sha256').update(b).digest('hex'); files.set(sha, b); return { url: `/f/${sha}`, sha256: sha, bytes: b.length, part: 'all' } };
const every = end => ({ t: Array.from({ length: 210 }, (_, i) => end - (210 - i) * 28800), rate: Array.from({ length: 210 }, (_, i) => 1e-4 * (1 + Math.sin(i / 9))) }), kept = new Map();
function board(c, end) { const id = c.ticker + end; if (!kept.has(id)) { const both = Object.fromEntries(Object.entries(STEP).map(([tf, s]) => [tf, fold(c, s, end)])); kept.set(id, put({ schema_version: 1, dataset: 'board', ticker: c.ticker, every: 28800, through: end, paid: every(end), candles: Object.fromEntries(Object.entries(both).map(([k, v]) => [k, v[0]])), contract: Object.fromEntries(Object.entries(both).map(([k, v]) => [k, v[1]])) })) } return kept.get(id) }
/** the files of a chart, for a coin without a short one */
const long = (c, tf) => { const [k] = fold(c, STEP[tf], END); return tf === '1D' ? put({ d: k.t.map(t => new Date(t * 1000).toISOString().slice(0, 10)), o: k.o, h: k.h, l: k.l, c: k.c, v: k.v }) : put(k) };

export function serve(port) {
  const set = { away: [], old: [], hush: [], stop: false, deaf: false, dead: false, out: false, slow: 0 }, streams = new Set(), log = []; let sent = 0;
  const codes = L => new Set(L.map(c => `CRYPTO:${c}`)), rows = (c, since) => { const out = [], T = till(c); for (let i = Math.max(0, (since - c.B.t[0]) / 300 | 0); c.B.t[i] <= T; i++) if (c.B.t[i] >= END) out.push([c.B.t[i], ...COLUMNS.slice(0, 13).map(k => c.K[k][i])]); return out };
  const till = c => now() - (codes(set.hush).has(c.ticker) ? 900 : 0), wake = () => ({ worker: set.dead ? null : { sockets_open: 1 }, live: true });
  const bar = (c, i, live) => ({ t: c.ticker, b: c.B.t[i], o: c.B.o[i], h: c.B.h[i], l: c.B.l[i], c: live ? g9(c.B.c[i] * (1 + Math.sin(Date.now() / 1700 + c.B.t[0] % 7 + i) * 4e-4)) : c.B.c[i], v: c.B.v[i] });
  const srv = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x'), p = u.pathname, json = (o, status = 200) => { const b = JSON.stringify(o); sent += b.length; r.writeHead(status, { 'content-type': 'application/json' }); r.end(b) }, file = (f, type) => { if (!fs.existsSync(f)) { r.writeHead(404); return r.end() } r.writeHead(200, { 'content-type': type ?? ({ '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' })[path.extname(f)] ?? 'application/octet-stream', 'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'" }); r.end(fs.readFileSync(f)) };
    let body = ''; q.on('data', d => { body += d }); q.on('end', () => {
      if (p.startsWith('/api') || p.startsWith('/f/')) log.push(p + u.search.slice(0, 80));
      if (p === PAGE) return file(path.join(APP, 'index.html')); if (p.startsWith(`${PAGE}lab/assets/`)) return file(path.join(APP, 'assets', path.basename(p))); if (p.startsWith('/fonts/')) return file(path.join(APP, '../fonts', path.basename(p)));
      if (p === '/__set') { Object.assign(set, JSON.parse(body)); if (set.stop || set.out) for (const s of streams) s.end(set.out ? 'event: end\ndata: {"reason":"signed_out"}\n\n' : ''); return json({}) } if (set.out && /^\/api\/(v1\/live|terminal)/.test(p)) return json({ error: { code: 'AUTH_REQUIRED', message: 'Sign in.' } }, 401); if (p === '/__said') { const o = { log: log.splice(0), sent, streams: streams.size }; sent = 0; return json(o) }
      if (p === '/api/v1/auth/session') return json({ authenticated: true, csrf_token: 'x', user: { login: 'made-up' }, access: { capabilities: ['*'], limits: {} } });
      if (p === '/api/terminal/v1/reference/assets') return json(put({ columns: ['ticker', 'name', 'contract'], ticker: [...DATA.keys()], name: [...DATA.values()].map(c => c.name), contract: [...DATA.values()].map(c => c.contract ? 'X' : null) }));
      if (p === '/api/terminal/v1/bundle') { const a = JSON.parse(body), c = DATA.get(a.ticker); if (set.slow && !q.waited) { q.waited = true; return setTimeout(() => q.emit('end'), set.slow) } if (!c || codes(set.away).has(a.ticker)) return json({ error: { code: 'AWAY', message: 'away' } }, 503); const tf = a.timeframe ?? '1D', end = codes(set.old).has(a.ticker) ? END - 6 * DAY : END;
        return json({ instrument: { name: c.name, price_decimals: c.decimals }, datasets: a.derivatives === 'board' ? c.contract ? { derivatives: { contract: 'X', files: [board(c, end)] } } : {} : { [tf === '1D' ? 'price' : 'intraday']: { files: [long(c, tf)] } } }) }
      if (p.startsWith('/f/')) { const b = files.get(p.slice(3)); sent += b.length; r.writeHead(200, { 'content-type': 'application/gzip' }); return r.end(b) }
      if (p === '/api/v1/live/derivatives') { const coins = {}; if (!set.deaf) for (const t of u.searchParams.get('tickers').split(',')) if (DATA.get(t)?.contract) coins[t] = { rows: rows(DATA.get(t), +u.searchParams.get('since')), paid: { t: [END, END + 28800], rate: [1e-4, 1e-4] } }; return json({ at: set.deaf ? START - 900 : now(), poll_s: 10, coins }) }
      if (p === '/api/v1/live/bars') { if (set.stop) return json({ error: { code: 'LIVE', message: 'no' } }, 503); const L = u.searchParams.get('tickers').split(',').map(t => DATA.get(t)), since = Math.max(END, +u.searchParams.get('since')); r.writeHead(200, { 'content-type': 'text/event-stream' }); const say = (e, d) => { const x = `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`; sent += x.length; r.write(x) };
        const run = (c, live) => bar(c, Math.floor((now() - c.B.t[0]) / 300), live); say('snapshot', { ...wake(), bars: L.flatMap(c => { const o = []; for (let i = (since - c.B.t[0]) / 300 | 0; c.B.t[i] <= till(c); i++) o.push(bar(c, i)); return o }) }); let pings = 0; const turn = setInterval(() => { if (!set.dead) say('bars', L.filter(c => !codes(set.hush).has(c.ticker)).map(c => run(c, true))); if (set.dead || ++pings % 5 === 0) say('ping', wake()) }, 1000); streams.add(r); r.on('close', () => { clearInterval(turn); streams.delete(r) }); return }
      if (p === '/api/strategy/v1/state') return json({ error: { code: 'STRATEGY_NOT_READY', message: 'The engine is starting.' } }, 503); if (p.includes('/logo/')) { r.writeHead(404); return r.end() } r.writeHead(404); r.end() }) }).listen(port, '127.0.0.1');
  return srv;
}
if (process.argv[1] === import.meta.filename) { serve(+process.argv[2] || 8390); console.log(`http://127.0.0.1:${+process.argv[2] || 8390}${PAGE}`) }
