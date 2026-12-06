/* A static server for the 1:1 check: /ref/ is the reference page (the user's backtest.html, never committed; path in
   BACKTEST_REFERENCE_HTML), /backtest-app/ the fixture build of the TypeScript page (vite build --mode fixture ->
   ../../dist-fixture) and the EDGE icons the page links (edge-bff's static/, as app/main.py serves them). */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const BUILD = fileURLToPath(new URL('../../dist-fixture/', import.meta.url));
const STATIC = fileURLToPath(new URL('../../../static/', import.meta.url));
const ICONS = ['/favicon.svg', '/favicon-32.png'];
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png' };
/* the Terminal's logo route for the fixture's ?logos=1 (tests/fixture/main.ts): a made-up mark per ticker (never a real
   logo); the 1:1 check runs without it, so it asks none */
const LOGO = /^\/api\/terminal\/v1\/logo\/([A-Z0-9]{1,12})$/;
const logoSvg = t => { const h = [...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 0);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="hsl(${h} 55% 40%)"/><path d="M0 64 64 0v64z" fill="hsl(${(h + 50) % 360} 65% 52%)"/><text x="32" y="41" font-family="Arial,sans-serif" font-size="24" font-weight="700" fill="#fff" text-anchor="middle">${t.slice(0, 2)}</text></svg>` };

export function serve(reference) {
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const lg = LOGO.exec(path);
    if (lg) { res.writeHead(200, { 'Content-Type':'image/svg+xml' }); res.end(logoSvg(lg[1])); return }
    let file = null;
    if (path === '/ref/') file = reference;
    else if (ICONS.includes(path)) file = join(STATIC, path.slice(1));
    else if (path.startsWith('/backtest-app/')) {
      const rel = normalize(path.slice('/backtest-app/'.length) || 'index.html');
      if (!rel.startsWith('..')) file = join(BUILD, rel);
    }
    try {
      if (!file) throw new Error('not found');
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }); res.end(body);
    } catch (e) { res.writeHead(404); res.end('not found') }
  });
  return new Promise(ok => server.listen(0, '127.0.0.1', () => ok({ server, origin:`http://127.0.0.1:${server.address().port}` })));
}
