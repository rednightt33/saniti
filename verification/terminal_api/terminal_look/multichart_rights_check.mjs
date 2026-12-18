/* EXEC-SYNC-15DES step 3 (SY6, the user 2026-12-16: "boleh", and "A" for the visitor's button): multi-chart by right, on
   the public build (static/terminal-app) inside a stand-in of EDGE's shell (a page that holds the Terminal in a frame and
   records the boxes it is asked for, as static/edge-app.js LockedDialog is). The stand-in server answers the session as
   each kind of user (serve.mjs WHO). Checked in the browser:
     - a visitor without terminal.multichart (the guest plan): a grid left in this browser is not opened and not kept
       (no chart frame, no `ml.grid`, no `mc.` setting), the arrangement button is shown locked (the lock mark at least
       8 px wide, in the middle of the button within 1 px, no menu arrow), its click asks EDGE for the box of
       terminal.multichart and opens no menu, Alt+Enter changes nothing;
     - an account with terminal.multichart and terminal.charts_max 4 (Free and Paid, migration 20261215_055): the button
       is not locked, 13 arrangements and none locked, four charts open and stay after a reload; a locked item asked for
       inside chart 2 (an indicator the plan does not hold, in that chart's Indicators window) reaches EDGE's box
       through chart 1;
     - an account with four charts and without the intraday data: the new charts fall to the daily chart without a box
       (the grid gives a new chart 1H and 15M; nobody chose them), and 15M picked for chart 2 asks for the box once;
     - an account whose number is 2: an arrangement of 4 charts left in the browser is shown as one chart and kept, the
       arrangements of 3 and 4 charts are locked in the picker (the mark inside its button, the icon where it is on the
       other rows), a click on one asks for the box of terminal.charts_max and changes nothing, 2 charts open, and a
       layout saved meanwhile sends no grid (the server then keeps the stored one, apps/edge-bff/app/layouts.py);
     - no page error in any frame.
   Usage: node multichart_rights_check.mjs OUT DATA   (DATA as multichart_check.mjs: px_/ix_/bk_ files of BBRI) */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const playwright = (() => {
  const from = [process.env.PLAYWRIGHT_MODULE_DIR, import.meta.url].filter(Boolean);
  try { from.push(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js')) } catch { /* no npm */ }
  for (const f of from) { try { return createRequire(f.startsWith('file:') || f.endsWith('.js') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ } }
  throw new Error('multichart_rights_check: playwright not found');
})();
const HERE = dirname(fileURLToPath(import.meta.url)), STATIC = join(HERE, '../../../apps/edge-bff/static');
const OUT = process.argv[2] || mkdtempSync(join(tmpdir(), 'mcr-')), DATA = process.argv[3] || join(OUT, 'look');
mkdirSync(OUT, { recursive:true });
if (!existsSync(join(STATIC, 'terminal-app', 'index.html'))) throw new Error('multichart_rights_check: no build (npm run build in apps/edge-bff/terminal)');
if (!existsSync(join(DATA, 'px_BBRI.json'))) throw new Error(`multichart_rights_check: no px_BBRI.json in ${DATA}`);
const { serve } = await import('./serve.mjs');
const { origin, close, who:WHO, layouts:LAYOUTS } = await serve(DATA, 'BBRI');

/* what each kind of user holds of the Terminal here: only the names this check is about are told apart */
const BASE = ['terminal.view', 'terminal.tickers', 'terminal.dataset'], TICKERS = { 'terminal.tickers':['BBRI'] };
const VISITOR = { capabilities:BASE, limits:TICKERS };
const account = max => ({ capabilities:[...BASE, 'terminal.layouts', 'terminal.multichart'], limits:{ ...TICKERS, 'terminal.charts_max':max } });

const b = await playwright.chromium.launch(), errs = [], R = {}, bad = [];
const check = (name, ok, got) => { R[name] = got; if (!ok) bad.push(`${name}: ${JSON.stringify(got)}`) };
const ctx = await b.newContext({ viewport:{ width:1440, height:900 } });
const p = await ctx.newPage();
process.on('uncaughtException', async e => { console.log(`STOPPED after "${Object.keys(R).at(-1)}"` + (bad.length ? '\nFAIL so far\n' + bad.join('\n') : '')); console.error(String(e?.message || e).slice(0, 600));
  try { await p.screenshot({ path:join(OUT, 'stopped.png') }) } catch { /* no page yet */ } process.exit(1) });
p.on('pageerror', e => errs.push('page ' + e.message));
p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('console ' + m.text()) });
/* the shell's stand-in: the Terminal in a frame of its class, the boxes asked for kept with who asked */
await p.route(origin + '/shell', r => r.fulfill({ contentType:'text/html', body:`<!doctype html><html><head><title>shell</title></head><body style="margin:0;overflow:hidden">
<iframe class="terminal-frame" src="/terminal-app/" style="border:0;display:block;width:100vw;height:100vh"></iframe>
<script>window.EdgeLabels = { locked:{ mark:'Locked' } }; window.__asks = [];
addEventListener('message', e => { const d = e.data; if (d && d.source === 'terminal' && d.type === 'locked') __asks.push({ kind:d.kind, id:d.id, name:d.name, fromTerminal:e.source === document.querySelector('iframe').contentWindow }) });</script></body></html>` }));
/* every chart frame ever added to chart 1 is counted (a grid that starts before the session is read, ERRORS M703) */
await ctx.addInitScript(() => { if (window.parent === window || window.frameElement?.classList.contains('mc-frame')) return; window.__framesSeen = 0;
  new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && (n.classList?.contains('mc-frame') || n.querySelector?.('.mc-frame'))) window.__framesSeen++ }).observe(document, { childList:true, subtree:true }) });
const T = () => p.frames().find(f => f.parentFrame() === p.mainFrame());
const open = async () => { await p.goto(origin + '/shell'); await p.waitForFunction(() => { const w = document.querySelector('iframe')?.contentWindow; return w?.__mcChart?.ctx?.chart && w.document.querySelector('#mcGridBtn') }, null, { timeout:60000 });
  await p.waitForTimeout(1200) };
const ready = () => T().waitForFunction(() => [...document.querySelectorAll('.mc-frame')].filter(f => f.style.display !== 'none').every(f => f.contentWindow?.__mcChart?.ctx?.chart), null, { timeout:60000 });
const asks = () => p.evaluate(() => window.__asks.splice(0));
const state = () => T().evaluate(() => { const btn = document.querySelector('#mcGridBtn'), mark = btn.querySelector('.ev-lock'), q = mark?.getBoundingClientRect(), r = btn.getBoundingClientRect();
  const fr = [...document.querySelectorAll('.mc-frame')], grid = localStorage.getItem('ml.grid');
  return { frames:fr.length, shown:fr.filter(f => f.style.display !== 'none').length, seen:window.__framesSeen, grid:grid && JSON.parse(grid).a, cellKeys:Object.keys(localStorage).filter(k => k.startsWith('mc.')).length,
    lock:btn.dataset.lock || '', popup:btn.getAttribute('aria-haspopup'), label:btn.getAttribute('aria-label'), chev:!!btn.querySelector('.mc-chev'), expanded:btn.getAttribute('aria-expanded'),
    markW:q ? Math.round(q.width) : null, markDy:q ? +(q.top + q.height / 2 - r.top - r.height / 2).toFixed(1) : null, markIn:q ? q.left >= r.left && q.right <= r.right : null,
    menu:!document.querySelector('.mc-menu').hidden, full:document.documentElement.classList.contains('ml-full') } });
const gridBtn = async () => { const t = T(), r = await t.locator('#mcGridBtn').boundingBox(); await p.mouse.move(r.x - 30, r.y + r.height / 2); await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(250) };
const openMenu = async () => { if (await T().evaluate(() => document.querySelector('.mc-menu').hidden)) await gridBtn() };
const picker = () => T().evaluate(() => { const rows = [...document.querySelectorAll('.mc-lay')].map(l => { const r = l.getBoundingClientRect(), s = l.querySelector(':scope > svg').getBoundingClientRect(), m = l.querySelector('.tk-lock')?.getBoundingClientRect();
    return { a:l.dataset.a, lock:!!l.dataset.lock, size:`${r.width}x${r.height}`, icon:`${(s.left - r.left).toFixed(1)},${(s.top - r.top).toFixed(1)}`, markIn:m ? m.left >= r.left && m.right <= r.right && m.top >= r.top && m.bottom <= r.bottom && m.width >= 8 : null,
      popup:l.getAttribute('aria-haspopup'), label:l.getAttribute('aria-label') } });
  return { n:rows.length, locked:rows.filter(x => x.lock).map(x => x.a), sizes:[...new Set(rows.map(x => x.size))], icons:[...new Set(rows.map(x => x.icon))], marksIn:rows.filter(x => x.lock).every(x => x.markIn && x.popup === 'dialog' && /Locked/.test(x.label)),
    note:document.querySelector('.mc-menu .lay-msg').textContent } });

/* ---- a grid is left in this browser by an account that holds four charts ---- */
WHO.access = account(4);
await open();
const a0 = await state();
check('an account with multi-chart (4 charts): the arrangement button is not locked and opens a menu', a0.lock === '' && a0.popup === 'menu' && a0.chev && a0.markW === null, a0);
await openMenu(); const pk4 = await picker();
check('4 charts: 13 arrangements, none locked, the note names no plan', pk4.n === 13 && pk4.locked.length === 0 && /Up to 4 charts\.$/.test(pk4.note), pk4);
await T().click('.mc-lay[data-a="4q"]'); await p.keyboard.press('Escape'); await ready(); await p.waitForTimeout(600);
const a1 = await state();
check('4 charts: the arrangement of four opens three chart frames and is kept in the browser', a1.shown === 3 && a1.grid === '4q', a1);
await p.screenshot({ path:join(OUT, 'rights_four.png') });
/* a locked item asked for inside chart 2 reaches the shell through chart 1 */
await asks();
const f2 = T().childFrames().find(f => /[?&]cell=1(&|$)/.test(f.url()));
const at = async (loc, dx = 0) => { const r = await loc.boundingBox(); await p.mouse.move(r.x + r.width / 2 + dx - 6, r.y + r.height / 2); await p.mouse.move(r.x + r.width / 2 + dx, r.y + r.height / 2);
  await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(500) };
await at(f2.locator('.chart-wrap'), 40);                                   // chart 2 is the selected chart
await at(T().locator('#indBtn')); await p.waitForTimeout(500);             // its Indicators window opens inside its frame
const row = f2.locator('.im-row[data-id="I01"]'); await row.scrollIntoViewIfNeeded(); const rowLock = await row.evaluate(e => !!e.querySelector('.tk-lock') || e.dataset.lock || e.className);
await at(row);
const relay = await asks(), added = await f2.evaluate(() => document.querySelector('.chart-legend').textContent.includes('SMA'));
check('an indicator the plan does not hold, clicked in chart 2\'s Indicators window, asks EDGE for its box (through chart 1, whose frame EDGE listens to) and is not added',
  relay.length === 1 && relay[0].kind === 'indicator' && relay[0].id === 'I01' && relay[0].fromTerminal && !added, { rowLock, relay, added });
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
await open(); await ready();
const a2 = await state();
check('4 charts: the four charts are back after a reload', a2.shown === 3 && a2.grid === '4q', a2);

/* ---- an account that holds four charts but not the intraday data: the grid's own timeframes for new charts (1H, 15M)
   fall to the daily chart without a box; an intraday timeframe the user picks for chart 2 asks for it ---- */
{
  WHO.locked = ['intraday'];
  const c3 = await b.newContext({ viewport:{ width:1440, height:900 } }), q = await c3.newPage(); q.on('pageerror', e => errs.push('no intraday ' + e.message));
  await q.route(origin + '/shell', r => r.fulfill({ contentType:'text/html', body:`<!doctype html><html><body style="margin:0;overflow:hidden"><iframe class="terminal-frame" src="/terminal-app/" style="border:0;display:block;width:100vw;height:100vh"></iframe>
<script>window.EdgeLabels = { locked:{ mark:'Locked' } }; window.__asks = []; addEventListener('message', e => { const d = e.data; if (d && d.source === 'terminal' && d.type === 'locked') __asks.push({ kind:d.kind, id:d.id }) });</script></body></html>` }));
  await q.goto(origin + '/shell'); const t = () => q.frames().find(f => f.parentFrame() === q.mainFrame());
  await q.waitForFunction(() => { const w = document.querySelector('iframe')?.contentWindow; return w?.__mcChart?.ctx?.chart && w.document.querySelector('#mcGridBtn') }, null, { timeout:60000 }); await q.waitForTimeout(1200);
  const hit = async (loc, dx = 0) => { const r = await loc.boundingBox(); await q.mouse.move(r.x + r.width / 2 + dx - 6, r.y + r.height / 2); await q.mouse.move(r.x + r.width / 2 + dx, r.y + r.height / 2); await q.mouse.down(); await q.mouse.up(); await q.waitForTimeout(400) };
  await hit(t().locator('#mcGridBtn')); await hit(t().locator('.mc-lay[data-a="4q"]')); await q.keyboard.press('Escape');
  await t().waitForFunction(() => { const fr = [...document.querySelectorAll('.mc-frame')]; return fr.length === 3 && fr.every(f => f.contentWindow?.__mcChart?.ctx?.chart) }, null, { timeout:60000 }); await q.waitForTimeout(1500);
  const tfs = () => t().evaluate(() => [...document.querySelectorAll('.mc-frame')].map(f => f.contentWindow.__mcChart.ctx.M.tf || 'D'));
  const quiet = { asks:await q.evaluate(() => window.__asks.splice(0)), tfs:await tfs() };
  check('four charts without the intraday data: the new charts open on the daily chart (the grid\'s 1H and 15M are not held) and no box is asked for', quiet.asks.length === 0 && quiet.tfs.slice(0, 2).join() === 'D,D', quiet);
  await hit(t().childFrames().find(f => /[?&]cell=1(&|$)/.test(f.url())).locator('.chart-wrap'), 40);
  await hit(t().locator('#timeframeGroup button[data-timeframe="15m"]')); await q.waitForTimeout(2500);
  const asked = { asks:await q.evaluate(() => window.__asks.splice(0)), tfs:await tfs() };
  check('four charts without the intraday data: 15M picked for chart 2 asks EDGE for the box of the intraday data, once, and the chart stays daily',
    asked.asks.length === 1 && asked.asks[0].id === 'terminal.dataset:intraday' && asked.tfs[0] === 'D', asked);
  await c3.close(); WHO.locked = [];
}

/* ---- the same browser, an account whose number is 2 ---- */
WHO.access = account(2);
await open(); await p.waitForTimeout(800);
const c0 = await state();
check('2 charts on the plan: the arrangement of four left here is shown as one chart and stays kept; the button is not locked', c0.shown === 0 && c0.grid === '4q' && c0.lock === '' && c0.popup === 'menu', c0);
/* a layout saved now names no grid */
const puts0 = LAYOUTS.calls.length;
await T().click('#layoutBtn'); await p.waitForTimeout(350); await T().click('.lay-menu [data-act="save"]'); await T().fill('.lay-dlg .lay-in', 'Kept'); await p.keyboard.press('Enter'); await p.waitForTimeout(900);
const kept = [...LAYOUTS.rows.values()].find(r => r.name === 'Kept');
check('2 charts on the plan: Save layout sends no grid while an arrangement above the number is the one kept', !!kept && kept.grid == null && !/charts/.test(kept.summary || '') && LAYOUTS.calls.length > puts0,
  { saved:!!kept, grid:kept?.grid ?? null, summary:kept?.summary });
await openMenu(); const pk2 = await picker();
check('2 charts on the plan: the arrangements of 3 and 4 charts are locked in the picker (10 of 13), every button the same size, every icon in the same place, the mark inside its button, the note names the plan',
  pk2.n === 13 && pk2.locked.join() === '3h,3v,3l,3r,3t,3b,4q,4h,4l,4t' && pk2.sizes.length === 1 && pk2.icons.length === 1 && pk2.marksIn && /Up to 2 charts on your plan\.$/.test(pk2.note), pk2);
await p.screenshot({ path:join(OUT, 'rights_two_menu.png') });
await asks(); await T().click('.mc-lay[data-a="3h"]'); await p.waitForTimeout(400);
const c1 = await state(), ask3 = await asks();
check('2 charts on the plan: a locked arrangement asks EDGE for the box of the number of charts and changes nothing',
  ask3.length === 1 && ask3[0].kind === 'feature' && ask3[0].id === 'terminal.charts_max' && ask3[0].fromTerminal && c1.shown === 0 && c1.grid === '4q', { ask3, c1 });
await openMenu(); await T().click('.mc-lay[data-a="2v"]'); await p.keyboard.press('Escape'); await ready(); await p.waitForTimeout(500);
const c2 = await state();
check('2 charts on the plan: two charts open', c2.shown === 1 && c2.grid === '2v' && (await asks()).length === 0, c2);
await p.screenshot({ path:join(OUT, 'rights_two.png') });

/* ---- the same browser, a visitor without an account: the grid left by the account is not opened ---- */
WHO.access = null; WHO.guest = VISITOR;
await open(); await p.waitForTimeout(1500);
const v0 = await state();
check('a visitor: no chart frame stays, nothing of the grid is kept in the browser', v0.frames === 0 && v0.grid === null && v0.cellKeys === 0, v0);
check('a visitor: the arrangement button is shown locked (the mark at least 8 px wide, inside the button, in its middle within 1 px, no menu arrow) and says so to a screen reader',
  v0.lock !== '' && v0.popup === 'dialog' && !v0.chev && v0.expanded === null && v0.markW >= 8 && v0.markIn && Math.abs(v0.markDy) <= 1 && /Locked/.test(v0.label || ''), v0);
await asks(); await gridBtn();
const v1 = await state(), askV = await asks();
check('a visitor: the button asks EDGE for the box of multi-chart (EDGE shows Sign in there) and opens no menu',
  askV.length === 1 && askV[0].kind === 'feature' && askV[0].id === 'terminal.multichart' && askV[0].name === 'Multi-chart' && askV[0].fromTerminal && !v1.menu, { askV, menu:v1.menu });
const box = await T().locator('#chart').boundingBox(); await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await p.keyboard.press('Alt+Enter'); await p.waitForTimeout(400);
const v2 = await state();
check('a visitor: Alt+Enter (Maximise) changes nothing', v2.frames === 0 && v2.grid === null && !v2.menu, v2);
await p.screenshot({ path:join(OUT, 'rights_visitor.png') });
/* a visitor on a browser that never held a grid starts no chart frame at all */
const ctx2 = await b.newContext({ viewport:{ width:1440, height:900 } }), p2 = await ctx2.newPage();
p2.on('pageerror', e => errs.push('fresh visitor ' + e.message));
await p2.goto(origin + '/terminal-app/'); await p2.waitForFunction(() => window.__mcChart?.ctx?.chart && document.querySelector('#mcGridBtn'), null, { timeout:60000 }); await p2.waitForTimeout(1200);
const fresh = await p2.evaluate(() => ({ frames:document.querySelectorAll('.mc-frame').length, lock:document.querySelector('#mcGridBtn').dataset.lock || '', keys:Object.keys(localStorage).filter(k => k === 'ml.grid' || k.startsWith('mc.')) }));
check('a visitor on a browser without a grid: one chart, the button locked, no grid key written', fresh.frames === 0 && fresh.lock !== '' && fresh.keys.length === 0, fresh);
await ctx2.close();

check('no page error', errs.length === 0, errs.slice(0, 10));
writeFileSync(join(OUT, 'multichart_rights_check.json'), JSON.stringify(R, null, 1));
console.log(JSON.stringify(R, null, 1));
await b.close(); close();
if (bad.length) { console.log('FAIL\n' + bad.join('\n')); process.exit(1) }
console.log('PASS');
