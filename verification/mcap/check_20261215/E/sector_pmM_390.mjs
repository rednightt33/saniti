/* Agent E: E-02 evidence: the Pair matrix "pmM" window at 390x844, the last row in view cut by 4 px (T2), on the market-cap files and on the older basis (?basis=adv). */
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
for (const [q, n] of [['', 'mc'], ['?basis=adv', 'adv']]) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const page = await ctx.newPage();
  await page.goto(BASE + q, { waitUntil: 'load' }); await page.waitForSelector('body[data-ready="1"]'); await page.evaluate(() => document.fonts.ready);
  await page.click('#tabs [data-t="pm"]'); await page.waitForTimeout(450);
  await page.locator('[data-card=pmM] .fwx').first().click(); await page.waitForTimeout(900); await page.mouse.move(2, 2); await page.waitForTimeout(200);
  const m = await page.evaluate(() => { const o = []; for (const box of document.querySelectorAll('.xvw .xv-lb, .xvw .xv-tw')) { if (box.scrollHeight <= box.clientHeight + 1 || box.scrollTop > 0.5) continue;
    const b = box.getBoundingClientRect(), ft = box.querySelector('tfoot'), bottom = b.top + box.clientTop + box.clientHeight - (ft ? ft.getBoundingClientRect().height : 0);
    const rs = [...box.querySelectorAll('tbody tr:not(.xv-vsp)')].map(r => r.getBoundingClientRect()).filter(r => r.top < bottom - 0.5); const last = rs[rs.length - 1];
    o.push({ box: box.className, clientH: box.clientHeight, scrollH: box.scrollHeight, rows: rs.length, rowH: last && +last.height.toFixed(2), lastBottom: last && +last.bottom.toFixed(2), listBottom: +bottom.toFixed(2), cut: last && +(last.bottom - bottom).toFixed(2), rh: box.style.getPropertyValue('--rh') }) } return o });
  console.log(n, JSON.stringify(m));
  await page.screenshot({ path: `${SHOTS}/E-sector-window-pmM-${n}-390.png` });
  await ctx.close();
}
await b.close(); srv.close();
