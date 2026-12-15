/* EXEC-RADAR-VIEW (user 2026-11-28, "go kerjakan semuanya di branch"; the artifact https://claude.ai/artifact/2q6RANeiRs1JYx9pJxwnpz
   version 12): the browser check of the Radar's new view, each step named by its item, on the fixture build (the saved
   Radar files of tests/fixture/data, outside Git) or on another server (CHECK_BASE). No beta, no login, no network but
   this machine.
   R-V1 the board is one row per filter; R-V2 Table | Cards, remembered; R-V3 the "N stocks" pill; Met; the day's chips
   box of 3 rows; the Today card's fixed height; the frozen head; the column-head sort; the chart's axes; the logo place.
   EXEC-UI-CONSISTENCY (the user 2026-12-12): the shared sort (T9: " ▼1" after the label, "Sorted by … · Clear sort"), the
   chart's legend above it toggling its series (decision 10), its C1 hover (crosshair, axis chips, .ctip) and C6 day
   (a click again or Esc gives the result date back), the preview chart's C1 chips, and rule 8 on both search fields.

   Usage: npm run build:fixture && node tests/look/view.mjs   (CHECK_BASE=<url of /radar-app/>, CHECK_ONLY=<regex>).
   Uses the preinstalled Playwright (PLAYWRIGHT_MODULE_DIR). */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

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
const browser = await playwright.chromium.launch();
const fails = [], done = [];
let ctx, page, errs = [];
async function open(w, route = '#/radar', theme = 'light', o = {}) {
  await ctx?.close();
  ctx = await browser.newContext({ viewport: { width: w >= 1000 ? w - 56 : w, height: w >= 1000 ? 900 : w === 390 ? 844 : 740 }, deviceScaleFactor: 1, ...(o.touch ? { hasTouch: true, isMobile: true } : {}) });
  await ctx.addInitScript(t => { try { localStorage.setItem('edge-auth-monitor-theme', t) } catch {} }, theme);
  page = await ctx.newPage(); errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) });
  page.on('pageerror', e => errs.push(e.message));
  await page.goto(BASE + (theme === 'dark' ? '?theme=dark' : '') + route, { waitUntil: 'load' });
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

/* ---------- R-V1, R-V3: the board ---------- */
for (const w of [1440, 1152, 390, 360]) for (const theme of ['light', 'dark']) await step(`R-V1 R-V3 the board: a row per filter, cards side by side, the "N stocks" pill (${w} ${theme})`, async () => {
  await open(w, '#/radar', theme);
  const m = await page.evaluate(() => [...document.querySelectorAll('#kb > .kc')].map(k => {
    // option 10 (the user 2026-11-29): the cards two to a column; the columns side by side on one line
    const h = k.querySelector('.kh').getBoundingClientRect(), l = k.querySelector('.kl'), lb = l.getBoundingClientRect(), cards = [...l.querySelectorAll('.ki')], cols = [...l.querySelectorAll('.kcol')];
    const tops = new Set(cols.map(c => Math.round(c.getBoundingClientRect().top))), pill = k.querySelector('.cpill');
    const hb = k.querySelector('.kh b').getBoundingClientRect(), t0 = cols.map(c => Math.round(c.firstElementChild.querySelector('.kn').getBoundingClientRect().top - c.getBoundingClientRect().top));
    const full = cards.every(c => c.scrollWidth <= c.clientWidth + 1 && c.scrollHeight <= c.clientHeight + 1) && cols.every((c, i) => c.children.length === (i < cols.length - 1 || cards.length % 2 === 0 ? 2 : 1));
    return { id: k.querySelector('.kh b')?.textContent, full, left: hb.left - h.left < 30, tops: new Set(t0).size, side: innerWidth >= 721 ? h.right <= lb.left + 1 : h.bottom <= lb.top + 1, lines: tops.size, n: cards.length,
      pill: pill?.textContent || '', over: l.scrollWidth > l.clientWidth + 1, cue: l.classList.contains('xs-r'), zero: pill?.classList.contains('z') };
  }));
  must(m.length >= 7, `${m.length} filter rows`);
  for (const r of m) {
    must(r.side, `${r.id}: the head is not ${w >= 1000 ? 'left of' : 'above'} its cards`);
    must(r.n === 0 || r.lines === 1, `${r.id}: cards on ${r.lines} lines`);
    must(r.left, `${r.id}: the head's name is not at its left edge`);
    must(r.full, `${r.id}: a card's content cut, or a column without two cards (option 10)`);
    must(r.n === 0 || r.tops === 1, `${r.id}: the columns' first tickers at ${r.tops} different heights`);
    must(r.pill === `${r.n} stock${r.n === 1 ? '' : 's'}`, `${r.id}: pill "${r.pill}" for ${r.n} cards`);
    must(!!r.zero === (r.n === 0), `${r.id}: the pill's grey state`);
    must(!r.over || r.cue, `${r.id}: the row scrolls sideways with no cue`);
  }
  must(await sideways() <= 0, `the page scrolls sideways ${await sideways()} px`);
});
await step('R-V1 a row scrolled to its end shows the cue on its left only', async () => {
  await open(1440);
  const r = await page.evaluate(async () => { const l = [...document.querySelectorAll('#kb .kl')].find(x => x.scrollWidth > x.clientWidth + 1); if (!l) return null; l.scrollLeft = l.scrollWidth; await new Promise(f => setTimeout(f, 120)); return [l.classList.contains('xs-l'), l.classList.contains('xs-r')] });
  must(r === null || (r[0] && !r[1]), `cues ${JSON.stringify(r)}`);
});
await step('logo place on the board, the table, the cards and the preview (monogram without the Terminal\'s logo list)', async () => {
  await open(1440);
  const b = await page.evaluate(() => [document.querySelectorAll('#kb .ki').length, document.querySelectorAll('#kb .ki .slg').length]);
  must(b[0] > 0 && b[0] === b[1], `board ${b[1]} of ${b[0]}`);
  await open(1440, '#/filter/S1');
  const t = await page.evaluate(() => [document.querySelectorAll('#tb tbody tr[data-s]').length, document.querySelectorAll('#tb tbody tr[data-s] .slg').length, !!document.querySelector('#pv .card-h .slg')]);
  must(t[0] > 0 && t[0] === t[1] && t[2], `table ${t[1]} of ${t[0]}, preview ${t[2]}`);
});

/* ---------- R-V2: Table | Cards, remembered ---------- */
await step('R-V2 Table | Cards: the cards show the filter\'s first four figures; the choice is remembered', async () => {
  await open(1440, '#/filter/S1');
  must(await page.locator('[data-dview] [data-v=table]').getAttribute('aria-pressed') === 'true', 'the page did not open on Table');
  const heads = await page.$$eval('#tb thead th', x => x.map(t => t.dataset.k));
  await page.click('[data-dview] [data-v=cards]'); await settle();
  const c = await page.evaluate(() => { const cards = [...document.querySelectorAll('#cg .rc')]; return { n: cards.length, chips: cards.map(k => k.querySelectorAll('.chips .chip').length), first: [...cards[0].querySelectorAll('.chip span')].map(s => s.textContent), sel: cards.filter(k => k.classList.contains('on')).length } });
  must(c.n > 0 && c.chips.every(n => n === Math.min(4, heads.filter(k => /^o\d/.test(k)).length)), `chips per card ${[...new Set(c.chips)]}`);
  must(c.sel === 1, `selected cards: ${c.sel}`);     // its look: step R12
  await page.reload({ waitUntil: 'load' }); await page.waitForSelector('.ct-head'); await settle();
  must(await page.locator('[data-dview] [data-v=cards]').getAttribute('aria-pressed') === 'true', 'Cards not remembered after a reload');
  await page.click('[data-dview] [data-v=table]'); await settle();
  must(await page.locator('#tb').count() === 1, 'Table did not come back');
});
await step('R-V2 the pills\' text is in their middle (within 1 px)', async () => {
  await open(1440, '#/filter/S1'); await page.click('[data-dview] [data-v=cards]'); await settle();
  const off = await page.evaluate(() => { const r = document.createRange(), o = []; for (const c of document.querySelectorAll('.rc .chip')) { const cb = c.getBoundingClientRect(); for (const t of c.children) { r.selectNodeContents(t); const b = r.getBoundingClientRect(); o.push(Math.abs((b.top + b.bottom) / 2 - (cb.top + cb.bottom) / 2)) } } return Math.max(0, ...o) });
  must(off <= 1, `${off.toFixed(1)} px off`);
});

/* ---------- Met ---------- */
await step('Met: All = Fully met + Partly met, each shows only its rows', async () => {
  await open(1440, '#/filter/S1');
  const n = await page.$$eval('[data-dmet] button .mn', x => x.map(s => +s.textContent));
  must(n[0] === n[1] + n[2], `All ${n[0]} ≠ ${n[1]} + ${n[2]}`);
  const rows = async v => { await page.click(`[data-dmet] [data-v=${v}]`); await settle(); return page.evaluate(() => [document.querySelectorAll('#tb tbody tr[data-s]:not(.nm)').length, document.querySelectorAll('#tb tbody tr.nm').length]) };
  const f = await rows('full'), p = await rows('part'), a = await rows('all');
  must(f[0] === n[1] && f[1] === 0 && p[0] === 0 && p[1] === n[2] && a[0] + a[1] === n[0], `full ${f} part ${p} all ${a}`);
});

/* ---------- the column-head sort ---------- */
await step('sort (T9, multiple): click sorts by the measure, again reverses, a third time removes; ▼1 ▼2 marks; Ranked by … · Clear sort', async () => {
  await open(1440, '#/filter/S1');
  const vals = k => page.evaluate(k => { const ths = [...document.querySelectorAll('#tb thead th')], i = ths.findIndex(t => t.dataset.k === k); return [...document.querySelectorAll('#tb tbody tr[data-s]:not(.nm)')].map(r => r.children[i].textContent.trim()) }, k);
  const n = s => s === '—' ? null : parseFloat(s.replace(/−/g, '-').replace(/[^0-9.-]/g, ''));
  must(!(await page.locator('#tb th .sk').count()), 'an unsorted head shows a mark');
  await page.click('#tb th[data-k=o1]'); await settle();
  let v = (await vals('o1')).map(n).filter(x => x != null);
  must(v.every((x, i) => !i || v[i - 1] >= x), `not descending: ${v.slice(0, 6)}`);
  const one = await page.evaluate(() => [document.querySelector('#tb th[data-k=o1] .sk')?.textContent, document.querySelector('#tb th[data-k=o1]').getAttribute('aria-sort'), document.querySelector('.ct-head .mss')?.textContent.trim(), getComputedStyle(document.querySelector('#tb th[data-k=o1]')).cursor]);
  must(one[0] === ' ▼' && one[1] === 'descending' && one[2] === 'Clear sort' && one[3] === 'pointer', `one key (T9: Clear sort alone) ${JSON.stringify(one)}`);
  await page.click('#tb th[data-k=o1]'); await settle();
  v = (await vals('o1')).map(n).filter(x => x != null);
  must(v.every((x, i) => !i || v[i - 1] <= x), `not ascending: ${v.slice(0, 6)}`);
  await page.click('#tb th[data-k=o3]'); await settle();
  const two = await page.evaluate(() => [document.querySelector('#tb th[data-k=o1] .sk')?.textContent, document.querySelector('#tb th[data-k=o3] .sk')?.textContent, document.querySelector('.ct-head .mss')?.textContent.trim()]);
  must(two[0] === ' ▲1' && two[1] === ' ▼2' && /^Ranked by .+ ↑ \+ .+ ↓ · Clear sort$/.test(two[2]), `levels ${JSON.stringify(two)}`);
  await page.click('#tb th[data-k=o1]'); await settle();
  must(!(await page.locator('#tb th[data-k=o1] .sk').count()), 'a third click did not remove the level');
  must((await page.locator('.ct-head .mss').textContent()).trim() === 'Clear sort', 'one key left: the line should read Clear sort alone (T9)');
  await page.click('.ct-head .mss .rsr'); await settle();
  must(!(await page.locator('#tb th .sk').count()) && !(await page.locator('.ct-head .mss').count()), 'Clear sort left a level');
});

/* ---------- the frozen head ---------- */
for (const w of [1440, 1152, 390]) await step(`the frozen head: the head, its conditions and the column heads at the top once the charts are gone (${w})`, async () => {
  await open(w, '#/filter/S1');
  const m0 = await page.evaluate(() => ({ stuck: document.querySelector('.ct-head').classList.contains('stuck'), conds: !!document.querySelector('.ct-head .conds') }));
  must(!m0.stuck && m0.conds, `at the top: ${JSON.stringify(m0)}`);
  await page.evaluate(() => { document.querySelector('#view').scrollTop = 2400 }); await settle();
  const m = await page.evaluate(() => {
    const v = document.querySelector('#view').getBoundingClientRect().top, ch = document.querySelector('.ct-head'), box = ch.querySelector('.sth');
    const real = [...document.querySelectorAll('#tb thead th')].map(t => Math.round(t.getBoundingClientRect().width)), copy = [...box.querySelectorAll('th')].map(t => Math.round(t.getBoundingClientRect().width));
    const card = document.querySelector('.ct').getBoundingClientRect(), bb = box.getBoundingClientRect();
    return { top: Math.round(ch.getBoundingClientRect().top - v), stuck: ch.classList.contains('stuck'), shown: getComputedStyle(box).display !== 'none', same: real.join() === copy.join(), edges: [Math.round(bb.left - card.left), Math.round(card.right - bb.right)] };
  });
  // EXEC-TERMINAL-REFINE R11: stuck, the head stands the page's top padding below the page's top (the room), level with the
  // preview card where it stands beside it; the room and the corners beside the head's rounded top are the head's own paint
  // (a point there hits the head, never a row scrolling under it)
  const rm = await page.evaluate(() => { const v = document.querySelector('#view'), vb = v.getBoundingClientRect(), room = parseFloat(getComputedStyle(v).paddingTop) || 0, ch = document.querySelector('.ct-head'), hb = ch.getBoundingClientRect(), card = document.querySelector('.ct').getBoundingClientRect(), pv = document.querySelector('.pv')?.getBoundingClientRect();
    const hit = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && (e === ch) };
    const pts = [[card.left + card.width / 2, vb.top + room / 2], [card.left + 1.5, vb.top + room / 2], [card.right - 1.5, vb.top + room - 1], [card.left + 1.5, hb.top + 2.5], [card.right - 1.5, hb.top + 2.5], [card.left + 0.5, vb.top + 1]];
    return { room, top: Math.round(hb.top - vb.top), beside: !!pv && pv.left > card.right, pvTop: pv ? Math.round(pv.top - vb.top) : null, masked: pts.map(([x, y]) => hit(x, y)) } });
  must(m.stuck && m.shown && Math.abs(rm.top - rm.room) <= 1, `head ${JSON.stringify({ ...m, ...rm })}`);
  must(rm.masked.every(Boolean), `a row shows in the room above the stuck head or beside its corners: ${JSON.stringify(rm.masked)}`);
  if (rm.beside) must(Math.abs(rm.pvTop - rm.top) <= 1, `the stuck head (${rm.top}) and the preview card (${rm.pvTop}) are not level`);
  must(m.same, 'the copied column heads differ from the table\'s widths');
  must(m.edges.every(e => e >= 0 && e <= 2), `the column heads do not span the card: ${m.edges}`);
  await page.click('.ct-head .sth th[data-k=d1]'); await settle();
  must(await page.locator('#tb th[data-k=d1] .sk').count() === 1, 'a click on the frozen column head did not sort');
});

/* ---------- EXEC-TERMINAL-REFINE R12 (the user 2026-12-15: "Cards juga selected state jangan ada border hitam, cukup shadow pop
   up"): the selected candidate card is the Terminal's selected state: no ring, its border line gone, the soft shadow ---------- */
for (const theme of ['light', 'dark']) await step(`R12 the selected card: no black ring, its border gone, a soft shadow; under the pointer too (${theme})`, async () => {
  await open(1440, '#/filter/S1', theme);
  await page.click('[data-dview] [data-v=cards]'); await settle();
  const look = () => page.evaluate(() => { const on = document.querySelector('#cg .rc.on'), off = document.querySelector('#cg .rc:not(.on)'); if (!on || !off) return null;
    const a = getComputedStyle(on), b = getComputedStyle(off), alpha = c => { const m = c.match(/[\d.]+/g) || []; return m.length > 3 ? +m[3] : 1 };
    return { shadow: a.boxShadow, borderAlpha: alpha(a.borderTopColor), outline: a.outlineStyle, offShadow: b.boxShadow, offBorderAlpha: alpha(b.borderTopColor) } });
  const chk = (r, where) => { must(r, `no selected card (${where})`);
    must(!/inset/.test(r.shadow) && r.shadow !== 'none' && /px \d+px -?\d+px/.test(r.shadow), `${where}: the selected card's shadow is "${r.shadow}" (a ring, or none)`);
    must(r.borderAlpha === 0 && r.outline === 'none', `${where}: the selected card keeps a border line or an outline (${JSON.stringify(r)})`);
    must(r.offShadow === 'none' && r.offBorderAlpha > 0, `${where}: an unselected card changed (${JSON.stringify(r)})`) };
  chk(await look(), 'at rest');
  await page.hover('#cg .rc.on'); await settle(150);
  chk(await look(), 'under the pointer');
  await page.click('[data-dview] [data-v=table]'); await settle();
});

/* ---------- the day's chips box and the Today card ---------- */
await step('the Today card keeps one height on every date; its chips box is 3 rows and scrolls', async () => {
  await open(1440, '#/filter/S1');
  const hs = [];
  for (const i of [0, 1, 30, 60, 100]) {
    await page.evaluate(i => { const r = document.querySelectorAll('#h60 .hb'); r[r.length - 1 - i]?.dispatchEvent(new MouseEvent('click', { bubbles: true })) }, i); await settle(250);
    hs.push(await page.evaluate(() => [Math.round(document.querySelector('#tdy').getBoundingClientRect().height), Math.round(document.querySelector('.dchips').getBoundingClientRect().height), getComputedStyle(document.querySelector('.dchips')).overflowY]));
  }
  must(new Set(hs.map(h => h[0])).size === 1, `Today heights ${hs.map(h => h[0])}`);
  must(hs.every(h => h[1] === 78 && /auto|scroll/.test(h[2])), `chips boxes ${JSON.stringify(hs)}`);
});

/* ---------- the chart's axes ---------- */
await step('the chart: IHSG on the left axis, the stocks found on the right', async () => {
  await open(1440, '#/filter/S1');
  const m = await page.evaluate(() => { const svg = document.querySelector('#h60 svg'), W = +svg.getAttribute('width'); const t = [...svg.querySelectorAll('text')].map(x => ({ x: +x.getAttribute('x'), v: x.textContent })); const big = t.filter(x => /\d,\d{3}/.test(x.v)), small = t.filter(x => /^\d{1,2}$/.test(x.v)); return { big: big.every(x => x.x < W / 2), small: small.every(x => x.x > W / 2), nb: big.length, ns: small.length, lg: document.querySelector('#h60lg').textContent } });
  must(m.nb > 0 && m.ns > 0 && m.big && m.small, JSON.stringify(m));
  must(/Stocks found \(right\)/.test(m.lg) && /IHSG \(left\)/.test(m.lg), `legend: ${m.lg}`);
});

/* ---------- EXEC-UI-CONSISTENCY: the chart's legend, hover and day; the fields' focus ---------- */
await step('decision 10: the legend sits above the chart, a click hides or shows a series (the last one stays), only the chart is drawn again', async () => {
  await open(1440, '#/filter/S1');
  const pos = await page.evaluate(() => { const l = document.querySelector('#h60lg .xlg').getBoundingClientRect(), c = document.querySelector('#h60 svg').getBoundingClientRect(); return l.bottom <= c.top + 1 });
  must(pos, 'the legend is not above the chart');
  const tb = await page.evaluate(() => (window.__tb = document.querySelector('#tb'), true));
  await page.click('#h60lg .xlg-i[data-k="ihsg"]'); await settle(200);
  let r = await page.evaluate(() => ({ line: !!document.querySelector('#h60 polyline'), yl: document.querySelectorAll('#h60 text[data-ax="yl"]').length, off: document.querySelector('#h60lg .xlg-i[data-k="ihsg"]').getAttribute('aria-pressed'), same: window.__tb === document.querySelector('#tb') }));
  must(tb && !r.line && !r.yl && r.off === 'false' && r.same, `IHSG off: ${JSON.stringify(r)}`);
  await page.click('#h60lg .xlg-i[data-k="n"]'); await settle(200);
  r = await page.evaluate(() => [...document.querySelectorAll('#h60lg .xlg-i')].map(b => b.getAttribute('aria-pressed')).join());
  must(r === 'true,false', `the last shown series was hidden: ${r}`);
  await page.click('#h60lg .xlg-i[data-k="ihsg"]'); await page.click('#h60lg .xlg-i[data-k="n"]'); await settle(200);
  r = await page.evaluate(() => ({ line: !!document.querySelector('#h60 polyline'), bars: document.querySelectorAll('#h60 svg > rect:not(.hb)').length }));
  must(r.line && r.bars === 0, `bars off: ${JSON.stringify(r)}`);
});
for (const theme of ['light', 'dark']) await step(`C1 C6: the chart's crosshair, axis chips and read-out; a click selects a day, again or Esc gives the result date back (${theme})`, async () => {
  await open(1440, '#/filter/S1', theme);
  const b = await page.locator('#h60 svg').boundingBox();
  await page.mouse.move(b.x + b.width * 0.4, b.y + b.height * 0.4); await settle(150);
  const h = await page.evaluate(() => { const t = document.querySelector('#h60 .ctip'), L = [...document.querySelectorAll('#h60 .axh line')];
    return { tip: !t.hidden && t.classList.contains('ctip'), rows: t.querySelectorAll('.r').length, chips: [...document.querySelectorAll('#h60 .axh text')].map(x => x.textContent), dash: L.map(l => l.getAttribute('stroke-dasharray')).join(), title: document.querySelectorAll('#h60 title').length } });
  must(h.tip && h.rows === 2 && h.chips.length === 3 && h.dash === '3 3,3 3' && !h.title, `hover ${JSON.stringify(h)}`);
  await page.mouse.move(b.x + b.width / 2, b.y - 30); await settle(100);
  must(await page.evaluate(() => document.querySelector('#h60 .ctip').hidden && !document.querySelectorAll('#h60 .axh *').length), 'the hover stays drawn off the chart');
  const day = () => page.evaluate(() => [document.querySelector('#h60 .hb.on')?.dataset.i, document.querySelectorAll('#h60 .hb').length - 1, document.querySelector('#dayp .dh b')?.textContent || '']);
  await page.mouse.click(b.x + b.width * 0.5, b.y + b.height * 0.5); await settle(250);
  let d = await day(); must(d[0] !== String(d[1]) && !/result date/.test(d[2]), `the click did not select a day: ${d}`);
  await page.mouse.click(b.x + b.width * 0.5, b.y + b.height * 0.5); await settle(250);
  d = await day(); must(d[0] === String(d[1]) && /result date/.test(d[2]), `a click again kept the day: ${d}`);
  await page.mouse.click(b.x + b.width * 0.3, b.y + b.height * 0.5); await settle(250); await page.keyboard.press('Escape'); await settle(250);
  d = await day(); must(d[0] === String(d[1]) && /result date/.test(d[2]), `Esc kept the day: ${d}`);
  const pb = await page.locator('#pv .sec svg').boundingBox();
  await page.mouse.move(pb.x + pb.width * 0.7, pb.y + 40); await settle(150);
  const pc = await page.evaluate(() => [...document.querySelectorAll('#pv .axh text')].map(x => x.textContent));
  must(pc.length === 2 && /^\d{1,2} [A-Z][a-z]{2}$/.test(pc[1]), `preview chips ${pc}`);
});
for (const [route, sel] of [['#/radar', '#rq'], ['#/filter/S1', '#cq']]) for (const how of ['click', 'Tab']) await step(`rule 8: ${sel} focused by ${how}: its box takes the soft shadow, no line, no ring; the field inside draws nothing`, async () => {
  await open(1440, route);
  if (how === 'click') await page.click(sel);
  else { await page.evaluate(s => { const all = [...document.querySelectorAll('button,input,[tabindex="0"]')].filter(e => e.offsetParent !== null && e.tabIndex >= 0); all[all.indexOf(document.querySelector(s)) - 1].focus() }, sel); await page.keyboard.press('Tab') }
  await settle(200);
  const f = await page.evaluate(s => { const i = document.querySelector(s), w = i.closest('.srch'), c = x => getComputedStyle(x);
    return { on: document.activeElement === i, wb: c(w).borderTopColor, ws: c(w).boxShadow, wo: c(w).outlineStyle, ib: c(i).borderTopWidth, is: c(i).boxShadow, io: c(i).outlineStyle } }, sel);
  must(f.on && /rgba\(0, 0, 0, 0\)|transparent/.test(f.wb) && f.ws !== 'none' && !/0px 0px 0px [1-9]/.test(f.ws) && f.wo === 'none' && f.ib === '0px' && f.is === 'none' && f.io === 'none', JSON.stringify(f));
});

/* ---------- touch words and the touch areas of the new controls ---------- */
await step('a touch screen: the new controls take their tap areas; no page sideways scroll (390)', async () => {
  await open(390, '#/filter/S1', 'light', { touch: true });
  must(await sideways() <= 0, `the page scrolls sideways ${await sideways()} px`);
  const h = await page.evaluate(() => [...document.querySelectorAll('[data-dview] button, [data-dmet] button')].map(b => { const s = getComputedStyle(b, '::after'); return s.content !== 'none' ? Math.round(parseFloat(s.height) || b.getBoundingClientRect().height) : Math.round(b.getBoundingClientRect().height) }));
  must(h.every(x => x >= 30), `tap heights ${h}`);
});

console.log(done.join('\n'));
if (fails.length) { console.error(`\nview: ${fails.length} failed\n` + fails.join('\n')); process.exitCode = 1 } else console.log(`\nview: ${done.length} steps passed`);
await browser.close(); local?.srv.close();
