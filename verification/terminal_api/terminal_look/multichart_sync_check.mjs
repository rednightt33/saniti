/* EXEC-REFINE-17DEC RF19 (the user 2026-12-17: "terminal blm sync across symbol, cek lagi fungsi sync across chart"; the
   screenshot: Symbol on, chart 1 BBRI D, chart 2 ANTM 15M): Sync across charts held as a state, on every path EXEC.md RF19
   lists, on serve.mjs's stand-in (no beta, no login; the data's two tickers BBRI and IHSG). Checked in the browser:
     1. Symbol on, a ticker chosen on chart 1 (its search; the page reloads): chart 2 takes it; and a reload on a ticker
        stored by any other path (Watchlist panel, Alerts panel, a workspace tab's address) does the same;
     2. a page opened with Symbol and Interval on while the charts were apart: every chart on chart 1's ticker and timeframe;
        Date range on: chart 2 opens on chart 1's time;
     3. a saved layout with Symbol on whose chart 2 was saved on another ticker opens with chart 2 on chart 1's;
     4. a new chart (2 charts to 3) remembered on another ticker starts on the lead's ticker and timeframe;
     5. two workspace tabs (frames with the shell's data-tab) keep their own arrangement;
     6. a ticker chosen in chart 2 while it is maximised reaches chart 1 (the page reloads on it); a chart hidden behind the
        maximised one is held too; Date range: a chart shown again takes the time; a timeframe a chart does not take in
        five tries is told in a toast that stays until closed.
     7. UD424 B (the user 2026-12-17, the table of UD421-UD432): the settings of charts 2-4 are each workspace tab's own.
        Two tabs open on what a user had before (chart 2's settings in the shared mc.1.): both start from them (moved over,
        not lost); chart 2 changed in each tab (another timeframe in each) keeps its own after both reload, the shared
        settings unchanged; the Terminal opened alone still reads the shared ones; a layout saved in one tab (its grid, with
        its chart 2's settings) loads in the other tab, which takes them, and the first tab and the shared space keep theirs.
     8. UD439 B and UD440 B (the user 2026-12-18, "B" to both), in the EDGE shell's own tabs (static/edge-workspace.js, the
        build of shared/workspace-tabs.ts, mounted on a stand-in page with the shell's words): tab A's chart 2 set to 1H,
        then another tab set to 3 charts (the state written last); back on A (2 charts, never changed), the menu's Duplicate:
        the copy shows A's 2 charts with chart 2 on 1H (not the shared W, not the other tab's 3), A's arrangement its own;
        the copy changed to D: A keeps 1H; the whole page reloaded (the tabs restored, each tab opened): each keeps its own.
        Then a second EDGE window on the same browser: each window opens a new Terminal tab: their ids differ, and chart 2
        set to 4H in one and 15M in the other keeps its own after both reload.
   Usage (build the Terminal first: cd apps/edge-bff/terminal && npm run build):
     node verification/terminal_api/terminal_look/multichart_sync_check.mjs OUT DATA
   DATA as multichart_check.mjs (px_/ix_ files of BBRI and IHSG). Exit 1 on a failed item. */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const playwright = (() => {
  const from = [process.env.PLAYWRIGHT_MODULE_DIR, import.meta.url].filter(Boolean);
  try { from.push(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js')) } catch { /* no npm */ }
  for (const f of from) { try { return createRequire(f.startsWith('file:') || f.endsWith('.js') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ } }
  throw new Error('multichart_sync_check: playwright not found');
})();
const HERE = dirname(fileURLToPath(import.meta.url)), STATIC = join(HERE, '../../../apps/edge-bff/static');
const OUT = process.argv[2] || mkdtempSync(join(tmpdir(), 'mcs-')), DATA = process.argv[3] || join(OUT, 'look');
mkdirSync(OUT, { recursive:true });
if (!existsSync(join(STATIC, 'terminal-app', 'index.html'))) throw new Error('multichart_sync_check: no build (npm run build in apps/edge-bff/terminal)');
for (const f of ['px_BBRI.json', 'px_IHSG.json', 'ix_BBRI_1h.json', 'ix_IHSG_1h.json'])
  if (!existsSync(join(DATA, f))) throw new Error(`multichart_sync_check: ${f} is not in ${DATA}`);
const { serve } = await import('./serve.mjs');
const { origin, close, layouts:LAYOUTS } = await serve(DATA, 'BBRI');
const b = await playwright.chromium.launch(), errs = [], R = {}, bad = [];
const check = (name, ok, got) => { R[name] = got; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`); if (!ok) bad.push(`${name}: ${JSON.stringify(got)}`) };
const OFF = { symbol:false, interval:false, crosshair:false, time:false, range:false };
const grid = (o = {}) => JSON.stringify({ a:'2h', active:0, max:false, cells:{ 1:{ s:'BBRI' } }, sizes:{}, ...o, sync:{ ...OFF, ...(o.sync || {}) } });

async function open(stored = {}, url = '/terminal-app/') {
  const ctx = await b.newContext({ viewport:{ width:1440, height:900 } });
  await ctx.addInitScript(stored => { if (window.parent !== window || sessionStorage.getItem('s')) return; sessionStorage.setItem('s', '1');
    localStorage.setItem('ml.symbol', 'BBRI'); localStorage.setItem('ml.tf', 'D'); localStorage.setItem('ml.stats.collapsed', '1'); localStorage.setItem('ml.broker.collapsed', '1');
    for (const [k, v] of Object.entries(stored)) localStorage.setItem(k, v) }, stored);
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push('page ' + e.message));
  await p.goto(origin + url); await settled(p); return { ctx, p };
}
/* every chart of the grid built and on what the grid holds (a few ticks of the coordinator, 250 ms each) */
async function settled(p, ms = 3500) {
  await p.waitForFunction(() => window.__mcChart?.ctx?.chart && document.querySelector('#mcGridBtn'), null, { timeout:60000 });
  await p.waitForFunction(() => [...document.querySelectorAll('.mc-frame')].filter(f => f.style.display !== 'none').every(f => f.contentWindow?.__mcChart?.ctx?.chart), null, { timeout:60000 });
  await p.waitForTimeout(ms);
}
/* the first and last candle in view of chart 1 and chart 2, as seconds: the candle at each edge of the visible logical range
   (getVisibleRange reads the time scale, whose points include other series of chart 1, so it is not compared) */
const view = p => p.evaluate(() => { const n = t => typeof t === 'number' ? t : Date.parse(typeof t === 'string' ? t : `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`) / 1000;
  const one = c => { const d = c.candle.data(), r = c.chart.timeScale().getVisibleLogicalRange(), at = x => n(d[Math.max(0, Math.min(d.length - 1, Math.round(x)))].time); return [at(r.from), at(r.to)] };
  return { main:one(window.__mcChart.ctx), chart2:one(document.querySelector('.mc-frame').contentWindow.__mcChart.ctx) } });
const S = p => p.evaluate(() => { const one = w => { try { const c = w?.__mcChart?.ctx; return c ? `${c.SYMBOL} ${c.M.tf || 'D'}` : null } catch { return null } };
  return { main:one(window), frames:[...document.querySelectorAll('.mc-frame')].map(f => (f.style.display === 'none' ? 'hidden ' : '') + one(f.contentWindow)) } });
/* the pointer goes to the toolbar first, as a hand does: a chart frame under the pointer gives it back over its empty area */
const toBar = async p => { const r = await p.locator('#mcGridBtn').boundingBox(); await p.mouse.move(r.x - 30, r.y + r.height / 2); await p.mouse.move(r.x - 20, r.y + r.height / 2) };
const bar = async (p, sel) => { await toBar(p); await p.click(sel) };
/* the page reloads on a new ticker of chart 1: wait for the new page's chart 1 on it, then for its grid */
async function reloadedOn(p, t) { await p.waitForFunction(t => window.__mcChart?.ctx?.SYMBOL === t, t, { timeout:60000 }); await settled(p) }

/* ---- 1. a ticker chosen on chart 1 (its search, the page reloads), then one stored by another path ---- */
{ const { ctx, p } = await open({ 'ml.grid':grid({ sync:{ symbol:true } }) });
  const before = await S(p);
  await bar(p, '#symSearch'); await p.waitForSelector('.gp-dialog input'); await p.keyboard.type('IHSG'); await p.waitForTimeout(200); await p.keyboard.press('Enter');
  await reloadedOn(p, 'IHSG'); const after = await S(p);
  check('path 1: Symbol on, IHSG chosen on chart 1 (search, reload): chart 2 shows IHSG', before.frames[0]?.startsWith('BBRI') && after.main?.startsWith('IHSG') && after.frames[0]?.startsWith('IHSG'), { before, after });
  /* the Watchlist and Alerts panels and a workspace tab write ml.symbol (or the address) and reload the same way */
  await p.evaluate(() => { localStorage.setItem('ml.symbol', 'BBRI'); location.reload() }); await reloadedOn(p, 'BBRI');
  const other = await S(p);
  check('path 1: a reload on a ticker stored by another path (Watchlist, Alerts, a layout, a tab): chart 2 follows', other.main?.startsWith('BBRI') && other.frames[0]?.startsWith('BBRI'), other);
  await ctx.close() }

/* ---- 2. a page opened with the switches on while the charts were apart; Date range ---- */
{ const { ctx, p } = await open({ 'ml.grid':grid({ sync:{ symbol:true, interval:true, range:true }, cells:{ 1:{ s:'IHSG' } } }), 'mc.1.ml.tf':'1h' });
  const s = await S(p);
  const span = await view(p);
  check('path 2: opened with Symbol and Interval on and the charts apart (chart 2 IHSG 1H): every chart on BBRI D', s.main === 'BBRI D' && s.frames.every(f => f === 'BBRI D'), s);
  check('path 2: Date range on: chart 2 opens on chart 1\'s time (its first and last candle in view within a day of chart 1\'s)', Math.abs(span.chart2[1] - span.main[1]) <= 86400 && Math.abs(span.chart2[0] - span.main[0]) <= 86400, span);
  await ctx.close() }

/* ---- 3. a saved layout with Symbol on whose chart 2 was saved on another ticker ---- */
{ const { ctx, p } = await open({ 'ml.grid':grid({ sync:{ symbol:true } }) });
  await bar(p, '#layoutBtn'); await p.waitForTimeout(350); await p.click('.lay-menu [data-act="save"]');
  await p.fill('.lay-dlg .lay-in', 'Synced'); await p.keyboard.press('Enter'); await p.waitForTimeout(1200);
  const row = [...LAYOUTS.rows.values()].find(r => r.name === 'Synced');
  row.grid.cells[1].s = 'IHSG';                                             // as another device saved it
  await bar(p, '#layoutBtn'); await p.waitForTimeout(350); await p.click('.lay-menu [data-act="new"]'); await p.fill('.lay-dlg .lay-in', 'Other'); await p.keyboard.press('Enter');
  await p.waitForFunction(() => window.marketLabLayouts?.active()?.name === 'Other', null, { timeout:60000 }); await p.waitForTimeout(2500);
  await bar(p, '#layoutBtn'); await p.waitForTimeout(350); await p.click(`.lay-menu [data-open="${row.layout_id}"]`);
  await p.waitForFunction(() => window.marketLabLayouts?.active()?.name === 'Synced', null, { timeout:60000 }); await settled(p);
  const s = await S(p);
  check('path 3: a layout with Symbol on and chart 2 saved on IHSG opens with chart 2 on chart 1\'s BBRI', s.main?.startsWith('BBRI') && s.frames.filter(f => !f.startsWith('hidden')).every(f => f.startsWith('BBRI')) && s.frames.length >= 1, s);
  await ctx.close() }

/* ---- 4. a new chart remembered on another ticker ---- */
{ const { ctx, p } = await open({ 'ml.grid':grid({ sync:{ symbol:true, interval:true }, cells:{ 1:{ s:'BBRI' }, 2:{ s:'IHSG' } } }), 'mc.2.ml.tf':'1h' });
  await bar(p, '#mcGridBtn'); await p.waitForTimeout(150); await p.click('.mc-lay[data-a="3h"]'); await p.keyboard.press('Escape'); await settled(p);
  const s = await S(p);
  check('path 4: 2 charts to 3, chart 3 remembered on IHSG 1H: it starts on BBRI D', s.frames.length === 2 && s.frames.every(f => f === 'BBRI D'), s);
  await ctx.close() }

/* ---- 5. two workspace tabs keep their own grid ---- */
{ const ctx = await b.newContext({ viewport:{ width:1440, height:900 } });
  await ctx.route(origin + '/ws.html', r => r.fulfill({ contentType:'text/html', body:'<!doctype html><body style="margin:0">'
    + '<iframe data-tab="t1" src="/terminal-app/?in=edge&s=BBRI" style="position:absolute;left:0;top:0;width:1400px;height:860px;border:0"></iframe>'
    + '<iframe data-tab="t2" src="/terminal-app/?in=edge&s=IHSG" style="position:absolute;left:0;top:0;width:1400px;height:860px;border:0;visibility:hidden"></iframe></body>' }));
  await ctx.addInitScript(() => { if (window.top !== window.parent || sessionStorage.getItem('s')) return; sessionStorage.setItem('s', '1'); localStorage.setItem('ml.stats.collapsed', '1'); localStorage.setItem('ml.broker.collapsed', '1') });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push('ws ' + e.message)); await p.goto(origin + '/ws.html');
  const tabs = () => p.frames().filter(f => f.parentFrame() === p.mainFrame());
  for (const f of tabs()) await f.waitForFunction(() => window.__mcChart?.ctx?.chart && document.querySelector('#mcGridBtn'), null, { timeout:60000 });
  const pick = (f, id) => f.evaluate(id => { document.querySelector('#mcGridBtn').click(); document.querySelector(`.mc-lay[data-a="${id}"]`).click(); document.dispatchEvent(new KeyboardEvent('keydown', { key:'Escape' })) }, id);
  await pick(tabs()[0], '2h'); await p.waitForTimeout(400); await pick(tabs()[1], '3h'); await p.waitForTimeout(400);
  for (const f of tabs()) await f.evaluate(() => location.reload());
  await p.waitForTimeout(1500);
  for (const f of tabs()) await f.waitForFunction(() => window.__mcChart?.ctx?.chart && document.querySelector('#mcGridBtn'), null, { timeout:60000 });
  await p.waitForTimeout(1500);
  const n = await Promise.all(tabs().map(f => f.evaluate(() => [...document.querySelectorAll('.mc-frame')].filter(x => x.style.display !== 'none').length)));
  const stored = await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('ml.grid')).tabs || {}).sort());
  check('path 5: two workspace tabs keep their own arrangement (2 charts and 3 charts) after both reload', n[0] === 1 && n[1] === 2 && stored.join() === 't1,t2', { n, stored });
  await ctx.close() }

/* ---- 6. maximised: a ticker chosen in chart 2; Date range on a chart shown again; a timeframe not taken is told ---- */
{ const { ctx, p } = await open({ 'ml.grid':grid({ sync:{ symbol:true }, active:1, max:true }) });
  const f = p.frames().find(x => /cell=1/.test(x.url()));
  /* the toolbar acts on the selected chart (chart 2): its search opens in chart 2's frame */
  await bar(p, '#symSearch'); await f.waitForSelector('.gp-dialog input'); await f.type('.gp-dialog input', 'IHSG'); await f.waitForTimeout(200); await f.press('.gp-dialog input', 'Enter');
  await reloadedOn(p, 'IHSG'); const s = await S(p);
  check('path 6: chart 2 maximised, IHSG chosen in it: chart 1 (hidden) takes IHSG (the page reloads on it), chart 2 stays on IHSG', s.main?.startsWith('IHSG') && s.frames[0]?.includes('IHSG'), s);
  await ctx.close() }
{ const { ctx, p } = await open({ 'ml.grid':grid({ sync:{ range:true } }), 'mc.1.ml.tf':'D' });        // both on D: one span of days to compare
  const v0 = await view(p);
  await p.keyboard.press('Alt+Enter'); await p.waitForTimeout(600);
  const m = await p.evaluate(() => { const r = document.querySelector('#chart').getBoundingClientRect(); return { x:r.left + r.width * .5, y:r.top + r.height * .4 } });
  await p.mouse.move(m.x, m.y); await p.mouse.wheel(0, -600); await p.waitForTimeout(600);
  await p.keyboard.press('Alt+Enter'); await p.waitForTimeout(2500);
  const v = await view(p);
  check('path 6: Date range on, chart 1 zoomed while maximised: chart 2 shown again takes its time (first and last candle within a day; it had moved)',
    v.chart2.join() !== v0.chart2.join() && Math.abs(v.chart2[0] - v.main[0]) <= 86400 && Math.abs(v.chart2[1] - v.main[1]) <= 86400, { v, v0 });
  await ctx.close() }
{ const { ctx, p } = await open({ 'ml.grid':grid({}) });
  /* chart 2 cannot take W (its button does nothing): Interval turned on with chart 1 on W */
  await p.evaluate(() => { const d = document.querySelector('.mc-frame').contentDocument; d.querySelector('#timeframeGroup button[data-timeframe="W"]').click = () => {} });
  await bar(p, '#timeframeGroup button[data-timeframe="W"]'); await p.waitForFunction(() => window.__mcChart?.ctx?.M?.tf === 'W', null, { timeout:60000 }); await p.waitForTimeout(800);
  await bar(p, '#mcGridBtn'); await p.waitForTimeout(150); await p.check('[data-sync="interval"]'); await p.keyboard.press('Escape');
  await p.waitForTimeout(10500);
  const t = await p.evaluate(() => { const n = document.querySelector('.mc-note'); return { shown:!!n && n.classList.contains('show'), text:n?.textContent || '', inside:n ? (() => { const r = n.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight })() : false } });
  await p.waitForTimeout(3000);
  const kept = await p.evaluate(() => document.querySelector('.mc-note')?.classList.contains('show'));
  await p.click('.mc-note .lay-tx'); await p.waitForTimeout(200);
  const closed = await p.evaluate(() => !document.querySelector('.mc-note').classList.contains('show'));
  check('path 6: a timeframe chart 2 does not take in five tries is told ("Chart 2 could not switch to W"), stays, and closes with its ×',
    t.shown && /^Chart 2 could not switch to W for Sync across charts\./.test(t.text) && t.inside && kept && closed, { t, kept, closed });
  await p.screenshot({ path:join(OUT, 'sync_note.png'), clip:{ x:300, y:760, width:840, height:140 } }).catch(() => {});
  await ctx.close() }

/* ---- 7. UD424 B: two workspace tabs hold different chart 2 settings ---- */
{ const ctx = await b.newContext({ viewport:{ width:1440, height:900 } });
  /* the shell as it shows a tab: its frame visible, the others kept loaded but hidden (shared/workspace-tabs.ts) */
  await ctx.route(origin + '/ws.html', r => r.fulfill({ contentType:'text/html', body:'<!doctype html><body style="margin:0">'
    + '<iframe data-tab="t1" src="/terminal-app/?in=edge&s=BBRI" style="position:absolute;left:0;top:0;width:1400px;height:860px;border:0"></iframe>'
    + '<iframe data-tab="t2" src="/terminal-app/?in=edge&s=IHSG" style="position:absolute;left:0;top:0;width:1400px;height:860px;border:0;visibility:hidden"></iframe></body>' }));
  /* what a user had before: two charts, chart 2 on W as a line chart, in the shared space */
  await ctx.addInitScript(g => { if (window.top !== window || sessionStorage.getItem('s')) return; sessionStorage.setItem('s', '1');
    for (const [k, v] of Object.entries({ 'ml.stats.collapsed':'1', 'ml.broker.collapsed':'1', 'ml.symbol':'BBRI', 'ml.tf':'D', 'ml.grid':g, 'mc.1.ml.tf':'W', 'mc.1.ml.chart.style':'line' })) localStorage.setItem(k, v) }, grid({}));
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push('tabs ' + e.message)); await p.goto(origin + '/ws.html');
  /* each tab's frame by its data-tab (a Playwright frame stays the same across its reloads; its address follows its ticker) */
  const T = {}; for (const f of p.frames().filter(f => f.parentFrame() === p.mainFrame())) T[await (await f.frameElement()).getAttribute('data-tab')] = f;
  const tab = id => T[id];
  const show = id => p.evaluate(id => document.querySelectorAll('iframe[data-tab]').forEach(f => { f.style.visibility = f.dataset.tab === id ? 'visible' : 'hidden' }), id);
  const ready = async f => { await f.waitForFunction(() => window.__mcChart?.ctx?.chart && document.querySelector('#mcGridBtn'), null, { timeout:60000 });
    await f.waitForFunction(() => [...document.querySelectorAll('.mc-frame')].filter(x => x.style.display !== 'none').every(x => x.contentWindow?.__mcChart?.ctx?.chart), null, { timeout:60000 }) };
  /* chart 2 of a tab: its timeframe as drawn and as stored in the tab's space */
  const chart2 = f => f.evaluate(() => { const c = document.querySelector('.mc-frame')?.contentWindow?.__mcChart?.ctx; return c ? `${c.SYMBOL} ${c.M.tf || 'D'}` : null });
  const stored = () => p.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('mc.')).sort().map(k => [k, localStorage.getItem(k)])));
  const settle = async () => { for (const id of ['t1', 't2']) await ready(tab(id)); await p.waitForTimeout(2500) };
  await settle();
  const A = { start:{ t1:await chart2(tab('t1')), t2:await chart2(tab('t2')) }, keys0:await stored() };
  check('path 7 (UD424 B): two tabs open on chart 2\'s settings a user had before (shared mc.1.: W, line): each tab\'s chart 2 starts on them, moved into the tab\'s own space, the shared kept',
    A.start.t1?.endsWith(' W') && A.start.t2?.endsWith(' W') && A.keys0['mc.t1.1.ml.tf'] === 'W' && A.keys0['mc.t2.1.ml.tf'] === 'W' && A.keys0['mc.t1.1.ml.chart.style'] === 'line'
      && A.keys0['mc.t2.1.ml.chart.style'] === 'line' && A.keys0['mc.t1.1.started'] === '1' && A.keys0['mc.1.ml.tf'] === 'W' && A.keys0['mc.1.ml.chart.style'] === 'line', A);
  /* chart 2 changed in each tab: its own timeframe buttons (Sync Interval off), D in t1 and 1H in t2 */
  const pickTf = (f, tf) => f.evaluate(tf => document.querySelector('.mc-frame').contentDocument.querySelector(`#timeframeGroup button[data-timeframe="${tf}"]`).click(), tf);
  await pickTf(tab('t1'), 'D'); await show('t2'); await pickTf(tab('t2'), '1h'); await p.waitForTimeout(2500);
  for (const id of ['t1', 't2']) await tab(id).evaluate(() => location.reload());
  await p.waitForTimeout(1500); await settle();
  A.after = { t1:await chart2(tab('t1')), t2:await chart2(tab('t2')) }; A.keys1 = await stored();
  check('path 7 (UD424 B): chart 2 set to D in tab 1 and to 1H in tab 2: after both reload each keeps its own; the shared settings unchanged (W)',
    A.after.t1?.endsWith(' D') && A.after.t2?.endsWith(' 1h') && A.keys1['mc.t1.1.ml.tf'] === 'D' && A.keys1['mc.t2.1.ml.tf'] === '1h' && A.keys1['mc.1.ml.tf'] === 'W', { after:A.after, keys:A.keys1 });
  /* the Terminal opened alone (no workspace tab) reads the shared space, as before */
  { const q = await ctx.newPage(); q.on('pageerror', e => errs.push('alone ' + e.message)); await q.goto(origin + '/terminal-app/'); await settled(q, 2000);
    A.alone = await q.evaluate(() => { const c = document.querySelector('.mc-frame')?.contentWindow?.__mcChart?.ctx; return c ? `${c.SYMBOL} ${c.M.tf || 'D'}` : null });
    check('path 7 (UD424 B): the Terminal opened alone shows chart 2 on the shared settings (W), not a tab\'s', A.alone?.endsWith(' W'), A.alone); await q.close() }
  /* a layout saved in tab 1 (its grid holds its chart 2's settings) opened in tab 2 */
  await show('t1'); const f1 = tab('t1');
  const barIn = async (f, sel) => { const r = await f.locator('#mcGridBtn').boundingBox(); await p.mouse.move(r.x - 30, r.y + r.height / 2); await p.mouse.move(r.x - 20, r.y + r.height / 2); await f.click(sel) };
  await barIn(f1, '#layoutBtn'); await p.waitForTimeout(350); await f1.click('.lay-menu [data-act="save"]');
  await f1.fill('.lay-dlg .lay-in', 'Tabs'); await f1.press('.lay-dlg .lay-in', 'Enter'); await p.waitForTimeout(1200);
  const row = [...LAYOUTS.rows.values()].find(r => r.name === 'Tabs');
  A.saved = row?.grid?.cells?.[1]?.state || null;
  await show('t2'); const f2 = tab('t2');
  await barIn(f2, '#layoutBtn'); await p.waitForTimeout(350); await f2.click(`.lay-menu [data-open="${row?.layout_id}"]`);
  /* tab 2's chart is not a saved layout: the Terminal asks before it is replaced ("Discard chart") */
  A.asked = await f2.waitForSelector('.lay-dlg [data-ok]', { timeout:5000 }).then(async el => { const t = await el.textContent(); await el.click(); return t }, () => null);
  await f2.waitForFunction(() => window.marketLabLayouts?.active()?.name === 'Tabs', null, { timeout:60000 }).catch(() => {}); await p.waitForTimeout(1000); await settle();
  A.layout = { t1:await chart2(tab('t1')), t2:await chart2(tab('t2')) }; A.keys2 = await stored();
  check('path 7 (UD424 B): a layout saved in tab 1 (its chart 2 on D) loads in tab 2: tab 2\'s chart 2 on D; tab 1 and the shared settings keep theirs',
    !!row && A.saved?.['ml.tf'] === 'D' && A.layout.t2?.endsWith(' D') && A.keys2['mc.t2.1.ml.tf'] === 'D' && A.layout.t1?.endsWith(' D') && A.keys2['mc.1.ml.tf'] === 'W' && A.keys2['mc.1.ml.chart.style'] === 'line',
    { saved:A.saved, asked:A.asked, layout:A.layout, keys:A.keys2 });
  await p.screenshot({ path:join(OUT, 'tabs_chart2.png') }).catch(() => {});
  await ctx.close() }

/* ---- 8. UD439 B and UD440 B: the shell's Duplicate, and two EDGE windows ---- */
{ const ctx = await b.newContext({ viewport:{ width:1440, height:900 } });
  const { readFileSync } = await import('node:fs');
  /* the shell's tabs as edge-app.js mounts them (its link reduced to the Terminal page): the real module and its words */
  const SHELL = `<!doctype html><html><head><style>html,body{margin:0;height:100%;font:12px sans-serif}
    .edge-ws{position:fixed;inset:0;display:flex;flex-direction:column}.ws-strip{flex:0 0 36px;display:flex;align-items:center;gap:6px}
    .ws-tabs{display:flex;gap:4px}.ws-tab{padding:4px 8px;border:1px solid #ccc;cursor:default;white-space:nowrap}.ws-tab.on{background:#eee}
    .ws-stage{flex:1;min-height:0;position:relative}.ws-frame{position:absolute;inset:0;width:100%;height:100%;border:0;visibility:hidden}.ws-frame.on{visibility:visible}
    .ws-menu{position:fixed;z-index:9;background:#fff;border:1px solid #ccc;display:flex;flex-direction:column}.ws-load{display:none}</style></head><body>
    <script src="/edge-labels.js"></script><script src="/edge-workspace.js"></script><script>
    window.__ws = EdgeWorkspace.mount({ pages:() => [{ key:'terminal', name:'Terminal', icon:'' }], words:EdgeLabels.workspace,
      frameSrc:(page, sym) => '/terminal-app/?in=edge' + (sym ? '&s=' + sym : ''), frameTitle:() => 'Terminal', framed:() => true,
      tickerPage:'terminal', defaultSymbol:() => 'BBRI', tickersAllowed:() => false, route() {}, changed() {} });
    __ws.follow('terminal', 'BBRI', 'load'); __ws.show(true);</script></body></html>`;
  await ctx.route(origin + '/ws-shell.html', r => r.fulfill({ contentType:'text/html', body:SHELL }));
  for (const f of ['edge-labels.js', 'edge-workspace.js']) await ctx.route(origin + '/' + f, r => r.fulfill({ contentType:'text/javascript', body:readFileSync(join(STATIC, f), 'utf8') }));
  /* what a user had before: two charts, chart 2 on W in the shared space */
  await ctx.addInitScript(g => { if (window.top !== window || localStorage.getItem('seeded')) return; localStorage.setItem('seeded', '1');
    for (const [k, v] of Object.entries({ 'ml.stats.collapsed':'1', 'ml.broker.collapsed':'1', 'ml.symbol':'BBRI', 'ml.tf':'D', 'ml.grid':g, 'mc.1.ml.tf':'W' })) localStorage.setItem(k, v) }, grid({}));
  const C = {};
  /* a tab's Terminal (by the tab id, from the shell page): built, its charts built */
  const ready = (p, id) => p.waitForFunction(id => { const w = document.querySelector(`.ws-frame[data-tab="${id}"]`)?.contentWindow;
    if (!w?.__mcChart?.ctx?.chart || !w.document.querySelector('#mcGridBtn')) return false;
    const fr = [...w.document.querySelectorAll('.mc-frame')].filter(x => x.style.display !== 'none'); return fr.length > 0 && fr.every(x => x.contentWindow?.__mcChart?.ctx?.chart) }, id, { timeout:60000 });
  const chart2 = (p, id) => p.evaluate(id => { const c = document.querySelector(`.ws-frame[data-tab="${id}"]`)?.contentDocument?.querySelector('.mc-frame')?.contentWindow?.__mcChart?.ctx; return c ? `${c.SYMBOL} ${c.M.tf || 'D'}` : null }, id);
  const setTf = (p, id, tf) => p.evaluate(([id, tf]) => document.querySelector(`.ws-frame[data-tab="${id}"]`).contentDocument.querySelector('.mc-frame').contentDocument.querySelector(`#timeframeGroup button[data-timeframe="${tf}"]`).click(), [id, tf]);
  const active = p => p.evaluate(() => document.querySelector('.ws-tab.on')?.dataset.id || null);
  const keys = p => p.evaluate(() => { const g = JSON.parse(localStorage.getItem('ml.grid') || '{}'), ws = JSON.parse(localStorage.getItem('edge-workspace-tabs') || '{}');
    return { mc:Object.fromEntries(Object.keys(localStorage).filter(k => /^mc\.[^.]+\.1\.ml\.tf$|^mc\.1\.ml\.tf$/.test(k)).sort().map(k => [k, localStorage.getItem(k)])),
      grid:Object.fromEntries(Object.entries(g.tabs || {}).map(([k, v]) => [k, v.a])), tabs:(ws.tabs || []).map(t => ({ id:t.id, from:t.from ?? null })) } });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push('shell ' + e.message)); await p.goto(origin + '/ws-shell.html');
  await p.waitForSelector('.ws-frame.on'); const A = await active(p); await ready(p, A); await p.waitForTimeout(1500);
  C.a0 = await chart2(p, A);
  await setTf(p, A, '1h'); await p.waitForTimeout(2500); C.a1 = await chart2(p, A);
  /* another tab B changes the arrangement (3 charts; ml.grid's top is now B's), then back to A, which never changed its own */
  await p.evaluate(() => __ws.rail('terminal', true)); const B = await active(p); await ready(p, B);
  await p.evaluate(id => { const d = document.querySelector(`.ws-frame[data-tab="${id}"]`).contentDocument; d.querySelector('#mcGridBtn').click(); d.querySelector('.mc-lay[data-a="3h"]').click();
    d.dispatchEvent(new KeyboardEvent('keydown', { key:'Escape' })) }, B); await p.waitForTimeout(1500);
  await p.click(`.ws-tab[data-id="${A}"]`); await p.waitForTimeout(500);
  const charts = (p, id) => p.evaluate(id => 1 + [...document.querySelector(`.ws-frame[data-tab="${id}"]`).contentDocument.querySelectorAll('.mc-frame')].filter(x => x.style.display !== 'none').length, id);
  C.aCharts = await charts(p, A); C.k0 = await keys(p);
  /* the menu's Duplicate on tab A (a right click, as a hand does) */
  await p.click(`.ws-tab[data-id="${A}"]`, { button:'right' }); await p.waitForSelector('.ws-menu');
  await p.click('.ws-menu [role="menuitem"]:first-child');
  await p.waitForFunction(A => document.querySelector('.ws-tab.on')?.dataset.id !== A, A);
  const Cp = await active(p); C.from = await p.evaluate(id => document.querySelector(`.ws-frame[data-tab="${id}"]`)?.dataset.from || null, Cp);
  await ready(p, Cp); await p.waitForTimeout(2500);
  C.copy = await chart2(p, Cp); C.copyCharts = await charts(p, Cp); C.k1 = await keys(p);
  check('path 8 (UD439 B): tab A\'s chart 2 set to 1H, another tab then on 3 charts; Duplicate of A: the copy shows A\'s 2 charts and chart 2 on 1H (not the shared W, not the other tab\'s arrangement), A\'s arrangement as its own; the copy no longer names its source once loaded',
    C.a0?.endsWith(' W') && C.a1?.endsWith(' 1h') && C.aCharts === 2 && C.k0.grid[A] === '2h' && C.k0.grid[B] === '3h' && C.from === A && C.copy?.endsWith(' 1h') && C.copyCharts === 2
      && C.k1.mc[`mc.${Cp}.1.ml.tf`] === '1h' && C.k1.grid[Cp] === '2h' && C.k1.mc['mc.1.ml.tf'] === 'W' && C.k1.tabs.find(t => t.id === Cp)?.from === null, { A, B, Cp, ...C });
  /* the copy changed: A keeps its own */
  await setTf(p, Cp, 'D'); await p.waitForTimeout(2500);
  C.k2 = await keys(p); C.aNow = await chart2(p, A);
  check('path 8 (UD439 B): the copy\'s chart 2 set to D: tab A keeps 1H (shown and stored)', C.k2.mc[`mc.${Cp}.1.ml.tf`] === 'D' && C.k2.mc[`mc.${A}.1.ml.tf`] === '1h' && C.aNow?.endsWith(' 1h'), C.k2);
  /* the whole page reloaded: the tabs restored, the copy (active) loads, then A when opened */
  await p.reload(); await p.waitForSelector('.ws-frame.on'); C.act = await active(p); await ready(p, Cp);
  C.fromAfter = await p.evaluate(id => document.querySelector(`.ws-frame[data-tab="${id}"]`)?.dataset.from ?? null, Cp);
  await p.click(`.ws-tab[data-id="${A}"]`); await ready(p, A); await p.waitForTimeout(2500);
  C.r = { a:await chart2(p, A), c:await chart2(p, Cp) };
  check('path 8 (UD439 B): after a reload each tab keeps its own (A on 1H, the copy on D); the copy\'s new frame names no source',
    C.act === Cp && C.r.a?.endsWith(' 1h') && C.r.c?.endsWith(' D') && C.fromAfter === null, { act:C.act, fromAfter:C.fromAfter, r:C.r });
  /* UD440 B: a second EDGE window on the same browser; each window opens a new Terminal tab */
  const q = await ctx.newPage(); q.on('pageerror', e => errs.push('shell2 ' + e.message)); await q.goto(origin + '/ws-shell.html'); await q.waitForSelector('.ws-frame.on');
  await p.evaluate(() => __ws.rail('terminal', true)); await q.evaluate(() => __ws.rail('terminal', true));
  const N1 = await active(p), N2 = await active(q); await ready(p, N1); await ready(q, N2); await p.waitForTimeout(1500);
  await setTf(p, N1, '4h'); await setTf(q, N2, '15m'); await p.waitForTimeout(2500);
  for (const [pg, id] of [[p, N1], [q, N2]]) await pg.evaluate(id => document.querySelector(`.ws-frame[data-tab="${id}"]`).contentWindow.location.reload(), id);
  await p.waitForTimeout(1500); await ready(p, N1); await ready(q, N2); await p.waitForTimeout(2500);
  C.two = { ids:[N1, N2], w1:await chart2(p, N1), w2:await chart2(q, N2), stored:(await keys(p)).mc };
  check('path 8 (UD440 B): two EDGE windows each open a new Terminal tab: two ids (t + 8 letters or digits); chart 2 on 4H in one and 15M in the other: each keeps its own after both reload',
    N1 !== N2 && [N1, N2].every(id => /^t[0-9a-z]{8}$/.test(id)) && C.two.w1?.endsWith(' 4h') && C.two.w2?.endsWith(' 15m')
      && C.two.stored[`mc.${N1}.1.ml.tf`] === '4h' && C.two.stored[`mc.${N2}.1.ml.tf`] === '15m', C.two);
  await p.screenshot({ path:join(OUT, 'tabs_duplicate.png') }).catch(() => {});
  await ctx.close() }

await b.close(); close();
if (errs.length) bad.push(`page errors: ${JSON.stringify(errs.slice(0, 8))}`);
console.log(bad.length ? `FAIL\n${bad.join('\n')}` : `PASS (${Object.keys(R).length} items)`);
process.exit(bad.length ? 1 : 0);
