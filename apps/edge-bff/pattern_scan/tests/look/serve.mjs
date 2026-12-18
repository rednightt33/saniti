/* EXEC-CHART-PATTERNS F3, tests only: a local server for the look check. It serves the production build
   (../static/pattern_scan-app, `npm run build`) at /pattern_scan-app/, the fonts, a session answer and edge-bff's Pattern
   Scan routes as verification/pattern_scan/CONTRACT.md section 3 writes them, on the made-up market of
   tests/fixture/make.mjs: POST /api/pattern-scan/v1/scan (202 running with its progress for `polls` reads of its key, then
   200 done; a screen already made answers 200 at once), GET /scan/{key}, GET /bars. GET /__set?<k>=<v> changes the server's
   behaviour for the next requests: fail=1 (every route 503), polls=<n>, unavailable=1h (that timeframe refused 400
   TIMEFRAME_UNAVAILABLE), lost=1 (the next poll 404s once, as after a worker restart), barsfail=1. /__asks counts the requests. */
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../fixture/make.mjs';

const here = fileURLToPath(new URL('.', import.meta.url)), app = join(here, '..', '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
export function serve(o = {}) {
  const dist = join(app, '..', 'static', 'pattern_scan-app'), fonts = join(app, '..', 'static', 'fonts');
  if (!existsSync(join(dist, 'index.html'))) throw new Error('serve: run `npm run build` first');
  const M = build({ stocks: o.stocks ?? 900 });
  const cfg = { fail: false, polls: 2, unavailable: '', lost: false, barsfail: false };
  const asks = { scan: 0, poll: 0, bars: 0, bodies: [] };
  const scans = new Map();          // key -> { tfs, profile, left }
  const done = new Set();           // the screens already made (the worker's cache)
  const keyOf = (tfs, p) => Buffer.from(`${[...tfs].sort().join(',')}|${p}`).toString('hex');
  return new Promise(ok => {
    const srv = createServer(async (req, res) => {
      const u = new URL(req.url, 'http://x'), p = u.pathname;
      const send = (c, t, b) => { res.writeHead(c, { 'content-type': t }); res.end(b) }, json = (c, b) => send(c, 'application/json', JSON.stringify(b));
      const err = (c, code, message, field) => json(c, { error: { code, field: field ?? null, message } });
      if (p === '/__set') { for (const [k, v] of u.searchParams) cfg[k] = v === '1' ? true : v === '0' ? false : /^\d+$/.test(v) ? +v : v; if (u.searchParams.has('reset')) { done.clear(); scans.clear() } return json(200, { cfg, asks }) }
      if (p === '/__asks') return json(200, asks);
      if (p.startsWith('/fonts/')) { const f = join(fonts, p.slice(7)); return existsSync(f) ? send(200, TYPES[extname(f)] || 'text/css', readFileSync(f)) : send(404, 'text/plain', '') }
      if (p.startsWith('/favicon')) return send(200, 'image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg"/>');
      if (p === '/api/v1/auth/session') return json(200, { authenticated: true, login: 'look', owner_key: 'u_look', csrf_token: 'csrf-look', capabilities: {}, username: 'look', access: { capabilities: ['*'] } });
      if (p.startsWith('/api/pattern-scan/') && cfg.fail) return err(503, 'PATTERN_SCAN_UNAVAILABLE', 'The pattern scan service did not answer. Try again in a minute; nothing on this page changed.');
      if (req.method === 'POST' && p === '/api/pattern-scan/v1/scan') {
        let body = ''; for await (const c of req) body += c;
        if (req.headers['x-csrf-token'] !== 'csrf-look') return err(403, 'CSRF_INVALID', 'The page\'s session token is out of date. Reload the page and try again.');
        const d = JSON.parse(body || '{}'), tfs = d.timeframes || [], prof = d.profile || 'strict'; asks.scan++; asks.bodies.push(d);
        if (!Array.isArray(tfs) || !tfs.length || tfs.some(t => !['1D', '4h', '1h'].includes(t))) return err(400, 'INVALID_INPUT', 'Choose 1 to 3 of the timeframes 1D, 4h and 1h.', 'timeframes');
        const off = tfs.find(t => t === cfg.unavailable); if (off) return err(400, 'TIMEFRAME_UNAVAILABLE', `${off} bars are not in the latest publication. Turn ${off} off beside Screen and screen again.`, 'timeframes');
        const key = keyOf(tfs, prof);
        if (done.has(key)) return json(200, { state: 'done', key, result: M.result(tfs, prof) });
        if (!scans.has(key)) scans.set(key, { tfs, prof, left: cfg.polls });
        return json(202, { state: 'running', key, progress: 0.05 });
      }
      const sm = p.match(/^\/api\/pattern-scan\/v1\/scan\/([0-9a-f]+)$/);
      if (sm) {
        asks.poll++;
        if (cfg.lost) { cfg.lost = false; scans.delete(sm[1]); return err(404, 'NOT_FOUND', 'This screen is no longer known. Screen again.') }
        const s = scans.get(sm[1]); if (!s) return err(404, 'NOT_FOUND', 'This screen is no longer known. Screen again.');
        if (s.left > 0) { s.left--; return json(202, { state: 'running', key: sm[1], progress: 0.4 + 0.5 * (1 - s.left / Math.max(1, cfg.polls)) }) }
        done.add(sm[1]); return json(200, { state: 'done', key: sm[1], result: M.result(s.tfs, s.prof) });
      }
      if (p === '/api/pattern-scan/v1/bars') {
        asks.bars++;
        const tk = u.searchParams.get('ticker') || '', tf = u.searchParams.get('tf') || '';
        if (cfg.barsfail) return err(503, 'PATTERN_SCAN_UNAVAILABLE', 'The bars could not be read. Try again in a minute.');
        const b = M.bars(tk, tf); return b ? json(200, b) : err(404, 'NOT_FOUND', `${tk} is not in the latest publication.`, 'ticker');
      }
      // CP56: no stored result here (edge-bff's answer before any scan is stored): the page then screens as before
      if (p === '/api/pattern-scan/v1/stored') return json(200, { state: 'none', key: null, stored: {}, message: 'No scan of these timeframes is stored yet; press Screen to scan them.' });
      if (p === '/api/terminal/v1/reference/logos') return err(404, 'NOT_FOUND', 'no logos here');
      if (p.startsWith('/pattern_scan-app/')) { let f = join(dist, p.slice(18) || 'index.html'); if (!existsSync(f) || f.endsWith('/')) f = join(dist, 'index.html'); return send(200, TYPES[extname(f)] || 'application/octet-stream', readFileSync(f)) }
      send(404, 'text/plain', '');
    }).listen(o.port ?? 0, () => ok({ srv, base: `http://localhost:${srv.address().port}/pattern_scan-app/`, origin: `http://localhost:${srv.address().port}`, M }));
  });
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const s = await serve({ port: +(process.env.PORT || 4318) });
  console.log(`serving ${s.base}`);
}
