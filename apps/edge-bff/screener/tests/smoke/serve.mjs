/* A static server of one test build (dist-smoke or dist-fixture) at /screener-app/, with edge-bff's EDGE icons, for
   the smoke run and the visual shots. No API routes: the test builds answer from the fixture ScreenerApi; only the
   Terminal's logo images are answered (/api/terminal/v1/logo/<T>, a made-up mark per ticker), for the fixture's
   ?logos=1 (tests/fixture/main.ts). Every answer carries the policy edge-bff serves the page with (apps/edge-bff/app/
   main.py: /screener-app/ takes WATCHLIST_CSP, the Terminal page's TERMINAL_CSP, since the issuer logos of 2026-12-06;
   read from the source so the two never drift), so the Chromium runs meet the production CSP: an inline script or
   handler, eval, or a request to another origin is refused and shows as a console error (EXEC-SCREENER-V21 phase C). */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const STATIC = fileURLToPath(new URL('../../../static/', import.meta.url));
const ICONS = ['/favicon.svg', '/favicon-32.png'];
/** the policy main.py gives /screener-app/ (WATCHLIST_CSP = TERMINAL_CSP; adjacent Python string literals joined) */
export async function screenerCsp() {
  const py = await readFile(fileURLToPath(new URL('../../../app/main.py', import.meta.url)), 'utf8');
  if (!/^WATCHLIST_CSP = TERMINAL_CSP$/m.test(py) || !/WATCHLIST_CSP if request\.url\.path\.startswith\(\([^)]*'\/screener-app\/'/.test(py))
    throw new Error('serve.mjs: main.py no longer serves /screener-app/ with WATCHLIST_CSP = TERMINAL_CSP; read its policy here again');
  const m = /^TERMINAL_CSP = \(([\s\S]*?)\)\s*$/m.exec(py);
  if (!m) throw new Error('serve.mjs: TERMINAL_CSP not found in apps/edge-bff/app/main.py');
  const csp = [...m[1].matchAll(/"([^"]*)"/g)].map(x => x[1]).join('');
  if (!/script-src 'self';/.test(csp)) throw new Error('serve.mjs: the page policy has no script-src \'self\': ' + csp);
  return csp;
}
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png' };
/* the Terminal's logo route for the fixture's ?logos=1: a made-up mark per ticker (never a real logo) */
const LOGO = /^\/api\/terminal\/v1\/logo\/([A-Z0-9]{1,12})$/;
const logoSvg = t => { const h = [...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 0);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="hsl(${h} 55% 40%)"/><path d="M0 64 64 0v64z" fill="hsl(${(h + 50) % 360} 65% 52%)"/><text x="32" y="41" font-family="Arial,sans-serif" font-size="24" font-weight="700" fill="#fff" text-anchor="middle">${t.slice(0, 2)}</text></svg>` };

export async function serve(build) {
  const root = fileURLToPath(new URL(`../../${build}/`, import.meta.url)), csp = await screenerCsp();
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const rel = path.startsWith('/screener-app/') ? normalize(path.slice('/screener-app/'.length) || 'index.html') : null;
    try {
      if (ICONS.includes(path)) { const f = join(STATIC, path.slice(1)); res.writeHead(200, { 'Content-Type':TYPES[extname(f)] }); res.end(await readFile(f)); return }
      const lg = LOGO.exec(path);
      if (lg) { res.writeHead(200, { 'Content-Type':'image/svg+xml' }); res.end(logoSvg(lg[1])); return }
      if (!rel || rel.startsWith('..')) throw new Error('not found');
      const f = join(root, rel);
      res.writeHead(200, { 'Content-Type':TYPES[extname(f)] || 'application/octet-stream', 'Cache-Control':'no-store', 'Content-Security-Policy':csp }); res.end(await readFile(f));
    } catch { res.writeHead(404); res.end('not found') }
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  return { origin:`http://127.0.0.1:${server.address().port}`, csp, close:() => new Promise(ok => server.close(ok)) };
}
