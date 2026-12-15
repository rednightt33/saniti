/* Agent E: every visible phrase on the Sector page (all five tabs, and each card's window) that names the weight basis, on the market-cap files: is the basis named consistently? */
import { chromium } from './lib.mjs';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
const dist = '/home/user/saniti/verification/mcap/check_20261215/E/sector/dist', fonts = '/home/user/saniti/apps/edge-bff/static/fonts';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const srv = await new Promise(ok => { const s = createServer((req, res) => {
  const p = new URL(req.url, 'http://x').pathname, send = (c, t, b) => { res.writeHead(c, { 'content-type': t }); res.end(b) };
  if (p.startsWith('/fonts/')) { const f = join(fonts, p.slice(7)); return existsSync(f) ? send(200, TYPES[extname(f)] || 'text/css', readFileSync(f)) : send(404, 'text/plain', '') }
  if (p.startsWith('/favicon')) return send(200, 'image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg"/>');
  if (p.startsWith('/sector-app/')) { let f = join(dist, p.slice(12) || 'index.html'); if (!existsSync(f) || f.endsWith('/')) f = join(dist, 'index.html'); return send(200, TYPES[extname(f)] || 'application/octet-stream', readFileSync(f)) }
  send(404, 'text/plain', '') }).listen(0, () => ok(s)) });
const BASE = `http://localhost:${srv.address().port}/sector-app/`;
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 950 } }); const page = await ctx.newPage();
await page.goto(BASE, { waitUntil: 'load' }); await page.waitForSelector('body[data-ready="1"]'); await page.evaluate(() => document.fonts.ready);
const re = /weight|capitali[sz]ation|market cap|traded|value 20|20-day|20D avg|liquid/i;
const grab = where => page.evaluate(([where, src]) => { const re = new RegExp(src, 'i'); const out = new Set(); const root = where === 'win' ? document.querySelector('.xvw') : document.querySelector('.tabp:not([hidden])') || document.body;
  if (!root) return [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = walker.nextNode())) { const t = n.textContent.replace(/\s+/g, ' ').trim(); if (t && re.test(t)) out.add(t.slice(0, 140)) }
  for (const e of root.querySelectorAll('[title],[aria-label],[data-tip]')) for (const a of ['title', 'aria-label', 'data-tip']) { const v = e.getAttribute(a); if (v && re.test(v)) out.add('[' + a + '] ' + v.slice(0, 140)) }
  return [...out] }, [where, re.source]);
const res = {};
for (const t of ['ov', 'rs', 'rot', 'pm', 'br']) {
  await page.click(`#tabs [data-t="${t}"]`); await page.waitForTimeout(500);
  res[`tab:${t}`] = await grab('tab');
  const cards = await page.$$eval(`.tabp[data-tab="${t}"] [data-card] .fwx`, bb => bb.map(x => x.dataset.fw));
  for (const c of cards) { await page.locator(`[data-card=${c}] .fwx`).first().click(); await page.waitForTimeout(800); await page.mouse.move(2, 2); res[`win:${c}`] = await grab('win'); const x = page.locator('.xvw .xw-x').first(); if (await x.count()) await x.click(); else await page.keyboard.press('Escape'); await page.waitForTimeout(300) }
}
await b.close(); srv.close();
for (const [k, v] of Object.entries(res)) if (v.length) console.log(k, '\n   ' + v.join('\n   '));
