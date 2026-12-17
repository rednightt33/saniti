/* Agent E: group labels of the Market map against their band (data-gw) and the svg, Weight vs Value traded, to see whether "Industrials industry A" leaves the map (found by sector_map2.mjs). */
import { chromium, SHOTS } from './lib.mjs';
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
for (const q of ['', '?basis=adv']) for (const [w, h, tag] of [[1440, 950, '1440'], [900, 900, '900']]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } }); const page = await ctx.newPage();
  await page.goto(BASE + q, { waitUntil: 'load' }); await page.waitForSelector('body[data-ready="1"]'); await page.evaluate(() => document.fonts.ready);
  await page.locator('[data-card=mkCard] .fwx').first().click(); await page.waitForTimeout(1000); await page.mouse.move(2, 2); await page.waitForTimeout(200);
  const m = await page.evaluate(() => { const svg = [...document.querySelectorAll('.xvw svg')].filter(s => s.querySelector('rect[rx="3"]'))[0], sb = svg.getBoundingClientRect();
    return { svg: [+sb.left.toFixed(1), +sb.right.toFixed(1)], labels: [...svg.querySelectorAll('text.xv-gl')].map(t => { const tb = t.getBoundingClientRect(); return { text: [...t.querySelectorAll('tspan')].map(x => x.textContent).join(' / '), left: +tb.left.toFixed(1), right: +tb.right.toFixed(1), gw: +t.dataset.gw, textW: +tb.width.toFixed(1), x0: +t.querySelector('tspan').getAttribute('x') } }) } });
  console.log(q || '(market cap)', tag, JSON.stringify(m));
  await page.screenshot({ path: `${SHOTS}/E-sector-map-grouplabels-${q ? 'adv' : 'mc'}-${tag}.png`, clip: { x: 0, y: 0, width: w, height: Math.min(h, 330) } });
  await ctx.close();
}
await b.close(); srv.close();
