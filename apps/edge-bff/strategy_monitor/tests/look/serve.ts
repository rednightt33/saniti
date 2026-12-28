/* The built page on made-up data, for the look check (check.mjs) and for eyes: the real engine (apps/strategy-worker) reads the agreed mockup's own
   candles, and edge-bff's answers are written here in its shape (src/types.ts; the real edge-bff behind the page: tests/test_strategy_browser.py).
     node --import ../../backtest-worker/loader/register.mjs tests/look/serve.ts <port>       (from strategy_monitor/, after npm run build)
     POST /__set {"moment": "wait" | "early" (one condition met, the third holding before its turn) | "buy" | "later" | "down" | "starting" | "refused", "many": true, "trades": false, "price": 74.2, "low": true (coins under 0.001), "silent": true, "failOn": "/chart", "close": true, "tg": "none" | "linked" | "blocked" | "off", "tgFail": "words"}
   No market data; never in the image. */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { walk } from '../../../../../verification/strategy_monitor/mockup/v4/core.ts';
import { Room } from '../../../../strategy-worker/src/engine-room.ts';
import type { LiveRow } from '../../../../strategy-worker/src/live.ts';
import { KIND_SPECS } from '../../../../strategy-worker/src/kinds.ts';
import { loadBook, readBook } from '../../../../strategy-worker/src/setups.ts';
import { replay } from '../../../../strategy-worker/src/trades.ts';
import { signalOut } from '../../../../strategy-worker/src/view.ts';
import { EXTRA } from '../../../../strategy-worker/tests/made-up.ts';
import type { Settings, State, Trade } from '../../src/types.ts';

const HERE = import.meta.dirname, APP = path.join(HERE, '../../..'), N = 8200, END = 1798386000 + 300 * 60 * 3, NOW: Record<string, number> = { wait: 8032, early: 8069, buy: 8066, later: 8118, down: 8032, starting: 8032, refused: 8032 }, FEE = .2;
const made = loadBook(KIND_SPECS), short = EXTRA[0], beli = { ...short, id: 'beli_2', name: 'Beli 2', side: 'long', conditions: [{ kind: 'ema_side', tf: '1h', length: 100, side: 'above' }, { kind: 'divergence', tf: '5m', event: 'bull', within_hours: 4 }, { kind: 'candle_a', tf: '5m', side: 'above' }] };
const COINS: [string, number, number, number, number][] = [['HYPE', 1891, 62, .00235, 3], ['BTC', 41, 88200, .0011, 0], ['ETH', 77, 3040, .0015, 2], ['SOL', 102, 188, .0019, 2], ['XRP', 15, 2.31, .0019, 4], ['DOGE', 63, .318, .0023, 5]], LOW: [string, number, number, number, number][] = [['PEPE', 21, .0000138, .0023, 8], ['SHIB', 33, .00000742, .0021, 9]];
const DATA = new Map([...COINS, ...LOW].map(([c, seed, p, vol, dec]) => ['CRYPTO:' + c, { sym: c, dec: c === 'HYPE' ? 2 : dec, b: walk(seed, N, p, vol, END, dec) }]));
const set = { moment: 'wait', many: false, trades: true, price: null as number | null, paused: false, revision: 0, fail: '', low: false, silent: false, failOn: '', close: false, gone: false, tg: 'linked' as 'none' | 'linked' | 'blocked' | 'off', tgFail: '', ai: '' }; let settings: Settings | null = null, room: Room, trades: Trade[] = [], calls: string[] = [];
const HYPES = { early: { sym: 'HYPE', dec: 2, b: walk(202, N, 62, .00235, END, 3) }, other: DATA.get('CRYPTO:HYPE')! };
async function make() {
  DATA.set('CRYPTO:HYPE', set.moment === 'early' ? HYPES.early : HYPES.other);
  const now = NOW[set.moment], all = made.setups.map(s => s.id), book = readBook({ setups: [...made.setups, beli, short], watch: set.low ? LOW.map(q => ({ ticker: 'CRYPTO:' + q[0], setups: all })).concat({ ticker: 'CRYPTO:HYPE', setups: all }) : set.many ? COINS.map(q => 'CRYPTO:' + q[0]).map(ticker => ({ ticker, setups: [...all, 'beli_2', 'short_3'] })) : [{ ticker: 'CRYPTO:HYPE', setups: all }] }, KIND_SPECS);
  const cut = (t: string, a: number, z: number) => { const { b } = DATA.get(t)!; return { t: b.t.slice(a, z), o: b.o.slice(a, z), h: b.h.slice(a, z), l: b.l.slice(a, z), c: b.c.slice(a, z) } };
  room = new Room({ files: async t => ({ bars: cut(t, 0, 7800), instrument: { symbol: DATA.get(t)!.sym, name: DATA.get(t)!.sym, pair: DATA.get(t)!.sym + 'USDT', venue: 'Made up', quote: 'USDT', decimals: DATA.get(t)!.dec }, generated_at: 'g' }), live: async t => { const q = cut(t, 7800, now + 1); return q.t.map((x, k): LiveRow => ({ b: x, o: q.o[k], h: q.h[k], l: q.l[k], c: q.c[k], closed: true, p: x - 300 })) } }, 0, () => {}, book);
  await room.tick(); const x = room.exchange(0, []);
  settings ??= { setups: Object.fromEntries(x.setups.map(s => [s.id, { mode: 'paper' as const, risk_pct: s.paper.risk_pct, max_leverage: s.paper.max_leverage }])), balance: 1000, max_open: 3, day_loss_pct: 5, telegram: { signal: true, closed: true, stopped: true } };
  const w = room.tickers.get('CRYPTO:HYPE')!, t = (i: number) => w.x!.b.t[i]; trades = []; let id = 0;
  if (set.trades) for (const s of made.setups) { const { c, r } = w.read.get(s.id)!, waiting = r.signals.filter(q => q.i === now);
    for (const q of [...replay(c, r.signals, FEE / 100), ...waiting.map(signal => ({ signal, entry_t: null, price: null, stop: null, end: null, ret: null, r: null, skipped: false }))]) { const o = signalOut(c, q.signal, 'CRYPTO:HYPE'), mine = settings.setups[s.id], dist = q.price === null ? 1 : (1 - q.stop! / q.price) * 100, size = Math.min(settings.balance * mine.risk_pct / (dist * 1.75), settings.balance * mine.max_leverage), last = w.x!.b.c[now], ret = q.price === null ? null : (q.end?.price ?? last) / q.price - 1 - FEE / 100, skip = q.skipped || o.too_far, R = q.price === null ? 0 : q.price - q.stop!;
      trades.push({ id: ++id, ticker: 'CRYPTO:HYPE', setup: s.id, version: 1, side: 'long', close: o.close, dist_pct: o.dist_pct, facts: o.facts as Trade['facts'], status: skip ? 'skipped' : q.price === null ? 'entering' : q.end ? 'closed' : 'open', skipped_for: skip ? 'stop_too_far' : null, signal_t: o.t, gone: false, entry_t: skip ? null : q.entry_t, entry: skip ? null : q.price, stop: skip ? null : q.stop, target: skip || q.price === null ? null : s.target === null ? null : 'r' in s.target ? q.price + s.target.r * R : q.price + s.target.atr * (o.atr ?? 0),
        emergency: skip || q.price === null ? null : q.price - 2 * R, until: skip || q.entry_t === null ? null : q.entry_t + s.hold_hours * 3600, size_usd: skip || q.price === null ? null : size, risk_usd: skip || q.price === null ? null : size * dist * 1.75 / 100, leverage: skip || q.price === null ? null : size / settings.balance, exit: q.end?.price ?? null, ended_t: q.end?.t ?? null, ended_by: (q.end?.why ?? null) as Trade['ended_by'], result_pct: skip || ret === null ? null : ret * 100, result_r: skip || ret === null ? null : ret / (dist / 100), result_usd: skip || ret === null ? null : size * ret, ...(q.end || skip ? {} : { price: last }) }) } }
  trades.sort((a, b) => b.signal_t - a.signal_t || a.id - b.id); void t;
}
function state(): State {
  const x = room.exchange(0, []), running = trades.filter(t => t.status === 'open' || t.status === 'entering').map(t => { if (t.status !== 'open' || set.price === null) return t; const ret = (set.price / t.entry! - 1) * 100 - FEE; return { ...t, price: set.price, result_pct: ret, result_r: ret / ((1 - t.stop! / t.entry!) * 100), result_usd: t.size_usd! * ret / 100 } }), closed = trades.filter(t => t.status === 'closed'), sum = (f: (t: Trade) => number | null, l: Trade[]) => l.reduce((s, t) => s + (f(t) ?? 0), 0), s = settings!, open = running.filter(t => t.status === 'open');
  const at = room.tickers.get('CRYPTO:HYPE')!.x!.b.t[NOW[set.moment]], today = Math.floor((at + 25200) / 86400);
  return { tickers: x.tickers.map((t: any) => ({ ...t, stopped: set.moment === 'down', forming: set.price === null ? null : { t: at + 300, o: t.price, h: Math.max(t.price, set.price), l: Math.min(t.price, set.price), c: set.price }, price: set.price ?? t.price, live: !set.silent })), reachable: !set.silent,
    rows: x.rows.map(r => { const p = r.plan, m = s.setups[r.setup] ?? { risk_pct: 1, max_leverage: 2 }; return { ...r, ...(r.signal ? { skipped_for: p?.too_far ? 'stop_too_far' : (s.setups[r.setup]?.mode === 'signals') ? 'signals_only' : set.paused ? 'paused' : null } : {}), plan: p && !p.too_far ? { ...p, size_usd: Math.min(s.balance * m.risk_pct / (p.dist_pct * 1.75), s.balance * m.max_leverage), risk_usd: s.balance * m.risk_pct / 100 } : p } }) as State['rows'], running, setups: x.setups.filter(q => q.watched.length) as State['setups'],
    totals: { result_usd: sum(t => t.result_usd, open), size_usd: sum(t => t.size_usd, open), risk_usd: sum(t => t.risk_usd, open), open: running.length, closed_today: sum(t => t.result_usd, closed.filter(t => Math.floor((t.ended_t! - 300 + 25200) / 86400) === today)), balance: s.balance + sum(t => t.result_usd, closed) }, settings: s, telegram: set.tg, paused: set.paused, revision: set.revision, over: `${closed.length}:${set.moment}:${set.trades}`, fee_pct: FEE };
}
const record = () => Object.fromEntries(made.setups.map(s => { const v = trades.filter(t => t.setup === s.id && t.status === 'closed').map(t => t.result_r!), w = v.filter(q => q > 0), l = v.filter(q => q <= 0), sum = (q: number[]) => q.reduce((a, b) => a + b, 0); return [s.id, { trades: v.length, win_rate: w.length / v.length * 100, avg_win: w.length ? sum(w) / w.length : null, avg_loss: l.length ? sum(l) / l.length : null, expectancy: sum(v) / v.length, profit_factor: l.length ? sum(w) / -sum(l) : null }] as const }).filter(([, r]) => r.trades));
/** the AI Trader tab's answer: what the real engine said on a made-up market (apps/ai-gateway/tests/sample.py), in the shape a moment needs */
let aiPaused = false; const AI = JSON.parse(fs.readFileSync(path.join(HERE, 'ai_state.json'), 'utf8'));
function aiState() {
  const x = structuredClone(AI), t = x.traders[0]; t.paused = aiPaused; if (set.ai === 'new') { Object.assign(t, { open: [], closed: [], decisions: [], waiting: [], strategies: [], experiments: [], points: [], value: 10000, balance: 10000, today_usd: 0 }); for (const k of ['record', 'record_tested', 'record_untested']) t[k] = { trades: 0, won: 0, average_r: null, profit_factor: null } }
  if (set.ai === 'stopped') t.read_at = x.now - 4000; if (set.ai === 'dry') t.prices_late = { since: x.now - 1500, tickers: ['CRYPTO:HYPE', 'CRYPTO:PEPE'] }; if (set.ai === 'held') { t.trouble = 'Claude takes no more calls now: a limit of the subscription or of the task is reached'; t.hold_until = x.now + 900 } if (set.ai === 'off') t.connected = false; if (set.ai === 'none') x.traders = [];
  if (set.ai === 'three' || set.ai === 'eleven') for (const [c, p, d] of [['RAY', 1.2841, -4.2], ['LIT', .8123, -1.1], ['GRAM', .01794, 6.3], ['DATA', .0341, .4], ['CVX', 2.917, -2.6]] as const) x.coins.push({ ticker: 'CRYPTO:' + c, price: p, change: d, trend: Array.from({ length: 25 }, (_, i) => p * (1 + d / 100 * (i / 24 - 1) + Math.sin(i * 1.7 + p) * .006)) });
  if (set.ai === 'three') { const y = structuredClone(t), z = structuredClone(t); y.trader = 'claude-2'; z.trader = 'gpt-long-name-of-a-trader'; y.value *= 1.09; z.value *= .97; y.points.forEach((p: number[], i: number) => { p[1] *= 1 + i / 800 }); z.points.forEach((p: number[], i: number) => { p[1] *= 1 - i / 2400 }); for (const [q, n] of [[y, 1000], [z, 2000]] as const) { for (const d of q.decisions) d.decision_id += n; for (const d of [...q.open, ...q.closed]) { d.decision_id += n; d.trade_id += n } } x.traders.push(y, z) }
  return x;
}
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
await make();
http.createServer(async (req, res) => {
  const u = new URL(req.url!, 'http://x'), json = (v: unknown, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(v)) }, no = (code: number, c: string, message: string, field?: string) => json({ error: { code: c, message, field } }, code), body = async () => { let s = ''; for await (const c of req) s += c; return s ? JSON.parse(s) : {} };
  // the Terminal's logos: made up here (LOOK_LOGOS names a folder of real ones, for a picture); XRP has none
  if (u.pathname.startsWith('/api/terminal/v1/logo/')) { const c = decodeURIComponent(u.pathname.split('/').pop()!).split(':').pop()!, f = process.env.LOOK_LOGOS && path.join(process.env.LOOK_LOGOS, path.basename(c) + '.png'), g = f && f.replace('.png', '.svg'); if (c === 'XRP') { res.writeHead(404); return res.end() }
    if (f && fs.existsSync(f)) { res.writeHead(200, { 'content-type': 'image/png' }); return res.end(fs.readFileSync(f)) } if (g && fs.existsSync(g)) { res.writeHead(200, { 'content-type': 'image/svg+xml' }); return res.end(fs.readFileSync(g)) } res.writeHead(200, { 'content-type': 'image/svg+xml' }); return res.end(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="hsl(${c.charCodeAt(0) * 37 % 360} 60% 50%)"/></svg>`) }
  if (u.pathname === '/__set') { const b = await body(), again = ['moment', 'many', 'trades', 'low'].some(k => k in b && b[k] !== (set as any)[k]); Object.assign(set, b); if (again || b.remake) await make(); if (b.close) { const t = trades.find(q => q.status === 'open'); if (t) Object.assign(t, { status: 'closed', exit: t.target ?? t.close, ended_t: NOW[set.moment] ? room.tickers.get('CRYPTO:HYPE')!.x!.b.t[NOW[set.moment]] + 300 : null, ended_by: 'target', result_pct: 3, result_r: 3, result_usd: 30 }) } return json(set) }
  if (u.pathname === '/__calls') { const c = calls; calls = []; return json(c) }
  if (u.pathname.startsWith('/api/strategy/v1')) {
    const p = u.pathname.slice(16), trade = u.searchParams.get('trade'), t = trade ? trades.find(q => String(q.id) === trade) : null; calls.push(`${req.method} ${p}${u.search}`);
    if (set.failOn && p.startsWith(set.failOn)) return no(503, 'STRATEGY_NOT_READY', 'The strategy engine does not answer right now. Try again in a few seconds.'); if (set.fail === '401') return no(401, 'UNAUTHENTICATED', 'Your session has ended.');
    if (set.fail) return no(503, 'STRATEGY_NOT_READY', set.fail); if (set.moment === 'starting') return no(503, 'STRATEGY_NOT_READY', 'The strategy engine is not running yet. Try again in a few seconds.'); if (set.moment === 'refused') return no(403, 'CAPABILITY_REQUIRED', 'This page is not in your plan.');
    if (p === '/ai') { if (set.ai === 'down') return no(503, 'AI_TRADER_NOT_READY', 'The AI Trader engine does not answer right now. The page asks again by itself.'); return json(aiState()) } if (p === '/ai/pause') { const b = await body(); aiPaused = b.paused; return json(b) }
    if (p === '/state') return json(state()); if (p === '/trades') return json({ trades: trades.filter(q => q.status === 'closed' || q.status === 'skipped').map(q => ({ ...q, gone: set.gone })), record: record() });
    if (p === '/bars') return json(room.bars(t?.ticker ?? u.searchParams.get('ticker')!, null)); if (p === '/chart') return json(room.chart(t?.ticker ?? u.searchParams.get('ticker')!, t?.setup ?? u.searchParams.get('setup')!, null));
    if (p.startsWith('/telegram')) {
      const chat = () => ({ available: set.tg !== 'off', bot: '@EDGESignalsBot', link: set.tg === 'linked' || set.tg === 'blocked' ? { name: 'Daniel', username: 'daniel_made_up', status: set.tg, linked_at: '2026-12-27T03:00:00Z' } : null });
      if (req.method === 'POST' && set.tgFail) return no(503, 'TELEGRAM_NOT_READY', set.tgFail);
      if (p === '/telegram/link') return json({ url: 'https://t.me/EDGESignalsBot?start=made-up-code', expires_at: new Date(Date.now() + 600e3).toISOString() }); if (p === '/telegram/test') return json({ sent: true });
      if (req.method === 'DELETE') set.tg = 'none'; return json(chat());
    }
    if (p === '/pause') { set.paused = (await body()).paused; return json({ paused: set.paused, revision: ++set.revision }) }
    if (p === '/settings') { const b = await body(); if (b.revision !== set.revision) return no(409, 'REVISION_CONFLICT', 'The settings changed in another tab or device. Open them again to see the new ones, then save.'); if (b.settings.balance === 13) return no(422, 'INVALID_INPUT', 'Enter a balance from $10 to $10,000,000.', 'balance'); settings = b.settings; return json({ settings, revision: ++set.revision }) }
  }
  if (u.pathname.startsWith('/api/')) return json({ csrf_token: 'x', authenticated: true, access: { capabilities: ['*'] } });
  const f = u.pathname === '/' ? '/strategy_monitor-app/index.html' : u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname, file = path.join(APP, 'static', path.normalize(f)); if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end() }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }); res.end(fs.readFileSync(file));
}).listen(Number(process.argv[2] ?? 8123), '127.0.0.1', () => console.log('ready'));
