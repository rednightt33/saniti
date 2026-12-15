/* Agent E: the Market Overview on made-up files (E/overview/main.ts): the Market map's size label "size: market cap", the tile read-out's Size row, no clipping, no sideways scroll, 1440x950 / 900x900 / 390x844; ?basis=adv for the older label. */
import { chromium, SIZES, SHOTS, overflow, clipped, overlaps } from './lib.mjs';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
const dist = '/home/user/saniti/verification/mcap/check_20261215/E/overview/dist', fonts = '/home/user/saniti/apps/edge-bff/static/fonts';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const srv = await new Promise(ok => { const s = createServer((req, res) => {
  const p = new URL(req.url, 'http://x').pathname, send = (c, t, b) => { res.writeHead(c, { 'content-type': t }); res.end(b) };
  if (p.startsWith('/fonts/')) { const f = join(fonts, p.slice(7)); return existsSync(f) ? send(200, TYPES[extname(f)] || 'text/css', readFileSync(f)) : send(404, 'text/plain', '') }
  if (p.startsWith('/favicon')) return send(200, 'image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg"/>');
  if (p.startsWith('/overview-app/')) { let f = join(dist, p.slice(14) || 'index.html'); if (!existsSync(f) || f.endsWith('/')) f = join(dist, 'index.html'); return send(200, TYPES[extname(f)] || 'application/octet-stream', readFileSync(f)) }
  send(404, 'text/plain', '') }).listen(0, () => ok(s)) });
const BASE = `http://localhost:${srv.address().port}/overview-app/`;
const b = await chromium.launch();
for (const [w, h, tag] of SIZES) for (const [vn, q] of [['mc', ''], ['adv', '?basis=adv']]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 }); const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) });
  await page.goto(BASE + q, { waitUntil: 'load' }); await page.waitForSelector('body[data-ready="1"]', { timeout: 15000 }); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(600);
  const tbar = await page.evaluate(() => { const e = document.querySelector('#tbar'); const sum = e.querySelector('.sum'); const r = e.getBoundingClientRect(), s = sum.getBoundingClientRect();
    return { text: e.innerText.replace(/\s+/g, ' '), sum: sum.innerText.replace(/\s+/g, ' '), tbarW: +r.width.toFixed(1), sumL: +s.left.toFixed(1), sumR: +s.right.toFixed(1), tbarR: +r.right.toFixed(1), sumCut: sum.scrollWidth > sum.clientWidth + 1, tbarH: +r.height.toFixed(1), wraps: s.height > 24 } });
  const o = await overflow(page), c = await clipped(page, '#tbar'), ov = await overlaps(page, '#tbar');
  console.log(JSON.stringify({ tag, v: vn, tbar, doc: o, clippedInBar: c.map(x => x.text), overlapsInBar: ov, errs }));
  await page.locator('#tbar').scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS}/E-overview-${vn}-${tag}.png` });
  // a tile click: the read-out's Size row
  const tile = page.locator('#tm .tile, .tile').first(); if (await tile.count()) { await tile.click({ force: true }); await page.waitForTimeout(400);
    const pop = await page.evaluate(() => { const r = [...document.querySelectorAll('.r')].find(x => /Size/.test(x.innerText)); return r ? r.innerText.replace(/\s+/g, ' ') : null });
    console.log(JSON.stringify({ tag, v: vn, sizeRow: pop })); await page.screenshot({ path: `${SHOTS}/E-overview-${vn}-tile-${tag}.png` }) }
  await ctx.close();
}
await b.close(); srv.close();
