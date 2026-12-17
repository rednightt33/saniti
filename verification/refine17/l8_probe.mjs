/* EXEC-REFINE-17DEC item 12 (RF21's part on REFINE-A's pages, UI_TABLES_LAYOUT L9, KNOWN SLOP KS-36): a page's fixture build at the
   laptop widths 1152, 1280, 1366, 1440 and 1536 px (the page in the shell, 56 px narrower), light and dark: no sideways scroll,
   no control group (.tgrp, .seg, .stchk, the head's actions) broken inside, every control row (.cbar, .bar) broken only into lines
   that start at one edge, no control text cut. Usage: npm run build:fixture in the page, then
   node verification/refine17/l8_probe.mjs <page> [query]   (corp_actions "today=2026-11-30", admin). The Sector, Overview and
   Leaderboard pages run the same check in their tests/look/refine17.mjs. */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
const EDGE = new URL('../../apps/edge-bff/', import.meta.url).pathname;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const pw = createRequire(join(process.env.PLAYWRIGHT_MODULE_DIR || '/opt/node-tools/node_modules', 'noop.js'))('playwright');
const page_ = process.argv[2], q = process.argv[3] || '';
const dist = join(EDGE, page_, 'dist-fixture'), base = `/${page_}-app/`;
const srv = await new Promise(ok => { const s = createServer((req, res) => { const p = new URL(req.url, 'http://x').pathname, send = (c, t, b) => { res.writeHead(c, { 'content-type': t }); res.end(b) };
  if (p.startsWith('/fonts/')) { const f = join(EDGE, 'static/fonts', p.slice(7)); return existsSync(f) ? send(200, T[extname(f)] || 'text/css', readFileSync(f)) : send(404, 'text/plain', '') }
  if (p.startsWith(base)) { let f = join(dist, p.slice(base.length) || 'index.html'); if (!existsSync(f) || f.endsWith('/')) f = join(dist, 'index.html'); return send(200, T[extname(f)] || 'application/octet-stream', readFileSync(f)) }
  send(404, 'application/json', '{}') }).listen(0, () => ok(s)) });
const b = await pw.chromium.launch();
for (const w of [1152, 1280, 1366, 1440, 1536]) for (const th of ['light', 'dark']) {
  const ctx = await b.newContext({ viewport: { width: w - 56, height: 860 } });
  await ctx.addInitScript(t => { try { localStorage.setItem('edge-auth-monitor-theme', t) } catch {} }, th);
  const p = await ctx.newPage();
  await p.goto(`http://localhost:${srv.address().port}${base}?${q}${th === 'dark' ? '&theme=dark' : ''}`); await p.waitForTimeout(2200);
  if (page_ === 'admin' && await p.locator('input').count()) { await p.fill('input', '123456'); await p.keyboard.press('Enter'); await p.waitForTimeout(1500) }
  const r = await p.evaluate(() => { const out = [];   // a row of lines that start at one edge is a designed break (L9)
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push('sideways ' + (document.documentElement.scrollWidth - innerWidth));
    for (const g of document.querySelectorAll('.tgrp, .seg, .stchk, .head .actions, .bar')) { if (!g.getClientRects().length) continue; const kids = [...g.children].filter(k => k.getClientRects().length && getComputedStyle(k).position !== 'absolute'); const tops = new Set(kids.map(k => Math.round(k.getBoundingClientRect().top + k.getBoundingClientRect().height / 2))); if (tops.size > 1 && !g.matches('.bar')) out.push(`group broke inside: ${g.className} "${g.textContent.trim().slice(0, 30)}"`) }
    for (const row of document.querySelectorAll('.cbar, .bar')) { if (!row.getClientRects().length) continue; const kids = [...row.children].filter(k => k.getClientRects().length && k.getBoundingClientRect().width > 0); const L = [];
      kids.forEach(k => { const r = k.getBoundingClientRect(), c = r.top + r.height / 2, l = L.find(x => c > x.t && c < x.b); if (l) { l.k.push(k); l.t = Math.min(l.t, r.top); l.b = Math.max(l.b, r.bottom) } else L.push({ t: r.top, b: r.bottom, k: [k] }) });
      L.sort((a, b) => a.t - b.t); if (L.length > 1) { const lefts = L.map(l => Math.round(Math.min(...l.k.map(k => k.getBoundingClientRect().left)))); if (new Set(lefts).size > 1) out.push(`row ${row.className} on ${L.length} lines starting at ${lefts.join('/')}`) } }
    for (const e of document.querySelectorAll('h1, h3, .pill, button, .lbl, .hint, .note, .snote, .ttlx')) { if (!e.getClientRects().length || e.closest('td, .tbl-wrap, .tl-list')) continue; if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible' && getComputedStyle(e).textOverflow !== 'ellipsis') out.push(`cut: ${e.className} "${e.textContent.trim().slice(0, 24)}"`) }
    return out });
  console.log(w, th, r.length ? 'FAIL ' + r.slice(0, 6).join(' | ') : 'ok'); if (r.length) process.exitCode = 1;
  await ctx.close();
}
await b.close(); srv.close();
