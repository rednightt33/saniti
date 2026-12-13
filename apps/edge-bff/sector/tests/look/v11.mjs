/* EXEC-SECTOR-ANALYSIS V11-V13 (the user 2026-11-28, register UD83-UD85 in EXEC.md: "1A, 2A (Δ tetap 1W), 3B"): the
   browser check of the three items on the fixture build (made-up files) or on another server (CHECK_BASE, e.g. the
   published files of a date served locally). No beta, no login, no network but this machine.

   V11 a Custom choice in the period switch of Relative return (Window), Stretched pairs (Rank by) and Advancers and
       decliners (Period): the popover opens from it, and once a range is applied the choice is on, the card shows its
       figures over that range and prints the range as the popover did; in their windows too. Advancers and decliners
       waits for the eleven stock files with its loading state and no half count (?slowStocks on the fixture).
   V12 the Breadth heatmap table: no "Up <range>" column until a range is picked with its "Custom…" control; then the
       column right after "Up 1M", a heat cell per row in the seven steps, its count in Stock count mode, removed by ×;
       its cells wait ("…") while the stock files load.
   V13 every IHSG / market row of the page drawn as an unhovered row (no grey band) in light and dark: the Breadth table's
       IHSG (all), the Advancers line, the windows' market rows; bold kept.
   Every step: no sideways page scroll, nothing cut at a card's edge; widths 1440 and 1152 px (the shell's frame: 56 px
   narrower), 390 and 360 px; the new controls' touch areas do not overlap on a touch screen.

   Usage: npm run build:fixture && node tests/look/v11.mjs   (CHECK_BASE=<url of /sector-app/> checks another server,
   CHECK_ONLY=<regex> runs the steps whose name matches, SHOTS=<folder> saves a screenshot of each card checked). Uses the
   preinstalled Playwright (PLAYWRIGHT_MODULE_DIR). */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url)), app = join(here, '..', '..');
const playwright = (() => {
  for (const f of [process.env.PLAYWRIGHT_MODULE_DIR, '/opt/node-tools/node_modules', import.meta.url].filter(Boolean)) {
    try { return createRequire(f.startsWith('file:') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ }
  }
  throw new Error('v11: playwright not found (set PLAYWRIGHT_MODULE_DIR)');
})();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
function serve() {
  const dist = join(app, 'dist-fixture'), fonts = join(app, '..', 'static', 'fonts');
  if (!existsSync(join(dist, 'index.html'))) throw new Error('v11: run `npm run build:fixture` first');
  return new Promise(ok => {
    const srv = createServer((req, res) => {
      const p = new URL(req.url, 'http://x').pathname, send = (c, t, b) => { res.writeHead(c, { 'content-type': t }); res.end(b) };
      if (p.startsWith('/fonts/')) { const f = join(fonts, p.slice(7)); return existsSync(f) ? send(200, TYPES[extname(f)] || 'text/css', readFileSync(f)) : send(404, 'text/plain', '') }
      if (p.startsWith('/favicon')) return send(200, 'image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg"/>');
      if (p.startsWith('/sector-app/')) { let f = join(dist, p.slice(12) || 'index.html'); if (!existsSync(f) || f.endsWith('/')) f = join(dist, 'index.html'); return send(200, TYPES[extname(f)] || 'application/octet-stream', readFileSync(f)) }
      send(404, 'text/plain', '');
    }).listen(0, () => ok({ srv, base: `http://localhost:${srv.address().port}/sector-app/` }));
  });
}
const local = process.env.CHECK_BASE ? null : await serve(), BASE = process.env.CHECK_BASE || local.base, FIXTURE = !process.env.CHECK_BASE;
const ONLY = process.env.CHECK_ONLY ? new RegExp(process.env.CHECK_ONLY) : null, SHOTS = process.env.SHOTS || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const browser = await playwright.chromium.launch();
const fails = [], done = [];
let ctx, page, errs = [];
const WIDTHS = [1440, 1152, 390, 360];
async function open(w, theme = 'light', o = {}) {
  await ctx?.close();
  ctx = await browser.newContext({ viewport: { width: w >= 1000 ? w - 56 : w, height: w >= 1000 ? (w === 1440 ? 900 : 800) : w === 390 ? 844 : 740 }, deviceScaleFactor: 1, ...(o.touch ? { hasTouch: true, isMobile: true } : {}) });
  await ctx.addInitScript(t => { try { localStorage.setItem('edge-auth-monitor-theme', t) } catch {} }, theme);
  page = await ctx.newPage(); errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) });
  page.on('pageerror', e => errs.push(e.message));
  const q = [theme === 'dark' ? 'theme=dark' : '', o.query || ''].filter(Boolean).join('&');
  await page.goto(BASE + (q ? '?' + q : ''), { waitUntil: 'load' });
  await page.waitForSelector('body[data-ready="1"]', { timeout: 15000 }); await page.evaluate(() => document.fonts.ready);
}
const step = async (name, fn) => {
  if (ONLY && !ONLY.test(name)) return;
  try { await fn(); if (errs.length) throw new Error('console: ' + errs.join(' | ')); done.push(`ok   ${name}`) } catch (e) { fails.push(`${name}: ${e.message.split('\n')[0]}`); done.push(`FAIL ${name}`) }
};
const must = (ok, msg) => { if (!ok) throw new Error(msg) };
const tab = async t => { await page.click(`#tabs [data-t="${t}"]`); await page.waitForTimeout(450) };
const settle = (ms = 400) => page.waitForTimeout(ms);
const sp = t => String(t || '').replace(/ /g, ' ').trim();
const shot = async name => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`) }) };
const iso = (d, k) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10) };
/** opens the Custom popover from `btn`, types a range ending `end` days before its last date and `len` days long, applies
    it; returns what the popover printed for it ("3 Sep – 26 Nov · 60 sessions") */
async function pickRange(btn, end = 9, len = 60) {
  await page.locator(btn).first().click(); await settle(250);
  must(await page.locator('.sx-rpop').isVisible(), `${btn}: no Custom popover`);
  const max = await page.locator('.sx-rpop [data-r=b]').getAttribute('max'), b = iso(max, -end), a = iso(b, -len);
  await page.fill('.sx-rpop [data-r=a]', a); await page.locator('.sx-rpop [data-r=a]').dispatchEvent('input');
  await page.fill('.sx-rpop [data-r=b]', b); await page.locator('.sx-rpop [data-r=b]').dispatchEvent('input');
  const msg = sp(await page.locator('.sx-rpop .rp-n').textContent());
  must(!(await page.locator('.sx-rpop [data-r=apply]').isDisabled()), `${btn}: the range ${a} – ${b} is refused: ${msg}`);
  await page.click('.sx-rpop [data-r=apply]'); await settle(600);
  return msg;
}
/** the card has nothing past its edges and the page does not scroll sideways */
const frame = sel => page.evaluate(sel => {
  const out = [], el = document.querySelector(sel), b = el.getBoundingClientRect();
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push('the page scrolls sideways');
  if (el.scrollWidth > el.clientWidth + 1) out.push(`${sel} is ${el.scrollWidth - el.clientWidth} px wider than its box`);
  // a card of the grid has a fixed height and clips: its legend must end inside it (the Period switch's fourth choice
  // wrapped the Advancers card's header to one more line and cut its legend by 22 px at 1440)
  if (el.scrollHeight > el.clientHeight + 1) out.push(`${sel}: ${el.scrollHeight - el.clientHeight} px cut at its bottom`);
  for (const x of el.querySelectorAll('.card-h *, .lgd > *, .pmbar *')) { const r = x.getBoundingClientRect(); if (r.width && (r.right > b.right + 1 || r.left < b.left - 1)) out.push(`"${x.textContent.trim().slice(0, 24)}" past the card's edge`) }
  return out;
}, sel);
const legendEnd = card => page.evaluate(c => { const s = [...document.querySelectorAll(`${c} > .lgd > span`)]; return (s[s.length - 1]?.textContent || '').replace(/ /g, ' ').trim() }, card);
const segOn = (card, seg) => page.evaluate(([c, s]) => document.querySelector(`${c} [data-seg="${s}"] button.on`)?.dataset.v, [card, seg]);

/* ---------- V11: Custom on the three cards ---------- */
const CARDS = [
  { id: 'rsA', tab: 'rs', seg: 'n', figures: async root => page.evaluate(r => [...document.querySelectorAll(`${r} .dvb > .r`)].map(x => x.querySelector('b').textContent), root), ok: v => v.length >= 11 && v.every(x => /\d/.test(x)) },
  { id: 'pmS', tab: 'pm', seg: 'h', figures: async root => page.evaluate(r => { const h = [...document.querySelectorAll(`${r} thead th`)].map(x => x.textContent.replace(/[↑↓▲▼\d]+$/, '').trim()), c = h.indexOf('Custom'); return { h, v: [...document.querySelectorAll(`${r} tbody tr`)].map(t => t.children[c]?.textContent || '') } }, root), ok: v => v.h.at(-1) === 'Custom' && v.v.length >= 7 && v.v.every(x => /\d/.test(x)) && v.v.map(x => Math.abs(parseFloat(x.replace('−', '-')))).every((x, i, a) => !i || a[i - 1] + 1e-9 >= x) },
  { id: 'brN', tab: 'br', seg: 'h', figures: async root => page.evaluate(r => [...document.querySelectorAll(`${r} .adr > div`)].map(x => x.querySelector('.val').textContent), root), ok: v => v.length >= 12 && v.every(x => /^\d+\/\d+$/.test(x)) },
];
for (const w of WIDTHS) for (const theme of w === 1440 ? ['light', 'dark'] : ['light']) await step(`V11 Custom on Relative return, Stretched pairs, Advancers and decliners: on, its figures, its range (${w} ${theme})`, async () => {
  await open(w, theme); const bad = [];
  for (const k of CARDS) {
    await tab(k.tab);
    const root = `[data-slot=${k.id}]`;
    must(await page.locator(`${root} [data-seg="${k.seg}"] [data-v=C]`).count() === 1, `${k.id}: no Custom choice`);
    bad.push(...(await frame(root)).map(x => `${k.id} before a range: ${x}`));
    const msg = await pickRange(`${root} [data-seg="${k.seg}"] [data-v=C]`);
    await page.mouse.move(2, 2); await settle(200);
    if (await segOn(root, k.seg) !== 'C') bad.push(`${k.id}: Custom is not on`);
    const v = await k.figures(root);
    if (!k.ok(v)) bad.push(`${k.id}: figures ${JSON.stringify(v).slice(0, 160)}`);
    // Relative return and Advancers print the range as the popover did; Stretched pairs keeps its one-line legend (the
    // range is in its subtitle and its column's hint) so its top 7 pairs stay in view (check 1 RP-4)
    const end = await legendEnd(root);
    if (k.id !== 'pmS' && end !== msg) bad.push(`${k.id}: the card prints "${end}", the popover "${msg}"`);
    if (k.id === 'pmS' && w >= 1000) {
      const r = await page.evaluate(r => { const x = document.querySelector(`${r} .tbl-wrap`), b = x.getBoundingClientRect().bottom; return [...x.querySelectorAll('tbody tr')].filter(t => t.getBoundingClientRect().bottom > b + 1).length }, root);
      if (r) bad.push(`pmS: ${r} of the top 7 rows below the table's edge`);
    }
    const sub = sp(await page.locator(`${root} .ttl-s`).textContent());
    if (!sub.includes(msg.split(' · ')[0])) bad.push(`${k.id}: the subtitle "${sub}" does not name ${msg.split(' · ')[0]}`);
    bad.push(...(await frame(root)).map(x => `${k.id}: ${x}`));
    // on a wide screen the Stretched pairs table shows its ranking column whole, without a sideways scroll (on a phone
    // its four spreads scroll under the cue, as its three did)
    if (w >= 1000 && k.id === 'pmS') { const o = await page.evaluate(r => { const x = document.querySelector(`${r} .tbl-wrap`); return x.scrollWidth - x.clientWidth }, root); if (o > 1) bad.push(`pmS: the table scrolls ${o} px sideways`) }
    await page.locator(root).scrollIntoViewIfNeeded(); await shot(`v11-${k.id}-${w}-${theme}`);
    // a fixed period again: Custom off, the fixed period on
    await page.locator(`${root} [data-seg="${k.seg}"] button`).first().click(); await settle();
    if (await segOn(root, k.seg) === 'C') bad.push(`${k.id}: a fixed period did not turn Custom off`);
  }
  must(!bad.length, bad.join(' | '));
});
for (const w of [1440, 390]) await step(`V11 the windows of the three cards follow their Custom range (${w})`, async () => {
  await open(w); const bad = [];
  await tab('rs'); await pickRange('[data-slot=rsA] [data-seg=n] [data-v=C]');
  await page.locator('[data-card=rsA] .fwx').first().click(); await settle(700);
  let h = await page.$$eval('.swin .fw-tb thead th', t => t.map(x => x.textContent.replace(/[↑↓▲▼\d]+$/, '').trim()));
  if (!h.includes('Custom') || h.at(-1) !== 'Rank Custom') bad.push(`rsA window: ${h}`);
  if (await page.locator('.swin [data-seg=n] button.on[data-v=C]').count() !== 1) bad.push('rsA window: Custom not on');
  await page.keyboard.press('Escape'); await settle(250);
  await tab('pm'); await pickRange('[data-slot=pmS] [data-seg=h] [data-v=C]');
  await page.locator('[data-card=pmS] .fwx').first().click(); await settle(700);
  h = await page.$$eval('.swin .fw-tb thead th', t => t.map(x => x.textContent.replace(/[↑↓▲▼\d]+$/, '').trim()));
  const hl = await page.$$eval('.swin .fw-tb thead th.hc', t => t.map(x => x.textContent.replace(/[↑↓▲▼\d]+$/, '').trim()));
  if (JSON.stringify(h) !== JSON.stringify(['Pair', 'Spread 1D', 'Spread 3D', 'Spread 1W', 'Spread 2W', 'Spread 1M', 'Spread 3M', 'Spread Custom']) || JSON.stringify(hl) !== '["Spread Custom"]') bad.push(`pmS window: ${h} / marked ${hl}`);
  await page.keyboard.press('Escape'); await settle(250);
  await tab('br'); const msg = await pickRange('[data-slot=brN] [data-seg=h] [data-v=C]');
  await page.locator('[data-card=brN] .fwx').first().click(); await settle(900);
  const t = sp(await page.locator('.swin .fw-dt b').first().textContent()), rows = await page.locator('.swin .fw-tb tbody tr[data-i], .swin .fw-tb tbody tr:not(.fw-qn)').count();
  if (!t.includes(msg.split(' · ')[0]) || rows < 10) bad.push(`brN window: "${t}", ${rows} rows`);
  h = await page.$$eval('.swin .fw-tb thead th', t => t.map(x => x.textContent.replace(/[↑↓▲▼]\d*$/, '').replace(/\u00a0/g, ' ').trim()));
  if (!h.includes(`Change ${msg.split(' · ')[0]}`)) bad.push(`brN window headers ${h}`);
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) bad.push('the page scrolls sideways');
  await shot(`v11-brN-window-${w}`);
  must(!bad.length, bad.join(' | '));
});
if (FIXTURE) await step('V11 Advancers and decliners waits for the eleven stock files: its loading state, never a half count', async () => {
  await open(1440, 'light', { query: 'slowStocks=1500' }); await tab('br');
  await page.locator('[data-slot=brN] [data-seg=h] [data-v=C]').click(); await settle(250);
  const max = await page.locator('.sx-rpop [data-r=b]').getAttribute('max');
  await page.fill('.sx-rpop [data-r=a]', iso(max, -70)); await page.locator('.sx-rpop [data-r=a]').dispatchEvent('input');
  await page.click('.sx-rpop [data-r=apply]'); await settle(150);
  const m = await page.evaluate(() => ({ wait: document.querySelector('[data-slot=brN] .adw[role=status]')?.textContent || '', rows: document.querySelectorAll('[data-slot=brN] .adr > div').length }));
  must(/Loading the daily closes/.test(m.wait) && m.rows === 0, `while loading: ${JSON.stringify(m)}`);
  await shot('v11-brN-loading');
  await settle(2200);
  must(await page.locator('[data-slot=brN] .adr > div').count() >= 12 && !(await page.locator('[data-slot=brN] .adw').count()), 'the counts did not come once the files were in');
});

/* ---------- V12: the "Up <range>" column ---------- */
const STEPVARS = ['--red-600', '--red-500', '--red-300', '--sx-flat', '--green-300', '--green-500', '--green-600'];
const painted = vars => page.evaluate(v => v.map(x => { const d = document.createElement('i'); d.style.background = `var(${x})`; document.body.appendChild(d); const c = getComputedStyle(d).backgroundColor; d.remove(); return c }), vars);
/** a header of a range ("Up 25 Aug – 17 Nov"), not of a fixed period ("Up 1D") */
const RANGE = /^Up \d+ [A-Z][a-z]{2}/;
const heads = () => page.$$eval('[data-slot=brT] thead th', t => t.map(x => x.textContent.replace(/[↑↓▲▼]\d*$/, '').replace(/ /g, ' ').trim()));
for (const w of WIDTHS) for (const theme of w === 1440 ? ['light', 'dark'] : ['light']) await step(`V12 the Breadth heatmap table's Up <range> column: none until picked, after Up 1M, heat cells, count, removed (${w} ${theme})`, async () => {
  await open(w, theme); await tab('br'); const bad = [], steps = new Set(await painted(STEPVARS)), root = '[data-slot=brT]';
  if ((await heads()).some(h => RANGE.test(h)) || await page.locator(`${root} th[data-k=uC]`).count()) bad.push('a range column before a range is picked');
  if (sp(await page.locator(`${root} [data-ur]`).textContent()) !== 'Custom…') bad.push('no "Custom…" control');
  const msg = await pickRange(`${root} [data-ur]`), label = msg.split(' · ')[0];
  await page.mouse.move(2, 2); await settle(200);
  const h = await heads(), i = h.indexOf(`Up ${label}`);
  if (i < 0 || h[i - 1] !== 'Up 1M') bad.push(`headers ${h.join(' | ')}`);
  if (!h.includes('Δ EMA50 1W')) bad.push('Δ EMA50 is not 1W');
  const cells = await page.evaluate(i => [...document.querySelectorAll('[data-slot=brT] tbody tr')].map(r => { const c = r.children[i]; return [c.textContent.trim(), getComputedStyle(c).backgroundColor, c.dataset.tip || ''] }), i);
  if (cells.length < 12) bad.push(`${cells.length} rows`);
  for (const [t, bg, tip] of cells) { if (!/^\d+%$/.test(t)) bad.push(`cell "${t}"`); else if (!steps.has(bg)) bad.push(`cell "${t}" ${bg}`); if (!/stocks ·/.test(tip)) bad.push(`cell "${t}" without its count`) }
  if (sp(await page.locator(`${root} [data-ur]`).textContent()) !== label) bad.push('the control does not show the range');
  // no head or cell cut by its narrower column ("EMA200" is one word), and the names keep the text's colour
  const cut = await page.evaluate(() => { const ink = getComputedStyle(document.querySelector('[data-slot=brT] .h3t')).color; return { cut: [...document.querySelectorAll('[data-slot=brT] :is(th, td)')].filter(x => x.scrollWidth > x.clientWidth + 1).map(x => x.textContent.trim()), ink: [...document.querySelectorAll('[data-slot=brT] tbody td:first-child, [data-slot=brT] tbody td:nth-child(2)')].filter(x => getComputedStyle(x).color !== ink).length } });
  if (cut.cut.length) bad.push(`cut: ${cut.cut.slice(0, 4).join(', ')}`);
  if (cut.ink) bad.push(`${cut.ink} name or count cells not in the text's colour`);
  bad.push(...await frame(root));
  const sc = await page.evaluate(() => { const x = document.querySelector('[data-slot=brT] .tbl-wrap'); return { over: x.scrollWidth - x.clientWidth, cue: x.classList.contains('xs-r') || x.classList.contains('xs-l') || x.classList.contains('xs-sl') } });
  if (sc.over > 1 && !sc.cue) bad.push(`the table scrolls ${sc.over} px with no cue`);
  await page.locator(root).scrollIntoViewIfNeeded(); await shot(`v12-brT-${w}-${theme}`);
  // Stock count: n/N
  await page.click(`${root} [data-seg=c] [data-v=cnt]`); await settle();
  const cnt = await page.evaluate(i => [...document.querySelectorAll('[data-slot=brT] tbody tr')].map(r => r.children[i].textContent.trim()), (await heads()).indexOf(`Up ${label}`));
  if (!cnt.every(t => /^\d+\/\d+$/.test(t))) bad.push(`count cells ${cnt.slice(0, 3)}`);
  // × removes the column; the focus on "Custom…"
  await page.click(`${root} [data-urx]`); await settle();
  if ((await heads()).some(x => x === `Up ${label}`)) bad.push('× did not remove the column');
  if (!(await page.evaluate(() => document.activeElement?.matches('[data-slot=brT] [data-ur]')))) bad.push('the focus is not on "Custom…" after ×');
  must(!bad.length, bad.join(' | '));
});
if (FIXTURE) await step('V12 the Up <range> cells wait ("…"), never half counted, while the stock files load', async () => {
  await open(1440, 'light', { query: 'slowStocks=1500' }); await tab('br');
  await page.locator('[data-slot=brT] [data-ur]').click(); await settle(250);
  await page.click('.sx-rpop [data-r=apply]'); await settle(150);
  const i = (await heads()).findIndex(h => RANGE.test(h));
  const m = await page.evaluate(i => [...document.querySelectorAll('[data-slot=brT] tbody tr')].map(r => [r.children[i].textContent.trim(), r.children[i].getAttribute('style') || '']), i);
  must(i > 0 && m.length >= 12 && m.every(([t, s]) => t === '…' && !s), `while loading: ${JSON.stringify(m.slice(0, 2))}`);
  must(/loading the daily closes/.test(await page.locator('[data-slot=brT] > .lgd').textContent()), 'the legend does not say it loads');
  await settle(2200);
  const n = await page.evaluate(i => [...document.querySelectorAll('[data-slot=brT] tbody tr')].map(r => r.children[i].textContent.trim()), i);
  must(n.every(t => /^\d+%$/.test(t)), `after loading: ${n.slice(0, 3)}`);
});
await step('V12 the new controls\' touch areas do not overlap (390, touch)', async () => {
  await open(390, 'light', { touch: true }); await tab('br');
  await page.locator('[data-slot=brT] [data-ur]').tap(); await settle(250);
  await page.locator('.sx-rpop [data-r=apply]').tap(); await settle(900);
  // the Advancers card with its Custom range too
  await page.locator('[data-slot=brN] [data-seg=h] [data-v=C]').tap(); await settle(250);
  await page.locator('.sx-rpop [data-r=apply]').tap(); await settle(900);
  const m = [];
  for (const card of ['brT', 'brN']) {
    await page.locator(`[data-slot=${card}] .card-h`).scrollIntoViewIfNeeded(); await settle(400);
    m.push(...await page.evaluate(card => {
      // the area as the page draws it: its ::after on the control's padding box (the borders inside it)
      const area = el => { const b = el.getBoundingClientRect(), p = getComputedStyle(el, '::after'), cs = getComputedStyle(el), n = k => parseFloat(p[k]) || 0, w = k => parseFloat(cs[`border${k}Width`]) || 0;
        return p.content === 'none' || p.position !== 'absolute' ? b : { left: b.left + w('Left') + n('left'), top: b.top + w('Top') + n('top'), right: b.right - w('Right') - n('right'), bottom: b.bottom - w('Bottom') - n('bottom') } };
      const out = [], name = e => e.textContent.trim() || e.getAttribute('aria-label');
      const els = [...document.querySelectorAll(`[data-slot=${card}] .card-h :is(.seg button, .btn.sm, .iconbtn, .hit, .fwx)`)].filter(e => e.getBoundingClientRect().width > 0), A = els.map(area);
      for (let i = 0; i < els.length; i++) for (let j = 0; j < i; j++) { const w = Math.min(A[i].right, A[j].right) - Math.max(A[i].left, A[j].left), h = Math.min(A[i].bottom, A[j].bottom) - Math.max(A[i].top, A[j].top); if (w > 0.5 && h > 0.5) out.push(`${card}: "${name(els[i])}" × "${name(els[j])}" ${w.toFixed(1)}x${h.toFixed(1)}`) }
      for (const e of els) { const b = e.getBoundingClientRect(), h = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); if (!h || !(h === e || e.contains(h))) out.push(`${card}: "${name(e)}" does not take its own centre`) }
      return out;
    }, card));
  }
  must(!m.length, m.slice(0, 4).join(' | '));
});

/* ---------- V13: the market rows without a grey band ---------- */
for (const theme of ['light', 'dark']) await step(`V13 every IHSG row is an unhovered row: no grey band, bold kept (${theme})`, async () => {
  await open(1440, theme); await tab('br'); await page.mouse.move(2, 2); await settle(200); const bad = [];
  const t = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('[data-slot=brT] tbody tr')], all = rows.find(r => r.classList.contains('all')), other = rows.find(r => !r.classList.contains('all') && !r.classList.contains('on'));
    const bg = (r, k) => getComputedStyle(r.children[k]).backgroundColor, fw = r => +getComputedStyle(r.children[0]).fontWeight;
    const adr = [...document.querySelectorAll('[data-slot=brN] .adr > div')], la = adr.find(x => x.classList.contains('all')), lo = adr.find(x => !x.classList.contains('all') && !x.classList.contains('cur'));
    return { name: [bg(all, 0), bg(other, 0)], n: [bg(all, 1), bg(other, 1)], w: fw(all), cur: all.classList.contains('cur') || la.classList.contains('cur'), line: [getComputedStyle(la).backgroundColor, getComputedStyle(lo).backgroundColor], lw: +getComputedStyle(la.querySelector('.nm')).fontWeight, sep: getComputedStyle(la).borderBottomWidth };
  });
  if (t.name[0] !== t.name[1] || t.n[0] !== t.n[1]) bad.push(`Breadth table IHSG (all) ${t.name[0]}/${t.n[0]} vs a sector row ${t.name[1]}/${t.n[1]}`);
  if (t.w < 600) bad.push(`Breadth table IHSG (all) weight ${t.w}`);
  if (!t.cur) bad.push('the market is not the selection (the case the band showed in)');
  if (t.line[0] !== t.line[1]) bad.push(`Advancers IHSG (all) ${t.line[0]} vs a sector line ${t.line[1]}`);
  if (t.lw < 600 || t.sep !== '1px') bad.push(`Advancers IHSG (all): weight ${t.lw}, its line ${t.sep}`);
  await shot(`v13-br-${theme}`);
  // the windows' market rows: Cumulative return's period statistics, Momentum's, the Breadth change
  for (const [tb, card] of [['ov', 'rcCard'], ['ov', 'mmCard'], ['br', 'brT']]) {
    await tab(tb); await page.locator(`[data-card=${card}] .fwx`).first().click(); await settle(700); await page.mouse.move(2, 2); await settle(150);
    const w = await page.evaluate(() => {
      // EXEC-SECTOR-WINDOWS: the market row is the foot of the window's left table; the colour compared is the one seen (a clear
      // cell shows what is under it), and a heat cell, coloured by its value, is left out
      const ih = document.querySelector('.xvw .xv-lb tfoot tr'), o = [...document.querySelectorAll('.xvw .xv-lb tbody tr')].find(r => !r.classList.contains('on'));
      const seen = el => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (!/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c } return 'none' };
      const plain = r => [...r.children].filter(c => !c.classList.contains('hc'));
      return ih && o ? { a: plain(ih).map(seen), b: seen(plain(o)[1] || o.children[0]), w: +getComputedStyle(ih.children[0]).fontWeight } : null;
    });
    if (!w) bad.push(`${card} window: no market row`);
    else { if (w.a.some(x => x !== w.b)) bad.push(`${card} window: IHSG ${[...new Set(w.a)]} vs a row ${w.b}`); if (w.w < 600) bad.push(`${card} window: IHSG weight ${w.w}`) }
    await shot(`v13-${card}-window-${theme}`);
    await page.keyboard.press('Escape'); await settle(250);
  }
  must(!bad.length, bad.join(' | '));
});

await browser.close(); local?.srv.close();
console.log(done.join('\n'));
if (fails.length) { console.log('\n' + fails.join('\n')); process.exit(1) }
console.log(`\nv11: ${done.length} steps passed`);
