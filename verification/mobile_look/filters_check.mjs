/* EXEC-MOBILE-LOOK stage 2: the filters of a page on a phone (apps/edge-bff/shared/phone-filters.ts), in a browser on made-up data, inside a frame whose
   parent says EDGE's bar draws the head (data-phone-bar), as the shell does. Broker P&L on its fixture build, the Leaderboard on its look server.
     cd apps/edge-bff/broker_pnl && npm run build:fixture; cd ../leaderboard && npm run build
     node verification/mobile_look/filters_check.mjs [page ...]      SHOTS=<dir> writes pictures; exit 1 on a failure */
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPlaywright } from '../../docs/known-slop/probe/slop_probe.mjs';
const EDGE = fileURLToPath(new URL('../../apps/edge-bff/', import.meta.url)), SHOTS = process.env.SHOTS, want = process.argv.slice(2);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const files = (app, dist) => new Promise(ok => { const s = createServer((q, r) => { const p = new URL(q.url, 'http://x').pathname; let f = p.startsWith('/fonts/') ? join(EDGE, 'static', p) : join(EDGE, app, dist, p.replace(`/${app}-app/`, '') || 'index.html');
  if (!existsSync(f) || statSync(f).isDirectory()) f = p.startsWith(`/${app}-app/`) ? join(EDGE, app, dist, 'index.html') : ''; if (!f) { r.writeHead(404); r.end(); return } r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f)) }).listen(0, () => ok(`http://localhost:${s.address().port}/${app}-app/`)) });
const PAGES = {
  broker_pnl: { url: () => files('broker_pnl', 'dist-fixture'), first: ['Period', 'Show', 'Behaviour', 'Investor type', 'Broker', 'Accumulation', 'Universe'], one: 'Show', pick: 'Underwater', ask: 'Broker', asked: 'Chosen', long: 'Behaviour', longPick: 'Add on dip', dates: ['Prices', 'Broker'] },
  leaderboard: { url: async () => (await (await import(EDGE + 'leaderboard/tests/look/serve.mjs')).serve({ stocks: 860 })).base, first: ['Investor type', 'Broker', 'Broker class', 'Liquidity', 'Universe'], one: 'Investor type', pick: 'Domestic', ask: 'Broker', asked: 'Chosen', long: 'Broker class', longPick: 'Mixed', dates: ['Prices', 'Broker'] },
};
let bad = 0; const browser = await loadPlaywright().chromium.launch();
await Promise.all(Object.entries(PAGES).filter(([k]) => !want.length || want.includes(k)).map(async ([k, P]) => {
  const url = await P.url(), origin = new URL(url).origin, ok = (n, c, v) => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', k, n, c || v === undefined ? '' : JSON.stringify(v)) };
  for (const [w, dark] of [[390, false], [360, true]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 664 }, isMobile: true, hasTouch: true, deviceScaleFactor: SHOTS ? 2 : 1 }), page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push(e.message)); if (dark) await page.addInitScript(() => { try { localStorage.setItem('edge-auth-monitor-theme', 'dark') } catch { /* off */ } });
    await page.route(origin + '/host', r => r.fulfill({ contentType: 'text/html', body: `<!doctype html><html data-phone-bar><meta name="viewport" content="width=device-width"><style>body{margin:0}iframe{position:fixed;inset:52px 0 0;width:100%;height:612px;border:0}</style><script>addEventListener('message',e=>{if(e.data.type==='edge-head')window.head=e.data.head})</script><iframe src="${url}${dark ? '?theme=dark' : ''}"></iframe>` }));
    await page.goto(origin + '/host'); const f = page.frames()[1], $ = (s, o) => f.locator(s, o), shot = async n => { if (SHOTS) { await page.waitForTimeout(280); await page.screenshot({ path: `${SHOTS}/${k}_${w}_${n}.png` }) } }, rest = () => page.waitForTimeout(260);
    await $('.pf-chip').first().waitFor({ timeout: 15000 }); await page.waitForTimeout(500);
    const chips = () => f.evaluate(() => [...document.querySelectorAll('.pf-chip')].map(c => [c.querySelector('span').textContent, c.querySelector('b').textContent, c.classList.contains('set')]));
    ok(`${w} the head is said to the bar and not drawn`, JSON.stringify((await page.evaluate(() => window.head?.dates.map(d => d.name)))) === JSON.stringify(P.dates) && !await $('[data-page-head]').isVisible());
    ok(`${w} a button per filter`, JSON.stringify((await chips()).map(c => c[0])) === JSON.stringify(P.first), await chips());
    ok(`${w} the filters are one row`, (await $('.pf-row').boundingBox()).height <= 54 && !await $('.tb').isVisible()); await shot('page');
    ok(`${w} no sideways scroll`, await f.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await $('.pf-all').tap(); await rest(); await shot('filters');
    const g = await f.evaluate(() => { const b = document.querySelector('.tb'), r = b.getBoundingClientRect(); return { all: b.scrollHeight <= b.clientHeight + 1, wide: b.scrollWidth <= b.clientWidth, foot: Math.round(r.bottom) === innerHeight,
      lines: [...b.querySelectorAll('.g')].map(x => { const c = x.querySelector('.pf-long>.pf-sel') || x.querySelector(':scope>.pf-sel') || x.querySelector(':scope>.seg') || x.lastElementChild, l = x.querySelector('.plab').getBoundingClientRect(), q = c.getBoundingClientRect(); return l.right <= q.left && q.right <= r.right - 15 && Math.abs((l.top + l.bottom) / 2 - (q.top + q.bottom) / 2) < 3 }) } });
    ok(`${w} every filter in one line, all in sight`, g.all && g.wide && g.foot && g.lines.every(Boolean), g);
    ok(`${w} Reset waits for a change`, await $('[data-pf=reset]').isDisabled());
    const line = n => $('.tb>.g', { hasText: n }).filter({ has: f.locator(`.plab:text-is("${n}")`) });
    ok(`${w} a long filter is a button`, await line(P.long).locator('.pf-sel').isVisible());
    await line(P.long).locator('.pf-sel').tap(); await shot('long'); ok(`${w} the chosen one is marked, not filled`, await $('.g.pf-on .seg button.on').evaluate(b => getComputedStyle(b).backgroundColor === 'rgba(0, 0, 0, 0)' && getComputedStyle(b, '::before').content !== 'none'));
    const rows = await $('.g.pf-on .seg button').evaluateAll(b => b.map(x => x.getBoundingClientRect().height)); ok(`${w} its choices are a list of 44 px`, rows.length > 2 && rows.every(h => h >= 44), rows);
    await $('.g.pf-on .seg button', { hasText: P.longPick }).tap(); await rest();
    ok(`${w} chosen, back at the filters`, await $('.tb').getAttribute('data-pf') === 'all' && (await line(P.long).locator('.pf-sel').innerText()).trim() === P.longPick && !await $('[data-pf=reset]').isDisabled()); await shot('chosen');
    await $('.pf-f [data-pf=close]').tap(); await rest(); let c = await chips();
    ok(`${w} what was changed stands first`, c[0][0] === P.long && c[0][1] === P.longPick && c[0][2] && c.filter(x => x[2]).length === 1 && (await $('.pf-all .cnt').innerText()) === '1', c); await shot('set');
    await $('.pf-all').tap(); await rest(); await $('[data-pf=reset]').tap(); await rest(); ok(`${w} Reset`, (await chips()).every(x => !x[2]) && await $('[data-pf=reset]').isDisabled()); await f.locator('.pf-veil').tap({ position: { x: 20, y: 20 } }); await rest();
    ok(`${w} a tap beside closes`, !await $('.tb').isVisible());
    await $('.pf-chip', { hasText: P.one }).first().tap(); await rest(); await $('.g.pf-on .seg button', { hasText: P.pick }).tap(); await rest(); c = await chips();
    ok(`${w} one filter: a tap and it is done`, !await $('.tb').isVisible() && c[0][1] === P.pick, c);
    await $('.pf-chip').filter({ has: f.locator(`span:text-is("${P.ask}")`) }).tap(); await rest(); await $('.g.pf-on .seg button', { hasText: P.asked }).tap(); await rest();
    const d = await f.evaluate(() => { const x = [...document.querySelectorAll('[role=dialog]')].filter(e => !e.matches('.tb') && e.offsetHeight > 100)[0]; if (!x) return null; const r = x.getBoundingClientRect(); return { in: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, top: x.contains(document.elementFromPoint(r.left + r.width / 2, r.top + 20)) } });
    ok(`${w} a filter's own window stands alone, on top`, !!d?.in && d.top && !await $('.tb').isVisible(), d); await shot('picker'); await f.locator('.bpk [data-x], .pk [aria-label=Close]').first().tap(); await rest();
    await $('.pf-chip').filter({ has: f.locator('span:text-is("Universe")') }).tap(); await rest(); ok(`${w} the universe opens its own window at once`, await f.evaluate(() => [...document.querySelectorAll('[role=dialog]')].some(e => !e.matches('.tb') && e.offsetHeight > 100))); await page.keyboard.press('Escape'); await rest();
    await $('.pf-all').tap(); await rest(); for (let i = 0; i < 30; i++) await page.keyboard.press('Tab'); ok(`${w} the keys stay in the sheet`, await f.evaluate(() => !!document.activeElement.closest('.tb'))); await page.keyboard.press('Escape'); await rest(); ok(`${w} Escape closes, the focus back`, await f.evaluate(() => document.activeElement.classList.contains('pf-all')) && !await $('.tb').isVisible());
    if (k === 'leaderboard') { await $('[role=tab][data-tab=blk]').tap(); await rest(); c = await chips(); ok(`${w} another tab, its own filters`, c.map(x => x[0]).join() === 'Board,Per stock, at least,Broker,Broker class,Liquidity,Universe', c); ok(`${w} its tabs fit`, await f.evaluate(() => { const t = document.querySelector('.tabs'); return t.scrollWidth <= t.clientWidth })); await $('.pf-all').tap(); await rest(); await shot('blk'); ok(`${w} its row starts at its start`, await $('.pf-chips').evaluate(c => c.scrollLeft === 0)); await page.keyboard.press('Escape') }
    // a desktop keeps the bar as it was
    await page.evaluate(() => document.documentElement.removeAttribute('data-phone-bar')); await rest(); ok(`${w} without the bar the page is as before`, await $('.tb').isVisible() && await $('.pf-row').count() === 0 && await $('[data-page-head]').isVisible() && await $('.pf-sel,.pf-h').count() === 0);
    ok(`${w} no page error`, errs.length === 0, errs); await ctx.close();
  }
}));
await browser.close(); console.log(bad ? `FAILED ${bad}` : 'ALL OK'); process.exit(bad ? 1 : 0);
