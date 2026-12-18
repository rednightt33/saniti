/* Agent E: the Sector Market map window: Tile size Weight vs Value traded (E/sector main.ts: ?tv=0 = a day file without value_20d, ?basis=adv = the older basis),
   the labels that name the basis, the disabled choice with its reason, tile/group label overlap, hover read-out. 1440x950, 900x900, 390x844. */
import { chromium, SIZES, SHOTS, overflow } from './lib.mjs';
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
const out = [];
for (const [w, h, tag] of SIZES) for (const [vname, q] of [['mc', ''], ['mc-notv', '?tv=0'], ['adv', '?basis=adv']]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage(); const errs = []; page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) }); page.on('pageerror', e => errs.push(e.message));
  await page.goto(BASE + q, { waitUntil: 'load' }); await page.waitForSelector('body[data-ready="1"]'); await page.evaluate(() => document.fonts.ready);
  const settle = (ms = 500) => page.waitForTimeout(ms);
  // the small card on the Overview tab first (the card carries its own subtitle)
  const cardText = await page.evaluate(() => { const c = document.querySelector('[data-card=mkCard]'); return c ? c.innerText.replace(/\s+/g, ' ').slice(0, 260) : null });
  await page.locator('[data-card=mkCard]').scrollIntoViewIfNeeded(); await settle(300);
  await page.screenshot({ path: `${SHOTS}/E-sector-mkcard-${vname}-${tag}.png` });
  await page.locator('[data-card=mkCard] .fwx').first().click(); await settle(1000); await page.mouse.move(2, 2); await settle(200);
  const info = async label => page.evaluate(label => { const w = document.querySelector('.xvw'); const seg = [...w.querySelectorAll('.xv-rail [data-rail="size"] button, [data-rail="size"] button')];
    const sub = w.querySelector('.xv-chs, .chs'); const tiles = [...w.querySelectorAll('.xv-tile, [data-n]')].length;
    return { label, seg: seg.map(x => ({ t: x.textContent.trim(), on: x.classList.contains('on'), disabled: x.disabled, title: x.title })), sub: sub && sub.textContent.trim(), nTileEls: tiles } }, label);
  out.push({ tag, v: vname, step: 'card', cardText });
  out.push({ tag, v: vname, ...(await info('opened')) });
  await page.screenshot({ path: `${SHOTS}/E-sector-map-weight-${vname}-${tag}.png` });
  // the tile labels: overlaps between a tile's label and its sub line, group names vs tiles
  const labelCheck = () => page.evaluate(() => { const box = document.querySelector('.xvw .xv-cv, .xvw canvas')?.parentElement; const els = [...document.querySelectorAll('.xvw .xv-tl, .xvw .xv-gl, .xvw [class*=tile] , .xvw [class*=grp]')]; return { n: els.length } });
  // click Value traded
  const vt = page.locator('.xvw [data-rail="size"] button[data-v="val"]');
  out.push({ tag, v: vname, step: 'val-button', count: await vt.count(), disabled: await vt.isDisabled().catch(() => null), title: await vt.getAttribute('title').catch(() => null), box: await vt.boundingBox().catch(() => null) });
  if (await vt.count()) {
    await vt.click({ force: true, timeout: 2000 }).catch(() => {}); await settle(700);
    out.push({ tag, v: vname, ...(await info('after clicking Value traded')) });
    await page.screenshot({ path: `${SHOTS}/E-sector-map-valuetraded-${vname}-${tag}.png` });
    // hover a tile: the read-out names both
    const tile = await page.evaluate(() => { const c = document.querySelector('.xvw canvas'); const r = c?.getBoundingClientRect(); return r ? { x: r.left + r.width * 0.2, y: r.top + r.height * 0.4 } : null });
    if (tile) { await page.mouse.move(tile.x, tile.y); await settle(300); const tip = await page.evaluate(() => { const t = document.querySelector('.xv-tip, .ctip, [class*=tip]:not([hidden])'); return t ? t.innerText.replace(/\s+/g, ' ') : null }); out.push({ tag, v: vname, step: 'tile-tip-valuetraded', tip }); await page.screenshot({ path: `${SHOTS}/E-sector-map-valuetraded-hover-${vname}-${tag}.png` }) }
    await page.mouse.move(2, 2);
    // back to Weight
    await page.locator('.xvw [data-rail="size"] button[data-v="w"]').click(); await settle(600);
    out.push({ tag, v: vname, ...(await info('back to Weight')) });
  }
  out.push({ tag, v: vname, step: 'doc', doc: await overflow(page), errs });
  await ctx.close();
}
await b.close(); srv.close();
for (const e of out) console.log(JSON.stringify(e));
