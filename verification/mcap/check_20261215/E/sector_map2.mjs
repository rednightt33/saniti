/* Agent E: Market map tiles: does a tile's label/sub-label stay inside its tile (SVG bbox vs rect), both tile sizes, at the three sizes; hover read-out with the Value traded line. */
import { chromium, SIZES, SHOTS } from './lib.mjs';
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
for (const [w, h, tag] of SIZES) for (const per of [4, 35]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) });
  await page.goto(BASE + `?per=${per}`, { waitUntil: 'load' }); await page.waitForSelector('body[data-ready="1"]'); await page.evaluate(() => document.fonts.ready);
  await page.locator('[data-card=mkCard] .fwx').first().click(); await page.waitForTimeout(1000); await page.mouse.move(2, 2); await page.waitForTimeout(200);
  for (const mode of ['w', 'val']) {
    await page.locator(`.xvw [data-rail="size"] button[data-v="${mode}"]`).click(); await page.waitForTimeout(800);
    const m = await page.evaluate(() => { const svg = [...document.querySelectorAll('.xvw svg')].filter(s => s.querySelector('rect[rx="3"]')).sort((a, b) => b.getBoundingClientRect().width * b.getBoundingClientRect().height - a.getBoundingClientRect().width * a.getBoundingClientRect().height)[0];
      if (!svg) return { err: 'no svg' }; const bad = [], gs = [...svg.querySelectorAll(':scope > g')]; let nTiles = 0, nText = 0;
      for (const g of gs) { const r = g.querySelector('rect[rx="3"]'); if (!r) continue; nTiles++; const rb = r.getBoundingClientRect(); for (const t of g.querySelectorAll('text')) { nText++; const tb = t.getBoundingClientRect(); if (tb.width < 1) continue;
        if (tb.left < rb.left - 0.5 || tb.right > rb.right + 0.5 || tb.top < rb.top - 0.5 || tb.bottom > rb.bottom + 0.5) bad.push({ text: t.textContent.slice(0, 20), dl: +(rb.left - tb.left).toFixed(1), dr: +(tb.right - rb.right).toFixed(1), dt: +(rb.top - tb.top).toFixed(1), db: +(tb.bottom - rb.bottom).toFixed(1), tile: [+rb.width.toFixed(0), +rb.height.toFixed(0)] }) } }
      const gl = [...svg.querySelectorAll('text.xv-gl')].map(t => { const tb = t.getBoundingClientRect(); const sb = svg.getBoundingClientRect(); return tb.right > sb.right + 0.5 || tb.left < sb.left - 0.5 ? t.textContent.slice(0, 25) : null }).filter(Boolean);
      return { nTiles, nText, bad: bad.slice(0, 5), nBad: bad.length, groupLabelsOutside: gl } });
    console.log(JSON.stringify({ tag, per, mode, ...m, errs }));
    if (per === 4) {
      const pt = await page.evaluate(() => { const svg = [...document.querySelectorAll('.xvw svg')].filter(s => s.querySelector('rect[rx="3"]'))[0]; const rs = [...svg.querySelectorAll(':scope > g rect[rx="3"]')].map(r => ({ r: r.getBoundingClientRect() })).sort((a, b) => b.r.width * b.r.height - a.r.width * a.r.height); const r = rs[0].r; return { x: r.left + r.width / 2, y: r.top + r.height / 2 } });
      await page.mouse.move(pt.x, pt.y); await page.waitForTimeout(400);
      const tip = await page.evaluate(() => { const t = [...document.querySelectorAll('.xv-tip, .ctip, [role=tooltip], .tip')].find(e => e.offsetParent !== null && e.textContent.trim()); return t ? t.innerText.replace(/\s+/g, ' ') : null });
      console.log(JSON.stringify({ tag, mode, tip })); await page.screenshot({ path: `${SHOTS}/E-sector-map-hover-${mode}-${tag}.png` }); await page.mouse.move(2, 2);
    }
  }
  await ctx.close();
}
await b.close(); srv.close();
