/* Agent E: the Sector page on market-cap files (E/sector/main.ts built to E/sector/dist): the windows' tables (T1 equal gaps, T2 whole rows, no cut
   headers), the Market map's Weight vs Value traded, the labels that name the basis, at 1440x950, 900x900, 390x844. Output: JSON to stdout. */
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
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const gapsOf = sel => page.evaluate(sel => [...document.querySelectorAll(sel)].map(t => {
  const box = t.parentElement, cols = [...t.querySelectorAll(':scope > colgroup > col')].map(c => parseFloat(c.style.width));
  const ths = [...t.tHead.rows[0].cells], vis = ths.map((h, i) => [h, i]).filter(([h]) => !h.classList.contains('hid'));
  const rows = [...t.tBodies[0].rows].filter(r => r.cells.length === ths.length && !r.querySelector('.xv-empty')); if (rows.length < 2 || t.offsetWidth > box.clientWidth + 1 || t.classList.contains('hm') || t.dataset.eq !== '1') return { skipped: true, why: rows.length < 2 ? 'rows<2' : t.offsetWidth > box.clientWidth + 1 ? 'wider than box' : t.classList.contains('hm') ? 'heat table' : 'data-eq!=1', head: ths.map(h => h.textContent.trim()).join('|') };
  const g = document.createRange(), tw = el => { const lines = [];
    const add = (l, t, r, b) => { if (r - l < 0.5) return; const q = lines.find(L => t < L.b - 1 && b > L.t + 1); if (q) { q.t = Math.min(q.t, t); q.b = Math.max(q.b, b); q.l = Math.min(q.l, l); q.r = Math.max(q.r, r) } else lines.push({ t, b, l, r }) };
    const walk = n => { for (const c of n.childNodes) { if (c.nodeType === 3) { if (!c.textContent.trim()) continue; g.selectNodeContents(c); for (const r of g.getClientRects()) add(r.left, r.top, r.right, r.bottom); continue }
      if (c.nodeType !== 1) continue; const d = getComputedStyle(c).display; if (d === 'none') continue; if (['inline', 'block', 'flex', 'grid', 'table', 'contents'].includes(d)) { walk(c); continue }
      const r = c.getBoundingClientRect(), q = getComputedStyle(c); add(r.left - (parseFloat(q.marginLeft) || 0), r.top, r.right + (parseFloat(q.marginRight) || 0), r.bottom) } };
    walk(el); return lines.reduce((w, L) => Math.max(w, L.r - L.l), 0) };
  const med = vis.map(([, i]) => { const v = rows.map(r => tw(r.cells[i])).sort((a, b) => a - b); return v.length % 2 ? v[v.length >> 1] : (v[(v.length >> 1) - 1] + v[v.length >> 1]) / 2 });
  const left = vis.map(([h]) => h.classList.contains('l')), r0 = rows[0], pad = c => { const s = getComputedStyle(c); return [parseFloat(s.paddingLeft), parseFloat(s.paddingRight)] };
  const ends = vis.map(([, i], j) => { const c = r0.cells[i].getBoundingClientRect(), [pl, pr] = pad(r0.cells[i]); return left[j] ? [c.left + pl, c.left + pl + med[j]] : [c.right - pr - med[j], c.right - pr] });
  const gaps = []; for (let j = 0; j < vis.length - 1; j++) if (left[j] || !left[j + 1]) gaps.push(+(ends[j + 1][0] - ends[j][1]).toFixed(1));
  return { id: box.className + ' ' + (t.closest('.xv-l') ? 'left' : 'right'), head: ths.map(h => h.textContent.trim()).join('|'), gaps, spread: gaps.length > 1 ? +(Math.max(...gaps) - Math.min(...gaps)).toFixed(1) : 0 };
}), sel);
let page, ctx, errs;
const open = async (w, h, q = '') => { await ctx?.close(); ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 }); page = await ctx.newPage(); errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) }); page.on('pageerror', e => errs.push(e.message));
  await page.goto(BASE + q, { waitUntil: 'load' }); await page.waitForSelector('body[data-ready="1"]', { timeout: 15000 }); await page.evaluate(() => document.fonts.ready) };
const settle = (ms = 400) => page.waitForTimeout(ms);
const tab = async t => { await page.click(`#tabs [data-t="${t}"]`); await settle(450) };
const TABS = ['ov', 'rs', 'rot', 'pm', 'br'];
const cardsOf = t => page.$$eval(`.tabp[data-tab="${t}"] [data-card] .fwx`, bb => bb.map(x => x.dataset.fw));
const win = async card => { await page.locator(`[data-card=${card}] .fwx`).first().click(); await settle(900); await page.mouse.move(2, 2); await settle(150) };
const closeWin = async () => { await page.mouse.move(2, 2); const x = page.locator('.xvw .xw-x').first(); if (await x.count()) await x.click(); else await page.keyboard.press('Escape'); await settle(350) };
const geo = () => page.evaluate(() => { const w = document.querySelector('.xvw'); if (!w) return null; const r = w.getBoundingClientRect(), wb = w.querySelector('.xv-wb').getBoundingClientRect();
  return { l: +r.left.toFixed(1), t: +r.top.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), vw: innerWidth, vh: innerHeight, side: document.documentElement.scrollWidth > innerWidth + 1, narrow: w.querySelector('.xv-wb').classList.contains('narrow') } });
const tableMeasures = () => page.evaluate(() => { const o = [];
  for (const th of document.querySelectorAll('.xvw .xv-t thead th:not(.hid)')) { const g = document.createRange(); g.selectNodeContents(th); const tops = new Set([...g.getClientRects()].filter(r => r.width > 1).map(r => Math.round(r.top)));
    if (tops.size > 2) o.push(`header "${th.textContent.trim()}" on ${tops.size} lines`); if (th.scrollWidth > th.clientWidth + 1) o.push(`header "${th.textContent.trim()}" cut (${th.scrollWidth}>${th.clientWidth})`) }
  for (const box of document.querySelectorAll('.xvw .xv-lb, .xvw .xv-tw')) { if (box.scrollHeight <= box.clientHeight + 1 || box.scrollTop > 0.5) continue;
    const b = box.getBoundingClientRect(), ft = box.querySelector('tfoot'), bottom = b.top + box.clientTop + box.clientHeight - (ft ? ft.getBoundingClientRect().height : 0);
    const rs = [...box.querySelectorAll('tbody tr:not(.xv-vsp)')].map(r => r.getBoundingClientRect()).filter(r => r.top < bottom - 0.5);
    const last = rs[rs.length - 1]; if (last && Math.abs(last.bottom - bottom) > 0.5) o.push(`T2: last row in view cut by ${(last.bottom - bottom).toFixed(1)} px`) }
  return o });
const basisHeads = () => page.evaluate(() => [...document.querySelectorAll('.xvw .xv-t thead th')].map(t => t.textContent.trim()).filter(t => /cap|value|weight/i.test(t)));
for (const [w, h, tag] of SIZES) {
  if (ONLY && !ONLY.test(tag)) continue;
  await open(w, h, process.env.QUERY || '');
  out.push({ tag, step: 'page-top', doc: await overflow(page), errs: [...errs] });
  await page.screenshot({ path: `${SHOTS}/E-sector-page-${tag}.png` });
  for (const t of TABS) { await tab(t);
    for (const c of await cardsOf(t)) { await win(c); const g = await geo();
      if (!g) { out.push({ tag, step: 'window', card: c, tab: t, opened: false }); await closeWin(); continue }
      const gaps = await gapsOf('.xvw .xv-t'), tm = await tableMeasures(), heads = await basisHeads();
      out.push({ tag, step: 'window', card: c, tab: t, geo: g, basisHeads: heads, measures: tm, t1: gaps.filter(x => !x.skipped).map(x => ({ id: x.id, head: x.head, gaps: x.gaps, spread: x.spread })), t1skipped: gaps.filter(x => x.skipped).map(x => x.why + ' [' + x.head.slice(0, 40) + ']') });
      if (['mkCard', 'rsD', 'brD', 'rcCard'].includes(c)) await page.screenshot({ path: `${SHOTS}/E-sector-window-${c}-${tag}.png` });
      await closeWin() } }
  out.push({ tag, step: 'errors', errs: [...errs] });
}
await ctx?.close(); await b.close(); srv.close();
console.log(JSON.stringify(out, null, 1));
