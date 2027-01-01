/* The pages of EDGE on made-up data for the phone QA (crawl.mjs): `sites[name]()` starts one and answers { url, route?, end }. */
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
export const EDGE = fileURLToPath(new URL('../../apps/edge-bff/', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const files = (app, q = '', dist = 'dist-fixture') => () => new Promise(ok => { const s = createServer((a, r) => { const p = new URL(a.url, 'http://x').pathname; let f = p.startsWith('/fonts/') ? join(EDGE, 'static', p) : join(EDGE, app, dist, p.replace(`/${app}-app/`, '') || 'index.html');
  if (!existsSync(f) || statSync(f).isDirectory()) f = p.startsWith(`/${app}-app/`) ? join(EDGE, app, dist, 'index.html') : ''; if (!f) { r.writeHead(404); r.end(); return } r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f)) })
  .listen(0, () => ok({ url: `http://localhost:${s.address().port}/${app}-app/${q}`, end: () => s.close() })) });
const child = (cmd, args, cwd, read) => new Promise((ok, no) => { const c = spawn(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => c.kill()); c.once('exit', () => no(new Error('ended'))); c.stdout.once('data', d => ok({ url: read(String(d)), end: () => c.kill() })) });
/** two years of a made-up stock, its index and eight brokers */
function madeUp() {
  const D = mkdtempSync(join(tmpdir(), 'qa-')), save = (n, o) => writeFileSync(join(D, n), JSON.stringify(o)); let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647, days = [];
  for (const d = new Date(Date.UTC(2025, 0, 2)); d < new Date(Date.UTC(2026, 11, 31)); d.setUTCDate(d.getUTCDate() + 1)) if (d.getUTCDay() % 6) days.push(d.toISOString().slice(0, 10));
  const px = p => days.map(d => { const o = p; p = Math.max(50, Math.round(p * (1 + (r() - .5) * .04))); return [d, o, Math.max(o, p) + 20, Math.min(o, p) - 20, p, Math.round(1e8 * (.5 + r()))] }), P = px(4000), B = ['YP', 'PD', 'XL', 'CC', 'AK', 'BK', 'ZP', 'RX'], bk = [];
  P.slice(0, -5).forEach(([d, , , , c]) => { for (const b of B) for (const i of ['Domestic', 'Foreign']) { const l = Math.round(1e5 * r()), m = Math.round(1e5 * r()); bk.push([d, b, i, 'RG', l * 100 * c, m * 100 * c, l, m, false, 40, 40]) } });
  save('px_BBRI.json', { rows: P }); save('px_IHSG.json', { rows: px(7000) }); save('bk_BBRI.json', { rows: bk }); save('brokers.json', B.map(b => [b, `${b} Sekuritas`, 'Mixed'])); return D;
}
/** the Alerts page's answers, those of its own look check (verification/terminal_api/alerts/page_check.mjs) */
async function alerts() {
  const src = readFileSync(fileURLToPath(new URL('../terminal_api/alerts/page_check.mjs', import.meta.url)), 'utf8'), a = src.indexOf('const now = Date.now()'), b = src.indexOf('const TYPES'), made = new Function(src.slice(a, b) + '; return { ALERTS, EVENTS, notify }')();
  const json = { '/api/v1/auth/session': { csrf_token: 'c'.repeat(32), login: 'admin', access: { capabilities: ['*'] } }, '/api/v1/alerts/log': { events: made.EVENTS, unread: 1 }, '/api/v1/alerts/settings': { settings: { notify: made.notify, schedule: { mode: 'market_hours' } } }, '/api/v1/alerts/bulk': { changed: 2 },
    '/api/v1/alerts': { alerts: made.ALERTS, held: 6, unread: 1, limits: { alerts: 25, emails_day: 20, conditions: 5, plan_limited: true } }, '/api/terminal/v1/state': { price_through: '2026-12-17', broker_through: '2026-12-16' } };
  const f = await files('alerts', '', 'dist')();
  return { ...f, route: c => c.route(/\/api\//, r => { const p = new URL(r.request().url()).pathname; return json[p] ? r.fulfill({ json: json[p] }) : r.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND' } } }) }) };
}
export const sites = {
  overview: files('overview'), sector: files('sector'), watchlist: files('watchlist'), broker_pnl: files('broker_pnl'), radar: files('radar', '?data=wide'), corp_actions: files('corp_actions', '?today=2026-12-20'),
  screener: files('screener'), backtest: files('backtest'), admin: files('admin'), alerts,
  leaderboard: async () => { const x = await (await import(EDGE + 'leaderboard/tests/look/serve.mjs')).serve({ stocks: 860 }); return { url: x.base, end: () => x.srv?.close() } },
  pattern_scan: async () => { const x = await (await import(EDGE + 'pattern_scan/tests/look/serve.mjs')).serve({ stocks: 300 }); return { url: x.base, end: () => x.srv.close() } },
  strategy_monitor: () => { const port = 8700 + process.pid % 200; return child('node', ['--experimental-strip-types', '--no-warnings', '--import', '../../backtest-worker/loader/register.mjs', 'tests/look/serve.ts', String(port)], EDGE + 'strategy_monitor', () => `http://127.0.0.1:${port}/`) },
  terminal: async () => { const s = await (await import('../terminal_api/terminal_look/serve.mjs')).serve(madeUp(), 'BBRI'); return { url: s.origin + (s.path ?? '/terminal-app/'), end: () => s.close() } },
  ai_screener: () => child(process.env.QA_PYTHON ?? 'python3', [fileURLToPath(new URL('ai_site.py', import.meta.url))], EDGE + 'tests', d => d.trim()),
};
