/* Check 3 of EXEC-RADAR-VIEW (2026-11-28, the user's "assign 5 sonnet 5.5 medium untuk cek, fix temuan"; ERRORS M580):
   each finding of the board (RB) and of the filter page (RD) as a browser step, on the fixture build or CHECK_BASE, so
   the same mechanism cannot come back unseen. Each step tests the class, not the one case found: every filter, every
   width from 360 to 1440 (the 721-800 px of a 1152 screen at 150%), both views, keyboard and touch.

   Usage: npm run build:fixture && node tests/look/check3.mjs   (CHECK_BASE=<url of /radar-app/>, CHECK_ONLY=<regex>).
   Uses the preinstalled Playwright (PLAYWRIGHT_MODULE_DIR). */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stickyBands } from '../../../../../docs/known-slop/probe/slop_probe.mjs';   // KS-36: the band of a stuck head

const here = fileURLToPath(new URL('.', import.meta.url)), app = join(here, '..', '..');
const playwright = (() => {
  for (const f of [process.env.PLAYWRIGHT_MODULE_DIR, '/opt/node-tools/node_modules', import.meta.url].filter(Boolean)) {
    try { return createRequire(f.startsWith('file:') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ }
  }
  throw new Error('view: playwright not found (set PLAYWRIGHT_MODULE_DIR)');
})();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
function serve() {
  const dist = join(app, 'dist-fixture'), fonts = join(app, '..', 'static', 'fonts');
  if (!existsSync(join(dist, 'index.html'))) throw new Error('view: run `npm run build:fixture` first');
  return new Promise(ok => {
    const srv = createServer((req, res) => {
      const p = new URL(req.url, 'http://x').pathname, send = (c, t, b) => { res.writeHead(c, { 'content-type': t }); res.end(b) };
      if (p.startsWith('/fonts/')) { const f = join(fonts, p.slice(7)); return existsSync(f) ? send(200, TYPES[extname(f)] || 'text/css', readFileSync(f)) : send(404, 'text/plain', '') }
      if (p.startsWith('/radar-app/')) { let f = join(dist, p.slice(11) || 'index.html'); if (!existsSync(f) || f.endsWith('/')) f = join(dist, 'index.html'); return send(200, TYPES[extname(f)] || 'application/octet-stream', readFileSync(f)) }
      send(404, 'text/plain', '');
    }).listen(0, () => ok({ srv, base: `http://localhost:${srv.address().port}/radar-app/` }));
  });
}
const local = process.env.CHECK_BASE ? null : await serve(), BASE = process.env.CHECK_BASE || local.base;
const ONLY = process.env.CHECK_ONLY ? new RegExp(process.env.CHECK_ONLY) : null;
// the scrollbars drawn as on a desktop (Playwright hides them by default): a row's height and its scrollbar are checked
// as a viewer sees them (the user's screenshots of 2026-11-28 came from a desktop browser)
const browser = await playwright.chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
const fails = [], done = [];
let ctx, page, errs = [];
async function open(w, route = '#/radar', theme = 'light', o = {}) {
  await ctx?.close();
  ctx = await browser.newContext({ viewport: { width: w >= 1000 ? w - 56 : w, height: w >= 1000 ? 900 : w === 390 ? 844 : 740 }, deviceScaleFactor: 1, ...(o.touch ? { hasTouch: true, isMobile: true } : {}) });
  await ctx.addInitScript(t => { try { localStorage.setItem('edge-auth-monitor-theme', t) } catch {} }, theme);
  page = await ctx.newPage(); errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) });
  page.on('pageerror', e => errs.push(e.message));
  // o.data: made-up files in place of the saved ones (tests/fixture/madeup.ts; 'wide' for UD488 A)
  const q = [theme === 'dark' && 'theme=dark', o.data && `data=${o.data}`].filter(Boolean).join('&');
  await page.goto(BASE + (q ? `?${q}` : '') + route, { waitUntil: 'load' });
  await page.waitForSelector(route.startsWith('#/filter') ? '.ct-head' : '#kb .kc', { timeout: 20000 });
  await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(400);
}
const step = async (name, fn) => {
  if (ONLY && !ONLY.test(name)) return;
  try { await fn(); if (errs.length) throw new Error('console: ' + errs.join(' | ')); done.push(`ok   ${name}`) } catch (e) { fails.push(`${name}: ${e.message.split('\n')[0]}`); done.push(`FAIL ${name}`) }
};
const must = (ok, msg) => { if (!ok) throw new Error(msg) };
const settle = (ms = 350) => page.waitForTimeout(ms);
// the page's sideways scroll: the document and every scroll box of the page (the Radar scrolls in its own box, #view),
// but not the boxes meant to scroll sideways (a board row, a table, the cards); check 3 RB-1, RD-1: the document alone
// read 0 while #view scrolled 72-152 px
const sideways = () => page.evaluate(() => Math.max(document.scrollingElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('*')]
  .filter(e => /(auto|scroll)/.test(getComputedStyle(e).overflowX) && !e.matches('.kl, .tbl-wrap, .rcg, .dchips, .sth')).map(e => e.scrollWidth - e.clientWidth)));


const FILTERS = ['S1', 'S2', 'S3', 'S6', 'S6D', 'S7', 'S8'];
async function openV(w, route, v, theme = 'light', o = {}) {   // a filter page in a chosen view, picked with its switch
  await open(w, route, theme, o);
  if (v === 'cards') { await page.click('[data-dview] button[data-v="cards"]'); await page.waitForSelector('#cg .rc', { timeout: 10000 }); await settle(250) }
}
const offScreen = () => page.evaluate(() => [...document.querySelectorAll('.ct-head button, .head .actions button, .bar-t button, .bar-t .srch')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 0.5 || r.left < -0.5) }).map(e => (e.textContent || e.className).trim().slice(0, 14)));

/* ---------- RB-1, RD-1, RD-2: nothing scrolls the page sideways, every control on screen ---------- */
for (const w of [1440, 1152, 800, 769, 730, 721, 430, 390, 360]) await step(`RB-1 RD-1 RD-2 no sideways scroll, every control on screen, board and every filter in both views (${w})`, async () => {
  await open(w); must(await sideways() <= 0, `board: ${await sideways()} px sideways`); must(!(await offScreen()).length, `board: off screen ${await offScreen()}`);
  for (const v of ['table', 'cards']) for (const f of FILTERS) {
    await openV(w >= 1000 ? w : w, `#/filter/${f}`, v);
    const sw = await sideways(), off = await offScreen();
    must(sw <= 0 && !off.length, `${f} ${v}: ${sw} px sideways, off screen ${off}`);
  }
});

/* ---------- RB-2: the keyboard's card stands clear of its row's fade ---------- */
await step('RB-2 Tab and Shift+Tab keep the focused card clear of the row\'s fade', async () => {
  await open(1440); await page.focus('#rq');
  const at = () => page.evaluate(() => { const a = document.activeElement; if (!a || !a.matches('.ki')) return null; const l = a.closest('.kl'), lr = l.getBoundingClientRect(), ar = a.getBoundingClientRect();
    const fR = l.classList.contains('xs-r') ? 40 : 0, fL = l.classList.contains('xs-l') ? 40 : 0; return { t: a.dataset.stock, clear: ar.left >= lr.left + fL - 0.5 && ar.right <= lr.left + l.clientWidth - fR + 0.5 } });
  let n = 0; const bad = [];
  for (let i = 0; i < 40; i++) { await page.keyboard.press('Tab'); await settle(60); const r = await at(); if (r) { n++; if (!r.clear) bad.push(r.t) } }
  for (let i = 0; i < 20; i++) { await page.keyboard.press('Shift+Tab'); await settle(60); const r = await at(); if (r) { n++; if (!r.clear) bad.push(r.t) } }
  must(n > 20 && !bad.length, `${n} cards focused, under the fade: ${bad}`);
});

await step('RB-2 a click on a card partly under the fade opens that card (the helper leaves the mouse alone)', async () => {
  await open(1440);
  const t = await page.evaluate(() => { const l = document.querySelector('.kc .kl'), lr = l.getBoundingClientRect(); const k = [...l.querySelectorAll('.ki')].find(c => { const r = c.getBoundingClientRect(); return r.left < lr.right - 50 && r.right > lr.right - 20 }); if (!k) return null; const r = k.getBoundingClientRect(); return { t: k.dataset.stock, f: k.dataset.open, x: (r.left + Math.min(r.right, lr.right - 45)) / 2, y: r.top + r.height / 2 } });
  must(t, 'no card under the fade in the first row');
  await page.mouse.click(t.x, t.y); await page.waitForSelector('.ct-head', { timeout: 10000 }); await settle(300);
  const h = await page.evaluate(() => location.hash);
  must(h === `#/filter/${t.f}?s=${t.t}`, `clicked ${t.t}, opened ${h}`);
});

/* ---------- the user's screenshots of 2026-11-28 (after check 3): one height, the scrollbar after 2 s, the heads' top rule ---------- */
for (const w of [1440, 1152]) for (const theme of ['light', 'dark']) await step(`a filter's head and its stock cards are one height, tops and bottoms level, scrollbars drawn (${w} ${theme})`, async () => {
  await open(w, '#/radar', theme);
  // option 10: a column of two cards is the head's height, its first card's top and its last card's bottom level with it
  const bad = await page.evaluate(() => [...document.querySelectorAll('.kc')].flatMap(k => { const h = k.querySelector('.kh').getBoundingClientRect();
    return [...k.querySelectorAll('.kl > .kcol')].filter(c => { const a = c.firstElementChild.getBoundingClientRect(), z = c.lastElementChild.getBoundingClientRect(); return Math.abs(a.top - h.top) > 1 || (c.children.length === 2 ? Math.abs(z.bottom - h.bottom) > 1 : Math.abs(a.height - (h.height - 6) / 2) > 1) }).slice(0, 1).map(c => `${k.querySelector('.kh b').textContent} ${c.firstElementChild.dataset.stock}: column ${Math.round(c.getBoundingClientRect().height)} px, head ${Math.round(h.height)} px`) }));
  must(!bad.length, bad.join('; '));
  // the scrollbar under a row does not reach the next row
  const over = await page.evaluate(() => { const ks = [...document.querySelectorAll('.kc')]; return ks.slice(0, -1).filter((k, i) => k.querySelector('.kl').getBoundingClientRect().bottom > ks[i + 1].getBoundingClientRect().top + 0.5).length });
  must(!over, `${over} rows' scrollbars reach the next row`);
});
await step('a board row\'s scrollbar shows only once the pointer has rested on the row 2 s, and goes when it leaves', async () => {
  await open(1440);
  // a row that scrolls sideways (option 10 packs the cards: a short row has no bar)
  const k = await page.evaluate(() => [...document.querySelectorAll('.kc .kl')].findIndex(l => l.scrollWidth > l.clientWidth + 1));
  must(k >= 0, 'no row scrolls sideways');
  const row = page.locator('.kc .kl').nth(k), b = await row.boundingBox(), sb = await row.evaluate(l => [l.clientHeight, l.offsetHeight - l.clientHeight]);
  must(sb[1] > 0, 'the row draws no scrollbar (the browser hides them)');
  const strip = { x: b.x, y: b.y + sb[0], width: Math.min(600, b.width), height: sb[1] };   // the scrollbar's own pixels
  const before = await page.screenshot({ clip: strip });
  await page.mouse.move(b.x + 60, b.y + 30);
  await settle(1000);
  must(!(await row.evaluate(l => l.classList.contains('sb'))), 'the scrollbar shows before 2 s');
  must(before.equals(await page.screenshot({ clip: strip })), 'the scrollbar strip changed before 2 s');
  await settle(1300);
  must(await row.evaluate(l => l.classList.contains('sb')), 'no scrollbar after 2.3 s on the row');
  must(!before.equals(await page.screenshot({ clip: strip })), 'the scrollbar is not drawn after 2.3 s');
  await page.mouse.move(b.x + 60, b.y - 80); await settle(200);
  must(!(await row.evaluate(l => l.classList.contains('sb'))), 'the scrollbar stays after the pointer left');
});
for (const theme of ['light', 'dark']) await step(`the column heads have their top rule across the card, stuck at the top or not (${theme})`, async () => {
  await open(1440, '#/filter/S1', theme);
  const rule = () => page.evaluate(() => { const h = document.querySelector('.ct-head'), ct = document.querySelector('.ct').getBoundingClientRect(), hb = h.getBoundingClientRect(), s = getComputedStyle(h);
    const heads = h.classList.contains('stuck') ? h.querySelector('.sth') : document.querySelector('#tb thead');
    return { w: s.borderBottomWidth, style: s.borderBottomStyle, span: hb.width >= ct.width - 3, gap: Math.round(heads.getBoundingClientRect().top - hb.bottom), stuck: h.classList.contains('stuck') } });
  const a = await rule();
  must(a.w === '1px' && a.style === 'solid' && a.span && Math.abs(a.gap) <= 1 && !a.stuck, `not stuck: ${JSON.stringify(a)}`);
  await page.evaluate(() => { document.querySelector('#view').scrollTop += 2400 }); await settle(300);
  const s2 = await rule();
  must(s2.stuck && s2.w === '1px' && s2.span && s2.gap >= 0 && s2.gap <= 1, `stuck: ${JSON.stringify(s2)}`);
});

for (const w of [1440, 1152]) await step(`the "Stocks found per day" chart fills its box on a first visit, its file arriving late (${w})`, async () => {
  for (const f of ['S1', 'S2', 'S8']) {
    await open(w, '#/radar'); await page.goto(BASE + `?slowFile=900#/filter/${f}`); await page.waitForSelector('.ct-head'); await settle(1500);
    const r = await page.evaluate(() => { const el = document.querySelector('#h60'), sv = el.querySelector('svg'), cs = getComputedStyle(el);
      return { box: Math.round(el.clientHeight - parseFloat(cs.paddingBottom)), svg: +sv.getAttribute('height'), boxW: Math.round(el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)), svgW: +sv.getAttribute('width') } });
    must(Math.abs(r.box - r.svg) <= 1 && Math.abs(r.boxW - r.svgW) <= 1, `${f}: ${JSON.stringify(r)}`);
  }
});

/* ---------- RB-3, RB-6, RD-11: the empty texts name their cause; one stock is "1 stock" ---------- */
await step('RB-3 the empty box and rows name the setting that emptied them', async () => {
  await open(1440); await page.fill('#rq', 'zzzz'); await settle(200);
  const a = await page.evaluate(() => ({ box: document.querySelector('.kb-empty')?.innerText || '', rows: [...new Set([...document.querySelectorAll('.empty-col')].map(e => e.innerText))] }));
  must(/zzzz/.test(a.box) && !/Broad gate|Loose level/.test(a.box) && a.rows.join() === 'No match for this search.', JSON.stringify(a));
  await page.fill('#rq', ''); await page.keyboard.press('Escape'); await settle(200);
  await page.click('[data-seg=lv] button[data-v="2"]'); await settle(200); await page.click('[data-seg=show] button[data-v="new"]'); await settle(200);
  const r = await page.evaluate(() => [...document.querySelectorAll('.empty-col')].map(e => e.innerText));
  must(r.every(t => /Strict level|new on this date|another filter/.test(t)), `rows: ${r}`);
});
await step('RB-6 RD-11 a count of one reads "1 stock" (the heads, the Candidates line)', async () => {
  await open(1440); await page.click('[data-seg=gate] button[data-v="liquid"]'); await settle(200);
  const l = await page.evaluate(() => [...document.querySelectorAll('.kh')].map(k => k.getAttribute('aria-label') + ' ' + k.innerText).join(' | '));
  must(!/\b1 stocks\b/.test(l), l);
  for (const f of FILTERS) { await open(1440, `#/filter/${f}`); const btn = await page.$$('[data-dseg="variant"] button');
    for (let i = 0; i < Math.max(1, btn.length); i++) { if (btn.length) { await (await page.$$('[data-dseg="variant"] button'))[i].click(); await settle(250) }
      const h = await page.evaluate(() => document.querySelector('.ct-head .hint').textContent); must(!/\b1 stocks\b|\b1 stock meet\b/.test(h), `${f}: ${h}`) } }
});

/* ---------- RB-5: the price line keeps its place in every board card ---------- */
await step('RB-5 the board card\'s price line sits in the card\'s middle whatever the tags (option 10)', async () => {
  await open(1440);
  // option 10: the price line in the card's middle, centred; never under the tags or the name
  const r = await page.evaluate(() => { const hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
    const ks = [...document.querySelectorAll('.ki')].filter(k => k.querySelector('.ksp svg'));
    return { mid: [...new Set(ks.map(k => { const s = k.querySelector('.ksp').getBoundingClientRect(), c = k.getBoundingClientRect(); return Math.round(s.top + s.height / 2 - (c.top + c.height / 2)) }))],
      over: ks.filter(k => { const s = k.querySelector('.ksp').getBoundingClientRect(); return hit(s, k.querySelector('.tg').getBoundingClientRect()) || hit(s, k.querySelector('.kn').getBoundingClientRect()) }).map(k => k.dataset.stock) } });
  must(r.mid.every(d => Math.abs(d) <= 1) && !r.over.length, JSON.stringify(r));
});

/* ---------- RB-4, RD-8: the tap areas of the filter bar and the new controls (rule 14; EW2-5 rows) ---------- */
for (const w of [390, 360]) await step(`RB-4 RD-8 a touch screen: the filter bar, Clear sort and the view controls take their tap areas (${w})`, async () => {
  const tapH = sel => page.evaluate(sel => [...document.querySelectorAll(sel)].map(el => { el.scrollIntoView({ block: 'center' }); const b = el.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2; let up = 0, dn = 0;
    const on = y => { const t = document.elementFromPoint(cx, y); return !!t && (t === el || el.contains(t)) }; while (up < 30 && on(cy - up - 1)) up++; while (dn < 30 && on(cy + dn + 1)) dn++; return [(el.textContent || el.className).trim().slice(0, 12), up + dn + 1] }), sel);
  await open(w, '#/radar', 'light', { touch: true });
  const bar = await tapH('.bar-t button, .bar-t .srch'); must(bar.every(([, h]) => h >= 32), `filter bar: ${JSON.stringify(bar.filter(([, h]) => h < 32))}`);
  await open(w, '#/filter/S1', 'light', { touch: true });
  await page.evaluate(() => document.querySelector('#tb th[data-k="o1"]').click()); await settle(250);
  const ct = await tapH('.mss .rsr, [data-dview] button, [data-dmet] button'); must(ct.every(([, h]) => h >= 32), `Candidates head: ${JSON.stringify(ct.filter(([, h]) => h < 32))}`);   // 32 drawn or more; 44 where no other area is that close (EW2-5)
});

/* ---------- RD-3, RD-5: Met is read from the conditions; a stock asked for is shown ---------- */
await step('RD-3 Partly met selects its first stock; a board stock hidden by Met brings All back', async () => {
  await open(1440, '#/filter/S1'); await page.click('[data-dmet] button[data-v="part"]'); await settle(200);
  must(await page.evaluate(() => document.querySelectorAll('#tb tr.on').length === 1 && !/No stock selected/.test(document.querySelector('#pv').innerText)), 'Partly met: nothing selected');
  for (const go of ['other filter', 'same filter']) {
    await page.evaluate(() => { location.hash = '#/radar' }); await page.waitForSelector('.kc'); await settle(200);
    const t = await page.getAttribute(`.kc .ki[data-open="${go === 'same filter' ? 'S1' : 'S2'}"]`, 'data-stock');
    await page.click(`.kc .ki[data-stock="${t}"][data-open="${go === 'same filter' ? 'S1' : 'S2'}"]`); await page.waitForSelector('.ct-head'); await settle(300);
    const r = await page.evaluate(() => ({ met: document.querySelector('[data-dmet] .on')?.dataset.v, sel: document.querySelector('#tb tr.on')?.dataset.s }));
    must(r.met === 'all' && r.sel === t, `${go}: ${JSON.stringify(r)} for ${t}`);
    await page.click('[data-dmet] button[data-v="part"]'); await settle(200);
  }
});
await step('RD-5 Met from the conditions on every filter: Fully met = every condition on; All = Fully + Partly', async () => {
  for (const f of FILTERS) {
    await open(1440, `#/filter/${f}`);
    const r = await page.evaluate(() => { const n = v => +document.querySelector(`[data-dmet] button[data-v="${v}"] .mn`).textContent;
      const rows = [...document.querySelectorAll('#tb tbody tr[data-s]')].map(tr => [...tr.querySelectorAll('.dots i')].every(i => !i.classList.contains('off')));
      return { all: n('all'), full: n('full'), part: n('part'), seen: rows.filter(Boolean).length, rows: rows.length } });
    must(r.all === r.full + r.part && r.full === r.seen && r.rows === r.all, `${f}: ${JSON.stringify(r)}`);
  }
});

/* ---------- RD-4, RD-9: a redraw keeps the keyboard's place and the page's scroll ---------- */
await step('RD-4 Enter or Space keeps the focus on the control (heads, Met, view, Clear sort, a card)', async () => {
  await open(1440, '#/filter/S1');
  const after = async (sel, key = 'Enter') => { await page.focus(sel); await page.keyboard.press(key); await settle(250); return page.evaluate(() => { const a = document.activeElement; return `${a.tagName}|${a.dataset.k || ''}|${a.dataset.v || ''}|${a.dataset.s || ''}` }) };
  must((await after('#tb th[data-k="o1"]')).startsWith('TH|o1'), 'a column head (Enter)');
  must((await after('#tb th[data-k="o1"]', ' ')).startsWith('TH|o1'), 'a column head (Space)');
  must(!(await after('.mss .rsr')).startsWith('BODY'), 'Clear sort');
  must((await after('[data-dmet] button[data-v="full"]')).includes('|full|'), 'Met');
  must((await after('[data-dview] button[data-v="cards"]')).includes('|cards|'), 'the view switch');
  const t = await page.evaluate(() => document.querySelectorAll('#cg .rc')[2]?.dataset.s);
  must((await after(`#cg .rc[data-s="${t}"]`)).endsWith(`|${t}`), 'a card');
});
for (const v of ['table', 'cards']) await step(`RD-9 a pick, a sort or a Met change leaves the content in place (${v})`, async () => {
  await openV(1440, '#/filter/S1', v);
  await page.evaluate(() => { document.querySelector('#view').scrollTop = 1500 }); await settle(200);
  const sel = v === 'cards' ? '#cg .rc' : '#tb tbody tr[data-s]';
  const r = await page.evaluate(sel => { const vw = document.querySelector('#view'), el = [...document.querySelectorAll(sel)].find(e => { const b = e.getBoundingClientRect(); return b.top > 300 && b.bottom < innerHeight - 50 }); const t = el.dataset.s, y0 = el.getBoundingClientRect().top; el.click(); return { t, dy: Math.round(document.querySelector(`${sel.split(' ')[0]} [data-s="${t}"]`).getBoundingClientRect().top - y0) } }, sel);
  must(Math.abs(r.dy) <= 1, `${r.t} moved ${r.dy} px`);
});

/* ---------- RD-6, RD-7, RD-12, RD-13 ---------- */
await step('RD-6 a filter with its own levels shows Strong / Watch on its cards', async () => {
  await openV(1440, '#/filter/S8', 'cards');
  const r = await page.evaluate(() => [...document.querySelectorAll('#cg .rc:not(.nm)')].map(k => [...k.querySelectorAll('.hd .tag')].map(t => t.textContent).join('|')));
  must(r.length && r.every(x => /Strong|Watch/.test(x)), JSON.stringify(r.slice(0, 5)));
});
for (const theme of ['light', 'dark']) await step(`RD-7 a near-miss card's texts keep 4.5:1 (${theme})`, async () => {
  await openV(1440, '#/filter/S1', 'cards', theme);
  const r = await page.evaluate(() => {
    const rgb = s => s.match(/[\d.]+/g).map(Number), L = ([r, g, b]) => [r, g, b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    const bg = e => { for (let x = e; x; x = x.parentElement) { const c = getComputedStyle(x).backgroundColor; if (!/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c } return 'rgb(255,255,255)' };
    const k = document.querySelector('#cg .rc.nm'); if (!k) return null; let op = 1; for (let x = k; x; x = x.parentElement) op *= +getComputedStyle(x).opacity;
    return { op, min: Math.min(...[...k.querySelectorAll('.nm, .chip span, .chip b, .symb, .px b')].map(e => { const a = L(rgb(getComputedStyle(e).color)), z = L(rgb(bg(e))); return (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05) })) } });
  must(r && r.op === 1 && r.min >= 4.5, JSON.stringify(r));
});
await step('RD-12 the stuck Candidates head draws its bottom edge in Cards too', async () => {
  await openV(1440, '#/filter/S1', 'cards');
  await page.evaluate(() => { document.querySelector('#view').scrollTop = 2400 }); await settle(250);
  const r = await page.evaluate(() => { const h = document.querySelector('.ct-head'), cs = getComputedStyle(h); return { stuck: h.classList.contains('stuck'), edge: cs.boxShadow !== 'none' || cs.borderBottomWidth === '1px' } });
  must(r.stuck && r.edge, JSON.stringify(r));
});
await step('RD-13 an amount of Rp 1,000 B and more reads in T', async () => {
  for (const f of FILTERS) { await open(1440, `#/filter/${f}`); const r = await page.evaluate(() => [...document.querySelectorAll('#tb td, #pv')].map(t => t.textContent).join(' ').match(/Rp [\d,]{5,}\.\dB/g)); must(!r, `${f}: ${r}`) }
});

/* ---------- UD488 A (ERRORS M981; the user 2026-12-18, "Sesuai, bangun semua"): the Candidates table, wider than its card
   with rows as wide as the beta's real lists (tests/fixture/madeup.ts `wide`: 1209 px of columns in a 934 px card at 1440 px,
   where the beta measured 1160 in 938), fades at the side where more columns are and at neither side once nothing more lies
   there; its column heads copied under the stuck head fade with it; a table that fits has no fade; the cue follows a resize
   (KS-04, KS-05). Each width of the class (1440, 1152, a phone) in both themes. ---------- */
// the copied heads' cue is painted (its bands .sth-fl, .sth-fr), never a mask (KS-36): read whether each band shows and
// where it lies against the copy's visible box (it must stick at the edge while the copy scrolls)
const cue = () => page.evaluate(() => { const w = document.querySelector('.ct .tbl-wrap'), s = document.querySelector('.ct-head .sth'), cs = getComputedStyle(w);
  const band = sel => { const b = s && s.querySelector(sel); if (!b || getComputedStyle(b).visibility !== 'visible') return null; const r = b.getBoundingClientRect(), o = s.getBoundingClientRect(); return [Math.round(r.left - o.left), Math.round(o.right - r.right)] };
  return { over: w.scrollWidth - w.clientWidth, r: w.classList.contains('xs-r'), l: w.classList.contains('xs-l'), mask: cs.maskImage || cs.webkitMaskImage,
           sth: s && s.offsetWidth ? [!!band('.sth-fr'), !!band('.sth-fl')] : null, edges: s && s.offsetWidth ? { r: band('.sth-fr'), l: band('.sth-fl') } : null,
           sthMask: s ? (getComputedStyle(s).maskImage || 'none') : 'none' } });
const scrollTable = to => page.evaluate(to => { const w = document.querySelector('.ct .tbl-wrap'); w.scrollLeft = to === 'end' ? w.scrollWidth : to === 'mid' ? (w.scrollWidth - w.clientWidth) / 2 : 0 }, to);
for (const w of [1440, 1152, 390]) for (const theme of ['light', 'dark']) await step(`UD488 A the Candidates table fades at the side with more columns, none at its end (${w}, ${theme})`, async () => {
  await open(w, '#/filter/S1', theme, { data: 'wide' });
  let c = await cue();
  must(c.over > 0, `the wide rows fit their card (${c.over} px): nothing to cue`);
  must(c.r && !c.l && c.mask !== 'none', `at the start: ${JSON.stringify(c)}`);
  await scrollTable('mid'); await settle(150); c = await cue(); must(c.r && c.l, `in the middle: ${JSON.stringify(c)}`);
  await scrollTable('end'); await settle(150); c = await cue(); must(!c.r && c.l, `at the end: ${JSON.stringify(c)}`);
  // at the end the last columns (In radar, Also in) lie whole in the card: no badge is cut at its edge
  const cut = await page.evaluate(() => { const e = document.querySelector('.ct .tbl-wrap').getBoundingClientRect().right;
    return [...document.querySelectorAll('#tb tbody tr[data-s] td:nth-last-child(-n+2) .tag')].filter(t => t.getBoundingClientRect().right > e + 0.5).length });
  must(!cut, `${cut} badges past the card's edge at the scroll's end`);
  await scrollTable('start'); await settle(150); c = await cue(); must(c.r && !c.l, `back at the start: ${JSON.stringify(c)}`);
  // the copied column heads (shown once the Candidates head is stuck) carry the table's cue
  await page.evaluate(() => { document.querySelector('#view').scrollTop = 1500 }); await scrollTable('mid'); await settle(300);
  c = await cue(); must(c.sth && c.sth[0] === c.r && c.sth[1] === c.l && c.sthMask === 'none', `the copied heads: ${JSON.stringify(c)}`);
  // each band at its edge of the copy's visible box, the copy scrolled with the table (0 px from the edge, within 1)
  must((!c.edges.r || c.edges.r[1] <= 1) && (!c.edges.l || c.edges.l[0] <= 1), `the copied heads' bands off their edges: ${JSON.stringify(c.edges)}`);
  // the stuck head and its copy still cover the band above the rows that scroll under them (the probe's KS-36 measure)
  const leaks = (await stickyBands(page, { root: '#view' })).filter(r => r.kind === 'sticky-head-lets-rows-through');
  must(!leaks.length, `rows show through the stuck head: ${JSON.stringify(leaks)}`);
});
// ERRORS M967 (found building UD488 A): the copied heads sit on their columns whatever came first, the sideways scroll or the
// scroll that sticks the head (they were 136 px off at 1440 after a sideways scroll, then a scroll down)
for (const w of [1440, 1152]) await step(`M967 the copied column heads stay on their columns after a sideways scroll, then a scroll down (${w})`, async () => {
  await open(w, '#/filter/S1', 'light', { data: 'wide' });
  const off = () => page.evaluate(() => { const a = [...document.querySelectorAll('#tb thead th')], b = [...document.querySelectorAll('.ct-head .sth thead th')];
    return { stuck: document.querySelector('.ct-head').classList.contains('stuck'), n: b.length, off: Math.max(0, ...a.map((t, i) => b[i] ? Math.abs(t.getBoundingClientRect().left - b[i].getBoundingClientRect().left) : 99)) } });
  for (const to of ['mid', 'end', 'start']) {
    await page.evaluate(() => { document.querySelector('#view').scrollTop = 0 }); await settle(200);
    await scrollTable(to); await settle(150);
    await page.evaluate(() => { document.querySelector('#view').scrollTop = 1500 }); await settle(300);
    const r = await off(); must(r.stuck && r.n > 3 && r.off <= 1, `${to}: ${JSON.stringify(r)}`);
  }
});
await step('UD488 A a table that fits its card has no fade (made-up rows of the usual width, 1152)', async () => {
  await open(1152, '#/filter/S1', 'light', { data: 'madeup' });
  const c = await cue(); must(c.over <= 0 && !c.r && !c.l && c.mask === 'none', JSON.stringify(c));
});
await step('UD488 A the cue follows a resize: 1152, then 2560 (the table fits), then 1152 again', async () => {
  await open(1152, '#/filter/S1', 'light', { data: 'wide' });
  let c = await cue(); must(c.r, `1152: ${JSON.stringify(c)}`);
  await page.setViewportSize({ width: 2560 - 56, height: 1100 }); await settle(500);
  c = await cue(); must(c.over <= 0 && !c.r && !c.l && c.mask === 'none', `2560: ${JSON.stringify(c)}`);
  await page.setViewportSize({ width: 1152 - 56, height: 900 }); await settle(500);
  c = await cue(); must(c.over > 0 && c.r, `1152 again: ${JSON.stringify(c)}`);
});

/* ---------- UD658 item 1: what "Day N" counts, on the tag (the user 2026-12-25) ---------- */
const tip = () => page.evaluate(() => { const t = document.querySelector('.runtip'), r = t.getBoundingClientRect(); return t.hidden ? null : { text: t.innerText.replace(/\s+/g, ' '), rows: t.querySelectorAll('.r').length, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight,
  over: (e => e && t.contains(e) === false)(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) } });
const tagAt = async (sel, last = false) => { const all = page.locator(sel), l = last ? all.last() : all.first(); await l.scrollIntoViewIfNeeded(); await settle(150); const b = await l.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await settle(120); return b };
for (const theme of ['light', 'dark']) await step(`UD658 the Day N tag says its days in a row, its first day and the change since, on the board, the table and the cards (${theme})`, async () => {
  for (const [route, v, box] of [['#/radar', null, '#kb'], ['#/filter/S1', 'table', '#tb'], ['#/filter/S1', 'cards', '#cg']]) {
    if (v) await openV(1440, route, v, theme, { data: 'madeup' }); else await open(1440, route, theme, { data: 'madeup' });
    const sel = `${box} .tag[data-run]:not(.new)`, n = await page.locator(sel).first().getAttribute('data-run'); await tagAt(sel); const t = await tip();
    must(t && t.inside && t.rows === 3 && t.text.includes(`Found ${n} result days in a row`) && /First day/.test(t.text) && /Price since [+−]?[\d.]+%/.test(t.text) && /IHSG since [+−]?[\d.]+%/.test(t.text), `${box}: ${JSON.stringify(t)}`);
    await page.keyboard.press('Escape'); must(!(await tip()), `${box}: still there after Escape`);
    await page.mouse.move(5, 5); await tagAt(`${box} .tag.new[data-run]`); const w = await tip(); must(w && w.inside && w.rows === 1 && w.text.includes('New: not in this filter on the previous result day.'), `${box} New: ${JSON.stringify(w)}`);
    await page.mouse.move(5, 5); await settle(100); must(!(await tip()), `${box}: still there after the pointer left`);
  }
});
await step('UD658 the tag at the window\'s foot has its card above it; a scroll takes it away; the board\'s button says the day', async () => {
  await open(1440, '#/radar', 'light', { data: 'madeup' }); const b = await tagAt('#kb .tag[data-run]', true), t = await tip(); must(t?.inside, JSON.stringify([b, t]));
  await page.mouse.wheel(0, -200); await settle(200); await page.mouse.move(5, 5); must(!(await tip()), 'after a scroll');
  const names = await page.$$eval('#kb .ki', k => k.filter(x => x.querySelector('.tag[data-run]')).map(x => [x.querySelector('.tag[data-run]').textContent, x.getAttribute('aria-label')])); must(names.length && names.every(([d, a]) => a.endsWith(d === 'New' ? ', new today' : `, ${d.toLowerCase()}`)), JSON.stringify(names.slice(0, 3)));
});
await step('UD658 by touch the tag opens its stock as before, without a card left behind (390)', async () => {
  await open(390, '#/radar', 'light', { data: 'madeup', touch: true }); await page.locator('#kb .tag[data-run]').first().tap(); await settle(500); must(!(await tip()), JSON.stringify(await tip())); must(/#\/filter\//.test(page.url()), page.url());
});

/* ---------- UD659: the icons in place of the codes, the row "filters that found it" and its card (the user 2026-12-26) ---------- */
await step('UD659 no filter code is written on the page: the board and every filter, table and cards; each filter has its icon', async () => {
  const seen = () => page.evaluate(() => ({ codes: (document.body.innerText.match(/(?<![\w\u0394])S\d\u0394?(?![\w\u0394])/g) || []), names: [...document.querySelectorAll('[aria-label]')].map(e => e.getAttribute('aria-label')).filter(t => /(?<!\w)S\d(?!\w)/.test(t)), title: document.title }));
  await open(1440); const b = await seen(); must(!b.codes.length && !b.names.length, `board: ${JSON.stringify(b)}`); must((await page.locator('.kh svg.fm').count()) === FILTERS.length, 'an icon on every filter card');
  for (const f of FILTERS) for (const v of ['table', 'cards']) { await openV(1440, `#/filter/${f}`, v); const t = await seen(); must(!t.codes.length && !t.names.length && !/S\d/.test(t.title), `${f} ${v}: ${JSON.stringify(t)}`); must(await page.locator('h1 svg.fm').count() === 1, `${f}: the heading's icon`) }
});
const row = () => page.$$eval('#pv .fwr-t', b => b.map(x => ({ id: x.dataset.fw, on: x.classList.contains('on'), me: x.classList.contains('me'), open: x.dataset.found || null, day: x.querySelector('i').textContent, x: x.getBoundingClientRect().left, r: x.getBoundingClientRect().right })));
for (const [w, touch] of [[1440, false], [1152, false], [390, true]]) await step(`UD659 the stock's box: every filter in its place, lit where the board lists the stock, inside the box (${w})`, async () => {
  await open(w, '#/radar', 'light', { touch }); const on = await page.$$eval('#kb .ki', k => k.map(x => [x.dataset.open, x.dataset.stock, x.querySelector('[data-run]')?.textContent]));
  const many = Object.entries(Object.groupBy(on, k => k[1])).sort((a, b) => b[1].length - a[1].length)[0][0], from = on.filter(k => k[1] === many);
  await open(w, `#/filter/${from[0][0]}?s=${many}`, 'light', { touch }); const r = await row(), box = await page.evaluate(() => { const b = document.getElementById('pv').getBoundingClientRect(); return [b.left, b.right] });
  must(r.map(x => x.id).join() === FILTERS.join(), `the order: ${r.map(x => x.id)}`); must(r.filter(x => x.on).map(x => `${x.id} ${x.day}`).join() === from.map(k => `${k[0]} ${k[2]}`).join(), JSON.stringify([many, r, from]));
  must(r.filter(x => x.me).map(x => x.id).join() === from[0][0] && r.every(x => !!x.open === (x.on && !x.me)) && r.every(x => x.x >= box[0] && x.r <= box[1]), JSON.stringify([r, box]));
  must((await page.textContent('#pv .fwr-n')) === `${from.length} of ${FILTERS.length}`, 'the count');
  const go = r.find(x => x.open); await page[touch ? 'tap' : 'click'](`#pv [data-found="${go.open}"]`); await settle(500);
  must(page.url().includes(`#/filter/${go.open}?s=${many}`) && (await page.textContent('#pv h3')) === many && (await row()).find(x => x.me).id === go.open && !(await tip()), `opens the same stock: ${page.url()}`);
});
for (const theme of ['light', 'dark']) await step(`UD659 the card of a box: the filter's name, what it looks for and whether it found the stock; back after a scroll (${theme})`, async () => {
  await open(1440, '#/filter/S1', theme); const t = await page.textContent('#pv h3'), r = await row(), over = async id => { const b = await page.locator(`#pv [data-fw="${id}"]`).boundingBox(); await page.mouse.move(b.x + 8, b.y + 8); await settle(80); return tip() };
  await page.locator('#pv .fwr').scrollIntoViewIfNeeded(); await settle(150);
  for (const x of r) { const c = await over(x.id); must(c && c.inside && !c.rows && c.text.includes(x.on ? `Found ${t} ` : `Did not find ${t} on `), `${x.id}: ${JSON.stringify(c)}`);
    const h = await page.evaluate(() => { const t = document.querySelector('.runtip'), s = [...t.children].map(e => e.innerText.trim()); return { n: s.length, full: s.every(Boolean), icon: !!t.querySelector('.fw-h svg.fm'), low: Math.min(...[...t.querySelectorAll('b,p,.fw-s')].map(e => { const lum = c => { const v = c.match(/[\d.]+/g).slice(0, 3).map(n => n / 255).map(n => n <= .03928 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2] }, a = lum(getComputedStyle(e).color), b = lum(getComputedStyle(t).backgroundColor); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05) })) } });
    must(h.n === 3 && h.full && h.icon && h.low >= 4.5, `${x.id}: ${JSON.stringify(h)}`) }
  await page.evaluate(() => document.dispatchEvent(new Event('scroll', { bubbles: true }))); await settle(60); must(!(await tip()), 'a scroll puts it away'); await page.mouse.move(...(await page.locator('#pv [data-fw="S8"]').boundingBox().then(b => [b.x + 14, b.y + 14]))); await settle(80); must(await tip(), 'and a move on the same box brings it back');
  await page.keyboard.press('Escape'); must(!(await tip()), 'after Escape');
});
await step('UD659 by touch a grey box says its card and opens nothing; by the keyboard a lit one says it in focus (390, 1440)', async () => {
  await open(390, '#/filter/S1', 'light', { touch: true }); const u = page.url(), g = (await row()).find(x => !x.on); await page.locator(`#pv [data-fw="${g.id}"]`).tap({ force: true }); await settle(250); const c = await tip(); must(c?.inside && /Did not find/.test(c.text) && page.url() === u, JSON.stringify([c, page.url()]));
  await page.touchscreen.tap(12, 300); await settle(150); must(!(await tip()), 'a tap elsewhere puts it away');
  await open(1440, '#/filter/S1'); must((await row()).some(b => b.open), 'the first stock is in another filter too'); await page.locator('#pv [data-v="1Y"]').focus(); for (let k = 0; k < 6 && !(await tip()); k++) { await page.keyboard.press('Tab'); await settle(60) } const k = await tip(); must(k?.inside && await page.evaluate(() => !!document.activeElement.dataset.found), `the box in focus: ${JSON.stringify(k)}`);
});

console.log(done.join('\n'));
if (fails.length) { console.error(`\ncheck3: ${fails.length} failed\n` + fails.join('\n')); process.exitCode = 1 } else console.log(`\ncheck3: ${done.length} steps passed`);
await browser.close(); local?.srv.close();
