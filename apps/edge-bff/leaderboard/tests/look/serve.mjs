/* EXEC-LEADERBOARD, tests only: a local server for the look check. It serves the production build
   (../static/leaderboard-app, `npm run build`) at /leaderboard-app/, the fonts, a session answer, and edge-bff's
   Leaderboard routes (/api/v1/leaderboard/overview/{index,file}, /api/v1/leaderboard/{index,file,group,custom}) from the
   made-up files of tests/fixture/make.mjs, or around the data agent's real samples when LB_FILES names their folder
   (outside Git). GET /__set?<k>=<v> changes the server's behaviour for the next requests: fail=1 (every data read 503),
   worker=0 (the worker routes 503 LEADERBOARD_NOT_CONFIGURED), slow=<ms> (the worker answers wait), nonreg=0 (no
   leaderboard-nonreg nor leaderboard-nonreg-recent in the index), investor=0 (no leaderboard-investor), few=1 (its Foreign 1D leaves three stocks 10 net buyers, its 5D none), daily=0 (no overview-stocks), fullslow=<ms> (the
   year's file leaderboard-nonreg answers wait). /__asks counts the file reads by name (`files`). */
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, fakeSha } from '../fixture/make.mjs';

const here = fileURLToPath(new URL('.', import.meta.url)), app = join(here, '..', '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
export function serve(o = {}) {
  const dist = join(app, '..', 'static', 'leaderboard-app'), fonts = join(app, '..', 'static', 'fonts');
  if (!existsSync(join(dist, 'index.html'))) throw new Error('serve: run `npm run build` first');
  // the Universe picker's real size (round4-u): 58 made-up industries and 33 made-up index lists, unless `uni` says otherwise
  const B = build({ real: process.env.LB_FILES || o.real, stocks: o.stocks, uni: o.uni ?? 'big' });
  const cfg = { fail: false, worker: true, investor: true, few: false, slow: 0, nonreg: true, daily: true, fullslow: 0, reason: false };
  const asks = { group: 0, whole: 0, custom: 0, files: {} };
  const idx = fam => ({ finished_at: '2026-12-07T01:00:00Z', files: Object.fromEntries(Object.keys(B.files).filter(k => (fam === 'overview' ? k.startsWith('overview-') : k.startsWith('leaderboard-')))
    .filter(k => (cfg.nonreg || !k.startsWith('leaderboard-nonreg')) && (cfg.daily || k !== 'overview-stocks') && (cfg.investor || k !== 'leaderboard-investor')).map(k => [k, { sha256: fakeSha(k), bytes: 1, rows: 1, as_of: '2026-11-09' }])) });
  return new Promise(ok => {
    const srv = createServer(async (req, res) => {
      const u = new URL(req.url, 'http://x'), p = u.pathname;
      const send = (c, t, b) => { res.writeHead(c, { 'content-type': t }); res.end(b) }, json = (c, b) => send(c, 'application/json', JSON.stringify(b));
      if (p === '/__set') { for (const [k, v] of u.searchParams) cfg[k] = v === '1' ? true : v === '0' ? false : +v || v; return json(200, { cfg, asks }) }
      if (p === '/__asks') return json(200, asks);
      if (p.startsWith('/fonts/')) { const f = join(fonts, p.slice(7)); return existsSync(f) ? send(200, TYPES[extname(f)] || 'text/css', readFileSync(f)) : send(404, 'text/plain', '') }
      if (p.startsWith('/favicon')) return send(200, 'image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg"/>');
      if (p === '/api/v1/auth/session') return json(200, { authenticated: true, login: 'look', owner_key: 'u_look', csrf_token: 'csrf-look', capabilities: {}, username: 'look', access: { capabilities: ['*'] } });
      const m = p.match(/^\/api\/v1\/leaderboard(\/overview)?\/(index|file\/([a-z0-9-]+))$/);
      if (m) {
        if (cfg.fail) return json(503, { error: { code: 'LEADERBOARD_UNAVAILABLE', message: 'The Leaderboard data could not be read from the terminal service. Try again in a minute; nothing on this page changed.' } });
        const fam = m[1] ? 'overview' : 'leaderboard';
        if (m[2] === 'index') return json(200, idx(fam));
        const name = m[3]; if (!idx(fam).files[name]) return json(404, { error: { code: 'NOT_PUBLISHED', message: 'not published' } });
        asks.files[name] = (asks.files[name] ?? 0) + 1;
        if (name === 'leaderboard-nonreg' && cfg.fullslow) await new Promise(r => setTimeout(r, cfg.fullslow));
        if (name === 'leaderboard-investor' && cfg.few) { const f = B.files[name]; return json(200, { ...f, F: { ...f.F, k_1d: f.F.k_1d.map((_, i) => (i % 300 === 7 ? 11 : 4)), k_5d: f.F.k_5d.map(() => 4) } }) }
        return json(200, B.files[name]);
      }
      if (req.method === 'POST' && (p === '/api/v1/leaderboard/group' || p === '/api/v1/leaderboard/custom')) {
        let body = ''; for await (const c of req) body += c;
        const d = JSON.parse(body || '{}');
        if (!cfg.worker) return json(503, { error: { code: 'LEADERBOARD_NOT_CONFIGURED', message: 'The broker groups and Custom windows of the Leaderboard are not available on this server right now. The other panels are unchanged; try again later.' } });
        if (cfg.slow) await new Promise(r => setTimeout(r, cfg.slow));
        if (p.endsWith('group')) { asks.group++; const a = B.group(d.group); if (d.daily === false) delete a.daily; else asks.whole++; return json(200, a) }
        asks.custom++;
        // the worker holds 300 broker dates; a range before them is refused as edge-bff relays it (reason=1: with the
        // worker's sentence in details.reason, as FX-C's relay will carry it; C1207-C02)
        if (d.from < B.wdates[0]) return json(400, { error: { code: 'INVALID_INPUT', message: 'Some fields are not valid. Check them and try again.', details: { reason: cfg.reason ? `on or after ${B.wdates[0]}, the first of the 300 broker dates the worker holds (the newest 300)` : 'invalid_request', fields: ['from'] } } });
        return json(200, B.custom(d.from, d.to, d.group));
      }
      if (p.startsWith('/leaderboard-app/')) { let f = join(dist, p.slice(17) || 'index.html'); if (!existsSync(f) || f.endsWith('/')) f = join(dist, 'index.html'); return send(200, TYPES[extname(f)] || 'application/octet-stream', readFileSync(f)) }
      send(404, 'text/plain', '');
    }).listen(o.port ?? 0, () => ok({ srv, base: `http://localhost:${srv.address().port}/leaderboard-app/`, origin: `http://localhost:${srv.address().port}`, B }));
  });
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const s = await serve({ port: +(process.env.PORT || 4317) });
  console.log(`serving ${s.base}`);
}
