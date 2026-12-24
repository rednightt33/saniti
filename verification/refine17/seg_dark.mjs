/* EXEC-REFINE-17DEC RF4 (the user 2026-12-17: "dark theme selectornya tdk visible / buat jd fillnya putih? / berlaku untuk
   semua yang seperti SS kotak merah, bukan hanya menu ADMIN"): every EDGE page in the dark theme, every selected button of a
   segmented control (.seg, the shell's mini tabs are checked by hand: the shell needs a login) fills with the dark theme's
   ink (--text, #ededed) and its text reads at least 4.5:1 on it (design system decision 12), at rest and under the pointer;
   the light theme keeps the raised white (--surface on the --surface-2 track) where the canonical layer applies.
   Pages: the fixture builds (`npm run build:fixture` in each page's folder) and the Leaderboard's production build with its
   tests/look/serve.mjs. Usage: node verification/refine17/seg_dark.mjs [page ...]   (SHOTS=<dir> saves a picture per page) */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, readFileSync, mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url)), EDGE = join(root, 'apps/edge-bff');
const playwright = (() => { for (const f of [process.env.PLAYWRIGHT_MODULE_DIR, '/opt/node-tools/node_modules'].filter(Boolean)) { try { return createRequire(join(f, 'noop.js'))('playwright') } catch { /* next */ } } throw new Error('playwright not found') })();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json' };
// the pages whose light theme is the canonical raised white (the others draw their own light look: the Watchlist's and the
// Backtest's grey, which RF4 leaves as it is; the Radar's ink, which the Radar keeps in both themes and is not checked here:
// its fixture needs saved files)
const CANON_LIGHT = new Set(['admin', 'corp_actions', 'sector', 'leaderboard', 'broker_pnl', 'overview', 'screener']);
const PAGES = (process.argv.slice(2).length ? process.argv.slice(2) : ['admin', 'corp_actions', 'sector', 'leaderboard', 'broker_pnl', 'overview', 'screener', 'watchlist', 'backtest']);
const SHOTS = process.env.SHOTS || ''; if (SHOTS) mkdirSync(SHOTS, { recursive: true });

function serveDist(page) {
  const dist = join(EDGE, page, 'dist-fixture'), fonts = join(EDGE, 'static', 'fonts'), base = `/${page}-app/`;
  if (!existsSync(join(dist, 'index.html'))) throw new Error(`${page}: run \`npm run build:fixture\` first`);
  return new Promise(ok => { const srv = createServer((req, res) => { const p = new URL(req.url, 'http://x').pathname, send = (c, t, b) => { res.writeHead(c, { 'content-type': t }); res.end(b) };
    if (p.startsWith('/fonts/')) { const f = join(fonts, p.slice(7)); return existsSync(f) ? send(200, TYPES[extname(f)] || 'text/css', readFileSync(f)) : send(404, 'text/plain', '') }
    if (p.startsWith(base)) { let f = join(dist, p.slice(base.length) || 'index.html'); if (!existsSync(f) || f.endsWith('/')) f = join(dist, 'index.html'); return send(200, TYPES[extname(f)] || 'application/octet-stream', readFileSync(f)) }
    send(404, 'application/json', '{}') }).listen(0, () => ok({ srv, base: `http://localhost:${srv.address().port}${base}` })) });
}
const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]) };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) };
const browser = await playwright.chromium.launch();
const fails = [];
for (const page of PAGES) {
  let srv, base;
  if (page === 'leaderboard') { const { serve } = await import(join(EDGE, 'leaderboard/tests/look/serve.mjs')); const s = await serve({}); srv = s.srv; base = s.base }
  else ({ srv, base } = await serveDist(page));
  for (const theme of ['dark', 'light']) {
    const ctx = await browser.newContext({ viewport: { width: 1384, height: 900 } });
    await ctx.addInitScript(t => { try { localStorage.setItem('edge-auth-monitor-theme', t) } catch {} }, theme);
    const pg = await ctx.newPage();
    await pg.goto(base + (theme === 'dark' ? '?theme=dark' : ''), { waitUntil: 'load' }).catch(() => {});
    await pg.waitForTimeout(2500);
    // the admin page asks for its authenticator code first (its fixture takes 123456), then the Support tab's New / Done / All
    if (page === 'admin' && await pg.locator('input').count()) { await pg.fill('input', '123456'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(1500) }
    if (theme === 'dark') await pg.evaluate(() => { const d = document.documentElement; d.classList.add('dark'); d.dataset.theme = 'dark' });
    else await pg.evaluate(() => { const d = document.documentElement; d.classList.remove('dark'); d.dataset.theme = 'light' });
    await pg.waitForTimeout(200);
    const sel = '.seg button:is(.on,[aria-pressed="true"],[aria-selected="true"],[aria-checked="true"])';
    const read = () => pg.evaluate(s => [...document.querySelectorAll(s)].filter(b => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden').map(b => {
      const cs = getComputedStyle(b), track = getComputedStyle(b.closest('.seg')), r = b.getBoundingClientRect();
      // the colour the text is painted with: the button's own, or its first child's that holds text
      const kid = [...b.querySelectorAll('*')].find(e => e.childNodes.length && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()));
      return { t: b.textContent.trim().slice(0, 18), bg: cs.backgroundColor, fg: cs.color, kfg: kid ? getComputedStyle(kid).color : null, track: track.backgroundColor, sh: cs.boxShadow, x: r.left + r.width / 2, y: r.top + r.height / 2, dis: b.disabled };
    }), sel);
    const got = await read();
    const ink = theme === 'dark' ? 'rgb(237, 237, 237)' : null;
    const bad = [];
    for (const b of got) {
      if (b.dis) continue;
      const k = b.bg === 'rgba(0, 0, 0, 0)' ? b.track : b.bg;
      if (theme === 'dark' && b.bg !== ink) bad.push(`"${b.t}" fill ${b.bg} (track ${b.track})`);
      for (const fg of [b.fg, b.kfg].filter(Boolean)) if (ratio(fg, k) < 4.5) bad.push(`"${b.t}" text ${fg} on ${k}: ${ratio(fg, k).toFixed(2)}:1`);
      if (theme === 'light' && CANON_LIGHT.has(page) && b.bg !== 'rgb(255, 255, 255)' && b.bg !== 'rgb(23, 23, 23)') bad.push(`light "${b.t}" fill ${b.bg}`);
    }
    // under the pointer (the first three selected buttons)
    for (const b of got.filter(q => !q.dis).slice(0, 3)) {
      await pg.mouse.move(b.x, b.y); await pg.waitForTimeout(80);
      const h = await pg.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y)?.closest('button'); if (!e) return null; const cs = getComputedStyle(e); return { bg: cs.backgroundColor, fg: cs.color } }, [b.x, b.y]);
      if (h && h.bg !== 'rgba(0, 0, 0, 0)' && ratio(h.fg, h.bg) < 4.5) bad.push(`hovered "${b.t}" text ${h.fg} on ${h.bg}`);
    }
    await pg.mouse.move(2, 2);
    if (SHOTS) await pg.screenshot({ path: join(SHOTS, `${page}-${theme}.png`) });
    console.log(`${bad.length ? 'FAIL' : 'ok  '} ${page} ${theme}: ${got.length} selected segment buttons${bad.length ? ' · ' + bad.slice(0, 6).join(' | ') : ''}`);
    if (bad.length) fails.push(`${page} ${theme}`);
    await ctx.close();
  }
  srv.close();
}
await browser.close();
console.log(fails.length ? `\nFAILED: ${fails.join(', ')}` : '\nall pages pass');
process.exit(fails.length ? 1 : 0);
